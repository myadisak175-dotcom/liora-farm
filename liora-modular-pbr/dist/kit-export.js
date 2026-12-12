// Reuse the embedded JPEG data without canvas recompression or extra network requests.
// Keep hinge translations for standalone doors, bake placements in house exports.
import {info,materials} from './stone.js?v=10';
export const surface=k=>k==='tile'?materials.roof:k==='roof'?'roof':materials[k]||k;
export function encode(model,source,name,placements,night=false,atlas){
 const {doc,offset}=info(source);
 const out={asset:{version:'2.0',generator:'Liora Farm • V2'},scene:0,scenes:[{nodes:[0]}],
   nodes:[{name,mesh:0,extras:{placements}}],meshes:[{name,primitives:[]}],
   buffers:[],bufferViews:[],accessors:[],materials:[],images:[],textures:[],samplers:doc.samplers};
 let size=0;const chunks=[],images=new Map();
 function view(data,target){
   const index=out.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength,target})-1;
   const padding=(4-data.byteLength%4)%4;
   chunks.push(data,new Uint8Array(padding));size+=data.byteLength+padding;return index;
 }
 function texture(ref){
   if(!ref)return;
   const id=ref.index;
   if(!images.has(id)){
     const tex=doc.textures[id],image=doc.images[tex.source],v=doc.bufferViews[image.bufferView];
     const bufferView=view(new Uint8Array(source,offset+(v.byteOffset||0),v.byteLength));
     const index=out.images.push({...image,bufferView})-1;
     images.set(id,out.textures.push({...tex,source:index})-1);
   }
   ref.index=images.get(id);
 }
 function attribute(attr,position=false){
   const {array,itemSize,count}=attr;
   const a={bufferView:view(array,itemSize===1?34963:34962),componentType:array instanceof Float32Array?5126:array instanceof Uint32Array?5125:5123,
     count,type:['','SCALAR','VEC2','VEC3','VEC4'][itemSize]};
   if(position){
     a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(v=>-v);
     array.forEach((v,i)=>{const k=i%3;a.min[k]=Math.min(v,a.min[k]);a.max[k]=Math.max(v,a.max[k])});
   }
   return out.accessors.push(a)-1;
 }
 const articulated=model.children.some(m=>m.userData.hinge);
 const nodes=new Map();
 if(articulated){
   delete out.nodes[0].mesh;out.nodes[0].children=[];out.meshes=[];
 }
 for(const mesh of model.children){
   let target=0;
   if(articulated){
     const key=mesh.userData.hinge||'Frame';
     if(!nodes.has(key)){
       const index=out.meshes.push({name:key,primitives:[]})-1;
       const node={name:key,mesh:index,translation:mesh.position.toArray()};
       if(mesh.userData.hinge)node.extras={openY:-mesh.userData.sign*Math.PI/2};
       out.nodes[0].children.push(out.nodes.push(node)-1);nodes.set(key,index);
     }
     target=nodes.get(key);
   }
   const g=mesh.geometry,attrs={};
   for(const [key,id] of Object.entries({position:'POSITION',normal:'NORMAL',uv:'TEXCOORD_0',color:'COLOR_0',tangent:'TANGENT'}))
     if(g.attributes[key])attrs[id]=attribute(g.attributes[key],key==='position');
   if(mesh.name==='atlas'){
     const embed=data=>{
       const source=out.images.push({mimeType:'image/png',bufferView:view(data)})-1;
       return {index:out.textures.push({source})-1};
     };
     const mat={name:'Distant',doubleSided:true,pbrMetallicRoughness:{
       baseColorTexture:embed(atlas.color),metallicFactor:0,roughnessFactor:.83}};
     if(night&&atlas.glow){
       out.extensionsUsed=['KHR_materials_emissive_strength'];
       mat.emissiveTexture=embed(atlas.glow);mat.emissiveFactor=[1,2.8/12,.44/12];
       mat.extensions={KHR_materials_emissive_strength:{emissiveStrength:12}};
     }
     out.meshes[target].primitives.push({attributes:attrs,indices:attribute(g.index),material:out.materials.push(mat)-1});
     continue;
   }
   const m=structuredClone(doc.materials.find(m=>m.name===surface(mesh.name)));
   if(mesh.name==='tile'&&name!=='roof'){m.normalTexture.scale=.42;m.extras.parallax=.006}
   const p=m.pbrMetallicRoughness;
   for(const t of [p.baseColorTexture,p.metallicRoughnessTexture,m.normalTexture,m.occlusionTexture])texture(t);
   if(night&&mesh.name==='glass'){
     out.extensionsUsed=['KHR_materials_emissive_strength'];
     m.emissiveFactor=[1,2.8/12,.44/12];m.emissiveTexture={...p.baseColorTexture};
     m.extensions={...m.extensions,KHR_materials_emissive_strength:{emissiveStrength:12}};
   }
   out.meshes[target].primitives.push({attributes:attrs,indices:attribute(g.index),material:out.materials.push(m)-1});
 }
 for(const k of ['images','textures','samplers'])if(!out.images?.length)delete out[k];
 out.buffers=[{byteLength:size}];
 const bytes=new TextEncoder().encode(JSON.stringify(out)),pad=new Uint8Array((4-bytes.length%4)%4).fill(32);
 const n=bytes.length+pad.length;
 return new Blob([new Uint32Array([0x46546c67,2,28+n+size,n,0x4e4f534a]),bytes,pad,new Uint32Array([size,0x004e4942]),...chunks],{type:'model/gltf-binary'});
}
