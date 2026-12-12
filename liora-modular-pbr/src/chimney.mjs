// One stone flue. Mounted at the roof datum, +Z downhill. Both house LODs
// use this profile and the same stone islands as the doorway.
import {sample} from './ashlar-layout.mjs';

export function chimney({V,group,batch,vertex,color,detail}){
  const pitch=.365/.34, cuts=detail?3:1;
  // Each quarter runs from the centre of a rounded corner to the next.
  // Avoid a UV break on the flat face and keep the corner tangent to it.
  function side(i,r,round,y,slope){
    const points=[], c=[1,0,-1,0][i],s=[0,1,0,-1][i];
    for(const sign of [-1,1])for(let k=0;k<=cuts;k++){
      const a=(sign<0?k/cuts-1:k/cuts)*Math.PI/4;
      const x=sign*(r-round)+round*Math.sin(a),z=r-round+round*Math.cos(a);
      const Z=c*z-s*x;
      points.push(V(c*x+s*z,y-slope*Z,Z));
    }
    return points;
  }
  // [height, half width, corner radius, light, v]. UVs on the coping
  // follow the outside, roll over the lip, then descend inside the throat.
  function sweep(profile,seed,metal=false){
    const b=batch(metal?'solid':'chimney');
    for(let i=0;i<4;i++){
      const island=(seed+5*i)%6;
      let previous;
      for(const [y,r,round,light,v] of profile){
        const path=side(i,r,round,y,metal?pitch:0);
        const lengths=[0];
        for(let j=1;j<path.length;j++)lengths.push(lengths[j-1]+path[j].distanceTo(path[j-1]));
        const row=path.map((p,j)=>{
          const u=lengths[j]/lengths.at(-1);
          const uv=sample(island,.03+.94*u,v);
          const tint=color(metal?0x59605d:0xfff9ef,light);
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
      const ids=side(i,r,round,y,0).map(point);
      if(reverse)ids.reverse();
      for(let j=1;j<ids.length;j++)b.index.push(centre,ids[j-1],ids[j]);
    }
  }
  group('Folded_Flashing');
  // Fold down through the deepest pan, with an upstand tucked into the stone.
  const h=detail?.062:-.052, edge=detail?.658:.612;
  sweep([[-.24,edge,.15,.42,1],[h,edge,.15,.78,.9],[h+.017,edge-.018,.14,1,.8],
         [h+.039,.512,.118,.84,.6],[h+.062,.5,.112,.69,.45],
         [h+.162,.499,.108,.79,.24],[h+.179,.456,.089,.94,.08]],0,true);
}
