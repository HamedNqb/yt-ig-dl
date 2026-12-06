"""Adapter between Cobalt and yt-session-generator.

Cobalt (11.x) fetches YouTube session tokens with POST /get_pot,
while yt-session-generator serves them at GET /token.
This tiny stdlib-only server bridges the two inside one container:
generator (Chromium, port 8080) -> adapter (public, $PORT).
"""
import json
import os
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GEN_URL = "http://127.0.0.1:8080/token"
WAIT_SECONDS = 240


def fetch_token() -> bytes:
    deadline = time.time() + WAIT_SECONDS
    last = "not ready"
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(GEN_URL, timeout=10) as r:
                if r.status == 200:
                    return r.read()
                last = f"generator HTTP {r.status}"
        except Exception as e:  # connection refused while generator boots
            last = repr(e)
        time.sleep(3)
    raise RuntimeError(f"token not ready: {last}")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)

    def _send(self, code, body, ctype="application/json"):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _token(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length:
            self.rfile.read(length)
        try:
            self._send(200, fetch_token())
        except Exception as e:
            self._send(503, json.dumps({"error": str(e)}))

    def do_POST(self):
        if self.path.split("?")[0] in ("/get_pot", "/token"):
            self._token()
        else:
            self._send(404, "Not Found", "text/plain")

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/healthz":
            self._send(200, json.dumps({"ok": True}))
        elif path in ("/", "/token", "/get_pot"):
            self._token()
        else:
            self._send(404, "Not Found", "text/plain")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "10000"))
    print(f"adapter listening on 0.0.0.0:{port}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
