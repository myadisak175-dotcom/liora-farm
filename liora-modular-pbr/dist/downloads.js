// Build ZIPs only on download. The static site stores each model or map once.
// Entries use ZIP method 0 since GLB, JPG and PNG data is already compressed.
const packs = {
  "CutStone-2K": [
    "CutStone-PBR/BaseColor.png",
    "CutStone-PBR/Height16.png",
    "CutStone-PBR/Normal_GL.png",
    "CutStone-PBR/ORH.png",
    "README-TH.txt"
  ],
  "Lime-Plaster": [
    "Lime-PBR/Abandoned.png",
    "Lime-PBR/BaseColor.png",
    "Lime-PBR/Fresh.png",
    "Lime-PBR/Height16.png",
    "Lime-PBR/Normal_GL.png",
    "Lime-PBR/ORH.png",
    "README-TH.txt"
  ],
  "liora-modules": [
    "Modules/base.glb",
    "Modules/baseB.glb",
    "Modules/boards.glb",
    "Modules/chimney.glb",
    "Modules/corner.glb",
    "Modules/cross.glb",
    "Modules/door.glb",
    "Modules/doorTop.glb",
    "Modules/floor.glb",
    "Modules/gable.glb",
    "Modules/jetty.glb",
    "Modules/light.glb",
    "Modules/plaster.glb",
    "Modules/post.glb",
    "Modules/roof.glb",
    "Modules/stone.glb",
    "Modules/stoneB.glb",
    "Modules/window.glb",
    "README-TH.txt"
  ],
  "liora-source": [
    "README-TH.txt",
    "README.md",
    "dist/AbandonedBay.jpg",
    "dist/Arch.jpg",
    "dist/Corner.jpg",
    "dist/CutStoneMoss.jpg",
    "dist/Detail.jpg",
    "dist/DetailArch.jpg",
    "dist/DetailCorner.jpg",
    "dist/DetailEaves.jpg",
    "dist/DetailEntry.jpg",
    "dist/DetailKiln.jpg",
    "dist/DetailMoss.jpg",
    "dist/DetailPane.jpg",
    "dist/DetailPlaster.jpg",
    "dist/DetailRoof.jpg",
    "dist/DetailWood.jpg",
    "dist/Eaves.jpg",
    "dist/EavesCompare.jpg",
    "dist/Entry.jpg",
    "dist/FreshBay.jpg",
    "dist/Kiln.jpg",
    "dist/LimeAbandoned.jpg",
    "dist/LimeFresh.jpg",
    "dist/Liora-Stone.jpg",
    "dist/LowPoly.jpg",
    "dist/Moss.jpg",
    "dist/Pane.jpg",
    "dist/Plaster.jpg",
    "dist/PlasterCompare.jpg",
    "dist/Roof.jpg",
    "dist/StoneMoss.jpg",
    "dist/Wood.jpg",
    "dist/alternate.jpg",
    "dist/close.jpg",
    "dist/door.jpg",
    "dist/downloads.js",
    "dist/editor.js",
    "dist/flat.jpg",
    "dist/index.html",
    "dist/lib/BufferGeometryUtils.js",
    "dist/lib/GLTFLoader.js",
    "dist/lib/LICENSE-Three.txt",
    "dist/lib/OrbitControls.js",
    "dist/lib/three.mjs",
    "dist/moss.js",
    "dist/parallax.js",
    "dist/stone.js",
    "dist/style.css",
    "dist/swatch.js",
    "dist/viewer.js",
    "dist/weather.js",
    "export.sh",
    "index.html",
    "package.json",
    "src/art/infill.png",
    "src/art/limestone-cut.jpg",
    "src/art/limewash.jpg",
    "src/art/stone.png",
    "src/art/terracotta.png",
    "src/art/timber.png",
    "src/ashlar-layout.mjs",
    "src/ashlar-maps.mjs",
    "src/ashlar.mjs",
    "src/build.mjs",
    "KIT-TH.md",
    "dist/kit.html",
    "dist/KitInn.jpg",
    "dist/KitValleys.jpg",
    "dist/KitHipCap.jpg",
    "dist/KitMerchant.jpg",
    "dist/kit.css",
    "dist/kit.js",
    "dist/kit-layout.js",
    "dist/kit-links.js",
    "dist/KitLinks.jpg",
    "dist/kit-joinery.js",
    "dist/KitDoors.jpg",
    "dist/KitWindows.jpg",
    "dist/KitTrim.jpg",
    "dist/kit-market.js",
    "dist/kit-roofs.js",
    "dist/kit-joints.js",
    "dist/kit-mesh.js",
    "dist/kit-export.js",
    "dist/kit-parts.js",
    "dist/kit-frame.js",
    "dist/KitFrame.jpg",
    "kit-test.mjs",
    "src/ceramics.mjs",
    "src/chimney.mjs",
    "src/clay-maps.mjs",
    "src/finish.mjs",
    "src/forms.mjs",
    "src/joinery-maps.mjs",
    "src/joinery.mjs",
    "src/lime-layout.mjs",
    "src/lime-maps.mjs",
    "src/lime.mjs",
    "src/maps.mjs",
    "src/moss-maps.mjs",
    "src/roof.mjs",
    "src/timber-maps.mjs",
    "src/timber.mjs",
    "src/walls.mjs",
    "src/work/BaseColor.jpg",
    "src/work/BrickBaseColor.jpg",
    "src/work/BrickNormal_GL.jpg",
    "src/work/BrickORH.jpg",
    "src/work/ClearGlassBaseColor.jpg",
    "src/work/ClearGlassNormal_GL.jpg",
    "src/work/ClearGlassORH.jpg",
    "src/work/CutStoneBaseColor.jpg",
    "src/work/CutStoneNormal_GL.jpg",
    "src/work/CutStoneORH.jpg",
    "src/work/DoorBaseColor.jpg",
    "src/work/DoorNormal_GL.jpg",
    "src/work/DoorORH.jpg",
    "src/work/GlassBaseColor.jpg",
    "src/work/GlassNormal_GL.jpg",
    "src/work/GlassORH.jpg",
    "src/work/LimeBaseColor.jpg",
    "src/work/LimeNormal_GL.jpg",
    "src/work/LimeORH.jpg",
    "src/work/Normal_GL.jpg",
    "src/work/StoneORH.jpg",
    "src/work/TileBaseColor.jpg",
    "src/work/TileNormal_GL.jpg",
    "src/work/TileORH.jpg",
    "src/work/TimberBaseColor.jpg",
    "src/work/TimberNormal_GL.jpg",
    "src/work/TimberORH.jpg",
    "src/work/infill.jpg",
    "src/work/m1.jpg",
    "src/work/m2.jpg",
    "src/work/old.glb",
    "src/work/src1.jpg",
    "src/work/src2.jpg",
    "test.mjs"
  ]
};
const table = Uint32Array.from({length:256}, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ ((i & 1) ? 0xedb88320 : 0);
  return i;
});
function crc32(bytes) {
  let crc = -1;
  for (const b of bytes) crc = (crc >>> 8) ^ table[(crc ^ b) & 255];
  return ~crc;
}
function record(...fields) {
  // Single-element arrays denote four-byte fields. Other fields are two bytes.
  const bytes = new Uint8Array(fields.reduce((n,v) => n + (Array.isArray(v) ? 4 : 2),0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const v of fields) {
    if (Array.isArray(v)) {view.setUint32(at,v[0],true); at+=4;}
    else {view.setUint16(at,v,true); at+=2;}
  }
  return bytes;
}
export async function archive(pack, progress) {
  return zipFiles(packs[pack],progress,async name=>{
    const rel = pack === 'liora-source' || name === 'README-TH.txt' ? '../' : './';
    const res = await fetch(new URL(rel+name+'?v=18',import.meta.url));
    if (!res.ok) throw new Error(name+' '+res.status);
    return res.arrayBuffer();
  });
}
export async function zipFiles(files,progress,load) {
  const parts = [], directory = [];
  let offset = 0, dirSize = 0, next = 0, completed = 0;
  async function appendFiles() {
    while (next < files.length) {
      const name = files[next++];
      const data = new Uint8Array(await load(name));
      const key = new TextEncoder().encode(name);
      const fields = [20, 0x800, 0, 0, 0x5d8c, [crc32(data)], [data.length], [data.length], key.length, 0];
      const header = record([0x04034b50],...fields);
      const entry = record([0x02014b50],20,...fields,0,0,0,[0],[offset]);
      parts.push(header,key,data);
      directory.push(entry,key);
      offset += header.length + key.length + data.length;
      dirSize += entry.length + key.length;
      progress(++completed,files.length);
    }
  }
  await Promise.all(Array.from({length:4},appendFiles));
  return new Blob([...parts,...directory,record([0x06054b50],0,0,completed,completed,[dirSize],[offset],0)],{type:'application/zip'});
}
if (typeof document !== 'undefined') {
  for (const link of document.querySelectorAll('a[data-pack]')) {
    const initial = link.textContent;
    link.addEventListener('click',async event => {
      event.preventDefault();
      if (link.hasAttribute('aria-busy')) return;
      link.setAttribute('aria-busy','true');
      try {
        const pack = link.dataset.pack;
        const blob = await archive(pack, (n,total) => link.textContent = 'ZIP '+n+'/'+total);
        const temp = document.createElement('a');
        temp.href = URL.createObjectURL(blob);
        temp.download = pack+'.zip';
        document.body.append(temp);
        temp.click();
        temp.remove();
        setTimeout(()=>URL.revokeObjectURL(temp.href),60000);
        link.textContent = initial;
      } catch (e) {
        console.error(e);
        link.textContent = 'โหลดไม่ครบ · แตะเพื่อลองใหม่';
      } finally {
        link.removeAttribute('aria-busy');
      }
    });
  }
}
