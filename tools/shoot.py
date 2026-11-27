#!/usr/bin/env python3
"""Capture the four KESTREL screenshots from the running game.

Serves the repository root on 127.0.0.1:8099, then renders
game/index.html?shot=<name>&seed=1 at exactly 1280x480 for each name and writes
screenshots/<n>-<name>.jpg. Playwright is used when it imports; otherwise the
Chromium binary in headless mode is the fallback. Every file is checked for the
JPEG magic bytes and its real dimensions, and refused if it is empty, not a
JPEG, the wrong size, or over the 262144-byte cap the scorer enforces.
"""
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

SHOTS = ["cover", "gates", "storm", "debrief"]
SIZE = (1280, 480)
MAX_BYTES = 262144
PORT = 8099
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "screenshots")
CHROMIUM = "/usr/bin/chromium"


def wait_for_server(url, timeout=15.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return True
        except Exception:
            time.sleep(0.2)
    return False


def jpeg_size(path):
    """Width and height from the JPEG's first SOFn marker; None when it is not a JPEG."""
    with open(path, "rb") as handle:
        data = handle.read()
    if len(data) < 4 or data[0:2] != b"\xff\xd8":
        return None
    index = 2
    while index < len(data) - 9:
        if data[index] != 0xFF:
            index += 1
            continue
        marker = data[index + 1]
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            index += 2
            continue
        length = struct.unpack(">H", data[index + 2:index + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            height, width = struct.unpack(">HH", data[index + 5:index + 9])
            return width, height
        index += 2 + length
    return None


def launch_browser(playwright):
    """Playwright's own browser download may be absent on an offline machine; the system Chromium
    speaks the same protocol, so prefer it, then the bundled build, then give up."""
    args = ["--no-sandbox", "--hide-scrollbars"]
    if os.path.exists(CHROMIUM):
        try:
            return playwright.chromium.launch(executable_path=CHROMIUM, args=args)
        except Exception:
            pass
    return playwright.chromium.launch(args=args)


def shoot_playwright(urls, paths):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        browser = launch_browser(playwright)
        page = browser.new_page(viewport={"width": SIZE[0], "height": SIZE[1]}, device_scale_factor=1)
        for url, path in zip(urls, paths):
            page.goto(url, wait_until="load")
            try:
                page.wait_for_function("() => window.__shotReady === true", timeout=8000)
            except Exception:
                # The frame is staged and painted twice; if the flag never lands, the canvas
                # is still drawn by then, so capture anyway and let the size checks judge it.
                pass
            page.screenshot(path=path, type="jpeg", quality=84)
        browser.close()


def shoot_chromium(urls, paths):
    for url, path in zip(urls, paths):
        if os.path.exists(path):
            os.remove(path)
        command = [
            CHROMIUM,
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--hide-scrollbars",
            "--window-size=%d,%d" % SIZE,
            "--virtual-time-budget=2000",
            "--screenshot=%s" % path,
            url,
        ]
        subprocess.run(command, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)


def main():
    os.makedirs(OUT, exist_ok=True)
    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    report = []
    try:
        if not wait_for_server("http://127.0.0.1:%d/game/index.html" % PORT):
            raise SystemExit("server did not start on port %d" % PORT)

        urls = [
            "http://127.0.0.1:%d/game/index.html?shot=%s&seed=1" % (PORT, name) for name in SHOTS
        ]
        paths = [os.path.join(OUT, "%d-%s.jpg" % (index + 1, name)) for index, name in enumerate(SHOTS)]

        try:
            shoot_playwright(urls, paths)
            backend = "playwright"
        except Exception as error:  # playwright missing or a browser download absent
            print("playwright unavailable (%s); falling back to chromium" % error, file=sys.stderr)
            shoot_chromium(urls, paths)
            backend = "chromium"

        failures = []
        for path in paths:
            size = os.path.getsize(path) if os.path.exists(path) else -1
            dims = jpeg_size(path) if size > 0 else None
            entry = {
                "file": os.path.basename(path),
                "bytes": size,
                "width": dims[0] if dims else None,
                "height": dims[1] if dims else None,
                "ok": bool(dims == SIZE and 0 < size <= MAX_BYTES),
            }
            report.append(entry)
            if not entry["ok"]:
                failures.append(entry)

        print(json.dumps({"backend": backend, "shots": report}, indent=2))
        if failures:
            print("FAILED: %s" % failures, file=sys.stderr)
            return 1
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    raise SystemExit(main())
