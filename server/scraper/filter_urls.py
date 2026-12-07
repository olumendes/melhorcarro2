"""URL pieces shared by the portal scrapers.

Kept separate from car_scraper so the filter rules can be tested without
starting a browser.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import date


def slugify(value: str) -> str:
    if not value:
        return ""
    text = str(value).strip().lower()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = re.sub(r"[^a-z0-9\s-]", "", text)
    text = re.sub(r"\s+", "-", text)
    text = re.sub(r"-+", "-", text)
    return text.strip("-")


def loose_int(value, default: int = 0) -> int:
    """Parse prices, km and years written as 20000, 20.000 or R$ 20.000."""
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(round(value))
    text = str(value).strip()
    if not text:
        return default
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", text):
        text = text.replace(".", "")
    elif re.fullmatch(r"\d{1,3}(,\d{3})+", text):
        text = text.replace(",", "")
    else:
        text = re.sub(r"[^0-9]", "", text)
    return int(text) if text else default


def pick(filters: dict, *keys):
    for key in keys:
        if key in filters and filters.get(key) not in (None, ""):
            return filters.get(key)
    return None


def olx_location_suffix(cidade: str = "", cidade_uf: str = "") -> str:
    """Location tail for an OLX cars URL, without a leading slash.

    Belo Horizonte and its metropolitan subcities keep the existing region URL.
    Other states use estado-{uf}/{cidade}-e-regiao.
    """
    slug = slugify(cidade) or "belo-horizonte"
    if slug == "bh":
        slug = "belo-horizonte"
    uf = (slugify(cidade_uf).split("-")[0] if cidade_uf else "") or "mg"
    if uf == "mg":
        sub = "" if slug == "belo-horizonte" else f"/grande-belo-horizonte/{slug}"
        return f"estado-mg/belo-horizonte-e-regiao{sub}"
    return f"estado-{uf}/{slug}-e-regiao"


_UF_TO_STATE = {
    "mg": "Minas Gerais",
    "sp": "São Paulo",
    "rj": "Rio de Janeiro",
    "es": "Espírito Santo",
    "pr": "Paraná",
    "rs": "Rio Grande do Sul",
    "ba": "Bahia",
    "sc": "Santa Catarina",
    "df": "Distrito Federal",
    "go": "Goiás",
}
_STATE_TO_UF = {
    "minas-gerais": "mg",
    "sao-paulo": "sp",
    "rio-de-janeiro": "rj",
    "espirito-santo": "es",
    "parana": "pr",
}


def webmotors_location(cidade_uf: str, cidade: str) -> tuple[str, str]:
    """Return (path segment, estadocidade) for a Webmotors search."""
    cidade_uf_in = (cidade_uf or "mg-belo-horizonte").strip().lower()
    uf = (cidade_uf_in.split("-")[0] or "mg").lower()
    city_slug = slugify(cidade or "")
    if city_slug in _STATE_TO_UF:
        uf = _STATE_TO_UF[city_slug]
        city_slug = ""
    if city_slug == "bh":
        city_slug = "belo-horizonte"
    cidade_path = f"{uf}-{city_slug}" if city_slug else uf
    state_name = _UF_TO_STATE.get(uf, uf.upper())
    if city_slug:
        estadocidade = f"{state_name}-{city_slug.replace('-', ' ').title()}"
    else:
        estadocidade = state_name
    return cidade_path, estadocidade


def mercado_livre_ranges(filters: dict, current_year: int | None = None) -> dict:
    """Build Mercado Livre path tokens without collapsing open ranges.

    A missing maximum year used to be encoded as 0 (_YearRange_2014-0), which
    drops every current car. A minimum price without a maximum used to become
    a single price (_PriceRange_50000-50000).
    """
    year_now = current_year or date.today().year
    preco_min = loose_int(pick(filters, "precoMin", "preco_min"))
    preco_max = loose_int(pick(filters, "precoMax", "preco_max"))
    km_min = loose_int(pick(filters, "kmMin", "km_min"))
    km_max = loose_int(pick(filters, "kmMax", "km_max"))
    ano_min = loose_int(pick(filters, "anoMin", "ano_min"))
    ano_max = loose_int(pick(filters, "anoMax", "ano_max"))

    if preco_min and preco_max and preco_min > preco_max:
        preco_min, preco_max = preco_max, preco_min

    tokens: list[str] = []
    has_price = bool(preco_min or preco_max)
    price_min_val = preco_min
    price_max_val = preco_max
    if has_price:
        hi_token = preco_max if preco_max else 99_999_999
        tokens.append(f"_PriceRange_{preco_min}-{hi_token}")

    has_km = bool(km_min or km_max)
    km_min_val = km_min
    km_max_val = km_max if km_max else 999_999
    if has_km:
        lo = km_min
        hi = km_max_val
        if km_max and lo > km_max:
            lo, hi = km_max, lo
            km_min_val = lo
            km_max_val = hi
        tokens.append(f"_KILOMETERS_{lo}km-{hi}km")

    has_year = bool(ano_min or ano_max)
    if has_year:
        lo = ano_min or 1900
        hi = ano_max or year_now
        if lo > hi:
            lo, hi = hi, lo
        ano_min = lo
        ano_max = hi
        tokens.append(f"_YearRange_{lo}-{hi}")

    return {
        "tokens": tokens,
        "has_price": has_price,
        "has_km": has_km,
        "has_year": has_year,
        "preco_min": preco_min,
        "preco_max": preco_max,
        "price_min_val": price_min_val,
        "price_max_val": price_max_val,
        "km_min": km_min,
        "km_max": km_max,
        "km_min_val": km_min_val,
        "km_max_val": km_max_val,
        "ano_min": ano_min,
        "ano_max": ano_max,
    }


_CITY_META = {
    "bh": ("mg", "minas-gerais", "2700"),
    "belo-horizonte": ("mg", "minas-gerais", "2700"),
    "contagem": ("mg", "minas-gerais", "2922"),
    "ibirite": ("mg", "minas-gerais", "3148"),
    "betim": ("mg", "minas-gerais", "2707"),
    "nova-lima": ("mg", "minas-gerais", "3422"),
    "sabara": ("mg", "minas-gerais", "3666"),
    "santa-luzia": ("mg", "minas-gerais", "3691"),
    "joao-monlevade": ("mg", "minas-gerais", "3246"),
    "sao-paulo": ("sp", "sao-paulo", ""),
    "campinas": ("sp", "sao-paulo", ""),
    "rio-de-janeiro": ("rj", "rio-de-janeiro", ""),
    "curitiba": ("pr", "parana", ""),
    "porto-alegre": ("rs", "rio-grande-do-sul", ""),
    "salvador": ("ba", "bahia", ""),
    "fortaleza": ("ce", "ceara", ""),
    "recife": ("pe", "pernambuco", ""),
    "brasilia": ("df", "distrito-federal", ""),
    "goiania": ("go", "goias", ""),
    "manaus": ("am", "amazonas", ""),
    "belem": ("pa", "para", ""),
    "vitoria": ("es", "espirito-santo", ""),
    "florianopolis": ("sc", "santa-catarina", ""),
}


def location_fields(cidade: str) -> dict:
    """Derived slugs so one city input reaches every portal."""
    typed = cidade or ""
    slug = slugify(typed)
    if not slug:
        return {
            "cidade": typed,
            "cidadeUf": "mg-belo-horizonte",
            "cidade_uf": "mg-belo-horizonte",
            "cidadeMl": "belo-horizonte-minas-gerais",
            "cidade_ml": "belo-horizonte-minas-gerais",
            "cidadeCodigo": "2700",
            "cidade_codigo": "2700",
        }
    city = "belo-horizonte" if slug == "bh" else slug
    meta = _CITY_META.get(slug)
    if meta is None:
        uf, state_slug, code = "mg", "minas-gerais", ""
    else:
        uf, state_slug, code = meta
    uf_slug = f"{uf}-{city}"
    ml_slug = f"{city}-{state_slug}"
    return {
        "cidade": typed,
        "cidadeUf": uf_slug,
        "cidade_uf": uf_slug,
        "cidadeMl": ml_slug,
        "cidade_ml": ml_slug,
        "cidadeCodigo": code,
        "cidade_codigo": code,
    }
