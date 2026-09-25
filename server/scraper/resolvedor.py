import time
from typing import Any, Dict, Tuple

try:
    from .playwright_compat import By
except ImportError:
    try:
        from playwright_compat import By
    except ImportError:
        from server.scraper.playwright_compat import By

DEFAULT_CAPTCHA_TIMEOUT = 180


def _find_elements(driver, selector: str):
    try:
        return driver.find_elements(By.CSS_SELECTOR, selector)
    except Exception:
        try:
            return driver.find_elements_by_css_selector(selector)
        except Exception:
            return []


def _find_element(driver, by, value):
    try:
        return driver.find_element(by, value)
    except Exception:
        return None


def normalize_captcha_options(filtros: Dict[str, Any]) -> Tuple[bool, int]:
    """Normalize CAPTCHA settings from user filters."""
    if not isinstance(filtros, dict):
        return False, DEFAULT_CAPTCHA_TIMEOUT

    manual = bool(filtros.get("manualCaptcha", filtros.get("manual_captcha", False)))

    try:
        timeout = int(
            filtros.get(
                "captchaTimeout",
                filtros.get("captcha_timeout", DEFAULT_CAPTCHA_TIMEOUT),
            )
        )
    except (TypeError, ValueError):
        timeout = DEFAULT_CAPTCHA_TIMEOUT

    timeout = max(30, min(900, timeout))
    return manual, timeout


def simple_captcha_present(driver) -> bool:
    """Return True when the page still looks like a human verification challenge."""
    try:
        current_url = (driver.current_url or "").lower()
        title = (driver.title or "").lower()
        if any(marker in current_url for marker in ("/challenge", "captcha", "cf_chl")):
            return True
        if any(marker in title for marker in ("captcha", "verificacao de seguranca", "security check")):
            return True

        selectors = (
            "iframe[src*='recaptcha']",
            "iframe[title*='recaptcha' i]",
            "iframe[src*='hcaptcha']",
            ".g-recaptcha",
            ".h-captcha",
            "#cf-chl-widget",
            "form[action*='challenge']",
            "#recaptcha-anchor",
            "input[type='checkbox'][aria-label*='recaptcha' i]",
        )
        for selector in selectors:
            for element in _find_elements(driver, selector):
                try:
                    if element.is_displayed():
                        return True
                except Exception:
                    continue

        try:
            body_el = _find_element(driver, By.TAG_NAME, "body")
            body_text = (body_el.text if body_el else "").lower()
            challenge_markers = (
                "nao sou um robo",
                "verifique se voce e humano",
                "confirme que voce e humano",
                "complete o captcha",
                "verify you are human",
                "checking your browser",
            )
            if any(marker in body_text for marker in challenge_markers):
                return True
        except Exception:
            pass
    except Exception:
        return False

    return False


def resolve_captcha_for_driver(driver, portal: str, timeout_seconds: int = DEFAULT_CAPTCHA_TIMEOUT) -> bool:
    """Wait for a human to complete a challenge in the visible Playwright page.

    CAPTCHA interaction is intentionally manual. The browser remains under the
    user's control and the scraper resumes only after the challenge disappears.
    """
    deadline = time.time() + max(5, timeout_seconds)
    try:
        while time.time() < deadline:
            if not simple_captcha_present(driver):
                return True
            time.sleep(1)
    except Exception:
        pass

    return False
