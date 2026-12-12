// For both Liora houses, metallicFactor=0 frees the blue ORM channel for height.
// Only the six dedicated nonmetal materials use this program.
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
export function installRelief(mat){
 const depth={value:mat.userData.parallax??0};
 mat.onBeforeCompile=shader=>{
   if(!mat.roughnessMap||!mat.normalMap)return;
   shader.uniforms.lioraDepth=depth;
   // Keep stone and limewash sampling inside their atlas gutters.
   const relief=['CutStone_PBR','Lime_PBR'].includes(mat.name)?reliefGLSL.replace('ray*depth/8.','clamp(ray*depth,vec2(-0.005),vec2(0.005))/8.'):reliefGLSL;
   let glsl=shader.fragmentShader.replace('void main() {',relief+'\nvoid main() {');
   const setup='vec2 lioraUV=reliefUV(vMapUv,vViewPosition,vNormal,roughnessMap);\nvec2 lioraX=dFdx(vMapUv),lioraY=dFdy(vMapUv);\n';
   for(const [name,sampler,uv] of [['map','map','vMapUv'],['normal_fragment_maps','normalMap','vNormalMapUv'],['aomap','aoMap','vAoMapUv'],['roughnessmap','roughnessMap','vRoughnessMapUv'],['metalnessmap','metalnessMap','vMetalnessMapUv']]){
     const chunk=name==='normal_fragment_maps'?name:name+'_fragment';
     const rewritten=ShaderChunk[chunk].replaceAll('texture2D( '+sampler+', '+uv+' )','textureGrad('+sampler+',lioraUV,lioraX,lioraY)');
     glsl=glsl.replace('#include <'+chunk+'>',(name==='map'?setup:'')+rewritten);
   }
   shader.fragmentShader=glsl;
 };
 mat.customProgramCacheKey=()=>['CutStone_PBR','Lime_PBR'].includes(mat.name)&&mat.normalMap?'liora-cut-v1':mat.normalMap?'liora-relief-v1':'liora-base-v1';
 mat.needsUpdate=true;
 return depth;
}
