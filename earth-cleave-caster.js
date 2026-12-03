// Vivi's one-shot sword trial on serpent-vfx.html?caster=vivi.
// The gallery slash charges at (0, 2.8, -8.8) and travels along +Z.
import * as THREE from 'three';
import { loadCharacter } from './stylized-character.js';
import { CHARACTER_ANIM } from './earth-cleave-anim.js';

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
}

export async function createEarthCleaveCaster({ scene, camera, controls, slashBlade, fx, duration, button, phase, floorLight }) {
  const response = await fetch(new URL('./assets/characters/vivi.glb', import.meta.url));
  if (!response.ok) throw new Error('Could not load Vivi: ' + response.status);
  const vivi = await loadCharacter(await response.arrayBuffer(), CHARACTER_ANIM);
  // Match the boss-stage units so the original charge sits at her sword height.
  vivi.setSize(3.9 / vivi.baseHeight);
  vivi.object.position.set(0, 0, -10);
  equipBlade(vivi.model.getObjectByName('J_Bip_R_Hand'), slashBlade);
  scene.add(vivi.object);
  controls.enablePan = false;
  function frame() {
    const portrait = camera.aspect < 1;
    controls.target.set(0, 1.8, portrait ? -4 : -5.8);
    camera.position.set(portrait ? 3.6 : 10, portrait ? 6 : 4.7, portrait ? -22 : -17);
    controls.update();
  }
  frame();
  let portrait = camera.aspect < 1;
  addEventListener('resize', () => {
    if (portrait !== (camera.aspect < 1)) { portrait = !portrait; frame(); }
  });

  let elapsed = 0;
  let casting = false;
  const rate = 0.4 / 0.5; // the wrist's peak swing is 0.40 s into Sword_Attack, the wave leaves at 0.50 s
  const recovery = CHARACTER_ANIM.clips.cleave.duration / rate - 0.15;
  function cast() {
    if (button.disabled) return;
    elapsed = 0;
    casting = true;
    vivi.play('cleave', 0.09, false);
    vivi.setRate(rate);
    fx.object.visible = true;
    fx.play('slash');
    button.disabled = true;
    phase.textContent = 'รวบพลัง';
  }
  button.onclick = cast;
  addEventListener('keydown', event => {
    if (event.code === 'KeyJ' && !event.repeat) cast();
  });
  button.disabled = false;
  phase.textContent = '';
  return function step(dt) {
    vivi.update(dt);
    if (!casting) return;
    elapsed += dt;
    if (elapsed >= recovery && button.disabled) {
      vivi.play('idle', 0.15, false);
      button.disabled = false;
    }
    // The gallery kit loops internally. End this cast before it starts a new charge.
    if (elapsed >= duration) {
      casting = false;
      fx.clear();
      fx.object.visible = false;
      floorLight(0, 0, 0, 0, 0, 0, 0);
      phase.textContent = '';
      return;
    }
    fx.update(dt, camera);
    const { at, col, power, radius } = fx.light;
    floorLight(at.x, at.y, at.z, col.x, col.y, col.z, power, radius);
    phase.textContent = elapsed < 0.5 ? 'รวบพลัง' : elapsed < 1.3 ? 'คลื่นฟัน' : '';
  };
}
