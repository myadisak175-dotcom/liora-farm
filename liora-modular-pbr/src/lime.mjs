import {uv} from './lime-layout.mjs';
// Map plaster only after the timber and dressed-stone islands are removed.
export function limewash(root){
 root.traverse(o=>{
   if(!o.isMesh)return;
   const label=o.parent.name;
   const dormer=label==='Dormer_Oak'&&['solid','plain'].includes(o.material);
   if(!dormer&&o.material!=='trim')return;
   const g=o.geometry,{uv:T,position:P,color:C,normal:N}=g.attributes;
   const bay=label.match(/^(South|East|North|West)_Bay_(\d+)$/);
   const gable=/gable$/i.test(label);
   const window=bay?Number(bay[2])===1||(/North|South/.test(bay[1])&&bay[2]==='2'):label==='window';
   const k=dormer?4:gable?3:window?1:label==='cross'?2:0;
   if(!bay&&!gable&&!dormer&&!['plaster','cross','window'].includes(label))throw Error('Unassigned surface '+label);
   g.computeBoundingBox();
   const {min,max}=g.boundingBox;
   const tint=.97+.026*Math.sin(o.parent.position.x*3.4+o.parent.position.z*2.7);
   for(let i=0;i<P.count;i++){
     const x=P.getX(i),y=P.getY(i),z=P.getZ(i),X=(x-min.x)/(max.x-min.x),Y=(y-min.y)/(max.y-min.y),Z=(z-min.z)/(max.z-min.z);
     const side=Math.abs(N.getX(i))>.8,cap=Math.abs(N.getY(i))>.8;
     // Narrow returns stay within one island; the dormer has a separate pitch.
     const u=side?(dormer?.14+.39*Z:.36+.072*Z):X,v=cap?.31+.05*Z:Y;
     T.setXY(i,...uv(k,u,v));
     const f=tint*(side?.82:cap?.72:1);
     C.setXYZ(i,f,f,f);
   }
   o.material='lime';
 });
}
