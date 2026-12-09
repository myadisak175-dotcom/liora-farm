"""What the town's viewer page costs a phone: draws and triangles of each frame, split into the picture's pass and the
passes drawn off screen (the sun's shadows), the shader programs linked, and the memory held on the GPU (buffers,
textures, render buffers) and in JavaScript. Counted by wrapping WebGL2's own calls in the page, so it needs nothing
of the page itself. Opens the page build.sh writes (tools/town-kit/out/page/index.html) headless in Chrome with
SwiftShader, served from the repo as shoot_page.py does, the phone upright (412 x 892) then on its side (892 x 412),
and goes through the views given. SwiftShader says nothing of an iPhone's speed: these are counts, not timings
(docs/town-kit.md, *iOS*).

usage: python3 measure_page.py [VIEW,VIEW,...]      (default town,aerial,street,row,firewall,merchant,street2)
env:   CHROME (default /usr/bin/google-chrome), THREE_DIR (a folder holding three@0.170.0's package)"""
import json, mimetypes, os, sys, time
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/"
THREE = os.environ.get("THREE_DIR")
views = (sys.argv[1] if len(sys.argv) > 1 else "town,aerial,street,row,firewall,merchant,street2").split(",")
for ext, t in ((".js", "application/javascript"), (".mjs", "application/javascript"), (".webp", "image/webp"), (".json", "application/json")):
    mimetypes.add_type(t, ext)

# Every draw is counted to the frame (one requestAnimationFrame callback) it is made in: to the picture when the canvas
# is bound, else off screen. Buffers, textures and render buffers are sized as they are given to the GPU.
COUNT = r"""
(() => {
  const S = window.__gl = { frames: [], programs: 0, bufBytes: 0, texBytes: 0, rbBytes: 0, textures: 0 };
  const nf = () => ({ draws: 0, tris: 0, offDraws: 0, offTris: 0 });
  S.cur = nf();
  let fbo = null;
  const rAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => rAF(t => { S.cur = nf(); cb(t); if (S.cur.draws || S.cur.offDraws) S.frames.push(S.cur); S.cur = nf(); });
  const tri = (m, c, n) => (m === 4 ? c / 3 : (m === 5 || m === 6) ? Math.max(0, c - 2) : 0) * (n || 1);
  const add = t => { if (fbo) { S.cur.offDraws++; S.cur.offTris += t; } else { S.cur.draws++; S.cur.tris += t; } };
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x8051: 3, 0x8C41: 3, 0x81A5: 2, 0x81A6: 4, 0x88F0: 4, 0x8CAC: 4, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4 };
  const P = WebGL2RenderingContext.prototype, o = {};
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'linkProgram', 'bindBuffer', 'bufferData',
    'deleteBuffer', 'bindFramebuffer', 'bindTexture', 'texStorage2D', 'texImage2D', 'deleteTexture', 'bindRenderbuffer', 'renderbufferStorage',
    'renderbufferStorageMultisample']) o[k] = P[k];
  P.drawElements = function (m, c) { add(tri(m, c)); return o.drawElements.apply(this, arguments); };
  P.drawArrays = function (m, f, c) { add(tri(m, c)); return o.drawArrays.apply(this, arguments); };
  P.drawElementsInstanced = function (m, c, ty, off, n) { add(tri(m, c, n)); return o.drawElementsInstanced.apply(this, arguments); };
  P.drawArraysInstanced = function (m, f, c, n) { add(tri(m, c, n)); return o.drawArraysInstanced.apply(this, arguments); };
  P.linkProgram = function () { S.programs++; return o.linkProgram.apply(this, arguments); };
  P.bindFramebuffer = function (t, f) { if (t === this.FRAMEBUFFER || t === this.DRAW_FRAMEBUFFER) fbo = f; return o.bindFramebuffer.apply(this, arguments); };
  const bb = new Map(), bs = new Map();
  P.bindBuffer = function (t, b) { bb.set(t, b); return o.bindBuffer.apply(this, arguments); };
  P.bufferData = function (t, d) { const b = bb.get(t), n = typeof d === 'number' ? d : (d ? d.byteLength : 0); if (b) { S.bufBytes += n - (bs.get(b) || 0); bs.set(b, n); } return o.bufferData.apply(this, arguments); };
  P.deleteBuffer = function (b) { S.bufBytes -= bs.get(b) || 0; bs.delete(b); return o.deleteBuffer.apply(this, arguments); };
  const bt = new Map(), ts = new Map();
  const size = (tex, n) => { if (!tex) return; if (!ts.has(tex)) S.textures++; S.texBytes += n - (ts.get(tex) || 0); ts.set(tex, n); };
  P.bindTexture = function (t, tex) { bt.set(t, tex); return o.bindTexture.apply(this, arguments); };
  P.texStorage2D = function (t, levels, fmt, w, h) { let n = 0; for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l) * (BPP[fmt] || 4); size(bt.get(t), n * (t === this.TEXTURE_CUBE_MAP ? 6 : 1)); return o.texStorage2D.apply(this, arguments); };
  P.texImage2D = function (t, level, fmt, a, b) { if (level === 0 && t === this.TEXTURE_2D) { let w = a, h = b; if (typeof a !== 'number') { const s = arguments[5]; w = s && (s.width || s.videoWidth) || 0; h = s && (s.height || s.videoHeight) || 0; } size(bt.get(t), w * h * (BPP[fmt] || 4)); } return o.texImage2D.apply(this, arguments); };
  P.deleteTexture = function (tex) { S.texBytes -= ts.get(tex) || 0; ts.delete(tex); return o.deleteTexture.apply(this, arguments); };
  let rb = null; const rs = new Map();
  P.bindRenderbuffer = function (t, r) { rb = r; return o.bindRenderbuffer.apply(this, arguments); };
  P.renderbufferStorage = function (t, fmt, w, h) { const n = w * h * (BPP[fmt] || 4); S.rbBytes += n - (rs.get(rb) || 0); rs.set(rb, n); return o.renderbufferStorage.apply(this, arguments); };
  P.renderbufferStorageMultisample = function (t, s, fmt, w, h) { const n = w * h * (BPP[fmt] || 4) * Math.max(1, s); S.rbBytes += n - (rs.get(rb) || 0); rs.set(rb, n); return o.renderbufferStorageMultisample.apply(this, arguments); };
})();
"""

def send(route, p, base):
    p = os.path.normpath(p)
    if not p.startswith(base) or not os.path.isfile(p):
        return route.fulfill(status=404, body="not found")
    body = open(p, "rb").read()
    route.fulfill(status=200, body=body, headers={"Content-Type": mimetypes.guess_type(p)[0] or "application/octet-stream"})

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                                 args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
                                       "--enable-precise-memory-info"])
    page = browser.new_page(viewport={"width": 412, "height": 892})
    page.add_init_script(COUNT)
    page.route("http://127.0.0.1:8765/**", lambda r: send(r, os.path.join(ROOT, unquote(urlparse(r.request.url).path).lstrip("/")), ROOT))
    if THREE:
        page.route(CDN + "**", lambda r: send(r, os.path.join(THREE, r.request.url[len(CDN):].split("?")[0]), os.path.abspath(THREE)))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    t0 = time.time()
    page.goto("http://127.0.0.1:8765/tools/town-kit/out/page/index.html#town")
    page.wait_for_function("document.getElementById('load') && document.getElementById('load').hidden", timeout=300000)
    print(f"loaded in {time.time() - t0:.0f} s (SwiftShader)")

    def settle():                                   # the page draws only when something changed: wait until it stops
        n, still = -1, 0
        for _ in range(240):
            page.wait_for_timeout(500)
            m = page.evaluate("__gl.frames.length")
            still, n = (still + 1 if m == n else 0), m
            if still >= 6:
                return
    settle()
    # first pair: the view at rest (the picture's pass alone); second: the heaviest frame on the way there, which is the
    # one where a house changed level and every shadow was drawn again, when one did
    print(f"{'':5} {'view':9} {'at rest: draws':>15} {'triangles':>11} {'heaviest: draws':>17} {'triangles':>11}")
    for way, (w, h) in (("up", (412, 892)), ("side", (892, 412))):
        page.set_viewport_size({"width": w, "height": h})
        settle()
        for v in views:
            k = page.evaluate("__gl.frames.length")
            if page.evaluate("location.hash.slice(1)") == v:
                page.evaluate("dispatchEvent(new HashChangeEvent('hashchange'))")
            else:
                page.evaluate(f"location.hash = {json.dumps(v)}")
            settle()
            fr = page.evaluate(f"__gl.frames.slice({k})")
            if not fr:
                print(f"{way:5} {v:9} (nothing drawn)")
                continue
            last = fr[-1]                            # the view at rest: one pass, the picture
            worst = max(fr, key=lambda f: f["draws"] + f["offDraws"])   # a level changed: the shadows drawn again too
            print(f"{way:5} {v:9} {last['draws']:>15} {round(last['tris']):>11,} {worst['draws'] + worst['offDraws']:>17} "
                  f"{round(worst['tris'] + worst['offTris']):>11,}")
    s = page.evaluate("({programs: __gl.programs, buffers: __gl.bufBytes, textures: __gl.texBytes, n: __gl.textures, "
                      "renderbuffers: __gl.rbBytes, heap: performance.memory ? performance.memory.usedJSHeapSize : 0})")
    mb = lambda b: f"{b / 2**20:.0f} MB"
    print(f"programs {s['programs']}; GPU: buffers {mb(s['buffers'])}, textures {mb(s['textures'])} ({s['n']}), "
          f"render buffers {mb(s['renderbuffers'])}; JavaScript heap {mb(s['heap'])} (the canvas itself not counted)")
    if errors:
        print("page errors:", errors[:5])
    browser.close()
