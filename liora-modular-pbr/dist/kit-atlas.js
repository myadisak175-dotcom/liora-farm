// Shared cell layout for src/bake-distant.mjs and the runtime. Cells
// include the backing wall and the opening, with a 16 px extruded border.
import {W} from './kit-mesh.js?v=1';
import {doors,windows,finishes} from './kit-joinery.js?v=1';
export const pixels=2048,pad=16,cells=new Map();
let x=0,y=0,line=0;
const at=(id,dy=0,z=0,paint)=>({id,x:0,y:dy,z,paint});
function cell(key,w,h,list){
 const dx=Math.ceil(w*8)*4,dy=Math.ceil(h*8)*4;
 if(x+dx+pad*2>pixels){x=0;y+=line;line=0}
 if(y+dy+pad*2>pixels)throw Error('Atlas full at '+key);
 cells.set(key,{x:x+pad,y:y+pad,w,h,dx,dy,list});
 x+=dx+pad*2;line=Math.max(line,dy+pad*2);
}
export const bayKey=({bay,opening,paint})=>[bay,opening,opening in windows||opening in doors?paint||'oak':''].join('/');
function bay(bay,opening='',paint='oak'){
 const p={id:bay==='stone'?'stone':'plaster',bay,opening,paint};
 cell(bayKey(p),W,bay==='stone'?3.15:3.34,[p]);
}
for(const id of ['window','pair','french','cross','bay','plaster','boards','passage'])
 cell(id,W,3.34,[at(id)]);
cell('shut',W,3.34,[at('window'),at('shutters')]);
for(const id of ['highEnd','lowEnd'])cell(id,W*2,id==='highEnd'?2.616176:1.8172,[at(id)]);
for(const k of ['shop','storefront'])cell(k,W,3,[at(k)]);
cell('dormer',1.6,2.12,[at('dormer')]);
cell('chimney',1.084,2.052,[at('chimney')]);
cell('wood',2.26,.25,[at('plate',.107)]);
cell('door',1.68,3,[at('door'),at('doorTop',2.62)]);
const stone=[at('base'),at('stone',.42)];
cell('blank',1.68,3,stone);
cell('light',1.68,3,[...stone,at('light')]);
for(const type of ['stone','timber']){
 bay(type);bay(type,'small');
 bay(type,type==='stone'?'back':'french');
}
bay('half');bay('stile');
for(const paint of Object.keys(finishes)){
 for(const id of Object.keys(windows)){
   bay('timber',id,paint);bay('stone',id,paint);
 }
 for(const id of Object.keys(doors))bay('stone',id,paint);
}
for(const paint of Object.keys(finishes)){
 for(const id of Object.keys(doors))cell(id+'/'+paint,1.68,3,[{...at(id,0,0,paint),backing:true}]);
 for(const id of Object.keys(windows)){
   const dy=id==='lancet'?.588:id==='porthole'?1.023:.871;
   const sx=Math.min(1,1.53/({display:2.14,boxBay:1.7,twinLight:1.58}[id]||1.31));
   cell(id+'/'+paint,1.68,3,[...stone,{...at(id,dy,.051,paint),sx}]);
 }
}
export function coords(key,u,v){
 const {x,y,dx,dy}=cells.get(key);
 return [(x+.5+(dx-1)*u)/pixels,(y+.5+(dy-1)*(1-v))/pixels];
}
export const woodUV=[[0,0],[1,0],[1,1],[0,1]].map(p=>coords('wood',...p));
