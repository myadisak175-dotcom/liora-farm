import * as T from '../dist/lib/three.mjs';
import {buildRoof} from './roof.mjs';

const V=(...args)=>new T.Vector3(...args);
export const names={house:'บ้านต้นแบบ',stone:'ผนังหิน',base:'ฐานราก',corner:'มุมหิน 90°',plaster:'ปูนกับไม้ค้ำ',cross:'โครงไม้ไขว้',boards:'ผนังไม้กระดาน',window:'ช่องหน้าต่าง',door:'ซุ้มทางเข้า',post:'เสาไม้เข้ามุม',jetty:'คานชั้นยื่น',floor:'พื้นและเพดาน',gable:'หน้าจั่ว'};
const wood=2,oak=3,stone=1,lime=0,iron=0x332d30;
export function make(mats,type='house',{seed=39,fill='plaster',roof=true}={}){
  const root=new T.Group();root.name='Liora_'+type;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  let batches;
  function part(name,x,y,z,rot,draw){
    const g=new T.Group();g.name=name;g.position.set(x,y,z);g.rotation.y=rot;root.add(g);
    batches=new Map();draw();
    for(const [mat,b] of batches){
      const geo=new T.BufferGeometry();
      for(const [key,n] of [['position',3],['uv',2],['color',3]])geo.setAttribute(key,new T.Float32BufferAttribute(b[key],n));
      geo.setIndex(b.index);geo.computeVertexNormals();
      const m=new T.Mesh(geo,mat);m.name=name+(mat===mats.wall?'_Atlas':'_Trim');
      m.castShadow=m.receiveShadow=true;g.add(m);
    }
    return g;
  }
  // Axes follow the long edge and the cross section, so even sloping
  // braces have lengthwise grain. Each face stays within its atlas island.
  function face(P,k,f=1,uv){
    const mat=k===-1?'stone':k===-2?'infill':k<=3?'trim':'solid';
    if(!batches.has(mat))batches.set(mat,{position:[],color:[],uv:[],index:[]});
    const b=batches.get(mat),idx=b.position.length/3;
    const u=(k%2)*.5+.013,v=(k>1?.5:0)+.013;
    const c=new T.Color(k<=3?0xffffff:k).multiplyScalar(f);
    P.forEach((p,j)=>{
      b.position.push(...p);let f1=1;
      if(k===-1){
       let y=(.963-(uv[j][1]))*3.36;
       if(y<.001)f1=.58;
       if(y>2.99)f1=.77;
      }
      b.color.push(c.r*f1,c.g*f1,c.b*f1);
      const [a,d]=uv?.[j]||[j===1||j===2?.45:0,j>=2?.42:0];
      b.uv.push(k<0?a:u+a,k<0?d:v+d);
    });
    for(let i=2;i<P.length;i++)b.index.push(idx,idx+i-1,idx+i);
  }
  function beam(a,b,w,d,k=wood,f=1,bevel=.012){
    bevel=0; const axis=b.clone().sub(a).normalize();
    const n=V(0,0,1).cross(axis);
    if(n.lengthSq()<.0001)n.set(0,1,0);else n.normalize();
    const m=axis.clone().cross(n),h=w/2,r=d/2,e=Math.min(bevel,h*.4,r*.4);
    const ring=e?[[h-e,r],[-h+e,r],[-h,r-e],[-h,-r+e],[-h+e,-r],[h-e,-r],[h,-r+e],[h,r-e]]:[[h,r],[-h,r],[-h,-r],[h,-r]];
    const at=p=>ring.map(([x,y])=>p.clone().addScaledVector(n,x).addScaledVector(m,y));
    const A=at(a),B=at(b),du=Math.min(.462,a.distanceTo(b)*.39),u=random()*(.466-du),v=random()*.213;
    for(let j=0;j<A.length;j++){
      const t=(j+1)%A.length,dv=Math.min(.25,A[j].distanceTo(A[t])*.58);
      face([A[j],B[j],B[t],A[t]],k,f*(e&&j%2?1.22:.96),[[u,v],[u+du,v],[u+du,v+dv],[u,v+dv]]);
    }
    for(const p of [A,B])face(p,k,f*.67,ring.map(([x,y])=>[.21+x/h*.14,.21+y/r*.14]));
  }
  const box=(x,y,z,w,h,d,k,f=1,e=0)=>beam(V(x-w/2,y,z),V(x+w/2,y,z),h,d,k,f,e);
  const post=(x,y0,y1,z,w=.16,d=.17,k=wood,f=1)=>beam(V(x,y0,z),V(x,y1,z),w,d,k,f);
  function pin(x,y,z,r=.026,k=0x9e8153){
    const p=Array.from({length:8},(_,i)=>V(x+r*Math.cos(i*Math.PI/4),y+r*Math.sin(i*Math.PI/4),z));
    for(let i=0;i<8;i++)face([p[i],p[(i+1)%8],V(x,y,z+r*.52)],k);
  }
  // Setts with individually chipped corners, a recessed mortar bed and a
  // shallow bevel. Shared depth at the back keeps the module flush.
  function sett(x,y,z,w,h,d,f){
    const a=w/2,b=h/2,e=Math.min(.034,b*.21,a*.24),c=Array.from({length:4},()=>e*(.65+random()));
    const outline=[[-a+c[0],-b],[a-c[1],-b],[a,-b+c[1]],[a,b-c[2]],[a-c[2],b],[-a+c[3],b],[-a,b-c[3]],[-a,-b+c[0]]];
    const ring=(q,t)=>outline.map(([u,v])=>V(x+u*(1-q/a),y+v*(1-q/b),z+t));
    const A=ring(0,-d),B=ring(0,-e*.72),C=ring(e*.68,0),u=random()*.13,v=random()*.17;
    const uv=p=>[u+.16+(p.x-x)*Math.min(.6,.31/w),v+.137+(p.y-y)*Math.min(.58,.265/h)];
    face(C,stone,f,C.map(uv));
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      face([B[i],B[j],C[j],C[i]],stone,f*(i===4?1.15:.84));
      face([A[i],A[j],B[j],B[i]],stone,f*.64);
    }
  }
  function masonry(w,h,rows,base=false,origin=0,level=base?0:.42){
    const front=base?.069:.044,back=-.199,a=w/2;
    const plane=(x,y,z)=>V(x,y,z);
    const P=[[-a,0],[a,0],[a,h],[-a,h]];
    for(const z of [front,back]){
      const F=P.map(([x,y])=>plane(x,y,z)); if(z<0)F.reverse();
      face(F,-1,(base?.59:.89)*(z<0?.63:1),F.map(p=>[(p.x+origin+4.2)/3.36,.963-(p.y+level)/3.36]));
    }
    for(let j=0;j<4;j++){
      if(type==="house"&&(j%2===1||j===0&&!base||j===2&&base))continue;
      const p=P[j],q=P[(j+1)%4],len=Math.hypot(q[0]-p[0],q[1]-p[1])/3.36;
      face([plane(...p,back),plane(...q,back),plane(...q,front),plane(...p,front)],-1,.68,
        [[0,.18],[len,.18],[len,.26],[0,.26]]);
    }
    if(base)box(0,h-.035,.016,w,.09,.235,stone,.75,.014);
  }
  function archBacking(){
    const at=(i,stem)=>{const a=i*Math.PI/11;return V(.84*Math.cos(a),stem?2.62:1.66+.814*Math.sin(a),.044)};
    for(let j=0;j<11;j++){
      const P=[at(j+1,0),at(j,0),at(j,1),at(j+1,1)];
      face(P,-1,.89,P.map(p=>[(p.x+4.2)/3.36,.963-p.y/3.36]));
    }
  }
  function glass(w,h,y,z){
    const at=(u,v)=>V(u*w,y+v*h,z+.022);
    face([at(-.5,-.5),at(.5,-.5),at(.5,.5),at(-.5,.5)],-2,1.0,[[.014,.98],[.485,.98],[.485,.514],[.014,.514]]);
    for(const s of [-1,1]){
      post(s*w/2,y-h/2-.05,y+h/2+.05,z+.064,.105,.125);
      box(0,y+s*h/2,z+.068,w+.16,.094,.135,wood,1,.008);
    }
    post(0,y-h/2,y+h/2,z+.075,.068,.1,oak,.62);
  }
  function upper(w,style){
    const h=3.34;
    if(style==='boards'){
      const n=Math.round(w/.21);
      for(let j=0;j<n;j++)post(-w/2+w*(j+.5)/n,.04,h-.04,-.072,w/n-.006,.14,oak,.59+random()*.34);
    }else box(0,h/2,-.091,w,h,.177,lime,.81+random()*.14);
    for(const s of [-1,1])post(s*(w/2-.042),.008,h-.008,.027,.083,.174);
    for(const y of [.1,.91,2.59,h-.093])box(0,y,.044,w-.161,y===.91?.132:.174,.176,wood,.99,.013);
    if(style==='window'){
      glass(1.23,1.455,1.747,.035);
      box(0,.994,.151,1.53,.102,.32,oak,.73,.014);
      for(const s of [-1,1]){
        post(s*.727,.97,2.51,.05,.107,.145);
        beam(V(s*(w/2-.093),.2,.044),V(s*.33,.84,.044),.12,.129);
      }
    }else if(style!=='boards'){
      const brace=s=>beam(V(-s*(w/2-.136),1.025,.036),V(s*(w/2-.136),2.47,.036),.164,.137);
      brace(1);
      if(style==='cross'){
        for(const s of [-1,1])beam(V(s*(w/2-.136),1.748-s*.723,.033),V(s*.094,1.748-s*.069,.033),.158,.129);
      }
      post(0,.176,.849,.027,.142,.15);
    }
    post(0,2.67,3.17,.026,.133,.14);
    
  }
  function entry(){
    archBacking();box(0,1.31,-.138,1.68,2.62,.126,stone,.47);
    const r=.61,y=1.66;
    for(let i=0;i<8;i++){
      const x=(i-3.5)*r/4, top=y+Math.sqrt(r*r-x*x);
      post(x,0,top,-.019,.151,.106,oak,.5+random()*.21);
    }
    for(const s of [-1,1])for(let i=0;i<5;i++)sett(s*.723,(i+.5)*y/5,.126,.217,y/5-.011,.217,.88);
    for(let i=0;i<11;i++){
      const a=Math.PI*i/11+.007,b=Math.PI*(i+1)/11-.007;
      const at=(t,d,z)=>V(d*Math.cos(t),y+d*Math.sin(t),z);
      const out=i===5?.912:.833;
      const ring=z=>[at(a,r,z),at(b,r,z),at(b,out,z),at(a,out,z)];
      const A=ring(-.079),B=ring(i===5?.187:.133);
      face(B,stone,.83+random()*.16);
      for(let j=0;j<4;j++)face([A[j],A[(j+1)%4],B[(j+1)%4],B[j]],stone,.69);
    }
    for(const y0 of [.46,1.47]){
      box(-.22,y0,.055,.747,.068,.036,iron,1,.005);
      for(const x of [-.51,-.22,.085])pin(x,y0,.075,.018);
    }
    box(.39,.97,.053,.108,.231,.042,iron);pin(.39,1,.084,.052,0xd49946);
    box(0,.026,.158,1.67,.102,.47,stone,.86,.018);
  }
  function jetty(w){
    box(0,.184,-.116,w,.207,.458,wood,.82,.012);
    for(let j=0;j<3;j++){
      const x=w*((j+.5)/3-.5);
      beam(V(x,.1,-.48),V(x,.1,.16),.177,.14,oak,.66);

      beam(V(x,-.318,-.32),V(x,.072,.067),.108,.105,wood);
    }
  }
  function corner(){
    box(-.078,1.5,-.078,.31,3,.31,stone,.39);
    for(let j=0;j<9;j++){
      const a=j%2?.34:.48,b=j%2?.48:.34;
      box(-a/2+.112,(j+.5)*3/9,.112-b/2,a,.32,b,stone,.69+random()*.29,.026);
    }
  }
  function floor(w,d){
    box(0,.006,0,w,.081,d,oak,.55);
    for(let i=0;i<3;i++)box(0,-.087,d*(i-1)*.39,w,.125,.154,wood,1,.009);
  }
  function gable(){
    const peak=3.535;
    for(const z of [-.14,0])face([V(-3.31,0,z),V(3.31,0,z),V(0,peak,z)],lime,.81);
    box(0,.09,.045,6.62,.185,.192,wood,1,.012);
    for(let j=-3;j<=3;j++)post(j*.79,.15,peak-Math.abs(j)*.849-.12,.02,.132,.17);
    box(0,1.75,.04,3.27,.135,.18,wood,1,.01);
    for(const s of [-1,1]){
      beam(V(s*3.21,.032,.042),V(0,peak-.076,.042),.17,.167);
      beam(V(s*2.24,.17,.045),V(s*.834,1.651,.045),.123,.128);
    }
    glass(1.18,1.16,.945,.113);
  }
  const standalone={
    base:()=>masonry(1.68,.42,1,true,-3.36),baseB:()=>masonry(1.68,.42,1,true,-1.68),stone:()=>masonry(1.68,2.58,8,false,-3.36),stoneB:()=>masonry(1.68,2.58,8,false,-1.68),corner,
    doorTop:()=>masonry(1.68,.38,1,false,0,2.62), light:()=>{glass(.81,.98,1.67,.115);for(const y of [1.078,2.254])box(0,y,.156,1.154,.14,.258,stone,.93,.016);},
    plaster:()=>upper(2.26,'plaster'),cross:()=>upper(2.26,'cross'),boards:()=>upper(2.26,'boards'),
    window:()=>upper(2.26,'window'),door:entry,jetty:()=>jetty(2.26),floor:()=>floor(2.26,2.21),
    post:()=>post(0,0,3.34,0,.249,.249),gable
  };
  if(type!=='house'){part(type,0,0,0,0,standalone[type]);return root}
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2,side=i%2, prefix=['South','East','North','West'][i];
    const run=(label,x,y,z,draw)=>part(prefix+'_'+label,x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle),angle,draw);
    const n=side?3:5,w=side?2:1.68,depth=side?4.2:3;
    for(let j=0;j<n;j++){
      const x=(j-(n-1)*.5)*w;
      if(!i&&j===2){
        run('Door',0,0,depth,entry);
        run('Lintel',0,2.62,depth,()=>masonry(w,.38,1,false,x,2.62));
      }else{
        run('Base_'+j,x,0,depth,()=>masonry(w,.42,1,true,x));
        run('Stone_'+j,x,.42,depth,()=>masonry(w,2.58,8,false,x));
        if(j===1||j===n-2)run('Light_'+j,x,0,depth,()=>{
          glass(.81,.98,1.67,.115);
          for(const y of [1.078,2.254])box(0,y,.156,1.154,.14,.258,stone,.93,.016);
        });
      }
    }
    run('Quoin',w*n/2,0,depth,corner);
    const count=side?3:4, span=side?6.62/3:2.26, z=side?4.52:3.31;
    for(let j=0;j<count;j++){
      const x=span*(j-(count-1)/2);
      const mode=side?(j===1?'window':fill):((j===1||j===2)?'window':fill);
      run('Joists_'+j,x,2.94,z,()=>jetty(span));
      run('Bay_'+j,x,3.15,z,()=>upper(span,mode));
    }
    run('CornerPost',count*span/2,3.15,z,standalone.post);
    if(side)run('Gable',0,6.49,z,gable);
  }
  part('Floor',0,3.072,0,0,()=>floor(8.92,6.47));
  if(roof){
    const top=buildRoof(mats.roof);
    top.remove(top.getObjectByName('Facade'));top.position.y=5.94;root.add(top);
    const stack=buildRoof(mats.roof,{type:'chimney'});stack.position.set(-2.9,9.55,.85);root.add(stack);
  }
  return root;
}
