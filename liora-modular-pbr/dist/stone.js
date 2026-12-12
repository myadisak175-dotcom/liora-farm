import {appearance} from './weather.js?v=10';
// Liora's two house files use a dedicated material and separate, unshared UV buffers.
export const defaults=Object.freeze({normal:0.78,rough:1,ao:0.85,size:1,tint:'#ffffff',depth:.009});
export function applyStone(material,params,original,flat=false){
 const {normal,rough,ao,size,tint}=params;
 for(const key of ['normalMap','roughnessMap','metalnessMap','aoMap']){
   const map=flat?null:original[key];
   if(material[key]!==map){material[key]=map;material.needsUpdate=true}
 }
 material.color.set(tint);
 material.normalScale.set(normal,normal*original.ySign);
 material.roughness=flat?.9:rough;
 material.metalness=0;
 material.aoMapIntensity=ao;
 for(const map of new Set([material.map,original.normalMap,original.roughnessMap,original.metalnessMap,original.aoMap]))map.repeat.set([materials.glass,materials.door,materials.lime,materials.ashlar,materials.chimney,materials.roof].includes(material.name)?1:1/size,[materials.door,materials.glass,materials.ashlar,materials.chimney,materials.lime].includes(material.name)?1:1/size);
}
export const materials={roof:'Pantile_PBR',chimney:'Chimney_PBR',stone:'Limestone_PBR',wood:'Timber_PBR',ashlar:'CutStone_PBR',lime:'Lime_PBR',door:'Door_PBR',glass:'Glass_PBR'};
export function settings(detail=false){
 return {door:{...defaults,normal:.76,depth:.003},glass:{...defaults,normal:.54,depth:detail?0:.0015},roof:{...defaults,normal:detail?.42:.87,depth:detail?.006:.022},chimney:{...defaults,normal:.68,depth:.002},stone:{...defaults},wood:{...defaults,normal:.72,depth:.003},ashlar:{...defaults,normal:.68,depth:.002},lime:{...defaults,normal:.46,depth:.001,age:.5}};
}
export function info(buffer,name='Limestone_PBR'){
 const view=new DataView(buffer);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw Error('Expected GLB 2');
 const n=view.getUint32(12,true);
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
 const index=doc.materials.findIndex(m=>m.name===name);
 if(index<0)throw Error('Missing material '+name);
 return {doc,index,material:doc.materials[index],offset:28+n};
}
export function stoneImages(buffer,name){
 const {doc,material,offset}=info(buffer,name);
 return [material.pbrMetallicRoughness.baseColorTexture,material.normalTexture,material.occlusionTexture].map(t=>{
   const img=doc.images[doc.textures[t.index].source],v=doc.bufferViews[img.bufferView];
   return new Blob([new Uint8Array(buffer,offset+(v.byteOffset||0),v.byteLength)],{type:img.mimeType});
 });
}
function linear(hex){
 return hex.match(/[a-f0-9]{2}/gi).map(s=>{const c=parseInt(s,16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
}
// Retain embedded images, part pivots, and geometry. Only the selected dedicated UV buffers change.
export function exportHouse(buffer,p,paint,baked=[],moss){
 const {doc,offset}=info(buffer);
 let bin=new Uint8Array(buffer.slice(offset-8));
 const v=new DataView(bin.buffer);
 const values=p.stone?p:{stone:p};
 const age=values.lime?.age??.5;
 if(age!==.5&&!paint)throw Error('Missing baked limewash');
 for(const [part,original] of Object.entries(values)){
 const p=appearance(part,original,age);
 const index=doc.materials.findIndex(m=>m.name===materials[part]);
 const material=doc.materials[index];
 material.extras={...material.extras,parallax:p.depth};
 material.normalTexture.scale=p.normal;
 material.occlusionTexture.strength=p.ao;
 material.pbrMetallicRoughness.roughnessFactor=p.rough;
 material.pbrMetallicRoughness.baseColorFactor=[...linear(p.tint),1];
 if(part==='lime')material.extras.weathering=age;
 if(['ashlar','lime','door','glass','chimney'].includes(part))continue; // fixed UV islands
 const ids=new Set(doc.meshes.flatMap(m=>m.primitives.filter(x=>x.material===index).map(x=>x.attributes.TEXCOORD_0)));
 for(const id of ids){
   const a=doc.accessors[id],b=doc.bufferViews[a.bufferView];
   if(a.type!=='VEC2'||a.componentType!==5126)throw Error('Unexpected texture coordinates');
   const origin=8+(b.byteOffset||0)+(a.byteOffset||0);
   // Keep the width of the painted pans aligned with the fixed eave arches.
   const firstAxis=part==='roof'?1:0;
   for(let i=0;i<a.count;i++)for(let j=firstAxis;j<2;j++){
     const pos=origin+i*(b.byteStride||8)+4*j;
     v.setFloat32(pos,v.getFloat32(pos,true)/p.size,true);
   }
   for(const k of ['min','max'])if(a[k])a[k]=a[k].map((x,j)=>j<firstAxis?x:x/p.size);
 }
 }
 // Repack the changed maps and the limewash without sharing offsets.
 const replacements=paint?[...baked,{part:'lime',k:0,bytes:paint}]:baked;
 if(moss)doc.asset.extras={...doc.asset.extras,lioraMoss:{...moss,baked:baked.length>0}};
 if(replacements.length){
   // Walk the original views once. Keep all GLB chunks aligned to four bytes.
   const edits=new Map(),pad=n=>(n+3)&~3;
   let delta=0;
   for(const {part,k,bytes} of replacements){
     const m=doc.materials.find(m=>m.name===materials[part]);
     const t=[m.pbrMetallicRoughness.baseColorTexture,m.normalTexture,m.occlusionTexture][k].index;
     const view=doc.bufferViews[doc.images[doc.textures[t].source].bufferView];
     edits.set(view,bytes);
     delta+=pad(bytes.byteLength)-pad(view.byteLength);
   }
   const packed=new Uint8Array(bin.length+delta);
   let cursor=0,shift=0;
   for(const view of [...doc.bufferViews].sort((a,b)=>(a.byteOffset||0)-(b.byteOffset||0))){
     const start=(view.byteOffset||0)+8;
     view.byteOffset=start-8+shift;
     const bytes=edits.get(view);
     if(!bytes)continue;
     packed.set(bin.subarray(cursor,start),cursor+shift);
     packed.set(bytes,start+shift);
     cursor=start+pad(view.byteLength);
     shift+=pad(bytes.byteLength)-pad(view.byteLength);
     view.byteLength=bytes.byteLength;
   }
   packed.set(bin.subarray(cursor),cursor+shift);
   doc.buffers[0].byteLength+=delta;
   new DataView(packed.buffer).setUint32(0,packed.length-8,true);bin=packed;
 }
 const json=new TextEncoder().encode(JSON.stringify(doc)),len=(json.length+3)&~3;
 const result=new Uint8Array(20+len+bin.length),h=new DataView(result.buffer);
 result.set(new Uint8Array(buffer,0,20));h.setUint32(8,result.length,true);h.setUint32(12,len,true);
 result.fill(32,20,20+len);result.set(json,20);result.set(bin,20+len);
 return result;
}
