// Generate door and leaded-light PBR maps. Run after timber-maps.mjs.
import {execFileSync as exec} from 'node:child_process';
import {mkdirSync} from 'node:fs';
const clamp=x=>Math.max(0,Math.min(1,x)),byte=x=>Math.round(255*clamp(x));
const ramp=(x,a,b)=>{const q=clamp((x-a)/(b-a)); return q*q*(3-2*q)};
const grain=exec('convert',['work/TimberBaseColor.jpg','-size','1024x512','-depth','8','rgb:-'],{maxBuffer:3e6});
function bake(name,W,H,paint){
 const rgb=Buffer.alloc(W*H*3),orm=Buffer.alloc(rgb.length),normal=Buffer.alloc(rgb.length),relief=Buffer.alloc(W*H*2);
 const h=new Float32Array(W*H);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const k=j*W+i,[r,g,b,ao,rough,height]=paint((i+.5)/W,(j+.5)/H);
   [r,g,b].forEach((c,n)=>rgb[3*k+n]=byte(c/255));
   h[k]=clamp(height);relief.writeUInt16LE(Math.round(h[k]*65535),2*k);
   orm[3*k]=byte(ao);orm[3*k+1]=byte(rough);orm[3*k+2]=byte(height);
 }
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const k=j*W+i;
   const u=(h[k-(i>0)]-h[k+(i<W-1)])*2.8;
   const v=(h[k+(j<H-1)*W]-h[k-(j>0)*W])*2.8;
   const a=.5/Math.hypot(u,v,1);
   normal[k*3]=byte(.5+u*a);normal[k*3+1]=byte(.5+v*a);normal[k*3+2]=byte(.5+a);
 }
 const dir='../dist/'+name+'-PBR/';
 mkdirSync(dir,{recursive:true});
 for(const [key,data] of Object.entries({BaseColor:rgb,Normal_GL:normal,ORH:orm,Height16:relief})){
   const fmt=key==='Height16'?['-endian','LSB','-depth','16','gray:-']:['-depth','8','rgb:-'];
   exec('convert',['-size',W+'x'+H,...fmt,'-strip',dir+key+'.png'],{input:data});
   if(data!==relief)exec('convert',[dir+key+'.png','-sampling-factor','4:4:4','-quality','90','work/'+name+key+'.jpg']);
 }
}
// Eight planks follow the arch. Worn arrises, threshold stains, iron contact shadows.
bake('Door',512,896,(u,v)=>{
 const x=(u-.5)*1.28,y=(1-v)*2.48-.04;
 const t=(x+.61)/.1525,plank=Math.max(0,Math.min(7,Math.floor(t)));
 const edge=Math.abs(t-Math.round(t))*.1525;
 const gx=Math.floor(963-y*302),gy=Math.floor(25+plank*61+(t-plank)*49);
 const k=3*(gx+1024*gy);
 const l=(grain[k]+grain[k+1]+grain[k+2])/765;
 const seam=ramp(edge,.001,.008),bead=ramp(edge,.012,.007)*seam;
 const border=.61-Math.hypot(x,Math.max(0,y-1.66));
 const inset=ramp(border,.005,.082)*ramp(y,.065,.26);
 const strap=Math.hypot(Math.max(0,Math.abs(x+.22)-.375),Math.abs(Math.abs(y-.965)-.505));
 const boss=Math.hypot(x-.39,y-1);
 const shadow=ramp(strap,.071,.029)*.31+ramp(boss,.145,.05)*.14;
 const wear=ramp(boss,.24,.07)*ramp(l,.18,.4);
 const tone=(.78+.22*inset-shadow)*(.48+.52*seam)*[1.03,.92,1.05,1,.92,1.09,.99,.89][plank];
 const shine=bead*19+wear*20;
 return [(grain[k]*1.09+17+shine)*tone,(grain[k+1]*1.04+10+shine*.81)*tone,(grain[k+2]+5+shine*.51)*tone,
   (.62+.38*seam)*(.68+.32*inset)*(1-shadow),.87-.25*l-.14*wear-.11*bead,.18+.42*seam+.045*bead+(l-.35)*.67];
});
// Low uses relief for lead strips. The detailed model already has raised lead.
for(const low of [true,false])bake(low?'Glass':'ClearGlass',512,512,(u,v)=>{
 const x=(u-.5)/.96,y=(v-.5)/.96;
 const a=5.5*x+4.35*y+.5,b=5.5*x-4.35*y+.5;
 const d=Math.min(Math.abs(a-Math.round(a)),Math.abs(b-Math.round(b)));
 const seed=Math.sin(Math.floor(a)*17+Math.floor(b)*73);
 const panel=low?seed:0;
 const cloud=Math.sin(8*x+4*y)+.45*Math.sin(23*x-9*y)+.15*Math.cos(31*y+9*x);
 const band=ramp(y+.57*x+.022*cloud,-.14,-.16)-ramp(y+.57*x+.022*cloud,-.29,-.31);
 const edge=ramp(.5-Math.max(Math.abs(x),Math.abs(y)),0,.08);
 const light=(1.03-.62*y+.12*panel+.065*cloud+band*.27)*(.67+.33*edge);
 const line=low?ramp(d,.047,.025):0, lip=low?ramp(d,.079,.038)*(1-line):0;
 const nick=low?ramp(Math.abs(d-.023),.013,.002):0;
 const glass=[48*light,69*light,91*light];
 const col=glass.map((c,i)=>c*(1-line-.34*lip)+line*[34,32,35][i]+nick*18);
 return [...col,.76+.24*edge-.31*lip,.36+.04*cloud+.38*line+.035*panel,.43+.055*panel+.017*cloud+.012*Math.sin(33*x+27*y)+.41*line-.09*lip];
});
