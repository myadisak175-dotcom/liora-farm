// Run after npm run models. Check every V2 part and assembly through the viewer's GLB path.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from './dist/lib/three.mjs';
import {GLTFLoader} from './dist/lib/GLTFLoader.js';
import {W} from './dist/kit-mesh.js';
import {plans,pitch,plate,over} from './dist/kit-roofs.js';
import {lengths,joints} from './dist/kit-joints.js';
import {additions} from './dist/kit-market.js';
import {labels,assemble,fresh} from './dist/kit-parts.js';
import {links,linkParts} from './dist/kit-links.js';
import {layout,houses,linkLayout} from './dist/kit-layout.js';
import {encode} from './dist/kit-export.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{assert(blob.size);return {width:1024,height:1024,close(){}}};
const src=Uint8Array.from(readFileSync('dist/Liora-House-PBR.glb')).buffer;
assert.equal(fresh.length,105);assert.equal(Object.keys(labels).length,123);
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
console.log('123 modules, embedded maps and local pivots checked');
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
 const metal=model.children.find(m=>m.name==='solid');
 if(metal)metal.material=tile.material;
 const wing=plans[id].wing;
 for(const {x,z,turn} of layout(id).filter(p=>p.id==='post')){
   const ray=new T.Raycaster(new T.Vector3(x+.026,8,z+.034),down);
   const inner=wing!==undefined&&z===0&&Math.abs(Math.abs(x-wing)-W)<1e-5;
   const cover=inner?metal:tile;
   assert(ray.intersectObject(cover).length,id+' post '+[x,z,turn]);
   if(inner)assert(!ray.intersectObject(tile).length,'tile crossing channel');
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

// Export real leaf pivots. Rotate in the imported scene and check the static casing.
import {doors,windows,trim} from './dist/kit-joinery.js';
for(const set of [doors,windows,trim])assert.equal(Object.keys(set).length,8);
for(const id of Object.keys(doors)){
 const list=[{id,paint:'sage'}];
 const {scene}=await loader.parseAsync(await encode(assemble(list),src,id,list).arrayBuffer(),'');
 const frame=scene.getObjectByName('Frame'),bounds=o=>new T.Box3().setFromObject(o);
 const before=bounds(frame);
 for(const key of id==='twinDoor'?['Leaf_L','Leaf_R']:id==='dutchDoor'?['Upper','Lower']:['Leaf_L']){
   const leaf=scene.getObjectByName(key);
   assert(Math.abs(leaf.position.x)>.49);
   leaf.rotation.y=leaf.userData.openY;
   scene.updateMatrixWorld(true);
   assert(bounds(leaf).max.z>.7);
   assert(bounds(frame).equals(before));
 }
}
const byCost=group=>Object.keys(group).sort((a,b)=>count(assemble([{id:b}]))-count(assemble([{id:a}])))[0];
const heavy={door:byCost(doors),window:byCost(windows),paint:'sea'};
console.log('Largest pair',heavy);
for(const id of Object.keys(houses)){
 const list=layout(id,'rail',heavy);
 assert.equal(list.filter(p=>p.id===heavy.door&&p.backing).length,1);
 assert(list.some(p=>p.id===heavy.window));
 assert(!list.some(p=>['light','door','doorTop'].includes(p.id)));
 console.log(id,'custom tris',await roundtrip(id,list));
}
const nightList=[{id:'lancet',paint:'berry'}];
const night=await loader.parseAsync(await encode(assemble(nightList),src,'night',nightList,true).arrayBuffer(),'');
let lit=false;
night.scene.traverse(o=>{if(o.material?.name==='Glass_PBR')lit=!!o.material.emissiveMap&&o.material.emissiveIntensity>1});
assert(lit);
console.log('All door pivots, custom houses and warm glass passed');

// Follow each valley from the saddle to the eave in both LODs.
// No ridge or ceramic tile may cross the central channel. Check both
// cut edges for coverage independently of the timber deck underneath.
assert.equal(Object.keys(joints).length,7);
for(const id of ['manor','inn'])for(const far of [false,true]){
 const {wing}=plans[id],reach=W+over;
 const obj=assemble([{id}],far);
 for(const m of obj.children)m.material=new T.MeshBasicMaterial({side:T.DoubleSide});
 const probe=(sign,d,x)=>{
   const origin=new T.Vector3(wing+sign*(d+x/Math.SQRT2),8,-W+d-x/Math.SQRT2);
   const ray=new T.Raycaster(origin,new T.Vector3(0,-1,0));
   return ray.intersectObjects(obj.children).filter(hit=>hit.object.name!=='wood');
 };
 for(const sign of id==='manor'?[-1]:[-1,1]){
   for(let i=0;i<17;i++){
     const d=.32+i*(reach-.32-.01)/16;
     const hit=probe(sign,d,0)[0];
     assert.equal(hit?.object.name,'solid',id+' '+d);
     assert(Math.abs(hit.point.y-(plate+(W-d)*pitch+.016))<1e-5);
     for(const x of [-.1,.1])assert.equal(probe(sign,d,x)[0]?.object.name,'solid');
     if(d<reach-.21)for(const s of [-1,1]){
       for(const x of [.127,.147,.159,.161,.198,.24])assert(probe(sign,d,s*x).length,id+' gap '+d+' '+x);
       assert(probe(sign,d,s*.275).some(hit=>hit.object.name==='tile'),id+' missing pan at '+d);
     }
   }
 }
 if(id==='manor'){
   const ray=new T.Raycaster(new T.Vector3(wing+1,8,-W-1),new T.Vector3(0,-1,0));
   assert.equal(ray.intersectObjects(obj.children)[0].object.name,'roof');
 }
}
for(const [id,factor] of Object.entries(lengths)){
 const geom=assemble([{id}]).children[0].geometry;
 const p=geom.attributes.position,d=(W+over)*factor;
 for(const t of [0,d]){
   const expected=new T.Vector3(t+.038/Math.SQRT2,.016-t*pitch,t-.038/Math.SQRT2);
   assert(Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i)).some(v=>v.distanceTo(expected)<1e-5));
 }
}
console.log('Metal valley coverage, exposed troughs, convex hip and three lengths passed');

// The swept clay shell has a continuous inside and outside, no exposed
// wooden core, a lifted end and a high anchor compatible with the kit.
const hipCover=assemble([{id:'hipCap'}]);
assert.deepEqual(hipCover.children.map(m=>m.name),['roof']);
const shell=hipCover.children[0].geometry,positions=shell.attributes.position;
const edges=new Map();
function vertex(i){return new T.Vector3().fromBufferAttribute(positions,shell.index.getX(i))}
for(let i=0;i<shell.index.count;i+=3){
 const v=[vertex(i),vertex(i+1),vertex(i+2)];
 assert(new T.Triangle(...v).getArea()>1e-10);
 const keys=v.map(p=>p.toArray().join(','));
 for(let j=0;j<3;j++){
   const a=keys[j],b=keys[(j+1)%3],key=[a,b].sort().join('/');
   const [n,w]=edges.get(key)||[0,0];
   edges.set(key,[n+1,w+(a<b?1:-1)]);
 }
}
for(const pair of edges.values())assert.deepEqual(pair,[2,0]);
const reach=W+over,points=Array.from({length:positions.count},(_,i)=>new T.Vector3().fromBufferAttribute(positions,i));
const projection=p=>(p.x+p.z)/2;
assert(Math.abs(Math.min(...points.map(projection)))<1e-5);
const tip=points.filter(p=>projection(p)>reach+.15).reduce((a,b)=>a.y>b.y?a:b);
assert(projection(tip)>reach+.15&&tip.y>-pitch*reach+.24);
for(const far of [true,false])for(const id of ['hip','manor']){
 const obj=assemble([{id}],far);
 for(const m of obj.children)m.material=new T.MeshBasicMaterial({side:T.DoubleSide});
 for(const sx of id==='hip'?[-1,1]:[1])for(const sz of id==='hip'?[-1,1]:[-1]){
   const x=sx*(plans[id].w*W/2+over),z=sz*(plans[id].d*W/2+over);
   for(const d of [.24,.42,.62,.83,1.05])for(const offset of [-.35,-.15,0,.15,.35]){
     const origin=new T.Vector3(x-sx*(d+offset/2),7,z-sz*(d-offset/2));
     const ray=new T.Raycaster(origin,new T.Vector3(0,-1,0));
     const hit=ray.intersectObjects(obj.children)[0];
     assert(hit&&['roof','tile'].includes(hit.object.name),id+' exposed rafter '+[x,z,d,offset]);
     if(!offset)assert.equal(hit.object.name,'roof');
   }
 }
}
console.log('Closed hip cap, swept tip and five hip lines checked in both LODs');

// The frame view shares the house footprint, without replacing finished walls.
import {frameParts} from './dist/kit-frame.js';
const usedParts=new Set();
for(const [id,n] of Object.entries({merchant:8,town:6,cottage:6,hip:12,manor:14,inn:16})){
 const at=stage=>layout(id,'none',{stage});
 const base=at('base'),joists=at('joists'),frame=at('frame'),covered=at('covered');
 assert.equal(joists.filter(p=>p.id==='joists').length,n);
 assert.deepEqual(base.filter(p=>!p.id.endsWith('Deck')),joists);
 assert.deepEqual(covered.slice(0,frame.length),frame);
 const piers=base.filter(p=>p.id==='stonePier');
 const pos=p=>[p.x,p.z].join();
 assert.equal(new Set(piers.map(pos)).size,piers.length);
 assert.deepEqual(frame.filter(p=>['oakPost','hutPost'].includes(p.id)).map(pos),piers.map(pos));
 for(const p of frame){
   assert(Object.hasOwn(frameParts,p.id));
   usedParts.add(p.id);
   for(const k of ['sx','sy','sz'])assert((p[k]??1)>0);
 }
 const expected=id==='cottage'?[.42]:[.42,3.15];
 for(const y of expected){
   const floors=frame.filter(p=>p.id.endsWith('Deck')&&p.y===y);
   assert.equal(floors.reduce((a,p)=>a+(p.id==='oakDeck'?1:.5),0),n);
   for(const p of floors){
     if(id==='manor'&&p.z>0)assert(p.x>W/2);
     if(id==='inn'&&p.z>0)assert(Math.abs(p.x)<W);
   }
 }
 assert.equal(frame.filter(p=>p.id==='hipRafter').length,({hip:4,manor:2,inn:2}[id]||0));
 const counts=[];
 for(const [key,list] of Object.entries({joists,base,frame,covered})){
   counts.push(await roundtrip(id+'-'+key,list));
 }
 assert(await roundtrip(id+'-far',covered,true)<counts[3]);
 console.log('Structure',id,...counts);
}
assert.equal(usedParts.size,16);
console.log('All structural pieces used. Four assembly stages passed on six footprints.');

// Check the walk line independently of the scene bounds and triangle totals.
assert.equal(Object.keys(linkParts).length,16);
assert.equal(Object.keys(links).length,6);
for(const id of Object.keys(links)){
 const solo=linkLayout(id,true),street=linkLayout(id);
 const stream=id==='stream',front=id==='balcony';
 assert(street.every(p=>Object.hasOwn(labels,p.id)));
 assert.equal(street.filter(p=>p.id==='town').length,2);
 assert.equal(street.filter(p=>p.id==='passage').length,stream||front?0:2);
 if(front)assert.equal(street.filter(p=>p.id==='endRail').length,2);
 const tris=await roundtrip(id,solo);
 const total=await roundtrip(id+'-pair',street);
 assert(await roundtrip(id+'-far',street,true)<total);
 const model=assemble(street),testMat=new T.MeshBasicMaterial({side:T.DoubleSide});
 for(const m of model.children)m.material=testMat;
 model.updateMatrixWorld(true);
 const z=stream?2.5*W+.56:front?1.5*W+.63:W;
 const H=stream?0:3.15;
 for(const offset of [-.359,0,.359]){
   // Probe each side of the join. Float32 rounding can place a face a few nm off zero.
   for(let i=-32.5;i<=32.5;i++){
     const t=Math.abs(i)===.5?Math.sign(i)*1e-6:i/32.5*.999,x=stream?offset:W*t;
     const y=H+(stream?.46*(1-t*t):0);
     const pt=new T.Vector3(x,y+.24,z+(stream?W*t:offset));
     const hit=new T.Raycaster(pt,new T.Vector3(0,-1,0),0,.32).intersectObject(model)[0];
     assert(hit&&Math.abs(hit.point.y-y)<.018,[id,t,hit?.point.y,y]);
   }
   if(!stream){
     const from=new T.Vector3(-W-.105,H,z+offset);
     for(const h of [.09,.87,1.83]){
       from.y=H+h;
       const hits=new T.Raycaster(from,new T.Vector3(1,0,0),0,2*W+.21).intersectObject(model);
       assert.equal(hits.length,0,[id,h,hits[0]?.point.x]);
     }
   }
 }
 console.log('Crossing',id,tris,total);
}

// Each seed generates a row with two joins. Exercise both ends separately
// as well as the fully attached lot and check the actual rendered vertices.
import {recipe,house,street,room,bays} from './dist/kit-rows.js';
const rowSamples=[];
for(let seed=1;seed<=200;seed++){
 let state=seed*6959;
 const rng=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const specs=[];
 for(let j=0;j<3;j++){
   const prev=specs.at(-1),L=seed===1?4.5:seed===2?14:4.5+rng()*9.5,D=4.5+rng()*4.5;
   const s=recipe(rng,{L,D,prev,shop:rng()<.33,ends:[j?'party':'shown',j<2?'party':'shown']});
   if(prev){
     assert(s.floors!==prev.floors||s.gable!==prev.gable);
     for(const k of ['door','window','paint'])assert.notEqual(s[k],prev[k]);
   }
   for(const len of [L,D+s.front])for(const w of bays(len)){
     if(w>.2)assert(Math.abs(w/(w>1.9?W:W/2)-1)<.10001);
   }
   specs.push(s);
 }
 for(const [j,s] of specs.entries()){
   const {parts}=house(s,{left:specs[j-1],right:specs[j+1]});
   assert(parts.every(p=>Object.hasOwn(labels,p.id)));
   for(const zone of ['front','back']){
     const bays=parts.filter(p=>p.zone===zone&&p.bay==='stone');
     assert(Math.abs(bays.reduce((sum,p)=>sum+p.sx*W,0)-s.L)<.01);
     assert(bays.every(p=>Math.abs(p.z+(zone==='front'?0:s.D))<.01));
   }
   const box=new T.Box3().setFromObject(assemble(parts,0));
   if(j)assert(Math.abs(box.min.x)<.001,[seed,j,'left',box.min.x]);
   if(j<2)assert(Math.abs(box.max.x-s.L)<.001,[seed,j,'right',box.max.x-s.L]);
   if(j===1)rowSamples.push({s,parts});
   if(seed<=10){
     const tris=zone=>count(assemble(parts.filter(p=>p.zone===zone)));
     assert(tris('front')>=2*tris('back'),[seed,j,'rear budget',tris('front'),tris('back')]);
   }
 }
}
for(const gable of [false,true]){
 const s={...rowSamples[0].s,gable};
 const {parts}=house(s,{left:s,right:s});
 assert(!parts.some(p=>p.strip));
 const obj=assemble(parts);
 for(const m of obj.children){
   const g=m.geometry,px=i=>g.attributes.position.getX(g.index.getX(i));
   for(let i=0;i<g.index.count;i+=3){
     if(px(i)===px(i+1)&&px(i)===px(i+2)&&g.attributes.position.getY(g.index.getX(i))<s.eave-.4)
       assert(Math.min(Math.abs(px(i)),Math.abs(px(i)-s.L))>.001,'hidden end cap');
   }
 }
}
for(const L of [1.2,2.4,4.2]){
 const parts=house(room(L,5.4)).parts;
 const model=assemble(parts);
 for(const m of model.children)m.material=new T.MeshBasicMaterial({side:T.DoubleSide});
 for(const dx of [-.32,0,.32]){
   const ray=new T.Raycaster(new T.Vector3(L/2+dx,2.6,1),new T.Vector3(0,0,-1));
   assert(!ray.intersectObject(model).length,'clear under both arches');
 }
}
const road=street(7).parts;
for(const level of [0,1]){
 const obj=assemble(road,level);
 console.log('Street 7',level,count(obj),obj.children.length,'trial',level?201539:302919);
 checkPlanes(obj);
}
// Coplanar visible triangles of different materials. Partition by oriented
// plane first, then intersect convex triangles on the dominant projection.
function checkPlanes(obj,all=false){
 const buckets=new Map();
 for(const m of obj.children){
   const g=m.geometry,p=g.attributes.position;
   for(let i=0;i<g.index.count;i+=3){
     const pts=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,g.index.getX(i+k)));
     const normal=new T.Triangle(...pts).getNormal(new T.Vector3());
     if(!normal.lengthSq())continue;
     const key=[...normal,normal.dot(pts[0])].map(x=>Math.round(x*1e5)).join('/');
     const axis=normal.toArray().map(Math.abs),drop=axis.indexOf(Math.max(...axis));
     const tri=pts.map(v=>v.toArray().filter((_,k)=>k!==drop));
     if(!buckets.has(key))buckets.set(key,[]);
     const bucket=buckets.get(key);
     for(const other of bucket){
       if(!all&&other.name===m.name)continue;
       const separated=(t,u)=>t.some(([x,y],j)=>{
         const [a,b]=t[(j+1)%3],project=([v,w])=>(v-x)*(b-y)-(w-y)*(a-x);
         const sign=Math.sign(project(t[(j+2)%3]));
         return u.every(q=>sign*project(q)<1e-6);
       });
       if(!separated(tri,other.tri)&&!separated(other.tri,tri))assert.fail([key,other.name,m.name,'coplanar']);
     }
     bucket.push({name:m.name,tri});
   }
 }
}

// Level 2 uses only one opaque atlas and the original repeating tile map.
function auditLOD(list,cap){
 const model=assemble(list,2);
 assert(model.children.length<=2);
 for(const m of model.children){
   assert(['atlas','tile'].includes(m.name));
   assert(m.geometry.attributes.color);
   for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite),m.name);
 }
 assert(count(model)<=cap,[list[0].id,count(model),cap]);
 return model;
}
for(const id of Object.keys(labels))auditLOD([{id}],400);
function compareRoof(p){
 const near=assemble([p],true),far=assemble([p],2);
 const box=obj=>new T.Box3().setFromObject(obj);
 const a=box(near),b=box(far);
 for(const key of ['min','max'])for(const axis of ['x','y','z']){
   assert(Math.abs(a[key][axis]-b[key][axis])<.0301,[p.id,key,axis,a[key][axis],b[key][axis]]);
 }
 const tile=obj=>obj.children.find(m=>m.name==='tile')?.geometry;
 if(!tile(near))return;
 const source=tile(near),proxy=tile(far);
 // All original pan vertices keep both their position and their UV.
 for(let i=0;i<source.attributes.position.count;i++){
   const matches=Array.from({length:proxy.attributes.position.count},(_,j)=>j).some(j=>
     ['position','uv'].every(k=>{
       const attr=source.attributes[k],other=proxy.attributes[k];
       for(let c=0;c<attr.itemSize;c++)if(Math.abs(attr.getComponent(i,c)-other.getComponent(j,c))>.0001)return false;
       return true;
     }));
   assert(matches,p.id+' pan UV moved');
 }
}
for(const id of Object.keys(houses)){
 const list=layout(id),model=auditLOD(list,400);
 checkPlanes(model,true);
 console.log(id,'distant',count(model));
 for(const p of list)if([id,'roofRun','roofEnd','dormer','chimney','tallStack'].includes(p.id))compareRoof(p);
 for(const p of list.filter(p=>['window','pair','french','cross','bay','stone','stoneB'].includes(p.id))){
   const near=assemble([p],true),far=assemble([p],2);
   const surface=near.children.find(m=>m.name===(p.id.startsWith('stone')?'stone':'lime'));
   const a=new T.Box3().setFromObject(surface),b=new T.Box3().setFromObject(far);
   const key=p.turn>1?'min':'max',axis=p.turn%2?'x':'z';
   assert(Math.abs(a[key][axis]-b[key][axis])<.03,p.id);
 }
}
let largest=0;
for(const {s,parts} of rowSamples){
 const model=auditLOD(parts,s.L<=3*W?150:400);
 largest=Math.max(largest,count(model));
 compareRoof(parts.find(p=>p.rowRoof));
 const bounds=new T.Box3().setFromObject(model);
 assert(Math.abs(bounds.min.x)<.001&&Math.abs(bounds.max.x-s.L)<.001);
 for(const zone of ['front','back']){
   const list=parts.filter(p=>p.zone===zone&&p.bay);
   for(const bay of ['stone','timber']){
     const floor=list.filter(p=>(p.bay==='stone')===(bay==='stone'));
     if(!floor.length)continue;
     const box=new T.Box3().setFromObject(assemble(floor,2));
     assert(Math.abs(box.min.x)<.001&&Math.abs(box.max.x-s.L)<.001);
     const z=zone==='back'?-s.D:bay==='stone'?0:s.front;
     assert(Math.abs(box.min.z-z)<.03&&Math.abs(box.max.z-z)<.03);
   }
 }
}
for(const L of [4.5,5.01,5.09,5.65,6.78])for(const D of [4.5,5.01,7.2,9]){
 const heavy={...recipe(()=>.3,{L,D}),gable:false,floors:3,eave:9.83,rail:'rail',chimney:true,dormer:true};
 auditLOD(house(heavy).parts,150);
}
const scene2=auditLOD(road,Math.floor(count(assemble(road))*.01));
checkPlanes(scene2,true);
console.log('200 rows passed, largest interior proxy',largest,'Street 7 distant',count(scene2),scene2.children.length);
