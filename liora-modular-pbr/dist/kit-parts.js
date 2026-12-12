import {distant} from './kit-distant.js?v=1';
// Snap modules. Pivots are at the foot of the wall, floor or roof plate.
import {builder,V,W,batch} from './kit-mesh.js?v=2';
import {roof,plans,pitch,plate} from './kit-roofs.js?v=7';
import {additions,marketPiece} from './kit-market.js?v=1';
import {make} from '../src/walls.mjs';
import {buildRoof} from '../src/roof.mjs';
import {decorate} from '../src/ceramics.mjs';
import {timber} from '../src/timber.mjs';
import {dressStone} from '../src/ashlar.mjs';
import {limewash} from '../src/lime.mjs';
import {joinery} from '../src/joinery.mjs';
import {uv} from '../src/lime-layout.mjs';
import {Matrix4,Group} from './lib/three.mjs';

import {doors,windows,trim,inserts,insert} from './kit-joinery.js?v=1';
import {joints} from './kit-joints.js?v=2';
const {ridgeL,ridgeT,valley,...market}=additions;
import {frameParts,framePiece} from './kit-frame.js?v=2';
import {linkParts,linkPiece} from './kit-links.js?v=2';
export const groups={
 'ทางเชื่อมและซุ้ม':linkParts,
 'โครงสร้างบ้าน':frameParts,
 'ชิ้นต่อหลังคา':{cap:'ครอบสันตรง',ridgeL,ridgeT,valley,...joints},
 'ประตู':doors,'หน้าต่าง':windows,'ของแต่งช่องเปิด':trim,
 'ชุดบ้านพ่อค้า':market,
 'หลังคา':{cottage:'จั่วเตี้ย',town:'จั่วสูงหันหน้า',hip:'ปั้นหยา',manor:'จั่วตัว L',inn:'จั่วตัว T',lean:'เพิงหมาแหงน',dormer:'หน้าต่างหลังคา',highEnd:'หน้าจั่วสูง',lowEnd:'หน้าจั่วเตี้ย'},
 'ระเบียงและชั้นยื่น':{plate:'คานรับหลังคา',overhang:'พื้นชั้นยื่นพร้อมคาน',deck:'พื้นระเบียง',crossRail:'ราวกากบาท',rail:'ราวซี่ตั้ง',endRail:'ราวปิดด้านข้าง',pillar:'เสารับระเบียง',bracket:'ค้ำยันโค้ง',stairs:'บันไดภายนอก',bridge:'สะพานเชื่อมบ้าน'},
 'ผนังและหน้าร้าน':{french:'ประตูออกระเบียง',pair:'หน้าต่างคู่',half:'ผนังครึ่งช่อง',diagonal:'ผนังตัดมุม 45°',bay:'หน้าต่างยื่น',shop:'ช่องขายของ',shutters:'บานเกล็ดคู่',awning:'กันสาดผ้า',sign:'ป้ายแขวน',planter:'กระบะไม้',shortStack:'ปล่องสั้น',tallStack:'ปล่องสูง'},
 'ชุดเดิม':{base:'ฐานหิน A',baseB:'ฐานหิน B',stone:'ผนังหิน A',stoneB:'ผนังหิน B',corner:'มุมหิน',door:'ประตูโค้ง',doorTop:'หินเหนือประตู',light:'หน้าต่างหิน',plaster:'ผนังปูน',cross:'โครงไขว้',boards:'ไม้กระดาน',window:'หน้าต่าง',jetty:'คานยื่น',floor:'พื้น',post:'เสา',gable:'หน้าจั่วเดิม',roof:'หลังคาเดิม',chimney:'ปล่องหิน'}
};
export const labels=Object.assign({},...Object.values(groups));
export const fresh=Object.keys(labels).filter(k=>!Object.hasOwn(groups['ชุดเดิม'],k));
const mats={roof:{painted:'roof',plain:'solid',earth:'clay',metal:'metal'},wall:'trim',solid:'solid'};
function oldPiece(key){
 let root;
 if(key==='roof'||key==='chimney'){
   root=buildRoof(mats.roof,{type:key==='roof'?'gable':'chimney'});
   if(key==='roof')root.remove(root.getObjectByName('Facade'));
   decorate(root,false);
 }else root=make(mats,key);
 timber(root);dressStone(root);limewash(root);joinery(root,false);
 return root;
}
const sides=[-1,1];
function piece(key,far,paint,backing){
 if(key==='galleryRoof')return roof(key,far);
 if(Object.hasOwn(linkParts,key))return linkPiece(key);
 if(Object.hasOwn(frameParts,key))return framePiece(key);
 if(Object.hasOwn(inserts,key)){
   const obj=insert(key,paint,backing);
   if(key==='hangingBox')obj.add(piece('flowers',far));
   return obj;
 }
 if(Object.hasOwn(groups['ชุดเดิม'],key))return oldPiece(key);
 if(Object.hasOwn(joints,key)||Object.hasOwn(plans,key)||['lean','dormer','cap','roofRun','roofEnd','valley','ridgeT','ridgeL'].includes(key))return roof(key,far);
 if(key==='flowers'){
   const full=new Group();
   full.add(piece('planter',far),marketPiece(key));return full;
 }
 if(Object.hasOwn(additions,key))return marketPiece(key);
 if(key.endsWith('Stack')){
   const obj=oldPiece('chimney'), factor=key==='shortStack'?.67:1.39;
   obj.traverse(o=>{
     if(!o.isMesh||o.parent.name==='Stepped_Foot')return;
     const g=o.geometry,p=g.attributes.position;
     for(let i=0;i<p.count;i++){
       const y=p.getY(i);p.setY(i,y+(factor-1)*Math.max(0,Math.min(y,1.78)-.745));
     }
     g.computeVertexNormals();
   });
   return obj;
 }
 const {face,beam,box,post,panel,window,finish}=builder();
 const r=W/2;
 const metal=[1,0x403331,'solid'],brass=[1,0xc58e44,'solid'];
 const lintel=(x,y,z,w)=>box(x,y,z,w,.14,.21,1.08);
 function archKnee(x){
   post(x,-1.07,0,-.32,.17,.16);
   beam(V(x,-.1,-.41),V(x,-.1,1.14),.18,.16,.86);
   let p=V(x,-.99,-.31);
   for(let i=1;i<=6;i++){
     const a=i*Math.PI/12,q=V(x, -.99+.85*Math.sin(a),-.31+1.27*(1-Math.cos(a)));
     beam(p.clone().lerp(q,-.06),q.clone().lerp(p,-.06),.14,.132,.92);p=q;
   }
 }
 function floor(n,depth){
   for(let i=0;i<n;i++)box(0,-.047,(i+.5)*depth/n,W,.094,depth/n,.78+.15*Math.sin(i));
   box(0,-.109,depth-.048,W,.17,.12,.93);
   for(const s of [-1,0,1])beam(V(s*.88,-.16,-.17),V(s*.88,-.16,depth+.058),.142,.125,.75);
 }
 function rails(w,cross){
   for(const y of [.18,.964])box(0,y,0,w,y>.8?.12:.089,y>.8?.175:.11,1.03);
   const n=Math.round(w/1.13);
   for(let j=0;j<=n;j++){
     const x=w*(j/n-.5),a=j===0?.038:j===n?-.038:0;
     post(x+a,0,1.08,0,a?.076:.13,.14,.9);
     box(x+a,1.085,0,a?.095:.18,.083,.186,1.1);
   }
   for(let j=0;j<n;j++){
     const x=w*((j+.5)/n-.5),half=w/n/2-.062;
     if(cross)for(const s of sides)beam(V(x-half*s,.208,s*.011),V(x+half*s,.91,s*.011),.086,.074,1.09);
     else for(let k=-2;k<=2;k++)post(x+half*k/3,.21,.928,0,.068,.076,.95);
   }
 }
 const framed=w=>{
   panel(0,1.67,-.01,w,3.34);
   for(const s of sides)post(s*(w/2-.045),0,3.34,.05,.09,.18);
   for(const y of [.085,2.59,3.255])box(0,y,.05,w-.17,.17,.17);
   post(0,2.67,3.19,.04);
 };
 switch(key){
 case 'highEnd':case 'lowEnd':{
   const h=W*(key==='highEnd'?pitch:.72)+plate;
   const pts=[[-W,0],[W,0],[W,plate],[0,h],[-W,plate]];
   face(pts.map(([x,y])=>V(x,y,0)),'lime',.98,pts.map(([x,y])=>uv(3,.5+x/(2*W),y/h)));
   box(0,.06,.05,W*2,.223,.2);
   for(const s of sides){
     beam(V(s*W,.095,.04),V(0,h-.073,.04),.164,.18);
     post(s*.78,.1,h*.625,.035,.122,.145);
     beam(V(s*1.49,.145,.04),V(s*.78,h*.49,.04),.116);
   }
   box(0,h*.56,.04,1.77,.12,.16);post(0,h*.56,h-.08,.045);
   window(0,h*.31,.057,1.1,h*.36);break;
 }
 case 'plate':box(0,.018,0,W,.25,.3,.95);break;
 case 'overhang':
   box(0,-.075,-.17,W,.16,.71,.81);
   box(0,-.087,.145,W,.2,.142,1.06);
   for(const x of [-.85,0,.85]){
     beam(V(x,-.177,-.62),V(x,-.177,.27),.159,.154,.89);
     beam(V(x,-.63,-.335),V(x,-.187,.131),.128,.135);
   }break;
 case 'deck':floor(7,1.26);break;
 case 'rail':case 'crossRail':rails(W,key==='crossRail');break;
 case 'endRail':rails(1.13,true);break;
 case 'bracket':archKnee(0);break;
 case 'pillar':
   post(0,0,3.04,0,.194,.194);
   for(const y of [.14,.36,2.73,2.96])box(0,y,0,.264,.126,.264,1.06);
   post(0,0,.32,0,.277,.277,.84);
   for(const s of sides)beam(V(0,2.24,0),V(s*.6,3,0),.115,.14);break;
 case 'bridge':
   floor(21,4.52);
   for(const s of sides){
     const x=s*1.065;
     for(const y of [.175,.961])beam(V(x,y,0),V(x,y,4.52),.12,.13);
     for(let j=0;j<=4;j++){
       post(x,0,1.072,j*1.13,.129);
       if(j)for(const k of sides)beam(V(x+k*.01,.208,(j-.5)*1.13+k*.53),V(x+k*.01,.921,(j-.5)*1.13-k*.53),.08,.081);
     }
   }break;
 case 'stairs':
   for(let i=0;i<18;i++){
     const z=(17-i)*.28+.14,h=(i+1)*.175;
     box(0,h-.046,z,1.43,.092,.284,.81+.1*Math.sin(i));
     box(0,h-.129,z-.073,1.38,.114,.087,.72);
   }
   for(const s of sides){
     const x=s*.644;
     beam(V(x,-.081,5),V(x,3.024,0),.15,.17);
     beam(V(x,1.056,5),V(x,4.161,0),.114,.13);
     for(let i=0;i<=6;i++)post(x,i*.516,i*.516+1.109,5-4.95*i/6,.113);
   }break;
 case 'french':
   framed(W);panel(0,1.33,.068,1.38,2.37,'door');
   for(const x of [-.71,0,.71])post(x,.107,2.57,.128,.113,.132);
   for(const s of sides){window(s*.355,1.73,.13,.51,1.19);box(s*.111,.953,.2,.051,.135,.066,...brass)}
   lintel(0,.13,.146,1.63);break;
 case 'pair':
   framed(W);
   for(const s of sides){window(s*.491,1.71,.053,.731,1.38);beam(V(s*1,.16,.04),V(s*.25,.9,.04),.114)}
   lintel(0,.89,.112,2.07);break;
 case 'diagonal':{
   // Chamfer a half-bay on both meeting walls. Origin at the uncut corner.
   const w=r*Math.SQRT2;
   framed(w);window(0,1.737,.064,.927,1.432);
   for(const s of sides)beam(V(s*(w/2-.074),.165,.049),V(s*.142,.91,.049),.114);
   box(0,.91,.055,w-.165,.108,.151);
   const bevel=finish();bevel.rotation.y=Math.PI/4;bevel.position.set(-r/2,0,-r/2);
   return bevel;
 }
 case 'half':framed(r);beam(V(-.49,.19,.046),V(.49,2.51,.046),.13);break;
 case 'bay':
   framed(W);
   for(const y of [.844,2.48])box(0,y,.343,1.91,.195,.81,.89);
   for(const x of [-.445,.445])window(x,1.668,.68,.849,1.465);
   for(const s of sides){
     post(s*.838,.81,2.51,.349,.099,.665,.76);
     beam(V(s*.65,.18,.05),V(s*.65,.79,.66),.126,.143);
   }break;
 case 'shop':
   panel(0,1.46,.01,W,2.92,'wood',.32);
   for(const s of sides)post(s*1.046,0,3,.04,.168,.22);
   for(const y of [.11,.92,2.47,2.89])lintel(0,y,.09,W);
   for(let i=-4;i<=4;i++)post(i*.208,.17,.88,.118,.206,.079,.8+.1*Math.sin(i));
   for(const x of [-.44,.44])window(x,1.74,.086,.876,1.29);
   box(0,.97,.248,2.26,.118,.627);break;
 case 'shutters':
   for(const s of sides){
     const x=s*.887;
     for(let i=0;i<9;i++)box(x,1.105+i*.155,.129,.348,.154,.087,.84,0x89baac);
     for(const y of [1.24,2.184])box(x,y,.183,.36,.074,.056,.95);
   }break;
 case 'awning':
   for(let j=0;j<9;j++){
     const x=W*(j/9-.5),x1=x+W/9,tint=j%2?0xfde5ac:0x4e9184;
     const point=(u,t)=>V(u,-.443*t-.103*Math.sin(Math.PI*t),1.09*t);
     for(let k=0;k<5;k++)face([point(x,k/5),point(x1,k/5),point(x1,(k+1)/5),point(x,(k+1)/5)],'solid',1,undefined,tint);
     face([point(x,1),V(x,-.582,1.09),V((x+x1)/2,-.653,1.09),V(x1,-.582,1.09),point(x1,1)],'solid',.97,undefined,tint);
   }
   for(const s of sides)beam(V(s,0,0),V(s,-.49,1.09),.069,.071);break;
 case 'sign':
   beam(V(0,0,-.36),V(0,0,1.23),.084,.078,...metal);
   beam(V(0,-.366,-.36),V(0,0,.453),.042,.043,...metal);
   for(const z of [.5,1.013])post(0,-.297,0,z,.027,.032,...brass);
   box(0,-.55,.77,.112,.56,.862);
   for(const y of [-.29,-.809])box(0,y,.77,.14,.06,.911,...brass);
   for(const s of sides)for(let i=0;i<3;i++)post(.06*s,-.7,-.372-.069*Math.abs(i-1),.77+(i-1)*.096,.025,.055,...brass);break;
 case 'planter':
   box(0,.078,.184,1.415,.143,.354,.51);
   for(let i=-4;i<=4;i++)post(i*.16,0,.28,.355,.157,.065,.92+.1*Math.sin(i));
   for(const s of sides)box(s*.687,.139,.166,.068,.277,.344);
   for(const y of [.055,.234])box(0,y,.396,1.458,.028,.037,...metal);break;
 default:throw Error(key);
 }
 return finish();
}
import {wallBay,rowDetail} from './kit-row-parts.js?v=1';
const cache=new Map();
function sourceFor(p,far){
 const {id,paint,backing,bay,opening,rowRoof,span}=p;
 // Dimensions and joins vary continuously, never retain them in the cache.
 if(rowRoof)return roof(id,far,rowRoof);
 if(span)return linkPiece(id,span);
 if(p.strip||p.fold||p.ceiling)return rowDetail(p);
 if(p.trimGable){
   if(!cache.has('trimGable')){
     const end=piece('highEnd');
     for(const m of end.children){
       const a=m.geometry.attributes.position;
       for(let i=0;i<a.count;i++)a.setX(i,Math.max(-W,Math.min(W,a.getX(i))));
     }
     cache.set('trimGable',end);
   }
   return cache.get('trimGable');
 }
 const key=[id,far,paint,backing,bay,opening].join('/');
 if(!cache.has(key))cache.set(key,bay?wallBay(p):piece(id,far,paint,backing));
 return cache.get(key);
}
export function assemble(list,far=false){
 if(far===2)return distant(list);
 // Standalone doors retain separate pivots. Bake complete houses by surface.
 if(list.length===1&&Object.hasOwn(doors,list[0].id)&&Object.keys(list[0]).every(k=>['id','paint'].includes(k))){
   const obj=insert(list[0].id,list[0].paint);
   for(const m of obj.children){
     m.name=m.material;
     if(m.name!=='solid')m.geometry.computeTangents();
   }
   return obj;
 }
 const model=batch(list.map(p=>{
   const {x=0,y=0,z=0,turn=0,sx=1,sy=1,sz=1}=p;
   const matrix=new Matrix4().makeRotationY(turn*Math.PI/2).scale(V(sx,sy,sz)).setPosition(x,y,z);
   return {source:sourceFor(p,!!far),matrix,omit:p.omit};
 }));
 if(list.some(p=>p.omit))seatJoints(model);
 return model;
}

// Inserts made as independent closed solids can share a plane where
// materials meet (glass edges inside mullions, arch coping inside beams).
// Give conflicting flat caps a small rebate inside their own solid.
// Faces use separate vertices in the kit builder. Never move a slope.
function seatJoints(model){
 const planes=new Map();
 for(const m of model.children){
   const g=m.geometry,p=g.attributes.position,n=g.attributes.normal;
   for(let i=0;i<p.count;i++){
     for(let k=0;k<3;k++){
       const d=n.getComponent(i,k);
       if(Math.abs(d)<.999999)continue;
       const v=p.getComponent(i,k),key=Math.round(v*100000)*8+k*2+(d>0?1:0);
       if(!planes.has(key))planes.set(key,new Map());
       const plane=planes.get(key);
       if(!plane.has(m.name))plane.set(m.name,plane.size);
       const layer=plane.get(m.name);
       if(layer)p.setComponent(i,k,v-d*layer*.00018);
     }
   }
 }
}
