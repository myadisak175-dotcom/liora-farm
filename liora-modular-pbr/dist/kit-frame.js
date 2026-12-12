// Independent timber frame pieces on the same grid as the six house roofs.
// Dimensions in metres. Post pivots sit on their base, beam pivots at midspan.
import {builder,V,W} from './kit-mesh.js?v=1';
import {pitch,plate,plans} from './kit-roofs.js?v=5';
import {sample} from '../src/ashlar-layout.mjs';

export const frameParts={
 stonePier:'ตอม่อหิน',oakPost:'เสาชั้นล่าง',loftPost:'เสาชั้นบน',hutPost:'เสาบ้านชั้นเดียว',
 girder:'คานเต็มช่อง',halfGirder:'คานครึ่งช่อง',tieBeam:'ขื่อสองช่อง',joists:'ชุดตงพื้น',
 oakDeck:'พื้นไม้เต็มช่อง',halfDeck:'พื้นไม้ครึ่งช่อง',archBrace:'ค้ำหัวเสาโค้ง',xBrace:'ค้ำผนังไขว้',
 highTruss:'โครงจั่วสูง',lowTruss:'โครงจั่วเตี้ย',hipTruss:'โครงปั้นหยาช่วงกลาง',hipRafter:'จันทันมุมปั้นหยา'
};

const widths={girder:W,halfGirder:W/2,tieBeam:2*W};
const postHeight={oakPost:2.40,loftPost:3.10,hutPost:2.34};
const iron=[1,0x423739,'solid'],brass=[1,0xc29357,'solid'],sides=[-1,1];
export function framePiece(id){
 const {face,box,post,beam,finish}=builder();
 // A cut limestone plinth with chamfered corners and a projecting cap.
 function block(y,h,base,top,cut,tone,island){
   const row=(a,y)=>[[a,-a+cut],[a,a-cut],[a-cut,a],[-a+cut,a],[-a,a-cut],[-a,-a+cut],[-a+cut,-a],[a-cut,-a]].map(([x,z])=>V(x,y,z));
   const a=row(base/2,y),b=row(top/2,y+h);
   for(let i=0;i<8;i++){
     const j=(i+1)%8;
     const map=[[0,1],[0,0],[1,0],[1,1]].map(([u,v])=>sample(island+i%4,u,v));
     face([a[i],b[i],b[j],a[j]],'ashlar',tone*(i%2?1.15:1),map);
   }
   for(const r of [a,b.reverse()])face(r,'ashlar',tone,r.map(p=>sample(island,.5+p.x/base*.9,.5+p.z/base*.9)));
 }
 function peg(x,y,z,w=.038){
   box(x,y,z,w,w,.022,...brass);
 }
 if(id==='stonePier'){
   block(0,.086,.56,.529,.055,.84,6);
   block(.086,.212,.455,.407,.04,1.04,10);
   block(.298,.078,.463,.463,.042,1.16,14);
   block(.376,.036,.463,.374,.042,1.19,8);
 }else if(Object.hasOwn(postHeight,id)){
   const h=postHeight[id],size=id==='loftPost' ? .197 : .234;
   post(0,0,h,0,size,size,.92);
   box(0,.064,0,size+.05,.144,size+.05,.82);
   box(0,.143,0,size+.066,.044,size+.066,...iron);
   box(0,h-.047,0,size+.105,.094,size+.105,1.12);
   box(0,h-.122,0,size+.045,.056,size+.045,.78);
   for(const s of sides)peg(0,.143,s*(size/2+.035),.029);
 }else if(Object.hasOwn(widths,id)){
   const w=widths[id];
   box(0,0,0,w,.24,.214,.94);
   // Short end plates stay clear of posts on the regular grid.
   for(const s of sides){
     const x=s*(w/2-.178);
     box(x,0,0,.046,.248,.224,...iron);
     for(const side of sides)peg(x,.001,side*.113,.029);
   }
 }else if(id==='joists'){
   for(let j=-2;j<=2;j++){
     const x=W*j/6;
     beam(V(x,-.083,-W/2+.106),V(x,-.083,W/2-.106),.098,.166,.77+.05*Math.cos(j));
   }
   box(0,-.071,0,W-.21,.146,.096,.86);
 }else if(id==='oakDeck'||id==='halfDeck'){
   const width=id==='oakDeck'?W:W/2;
   // A dark continuous backing keeps the narrow plank joints opaque.
   box(0,-.069,0,width,.042,W,.48);
   for(let i=0;i<10;i++){
     const z=W*((i+.5)/10-.5);
     box(0,-.025,z,width,.05,W/10-.005,1.01+.175*Math.sin(1.74*i));
   }
 }else if(id==='archBrace'){
   // Curved knee cut from one timber. Local origin at the post centre
   // underneath the beam, pointing towards +X.
   const a=[[.09,-.81],[.19,-.81],[.23,-.63],[.316,-.473],[.448,-.334],[.61,-.229],[.806,-.16],[.806,0]];
   const pin=V(.09,0,0),p=(v,s)=>V(v[0],v[1],s*.072);
   for(let i=0;i<a.length-1;i++){
     for(const s of sides){
       const tri=[pin.clone().setZ(s*.072),p(a[i],s),p(a[i+1],s)];
       face(s>0?tri:tri.reverse(),'wood',1.08,tri.map(q=>[.16+(q.x+q.y)*.16,.49+(q.x-q.y)*.37]));
     }
   }
   const edge=[...a,[pin.x,pin.y]];
   for(let i=0;i<edge.length;i++){
     const u=edge[i],v=edge[(i+1)%edge.length];
     face([p(u,-1),p(v,-1),p(v,1),p(u,1)],'wood',.81);
   }
   for(const s of sides)for(const [x,y] of [[.159,-.665],[.653,-.085]])peg(x,y,s*.076);
 }else if(id==='xBrace'){
   for(const s of sides)
     beam(V(-s*(W/2-.105),.036,s*.046),V(s*(W/2-.105),3.063,s*.046),.119,.092,.96);
   for(const s of sides){
     box(0,1.55,s*.104,.127,.145,.029,...iron);
     peg(0,1.55,s*.12,.041);
   }
 }else if(id==='hipRafter'){
   const height=W*pitch;
   beam(V(0,0,0),V(W,-height,W),.157,.18,.96);
 }else if(id==='highTruss'||id==='lowTruss'||id==='hipTruss'){
   const run=id==='hipTruss'?W*1.5:W,slope=id==='lowTruss' ? .72 : pitch;
   const top=plate+run*slope-.243;
   // The tie sits on the wall plate. Leave space for the roof sheathing.
   box(0,-.008,0,2*run+.18,.178,.186,.84);
   post(0,.074,top,0,.146,.149,1.12);
   for(const s of sides){
     beam(V(s*run,-.053,0),V(0,top,0),.142,.169,.97);
     beam(V(s*.054,.128,.002),V(s*run*.497,top*.478,.002),.106,.124,1.18);
     post(s*run*.51,.073,top*.48-.032,0,.092,.11,.85);
     box(s*(run-.21),-.008,0,.054,.19,.195,...iron);
   }
   for(const s of sides){
     box(0,top-.16,.098*s,.187,.187,.033,...iron);
     peg(0,top-.16,.118*s,.05);
   }
 }else throw Error('Unknown frame part '+id);
 return finish();
}

// One entry per occupied floor cell. The L and T courtyards stay empty.
export function frameLayout(type,stage='frame'){
 const {w,d,wing}=plans[type],hut=type==='cottage',height=hut?3:6.49;
 const list=[],corners=new Map(),edges=new Map();
 const add=(id,x,y,z,turn=0,sx=1,sz=1)=>list.push({id,x,y,z,turn,sx,sz});
 const floors=hut?[.42]:[.42,3.15];
 for(let i=0;i<w;i++)for(let j=0;j<d;j++){
   const u=i-w/2,v=j-d/2;
   if(wing!==undefined&&v>=0&&(type==='manor'?i<w-2:Math.abs(u+.5)>1))continue;
   for(const y of floors){
     if(stage==='base'&&y>.42)continue;
     const x=(u+.5)*W,z=(v+.5)*W;
     add('joists',x,y-.09,z);
     if(i===0&&j===0){
       for(const s of sides)add('halfDeck',x+s*W/4,y,z);
     }else add('oakDeck',x,y,z);
   }
   for(const s of [0,1]){
     for(const t of [0,1])corners.set([u+s,v+t].join(),[(u+s)*W,(v+t)*W]);
     for(const [a,b,turn] of [[u+.5,v+s,0],[u+s,v+.5,1]]){
       const key=[a,b].join();
       if(edges.has(key))edges.get(key).outer=false;
       else edges.set(key,{x:a*W,z:b*W,turn,outer:true});
     }
   }
 }
 for(const [x,z] of corners.values()){
   add('stonePier',x,0,z);
   if(stage==='base')continue;
   add(hut?'hutPost':'oakPost',x,.42,z);
   if(!hut)add('loftPost',x,3.15,z);
 }
 for(const {x,z,turn,outer} of edges.values()){
   // Cross beams butt into the sides of the continuous longitudinal runs.
   const length=turn?1-.214/W:1;
   add('girder',x,.21,z,turn,length);
   if(stage==='base')continue;
   if(!hut)add('girder',x,2.94,z,turn,length);
   if(outer||!turn&&!hut)add('girder',x,height-.12,z,turn,length);
   if(!outer)continue;
   const cross=!hut&&z<0&&(turn===1||Math.abs(x)>W*.75);
   if(cross)add('xBrace',x,3.15,z,turn);
   for(const y of hut?[2.76]:cross?[2.82]:[2.82,6.25]){
     for(const s of sides)add('archBrace',x-(turn?0:s*W/2),y,z+(turn?s*W/2:0),turn+(s===1?0:2));
   }
 }
 if(stage==='base')return list;
 // Place the king-post trusses directly under the original roof planes.
 const truss=(x,z,turn,kind='highTruss')=>add(kind,x*W,height,z*W,turn);
 const ridge=(a,b,z,turn,run=1)=>{
   const h=height+plate+run*W*(hut ? .72 : pitch)-.34;
   for(let i=a;i<b;i++){
     const n=Math.min(1,b-i),c=i+n/2;
     add(n===1?'girder':'halfGirder',(turn?z:c)*W,h,(turn?c:z)*W,turn,1,.68);
   }
 };
 if(type==='hip'){
   for(const s of sides){
     truss(s*.5,0,1,'hipTruss');
     for(const t of sides){
       const dir=s===1?(t===1?0:1):(t===1?3:2);
       add('hipRafter',s*W/2,height+plate+1.5*W*pitch-.243,0,dir,1.5,1.5);
       list.at(-1).sy=1.5;
     }
   }
   ridge(-.5,0,0,0,1.5);ridge(0,.5,0,0,1.5);
 }else if(wing!==undefined){
   const left=-w/2,right=w/2,k=wing/W;
   for(let i=left;i<=right;i++)if(i<k||type==='inn'&&i>k)truss(i,-1,1);
   for(let j=0;j<=2;j++)truss(k,j,0);
   ridge(left,type==='manor'?k:right,-1,0);
   ridge(-1,2,k,1);
   if(type==='manor')add('hipRafter',wing,height+plate+W*pitch-.243,-W,1);
   // A short king post and a tie support the intersection of the two axes.
   add('tieBeam',wing,height,-W,1);
   list.at(-1).sy=.7;
   for(const dir of type==='manor'?[3]:[0,3]){
     add('hipRafter',wing,height+plate+W*pitch-.243,-W,dir);
   }
   add('loftPost',wing,height,-W);list.at(-1).sy=(plate+W*pitch-.32)/postHeight.loftPost;
 }else{
   const turn=type==='town'?0:1,n=turn?w:d;
   for(let i=0;i<=n;i++)truss(turn?i-n/2:0,turn?0:i-n/2,turn,hut?'lowTruss':'highTruss');
   ridge(-n/2,n/2,0,1-turn);
 }
 return list;
}
