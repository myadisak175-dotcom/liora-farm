// A flexible bamboo shaft with one angular spring. The root follows the wrist exactly;
// only the outer sections lag behind a fast stop or bow toward a pulling fish.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function createRod(){
  let lastAngle=null,bend=0,velocity=0,pendulum=0,pendulumSpeed=0,previousTip=null;
  function reset(){lastAngle=null;previousTip=null;bend=velocity=pendulum=pendulumSpeed=0;}
  function update(grip,state,view,dt) {
    const angle=Math.atan2(grip.dy,grip.dx), foreshorten=Math.hypot(grip.dx,grip.dy);
    const rate=lastAngle===null?0:Math.atan2(Math.sin(angle-lastAngle),Math.cos(angle-lastAngle))/Math.max(dt,.001);
    lastAngle=angle;
    const pull=state.phase==='reel' ? state.tension*(state.running?.92:.68):0;
    const target=clamp(-rate*.062-pull-.025,-.9,.85);
    const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
    for(let i=0;i<steps;i++){velocity+=((target-bend)*127-velocity*13)*h;bend+=velocity*h;}
    const length=view.s*1.01*foreshorten;
    const points=[{x:grip.x,y:grip.y}];
    for(let i=0;i<12;i++){
      const u=(i+.5)/12,a=angle+bend*u*u,last=points[i];
      points.push({x:last.x+Math.cos(a)*length/12,y:last.y-Math.sin(a)*length/12});
    }
    const tip=points[12],butt={x:grip.x-Math.cos(angle)*length*.165,y:grip.y+Math.sin(angle)*length*.165};
    const swing=previousTip?clamp((previousTip.x-tip.x)/Math.max(.001,dt*view.s)*.20,-1.05,1.05):0;
    for(let i=0;i<steps;i++){pendulumSpeed+=((swing-pendulum)*82-pendulumSpeed*8)*h;pendulum+=pendulumSpeed*h;}
    previousTip=tip;
    const drop=view.s*.24;
    return {points,tip,butt,hang:{x:tip.x+Math.sin(pendulum)*drop,y:tip.y+Math.cos(pendulum)*drop},bend};
  }
  return {update,reset};
}

// The line constrains the hanging float until release. In flight, its velocity
// eases into a single landing point shared with the splash and the waiting float.
export function createCastLine(releaseTime, duration) {
  let bob,anchor,launch,end,speedX=0,speedY=0;
  function reset(){bob=anchor=launch=end=null; speedX=speedY=0;}
  function update(tip,initial,water,view,age,dt){
    const startTime=Math.max(0,age-dt);
    if(!bob){bob={...initial};anchor={...tip};}
    const before=Math.max(0,Math.min(age,releaseTime)-startTime);
    if(before>0){
      const count=Math.max(1,Math.ceil(before*160)),h=before/count,length=view.s*.24;
      for(let k=1;k<=count;k++){
        const u=Math.min(1,k*h/Math.max(.0001,dt));
        const ax=anchor.x+(tip.x-anchor.x)*u, ay=anchor.y+(tip.y-anchor.y)*u;
        const oldX=bob.x,oldY=bob.y;
        speedX*=Math.exp(-1.5*h);speedY=speedY*Math.exp(-1.5*h)+view.s*6.3*h;
        bob.x+=speedX*h;bob.y+=speedY*h;
        const dx=bob.x-ax,dy=bob.y-ay,dist=Math.hypot(dx,dy);
        if(dist>length){bob.x=ax+dx*length/dist;bob.y=ay+dy*length/dist;}
        speedX=(bob.x-oldX)/h;speedY=(bob.y-oldY)/h;
      }
    }
    anchor={...tip};
    if(age<releaseTime)return {position:bob,landX:water.x};
    const flight=duration-releaseTime;
    if(!launch){
      launch={...bob};
      end={x:Math.min(view.w*.935,Math.max(water.x,bob.x+view.s*.43)),y:water.y};
      speedX=clamp(speedX,0,3*Math.max(0,end.x-bob.x)/flight);
      speedY=clamp(speedY,-2*view.s,.13*view.s);
    }
    const u=clamp((age-releaseTime)/flight,0,1),u2=u*u,u3=u2*u;
    const distance=end.x-launch.x,arrival=distance*.65;
    const x=launch.x+distance*(3*u2-2*u3)+speedX*flight*(u3-2*u2+u)+arrival*(u3-u2);
    const y=launch.y+speedY*flight*u+(end.y-launch.y-speedY*flight)*u2;
    return {position:{x,y},landX:end.x};
  }
  function resize(sx,sy){
    for(const p of [bob,anchor,launch,end])if(p){p.x*=sx;p.y*=sy;}
    speedX*=sx;speedY*=sy;
  }
  reset();
  return {update,reset,resize};
}
