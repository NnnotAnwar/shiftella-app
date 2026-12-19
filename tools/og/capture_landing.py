"""Fresh Czech screenshots for the landing page (shiftella.app) and the link preview.

Starts the screenshot harness (fake Supabase, invented demo café in its tidy
"showcase" state, clock pinned to 10:30, owner Petra), then writes:

    public/landing/dashboard-{960,1600}.webp      Home on a 1280x800 laptop
    public/landing/mobile-home-framed-{360,720}.webp
                                                  Home on an iPhone (393x852 pt, the real
                                                  safe areas) as it opens, inside an
                                                  iPhone frame
    public/landing/rota-tablet-{960,1600}.webp    the roster grid on an iPad in landscape
                                                  (1194x834 pt), inside an iPad frame

The frames are tools/og/device.js (the promo video's), transparent around the
device. Then it re-renders public/og-image.png (tools/og/render_og.py).

    python3 tools/og/capture_landing.py

Needs Python 3 with playwright + Pillow (see tools/screenshots/README.md).
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "tools/screenshots"))
import capture  # noqa: E402  (the harness helpers: prefs, go, scroll_to_text)
from run import wait_for_port  # noqa: E402

PORT = int(os.environ.get("SCREENSHOT_PORT", "5199"))
BASE = f"http://127.0.0.1:{PORT}"
OUT = ROOT / "public/landing"
TMP = HERE / ".tmp"

LAPTOP = {"viewport": {"width": 1280, "height": 800}, "device_scale_factor": 2}
IPHONE = {
    "viewport": {"width": 393, "height": 852},
    "device_scale_factor": 3,
    "is_mobile": True,
    "has_touch": True,
    "user_agent": capture.MOBILE["user_agent"],
}
IPAD_LANDSCAPE = {
    "viewport": {"width": 1194, "height": 834},
    "device_scale_factor": 2,
    "has_touch": True,
    "user_agent": (
        "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
        "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    ),
}
# Status bar + home indicator, in pt: the app pads for them itself.
SAFE_IPHONE = {"top": 59, "bottom": 34, "left": 0, "right": 0}
SAFE_IPAD = {"top": 24, "bottom": 20, "left": 0, "right": 0}

FRAME_HTML = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="../device.css">
<style>html,body{margin:0;background:transparent} #stage{display:inline-block;padding:8px}
.dev{box-shadow:0 0 0 1.5px rgba(255,255,255,.10) inset,0 0 0 2px #05040d}</style></head>
<body><div id="stage"></div><script src="../device.js"></script><script>
const d = new Device('%KIND%', %SIZE%, %BYWIDTH%);
d.setClock('10:30', 'čt 10. 12.');
document.getElementById('stage').appendChild(d.root);
d.setSrc('%SRC%').then(() => { document.body.dataset.ready = '1'; });
</script></body></html>"""


def webp(im: Image.Image, name: str, widths: tuple[int, ...]) -> None:
    for w in widths:
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(OUT / f"{name}-{w}.webp", "WEBP", quality=86, method=6)
        print(f"  {name}-{w}.webp {w}x{h}")


def main() -> int:
    capture.TEXT = capture.UI_TEXT["cs"]
    TMP.mkdir(exist_ok=True)
    server = subprocess.Popen(
        ["corepack", "yarn", "vite", "--config", "tools/screenshots/vite.config.ts"],
        cwd=ROOT,
        env={**os.environ, "SCREENSHOT_PORT": str(PORT)},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_port(PORT)
        with sync_playwright() as p:
            b = p.chromium.launch()

            def context(opts: dict, safe: dict | None = None):
                ctx = b.new_context(locale="cs-CZ", timezone_id="Europe/Prague", color_scheme="light",
                                    reduced_motion="reduce", service_workers="block", **opts)
                ctx.add_init_script(capture.PREFS_SCRIPT.replace("%THEME%", "light").replace("%LANG%", "cs"))
                page = ctx.new_page()
                if safe:
                    ctx.new_cdp_session(page).send("Emulation.setSafeAreaInsetsOverride", {"insets": safe})
                return ctx, page

            # Laptop: Home.
            ctx, page = context(LAPTOP)
            capture.go(page, BASE, "/")
            page.screenshot(path=str(TMP / "dashboard.png"))
            ctx.close()

            # iPhone: Home as it opens (top of the screen, no scrolling).
            ctx, page = context(IPHONE, SAFE_IPHONE)
            capture.go(page, BASE, "/")
            page.screenshot(path=str(TMP / "phone-screen.png"))
            ctx.close()

            # iPad in landscape: the roster grid.
            ctx, page = context(IPAD_LANDSCAPE, SAFE_IPAD)
            capture.go(page, BASE, "/schedule")
            capture.scroll_to_text(page, capture.TEXT["brush"], offset=40)
            page.screenshot(path=str(TMP / "tablet-screen.png"))
            ctx.close()

            # The frames: a transparent page with the device; screenshot of just the device.
            def frame(kind: str, size: int, by_width: bool, src: str, out: str) -> None:
                ctx = b.new_context(viewport={"width": 1800, "height": 1700}, device_scale_factor=2)
                page = ctx.new_page()
                html = (FRAME_HTML.replace("%KIND%", kind).replace("%SIZE%", str(size))
                        .replace("%BYWIDTH%", "true" if by_width else "false").replace("%SRC%", (TMP / src).as_uri()))
                (TMP / "frame.html").write_text(html)  # loads ../device.js + ../device.css
                page.goto((TMP / "frame.html").as_uri())
                page.wait_for_function("document.body.dataset.ready === '1'")
                page.locator("#stage").screenshot(path=str(TMP / out), omit_background=True)
                ctx.close()

            frame("iphone", 800, False, "phone-screen.png", "phone.png")
            frame("ipadL", 820, True, "tablet-screen.png", "tablet.png")
            b.close()

        webp(Image.open(TMP / "dashboard.png").convert("RGB"), "dashboard", (960, 1600))
        webp(Image.open(TMP / "phone.png").convert("RGBA"), "mobile-home-framed", (360, 720))
        webp(Image.open(TMP / "tablet.png").convert("RGBA"), "rota-tablet", (960, 1600))
    finally:
        server.terminate()
        server.wait(timeout=10)

    return subprocess.call([sys.executable, str(HERE / "render_og.py")])


if __name__ == "__main__":
    sys.exit(main())
