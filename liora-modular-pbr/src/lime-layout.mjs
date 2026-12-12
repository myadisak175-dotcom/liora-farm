// Rectangle [left, top, width, height], with 6px of bleed. The vertical
// coordinates are in metres from the lower rail, Y up.
export const panels=[[0,0,342,614],[342,0,340,614],[682,0,342,614],[0,614,696,410],[696,614,328,410]];
export const uv=(k,u,v)=>{
 const [x,y,w,h]=panels[k];return [(x+6+(w-12)*u)/1024,(y+6+(h-12)*(1-v))/1024];
};
