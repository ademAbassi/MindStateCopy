# proxy_server.py
from http.server import SimpleHTTPRequestHandler, HTTPServer
import requests
from urllib.parse import urljoin

API_URL = "http://localhost:8000"


class ProxyHandler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path.startswith("/insight/"):
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            resp = requests.post(urljoin(API_URL, self.path), data=post_data,
                                 headers={'Content-Type': 'application/json'})

            self.send_response(resp.status_code)
            self.send_header('Content-Type',
                             'text/event-stream' if 'text/event-stream' in resp.headers.get('Content-Type',
                                                                                            '') else 'application/json')
            self.end_headers()
            self.wfile.write(resp.content)
        else:
            super().do_POST()

    def do_OPTIONS(self):
        # Allow CORS preflight
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Accept')
        self.end_headers()


httpd = HTTPServer(("localhost", 5500), ProxyHandler)
print("Serving on http://localhost:5500")
httpd.serve_forever()
