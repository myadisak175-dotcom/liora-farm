"""Screenshot the town's viewer page as built by build.sh (tools/town-kit/out/page/index.html), served from the repo
by Playwright's request routing (no server process; three.js from THREE_DIR when set, as shoot.py). Waits for the
loader to hide, optionally opens a view preset (#town, #row, #firewall, ...), prints the page's errors.

usage: python3 shoot_page.py OUT.png [W H] [VIEW]     (a phone upright: 412 860; on its side: 892 412)"""
import mimetypes, os, sys, time
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/"
THREE = os.environ.get("THREE_DIR")
out = sys.argv[1]
w = int(sys.argv[2]) if len(sys.argv) > 2 else 1280
h = int(sys.argv[3]) if len(sys.argv) > 3 else 800
view = sys.argv[4] if len(sys.argv) > 4 else None
for ext, t in ((".js", "application/javascript"), (".mjs", "application/javascript"), (".webp", "image/webp"), (".json", "application/json")):
    mimetypes.add_type(t, ext)

def send(route, p, base):
    p = os.path.normpath(p)
    if not p.startswith(base) or not os.path.isfile(p):
        return route.fulfill(status=404, body="not found")
    body = open(p, "rb").read()
    route.fulfill(status=200, body=body, headers={"Content-Type": mimetypes.guess_type(p)[0] or "application/octet-stream",
                                                  "Content-Length": str(len(body))})
def serve(route):
    send(route, os.path.join(ROOT, unquote(urlparse(route.request.url).path).lstrip("/")), ROOT)
def three(route):
    send(route, os.path.join(THREE, route.request.url[len(CDN):].split("?")[0]), os.path.abspath(THREE))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = browser.new_page(viewport={"width": w, "height": h})
    page.route("http://127.0.0.1:8765/**", serve)
    if THREE: page.route(CDN + "**", three)
    logs = []
    page.on("console", lambda m: logs.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
    t0 = time.time()
    page.goto("http://127.0.0.1:8765/tools/town-kit/out/page/index.html" + (f"#{view}" if view else ""))
    try:
        page.wait_for_function("document.getElementById('load') && document.getElementById('load').hidden", timeout=180000)
        print(f"loaded in {time.time() - t0:.1f}s")
    except Exception as e:
        print("loader did not hide:", str(e)[:200])
    page.wait_for_timeout(2500)
    page.screenshot(path=out)
    for line in logs[-12:]:
        print(line)
    browser.close()
print("saved", out)
