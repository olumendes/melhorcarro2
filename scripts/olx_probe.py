"""Fetch a few OLX searches with a browser TLS fingerprint and print the result.

Used by GitHub Actions to see whether a datacenter runner is blocked.
"""

from __future__ import annotations

import json
import time

from curl_cffi import requests

URLS = [
    "https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-mg/belo-horizonte-e-regiao?q=hb20",
    "https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-sp/sao-paulo-e-regiao?q=onix",
    "https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios?q=civic&ps=40000&pe=90000",
]


def summarize(html: str) -> dict:
    lowered = html.lower()
    return {
        "blocked_page": "sorry, you have been blocked" in lowered or "attention required" in lowered,
        "has_next_data": "__NEXT_DATA__" in html,
        "has_next_flight": "__next_f" in html or "self.__next_f" in html,
        "ad_urls": html.count("/autos-e-pecas/") + html.lower().count("olx.com.br"),
        "price_marks": html.count("R$"),
    }


def main() -> None:
    results = []
    for index, url in enumerate(URLS):
        if index:
            time.sleep(2)
        response = requests.get(url, impersonate="chrome131", timeout=40)
        summary = summarize(response.text)
        row = {"url": url, "status": response.status_code, "bytes": len(response.text), **summary}
        print(json.dumps(row, ensure_ascii=False))
        if response.status_code == 200 and not summary["blocked_page"]:
            sample = response.text[:500].replace("\n", " ")
            print("SAMPLE", sample)
        results.append(row)
    ok = sum(1 for row in results if row["status"] == 200 and not row["blocked_page"])
    print(json.dumps({"ok": ok, "total": len(results), "note": "Datacenter runners are expected to be blocked."}))


if __name__ == "__main__":
    main()
