// node src/bake-distant.mjs (Node + ImageMagick). Orthographic CPU
// z-buffer, unlit base colour × COLOR_0. No browser, lights or shadows.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {assemble} from '../dist/kit-parts.js';
import {surface} from '../dist/kit-export.js';
import {info} from '../dist/stone.js';
import {cells,pixels,pad} from '../dist/kit-atlas.js';
const file=n=>new URL('../dist/'+n,import.meta.url);
const source=Uint8Array.from(readFileSync(file('Liora-House-PBR.glb'))).buffer;
const {doc,offset}=info(source),textures=new Map();
const convert=(input,...args)=>execFileSync('convert',['-',...args],{input,maxBuffer:32<<20});
function texture(name){
 const index=doc.materials.find(m=>m.name===surface(name))?.pbrMetallicRoughness.baseColorTexture?.index;
 if(index===undefined)return;
 if(!textures.has(index)){
   const image=doc.images[doc.textures[index].source],v=doc.bufferViews[image.bufferView];
   const input=new Uint8Array(source,offset+v.byteOffset,v.byteLength);
   const [w,h]=String(convert(input,'-format','%w %h','info:')).split(' ').map(Number);
   textures.set(index,{w,h,data:convert(input,'-depth','8','rgb:-')});
 }
 return textures.get(index);
}
const out=Buffer.alloc(pixels*pixels*4),AA=3;
const linear=Array.from({length:256},(_,i)=>i<11?i/3294.6:((i/255+.055)/1.055)**2.4);
const srgb=c=>Math.min(255,Math.round(255*(c<.0031308?12.92*c:1.055*c**(1/2.4)-.055)));
function bake({list,w,h,dx,dy,x,y}){
 const width=dx*AA,height=dy*AA;
 const depth=new Float32Array(width*height).fill(-Infinity),data=new Float32Array(depth.length*4);
 for(const m of assemble(list).children){
   const tex=texture(m.name),g=m.geometry,{position:p,uv,color}=g.attributes;
   const point=i=>[(p.getX(i)/w+.5)*width,(1-p.getY(i)/h)*height,p.getZ(i),uv.getX(i),uv.getY(i),color.getX(i),color.getY(i),color.getZ(i)];
   for(let j=0;j<g.index.count;j+=3){
     const [a,b,c]=[0,1,2].map(k=>point(g.index.getX(j+k)));
     const u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1],det=u*t-s*v;
     if(Math.abs(det)<1e-7)continue;
     const low=k=>Math.max(0,Math.floor(Math.min(a[k],b[k],c[k])));
     const high=k=>Math.ceil(Math.max(a[k],b[k],c[k]));
     const right=Math.min(width,high(0)),bottom=Math.min(height,high(1));
     for(let iy=low(1);iy<bottom;iy++)for(let ix=low(0);ix<right;ix++){
       const X=ix+.5-a[0],Y=iy+.5-a[1],f=(X*t-Y*s)/det,l=(Y*u-X*v)/det;
       if(f<0||l<0||f+l>1)continue;
       const mix=k=>a[k]*(1-f-l)+b[k]*f+c[k]*l;
       const i=iy*width+ix,z=mix(2);
       if(z<=depth[i])continue;
       depth[i]=z;
       const wrap=(n,size)=>Math.floor((n-Math.floor(n))*size);
       const pixel=tex?3*(wrap(mix(3),tex.w)+tex.w*wrap(mix(4),tex.h)):0;
       for(let k=0;k<3;k++)data[i*4+k]=mix(5+k)*(tex?linear[tex.data[pixel+k]]:1);
       data[i*4+3]=m.name==='glass'?64:255;
     }
   }
 }
 // Fill uncovered borders of triangular silhouettes with their own
 // nearest rendered samples before downsampling and extruding the cell.
 const queue=[];
 for(let i=0;i<depth.length;i++)if(isFinite(depth[i]))queue.push(i);
 if(!queue.length)throw Error('empty '+list[0].id);
 for(let j=0;j<queue.length;j++){
   const i=queue[j];
   for(const d of [-1,1,width,-width]){
     const k=i+d;
     if(depth[k]!==-Infinity||Math.abs(i%width-k%width)>1)continue;
     depth[k]=0;queue.push(k);
     for(let q=0;q<4;q++)data[k*4+q]=data[i*4+q];
   }
 }
 for(let j=-pad;j<dy+pad;j++)for(let i=-pad;i<dx+pad;i++){
   const dest=4*((y+j)*pixels+x+i);
   const start=AA*(Math.max(0,Math.min(i,dx-1))+width*Math.max(0,Math.min(j,dy-1)));
   for(let k=0;k<4;k++){
     let a=0;
     for(let t=0;t<AA;t++)for(let u=0;u<AA;u++)a+=data[4*(start+t*width+u)+k];
     out[dest+k]=k===3?Math.round(a/AA**2):srgb(a/AA**2);
   }
 }
}
for(const c of cells.values())bake(c);
const image=execFileSync('convert',['-size',pixels+'x'+pixels,'-depth','8','rgba:-','-quality','94','webp:-'],{input:out,maxBuffer:16<<20});
writeFileSync(file('kit-distant.webp'),image);
console.log(cells.size,'cells',image.length,'bytes');
