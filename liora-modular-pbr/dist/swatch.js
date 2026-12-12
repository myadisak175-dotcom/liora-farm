import {blend,field} from './moss.js?v=10';
import {loadLime} from './weather.js?v=10';
// A lit sample for browsers where WebGL is unavailable, using the actual embedded GLB maps.
import {stoneImages,materials} from './stone.js?v=10';
export async function swatch(buffer,canvas,name){
 const maps=await Promise.all(stoneImages(buffer,name).map(async blob=>{
   const bitmap=await createImageBitmap(blob),temp=document.createElement('canvas');
   temp.width=temp.height=768;
   const ctx=temp.getContext('2d');ctx.drawImage(bitmap,0,0,768,768);bitmap.close();
   return ctx.getImageData(0,0,768,768).data;
 }));
 const [rgb,n,orm]=maps;
 let mask,previous;
 if(name===materials.stone||name===materials.ashlar||name===materials.chimney){
   const temp=document.createElement('canvas');temp.width=temp.height=768;
   const c=temp.getContext('2d');c.drawImage(await field(name===materials.stone?'stone':'ashlar'),0,0,768,768);
   mask=c.getImageData(0,0,768,768).data;
 }
 const source=mask?maps.map(a=>a.slice()):null; const ctx=canvas.getContext('2d');
 const worn=name===materials.lime?(await loadLime()).map(img=>{
   const c=document.createElement('canvas');c.width=c.height=768;
   const t=c.getContext('2d');t.drawImage(img,0,0,768,768);return t.getImageData(0,0,768,768).data;
 }):null;
 const lut=Array.from({length:256},(_,i)=>(i/255)**2.2);
 const gamma=Uint8Array.from({length:4096},(_,i)=>Math.round(255*(i/4095)**(1/2.2)));
 return (p,angle,tilt,moss)=>{
   if(mask&&previous!==JSON.stringify(moss)){
     maps.forEach((a,k)=>{a.set(source[k]);blend(a,k,mask,768,moss)});
     previous=JSON.stringify(moss);
   }
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   const res=Math.min(1.4,800/Math.max(w,h)),W=canvas.width=Math.round(w*res),H=canvas.height=Math.round(h*res);
   const im=ctx.createImageData(W,H),data=im.data;
   const color=[1,3,5].map(i=>lut[parseInt(p.tint.slice(i,i+2),16)]);
   const rad=angle*Math.PI/180,lx=Math.sin(rad)*.855,ly=.519,lz=Math.cos(rad)*.855;
   const scale=(worn?225:768)/(Math.max(W,H)*p.size*.98);
   const hx=lx/Math.sqrt(2+2*lz),hy=ly/Math.sqrt(2+2*lz),hz=(lz+1)/Math.sqrt(2+2*lz);
   const scaleX=name===materials.roof?scale*p.size:name===materials.wood?scale/2:scale;
   const xmap=Int32Array.from({length:W},(_,x)=>Math.floor((x-W/2)*scaleX+(worn?128:384)+768*4)%768);
   for(let y=0,i=0;y<H;y++){
     const row=Math.floor((y-H/2)*scale+(worn?216:384)+768*4)%768*768;
     for(let x=0;x<W;x++,i+=4){
       const base=row+xmap[x];
       let j=4*base;
       if(p.depth>0){
         const ray=tilt*p.depth*768,ux=xmap[x];
         const sample=t=>4*(row+(ux+768-Math.round(ray*t))%768);
         let gap=1-orm[j+2]/255;
         for(let step=1;step<=8;step++){
           const t=step/8;
           j=sample(t);
           const next=1-orm[j+2]/255-t;
           if(next<=0){j=sample(t+next/Math.max(1e-6,gap-next)/8);break}
           gap=next;
         }
       }
       const a=(n[j]-127.5)*p.normal,b=(n[j+1]-127.5)*p.normal,c=n[j+2]-127.5;
       const m=1/Math.sqrt(a*a+b*b+c*c+1e-6);
       const diff=Math.max(0,(a*lx+b*ly+c*lz)*m);
       const oc=1-(1-orm[j]/255)*p.ao;
       const d=(.39+diff*1.25)*oc;
       const r=Math.max(.08,orm[j+1]/255*p.rough),r4=r*r*r*r;
       const nh=Math.max(0,(a*hx+b*hy+c*hz)*m);
       const spec=diff*.016*r4/((nh*nh*(r4-1)+1)**2);
       for(let k=0;k<3;k++)data[i+k]=gamma[Math.min(4095,Math.floor((lut[worn?Math.round(worn[0][j+k]*(1-p.age)+worn[1][j+k]*p.age):rgb[j+k]]*color[k]*d+spec)*4095))];
       data[i+3]=255;
     }
   }
   ctx.putImageData(im,0,0);
 };
}
