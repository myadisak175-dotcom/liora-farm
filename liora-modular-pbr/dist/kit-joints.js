// Individual roof connectors and shared valley profile. Dimensions in metres.
import {V,W} from './kit-mesh.js?v=1';
export const joints={
 ridgeX:'ข้อต่อสันสี่ทาง X',hipCap:'ครอบตะเข้สันเฉียง',ridgeEnd:'ฝาปิดปลายสัน',
 valleyShort:'รางตะเข้สั้น',valleyLong:'รางตะเข้ยาว',
 stepJoin:'ข้อต่อสันต่างระดับ',pitchJoin:'ข้อต่อเปลี่ยนความชัน'
};
export const cut=.16*Math.SQRT2;
export const lengths={valleyShort:.5,valley:1,valleyLong:1.5};

const bronze=0xb68954,metal=0x628080,shade=0x405254;
// Travel from the high point towards a re-entrant eave. The bottom sits
// above the deck. The flat wings tuck underneath the cut edges of the pans.
export function channel({face,beam},origin,sign,reach,pitch,builtIn=false){
 const at=(d,x,y)=>origin.clone().add(V(sign*(d+x/Math.SQRT2),y-d*pitch,d-x/Math.SQRT2));
 const start=x=>builtIn?Math.abs(x)/Math.SQRT2:0;
 const fold=[[-.254,.122],[-.151,.045],[-.144,.166],[-.126,.161],[-.111,.103],
   [-.038,.016],[.038,.016],[.111,.103],[.126,.161],[.144,.166],[.151,.045],[.254,.122]];
 for(let i=1;i<fold.length;i++){
   const [x,y]=fold[i-1],[u,v]=fold[i];
   const quad=[at(start(x),x,y),at(reach,x,y),at(reach,u,v),at(start(u),u,v)];
   const color=i===6?shade:i===3||i===9?bronze:metal;
   face(sign===1?quad:quad.reverse(),'solid',x<0?1.07:.87,undefined,color);
 }
 // Fold the exposed sides back against the fascia, leaving the trough open.
 if(builtIn)for(const side of [-1,1]){
   const end=(x,y)=>at(reach,side*x,y);
   const p=[end(.038,.016),end(.111,.103),end(.126,.161),end(.144,.166),end(.151,.045),end(.151,-.016),end(.038,-.016)];
   for(let i=6;i<11;i++){
     const tri=[p[5],p[i%7],p[(i+1)%7]];
     face(side===sign?tri.reverse():tri,'solid',.94,undefined,shade);
   }
 }
 for(const x of [-.133,.133])
   beam(at(start(x),x,.16),at(reach,x,.16),.018,.021,1,bronze,'solid');
}
// Folded flashing between the standard steep and low roof slopes.
// Use one insert per bay with its origin on the break in the roof.
function transition({face,beam,box},pitch){
 const h=W/2;
 const section=[[-.258,.258*pitch+.079],[-.25,.25*pitch+.113],[-.055,.055*pitch+.116],
   [.019,.099],[.244,.113-.244*.72],[.254,.077-.254*.72]];
 for(let i=1;i<section.length;i++){
   const [z,y]=section[i-1],[v,u]=section[i];
   face([V(-h,y,z),V(-h,u,v),V(h,u,v),V(h,y,z)],'solid',1,undefined,i===3?bronze:metal);
 }
 // Raised lock seams and a concealed supporting timber.
 for(const x of [-.75,0,.75]){
   for(let j=1;j<=4;j++){
     const [z,y]=section[j],[v,u]=section[j+1];
     beam(V(x,y,z),V(x,u,v),.031,.028,1,shade,'solid');
   }
 }
 box(0,-.046,0,W,.128,.16,.78);
}
function endPlug({face,beam},x,y){
 // A terracotta half-round stop, two concentric lips and a small brass stud.
 const ring=(u,r)=>Array.from({length:11},(_,i)=>{
   const a=i*Math.PI/10;return V(x+u,y+.003+r*Math.sin(a),r*Math.cos(a));
 });
 let last;
 for(const [u,r] of [[-.122,.217],[-.077,.249],[.012,.248],[.045,.213],[.046,.172],[.064,.16]]){
   const row=ring(u,r);
   if(last)for(let i=0;i<10;i++){
     face([last[i],row[i],row[i+1],last[i+1]],'roof',u===.046?.65:1,
       [[.06,.04],[.19,.04],[.19,.12],[.06,.12]],0xffe6d4);
   }
   for(const i of [0,10]){
     const a=row[i],bottom=q=>q.clone().setY(y-.052);
     if(last){
       const quad=[last[i],bottom(last[i]),bottom(a),a];
       face(i?quad.reverse():quad,'solid',.92,undefined,0xb76848);
     }
   }
   if(last)face([last[0].clone().setY(y-.052),last[10].clone().setY(y-.052),
     row[10].clone().setY(y-.052),row[0].clone().setY(y-.052)],'solid',.8,undefined,0x904636);
   last=row;
 }
 face([last[0],last[10],last[10].clone().setY(y-.052),last[0].clone().setY(y-.052)],'solid',1,undefined,0xb96842);
 face(last.reverse(),'solid',1,undefined,0xb96842);
 const badge=[[0,-.061],[.048,0],[0,.061],[-.048,0]].map(([z,h])=>V(x+.067,y+.056+h,z));
 face(badge.reverse(),'solid',1,undefined,bronze);
 beam(V(x+.055,y+.056,0),V(x+.087,y+.056,0),.028,.028,1,shade,'solid');
}
export function connector(key,b,cap,pitch,over){
 const {box,post,beam}=b;
 if(Object.hasOwn(lengths,key))channel(b,V(0,0,0),1,(W+over)*lengths[key],pitch);
 else if(key==='hipCap'){
   const d=W+over;
   cap(V(d,-d*pitch,d),V(0,0,0),.18);
 }else if(key==='ridgeEnd'){
   cap(V(-.52,0,0),V(-.058,0,0));endPlug(b,0,0);
 }else if(key==='pitchJoin')transition(b,pitch);
 else if(key==='stepJoin'){
   // A one-course drop along +X. Stepped cheeks close the gap below the lip.
   const h=.365;
   cap(V(-.68,h,0),V(.006,h,0));cap(V(.064,0,0),V(.68,0,0));
   box(0,.136,0,.155,.45,.421,.93);
   for(const s of [-1,1]){
     post(0,-.135,.358,s*.214,.159,.055,1.12);
     beam(V(.07,.286,s*.187),V(.221,.096,s*.187),.039,.042,1,metal,'solid');
   }
   box(.085,.256,0,.035,.107,.468,1,metal,'solid');
   box(.089,.303,0,.041,.022,.484,1,bronze,'solid');
   endPlug(b,.086,h);
 }else throw Error(key);
}
