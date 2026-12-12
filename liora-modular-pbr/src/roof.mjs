import { form } from './forms.mjs';
import * as T from '../dist/lib/three.mjs';

// All dimensions in metres. X follows the ridge, +Z faces the street.
const V=(...a)=>new T.Vector3(...a);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const mul=(v,k)=>v.clone().multiplyScalar(k);
const add=(a,...b)=>b.reduce((p,v)=>p.add(v),a.clone());
const color=(hex,f=1)=>new T.Color(hex).multiplyScalar(f);
const W=.42, D=.34, H=.365;
export function buildRoof(mats,{bays=6,rows=12,detail=false,dormer=true,seed=127,type="gable"}={}){
  if(!Number.isInteger(bays)||bays<4||!Number.isInteger(rows)||rows<10) throw Error('Use at least 4 bays and 10 rows');
  const root=new T.Group(); root.name='Liora_Roof';
  const half=bays*2*W, depth=rows*D, height=rows*H, cx=2*W;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  let part;
  function group(name){
    part=new T.Group();part.name=name;root.add(part);
    part.batches=new Map();
  }
  function batch(mat){
    if(!part.batches.has(mat))part.batches.set(mat,{positions:[],uv:[],colors:[],index:[]});
    return part.batches.get(mat);
  }
  function vertex(b,p,u,v,col){
    b.positions.push(...p); b.uv.push(u,v); b.colors.push(...col);
    return b.positions.length/3-1;
  }
  function face(points,col,wood=false){
    const b=batch(wood?mats.painted:mats.plain),u=.02+rand()*.09,v=.69+rand()*.19;
    const length=Math.min(.87,points[0].distanceTo(points[1])*.26);
    const ids=points.map((p,i)=>vertex(b,p,u+([1,2].includes(i)?length:0),v+(i>=2?.078:0),col));
    b.index.push(ids[0],ids[1],ids[2]);
    if(ids.length===4)b.index.push(ids[0],ids[2],ids[3]);
  }
  function beam(a,b,w,h,tint=0xffffff,wood=true){
    const axis=b.clone().sub(a).normalize();
    const n=axis.clone().cross(Math.abs(axis.z)>.91?X:Z).normalize(),m=axis.clone().cross(n);
    const cross=(p,i)=>add(p,mul(n,(i===0||i===3?-1:1)*h/2),mul(m,(i<2?-1:1)*w/2));
    const A=[0,1,2,3].map(i=>cross(a,i)), B=[0,1,2,3].map(i=>cross(b,i));
    for(let j=0;j<4;j++){
      const k=(j+1)%4;face([A[j],B[j],B[k],A[k]],color(tint),wood);
    }
    face(A,color(tint,.68),wood);face(B.reverse(),color(tint,.68),wood);
  }
  // Only the first course needs a real silhouette. Match each arch to one
  // painted pan and land the rear of the loft exactly on the next UV row.
  function eaves(origin,along,out,run,rise,columns,small=false){
    const tile=batch('tile'),pitch=.336,unit=add(mul(out,-run),mul(Y,rise)).normalize();
    const front=along.clone().cross(unit).y>0;
    const quad=(a,b,c,d)=>tile.index.push(...(front?[a,b,c,a,c,d]:[a,c,b,a,d,c]));
    for(let i=0;i<columns;i++){
      let last;
      const lip=[],back=[],inner=[],tip=.133+.011*Math.sin(3.5*i);
      for(let j=0;j<=4;j++){
        const u=(i+j/4)/10,base=add(origin,mul(along,u*3.36));
        const h=[0,.073,.099,.073,0][j];
        const p=add(base,mul(unit,-.133-(tip-.133)*h/.099),mul(Y,h+.015));
        const q=add(p,mul(Y,-.034),mul(out,-.009));
        const shade=small?.86:.91+.06*Math.sin(u*5.1+.28);
        lip.push(vertex(tile,p,u,-.004,color(0xfff8f0,shade)));
        back.push(vertex(tile,add(base,mul(unit,Math.hypot(run,rise))),u,-1/7,color(0xffffff,shade)));
        inner.push(q);
        if(j){
          quad(lip[j-1],lip[j],back[j],back[j-1]);
          face([last,p,q,inner[j-1]],color(j===2||j===3?0xb97450:0x985138,.89+.12*Math.cos(i*7)));
        }
        last=p;
      }
      for(let j=1;j<4;j++)face([inner[0],inner[j],inner[j+1]],color(0x422622));
    }
  }
  // Overlapping tapered half-rounds with a rolled collar on each open end.
  function ridge(x,y,z,axis,across,len,w){
    const b=batch(mats.painted),a=V(x,y,z);
    const count=Math.ceil(len/.66),step=len/count;
    for(let i=0;i<count;i++){
      const c=color(0xffe7dc,.88+.13*Math.sin(i*2.4));
      const ring=(l,r,u,shade)=>Array.from({length:5},(_,j)=>{
        const angle=j*Math.PI/4;
        const p=add(a,mul(axis,l),mul(across,w*.58*r*Math.cos(angle)),mul(Y,w*.56*r*Math.sin(angle)));
        return vertex(b,p,u,.04+j*.072,c.clone().multiplyScalar(shade));
      });
      const A=ring(i*step,.91,.025,.44),B=ring(i*step+.029,1.1,.06,1.15);
      const C=ring((i+1)*step+(i===count-1?0:.024),.94,.43,.83);
      for(let j=0;j<4;j++){
        for(const [p,q] of [[A,B],[B,C]])b.index.push(p[j],p[j+1],q[j+1],p[j],q[j+1],q[j]);
      }
      for(const r of [i===0&&A,i===count-1&&C])if(r){
        for(let j=1;j<4;j++)b.index.push(r[0],r[j],r[j+1]);
      }
    }
  }
  // Raised clay verge tiles step down over the continuous timber fascia.
  function verge(s,t){
    for(let i=0;i<14;i++){
      const at=(offset,r,h)=>V(s*(half+offset),r*height+h,t*(1-r)*depth);
      const a=(i-.16)/14,b=(i+1)/14;
      const A=at(-.066,a,.162),B=at(.14,a,.157),C=at(.128,b,.092),E=at(-.066,b,.092);
      const col=color(0xa56348,.88+.11*Math.cos(i*2.3));
      face([A,B,C,E],col);
      face([A,B,at(.14,a,.061),at(-.066,a,.061)],col.clone().multiplyScalar(.47));
      face([B,at(.14,a,.061),at(.128,b,.061),C],col.clone().multiplyScalar(.67));
    }
  }
  function sheet(A,B,C,D,u=.49,v=.49){
    const b=batch('infill'),c=color(0xe1e6ed,.91);
    const k=vertex(b,A,.006,v,c);
    vertex(b,B,u,v,c);vertex(b,C,u,.007,c);vertex(b,D,.006,.007,c);
    b.index.push(k,k+1,k+2,k,k+2,k+3);
  }
  function knee(x,s){
    const pt=(u,y,d)=>V(x+u,y,s*(depth-.77+d));
    beam(pt(0,-1.49,.09),pt(0,-.31,.09),.205,.232,0xe1c9ae);
    beam(pt(0,-.386,.015),pt(0,-.386,.737),.267,.155,0xf3d7b6);
    beam(pt(0,-1.42,.005),pt(0,-1.42,.235),.255,.092,0xffdfad);
    beam(pt(0,-1.29,.15),pt(0,-.41,.67),.164,.15,0xffe2bf);
  }
  function rake(s,t){
    const buf=batch(mats.painted);
    const section=[[-.07,.069,.64],[.125,.069,.88],[.151,.034,1],[.151,-.043,.89],
      [.124,-.069,.68],[.124,-.248,.76],[.099,-.286,.98],[-.07,-.286,.56]];
    const ends=[depth+.023,0].map((d,i)=>section.map(([u,h,k],j)=>{
      const p=V(s*(half+u),height-d*H/D+h,t*d);
      return vertex(buf,p,i?.96:.03,.689+j*.039,color(0xffe4bf,k));
    }));
    const [a,b]=ends;
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      buf.index.push(a[j],b[j],b[k],a[j],b[k],a[k]);
    }
    for(let j=1;j<a.length-1;j++)buf.index.push(a[0],a[j],a[j+1]);
  }
  if(type!=='gable'){
    root.name='Liora_'+type;
    form(type,{detail,vertex,batch,mats,V,X,Y,Z,add,mul,color,group,face,beam,tile:null,cutTile:null,ridge,rand});
  }else{
    buildGable();
  }
  function buildGable(){
    for(const s of [1,-1]){
      const front=s===1&&dormer;
      for(let bay=0;bay<bays;bay++){
        group((s===1?'South':'North')+'_Panel_'+(bay+1));
        const x=-half+bay*4*W;
        const at=(dx,t)=>V(x+dx,t*height+.058,s*(1-t)*depth);
        for(let r=0;r<2;r++){
          const a=r===0?1/14:.5,b=(r+1)*.5;
          sheet(at(0,a),at(4*W,a),at(4*W,b),at(0,b),.248,.478);
        }
        face([at(0,0),at(4*W,0),V(x+4*W,-.06,s*depth),V(x,-.06,s*depth)],color(0x965633));
      }
      group(s>0?'South_Eaves':'North_Eaves');
      const z=s*depth;
      eaves(V(-half,.058,z),X,mul(Z,s),depth/14,height/14,bays*5);
      beam(V(-half,-.19,z-s*.14),V(half,-.19,z-s*.14),.18,.29,0xc6abb1);
      beam(V(-half,-.055,z-s*.047),V(half,-.055,z-s*.047),.095,.088,0xffebcd);
      for(let i=0;i<2*bays;i++){
        const x=-half+(i+.5)*2*W;
        beam(V(x,-.39,z-s*.05),V(x,.44,z-s*.9),.17,.18,0xc9aa98);
      }
      const savedSeed=seed, xw=half-.52;
      for(const i of [-2,0,2])knee(i*xw/4,s);
      beam(V(-half,-.27,z-s*.025),V(half,-.27,z-s*.025),.075,.061,0xffddaf);
      // Keep the tile colours independent of how many brackets are drawn.
      seed=savedSeed;
      // Dark decking under the pantiles.
      face([V(-half,-.082,z),V(half,-.082,z),V(half,height-.082,0),V(-half,height-.082,0)],color(0x553526));
    }
    // The wall stops at y=.55. Fit the plate to the soffit above it,
    // and support the face of the projecting dormer on short returns.
    group('Wall_Plates');
    for(const s of [-1,1]){
      const d=depth-.77;
      beam(V(-half+.385,.645,s*d),V(half-.385,.645,s*d),.204,.25,0xefe5de);
      if(dormer)beam(V(cx+s*1.21,2.43,depth-1.07),V(cx+s*1.21,2.43,depth-.635),.157,.152,0xf6ece2);
    }
    group('Ridge_Caps');
    ridge(-half-.16,height-.055,0,X,Z,2*half+.32,.47);
    group('Oak_Verges');
    for(const s of [-1,1]) for(const t of [-1,1]){rake(s,t);verge(s,t)}
    if(dormer){
      const z=depth-3*D, y=3*H, e=y+1.44, top=e+1.55, end=depth-top*D/H;
      group('Dormer_Oak');
      const at=(a,b,d=0)=>V(cx+a,y+b,z+d);
      face([at(-1.26,-.12),at(1.26,-.12),at(1.26,1.44),at(-1.26,1.44)],color(0x977962));
      face([at(-1.26,1.44),at(1.26,1.44),at(0,2.99)],color(0xc1a48b));
      for(const s of [-1,1]){
        face([at(s*1.26,-.15),at(s*1.26,1.46),at(s*1.26,1.46,-1.59)],color(0x94755d));
        for(let j=0;j<7;j++)beam(at(s*1.26,j*.21,-.015),at(s*1.26,j*.21,-.19-j*.2),.21,.13,0xceb19d);
        beam(at(s*1.17,-.06,.05),at(s*1.17,1.46,.05),.15,.18);
        beam(at(s*.85,.1,.06),at(s*.85,1.45,.06),.13,.14);
        beam(at(s*1.57,1.18,.32),at(0,2.91,.32),.18,.2,0xd6bca7);
        beam(at(s*1.62,1.25,.43),at(0,3.04,.43),.07,.08,0xffe3bf);
        beam(at(s*1.15,1.5,.045),at(0,2.82,.045),.13,.14);
        beam(at(s*1.51,1.15,.31),at(s*1.51,1.15,-1.35),.14,.14);
      }
      beam(at(0,1.39,.055),at(0,2.92,.055),.14,.16);
      beam(at(-1.29,1.39,.07),at(1.29,1.39,.07),.17,.16);
      beam(at(-1.36,.12,.12),at(1.36,.12,.12),.34,.16,0xffdfba);
      beam(at(0,.14,.08),at(0,1.4,.08),.115,.09);
      group('Dormer_Glass');
      for(const s of [-1,1]){
        const pane=(u,v,d=.053)=>at(s*.42+u,v+.752,d);
        const a=.363,b=.555;
        const b0=batch('infill'),c=color(0xffffff,.84);
        const k=vertex(b0,pane(-a,-b),.01,.987,c);
        vertex(b0,pane(a,-b),.49,.987,c);vertex(b0,pane(a,b),.49,.512,c);vertex(b0,pane(-a,b),.01,.512,c);
        b0.index.push(k,k+1,k+2,k,k+2,k+3);
      }
      group('Dormer_Tiles');
      for(const s of [-1,1]){
        const at=(u,q)=>V(cx+s*1.61*(1-q),top+.064-1.73*(1-q),z+.43-u);
        sheet(at(0,.2),at(3.51,.2),at(3.51,1),at(0,1),.478,.35);
        eaves(at(0,0),mul(Z,-1),mul(X,s),1.61/5,1.73/5,5,true);
        sheet(at(1.68,0),at(3.51,0),at(3.51,.2),at(1.68,.2));
      }
      ridge(cx,top-.035,z+.48,mul(Z,-1),X,z+.51-end,.34);
      group('Valley_Flashing');
      // Fold each wing along its own roof plane. The valley follows the
      // intersection of the main pitch and the perpendicular dormer.
      for(const s of [-1,1]){
        const line=x=>V(cx+s*x,top+.09-x*1.73/1.61,depth-(top+.006-x*1.73/1.61)*D/H);
        const A=line(1.68),B=line(0);
        const fold=(v,c)=>face([A,B,add(B,v),add(A,v)],color(c));
        fold(V(s*.108,.027,0),0x584940);
        fold(V(0,.023,.107),0x786150);
        beam(add(A,V(0,.017,.01)),add(B,V(0,.017,.01)),.036,.033,0x49382e,false);
      }
      beam(at(-1.37,-.04,.18),at(1.37,-.04,.18),.23,.08,0x50392c,false);
    }
    // Removable facade for checking the overhang from street level.
    group('Facade');
    const xw=half-.52, zw=depth-.77;
    for(const s of [-1,1]){
      const x=s*xw,z=s*zw;
      face([V(x,-3,-zw),V(x,-3,zw),V(x,.7,zw),V(x,.7,-zw)],color(0xb59c80));
      face([V(x,.7,-zw),V(x,.7,zw),V(x,height-.045,0)],color(0xb9a58d));
      face([V(-xw,-3,z),V(xw,-3,z),V(xw,.7,z),V(-xw,.7,z)],color(0xc8af93));
      for(const y of [-2.85,-.72,.48]){
        beam(V(-xw,y,z),V(xw,y,z),.18,.23);
        beam(V(x,y,-zw),V(x,y,zw),.19,.23);
      }
      for(let i=-4;i<=4;i++){
        const xx=xw*i/4;
        beam(V(xx,-3,z),V(xx,.55,z),.19,.17);
        if(i%2===1||i%2===-1){
          const p=(u,v)=>V(xx+u*Math.min(1,(xw/4-.105)/.91),v,z+s*.066);
          face([p(-.81,-2.68),p(.81,-2.68),p(.81,-.9),p(-.81,-.9)],color(0x354052));
          for(const u of [-.82,0,.82])beam(p(u,-2.67),p(u,-.92),.16,.11);
          for(const v of [-2.67,-1.57,-.93])beam(p(-.91,v),p(.91,v),.17,.12);
        }
      }
      for(let i=-3;i<=3;i++){
        const zz=zw*i/3;
        beam(V(x,-3,zz),V(x,height-Math.abs(zz)*H/D-.19,zz),.16,.19);
        if(i<3)beam(V(x,-2.75,zz),V(x,-.8,zz+zw/3),.16,.16);
      }
      for(const t of [-1,1])beam(V(x,.55,t*zw),V(x,height-.18,0),.2,.18);
    }
  }
  for(const g of root.children){
    // Local panel origin at the first tile's eave corner for grid snapping.
    const panel=g.name.match(/^(South|North)_Panel_(\d+)$/);
    if(panel)g.position.set(-half+(Number(panel[2])-1)*W*4,0,panel[1]==='South'?depth:-depth);
    for(const [material,b] of g.batches){
      // Compact vertices discarded by the diagonal cuts before normal
      // generation and export. Do not include unused points in GLB bounds.
      if(type!=='gable'){
        const used=new Map();
        b.index=b.index.map(i=>{
          if(!used.has(i))used.set(i,used.size);
          return used.get(i);
        });
        for(const [key,stride] of [['positions',3],['uv',2],['colors',3]]){
          const src=b[key], dest=new Float32Array(used.size*stride);
          for(const [i,j] of used)for(let k=0;k<stride;k++)dest[j*stride+k]=src[i*stride+k];
          b[key]=dest;
        }
      }
      const geo=new T.BufferGeometry();
      for(const [key,data,stride] of [['position',b.positions,3],['uv',b.uv,2],['color',b.colors,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,stride));
      geo.translate(-g.position.x,-g.position.y,-g.position.z);geo.setIndex(b.index);geo.computeVertexNormals();
      if(type==='chimney'&&g.name!=='Stepped_Foot'){
        // Smooth across UV splits at rounded corners, preserving the relief of each course.
        const {position,normal}=geo.attributes, seams=new Map();
        for(let i=0;i<position.count;i++){
          const key=V().fromBufferAttribute(position,i).toArray().map(n=>Math.round(n*1e5)).join(',');
          if(!seams.has(key))seams.set(key,[]);
          seams.get(key).push(i);
        }
        for(const ids of seams.values())if(ids.length>1){
          const n=ids.reduce((sum,i)=>sum.add(V().fromBufferAttribute(normal,i)),V()).normalize();
          for(const i of ids)normal.setXYZ(i,...n);
        }
      }
      const mesh=new T.Mesh(geo,material);
      mesh.name=g.name+(material===mats.painted?'_Paint':'_Solid');
      mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
    }
    delete g.batches;
  }
  return root;
}
