// Bake a tile-periodic ceramic crown and recessed lime joints, packing height into B.
// This kit has no metallic masonry. glTF metallicFactor stays 0.
import {execFileSync as exec} from 'node:child_process';
import {mkdirSync} from 'node:fs';
const convert=(...args)=>exec('convert',args,{maxBuffer:20e6});
const art=convert('art/terracotta.png','-depth','8','rgb:-');
const clamp=x=>Math.max(0,Math.min(1,x)),fract=x=>x-Math.floor(x),sine=x=>Math.sin(Math.PI*x);
function bake(roof){
 const name=roof?'Tile':'Brick',N=roof?1024:512,L=N*N;
 const base=Buffer.alloc(3*L),normal=Buffer.alloc(3*L),packed=Buffer.alloc(3*L);
 const h=new Float32Array(L),groove=new Float32Array(L),height=Buffer.alloc(L*2);
 const tx=[1,91,180,270,358,448,536,624,713,801,886],ty=[0,120,245,370,496,620,746,878];
 const sample=(x,y,c)=>art[3*(1774*Math.max(0,Math.min(886,y))+Math.max(0,Math.min(1773,x)))+c];
 function tex(x,y,c){
  const i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j;
  return (sample(i,j,c)*(1-s)+sample(i+1,j,c)*s)*(1-t)+(sample(i,j+1,c)*(1-s)+sample(i+1,j+1,c)*s)*t;
 }
 for(let i=0;i<L;i++){
   const x=(i%N+.5)/N,y=(Math.floor(i/N)+.5)/N;
   let u,v,relief,ao;
   if(roof){
     const col=x*10,row=y*7,a=fract(col),b=fract(row),j=Math.floor(col),k=Math.floor(row);
     u=tx[j]+(tx[j+1]-tx[j])*a;v=ty[k]+(ty[k+1]-ty[k])*b;
     const crest=Math.pow(sine(a),.80),course=fract(row+.112*crest-.002);
     const edge=clamp(course/.076)*clamp((1-course)/.035);
     relief=.10+.49*crest+.245*course*edge+.082*edge;
     ao=(1-crest)**3*.27+(1-edge)*.19;
   }else{
     u=906+x*860;v=3+y*832;
     const line=y*12,b=fract(line),a=fract(x*4+(Math.floor(line)%2?.0:.47));
     const margin=Math.min(Math.min(b,1-b),Math.min(a,1-a)*3.11);
     const grout=clamp((margin-.007)/.115);
     relief=.21+.52*grout**.64+.04*sine(a)*sine(b);ao=.27*(1-grout);
   }
   let l=0;
   const fadeX=clamp(Math.min(x,1-x)*N/5),fadeY=clamp(Math.min(y,1-y)*N/5);
   for(let c=0;c<3;c++){
     let val=tex(u,v,c);
     if(fadeX<1)val=val*(.5+.5*fadeX)+tex(roof?887-u:2672-u,v,c)*(.5-.5*fadeX);
     if(fadeY<1)val=val*(.5+.5*fadeY)+tex(u,roof?878-v:838-v,c)*(.5-.5*fadeY);
     l+=val/3;
     base[3*i+c]=Math.round(255*clamp((val*(roof?[.96,1.02,1.0]:[.95,.96,.99])[c]+(roof?4:1))/255));
   }
   h[i]=clamp(relief+(l-120)*(roof?.00062:.00068));groove[i]=ao;
 }
 // Wrapped central differences follow the GL tangent-space convention.
 for(let pass=0;pass<2;pass++){
  const orig=h.slice();
  for(let i=0;i<L;i++){
   const x=i%N,y=i-x;
   h[i]=(4*orig[i]+orig[y+(x+1)%N]+orig[y+(x+N-1)%N]+orig[(i+N)%L]+orig[(i+L-N)%L])/8;
  }
 }
 for(let i=0;i<L;i++){
   const x=i%N,y=i-x,k=roof?8.9:2.25;
   const a=(h[y+(x+N-1)%N]-h[y+(x+1)%N])*k,b=(h[(i+N)%L]-h[(i+L-N)%L])*k;
   const m=Math.hypot(a,b,1);
   for(const [j,q] of [a,b,1].entries())normal[3*i+j]=Math.round(127.5*(1+q/m));
   packed[3*i]=Math.round(255*(1-groove[i]));
   packed[3*i+1]=Math.round(255*clamp((roof?.87:.91)-(h[i]-.48)*.16+.10*groove[i]));
   packed[3*i+2]=Math.round(255*h[i]);height.writeUInt16LE(Math.round(h[i]*65535),2*i);
 }
 const folder='../dist/'+name+'-PBR';mkdirSync(folder,{recursive:true});
 for(const [key,bytes] of Object.entries({BaseColor:base,Normal_GL:normal,ORH:packed})){
   const f=folder+'/'+key+'.png';
   exec('convert',['-size',N+'x'+N,'-depth','8','rgb:-','-strip',f],{input:bytes});
   convert(f,'-sampling-factor','4:4:4','-quality','94','work/'+name+key+'.jpg');
 }
 exec('convert',['-size',N+'x'+N,'-depth','16','-endian','LSB','gray:-','-strip',folder+'/Height16.png'],{input:height});
}
bake(true);bake(false);
convert('../dist/Stone-PBR/AO.png','../dist/Stone-PBR/Roughness.png','../dist/Stone-PBR/Height16.png','-channel','RGB','-combine','-depth','8','-sampling-factor','4:4:4','-quality','94','work/StoneORH.jpg');
