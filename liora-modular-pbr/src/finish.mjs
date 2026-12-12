// UV islands in fired.jpg: clay, cut stone, weathered copper, brass.
export function finish({V,add,mul,X,Y,Z,color,group,batch,vertex,mats,rand}){
  const copper=2,gold=3;
  const tau=2*Math.PI;
  const radial=(a,r,y)=>V(Math.sin(a)*r,y,Math.cos(a)*r);
  function patch(points,kind,light=1,uv=null){
    const b=batch(kind<2?mats.earth:mats.metal);
    const u=.025+rand()*.18,v=.025+rand()*.23;
    const coords=uv||[[u,v],[u+.245,v],[u+.245,v+.147],[u,v+.147]];
    const ids=points.map((p,j)=>{
      const [x,y]=coords[j], k=Array.isArray(light)?light[j]:light;
      return vertex(b,p,(kind%2)*.5+x,(kind>1?.5:0)+y,color(0xffffff,Math.min(k,1)));
    });
    b.index.push(ids[0],ids[1],ids[2]);
    if(ids.length===4)b.index.push(ids[0],ids[2],ids[3]);
  }
  function turn(o,rings,kind,n=8){
    rings=rings.filter((v,i)=>rings.length<10||[0,1,4,6,8,12,14,16,18,19].includes(i)); const dist=[0];
    for(let i=1;i<rings.length;i++){
      const [y,r]=rings[i], [a,b]=rings[i-1];
      dist.push(dist[i-1]+Math.hypot(y-a,r-b));
    }
    const at=(i,j)=>add(o,radial(j*tau/n,rings[i][1],rings[i][0]));
    for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
      const a=rings[i-1],b=rings[i];
      const f=j/n, g=(j+1)/n, v=k=>.026+.44*dist[k]/dist[dist.length-1];
      const p=[at(i-1,j),at(i-1,j+1),at(i,j+1),at(i,j)];
      const light=[a[2],a[2],b[2],b[2]];
      const uv=[[f,i-1],[g,i-1],[g,i],[f,i]].map(([u,k])=>[.02+.46*u,v(k)]);
      if(!a[1]||!b[1])for(const arr of [p,light,uv])arr.splice(!a[1]?0:2,1);
      patch(p,kind,light,uv);
    }
  }
  function rod(a,b,r,kind,n=8){
    const axis=b.clone().sub(a).normalize(),u=axis.clone().cross(Math.abs(axis.y)>.93?Z:Y).normalize(),v=axis.clone().cross(u);
    const p=(o,j)=>add(o,mul(u,r*Math.sin(tau*j/n)),mul(v,r*Math.cos(tau*j/n)));
    for(let j=0;j<n;j++)patch([p(a,j),p(a,j+1),p(b,j+1),p(b,j)],kind,.82);
  }
  function knob(p,r,kind,n=10){
    turn(p,[[-r,0,.28],[-r*.68,r*.74,.53],[0,r,.86],[r*.7,r*.72,1],[r,0,.9]],kind,n);
  }
  function spire(){
    group('Copper_Skirt');
    const p=V(0,0,0);
    turn(p,[[4.12,.68,.12],[4.12,.979,.28],[4.18,.99,.62],[4.24,.956,.65],[4.26,.909,.39],
      [4.37,.853,.72],[4.89,.513,.86],[5.11,.376,.65],[5.13,.28,.5],[5.14,0,.36]],copper,8);
    turn(p,[[4.16,.981,.6],[4.177,1.002,.86],[4.205,.994,1],[4.217,.976,.75]],gold,8);
    for(let j=0;j<8;j++){
      const a=j*tau/8,b=a+tau/16;
      const pt=(r,y)=>radial(a,r,y);
      rod(pt(.924,4.26),pt(.381,5.12),.026,gold);
      knob(pt(.902,4.319),.048,gold);
      const corners=[radial(b,.766,4.45),radial(b-.139,.632,4.67),radial(b,.485,4.89),radial(b+.139,.632,4.67)];
      for(let i=0;i<4;i++)rod(corners[i],corners[(i+1)%4],.014,gold,6);
      knob(radial(b,.627,4.67),.038,gold);
    }
    group('Gilt_Finial');
    turn(p,[[5.065,0,.25],[5.065,.407,.7],[5.11,.423,1],[5.165,.396,.84],[5.18,.3,.42],[5.24,.246,.72],
      [5.32,.174,.94],[5.39,.17,.65],[5.43,.237,.96],[5.48,.222,.65],[5.49,0,.36]],gold);
    turn(p,[[5.44,0,.23],[5.46,.196,.47],[5.55,.281,.66],[5.67,.316,.86],[5.794,.279,.93],[5.91,.148,.84],[5.94,0,.8]],copper);
    turn(p,[[5.628,.319,.65],[5.645,.335,1],[5.691,.335,.94],[5.705,.315,.7]],gold);
    turn(p,[[5.87,0,.3],[5.87,.18,.49],[5.924,.194,.94],[5.98,.11,.78],[6.02,.058,.8],[6.61,.046,.76],[6.7,.095,1],[6.94,0,.7]],gold);
    group('Weather_Vane');
    const at=(x,y,z=0)=>V(x,6.31+y,z);
    rod(at(-.96,0),at(.93,0),.034,gold);
    const plate=(pts,kind)=>{
      for(const s of [-1,1])patch(pts.map(([x,y])=>at(x,y,s*.026)),kind,.92);
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i],[u,v]=pts[(i+1)%pts.length];
        patch([at(x,y,-.026),at(u,v,-.026),at(u,v,.026),at(x,y,.026)],kind,.65);
      }
    };
    for(const s of [-1,1]){
      plate([[.7,s*.16],[1.16,0],[.82,0]],gold);
      plate([[-.53,0],[-.76,s*.192],[-1.14,s*.192],[-.95,0]],copper);
      rod(at(-.76,s*.192),at(-1.14,s*.192),.021,gold);
      rod(at(-.53,0),at(-.76,s*.192),.02,gold);
    }
    knob(at(0,0),.102,gold,16);
  }
  return {spire};
}
