// Bridge runs follow X. The origin is the centre of the walk surface.
// Free-standing arches and columns use their foot instead. Local +Z faces the street.
import {builder,V,W} from './kit-mesh.js?v=1';
import {sample} from '../src/ashlar-layout.mjs';
export const linkParts={
 cityArch:'ซุ้มหินประตูเมือง',arcade:'ซุ้มหินต่อแถว',archPier:'เสาหินหัวบัว',
 viaduct:'สะพานหินโค้งสูง',brook:'สะพานหินข้ามลำธาร',oakSpan:'สะพานไม้คานโค้ง',
 plankBay:'พื้นสะพานไม้ต่อช่วง',gallery:'ระเบียงไม้ค้ำโค้ง',turnDeck:'ระเบียงเลี้ยวมุม',
 verandaRail:'ราวไม้ลายโค้ง',parapet:'ราวหินเจาะช่อง',galleryBent:'โครงเสาคู่รับหลังคา',
 galleryRoof:'หลังคาทางเดิน',passage:'ช่องทางเข้าชั้นสอง',lampPost:'เสาโคมสะพาน',
 galleryBrace:'คานค้ำสะพานคู่'
};
export const links={
 skyway:'สะพานไม้เชื่อมอาคาร',archway:'ทางเชื่อมบนซุ้มหิน',loggia:'ระเบียงมีหลังคา',
 balcony:'สะพานเชื่อมระเบียง',arcades:'ระเบียงบนแนวซุ้มหิน',stream:'สะพานข้ามลำธาร'
};

const sides=[-1,1],iron=[1,0x423739,'solid'],brass=[1,0xc49351,'solid'];
export function linkPiece(id,span){
 const b=builder(),{box,post,beam,face,finish}=b;
 let index=0;
 // Quarried stone blocks. Use a fresh atlas island for each course.
 function block(x,y,z,w,h,d,tone=1){
   const tile=6+(index++*7)%12;
   const row=t=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>V(x+i*w/2,y+t*h/2,z+j*d/2));
   const a=row(-1),c=row(1);
   const uv=[[0,1],[1,1],[1,0],[0,0]].map(([u,v])=>sample(tile,u,v));
   for(let i=0;i<4;i++){
     const j=(i+1)%4;
     face([a[i],a[j],c[j],c[i]],'ashlar',tone,uv);
   }
   face(a.reverse(),'ashlar',tone*.69,uv);face(c,'ashlar',tone*1.06,uv);
 }
 function pier(x,y,h,w,d){
   const foot=Math.min(.24,h*.17);
   block(x,y+foot*.33,0,w,foot*.66,d,.84);
   block(x,y+foot*.83,0,w*.925,foot*.34,d-.038,1.06);
   const n=Math.max(1,Math.round((h-2*foot)/.34)),dy=(h-2*foot)/n;
   for(let j=0;j<n;j++)block(x,y+foot+(j+.5)*dy,0,w*(j%2?.788:.81),dy,d-.104+.01*(j%2),.883+.091*Math.sin(j*7));
   block(x,y+h-.75*foot,0,w*.9,.5*foot,d-.051,.91);
   block(x,y+h-.25*foot,0,w,.5*foot,d,1.13);
 }
 // Build the arch from voussoirs through its full depth. A continuous
 // recessed ring backs the individual stones and keeps mortar seams closed.
 function arch(width,bottom,top,depth,rise,band,fill){
   const half=width/2,r=half-band*1.48,cy=top-rise-band-.12;
   const n=width>3?17:11,mid=(n-1)/2;
   for(const s of sides)pier(s*(r+band*.52),bottom,cy-bottom,band*1.91,depth+.098);
   const point=(j,q,z)=>{
     const a=j*Math.PI/n;
     return V((r+q)*Math.cos(a),cy+(rise+q)*Math.sin(a),z);
   };
   function wedge(i,j,q,z,k,tone){
     const inner=tone===.41?.014:0;
     const row=d=>[point(i,inner,d),point(i,q-inner,d),point(j,q-inner,d),point(j,inner,d)];
     const a=row(z),c=row(-z),uv=[[0,1],[0,0],[1,0],[1,1]].map(([u,v])=>sample(k,u,v));
     face(a,'ashlar',tone,uv);face([...c].reverse(),'ashlar',tone,uv);
     for(let l=0;l<4;l++){
       const m=(l+1)%4;
       face([c[l],c[m],a[m],a[l]],'ashlar',tone*(l===3?.74:.89),uv);
     }
   }
   for(let i=0;i<n;i++){
     const k=6+(i*7)%12,key=i===mid;
     wedge(i,i+1,band,depth/2-.024,k,.41);
     wedge(i+.013,i+.987,band+(key?.074:0),depth/2+(key?.057:.007*Math.cos(i*4)),k,key?1.23:.96+.08*Math.sin(i*3.7));
     if(fill){
       const z=depth/2-.051;
       for(const s of sides){
         const p=point(i,band-.018,z*s),q=point(i+1,band-.018,z*s);
         const row=[p,p.clone().setY(top),q.clone().setY(top),q];
         const pts=s===1?row:row.reverse();
         face(pts,'stone',.92,pts.map(v=>[v.x/3.36,-v.y/3.36]));
       }
     }
   }
   if(fill)for(const s of sides){
     const gap=half-r-band;
     box(s*(half-gap/2),.5*(cy+top),0,gap,top-cy,depth-.104,.85,0xffffff,'stone');
   }
 }
 function coping(w,y,depth){
   const n=Math.round(w/.57);
   for(let j=0;j<n;j++)block(w*((j+.5)/n-.5),y-.074,0,w/n,.148,depth,1.02+.055*Math.cos(j*3));
 }
 function woodFloor(w,d){
   const n=Math.round(w/.205);
   box(0,-.064,0,w,.12,d-.056,.53);
   for(let j=0;j<n;j++){
     const x=w*((j+.5)/n-.5);
     beam(V(x,-.042,-d/2),V(x,-.042,d/2),.084,w/n-.002,.91+.13*Math.sin(j*4.1));
   }
   for(const s of sides)box(0,-.171,s*(d/2-.072),w,.193,.145,.846);
 }
 function timberRail(w,z){
   box(0,.94,z,w,.116,.132,1.15);
   box(0,.146,z,w,.091,.093,.91);
   for(const s of sides){
     const x=s*(w/2-.0755);
     post(x,-.09,1.016,z,.118,.122,.86);
     box(x,.831,z,.134,.053,.136,...iron);
     box(x,1.035,z,.151,.064,.157,1.24);
   }
   const dx=w/2-.135;
   for(const s of sides){
     const pt=t=>V(s*(.042+(dx-.042)*t),.203+.63*4*t*(1-t),z);
     for(let i=0;i<8;i++)beam(pt(i/8),pt((i+1)/8),.077,.081,1.07);
     for(const t of [.18,.82])post(pt(t).x,pt(t).y,.906,z,.058,.063,.88);
   }
   post(0,.188,.89,z,.074,.104,.84);
   box(0,.53,z,.126,.126,.12,...iron);
   for(const s of sides)box(0,.53,z+.063*s,.056,.056,.018,...brass);
 }
 function stoneRail(w,z){
   const n=5;
   for(const s of sides){
     const x=s*(w/2-.151);
     block(x,.483,z,.302,.966,.296,.91);
     block(x,.997,z,.302,.092,.345,1.13);
   }
   block(0,.123,z,w-.604,.246,.212,.88);
   block(0,.86,z,w-.604,.146,.24,1.09);
   for(let i=1;i<n;i++){
     const x=(i/n-.5)*(w-.604);
     block(x,.52,z,.112,.564,.14);
     for(const y of [.29,.739])block(x,y,z,.164,.115,.17,1.08);
   }
 }
 function curvedBeam(z){
   // Tapered arch rib under a flat, flush upper walkway.
   const pt=(j,h,t)=>V(W*(j/6-1),-.354-.957*(j/6-1)**2+h,z+t);
   const row=j=>[[0,-.092],[-.192,-.092],[-.192,.092],[0,.092]].map(([h,t])=>pt(j,h,t));
   for(let j=0;j<12;j++){
     const a=row(j),c=row(j+1);
     for(let k=0;k<4;k++){
       const l=(k+1)%4;
       face([a[k],c[k],c[l],a[l]],'wood',.92);
     }
     if(j===0)face(a,'wood',.69);
     if(j===11)face(c.reverse(),'wood',.69);
   }
   for(const s of sides){
     const x=s*(W-.072);
     post(x,-1.53,-.189,z,.144,.211,.83);
     for(const y of [-1.413,-.346])box(x,y,z,.158,.086,.228,...iron);
   }
   for(const j of [1,3,6,9,11]){
     const x=W*(j/6-1);
     post(x,pt(j,-.078,0).y,-.212,z,.12,.128,1.07);
     box(x,pt(j,-.077,0).y,z,.148,.124,.205,...iron);
     for(const s of sides)box(x,pt(j,-.077,0).y,z+s*.109,.054,.054,.025,...brass);
   }
 }
 function veranda(w,d){
   woodFloor(w,d);
   for(const s of sides){
     const x=.38*w*s;
     post(x,-1.014,-.16,-d/2,.142,.135,.78);
     beam(V(x,-.939,-d/2),V(x,-.165,d/2-.071),.146,.129,1.07);
     beam(V(x,-.19,-d/2),V(x,-.19,d/2-.049),.154,.141,.81);
   }
 }
 function brook(){
   // Parabolic stone courses. The walk surface meets both banks at y=0.
   const n=14,top=t=>.46*(1-t*t),soffit=t=>.142-1.045*t*t;
   const at=(t,lower,upper,z)=>[V(t*W,lower(t),z),V(t*W,upper(t),z)];
   function slab(t,u,lower,upper,z,d,tone){
     const row=v=>[...at(t,lower,upper,v),...at(u,lower,upper,v).reverse()].reverse();
     const a=row(z+d/2),c=row(z-d/2),k=6+(index++*7)%12;
     const uv=[[0,1],[0,0],[1,0],[1,1]].map(([x,y])=>sample(k,x,y));
     face(a,'ashlar',tone,uv);face([...c].reverse(),'ashlar',tone,uv);
     for(let i=0;i<4;i++){
       const j=(i+1)%4;
       face([a[i],c[i],c[j],a[j]],'ashlar',tone,uv);
     }
   }
   for(let i=0;i<n;i++){
     const t=2*i/n-1,u=2*(i+1)/n-1;
     slab(t,u,soffit,top,0,1.87+.02*(i%2),.89+.12*Math.cos(i*2));
     for(const s of sides){
       slab(t,u,top,v=>top(v)+.346,s*.82,.223,.89+.09*Math.sin(i));
       slab(t,u,v=>top(v)+.346,v=>top(v)+.459,s*.82,.264,1.13);
     }
   }
   for(const s of sides){
     block(s*(W-.17),-.81,0,.34,.42,2.015,.89);
     for(const q of sides){
       block(s*(W-.143),.353,.82*q,.286,.706,.312,.97);
       block(s*(W-.143),.749,.82*q,.306,.087,.348,1.12);
     }
   }
 }
 function lamp(){
   post(0,0,1.04,0,.098,.098);
   post(0,0,.29,0,.165,.165,.72);
   for(const y of [.074,.27,.904,1.047])box(0,y,0,.186,.047,.186,...iron);
   box(0,1.086,0,.298,.073,.298,...brass);
   box(0,1.294,0,.225,.352,.225,1,0xffc966,'solid');
   for(const s of sides)for(const t of sides)post(s*.114,1.12,1.472,t*.114,.028,.028,...iron);
   box(0,1.49,0,.358,.07,.358,...iron);
   const ring=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>V(x*.19,1.52,z*.19));
   for(let i=0;i<4;i++)face([ring[i],ring[(i+1)%4],V(0,1.733,0)],'solid',1,undefined,0x487869);
   post(0,1.69,1.78,0,.058,.058,...brass);
 }
 function bent(){
   for(const s of sides){
     const z=s*.78;
     post(0,0,2.136,z,.143,.148);
     for(const h of [.128,1.654,2.021])box(0,h,z,.192,.12,.187,.77);
     beam(V(0,1.66,z),V(0,2.095,s*.373),.118,.128,1.15);
   }
   beam(V(0,2.094,-.944),V(0,2.094,.944),.149,.152,.93);
   post(0,2.16,2.446,0,.139,.151);
 }
 function passage(){
   b.panel(0,2.94,-.017,W,.8);
   for(const s of sides){
     post(s*1.024,0,3.34,.018,.212,.18);
     box(s*1.024,.173,.018,.221,.346,.214,.84);
     beam(V(s*.96,1.978,.033),V(s*.51,2.517,.033),.149,.133);
     beam(V(s*.883,2.57,.05),V(s*.422,3.226,.05),.126,.144,.91);
   }
   post(0,2.518,3.28,.041,.12,.152);
   for(const y of [2.536,3.245])box(0,y,.052,W,.19,.193,.985);
 }
 // A high spring keeps even a narrow residential passage walkable.
 if(span){
   arch(span,0,3.08,.46,.26,.10,true);
   coping(span,3.15,.59);
   return finish();
 }
 switch(id){
 case 'cityArch':arch(2*W,0,3.47,.65,1.34,.32,false);break;
 case 'archPier':pier(0,0,3.15,.64,.67);break;
 case 'arcade':arch(W,0,3.002,1.126,.817,.23,true);coping(W,3.15,1.32);break;
 case 'viaduct':arch(2*W,-3.15,-.148,1.61,1.181,.31,true);coping(2*W,0,1.834);break;
 case 'brook':brook();break;
 case 'oakSpan':
   woodFloor(2*W,1.8);
   for(const s of sides){curvedBeam(s*.724);timberRail(2*W,s*.809)}
   break;
 case 'galleryBrace':
   for(const s of sides){
     curvedBeam(s*.514);
     beam(V(s*(W-.072),-.228,-.61),V(s*(W-.072),-.228,.61),.145,.143);
   }
   break;
 case 'gallery':veranda(W,1.26);break;
 case 'turnDeck':
   woodFloor(W,W);timberRail(W,1.052);
   for(const y of [.15,.94])beam(V(-1.05,y,-W/2),V(-1.05,y,.997),y>.5?.115:.09,.119);
   for(let i=0;i<7;i++)post(-1.05,0,.99,-1.07+i*.304,.094,.094);
   break;
 case 'plankBay':woodFloor(W,1.8);break;
 case 'verandaRail':timberRail(W,0);break;
 case 'parapet':stoneRail(W,0);break;
 case 'galleryBent':bent();break;
 case 'passage':passage();break;
 case 'lampPost':lamp();break;
 default:throw Error(id);
 }
 return finish();
}
