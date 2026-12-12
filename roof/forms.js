// Slopes are defined by a level eave and a level (possibly point) ridge.
// Row edges interpolate between them, including along hips and valleys.
export function form(type, {V,X,Y,Z,add,mul,color,group,face,beam,tile,cutTile,ridge,rand}) {
  const offset=(p,y)=>add(p,mul(Y,y));
  function slope(name,a,b,c,d,rows) {
    group(name);
    const across=b.clone().sub(a).normalize();
    const bottom=a.clone().lerp(b,.5), top=c.clone().lerp(d,.5);
    const step=top.clone().sub(bottom).divideScalar(rows);
    const normal=across.clone().cross(step).normalize();
    if(normal.y<0)normal.negate();
    const at=(u,v)=>a.clone().lerp(c,v).lerp(b.clone().lerp(d,v),u);
    const deck=[a,b,d,c].map(p=>offset(p,-.083));
    if(c.distanceTo(d)<.001)deck.pop();
    face(deck,color(0x593728));
    const up=step.clone().addScaledVector(across,-step.dot(across));
    const run=V(up.x,0,up.z);
    const fraction=p=>p.clone().sub(a).dot(run)/(run.lengthSq()*rows);
    const lo=p=>p.clone().sub(a.clone().lerp(c,fraction(p))).dot(across);
    const hi=p=>b.clone().lerp(d,fraction(p)).sub(p).dot(across);
    const min=Math.min(0,c.clone().sub(a).dot(across));
    const max=Math.max(b.distanceTo(a),d.clone().sub(a).dot(across));
    const cols=Math.round((max-min)/.42),w=(max-min)/cols;
    for(let r=0;r<rows;r++){
      if(type==='tower'){
        const count=Math.max(1,Math.round(a.distanceTo(b)*(1-r/rows)/.42));
        for(let j=0;j<count;j++){
          const u=(j+.5)/count, o=at(u,r/rows), span=a.distanceTo(b)/count;
          tile(o,across,at(u,(r+1)/rows).sub(o),normal,span*(1-r/rows),1,false,span*(1-(r+1)/rows));
        }
        continue;
      }
      for(let j=0;j<cols;j++){
        const o=add(a,mul(across,min+(j+.5)*w),mul(up,r));
        const tip=add(o,up), margin=w*.51+.14;
        const edges=[lo,hi];
        if(edges.some(f=>Math.max(f(o),f(tip)) < -margin))continue;
        if(edges.some(f=>Math.min(f(o),f(tip)) < margin))cutTile(edges,o,across,up,normal,w);
        else tile(o,across,up,normal,w);
      }
    }
    group(name+'_Fascia');
    beam(offset(a,-.17),offset(b,-.17),.17,.24,0xe1c7af);
    beam(offset(a,-.065),offset(b,-.065),.21,.07,0xffecd1);
    const n=Math.ceil(a.distanceTo(b)/.84);
    for(let i=0;i<n;i++){
      const p=at((i+.5)/n,0);
      const along=step.clone().addScaledVector(across,-step.dot(across)).normalize();
      beam(offset(p,-.33),add(offset(p,-.33),mul(along,Math.min(1,step.length()*rows*.55))),.135,.16,0xd8b79e);
    }
  }
  function join(a,b,valley=false){
    const dir=b.clone().sub(a).normalize(),side=dir.clone().cross(Y).normalize();
    const n=side.clone().cross(dir).normalize(), length=a.distanceTo(b);
    const count=Math.ceil(length/.48);
    beam(offset(a,-.04),offset(b,-.04),.245,.22,0x70472f);
    // Bedding below the rolled edge hides the cut tile ends from grazing views.
    for(const s of [-1,1]){
      const edge=(p,u,v)=>add(p,mul(side,s*u),mul(n,v));
      face([edge(a,.19,.065),edge(b,.19,.065),edge(b,.23,-.16),edge(a,.23,-.16)],color(0x975833));
    }
    for(let i=0;i<count;i++){
      const p=a.clone().lerp(b,i/count);
      tile(offset(p,valley?.19:.02),side,mul(dir,length/count),n,valley?.34:.44,valley?.55:.94,true);
    }
  }
  function verge(a,b){
    beam(offset(a,-.105),offset(b,-.105),.22,.25,0xd2b698);
    beam(offset(a,.025),offset(b,.025),.24,.072,0xffe9c7);
  }
  // Polished brass or stone turnings with a closed foot and crown.
  function lathe(o,rings,tint,n=12){
    const point=([y,r],j)=>add(o,V(Math.sin(j*2*Math.PI/n)*r,y,Math.cos(j*2*Math.PI/n)*r));
    for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
      const a=rings[i-1],b=rings[i],p=[point(a,j),point(a,j+1),point(b,j+1),point(b,j)];
      if(!a[1])p.shift();if(!b[1])p.pop();
      face(p,color(tint,.86+.12*Math.sin(i)));
    }
  }
  if(type==='L'||type==='T'){
    const corner=type==='L', x=corner?2.52:0, z=corner?-2.52:-2.04;
    const d=2.72, h=2.92, l=-5.88, r=corner?x+d:5.88, end=5.44;
    const A=V(l,h,z), B=V(x,h,z), C=V(r,h,z), E=V(x,h,end);
    const left=V(x-d,0,z+d),right=V(x+d,0,z+d),back=V(r,0,z-d);
    const p=V(l,0,z-d), q=V(l,0,z+d),u=V(x-d,0,end),v=V(x+d,0,end);
    slope('Main_Back',p,back,A,corner?B:C,8);
    slope('Main_Left',q,left,A,B,8);
    if(!corner)slope('Main_Right',right,V(r,0,z+d),B,C,8);
    slope('Wing_Left',left,u,B,E,8);
    slope('Wing_Right',corner?back:right,v,B,E,8);
    group('Valley');join(left,B,true);join(corner?back:right,B,!corner);
    group('Gable_Boards');verge(p,A);verge(q,A);verge(u,E);verge(v,E);
    if(!corner){verge(back,C);verge(V(r,0,z+d),C)}
    group('Ridge');
    ridge(l-.09,h-.035,z,X,Z,(corner?x:r)-l+.18,.46);
    ridge(x,h-.038,end+.09,mul(Z,-1),X,end-z+.09,.45);
    lathe(B,[[-.06,0],[-.06,.32],[.15,.27],[.22,.155],[.23,0]],0xab6439);
  } else if(type==='hip'){
    const a=5.04,b=3.4,h=3.65;
    for(const s of [-1,1]){
      const l=V(-a,0,s*b),r=V(a,0,s*b),top=V(s*(a-b),h,0);
      slope('Hip_Slope_'+s,l,r,V(b-a,h,0),V(a-b,h,0),10);
      slope('Hip_End_'+s,V(s*a,0,-b),V(s*a,0,b),top,top,10);
      group('Hip_Rolls_'+s);
      for(const t of [-1,1])join(V(s*a,0,t*b),top);
    }
    group('Ridge');beam(V(b-a,h-.068,0),V(a-b,h-.068,0),.38,.2,0x71452e,false);ridge(b-a-.06,h-.015,0,X,Z,2*(a-b)+.12,.47);
  } else if(type==='tower'){
    const apex=V(0,5.5,0), corner=i=>V(3*Math.sin(i*Math.PI/4),0,3*Math.cos(i*Math.PI/4));
    for(let i=0;i<8;i++){
      slope('Spire_'+i,corner(i),corner(i+1),apex,apex,14);
      group('Spire_Roll_'+i);join(corner(i),apex);
    }
    group('Finial');
    lathe(apex,[[-.52,0],[-.52,.43],[-.43,.46],[-.37,.37],[.12,.17],[.18,.22],[.23,.12],[.25,0]],0x456160);
    lathe(apex,[[.22,0],[.22,.115],[.33,.19],[.44,.15],[.50,.065],[.96,0]],0xd3a152);
  } else if(type==='awning'){
    const a=2.52,b=1.7,h=1.18;
    slope('Canopy',V(-a,0,b),V(a,0,b),V(-a,h,0),V(a,h,0),5);
    group('Wall_Plate');beam(V(-a,h,0),V(a,h,0),.19,.21);
    for(const s of [-1,1]){
      verge(V(s*a,0,b),V(s*a,h,0));
      group('Bracket_'+s);
      const p=(y,z)=>V(s*(a-.34),y,z);
      beam(p(-1.27,.09),p(h-.12,.09),.18,.2);
      beam(p(-.32,.05),p(-.32,b),.21,.17);
      beam(p(-1.12,.12),p(-.32,1.32),.155,.165);
      beam(p(-.29,b-.1),p(h-.28,.06),.15,.19);
    }
  } else if(type==='chimney'){
    group('Flashing');
    const box=(x,z,y,w,h,d,tint)=>beam(V(x-w/2,y,z),V(x+w/2,y,z),d,h,tint,false);
    const plane=(x,z,y)=>V(x,y-z*.365/.34,z);
    for(const s of [-1,1]){
      face([plane(-.76,s*.63,0),plane(.76,s*.63,0),plane(.58,s*.465,.23),plane(-.58,s*.465,.23)],color(0x526267));
      face([plane(s*.76,-.63,0),plane(s*.76,.63,0),plane(s*.58,.465,.23),plane(s*.58,-.465,.23)],color(0x465458));
    }
    group('Masonry');box(0,0,.56,1.09,2.8,.87,0x826957);
    const shades=[0xb78a67,0xb67251,0xc99774,0x9c6046,0xba8060,0xb98d73];
    const brick=()=>shades[Math.floor(rand()*shades.length)];
    for(let i=0;i<14;i++){
      const y=-.74+.2*i;
      for(const s of [-1,1]){
        const widths=i%2?[.19,.38,.38,.19]:[.38,.38,.38];
        let x=-.57;
        for(const w of widths){box(x+w/2,s*.424,y,w-.013,.186,.092,brick());x+=w}
        let z=-.375;
        const sides=i%2?[.375,.375]:[.19,.37,.19];
        for(const w of sides){box(s*.531,z+w/2,y,.09,.186,w-.012,brick());z+=w}
      }
    }
    group('Crown');box(0,0,1.78,1.26,.116,1.05,0x8a6250);
    box(0,0,2.02,1.35,.17,1.13,0xb29579);
    for(const s of [-1,1]){
      group('Clay_Pot_'+s);
      const o=V(s*.315,2.1,0);
      lathe(o,[[0,0],[0,.267],[.085,.267],[.13,.215],[.53,.19],[.55,.236],[.66,.236],[.66,.157],[.36,.157]],0xb96843);
      lathe(o,[[.37,.16],[.37,0]],0x281f20);
    }
  } else throw Error('Unknown roof form: '+type);
}
