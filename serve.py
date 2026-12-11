"""
serve.py — local dev server for the portfolio.   Run:  py serve.py
Then open http://localhost:5173/

Why not just `py -m http.server`? That server ignores "Range" requests
("send me bytes 2,000,000 to 3,000,000 of this file"). Browsers use Range
requests to JUMP inside a video, so with the plain server a video can't be
seeked: setting video.currentTime silently snaps back to 0, and the intro's
hand-off to the loop breaks. Real web hosts (GitHub Pages, Netlify, ...)
support Range, so this only matters on your own computer.
"""
import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5173


class RangeHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path)
        match = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range", ""))
        if not match or not os.path.isfile(path):
            return super().send_head()          # normal request: whole file

        size = os.path.getsize(path)
        start_s, end_s = match.groups()
        if start_s:                              # "bytes=500-" or "bytes=500-999"
            start = int(start_s)
            end = min(int(end_s), size - 1) if end_s else size - 1
        else:                                    # "bytes=-500" = the last 500 bytes
            start, end = max(0, size - int(end_s or 0)), size - 1
        if start >= size or start > end:
            self.send_error(416, "Requested range not satisfiable")
            return None

        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)                  # 206 = "Partial Content"
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        self._remaining = end - start + 1
        return f

    def copyfile(self, source, outputfile):
        remaining = getattr(self, "_remaining", None)
        if remaining is None:
            return super().copyfile(source, outputfile)
        while remaining > 0:                     # send only the requested bytes
            chunk = source.read(min(64 * 1024, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def end_headers(self):
        # Advertise Range support on normal responses too, and don't cache
        # while developing so edits show up on refresh.
        if not self.headers.get("Range"):
            self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f"Serving on http://localhost:{PORT}/  (Ctrl+C to stop)")
    ThreadingHTTPServer(("", PORT), RangeHandler).serve_forever()
