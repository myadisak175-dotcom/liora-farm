import {mossDefaults,mossBake} from './moss.js?v=10';
import {limeJpeg} from './weather.js?v=10';
import {settings,exportHouse} from './stone.js?v=10';
const $=s=>document.querySelector(s);
const ranges={amount:[0,1],spread:[0,1],thickness:[0,1],moisture:[0,1],age:[0,1],normal:[0,3.5],rough:[0,1],ao:[0,1],size:[.4,2.5],depth:[0,.045]};
const names={roof:'หลังคา',chimney:'ปล่องไฟ',stone:'ผนังหิน',wood:'ไม้',ashlar:'หินตกแต่ง',lime:'ปูนฉาบ',door:'ประตู',glass:'กระจก',moss:'มอสบนหิน'};
const key=(k,hi)=>k==='stone'?'liora.stone.v1':'liora.'+k+(hi?'.detail':'.low')+(k==='chimney'?'.v2':'.v1');
function read(detail){
 const values={...settings(detail),moss:{...mossDefaults}};
 for(const [part,p] of Object.entries(values)){
   try{
    const saved=JSON.parse(localStorage.getItem(key(part,detail))||'{}');
    for(const [k,[min,max]] of Object.entries(ranges))if(k in p&&Number.isFinite(saved[k])&&saved[k]>=min&&saved[k]<=max)p[k]=saved[k];
    if(/^#[a-f0-9]{6}$/i.test(saved.tint))p.tint=saved.tint;
   }catch{}
   if(['ashlar','lime','door','glass','chimney'].includes(part)||detail&&part==='roof')p.size=1;
   if(['ashlar','lime','door','glass','chimney'].includes(part))p.depth=Math.min(.004,p.depth);
 }
 return values;
}
export function editor({update,layout,buffer,detail,currentPart}){
 const start={...settings(detail),moss:{...mossDefaults}},values=read(detail),url=new URLSearchParams(location.search);
 let part=Object.hasOwn(names,url.get('part'))?url.get('part'):currentPart()??'roof';
 let angle=-55,compare=false,open=false,frame=0;
 const inputs=[...document.querySelectorAll('#panel input')],tabs=[...document.querySelectorAll('[data-part]')];
 const button=$('#edit'),panel=$('#panel'),status=$('#note');
 const presets=[{...mossDefaults,amount:0},mossDefaults,{...mossDefaults,amount:.69,spread:.64,moisture:.79,thickness:.72,tint:'#768b44'}];
 const render=()=>{frame=0;update(compare?{...values,[part]:part==='moss'?presets[0]:start[part]}:values,angle,part)};
 for(const el of document.querySelectorAll('[data-moss]'))el.onclick=()=>{
   values.moss={...presets[el.dataset.moss]};compare=false;status.textContent='';sync();
 };
 function sync(){
   const p={...values[part],angle,age:values.lime.age};
   const moss=part==='moss';
   $('#growth').hidden=!moss;
   $('#standard').hidden=moss;
   document.body.classList.toggle('moss-edit',moss&&open);
   for(const el of document.querySelectorAll('[data-moss]')){
     const chosen=presets[el.dataset.moss];
     el.setAttribute('aria-pressed',Object.keys(chosen).every(k=>chosen[k]===values.moss[k]));
   }
   $('#weather').hidden=part!=='lime';
   document.body.classList.toggle('lime-edit',part==='lime'&&open);
   for(const el of document.querySelectorAll('[data-age]'))el.setAttribute('aria-pressed',Number(el.dataset.age)===p.age);
   for(const el of document.querySelectorAll('[data-hue]'))el.setAttribute('aria-pressed',el.dataset.hue===p.tint);
   for(const el of inputs){
     if(Boolean(el.closest('#growth'))!==moss)continue;
     const k=el.name,v=p[k];
     if(k==='depth'){
       el.max=['ashlar','lime','door','glass','chimney'].includes(part)?.004:.045;
       el.step=['ashlar','lime','door','glass','chimney'].includes(part)?.0001:.001;
     }
     el.value=v;
     const out=el.closest('label').querySelector('output');
     out.value=k==='tint'?v.toUpperCase():k==='angle'?v+'°':k==='depth'?(v*100).toFixed(['ashlar','lime','door','glass','chimney'].includes(part)?2:1)+'%':['rough','ao','age','amount','spread','thickness','moisture'].includes(k)?Math.round(v*100)+'%':v.toFixed(2)+'×';
     if(el.type==='range')el.style.setProperty('--progress',100*(v-Number(el.min))/(Number(el.max)-Number(el.min))+'%');
     if(k==='size'){
       const label=el.closest('label'),text=part==='roof'?'ความยาวลาย':'ขนาดลาย';
       label.hidden=['ashlar','lime','door','glass','chimney'].includes(part)||detail&&part==='roof';
       label.firstChild.textContent=text+' ';
       label.querySelector('span').textContent=part==='roof'?'Length':'Scale';
       el.setAttribute('aria-label',text);
     }
   }
   document.body.classList.toggle('cut-stone',part==='ashlar'&&open);
   tabs.forEach(t=>t.setAttribute('aria-pressed',part===t.dataset.part));
   $('#compare').setAttribute('aria-pressed',compare);
   $('#compare').textContent=compare?'กลับไปค่าที่ปรับ':moss?'เทียบแบบไม่มีมอส':'ดูค่าเดิม';
   $('#comparing').textContent=moss?'แบบไม่มีมอส':'กำลังดูค่าเดิม';
   $('#comparing').hidden=!compare||!open;
   if(!frame)frame=requestAnimationFrame(render);
 }
 for(const el of inputs)el.oninput=()=>{
   const k=el.name;status.textContent='';
   if(k==='angle')angle=Number(el.value);
   else {values[part][k]=k==='tint'?el.value:Number(el.value);compare=false}
   sync();
 };
 for(const el of document.querySelectorAll('[data-age],[data-hue]')){
   if(el.dataset.hue)el.style.setProperty('--swatch',el.dataset.hue);
   el.onclick=()=>{
     if(el.dataset.age)values.lime.age=Number(el.dataset.age);
     else values.lime.tint=el.dataset.hue;
     compare=false;status.textContent='';sync();
   };
 }
 function select(k){
   if(k===part)return;
   part=k;compare=false;status.textContent='';layout(true,k,true);sync();
 }
 tabs.forEach(t=>t.onclick=()=>select(t.dataset.part));
 function toggle(on){
   open=on;compare=false;
   document.body.classList.toggle('editing',on);
   button.setAttribute('aria-expanded',on);
   panel.hidden=!on;status.textContent='';
   layout(on,part,false);sync();
   if(on)$('#close').focus({preventScroll:true});else button.focus({preventScroll:true});
 }
 button.disabled=false;button.onclick=()=>{
   part=currentPart()??part;
   toggle(true);
 };
 $('#close').onclick=()=>toggle(false);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open)toggle(false)});
 $('#compare').onclick=()=>{compare=!compare;sync()};
 $('#reset').onclick=()=>{values[part]={...start[part]};angle=-55;compare=false;status.textContent='คืนค่า'+names[part]+'แล้ว';sync()};
 $('#save').onclick=()=>{
   try{for(const k in values)localStorage.setItem(key(k,detail),JSON.stringify(values[k]));status.textContent='บันทึก 8 วัสดุ มอส และความเก่าในเครื่องแล้ว'}
   catch{status.textContent='บันทึกไม่ได้ ลองดาวน์โหลด GLB แทน'}
   compare=false;sync();
 };
 let exporting=false;
 async function download(){
   if(exporting)return;
   exporting=true;
   $('#export').disabled=true;
   $('#export').textContent='กำลังสร้าง GLB…';
   status.textContent='กำลังรวมผิวที่ปรับลงในโมเดล';
   try{
     const {moss,...snapshot}=JSON.parse(JSON.stringify(values));
     const baked=await mossBake(buffer,moss);
     const paint=await limeJpeg(snapshot.lime.age);
     const blob=new Blob([exportHouse(buffer,snapshot,paint,baked,moss)],{type:'model/gltf-binary'});
     const link=document.createElement('a');link.href=URL.createObjectURL(blob);
     link.download='Liora-'+(detail?'Detail':'LowPoly')+'-PBR.glb';document.body.append(link);link.click();link.remove();
     setTimeout(()=>URL.revokeObjectURL(link.href),60000);
     status.textContent='ส่งออก GLB แล้ว · Parallax ต้องใช้เชดเดอร์';
   }catch(error){console.error(error);status.textContent='ส่งออกไม่สำเร็จ กรุณาลองใหม่'}
   finally{exporting=false;$('#export').disabled=false;$('#export').textContent='ดาวน์โหลด GLB'}
 }
 $('#export').onclick=download;
 $('#download').onclick=e=>{e.preventDefault();download()};
 if(url.has('edit'))toggle(true);else sync();
 return {sync,select,get part(){return part},get values(){return values},get open(){return open},get angle(){return angle},set angle(a){angle=a;sync()}};
}
