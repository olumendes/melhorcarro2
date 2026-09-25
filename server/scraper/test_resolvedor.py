import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODULE_PATH = ROOT / "resolvedor.py"

spec = importlib.util.spec_from_file_location("resolvedor_module", MODULE_PATH)
resolvedor = importlib.util.module_from_spec(spec)

assert spec is not None and spec.loader is not None
spec.loader.exec_module(resolvedor)


def test_normalize_captcha_options_uses_manual_mode_and_timeout():
    filters = {"manualCaptcha": True, "captchaTimeout": 240}
    manual, timeout = resolvedor.normalize_captcha_options(filters)

    assert manual is True
    assert timeout == 240


def test_normalize_captcha_options_defaults_when_missing():
    filters = {}
    manual, timeout = resolvedor.normalize_captcha_options(filters)

    assert manual is False
    assert timeout == 180
