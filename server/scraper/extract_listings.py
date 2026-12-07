"""Pure parsers for portal listings.

The browser scrapers call these helpers so price, year, mileage and links
can be tested without opening a page.
"""

from __future__ import annotations

import json
import re
from html import unescape

from filter_urls import loose_int


def normalize_km(value) -> str:
    """Return '<digits> km', or '' when the text is not a mileage.

    A bare model year such as '2018' is not a mileage. Thousand separators
    may be dots or commas: '180.000 km' and '55,086 km' are both 180000/55086.
    """
    if value is None:
        return ""
    text = str(value).replace("\xa0", " ").strip()
    if not text or text.lower() in {"n/a", "na", "-", "km"}:
        return ""
    match = re.search(r"(\d[\d.\s,]*)\s*km\b", text, flags=re.I)
    if match:
        raw = match.group(1)
    elif re.fullmatch(r"(?:19|20)\d{2}", text):
        return ""
    else:
        raw = text
    digits = re.sub(r"\D", "", raw)
    if not digits:
        return ""
    # A 4-digit year with no 'km' unit is not mileage.
    if not match and re.fullmatch(r"(?:19|20)\d{2}", digits):
        return ""
    return f"{int(digits)} km"


def format_brl(value) -> str:
    amount = loose_int(value)
    if amount <= 0:
        return ""
    grouped = f"{amount:,}".replace(",", ".")
    return f"R$ {grouped}"


def year_from_text(value) -> str:
    if not value:
        return ""
    match = re.search(r"\b((?:19|20)\d{2})\b", str(value))
    return match.group(1) if match else ""


def doors_from_title(title: str) -> str:
    """Door count encoded as '2P' or '4 portas'. Ambiguous titles return ''."""
    if not title:
        return ""
    tokens = list(dict.fromkeys(re.findall(r"\b([2-5])\s*P\b", title, flags=re.I)))
    if len(tokens) == 1:
        return tokens[0]
    if len(tokens) > 1:
        return ""
    match = re.search(r"\b([2-5])\s+portas?\b", title, flags=re.I)
    return match.group(1) if match else ""


def year_from_webmotors_url(url: str) -> str:
    """Model year from /4-portas/2025/id or /4-portas/2022-2023/id.

    A range is fabrication/model year. The model year is the later one.
    """
    match = re.search(
        r"/\d-portas/((?:19|20)\d{2}(?:-(?:19|20)\d{2})?)/\d+",
        url or "",
    )
    if not match:
        return ""
    years = re.findall(r"(?:19|20)\d{2}", match.group(1))
    return years[-1] if years else ""


def doors_from_webmotors_url(url: str) -> str:
    match = re.search(r"/(\d)-portas/", url or "")
    return match.group(1) if match else ""


def choose_price_amount(values) -> str:
    """Pick the real asking price when a card also shows a smaller installment."""
    best = ""
    best_amount = -1
    for value in values or []:
        amount = loose_int(value)
        if amount > best_amount:
            best_amount = amount
            best = str(value).strip()
    if best_amount <= 0:
        return ""
    return format_brl(best_amount)


def classify_detail_labels(labels) -> dict:
    """OLX card chips are not in a fixed order. The first chip is often the year."""
    result = {"km": "", "ano": "", "combustivel": "", "cambio": ""}
    for label in labels or []:
        text = str(label or "").replace("\xa0", " ").strip()
        if not text:
            continue
        if re.search(r"km\b", text, flags=re.I) and not result["km"]:
            result["km"] = normalize_km(text)
            continue
        if re.fullmatch(r"(?:19|20)\d{2}", text) and not result["ano"]:
            result["ano"] = text
            continue
        if re.search(r"\b(flex|gasolina|diesel|alcool|álcool|h[ií]brido|el[eé]trico)\b", text, flags=re.I) and not result["combustivel"]:
            result["combustivel"] = text
            continue
        if re.search(r"\b(manual|autom[aá]tico|semi-autom[aá]tico|automatizado|cvt)\b", text, flags=re.I) and not result["cambio"]:
            result["cambio"] = text
    return result


def assign_km_and_place(parts) -> tuple[str, str]:
    """Do not assume the first detail is the city and the second is the mileage."""
    km = ""
    place = ""
    for part in parts or []:
        text = str(part or "").strip()
        if not text:
            continue
        if re.search(r"km\b", text, flags=re.I) and not km:
            km = normalize_km(text)
            continue
        if not place:
            place = text
    return km, place


def apply_title_specs(dado: dict) -> dict:
    """Fill year, doors and mileage from the title when the scraped field is wrong."""
    name = str(dado.get("Nome do Carro") or "")
    doors = doors_from_title(name)
    if doors:
        dado["Portas"] = doors
        dado["portas"] = doors
    if not str(dado.get("Ano") or "").strip():
        year = year_from_text(name)
        if year:
            dado["Ano"] = year

    raw_km = dado.get("KM") or dado.get("km") or dado.get("Quilometragem") or ""
    km = normalize_km(raw_km)
    if km:
        dado["KM"] = dado["km"] = dado["Quilometragem"] = dado["quilometragem"] = km
    elif re.fullmatch(r"(?:19|20)\d{2}", str(raw_km).strip()):
        if not str(dado.get("Ano") or "").strip():
            dado["Ano"] = str(raw_km).strip()
        dado["KM"] = dado["km"] = ""
    return dado


def _visible_html(html: str) -> str:
    text = re.sub(r"<script[\s\S]*?</script>", " ", html or "", flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return text


def _json_ld_objects(html: str) -> list:
    objects = []
    for block in re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>([\s\S]*?)</script>',
        html or "",
        flags=re.I,
    ):
        raw = unescape(block).strip()
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, list):
            objects.extend(item for item in parsed if isinstance(item, dict))
        elif isinstance(parsed, dict):
            objects.append(parsed)
            graph = parsed.get("@graph")
            if isinstance(graph, list):
                objects.extend(item for item in graph if isinstance(item, dict))
    return objects


def _price_from_json_ld(objects) -> str:
    for obj in objects:
        offers = obj.get("offers")
        candidates = offers if isinstance(offers, list) else [offers]
        for offer in candidates:
            if isinstance(offer, dict) and offer.get("price") not in (None, ""):
                formatted = format_brl(offer.get("price"))
                if formatted:
                    return formatted
    return ""


def _meta_content(html: str, prop: str) -> str:
    patterns = [
        rf'<meta[^>]+(?:property|name)=["\']{prop}["\'][^>]+content=["\']([^"\']+)["\']',
        rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{prop}["\']',
    ]
    for pattern in patterns:
        match = re.search(pattern, html or "", flags=re.I)
        if match:
            return unescape(match.group(1)).strip()
    return ""


def extract_listing_facts(html: str) -> dict:
    """Read price, year, mileage and doors without taking the first number on the page."""
    visible = _visible_html(html or "")
    title = ""
    heading = re.search(r"<h1[^>]*>([\s\S]*?)</h1>", visible, flags=re.I)
    if heading:
        title = unescape(re.sub(r"<[^>]+>", " ", heading.group(1)))
        title = re.sub(r"\s+", " ", title).strip()

    objects = _json_ld_objects(html or "")
    price = _price_from_json_ld(objects) or format_brl(_meta_content(html or "", "product:price:amount"))
    if not price:
        amounts = re.findall(r"R\$\s*[\d.]+(?:,\d{2})?", visible, flags=re.I)
        price = choose_price_amount(amounts)

    year = year_from_text(title)
    if not year:
        labeled = re.search(
            r"\bano(?:\s+do\s+modelo)?\b[^0-9]{0,40}((?:19|20)\d{2})",
            visible,
            flags=re.I,
        )
        if labeled:
            year = labeled.group(1)
    if not year:
        for obj in objects:
            year = year_from_text(obj.get("vehicleModelDate") or obj.get("modelDate") or "")
            if year:
                break

    km_match = re.search(
        r"quil[oô]metr(?:agem)?[^0-9]{0,40}(\d[\d.\s,]*\s*km)",
        visible,
        flags=re.I,
    )
    if km_match:
        km = normalize_km(km_match.group(1))
    else:
        km_values = re.findall(r"\d[\d.\s,]*\s*km\b", visible, flags=re.I)
        km = normalize_km(max(km_values, key=lambda item: loose_int(item), default=""))

    doors = doors_from_title(title)
    if not doors:
        labeled_doors = re.search(r"\bportas?\b[^0-9]{0,20}([2-5])\b", visible, flags=re.I)
        if labeled_doors:
            doors = labeled_doors.group(1)

    description = _meta_content(html or "", "description") or _meta_content(html or "", "og:description")
    return {
        "nome": title,
        "valor": price,
        "ano": year,
        "quilometragem": km,
        "portas": doors,
        "descricao": description,
    }


def extract_olx_ad_links(html: str) -> list[str]:
    """Keep OLX ad URLs, including state subdomains such as mg.olx.com.br."""
    found = []
    for href in re.findall(r'href=["\']([^"\']+)["\']', html or "", flags=re.I):
        url = href.strip()
        if url.startswith("//"):
            url = "https:" + url
        elif url.startswith("/"):
            url = "https://www.olx.com.br" + url
        if not re.search(r"https?://(?:[\w.-]+\.)?olx\.com\.br/", url, flags=re.I):
            continue
        path = url.split("?")[0].split("#")[0].rstrip("/")
        if "/autos-e-pecas/" not in path and "/autos/" not in path:
            continue
        if not re.search(r"-\d{6,}$", path):
            continue
        if path not in found:
            found.append(path)
    return found


def extract_ml_ad_links(html: str) -> list[str]:
    """Keep Mercado Livre vehicle ads and skip menu, login and category links."""
    found = []
    for href in re.findall(r'href=["\']([^"\']+)["\']', html or "", flags=re.I):
        if "mercadolivre.com.br" not in href and "mercadolibre.com" not in href:
            continue
        if not re.search(r"MLB-?\d{6,}", href, flags=re.I):
            continue
        clean = href.split("?")[0].split("#")[0]
        if clean not in found:
            found.append(clean)
    return found


def extract_webmotors_listings(html: str, cidade: str = "") -> list[dict]:
    """Read the server-rendered catalog. The card test ids are not in the HTML."""
    cars = []
    seen = set()
    match = re.search(r'<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', html or "", flags=re.I)
    items = []
    if match:
        try:
            payload = json.loads(match.group(1))
            catalog = (
                payload.get("props", {})
                .get("pageProps", {})
                .get("catalogProps")
                or {}
            )
            items = catalog.get("items") or []
        except json.JSONDecodeError:
            items = []

    if not items:
        for obj in _json_ld_objects(html or ""):
            elements = obj.get("itemListElement") or []
            for element in elements:
                item = element.get("item") if isinstance(element, dict) else None
                if isinstance(item, dict) and item.get("name"):
                    items.append(item)

    for item in items:
        offers = item.get("offers") or {}
        if isinstance(offers, list):
            offers = offers[0] if offers else {}
        url = ""
        if isinstance(offers, dict):
            url = offers.get("url") or ""
        name = str(item.get("name") or "").strip()
        if not name or not url or url in seen:
            continue
        seen.add(url)
        images = item.get("image") or []
        if isinstance(images, list):
            image = images[0] if images else ""
        else:
            image = images or ""
        price = ""
        if isinstance(offers, dict):
            price = format_brl(offers.get("price"))
        year = year_from_webmotors_url(url) or year_from_text(name)
        doors = doors_from_webmotors_url(url) or doors_from_title(name)
        cars.append(
            {
                "Nome do Carro": name,
                "Valor": price,
                "KM": "",
                "Ano": year,
                "Portas": doors,
                "Localização": cidade or "",
                "Imagem": image,
                "Link": url,
                "Portal": "Webmotors",
            }
        )
    return cars
