import time
from fastapi import Request

def debug_request(request: Request):
    print("🔎 REQUEST DEBUG")
    print("  ➤ Path:", request.url.path)
    print("  ➤ Method:", request.method)
    print("  ➤ Auth header:", request.headers.get("Authorization"))
    print("  ➤ Time:", time.time())
    print("-------------------------------------")
