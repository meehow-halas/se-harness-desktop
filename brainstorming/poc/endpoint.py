# PoC: lokalny endpoint statusów. Loguje każdy POST do events.log.
import http.server, json, sys
LOG = sys.argv[1] if len(sys.argv) > 1 else "events.log"
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(n).decode("utf-8", "replace")
        with open(LOG, "a") as f:
            f.write(self.path + " " + body.replace("\n", " ") + "\n")
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 47123), H).serve_forever()
