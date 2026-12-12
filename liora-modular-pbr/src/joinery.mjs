// UVs for the door leaf and panes after the structural timber pass.
// Indices stay grouped by face so the detailed lead lattice can keep its own finish.
import * as T from '../dist/lib/three.mjs';
function subset(geo,select){
 const indices=[],ids=new Map(),out=new T.BufferGeometry();
 for(const k of geo.index.array){
   if(!select(k))continue;
   if(!ids.has(k))ids.set(k,ids.size);
   indices.push(ids.get(k));
 }
 if(!ids.size)throw Error('Empty pane or lattice');
 for(const [key,a] of Object.entries(geo.attributes)){
   const n=a.itemSize, values=new Float32Array(ids.size*n);
   for(const [src,dst] of ids)values.set(a.array.subarray(src*n,src*n+n),dst*n);
   out.setAttribute(key,new T.BufferAttribute(values,n));
 }
 out.setIndex(indices);return out;
}
function glazing(g,dormer){
 const {position:p,uv,color}=g.attributes;
 g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 // The two dormer panes have a narrow mullion between them.
 for(let j=0;j<p.count;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j)-max.z;
   const start=dormer&&x>(min.x+max.x)/2?max.x-.726:min.x;
   const u=(x-start)/(dormer?.726:max.x-min.x),v=(max.y-y)/(max.y-min.y);
   uv.setXY(j,.02+.96*u+z*.09,.02+.96*v+z*.07);
   const f=.91+.14*v;
   color.setXYZ(j,f,f,f);
 }
}
function door(g){
 const {position:p,uv,color}=g.attributes;
 for(let j=0;j<p.count;j++){
   const x=p.getX(j),z=p.getZ(j)-.034,y=p.getY(j);
   // Small shear on thickness faces keeps the tangent frame well defined.
   uv.setXY(j,.5+x/1.28+.058*z,1-(y+.04)/2.48+.04*z);
   const f=z<-.002?.66:1;
   color.setXYZ(j,f,f,f);
 }
}
function iron(g){
 const {normal:n,color:c,position:p}=g.attributes;
 for(let i=0;i<c.count;i++){
   const brass=c.getX(i)>.2;
   const y=p.getY(i);
   const edge=brass?0:Math.abs(Math.abs(y-.965)-.505);
   const f=.83+.48*n.getY(i)+.21*n.getZ(i)+.12*n.getX(i)+(edge>.03?.29:0);
   const rgb=brass?[.87,.46,.13]:[.055,.049,.056];
   c.setXYZ(i,...rgb.map(v=>f*v));
 }
}
export function joinery(root,detail){
 const add=[];
 root.traverse(o=>{
   if(!o.isMesh)return;
   const name=o.parent.name,g=o.geometry,dormer=name==='Dormer_Glass';
   if(/_Door$|^door$/.test(name)){
     if(o.material==='wood'){door(g);o.material='door'}
     if(o.material==='solid')iron(g);
     return;
   }
   const light=/_Light_\d+$|^light$|^window$|gable$/i.test(name);
   const bay=/^(South|North)_Bay_[12]$|^(West|East)_Bay_1$/.test(name);
   if(!(dormer||light||bay))return;
   if(o.material==='wood'){
     const {position:p,color:c,normal:n}=g.attributes;
     for(let i=0;i<p.count;i++){
       const x=Math.abs(p.getX(i)),z=p.getZ(i);
       if(x>.8||z<.08)continue;
       const f=1.18+.13*n.getY(i)+.12*n.getZ(i);
       c.setXYZ(i,c.getX(i)*f,c.getY(i)*f*.95,c.getZ(i)*f*.91);
     }
   }else if(o.material==='infill'){
     glazing(g,dormer);o.material='glass';
   }else if(detail&&o.material===(dormer?'plain':'solid')){
     // The detailed model uses a 24-vertex pane box or two dormer quads.
     const pane=i=>dormer?(i<4||i>=340&&i<344):i<24;
     const panel=subset(g,pane);
     glazing(panel,dormer);
     o.geometry=subset(g,i=>!pane(i));
     add.push([o.parent,new T.Mesh(panel,'glass')]);
   }
 });
 for(const [parent,pane] of add)parent.add(pane);
}
