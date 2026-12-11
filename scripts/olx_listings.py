"""Parse OLX listing pages.

The current site puts the ad list in a Next.js flight payload
(`self.__next_f.push`). Older pages used `__NEXT_DATA__`. Both are handled.
"""

from __future__ import annotations

import json
import re
import unicodedata


def slugify(value: str) -> str:
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return "belo-horizonte" if text == "bh" else text


def loose_int(value) -> int:
    if isinstance(value, bool) or value is None:
        return 0
    if isinstance(value, (int, float)):
        return int(value)
    digits = re.sub(r"\D", "", str(value))
    return int(digits) if digits else 0


def format_brl(value) -> str:
    amount = loose_int(value)
    if amount <= 0:
        return ""
    grouped = re.sub(r"\B(?=(\d{3})+(?!\d))", ".", str(amount))
    return f"R$ {grouped}"


def format_km(value) -> str:
    amount = loose_int(value)
    if amount <= 0:
        return ""
    grouped = re.sub(r"\B(?=(\d{3})+(?!\d))", ".", str(amount))
    return f"{grouped} km"


def olx_cache_key(query: dict) -> str:
    """Must match worker/index.js olxCacheKey."""
    city = slugify(query.get("cidade") or "belo-horizonte")
    return ":".join(
        [
            "olx",
            city,
            slugify(query.get("marca") or ""),
            slugify(query.get("modelo") or ""),
            str(loose_int(query.get("precoMin")) or ""),
            str(loose_int(query.get("precoMax")) or ""),
            str(loose_int(query.get("kmMax")) or ""),
        ]
    )


def _flight_blobs(html: str) -> list[str]:
    blobs = [html]
    for match in re.finditer(r"self\.__next_f\.push\((\[.*?\])\)", html or "", flags=re.S):
        try:
            payload = json.loads(match.group(1))
        except json.JSONDecodeError:
            continue
        if isinstance(payload, list) and len(payload) > 1 and isinstance(payload[1], str):
            blobs.append(payload[1])
    next_data = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html or "", flags=re.S)
    if next_data:
        blobs.append(next_data.group(1))
    return blobs


def _ads_arrays(text: str) -> list[list]:
    found = []
    variants = [text]
    if '\\"' in text:
        variants.append(text.replace('\\"', '"').replace("\\\\", "\\"))
    for variant in variants:
        for match in re.finditer(r'"ads"\s*:\s*\[', variant):
            start = match.end() - 1
            depth = 0
            in_string = False
            escaped = False
            for index in range(start, len(variant)):
                char = variant[index]
                if in_string:
                    if escaped:
                        escaped = False
                    elif char == "\\":
                        escaped = True
                    elif char == '"':
                        in_string = False
                    continue
                if char == '"':
                    in_string = True
                elif char == "[":
                    depth += 1
                elif char == "]":
                    depth -= 1
                    if depth == 0:
                        try:
                            parsed = json.loads(variant[start : index + 1])
                        except json.JSONDecodeError:
                            break
                        if isinstance(parsed, list):
                            found.append(parsed)
                        break
    return found


def _property(ad: dict, *names: str) -> str:
    wanted = {name.lower() for name in names}
    for prop in ad.get("properties") or []:
        if not isinstance(prop, dict):
            continue
        label = str(prop.get("name") or prop.get("label") or "").lower()
        if label in wanted:
            return str(prop.get("value") or "").strip()
    return ""


def _image(ad: dict) -> str:
    images = ad.get("images") or ad.get("photos") or []
    if not images:
        return ""
    first = images[0]
    if isinstance(first, str):
        return first
    if isinstance(first, dict):
        return str(first.get("original") or first.get("url") or first.get("originalWebp") or "")
    return ""


def normalize_olx_ad(ad: dict) -> dict | None:
    if not isinstance(ad, dict):
        return None
    title = str(ad.get("subject") or ad.get("title") or "").strip()
    url = str(ad.get("friendlyUrl") or ad.get("url") or "").strip()
    if url.startswith("/"):
        url = "https://www.olx.com.br" + url
    if not title or "olx.com.br" not in url:
        return None
    location = ad.get("locationDetails") if isinstance(ad.get("locationDetails"), dict) else {}
    city = str(location.get("municipality") or location.get("city") or "").strip()
    uf = str(location.get("uf") or "").strip()
    place = " - ".join(part for part in (city, uf) if part) or str(ad.get("location") or "")
    year = _property(ad, "regdate", "year", "ano")
    return {
        "Nome do Carro": re.sub(r"\s+", " ", title),
        "Valor": format_brl(ad.get("priceValue") if ad.get("priceValue") not in (None, "") else ad.get("price")),
        "KM": format_km(_property(ad, "mileage", "quilometragem", "km")),
        "Localização": place,
        "Imagem": _image(ad),
        "Link": url.split("?")[0],
        "Portal": "OLX",
        "Ano": year[:4],
        "Câmbio": _property(ad, "gearbox", "cambio", "câmbio"),
        "Combustível": _property(ad, "fuel", "combustivel", "combustível"),
    }


def _unescape_json_string(value: str) -> str:
    try:
        return json.loads(f'"{value}"')
    except json.JSONDecodeError:
        return value.replace("\\n", "\n").replace('\\"', '"')


def details_from_olx_html(html: str) -> dict:
    """Read the description and property list from an OLX ad page."""
    text = html or ""
    description = ""
    for pattern in (r'"description"\s*:\s*"((?:\\.|[^"\\])*)"', r'\\"description\\"\s*:\s*\\"((?:\\\\.|[^"\\])*)\\"'):
        match = re.search(pattern, text)
        if match:
            description = _unescape_json_string(match.group(1))
            break
    description = re.sub(r"<[^>]+>", " ", description)
    description = re.sub(r"\s+", " ", description).strip()
    properties: dict[str, str] = {}
    for label, value in re.findall(r'"label"\s*:\s*"((?:\\.|[^"\\])*)"\s*,\s*"value"\s*:\s*"((?:\\.|[^"\\])*)"', text):
        properties[_unescape_json_string(label)] = _unescape_json_string(value)
    if not properties:
        for label, value in re.findall(r'\\"label\\"\s*:\s*\\"((?:\\\\.|[^"\\])*)\\"\s*,\s*\\"value\\"\s*:\s*\\"((?:\\\\.|[^"\\])*)\\"', text):
            properties[_unescape_json_string(label)] = _unescape_json_string(value)
    images = list(dict.fromkeys(re.findall(r"https://img\.olx\.com\.br/images/[^\s\"'\\]+\.jpg", text)))[:8]
    return {"descricao": description[:4000], "propriedades": properties, "imagens": images}


def listings_from_olx_html(html: str) -> list[dict]:
    cars = []
    seen = set()
    for blob in _flight_blobs(html):
        for ads in _ads_arrays(blob):
            for ad in ads:
                car = normalize_olx_ad(ad)
                if not car or car["Link"] in seen:
                    continue
                seen.add(car["Link"])
                cars.append(car)
    return cars
