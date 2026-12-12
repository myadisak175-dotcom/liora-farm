// Use the parallax-adjusted stone UVs for every moss sample. The two fields
// are shared by all instances, including the individual detailed arch blocks.
import * as T from './lib/three.mjs';
import {stoneImages,materials} from './stone.js?v=10';
export const mossDefaults=Object.freeze({amount:.42,spread:.45,thickness:.53,moisture:.38,tint:'#798848'});
const images={};
export function field(part){
 return images[part]??=new Promise((resolve,reject)=>{
  const img=new Image();
  img.onload=()=>resolve(img);
  img.onerror=()=>{delete images[part];reject(Error('Moss field unavailable'))};
  img.src='./'+(part==='stone'?'Stone':'CutStone')+'Moss.jpg?v=1';
 });
}
export async function mossLayer(part){
 const texture=new T.Texture(await field(part));
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.flipY=false;texture.needsUpdate=true;
 const uniforms={mossMap:{value:texture},growth:{value:new T.Vector4()},mossTint:{value:new T.Color()}};
 function set({amount,spread,thickness,moisture,tint}){
   uniforms.growth.value.set(amount,spread,thickness,moisture);
   uniforms.mossTint.value.set(tint);
 }
 set(mossDefaults);
 return {uniforms,set};
}
export const mossUniforms=`
 uniform sampler2D mossMap;
 uniform vec4 growth;
 uniform vec3 mossTint;
`;
export const mossSample=`
 vec3 mossData=textureGrad(mossMap,lioraUV,lioraX,lioraY).rgb;
 float mossGate=.98-.88*growth.x;
 float mossCover=smoothstep(mossGate-.077,mossGate+.077,mossData.r+.33*growth.y*mossData.g)
    *smoothstep(.04,.32,mossData.g)*smoothstep(0.,.09,growth.x);
 float mossLight=(.29+1.42*mossData.b*mossData.b)*(1.-.36*growth.w);
 sampledDiffuseColor.rgb=mix(sampledDiffuseColor.rgb,mossTint*mossLight,mossCover);
`;
export const mossNormal=`
 vec2 delta=vec2(1./1024.,0.);
 vec2 bumps=vec2(mossData.b-textureGrad(mossMap,lioraUV+delta,lioraX,lioraY).b,
                 textureGrad(mossMap,lioraUV+delta.yx,lioraX,lioraY).b-mossData.b);
 mapN=normalize(mix(mapN,vec3(bumps*3.6,1.),mossCover*growth.z));
`;
// The CPU version is used only for 2D fallback and portable GLB downloads.
// The normal map remains in glTF tangent space. ORH retains the height channel.
const sat=x=>Math.min(1,Math.max(0,x));
function smooth(x){const q=sat(x);return q*q*(3-2*q)}
const byte=x=>Math.min(255,Math.max(0,Math.round(x)));
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
const srgb=Uint8Array.from({length:4096},(_,i)=>byte(255*(i<13?12.92*i/4095:1.055*(i/4095)**(1/2.4)-.055)));
export function blend(data,k,mask,w,p){
 if(!p.amount)return;
 const gate=.98-.88*p.amount,fade=smooth(p.amount/.09);
 const tint=new T.Color(p.tint).toArray();
 const step=Math.max(1,Math.round(w/1024));
 for(let j=0;j<data.length;j+=4){
   const g=mask[j+1]/255,b=mask[j+2]/255;
   const a=smooth((mask[j]/255+.33*p.spread*g-gate+.077)/.154)*smooth((g-.04)/.28)*fade;
   if(!a)continue;
   if(k===0){
     const light=(.29+1.42*b*b)*(1-.36*p.moisture);
     for(let c=0;c<3;c++)data[j+c]=srgb[Math.round(4095*sat(linear[data[j+c]]*(1-a)+a*tint[c]*light))];
   }else if(k===1){
     const f=a*p.thickness;
     const u=j/4%w+step>=w?j+4*(step-w):j+4*step;
     const v=(j+w*4*step)%data.length;
     const x=(data[j]/127.5-1)*(1-f)+f*3.6*(b-mask[u+2]/255);
     const y=(data[j+1]/127.5-1)*(1-f)+f*3.6*(mask[v+2]/255-b);
     const z=(data[j+2]/127.5-1)*(1-f)+f;
     const scale=127.5/Math.hypot(x,y,z);
     data[j]=byte(127.5+x*scale);data[j+1]=byte(127.5+y*scale);data[j+2]=byte(127.5+z*scale);
   }else{
     data[j+1]=byte(data[j+1]*(1-a)+a*255*(.96-.54*p.moisture));
     data[j+2]=byte(data[j+2]+a*p.thickness*(.10+.26*b)*255);
   }
 }
}
export async function mossBake(buffer,p){
 if(!p.amount)return [];
 const result=[],canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 for(const part of ['stone','ashlar']){
   const maps=stoneImages(buffer,materials[part]);
   const w=canvas.width=canvas.height=part==='stone'?1024:2048;
   ctx.drawImage(await field(part),0,0,w,w);
   const mask=ctx.getImageData(0,0,w,w).data;
   for(const [k,map] of maps.entries()){
     const bmp=await createImageBitmap(map);
     ctx.drawImage(bmp,0,0,w,w);bmp.close();
     const pixels=ctx.getImageData(0,0,w,w);
     blend(pixels.data,k,mask,w,p);
     ctx.putImageData(pixels,0,0);
     const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
     if(!jpeg)throw Error('Moss JPEG failed');
     result.push({part,k,bytes:new Uint8Array(await jpeg.arrayBuffer())});
   }
 }
 canvas.width=canvas.height=1;
 return result;
}
