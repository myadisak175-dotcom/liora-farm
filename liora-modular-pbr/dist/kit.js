// Mobile assembly preview. Redraw on input only. Keep one material library alive.
import * as T from './lib/three.mjs';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {OrbitControls} from './lib/OrbitControls.js';
import {assemble,groups,labels} from './kit-parts.js?v=2';
import {layout,houses} from './kit-layout.js?v=2';
import {encode,surface} from './kit-export.js?v=1';
import {zipFiles} from './downloads.js?v=7';
const $=id=>document.getElementById(id),pick=$('pick'),rail=$('rail'),lod=$('lod'),state=$('state');
const count=Object.keys(labels).length;
$('whole').textContent='บ้าน '+Object.keys(houses).length+' ทรง';
$('pieces').textContent='ชิ้นส่วน '+count+' แบบ';
$('pack').textContent='โหลด '+count+' ชิ้น · ZIP';
const q=new URLSearchParams(location.search);
let parts=Object.hasOwn(labels,q.get('part'));
const last=[Object.hasOwn(houses,q.get('house'))?q.get('house'):'merchant',parts?q.get('part'):'lantern'];
if(['crossRail','rail','none'].includes(q.get('rail')))rail.value=q.get('rail');
if(q.get('lod')==='far')lod.value='far';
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
 scene.add(sun,sun.target,new T.HemisphereLight(0xcadfff,0xffddcc,1.39));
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
 let obj,box,center,extent,selected,pose;
 function paint(){r.render(scene,camera)}
 orbit.addEventListener('change',paint);
 function fit(){
   if(!obj)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   r.setPixelRatio(Math.min(1.65,devicePixelRatio));r.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
   const view=new T.Vector3(-.56,parts?.48:.395,1).normalize();
   if(!parts&&['inn','manor'].includes(pick.value))center.x=-(box.max.x-box.min.x)*.064;
   const right=new T.Vector3().crossVectors(camera.up,view).normalize(),up=view.clone().cross(right);
   const f=Math.tan(camera.fov*Math.PI/360);
   let dist=0;
   // Fit the actual silhouette rather than the mostly empty corners of its box.
   for(const m of obj.children){
     const p=m.geometry.attributes.position,v=new T.Vector3();
     for(let i=0;i<p.count;i++){
       v.fromBufferAttribute(p,i).sub(center);
       dist=Math.max(dist,v.dot(view)+Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(up)))/f);
     }
   }
   orbit.target.copy(center);orbit.minDistance=.22;orbit.maxDistance=dist*3;
   camera.position.copy(center).addScaledVector(view,dist*1.11);orbit.update();paint();
 }
 function show(){
   const id=pick.value;last[+parts]=id;
   rail.disabled=parts||id==='cottage';
   lod.disabled=parts&&![...Object.keys(houses),'dormer','lean','roofRun','roofEnd'].includes(id);
   const far=!lod.disabled&&lod.value==='far';
   pose=parts?[{id}]:layout(id,rail.value);
   if(obj){scene.remove(obj);dispose(obj)}
   obj=assemble(pose,far);
   selected=(parts?'':'House-')+id;
   let tris=0;
   for(const m of obj.children){
     m.material=m.name==='tile'&&id!=='roof'?pans:palette[surface(m.name)];
     m.castShadow=m.receiveShadow=true;tris+=m.geometry.index.count/3;
   }
   scene.add(obj);box=new T.Box3().setFromObject(obj);center=box.getCenter(new T.Vector3());
   const size=box.getSize(new T.Vector3());extent=size.length()*.65;
   plane.position.y=box.min.y-.005;
   sun.target.position.copy(center);sun.position.copy(center).addScaledVector(new T.Vector3(-1,1.39,.82),extent*1.55);
   Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.02,far:extent*6});
   sun.shadow.camera.updateProjectionMatrix();r.shadowMap.needsUpdate=true;
   $('stats').textContent=tris.toLocaleString('en-US')+' tris  ·  '+(parts?size.toArray().map(x=>x.toFixed(2)).join(' × ')+' ม.':pose.length+' ชิ้น');
   const next=new URLSearchParams({[parts?'part':'house']:id,rail:rail.value,lod:lod.value});
   history.replaceState(null,'','?'+next);fit();
 }
 function mode(on){
   parts=on;pick.replaceChildren();
   $('whole').setAttribute('aria-pressed',!on);$('pieces').setAttribute('aria-pressed',on);
   for(const [label,map] of Object.entries(parts?groups:{'แบบบ้าน':houses})){
     const group=document.createElement('optgroup');group.label=label;
     for(const [key,title] of Object.entries(map))group.append(new Option(title,key));
     pick.append(group);
   }
   pick.value=last[+parts];show();
 }
 for(const el of [pick,rail,lod])el.onchange=show;
 $('whole').onclick=()=>mode(false);$('pieces').onclick=()=>mode(true);
 for(const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{
   pick.selectedIndex=(pick.selectedIndex+n+pick.length)%pick.length;show();
 };
 $('reset').onclick=fit;
 new ResizeObserver(fit).observe(canvas);
 mode(parts);state.hidden=true;$('save').disabled=$('pack').disabled=false;
 $('save').onclick=()=>download('Liora-'+selected+(lod.value==='far'&&!lod.disabled?'-LOD1':'')+'.glb',encode(obj,source,selected,pose));
 $('pack').onclick=async()=>{
   const btn=$('pack'),title=btn.textContent;btn.disabled=true;
   try{
     const paths=Object.keys(labels).map(id=>'Modules/'+id+'.glb');
     const text=new TextEncoder();
     const data=await zipFiles([...paths,'KIT-TH.md','README-TH.txt','layouts.json'],(i,n)=>btn.textContent=i+' / '+n,async file=>{
       if(file==='layouts.json')return text.encode(JSON.stringify(Object.fromEntries(Object.keys(houses).map(id=>[id,layout(id)])),null,2));
       if(!file.startsWith('Modules/')){
         const res=await fetch('../'+file+'?v=13');if(!res.ok)throw Error(file);return res.arrayBuffer();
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
