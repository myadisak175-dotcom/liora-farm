import {appearance,loadLime,mixedLime} from './weather.js?v=10';
import {mossLayer} from './moss.js?v=10';
import {editor} from './editor.js?v=10';
import {installRelief} from './parallax.js?v=10';
import {applyStone,materials} from './stone.js?v=10';
import {swatch} from './swatch.js?v=10';
import * as T from './lib/three.mjs';
import { OrbitControls } from './lib/OrbitControls.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const detailed=new URLSearchParams(location.search).get('model')==='detail';
const requested=new URLSearchParams(location.search).get('view');
const initialView=requested==='chimney'?5:requested==='roof'?4:requested==='moss'?13:requested==='stone'?2:requested==='door'?11:requested==='window'||requested==='glass'?12:requested==='plaster'?10:requested==='arch'?8:requested==='corner'?9:requested==='wood'?7:requested==='eaves'?6:0;
const viewPart={2:'stone',4:'roof',5:'chimney',6:'roof',7:'wood',8:'ashlar',9:'ashlar',10:'lime',11:'door',12:'glass',13:'moss'};
const uri=detailed?'./Liora-House-Detail-PBR.glb':'./Liora-House-PBR.glb';

const $=s=>document.querySelector(s), msg=$('#msg');
$('#variant').textContent=detailed?'แบบละเอียด':'Low Poly';
const toggleParams=new URLSearchParams();
if(!detailed)toggleParams.set('model','detail');
if(initialView)toggleParams.set('view',requested);
$('#change').href='./?'+toggleParams;
$('#change').textContent=detailed?'ดู Low Poly':'ดูแบบละเอียด';
$('#download').href=uri+'?v=10';
const modelData=fetch(uri+'?v=10').then(res=>{
 if(!res.ok)throw Error('GLB '+res.status);
 return res.arrayBuffer();
});
async function main(){
const r=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,preserveDrawingBuffer:true});
const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.035,160),controls=new OrbitControls(cam,r.domElement);
controls.maxPolarAngle=Math.PI*.77;controls.minDistance=.55;controls.maxDistance=45;controls.zoomSpeed=.82;
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
const hemi=new T.HemisphereLight(0xc2d8ff,0xd9cbce,1.17);scene.add(hemi);
const sun=new T.DirectionalLight(0xfff1d7,3.94);sun.position.set(-10,12,7);sun.target.position.set(0,3.2,0);scene.add(sun,sun.target);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-9,right:9,bottom:-9,top:9,near:.2,far:39});sun.shadow.normalBias=.009;sun.shadow.bias=-.00016;
const floor=new T.Mesh(new T.PlaneGeometry(200,200,1,1),new T.MeshStandardMaterial({color:0xd7c4a7,roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.004;floor.receiveShadow=true;scene.add(floor);
const floorMap=new T.DataTexture(new Uint8Array(512*512*4),512,512);
for(let i=0;i<512*512;i++){
 const x=Math.abs((i%512-255.5)/22),z=Math.abs(((i>>9)-255.5)/22);
 let d=Math.hypot(Math.max(0,x-4.2),Math.max(0,z-3));
 const a=255*(.32*Math.exp(-d*1.5)+.38*Math.exp(-d*10));
 floorMap.image.data.set([38,23,21,a],4*i);
}
floorMap.magFilter=floorMap.minFilter=T.LinearFilter;floorMap.needsUpdate=true;
const contact=new T.Mesh(new T.PlaneGeometry(512/22,512/22),new T.MeshBasicMaterial({map:floorMap,transparent:true,depthWrite:false}));
contact.rotation.x=-Math.PI/2;scene.add(contact);
const sky=new T.Mesh(new T.SphereGeometry(100,30,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;void main(){float h=smoothstep(-.04,.5,normalize(d).y);gl_FragColor=vec4(mix(vec3(.93,.92,.85),vec3(.36,.62,.88),h),1.);\n#include <colorspace_fragment>\n}'}));scene.add(sky);
scene.fog=new T.FogExp2(0xf6f5e8,.006);

const buffer=await modelData;
const model=(await new GLTFLoader().parseAsync(buffer,'')).scene;scene.add(model);
let mat,tri=0,meshes=0;model.traverse(o=>{if(!o.isMesh)return;meshes++;o.castShadow=o.receiveShadow=true;tri+=o.geometry.index.count/3;
for(const k of ['map','normalMap','aoMap','roughnessMap','metalnessMap'])if(o.material[k])o.material[k].anisotropy=4;
if(o.material.name==='Limestone_PBR')mat=o.material});
if(!mat||!mat.normalMap||!mat.aoMap||!mat.roughnessMap)throw Error('Stone PBR not loaded');
const layers={};
await Promise.all(['stone','ashlar'].map(async part=>{layers[part]=await mossLayer(part)}));
const stones=new Map();
model.traverse(o=>{
  const m=o.material;
  const part=Object.keys(materials).find(k=>materials[k]===m?.name);
  if(part&&!stones.has(m))
    stones.set(m,{part,depth:installRelief(m,layers[part==='chimney'?'ashlar':part]),normalMap:m.normalMap,aoMap:m.aoMap,roughnessMap:m.roughnessMap,metalnessMap:m.metalnessMap,ySign:Math.sign(m.normalScale.y)||1});
});
let flat=false,tool,previous=0,lastAngle=null;
r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=true;
let lastAge=.5,waiting=false;
function update(p,angle){
 for(const layer of Object.values(layers))layer.set(p.moss);
 const age=p.lime.age;
 if(age!==lastAge){
   const canvas=mixedLime(age);
   if(canvas){
     for(const [m,original] of stones)if(original.part==='lime'){
       if(!original.paint){
         original.base=m.map;
         const paint=new T.CanvasTexture(canvas);
         paint.flipY=false;paint.colorSpace=T.SRGBColorSpace;paint.anisotropy=4;
         original.paint=paint;
       }
       m.map=age===.5?original.base:original.paint;
       m.map.needsUpdate=true;
     }
     lastAge=age;
   }else if(!waiting){
     waiting=true;
     loadLime().then(()=>tool.sync()).catch(()=>{$('#note').textContent='โหลดลายปูนไม่สำเร็จ กรุณาลองอีกครั้ง'}).finally(()=>waiting=false);
   }
 }
 for(const [material,original] of stones){
   const setting=appearance(original.part,p[original.part],age);
   original.depth.value=setting.depth;
   applyStone(material,setting,original,flat);
 }
 if(lastAngle!==angle){
   const radians=angle*Math.PI/180;
   sun.position.set(12.21*Math.sin(radians),12,12.21*Math.cos(radians));
   r.shadowMap.needsUpdate=true;lastAngle=angle;
   views[3].setAttribute('aria-pressed',angle>0);
 }
 paint();
}
const views=[...document.querySelectorAll('#views button')],modes=[...document.querySelectorAll('#mat button')];
function paint(){r.render(scene,cam)}
function setCamera(px,py,pz,x,y,z,fov){cam.position.set(px,py,pz);cam.fov=fov;cam.updateProjectionMatrix();controls.target.set(x,y,z);controls.update();paint()}
let active=initialView;
function view(i){
 const a=cam.aspect;
 if(i===3){tool.angle=-tool.angle||55;return}
 active=i;
 views.forEach((b,j)=>{if(j!==3)b.setAttribute('aria-pressed',j===i)});
 if(i===0){
 let t=Math.max(a>1.58?1.15:1.04,1/a);setCamera(-12.1*t,5.9+6.55*t,21*t,0,5.35,0,37)
 }else if(i===1){
 let t=Math.max(.93,1.38/a);setCamera(4.48*t,1.55+.55*t,3+6.8*t,.3,1.95,3,39)
 }else if(i===4){
 const t=Math.max(1.07,1.14/a);setCamera(-.82-4.2*t,9.32+4.15*t,1.76+6.6*t,-.82,9.32,1.76,42)
 }else if(i===13){
   const t=Math.max(.96,.94/a);
   setCamera(-2.24-.87*t,1.65,3+2.85*t,-.95,1.27,3.04,Math.min(52,Math.max(38,48/a)));
 }else if(i===11||i===12){
   const door=i===11, x=door?0:1.68, y=door?1.22:1.67;
   const d=door?Math.max(3.15,2.22/a):Math.max(1.95,1.73/a);
   setCamera(x+(door?.14:-.23)*d,y+.12*d,3+d,x,y-(a>1.7?.14:0),3.1,door?48:46);
 }else if(i===8){
 const t=Math.max(1,.86/a);
 setCamera(-.03-1.1*t,1.90,3+2.47*t,-.03,1.96,3,Math.min(56,Math.max(31,47/a)))
 }else if(i===9){
 const t=Math.max(1,.92/a);
 setCamera(-4.18-3.24*t,1.69,3+3.05*t,-4.18,1.55,3,Math.min(54,Math.max(39,51/a)))
 }else if(i===10){
 const t=Math.max(1,.85/a);
 setCamera(-2.74-2.48*t,4.66,3.25+4.15*t,-2.74,4.46,3.25,Math.min(55,Math.max(25,41/a)))
 }else if(i===7){
 const t=Math.max(1,.87/a);
 setCamera(-2.9-3.9*t,4.71,3.28+5.12*t,-2.9,4.68,3.28,Math.min(53,Math.max(27,39/a)))
 }else if(i===6){
 const t=Math.max(1,.82/a);
 setCamera(-1.2-4.4*t,1.65,3.6+4.9*t,-1.2,5.79,3.6,Math.min(56,Math.max(28,47/a)))
 }else if(i===5){
 const wide=a>1.5&&r.domElement.clientHeight<550;
 const t=Math.max(wide?1.2:1,.75/a),y=wide?9.86:a<.6?10.34:10.46;
 setCamera(-2.9-2.18*t,y+2.24*t,.85+3.62*t,-2.9,y,.85,44)
 }else{
 let t=Math.max(.84,1.05/a);setCamera(2.75+1.43*t,1.53,3+1.95*t,2.53,1.64,3,44)
 }
}
views.forEach((b,i)=>b.onclick=()=>{
 const part=viewPart[i];
 if(part&&tool?.open&&tool.part!==part&&!(tool.part==='moss'&&[2,8,9].includes(i)))tool.select(part);
 view(i)
});
function mode(i){
 modes.forEach((a,j)=>a.setAttribute('aria-pressed',i===j));flat=i===1;
 tool?.sync();
}
modes.forEach((b,i)=>b.onclick=()=>mode(i));
function size(){
 const w=r.domElement.clientWidth,h=r.domElement.clientHeight;
 if(!w||!h)return;
 r.setPixelRatio(Math.min(devicePixelRatio,1.8));r.setSize(w,h,false);
 cam.aspect=w/h;cam.updateProjectionMatrix();view(active);
}
controls.addEventListener('change',paint);
window.addEventListener('resize',size);
size();
tool=editor({buffer,detail:detailed,update,currentPart:()=>viewPart[active],layout(on,part,switching){
 if(on){if(!switching)previous=active;active={roof:previous===6?6:4,chimney:5,stone:2,wood:7,lime:10,ashlar:previous===9?9:8,door:11,glass:12,moss:[2,8,9].includes(previous)?previous:13}[part];mode(0)}else active=previous;
 size();
}});
$('#count').textContent=tri.toLocaleString('en-US')+' tris · '+meshes+' meshes';msg.hidden=true;
}

async function gallery(){
  document.body.classList.add('unsupported');
  $('#count').textContent=detailed?'77,177 tris · 197 meshes':'10,871 tris · 10 meshes';
  const nav=[...document.querySelectorAll('#views button')];
  const modes=[...document.querySelectorAll('#mat button')];
  const photos=detailed?['Detail','door',null,null,'DetailRoof','DetailKiln','DetailEaves','DetailWood','DetailArch','DetailCorner','DetailPlaster','DetailEntry','DetailPane','DetailMoss']:['LowPoly','Liora-Stone','close','alternate','Roof','Kiln','Eaves','Wood','Arch','Corner','Plaster','Entry','Pane','Moss'];
  let active=initialView,color=false,flipped=false,look=.5,preview=false;
  const ageShot=a=>a<.25?'FreshBay':a>.75?'AbandonedBay':photos[10];
  function show(){
    const name=active===10?ageShot(look):active===2?(color?'flat':flipped?'alternate':'close'):photos[active];
    $('#photo').src='./'+name+'.jpg?v=10';
    nav.forEach((button,i)=>{
      button.hidden=(detailed&&[2,3].includes(i))||(i===3&&(active!==2||color));
      button.setAttribute('aria-pressed',i===3?flipped:active===i);
    });
    $('#mat').hidden=active!==2||!flipped;
    modes.forEach((button,i)=>button.setAttribute('aria-pressed',i===Number(color)));
  }
  nav.forEach((button,i)=>button.onclick=()=>{
    if(i===3)flipped=!flipped;
    else {active=i;flipped=false;color=false}
    show();
  });
  modes.forEach((button,i)=>button.onclick=()=>{color=!!i;show()});
  msg.hidden=true;
  $('footer small').textContent='ภาพจากโมเดล · หมุนดูได้บนอุปกรณ์ที่รองรับ WebGL 2';
  show();
  try{
    const buffer=await modelData,canvas=$('#sample');
    const cache={};
    let tilt=.65,request=0;
    $('#surface').textContent='ตัวอย่าง 2D · ลากบนผิวเพื่อดูมุมเฉียง';
    async function update(p,angle,part){
      look=p.lime.age;
      if(canvas.hidden){if(active===10)show();return}
      const photo=preview&&part==='lime';
      document.body.classList.toggle('look-photo',photo);
      if(photo){
        $('#photo').src='./'+ageShot(look)+'.jpg?v=10';
        $('#surface').textContent='ภาพเรนเดอร์ใกล้เคียง 3 ระดับ · สีปูนตั้งต้น';
        return;
      }
      $('#surface').textContent='ตัวอย่าง 2D · ลากบนผิวเพื่อดูมุมเฉียง';
      const seq=++request;
      try{
       const target=part==='moss'?'stone':part;
       cache[target]??=swatch(buffer,canvas,materials[target]);
       const draw=await cache[target];
       if(seq===request&&!canvas.hidden)draw(appearance(target,p[target],look),angle,tilt,p.moss);
      }catch(e){console.error(e);$('#surface').textContent='เปิดภาพผิวไม่สำเร็จ กรุณาโหลดอีกครั้ง'}
    }
    const tool=editor({buffer,detail:detailed,update,currentPart:()=>viewPart[active],layout(on){
      canvas.hidden=!on;
      if(!on){document.body.classList.remove('look-photo');show()}
    }});
    $('#renderToggle').onclick=()=>{
      preview=!preview;$('#renderToggle').setAttribute('aria-pressed',preview);
      $('#renderToggle').textContent=preview?'กลับไปปรับสีและผิวปูน':'ดูภาพบ้านตามระดับความเก่า';
      tool.sync();
    };
    function move(e){tilt=2.4*(e.clientX/canvas.clientWidth-.5);tool.sync()}
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move(e)};
    canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)};
    window.addEventListener('resize',()=>{if(tool.open)tool.sync()});
  }catch(error){
    console.error(error);
    $('#edit').hidden=true;
    $('footer small').textContent='โหลดวัสดุไม่ได้ กรุณาเปิดหน้าเว็บอีกครั้ง';
  }
}
if(document.querySelector('canvas').getContext('webgl2',{antialias:true,preserveDrawingBuffer:true}))main().catch(e=>{console.error(e);gallery()});
else gallery();
