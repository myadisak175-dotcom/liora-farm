// A perimeter in grid units. Travel right along each facade looking at it
// from outside. Offset each convex AND re-entrant corner for the stone floor.
import {W} from './kit-mesh.js?v=1';
import {pitch,plate,plans} from './kit-roofs.js?v=5';
export const houses={merchant:'บ้านพ่อค้า',town:'บ้านหน้าแคบ',hip:'บ้านปั้นหยา',cottage:'กระท่อม',manor:'คฤหาสน์ตัว L',inn:'โรงเตี๊ยมตัว T'};
import {doors,windows} from './kit-joinery.js?v=1';
import {frameLayout} from './kit-frame.js?v=2';
export function layout(type,style='crossRail',{door,window,paint,stage}={}){
 if(stage==='joists'||stage==='base'||stage==='frame'||stage==='covered'){
   if(stage==='joists')return frameLayout(type,'base').filter(p=>!['oakDeck','halfDeck'].includes(p.id));
   const frame=frameLayout(type,stage);
   if(stage==='covered'){
     const roofIds=type==='merchant'?['roofRun','roofEnd']:[type];
     frame.push(...layout(type,'none').filter(p=>roofIds.includes(p.id)));
   }
   return frame;
 }
 const customDoor=Object.hasOwn(doors,door),customWindow=Object.hasOwn(windows,window);
 const {w,d,wing}=plans[type],a=w/2,b=d/2;
 const merchant=type==='merchant';
 const cottage=type==='cottage',h=cottage?3:6.49;
 const nodes=[],add=(id,x,y,z,turn=0,sx=1,sz=1)=>nodes.push({id,x,y,z,turn,sx,sz});
 const outline=wing===undefined?[[-a,b],[a,b],[a,-b],[-a,-b]]:
   type==='manor'?[[a-2,b],[a,b],[a,-b],[-a,-b],[-a,0],[a-2,0]]:
   [[-1,b],[1,b],[1,0],[a,0],[a,-b],[-a,-b],[-a,0],[-1,0]];
 const count=outline.length;
 const edges=outline.map(([x,z],i)=>{
   const [u,v]=outline[(i+1)%count],n=Math.abs(u-x)+Math.abs(v-z);
   return {x:x*W,z:z*W,n,dx:(u-x)/n,dz:(v-z)/n};
 });
 for(const [i,{x,z,n,dx,dz}] of edges.entries()){
   const turn=dx===1?0:dz===-1?1:dx===-1?2:3;
   const wall=(id,u,y,v=0,delta=0,sx=1,sz=1)=>add(id,x+dx*u-dz*v,y,z+dz*u+dx*v,(turn+delta+4)%4,sx,sz);
   const before=edges[(i+count-1)%count],after=edges[(i+1)%count];
   const start=dx*before.dz-dz*before.dx,end=after.dx*dz-after.dz*dx;
   const inset=cottage?0:.32,l=start*inset,r=n*W-end*inset;
   const bays=Math.max(2,Math.round((r-l)/1.68)),width=(r-l)/bays;
   const front=i===0,market=(type==='inn'&&i===6)||(type==='hip'&&i===0);
   for(let j=0;j<bays;j++){
     const u=l+width*(j+.5),scale=width/1.68;
     const stone=(name,y)=>wall(name,u,y,-inset,0,scale);
     if(front&&j===Math.floor((bays-1)/2)){
       if(customDoor){
         wall(door,u,0,.044-inset,0,scale);Object.assign(nodes.at(-1),{backing:true,paint});
       }else{stone('door',0);stone('doorTop',2.62)}
       if(cottage)wall('lean',u,2.91,.087);
       if(!cottage)wall('sign',u+width/2+.018,2.68,.01);
       if(merchant){
         wall('porch',u,0,-inset+.039);
         wall('lantern',u-width/2-.036,2.45,-inset+.041);
       }
     }else if(merchant&&front&&(j===0||j===bays-1)){
       wall('storefront',u,0,-inset,0,width/W);
       wall('awning',u,2.51,-inset+.097,0,width/W);
       for(const side of [-1,1])wall('knee',u+side*width*.331,2.052,-inset+.101,0,1,.99);
     }else if(market&&j===bays-2){
       wall('shop',u,0,-inset,0,width/W);wall('awning',u,2.539,-inset+.11,0,width/W);
     }else{
       stone(j%2?'baseB':'base',0);stone(j%2?'stoneB':'stone',.42);
       if((j%2===0||front)&&!(j===0&&start<0)&&!(j===bays-1&&end<0)){
         if(customWindow){
           const full={display:2.14,boxBay:1.7,twinLight:1.58}[window]||1.31;
           const sill=window==='lancet'?.588:window==='porthole'?1.023:.871;
           wall(window,u,sill,.051-inset,0,Math.min(1,(width-.15)/full));
           nodes.at(-1).paint=paint;
         }else wall('light',u,0,-inset);
       }
     }
   }
   if(end>0)wall('corner',r,0,-inset);
   // Gable infills sit on the ends of the main hall and projecting wing.
   if(merchant&&turn%2===1)wall('highEnd',W,h);
   if(cottage&&turn%2===1)wall('lowEnd',W,h);
   if((type==='town'&&turn%2===0)||(type==='manor'&&[0,3].includes(i))||(type==='inn'&&[0,3,5].includes(i)))wall('highEnd',W,h);
   wall('plate',n*W/2,h,0,0,n);if(cottage)continue;
   const terrace=front&&style!=='none';
   const length=type==='hip'||merchant?2:n,first=(n-length)/2;
   for(let j=0;j<n;j++){
     const u=(j+.5)*W,on=terrace&&j>=first&&j<first+length;
     wall('overhang',u,3.15);
     const feature=!on&&turn===0&&type!=='town'&&start>0;
     const panel=merchant&&front&&!on?'window':on&&j===first?'french':on?'pair':feature&&j===0?'bay':(j+i)%3===1?'cross':'window';
     wall(panel,u,3.15);
     if(panel==='window'&&j%2===0)wall('shutters',u,3.15);
     if(panel==='window'&&turn!==2)wall(merchant?'flowers':'planter',u,3.825,.067);
     if(on){
       wall('deck',u,3.15);wall(style,u,3.15,1.196);
       for(const s of [-1,1])wall('bracket',u+s*.84,3.055);
       if(j===first)wall('endRail',u-W/2+.039,3.15,.618,-1);
       if(j===first+length-1)wall('endRail',u+W/2-.039,3.15,.618,1);
     }
   }
   if(terrace&&type==='inn')for(const u of [.22,n*W-.22])wall('pillar',u,0,1.03);
   wall('post',n*W,3.15);
 }
 if(merchant){
   for(let j=0;j<w;j++)add('roofRun',(j-(w-1)/2)*W,h,0);
   add('roofEnd',a*W,h,0);add('roofEnd',-a*W,h,0,2);
   add('dormer',.34,h+plate+.106*pitch,W-.106);
 }else add(type,0,h,0);
 if(!cottage){
   const z0=wing===undefined?0:-W,run=type==='hip'?1.5*W:W;
   if(type==='town')add('chimney',-.92,h+plate+(run-.92)*pitch,-1.91,3);
   else add(type==='manor'?'tallStack':'chimney',type==='hip'?-1.435:-2.86,h+plate+(run-.89)*pitch,z0+.89);
   if(type==='hip')add('dormer',.46,h+plate+1.01*pitch,run-1.01);
 }
 return nodes;
}

// Bridge recipes use local floor coordinates when exported on their own.
// In context, edit only the facing bay of each independent townhouse.
export function linkLayout(id,only=false){
 const pair=[],H=3.15,front=id==='balcony',ground=id==='stream';
 const origin=ground?1.5*W+.56+W:front?1.5*W+.63:W;
 if(!only)for(const s of [-1,1]){
   const inner=s<0?1:3;
   const style=front||ground||s<0?'crossRail':'none';
   for(const p of layout('town',style,s<0?{}:{door:'cafeDoor',paint:'sage'})){
     if(p.turn===inner){
       if(front&&p.id==='endRail')continue;
       if(!ground&&!front&&Math.abs(p.z-W)<.08){
         if(['shutters','planter','light'].includes(p.id))continue;
         if(['cross','window'].includes(p.id))p.id='passage';
       }
     }
     pair.push({...p,x:p.x+s*2*W});
   }
 }
 const add=(id,x=0,y=0,z=0,turn=0,sx=1)=>pair.push({id,x,y:y+(only||ground?0:H),z:z+(only?0:origin),turn,sx,sz:1});
 const sides=[-1,1];
 if(ground){
   add('brook',0,0,0,1);
   add('cityArch',0,0,-W-.393);
   for(const s of sides)add('lampPost',s*.82,.792,W-.143);
 }else if(id==='skyway'){
   add('oakSpan');
   add('flowers',0,.437,.859,0,.94);
 }else if(id==='archway'||id==='arcades'){
   const high=id==='archway';
   if(high)add('viaduct');
   for(const s of sides){
     if(!high)add('arcade',s*W/2,-H);
     for(const t of sides)add(high?'parapet':'verandaRail',s*W/2,0,t*(high?.76:.58));
     if(high&&s===1)add('lampPost',0,1.043,.76);
   }
 }else if(id==='loggia'||front){
   add('galleryBrace');
   for(const s of sides){
     add('plankBay',s*W/2);
     if(front)pair.at(-1).sz=1.26/1.8;
     else add('galleryRoof',s*W/2);
     for(const t of sides)add('verandaRail',s*W/2,0,t*(front?.56:.78));
   }
   if(!front)for(const x of [-W+.083,0,W-.083])add('galleryBent',x);
   for(const s of sides)add('flowers',s*W/2,.376,front?.616:.836,0,.915);
 }else throw Error(id);
 return pair;
}
