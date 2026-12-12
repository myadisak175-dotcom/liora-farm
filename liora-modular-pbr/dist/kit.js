import {atlasMaterial,atlasImages} from './kit-atlas-material.js?v=1';
import {street} from './kit-rows.js?v=2';
// Mobile assembly preview. Redraw on input only. Keep one material library alive.
import * as T from './lib/three.mjs';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {OrbitControls} from './lib/OrbitControls.js';
import {assemble,groups,labels} from './kit-parts.js?v=9';
import {layout,houses,linkLayout} from './kit-layout.js?v=7';
import {links} from './kit-links.js?v=2';
import {encode,surface} from './kit-export.js?v=3';
import {zipFiles} from './downloads.js?v=12';
const $=id=>document.getElementById(id),pick=$('pick'),rail=$('rail'),lod=$('lod'),state=$('state');
import {doors,windows,finishes,inserts} from './kit-joinery.js?v=1';
const count=Object.keys(labels).length;
$('whole').textContent='บ้าน '+Object.keys(houses).length+' ทรง';
$('pieces').textContent=count+' ชิ้น';
$('pack').textContent='โหลด '+count+' ชิ้น · ZIP';
const q=new URLSearchParams(location.search);
const door=$('door'),win=$('window'),finish=$('finish'),swing=$('swing'),night=$('night');
for(const [el,options] of [[door,doors],[win,windows],[finish,finishes]]){
 for(const [id,title] of Object.entries(options))el.append(new Option(title,id));
 if(Object.hasOwn(options,q.get(el.id)))el.value=q.get(el.id);
}
let rows=q.has('row'),seed=rows?Number(q.get('row'))>>>0:7;
let dark=q.get('night')==='1';
let parts=!rows&&Object.hasOwn(labels,q.get('part'));
const steps=[...document.querySelectorAll('[data-stage]')];
let framing=!rows&&!parts&&steps.some(el=>el.dataset.stage===q.get('stage'));
let linking=!rows&&!framing&&!parts&&Object.hasOwn(links,q.get('link')),only=q.get('solo')==='1';
let lastLink=linking?q.get('link'):'archway';
let stage=framing?q.get('stage'):'frame';
const last=[Object.hasOwn(houses,q.get('house'))?q.get('house'):'merchant',parts?q.get('part'):'oakArch'];
if(['crossRail','rail','none'].includes(q.get('rail')))rail.value=q.get('rail');
if(['far','distant','auto'].includes(q.get('lod')))lod.value=q.get('lod');
function download(file,blob){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),90000);
}
function dispose(obj){for(const m of obj.children)m.geometry.dispose()}
async function start(){
 const canvas=document.querySelector('canvas');
 const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.018,240),orbit=new OrbitControls(camera,canvas);
 orbit.maxPolarAngle=Math.PI*.54;orbit.zoomSpeed=.78;
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false;
 const sun=new T.DirectionalLight(0xfff0d8,3.65);
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00019;sun.shadow.normalBias=.009;
 const sky=new T.HemisphereLight(0xcadfff,0xffddcc,1.39);
 scene.add(sun,sun.target,sky);
 const plane=new T.Mesh(new T.PlaneGeometry(300,300),new T.ShadowMaterial({opacity:.25,color:0x48382b}));
 plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;scene.add(plane);
 const resp=await fetch('./Liora-House-PBR.glb?v=11');
 if(!resp.ok)throw Error('GLB '+resp.status);
 const source=await resp.arrayBuffer();
 const stock=(await new GLTFLoader().parseAsync(source,'')).scene;
 const palette={};
 stock.traverse(m=>{
   if(!m.isMesh)return;
   palette[m.material.name]=m.material;
   for(const k of ['map','aoMap','normalMap','roughnessMap'])if(m.material[k])m.material[k].anisotropy=4;
   m.geometry.dispose();
 });
 const pans=palette.Pantile_PBR.clone();pans.normalScale.multiplyScalar(.42/.87);
 const atlas=await atlasMaterial();
 let obj,box,center,extent,selected,pose,level=0;
 function wanted(){
   if(lod.disabled)return 0;
   if(lod.value==='auto'){
     const d=camera.position.distanceTo(orbit.target);
     return d<30?0:d<70?1:2;
   }
   return ['near','far','distant'].indexOf(lod.value);
 }
 function paint(){
   if(rows){
     // A pavement view looks up. As the user pinches out, keep
     // the eye above ground and lift over the opposite row.
     const d=orbit.getDistance();
     orbit.maxPolarAngle=Math.PI*.54-.8*T.MathUtils.smoothstep(d,7,40);
   }
   if(obj&&level!==wanted())build(wanted());
   r.render(scene,camera);
 }
 orbit.addEventListener('change',paint);
 function fit(){
   if(!obj)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   r.setPixelRatio(Math.min(1.65,devicePixelRatio));r.setSize(w,h,false);
   camera.aspect=w/h;camera.fov=rows?55:34;camera.far=rows?600:240;
   camera.near=rows?.12:.018;camera.updateProjectionMatrix();
   if(rows){
     orbit.minDistance=1;orbit.maxDistance=360;
     orbit.maxPolarAngle=Math.PI*.54;
     if(lod.value==='auto'||lod.value==='distant'){
       orbit.target.set(0,4,0);
       camera.position.set(-17.2,26.8,Math.sqrt(1600-17.2**2-22.8**2));
       orbit.update();paint();return;
     }
     orbit.target.set(-2.5,3.2,-3.25);
     camera.position.set(camera.aspect<1?-9:-6.6,1.85,2.4);
     orbit.update();paint();return;
   }
   orbit.maxPolarAngle=Math.PI*.54;
   const close=parts&&Object.hasOwn(inserts,pick.value);
   const angles={manor:[-.47,1.64,1],inn:[-.15,1.68,1],ridgeEnd:[1.18,.53,1],stepJoin:[.83,.51,1],
     valley:[.23,1.32,1],valleyShort:[.23,1.32,1],valleyLong:[.23,1.32,1],hipCap:[-.32,.27,1]};
   const view=linking?new T.Vector3(...(pick.value==='stream'?[-.65,.57,1]:only?[-.47,.374,1]:[-.22,.237,1])).normalize():
     framing&&['joists','base'].includes(stage)?new T.Vector3(-.52,1.31,1).normalize():
     parts&&angles[pick.value]?new T.Vector3(...angles[pick.value]).normalize():
     close?new T.Vector3(pick.value==='boxBay'?-.76:-.32,.195,1).normalize():
     new T.Vector3(-.56,parts ? .48 : (door.value||win.value) ? (pick.value==='cottage' ? .12 : .235) : .395,1).normalize();
   if(!parts&&!framing&&['inn','manor'].includes(pick.value))center.x=-(box.max.x-box.min.x)*.064;
   const right=new T.Vector3().crossVectors(camera.up,view).normalize(),up=view.clone().cross(right);
   const f=Math.tan(camera.fov*Math.PI/360);
   let dist=0;
   // Fit the actual silhouette rather than the mostly empty corners of its box.
   for(const m of obj.children){
     const p=m.geometry.attributes.position,v=new T.Vector3();
     for(let i=0;i<p.count;i++){
       v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center);
       dist=Math.max(dist,v.dot(view)+Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(up)))/f);
     }
   }
   orbit.target.copy(center);orbit.minDistance=.22;orbit.maxDistance=Math.max(180,dist*3);
   camera.position.copy(center).addScaledVector(view,dist*1.11);orbit.update();paint();
 }
 function build(n){
   const id=pick.value;
   if(obj){scene.remove(obj);dispose(obj)}
   level=n;
   obj=assemble(pose,level);
   selected=(rows?'Row-':linking?(only?'Link-':'Street-'):parts?'':framing?'Frame-'+stage+'-':'House-')+id;
   let tris=0;
   for(const m of obj.children){
     m.material=m.name==='atlas'?atlas:m.name==='tile'&&id!=='roof'?pans:palette[surface(m.name)];
     m.castShadow=m.receiveShadow=true;tris+=m.geometry.index.count/3;
   }
   scene.add(obj);box=new T.Box3().setFromObject(obj);center=box.getCenter(new T.Vector3());
   const size=box.getSize(new T.Vector3());extent=size.length()*.65;
   plane.position.y=(linking&&id==='stream'&&!only?0:box.min.y)-.005;
   sun.target.position.copy(center);sun.position.copy(center).addScaledVector(new T.Vector3(-1,1.39,.82),extent*1.55);
   Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.02,far:extent*6});
   sun.shadow.camera.updateProjectionMatrix();r.shadowMap.needsUpdate=true;
   $('stats').textContent=tris.toLocaleString('en-US')+' tris  ·  '+(parts?size.toArray().map(x=>x.toFixed(2)).join(' × ')+' ม.':pose.length+' ชิ้น')+(lod.value==='auto'&&!lod.disabled?' · '+['ใกล้','ไกล','ไกลมาก'][level]:'');
 }
 function show(keepCamera=false){
   const id=pick.value;if(rows)seed=Number(id);else if(linking)lastLink=id;else last[+parts]=id;
   $('context').hidden=!linking;
   $('pair').setAttribute('aria-pressed',!only);$('solo').setAttribute('aria-pressed',only);
   finish.parentElement.hidden=linking||rows;
   rail.disabled=framing||parts||id==='cottage';
   rail.parentElement.hidden=framing||linking||rows;
   $('stages').hidden=!framing;
   $('mood').hidden=framing;
   for(const el of steps)el.setAttribute('aria-pressed',el.dataset.stage===stage);
   lod.disabled=(linking&&only&&id!=='loggia')||(framing&&stage!=='covered')||parts&&![...Object.keys(houses),'galleryRoof','dormer','lean','roofRun','roofEnd'].includes(id);
   $('openings').hidden=rows||parts||framing||linking;$('structure').hidden=(framing||parts||linking)&&lod.disabled;
   swing.hidden=!parts||!Object.hasOwn(doors,id);
   swing.setAttribute('aria-pressed',false);swing.textContent='เปิดบาน';
   finish.disabled=parts?!Object.hasOwn(inserts,id)||id==='sill':!door.value&&!win.value;
   const finishId=finish.value;
   pose=rows?street(seed).parts:linking?linkLayout(id,only):parts?[finish.disabled?{id}:{id,paint:finishId}]:layout(id,rail.value,{door:door.value,window:win.value,paint:finishId,stage:framing?stage:undefined});
   build(wanted());
   const next=new URLSearchParams({[rows?'row':linking?'link':parts?'part':'house']:id,rail:rail.value,lod:lod.value});
   if(linking&&only)next.set('solo','1');
   if(framing)next.set('stage',stage);
   for(const el of [door,win,finish])if(el.value)next.set(el.id,el.value);
   history.replaceState(null,'','?'+next);lighting();if(keepCamera===true)paint();else fit();
 }
 function lighting(){
   const lit=dark&&!framing;
   atlas.userData.night.value=Number(lit);
   night.setAttribute('aria-pressed',lit);
   canvas.parentElement.classList.toggle('dark',lit);
   sun.intensity=lit?1.12:3.65;sun.color.set(lit?0xb6c9ff:0xfff0d8);
   sky.intensity=lit ? .75 : 1.39;sky.color.set(lit?0x8fafff:0xcadfff);
   const glass=palette[surface('glass')];
   glass.emissiveMap=glass.map;
   glass.emissive.setRGB(...(lit?[12,2.8,.44]:[0,0,0]));
   const url=new URL(location.href);
   if(dark)url.searchParams.set('night','1');else url.searchParams.delete('night');
   history.replaceState(null,'',url);
 }
 night.onclick=()=>{dark=!dark;lighting();paint()};
 swing.onclick=()=>{
   const on=swing.getAttribute('aria-pressed')!=='true';
   swing.setAttribute('aria-pressed',on);swing.textContent=on?'ปิดบาน':'เปิดบาน';
   for(const m of obj.children)if(m.userData.hinge&&m.userData.hinge!=='Lower')
     m.rotation.y=on?-m.userData.sign*1.16:0;
   obj.updateMatrixWorld();r.shadowMap.needsUpdate=true;
   box.setFromObject(obj);box.getCenter(center);fit();
 };
 function mode(on,structure=false,connections=false,streetMode=false){
   rows=streetMode;
   $('rows').setAttribute('aria-pressed',rows);
   linking=connections;
   $('links').setAttribute('aria-pressed',linking);
   framing=structure;
   parts=on;pick.replaceChildren();
   $('frame').setAttribute('aria-pressed',framing);$('whole').setAttribute('aria-pressed',!on&&!framing&&!linking&&!rows);$('pieces').setAttribute('aria-pressed',on);
   if(rows){
     const seeds=new Set([...Array.from({length:100},(_,i)=>i+1),seed]);
     for(const n of seeds)pick.append(new Option('ถนนสายที่ '+n,n));
     pick.value=seed;show();return;
   }
   for(const [label,map] of Object.entries(parts?groups:linking?{'ทางเชื่อม':links}:{'แบบบ้าน':houses})){
     const group=document.createElement('optgroup');group.label=label;
     for(const [key,title] of Object.entries(map))group.append(new Option(title,key));
     pick.append(group);
   }
   pick.value=linking?lastLink:last[+parts];show();
 }
 for(const el of [pick,rail,door,win,finish])el.onchange=show;
 lod.onchange=()=>show(true);
 for(const el of steps)el.onclick=()=>{stage=el.dataset.stage;show()};
 $('links').onclick=()=>mode(false,false,true);
 $('pair').onclick=()=>{only=false;show()};
 $('solo').onclick=()=>{only=true;show()};
 $('frame').onclick=()=>mode(false,true);
 $('whole').onclick=()=>mode(false);$('pieces').onclick=()=>mode(true);
 for(const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{
   pick.selectedIndex=(pick.selectedIndex+n+pick.length)%pick.length;show();
 };
 $('reset').onclick=fit;
 new ResizeObserver(fit).observe(canvas);
 $('rows').onclick=()=>mode(false,false,false,true);
 mode(parts,framing,linking,rows);state.hidden=true;$('save').disabled=$('pack').disabled=false;
 $('save').onclick=async()=>{
   const model=obj,list=pose,lit=dark,name=selected,n=level;
   $('save').disabled=true;
   try{
     const images=n===2?await atlasImages(atlas,lit):undefined;
     download('Liora-'+name+(n?'-LOD'+n:'')+'.glb',encode(model,source,name,list,lit,images));
   }finally{$('save').disabled=false}
 };
 $('pack').onclick=async()=>{
   const btn=$('pack'),title=btn.textContent;btn.disabled=true;
   try{
     const paths=Object.keys(labels).map(id=>'Modules/'+id+'.glb');
     const text=new TextEncoder();
     const data=await zipFiles([...paths,'KIT-TH.md','README-TH.txt','layouts.json','frames.json','links.json'],(i,n)=>btn.textContent=i+' / '+n,async file=>{
       if(file==='links.json')return text.encode(JSON.stringify(Object.fromEntries(Object.keys(links).map(id=>[id,{solo:linkLayout(id,true),street:linkLayout(id)}])),null,2));
       if(file==='frames.json')return text.encode(JSON.stringify(Object.fromEntries(Object.keys(houses).map(id=>[id,layout(id,'none',{stage:'frame'})])),null,2));
       if(file==='layouts.json')return text.encode(JSON.stringify(Object.fromEntries(Object.keys(houses).map(id=>[id,layout(id)])),null,2));
       if(!file.startsWith('Modules/')){
         const res=await fetch('../'+file+'?v=20');if(!res.ok)throw Error(file);return res.arrayBuffer();
       }
       const id=file.slice(8,-4),list=[{id}],m=assemble(list);
       const blob=encode(m,source,id,list);dispose(m);
       return blob.arrayBuffer();
     });
     download('Liora-'+count+'.zip',data);
   }catch(e){console.error(e);state.textContent='รวมไฟล์ไม่สำเร็จ ลองโหลดชิ้นเดี่ยวได้ค่ะ';state.hidden=false}
   finally{btn.disabled=false;btn.textContent=title}
 };
}
start().catch(err=>{console.error(err);state.textContent='เปิด 3D ไม่สำเร็จ ลองรีเฟรชหรือเปิดด้วย Safari'});
