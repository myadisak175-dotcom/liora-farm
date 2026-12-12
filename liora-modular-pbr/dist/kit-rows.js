// Street coordinates in metres, +Z towards the road. Choose the whole
// row with recipe() first, then pass adjacent specs to house().
import {W} from './kit-mesh.js?v=1';
import {pitch,plate} from './kit-roofs.js?v=6';
import {doors,windows,finishes} from './kit-joinery.js?v=1';

const H=3.15,T=3.34;
export function recipe(rng,{L,D,prev,ends=['shown','shown'],shop=false,tall=0}){
 const pick=(options,except)=>{
   const keys=Object.keys(options).filter(k=>k!==except);
   return keys[Math.floor(rng()*keys.length)];
 };
 const narrow=L<6.8,u=rng();
 const floors=Math.min(3,Math.max(1+Math.ceil((tall-H)/T),u<.12?1:u<(narrow?.54:.87)?2:3));
 let gable=rng()<(narrow?.68:.28);
 if(prev?.floors===floors&&prev.gable===gable)gable=!gable;
 const eave=Math.max(tall,H+(floors-1)*T);
 return {L,D,ends,shop,floors,gable,eave,front:floors>1?.32:0,
   door:pick(doors,prev?.door),window:pick(windows,prev?.window),paint:pick(finishes,prev?.paint),
   rail:floors>1&&rng()<.32?(rng()<.5?'rail':'crossRail'):null,
   dormer:!gable&&rng()<.48,chimney:rng()<.51,flowers:floors>1&&rng()<.29};
}
export function room(L,D,prev){
 return {L,D,ends:['party','party'],bridge:true,floors:2,eave:H+T,front:-.06,gable:false,
   window:prev?.window==='casement'?'twinLight':'casement',paint:prev?.paint==='sage'?'oak':'sage'};
}
// At 4.98–5.08 m neither four nor five half-bays quite fit. Use
// a pair of edge stiles for the remainder after the 10% stretch.
export function bays(length){
 const halves=Math.max(1,Math.round(length*2/W)),unit=Math.min(W*.55,length/halves);
 const margin=(length-halves*unit)/2;
 const widths=Array(Math.floor(halves/2)).fill(2*unit);
 if(halves%2)widths.push(unit);
 if(margin>1e-6){widths.unshift(margin);widths.push(margin)}
 return widths;
}
const mid=s=>(s.front-s.D)/2;
const top=(s,z)=>s.eave+plate+(s.gable?0:pitch*Math.min(s.front-z,s.D+z));
// Split both eave profiles at ridges, wall ends and slope crossings.
// Each house owns only the visible positive difference on its boundary.
function joint(s,n,side,add){
 const x=side?s.L:0,dir=side?-1:1;
 const cuts=[-s.D,s.front,mid(s),0,-n.D,n.front,mid(n)].filter(z=>z>=-s.D&&z<=s.front).sort((a,b)=>a-b);
 const strip=(a,b,low,high,kind)=>{
   const da=high(a)-low(a),db=high(b)-low(b);
   if(Math.max(da,db)<1e-6)return;
   const cross=a+(b-a)*da/(da-db);
   if(da<0)a=cross;
   if(db<0)b=cross;
   if(b-a<1e-6)return;
   add('plaster',x,0,0,{strip:{a,b,la:low(a),lb:low(b),ha:high(a),hb:high(b),dir,kind}});
 };
 for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],z=(a+b)/2;
   if(b-a<1e-6)continue;
   const joined=z>=-n.D&&z<=n.front;
   const base=s.bridge||z>0?H:0;
   if(joined&&n.bridge&&base===0)strip(a,b,()=>0,()=>H,'stone');
   const low=joined?t=>top(n,t):()=>base;
   if(!joined&&base===0)strip(a,b,low,()=>H,'stone');
   strip(a,b,joined?low:()=>Math.max(H,base),t=>top(s,t),'lime');
   if(!joined)continue;
   // One folded channel along the shared valley, even at stepped eaves.
   // Else the lower slope owns the apron tucked up against the wall.
   if(s.gable&&n.gable){
     if(side)add('valley',x,0,0,{fold:{a,b,ya:top(s,a),yb:top(s,b),dir,gutter:true}});
   }else{
     const da=top(n,a)-top(s,a),db=top(n,b)-top(s,b);
     if(Math.max(da,db)<1e-6)continue;
     const cut=a+(b-a)*da/(da-db),u=da<0?cut:a,v=db<0?cut:b;
     if(v-u>1e-6)add('stepJoin',x,0,0,{fold:{a:u,b:v,ya:top(s,u),yb:top(s,v),dir,gutter:s.gable}});
   }
 }
}
export function house(s,{left=null,right=null}={}){
 const {L,D,front,eave,gable,bridge}=s,parts=[];
 let zone='front';
 const add=(id,x,y,z,extra={})=>parts.push({id,x,y,z,turn:0,sx:1,sy:1,sz:1,zone,...extra});
 const ends=[left,right].map((n,i)=>s.ends[i]==='party'?n:null);
 const shown=s.ends.map(k=>k==='shown');
 const span=gable?L:D+front,rise=plate+pitch*span/2;
 function facade(turn,len,plain){
   const first=parts.length;
   const widths=bays(len),full=widths.findIndex(w=>w>1.9);
   const door=full+Math.max(0,Math.floor((widths.filter(w=>w>1.9).length-1)/2));
   let start=0;
   for(const [i,w] of widths.entries()){
     const u=start+w/2;start+=w;
     const half=w<1.9,stile=w<.2;
     const wall=(id,y,offset=0,extra={},dx=0)=>{
       const v=u+dx;
       const stoneSide=turn%2&&y===0;
       const along=stoneSide?v*D/(D+front):v;
       add(id,[v,L,L-v,0][turn],y,[offset,stoneSide?-along:front-v,-D-offset,along-D][turn],{turn,sx:w/W*(stoneSide?D/(D+front):1),...extra});
     };
     if(!bridge){
       const entry=turn%2===0&&i===door;
       const shop=!plain&&s.shop&&i===full+(door===full?1:0);
       const glass=!half&&(plain?i===full+(door===full?1:0):true);
       const opening=entry?(plain?'back':s.door):shop?'display':glass?(plain?'small':s.window):'';
       wall('stone',0,0,{bay:'stone',opening,paint:plain?'oak':s.paint,sy:s.floors===1?eave/H:1});
       if(shop)wall('awning',2.54,.11,{sx:w/W*.95});
       if(entry&&s.shop&&!plain)wall('sign',2.67,.11,{sx:1},w*.39);
     }
     for(let j=1;j<s.floors;j++){
       const y=H+(j-1)*T,v=turn===0?front:0,sy=j===s.floors-1?(eave-y)/T:1;
       const balcony=!plain&&s.rail&&i===door&&j===1;
       const opening=half?'':plain?(i===full?'small':''):balcony?'french':s.window;
       wall(half?'half':'plaster',y,v,{bay:stile?'stile':half?'half':'timber',opening,paint:plain?'oak':s.paint,sy});
       if(!plain&&!bridge&&j===1)wall('overhang',y,v);
       if(balcony){
         wall('deck',y,v);wall(s.rail,y,v+1.196,{sx:w/W*.97});
         for(const k of [-1,1])wall('endRail',y,v+.618,{turn:k<0?3:1,sx:1},k*(w/2-.099));
       }else if(!plain&&s.flowers&&j===1&&i===full&&s.window!=='boxBay')wall('flowers',y+.64,v+.13,{sx:.92});
     }
   }
   // At distance one continuous jetty edge and one uninterrupted
   // stretch of blank masonry need only one quad each. Fold the extra
   // edge stiles (under 6 cm) into their adjacent bay's baked posts.
   const section=parts.slice(first);
   function combine(group){
     if(group.length<2)return;
     const target=group.find(p=>p.sx>.1)||group[0];
     const width=group.reduce((n,p)=>n+p.sx,0);
     const shift=(width-group[0].sx)/2;
     target.run={sx:width,offset:shift-(target===group[0]?0:(group[0].sx+target.sx)/2)};
     for(const p of group)if(p!==target)p.run=false;
   }
   combine(section.filter(p=>p.id==='overhang'));
   for(const floor of [0,H,H+T]){
     const line=section.filter(p=>p.bay&&p.y===floor);
     if(line.length>2&&line[0].sx<.1){
       combine(line.slice(0,2));combine(line.slice(-2));
     }else if(floor===0){
       let blank=[];
       for(const p of line){
         if(!p.opening)blank.push(p);
         else{combine(blank);blank=[]}
       }
       combine(blank);
     }
   }
 }
 if(bridge){
   for(const z of [front-.30,-D+.30])add(L>3?'cityArch':'arcade',L/2,0,z,{span:L});
   add('oakDeck',0,H,0,{ceiling:{L,D,front}});
 }
 facade(0,L,false);zone='back';facade(2,L,true);
 for(const side of [0,1]){
   zone=side?'right':'left';
   if(shown[side])facade(side?1:3,D+front,true);
   else if(ends[side])joint(s,ends[side],side,add);
 }
 zone='roof';
 for(const k of [0,1])if(gable||shown[k]){
   const yScale=rise/(plate+pitch*W);
   add('highEnd',gable?L/2:k*L,eave,gable?(k?-D:front):mid(s),
     {turn:gable?k*2:k?1:3,sx:span/(2*W),sy:yScale,trimGable:true});
 }
 const same=n=>n&&!n.gable&&n.eave===eave&&n.D===D&&n.front===front;
 const roof={lo:gable?-D-.43:shown[0]?-.34:0,hi:gable?front+.43:L+(shown[1]?.34:0),rise,
   runs:gable?[-L/2-(shown[1]?.34:0),L/2+(shown[0]?.34:0)]:[-span/2-.47,span/2+.47],
   verges:gable?[true,true]:shown,flush:gable?[!shown[1],!shown[0]]:[false,false],
   joinL:!gable&&same(ends[0]),joinR:!gable&&same(ends[1])};
 add('roofRun',gable?L/2:0,eave,gable?0:mid(s),{rowRoof:roof,turn:gable?3:0});
 if(s.dormer)add('dormer',L*.53,eave+plate+.19*pitch,front-.19);
 if(s.chimney)add('chimney',gable?L/2-.86:L*.24,eave+rise-.86*pitch,gable?mid(s)-.91:mid(s)-.86,{turn:gable?3:2});
 // Mark the local cross sections to omit on buried ends of closed
 // stock pieces. The exposed strips and flashing above are independent.
 for(const p of parts)if(!p.strip&&!p.fold){
   const cuts=[];
   if(!shown[0])cuts.push(0);
   if(!shown[1])cuts.push(L);
   const odd=p.turn%2,sign=[1,1,-1,-1][p.turn];
   p.omit={axis:odd?'z':'x',cuts:cuts.map(x=>(x-p.x)*sign/(odd?p.sz:p.sx))};
 }
 return {parts,eave,ridge:eave+rise,front};
}
// Both rows face the 6.5 m street. The arch is part of the first row's
// neighbour chain; the open alley breaks the second chain.
export function street(seed=7){
 let state=Number(seed)>>>0;
 const rng=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const parts=[],rows=[];
 for(const flip of [false,true]){
   const specs=[],gap=flip?3:4;
   for(let i=0;i<(flip?8:9);i++){
     const prev=specs.at(-1);
     if(i===gap){specs.push(flip?null:room(2.4,5.4,prev));continue}
     const ends=[!i||flip&&i===gap+1?'shown':'party',i===(flip?7:8)||flip&&i===gap-1?'shown':'party'];
     specs.push(recipe(rng,{L:4.5+3.45*rng(),D:5.6+2.5*rng(),prev,ends,shop:i%3===1,tall:!flip&&Math.abs(i-gap)===1?6.49:0}));
   }
   let x=-specs.reduce((l,s)=>l+(s?.L??2.4),0)/2;
   for(const [i,s] of specs.entries()){
     if(s)for(const p of house(s,{left:specs[i-1],right:specs[i+1]}).parts){
       const sign=flip?-1:1;
       parts.push({...p,x:sign*(p.x+x),z:sign*(p.z-3.25),turn:(p.turn+(flip?2:0))%4});
     }
     x+=s?.L??2.4;
   }
   rows.push(specs);
 }
 return {parts,rows};
}
