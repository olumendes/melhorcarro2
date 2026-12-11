"""Collect OLX listings from a residential connection and store them for the site.

GitHub Actions and Cloudflare get HTTP 403 from OLX. This script uses curl_cffi
with a Chrome TLS fingerprint, which works from a home IP. It waits between
requests and posts the normalized ads to POST /api/olx-ingest.

Setup on Windows is in olx-collect.bat.
"""

from __future__ import annotations

import argparse
import json
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server" / "scraper"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from filter_urls import olx_location_suffix  # noqa: E402
from olx_listings import details_from_olx_html, listings_from_olx_html, olx_cache_key  # noqa: E402

try:
    from curl_cffi import requests as cffi_requests
except ImportError:
    cffi_requests = None


def load_config() -> dict:
    path = ROOT / "scripts" / "olx.config.json"
    if not path.exists():
        raise SystemExit("Crie scripts/olx.config.json a partir de scripts/olx.config.example.json")
    return json.loads(path.read_text(encoding="utf-8"))


def search_url(query: dict) -> str:
    location = olx_location_suffix(query.get("cidade") or "", query.get("cidadeUf") or query.get("cidade_uf") or "")
    params = {}
    term = (query.get("modelo") or query.get("marca") or query.get("q") or "").strip()
    if term:
        params["q"] = term
    if query.get("precoMin"):
        params["ps"] = str(query["precoMin"])
    if query.get("precoMax"):
        params["pe"] = str(query["precoMax"])
    if query.get("kmMax"):
        params["me"] = str(query["kmMax"])
    page = int(query.get("page") or 1)
    if page > 1:
        params["o"] = str(page)
    base = f"https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/{location}"
    return f"{base}?{urlencode(params)}" if params else base


_fetch_lock = threading.Lock()
_last_fetch = 0.0


def fetch_html(url: str) -> tuple[int, str]:
    global _last_fetch
    if cffi_requests is None:
        raise SystemExit("Instale curl_cffi: py -3.12 -m pip install curl_cffi")
    with _fetch_lock:
        wait = 1.2 - (time.time() - _last_fetch)
        if _last_fetch and wait > 0:
            time.sleep(wait)
        response = cffi_requests.get(url, impersonate="chrome131", timeout=40)
        _last_fetch = time.time()
    return response.status_code, response.text


def detail_for_url(url: str) -> dict:
    if "olx.com.br" not in url:
        return {"error": "url"}
    status, html = fetch_html(url)
    if status != 200 or "sorry, you have been blocked" in html.lower():
        return {"error": "blocked", "status": status}
    return {"status": status, **details_from_olx_html(html)}


def scrape_query(query: dict) -> dict:
    url = search_url(query)
    status, html = fetch_html(url)
    scraped_at = datetime.now(timezone.utc).isoformat()
    if status != 200 or "sorry, you have been blocked" in html.lower():
        return {"query": query, "url": url, "status": status, "cars": [], "scrapedAt": scraped_at, "blocked": True}
    cars = listings_from_olx_html(html)
    return {"query": query, "url": url, "status": status, "cars": cars, "scrapedAt": scraped_at, "blocked": False, "key": olx_cache_key(query)}


CHROME_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def post_json(config: dict, payload: dict) -> dict:
    body = json.dumps(payload).encode("utf-8")
    request = Request(
        config["ingestUrl"],
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {config['token']}",
            "User-Agent": CHROME_UA,
        },
        method="POST",
    )
    with urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def post_ingest(config: dict, searches: list[dict]) -> dict:
    return post_json(config, {"searches": searches})


def register_tunnel(config: dict, tunnel_url: str) -> dict:
    return post_json(config, {"tunnelUrl": tunnel_url.rstrip("/")})


def collect(config: dict) -> int:
    searches_path = ROOT / config.get("searchesFile", "scripts/olx-searches.json")
    queries = json.loads(searches_path.read_text(encoding="utf-8"))
    pause = float(config.get("pauseSeconds") or 2)
    ready = []
    for index, query in enumerate(queries):
        if index:
            time.sleep(pause)
        result = scrape_query(query)
        print(json.dumps({"url": result["url"], "status": result["status"], "cars": len(result["cars"]), "blocked": result["blocked"]}, ensure_ascii=False))
        if result["cars"]:
            ready.append(result)
    if not ready:
        print("Nenhum anúncio novo. O cache anterior foi mantido.")
        return 1
    saved = post_ingest(config, ready)
    print(json.dumps(saved, ensure_ascii=False))
    return 0


def serve(config: dict, port: int) -> None:
    token = config["token"]

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path.split("?")[0] != "/health":
                self.send_error(404)
                return
            body = b'{"ok":true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _send(self, status: int, payload: dict) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):  # noqa: N802
            path = self.path.split("?")[0]
            if path not in ("/olx", "/olx/detail"):
                self.send_error(404)
                return
            header = self.headers.get("Authorization", "")
            got = header[7:].strip() if header.lower().startswith("bearer ") else ""
            if got != token:
                self.send_error(401)
                return
            length = int(self.headers.get("Content-Length") or 0)
            query = json.loads(self.rfile.read(length) or b"{}")
            if path == "/olx/detail":
                detail = detail_for_url(str(query.get("url") or ""))
                self._send(200 if detail.get("descricao") or detail.get("propriedades") else 502, detail)
                return
            result = scrape_query(query)
            self._send(200 if result["cars"] else 502, {"cars": result["cars"], "scrapedAt": result["scrapedAt"], "url": result["url"], "blocked": result["blocked"]})

        def log_message(self, fmt, *args):
            print(fmt % args)

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"OLX ao vivo em http://127.0.0.1:{port}/olx")
    server.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--serve", type=int, metavar="PORT", help="responde buscas ao vivo para o túnel")
    parser.add_argument("--register-tunnel", metavar="URL", help="grava a URL atual do túnel no site")
    args = parser.parse_args()
    config = load_config()
    if args.register_tunnel:
        print(json.dumps(register_tunnel(config, args.register_tunnel), ensure_ascii=False))
        return
    if args.serve:
        serve(config, args.serve)
        return
    raise SystemExit(collect(config))


if __name__ == "__main__":
    main()
