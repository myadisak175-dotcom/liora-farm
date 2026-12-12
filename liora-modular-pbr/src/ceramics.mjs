// Assign each surface its own UVs. Keep the original member pivots and indices.
import * as T from '../dist/lib/three.mjs';
function colour(a,i,r,g,b){
 a.setXYZ(i,a.getX(i)*r,a.getY(i)*g,a.getZ(i)*b);
}
export function decorate(root,detail){
 const extra=[];
 root.traverse(o=>{
   if(!o.isMesh)return;
   const label=o.parent.name,g=o.geometry,{position:p,uv,color:c}=g.attributes;
   const dormer=label==='Dormer_Tiles',panel=/_Panel_\d+$/.test(label);
   if(dormer&&detail&&o.material==='roof'){
     // The detailed dormer packs the half-round cap after 62 curved tiles.
     const cut=62*54;
     const only=(first,last)=>{
       const geom=new T.BufferGeometry();
       for(const [k,a] of Object.entries(g.attributes))geom.setAttribute(k,new T.BufferAttribute(a.array.slice(first*a.itemSize,last*a.itemSize),a.itemSize));
       geom.setIndex([...g.index.array].filter(i=>i>=first&&i<last).map(i=>i-first));return geom;
     };
     const cap=new T.Mesh(only(cut,p.count),'roof');
     cap.name='Dormer_Ridge';extra.push([o.parent,cap]);o.geometry=only(0,cut);
   }
   if((panel||dormer)&&o.material===(detail?'roof':'infill')){
     o.material='tile';
     const {position:P,uv:U,color:C}=o.geometry.attributes;
     for(let i=0;i<P.count;i++){
       if(detail){
         const block=Math.floor(i/54),u=(i%9)/8,row=Math.floor(i%54/9);
         const v=[.999,.987,.962,.912,.265,.012][row];
         const column=(block*13+Number(label.at(-1)||0))||block*13;
         const tx=(column%10+.03+u*.94)/10,ty=((block*5+Math.floor(block/9))%7+v)/7;
         U.setXY(i,tx,ty);
         const shade=.78+C.getY(i)*.22;
         C.setXYZ(i,shade,shade,shade);
       }else if(panel){
         const t=(P.getX(i)+o.parent.position.x+5.04)/3.36;
         U.setXY(i,t,-(P.getY(i)-.058)/4.38*2);
         const shade=.91+.06*Math.sin(t*5.1+P.getY(i)*.75);
         C.setXYZ(i,shade,shade,shade);
       }else{
         U.setXY(i,(3.49-P.getZ(i))/3.36,(Math.abs(P.getX(i)-.84)/1.61-1)*(5/7));
         C.setXYZ(i,.86,.86,.88);
       }
     }
     return;
   }
   if(label==='Kiln_Brick'){
     o.material='brick';
     if(!detail){
       for(let i=0;i<p.count;i++){
         const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
         const face=Math.floor(i/4);
         const u=face<2?x:face===2?-x:face===3?-z:face===4?x:z;
         uv.setXY(i,(u+.585)/1.17,face<2?z+.5:(1.558-y)/1.16);
         const s=y>1?.80:.98;c.setXYZ(i,s,s,s);
       }
     }else{
       // Each original brick already has a modelled bevel; map one painted brick per block.
       for(let start=0;start<p.count;start+=132){
         const box=new T.Box3(),v=new T.Vector3();
         for(let i=start;i<start+132;i++)box.expandByPoint(v.fromBufferAttribute(p,i));
         const dim=box.getSize(new T.Vector3()),n=start/132,row=n*5%12;
         for(let i=start;i<start+132;i++){
           const q=v.fromBufferAttribute(p,i).sub(box.min).divide(dim);
           const face=Math.floor((i-start)/12),end=i-start>=96;
           const u=end||face===0||face===4?q.x:face===2||face===6?q.z:(q.x+q.z)*.5;
           const t=end?q.z:1-q.y;
           uv.setXY(i,((n*7%4)+(row%2?0:.52)+.05+u*.89)/4,(row+.09+.81*t)/12);
           const k=(.65+.27*c.getX(i))*(1-.12*q.y);c.setXYZ(i,k,k,k);
         }
       }
     }
     return;
   }
   if(o.material==='metal'){
     // Muted charcoal flashing, restrained oxidised green at the seams.
     o.material='solid';
     for(let i=0;i<p.count;i++){
       const k=.7+.35*Math.sin(11*p.getX(i)+3*p.getZ(i));
       c.setXYZ(i,.088*k,.104*k,.10*k);
     }
   }else if(o.material==='clay'){
     for(let i=0;i<p.count;i++){
       const rim=label.includes('Flue')?Math.min(1,Math.max(0,(p.getY(i)-(label==='Tall_Flue'?2.73:2.58))/.26)):0;
       if(uv.getX(i)<.5){
         const k=c.getX(i)*(1-.81*rim);
         c.setXYZ(i,.46*k,.243*k,.195*k);uv.setX(i,uv.getX(i)+.5);
       }else colour(c,i,.79,.83,.87);
     }
   }
 });
 for(const [parent,obj] of extra)parent.add(obj);
 root.traverse(o=>{
   if(!o.isMesh||o.material!=='roof')return;
   const {uv,color:c}=o.geometry.attributes;
   for(let i=0;i<c.count;i++)if(uv.getY(i)<.67)colour(c,i,.43,.35,.43);
 });
}
