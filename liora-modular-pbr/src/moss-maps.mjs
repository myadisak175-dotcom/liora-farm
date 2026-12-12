// Bake a periodic growth field from the actual ORH maps in the house GLBs.
// R: sheltered pockets, G: room to spread, B: tufts and light-catching tips.
import {execFileSync as run} from 'node:child_process';
import {island} from './ashlar-layout.mjs';
const N=1024,L=N*N,clamp=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
function field(n,seed){
 const grid=Float32Array.from({length:n*n},()=> (seed=seed*16807%2147483647)/2147483647);
 return (x,y)=>{
   x=x*n/N+n;y=y*n/N+n;
   const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
   const at=(a,b)=>grid[b%n*n+a%n];
   return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
 };
}
const [large,clump,small,tuft,fleck,grain]=[7,19,47,98,235,491].map((n,i)=>field(n,34871+i*799));
const wrap=(x,y)=>(y+N)%N*N+(x+N)%N;
for (const cut of [false,true]){
 const name=cut?'CutStone':'Stone';
 const orh=run('convert',['work/'+name+'ORH.jpg','-resize','1024x1024!','-depth','8','rgb:-'],{maxBuffer:4*L});
 const edges=new Float32Array(L);
 if(cut)for(let k=0;k<21;k++){
   const [left,top,w,h]=island(k);
   for(let y=top/2;y<(top+h)/2;y++)for(let x=Math.ceil(left/2);x<(left+w)/2;x++){
     const dx=Math.min(2*x+1-left,left+w-2*x-1)-13,dy=Math.min(2*y+1-top,top+h-2*y-1)-13;
     const edge=k>=18?dy:Math.min(dx,dy);
     edges[y*N+x]=clamp(1-edge/(k<6?48:k<18?49:16));
   }
 }
 const shelter=Float32Array.from(edges,(edge,i)=>{
   const oc=1-orh[3*i]/255,h=orh[3*i+2]/255;
   return cut?clamp(edge*.94+oc*.81+(.52-h)*.54):clamp((.68-h)*1.18+oc*1.55);
 });
 const buf=Buffer.alloc(3*L);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const i=y*N+x;
   const a=large(x,y),b=clump(x,y),c=small(x,y),d=tuft(x,y);
   const e=fleck(x+4*c,y+6*b),f=grain(x,y);
   const patch=.33*a+.26*b+.19*c+.12*d+.07*e+.03*f;
   const fluff=clamp(.5+1.62*(.23*c+.28*d+.34*e+.15*f-.5));
   let near=0;
   for(const r of [3,7,12])for(const [u,v] of [[r,0],[0,r],[-r,0],[0,-r]])near=Math.max(near,shelter[wrap(x+u,y+v)]-r*.018);
   const s=shelter[i],side=Math.max(s,near);
   const damp=cut?0:.075*smooth(clamp((y/N-.65)/.25))*smooth(clamp((1-y/N)/.04));
   const dry=smooth(clamp((.53-(.56*b+.30*c+.14*a))/.22));
   const score=.40*s+.25*side+(cut?1.38:1.27)*(patch-.5)+.125*fluff+damp-(cut ? .152 : .01)-dry*(cut ? .22 : .17);
   buf[i*3]=Math.round(255*clamp(score));
   buf[i*3+1]=Math.round(255*clamp(side*.86+.14*s));
   buf[i*3+2]=Math.round(255*fluff);
 }
 run('convert',['-size','1024x1024','-depth','8','rgb:-','-sampling-factor','4:4:4','-quality','90','-strip','../dist/'+name+'Moss.jpg'],{input:buf});
 const counts=[.1,.3,.42,.6,.9].map(a=>{
   let n=0;
   for(let i=0;i<L;i++)if(buf[3*i]/255+.15*buf[3*i+1]/255>.98-.88*a)n++;
   return (100*n/L).toFixed(1);
 });
 console.log(name,counts);
}
