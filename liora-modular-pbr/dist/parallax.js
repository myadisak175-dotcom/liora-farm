// For both Liora houses, metallicFactor=0 frees the blue ORM channel for height.
// Only the eight dedicated nonmetal materials use this program.
import {mossUniforms,mossSample,mossNormal} from './moss.js?v=10';
import {ShaderChunk} from './lib/three.mjs';
export const reliefGLSL=`
uniform float lioraDepth;
vec2 reliefUV(vec2 uv,vec3 viewPos,vec3 faceNormal,sampler2D field){
  vec2 ux=dFdx(uv),uy=dFdy(uv);
  vec3 vx=dFdx(-viewPos),vy=dFdy(-viewPos);
  vec3 N=normalize(faceNormal)*(gl_FrontFacing?1.:-1.);
  vec3 T=cross(vy,N)*ux.x+cross(N,vx)*uy.x;
  vec3 B=cross(vy,N)*ux.y+cross(N,vx)*uy.y;
  float d=max(dot(T,T),dot(B,B));
  float dist=length(viewPos);
  vec3 V=viewPos/max(dist,0.0001);
  float nz=abs(dot(N,V));
  float depth=lioraDepth*(1.0-smoothstep(10.,24.,dist))*smoothstep(.045,.22,nz);
  if(depth<=.00001||d<1.e-22)return uv;
  vec2 ray=vec2(dot(T,V),dot(B,V))*inversesqrt(d)/max(nz,.36);
  vec2 stepUV=ray*depth/8.;
  vec2 at=uv;
  float gap=1.-textureGrad(field,at,ux,uy).b;
  for(int i=1;i<=8;++i){
    at-=stepUV;
    float nextGap=1.-textureGrad(field,at,ux,uy).b-float(i)*.125;
    if(nextGap<=0.)return at+stepUV*clamp(-nextGap/max(gap-nextGap,1.e-5),0.,1.);
    gap=nextGap;
  }
  return at;
}`;
export function installRelief(mat,moss){
 const depth={value:mat.userData.parallax??0};
 mat.onBeforeCompile=shader=>{
   const flat=!mat.roughnessMap||!mat.normalMap;
   if(moss){
     Object.assign(shader.uniforms,moss.uniforms);
     shader.fragmentShader=mossUniforms+shader.fragmentShader;
     if(flat){
       const setup='vec2 lioraUV=vMapUv,lioraX=dFdx(vMapUv),lioraY=dFdy(vMapUv);';
       shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',setup+ShaderChunk.map_fragment.replace('diffuseColor *=',mossSample+'diffuseColor *='));
     }
   }
   if(flat)return;
   shader.uniforms.lioraDepth=depth;
   // Keep stone and limewash sampling inside their atlas gutters.
   const relief=['CutStone_PBR','Lime_PBR','Door_PBR','Glass_PBR'].includes(mat.name)?reliefGLSL.replace('ray*depth/8.','clamp(ray*depth,vec2(-0.005),vec2(0.005))/8.'):reliefGLSL;
   let glsl=shader.fragmentShader.replace('void main() {',relief+'\nvoid main() {');
   const setup='vec2 lioraUV=reliefUV(vMapUv,vViewPosition,vNormal,roughnessMap);\nvec2 lioraX=dFdx(vMapUv),lioraY=dFdy(vMapUv);\n';
   for(const [name,sampler,uv] of [['map','map','vMapUv'],['normal_fragment_maps','normalMap','vNormalMapUv'],['aomap','aoMap','vAoMapUv'],['roughnessmap','roughnessMap','vRoughnessMapUv'],['metalnessmap','metalnessMap','vMetalnessMapUv']]){
     const chunk=name==='normal_fragment_maps'?name:name+'_fragment';
     let rewritten=ShaderChunk[chunk].replaceAll('texture2D( '+sampler+', '+uv+' )','textureGrad('+sampler+',lioraUV,lioraX,lioraY)');
     if(moss){
       if(name==='map')rewritten=rewritten.replace('diffuseColor *=',mossSample+'diffuseColor *=');
       if(name==='normal_fragment_maps')rewritten=rewritten.replace('mapN.xy *=',mossNormal+'mapN.xy *=');
       if(name==='roughnessmap')rewritten=rewritten.replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix(texelRoughness.g,.96-.54*growth.w,mossCover);');
     }
     glsl=glsl.replace('#include <'+chunk+'>',(name==='map'?setup:'')+rewritten);
   }
   // A stylized sky lobe on the smooth panes alone. No transparency or extra pass.
   if(mat.name==='Glass_PBR')glsl=glsl.replace('#include <opaque_fragment>',`
     vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
     float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
     float edge=pow(1.-facing,3.);
     float pane=1.-smoothstep(.49,.69,textureGrad(roughnessMap,lioraUV,lioraX,lioraY).g);
     float sky=smoothstep(-.24,.43,reflected.y);
     float stripe=reflected.y+.44*reflected.x+.05*sin(7.*reflected.x);
     float gleam=1.-smoothstep(.04,.1,abs(stripe-.13));
     vec3 blue=mix(vec3(.035,.048,.078),vec3(.28,.50,.76),sky);
     outgoingLight+=pane*(1.-.82*roughnessFactor)*(.17+.48*edge)*(blue+gleam*vec3(.22,.25,.26));
     #include <opaque_fragment>
   `);
   shader.fragmentShader=glsl;
 };
 mat.customProgramCacheKey=()=>moss?'liora-moss-'+mat.name+'-'+!!mat.normalMap:mat.name==='Glass_PBR'&&mat.normalMap?'liora-glazing-v1':['CutStone_PBR','Lime_PBR','Door_PBR','Glass_PBR'].includes(mat.name)&&mat.normalMap?'liora-cut-v1':mat.normalMap?'liora-relief-v1':'liora-base-v1';
 mat.needsUpdate=true;
 return depth;
}
