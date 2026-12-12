// Atlas in pixels, top left origin. Six wraparound quoins, twelve voussoirs
// or jambs, and three horizontal bands. Keep a gutter at each island.
export const atlas=2048;
export function island(n){
 if(n<6)return [1024*(n%2),320*Math.floor(n/2),1024,320];
 if(n<18)return [Math.round((n%6)*atlas/6),960+328*Math.floor((n-6)/6),340,328];
 return [0,1616+(n-18)*144,2048,144];
}
export function sample(n,x,y){
 const [a,b,w,h]=island(n),pad=13;
 return [(a+pad+x*(w-2*pad))/atlas,(b+pad+y*(h-2*pad))/atlas];
}
