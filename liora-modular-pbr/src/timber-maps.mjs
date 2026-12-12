// Physical swatch 3.20 x 1.60 m. Overlap both edges so the grain continues on long beams.
import {execFileSync as exec} from 'node:child_process';
import {mkdirSync} from 'node:fs';
const W=1024,H=512,N=W*H,dx=96,dy=48;
const pixels=exec('convert',['art/timber.png','-resize',(W+dx)+'x'+(H+dy)+'!','-depth','8','rgb:-'],{maxBuffer:8e6});
const base=Buffer.alloc(N*3),norm=Buffer.alloc(N*3),orm=Buffer.alloc(N*3),height=Buffer.alloc(N*2);
const L=new Float32Array(N),h=new Float32Array(N);
const clip=x=>Math.min(1,Math.max(0,x)),smooth=t=>t*t*(3-2*t),byte=c=>Math.round(255*clip(c));
const index=(x,y)=>((y+H)%H)*W+(x+W)%W;
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=y*W+x,u=smooth(clip(x/dx)),v=smooth(clip(y/dy));
 for(let c=0;c<3;c++){
  const p=(a,b)=>pixels[3*(a+b*(W+dx))+c];
  const row=b=>p(x,b)*u+p(x%dx+W,b)*(1-u);
  const raw=row(y)*v+row(y%dy+H)*(1-v);
  base[3*i+c]=byte(((raw-[93,51,29][c])*1.08+[104,69,49][c])/255);
 }
 L[i]=(.35*base[i*3]+.55*base[i*3+1]+.10*base[i*3+2])/255;
}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=y*W+x;
 let sum=0;
 for(let j=-5;j<=5;j++)sum+=L[index(x,y+j)];
 const cut=Math.max(0,sum/11-L[i]-.016);
 h[i]=clip(.52+(L[i]-.30)*.94-cut*1.68);
 orm[3*i]=byte(1-cut*1.3);orm[3*i+1]=byte(.84-.36*(L[i]-.3)+cut);
 orm[3*i+2]=byte(h[i]);height.writeUInt16LE(Math.round(h[i]*65535),i*2);
}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=y*W+x;
 const a=2.2*(h[index(x-1,y)]-h[index(x+1,y)]),b=2.2*(h[index(x,y+1)]-h[index(x,y-1)]);
 const m=Math.hypot(a,b,1);
 for(const [j,q] of [a,b,1].entries())norm[3*i+j]=byte(.5+.5*q/m);
}
const dir='../dist/Timber-PBR';mkdirSync(dir,{recursive:true});
for(const [key,bytes] of Object.entries({BaseColor:base,Normal_GL:norm,ORH:orm})){
 const f=dir+'/'+key+'.png';
 exec('convert',['-size',W+'x'+H,'-depth','8','rgb:-','-strip',f],{input:bytes});
 exec('convert',[f,'-sampling-factor','4:4:4','-quality','93','work/Timber'+key+'.jpg']);
}
exec('convert',['-size',W+'x'+H,'-depth','16','-endian','LSB','gray:-','-strip',dir+'/Height16.png'],{input:height});
