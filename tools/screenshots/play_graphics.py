"""
Google Play graphics: the 512x512 app icon and a 1024x500 feature graphic per
listing language, next to the phone screenshots in store/play/<locale>/.

    python3 tools/screenshots/play_graphics.py

Run it after `run.py --play` (the feature graphic shows that language's home
screenshot). Renders local HTML with Playwright; no network.
"""

from __future__ import annotations

import base64
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PLAY = ROOT / "store/play"
FONTS = ROOT / "src/assets/fonts"
INTER = ROOT / "node_modules/@fontsource-variable/inter/files"

TAGLINE = {
    "cs-CZ": ("Směny, docházka a výkazy", "pro malé týmy"),
    "en-US": ("Shifts, clock-in and timesheets", "for small teams"),
    "sk": ("Zmeny, dochádzka a výkazy", "pre malé tímy"),
    "uk": ("Зміни, облік часу й табелі", "для невеликих команд"),
}

# The brand mark from public/favicon.svg (keep in sync).
MARK = """<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#818cf8"/><stop offset="1" stop-color="#4f46e5"/></linearGradient></defs><rect width="1024" height="1024" rx="230" fill="url(#g)"/><path d="M615 345A126 106 0 1 0 512 512A126 106 0 1 1 409 679" fill="none" stroke="#fff" stroke-width="108" stroke-linecap="round" stroke-linejoin="round"/></svg>"""


def data_url(path: Path, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()


def font_css() -> str:
    faces = [
        ("Satoshi", FONTS / "satoshi-900.woff2", "900", None),
        ("Satoshi", FONTS / "satoshi-700.woff2", "700", None),
        ("Inter", INTER / "inter-latin-wght-normal.woff2", "100 900", None),
        ("Inter", INTER / "inter-latin-ext-wght-normal.woff2", "100 900", "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"),
        ("Inter", INTER / "inter-cyrillic-wght-normal.woff2", "100 900", "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"),
    ]
    out = []
    for family, path, weight, urange in faces:
        rng = f"unicode-range:{urange};" if urange else ""
        out.append(f"@font-face{{font-family:'{family}';src:url({data_url(path, 'font/woff2')}) format('woff2');font-weight:{weight};{rng}}}")
    return "\n".join(out)


def feature_html(locale: str) -> str:
    line1, line2 = TAGLINE[locale]
    shot = data_url(PLAY / locale / "phone/1-home.png", "image/png")
    # Cyrillic has no Satoshi glyphs: use Inter for the whole headline there.
    display = "'Inter'" if locale == "uk" else "'Satoshi','Inter'"
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
{font_css()}
*{{margin:0;box-sizing:border-box}}
body{{width:1024px;height:500px;overflow:hidden;font-family:'Inter',sans-serif;
  background:radial-gradient(120% 140% at 0% 0%,#a5b4fc 0%,#6366f1 45%,#3730a3 100%);color:#fff;position:relative}}
.grain{{position:absolute;inset:0;background:radial-gradient(60% 80% at 85% 110%,rgba(255,255,255,.18),transparent 60%)}}
.copy{{position:absolute;left:64px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center}}
.brand{{display:flex;align-items:center;gap:16px;margin-bottom:28px}}
.brand svg{{width:64px;height:64px;filter:drop-shadow(0 8px 20px rgba(30,27,75,.35));border-radius:15px;outline:2px solid rgba(255,255,255,.5)}}
.brand span{{font-family:'Satoshi','Inter';font-weight:900;font-size:40px;letter-spacing:-.02em}}
h1{{font-family:{display};font-weight:900;font-size:40px;line-height:1.12;letter-spacing:-.02em}}
h1 em{{font-style:normal;color:#e0e7ff;font-weight:700}}
.phone{{position:absolute;right:70px;top:46px;width:300px;height:533px;border-radius:38px;padding:9px;
  background:#0f172a;box-shadow:0 30px 60px -12px rgba(30,27,75,.6),0 0 0 2px rgba(255,255,255,.15);transform:rotate(4deg)}}
.phone img{{width:100%;height:100%;border-radius:30px;object-fit:cover;object-position:top;display:block}}
</style></head><body><div class="grain"></div>
<div class="copy"><div class="brand">{MARK}<span>Shiftella</span></div>
<h1>{line1}<br><em>{line2}</em></h1></div>
<div class="phone"><img src="{shot}"></div>
</body></html>"""


def main() -> int:
    Image.open(ROOT / "assets/icon-only.png").convert("RGBA").resize((512, 512), Image.LANCZOS).save(PLAY / "icon-512.png", optimize=True)
    print("-> store/play/icon-512.png")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1024, "height": 500}, device_scale_factor=1)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("data:", "about:")) else r.abort())
        for locale in TAGLINE:
            page.set_content(feature_html(locale))
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(300)
            out = PLAY / locale / "feature-graphic.png"
            page.screenshot(path=out)
            # Play wants a 24-bit PNG or JPEG without alpha.
            Image.open(out).convert("RGB").save(out, optimize=True)
            print(f"-> {out.relative_to(ROOT)}")
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
