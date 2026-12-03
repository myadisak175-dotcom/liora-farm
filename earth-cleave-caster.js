// Vivi's one-shot spell trial on serpent-vfx.html?caster=vivi.
import * as THREE from 'three';
import { loadCharacter } from './stylized-character.js';
import { CHARACTER_ANIM } from './earth-cleave-anim.js';
import { CHARACTER_ANIM as COMBO_ANIM, MAGIC_COMBO } from './magic-combo-game-anim.js';
import { CHARACTER_ANIM as PARRY_ANIM } from './parry-anim.js';
import { SKY_THROW, withSkyThrow } from './spear-rain-anim.js';

const moves = MAGIC_COMBO.clips;
const anim = withSkyThrow({
  ...CHARACTER_ANIM,
  clips: { ...CHARACTER_ANIM.clips, ...COMBO_ANIM.clips, ...PARRY_ANIM.clips },
});
const forward = { targetZ: -4, range: 18, height: 2.8, casterZ: -10 };
const field = { targetZ: -2.6, range: 20, height: 3.4, casterZ: -6.8 };
const sky = { targetZ: -2.6, range: 24, height: 6.6, casterZ: -7.8 };

// Animation cue times match the release beats in the gallery's two FX kits.
const SKILLS = {
  slash: { view: forward, release: 0.50, clips: [[0, 'cleave', 0.4 / 0.5]] },
  implosion: { view: field, release: 1.35,
    clips: [[0, 'mc_charge_in', 1], [0.30, 'mc_charge', 1], [1.35 - moves.mc_throw.hit, 'mc_throw', 1]] },
  shatter: { view: { ...field, casterZ: -1.5, targetZ: 3 }, release: 1.25,
    clips: [[0, 'parry', 0.7], [0.82, 'parry_hit', 1]] },
  meteor: { view: sky, release: 0.92, clips: [[0, SKY_THROW.clip, SKY_THROW.let / 0.92]] },
  thunderbolt: { view: sky, release: 0.55, clips: [[0, 'mc_4', moves.mc_4.hit / 0.55]] },
  tesla: { view: field, release: 2.45,
    clips: [[0, 'mc_charge_in', 1], [0.30, 'mc_charge', 1], [2.45 - moves.mc_throw.hit, 'mc_throw', 1]] },
  groundweb: { view: { ...field, casterZ: -3.6 }, release: 0.28,
    clips: [[0, 'mc_1', moves.mc_1.hit / 0.28]] },
  railstrike: { view: forward, release: 0.72,
    clips: [[0, 'mc_charge_in', 1], [0.30, 'mc_charge', 1], [0.72 - moves.mc_throw.hit, 'mc_throw', 1]] },
};

function equipBlade(hand, slashBlade) {
  const sword = new THREE.Group();
  sword.position.set(0.045, -0.012, 0);
  sword.rotation.x = -Math.PI / 2; // out through the thumb side of Vivi's closed hand
  const gold = new THREE.MeshBasicMaterial({ color: 0xdfbb75 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.15, 8), gold);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.023, 0.043), gold);
  guard.position.y = 0.078;
  const blade = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xb4ffdc }));
  blade.scale.set(0.04, 0.44, 0.014);
  blade.position.y = 0.51;
  slashBlade.position.y = 0.62; // release from the cutting edge in the posed hand
  sword.add(grip, guard, blade, slashBlade);
  hand.add(sword);
  return sword;
}

export async function createViviSkillTrial({
  scene, camera, controls, slashBlade, effects, kits, button, picker, phase, floorLight, onSelect, initialSkill,
}) {
  const response = await fetch(new URL('./assets/characters/vivi.glb', import.meta.url));
  if (!response.ok) throw new Error('Could not load Vivi: ' + response.status);
  const vivi = await loadCharacter(await response.arrayBuffer(), anim);
  vivi.setSize(3.9 / vivi.baseHeight);
  const sword = equipBlade(vivi.model.getObjectByName('J_Bip_R_Hand'), slashBlade);
  scene.add(vivi.object);
  controls.enablePan = false;

  let id;
  let activeFx;
  let elapsed = 0;
  let nextClip = 0;
  let recovery = 0;
  let portrait = camera.aspect < 1;

  function frame() {
    if (id === 'slash') {
      controls.target.set(0, 1.8, portrait ? -4 : -5.8);
      camera.position.set(portrait ? 3.6 : 10, portrait ? 6 : 4.7, portrait ? -22 : -17);
    } else {
      const { range, height, targetZ } = SKILLS[id].view;
      controls.target.set(0, height, targetZ);
      camera.position.set(portrait ? range * 0.23 : range * 0.62,
        height + (portrait ? 5.4 : 3.8), targetZ - range * (portrait ? 1.08 : 0.88));
    }
    controls.update();
  }

  function stopFx() {
    if (!activeFx) return;
    activeFx.clear();
    activeFx.object.visible = false;
    activeFx = null;
    floorLight(0, 0, 0, 0, 0, 0, 0);
    phase.textContent = '';
  }

  function select(selected) {
    stopFx();
    id = selected;
    vivi.play('idle', 0.12, false);
    vivi.object.position.set(0, 0, SKILLS[id].view.casterZ);
    sword.visible = id === 'slash';
    picker.value = id;
    button.disabled = false;
    onSelect(id);
    frame();
  }

  function startClip() {
    const [at, clip, rate] = SKILLS[id].clips[nextClip++];
    vivi.play(clip, 0.08, false);
    vivi.setRate(rate);
    if (nextClip === SKILLS[id].clips.length) {
      recovery = Math.min(at + anim.clips[clip].duration / rate - 0.12, effects[id].loopLen - 0.05);
    }
  }

  function cast() {
    if (button.disabled) return;
    stopFx();
    elapsed = 0;
    nextClip = 0;
    recovery = Infinity;
    startClip();
    activeFx = kits[effects[id].group];
    activeFx.object.visible = true;
    activeFx.play(id);
    button.disabled = true;
    phase.textContent = 'รวบพลัง';
  }

  for (const key of Object.keys(SKILLS)) {
    picker.add(new Option(effects[key].label, key));
  }
  picker.onchange = () => select(picker.value);
  picker.disabled = false;
  button.onclick = cast;
  addEventListener('keydown', event => {
    if (event.code === 'KeyJ' && !event.repeat && event.target !== picker) cast();
  });
  addEventListener('resize', () => {
    if (portrait !== (camera.aspect < 1)) { portrait = !portrait; frame(); }
  });
  select(Object.hasOwn(SKILLS, initialSkill) ? initialSkill : 'slash');

  return function step(dt) {
    if (!activeFx) {
      vivi.update(dt);
      return;
    }
    // Split at the animation cue to keep release timing independent of frame rate.
    const end = elapsed + dt;
    const nextAt = SKILLS[id].clips[nextClip]?.[0] ?? Infinity;
    if (end >= nextAt) {
      vivi.update(nextAt - elapsed);
      startClip();
      vivi.update(end - nextAt);
    } else {
      vivi.update(dt);
    }
    elapsed = end;
    if (elapsed >= recovery && button.disabled) {
      vivi.play('idle', 0.15, false);
      button.disabled = false;
    }
    if (elapsed >= effects[id].loopLen) {
      stopFx();
      return;
    }
    activeFx.update(dt, camera);
    const { at, col, power, radius } = activeFx.light;
    floorLight(at.x, at.y, at.z, col.x, col.y, col.z, power, radius);
    const release = SKILLS[id].release;
    phase.textContent = elapsed < release ? 'รวบพลัง'
      : elapsed < release + 0.8 ? (id === 'slash' ? 'คลื่นฟัน' : 'ปล่อยพลัง') : '';
  };
}
