import {execFileSync as exec} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {island,atlas as N} from './ashlar-layout.mjs';
const input=exec('convert',['art/limestone-cut.jpg','-resize',N+'x'+N+'!','-depth','8','rgb:-'],{maxBuffer:N*N*4});
const L=N*N,base=Buffer.alloc(3*L),normal=Buffer.alloc(3*L),packed=Buffer.alloc(3*L),height=Buffer.alloc(2*L);
const H=new Float32Array(L),clamp=t=>Math.min(1,Math.max(0,t)),byte=t=>Math.round(255*clamp(t));
let seed=1927;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
// Broad strokes and discrete chisel nicks cut into the shoulder of the blocks.
// Extrude each island into its own gutter, including on its normal map.
const rects=[];
for(let n=0;n<21;n++){
 const [ox,oy,w0,h0]=island(n);
 const W=n>=6&&n<18?Math.round((n%6+1)*N/6)-ox:w0;
 const w=W-26,h=h0-26,ox0=ox+13,oy0=oy+13;
 const sx=Math.floor((N-w-2)*random()),sy=Math.floor((N-h-2)*random());
 const variation=(random()-.5)*17;
 const digs=new Float32Array(W*h0);
 for(let k=0;k<(w+h)/45;k++){
   const hor=random()<.68;
   const x=hor?random()*w:random()<.5?0:w,y=hor?random()<.5?0:h:random()*h;
   const r=7+random()**2*42,d=4+random()*24,slant=random()*1.5-.75;
   for(let j=Math.max(0,Math.floor(y-42));j<=Math.min(y+42,h);j++)
   for(let i=Math.max(0,Math.floor(x-42));i<=Math.min(x+42,w);i++){
     const u=hor?i-x:j-y,v=hor?j-y:i-x;
     const t=clamp(1-Math.abs(u+v*slant)/r-Math.abs(v)/d);
     digs[j*W+i]=Math.max(digs[j*W+i],t);
   }
 }
 for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   const i=(y+oy0)*N+ox0+x;
   const q=((sy+(n%3?y:h-y))*N+sx+(n%2?x:w-x))*3;
   const a=input[q],b=input[q+1],c=input[q+2],light=.3*a+.55*b+.15*c;
   const relief=clamp(.53+(light-177)/118);
   const edge=Math.min(x,y,w-x,h-y);
   const grain=(light-177)*1.56;
   const chip=digs[y*W+x],cut=clamp(.65*chip+Math.max(0,.43-relief)*1.5);
   const rim=clamp(1-edge/(6+9*cut)),wear=clamp(1-edge/39);
   const wash=clamp((y/h-.65)*2.6)*(.31+cut*.8);
   const pigment=grain+variation-42*chip-16*wear+13*rim-26*wash;
   base[3*i]=byte((166+pigment+.42*(a-light-16))/255);
   base[3*i+1]=byte((155+pigment+.49*(b-light+2))/255);
   base[3*i+2]=byte((142+pigment+.56*(c-light+18)+wash*4)/255);
   H[i]=clamp(.52+(relief-.5)*.68-.19*rim-.29*chip);
   packed[3*i]=byte(1-.24*cut-.11*rim-.09*wash);
   packed[3*i+1]=byte(.86+.1*cut-.14*(relief-.5)+.04*wash);
   packed[3*i+2]=byte(H[i]);
   height.writeUInt16LE(Math.round(65535*H[i]),2*i);
 }
 rects.push({ox,oy,W,h0,w,h,ox0,oy0});
}
for(const {ox,oy,W,h0,w,h,ox0,oy0} of rects){
 for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   const i=(y+oy0)*N+ox0+x;
   const a=(H[i-Math.min(x,2)]-H[i+Math.min(w-x,2)])*2.2;
   const b=(H[i+Math.min(h-y,2)*N]-H[i-Math.min(y,2)*N])*2.2;
   const len=Math.hypot(a,b,1);
   normal[3*i]=byte(.5+.5*a/len);normal[3*i+1]=byte(.5+.5*b/len);normal[3*i+2]=byte(.5+.5/len);
 }
 for(let y=0;y<h0;y++)for(let x=0;x<W;x++){
   if(x>=13&&x<=w+13&&y>=13&&y<=h+13)continue;
   const i=(oy+y)*N+ox+x,j=(oy0+Math.min(h,Math.max(0,y-13)))*N+ox0+Math.min(w,Math.max(0,x-13));
   for(const arr of [base,packed,normal])for(let c=0;c<3;c++)arr[i*3+c]=arr[j*3+c];
   height.writeUInt16LE(height.readUInt16LE(j*2),i*2);
 }
}
const dir='../dist/CutStone-PBR';mkdirSync(dir,{recursive:true});
for(const [key,data] of Object.entries({BaseColor:base,ORH:packed,Normal_GL:normal})){
 const path=dir+'/'+key+'.png';
 exec('convert',['-size','2048x2048','-depth','8','rgb:-','-strip',path],{input:data});
 exec('convert',[path,'-sampling-factor','4:4:4','-quality',key==='Normal_GL'?'76':key==='ORH'?'77':'85','work/CutStone'+key+'.jpg']);
}
exec('convert',['-size','2048x2048','-depth','16','-endian','LSB','gray:-','-strip',dir+'/Height16.png'],{input:height});
