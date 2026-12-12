// Roof origin is the centre of the full plan, on the wall plate.
// Each slope runs from an eave AB to a ridge CD. Clip the curved pans
// against both rakes before capping a hip or a valley.
import {builder,V,W} from './kit-mesh.js?v=1';
import {cut,channel,connector,joints,hipCover} from './kit-joints.js?v=2';
import {woodUV} from './kit-atlas.js?v=1';
import {uv} from '../src/lime-layout.mjs';
export const pitch=.365/.34, over=.52, plate=.19;
export const plans={
 merchant:{w:4,d:2},
 cottage:{w:3,d:2,slope:.72}, town:{w:2,d:3,front:true}, hip:{w:4,d:3},
 manor:{w:5,d:4,wing:1.5*W}, inn:{w:6,d:4,wing:0}
};
export function roof(key,far=false,row){
 const distant=far===2;
 const bld=builder(),{face,beam,box,post,window,finish}=bld;
 const {w,d,slope=pitch,front,wing}=plans[key]||{};
 const a=w*W/2+over,b=d*W/2+over,e=plate-over*slope;
 let serial=0;
 function slopeFace(A,B,C,D,trimLeft=0,trimRight=0,party=false){
   const axis=B.clone().sub(A).normalize(), width=A.distanceTo(B);
   const left=C.clone().sub(A).dot(axis),right=D.clone().sub(A).dot(axis);
   const rise=C.clone().sub(A).addScaledVector(axis,-left);
   const lo=Math.min(0,left),hi=Math.max(width,right);
   const rows=Math.max(1,Math.round(Math.hypot(rise.x,rise.z)/.34)),cols=Math.round((hi-lo)/.42);
   const at=(x,t,y=0)=>A.clone().addScaledVector(axis,x).addScaledVector(rise,t).add(V(0,y,0));
   const deck=[A,B,D,C];if(C.distanceTo(D)<.001)deck.pop();
   if(distant){
     // Same pan surface and tile coordinates as level one. Fold the
     // eave into one dark strip reaching the outer fascia and rafter tip.
     if(!party){
       const edge=p=>p.clone().addScaledVector(rise,-.095/Math.hypot(rise.x,rise.z)).setY(p.y-.309);
       const high=p=>p.clone().add(V(0,.047,0));
       face([edge(A),edge(B),high(B),high(A)],'atlas',.85,woodUV);
     }
   }else{
   face(deck.map(p=>p.clone().add(V(0,-.078,0))),'wood',.49);
   if(!party){
   for(const [h,r,l] of [[-.145,.205,.72],[-.037,.082,1],[-.26,.052,.91]])
     beam(A.clone().add(V(0,h,0)),B.clone().add(V(0,h,0)),r,.19,l);
   for(let i=0;i<Math.ceil(width/.8);i++){
     const x=(i+.5)*width/Math.ceil(width/.8);
     // Stop the two nearest rafters just inside a convex hip. Otherwise
     // their tips emerge through the adjacent slope.
     const run=Math.hypot(rise.x,rise.z);
     const stop=key==='hip'||key==='manor'?
       Math.min(.83/run,left>0?(x-.085)/left:1,right<width?(width-x-.085)/(width-right):1):.83/run;
     beam(at(x,0,-.26),at(x,stop,-.22),.134,.13,.75);
   }
   }
   }
   function emit(points,shade){
     // Interpolate the position and UV together at each crossing.
     for(const f of [p=>p[0]-left*p[1]-trimLeft,p=>width+(right-width)*p[1]-p[0]-trimRight]){
       const out=[];
       for(let i=0;i<points.length;i++){
         const p=points[i],q=points[(i+1)%points.length],u=f(p),v=f(q);
         if(u>=-1e-7)out.push(p);
         if((u>1e-7&&v< -1e-7)||(v>1e-7&&u< -1e-7))out.push(p.map((n,k)=>n+(q[k]-n)*u/(u-v)));
       }
       points=out;
     }
     if(points.length<3)return;
     const pos=points.map(p=>at(...p));
     const n=pos[1].clone().sub(pos[0]).cross(pos[2].clone().sub(pos[0]));
     if(n.lengthSq()<1e-15)return;
     if(n.y<0){points.reverse();pos.reverse()}
     face(pos,'tile',shade,points.map(p=>p.slice(3)));
   }
   if(far){
     emit([[lo,0,.047,0,0],[hi,0,.047,cols/10,0],[hi,1,.047,cols/10,-rows/7],[lo,1,.047,0,-rows/7]],.92);
     return;
   }
   const unit=(hi-lo)/cols;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
     const n=serial++,u=(n*7+3)%10,v=(Math.floor(n/9)+j*3+i*2)%7;
     const shade=.89+.09*Math.sin(14.8*n);
     // Five points per arch. Two strips per pan and one extra at the eave.
     const rings=[[0,-.049,.985],[.018,.023,.923],[1.04,-.005,.014]];
     if(!j)rings.unshift([.036,-.073,.998]);
     let prev;
     for(const [t,y,f] of rings){
       const ringRow=[0,.055,.076,.055,0].map((h,k)=>[lo+(i+k/4)*unit,(row?j+t*.96:j+t-.042)/rows,y+h,(u+.026+.948*k/4)/10,(v+f)/7]);
       if(prev)for(let k=0;k<4;k++)emit([prev[k],prev[k+1],ringRow[k+1],ringRow[k]],shade);
       prev=ringRow;
     }
   }
 }
 function cap(A,B,r=.21){
   const dir=B.clone().sub(A),side=V(-dir.z,0,dir.x).normalize(),n=Math.ceil(dir.length()/.53);
   if(distant){
     const line=(p,x,y)=>p.clone().addScaledVector(side,x).add(V(0,y,0));
     for(const sign of [-1,1]){
       const edge=p=>line(p,r*sign,.018),high=p=>line(p,0,r*1.09+.014);
       face([edge(A),edge(B),high(B),high(A)],'tile',.79,[[.01,.02],[.39,.02],[.39,.08],[.01,.08]]);
     }
     return;
   }
   beam(A,B,.14,.22,.42);
   for(let i=0;i<n;i++){
     const ring=(t,h)=>Array.from({length:7},(_,k)=>{
       const ang=k*Math.PI/6;
       return A.clone().addScaledVector(dir,(i+t)/n).addScaledVector(side,Math.cos(ang)*r*h).add(V(0,.014+Math.sin(ang)*r*h,0));
     });
     const a=ring(row&&!i?0:-.03,1.03),b=ring(.085,1.09),c=ring(row&&i===n-1?1:1.02,.95);
     for(const [p,q,l] of [[a,b,1],[b,c,.79]])
       for(let k=0;k<6;k++)face([p[k],q[k],q[k+1],p[k+1]],'roof',l+.07*Math.cos(i),[[.05,.04+k*.048],[.42,.04+k*.048],[.42,.088+k*.048],[.05,.088+k*.048]],0xffe6d4);
     if(!i&&!row?.joinL)face(a,'solid',.9,undefined,0x914e33);
     if(i===n-1&&!row?.joinR)face(c.reverse(),'solid',.9,undefined,0x914e33);
   }
 }
 function verge(A,B){
   if(distant){
     const d=B.clone().sub(A);
     const out=Math.abs(d.x)<.001?V(Math.sign(A.x||1)*.095,0,0):V(0,0,Math.sign(A.z||1)*.095);
     const lower=p=>p.clone().add(out).add(V(0,-.175,0));
     const upper=p=>p.clone().add(V(0,.06,0));
     face([lower(A),lower(B),upper(B),upper(A)],'atlas',1,woodUV);
     return;
   }
   for(const [dy,thick,tone] of [[-.11,.22,.81],[.016,.088,1.13]])
     beam(A.clone().add(V(0,dy,0)),B.clone().add(V(0,dy,0)),thick,.19,tone);
 }
 // Row record uses the ridge as local X. Eaves and verges can stop
 // independently on the boundary. A shared valley has no fascia in it.
 if(row){
   const {lo,hi,runs,rise,verges,flush}=row;
   for(let j=0;j<2;j++){
     const z=runs[j],y=rise-Math.abs(z)*pitch;
     const foot=x=>V(x,y,z),top=x=>V(x,rise,0);
     slopeFace(foot(lo),foot(hi),top(lo),top(hi),0,0,flush[j]);
     for(const [k,x] of [lo,hi].entries())if(verges[k]){
       // Trim a bar's bevel to the eave at a shared boundary.
       verge(foot(x),top(x));
     }
   }
   cap(V(lo,rise,0),V(hi,rise,0));
   const out=finish();
   for(const m of out.children){
     const p=m.geometry.attributes.position;
     for(let i=0;i<p.count;i++)p.setZ(i,Math.max(runs[0]-(flush[0]?0:.13),Math.min(runs[1]+(flush[1]?0:.13),p.getZ(i))));
   }
   return out;
 }
 if(key==='roofRun'||key==='roofEnd'){
   // Butt the pans and fascia exactly at the bay line. Only the ridge
   // overlaps. End modules face +X, mirrored by a half turn on the left.
   const end=key==='roofEnd',l=end?0:-W/2,r=end?over:W/2;
   const h=plate+pitch*W;
   for(const s of [-1,1]){
     const eave=x=>V(x,e,s*(W+over)),top=x=>V(x,h,0);
     slopeFace(eave(l),eave(r),top(l),top(r));
     if(end)verge(eave(r),top(r));
   }
   cap(V(l,h,0),V(r+(end?.091:0),h,0));
   return finish();
 }
 function saddle(origin){
   let last;
   for(const [y,r] of [[-.032,.298],[.067,.31],[.182,.256],[.254,.155],[.267,.115]]){
     const ring=Array.from({length:10},(_,i)=>origin.clone().add(V(r*Math.sin(i*Math.PI/5),y,r*Math.cos(i*Math.PI/5))));
     if(last)for(let i=0;i<10;i++){
       const j=(i+1)%10;
       face([last[i],last[j],ring[j],ring[i]],'roof',.96,[[.03,.05],[.18,.05],[.18,.18],[.03,.18]],0xffe5cf);
     }
     last=ring;
   }
   face(last,'solid',1,undefined,0xbe6948);
 }
 if(['ridgeT','ridgeL','ridgeX'].includes(key)){
   // Centre on the ridge intersection. A raised ceramic saddle covers
   // the seam, not a separate cap hovering above the arms.
   cap(V(-.59,0,0),V(0,0,0));
   cap(V(0,0,0),V(0,0,.59));
   if(key!=='ridgeL')cap(V(0,0,0),V(.59,0,0));
   if(key==='ridgeX')cap(V(0,0,-.59),V(0,0,0));
   saddle(V(0,0,0));
   return finish();
 }
 if(key==='valley'||Object.hasOwn(joints,key)){
   connector(key,bld,cap,pitch,over);return finish();
 }
 if(key==='cap'){cap(V(-.84,0,0),V(.84,0,0));return finish()}
 if(key==='galleryRoof'){
   const ridge=x=>V(x,2.414,0);
   for(const s of [-1,1])slopeFace(V(-W/2,2.09,s*1.115),V(W/2,2.09,s*1.115),ridge(-W/2),ridge(W/2));
   cap(ridge(-W/2),ridge(W/2),.152);
   return finish();
 }
 if(key==='lean'){
   const end=x=>V(x,-.71,1.38),back=x=>V(x,0,0);
   slopeFace(end(-1.13),end(1.13),back(-1.13),back(1.13));
   for(const s of [-1,1]){
     const x=s*.91;verge(end(s*1.13),back(s*1.13));
     if(distant)continue;
     post(x,-1.49,.06,.07,.14);beam(V(x,-.9,1.32),V(x,-.9,0),.14);
     beam(V(x,-1.43,.07),V(x,-.88,1.04),.12);
   }
   return finish();
 }
 if(key==='dormer'){
   // Base centred at the intersection with a standard 36.5:34 roof.
   const h=1.34;
   for(const s of [-1,1]){
     const A=V(s*.98,1.24,.36),B=V(s*.98,1.24,-1.25);
     const C=V(0,2.18,.36),D=V(0,2.18,-2.18/pitch);
     slopeFace(A,B,C,D);verge(A,C);
     if(distant)continue;
     face([V(s*.8,-.08,.12),V(s*.8,h,.12),V(s*.8,h,-1.31)],'wood',.75,[[0,0],[0,.8],[.6,.8]]);
     post(s*.74,-.11,h,.15,.135);
     beam(V(s*.81,1.28,.16),V(0,2.08,.16),.13);
   }
   if(distant){
     cap(V(0,2.18,.44),V(0,2.18,-2.05),.16);
     return finish();
   }
   face([V(-.8,-.07,.1),V(.8,-.07,.1),V(.8,h,.1),V(0,2.12,.1),V(-.8,h,.1)],'lime',1,[[0,0],[1,0],[1,.65],[.5,1],[0,.65]].map(p=>uv(4,...p)));
   window(0,.69,.16,1.15,1.01);box(0,.02,.2,1.78,.18,.34);box(0,1.34,.17,1.69,.12,.18);
   post(0,h,2.06,.16);cap(V(0,2.18,.44),V(0,2.18,-2.05),.16);
   return finish();
 }
 function hipStrip(A,B,reach){
   const dir=B.clone().sub(A).setY(0).normalize(),side=V(dir.z,0,-dir.x);
   const point=(p,k)=>p.clone().addScaledVector(side,k*.2).add(V(0,k?.012:.156,0));
   const end=B.clone().addScaledVector(dir,reach);
   for(const k of [-1,1]){
     const uv=[[.01,.02],[.39,.02],[.39,.08],[.01,.08]];
     face([point(A,k),point(B,k),point(B,0),point(A,0)],'tile',.88,uv);
     face([point(B,k),point(end,k),point(end,0),point(B,0)],'tile',.85,uv);
   }
 }
 if(key==='hip'){
   const top=s=>V(s*(a-b),e+slope*b,0);
   for(const s of [-1,1]){
     slopeFace(V(-a,e,s*b),V(a,e,s*b),top(-1),top(1));
     slopeFace(V(s*a,e,-b),V(s*a,e,b),top(s),top(s));
     for(const t of [-1,1]){
       const foot=V(s*a,e,t*b);
       if(distant)hipStrip(top(s),foot,.292);
       else hipCover(bld,top(s),foot,far);
     }
   }
   cap(top(-1),top(1));
 }else if(wing!==undefined){
   const l=W+over,z=-b+l,h=e+slope*l;
   const A=V(-a,h,z),B=V(wing,h,z),C=V(a,h,z),D=V(wing,h,b);
   const L=V(wing-l,e,z+l),R=V(wing+l,e,z+l),P=V(-a,e,-b),Q=V(-a,e,z+l);
   const U=V(wing-l,e,b),F=V(wing+l,e,b),G=V(a,e,-b);
   const corner=key==='manor';
   slopeFace(P,G,A,corner?B:C);slopeFace(Q,L,A,B,0,cut);
   if(!corner){slopeFace(R,V(a,e,z+l),B,C,cut);verge(G,C);verge(V(a,e,z+l),C)}
   slopeFace(L,U,B,D,cut);slopeFace(corner?G:R,F,B,D,corner?0:cut);
   for(const [p,q] of [[P,A],[Q,A],[U,D],[F,D]])verge(p,q);
   // Keep clay only on convex hips. Seat each channel under both cut slopes.
   cap(A,corner?B:C);cap(B,D);
   if(distant){
     if(corner)hipStrip(B,G,.292);
     for(const v of corner?[L]:[L,R]){
       const axis=v.clone().sub(B),side=V(-axis.z,0,axis.x).normalize().multiplyScalar(.185);
       const band=(p,k)=>p.clone().addScaledVector(side,k).add(V(0,.065,0));
       face([band(B,-1),band(v,-1),band(v,1),band(B,1)],'atlas',.72,woodUV);
     }
     return finish();
   }
   saddle(B);
   channel(bld,B,-1,l,slope,true);
   if(corner)hipCover(bld,B,G,far);
   else channel(bld,B,1,l,slope,true);
 }else{
   const x=front?b:a,z=front?a:b,h=e+slope*z;
   for(const s of [-1,1]){
     slopeFace(V(-x,e,s*z),V(x,e,s*z),V(-x,h,0),V(x,h,0));
     for(const t of [-1,1])verge(V(t*x,e,s*z),V(t*x,h,0));
   }
   cap(V(-x-.09,h,0),V(x+.09,h,0));
 }
 const out=finish();
 if(front)out.rotation.y=Math.PI/2;
 return out;
}
