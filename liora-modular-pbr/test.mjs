import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {info,exportHouse,stoneImages,defaults,applyStone} from './dist/stone.js';
import * as T from './dist/lib/three.mjs';
const p={...defaults,normal:2.4,rough:.43,ao:.34,size:1.65,tint:'#ddaa77'};
for(const name of ['Liora-House-PBR','Liora-House-Detail-PBR']){
 const original=Uint8Array.from(readFileSync('dist/'+name+'.glb')).buffer,copy=original.slice(0);
 const next=exportHouse(original,p).buffer;
 const a=info(original),b=info(next);
 assert.deepEqual(original,copy);
 assert.equal(next.byteLength,new DataView(next).getUint32(8,true));
 assert.deepEqual(a.doc.nodes,b.doc.nodes);
 assert.equal(b.material.normalTexture.scale,p.normal);
 assert.equal(b.material.occlusionTexture.strength,p.ao);
 assert.equal(b.material.pbrMetallicRoughness.roughnessFactor,p.rough);
 const live=new T.MeshStandardMaterial();
 const props={ySign:1,normalMap:new T.Texture(),aoMap:new T.Texture(),metalnessMap:new T.Texture(),roughnessMap:new T.Texture()};
 live.map=new T.Texture();
 applyStone(live,p,props);
 assert.equal(live.normalScale.x,p.normal);assert.equal(live.normalScale.y,p.normal);
 assert.equal(live.roughness,p.rough);assert.equal(live.aoMapIntensity,p.ao);
 assert.equal(live.map.repeat.x,1/p.size);assert.equal(live.normalMap.repeat.y,1/p.size);
 assert(live.color.toArray().every((x,i)=>Math.abs(x-b.material.pbrMetallicRoughness.baseColorFactor[i])<.000001));
 applyStone(live,p,props,true);assert.equal(live.normalMap,null);
 applyStone(live,defaults,props);assert.equal(live.normalScale.x,.78);
 const origMap=stoneImages(original),newMap=stoneImages(next);
 for(let i=0;i<3;i++)assert.deepEqual(await origMap[i].arrayBuffer(),await newMap[i].arrayBuffer());
 const view=(item,id)=>{let ac=item.doc.accessors[id],v=item.doc.bufferViews[ac.bufferView];return new Float32Array((item===a?original:next),item.offset+v.byteOffset,ac.count*2)};
 let num=0;
 for(const m of a.doc.meshes)for(const prim of m.primitives){
   const id=prim.attributes.TEXCOORD_0,u=view(a,id),v=view(b,id);
   const stone=prim.material===a.index;
   if(stone)num++;
   for(let i=0;i<u.length;i++)assert.equal(v[i],stone?Math.fround(u[i]/p.size):u[i]);
 }
 console.log(name,num,'PBR meshes passed');
}
import {settings,materials} from './dist/stone.js';
import {installRelief} from './dist/parallax.js';
import {GLTFLoader} from './dist/lib/GLTFLoader.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{assert(blob.size>0);return {width:1024,height:1024,close(){}}};
for(const detail of [false,true]){
 const original=Uint8Array.from(readFileSync('dist/Liora-House-'+(detail?'Detail-':'')+'PBR.glb')).buffer;
 const params=settings(detail);
 params.roof.depth=.036;params.chimney.depth=.011;params.stone.depth=0;params.ashlar.depth=.0035;params.ashlar.rough=.64;params.ashlar.tint='#cdb8a1';params.wood.depth=.007;params.wood.size=1.3;
 if(!detail){
   params.chimney.size=1.36;
   params.roof.size=1.45;
 }
 const output=exportHouse(original,params).buffer;
 const {scene}=await new GLTFLoader().parseAsync(output,'');
 let tri=0,n=0;const seen=new Set();
 scene.traverse(o=>{
  if(!o.isMesh)return;
  n++;tri+=o.geometry.index.count/3;
  for(const [key,attr] of Object.entries(o.geometry.attributes)){
    assert(attr.array.every(Number.isFinite));
    if(key==='tangent')for(let i=0;i<attr.count;i++)assert(Math.hypot(attr.getX(i),attr.getY(i),attr.getZ(i))>.99,o.name+" "+i);
  }
  const mat=o.material;
  const part=Object.keys(materials).find(k=>materials[k]===mat.name);
  if(!part)return;
  seen.add(part);assert.equal(mat.metalness,0);
  if(part==='ashlar'){
    assert.equal(mat.roughness,.64);
    assert(o.geometry.attributes.uv.array.every(x=>x>.005&&x<.995));
    assert.equal(mat.color.getHexString(),'cdb8a1');
  }
  if(!detail&&part==='roof'){
    const src=info(original,materials.roof);
    const prim=src.doc.meshes.flatMap(m=>m.primitives).find(p=>p.material===src.index);
    const acc=src.doc.accessors[prim.attributes.TEXCOORD_0];
    const uv=new Float32Array(original,src.offset+src.doc.bufferViews[acc.bufferView].byteOffset,acc.count*2);
    const result=o.geometry.attributes.uv.array;
    for(let j=0;j<uv.length;j++)assert.equal(result[j],j%2?Math.fround(uv[j]/params.roof.size):uv[j]);
    applyStone(mat,params.roof,{...mat,ySign:-1});
    assert.equal(mat.map.repeat.x,1);
    assert.equal(mat.normalMap.repeat.y,1/params.roof.size);
  }
  const u=installRelief(mat);assert.equal(u.value,params[part].depth);
  const s={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
  mat.onBeforeCompile(s);
  assert.equal(s.uniforms.lioraDepth.value,u.value);
  for(const m of ['map','aoMap','normalMap','roughnessMap','metalnessMap']){
   assert(s.fragmentShader.includes('textureGrad('+m+',lioraUV'));
   assert(mat[m].isTexture);
  }
 });
 checkJoints(scene,detail);
 checkStack(scene,-2.9,9.55,.85);
 const stack=info(original,materials.chimney).material;
 assert.equal(stack.pbrMetallicRoughness.baseColorTexture.index,info(original,materials.ashlar).material.pbrMetallicRoughness.baseColorTexture.index);
 assert.equal(n,detail?197:10);assert.equal(seen.size,8);assert.equal(tri,detail?77193:11079);
 console.log(detail?'detail':'low',n,tri,'verified 8 independent height channels and materials');
}

// Scan the wood itself, excluding plaster, tiles and backing planes that
// could otherwise conceal an opening. All probes use the exported GLBs.
function checkJoints(scene,detail){
 scene.updateMatrixWorld(true);
 const frames=[];
 scene.traverse(o=>{if(o.isMesh&&o.material.name===materials.wood)frames.push(o)});
 const ray=new T.Raycaster();
 const v=(...a)=>new T.Vector3(...a);
 let probes=0;
 function check(origin,direction,far,label){
   ray.set(origin,direction);ray.far=far;probes++;
   assert(ray.intersectObjects(frames,false).length,label+' '+origin.toArray().join(','));
 }
 for(const s of [-1,1]){
   // At the wall line and just below the soffit, both long sides.
   for(let i=-44;i<=44;i++)for(const y of [6.496,6.61,6.67]){
     check(v(i*.101,y,3.6*s),v(0,0,-s),.55,'wall plate');
   }
   // Both gables from the top of the plaster to the roof.
   for(let i=-65;i<=65;i++)for(const gap of [.025,.14,.236]){
     const z=i*.05,y=10.238-Math.abs(z)*.365/.34-gap;
     check(v(4.84*s,y,z),v(-s,0,0),.62,'raking plate');
   }
   // Joins between adjacent front and back bays.
   for(const x of [-2.26,0,2.26])for(let i=0;i<32;i++){
     check(v(x+.0002,3.204+i*.1,s*3.62),v(0,0,-s),.54,'half post');
   }
 }
 console.log(detail?'detail':'low',probes,'wood joint samples OK');
}

import {readdirSync} from 'node:fs';
const files=readdirSync('dist/Modules').filter(s=>s.endsWith('.glb'));
assert.equal(files.length,18);
for(const file of files){
 const data=Uint8Array.from(readFileSync('dist/Modules/'+file)).buffer;
 const {scene}=await new GLTFLoader().parseAsync(data,'');
 const set=new Set();
 scene.traverse(o=>{
   if(!o.isMesh)return;
   set.add(o.material.name);
   for(const attr of Object.values(o.geometry.attributes))assert(attr.array.every(Number.isFinite));
   if([materials.wood,materials.ashlar].includes(o.material.name)){
     const t=o.geometry.attributes.tangent;
     for(let i=0;i<t.count;i++)assert(Math.hypot(t.getX(i),t.getY(i),t.getZ(i))>.99,file+' tangent');
   }
 });
 if(!/^(baseB?|corner|stoneB?|door|doorTop|chimney)\.glb$/.test(file))assert(set.has(materials.wood),file);
 assert.equal(set.has(materials.door),file==='door.glb',file);
 assert.equal(set.has(materials.glass),/^(light|window|gable|roof)\.glb$/.test(file),file);
 assert.equal(set.has(materials.ashlar),/^(baseB?|corner|light|door)\.glb$/.test(file),file);
 assert.equal(set.has(materials.lime),/^(plaster|cross|window|gable|roof)\.glb$/.test(file),file);
 if(file==='roof.glb')assert(set.has(materials.roof)&&!set.has(materials.chimney));
 if(file==='chimney.glb'){
   assert.deepEqual([...set],[materials.chimney], 'the plinth shares the shaft stone');
   checkStack(scene,0,0,0);
 }
}
console.log(files.length,'GLB modules checked');

// Each quoin's first nine quads form three strips over a chamfer.
// Check their exact common positions and UVs on both edges of every bevel.
{
 const src=Uint8Array.from(readFileSync('dist/Modules/corner.glb')).buffer;
 const {scene}=await new GLTFLoader().parseAsync(src,'');
 const geo=scene.children[0].geometry;
 for(let j=0;j<9;j++)for(let ring=0;ring<3;ring++)for(let face=0;face<2;face++){
   const k=j*54+ring*12+4*face;
   for(const a of [geo.attributes.uv,geo.attributes.position]){
     for(let c=0;c<a.itemSize;c++){
       const at=i=>a.array[(k+i)*a.itemSize+c];
       assert.equal(at(1),at(4));assert.equal(at(2),at(7));
     }
   }
 }
 console.log('9 chamfered blocks checked for continuous corner UVs');
}

// Check file portability, including JPEGs longer and shorter than the default.
// Test both GLBs, not just the gallery images.
for(const detail of [false,true]){
 const original=Uint8Array.from(readFileSync('dist/Liora-House-'+(detail?'Detail-':'')+'PBR.glb')).buffer;
 const init=info(original,materials.lime);
 for(const [age,filename] of [[0,'Fresh'],[.5,null],[1,'Abandoned']]){
   const settingsForHouse=settings(detail);
   settingsForHouse.lime.age=age;
   settingsForHouse.lime.tint='#c1ddc8';
   const bytes=filename?readFileSync('dist/Lime'+filename+'.jpg'):null;
   const baked=exportHouse(original,settingsForHouse,bytes).buffer;
   const {doc,material,offset}=info(baked,materials.lime);
   assert.equal(material.extras.weathering,age);
   assert.equal(offset+doc.buffers[0].byteLength,baked.byteLength);
   assert.deepEqual(init.doc.nodes,doc.nodes);
   assert(doc.bufferViews.every(b=>b.byteOffset%4===0&&b.byteOffset+b.byteLength<=doc.buffers[0].byteLength));
   const input=stoneImages(original,materials.lime),out=stoneImages(baked,materials.lime);
   for(let j=0;j<3;j++)assert.deepEqual(Buffer.from(await out[j].arrayBuffer()),j===0&&bytes?bytes:Buffer.from(await input[j].arrayBuffer()));
   const {scene}=await new GLTFLoader().parseAsync(baked,'');
   let count=0;
   scene.traverse(o=>{
     if(!o.isMesh)return;
     if(o.material.name===materials.lime){
       assert.equal(o.material.color.getHexString(),'c1ddc8');
       assert(o.geometry.attributes.uv.array.every(t=>t>=.005&&t<=.995));count++;
     }
     for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite));
     if(age===.5&&o.material.name===materials.wood)assert.equal(o.material.color.getHexString(),'ffffff');
   });
   assert.equal(count,detail?17:1);
 }
 console.log(detail?'detail':'low','new, aged and abandoned GLB reimports passed');
}

// The new surfaces must keep the UV islands aligned and export independently.
for (const detail of [false,true]){
 const b=Uint8Array.from(readFileSync('dist/Liora-House-'+(detail?'Detail-':'')+'PBR.glb')).buffer;
 const p=settings(detail);
 Object.assign(p.glass,{rough:.32,depth:.002,tint:'#a2c4ee',size:1.8});
 Object.assign(p.door,{normal:1.43,tint:'#cc8654',size:.65});
 const out=exportHouse(b,p).buffer;
 for(const key of ['door','glass']){
  const {doc,index,material,offset}=info(out,materials[key]);
  assert.equal(material.normalTexture.scale,p[key].normal);
  assert.equal(material.extras.parallax,p[key].depth);
  assert.equal(material.pbrMetallicRoughness.roughnessFactor,p[key].rough);
  const map=doc.images[doc.textures[material.pbrMetallicRoughness.baseColorTexture.index].source].name;
  assert.equal(map,(key==='door'?'Door':detail?'ClearGlass':'Glass')+'BaseColor');
  const prims=doc.meshes.flatMap(m=>m.primitives.filter(q=>q.material===index));
  assert.equal(prims.length,detail&&key==='glass'?15:1);
  for(const q of prims){
   const a=doc.accessors[q.attributes.TEXCOORD_0],start=doc.bufferViews[a.bufferView].byteOffset;
   const uv=new Float32Array(out,offset+start,a.count*2);
   assert(uv.every(x=>x>.005&&x<.995));
   assert.deepEqual(uv,new Float32Array(b,info(b).offset+start,a.count*2));
  }
 }
}
console.log('Door and pane materials, fixed UVs and exports passed');

// Moss follows relief on both stone materials. Zero amount preserves the source.
import {blend,mossDefaults} from './dist/moss.js';
const mask=Uint8Array.of(255,255,180,255,0,0,60,255);
for(const k of [0,1,2]){
 const a=Uint8Array.of(127,127,180,255,70,110,110,255),before=a.slice();
 blend(a,k,mask,2,{...mossDefaults,amount:0});
 assert.deepEqual(a,before);
 blend(a,k,mask,2,mossDefaults);
 assert.notDeepEqual(a,before);
 assert.deepEqual(a.slice(3),before.slice(3));
 if(k===2){
   assert.equal(a[0],before[0]);
   assert(a[2]>before[2]);
   const wet=before.slice();
   blend(wet,k,mask,2,{...mossDefaults,moisture:1});
   assert(wet[1]<a[1]);
 }
}
for(const part of ['stone','ashlar']){
 const mat={name:materials[part],userData:{},normalMap:{},roughnessMap:{}};
 installRelief(mat,{uniforms:{growth:{value:new T.Vector4()}}});
 const s={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
 mat.onBeforeCompile(s);
 assert(s.uniforms.growth);
 for(const term of ['textureGrad(mossMap,lioraUV','mossCover*growth.z','mix(texelRoughness.g'])assert(s.fragmentShader.includes(term));
}
for(const detail of [false,true]){
 const b=Uint8Array.from(readFileSync('dist/Liora-House-'+(detail?'Detail-':'')+'PBR.glb')).buffer;
 const opts=settings(detail);opts.lime.age=.8;
 const [paint,...samples]=await Promise.all(stoneImages(b,materials.lime).map(async blob=>new Uint8Array(await blob.arrayBuffer())));
 const edits=['stone','ashlar'].flatMap(part=>[0,1,2].map(k=>({part,k,bytes:samples[k%2]})));
 const out=exportHouse(b,opts,paint,edits,mossDefaults).buffer;
 const {doc,offset}=info(out);
 assert.equal(doc.asset.extras.lioraMoss.baked,true);
 assert.equal(offset+doc.buffers[0].byteLength,out.byteLength);
 assert.deepEqual(doc.meshes,info(b).doc.meshes);
 for(const {part,k,bytes} of [...edits,{part:'lime',k:0,bytes:paint}]){
   const blob=stoneImages(out,materials[part])[k];
   assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes);
 }
 await new GLTFLoader().parseAsync(out,'');
}
console.log('Moss placement, relief, moisture and seven-map GLB repacking passed');

// Read the exported geometry. Probe through the aperture and around the
// rounded lip, then verify the stepped masonry beds against the tile surface.
function checkStack(scene,x,y,z){
 scene.updateMatrixWorld(true);
 const stone=[],tiles=[];
 scene.traverse(o=>{
   if(o.material?.name===materials.chimney)stone.push(o);
   if(o.material?.name===materials.roof)tiles.push(o);
 });
 const down=new T.Vector3(0,-1,0);
 function height(meshes,u,v){
   const ray=new T.Raycaster(new T.Vector3(x+u,y+3,z+v),down);
   return ray.intersectObjects(meshes,false)[0]?.point.y-y;
 }
 for(const dx of [-.15,0,.15])for(const dz of [-.15,0,.15]){
   assert(Math.abs(height(stone,dx,dz)-.46)<.001,'single open throat');
 }
 for(const s of [-1,1])for(const t of [-.25,0,.25]){
   for(const [u,v] of [[s*.4,t],[t,s*.4]])assert(height(stone,u,v)>2,'stone lip');
 }
 function checkBed(u,v,level){
   const ray=new T.Raycaster(new T.Vector3(x+u,y+1.3,z+v),down);
   const hits=ray.intersectObjects(stone,false);
   const top=hits[0].point.y-y,bottom=hits.at(-1).point.y-y;
   assert(top<=level+.001&&top>=level-.019,'course including 18 mm bevel at '+[u,v]);
   assert(Math.abs(bottom+.365/.34*v+.218)<.001,'pitched underside');
   if(tiles.length){
     const surface=height(tiles,u,v);
     assert(bottom<surface&&surface<top,'closed tile joint at '+[u,v]);
   }
 }
 for(const s of [-1,1]){
   for(const [v,level] of [[.415,-.258],[.19,.075],[-.146,.412],[-.413,.745]]){
     checkBed(.501*s,v,level);
   }
   for(let k=-8;k<=8;k++)checkBed(k*.05,.508*s,s>0?-.258:.745);
 }
}
