// Run after npm run models. Check every V2 part and assembly through the viewer's GLB path.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from './dist/lib/three.mjs';
import {GLTFLoader} from './dist/lib/GLTFLoader.js';
import {labels,assemble,fresh} from './dist/kit-parts.js';
import {layout,houses} from './dist/kit-layout.js';
import {encode} from './dist/kit-export.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{assert(blob.size);return {width:1024,height:1024,close(){}}};
const src=Uint8Array.from(readFileSync('dist/Liora-House-PBR.glb')).buffer;
assert.equal(fresh.length,32);assert.equal(Object.keys(labels).length,50);
const loader=new GLTFLoader();
const count=obj=>obj.children.reduce((s,m)=>s+m.geometry.index.count/3,0);
async function roundtrip(name,list,far=false){
 const obj=assemble(list,far);
 const out=await encode(obj,src,name,list).arrayBuffer();
 assert.equal(new DataView(out).getUint32(8,true),out.byteLength);
 const {scene,parser}=await loader.parseAsync(out,'');
 assert.deepEqual(parser.json.nodes[0].extras.placements,JSON.parse(JSON.stringify(list)));
 let tris=0;
 scene.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry;
   tris+=g.index.count/3;
   assert(g.index.array.every(i=>i<g.attributes.position.count),name);
   for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite),name);
   if(o.material.name.endsWith('_PBR'))assert(o.material.map&&o.material.normalMap&&o.material.roughnessMap,name);
 });
 assert.equal(tris,count(obj));assert(tris>0);
 const a=new T.Box3().setFromObject(obj),b=new T.Box3().setFromObject(scene);
 assert(a.min.distanceTo(b.min)<1e-5&&a.max.distanceTo(b.max)<1e-5);
 return tris;
}
for(const id of Object.keys(labels))await roundtrip(id,[{id}]);
console.log('50 modules, embedded maps and local pivots checked');
for(const id of Object.keys(houses)){
 for(const rail of ['crossRail','rail','none']){
   const list=layout(id,rail);
   assert(list.every(p=>Object.hasOwn(labels,p.id)));
   assert.equal(list.filter(p=>p.id==='door').length,1);
   const has=rail!=='none'&&id!=='cottage';
   for(const key of ['deck','french','endRail','bracket'])assert.equal(list.some(p=>p.id===key),has);
   assert.equal(list.filter(p=>p.id==='deck').length,list.filter(p=>p.id===rail).length);
   const near=await roundtrip('House-'+id,list),far=await roundtrip('House-'+id,list,true);
   assert(far<near);console.log(id,rail,near,far);
 }
}
// Probe all roof interiors at grid centres. Every roof covers its own plan,
// including the offset L and T wings, with no geometry across the courtyard.
for(const id of Object.keys(houses))for(const far of [true,false]){
 const model=assemble([{id}],far);
 const tile=model.children.find(m=>m.name==='tile');
 tile.material=new T.MeshBasicMaterial({side:T.DoubleSide});
 const down=new T.Vector3(0,-1,0);
 for(const {x,z,turn} of layout(id).filter(p=>p.id==='post')){
   const ray=new T.Raycaster(new T.Vector3(x+.026,8,z+.034),down);
   assert(ray.intersectObject(tile).length,id+' post '+[x,z,turn]);
 }
 if(['manor','inn'].includes(id))assert.equal(new T.Raycaster(new T.Vector3(-4,8,3),down).intersectObject(tile).length,0);
}
console.log('Roof coverage checked');
