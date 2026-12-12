// Distant exterior. Emit transformed polygons straight into the two
// street-wide buffers. No source meshes, material groups or alpha tests
// per window. Paired inserts in the six legacy layouts occupy one cell.
import {builder,W,V} from './kit-mesh.js?v=2';
import {roof,plans,plate} from './kit-roofs.js?v=7';
import {windows,doors} from './kit-joinery.js?v=1';
import {coords,bayKey,woodUV,cells} from './kit-atlas.js?v=1';
const roofs=new Set([...Object.keys(plans),'roofRun','roofEnd','lean','galleryRoof','dormer','cap']);
const sign=[1,0,-1,0],sin=[0,1,0,-1];
const square=[[0,0],[1,0],[1,1],[0,1]];
const cached=new Map();
function legacyOpenings(list){
 const openings=new Map();
 for(const p of list){
   if(p.bay||p.omit)continue;
   const {id,x=0,y=0,z=0,turn=0}=p;
   // Adjacent old jetties share a mitre at each corner.
   if(id==='overhang')for(const d of [-1,1]){
     const k=pointKey(0,x+d*W/2*sign[turn],z-d*W/2*sin[turn],y);
     openings.set(k,(openings.get(k)||0)+d*(turn+1));
   }
   if(id==='light'||id==='shutters'||id in windows){
     const k=id==='shutters'?'shut':id==='light'?id:id+'/'+(p.paint||'oak');
     const dz=id in windows?.051:0;
     openings.set(pointKey(turn,x-dz*sin[turn],z-dz*sign[turn],id==='shutters'?y:0),k);
   }
 }
 return openings;
}
function pointKey(turn,x,z,y){return [turn,...[x,z,y].map(v=>Math.round(v*1000))].join('/')}
export function distant(list){
 const out=builder(),openings=legacyOpenings(list);
 for(const p of list){
   if(p.run===false)continue;
   const {id,x=0,y=0,z=0,turn=0,sy=1,sz=1}=p;
   const sx=p.run?.sx??p.sx??1,shift=(p.run?.offset||0)*W;
   const C=sign[turn],S=sin[turn];
   const at=(a,b,c)=>V(x+C*(a*sx+shift)+S*c*sz,y+sy*b,z-S*(a*sx+shift)+C*c*sz);
   const face=(pts,key='wood',tone=1,uv=square)=>{
     const vertices=pts.map(v=>at(...v));
     out.face(vertices,'atlas',tone,key==='wood'?woodUV:uv.map(t=>coords(key,...t)));
   };
   const panel=(key,w,h,d=0,base=0)=>face([[-w/2,base,d],[w/2,base,d],[w/2,h,d],[-w/2,h,d]],key);
   const gable=(key,w,h,base,d=0,foot=0)=>{
     const path=[[0,0],[1,0],[1,base/h],[.5,1],[0,base/h]];
     face(path.map(([u,v])=>[(u-.5)*w,foot+v*h,d]),key,1,path);
   };
   const soffit=(l,r,a,b,h)=>face([[l,h,a],[r,h,a],[r,h,b],[l,h,b]],'wood',.72);
   if(p.bay){panel(bayKey(p),W,p.bay==='stone'?3.15:3.34);continue}
   if(p.strip){
     const {a,b,la,lb,ha,hb,dir,kind}=p.strip;
     const pts=[[0,la,a],[0,lb,b],[0,hb,b],[0,ha,a]];
     if(ha-la<1e-6)pts.pop();else if(hb-lb<1e-6)pts.splice(1,1);
     if(dir<0)pts.reverse();
     face(pts,kind==='stone'?'blank':'plaster',.94);continue;
   }
   if(p.ceiling){const {L,D,front}=p.ceiling;soffit(0,L,-D,front,-.09);continue}
   if(p.span){
     const r=p.span/2;
     for(const k of [-1,1]){
       const a=k*r,b=k*(r-.15);
       face([[a,0,0],[b,0,0],[b,3.15,0],[a,3.15,0]],'blank');
       face([[b,2.6,0],[0,2.86,0],[0,3.15,0],[b,3.15,0]],'blank');
     }
     continue;
   }
   if(roofs.has(id)){
     if(!p.rowRoof&&!cached.has(id))cached.set(id,roof(id,2));
     const root=p.rowRoof?roof(id,2,p.rowRoof):cached.get(id);
     root.updateMatrixWorld();
     for(const m of root.children){
       const {position,uv,color}=m.geometry.attributes,idx=m.geometry.index;
       for(let j=0;j<idx.count;j+=3){
         const ids=[idx.getX(j),idx.getX(j+1),idx.getX(j+2)];
         const pts=ids.map(i=>at(...V().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld)));
         out.face(pts,m.material,color.getX(ids[0]),ids.map(i=>[uv.getX(i),uv.getY(i)]));
       }
     }
     if(id==='dormer'){
       gable('dormer',1.6,2.23,1.45,.1,-.11);
       for(const k of [-.8,.8])face([[k,-.08,.1],[k,1.34,.1],[k,1.34,-1.31]]);
     }
     continue;
   }
   if(id==='chimney'||id.endsWith('Stack')){
     const h=id==='chimney'?2.052:id==='shortStack'?1.71:2.456,r=.54;
     const ring=[[-r,-r],[-r,r],[r,r],[r,-r]];
     for(let i=0;i<4;i++){
       const [a,b]=ring[i],[u,v]=ring[(i+1)%4];
       face([[a,-.84,b],[u,-.84,v],[u,h,v],[a,h,b]],'chimney');
     }
     face(ring.map(([a,b])=>[a,h,b]),'chimney',.4);
   }else if(id==='highEnd'||id==='lowEnd'){
     gable(id,2*W,cells.get(id).h,plate);
   }else if(id==='base'||id==='baseB'){
     panel(openings.get(pointKey(turn,x,z,0))||'blank',1.68,3,.044);
   }else if(id in doors||id==='door'){
     panel(id==='door'?id:id+'/'+(p.paint||'oak'),1.68,3,id==='door'?.044:0);
   }else if(id==='overhang'){
     if(p.omit)soffit(-W/2,W/2,-.32,0,0);
     else{
       const inner=d=>{
         const corner=at(d*W/2,0,0);
         const turnSum=openings.get(pointKey(0,corner.x,corner.z,y));
         const other=(d*(turn+1)-turnSum)*d-1;
         const bend=sin[(other-turn+4)%4]||0;
         return [d*W/2-.276*bend,-.15,-.276];
       };
       face([inner(-1),inner(1),[W/2,-.15,0],[-W/2,-.15,0]],'wood',.72);
       panel('wood',W,0,0,-.15);
     }
   }else if(id==='deck'){
     soffit(-W/2,W/2,0,1.31,-.17);
     panel('wood',W,0,1.31,-.17);
   }else if(['rail','crossRail','endRail'].includes(id)){
     panel('wood',id==='endRail'?1.13:W,1.12);
   }else if(id==='shop'||id==='storefront'){
     panel(id,W,3);
   }else if(['window','cross','french','pair','plaster','boards','bay','passage','half'].includes(id)){
     const key=id==='window'?openings.get(pointKey(turn,x,z,y))||id:id;
     panel(id==='half'?'plaster':key,id==='half'?W/2:W,3.34);
   }else if(id==='stone'||id==='stoneB'){
     if(list.length===1)panel('blank',1.68,2.58,.044);
   }else if(id==='arcade'||id==='cityArch'||id==='viaduct'){
     const r=id==='arcade'?W/2:W,top=id==='viaduct'?0:id==='arcade'?3.15:3.42;
     for(const k of [-1,1]){
       const a=k*r,b=k*(r-.32);
       face([[a,top-3.15,0],[b,top-3.15,0],[b,top,0],[a,top,0]],'blank');
       face([[b,top-1.18,0],[0,top-.39,0],[0,top,0],[b,top,0]],'blank');
     }
   }else if(['oakSpan','plankBay','oakDeck','halfDeck','bridge'].includes(id)){
     const r=id==='oakSpan'?W:W/2;
     soffit(-r,r,-.9,.9,0);
   }
 }
 const obj=out.finish();
 for(const m of obj.children)m.name=m.material;
 return obj;
}
