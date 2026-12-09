"""Render a page of the town kit to a PNG with headless Chrome (SwiftShader). Files are served straight from the repo
through Playwright's request routing (no server process): a URL on http://127.0.0.1:8765/ maps to the repo's root,
and three.js from jsDelivr is served from a local three@0.170.0 package when THREE_DIR names one (else fetched).
The page sets document.title to 'done' when its frame is drawn.

usage: python3 shoot.py URL OUT.png [W H]
env:   CHROME (default /usr/bin/google-chrome), THREE_DIR (a folder holding three@0.170.0's package)"""
import mimetypes, os, sys
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/"
THREE = os.environ.get("THREE_DIR")
url, out = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 1200
h = int(sys.argv[4]) if len(sys.argv) > 4 else 800
for ext, t in ((".js", "application/javascript"), (".mjs", "application/javascript"), (".webp", "image/webp"),
               (".glb", "model/gltf-binary"), (".json", "application/json")):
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
    page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
    page.goto(url)
    try:
        page.wait_for_function("document.title === 'done'", timeout=180000)
    except Exception as e:  # report what the page said before giving up
        print("timeout waiting for render:", e)
    page.locator("canvas").screenshot(path=out)
    for line in logs[-15:]:
        print(line)
    browser.close()
print("saved", out)
