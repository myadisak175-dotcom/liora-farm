// town-roof-tuner.js
// The roof tool: sliders for her clay roof texture (town-roof.js) on the town's page, her "ทำ เครื่องมือให้เรา ปรับได้"
// (11 Dec 2026). The shared slider panel (tuner-panel.js: remembered on this device, รีเซ็ต, คัดลอกค่า, ปิด) with a
// switch over it to see the roofs as they were. What she settles is sent back as the copied text and becomes the
// defaults in town-roof.js (TUNE).
//
//   createRoofTuner({ button, panel })   button opens and closes the panel (a .tuner element)

import { createTunerPanel } from './tuner-panel.js';
import { ROOF } from './town-roof.js';

const CONTROLS = [
  ['ขนาด'],
  ['size', 'ขนาดกระเบื้อง (เมตร)', 0.12, 0.6, 0.01],
  ['สี'],
  ['bright', 'ความสว่าง', 0.5, 1.6, 0.01],
  ['sat', 'ความสดของสี', 0, 2, 0.01],
  ['hue', 'โทนสี (ลบ = อมแดง · บวก = อมเหลือง)', -12, 12, 0.5],
  ['contrast', 'ความเข้มต่าง (คอนทราสต์)', 0.5, 1.8, 0.01],
  ['vary', 'สีต่างกันแต่ละหลัง (แดง ส้ม เหลือง น้ำตาล)', 0, 1, 0.01],
  ['tileVar', 'สีต่างกันแต่ละแผ่น (0 = เหมือนกันหมด)', 0, 1.5, 0.01],
  ['ผิวกระเบื้อง'],
  ['bump', 'ความนูน', 0, 2.5, 0.01],
  ['depth', 'ความลึกของแถวที่ซ้อนกัน (เมตร)', 0, 0.06, 0.001],
  ['cavity', 'เงาในร่อง', 0, 1, 0.01],
];

export function createRoofTuner({ button, panel }) {
  const head = (p) => {
    const row = document.createElement('div');
    row.className = 'bar';
    const sw = document.createElement('button');
    const show = () => { sw.textContent = ROOF.tune.on.value > 0.5 ? '🎨 ลายใหม่ 4K (แตะดูแบบเดิม)' : '◻︎ แบบเดิม (แตะดูลายใหม่)'; };
    sw.onclick = () => { ROOF.tune.on.value = ROOF.tune.on.value > 0.5 ? 0 : 1; ROOF.apply(); show(); };
    show();
    row.appendChild(sw);
    p.appendChild(row);
  };
  const tool = createTunerPanel({ tune: ROOF.tune, controls: CONTROLS, key: 'liora-roof-clay', button, panel, onChange: () => ROOF.apply(), head });
  ROOF.apply();                       // (the values remembered on this device, if any)
  return tool;
}
