import {mkdirSync} from "node:fs";
mkdirSync("../dist/Modules",{recursive:true});
import {buildRoof} from './roof.mjs';
import {make,names} from './walls.mjs';
import * as T from '../dist/lib/three.mjs';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
const mats={roof:{painted:'roof',plain:'solid',earth:'clay',metal:'metal'},wall:'trim',solid:'solid'};
const makeKit=(t='house')=>make(mats,t,{fill:'plaster'});
const low=makeKit();low.updateMatrixWorld(true);
const old=read('work/old.glb'),len=old.readUInt32LE(12),meta=JSON.parse(old.subarray(20,20+len)),buf=old.subarray(28+len);
function readAcc(i){
 const a=meta.accessors[i],v=meta.bufferViews[a.bufferView],X=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType],k={VEC2:2,VEC3:3,SCALAR:1}[a.type];
 return new T.BufferAttribute(new X(buf.buffer,buf.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*k),k)
}
let kept=0,changed=0;
function importOld(i){
 const n=meta.nodes[i];
 if(n.name==='Liora_chimney'){
   const stack=buildRoof(mats.roof,{type:'chimney',detail:true});
   stack.applyMatrix4(new T.Matrix4().fromArray(n.matrix));
   return stack;
 }
 if(/_(Stone_\d|Base_\d|Lintel)$/.test(n.name)){
   changed++;
   return low.getObjectByName(n.name).clone();
 }
 let o;
 if(n.mesh!==undefined){
  const p=meta.meshes[n.mesh].primitives[0],g=new T.BufferGeometry();
  for(let [k,id] of Object.entries(p.attributes))g.setAttribute(({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color'})[k],readAcc(id));
  g.setIndex(readAcc(p.indices));o=new T.Mesh(g,['trim','solid','roof','plain','clay','metal'][p.material]);kept++;
 }else o=new T.Group();
 o.name=n.name;
 if(n.matrix)o.applyMatrix4(new T.Matrix4().fromArray(n.matrix));
 for(const id of n.children||[])o.add(importOld(id));
 if(n.name==='South_Door')o.add(low.getObjectByName(n.name).children.find(c=>c.material==='stone').clone());
 return o;
}
let high=importOld(meta.scenes[0].nodes[0]);console.log('OG retained',kept,'remapped panels',changed);
import {decorate} from './ceramics.mjs';
// Shared panels are cloned before the two passes so neither material pass edits the other.
decorate(low,false);decorate(high,true);
import {joinery} from './joinery.mjs';
import {timber} from './timber.mjs';
import {dressStone} from './ashlar.mjs';
import {limewash} from './lime.mjs';
high.getObjectByName('Liora_Roof').add(low.getObjectByName('Wall_Plates').clone());
function glb(root,file,split=false){
 timber(root,split);dressStone(root);limewash(root);joinery(root,split);
 const g={asset:{version:'2.0',generator:'Liora | Old Quarter • modular PBR'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{minFilter:9987,magFilter:9729,wrapS:10497,wrapT:10497}],buffers:[],bufferViews:[],accessors:[]};
 const blocks=[];let size=0,total=0;
 function view(bin,target){
   let v={buffer:0,byteOffset:size,byteLength:bin.byteLength,target};
   const pad=(4-bin.byteLength%4)%4;blocks.push(bin,Buffer.alloc(pad)); size+=bin.byteLength+pad;
   return g.bufferViews.push(v)-1;
 }
 function acc(array,n,idx=false){
  const x=idx?new (Math.max(...array.slice(0,1000))>=65535||array.some(i=>i>65535)?Uint32Array:Uint16Array)(array):new Float32Array(array);
  let a={bufferView:view(Buffer.from(x.buffer),idx?34963:34962),componentType:idx?(x.BYTES_PER_ELEMENT===2?5123:5125):5126,count:x.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n]};
  if(n===3){
   a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(k=>-k);
   x.forEach((v,j)=>{a.min[j%3]=Math.min(v,a.min[j%3]);a.max[j%3]=Math.max(v,a.max[j%3])});
  }
  return g.accessors.push(a)-1;
 }
 const tex={},materials={};
 function texture(name){
  if(tex[name]===undefined){
    const source=g.images.push({name,mimeType:'image/jpeg',bufferView:view(read('work/'+name+'.jpg'))})-1;
    tex[name]=g.textures.push({sampler:0,source})-1;
  }
  return {index:tex[name]}
 }
 function mat(k){
  if(materials[k]!==undefined)return materials[k];
  let p={metallicFactor:k==='metal'?.28:0,roughnessFactor:k==='solid'?.7:k==='metal'?.43:.88};
  let m={name:k==='stone'?'Limestone_PBR':k,pbrMetallicRoughness:p,doubleSided:true};
  if(['stone','tile','chimney','wood','ashlar','lime','glass','door'].includes(k)){
   const prefix={stone:'',tile:'Tile',chimney:'CutStone',wood:'Timber',ashlar:'CutStone',lime:'Lime',door:'Door',glass:split?'ClearGlass':'Glass'}[k];
   m.name={stone:'Limestone_PBR',tile:'Pantile_PBR',chimney:'Chimney_PBR',wood:'Timber_PBR',ashlar:'CutStone_PBR',lime:'Lime_PBR',door:'Door_PBR',glass:'Glass_PBR'}[k];
   p.baseColorTexture=texture(prefix+'BaseColor');p.metallicFactor=0;p.roughnessFactor=1;
   p.metallicRoughnessTexture=texture((prefix||'Stone')+'ORH');
   m.occlusionTexture={...p.metallicRoughnessTexture,strength:.85};
   m.normalTexture={...texture(prefix+'Normal_GL'),scale:k==='door'?.76:k==='glass'?.54:k==='lime'?.46:k==='ashlar'?.68:k==='wood'?.72:k==='stone'?.78:k==='tile'?(split?.42:.87):.68};
   m.extras={heightChannel:'metallicRoughnessTexture.b',parallax:k==='door'?.003:k==='glass'?(split?0:.0015):k==='lime'?.001:['ashlar','chimney'].includes(k)?.002:k==='wood'?.003:k==='tile'?(split?.006:.022):k==='stone'?.009:split?.004:.011};
   if(k==='lime')m.extras.weathering=.5;
  }else if(!['solid','plain'].includes(k)){
    const name={trim:'0',roof:'1',clay:'2',metal:'2'}[k];
    p.baseColorTexture=texture(k==='infill'?'infill':(split?'src':'m')+name);
  }
  return materials[k]=g.materials.push(m)-1;
 }
 const groups=new Map();
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry.index.count)return;
  const k=o.material, name=split?o.parent.name+'_'+k:k;
  let z=groups.get(name);
  if(!z){z={k,p:[],u:[],n:[],c:[],i:[]};groups.set(name,z)}
  let geo=o.geometry.clone(),j=z.p.length/3;
  if(split){ z.parent=o.parent; geo.applyMatrix4(o.matrix); }
  else geo.applyMatrix4(o.matrixWorld);
  for(let [key,v] of Object.entries({p:'position',u:'uv',n:'normal',c:'color'})){
   const a=geo.getAttribute(v);
   for(let f of a.array)z[key].push(key==='c'?Math.min(1,Math.max(0,f)):f)
  }
  for(let id of geo.index.array)z.i.push(j+id);
 });
 const nodes=new Map();
 function emitGroup(o){
   if(nodes.has(o))return nodes.get(o);
   const index=g.nodes.push({name:o.name,matrix:o.matrix.toArray(),children:[]})-1;
   nodes.set(o,index);
   if(o.parent)g.nodes[emitGroup(o.parent)].children.push(index);
   else g.scenes[0].nodes.push(index);
   return index;
 }
 for(let [name,z] of groups){
   const a={POSITION:acc(z.p,3),NORMAL:acc(z.n,3),COLOR_0:acc(z.c,3),TEXCOORD_0:acc(z.u,2)};
   if(z.k==='door'||z.k==='glass'||z.k==='lime'||z.k==='ashlar'||z.k==='chimney'||z.k==='wood'||z.k==='stone'||(!split&&z.k==='tile')){
     const geo=new T.BufferGeometry();geo.setIndex(z.i);
     for(let [key,v,n] of [['position','p',3],['normal','n',3],['uv','u',2]])geo.setAttribute(key,new T.Float32BufferAttribute(z[v],n));
     geo.computeTangents();a.TANGENT=acc(geo.attributes.tangent.array,4)
   }
   const p={attributes:a,indices:acc(z.i,1,true),material:mat(z.k),mode:4};
   const id=g.meshes.push({name,primitives:[p]})-1;
   const holder=split?g.nodes[emitGroup(z.parent)].children:g.scenes[0].nodes;
   holder.push(g.nodes.push({name,mesh:id})-1);total+=z.i.length/3;
 }
 g.buffers=[{byteLength:size}];
 let j=JSON.stringify(g);j=Buffer.from(j+' '.repeat((4-Buffer.byteLength(j)%4)%4));
 const head=Buffer.from(new Uint32Array([0x46546c67,2,28+j.length+size,j.length,0x4e4f534a]).buffer);
 write(file,Buffer.concat([head,j,Buffer.from(new Uint32Array([size,0x004e4942]).buffer),...blocks]));
 console.log(file,total,'tri',g.meshes.length,'mesh',Math.round(size/1024),'KiB');
}
glb(low,'../dist/Liora-House-PBR.glb');
glb(high,'../dist/Liora-House-Detail-PBR.glb',true);
for(const t of [...Object.keys(names).slice(1),'stoneB','baseB','doorTop','light'])glb(makeKit(t),'../dist/Modules/'+t+'.glb');
// Export from the fitted house to preserve panel spacing, wood UVs and tile
// seams. Pivots are at the roof datum and the base of the chimney respectively.
for(const [part,file] of [['Liora_Roof','roof'],['Liora_chimney','chimney']]){
 const assembly=low.getObjectByName(part).clone();
 assembly.position.set(0,0,0);
 glb(assembly,'../dist/Modules/'+file+'.glb');
}
