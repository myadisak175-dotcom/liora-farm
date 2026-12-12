// Freestanding inserts. Local +Z faces out, centre of threshold or sill at (0,0,0).
import {builder,V} from './kit-mesh.js?v=1';
import {sample} from '../src/ashlar-layout.mjs';
export const doors={
 oakArch:'ไม้โค้งมน',farmDoor:'ไม้สี่เหลี่ยม',twinDoor:'ไม้บานคู่',ironDoor:'ไม้เสริมเหล็ก',
 dutchDoor:'ครึ่งบานบน–ล่าง',cafeDoor:'กระจกกรอบไม้',spireDoor:'โค้งสูง',burrow:'ไม้กลมแฟนตาซี'
};
export const windows={
 fanlight:'โค้งครึ่งวงกลม',casement:'ไม้บานเดี่ยว',twinLight:'บานคู่',lattice:'กระจกข้าวหลามตัด',
 porthole:'วงกลมห้องใต้หลังคา',boxBay:'มุขยื่นทรงเหลี่ยม',lancet:'โค้งสูงโกธิก',display:'กระจกหน้าร้าน'
};
export const trim={
 openSlats:'บานเกล็ดเปิด',closedSlats:'บานเกล็ดปิด',halfSlats:'บานไม้ครึ่งเปิด',archStone:'วงกบหิน',
 archOak:'วงกบไม้',hood:'กันสาดไม้เล็ก',hangingBox:'กระบะดอกไม้แขวน',sill:'ขอบหน้าต่างหิน'
};
export const inserts={...doors,...windows,...trim};
export const finishes={oak:'โอ๊ก',walnut:'วอลนัต',sage:'เขียวเสจ',sea:'ฟ้าทะเล',berry:'แดงอิฐ'};

const sides=[-1,1],pi=Math.PI,iron=[1,0x393033,'solid'],gold=[1,0xe0a850,'solid'];
const point=([x,y],z)=>V(x,y,z);
function disc(x,y,r,n=20){
 return Array.from({length:n},(_,i)=>[x+r*Math.cos(2*pi*i/n),y+r*Math.sin(2*pi*i/n)]);
}
// Counterclockwise outline, starting at the threshold. Pointed heads
// follow two intersecting arcs. The same path cuts frame and leaf.
function outline(r,base,h,rise=0,t=0){
 const w=r+t,top=h+t;
 if(!rise)return [[-w,base],[w,base],[w,top],[-w,top]];
 const pts=[[-w,base],[w,base]],spring=h-rise;
 const a=rise+t,c=(w*w-a*a)/(2*w),radius=w-c;
 const end=Math.acos(-c/radius);
 for(let j=0;j<=6;j++)pts.push([c+radius*Math.cos(j*end/6),spring+radius*Math.sin(j*end/6)]);
 return pts.concat(pts.slice(2,-1).reverse().map(([x,y])=>[-x,y]));
}
function plate(b,pts,z,depth,mat='glass',tone=1,hex=0xffffff){
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 const uv=(a,v)=>(v-Math.min(...a))/(Math.max(...a)-Math.min(...a));
 // Crop the clear plank field between the two baked strap shadows.
 const map=pts.map(([x,y])=>[uv(xs,x),mat==='door'?.755-.325*uv(ys,y):1-uv(ys,y)]);
 const front=pts.map(p=>point(p,z)),back=pts.map(p=>point(p,z-depth));
 b.face(front,mat,tone,map,hex);
 for(let i=0;i<pts.length;i++){
   const j=(i+1)%pts.length;
   b.face([back[i],back[j],front[j],front[i]],mat==='door'?'wood':mat,tone*.64,undefined,hex);
 }
 b.face(back.reverse(),mat,tone*.84,map.reverse(),hex);
}
function rim(b,inner,outer,z,depth,start=0,mat='wood',tone=1,hex=0xffffff){
 for(let i=start;i<inner.length;i++){
   const j=(i+1)%inner.length;
   const pts=[inner[i],outer[i],outer[j],inner[j]];
   const f=pts.map(p=>point(p,z)),g=pts.map(p=>point(p,z-depth));
   const stone=mat==='ashlar',k=stone?tone*(.95+.08*Math.cos(i*4)):tone;
   const uv=stone?[[0,1],[0,0],[1,0],[1,1]].map(([u,v])=>sample(6+i%12,u,v)):undefined;
   b.face(f,mat,k,uv,hex);
   for(const n of [1,3,0,2]){
     const m=(n+1)%4;
     if(n%2===0&&!(start&&(n===0?i===start:j===0)))continue;
     b.face([g[n],g[m],f[m],f[n]],mat,k*.81,uv,hex);
   }
   b.face(g.reverse(),mat,k*.7,uv,hex);
 }
}
function stud(b,x,y,z,r=.024,color=0xe0a850){
 plate(b,disc(x,y,r,8),z,r*.7,'solid',1,color);
}
function handle(b,x,y){
 plate(b,disc(x,y,.09,4),.168,.035,'solid',1,0x392b28);
 stud(b,x,y,.195,.052);stud(b,x,y,.223,.036,0xffce74);
}
function brace(b,x,y,s,len,wide){
 const t=wide?.115:.068;
 b.box(x+s*len/2,y,.146,len,t,.037,...iron);
 b.box(x,y,.147,.056,t+.087,.06,...iron);
 plate(b,disc(x+s*len,y,t*.83,4),.166,.037,'solid',1,iron[1]);
 for(const f of [.19,.84])stud(b,x+s*len*f,y,.174,.016);
}
function pane(b,x,y,w,h,z){
 b.panel(x,y,z,w,h,'glass',1.23);
 for(const s of sides){
   b.post(x+s*w/2,y-h/2-.022,y+h/2+.022,z+.006,.053,.062,.86);
   b.box(x,y+s*h/2,z+.008,w,.051,.067,.93);
 }
}
// Keep leaf geometry local to the hinge even after GLB export.
function movable(root,b,name,x,y,z,sign){
 for(const m of [...b.finish().children]){
   m.position.set(x,y,z);m.geometry.translate(-x,-y,-z);
   m.userData={hinge:name,sign};root.add(m);
 }
}
function entrance(id,backing){
 const b=builder(),round=id==='burrow',tall=id==='spireDoor',twin=id==='twinDoor';
 const arch=['oakArch','archOak','archStone','ironDoor'].includes(id);
 const r=round?.727:twin?.707:tall?.502:.588,h=tall?2.515:twin?2.259:2.193;
 const rise=tall?.855:arch?r:0;
 const shape=t=>round?disc(0,.855,r+t,28):outline(r,.067,h,rise,t);
 const stone=id==='archStone'||id==='ironDoor'||tall;
 const t=stone?.18:.112,mat=stone?'ashlar':'wood';
 if(backing){
   b.face([V(-.84,0,0),V(.84,0,0),V(.84,3,0),V(-.84,3,0)],'stone',.89,[[0,.963],[.5,.963],[.5,.07],[0,.07]]);
   b.box(0,1.5,-.123,1.68,3,.242,.64,0xffffff,'stone');
 }
 rim(b,shape(0),shape(t),.168,.182,round?0:1,mat,stone?1:.86);
 rim(b,shape(.012),shape(.048),.188,.029,round?0:1,'wood',1.47);
 if(!round){
   b.box(0,.034,.091,r*2+.04,.068,.242,.9);
   for(const s of sides){
     const x=s*(r+t/2);
     b.box(x,.12,.087,t+.032,.24,.217,.76);
     b.box(x,.24,.094,t+.043,.048,.233,1.17);
     b.box(x,h-rise-.038,.092,t+.045,.085,.223,1.13);
   }
   if(!rise){
     b.box(0,h+.077,.082,2*r+.315,.147,.226,.97);
     b.box(0,h+.17,.093,2*r+.346,.046,.265,1.16);
   }else if(stone){
     const top=h+t;
     plate(b,[[-.065,h],[.065,h],[.107,top+.042],[-.107,top+.042]],.216,.164,'stone',1.25);
   }
 }else{
   b.box(0,.067,.081,.85,.134,.223,.82);
   b.box(0,.131,.125,.71,.043,.245,1.15);
 }
 const root=b.finish();
 if(id==='archStone'||id==='archOak')return root;
 const dutch=id==='dutchDoor',ironclad=id==='ironDoor';
 for(let i=0;i<(dutch||twin?2:1);i++){
   const leaf=builder(),s=twin&&i?-1:1;
   const l=twin&&i?.005:-r+.005,u=twin&&!i?-.005:r-.005;
   const lo=dutch&&i?1.125:.071,hi=dutch&&!i?1.116:h-.004;
   const w=u-l,x=(l+u)/2;
   const pts=round?shape(-.006):outline(w/2,lo,hi,rise).map(([a,y])=>[x+a,y]);
   plate(leaf,pts,.118,.096,'door',ironclad?.64:round?1.42:1.11);
   if(round){
     rim(leaf,shape(-.087),shape(-.054),.147,.033,0,'wood',.83);
     for(const y of [.565,1.145])brace(leaf,-.591,y,1,.335,false);
     handle(leaf,0,.855);
     rim(leaf,disc(0,.855,.107),disc(0,.855,.131),.17,.063,0,'solid',1,gold[1]);
   }else{
     for(const y of [lo+.12,hi-rise-.122]){
       leaf.box(x,y,.129,w-.019,.115,.044,1.21);
       brace(leaf,s===1?l+.027:u-.027,y,s,w*(ironclad?.67:.333),ironclad);
     }
     if(ironclad){
       brace(leaf,l+.027,.838,1,.78,true);
       for(const j of [-1,0,1])leaf.post(j*.23,.35,1.354,.126,.04,.033,...iron);
     }
     if(id==='farmDoor'||(dutch&&!i))
       leaf.beam(V(l+.054,lo+.184,.137),V(u-.054,hi-.184,.137),.117,.047,1.32);
     if(id==='cafeDoor'||(dutch&&i)){
       const bottom=dutch?1.215:.936,top=h-.227;
       pane(leaf,0,(bottom+top)/2,.929,top-bottom,.153);
       for(const x of [-.157,.157])leaf.post(x,bottom,top,.171,.029,.034,1.42);
       leaf.box(0,(bottom+top)/2,.17,.924,.035,.043,1.3);
     }
     if(dutch&&!i)leaf.box(0,1.082,.148,w,.068,.249,1.08);
     if(id==='oakArch'||tall||twin){
       const y=twin?1.515:tall?1.976:1.788,a=twin?.161:tall?.239:.181;
       const ring=r=>tall||twin?disc(x,y,r,4).map(([u,v])=>[u,y+(v-y)*1.32]):disc(x,y,r);
       plate(leaf,ring(a),.157,.029,'glass',1.3);
       rim(leaf,ring(a),ring(a+.047),.173,.063,0,'wood',1.66);
       leaf.post(x,y-a,y+a,.163,.028,.031,.83);
       leaf.box(x,y,.163,a*2,.028,.03,.84);
     }
     if(!dutch||!i)handle(leaf,s===1?u-.118:l+.118,dutch?.895:1.027);
   }
   movable(root,leaf,dutch?(i?'Upper':'Lower'):s===1?'Leaf_L':'Leaf_R',-s*r,lo,.17,s);
 }
 return root;
}

function glazing(id){
 const b=builder(),{box,post,beam}=b;
 const bay=id==='boxBay',shop=id==='display',goth=id==='lancet',fan=id==='fanlight';
 const r=shop?.915:bay?.677:id==='twinLight'?.63:goth?.397:.489;
 const h=goth?1.916:fan?1.532:shop?1.175:1.369;
 const z=bay?.498:.088;
 if(id==='porthole'){
   const p=r=>disc(0,.613,r,24);
   plate(b,p(.48),z,.068);
   rim(b,p(.479),p(.602),.171,.178);
   rim(b,p(.512),p(.542),.19,.039,0,'wood',1.74);
   for(const s of sides){
     post(s*.157,.157,1.069,.108,.039,.049,1.29);
     box(0,.613+s*.157,.113,.916,.039,.058,1.29);
   }
   for(let j=0;j<4;j++)stud(b,.563*Math.cos(j*pi/2),.613+.563*Math.sin(j*pi/2),.182);
   return b.finish();
 }
 const rise=fan?r:goth?.702:0;
 const profile=t=>outline(r,.11-t,h,rise,t);
 plate(b,profile(0),z,.058,'glass',1.22);
 rim(b,profile(0),profile(.087),z+.069,.156);
 rim(b,profile(.009),profile(.032),z+.082,.029,0,'wood',1.58);
 box(0,.058,z*.5+.043,r*2+.316,.113,z+.187,1.13);
 if(fan){
   const y=h-rise;
   for(let j=1;j<6;j++)beam(V(0,y,z+.034),V(r*Math.cos(j*pi/6),y+r*Math.sin(j*pi/6),z+.034),.026,.045,1.42);
   box(0,y,z+.035,r*2,.064,.085);
   stud(b,0,y,z+.093,.073);
   post(0,.108,y,z+.03,.057,.069);
 }else if(goth){
   post(0,.11,1.452,z+.025,.054,.067);
   for(const s of sides){
     beam(V(s*r,1.07,z+.026),V(s*.19,1.425,z+.026),.044,.052,1.27);
     beam(V(s*.19,1.425,z+.026),V(0,1.111,z+.026),.044,.052,1.27);
   }
   rim(b,disc(0,1.542,.128,12),disc(0,1.542,.166,12),.154,.079,0,'wood',1.35);
 }else if(id==='lattice'){
   // Clip two families of lead strips against the opening.
   const a=(h-.11)/2;
   for(const s of sides)for(let j=-2;j<=2;j++){
     const d=j*.339;
     const p=x=>V(x*s,a+.11+1.22*x+d,.107+s*.002);
     beam(p(Math.max(-r,(-a-d)/1.22)),p(Math.min(r,(a-d)/1.22)),.027,.034,...iron);
   }
   rim(b,disc(0,a+.11,.096,4),disc(0,a+.11,.132,4),.149,.044,0,'solid',1,gold[1]);
 }else{
   const n=shop?5:bay?3:2;
   for(let i=1;i<n;i++)post((2*i/n-1)*r,.11,h,z+.034,id==='twinLight'?.11:.052,.081,1.18);
   for(const f of id==='casement'?[.333,.667]:[shop?.737:.53])box(0,.11+f*(h-.11),z+.037,r*2,.047,.068,1.2);
   box(0,h+.088,z+.017,r*2+.275,.091,.201,1.21);
   if(id==='twinLight')for(const s of sides){
     for(const y of [.342,1.137])box(s*(r-.047),y,.16,.172,.045,.027,...iron);
     stud(b,s*.051,.635,.189,.031);
   }
   if(shop){
     box(0,.035,.199,2.133,.088,.419,1.17);
     for(const s of sides)beam(V(s*.79,-.251,.019),V(s*.79,0,.326),.073,.091);
   }
   if(bay){
     box(0,h+.101,.279,1.69,.127,.692,.78);
     box(0,h+.193,.243,1.549,.069,.592,1.11);
     for(const s of sides){
       const x=s*(r+.046);
       post(x,.086,h+.069,.038,.09,.086);
       box(x,(h+.11)/2,.246,.039,h-.11,.432,1.13,0xffffff,'glass');
       box(x,.774,.262,.067,.053,.456);
       box(x,h+.018,.247,.085,.074,.418);
       beam(V(s*.535,-.313,.046),V(s*.535,.039,.509),.08,.091,.92);
     }
   }
 }
 return b.finish();
}
function detail(id){
 const b=builder(),{post,box,beam}=b;
 if(id==='sill'){
   box(0,-.072,.144,1.476,.144,.369,1.14,0xffffff,'stone');
   for(const s of sides)box(s*.491,-.204,.118,.181,.121,.221,.83,0xffffff,'stone');
 }else if(id==='hood'){
   for(let j=-5;j<=5;j++){
     const x=j*.169;
     beam(V(x,.02,0),V(x,-.278,.818),.165,.079,.97+.13*Math.sin(j*2));
   }
   box(0,-.313,.787,1.926,.121,.094,.81);
   box(0,.036,.038,1.913,.137,.123,1.19);
   for(const s of sides){
     post(s*.68,-.739,0,.047,.11,.124);
     beam(V(s*.68,-.65,.082),V(s*.68,-.304,.639),.086,.091);
     beam(V(s*.68,-.064,0),V(s*.68,-.345,.74),.094,.109);
   }
 }else if(id==='hangingBox'){
   for(const s of sides){
     const x=s*.555;
     for(const z of [.048,.394])beam(V(x,.836,.075),V(x,.021,z),.024,.026,...iron);
     post(x,.749,.929,.038,.086,.044,...iron);
     stud(b,x,.845,.09);
     beam(V(x,.016,.038),V(x,.016,.396),.035,.036,...iron);
   }
 }else{
   const root=b.finish(),angle=id==='openSlats'?pi:id==='halfSlats'?pi*.27:0;
   for(const s of sides){
     const leaf=builder();
     for(const u of [.041,.483])leaf.post(-s*u,.052,1.417,0,.08,.084,1.13);
     for(const y of [.119,1.35])leaf.box(-s*.262,y,.002,.374,.132,.079,1.06);
     for(let i=0;i<11;i++){
       const y=.235+.098*i;
       if(id==='halfSlats')leaf.box(-s*.261,y,0,.37,.096,.052,.98+.13*Math.cos(i));
       else leaf.beam(V(-s*.263,y-.059,.031),V(-s*.263,y+.059,-.031),.37,.036,.9+.15*Math.sin(i));
     }
     for(const y of [.12,1.35]){
       for(const z of [-.049,.049])leaf.box(-s*.156,y,z,.313,.049,.018,...iron);
       leaf.post(0,y-.062,y+.062,0,.043,.044,...iron);
     }
     const panel=leaf.finish();panel.position.set(s*.528,0,.225);panel.rotation.y=s*angle;
     root.add(panel);
   }
   return root;
 }
 return b.finish();
}
const colors={oak:[1,1,1],walnut:[.49,.44,.47],sage:[.54,1.94,1.52],sea:[.36,1.29,2.59],berry:[1.23,.53,.58]};
export function insert(id,paint='oak',backing=false){
 const root=Object.hasOwn(doors,id)||id.startsWith('arch')?entrance(id,backing):
   Object.hasOwn(windows,id)?glazing(id):detail(id);
 if(paint!=='oak'&&Object.hasOwn(colors,paint)){
   const tint=colors[paint];
   root.traverse(m=>{
     if(!['wood','door'].includes(m.material))return;
     const c=m.geometry.attributes.color.array;
     for(let i=0;i<c.length;i++)c[i]*=tint[i%3];
   });
 }
 return root;
}
