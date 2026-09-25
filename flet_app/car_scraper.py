"""Compatibility entrypoint for the Flet app.

The maintained scraper lives in ``server/scraper/car_scraper.py`` so the web
and desktop applications execute the same Playwright implementation.
"""

from __future__ import annotations

import runpy
import sys
from pathlib import Path


SCRAPER_PATH = Path(__file__).resolve().parents[1] / "server" / "scraper" / "car_scraper.py"
SCRAPER_DIR = str(SCRAPER_PATH.parent)
if SCRAPER_DIR not in sys.path:
    sys.path.insert(0, SCRAPER_DIR)


if __name__ == "__main__":
    runpy.run_path(str(SCRAPER_PATH), run_name="__main__")
