import fs from 'node:fs';
fs.mkdirSync("../dist/Stone-PBR",{recursive:true});
import {execFileSync as exe} from 'node:child_process';
const cv=(...a)=>exe('convert',a,{maxBuffer:4e7});
const color='art/stone.png',atlas='art/infill.png';
let n=1254;
const raw=cv(color,'-depth','8','rgb:-');
const f='../dist/Stone-PBR/';
function quilt(A,w,h,blend){
 // Build a periodic tile along one axis using a minimum-error overlap path.
 const W=w-blend, out=Buffer.alloc(W*h*3), trace=new Int8Array(blend*h);
 let dp=Array(blend).fill(0);
 for(let y=0;y<h;y++){
 let row=[];
 for(let x=0;x<blend;x++){
 const i=(y*w+x)*3,k=i+W*3;
 let cost=0;
 for(let c=0;c<3;c++)cost+=(A[i+c]-A[k+c])**2;
 let p=x;
 for(let t=Math.max(0,x-2);t<=Math.min(blend-1,x+2);t++)if(dp[t]+7*Math.abs(t-x)<dp[p]+7*Math.abs(p-x))p=t;
 trace[y*blend+x]=p-x;
 row.push(dp[p]+cost+Math.abs(x-p)*7+(x<6||x>blend-7?1e5:0));
 }
 dp=row;
 }
 let x=dp.indexOf(Math.min(...dp));
 for(let y=h-1;y>=0;y--){
 for(let t=0;t<W;t++){
 let i=(w*y+t)*3,j=(t*h+y)*3,r=clamp((x-t+3)/6);
 for(let c=0;c<3;c++) out[j+c]=Math.round(A[i+c]*(1-r)+(r?A[i+c+3*W]*r:0));
 }
 x+=trace[y*blend+x];
 }
 return out;
}
function clamp(x){return Math.min(1,Math.max(0,x))}
let l=106,b=quilt(quilt(raw,n,n,l),n,n-l,l);n-=l;
function put(buf,W,path,ch='rgb',depth=8){
 const opt=depth===16?['-endian','LSB']:[];
 exe('convert',['-size',W+'x'+W,'-depth',depth+'',...opt,ch+':-','-strip',path],{input:buf,maxBuffer:3e7})
}
put(b,n,'work/quilt.png');
cv('work/quilt.png','-resize','1024x1024!',f+'BaseColor.png');
cv(atlas,'-resize','1024x1024!','-sampling-factor','4:4:4','-quality','92','work/infill.jpg');
for(const k of [0,1,2])cv('work/src'+k+'.jpg','-resize',k===0?'1024x1024':'512x512','-quality','90','work/m'+k+'.jpg')
function bake(input,N,stone){
 let rgb=cv(input,'-depth','8','rgb:-'), L=N*N;
 const arr=fn=>Float32Array.from({length:L},(_,i)=>fn(i));
 const lum=arr(i=>(rgb[i*3]*.25+rgb[i*3+1]*.64+rgb[i*3+2]*.11)/255);
 function blur(a,r,p=2){
 for(let j=0;j<2*p;j++){
 let res=new Float32Array(L);
 for(let y=0;y<N;y++){
 let s=0,i=y*N;
 for(let t=-r;t<=r;t++)s+=a[i+(t+N)%N];
 for(let x=0;x<N;x++){
 res[x*N+y]=s/(2*r+1);
 s+=a[i+(x+r+1)%N]-a[i+(x+N-r)%N];
 }
 }
 a=res;
 }
 return a;
 }
 const small=blur(lum,1),mid=blur(lum,6),broad=blur(lum,22);
 let relief=arr(i=>clamp((small[i]-.26)*2.4+(small[i]-broad[i])*1.85));
 const soft=blur(relief,2), large=blur(relief,6);
 const H=arr(i=>clamp(.07+soft[i]*.49+relief[i]*.12+large[i]*.19+(small[i]-mid[i])*.21+(lum[i]-small[i])*.11+.105*mid[i]));
 let norm=Buffer.alloc(L*3),orm=Buffer.alloc(L*3),height=Buffer.alloc(L*2),ao=Buffer.alloc(L),rough=Buffer.alloc(L);
 for(let i=0;i<L;i++){
 let x=i%N,y=i-x;
 let dx=(H[y+(x+N-1)%N]-H[y+(x+1)%N])*3.65,dy=(H[(i+N)%L]-H[(i+L-N)%L])*3.65;
 let m=Math.hypot(1,dx,dy);
 for(let [j,v] of [dx,dy,1].entries())norm[3*i+j]=Math.round(127.5*(1+v/m));
 orm[3*i]=ao[i]=Math.round(255*clamp(.998-.21*(1-relief[i])**2-.32*Math.max(0,large[i]-H[i])));
 orm[3*i+1]=rough[i]=Math.round(255*clamp(.81+.115*(1-relief[i])+.18*(.63-lum[i])+.11*(mid[i]-lum[i])));
 height.writeUInt16LE(Math.round(H[i]*65535),i*2);
 }
 put(norm,N,f+'Normal_GL.png');put(orm,N,f+'ORM.png');put(ao,N,f+'AO.png','gray');put(rough,N,f+'Roughness.png','gray');put(height,N,f+'Height16.png','gray',16);
 for(const a of ['Normal_GL','ORM','BaseColor'])cv(f+a+'.png','-sampling-factor','4:4:4','-quality',a==='ORM'?'92':'95','work/'+a+'.jpg')
}
bake(f+'BaseColor.png',1024,true);
