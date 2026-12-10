"""
Google Play graphics: the 512x512 app icon and a 1024x500 feature graphic per
listing language, next to the phone screenshots in store/play/<locale>/.

    python3 tools/screenshots/play_graphics.py

Run it after `run.py --feature --lang <l> --out store/play/<locale>` (the
feature graphic shows that language's 9:19.5 home screen, feature-home.png). Renders local HTML with Playwright; no network.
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
    shot = data_url(PLAY / locale / "feature-home.png", "image/png")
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
/* A whole phone, tilted a little: bezel, side buttons, status bar with a
   punch-hole camera, the full home screen and the gesture bar under the app's
   own bottom menu. The screen is sized to the 9:19.5 shot (186 px wide = 403 px
   of app + 20 px status bar + 12 px gesture bar) and is its own clipping box,
   so the app never crosses the bezel. Rendered at 2x so the tilted edges stay
   smooth; the whole device stays inside the banner. */
.phone{{position:absolute;right:118px;top:21px;width:204px;height:453px;border-radius:34px;padding:9px;transform:rotate(5deg);
  background:linear-gradient(150deg,#475569 0%,#0f172a 22%,#020617 60%,#1e293b 100%);
  box-shadow:0 28px 50px -18px rgba(30,27,75,.75),0 8px 18px -6px rgba(30,27,75,.4),
    inset 0 0 0 1.5px rgba(255,255,255,.28),inset 0 0 0 3px #020617}}
.btn{{position:absolute;right:-3px;width:4px;border-radius:0 3px 3px 0;background:linear-gradient(90deg,#0f172a,#475569)}}
.btn.power{{top:100px;height:40px}}
.btn.vol{{top:156px;height:66px}}
.screen{{position:relative;width:100%;height:100%;border-radius:26px;overflow:hidden;background:#f8fafc;isolation:isolate;display:flex;flex-direction:column}}
.status{{flex:none;height:20px;display:flex;align-items:center;justify-content:space-between;padding:0 15px 0 17px;
  font:600 9px/1 'Inter';color:#0f172a;background:#f8fafc}}
.status svg{{height:7.5px;display:block}}
.icons{{display:flex;gap:4px;align-items:center}}
.cam{{position:absolute;top:5px;left:50%;width:9.5px;height:9.5px;margin-left:-4.75px;border-radius:50%;
  background:radial-gradient(circle at 35% 35%,#334155 0 18%,#020617 45%);box-shadow:0 0 0 1.5px #0b1120}}
.screen img{{width:100%;display:block;flex:none}}
.navbar{{flex:none;height:12px;display:flex;align-items:center;justify-content:center;background:#f8fafc}}
.navbar i{{width:66px;height:3px;border-radius:2px;background:rgba(15,23,42,.5)}}
</style></head><body><div class="grain"></div>
<div class="copy"><div class="brand">{MARK}<span>Shiftella</span></div>
<h1>{line1}<br><em>{line2}</em></h1></div>
<div class="phone"><span class="btn power"></span><span class="btn vol"></span><div class="screen"><div class="cam"></div><div class="status"><span>10:30</span><span class="icons">
<svg viewBox="0 0 16 11"><path d="M1 10h2V7H1zM5 10h2V5H5zM9 10h2V3H9zM13 10h2V1h-2z" fill="#0f172a"/></svg>
<svg viewBox="0 0 14 11"><path d="M7 10.5 0.6 4a9 9 0 0 1 12.8 0z" fill="#0f172a"/></svg>
<svg viewBox="0 0 22 11"><rect x=".75" y=".75" width="18" height="9.5" rx="2.5" fill="none" stroke="#0f172a" stroke-width="1.5"/><rect x="2.5" y="2.5" width="12" height="6" rx="1.2" fill="#0f172a"/><rect x="20" y="3.5" width="1.6" height="4" rx=".8" fill="#0f172a"/></svg>
</span></div><img src="{shot}"><div class="navbar"><i></i></div></div></div>
</body></html>"""


def main() -> int:
    Image.open(ROOT / "assets/icon-only.png").convert("RGBA").resize((512, 512), Image.LANCZOS).save(PLAY / "icon-512.png", optimize=True)
    print("-> store/play/icon-512.png")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1024, "height": 500}, device_scale_factor=2)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("data:", "about:")) else r.abort())
        for locale in TAGLINE:
            page.set_content(feature_html(locale))
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(300)
            out = PLAY / locale / "feature-graphic.png"
            page.screenshot(path=out)
            # Rendered at 2x for smooth edges; Play wants 1024x500, 24-bit, no alpha.
            Image.open(out).convert("RGB").resize((1024, 500), Image.LANCZOS).save(out, optimize=True)
            print(f"-> {out.relative_to(ROOT)}")
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
