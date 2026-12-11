// town-textures-tuner.js
// The tool for her town textures (town-textures.js) on the town's page: her "ทำ เครื่องมือให้เรา ปรับได้" (11 Dec 2026),
// for every set she has sent. A row of chips over the sliders chooses which (หลังคา · หินกำแพง · หินขอบ · ประตู ·
// ไม้คอกม้า); each set has a panel of its own (tuner-panel.js: its values remembered on this device under its own key,
// รีเซ็ต, คัดลอกค่า, ปิด) with a switch to see that material as it was. What she settles is sent back as the copied text
// and becomes the set's defaults in town-textures.js (SETS).
//
//   createTextureTuner({ button, host })   button opens and closes the panel of the set chosen last; host: where the
//                                          panels go (each a .tuner)

import { createTunerPanel } from './tuner-panel.js';
import { TEX } from './town-textures.js';

const LAST = 'liora-tex-chosen';                       // (which set's panel the button opens: the one chosen last)

// each set's sliders: size and colour for all; each piece's colour where the picture has pieces; the relief
function controlsOf(set) {
  const sizes = { roof: [0.12, 0.6], stone: [0.15, 0.7], dressing: [0.12, 0.6], door: [0.08, 0.35], boards: [0.1, 0.4] };
  const [lo, hi] = sizes[set.id];
  const c = [
    ['ขนาด'],
    ['size', set.sizeLabel, lo, hi, 0.01],
    ['สี'],
    ['bright', 'ความสว่าง', 0.5, 1.6, 0.01],
    ['sat', 'ความสดของสี', 0, 2, 0.01],
    ['hue', 'โทนสี (ลบ = อมแดง · บวก = อมเหลือง)', -12, 12, 0.5],
    ['contrast', 'ความเข้มต่าง (คอนทราสต์)', 0.5, 1.8, 0.01],
    set.id === 'roof' ? ['vary', 'สีต่างกันแต่ละหลัง (แดง ส้ม เหลือง น้ำตาล)', 0, 1, 0.01]
      : ['vary', 'สีเข้ากับเมือง (0 = สีตามรูป · 1 = สีเดิมของเมือง)', 0, 1, 0.01],
  ];
  if (set.tiles) c.push(['tileVar', set.pieceLabel, 0, 1.5, 0.01]);
  c.push(['ผิว'], ['bump', 'ความนูน', 0, 2.5, 0.01]);
  if (set.pom) c.push(['depth', 'ความลึก (เมตร)', 0, set.id === 'roof' ? 0.06 : 0.08, 0.001]);
  c.push(['cavity', 'เงาในร่อง', 0, 1, 0.01]);
  return c;
}

export function createTextureTuner({ button, host }) {
  const names = Object.keys(TEX.sets), panels = {};
  let chosen = names[0];
  try { const l = localStorage.getItem(LAST); if (names.includes(l)) chosen = l; } catch (e) { /* not remembered */ }
  const open = (name) => {
    document.querySelectorAll('.tuner.open').forEach((p) => p.classList.remove('open'));     // one panel at a time
    panels[name].classList.add('open');
    chosen = name;
    try { localStorage.setItem(LAST, name); } catch (e) { /* not remembered */ }
  };
  for (const name of names) {
    const set = TEX.sets[name], panel = document.createElement('div');
    panel.className = 'tuner';
    host.appendChild(panel);
    panels[name] = panel;
    const head = (p) => {
      const chips = document.createElement('div');
      chips.className = 'chips';
      for (const other of names) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = TEX.sets[other].label;
        if (other === name) b.className = 'on';
        else b.onclick = () => open(other);
        chips.appendChild(b);
      }
      const row = document.createElement('div');
      row.className = 'bar';
      const sw = document.createElement('button');
      const show = () => { sw.textContent = set.tune.on.value > 0.5 ? '🎨 ลายใหม่ (แตะดูแบบเดิม)' : '◻︎ แบบเดิม (แตะดูลายใหม่)'; };
      sw.onclick = () => { set.tune.on.value = set.tune.on.value > 0.5 ? 0 : 1; TEX.apply(name); show(); };
      show();
      row.appendChild(sw);
      p.append(chips, row);
    };
    createTunerPanel({ tune: set.tune, controls: controlsOf({ ...set, id: name }), key: set.key, button, panel, onChange: () => TEX.apply(name), head });
  }
  TEX.apply();                                         // (the values remembered on this device, if any)
  button.onclick = () => { if (panels[chosen].classList.contains('open')) panels[chosen].classList.remove('open'); else open(chosen); };
  return { panels, open };
}
