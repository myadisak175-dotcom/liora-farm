// town-backdrop.js
// The half-timbered town (assets/town/town.glb, made by tools/town-kit/build.sh; docs/town-kit.md) for a page other than
// its own viewer to look at: one level of detail of every house, and what every level shares (chimneys, fire walls, the
// fittings round the houses), merged by material into one mesh each (one draw a material, not one a piece), in plain
// colours (the town's textures are hers to paint: docs/world-rules.md, *Houses and the town*). The model's own ground and
// road are left out: the page lays its own. Its copies are expanded only for the level asked for (docs/town-kit.md, *iOS*:
// the viewer expanding all three is what made it heavy).
//
//   const town = await loadTownBackdrop({ url, level: 1 })    level 0 | 1 | 2 (1: no bevels; 2: no tile rows, docs/town-kit.md)
//   town.object        the meshes (add to the scene)
//   town.footprints    [{ id, rects: [[x0, x1, z0, z1]], eave, ridge }] in three.js metres: each house's walls, the height of
//                      its eaves and, roughly, of its ridge (the eaves plus half its narrower side at the roofs' 52°)
//   town.triangles     how many it draws

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The five houses set by hand (A-E), as the viewer has them (tools/town-kit/preview.html, BUILDINGS): the rest come with the
// model's facts (assets/town/town_config.json)
const CLASSIC = {
  a: { rects: [[-16, -8, -6, 6]], eave: 5.8 },
  b: { rects: [[0, 12, -4, 4]], eave: 5.8 },
  c: { rects: [[16, 28, -6, 2], [20, 28, 2, 6]], eave: 6.4 },
  d: { rects: [[-9, -3, 12.5, 18.5]], eave: 2.8 },
  e: { rects: [[8, 24, 16.5, 24.5], [10, 18, 12.5, 16.5]], eave: 5.8 },
};
const PITCH = Math.tan(52 * Math.PI / 180);
const PART = /^[a-z][a-z0-9]*_(facade|roof|tiles|dtiles|trim|brackets)(?:_\d+)?$/;      // a house's own pieces at level 0
const GROUND = new Set(['grass', 'path']);                                              // the model's ground and road

export async function loadTownBackdrop({ url = './assets/town/town.glb', config = './assets/town/town_config.json', level = 1 } = {}) {
  const [gltf, cfg] = await Promise.all([
    new GLTFLoader().loadAsync(url),
    fetch(config).then((r) => r.json()),
  ]);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const keep = (name) => {
    if (/^lod[12](?:_\d+)?$/.test(name)) return level > 0 && name.startsWith(`lod${level}`);
    return level === 0 || !PART.test(name);
  };
  // every piece kept, each copy of it in its place, gathered by material
  const byMat = new Map();
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const take = (mesh) => {
    const mat = mesh.material, name = mat.name || 'stone';
    if (GROUND.has(name)) return;
    const g = mesh.geometry, P = g.attributes.position, I = g.index;
    const copies = mesh.isInstancedMesh ? mesh.count : 1;
    let bin = byMat.get(name);
    if (!bin) { bin = { color: mat.color.clone(), pos: [], idx: [], n: 0 }; byMat.set(name, bin); }
    for (let c = 0; c < copies; c++) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(c, m4); m4.premultiply(mesh.matrixWorld); } else m4.copy(mesh.matrixWorld);
      const pos = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m4); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      const flip = m4.determinant() < 0;                     // (a mirrored copy: its triangles turned back the right way)
      const tri = I ? I.count : P.count, idx = new Uint32Array(tri);
      for (let i = 0; i < tri; i += 3) {
        const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
        idx[i] = a + bin.n; idx[i + 1] = (flip ? d : b) + bin.n; idx[i + 2] = (flip ? b : d) + bin.n;
      }
      bin.pos.push(pos); bin.idx.push(idx); bin.n += P.count;
    }
  };
  for (const child of root.children) {
    if (!keep(child.name)) continue;
    child.traverse((o) => { if (o.isMesh) take(o); });
  }
  const object = new THREE.Group();
  object.name = 'town';
  let triangles = 0;
  for (const [name, bin] of byMat) {
    const pos = new Float32Array(bin.n * 3), count = bin.idx.reduce((s, a) => s + a.length, 0), idx = new Uint32Array(count);
    let p = 0, q = 0;
    for (const a of bin.pos) { pos.set(a, p); p += a.length; }
    for (const a of bin.idx) { idx.set(a, q); q += a.length; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    // the model's colours are what the viewer shows as they are: read them as such (sRGB), so they come out the same
    const c = bin.color;
    const material = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace), flatShading: true });
    material.name = name;
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    object.add(mesh);
    triangles += count / 3;
  }
  root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });      // (the model as loaded: not needed any more)
  const footprints = [];
  for (const [id, b] of [...Object.entries(CLASSIC), ...Object.entries(cfg.BUILDINGS || {})]) {
    let narrow = Infinity;
    for (const [x0, x1, z0, z1] of b.rects) narrow = Math.min(narrow, x1 - x0, z1 - z0);
    footprints.push({ id, rects: b.rects.map((r) => r.slice()), eave: b.eave, ridge: b.eave + (narrow / 2) * PITCH });
  }
  return { object, footprints, triangles: Math.round(triangles) };
}
