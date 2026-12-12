// All shapes are generated in the original group's local coordinate system.
// Replace the legacy stone subsets only after the timber atlas has been split.
import * as T from '../dist/lib/three.mjs';
import {sample} from './ashlar-layout.mjs';
const V=(...a)=>new T.Vector3(...a);
const square=[[0,1],[1,1],[1,0],[0,0]];
function blocks(label,source){
 const P=[],UV=[],C=[],I=[];
 const seed=[...label].reduce((n,c)=>n+c.charCodeAt(0),0);
 let state=seed*197;
 const rand=()=> (state=state*16807%2147483647)/2147483647;
 function face(points,n,coords,light=1,tone=0){
   const k=P.length/3;
   points.forEach((p,i)=>{
     P.push(...p);UV.push(...sample(n,...coords[i]));
     const f=Array.isArray(light)?light[i]:light;
     C.push(f*(1+tone),f,f*(1-tone));
   });
   for(let i=2;i<points.length;i++)I.push(k,k+i-1,k+i);
 }
 // Exposed return faces sample the interior of an island instead of stretching its edge.
 function side(A,B,n,f=.66){
   const w=Math.min(.83,A[0].distanceTo(A[1])/.48);
   face([A[0],A[1],B[1],B[0]],n,[[.06,.2],[.06+w,.2],[.06+w,.75],[.06,.75]],f);
 }
 function frame(xy,z,rear,n,f,wear,tone=0){
   const center=xy.reduce((v,[x,y])=>v.add(V(x,y,0)),V()).multiplyScalar(.25);
   const rim=xy.map(([x,y])=>V(x,y,z-wear));
   const front=rim.map(p=>p.clone().lerp(center,wear*(.78+.54*rand())*6.7).setZ(z));
   const back=rim.map(p=>p.clone().setZ(rear));
   const uv=square.map(([x,y])=>[.048+.904*x,.048+.904*y]);
   face(front,n,uv,[f*.84,f*.89,f,f*.97],tone);
   for(let j=0;j<4;j++){
     const k=(j+1)%4;
     face([rim[j],rim[k],front[k],front[j]],n,[square[j],square[k],uv[k],uv[j]],f*[.61,.83,1.17,.94][j],tone);
     side([back[j],back[k]],[rim[j],rim[k]],n,f*.67);
   }
 }
 // Chamfer the long upper and lower edges of a projecting course.
 function band(x,y,z,w,h,d,n,f){
   const e=Math.min(.015,h*.16),u=w>1.2?.99:.76;
   const line=[[-h/2,-d],[-h/2,-e],[-h/2+e,0],[h/2-e,0],[h/2,-e],[h/2,-d]];
   const at=(s,j)=>V(x+s*w/2,y+line[j][0],z+line[j][1]);
   for(let j=0;j<6;j++){
     const next=(j+1)%6;
     const a=[.13,1,.91,.09,0,.87][j],b=[.91,.91,.09,0,.94,.13][j];
     face([at(-1,j),at(1,j),at(1,next),at(-1,next)],n,[[.01,a],[u,a],[u,b],[.01,b]],f*[.57,.76,1,1.14,.89,.52][j]);
   }
   for(const s of [-1,1])face(line.map((_,j)=>at(s,j)),n,line.map(([a,b])=>[.5+b*.72,.5-a/h*.85]),f*.71);
 }
 if(/_Door$|^door$/.test(label)){
   // Mortar backing follows the opening behind the jambs and arch.
   const r=.61,y=1.66;
   face([V(-.84,0,-.076),V(.84,0,-.076),V(.84,2.62,-.076),V(-.84,2.62,-.076)],0,square,.33);
   for(const s of [-1,1])for(let j=0;j<5;j++){
     const lo=j*y/5+.004,hi=(j+1)*y/5-.004;
     const x=s*.722,w=.111+rand()*.003;
     frame([[x-w,lo],[x+w,lo],[x+w,hi],[x-w,hi]],.13+rand()*.008,-.082,
       6+((j*5+(s+1)*3)%12),(.8+.17*rand())*(j?1:.61),.013+.005*rand(),j===0?-.065:(rand()-.5)*.09);
   }
   for(let i=0;i<11;i++){
     const a=Math.PI*i/11+.005,b=Math.PI*(i+1)/11-.005,key=i===5;
     const at=(t,R)=>[R*Math.cos(t),y+R*Math.sin(t)];
     const outer=key?.92:.835+rand()*.006,inner=key?.587:r;
     // U follows the arch, V travels from the crown to the doorway.
     frame([at(b,inner),at(a,inner),at(a,outer),at(b,outer)],key?.196:.14+rand()*.009,-.079,
       6+(7*i+4)%12,key?1.1:.76+rand()*.19,key?.024:.013+rand()*.004,key?.036:(rand()-.5)*.13);
   }
   band(0,.026,.393,1.67,.102,.47,19,.77);
 }else if(/_Quoin$|^corner$/.test(label)){
   // Walk from the long front face over the bevel and onto the return.
   // Identical endpoints on each strip keep the grain unbroken around the corner.
   for(let j=0;j<9;j++){
     const a=j%2?.34:.48,b=j%2?.48:.34;
     const d=(j<2?.157:.12)+rand()*.007,cut=.021+.015*rand(),y=j/3;
     const n=(seed+j*5+Math.floor(j/6)*3)%6,f=(.86+.12*rand())*(j===0?.5:j===1?.78:1);
     const ring=(dy,t)=>[[d-a,d-t],[d-cut-t*.42,d-t],[d-t,d-cut-t*.42],[d-t,d-b]].map(([x,z])=>V(x,y+dy,z));
     const rings=[ring(.005,.015),ring(.021,0),ring(1/3-.019,0),ring(1/3-.005,.014)];
     const U=[0,(a-cut)/.82,(a+.42*cut)/.82,1],v=[1,.938,.06,0];
     const tint=j<2?-.092:(rand()-.55)*.115;
     for(let k=0;k<3;k++)for(let i=0;i<3;i++){
       const A=rings[k],B=rings[k+1];
       face([A[i],A[i+1],B[i+1],B[i]],n,[[U[i],v[k]],[U[i+1],v[k]],[U[i+1],v[k+1]],[U[i],v[k+1]]],
         f*[.65,1,1.13][k]*(i===1?1.04:1),tint);
     }
     for(const i of [0,3]){
       const into=p=>p.clone().setComponent(i===0?2:0,-.015);
       const L=rings[0][i],R=rings[3][i];
       side([L,R],[into(L),into(R)],n,f*.73);
     }
     for(const k of [0,3]){
       const row=rings[k],pts=[...row,V(d-a,row[0].y,d-b)];
       face(pts,n,pts.map(p=>[.5+p.x,.5+p.z]),f*(k?.82:.4));
     }
   }
   // Recessed mortar spine, visible only at the horizontal joints.
   const a=V(-.28,0,.081),b=V(.081,0,.081),c=V(.081,0,-.28);
   for(const [p,q] of [[a,b],[b,c]])face([p,q,q.clone().setY(3),p.clone().setY(3)],2,square,.33);
 }else if(/_Light_\d+$|^light$/.test(label)){
   band(0,1.078,.285,1.154,.14,.258,18,.87);
   band(0,2.254,.285,1.154,.14,.258,19,.93);
 }else if(/_Base_\d+$|^baseB?$/.test(label)){
   source.computeBoundingBox();
   band(0,.385,.1335,source.boundingBox.getSize(V()).x,.09,.235,20,.71);
 }else return;
 const g=new T.BufferGeometry();
 for(const [k,data,d] of [['position',P,3],['uv',UV,2],['color',C,3]])g.setAttribute(k,new T.Float32BufferAttribute(data,d));
 g.setIndex(I);g.computeVertexNormals();return g;
}
export function dressStone(root){
 root.traverse(m=>{
   if(!m.isMesh||m.material!=='trim')return;
   const g=blocks(m.parent.name,m.geometry);
   if(g){m.geometry=g;m.material='ashlar'}
 });
}
