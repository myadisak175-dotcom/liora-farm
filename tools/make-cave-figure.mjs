#!/usr/bin/env node
// make-cave-figure.mjs  —  a statue made elsewhere (a model sent as an .fbx), made ready for the caves' kit: a FIGURE
// (since 30 Nov 2026, the moon cathedral; the user, with her model of the moon goddess: "ทำให้เบาลง ใส่ texture แบบเทพ
// จันทราในเกมส์ได้ไหม แล้วเอาแทนโมเดลในโถงจันทร์ทั้งหมด")
//
//   node tools/make-cave-figure.mjs NAME [--tris 10000]
//     reads   tools/cave-rooms/figures/NAME.fbx       the model as it was sent (a binary FBX: its first mesh; no
//                                                    materials, no pictures, no bones are read: the kit gives it its own
//                                                    stone, as it gives every carved thing)
//     writes  tools/cave-rooms/figures/NAME.bin + .json   what tools/make-cave-room.py lays in a room where its
//                                                    description says { "figure": { "name": NAME, ... } }
//
// What it does to the model, in order:
//   1. its own frame: the model's up is up (an FBX made by Blender says Y), its foot's middle (the middle of what is within
//      FOOT of its lowest point) at x = z = 0 and its lowest point at y = 0; scaled so it is 1 high (a room says how high
//      in metres: "high"). It faces the way the model faced: +z (a room turns it by "turn", 0 toward +x, as every piece).
//   2. fewer triangles (--tris, 10 000 left of the 50 000 the moon goddess came with: her surface moved 0.08 % of her height): meshoptimizer's simplifier (MIT,
//      github.com/zeux/meshoptimizer, as tools/simplify-character.mjs uses it) takes away the triangles that change its shape
//      least; every vertex left keeps its own place. Its error is printed (a share of its height).
//   3. its normals: each corner the mean of the faces round its vertex that turn less than CREASE from its own face (so a
//      base's edges and a crescent's rim stay sharp and the folds of a robe stay round); a vertex on a crease is split.
//   4. its faces wound to face outward (the whole's volume made positive).
//   5. what a room needs to know of it: its bounds, how far its foot reaches from its middle ("foot", for her walls), and
//      THE CRADLE: where a moon held up in a crescent at its top would hang (the middle of the circle through the crescent's
//      two horns and the inside of its bottom), for a lamp there.
//   A hollow under its foot (as a model made to be printed has: the moon goddess's) is left as it is: the bake fills it
//   (tools/make-cave-room.py, figure_of) and leaves its faces out.
// NAME.bin: float32 positions (n × 3), float32 normals (n × 3), uint32 triangles (m × 3), one after another; NAME.json says
// n, m and the rest. Needs meshoptimizer: npm install meshoptimizer (in this folder or any folder above it).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cave-rooms', 'figures');
const argv = process.argv.slice(2);
const opt = (name, d) => { const i = argv.indexOf('--' + name); return i >= 0 ? +argv[i + 1] : d; };
const NAME = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
if (!NAME) { console.log('node tools/make-cave-figure.mjs NAME [--tris 10000]'); process.exit(1); }
const TRIS = opt('tris', 10000);
const CREASE = 40 * Math.PI / 180;      // a corner's normal takes the faces round it that turn less than this from its own
const FOOT = 0.02;                       // of its height: what of it counts as its foot (its lowest)

// ---- the FBX: a binary one's node tree (7.x), its first mesh's vertices and polygons
function readFbx(file) {
  const b = fs.readFileSync(file);
  if (b.subarray(0, 20).toString('latin1') !== 'Kaydara FBX Binary  ') throw new Error(`${file}: not a binary FBX`);
  const ver = b.readUInt32LE(23), wide = ver >= 7500;
  const node = (o) => {
    const end = wide ? Number(b.readBigUInt64LE(o)) : b.readUInt32LE(o);
    const nprop = wide ? Number(b.readBigUInt64LE(o + 8)) : b.readUInt32LE(o + 4);
    o += wide ? 24 : 12;
    const nl = b[o]; o += 1;
    if (end === 0) return [null, o];
    const name = b.subarray(o, o + nl).toString('latin1'); o += nl;
    const props = [];
    for (let k = 0; k < nprop; k++) {
      const t = String.fromCharCode(b[o]); o += 1;
      if ('YCIFDL'.includes(t)) {
        const r = { Y: [2, (p) => b.readInt16LE(p)], C: [1, (p) => b[p] !== 0], I: [4, (p) => b.readInt32LE(p)], F: [4, (p) => b.readFloatLE(p)], D: [8, (p) => b.readDoubleLE(p)], L: [8, (p) => Number(b.readBigInt64LE(p))] }[t];
        props.push(r[1](o)); o += r[0];
      } else if ('fdlib'.includes(t)) {
        const n = b.readUInt32LE(o), enc = b.readUInt32LE(o + 4), cl = b.readUInt32LE(o + 8); o += 12;
        let raw = b.subarray(o, o + cl); o += cl;
        if (enc === 1) raw = zlib.inflateSync(raw);
        const T = { f: Float32Array, d: Float64Array, l: BigInt64Array, i: Int32Array, b: Uint8Array }[t];
        const copy = new Uint8Array(raw.length); copy.set(raw);
        props.push(new T(copy.buffer, 0, n));
      } else if (t === 'S' || t === 'R') {
        const n = b.readUInt32LE(o); o += 4;
        props.push(t === 'S' ? b.subarray(o, o + n).toString('latin1') : b.subarray(o, o + n)); o += n;
      } else throw new Error(`${file}: a property of a kind not known (${t}) at ${o}`);
    }
    const kids = [];
    while (o < end) {
      const [k, o2] = node(o);
      o = o2;
      if (!k) break;
      kids.push(k);
    }
    return [{ name, props, kids }, end];
  };
  const top = [];
  for (let o = 27; o < b.length - 200;) {
    const [n, o2] = node(o);
    if (!n) break;
    top.push(n); o = o2;
  }
  const find = function* (nodes, name) { for (const n of nodes) { if (n.name === name) yield n; yield* find(n.kids, name); } };
  const settings = {};
  for (const p of find(top, 'P')) if (['UpAxis', 'UpAxisSign', 'FrontAxis', 'FrontAxisSign'].includes(p.props[0])) settings[p.props[0]] = p.props[4];
  const g = find(top, 'Geometry').next().value;
  if (!g) throw new Error(`${file}: no mesh in it`);
  const V = Float64Array.from(find(g.kids, 'Vertices').next().value.props[0]);
  const P = find(g.kids, 'PolygonVertexIndex').next().value.props[0];
  const tris = [];
  for (let i = 0, start = 0; i < P.length; i++) {           // (a polygon of n corners: a fan of n - 2 triangles)
    if (P[i] < 0) {
      const poly = Array.from(P.subarray(start, i + 1), (v) => (v < 0 ? -v - 1 : v));
      for (let k = 1; k + 1 < poly.length; k++) tris.push(poly[0], poly[k], poly[k + 1]);
      start = i + 1;
    }
  }
  return { version: ver, settings, positions: V, indices: Uint32Array.from(tris) };
}

const src = path.join(HERE, NAME + '.fbx');
const fbx = readFbx(src);
if ((fbx.settings.UpAxis ?? 1) !== 1) throw new Error(`${NAME}.fbx: its up is not Y (UpAxis ${fbx.settings.UpAxis}): turn it so in Blender first`);
let pos = fbx.positions;
let n = pos.length / 3;
console.log(`${NAME}.fbx (FBX ${fbx.version}): ${n} vertices, ${fbx.indices.length / 3} triangles`);

// ---- 1. its own frame
let y0 = Infinity, y1 = -Infinity;
for (let i = 0; i < n; i++) { y0 = Math.min(y0, pos[i * 3 + 1]); y1 = Math.max(y1, pos[i * 3 + 1]); }
const H = y1 - y0;
let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
for (let i = 0; i < n; i++) {
  if (pos[i * 3 + 1] > y0 + FOOT * H) continue;
  fx0 = Math.min(fx0, pos[i * 3]); fx1 = Math.max(fx1, pos[i * 3]); fz0 = Math.min(fz0, pos[i * 3 + 2]); fz1 = Math.max(fz1, pos[i * 3 + 2]);
}
const cx = (fx0 + fx1) / 2, cz = (fz0 + fz1) / 2;
const P32 = new Float32Array(n * 3);
for (let i = 0; i < n; i++) { P32[i * 3] = (pos[i * 3] - cx) / H; P32[i * 3 + 1] = (pos[i * 3 + 1] - y0) / H; P32[i * 3 + 2] = (pos[i * 3 + 2] - cz) / H; }

// ---- 2. fewer triangles
await MeshoptSimplifier.ready;
const [kept, error] = MeshoptSimplifier.simplify(fbx.indices, P32, 3, Math.min(fbx.indices.length, TRIS * 3), 0.05, []);
const used = new Int32Array(n).fill(-1);
let m = 0;
for (const v of kept) if (used[v] < 0) used[v] = m++;
const Q = new Float32Array(m * 3);
for (let i = 0; i < n; i++) if (used[i] >= 0) Q.set(P32.subarray(i * 3, i * 3 + 3), used[i] * 3);
let T = Uint32Array.from(kept, (v) => used[v]);
console.log(`  fewer: ${T.length / 3} triangles, ${m} vertices; its surface moved at most ${(error * 100).toFixed(2)} % of its height`);

// ---- 4. wound outward (the volume it holds positive)
let vol = 0;
for (let t = 0; t < T.length; t += 3) {
  const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
  vol += Q[a] * (Q[b + 1] * Q[c + 2] - Q[b + 2] * Q[c + 1]) - Q[a + 1] * (Q[b] * Q[c + 2] - Q[b + 2] * Q[c]) + Q[a + 2] * (Q[b] * Q[c + 1] - Q[b + 1] * Q[c]);
}
if (vol < 0) for (let t = 0; t < T.length; t += 3) { const k = T[t + 1]; T[t + 1] = T[t + 2]; T[t + 2] = k; }

// ---- 3. its normals, split at its creases
const nt = T.length / 3, FN = new Float32Array(nt * 3);
for (let t = 0; t < nt; t++) {
  const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
  const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
  FN[t * 3] = uy * vz - uz * vy; FN[t * 3 + 1] = uz * vx - ux * vz; FN[t * 3 + 2] = ux * vy - uy * vx;      // (as long as twice its area)
}
const around = Array.from({ length: m }, () => []);
for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) around[T[t * 3 + k]].push(t);
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cosC = Math.cos(CREASE), outP = [], outN = [], key = new Map(), outT = new Uint32Array(T.length);
for (let t = 0; t < nt; t++) {
  const f = unit(FN[t * 3], FN[t * 3 + 1], FN[t * 3 + 2]);
  for (let k = 0; k < 3; k++) {
    const v = T[t * 3 + k];
    let sx = 0, sy = 0, sz = 0;
    for (const u of around[v]) {
      const g = unit(FN[u * 3], FN[u * 3 + 1], FN[u * 3 + 2]);
      if (g[0] * f[0] + g[1] * f[1] + g[2] * f[2] >= cosC) { sx += FN[u * 3]; sy += FN[u * 3 + 1]; sz += FN[u * 3 + 2]; }
    }
    const N = unit(sx, sy, sz);
    const id = `${v}|${Math.round(N[0] * 200)}|${Math.round(N[1] * 200)}|${Math.round(N[2] * 200)}`;
    let w = key.get(id);
    if (w === undefined) { w = outP.length / 3; key.set(id, w); outP.push(Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2]); outN.push(...N); }
    outT[t * 3 + k] = w;
  }
}
const nv = outP.length / 3;
console.log(`  normals split at creases over ${Math.round(CREASE * 180 / Math.PI)}°: ${nv} vertices`);

// ---- 5. what a room needs to know of it
const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
let foot = 0, reach = 0;
for (let i = 0; i < nv; i++) {
  for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], outP[i * 3 + k]); box[k + 3] = Math.max(box[k + 3], outP[i * 3 + k]); }
  const r = Math.hypot(outP[i * 3], outP[i * 3 + 2]);
  reach = Math.max(reach, r);
  if (outP[i * 3 + 1] < FOOT) foot = Math.max(foot, r);
}
// the cradle: of what is in its top tenth, the two horns' tips (the highest either side) and the inside of the crescent's
// bottom (the highest of what lies within 1 % of its height of the middle, below the horns' tips' lower one by a third of
// the way down to the crescent's lowest): the circle through the three; its middle, at the crescent's own depth
const top = [];
for (let i = 0; i < nv; i++) if (outP[i * 3 + 1] > 0.86) top.push(i);
const hornL = top.reduce((a, i) => (outP[i * 3] < 0 && (a < 0 || outP[i * 3 + 1] > outP[a * 3 + 1]) ? i : a), -1);
const hornR = top.reduce((a, i) => (outP[i * 3] > 0 && (a < 0 || outP[i * 3 + 1] > outP[a * 3 + 1]) ? i : a), -1);
let cradle = null;
if (hornL >= 0 && hornR >= 0) {
  const tipY = Math.min(outP[hornL * 3 + 1], outP[hornR * 3 + 1]);
  const mid = top.filter((i) => Math.abs(outP[i * 3]) < 0.01);
  const low = Math.min(...mid.map((i) => outP[i * 3 + 1]));
  // the inside of the bottom: the lowest of the middle's points that face up (the crescent's inner face), over its outer bottom
  const ins = mid.filter((i) => outN[i * 3 + 1] > 0.5 && outP[i * 3 + 1] < tipY - (tipY - low) * 0.3);
  if (ins.length) {
    const b = ins.reduce((a, i) => (outP[i * 3 + 1] > outP[a * 3 + 1] ? i : a), ins[0]);
    const [x1, y1] = [outP[hornL * 3], outP[hornL * 3 + 1]], [x2, y2] = [outP[hornR * 3], outP[hornR * 3 + 1]], [x3, y3] = [outP[b * 3], outP[b * 3 + 1]];
    const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    const ux = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / d;
    const uy = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / d;
    const depth = mid.reduce((s, i) => s + outP[i * 3 + 2], 0) / mid.length;
    cradle = { at: [+ux.toFixed(4), +uy.toFixed(4), +depth.toFixed(4)], r: +Math.hypot(x3 - ux, y3 - uy).toFixed(4) };
  }
}
const bin = Buffer.concat([Buffer.from(new Float32Array(outP).buffer), Buffer.from(new Float32Array(outN).buffer), Buffer.from(outT.buffer)]);
fs.writeFileSync(path.join(HERE, NAME + '.bin'), bin);
const info = {
  name: NAME, about: `made by tools/make-cave-figure.mjs from ${NAME}.fbx: 1 high, its foot's middle at x = z = 0, its lowest at y = 0, facing +z; read by tools/make-cave-room.py`,
  source: { file: NAME + '.fbx', triangles: fbx.indices.length / 3, high: +H.toFixed(4) },
  vertices: nv, triangles: outT.length / 3, crease: Math.round(CREASE * 180 / Math.PI), error: +error.toFixed(5),
  box: box.map((v) => +v.toFixed(4)), foot: +foot.toFixed(4), reach: +reach.toFixed(4), cradle,
};
fs.writeFileSync(path.join(HERE, NAME + '.json'), JSON.stringify(info, null, 1) + '\n');
console.log(`wrote tools/cave-rooms/figures/${NAME}.bin (${(bin.length / 1024).toFixed(0)} kB) + .json:`, JSON.stringify({ box: info.box, foot: info.foot, reach: info.reach, cradle }));
