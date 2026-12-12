// Parametric variants of existing labels. A bay owns its opening, so
// the distant baker sees exactly the joinery used in the street.
import {W,builder,V} from './kit-mesh.js?v=1';
import {insert} from './kit-joinery.js?v=1';

export function wallBay({bay,opening,paint}){
 const {face,panel,box,post,beam,window,finish}=builder(),stone=bay==='stone';
 if(stone){
   face([V(-W/2,0,0),V(W/2,0,0),V(W/2,3.15,0),V(-W/2,3.15,0)],'stone',1,[[0,.94],[W/3.36,.94],[W/3.36,0],[0,0]]);
   if(!['back','oakArch','farmDoor','twinDoor','ironDoor','dutchDoor','cafeDoor','spireDoor','burrow'].includes(opening))
     box(0,.175,.021,W,.35,.16,.87,0xffffff,'stone');
   box(0,3.07,.027,W,.16,.21,.88);
 }else{
   panel(0,1.67,0,W,3.34);
   if(bay==='stile')box(0,1.67,.032,W,3.34,.144);
   else{
     const thick=bay==='half'?.19:.103;
     for(const sign of [-1,1])post(sign*(W-thick)/2,0,3.34,.05,thick,.166,.91);
     for(const y of [.094,2.78,3.245])box(0,y,.045,W-2*thick,.17,.148);
     if(!opening)beam(V(-.88,.19,.041),V(.88,2.67,.041),.133,.133,.91);
     else post(0,2.86,3.17,.048,.112,.144);
   }
 }
 if(opening==='small')window(0,1.68,.054,.76,1.04);
 if(opening==='back'){
   panel(0,1.06,.035,1.09,2.12,'door');
   for(const x of [-.59,.59])post(x,0,2.17,.084,.125,.158);
   box(0,2.17,.078,1.34,.148,.152);
 }
 if(opening==='french'){
   window(0,1.34,.062,1.33,2.41);
   for(const y of [.47,1.79])box(0,y,.107,1.31,.08,.12);
 }
 const obj=finish();
 if(opening&&!['small','back','french'].includes(opening)){
   const o=insert(opening,paint);
   const sill={display:.96,lancet:.55,boxBay:.89,porthole:1.08,fanlight:.83,casement:.85,twinLight:.85,lattice:.85};
   o.position.set(0,sill[opening]||0,stone?.046:.074);
   if(opening==='display')o.scale.x=.9;
   obj.add(o);
 }
 return obj;
}

export function rowDetail({strip,fold,ceiling},simple=false){
 const {face,box,finish}=builder();
 if(strip){
   const {a,b,la,lb,ha,hb,dir,kind}=strip;
   const polygon=(l,r,h,k,x,mat)=>{
     const p=[V(x,l,a),V(x,r,b),V(x,k,b),V(x,h,a)];
     if(Math.abs(l-h)<1e-6)p.pop();
     else if(Math.abs(r-k)<1e-6)p.splice(1,1);
     if(dir<0)p.reverse();
     face(p,mat,.94,p.map(v=>[v.z/3.36,-v.y/3.36]));
   };
   polygon(la,lb,ha,hb,0,kind);
   if(!simple&&kind==='lime'){
     // The exposed plane stays on the lot line. Model the trim by
     // recessing plaster and bringing the top rail to the face.
     const h=Math.min(.14,ha-la,hb-lb);
     if(h>.02)polygon(ha-h,hb-h,ha,hb,dir*.013,'wood');
   }
 }else if(fold){
   const {a,b,ya,yb,dir,gutter}=fold;
   const profile=gutter?[[0,.18],[.02,.117],[.11,.117],[.148,.244],[.164,.242]]:
     [[.002,.29],[.015,.29],[.015,.122],[.19,.106]];
   for(let i=1;i<profile.length;i++){
     const [x,y]=profile[i-1],[u,v]=profile[i];
     face([V(dir*x,ya+y,a),V(dir*u,ya+v,a),V(dir*u,yb+v,b),V(dir*x,yb+y,b)],'solid',1,undefined,i===2?0x405254:0x628080);
   }
 }else{
   const {L,D,front}=ceiling;
   const n=Math.ceil((D+front)/.26),w=(D+front)/n;
   for(let i=0;i<n;i++)box(L/2,-.046,front-(i+.5)*w,L,.092,w,.76+.09*Math.cos(i));
   for(let i=1;i<7;i++)box(L/2,-.163,front-i*(D+front)/7,L,.151,.134,.95);
 }
 return finish();
}
