"""Fresh Czech screenshots for the landing page (shiftella.app) and the link preview.

Starts the screenshot harness (fake Supabase, invented demo café, clock pinned to
10:30, owner Petra), then writes:

    public/landing/dashboard-{960,1600}.webp      Home on a 1280x800 laptop
    public/landing/rota-{960,1600}.webp           the roster grid, same size
    public/landing/mobile-home-framed-{360,720}.webp
                                                  Home on an iPhone (393x852 pt, the real
                                                  safe areas) inside an iPhone frame
                                                  (tools/og/device.js, the promo video's),
                                                  transparent around the device

and then re-renders public/og-image.png (tools/og/render_og.py) from them.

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
import capture  # noqa: E402  (the harness helpers: prefs, settle, go, scroll_to_text)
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
# iPhone 15: status bar 59 pt, home indicator 34 pt — the app pads for them itself.
SAFE_AREA = {"top": 59, "bottom": 34, "left": 0, "right": 0}

FRAME_HTML = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="../device.css">
<style>html,body{margin:0;background:transparent} #stage{display:inline-block;padding:6px}
.dev{box-shadow:0 0 0 1.5px rgba(255,255,255,.10) inset,0 0 0 2px #05040d}</style></head>
<body><div id="stage"></div><script src="../device.js"></script><script>
const d = new Device('iphone', %HEIGHT%);
d.setClock('10:30');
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

            def context(opts: dict):
                ctx = b.new_context(locale="cs-CZ", timezone_id="Europe/Prague", color_scheme="light",
                                    reduced_motion="reduce", service_workers="block", **opts)
                ctx.add_init_script(capture.PREFS_SCRIPT.replace("%THEME%", "light").replace("%LANG%", "cs"))
                return ctx

            # Laptop: Home and the roster grid.
            ctx = context(LAPTOP)
            page = ctx.new_page()
            capture.go(page, BASE, "/")
            page.screenshot(path=str(TMP / "dashboard.png"))
            capture.go(page, BASE, "/schedule")
            capture.scroll_to_text(page, capture.TEXT["brush"])
            page.screenshot(path=str(TMP / "rota.png"))
            ctx.close()

            # iPhone with its safe areas, so nothing sits under the island or the home bar.
            ctx = context(IPHONE)
            page = ctx.new_page()
            ctx.new_cdp_session(page).send("Emulation.setSafeAreaInsetsOverride", {"insets": SAFE_AREA})
            capture.go(page, BASE, "/")
            page.screenshot(path=str(TMP / "phone-screen.png"))
            ctx.close()

            # The frame: a transparent page with the device, screenshot of just the device.
            ctx = b.new_context(viewport={"width": 900, "height": 1700}, device_scale_factor=2)
            page = ctx.new_page()
            html = FRAME_HTML.replace("%HEIGHT%", "800").replace("%SRC%", (TMP / "phone-screen.png").as_uri())
            # .tmp/frame.html loads ../device.js and ../device.css (next to this script).
            (TMP / "frame.html").write_text(html)
            page.goto((TMP / "frame.html").as_uri())
            page.wait_for_function("document.body.dataset.ready === '1'")
            page.locator("#stage").screenshot(path=str(TMP / "phone.png"), omit_background=True)
            ctx.close()
            b.close()

        webp(Image.open(TMP / "dashboard.png").convert("RGB"), "dashboard", (960, 1600))
        webp(Image.open(TMP / "rota.png").convert("RGB"), "rota", (960, 1600))
        webp(Image.open(TMP / "phone.png").convert("RGBA"), "mobile-home-framed", (360, 720))
    finally:
        server.terminate()
        server.wait(timeout=10)

    return subprocess.call([sys.executable, str(HERE / "render_og.py")])


if __name__ == "__main__":
    sys.exit(main())
