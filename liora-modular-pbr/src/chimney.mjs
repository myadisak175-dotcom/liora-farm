// One stone flue. Mounted at the roof datum, +Z downhill. Both house LODs
// use this profile and the same stone islands as the doorway.
import {sample} from './ashlar-layout.mjs';

export function chimney({V,group,batch,vertex,color,detail}){
  const pitch=.365/.34, cuts=detail?3:1;
  // Each quarter runs from the centre of a rounded corner to the next.
  // Avoid a UV break on the flat face and keep the corner tangent to it.
  function side(i,r,round,y){
    const points=[], c=[1,0,-1,0][i],s=[0,1,0,-1][i];
    for(const sign of [-1,1])for(let k=0;k<=cuts;k++){
      const a=(sign<0?k/cuts-1:k/cuts)*Math.PI/4;
      const x=sign*(r-round)+round*Math.sin(a),z=r-round+round*Math.cos(a);
      const Z=c*z-s*x;
      points.push(V(c*x+s*z,y,Z));
    }
    return points;
  }
  // [height, half width, corner radius, light, v]. UVs on the coping
  // follow the outside, roll over the lip, then descend inside the throat.
  function sweep(profile,seed){
    const b=batch('chimney');
    for(let i=0;i<4;i++){
      const island=(seed+5*i)%6;
      let previous;
      for(const [y,r,round,light,v] of profile){
        const path=side(i,r,round,y);
        const lengths=[0];
        for(let j=1;j<path.length;j++)lengths.push(lengths[j-1]+path[j].distanceTo(path[j-1]));
        const row=path.map((p,j)=>{
          const u=lengths[j]/lengths.at(-1);
          const uv=sample(island,.03+.94*u,v);
          const tint=color(0xfff9ef,light);
          return vertex(b,p,...uv,tint);
        });
        if(previous)for(let j=1;j<row.length;j++){
          b.index.push(previous[j-1],previous[j],row[j],previous[j-1],row[j],row[j-1]);
        }
        previous=row;
      }
    }
  }

  group('Stone_Shaft');
  // Recessed joints between broad courses. The lower block runs down
  // through the roof, leaving enough overlap in the valleys of the tiles.
  const levels=[-.84,.075,.412,.745,1.083,1.425,1.78];
  const radius=y=>.482-.055*Math.max(0,y-.62);
  for(let j=0;j<levels.length-1;j++){
    const a=levels[j],b=levels[j+1],A=radius(a),B=radius(b);
    const f=[.67,.8,.93,.87,.98,.86][j];
    sweep([[a,A-.014,.092,.45,.975],[a+.014,A,.103,f*.91,.91],
           [b-.013,B,.103,f,.09],[b,B-.014,.092,.56,.025]],j*5);
  }
  group('Rounded_Coping');
  sweep([[1.78,radius(1.78)-.014,.092,.46,.98],[1.797,.428,.104,.6,.92],
         [1.84,.492,.13,.88,.8],[1.876,.515,.145,.97,.71],
         [1.989,.515,.145,1,.51],[2.032,.498,.141,1.1,.42],
         [2.052,.461,.137,1.04,.33],[2.052,.343,.132,.76,.21],
         [2.037,.312,.131,.32,.15],[1.988,.298,.122,.12,.06]],2);
  group('Soot_Lining');
  sweep([[1.988,.298,.122,.12,.93],[1.836,.297,.122,.032,.57],
         [.46,.297,.122,.004,.08]],4);
  // Close the flue deep below the opening and seal the underside of the module.
  for(const [y,r,round,reverse] of [[.46,.297,.122,false],[-.84,.468,.092,true]]){
    const b=batch('chimney');
    const point=p=>vertex(b,p,...sample(8,.5+p.x,.5+p.z),color(0x090705));
    const centre=point(V(0,y,0));
    for(let i=0;i<4;i++){
      const ids=side(i,r,round,y).map(point);
      if(reverse)ids.reverse();
      for(let j=1;j<ids.length;j++)b.index.push(centre,ids[j-1],ids[j]);
    }
  }
  group('Stepped_Foot');
  // Four courses turn up each rake. Only the end stones span the full
  // width. The middle pairs return into the shaft, clear of the flue.
  const edge=.542, bed=z=>-pitch*z;
  function block(x0,x1,z0,z1,top,id,outer=0){
    const b=batch('chimney'),island=6+id, tone=[.9,.8,.85,.92,.82,.88,.88,.8][id];
    const bevel=.018, corner=.074;
    // Inset the upper arris. Clip the two outside corners of the footprint.
    function outline(inset){
      const l=x0+inset,r=x1-inset,a=z0+inset,d=z1-inset;
      const loop=[];
      for(const [x,z,s,t] of [[l,d,1,-1],[r,d,-1,-1],[r,a,-1,1],[l,a,1,1]]){
        if(-t===outer||(!outer&&Math.abs(x)>.49)){
          const k=outer&&Math.abs(x)>.49?corner-.58*inset:.011;
          const u=[x+s*k,z],v=[x,z+t*k];
          loop.push(...(s*t<0?[v,u]:[u,v]));
        }else loop.push([x,z]);
      }
      return loop;
    }
    const ring=outline(0),lip=outline(bevel);
    const put=([x,z],y,u,v,shade)=>vertex(b,V(x,y,z),...sample(island,u,v),color(0xfff9ef,tone*shade));
    // Each bed follows the tile pitch far enough into the pans that
    // neither the low roof nor its individually curved tiles leave a slit.
    for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length,A=ring[i],B=ring[j];
      const width=Math.hypot(B[0]-A[0],B[1]-A[1]);
      const strip=(p,q,u)=>{
        const y=bed(p[1]), shade=detail?-.055:-.083;
        return [put(p,y-.218,u,.97,.39),put(p,y+shade,u,.72,.71),
                put(p,top-bevel,u,.125,width<.025?.63:1),put(q,top,u,.05,1.08)];
      };
      const a=strip(A,lip[i],.04),c=strip(B,lip[j],Math.min(.96,.04+width*1.4));
      for(let k=0;k<3;k++)b.index.push(a[k],c[k],c[k+1],a[k],c[k+1],a[k+1]);
    }
    for(const upper of [false,true]){
      const row=(upper?lip:ring).map(([x,z])=>put([x,z],upper?top:bed(z)-.218,
        .05+.9*(x-x0)/(x1-x0),.05+.9*(z-z0)/(z1-z0),upper?.93:.32));
      if(!upper)row.reverse();
      for(let j=2;j<row.length;j++)b.index.push(row[0],row[j-1],row[j]);
    }
  }
  block(-edge,.077,.343,edge,-.258,0,1);
  block(.077,edge,.343,edge,-.258,1,1);
  for(const [x0,x1,i] of [[-edge,-.396,2],[.396,edge,4]]){
    block(x0,x1,.026,.343,.075,i);
    block(x0,x1,-.307,.026,.412,i+1);
  }
  block(-edge,-.114,-edge,-.307,.745,6,-1);
  block(-.114,edge,-edge,-.307,.745,7,-1);
}
