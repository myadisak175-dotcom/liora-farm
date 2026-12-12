// Remap the two original timber islands (walls and roof) into one repeating
// material, retaining the pivots, curved brackets and trim of the detail GLB.
import * as T from '../dist/lib/three.mjs';
const V=(...args)=>new T.Vector3(...args);
const modulo=x=>x-Math.floor(x);
const close=(a,b)=>Math.abs(a-b)<.002;
const isBay=name=>/_Bay_\d+$|^(plaster|cross|window|boards)$/.test(name);
const isGable=name=>/^(?:East_|West_)?Gable$/i.test(name);
const isEave=name=>/_Eaves$/.test(name);
const pitch=.365/.34;

// Cut the ends of each diagonal along its receiving faces. The last 14 mm
// sit inside the rail or stud, including the corners of the bevel.
function seat(p,dir,left,right,lo,hi){
 const x=dir.x>0?right:left,y=dir.y>0?hi:lo;
 p.addScaledVector(dir,Math.min((x-p.x)/dir.x,(y-p.y)/dir.y));
}
function fit(name,a,b,p,end,dir,span){
 const dx=b.x-a.x,dy=b.y-a.y;
 if(isBay(name)){
   if(Math.abs(dx)>.1&&Math.abs(dy)>.1){
     const sill=Math.max(a.y,b.y)<1;
     const side=span-.068;
     if(name==='cross'&&end&&Math.abs(b.x)<.1){
       // Two short braces terminate inside the long uninterrupted diagonal.
       const slope=1.445/(2*(span-.136));
       const t=(1.748+slope*p.x-p.y)/(dir.y-slope*dir.x);
       p.addScaledVector(dir,t);
     }else seat(p,dir,-side,side,sill?.173:.962,sill?.858:2.517);
   }else if(Math.abs(dx)<.001&&close(a.y,.008)){
     p.y=end?3.34:0;
     p.z+=.028;
     // Half-posts meet the adjoining bay exactly on the modular grid.
     if(close(Math.abs(p.x),span-.0005))p.x=Math.sign(p.x)*span;
   }else if(Math.abs(dx)>.1&&close(a.z,.044)){
     p.x=(end?1:-1)*(span-.067);
     p.y+=close(a.y,.1)?-.014:close(a.y,3.247)?.008:0;
   }else if(close(a.z,.027)&&close(a.y,.176)){
     p.y=end?.86:.154;
   }else if(close(a.z,.026)){
     p.y=end?3.19:2.65;
   }else if(close(Math.abs(a.x),.727)){
     p.y=end?2.529:.952;
   }
   if(name==='boards'&&close(a.z,-.072)){
     p.x=a.x+(p.x-a.x)*(2*span/11)/(2*span/11-.006);
   }
 }else if(isGable(name)){
   if(Math.abs(dx)>3&&Math.abs(dy)>3){
     // Match the underside of the roof. Vertical cuts meet at the ridge
     // without two coplanar timber faces crossing over the centre.
     const x=end?0:Math.sign(a.x)*3.32;
     const offset=p.y-a.y-(p.x-a.x)*dy/dx;
     p.x=x;p.y=3.602-pitch*Math.abs(x)+1.53*offset;
   }else if(close(a.z,.02)&&close(a.y,.15)&&end){
     p.y=3.46-pitch*Math.abs(p.x);
   }else if(close(a.z,.045)&&Math.abs(dy)>1){
     seat(p,dir,-2.39,2.39,.165,1.702);
     p.z-=.013;
   }else if(close(a.y,1.75)){
     p.x=(end?1:-1)*1.67;
   }
 }else if(name==='Wall_Plates'&&Math.abs(dx)>5){
   if(p.y>.645)p.y=4.38-.066-Math.abs(p.z)*pitch;
 }else if(name==='Dormer_Oak'){
   if(Math.abs(dx)>1&&dy>1){
     if(end)p.addScaledVector(dir,(.84-p.x)/dir.x);
     else if(close(a.z,3.105))p.addScaledVector(dir,(2.55-p.y)/dir.y);
   }
   if(close(a.z,3.115)&&end)p.y=4.096;
   if(close(a.z,3.37)&&!end)p.z=3.445;
 }else if(isEave(name)){
   if(close(a.y,-1.29))p.addScaledVector(dir,((end?-.431:-1.397)-p.y)/dir.y);
   if(close(a.y,-.39)){
     // Trim the rafter tail into the long fascia, seat its inner end in the plate.
     const z=Math.sign(a.z)*(end?3.238:3.995);
     p.addScaledVector(dir,(z-p.z)/dir.z);
     p.y+=.104;
   }
 }else if(/Joists_|^jetty$/.test(name)&&close(a.y,-.318)){
   if(end)p.addScaledVector(dir,(.046-p.y)/dir.y);
 }else if(/Door$|^door$/.test(name)){
   p.x=a.x+(p.x-a.x)*(.1525/.151);
   // Cut the board tips into the stone reveal so the backboard never
   // peeks through as a staircase of dark triangles above the planks.
   if(end)p.y=1.66+Math.sqrt(.653**2-p.x**2);
 }
}
// The original swept profiles shared vertices with their flat end caps.
// Give each cap triangle its own projection and normal.
function unwrapEnds(g){
 const buf=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,Array.from(a.array)]));
 const idx=g.index.array,U=g.attributes.uv;
 for(let j=0;j<idx.length;j+=3){
   const ids=idx.slice(j,j+3);
   if(!ids.every(id=>U.getX(id)===U.getX(ids[0])))continue;
   const [a,b,c]=Array.from(ids,id=>V().fromBufferAttribute(g.attributes.position,id));
   const e=b.clone().sub(a).normalize(),f=c.clone().sub(a);
   f.addScaledVector(e,-e.dot(f)).normalize();
   ids.forEach((id,k)=>{
     idx[j+k]=buf.position.length/3;
     const d=[a,b,c][k].clone().sub(a);
     buf.uv.push(.33+d.dot(e)/3.2,.52+d.dot(f)/1.6);
     for(const key of ['position','normal','color'])buf[key].push(...V().fromBufferAttribute(g.attributes[key],id));
   });
 }
 for(const [k,data] of Object.entries(buf))g.setAttribute(k,new T.Float32BufferAttribute(data,g.attributes[k].itemSize));
 g.computeVertexNormals();
}
function paint(mesh,detail){
 const name=mesh.parent.name,wall=mesh.material==='trim';
 const {position:P,uv:U,color:C}=mesh.geometry.attributes;
 const pt=i=>V().fromBufferAttribute(P,i);
 let seq=0;
 const hash=[...name].reduce((k,c)=>(k*31+c.charCodeAt(0))%65537,17);
 const phase=()=>modulo(Math.sin(hash+seq++*74.3)*3578);
 if(name==='Oak_Verges'){
   for(let start=0;start<P.count;start+=16){
     const v=.12+phase()*.53;
     for(let i=start;i<start+16;i++){
       const j=i-start;
       U.setXY(i,(j<8?0:6)/3.2,v+.036*(j%8));
     }
   }
   unwrapEnds(mesh.geometry);
   return;
 }
 let span=0;
 if(isBay(name))for(let i=0;i<P.count;i++)span=Math.max(span,Math.abs(P.getX(i)));
 if(isBay(name))span=span>1.115?1.13:6.62/6;
 for(let i=0;i<P.count;){
   const u=phase(),v=.1+.67*phase(),shade=.88+.12*phase();
   if(detail&&isEave(name)&&[408,584,760].includes(i)){
     // Thirteen rings form each curved knee brace of the detailed model.
     for(let j=0;j<104;j++)U.setXY(i+j,u+Math.floor(j/8)*.041,v+.032*(j%8));
     i+=104;continue;
   }
   const count=wall&&detail?48:24,n=count/6;
   if(i+count>P.count)throw Error('Unexpected wood topology '+name+' '+i+'/'+P.count);
   const a=V(),b=V();
   for(let j=0;j<n;j++){a.add(pt(i+j*4));b.add(pt(i+j*4+1))}
   a.divideScalar(n);b.divideScalar(n);
   const axis=b.clone().sub(a).normalize();
   if(axis.length()<.99)throw Error('Missing timber axis '+name+' '+i);
   for(let j=0;j<count;j++){
     const end=j<4*n?(j%4===1||j%4===2):j>=5*n;
     const point=pt(i+j);
     fit(name,a,b,point,end,axis.clone().multiplyScalar(end?1:-1),span);
     P.setXYZ(i+j,...point);
     const k=shade*(wall?1:.99);
     C.setXYZ(i+j,k*C.getX(i),k*(wall?C.getY(i):C.getX(i)),k*(wall?C.getZ(i):C.getX(i)));
   }
   // Project on the beam axis in metres. Adjacent joist modules sample
   // the same grain on either side of the grid seam.
   const continuous=/Joists_|^jetty$/.test(name)&&close(a.y,.184);
   const phaseX=continuous?(mesh.parent.position.x+mesh.parent.position.z)*
     (/^(North|East)/.test(name)?-1:1)/3.2+a.x/3.2:u;
   for(let j=0;j<n;j++){
     const k=i+4*j,side=pt(k+3).sub(pt(k));
     const off=continuous?.38:v;
     for(let t=0;t<4;t++){
       const pos=pt(k+t);
       U.setXY(k+t,phaseX+pos.sub(a).dot(axis)/3.2,off+(t>=2?side.length()/1.6:0));
     }
   }
   const up=axis.clone().cross(pt(i+3).sub(pt(i))).normalize();
   const side=up.clone().cross(axis).normalize();
   for(let j=i+4*n;j<i+count;j++){
     const p=pt(j).sub(a);
     U.setXY(j,u+p.dot(up)/3.2,v+p.dot(side)/1.6);
   }
   i+=count;
 }
 if(isEave(name)&&detail)unwrapEnds(mesh.geometry);
 mesh.geometry.computeVertexNormals();
}
// Compact each atlas subset separately. No UV buffer is shared with plaster or stone.
function subset(g,mask,keep){
 const ids=[],map=new Map();
 for(let i=0;i<mask.length;i++)if(mask[i]===keep)map.set(i,map.size);
 if(!map.size)return null;
 const out=new T.BufferGeometry();
 for(const [key,attr] of Object.entries(g.attributes)){
   const data=new Float32Array(map.size*attr.itemSize);
   for(const [old,k] of map)data.set(attr.array.subarray(old*attr.itemSize,(old+1)*attr.itemSize),k*attr.itemSize);
   out.setAttribute(key,new T.BufferAttribute(data,attr.itemSize));
 }
 for(const k of g.index.array)if(map.has(k))ids.push(map.get(k));
 out.setIndex(ids);
 return out;
}
export function timber(root,detail=false){
 const all=[];root.traverse(o=>{if(o.isMesh)all.push(o)});
 for(const o of all){
   const wall=o.material==='trim',name=o.parent.name;
   if(!wall&&!(o.material==='roof'&&(isEave(name)||['Oak_Verges','Dormer_Oak','Wall_Plates'].includes(name))))continue;
   const g=o.geometry,uv=g.attributes.uv;
   const mask=Array.from({length:uv.count},(_,j)=>!wall||uv.getY(j)>.5);
   if(!mask.includes(true))continue;
   const geo=subset(g,mask,true),other=subset(g,mask,false);
   if(other)o.parent.add(new T.Mesh(other,o.material));
   o.geometry=geo;paint(o,detail);o.material='wood';
 }
}
