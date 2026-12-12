// Geometry in metres, local +Z out. Batch by the existing house's material names.
import * as T from './lib/three.mjs';
import {mergeGeometries} from './lib/BufferGeometryUtils.js';
import {uv as limeUV} from '../src/lime-layout.mjs';
export const W=2.26, V=(...p)=>new T.Vector3(...p);
export function builder(){
 const data=new Map(),root=new T.Group();
 let serial=0;
 function face(points,mat='wood',tone=1,uv,hex=0xffffff){
   if(!data.has(mat))data.set(mat,{position:[],uv:[],color:[],index:[]});
   const a=data.get(mat),start=a.position.length/3;
   const c=new T.Color(hex).multiplyScalar(tone);
   const scale=points[0].distanceTo(points[1])/3.2,depth=points[0].distanceTo(points.at(-1))/1.6;
   const seed=(++serial*.379)%1;
   points.forEach((p,i)=>{
     a.position.push(...p);a.color.push(...c);
     a.uv.push(...(uv?.[i]||[seed+([1,2].includes(i)?scale:0),seed+(i>1?depth:0)]));
     if(i>=2)a.index.push(start,start+i-1,start+i);
   });
 }
 // Form a closed beam around its long axis so grain follows the slope.
 function beam(a,b,w=.12,d=w,tone=1,hex=0xffffff,mat='wood'){
   const axis=b.clone().sub(a).normalize();
   const u=(Math.abs(axis.z)>.999?V(0,1,0):V(0,0,1).cross(axis).normalize());
   const v=axis.clone().cross(u);
   const ring=p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>p.clone().addScaledVector(u,i*w/2).addScaledVector(v,j*d/2));
   const A=ring(a),B=ring(b);
   for(let i=0;i<4;i++){
     const j=(i+1)%4;
     face([A[j],B[j],B[i],A[i]],mat,tone,undefined,hex);
   }
   face(A.reverse(),mat,tone*.72,undefined,hex);face(B,mat,tone*.72,undefined,hex);
 }
 const box=(x,y,z,w,h,d,...t)=>beam(V(x-w/2,y,z),V(x+w/2,y,z),h,d,...t);
 const post=(x,y0,y1,z,w=.12,d=w,...t)=>beam(V(x,y0,z),V(x,y1,z),w,d,...t);
 function panel(x,y,z,w,h,mat='lime',tone=1,hex=0xffffff){
   const pts=[[-1,-1],[1,-1],[1,1],[-1,1]];
   const uv=pts.map(([a,b])=>mat==='lime'?limeUV(0,(a+1)/2,(b+1)/2):[.5+.48*a,.5-.48*b]);
   face(pts.map(([a,b])=>V(x+a*w/2,y+b*h/2,z)),mat,tone,uv,hex);
 }
 function window(x,y,z,w,h){
   panel(x,y,z,w,h,'glass');
   for(const s of [-1,1]){
     post(x+s*w/2,y-h/2-.05,y+h/2+.05,z+.03,.089,.125);
     box(x,y+s*h/2,z+.039,w+.08,.102,.14);
   }
   if(w>.93)post(x,y-h/2,y+h/2,z+.035,.05,.12,.73);
   box(x,y-h/2-.06,z+.074,w+.2,.077,.24,.88);
 }
 function finish(){
   for(const [mat,a] of data){
     const g=new T.BufferGeometry();
     for(const k of ['position','uv','color'])g.setAttribute(k,new T.Float32BufferAttribute(a[k],k==='uv'?2:3));
     g.setIndex(a.index);g.computeVertexNormals();
     root.add(new T.Mesh(g,mat));
   }
   return root;
 }
 return {face,beam,box,post,panel,window,finish};
}
// Merge placed copies only. Original modules retain their snap pivots.
export function batch(parts){
 const groups=new Map();
 for(const {source,matrix,omit} of parts){
   source.updateMatrixWorld(true);
   source.traverse(o=>{
     if(!o.isMesh)return;
     const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
     if(omit?.cuts.length){
       const pos=g.attributes.position,a=g.index.array;
       const value=omit.axis==='x'?i=>pos.getX(a[i]):i=>pos.getZ(a[i]);
       const keep=[];
       for(let i=0;i<a.length;i+=3){
         const x=value(i);
         if(x===value(i+1)&&x===value(i+2)&&omit.cuts.some(t=>Math.abs(t-x)<1e-5))continue;
         keep.push(a[i],a[i+1],a[i+2]);
       }
       g.setIndex(keep);
     }
     g.applyMatrix4(matrix);
     if(!groups.has(o.material))groups.set(o.material,[]);
     groups.get(o.material).push(g);
   });
 }
 const result=new T.Group();
 for(const [mat,list] of groups){
   const g=mergeGeometries(list);
   if(mat!=='solid'&&mat!=='roof')g.computeTangents();
   const m=new T.Mesh(g,mat);m.name=mat;result.add(m);
 }
 return result;
}
