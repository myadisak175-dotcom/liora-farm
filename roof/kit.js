import { form } from './forms.js?v=4';
import * as T from 'three';

// All dimensions in metres. X follows the ridge, +Z faces the street.
export async function materials() {
  const src = await new T.TextureLoader().loadAsync(new URL('./atlas.jpg', import.meta.url).href);
  // Bake the palette into the material map so the exported GLB matches the viewer.
  const canvas = document.createElement('canvas');
  canvas.width = src.image.width; canvas.height = src.image.height;
  const c = canvas.getContext('2d');
  c.drawImage(src.image,0,0);
  const pixels = c.getImageData(0,0,canvas.width,canvas.height), d = pixels.data;
  for(let i=0;i<d.length;i+=4){
    const clay = i < d.length*2/3, r=d[i],g=d[i+1],b=d[i+2];
    d[i]=clay ? r*1.09+4 : r*.86+10;
    d[i+1]=clay ? g*.99+r*.31+11 : g*.96+14;
    d[i+2]=clay ? b*.73+g*.49+r*.12+23 : b+26;
  }
  c.putImageData(pixels,0,0); src.dispose();
  const map=new T.CanvasTexture(canvas);
  map.userData.mimeType='image/jpeg';
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4; map.flipY=false;
  const painted=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.84,side:T.DoubleSide});
  const plain=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide});
  const fired=await new T.TextureLoader().loadAsync(new URL('./fired.jpg',import.meta.url).href);
  fired.colorSpace=T.SRGBColorSpace; fired.anisotropy=4; fired.flipY=false;
  fired.userData.mimeType='image/jpeg';
  const earth=new T.MeshStandardMaterial({map:fired,side:T.DoubleSide,vertexColors:true,roughness:.87});
  const metal=new T.MeshStandardMaterial({map:fired,side:T.DoubleSide,vertexColors:true,roughness:.42,metalness:.28});
  return {painted,plain,earth,metal};
}

const V=(...a)=>new T.Vector3(...a);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const mul=(v,k)=>v.clone().multiplyScalar(k);
const add=(a,...b)=>b.reduce((p,v)=>p.add(v),a.clone());
const color=(hex,f=1)=>new T.Color(hex).multiplyScalar(f);
const W=.42, D=.34, H=.365;
export function buildRoof(mats,{bays=6,rows=12,dormer=true,seed=127,type="gable"}={}){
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
  // A tile is a loft of curved sections. The lip rolls under, with a bright
  // worn edge, a recessed throat and occlusion under the following course.
  function tile(origin,across,up,normal,w,ao=1,cap=false,upper=w){
    const b=batch(mats.painted), u=rand()*.73+.015, v=rand()*.34+.025;
    const tint=color([0xffefda,0xfff9ee,0xf3dece,0xedd3c4,0xfff2de][Math.floor(rand()*5)],ao*(.67+rand()*.33));
    const jitter=rand()*.021, crown=(cap?.49:.292)*w, steps=cap?12:8;
    const profile=[[-.035,-.038,.34],[-.054,-.012,.78],[-.036,.009,1.38],[.02,0,1],[.76,-.022,.87],[1.065,-.043,.39]];
    let last;
    for(const [f,h,light] of profile){
      const ring=[];
      for(let j=0;j<=steps;j++){
        const a=j/steps, arch=cap?Math.sin(a*Math.PI):Math.pow(Math.sin(a*Math.PI),.84);
        const dx=cap?-Math.cos(a*Math.PI)*.5:a-.5;
        const width=w+(upper-w)*Math.max(0,Math.min(.98,f));
        const q=add(origin,mul(across,width*dx*(cap?1.02-.075*f:1.006)),
          mul(up,f-jitter-.018*arch),mul(normal,h+arch*crown*width/w*(1-.078*f)));
        const shade=(cap?.86+.14*arch:.54+.46*Math.sqrt(arch))*light;
        ring.push(vertex(b,q,u+a*.23,v+.23*(f+.07),new T.Color(Math.min(1,tint.r*shade),Math.min(1,tint.g*shade),Math.min(1,tint.b*shade))));
      }
      if(last)for(let j=0;j<steps;j++)b.index.push(last[j],last[j+1],ring[j+1],last[j],ring[j+1],ring[j]);
      last=ring;
    }
  }
  // Trim only edge tiles at a hip or valley. Interpolate UVs and vertex
  // colours at intersections, leaving interior tile vertices shared.
  function cutTile(planes,...args){
    const b=batch(mats.painted), start=b.index.length;
    tile(...args);
    const faces=b.index.splice(start);
    const pos=i=>V().fromArray(b.positions,i*3);
    const intersect=(i,j,f)=>{
      const uv=k=>b.uv[i*2+k]*(1-f)+b.uv[j*2+k]*f;
      const c=k=>new T.Color().fromArray(b.colors,k*3);
      return vertex(b,pos(i).lerp(pos(j),f),uv(0),uv(1),c(i).lerp(c(j),f));
    };
    for(let k=0;k<faces.length;k+=3){
      let poly=faces.slice(k,k+3);
      for(const plane of planes){
        const clipped=[];
        for(let j=0;j<poly.length;j++){
          const i0=poly[j],i1=poly[(j+1)%poly.length];
          const d0=plane(pos(i0)),d1=plane(pos(i1));
          if(d0>=0)clipped.push(i0);
          if(d0*d1<0)clipped.push(intersect(i0,i1,d0/(d0-d1)));
        }
        poly=clipped;
      }
      for(let j=2;j<poly.length;j++)b.index.push(poly[0],poly[j-1],poly[j]);
    }
  }
  function ridge(x,y,z,axis,across,len,w){
    const count=Math.ceil(len/.56), step=len/count;
    for(let i=0;i<count;i++) tile(add(V(x,y,z),mul(axis,i*step)),across,mul(axis,step),Y,w,.89,true);
    // Keep the ridge batten inside the gable. Turn a stepped fired-clay
    // end over the last tile, with a recessed face and a worn bevel.
    const origin=V(x,y,z);
    beam(add(origin,mul(axis,.12),mul(Y,-.045)),add(origin,mul(axis,len-.12),mul(Y,-.045)),w*.54,.115,0x804c33);
    const buf=batch(mats.painted);
    for(const sign of [-1,1]){
      const o=add(origin,mul(axis,sign<0?0:len),mul(Y,-w*.025));
      const rings=[[.535,-.065,.64],[.556,.028,.87],[.51,.057,1],[.422,.057,.82],[.393,.044,.49],[.365,.045,.78],[0,.045,.66]];
      let prev;
      for(const [radius,offset,light] of rings){
        const ring=[];
        for(let j=0;j<24;j++){
          const angle=j*Math.PI/12, u=Math.cos(angle)*radius,v=Math.sin(angle)*radius;
          const p=add(o,mul(axis,offset*sign),mul(across,w*u),mul(Y,w*v));
          ring.push(vertex(buf,p,.45+u*.3,.31-v*.3,color(0xffe9cd,light)));
        }
        if(prev)for(let j=0;j<24;j++){
          const k=(j+1)%24;
          buf.index.push(prev[j],prev[k],ring[k]);
          if(radius)buf.index.push(prev[j],ring[k],ring[j]);
        }
        prev=ring;
      }
    }
  }
  // A curved oak knee follows a continuous grain from the post to the
  // underside of the seat. Narrow bevels catch light on the two cheeks.
  function knee(x,s){
    const pt=(u,y,d)=>V(x+u,y,s*(depth-.77+d));
    beam(pt(0,-1.49,.09),pt(0,-.31,.09),.205,.232,0xe1c9ae);
    beam(pt(0,-.386,.015),pt(0,-.386,.737),.267,.155,0xf3d7b6);
    beam(pt(0,-1.42,.005),pt(0,-1.42,.235),.255,.092,0xffdfad);
    const buf=batch(mats.painted);
    const profile=[[-.098,0,.61],[.098,0,.61],[.118,.04,.95],[.118,.94,.86],[.098,1,1],[-.098,1,1],[-.118,.94,.88],[-.118,.04,.98]];
    let last;
    for(let i=0;i<=12;i++){
      const t=i*Math.PI/24;
      const ring=profile.map(([u,f,shade],j)=>{
        const y=-1.4+(.78+.205*f)*Math.sin(t);
        const d=.68-(.492+.154*f)*Math.cos(t);
        return vertex(buf,pt(u,y,d),.08+i*.059,.702+j*.033,color(0xffe2bf,shade));
      });
      if(last)for(let j=0;j<8;j++){
        const k=(j+1)%8;
        buf.index.push(last[j],last[k],ring[k],last[j],ring[k],ring[j]);
      }
      if(i===0||i===12){
        for(let j=1;j<7;j++)buf.index.push(ring[0],ring[j],ring[j+1]);
      }
      last=ring;
    }
  }
  // Both halves meet on a vertical plumb cut. Each strip runs the full
  // length of the rake so the grain remains parallel to the tiles.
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
    form(type,{vertex,batch,mats,V,X,Y,Z,add,mul,color,group,face,beam,tile,cutTile,ridge,rand});
  }else{
    buildGable();
  }
  function buildGable(){
    for(const s of [1,-1]){
      const front=s===1&&dormer;
      for(let bay=0;bay<bays;bay++){
        group((s===1?'South':'North')+'_Panel_'+(bay+1));
        for(let j=0;j<4;j++)for(let r=0;r<rows;r++){
          const x=-half+(bay*4+j+.5)*W, z=(rows-r)*D, offset=Math.abs(x-cx);
          if(front&&offset<1.26&&r>=3&&r<6)continue;
          const shade=front&&r>0&&r<9&&offset<1.9?.72+Math.min(.28,Math.abs(offset-1.26)*.48):1;
          tile(V(x,r*H,s*z),X,V(0,H,-s*D),V(0,D,s*H).normalize(),W,shade);
        }
      }
      group(s>0?'South_Eaves':'North_Eaves');
      const z=s*depth;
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
    group('Ridge_Caps');
    ridge(-half-.16,height-.055,0,X,Z,2*half+.32,.47);
    group('Oak_Verges');
    for(const s of [-1,1]) for(const t of [-1,1])rake(s,t);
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
        face([pane(-a,-b),pane(a,-b),pane(a,b),pane(-a,b)],color(0x40536a));
        for(const dir of [-1,1])for(let i=-4;i<=4;i++){
          const h=i*.27, lo=Math.max(-a,(-b-h)/1.44),hi=Math.min(a,(b-h)/1.44);
          if(hi-lo>.001)beam(pane(dir*lo,1.44*lo+h,.078),pane(dir*hi,1.44*hi+h,.078),.023,.023,0x241d21,false);
        }
      }
      group('Dormer_Tiles');
      for(const s of [-1,1]){
        for(let j=0;j<9;j++)for(let r=0;r<5;r++){
          const zz=z+.4-(j+.5)*W, yy=top-(5-r)*.345;
          if(yy+.44<(depth-zz)*H/D)continue;
          tile(V(cx+s*(5-r)*.32,yy,zz),Z,V(-s*.32,.345,0),V(s*.345,.32,0).normalize(),W,.93);
        }
      }
      ridge(cx,top-.035,z+.48,mul(Z,-1),X,z+.51-end,.34);
      group('Valley_Moss');
      for(const s of [-1,1]){
        const a=V(cx+s*1.57,top-1.68,depth-(top-1.68)*D/H), b=V(cx,top,end);
        beam(add(a,V(0,.044,0)),add(b,V(0,.044,0)),.19,.13,0x674638,false);
        for(let i=0;i<140;i++){
          const p=a.clone().lerp(b,rand());
          p.x+=rand()*.24-.12;p.y+=.08+rand()*.051;p.z+=.08;
          const r=.013+rand()**2*.069;
          const c=color([0x81732b,0x71762b,0x505323,0x9d903f][i%4]);
          for(let j=0;j<5;j++){
            const pt=k=>add(p,V(r*Math.cos(k*1.257),0,r*Math.sin(k*1.257)));
            face([pt(j),pt(j+1),add(p,V(0,r,0))],c);
          }
        }
      }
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
      const mesh=new T.Mesh(geo,material);
      mesh.name=g.name+(material===mats.painted?'_Paint':'_Solid');
      mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
    }
    delete g.batches;
  }
  return root;
}
