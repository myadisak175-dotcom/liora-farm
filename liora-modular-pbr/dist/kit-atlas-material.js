// Opaque, lit albedo. Atlas alpha is glass coverage (255 wall, 64 glass),
// never opacity. Clamp the mip footprint to the extruded border.
import * as T from './lib/three.mjs';
import {pixels,pad} from './kit-atlas.js?v=1';
export async function atlasMaterial(){
 const map=await new T.TextureLoader().loadAsync(new URL('./kit-distant.webp?v=1',import.meta.url).href);
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.83,side:T.DoubleSide});
 const night={value:0};
 material.userData.night=night;
 material.onBeforeCompile=shader=>{
   shader.uniforms.uNight=night;
   shader.fragmentShader='uniform float uNight;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
       vec2 dx=dFdx(vMapUv), dy=dFdy(vMapUv);
       float limit=${(pad*.5/pixels).toFixed(8)};
       float k=min(1.0,limit/max(1e-8,max(length(dx),length(dy))));
       vec4 cell=textureGrad(map,vMapUv,dx*k,dy*k);
       diffuseColor.rgb *= cell.rgb;
       totalEmissiveRadiance += uNight * clamp((1.-cell.a)*255./191.,0.,1.) * cell.rgb * vec3(12.,2.8,.44);
     `);
 };
 return material;
}
// glTF needs a separate emissive image. Only split it during download.
export async function atlasImages(material,night){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=pixels;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(material.map.image,0,0);
 const img=ctx.getImageData(0,0,pixels,pixels),a=img.data;
 const png=async()=>new Uint8Array(await (await new Promise(resolve=>canvas.toBlob(resolve))).arrayBuffer());
 const result={color:await png()};
 if(night){
   for(let i=0;i<a.length;i+=4){
     const f=((255-a[i+3])/191)**(1/2.2);
     for(let j=i;j<i+3;j++)a[j]=Math.round(a[j]*f);
     a[i+3]=255;
   }
   ctx.putImageData(img,0,0);result.glow=await png();
 }
 return result;
}
