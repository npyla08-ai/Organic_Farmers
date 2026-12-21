#!/usr/bin/env python3
"""
Lightweight zero-dependency team sync server for AU Grounds Organic Expo.
Serves the frontend and persists shared stall state (1-200) in stalls-data.json.
"""

from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import socket
import sys
import threading

DEFAULT_TOTAL_STALLS = 200
MAX_STALLS = 2000
DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stalls-data.json")
STATE_LOCK = threading.Lock()


def empty_stall(num: int) -> dict:
    return {
        "stallNumber": num,
        "checked": False,
        "shopName": "",
        "sellerName": "",
        "mobile": "",
        "email": "",
        "notes": "",
        "requirement": "",
        "status": "",
        "hasWebsite": False,
        "platforms": [],
        "otherPlatform": "",
        "photo": "",
        "deleted": False,
        "attendedBy": "",
        "updatedAt": "",
    }


def load_stalls() -> dict:
    base = {str(i): empty_stall(i) for i in range(1, DEFAULT_TOTAL_STALLS + 1)}
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
            for key, val in saved.items():
                try:
                    num = int(key)
                except ValueError:
                    continue
                if 1 <= num <= MAX_STALLS and isinstance(val, dict):
                    stall = empty_stall(num)
                    stall.update(val)
                    stall["stallNumber"] = num
                    base[str(num)] = stall
        except (OSError, json.JSONDecodeError):
            pass
    return base


def save_stalls(stalls: dict) -> None:
    tmp_path = f"{DATA_FILE}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(stalls, f, indent=2, ensure_ascii=False)
    os.replace(tmp_path, DATA_FILE)


STALLS_STATE = load_stalls()


class OrganicHandler(SimpleHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/api/config":
            self._send_json(
                200,
                {
                    "supabaseUrl": os.environ.get("SUPABASE_URL", ""),
                    "supabaseAnonKey": os.environ.get("SUPABASE_ANON_KEY", ""),
                },
            )
            return
        if path == "/api/stalls":
            with STATE_LOCK:
                self._send_json(200, {"ok": True, "stalls": STALLS_STATE})
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path.split("?", 1)[0] != "/api/stalls":
            self.send_error(404, "Not Found")
            return

        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json(400, {"ok": False, "error": "Invalid JSON"})
            return

        incoming = payload.get("stall") or {}
        try:
            num = int(incoming.get("stallNumber", 0))
        except (TypeError, ValueError):
            num = 0

        if num < 1 or num > MAX_STALLS:
            self._send_json(400, {"ok": False, "error": f"Invalid stallNumber (1-{MAX_STALLS})"})
            return

        key = str(num)
        with STATE_LOCK:
            existing = STALLS_STATE.get(key) or empty_stall(num)
            was_checked = bool(payload.get("wasChecked"))
            force_unlock = bool(payload.get("forceUnlock"))

            is_deleted = bool(incoming.get("deleted"))

            if existing["checked"] and incoming.get("checked") and not is_deleted and not was_checked and not force_unlock:
                self._send_json(409, {"ok": False, "conflict": True, "stall": existing})
                return

            raw_platforms = incoming.get("platforms") or []
            if isinstance(raw_platforms, str):
                platforms = [p.strip() for p in raw_platforms.split(",") if p.strip()]
            elif isinstance(raw_platforms, list):
                platforms = [str(p).strip() for p in raw_platforms if str(p).strip()]
            else:
                platforms = []

            updated = {
                "stallNumber": num,
                "checked": bool(incoming.get("checked")) and not is_deleted,
                "shopName": str(incoming.get("shopName", "")),
                "sellerName": str(incoming.get("sellerName", "")),
                "mobile": str(incoming.get("mobile", "")),
                "email": str(incoming.get("email", "")),
                "notes": str(incoming.get("notes", "")),
                "requirement": str(incoming.get("requirement", "")),
                "status": str(incoming.get("status", "")),
                "hasWebsite": bool(incoming.get("hasWebsite")),
                "platforms": platforms,
                "otherPlatform": str(incoming.get("otherPlatform", "")),
                "photo": str(incoming.get("photo", "")),
                "deleted": bool(incoming.get("deleted")),
                "attendedBy": str(incoming.get("attendedBy", "")),
                "updatedAt": datetime.now(timezone.utc).isoformat(),
            }
            STALLS_STATE[key] = updated
            save_stalls(STALLS_STATE)

        self._send_json(200, {"ok": True, "stall": updated})


def get_lan_ip() -> str:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        return ip
    except OSError:
        return "127.0.0.1"


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "8000"))
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    server = ThreadingHTTPServer(("0.0.0.0", port), OrganicHandler)
    lan_ip = get_lan_ip()
    print(f"AU Grounds Organic Expo Tracker running:")
    print(f"  Local:   http://localhost:{port}")
    print(f"  Network: http://{lan_ip}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
