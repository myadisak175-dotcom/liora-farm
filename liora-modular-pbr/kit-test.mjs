// Run after npm run models. Check every V2 part and assembly through the viewer's GLB path.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from './dist/lib/three.mjs';
import {GLTFLoader} from './dist/lib/GLTFLoader.js';
import {W} from './dist/kit-mesh.js';
import {additions} from './dist/kit-market.js';
import {labels,assemble,fresh} from './dist/kit-parts.js';
import {layout,houses} from './dist/kit-layout.js';
import {encode} from './dist/kit-export.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{assert(blob.size);return {width:1024,height:1024,close(){}}};
const src=Uint8Array.from(readFileSync('dist/Liora-House-PBR.glb')).buffer;
assert.equal(fresh.length,42);assert.equal(Object.keys(labels).length,60);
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
console.log('60 modules, embedded maps and local pivots checked');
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
// Probe near perimeter posts. Every roof covers its own plan,
// including the offset L and T wings, with no geometry across the courtyard.
for(const id of Object.keys(houses))for(const far of [true,false]){
 const model=assemble(id==='merchant'?layout(id).filter(p=>p.id.startsWith('roof')).map(p=>({...p,y:0})):[{id}],far);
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

// On both sides of every merchant roof joint, samples must hit actual
// tiles rather than the timber underneath. Also test a two-bay extension.
assert.equal(Object.keys(additions).length,10);
const merchant=layout('merchant');
for(const id of ['roofRun','roofEnd','lantern','porch','knee','storefront','flowers'])
 assert(merchant.some(p=>p.id===id),id);
for(const n of [2,4,6])for(const far of [false,true]){
 const row=Array.from({length:n},(_,i)=>({id:'roofRun',x:W*(i-(n-1)/2)}));
 row.push({id:'roofEnd',x:n*W/2},{id:'roofEnd',x:-n*W/2,turn:2});
 const tile=assemble(row,far).children.find(m=>m.name==='tile');
 tile.material=new T.MeshBasicMaterial({side:T.DoubleSide});
 for(let i=0;i<=n;i++)for(const dx of [-.002,.002])
   for(const z of [-2.71,-1.45,-.22,.2,1.71,2.71]){
     const ray=new T.Raycaster(new T.Vector3((i-n/2)*W+dx,6,z),new T.Vector3(0,-1,0));
     assert(ray.intersectObject(tile).length,'open tile joint '+[n,i,dx,z,far]);
   }
}
console.log('2, 4 and 6-bay roof seams and end returns checked at both LODs');
