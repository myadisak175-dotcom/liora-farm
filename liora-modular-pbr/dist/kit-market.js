// Additions to the original 50. All pivots and axes follow KIT-TH.md.
export const additions={
 roofRun:'หลังคาจั่วช่วงต่อ',roofEnd:'ชายคาปลายจั่ว',ridgeL:'ข้อต่อสันรูป L',ridgeT:'ข้อต่อสันรูป T',valley:'รางตะเข้',
 porch:'ชานหน้าบ้าน',knee:'ค้ำยันเฉียง',storefront:'แผงร้านค้าเปิด',lantern:'โคมไฟแขวน',flowers:'กระบะดอกไม้'
};

import {builder,V,W} from './kit-mesh.js?v=1';
const iron=[1,0x40383a,'solid'],gold=[1,0xc18846,'solid'];
const sides=[-1,1],tau=2*Math.PI;
export function marketPiece(key){
 const {box,beam,post,face,finish}=builder();
 const rod=(p,q,r,...mat)=>beam(p,q,r,r,...mat);
 const panel=(pts,tint,f=1)=>face(pts,'solid',f,undefined,tint);
 // Each profile row holds height, radius and the tint of the strip below it.
 function turn(x,z,profile,n=8){
   let last;
   for(const [y,r,hex] of profile){
     const row=Array.from({length:n},(_,j)=>V(x+r*Math.sin((j+.5)*tau/n),y,z+r*Math.cos((j+.5)*tau/n)));
     if(last)for(let j=0;j<n;j++){
       const k=(j+1)%n;
       const points=[last[j],last[k],row[k],row[j]];
       if(last[0].equals(last[1]))points.shift();
       if(r===0)points.pop();
       panel(points,hex,.9+.095*Math.cos(tau*j/n));
     }
     last=row;
   }
 }
 if(key==='lantern'){
   // Origin centred on the wall plate. A warm painted pane needs no point light.
   box(0,0,.024,.117,.38,.063,...iron);
   for(const y of [-.137,.132])box(0,y,.066,.049,.046,.03,...gold);
   rod(V(0,.056,.03),V(0,.056,.638),.042,...iron);
   rod(V(0,-.135,.04),V(0,.052,.327),.032,...iron);
   rod(V(0,.056,.489),V(0,-.124,.489),.022,...iron);
   turn(0,.624,[[.012,0],[.057,.047,0xb6884e],[.119,0,0xe1b06b]],6);
   const z=.489;
   turn(0,z,[[-.816,0],[-.758,.041,0x906541],[-.719,.039,0xbf8c50],
     [-.654,.149,0x3a3434],[-.622,.147,0xb47740],[-.593,.129,0x47362a],
     [-.359,.166,0xffb546],[-.297,.17,0xffdf83],[-.292,.207,0x5a3b29],
     [-.27,.212,0xda9956],[-.238,.164,0x395652],[-.16,.074,0x446762],
     [-.121,.064,0x314540],[-.113,.049,0xdba250],[-.091,0,0x905536]],6);
   for(let i=0;i<6;i++){
     const a=(i+.5)*tau/6;
     const at=(y,r)=>V(Math.sin(a)*r,y,z+Math.cos(a)*r);
     rod(at(-.627,.13),at(-.286,.175),.022,...iron);
     rod(at(-.272,.2),at(-.142,.073),.014,...gold);
   }
 }else if(key==='porch'){
   // Keep the walking surface flush with the original stone threshold.
   for(let k=0;k<7;k++)box(0,.033,(k+.5)*.18,W,.084,.178,.85+.09*Math.sin(k*4));
   box(0,.011,1.26,W,.122,.104,.93);
   for(const s of sides){
     const x=s*(W/2-.075);
     beam(V(x,.05,.01),V(x,.05,1.29),.122,.149,.9);
     for(const z of [.19,1.166]){
       post(x,0,.738,z,.144,.144);
       box(x,.717,z,.197,.089,.2,1.13);box(x,.624,z,.158,.042,.16,...gold);
     }
     for(const y of [.262,.58])beam(V(x,y,.19),V(x,y,1.166),.092,.112);
   }
 }else if(key==='knee'){
   // Right-angle seats for a 78 cm projecting beam, independent of the deck.
   box(0,-.396,.061,.169,.792,.144,.81);
   beam(V(0,-.069,0),V(0,-.069,.796),.143,.162);
   beam(V(0,-.714,.082),V(0,-.083,.711),.144,.14,1.1);
   for(const z of [.219,.575])box(0,z-.797,z,.169,.056,.056,...iron);
 }else if(key==='storefront'){
   // Recessed timber back, two shelves, paired shutter leaves and a deep counter.
   for(let i=0;i<11;i++)post((i-5)*W/11,0,3,-.295,W/11,.08,.39+.054*Math.cos(5*i));
   for(const s of sides){
     const x=s*(W/2-.082);
     post(x,0,3,0,.164,.19);box(x,1.5,-.17,.164,3,.233,.66);
     for(let k=0;k<3;k++)post(s*(.932-k*.083),.886,2.364,.057,.08,.088,.98,0x7eb1a4);
     for(const y of [1.036,2.212])box(s*.85,y,.117,.257,.071,.055);
     beam(V(s*.945,2.026,.13),V(s*.626,2.366,.13),.074,.068);
   }
   for(let j=0;j<10;j++){
     const x=(j-4.5)*.196;
     post(x,.094,.853,.008,.194,.114,.95+.054*Math.sin(4*j));
     post(x,2.39,2.905,.004,.194,.111,.9);
   }
   for(const y of [.075,.778,2.395,2.915])box(0,y,.036,W,.155,.184,.83);
   box(0,.876,.106,W,.124,.727,1.07);
   for(const y of [1.38,1.87])box(0,y,-.086,1.53,.058,.35,.96);
   for(const [x,y,s,clay] of [[-.49,.938,1,0xbb6547],[-.178,.938,.76,0xe2ae68],[.365,.938,1.12,0x759991],
     [.286,1.409,.83,0xe2ae68],[.521,1.409,.72,0xb66e44],[-.279,1.899,.8,0x659490]]){
     turn(x,y<1?.16:-.06,[[0,0],[0,.079,clay],[.122,.136,clay],[.198,.12,clay],[.247,.064,clay],
       [.279,.077,0xf4c983],[.279,.055,clay],[.246,0,0x462f2b]].map(([h,r,c])=>[y+h*s,r*s,c]));
   }
 }else if(key==='flowers'){
   // Garden insert. The existing planter supplies the timber box.
   box(0,.194,.17,1.33,.128,.313,.53,0x8b6d48);
   for(let i=0;i<13;i++){
     const p=V((i-6)*.095,.25,.186+.074*Math.cos(i*3));
     for(let j=0;j<4;j++){
       const a=i*1.73+j*tau/4,d=V(Math.cos(a),0,Math.sin(a)),t=V(-d.z,0,d.x).multiplyScalar(.053);
       const tip=p.clone().addScaledVector(d,.147+.055*Math.cos(i+j)).add(V(0,.09+.124*Math.sin(i+j*.82),0));
       const mid=p.clone().lerp(tip,.55).add(V(0,.105,0));
       const green=[0x63804a,0x8f9c48,0x49724a,0x779346][(i+j)%4];
       panel([p,mid.clone().sub(t),tip,mid.clone().add(t)],green);
     }
   }
   for(let j=0;j<9;j++){
     const p=V((j-4)*.136,.43+.134*Math.abs(Math.cos(j*1.68)),.25+.115*Math.sin(2*j));
     const tint=[0xfce4af,0xdf7158,0xf8b568][Math.floor(j/3)];
     rod(p.clone().setY(.246),p,.014,1,0x587545,'solid');
     const d=V(1,.2*Math.sin(j),-.42*Math.cos(j)).normalize(),u=V(0,.75,-.66);
     for(let i=0;i<5;i++){
       const petal=(a,r)=>p.clone().addScaledVector(d,Math.cos(a)*r).addScaledVector(u,Math.sin(a)*r);
       const a=i*tau/5+j;
       panel([p,petal(a-.54,.049),petal(a,.073),petal(a+.54,.049)],tint);
     }
     box(p.x,p.y+.008,p.z+.008,.034,.033,.036,1,0xe49127,'solid');
   }
 }else throw Error('Unknown market piece '+key);
 return finish();
}
