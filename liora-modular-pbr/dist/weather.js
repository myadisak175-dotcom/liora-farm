// Weathering is a nondestructive layer over the user's eight material settings.
// Limewash is blended in sRGB, secondary materials use subtle patina tints.
const patina={door:[.77,.81,.83],glass:[.73,.78,.85],wood:[.72,.77,.82],stone:[.77,.81,.75],roof:[.77,.79,.85],chimney:[.76,.8,.82],ashlar:[.75,.81,.78]};
export function appearance(part,p,age=.5){
 if(age===.5)return p;
 const worn=Math.max(0,2*age-1),fresh=Math.max(0,1-2*age);
 if(part==='lime')return {...p,normal:Math.min(3.5,p.normal*(1+.42*worn-.72*fresh)),ao:p.ao*(1-.59*fresh),depth:p.depth*(1-.75*fresh)};
 const tint='#'+patina[part].map((c,i)=>{
   const n=parseInt(p.tint.slice(i*2+1,i*2+3),16);
   return Math.round(n*(1-(1-c)*worn)).toString(16).padStart(2,'0');
 }).join('');
 return {...p,tint,normal:p.normal*(1-.17*fresh),ao:p.ao*(1-.27*fresh),rough:p.rough*(1-.12*fresh)};
}
// Keep one GPU texture regardless of how many looks are tried.
let loading,images,surface,shown;
export function loadLime(){
 if(!loading)loading=Promise.all(['Fresh','Abandoned'].map(async name=>{
   const img=new Image();img.src='./Lime'+name+'.jpg?v=7';await img.decode();return img;
 })).then(arr=>images=arr).catch(e=>{loading=null;throw e});
 return loading;
}
export function mixedLime(age){
 if(!images)return null;
 if(!surface){
   surface=document.createElement('canvas');surface.width=surface.height=1024;
 }
 if(shown!==age){
   const ctx=surface.getContext('2d',{alpha:false});
   ctx.globalAlpha=1;ctx.drawImage(images[0],0,0);
   ctx.globalAlpha=age;ctx.drawImage(images[1],0,0);ctx.globalAlpha=1;
   shown=age;
 }
 return surface;
}
export async function limeJpeg(age){
 if(age===.5)return;
 await loadLime();
 const blob=await new Promise(resolve=>mixedLime(age).toBlob(resolve,'image/jpeg',.94));
 if(!blob)throw Error('Cannot encode limewash');
 return new Uint8Array(await blob.arrayBuffer());
}
