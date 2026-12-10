// metropolis-world.js  —  Liora Metropolis geography, chunked heightmap terrain, 0.0m river & architectural massing
//
// Standalone geography trial (metropolis-map.html; nothing of the main game is modified).
// Reads assets/heightmaps/metropolis.bin + metropolis.json produced by tools/make-metropolis-heightmap.py.
// Synced with #426 town-wall-stone proportions (25 m open walk, 33 m bastions, 6.8x9 m gates, iron cannons, no stairs).
//
// Features:
//   - 8x8 frustum-culled terrain chunks (inner 6x6 crisp 64x64, outer ring 32x32 with stitched edges -> 0 cracks)
//   - 1024x1024 ground-paint DataTexture + Ghibli painted cliff/sand/path/plaza shader (zero gravel)
//   - Single-draw animated Grand River at Y = 0.0 m with real per-vertex water depth & shore foam
//   - Merged architectural massing (2-tier walls, 5 arched gates, 25 m West cannon bastions, Grand Stone Bridge,
//     Ceremonial Castle Bridge, Harbour piers, 14 Hero Landmarks, ~200 town blocks, natural tree groves)
//   - Complete player-moves.js & step-sounds.js level contract (heightAt, standAt, footing, waterDepthAt, surfaceAt, confine, farDrop)

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NOOP = async () => {};

function flatGeo(g) {
  const h = g.index ? g.toNonIndexed() : g;
  h.deleteAttribute('uv');
  if (!h.attributes.normal) h.computeVertexNormals();
  return h;
}

function boxGeo(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  return g;
}

function gableHouseGeos(x, y, z, w, l, yaw, floors) {
  const wallH = floors * 3.0;
  const footDrop = 1.6;
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const body = boxGeo(-w * 0.5, w * 0.5, -footDrop, wallH, -l * 0.5, l * 0.5);
  body.applyMatrix4(m);

  const ridgeH = Math.min(w, l) * 0.48 + 0.4;
  const hw = w * 0.5 + 0.35;
  const hl = l * 0.5 + 0.35;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(0, ridgeH);
  s.closePath();
  const roof = new THREE.ExtrudeGeometry(s, { depth: hl * 2, bevelEnabled: false });
  roof.translate(0, wallH - 0.05, -hl);
  roof.applyMatrix4(m);
  return { body, roof };
}

function taperedWallSegment(ax, az, ya, bx, bz, yb, thick, topOffA, topOffB, footDrop = 5.0) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return null;
  const nx = -dz / len * (thick * 0.5), nz = dx / len * (thick * 0.5);
  const y0 = Math.min(ya, yb) - footDrop;
  const ta = ya + topOffA, tb = yb + topOffB;

  const p0 = [ax - nx, az - nz], p1 = [ax + nx, az + nz];
  const p2 = [bx + nx, bz + nz], p3 = [bx - nx, bz - nz];

  const v = [
    // Top
    p0[0], ta, p0[1], p1[0], ta, p1[1], p2[0], tb, p2[1],
    p0[0], ta, p0[1], p2[0], tb, p2[1], p3[0], tb, p3[1],
    // Bottom
    p0[0], y0, p0[1], p2[0], y0, p2[1], p1[0], y0, p1[1],
    p0[0], y0, p0[1], p3[0], y0, p3[1], p2[0], y0, p2[1],
    // Side A
    p0[0], y0, p0[1], p3[0], y0, p3[1], p3[0], tb, p3[1],
    p0[0], y0, p0[1], p3[0], tb, p3[1], p0[0], ta, p0[1],
    // Side B
    p1[0], y0, p1[1], p2[0], tb, p2[1], p2[0], y0, p2[1],
    p1[0], y0, p1[1], p1[0], ta, p1[1], p2[0], tb, p2[1],
    // Cap A
    p0[0], y0, p0[1], p0[0], ta, p0[1], p1[0], ta, p1[1],
    p0[0], y0, p0[1], p1[0], ta, p1[1], p1[0], y0, p1[1],
    // Cap B
    p3[0], y0, p3[1], p2[0], tb, p2[1], p2[0], y0, p2[1],
    p3[0], y0, p3[1], p3[0], tb, p3[1], p2[0], tb, p2[1],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function archedGateGeo(cx, cz, yaw, baseY, gateW, gateH, spanLen, thick, walkTop) {
  const s = new THREE.Shape();
  const hw = spanLen * 0.5;
  s.moveTo(-hw, -4.0);
  s.lineTo(hw, -4.0);
  s.lineTo(hw, walkTop);
  s.lineTo(-hw, walkTop);
  s.closePath();

  const r = gateW * 0.5;
  const spring = Math.max(2.6, gateH - r);
  const hole = new THREE.Path();
  hole.moveTo(-r, -1.0);
  hole.lineTo(-r, spring);
  hole.absarc(0, spring, r, Math.PI, 0, true);
  hole.lineTo(r, -1.0);
  hole.closePath();
  s.holes.push(hole);

  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 16 });
  g.translate(0, 0, -thick * 0.5);
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, baseY, cz);
  g.applyMatrix4(m);
  return g;
}

function buildMerlonRow(ax, az, ya, bx, bz, yb, thick, walkH, outDirX, outDirZ, outList) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 2.0) return;
  const ux = dx / len, uz = dz / len;
  const yaw = Math.atan2(ux, uz);
  const step = 2.6, mLen = 1.5;
  const count = Math.floor(len / step);
  for (let i = 0; i < count; i++) {
    const s0 = i * step + 0.5;
    if (s0 + mLen > len - 0.3) break;
    const t = (s0 + mLen * 0.5) / len;
    const px = ax + dx * t + outDirX * (thick * 0.5 - 0.42);
    const pz = az + dz * t + outDirZ * (thick * 0.5 - 0.42);
    const py = ya + (yb - ya) * t + walkH;
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(px, py, pz);
    const g = boxGeo(-0.42, 0.42, -0.05, 1.75, -mLen * 0.5, mLen * 0.5);
    g.applyMatrix4(m);
    outList.push(g);
  }
}

export async function createMetropolisWorld({ onStep = NOOP } = {}) {
  const url = p => new URL(p, import.meta.url).href;
  const fresh = { cache: 'no-cache' };

  await onStep('อ่านผังและข้อมูลความสูง');
  const [rawBuf, plan] = await Promise.all([
    fetch(url('./assets/heightmaps/metropolis.bin'), fresh).then(r => {
      if (!r.ok) throw new Error('metropolis.bin: ' + r.status);
      return r.arrayBuffer();
    }),
    fetch(url('./assets/heightmaps/metropolis.json'), fresh).then(r => {
      if (!r.ok) throw new Error('metropolis.json: ' + r.status);
      return r.json();
    }),
  ]);
  const raw = new Uint16Array(rawBuf);
  const L = plan.land;
  const { x0: X0, z0: Z0, cell, nx, nz, base, range, play } = L;
  const X1 = X0 + (nx - 1) * cell, Z1 = Z0 + (nz - 1) * cell;
  const WL = plan.waterLevel || 0.0;

  const px = (i, j) => {
    const ii = i < 0 ? 0 : i >= nx ? nx - 1 : i;
    const jj = j < 0 ? 0 : j >= nz ? nz - 1 : j;
    return base + (raw[jj * nx + ii] / 65535.0) * range;
  };
  const heightAt = (x, z) => {
    const fx = (x - X0) / cell, fz = (z - Z0) / cell;
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    return (px(i, j) * (1 - u) + px(i + 1, j) * u) * (1 - v) + (px(i, j + 1) * (1 - u) + px(i + 1, j + 1) * u) * v;
  };
  const slopeAt = (x, z) => {
    const d = 0.8;
    const gx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
    const gz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    return Math.hypot(gx, gz);
  };

  const rivPts = plan.river;
  const riverNear = (x, z) => {
    let bestD = 1e9, hw = 24;
    for (let i = 0; i < rivPts.length - 1; i++) {
      const a = rivPts[i], b = rivPts[i + 1];
      const vx = b[0] - a[0], vz = b[1] - a[1];
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
      const d = Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
      if (d < bestD) { bestD = d; hw = a[2] + (b[2] - a[2]) * t; }
    }
    return { d: bestD, hw };
  };

  // ------------------------------------------------------------------ Ground textures + Paint Map (1024x1024)
  await onStep('เตรียมสีพื้นและแผนที่ถนน');
  const texLoader = new THREE.TextureLoader();
  const loadPaintTex = async (path) => {
    const t = await texLoader.loadAsync(url(path));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  const [cliffPaint, sandPaint, pathPaint] = await Promise.all([
    loadPaintTex('./assets/ground/cliff-paint.webp'),
    loadPaintTex('./assets/ground/sand-paint.webp'),
    loadPaintTex('./assets/ground/path-paint.webp'),
  ]);

  const PM = 1024;
  const paintData = new Uint8Array(PM * PM * 4);
  {
    const canvas = document.createElement('canvas');
    canvas.width = PM; canvas.height = PM;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const toPx = (x, z) => [(x - X0) / (X1 - X0) * PM, (z - Z0) / (Z1 - Z0) * PM];
    const scalePx = PM / (X1 - X0);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, PM, PM);

    ctx.fillStyle = '#00ff00';
    for (const d of plan.districts) {
      if (!['market_plaza', 'guild_quarter', 'artisan_ward', 'harbour', 'royal_library', 'cathedral', 'arcane_spire', 'royal_castle', 'terraced_alleys_low', 'terraced_alleys_high'].includes(d.id)) continue;
      const [px0, pz0] = toPx(d.x - d.w * 0.44, d.z - d.d * 0.44);
      ctx.fillRect(px0, pz0, d.w * 0.88 * scalePx, d.d * 0.88 * scalePx);
    }
    const ar = plan.districts.find(d => d.id === 'arena');
    if (ar) {
      const [ax, az] = toPx(ar.x, ar.z);
      ctx.beginPath(); ctx.arc(ax, az, 36 * scalePx, 0, Math.PI * 2); ctx.fill();
    }

    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const r of plan.roads) {
      ctx.strokeStyle = r.paved ? '#00ff00' : '#ff0000';
      ctx.lineWidth = Math.max(2, r.half * 2.0 * scalePx);
      ctx.beginPath();
      r.pts.forEach((p, idx) => {
        const [rx, rz] = toPx(p[0], p[1]);
        if (idx === 0) ctx.moveTo(rx, rz); else ctx.lineTo(rx, rz);
      });
      ctx.stroke();
    }

    const pxData = ctx.getImageData(0, 0, PM, PM).data;
    for (let j = 0; j < PM; j++) {
      const wz = Z0 + (j + 0.5) / PM * (Z1 - Z0);
      for (let i = 0; i < PM; i++) {
        const wx = X0 + (i + 0.5) / PM * (X1 - X0);
        const o = (j * PM + i) * 4;
        const h = heightAt(wx, wz);
        let sand = 0;
        if (h < WL + 1.4) {
          const rn = riverNear(wx, wz);
          if (rn.d < rn.hw + 14) {
            sand = Math.max(0, Math.min(255, Math.round((1 - Math.max(0, Math.min(1, (h - (WL + 0.1)) / 1.3))) * 255)));
          }
        }
        paintData[o] = pxData[o];
        paintData[o + 1] = pxData[o + 1];
        paintData[o + 2] = sand;
        paintData[o + 3] = 255;
      }
    }
  }
  const paintTex = new THREE.DataTexture(paintData, PM, PM, THREE.RGBAFormat);
  paintTex.magFilter = paintTex.minFilter = THREE.LinearFilter;
  paintTex.wrapS = paintTex.wrapT = THREE.ClampToEdgeWrapping;
  paintTex.needsUpdate = true;

  // ------------------------------------------------------------------ 8x8 Chunked Terrain Mesh
  await onStep('สร้างภูมิประเทศ 8×8 ชิ้น');
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'metropolisTerrain';

  const terrainMat = new THREE.ShaderMaterial({
    uniforms: {
      uPaint: { value: paintTex },
      uLandRect: { value: new THREE.Vector4(X0, Z0, 1.0 / (X1 - X0), 1.0 / (Z1 - Z0)) },
      uCliffPaint: { value: cliffPaint },
      uSandPaint: { value: sandPaint },
      uPathPaint: { value: pathPaint },
      uSunDir: { value: new THREE.Vector3(-0.48, 0.72, 0.50).normalize() },
      uFogColor: { value: new THREE.Color(0xcfe4f0) },
      uFogNear: { value: 310.0 },
      uFogFar: { value: 1250.0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vWP;
      varying vec3 vN;
      varying float vFogDist;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 mv = viewMatrix * wp;
        vFogDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uPaint, uCliffPaint, uSandPaint, uPathPaint;
      uniform vec4 uLandRect;
      uniform vec3 uSunDir, uFogColor;
      uniform float uFogNear, uFogFar;
      varying vec3 vWP;
      varying vec3 vN;
      varying float vFogDist;

      float hash2(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash2(i), b = hash2(i + vec2(1.0, 0.0));
        float c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 n = normalize(vN);
        float ndl = dot(n, uSunDir) * 0.5 + 0.5;
        vec2 uv = clamp((vWP.xz - uLandRect.xy) * uLandRect.zw, 0.0, 1.0);
        vec4 pm = texture2D(uPaint, uv);

        float nBroad = noise2(vWP.xz * 0.025) * 0.65 + noise2(vWP.xz * 0.09) * 0.35;
        float nFine = noise2(vWP.xz * 0.45);
        vec3 gLow = vec3(0.46, 0.65, 0.25);
        vec3 gMid = vec3(0.56, 0.72, 0.30);
        vec3 gHigh = vec3(0.66, 0.78, 0.36);
        float elevT = smoothstep(3.0, 40.0, vWP.y);
        vec3 grass = mix(mix(gLow, gMid, smoothstep(0.32, 0.68, nBroad)), gHigh, elevT * 0.65 + nFine * 0.14);

        // Far northern mountain alpine cap (> 74 m)
        // (not on the castle's crag: its top at 114 m since 10 Dec 2026, tools/castle_crag.py)
        float crag = (1.0 - smoothstep(100.0, 125.0, abs(vWP.x))) * smoothstep(-345.0, -320.0, vWP.z) * (1.0 - smoothstep(-125.0, -110.0, vWP.z));
        float alp = smoothstep(74.0, 118.0, vWP.y + (nBroad - 0.5) * 18.0) * (1.0 - crag);
        vec3 alpineCol = mix(vec3(0.62, 0.70, 0.72), vec3(0.88, 0.93, 0.96), smoothstep(92.0, 128.0, vWP.y));
        grass = mix(grass, alpineCol, alp * 0.85);

        vec3 dirt1 = texture2D(uPathPaint, vWP.xz / 4.2).rgb;
        vec3 dirt2 = texture2D(uPathPaint, mat2(0.8, -0.6, 0.6, 0.8) * vWP.xz / 6.0).rgb;
        vec3 roadCol = mix(dirt1, dirt2, 0.4) * vec3(1.06, 1.02, 0.96);

        vec2 suv = vWP.xz * 0.55;
        vec2 cellId = floor(suv);
        float tileTone = hash2(cellId + 3.1);
        float tileEdge = min(min(fract(suv.x), 1.0 - fract(suv.x)), min(fract(suv.y), 1.0 - fract(suv.y)));
        vec3 paveBase = mix(vec3(0.75, 0.71, 0.63), vec3(0.84, 0.80, 0.72), tileTone);
        paveBase *= mix(0.88, 1.02, smoothstep(0.02, 0.12, tileEdge));

        vec3 s1 = texture2D(uSandPaint, vWP.xz / 4.1).rgb;
        vec3 s2 = texture2D(uSandPaint, mat2(0.8, -0.6, 0.6, 0.8) * vWP.xz / 6.3).rgb;
        vec3 sandCol = mix(s1, s2, 0.35);
        float wet = 1.0 - smoothstep(0.0, 0.45, vWP.y);
        sandCol = mix(sandCol, sandCol * vec3(0.68, 0.64, 0.58), wet);

        vec2 pw = pow(abs(n.xz), vec2(4.0));
        pw /= max(pw.x + pw.y, 1e-4);
        // (the cliffs' painted rock as big as a cliff is tall, its strata waving, broad light and shade: as town-city-ground.js)
        float cy = vWP.y + (noise2(vWP.xz * 0.035) - 0.5) * 7.0 + (noise2(vWP.xz * 0.11 + 3.7) - 0.5) * 2.4;
        vec3 cliffCol = texture2D(uCliffPaint, vec2(vWP.z, cy) * vec2(0.05, 0.07)).rgb * pw.x
                      + texture2D(uCliffPaint, vec2(vWP.x, cy) * vec2(0.05, 0.07)).rgb * pw.y;
        cliffCol *= 0.88 + 0.24 * noise2(vWP.xz * 0.02 + vec2(vWP.y * 0.03, 0.0));

        float roadW = smoothstep(0.25, 0.75, pm.r + (nFine - 0.5) * 0.22);
        float paveW = smoothstep(0.25, 0.75, pm.g + (nFine - 0.5) * 0.12);
        float sandW = smoothstep(0.15, 0.75, pm.b + (nFine - 0.5) * 0.18);
        float cliffW = 1.0 - smoothstep(0.56, 0.78, n.y + (nFine - 0.5) * 0.10);

        vec3 col = grass;
        col = mix(col, sandCol, sandW);
        col = mix(col, roadCol, roadW * (1.0 - sandW * 0.6));
        col = mix(col, paveBase, paveW);
        col = mix(col, cliffCol, cliffW);

        vec3 shade = mix(vec3(0.70, 0.78, 0.88), vec3(1.06, 1.03, 0.96), smoothstep(0.28, 0.88, ndl));
        col *= shade;

        float fogT = smoothstep(uFogNear, uFogFar, vFogDist);
        col = mix(col, uFogColor, fogT);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  const CHUNKS = 8;
  const chunkSpan = (X1 - X0) / CHUNKS;
  const chunkGeos = [];

  for (let cz = 0; cz < CHUNKS; cz++) {
    for (let cx = 0; cx < CHUNKS; cx++) {
      const inner = cx >= 1 && cx <= CHUNKS - 2 && cz >= 1 && cz <= CHUNKS - 2;
      const seg = inner ? 64 : 32;
      const bx0 = X0 + cx * chunkSpan;
      const bz0 = Z0 + cz * chunkSpan;
      const step = chunkSpan / seg;
      const verts = (seg + 1) * (seg + 1);
      const pos = new Float32Array(verts * 3);
      const nor = new Float32Array(verts * 3);

      for (let j = 0; j <= seg; j++) {
        const z = bz0 + j * step;
        for (let i = 0; i <= seg; i++) {
          const x = bx0 + i * step;
          const idx = j * (seg + 1) + i;
          let y = heightAt(x, z);
          if (inner) {
            if ((j === 0 && cz === 1) || (j === seg && cz === CHUNKS - 2)) {
              if (i % 2 === 1) y = 0.5 * (heightAt(x - step, z) + heightAt(x + step, z));
            }
            if ((i === 0 && cx === 1) || (i === seg && cx === CHUNKS - 2)) {
              if (j % 2 === 1) y = 0.5 * (heightAt(x, z - step) + heightAt(x, z + step));
            }
          }
          pos[idx * 3] = x;
          pos[idx * 3 + 1] = y;
          pos[idx * 3 + 2] = z;

          const d = 1.1;
          const nxv = heightAt(x - d, z) - heightAt(x + d, z);
          const nzv = heightAt(x, z - d) - heightAt(x, z + d);
          const nl = Math.hypot(nxv, 2 * d, nzv) || 1;
          nor[idx * 3] = nxv / nl;
          nor[idx * 3 + 1] = (2 * d) / nl;
          nor[idx * 3 + 2] = nzv / nl;
        }
      }

      const indices = new Uint16Array(seg * seg * 6);
      let q = 0;
      for (let j = 0; j < seg; j++) {
        for (let i = 0; i < seg; i++) {
          const a = j * (seg + 1) + i;
          const b = a + (seg + 1);
          indices[q++] = a; indices[q++] = b; indices[q++] = a + 1;
          indices[q++] = b; indices[q++] = b + 1; indices[q++] = a + 1;
        }
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setIndex(new THREE.BufferAttribute(indices, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      chunkGeos.push(g);

      const m = new THREE.Mesh(g, terrainMat);
      m.name = `chunk-${cx}-${cz}`;
      m.receiveShadow = true;
      terrainGroup.add(m);
    }
  }

  // ------------------------------------------------------------------ Grand River Water Surface (1 draw call)
  await onStep('สร้างแม่น้ำใหญ่');
  const riverGroup = new THREE.Group();
  riverGroup.name = 'grandRiver';
  const riverMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0xcfe4f0) },
      uFogNear: { value: 310.0 },
      uFogFar: { value: 1250.0 },
    },
    vertexShader: /* glsl */`
      attribute float aDepth;
      attribute vec2 aFlowUV;
      uniform float uTime;
      varying float vDepth;
      varying vec2 vFlowUV;
      varying vec3 vWP;
      varying float vFogDist;
      void main() {
        vec3 p = position;
        float wave = sin(p.x * 0.16 + uTime * 1.4) * cos(p.z * 0.14 - uTime * 1.1) * 0.055;
        p.y += wave * smoothstep(0.05, 0.8, aDepth);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWP = wp.xyz;
        vDepth = aDepth;
        vFlowUV = aFlowUV;
        vec4 mv = viewMatrix * wp;
        vFogDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uFogNear, uFogFar;
      uniform vec3 uFogColor;
      varying float vDepth;
      varying vec2 vFlowUV;
      varying vec3 vWP;
      varying float vFogDist;

      float hash2(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
                   mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        if (vDepth < -0.04) discard;
        vec3 shallow = vec3(0.376, 0.843, 0.788);
        vec3 mid = vec3(0.149, 0.671, 0.780);
        vec3 deep = vec3(0.106, 0.435, 0.659);
        vec3 abyss = vec3(0.078, 0.302, 0.490);

        float d = max(0.0, vDepth);
        vec3 wcol = mix(shallow, mid, smoothstep(0.12, 1.1, d));
        wcol = mix(wcol, deep, smoothstep(1.0, 2.5, d));
        wcol = mix(wcol, abyss, smoothstep(2.4, 4.2, d));

        vec2 flowCoord = vec2(vFlowUV.x * 0.22 - uTime * 0.45, vFlowUV.y * 0.16);
        float streak = noise2(flowCoord * vec2(1.4, 3.8)) * 0.65 + noise2(flowCoord * 3.0 + 4.1) * 0.35;
        float caustics = smoothstep(0.62, 0.85, streak) * (1.0 - smoothstep(1.2, 3.5, d));
        wcol += vec3(0.18, 0.26, 0.26) * caustics;

        float shoreNoise = noise2(vWP.xz * 0.55 - vec2(uTime * 0.2, 0.0));
        float shoreLine = 1.0 - smoothstep(0.02, 0.32 + shoreNoise * 0.16, d);
        wcol = mix(wcol, vec3(0.95, 0.99, 1.0), shoreLine * 0.88);

        vec3 V = normalize(cameraPosition - vWP);
        float fres = pow(1.0 - max(0.08, V.y), 3.2);
        wcol = mix(wcol, vec3(0.81, 0.92, 0.97), fres * 0.45);
        float glint = smoothstep(0.84, 0.95, noise2(vWP.xz * 0.95 + vec2(uTime * 0.7, -uTime * 0.5)));
        wcol += vec3(0.32) * glint * (0.4 + fres);

        float alpha = clamp(smoothstep(-0.02, 0.14, vDepth) * 0.78 + smoothstep(0.3, 1.8, d) * 0.20, 0.0, 0.96);
        float fogT = smoothstep(uFogNear, uFogFar, vFogDist);
        wcol = mix(wcol, uFogColor, fogT);
        gl_FragColor = vec4(wcol, alpha);
      }`,
  });

  let riverGeo = null;
  {
    const cols = 30;
    const rows = rivPts.length;
    const pos = new Float32Array(rows * cols * 3);
    const dep = new Float32Array(rows * cols);
    const fuv = new Float32Array(rows * cols * 2);
    let along = 0;
    for (let i = 0; i < rows; i++) {
      const p = rivPts[i];
      const prev = rivPts[Math.max(0, i - 1)];
      const next = rivPts[Math.min(rows - 1, i + 1)];
      if (i > 0) along += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      let tx = next[0] - prev[0], tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const nxv = -tz, nzv = tx;
      const spanW = p[2] + 6.0;
      for (let j = 0; j < cols; j++) {
        const u = (j / (cols - 1)) * 2.0 - 1.0;
        const wx = p[0] + nxv * u * spanW;
        const wz = p[1] + nzv * u * spanW;
        const idx = i * cols + j;
        pos[idx * 3] = wx;
        pos[idx * 3 + 1] = WL;
        pos[idx * 3 + 2] = wz;
        dep[idx] = WL - heightAt(wx, wz);
        fuv[idx * 2] = along;
        fuv[idx * 2 + 1] = u * spanW;
      }
    }
    const idxArr = new Uint32Array((rows - 1) * (cols - 1) * 6);
    let q = 0;
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j, b = a + cols;
        idxArr[q++] = a; idxArr[q++] = a + 1; idxArr[q++] = b;
        idxArr[q++] = b; idxArr[q++] = a + 1; idxArr[q++] = b + 1;
      }
    }
    riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    riverGeo.setAttribute('aDepth', new THREE.BufferAttribute(dep, 1));
    riverGeo.setAttribute('aFlowUV', new THREE.BufferAttribute(fuv, 2));
    riverGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
    riverGeo.computeBoundingBox();
    riverGeo.computeBoundingSphere();
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.name = 'grandRiverWater';
    riverMesh.renderOrder = 1;
    riverGroup.add(riverMesh);
  }

  // ------------------------------------------------------------------ Architectural Massing & Decks
  await onStep('วางกำแพง 2 ชั้น (25 ม.) สะพาน และ 14 ย่าน');
  const massingGroup = new THREE.Group();
  massingGroup.name = 'metropolisMassing';

  const bins = {
    stoneWall: [],
    stoneDark: [],
    plaster: [],
    timber: [],
    roofWarm: [],
    roofSlate: [],
    iron: [],
    gold: [],
    foliage: [],
    fountainWater: [],
  };

  const colliders = [];
  const decks = [];
  let windmillSails = null;
  let bellPivot = null;
  let arcaneOuterRing = null;
  let arcaneInnerRing = null;
  let arcaneCrystal = null;
  let elapsedT = 0;
  const extraDisposables = [];

  const pushCircleCollider = (x, z, r, low, high) => {
    colliders.push(low !== undefined ? [x, z, r, low, high] : [x, z, r]);
  };
  const pushWallColliders = (ax, az, bx, bz, halfThick, low, high) => {
    const Lseg = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(Lseg / 2.2));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      pushCircleCollider(ax + (bx - ax) * t, az + (bz - az) * t, halfThick, low, high);
    }
  };

  // Helper to build segmented wall circuit with arched gates
  const buildCircuit = (verts, thick, walkH, towerR, towerH, wallKind) => {
    for (let i = 0; i < verts.length - 1; i++) {
      const [ax, az, ya] = verts[i], [bx, bz, yb] = verts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      const ux = dx / segLen, uz = dz / segLen;
      const outX = -uz, outZ = ux;

      // Tower at vertex i
      const tw = new THREE.CylinderGeometry(towerR, towerR * 1.05, towerH + 5.0, 20, 1);
      tw.translate(ax, ya + (towerH - 5.0) * 0.5, az);
      bins.stoneWall.push(tw);
      const cap = new THREE.CylinderGeometry(towerR + 0.4, towerR + 0.4, 1.5, 20, 1);
      cap.translate(ax, ya + towerH + 0.7, az);
      bins.stoneDark.push(cap);
      // Leave collider top just under walk/tower deck on West Stampede so ground stays solid while 31.5m/39.5m decks are walkable
      const isWestStampede = wallKind === 'outer' && ax < -190 && az >= 80 && az <= 165;
      pushCircleCollider(ax, az, towerR + 0.15, ya - 4.0, ya + towerH - (isWestStampede ? 0.6 : 0.1));

      const segGates = [];
      for (const g of plan.gates) {
        if (g.wall !== wallKind) continue;
        const t = ((g.x - ax) * dx + (g.z - az) * dz) / (segLen * segLen);
        if (t < 0.03 || t > 0.97) continue;
        const px = ax + dx * t, pz = az + dz * t;
        const dperp = Math.hypot(g.x - px, g.z - pz);
        if (dperp < 4.5) segGates.push({ g, t, dist: t * segLen });
      }
      segGates.sort((p, q) => p.dist - q.dist);

      let cursor = 0;
      for (const { g } of segGates) {
        const span = g.width + 2.8;
        const gDist = ((g.x - ax) * ux + (g.z - az) * uz);
        const s0 = Math.max(0, gDist - span * 0.5);
        const s1 = Math.min(segLen, gDist + span * 0.5);
        if (s0 > cursor + 0.5) {
          const sx = ax + ux * cursor, sz = az + uz * cursor, sy = ya + (yb - ya) * (cursor / segLen);
          const ex = ax + ux * s0, ez = az + uz * s0, ey = ya + (yb - ya) * (s0 / segLen);
          const segG = taperedWallSegment(sx, sz, sy, ex, ez, ey, thick, walkH, walkH);
          if (segG) bins.stoneWall.push(segG);
          buildMerlonRow(sx, sz, sy, ex, ez, ey, thick, walkH, outX, outZ, bins.stoneDark);
          if (isWestStampede) pushWallColliders(sx, sz, ex, ez, thick * 0.5, sy - 4, sy + walkH - 0.6);
          else if (Math.abs(ya - yb) < 1.0 && ya < 8.0) pushWallColliders(sx, sz, ex, ez, thick * 0.5, sy - 4, sy + walkH - 0.1);
          else pushWallColliders(sx, sz, ex, ez, thick * 0.5);
        }
        const segYaw = Math.atan2(ux, uz) - Math.PI / 2;
        const gBase = ya + (yb - ya) * (gDist / segLen);
        bins.stoneWall.push(archedGateGeo(ax + ux * gDist, az + uz * gDist, segYaw, gBase, g.width, g.height, span + 0.4, thick, walkH));
        for (const side of [-1, 1]) {
          const tx = ax + ux * (gDist + side * (g.width * 0.5 + 2.8)) + outX * 1.4;
          const tz = az + uz * (gDist + side * (g.width * 0.5 + 2.8)) + outZ * 1.4;
          const gt = new THREE.CylinderGeometry(3.5, 3.7, towerH + 4.0, 18, 1);
          gt.translate(tx, gBase + (towerH - 4.0) * 0.5, tz);
          bins.stoneWall.push(gt);
          const cone = new THREE.ConeGeometry(3.8, 5.2, 18);
          cone.translate(tx, gBase + towerH + 2.6, tz);
          bins.roofSlate.push(cone);
          pushCircleCollider(tx, tz, 3.4, gBase - 4.0, gBase + towerH - (isWestStampede ? 0.6 : 0.1));
        }
        cursor = s1;
      }

      if (segLen - cursor > 0.5) {
        const sx = ax + ux * cursor, sz = az + uz * cursor, sy = ya + (yb - ya) * (cursor / segLen);
        const segG = taperedWallSegment(sx, sz, sy, bx, bz, yb, thick, walkH, walkH);
        if (segG) bins.stoneWall.push(segG);
        buildMerlonRow(sx, sz, sy, bx, bz, yb, thick, walkH, outX, outZ, bins.stoneDark);
        if (isWestStampede) pushWallColliders(sx, sz, bx, bz, thick * 0.5, sy - 4, sy + walkH - 0.6);
        else if (Math.abs(ya - yb) < 1.0 && ya < 8.0) pushWallColliders(sx, sz, bx, bz, thick * 0.5, sy - 4, sy + walkH - 0.1);
        else pushWallColliders(sx, sz, bx, bz, thick * 0.5);
      }
    }
    const last = verts[verts.length - 1];
    const twEnd = new THREE.CylinderGeometry(towerR, towerR * 1.05, towerH + 5.0, 20, 1);
    twEnd.translate(last[0], last[2] + (towerH - 5.0) * 0.5, last[1]);
    bins.stoneWall.push(twEnd);
    pushCircleCollider(last[0], last[1], towerR + 0.15, last[2] - 4.0, last[2] + towerH);
  };

  // Outer City Wall synced to #426 (25m walk, 33m towers, 6.8x9m gates, open walk, no stairs)
  buildCircuit(plan.walls.outer, 4.0, 25.0, 5.4, 33.0, 'outer');
  // Inner Citadel Wall (14m walk, 20m towers)
  buildCircuit(plan.walls.inner, 3.2, 14.0, 4.2, 20.0, 'inner');

  // West Stampede Front 25m Walkable Deck, Bastion Tops & Iron Cannons (no stairs per #426)
  {
    const wx = -205.0, wy = 6.5, walkY = wy + 25.0, towerTop = wy + 33.0;
    decks.push({
      x: wx, z: 122.0, yaw: Math.PI / 2, len: 80.0, halfW: 1.9, wide: 2.0,
      y: () => walkY, arch: u => (Math.abs(u) < 3.4 ? wy + 8.8 : -Infinity), of: 'stone',
    });
    for (const [tx, tz, rad, topY] of [
      [-205, 82, 5.2, towerTop],
      [-205, 162, 5.2, towerTop],
      [-206.4, 115.8, 3.4, towerTop],
      [-206.4, 128.2, 3.4, towerTop],
    ]) {
      decks.push({ x: tx, z: tz, yaw: 0, len: rad * 1.8, halfW: rad * 0.9, wide: rad, y: () => topY, arch: null, of: 'stone' });
    }
    const cannonSpots = [
      [-206.8, 82.0, towerTop, -Math.PI / 2],
      [-206.8, 162.0, towerTop, -Math.PI / 2],
      [-207.8, 115.8, towerTop, -Math.PI / 2],
      [-207.8, 128.2, towerTop, -Math.PI / 2],
      [-205.6, 98.0, walkY, -Math.PI / 2],
      [-205.6, 145.0, walkY, -Math.PI / 2],
    ];
    for (const [cx, cz, cy, cyaw] of cannonSpots) {
      const m = new THREE.Matrix4().makeRotationY(cyaw).setPosition(cx, cy, cz);
      const barrel = new THREE.CylinderGeometry(0.20, 0.30, 2.7, 14);
      barrel.rotateX(Math.PI / 2); barrel.translate(0, 0.9, 0.45); barrel.applyMatrix4(m);
      bins.iron.push(barrel);
      const cart = boxGeo(-0.38, 0.38, 0.15, 0.68, -0.95, 0.75); cart.applyMatrix4(m);
      bins.timber.push(cart);
      pushCircleCollider(cx, cz, 0.8, cy - 0.2, cy + 1.6);
    }
  }

  // Grand Stone Bridge across the River (+21, +192..+278): deckUV yaw = -PI/2 -> z=192 is u=-len/2 (y0=6.5) -> z=278 is u=+len/2 (y1=4.0)
  {
    const br = plan.bridges[0];
    const z0 = br.z0, z1 = br.z1, len = z1 - z0, midZ = (z0 + z1) * 0.5;
    const deckY = u => {
      const t = Math.min(1, Math.max(0, (u + len * 0.5) / len));
      return br.y0 * (1 - t) + br.y1 * t + (br.crown - (br.y0 + br.y1) * 0.5) * 4 * t * (1 - t);
    };
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const ua = -len * 0.5 + (i / segs) * len, ub = -len * 0.5 + ((i + 1) / segs) * len;
      const ya = deckY(ua), yb = deckY(ub);
      const slab = taperedWallSegment(br.x, midZ + ua, ya - 1.2, br.x, midZ + ub, yb - 1.2, br.width, 1.2, 1.2, 0.2);
      if (slab) bins.stoneWall.push(slab);
      for (const side of [-1, 1]) {
        const px = br.x + side * (br.width * 0.5 - 0.45);
        const par = taperedWallSegment(px, midZ + ua, ya, px, midZ + ub, yb, 0.8, 0.95, 0.95, 0.1);
        if (par) bins.stoneDark.push(par);
      }
    }
    for (const pz of [z0 + 18, z0 + 43, z0 + 68]) {
      const pier = boxGeo(br.x - br.width * 0.52, br.x + br.width * 0.52, -7.0, deckY(pz - midZ) - 0.8, pz - 2.2, pz + 2.2);
      bins.stoneDark.push(pier);
      pushCircleCollider(br.x, pz, 2.5, -7.0, deckY(pz - midZ) - 1.0);
    }
    for (const side of [-1, 1]) {
      const tx = br.x + side * 6.0, tz = z1 - 2.0;
      const t = new THREE.CylinderGeometry(2.6, 2.8, 12.0, 16);
      t.translate(tx, br.y1 + 4.0, tz);
      bins.stoneWall.push(t);
      const cone = new THREE.ConeGeometry(2.9, 4.2, 16);
      cone.translate(tx, br.y1 + 12.0, tz);
      bins.roofSlate.push(cone);
      pushCircleCollider(tx, tz, 2.6);
    }
    decks.push({
      x: br.x, z: midZ, yaw: -Math.PI / 2, len: len + 4.0, halfW: br.width * 0.5 - 0.85, wide: br.width * 0.5,
      y: u => deckY(u), arch: u => deckY(u) - 1.6, of: 'stone',
    });
  }

  // Ceremonial Castle Bridge (0, -132 -> -188): deckUV yaw = +PI/2 -> z=-132 is u=-len/2 (y0=37) -> z=-188 is u=+len/2 (y1=54)
  // (only while the plan has one: since 10 Dec 2026 the castle is reached by a road cut into its crag's face, plan.castle)
  if (plan.bridges.some((b) => b.id === 'castle_bridge')) {
    const cb = plan.bridges.find((b) => b.id === 'castle_bridge');
    const z0 = cb.z0, z1 = cb.z1, len = Math.abs(z1 - z0), midZ = (z0 + z1) * 0.5;
    const deckY = u => {
      const t = Math.min(1, Math.max(0, (u + len * 0.5) / len));
      return cb.y0 + (cb.y1 - cb.y0) * t;
    };
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      const ua = -len * 0.5 + (i / segs) * len, ub = -len * 0.5 + ((i + 1) / segs) * len;
      const za = midZ - ua, zb = midZ - ub;
      const ya = deckY(ua), yb = deckY(ub);
      const slab = taperedWallSegment(0, za, ya - 1.6, 0, zb, yb - 1.6, cb.width, 1.6, 1.6, 0.2);
      if (slab) bins.stoneWall.push(slab);
      for (const side of [-1, 1]) {
        const px = side * (cb.width * 0.5 - 0.45);
        const par = taperedWallSegment(px, za, ya, px, zb, yb, 0.8, 1.0, 1.0, 0.1);
        if (par) bins.stoneDark.push(par);
      }
    }
    for (const pz of [-150, -170]) {
      bins.stoneDark.push(boxGeo(-cb.width * 0.48, cb.width * 0.48, 20.0, deckY(midZ - pz) - 1.0, pz - 2.0, pz + 2.0));
    }
    decks.push({
      x: 0, z: midZ, yaw: Math.PI / 2, len: len + 6.0, halfW: cb.width * 0.5 - 0.85, wide: cb.width * 0.5,
      y: u => deckY(u), arch: u => deckY(u) - 1.8, of: 'stone',
    });
  }

  // Harbour Seawall & 4 Wooden Piers
  {
    const hy = 2.5;
    bins.stoneDark.push(boxGeo(-122, -28, -4.0, hy + 0.1, 223.5, 227.5));
    for (const px of [-105, -85, -65, -45]) {
      bins.timber.push(boxGeo(px - 2.1, px + 2.1, 1.15, 1.45, 224.0, 245.0));
      for (const pz of [231, 242]) {
        for (const sx of [-1.7, 1.7]) {
          const post = new THREE.CylinderGeometry(0.22, 0.25, 7.5, 8);
          post.translate(px + sx, -2.0, pz);
          bins.timber.push(post);
        }
      }
      decks.push({ x: px, z: 234.5, yaw: Math.PI / 2, len: 21.0, halfW: 2.0, wide: 2.1, y: () => 1.45, arch: null, of: 'wood' });
    }
  }

  // ------------------------------------------------------------------ Hero Landmark Massings (14 Districts)
  // 14. Royal Castle (0, -228, y=54.0 -> Central Sky Keep soaring to +120.0m ASL)
  {
    const cy = 54.0;
    bins.stoneWall.push(
      boxGeo(-37, 37, cy - 2, cy + 15, -258, -254),
      boxGeo(-37, -33, cy - 2, cy + 15, -258, -200),
      boxGeo(33, 37, cy - 2, cy + 15, -258, -200),
      boxGeo(-37, -7, cy - 2, cy + 15, -204, -200),
      boxGeo(7, 37, cy - 2, cy + 15, -204, -200),
    );
    bins.stoneWall.push(archedGateGeo(0, -202, 0, cy, 7.5, 9.5, 14.5, 4.2, 15.0));
    for (const [tx, tz, r, h] of [
      [-37, -202, 5.2, 26], [37, -202, 5.2, 26], [-37, -258, 5.8, 30], [37, -258, 5.8, 30],
      [-7, -200, 3.8, 22], [7, -200, 3.8, 22],
    ]) {
      const tw = new THREE.CylinderGeometry(r, r * 1.05, h + 2, 20);
      tw.translate(tx, cy + h * 0.5 - 1, tz);
      bins.stoneWall.push(tw);
      const sp = new THREE.ConeGeometry(r + 0.65, h * 0.45, 20);
      sp.translate(tx, cy + h + h * 0.22, tz);
      bins.roofSlate.push(sp);
    }
    bins.plaster.push(boxGeo(-24, 24, cy, cy + 26, -252, -222));
    const palaceGable = gableHouseGeos(0, cy + 26, -237, 30, 48, Math.PI / 2, 0);
    palaceGable.body.dispose();
    bins.roofSlate.push(palaceGable.roof);

    // Soaring Central Keep + 4 flanking sky turrets -> peak +120.0 m ASL
    const keepSpire = new THREE.CylinderGeometry(7.2, 9.2, 46, 20);
    keepSpire.translate(0, cy + 23, -240);
    bins.stoneWall.push(keepSpire);
    const keepCollar = new THREE.CylinderGeometry(7.9, 7.9, 2.0, 20);
    keepCollar.translate(0, cy + 45.5, -240);
    bins.stoneDark.push(keepCollar);
    for (const [sx, sz, h] of [
      [-8.6, -246.8, 42], [8.6, -246.8, 42], [-8.6, -233.2, 40], [8.6, -233.2, 40],
    ]) {
      const st = new THREE.CylinderGeometry(2.8, 3.2, h, 14);
      st.translate(sx, cy + h * 0.5, sz);
      bins.stoneWall.push(st);
      const sc = new THREE.ConeGeometry(3.4, 13.0, 14);
      sc.translate(sx, cy + h + 6.5, sz);
      bins.roofSlate.push(sc);
    }
    const keepRoof = new THREE.ConeGeometry(8.6, 20.0, 20);
    keepRoof.translate(0, cy + 56.0, -240);
    bins.roofSlate.push(keepRoof);
    const crown = new THREE.OctahedronGeometry(2.0, 0);
    crown.translate(0, cy + 66.8, -240);
    bins.gold.push(crown);
    pushCircleCollider(0, -237, 22);
  }

  // 11. Grand Cathedral (+106, -96, y=38.0 -> Twin Bell Spires towering to +95.5m ASL)
  {
    const cy = 38.0;
    bins.stoneWall.push(boxGeo(92, 120, cy - 2, cy + 24, -124, -68));
    bins.stoneWall.push(boxGeo(78, 134, cy - 2, cy + 22, -112, -90));
    const naveGable = gableHouseGeos(106, cy + 24, -96, 28, 56, 0, 0);
    naveGable.body.dispose();
    bins.roofSlate.push(naveGable.roof);
    const tranGable = gableHouseGeos(106, cy + 22, -101, 22, 56, Math.PI / 2, 0);
    tranGable.body.dispose();
    bins.roofSlate.push(tranGable.roof);

    // Central crossing fleche spirelet
    const crDrum = new THREE.CylinderGeometry(2.4, 2.8, 20.0, 12);
    crDrum.translate(106, cy + 32.0, -101);
    bins.stoneWall.push(crDrum);
    const crSpire = new THREE.ConeGeometry(3.2, 14.0, 12);
    crSpire.translate(106, cy + 49.0, -101);
    bins.roofSlate.push(crSpire);

    // South Rose Window
    const roseRim = new THREE.TorusGeometry(4.4, 0.52, 8, 20);
    roseRim.translate(106, cy + 16.5, -67.6);
    bins.gold.push(roseRim);
    const roseDisk = new THREE.CylinderGeometry(4.2, 4.2, 0.5, 20);
    roseDisk.rotateX(Math.PI / 2);
    roseDisk.translate(106, cy + 16.5, -67.8);
    bins.roofSlate.push(roseDisk);

    // Twin Monumental Spires (+95.0 m ASL tip)
    for (const tx of [95, 117]) {
      bins.stoneWall.push(boxGeo(tx - 4.8, tx + 4.8, cy - 2, cy + 38, -72.8, -63.2));
      bins.stoneDark.push(
        boxGeo(tx - 5.2, tx + 5.2, cy + 24.5, cy + 26.2, -73.2, -62.8),
        boxGeo(tx - 5.3, tx + 5.3, cy + 37.2, cy + 38.6, -73.3, -62.7),
      );
      const sp = new THREE.ConeGeometry(5.8, 19.0, 8);
      sp.translate(tx, cy + 47.5, -68);
      bins.roofSlate.push(sp);
      const fin = new THREE.OctahedronGeometry(1.2, 0);
      fin.translate(tx, cy + 57.8, -68);
      bins.gold.push(fin);
    }
    pushCircleCollider(106, -96, 17);
  }

  // 10. Arcane Spire (-146, -18, y=27.0 -> animated spell rings & crystal to ~+91m ASL)
  {
    const cy = 27.0;
    const baseOct = new THREE.CylinderGeometry(12.5, 14.5, 8.5, 8);
    baseOct.translate(-146, cy + 2.5, -18);
    bins.stoneDark.push(baseOct);
    for (const [fx, fz] of [[-12, 0], [12, 0], [0, -12], [0, 12]]) {
      const fin = boxGeo(fx ? -3.0 : -1.4, fx ? 3.0 : 1.4, cy - 1, cy + 14.5, fz ? -3.0 : -1.4, fz ? 3.0 : 1.4);
      fin.translate(-146 + fx, 0, -18 + fz);
      bins.stoneDark.push(fin);
    }
    const shaft = new THREE.CylinderGeometry(5.6, 8.8, 36.0, 8);
    shaft.translate(-146, cy + 24.0, -18);
    bins.stoneWall.push(shaft);
    const gallery = new THREE.CylinderGeometry(9.4, 8.6, 2.2, 8);
    gallery.translate(-146, cy + 31.0, -18);
    bins.stoneDark.push(gallery);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const col = new THREE.CylinderGeometry(0.55, 0.65, 8.0, 8);
      col.translate(-146 + Math.cos(a) * 5.2, cy + 45.5, -18 + Math.sin(a) * 5.2);
      bins.stoneWall.push(col);
    }
    const capRing = new THREE.CylinderGeometry(6.4, 5.8, 1.5, 8);
    capRing.translate(-146, cy + 49.8, -18);
    bins.stoneDark.push(capRing);

    const goldRingMat = new THREE.MeshLambertMaterial({ color: 0xf4cc64, flatShading: true });
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0x7ae4ff });
    extraDisposables.push(goldRingMat, crystalMat);

    const gOut = new THREE.TorusGeometry(11.5, 0.72, 10, 32);
    arcaneOuterRing = new THREE.Mesh(gOut, goldRingMat);
    arcaneOuterRing.position.set(-146, cy + 57.5, -18);
    arcaneOuterRing.rotation.set(0.38, 0, 0.18);
    massingGroup.add(arcaneOuterRing);
    extraDisposables.push(gOut);

    const gIn = new THREE.TorusGeometry(8.2, 0.52, 10, 28);
    arcaneInnerRing = new THREE.Mesh(gIn, goldRingMat);
    arcaneInnerRing.position.set(-146, cy + 57.5, -18);
    arcaneInnerRing.rotation.set(-0.52, 0.3, -0.25);
    massingGroup.add(arcaneInnerRing);
    extraDisposables.push(gIn);

    const gCry = new THREE.OctahedronGeometry(3.4, 0);
    gCry.scale(0.75, 1.9, 0.75);
    arcaneCrystal = new THREE.Mesh(gCry, crystalMat);
    arcaneCrystal.position.set(-146, cy + 58.0, -18);
    massingGroup.add(arcaneCrystal);
    extraDisposables.push(gCry);

    pushCircleCollider(-146, -18, 14.5);
  }

  // 13. Royal Library Rotunda (0, -106, y=37.0)
  {
    const cy = 37.0;
    const drum = new THREE.CylinderGeometry(14.5, 15.5, 14.0, 24);
    drum.translate(0, cy + 6.5, -106);
    bins.plaster.push(drum);
    const dome = new THREE.SphereGeometry(14.0, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.translate(0, cy + 13.0, -106);
    bins.roofWarm.push(dome);
    pushCircleCollider(0, -106, 15.5);
  }

  // 5. Grand Market Plaza (my=7.0): Tiered Fountain (0, +134) + Open-Arch 60m Bell/Clocktower (0, +108 -> +67.5m ASL) + 6. Guild Hall (-108, +106)
  {
    const my = 7.0;

    // Grand Tiered Fountain (0, +134)
    const rim = new THREE.CylinderGeometry(7.8, 8.2, 1.15, 20);
    rim.translate(0, my + 0.58, 134);
    bins.stoneWall.push(rim);
    const lip = new THREE.TorusGeometry(7.45, 0.42, 8, 24);
    lip.rotateX(Math.PI / 2);
    lip.translate(0, my + 1.15, 134);
    bins.stoneDark.push(lip);
    const pool = new THREE.CylinderGeometry(7.1, 7.1, 0.18, 24);
    pool.translate(0, my + 0.96, 134);
    bins.fountainWater.push(pool);
    const colF = new THREE.CylinderGeometry(1.4, 2.2, 5.8, 16);
    colF.translate(0, my + 2.9, 134);
    bins.stoneDark.push(colF);
    const bowlMid = new THREE.CylinderGeometry(3.6, 2.2, 0.85, 16);
    bowlMid.translate(0, my + 3.4, 134);
    bins.stoneWall.push(bowlMid);
    const poolMid = new THREE.CylinderGeometry(3.2, 3.2, 0.14, 16);
    poolMid.translate(0, my + 3.84, 134);
    bins.fountainWater.push(poolMid);
    const bowlTop = new THREE.CylinderGeometry(1.9, 1.1, 0.65, 16);
    bowlTop.translate(0, my + 5.6, 134);
    bins.stoneWall.push(bowlTop);
    const finF = new THREE.OctahedronGeometry(0.95, 0);
    finF.translate(0, my + 6.9, 134);
    bins.gold.push(finF);
    pushCircleCollider(0, 134, 7.8);

    // 60m Grand Bell & Clocktower (0, +108): 4-way open 7.2 x 8.5m walk-through arches w/ corbel haunches
    const bz = 108.0;
    for (const [px, pz] of [[-5.4, bz - 5.4], [5.4, bz - 5.4], [-5.4, bz + 5.4], [5.4, bz + 5.4]]) {
      bins.stoneWall.push(boxGeo(px - 1.8, px + 1.8, my - 2.0, my + 12.6, pz - 1.8, pz + 1.8));
      bins.stoneDark.push(boxGeo(px - 2.0, px + 2.0, my - 2.0, my + 0.9, pz - 2.0, pz + 2.0));
      pushCircleCollider(px, pz, 2.05);
    }
    for (const faceYaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const mArch = new THREE.Matrix4().makeRotationY(faceYaw).setPosition(0, my, bz);
      for (const side of [-1, 1]) {
        const s1 = boxGeo(side < 0 ? -3.6 : 2.95, side < 0 ? -2.95 : 3.6, 6.7, 7.6, 3.6, 7.2);
        const s2 = boxGeo(side < 0 ? -3.6 : 2.35, side < 0 ? -2.35 : 3.6, 7.6, 8.55, 3.6, 7.2);
        s1.applyMatrix4(mArch); s2.applyMatrix4(mArch);
        bins.stoneDark.push(s1, s2);
      }
    }
    bins.stoneWall.push(boxGeo(-7.2, 7.2, my + 8.5, my + 12.6, bz - 7.2, bz + 7.2));
    bins.stoneDark.push(boxGeo(-7.8, 7.8, my + 12.2, my + 13.8, bz - 7.8, bz + 7.8));

    // Main tapered shaft & cornices
    bins.stoneWall.push(boxGeo(-5.8, 5.8, my + 13.8, my + 25.0, bz - 5.8, bz + 5.8));
    bins.stoneDark.push(boxGeo(-6.3, 6.3, my + 24.8, my + 26.0, bz - 6.3, bz + 6.3));
    bins.stoneWall.push(boxGeo(-5.0, 5.0, my + 26.0, my + 35.5, bz - 5.0, bz + 5.0));

    // Clock Chamber (+35.5..+43.5 above plaza) with 4 giant golden clock faces
    bins.stoneWall.push(boxGeo(-5.4, 5.4, my + 35.5, my + 43.5, bz - 5.4, bz + 5.4));
    bins.stoneDark.push(boxGeo(-5.9, 5.9, my + 43.2, my + 44.2, bz - 5.9, bz + 5.9));
    for (const faceYaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const mDial = new THREE.Matrix4().makeRotationY(faceYaw).setPosition(0, my + 39.5, bz);
      const ring = new THREE.TorusGeometry(3.2, 0.35, 8, 24);
      ring.translate(0, 0, 5.55); ring.applyMatrix4(mDial);
      bins.gold.push(ring);
      const face = new THREE.CylinderGeometry(3.0, 3.0, 0.25, 24);
      face.rotateX(Math.PI / 2); face.translate(0, 0, 5.48); face.applyMatrix4(mDial);
      bins.roofSlate.push(face);
      const h1 = boxGeo(-0.22, 0.22, 0, 1.85, -0.1, 0.1);
      h1.rotateZ(-0.65); h1.translate(0, 0, 5.66); h1.applyMatrix4(mDial);
      bins.gold.push(h1);
      const h2 = boxGeo(-0.16, 0.16, 0, 2.55, -0.1, 0.1);
      h2.rotateZ(0.45); h2.translate(0, 0, 5.66); h2.applyMatrix4(mDial);
      bins.gold.push(h2);
    }

    // Open Sky Belfry (+44.2..+50.2) + Swinging Golden Bell + Tall Spire (tip +61m above plaza = +68m ASL)
    for (const [bx, pz] of [[-3.6, bz - 3.6], [3.6, bz - 3.6], [-3.6, bz + 3.6], [3.6, bz + 3.6]]) {
      bins.stoneWall.push(boxGeo(bx - 0.8, bx + 0.8, my + 44.2, my + 50.2, pz - 0.8, pz + 0.8));
    }
    bins.stoneDark.push(boxGeo(-4.8, 4.8, my + 50.0, my + 51.0, bz - 4.8, bz + 4.8));

    bellPivot = new THREE.Group();
    bellPivot.position.set(0, my + 49.4, bz);
    const bellMat = new THREE.MeshLambertMaterial({ color: 0xf4cc64, flatShading: true });
    const bellBodyGeo = new THREE.CylinderGeometry(0.95, 2.15, 3.4, 16);
    bellBodyGeo.translate(0, -1.7, 0);
    const bellLipGeo = new THREE.TorusGeometry(2.15, 0.24, 8, 16);
    bellLipGeo.rotateX(Math.PI / 2);
    bellLipGeo.translate(0, -3.35, 0);
    bellPivot.add(new THREE.Mesh(bellBodyGeo, bellMat), new THREE.Mesh(bellLipGeo, bellMat));
    massingGroup.add(bellPivot);
    extraDisposables.push(bellMat, bellBodyGeo, bellLipGeo);

    const sp = new THREE.ConeGeometry(5.6, 10.5, 8);
    sp.rotateY(Math.PI / 8);
    sp.translate(0, my + 56.2, bz);
    bins.roofSlate.push(sp);
    const bFin = new THREE.OctahedronGeometry(1.15, 0);
    bFin.translate(0, my + 62.0, bz);
    bins.gold.push(bFin);

    const gh = gableHouseGeos(-108, my, 106, 20, 30, Math.PI / 2, 2);
    bins.plaster.push(gh.body); bins.roofWarm.push(gh.roof);
    pushCircleCollider(-108, 106, 11);
  }

  // 9. Grand Arena (+135, +30, y=16.5) with 4 open arch passages
  {
    const ay = 16.5, ax = 135, az = 30, R_IN = 25.0, R_OUT = 34.0;
    const segs = 20;
    for (let i = 0; i < segs; i++) {
      if (i === 0 || i === 5 || i === 10 || i === 15) continue;
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 0.92) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const arcW = (a1 - a0) * ((R_IN + R_OUT) * 0.5);
      const x = ax + Math.cos(am) * ((R_IN + R_OUT) * 0.5);
      const z = az + Math.sin(am) * ((R_IN + R_OUT) * 0.5);
      const m = new THREE.Matrix4().makeRotationY(-am).setPosition(x, ay, z);
      const blk = boxGeo(-(R_OUT - R_IN) * 0.5, (R_OUT - R_IN) * 0.5, -2.0, 9.5, -arcW * 0.5, arcW * 0.5);
      blk.applyMatrix4(m);
      bins.stoneWall.push(blk);
      pushCircleCollider(x, z, (R_OUT - R_IN) * 0.5);
    }
  }

  // 4. Suburbs Windmill (-248, +205, y=4.0)
  {
    const wy = 4.0, wx = -248, wz = 205;
    const body = new THREE.CylinderGeometry(3.2, 4.2, 11.5, 12);
    body.translate(wx, wy + 5.2, wz);
    bins.plaster.push(body);
    const roof = new THREE.ConeGeometry(3.8, 4.0, 12);
    roof.translate(wx, wy + 12.9, wz);
    bins.roofWarm.push(roof);
    pushCircleCollider(wx, wz, 4.4);

    const sailsList = [];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      const m = new THREE.Matrix4().makeRotationZ(a);
      const arm = boxGeo(-0.18, 0.18, 0.3, 9.2, -0.1, 0.1); arm.applyMatrix4(m);
      const sail = boxGeo(0.2, 1.7, 2.2, 8.8, -0.04, 0.04); sail.applyMatrix4(m);
      sailsList.push(arm, sail);
    }
    const sailsGeo = mergeGeometries(sailsList.map(flatGeo));
    sailsList.forEach(g => g.dispose());
    windmillSails = new THREE.Mesh(sailsGeo, new THREE.MeshLambertMaterial({ color: 0xe6d6b5, flatShading: true }));
    windmillSails.position.set(wx, wy + 9.2, wz + 4.1);
    windmillSails.castShadow = true;
    massingGroup.add(windmillSails);
  }

  // Stepped Town House Blocks (~200 blocks from plan.houseBlocks)
  for (const hb of plan.houseBlocks) {
    const { body, roof } = gableHouseGeos(hb.x, hb.y, hb.z, hb.w, hb.l, hb.yaw, hb.floors);
    bins.plaster.push(body);
    if (hb.roof === 3) bins.roofSlate.push(roof); else bins.roofWarm.push(roof);
    pushCircleCollider(hb.x, hb.z, Math.min(hb.w, hb.l) * 0.45, hb.y - 1.5, hb.y + hb.floors * 3.0);
  }

  // Natural Stylized Ghibli Tree Clusters (grouped naturally outside city walls & Noble Gardens)
  {
    let s = 12345;
    const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const clusters = [
      [-115, -82, 14, 7], [-66, -74, 10, 5],
      [246, -45, 22, 10], [250, 20, 22, 10], [240, 148, 22, 9], [216, 198, 20, 8],
      [-145, 315, 28, 12], [-80, 332, 26, 11], [-20, 345, 28, 11], [140, 312, 26, 10], [215, 290, 28, 11],
      [-135, -260, 28, 11], [125, -265, 28, 11], [-275, -175, 28, 10], [340, -165, 30, 12],
      [-285, -35, 22, 8], [-345, 225, 24, 9],
    ];
    for (const [cx, cz, rad, count] of clusters) {
      for (let k = 0; k < count; k++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * rad;
        const tx = cx + Math.cos(a) * r, tz = cz + Math.sin(a) * r;
        const ty = heightAt(tx, tz);
        if (ty < 0.8 || slopeAt(tx, tz) > 0.72) continue;
        const sc = 0.85 + rand() * 0.55;
        const tr = new THREE.CylinderGeometry(0.28 * sc, 0.45 * sc, 3.6 * sc, 6);
        tr.translate(tx, ty + 1.5 * sc, tz);
        bins.timber.push(tr);
        const crown = new THREE.IcosahedronGeometry(2.8 * sc, 1);
        crown.scale(1.05, 0.9, 1.05);
        crown.translate(tx, ty + 4.4 * sc, tz);
        bins.foliage.push(crown);
      }
    }
  }

  const MAT_SPECS = {
    stoneWall: { color: 0xcdc4b2 },
    stoneDark: { color: 0x9c9282 },
    plaster: { color: 0xeee3cb },
    timber: { color: 0x7b583a },
    roofWarm: { color: 0xc65e3b },
    roofSlate: { color: 0x4b6884 },
    iron: { color: 0x3a3d45 },
    gold: { color: 0xf4cc64 },
    foliage: { color: 0x62a442 },
    fountainWater: { color: 0x45b8dc },
  };
  const massMeshes = [];
  for (const [key, list] of Object.entries(bins)) {
    if (!list.length) continue;
    const merged = mergeGeometries(list.map(flatGeo));
    list.forEach(g => g.dispose());
    const mat = new THREE.MeshLambertMaterial({ color: MAT_SPECS[key].color, flatShading: true });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'mass_' + key;
    mesh.castShadow = key !== 'gold' && key !== 'fountainWater';
    mesh.receiveShadow = true;
    massingGroup.add(mesh);
    massMeshes.push(mesh);
  }

  // ------------------------------------------------------------------ Physics & Player Level Interface
  let blocksVisible = true;
  const deckUV = (d, x, z) => {
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw);
    return [(x - d.x) * c - (z - d.z) * s, (x - d.x) * s + (z - d.z) * c];
  };
  const deckIn = (x, z, body = false) => {
    for (const d of decks) {
      const [u, v] = deckUV(d, x, z);
      if (Math.abs(u) <= d.len * 0.5 && Math.abs(v) <= (body ? d.wide : d.halfW)) return [d, u];
    }
    return null;
  };
  const deckAt = (x, z, y) => {
    if (!blocksVisible) return null;
    let best = null, bestY = -Infinity;
    for (const d of decks) {
      const [u, v] = deckUV(d, x, z);
      if (Math.abs(u) <= d.len * 0.5 && Math.abs(v) <= d.halfW) {
        const dy = d.y(u);
        if ((y === undefined || y > dy - 1.35) && dy > bestY) {
          best = d;
          bestY = dy;
        }
      }
    }
    return best;
  };

  const inPlay = (x, z, inset = 1.0) => (
    x > play[0] + inset && x < play[1] - inset && z > play[2] + inset && z < play[3] - inset
  );
  const waterDepthAt = (x, z, y) => {
    if (deckAt(x, z, y)) return 0;
    const h = heightAt(x, z);
    return h < WL ? WL - h : 0;
  };
  const standAt = (x, z, y) => {
    const d = deckAt(x, z, y);
    return d ? d.y(deckUV(d, x, z)[0]) : heightAt(x, z);
  };
  const walkable = (x, z, y) => {
    if (!inPlay(x, z)) return false;
    if (deckAt(x, z, y)) return true;
    return slopeAt(x, z) < 0.90 && waterDepthAt(x, z, y) < 1.05;
  };
  const footing = (x, z, y) => {
    if (!inPlay(x, z)) return 'out';
    if (deckAt(x, z, y)) return 'ground';
    return waterDepthAt(x, z, y) >= 1.05 ? 'water' : slopeAt(x, z) >= 0.90 ? 'cliff' : 'ground';
  };

  const surfaceAt = (x, z, y) => {
    const d = deckAt(x, z, y);
    if (d) return d.of;
    if (waterDepthAt(x, z, y) > 0.04) return 'water';
    const u = Math.min(PM - 1, Math.max(0, Math.floor((x - X0) / (X1 - X0) * PM)));
    const v = Math.min(PM - 1, Math.max(0, Math.floor((z - Z0) / (Z1 - Z0) * PM)));
    const o = (v * PM + u) * 4;
    if (paintData[o + 1] > 100) return 'stone';
    if (paintData[o + 2] > 100) return 'sand';
    if (paintData[o] > 100) return 'earth';
    return slopeAt(x, z) > 0.72 ? 'stone' : 'grass';
  };

  const confine = (p, from = null) => {
    const y = from ? from.y : undefined;
    if (walkable(p.x, p.z, y)) return;
    if (from && walkable(from.x, from.z, y)) {
      const vx = p.x - from.x, vz = p.z - from.z, len = Math.hypot(vx, vz);
      let nxv = 0, nzv = 0;
      for (let i = 0; i < 16; i++) {
        const a = (i / 8) * Math.PI, sx = Math.sin(a), sz = Math.cos(a);
        if (!walkable(from.x + sx * 0.4, from.z + sz * 0.4, y)) { nxv += sx; nzv += sz; }
      }
      const nl = Math.hypot(nxv, nzv);
      if (nl > 1e-6 && len > 1e-6) {
        nxv /= nl; nzv /= nl;
        const into = Math.max(0, vx * nxv + vz * nzv);
        const ax = vx - nxv * into, az = vz - nzv * into, along = Math.hypot(ax, az);
        if (along > len * 0.4) {
          for (const [k, off] of [[1, 0], [1, 0.4], [0.6, 0.6]]) {
            let dx = ax * k - nxv * along * off, dz = az * k - nzv * along * off;
            const dl = Math.hypot(dx, dz);
            if (dl > len) { dx *= len / dl; dz *= len / dl; }
            if (walkable(from.x + dx, from.z + dz, y)) { p.x = from.x + dx; p.z = from.z + dz; return; }
          }
        }
      }
      p.x = from.x; p.z = from.z;
      return;
    }
    for (let rr = 0.2; rr <= 4.0; rr += 0.25) {
      for (let a = 0; a < 12; a++) {
        const xx = p.x + Math.cos(a * Math.PI / 6) * rr;
        const zz = p.z + Math.sin(a * Math.PI / 6) * rr;
        if (walkable(xx, zz, y)) { p.x = xx; p.z = zz; return; }
      }
    }
  };

  const districtAt = (x, z) => {
    for (const d of plan.districts) {
      if (Math.abs(x - d.x) <= d.w * 0.5 && Math.abs(z - d.z) <= d.d * 0.5) return d;
    }
    let best = null, bd = 95.0;
    for (const d of plan.districts) {
      const dist = Math.hypot(x - d.x, z - d.z);
      if (dist < bd) { bd = dist; best = d; }
    }
    if (best) return best;
    const rn = riverNear(x, z);
    if (rn.d < rn.hw + 12) return { id: 'river', emoji: '🌊', name: 'แม่น้ำใหญ่โอบเมือง', y: 0.0 };
    return { id: 'wilds', emoji: '🌿', name: 'แนวเนินรอบมหานคร', y: heightAt(x, z) };
  };

  const object = new THREE.Group();
  object.name = 'metropolisWorld';
  object.add(terrainGroup, riverGroup, massingGroup);

  const activeColliders = colliders.slice();
  const setBlocks = (on) => {
    blocksVisible = !!on;
    massingGroup.visible = blocksVisible;
    colliders.length = 0;
    if (blocksVisible) colliders.push(...activeColliders);
  };

  const places = plan.places.map(p => ({
    name: p.label, label: p.label, key: p.id,
    x: p.x, z: p.z, heading: p.yaw, yaw: p.yaw, y: p.y,
  }));

  const level = {
    heightAt,
    standAt,
    waterDepthAt,
    surfaceAt,
    footing,
    confine,
    colliders,
    trunks: [],
    crowns: [],
    farDrop: 48.0,
    spawn: { ...plan.spawn },
    places,
    radius: 600,
    map: url('./assets/maps/metropolis-map.json'),
  };

  return {
    plan,
    level,
    object,
    places,
    terrainGroup,
    riverGroup,
    massingGroup,
    districtAt,
    setBlocks,
    get blocksVisible() { return blocksVisible; },
    update(dt) {
      elapsedT += dt;
      riverMat.uniforms.uTime.value += dt;
      if (windmillSails) windmillSails.rotation.z += dt * 0.55;
      if (bellPivot) bellPivot.rotation.x = Math.sin(elapsedT * 1.9) * 0.22;
      if (arcaneOuterRing) arcaneOuterRing.rotation.z += dt * 0.48;
      if (arcaneInnerRing) arcaneInnerRing.rotation.y -= dt * 0.72;
      if (arcaneCrystal) {
        arcaneCrystal.rotation.y += dt * 0.85;
        arcaneCrystal.position.y = 85.0 + Math.sin(elapsedT * 2.1) * 0.65;
      }
    },
    dispose() {
      chunkGeos.forEach(g => g.dispose());
      terrainMat.dispose();
      paintTex.dispose();
      cliffPaint.dispose();
      sandPaint.dispose();
      pathPaint.dispose();
      if (riverGeo) riverGeo.dispose();
      riverMat.dispose();
      massMeshes.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
      if (windmillSails) { windmillSails.geometry.dispose(); windmillSails.material.dispose(); }
      extraDisposables.forEach(x => x.dispose());
    },
  };
}
