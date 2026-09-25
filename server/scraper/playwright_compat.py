"""Small synchronous Playwright adapter for the scraper's legacy browser API.

The scraper is intentionally kept synchronous because its six portal handlers
are synchronous. This module provides the small WebDriver-shaped surface they
use while the browser engine is Playwright.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import sys
import time
from types import SimpleNamespace
from typing import Any, Callable

from playwright.sync_api import Locator, TimeoutError as PlaywrightTimeoutError
from playwright.sync_api import sync_playwright


class By:
    CSS_SELECTOR = "css selector"
    TAG_NAME = "tag name"
    XPATH = "xpath"
    ID = "id"
    CLASS_NAME = "class name"


class Keys:
    ENTER = "\n"
    RETURN = "\n"
    TAB = "\t"
    ESCAPE = "Escape"
    BACKSPACE = "Backspace"
    CONTROL = "Control"
    DELETE = "Delete"


class BrowserOptions:
    def __init__(self):
        self.headless = True
        self.arguments: list[str] = []
        self.preferences: dict[str, Any] = {}
        self.user_agent: str | None = None

    def add_argument(self, argument: str):
        self.arguments.append(argument)

    def set_preference(self, name: str, value: Any):
        self.preferences[name] = value


ChromeOptions = BrowserOptions


try:
    _user_agent_offset = int(os.environ["SCRAPER_UA_ROTATION_OFFSET"])
except (KeyError, ValueError):
    _user_agent_offset = secrets.randbelow(2**31)
_user_agent_count = 0


def _default_user_agents(browser_version: str) -> list[str]:
    """Use the installed Chromium version and the host OS for coherent UA values."""
    version = browser_version.strip()
    if not re.fullmatch(r"\d+(?:\.\d+){3}", version):
        raise ValueError(f"Versão inesperada do Chromium: {browser_version!r}")

    if sys.platform == "win32":
        platform = "Windows NT 10.0; Win64; x64"
    elif sys.platform == "darwin":
        platform = "Macintosh; Intel Mac OS X 10_15_7"
    else:
        platform = "X11; Linux x86_64"

    major = version.split(".", 1)[0]
    versions = dict.fromkeys((f"{major}.0.0.0", version))
    return [
        f"Mozilla/5.0 ({platform}) AppleWebKit/537.36 "
        f"(KHTML, like Gecko) Chrome/{chrome_version} Safari/537.36"
        for chrome_version in versions
    ]


def _user_agent_pool(browser_version: str) -> list[str]:
    configured = os.getenv("SCRAPER_USER_AGENTS", "").strip()
    if not configured:
        return _default_user_agents(browser_version)

    try:
        candidates = json.loads(configured)
    except json.JSONDecodeError as exc:
        raise ValueError("SCRAPER_USER_AGENTS deve ser uma lista JSON de user-agents") from exc
    if not isinstance(candidates, list) or not candidates:
        raise ValueError("SCRAPER_USER_AGENTS deve conter ao menos um user-agent")
    pool = list(dict.fromkeys(
        value.strip() for value in candidates
        if isinstance(value, str) and value.strip() and not any(c in value for c in "\r\n")
    ))
    if len(pool) != len(candidates):
        raise ValueError("SCRAPER_USER_AGENTS contém valores vazios, repetidos ou inválidos")
    return pool


def next_user_agent(browser_version: str) -> str:
    global _user_agent_count
    pool = _user_agent_pool(browser_version)
    selected = pool[(_user_agent_offset + _user_agent_count) % len(pool)]
    _user_agent_count += 1
    return selected


def _selector(by: str, value: str) -> str:
    if by == By.XPATH:
        return value if value.startswith("xpath=") else f"xpath={value}"
    if by == By.TAG_NAME:
        return value
    if by == By.ID:
        return f"#{value}"
    if by == By.CLASS_NAME:
        return "." + value.replace(" ", ".")
    return value


class PlaywrightElement:
    def __init__(self, locator: Locator):
        self.locator = locator

    @property
    def text(self) -> str:
        return self.locator.inner_text()

    @property
    def tag_name(self) -> str:
        return self.locator.evaluate("element => element.tagName.toLowerCase()")

    def get_attribute(self, name: str):
        return self.locator.get_attribute(name)

    def is_displayed(self) -> bool:
        return self.locator.is_visible()

    def is_enabled(self) -> bool:
        return self.locator.is_enabled()

    def click(self):
        self.locator.click(force=True)

    def clear(self):
        self.locator.fill("")

    def send_keys(self, value: Any):
        text = str(value)
        self.locator.press(text) if text in {"\n", "\t", "Escape", "Backspace", "Delete"} else self.locator.fill(text)

    def find_element(self, by: str, value: str):
        loc = self.locator.locator(_selector(by, value)).first
        if loc.count() == 0:
            raise RuntimeError(f"Elemento não encontrado: {by}={value}")
        return PlaywrightElement(loc)

    def find_elements(self, by: str, value: str):
        loc = self.locator.locator(_selector(by, value))
        return [PlaywrightElement(loc.nth(index)) for index in range(loc.count())]


class _SwitchTo:
    def __init__(self, driver: "PlaywrightWebDriver"):
        self.driver = driver

    def window(self, handle):
        if handle not in self.driver.context.pages:
            raise RuntimeError("Janela Playwright não encontrada")
        self.driver.page = handle

    def default_content(self):
        self.driver.page = self.driver.context.pages[0]

    def frame(self, frame):
        raise NotImplementedError("Interação automática com CAPTCHA não é suportada")


class PlaywrightWebDriver:
    def __init__(self, headless: bool = True, options: Any = None):
        self._closed = False
        self._playwright = sync_playwright().start()
        launch_args = list(getattr(options, "arguments", []) or [])
        self.browser = self._playwright.chromium.launch(headless=headless, args=launch_args)
        self.user_agent = getattr(options, "user_agent", None) or next_user_agent(self.browser.version)
        self.context = self.browser.new_context(
            user_agent=self.user_agent,
            viewport={"width": 1920, "height": 1080},
            locale="pt-BR",
            timezone_id="America/Sao_Paulo",
            ignore_https_errors=True,
        )
        self.page = self.context.new_page()
        print(f"[BROWSER] User-Agent da sessão: {self.user_agent}", flush=True)
        self.page.set_default_navigation_timeout(30000)
        self.switch_to = _SwitchTo(self)

    @property
    def current_url(self) -> str:
        return self.page.url

    @property
    def title(self) -> str:
        return self.page.title()

    @property
    def page_source(self) -> str:
        return self.page.content()

    @property
    def window_handles(self):
        return list(self.context.pages)

    @property
    def current_window_handle(self):
        return self.page

    def set_window_size(self, width: int, height: int):
        self.page.set_viewport_size({"width": width, "height": height})

    def get(self, url: str):
        self.page.goto(url, wait_until="domcontentloaded", timeout=30000)
        self.page.wait_for_timeout(1500)

    def find_element(self, by: str, value: str):
        loc = self.page.locator(_selector(by, value)).first
        if loc.count() == 0:
            raise RuntimeError(f"Elemento não encontrado: {by}={value}")
        return PlaywrightElement(loc)

    def find_elements(self, by: str, value: str):
        loc = self.page.locator(_selector(by, value))
        return [PlaywrightElement(loc.nth(index)) for index in range(loc.count())]

    def execute_script(self, script: str, *args):
        if script.startswith("window.open"):
            new_page = self.context.new_page()
            if args:
                new_page.goto(str(args[0]), wait_until="domcontentloaded", timeout=60000)
            return None
        if script.startswith("window.close"):
            self.close()
            return None
        if args and isinstance(args[0], PlaywrightElement):
            element = args[0].locator
            if ".click" in script:
                element.click(force=True)
            elif ".scrollIntoView" in script:
                element.scroll_into_view_if_needed()
            elif "value = ''" in script:
                element.fill("")
            return None
        return self.page.evaluate(script)

    def back(self):
        self.page.go_back(wait_until="domcontentloaded", timeout=60000)

    def refresh(self):
        self.page.reload(wait_until="domcontentloaded", timeout=15000)

    def close(self):
        self.page.close()
        if self.context.pages:
            self.page = self.context.pages[0]

    def quit(self):
        if self._closed:
            return
        self._closed = True
        try:
            self.context.close()
            self.browser.close()
        finally:
            self._playwright.stop()


class _WebDriverFactory:
    @staticmethod
    def chromium(service=None, options=None):
        return PlaywrightWebDriver(headless=getattr(options, "headless", True), options=options)


webdriver = SimpleNamespace(chromium=_WebDriverFactory.chromium)


class WebDriverWait:
    def __init__(self, driver: PlaywrightWebDriver, timeout: float):
        self.driver = driver
        self.timeout = timeout

    def until(self, condition: Callable[[PlaywrightWebDriver], Any]):
        deadline = time.time() + self.timeout
        last_error = None
        while time.time() < deadline:
            try:
                result = condition(self.driver)
                if result:
                    return result
            except Exception as error:
                last_error = error
            time.sleep(0.2)
        raise PlaywrightTimeoutError(f"Condição não atendida em {self.timeout}s: {last_error}")


class EC:
    @staticmethod
    def presence_of_element_located(locator):
        def condition(driver):
            return driver.find_element(*locator)

        return condition

    @staticmethod
    def presence_of_all_elements_located(locator):
        def condition(driver):
            elements = driver.find_elements(*locator)
            return elements if elements else False

        return condition
