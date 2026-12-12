import {execFileSync as exec} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {panels} from './lime-layout.mjs';
const N=1024,L=N*N;
const art=exec('convert',['art/limewash.jpg','-resize','1024x1024!','-depth','8','rgb:-'],{maxBuffer:4*L});
const rgb=()=>Buffer.alloc(3*L);
const fresh=rgb(),ruin=rgb(),lived=rgb(),orm=rgb(),normal=rgb(),height=Buffer.alloc(2*L),h=new Float32Array(L);
const clamp=x=>Math.min(1,Math.max(0,x)),byte=x=>Math.round(clamp(x/255)*255);
let seed=73;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
const field=Float32Array.from({length:256*256},()=>random());
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
 const row=b=>field[(b&255)*256+(i&255)]*(1-u)+field[(b&255)*256+((i+1)&255)]*u;
 return row(j)*(1-v)+row(j+1)*v;
}
// Distances to the visible edges of the rails, diagonal braces and studs.
// Each layout has its own local coordinates, shared by both LODs.
function joints(k,x,y){
 const a=Math.abs(x);
 if(k===3){
   return Math.min(y-.18,3.46-1.074*a-y,Math.abs(y-1.75)-.068,Math.abs(x-.79*Math.round(x/.79))-.066,
     a>.79&&a<2.3?Math.abs(2.54-1.054*a-y)/1.46-.055:5);
 }
 if(k===4)return Math.min(y-.19,1.39-a*1.13-y,a-.07);
 const rail=Math.min(y-.174,Math.abs(y-.91)-.066,Math.abs(y-2.59)-.087,3.16-y,1.046-a);
 if(y>2.59||y<.91&&k!==1)return Math.min(rail,a-.069);
 if(k===1)return Math.min(rail,y<.91?Math.abs(y-.2-(1.037-a)*.906)/1.35-.06:Math.abs(a-.728)-.055);
 return Math.min(rail,Math.abs(y-1.748-(k===2?a*Math.sign(y-1.748):x)*.727)/1.236-.082);
}
for(const [k,[ox,oy,W,H]] of panels.entries()){
 const w=W-12,vh=H-12;
 const width=[2.26,2.26,2.26,6.62,2.52][k],high=[3.34,3.34,3.34,3.535,3.14][k];
 const cracks=new Float32Array(W*H);
 function fissure(u,v,dx,dy,length,opacity){
   let x=u*w,y=(1-v)*vh;
   for(let i=0;i<length;i++){
     if(i%6===0)dx+=random()*.49-.24;
     const t=1-i/length;
     if(i===Math.floor(length*.46)&&length>32)fissure(x/w,1-y/vh,-dx-.42,dy*.38,Math.floor(length*.33),.56*opacity);
     for(let j=Math.floor(x)-1;j<=x+2;j++)for(let b=Math.floor(y)-1;b<=y+2;b++){
       if(j<0||j>=w||b<0||b>=vh)continue;
       cracks[b*W+j]=Math.max(cracks[b*W+j],opacity*clamp(1.22-Math.hypot(j-x,b-y))*(.43+.57*t));
     }
     x+=dx+(random()-.5)*.73;y+=dy+(random()-.5)*.81;
   }
 }
 if(k<3){
   fissure(.055,.72,.81,.45,77,.96);fissure(.932,.313,-.72,-.83,62,.85);
   fissure(.79,.254,.44,.83,45,.77);fissure(.43,.713,-.4,.92,47,.83);
   fissure(.076,.09,.73,-.62,39,.86);fissure(.58,.933,.56,.78,46,.72);
 }else{
   fissure(.398,.54,-.48,.85,57,1);fissure(.65,.47,.48,.85,49,1);fissure(.21,.062,.62,-.89,44,.84);
 }
 for(let j=0;j<vh;j++)for(let i=0;i<w;i++){
   const u=(i+.5)/w,v=1-(j+.5)/vh,x=(u-.5)*width,y=v*high;
   const X=x+10*k+7,Y=y+5*k+3;
   const f=noise(5*X,5*Y)*.52+noise(20*X,20*Y)*.32+noise(64*X,75*Y)*.16;
   const fleck=noise(50*X,8*Y),run=noise(12*X,1.35*Y)*.68+noise(49*X,.93*Y)*.32;
   const d=Math.max(0,joints(k,x,y)),contact=Math.exp(-d*21),damp=Math.exp(-d*5.9);
   const t=3*((Math.floor([5,42,192,123,33][k]+j*[1.53,1.6,1.36,1.88,2.26][k]))*N+Math.floor([36,215,353,19,78][k]+i*[2.4,2.22,1.97,1.43,2.73][k]));
   const l=.28*art[t]+.56*art[t+1]+.16*art[t+2];
   const nick=clamp((203-l)/44),fract=cracks[j*W+i];
   const under=clamp((run*.65+f*.35-.36)*2.1)*damp;
   const patch=clamp((.39-f+.159*damp+.16*nick)*7.8);
   const leak=clamp((run+.36*fleck-.83)*2.4)*(.31+.69*damp);
   const moss=clamp((.383-f+.24*damp-.04*noise(X,Y))*4.3)*clamp((.5-y)*2+.36*damp);
   const patina=under*43+leak*49+patch*41+fract*112+nick*28+moss*30;
   const grain=(f-.5)*17+(l-217)*.61;
   const idx=(j+oy+6)*N+i+ox+6;
   for(let c=0;c<3;c++){
     const clean=[227,216,194][c]+grain*.63+nick*13-contact*18;
     const old=[203,192,166][c]+grain*1.32-contact*23-patina*[1.04,.99,.88][c]+moss*[-13,6,-1][c]+patch*[-2,-1,7][c];
     fresh[3*idx+c]=byte(clean);ruin[3*idx+c]=byte(old);
     lived[3*idx+c]=byte((fresh[3*idx+c]+ruin[3*idx+c])*.5);
   }
   h[idx]=clamp(.55+grain*.0048-.17*patch-.25*nick-.31*fract-.08*contact);
   height.writeUInt16LE(Math.round(h[idx]*65535),2*idx);
   orm[3*idx]=byte(255-58*contact-25*damp-29*nick-55*fract);
   orm[3*idx+1]=byte(229+12*patch+15*nick-14*under);
   orm[3*idx+2]=byte(h[idx]*255);
 }
 for(let y=0;y<vh;y++)for(let x=0;x<w;x++){
   const i=(y+oy+6)*N+ox+6+x;
   const a=1.65*(h[x===0?i:i-1]-h[x===w-1?i:i+1]),b=1.65*(h[y===vh-1?i:i+N]-h[y===0?i:i-N]),m=Math.hypot(a,b,1);
   normal[3*i]=byte(127.5*(1+a/m));normal[3*i+1]=byte(127.5*(1+b/m));normal[3*i+2]=byte(127.5*(1+1/m));
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   if(x>=6&&x<W-6&&y>=6&&y<H-6)continue;
   const i=(oy+y)*N+ox+x,j=(oy+Math.max(6,Math.min(H-7,y)))*N+ox+Math.max(6,Math.min(W-7,x));
   for(const arr of [fresh,lived,ruin,orm,normal])for(let c=0;c<3;c++)arr[3*i+c]=arr[3*j+c];
   height.writeUInt16LE(height.readUInt16LE(j*2),i*2);
 }
}
const dir='../dist/Lime-PBR';mkdirSync(dir,{recursive:true});
for(const [name,data] of Object.entries({Fresh:fresh,BaseColor:lived,Abandoned:ruin,ORH:orm,Normal_GL:normal})){
 const f=dir+'/'+name+'.png';
 exec('convert',['-size','1024x1024','-depth','8','rgb:-','-strip',f],{input:data});
 const variant=['Fresh','Abandoned'].includes(name);
 exec('convert',[f,'-sampling-factor','4:4:4','-quality',variant?'93':name==='BaseColor'?'88':'81',(variant?'../dist/':'work/')+'Lime'+name+'.jpg']);
}
exec('convert',['-size','1024x1024','-depth','16','-endian','LSB','gray:-','-strip',dir+'/Height16.png'],{input:height});
