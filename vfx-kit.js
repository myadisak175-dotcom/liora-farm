/* ==========================================================================
   vfx-kit.js  —  Unified Liora Farm VFX Hub, Palette Bridge & 3-Phase Mixer
   (7 Dec 2026: "รวม effect ทั้งหมดที่มีในเกมส์ให้มันเป็นชุดเดียวกันได้ไหม จะได้หยิบมาผสมได้ถูก")

   One job: unify EVERY reusable Anime & UE5 VFX module in Liora Farm under
   ONE element palette table (`VFX_KIT_ELEMENTS`), ONE browsable catalog
   (`VFX_CATALOG`), ONE trigger API (`kit.play(id, opts)`), and ONE 3-phase
   skill recipe player (`kit.playRecipe(recipe, opts)`) — with ZERO duplicated
   shaders or geometry.

   What it wraps (zero copies — delegates directly to the shared kits):
     - Shared Anime Kit: `vfx-anime-waves.js`, `vfx-magic-circle.js`,
       `vfx-flipbook.js`, `vfx-ribbon-trail.js`, `vfx-air-shear.js`,
       `vfx-camera-juice.js`, `vfx-anticipation.js`, `vfx-curl-particles.js`
     - Ground, Ice & Houdini VAT Kit: `vfx-ground-fracture.js`,
       `vfx-smoke-aftermath.js`, `vfx-parallax-decal.js`, `vfx-vat.js`,
       `vfx-ice-eruption.js`
     - UE5 Vault Gems: `vfx-waves.js` (Air Dome / Toroidal Rolling Smoke /
       Energy Crown), `vfx-aftermath.js` (Flames / Curl Fluid / Plasma),
       `vfx-vortex.js` (3D S-Curved Tornado), `vfx-anime-smoke.js` (3D Sakuga
       Cel-Inked Smoke), `serpent-lightning-fx.js` (4 UE5 Lightning modes),
       `serpent-riot-fx.js` (4 Riot × UE5 Dark-Contrast Ultimates),
       `vfx-stylized-explosion.js` (6-Element Stylized Anime Explosion).

   Usage:
     import { createVfxKit, VFX_CATALOG, VFX_KIT_ELEMENTS, VFX_PRESET_RECIPES, formatRecipe } from './vfx-kit.js';
     const kit = createVfxKit({ heightAt, fog, sunDir });
     scene.add(kit.object);
     await kit.ready;
     kit.warm(renderer);

     kit.play('wave_crescent', { element: 'solar', origin, target });
     kit.playRecipe({ cast: ['magic_circle'], travel: ['ribbon_arc'], impact: ['ue5_smoke_donut', 'ground_fissure'] }, { element: 'solar', origin, target });

     // Each frame:
     const fx = kit.update(dt, camera, baseFov);
     const aux = kit.renderAuxPasses(renderer, camera);
   ========================================================================== */
import * as THREE from 'three';
import { VFX_PALETTES } from './vfx-shader-chunks.js';
import { createVfxAnimeWaves } from './vfx-anime-waves.js';
import { createVfxMagicCircle } from './vfx-magic-circle.js';
import { createVfxFlipbook } from './vfx-flipbook.js';
import { createVfxRibbonTrail } from './vfx-ribbon-trail.js';
import { createVfxAirShear } from './vfx-air-shear.js';
import { createVfxCameraJuice } from './vfx-camera-juice.js';
import { createVfxAnticipation } from './vfx-anticipation.js';
import { createVfxCurlParticles } from './vfx-curl-particles.js';
import { createVfxGroundFracture } from './vfx-ground-fracture.js';
import { createVfxSmokeAftermath } from './vfx-smoke-aftermath.js';
import { createVfxParallaxDecal } from './vfx-parallax-decal.js';
import { createVfxVat } from './vfx-vat.js';
import { createVfxIceEruption } from './vfx-ice-eruption.js';
import { createVfxWaves } from './vfx-waves.js';
import { createVfxAftermath } from './vfx-aftermath.js';
import { createVfxVortex } from './vfx-vortex.js';
import { createVfxAnimeSmoke, ANIME_SMOKE_PALETTES } from './vfx-anime-smoke.js';
import { createSerpentLightningFx } from './serpent-lightning-fx.js';
import { createSerpentRiotFx } from './serpent-riot-fx.js';
import { createVfxStylizedExplosion } from './vfx-stylized-explosion.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

const asVec = (p, fb = [0, 0, 0]) => (
  Array.isArray(p) ? [p[0], p[1], p[2]]
    : (p && typeof p.x === 'number' ? [p.x, p.y, p.z] : [...fb])
);

const normDir = (a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  return [dx / l, dy / l, dz / l];
};

// ============================================================================
// 1. Unified Element Palette Bridge (maps 1 element name -> EVERY sub-kit!)
// ============================================================================
export const VFX_KIT_ELEMENTS = Object.freeze({
  solar: Object.freeze({
    id: 'solar',
    label: '🔥 ไฟ',
    wave: 'solar',
    circle: 'solar',
    ribbon: 'solar',
    flipbook: 'solar',
    ground: 'ember',
    smoke: 'warmAsh',
    animeSmoke: 'ember',
    vortex: 'solar',
    lightning: 'gold',
    anticipation: 'fire',
    impactEl: 'fire',
    airCore: '#fff5d8',
    airEdge: '#ff6c1e',
    lightHex: 0xff7c28,
    lightRgb: [1.0, 0.50, 0.16],
    ue5Waves: { core: '#fff5dc', mid: '#ff8a24', edge: '#d82e10', spray: '#ffb84d', smoke: '#3b2c27' },
    ue5After: { core: '#fff5dc', mid: '#ff7a1c', edge: '#d42a10', spray: '#ffae44', base: '#240b06', fluidCore: '#ffb042', tintMix: 0.18 },
  }),
  frost: Object.freeze({
    id: 'frost',
    label: '❄️ น้ำแข็ง',
    wave: 'frost',
    circle: 'frost',
    ribbon: 'frost',
    flipbook: 'frost',
    ground: 'aqua',
    smoke: 'aqua',
    animeSmoke: 'aqua',
    vortex: 'aqua',
    lightning: 'electric',
    anticipation: 'ice',
    impactEl: 'ice',
    airCore: '#f2feff',
    airEdge: '#4cc8ff',
    lightHex: 0x58c8ff,
    lightRgb: [0.36, 0.80, 1.0],
    ue5Waves: { core: '#f2feff', mid: '#52caff', edge: '#1e66e8', spray: '#9eeaff', smoke: '#284066' },
    ue5After: { core: '#f2feff', mid: '#52caff', edge: '#1b64e6', spray: '#9eeaff', base: '#0a1f42', fluidCore: '#74dfff', tintMix: 0.92 },
  }),
  water: Object.freeze({
    id: 'water',
    label: '💧 น้ำ',
    wave: 'water',
    circle: 'water',
    ribbon: 'water',
    flipbook: 'water',
    ground: 'aqua',
    smoke: 'aqua',
    animeSmoke: 'aqua',
    vortex: 'aqua',
    lightning: 'electric',
    anticipation: 'water',
    impactEl: 'water',
    airCore: '#f2fbff',
    airEdge: '#1884f0',
    lightHex: 0x1888f5,
    lightRgb: [0.09, 0.54, 0.96],
    ue5Waves: { core: '#f2fbff', mid: '#188cf5', edge: '#063aa6', spray: '#9cd8ff', smoke: '#0a1c48' },
    ue5After: { core: '#f2fbff', mid: '#188cf5', edge: '#063aa6', spray: '#9cd8ff', base: '#030e3d', fluidCore: '#2898ff', tintMix: 0.95 },
  }),
  lightning: Object.freeze({
    id: 'lightning',
    label: '⚡ สายฟ้า',
    wave: 'frost',
    circle: 'frost',
    ribbon: 'frost',
    flipbook: 'frost',
    ground: 'aqua',
    smoke: 'ink',
    animeSmoke: 'aqua',
    vortex: 'astral',
    lightning: 'electric',
    anticipation: 'ice',
    impactEl: 'ice',
    airCore: '#f6fbff',
    airEdge: '#66b8ff',
    lightHex: 0x76b8ff,
    lightRgb: [0.46, 0.74, 1.0],
    ue5Waves: { core: '#f8fcff', mid: '#78c4ff', edge: '#2e68ff', spray: '#c6e6ff', smoke: '#1d2438' },
    ue5After: { core: '#f8fcff', mid: '#78c4ff', edge: '#2e68ff', spray: '#c6e6ff', base: '#0d142c', fluidCore: '#9ad4ff', tintMix: 0.95 },
  }),
  arcane: Object.freeze({
    id: 'arcane',
    label: '✨ เวท',
    wave: 'arcane',
    circle: 'arcane',
    ribbon: 'arcane',
    flipbook: 'arcane',
    ground: 'emerald',
    smoke: 'ink',
    animeSmoke: 'ink',
    vortex: 'astral',
    lightning: 'emerald',
    anticipation: 'fire',
    impactEl: 'fire',
    airCore: '#fef4ff',
    airEdge: '#c654ff',
    lightHex: 0xc266ff,
    lightRgb: [0.76, 0.40, 1.0],
    ue5Waves: { core: '#fef2ff', mid: '#c864ff', edge: '#7822e0', spray: '#f0b8ff', smoke: '#261838' },
    ue5After: { core: '#fef2ff', mid: '#c864ff', edge: '#7822e0', spray: '#f0b8ff', base: '#18092b', fluidCore: '#d482ff', tintMix: 0.95 },
  }),
  wind: Object.freeze({
    id: 'wind',
    label: '🍃 ลม',
    wave: 'wind',
    circle: 'minimal',
    ribbon: 'wind',
    flipbook: 'wind',
    ground: 'emerald',
    smoke: 'warmAsh',
    animeSmoke: 'white',
    vortex: 'emerald',
    lightning: 'emerald',
    anticipation: 'ice',
    impactEl: 'ice',
    airCore: '#f2fff8',
    airEdge: '#44dca6',
    lightHex: 0x4ee0ae,
    lightRgb: [0.30, 0.88, 0.68],
    ue5Waves: { core: '#f2fff8', mid: '#48e0a8', edge: '#169674', spray: '#a8ffe0', smoke: '#263c36' },
    ue5After: { core: '#f2fff8', mid: '#48e0a8', edge: '#169674', spray: '#a8ffe0', base: '#0b2620', fluidCore: '#6ef0be', tintMix: 0.92 },
  }),
});

export const VFX_CATEGORIES = Object.freeze([
  { id: 'all',      label: 'ทั้งหมด' },
  { id: 'anime3d',  label: '🔷 ทรงอนิเมะ 3D' },
  { id: 'drawn',    label: '✨ วงเวท/เส้น/2D' },
  { id: 'ue5wave',  label: '🌊 คลื่น & ควัน UE5' },
  { id: 'ue5hero',  label: '⚡ สายฟ้า/พายุ/Riot' },
  { id: 'icevat',   label: '❄️ น้ำแข็ง & VAT' },
  { id: 'ground',   label: '🌋 พื้นหลังกระแทก' },
]);

// ============================================================================
// 2. Unified Catalog Metadata (47 reusable effects across ALL kits)
// ============================================================================
export const VFX_CATALOG = Object.freeze([
  { id: 'stylized_explosion', name: '💥 ระเบิดอนิเมะ (Stylized)', category: 'ue5wave', phaseHint: 'impact', source: 'vfx-stylized-explosion.js', desc: 'ระเบิดอนิเมะคอนทราสต์จัด: แฟลช 1-2, ก้อนไฟซ้อนควันดำ, แฉกไฟ 3D, โดมช็อกเวฟใส, ลม 3D และสะเก็ดลอยขึ้น' },

  // --- A. 6 Core 3D Anime Shapes (`vfx-anime-waves.js`, Master Shader + Dual UV + Erosion)
  { id: 'wave_crescent',   name: 'คมคลื่นฟัน 3D',       category: 'anime3d', phaseHint: 'travel', source: 'vfx-anime-waves.js', desc: 'คลื่นคมเสี้ยว 3 มิติพร้อม UV ไหล 2 ชั้นและขอบแหว่ง' },
  { id: 'wave_spiral',     name: 'เกลียวพลัง 3D',       category: 'anime3d', phaseHint: 'impact', source: 'vfx-anime-waves.js', desc: 'เกลียวเปลวพลัง 3 มิติหมุนพุ่งขึ้นพร้อมขอบไหม้' },
  { id: 'wave_ring',       name: 'วงคลื่นกระแทก 3D',    category: 'anime3d', phaseHint: 'travel', source: 'vfx-anime-waves.js', desc: 'วงคลื่นมัคโค้งหนาขอบฟุ้งตอนยิงหรือกระแทก' },
  { id: 'wave_curtain',    name: 'ม่านพลังพุ่งขึ้น',     category: 'anime3d', phaseHint: 'impact', source: 'vfx-anime-waves.js', desc: 'ม่านพลัง 3 มิติพวยพุ่งและสลายจากล่างขึ้นบน' },
  { id: 'wave_beam',       name: 'ลำแสง/หอกพลัง',       category: 'anime3d', phaseHint: 'travel', source: 'vfx-anime-waves.js', desc: 'ลำแสงปลายแหลมสองด้านวิ่งจากมือไปหาเป้า' },
  { id: 'wave_dome',       name: 'โดมอัดอากาศ/โล่',     category: 'anime3d', phaseHint: 'cast',   source: 'vfx-anime-waves.js', desc: 'โดมพลัง 3 มิติขยายตัวรอบจุดร่ายหรือจุดกระแทก' },
  { id: 'wave_burst',      name: 'โดมน้ำระเบิด',         category: 'anime3d', phaseHint: 'impact', source: 'vfx-anime-waves.js', desc: 'โดมของเหลวสีเป็นขั้นคม (มาตรฐานบีมน้ำ) พองออกแล้วฉีกเป็นละอองสาดรอบทิศ' },
  { id: 'wave_ground',     name: 'คลื่นเรียดพื้นอนิเมะ', category: 'anime3d', phaseHint: 'impact', source: 'vfx-anime-waves.js', desc: 'คลื่นกระแทกโค้งแนบพื้นกระจายรอบทิศ' },
  { id: 'wave_flare',      name: 'แฟลร์จุดกระทบ',       category: 'anime3d', phaseHint: 'impact', source: 'vfx-anime-waves.js', desc: 'ประกายแสงตัดขวางสั้นๆ จังหวะแรกของการกระแทก' },

  // --- B. Painted Magic Circles, Anime Ribbons & Hand-Drawn Flipbooks
  { id: 'circle_aim',      name: 'วงเวทหน้ามือ',        category: 'drawn',   phaseHint: 'cast',   source: 'vfx-magic-circle.js', desc: 'วงเวทพู่กัน Ghibli ลอยตั้งหน้ามือ (สวยแม้ปิดบลูม)' },
  { id: 'circle_ground',   name: 'วงเวทบนพื้น',         category: 'drawn',   phaseHint: 'cast',   source: 'vfx-magic-circle.js', desc: 'วงเวทพู่กันกางบนพื้นใต้ตัวหรือใต้เป้าหมาย' },
  { id: 'ribbon_arc',      name: 'ริบบิ้นพุ่งโค้ง',      category: 'drawn',   phaseHint: 'travel', source: 'vfx-ribbon-trail.js', desc: 'ริบบิ้นอนิเมะ 3 มิติพุ่งโค้งจากผู้ร่ายไปเป้า' },
  { id: 'ribbon_helix',    name: 'ริบบิ้นเกลียวคู่',     category: 'drawn',   phaseHint: 'cast',   source: 'vfx-ribbon-trail.js', desc: 'ริบบิ้นอนิเมะ 2 เส้นหมุนเกลียวขึ้นตอนชาร์จ' },
  { id: 'fb_slash',        name: 'ฟลิปบุ๊กรอยฟัน 2D',   category: 'drawn',   phaseHint: 'travel', source: 'vfx-flipbook.js',     desc: 'รอยฟันวาดมือแบบอนิเมะเฟรมต่อเฟรม' },
  { id: 'fb_flame',        name: 'ฟลิปบุ๊กเปลวไฟ 2D',   category: 'drawn',   phaseHint: 'impact', source: 'vfx-flipbook.js',     desc: 'เปลวไฟวาดมือลุกวาบและแตกสะเก็ด' },
  { id: 'fb_impact',       name: 'ฟลิปบุ๊กจุดกระแทก',    category: 'drawn',   phaseHint: 'impact', source: 'vfx-flipbook.js',     desc: 'แฟลชแฉกวาดมือช่วง 2–4 เฟรมแรกตอนโดนเป้า' },

  // --- C. UE5 Dynamic Waves, Clear Air Shear & 3D Sakuga Anime Smoke
  { id: 'ue5_smoke_donut', name: 'คลื่นควันม้วนโดนัท UE5', category: 'ue5wave', phaseHint: 'impact', source: 'vfx-waves.js',       desc: 'คลื่นควันวงแหวนโดนัทม้วนกลับตามหลักฟิสิกส์' },
  { id: 'ue5_wave_air',    name: 'คลื่นอากาศใส UE5',      category: 'ue5wave', phaseHint: 'impact', source: 'vfx-waves.js',       desc: 'โดมแรงอัดอากาศใส 3 มิติแบบ Unreal Engine' },
  { id: 'ue5_wave_energy', name: 'คลื่นมงกุฎพลัง UE5',    category: 'ue5wave', phaseHint: 'impact', source: 'vfx-waves.js',       desc: 'มงกุฎคลื่นพลังขอบแหว่ง + หยดละอองพุ่งกระจาย' },
  { id: 'air_blade',       name: 'เฉือนอากาศใส (ฟัน)',    category: 'ue5wave', phaseHint: 'travel', source: 'vfx-air-shear.js',   desc: 'คลื่นอากาศใสหักเหแสงรุ้งแบบคมฟัน' },
  { id: 'air_cone',        name: 'กรวยเฉือนอากาศพุ่ง',    category: 'ue5wave', phaseHint: 'travel', source: 'vfx-air-shear.js',   desc: 'กรวยอากาศบิดเบี้ยวความเร็วเหนือเสียง' },
  { id: 'air_dome',        name: 'โดมอากาศบิดเบี้ยว',     category: 'ue5wave', phaseHint: 'impact', source: 'vfx-air-shear.js',   desc: 'โดมอากาศหักเหฉากหลังตอนระเบิด' },
  { id: 'sakuga_boom',     name: 'ควัน Sakuga ระเบิด',    category: 'ue5wave', phaseHint: 'impact', source: 'vfx-anime-smoke.js', desc: 'ควัน 3D ตัดเส้นหมึกอนิเมะ + แฉกดาว + รูสลายวงกลม' },
  { id: 'sakuga_wave',     name: 'ควัน Sakuga เรียดพื้น', category: 'ue5wave', phaseHint: 'impact', source: 'vfx-anime-smoke.js', desc: 'คลื่นควันอนิเมะเส้นหมึกกลิ้งเรียดพื้นรอบทิศ' },

  // --- D. UE5 Lightning, 3D Vortex Tornado & Riot Boss Ultimates
  { id: 'lt_thunderbolt',  name: '⚡ ฟ้าผ่า UE5',         category: 'ue5hero', phaseHint: 'impact', source: 'serpent-lightning-fx.js', desc: 'เมฆพายุ + สายฟ้าหลักแตกแขนง + รอยไหม้รากไม้' },
  { id: 'lt_tesla',        name: '⚡ คอยล์เทสล่า UE5',    category: 'ue5hero', phaseHint: 'cast',   source: 'serpent-lightning-fx.js', desc: 'ประจุสายฟ้าสปาร์กแตกแขนงรอบจุดร่าย' },
  { id: 'lt_groundweb',    name: '⚡ สายฟ้าวิ่งพื้น UE5', category: 'ue5hero', phaseHint: 'impact', source: 'serpent-lightning-fx.js', desc: 'ตาข่ายสายฟ้าช็อตแตกกระจายตามพื้นดิน' },
  { id: 'lt_railstrike',   name: '⚡ เรลกันสายฟ้า UE5',   category: 'ue5hero', phaseHint: 'travel', source: 'serpent-lightning-fx.js', desc: 'ลำแสงเรลกันสายฟ้าพุ่งตรงความเร็วสูง' },
  { id: 'vortex_colossus', name: '🌪️ พายุทอร์นาโด 3D',   category: 'ue5hero', phaseHint: 'impact', source: 'vfx-vortex.js',          desc: 'พายุบิดรูปตัว S ริบบิ้นหมุน + ลมดูดจากพื้น' },
  { id: 'riot_slash',      name: '⚔️ Riot ฟันพสุธา',      category: 'ue5hero', phaseHint: 'travel', source: 'serpent-riot-fx.js',     desc: 'คมฟัน 3 มิติเงาดำตัดแสง + รอยผ่าพื้นสไตล์ Riot' },
  { id: 'riot_implosion',  name: '🌑 Riot ดูดสุญญากาศ',   category: 'ue5hero', phaseHint: 'impact', source: 'serpent-riot-fx.js',     desc: 'แรงดูดสุญญากาศ + Impact Frame ขาวดำ' },
  { id: 'riot_meteor',     name: '☄️ Riot หอกอุกกาบาต',   category: 'ue5hero', phaseHint: 'impact', source: 'serpent-riot-fx.js',     desc: 'หอกอุกกาบาตพุ่งเฉียงปักพื้นระเบิดเงาดำตัดทอง' },

  // --- E. 3D Ice Crystals, Houdini VAT 3.0 & Curl Dissolve Particles
  { id: 'ice_crescent',    name: '❄️ หนามน้ำแข็งโค้ง',    category: 'icevat',  phaseHint: 'impact', source: 'vfx-ice-eruption.js',  desc: 'คริสตัลน้ำแข็ง 4 ทรงผุดโค้งหน้าตัวแล้วแตกกระจาย' },
  { id: 'ice_ring',        name: '❄️ วงแหวนคริสตัล',      category: 'icevat',  phaseHint: 'impact', source: 'vfx-ice-eruption.js',  desc: 'วงผลึกน้ำแข็ง 3 มิติพร้อมพื้นน้ำแข็งไหล' },
  { id: 'ice_lance',       name: '❄️ หอกคริสตัลพุ่ง',     category: 'icevat',  phaseHint: 'travel', source: 'vfx-ice-eruption.js',  desc: 'ผลึกน้ำแข็งปลายแหลมพุ่งปักเป้าหมายแล้วแตก' },
  { id: 'vat_fire_burst',  name: '🔥 VAT ระเบิดไฟ 96 เฟรม', category: 'icevat', phaseHint: 'impact', source: 'vfx-vat.js',           desc: 'ก้อนระเบิดไฟ Houdini VAT 3.0 ขอบกัดกร่อน' },
  { id: 'vat_water_crown', name: '💧 VAT มงกุฎน้ำสาด',    category: 'icevat',  phaseHint: 'impact', source: 'vfx-vat.js',           desc: 'มงกุฎน้ำแตกกระเซ็น FLIP 3 มิติ 96 เฟรม' },
  { id: 'vat_phoenix',     name: '🦅 VAT ฟีนิกซ์สยายปีก', category: 'icevat',  phaseHint: 'impact', source: 'vfx-vat.js',           desc: 'นกฟีนิกซ์ 3 มิติสยายปีกแล้วสลายเป็นสะเก็ดไฟ' },
  { id: 'curl_sparks',     name: '✨ ละออง Curl 3D',      category: 'icevat',  phaseHint: 'impact', source: 'vfx-curl-particles.js', desc: 'สะเก็ดไฟ/ประกายน้ำแข็ง/หยดน้ำหมุนวน 3 มิติ' },

  // --- F. Ground Fracture, Aftermath, Parallax Decals & Juice
  { id: 'ground_fissure',  name: 'รอยแยกพื้น + ไฟตามรอย', category: 'ground',  phaseHint: 'impact', source: 'vfx-ground-fracture.js', desc: 'รอยดินแตกจริงพร้อมม่านเปลวไฟลุกขึ้นตามแนวรอยแตก' },
  { id: 'ground_crater',   name: 'หลุมหินแตก (ทุบหนัก)',  category: 'ground',  phaseHint: 'impact', source: 'vfx-ground-fracture.js', desc: 'แผ่นหินดีดตัวแตกเป็นหลุม (ใช้กับท่าทุบหนัก)' },
  { id: 'after_flames',    name: 'พื้นไฟตกค้าง UE5',      category: 'ground',  phaseHint: 'impact', source: 'vfx-aftermath.js',       desc: 'เปลวไฟ Blackbody ลุกติดพื้นหลังกระแทก' },
  { id: 'after_fluid',     name: 'แอ่งของเหลว 3D UE5',    category: 'ground',  phaseHint: 'impact', source: 'vfx-aftermath.js',       desc: 'แอ่งของเหลว + ละอองไหลหมุนวนตามแรงกระแทก' },
  { id: 'decal_ground',    name: 'รอยไหม้/น้ำแข็งลึก 5 ชั้น', category: 'ground', phaseHint: 'impact', source: 'vfx-parallax-decal.js', desc: 'รอยพื้นลึกแบบ Parallax ค่อยๆ เย็นตัวหายไป' },
  { id: 'charge_gather',   name: 'แรงดูดชาร์จพลัง',       category: 'ground',  phaseHint: 'cast',   source: 'vfx-anticipation.js',    desc: 'เส้นพลังดูดเข้าศูนย์กลางก่อนปล่อยท่า' },
  { id: 'impact_frame',    name: '⚡ Impact Frame + สั่น', category: 'ground',  phaseHint: 'impact', source: 'vfx-camera-juice.js',    desc: 'เฟรมกระแทกขาวดำอนิเมะ + กล้องสั่น + แสงสะท้อนพื้น' },
]);

export const VFX_CATALOG_MAP = Object.freeze(
  Object.fromEntries(VFX_CATALOG.map((item) => [item.id, item])),
);

// ============================================================================
// 3. Curated Starter 3-Phase Recipes (ready to try & copy!)
// ============================================================================
export const VFX_PRESET_RECIPES = Object.freeze([
  {
    id: 'solar_blade_vortex',
    label: '🔥 คมเพลิงสุริยะ',
    element: 'solar',
    cast:   ['circle_aim', 'ribbon_helix'],
    travel: ['wave_crescent', 'ribbon_arc', 'air_blade'],
    impact: ['wave_spiral', 'ground_fissure', 'ue5_smoke_donut', 'curl_sparks'],
  },
  {
    id: 'thunder_judgment',
    label: '⚡ อัสนีผ่าพสุธา',
    element: 'lightning',
    cast:   ['circle_ground', 'lt_tesla'],
    travel: ['lt_railstrike', 'air_cone'],
    impact: ['lt_thunderbolt', 'ue5_wave_air', 'impact_frame'],
  },
  {
    id: 'frost_sakuga',
    label: '❄️ ผลึกคลื่นควัน',
    element: 'frost',
    cast:   ['circle_aim', 'charge_gather'],
    travel: ['ice_lance', 'ribbon_arc'],
    impact: ['ice_crescent', 'sakuga_wave', 'decal_ground', 'curl_sparks'],
  },
  {
    id: 'riot_tempest',
    label: '🌪️ พายุพสุธา UE5',
    element: 'wind',
    cast:   ['circle_ground', 'wave_dome'],
    travel: ['wave_crescent', 'fb_slash'],
    impact: ['vortex_colossus', 'ue5_smoke_donut', 'after_fluid'],
  },
  {
    id: 'stylized_burst_combo',
    label: '💥 ระเบิดอนิเมะ',
    element: 'solar',
    cast:   ['circle_aim', 'charge_gather'],
    travel: ['wave_beam', 'ribbon_arc'],
    impact: ['stylized_explosion', 'ground_fissure'],
  },
]);

export function formatRecipe(recipe = {}, element = 'solar') {
  const el = VFX_KIT_ELEMENTS[element] || VFX_KIT_ELEMENTS.solar;
  const names = (arr) => (arr && arr.length
    ? arr.map((id) => {
      const m = VFX_CATALOG_MAP[id];
      return m ? `${m.name} (\`${id}\`)` : `\`${id}\``;
    }).join(' + ')
    : '(ว่าง)');
  return [
    `สูตรสกิล VFX — ธาตุ ${el.label} (${el.id})`,
    `1) ชาร์จ/ร่าย (0.0s): ${names(recipe.cast)}`,
    `2) พุ่ง/ฟัน (0.4s): ${names(recipe.travel)}`,
    `3) กระแทก+พื้น (0.8s): ${names(recipe.impact)}`,
  ].join('\n');
}

// ============================================================================
// 4. Unified VFX Kit Factory (`createVfxKit`)
// ============================================================================
export function createVfxKit({
  heightAt = () => 0,
  fog = { colour: [0.66, 0.84, 0.95], density: 0.008 },
  sunDir = new THREE.Vector3(0.46, 0.80, 0.38).normalize(),
  seed = 20261207,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-unified-kit';

  const fogArr = Array.isArray(fog?.colour)
    ? fog.colour
    : (fog?.colour?.isColor ? [fog.colour.r, fog.colour.g, fog.colour.b]
      : (fog?.colour?.isVector3 ? [fog.colour.x, fog.colour.y, fog.colour.z] : [0.66, 0.84, 0.95]));
  const fogD = fog?.density ?? 0.008;
  const fogColorObj = { colour: new THREE.Color(fogArr[0], fogArr[1], fogArr[2]), density: fogD };
  const fogArrObj = { colour: [...fogArr], density: fogD };
  const sunVec = sunDir.isVector3 ? sunDir.clone().normalize() : new THREE.Vector3(0.46, 0.80, 0.38).normalize();

  // ---- Instantiate all shared & UE5 sub-kits (0 draws when idle) ----
  const waves = createVfxAnimeWaves({ heightAt, fog: fogColorObj, seed: seed + 1 });
  const magicCircles = createVfxMagicCircle({ fog: fogColorObj });
  const flipbook = createVfxFlipbook({ fog: fogColorObj });
  const ribbons = createVfxRibbonTrail({ fog: fogColorObj });
  const airShear = createVfxAirShear({ fog: fogColorObj });
  const juice = createVfxCameraJuice({ heightAt });
  const anticipation = createVfxAnticipation({ fog: fogArrObj });
  const curlParticles = createVfxCurlParticles({ heightAt, fog: fogArrObj });
  const groundFx = createVfxGroundFracture({ heightAt, fog: fogColorObj, sunDir: sunVec, seed: seed + 2 });
  const smokeAfter = createVfxSmokeAftermath({ heightAt, fog: fogColorObj, lightDir: sunVec, seed: seed + 3 });
  const parallaxDecals = createVfxParallaxDecal({ heightAt, fog: fogArrObj, sunDir: sunVec });
  const vat = createVfxVat({ heightAt, fog: fogArrObj, sunDir: sunVec, curlParticles });
  const iceErupt = createVfxIceEruption({ heightAt, fog: fogColorObj, sunDir: sunVec, seed: seed + 4 });
  const ue5Waves = createVfxWaves({ heightAt, fog: fogArrObj, seed: seed + 5 });
  const aftermath = createVfxAftermath({ heightAt, fog: fogArrObj, seed: seed + 6 });
  const vortex = createVfxVortex({ heightAt, fog: fogArrObj, seed: seed + 7 });
  const animeSmoke = createVfxAnimeSmoke({ heightAt, seed: seed + 8, maxPuffs: 140, maxSpikes: 32 });
  const lightning = createSerpentLightningFx({ heightAt, fog: fogArrObj, sun: sunVec, seed: seed + 9, palette: 'electric' });
  const riot = createSerpentRiotFx({ heightAt, fog: fogArrObj, sun: sunVec, seed: seed + 10 });
  const stylizedExplosion = createVfxStylizedExplosion({ heightAt, fog: fogColorObj, seed: seed + 11 });

  const allSubKits = [
    waves, magicCircles, flipbook, ribbons, airShear, juice, anticipation, curlParticles,
    groundFx, smokeAfter, parallaxDecals, vat, iceErupt,
    ue5Waves, aftermath, vortex, animeSmoke, lightning, riot, stylizedExplosion,
  ];
  for (const k of allSubKits) {
    if (k && k.object) object.add(k.object);
  }

  // ---- Active transient choreographies (moving ribbons, flying ice lances, scheduled recipe beats)
  let currentElement = 'solar';
  let nightMode = false;
  let lightningActive = false;
  let lightningAge = 0;
  let riotActive = false;
  let riotAge = 0;
  lightning.object.visible = false;
  riot.object.visible = false;
  const activeRunners = [];
  const pendingBeats = [];
  let transientLight = 0;
  let transientLightHex = VFX_KIT_ELEMENTS.solar.lightHex;
  const transientLightPos = new THREE.Vector3(0, 1.8, 0);

  function getEl(el) {
    return VFX_KIT_ELEMENTS[el || currentElement] || VFX_KIT_ELEMENTS.solar;
  }

  function applyElementPalettes(elId) {
    const el = getEl(elId);
    groundFx.setPalette(el.ground);
    smokeAfter.setPalette(el.smoke);
    vortex.setPalette(el.vortex);
    animeSmoke.setPalette(el.animeSmoke);
    lightning.setPalette(el.lightning);
    ue5Waves.recolor(el.ue5Waves);
    aftermath.recolor(el.ue5After);
    return el;
  }

  function setElement(elId) {
    if (!VFX_KIT_ELEMENTS[elId]) return;
    currentElement = elId;
    applyElementPalettes(elId);
  }

  function pulseLight(pos, hex, gain = 5.5) {
    transientLightPos.set(pos[0], pos[1] + 1.0, pos[2]);
    transientLightHex = hex;
    transientLight = Math.max(transientLight, gain);
  }

  // Helper: animate a ribbon trail along a smooth curved arc from A -> B
  function spawnRibbonArc(a, b, el, scale = 1) {
    const rid = ribbons.begin({
      palette: el.ribbon,
      style: 'anime',
      width: 0.44 * scale,
      life: 0.46,
      minStep: 0.14,
    });
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const sideLen = Math.hypot(dx, dz) || 1;
    const sx = -dz / sideLen, sz = dx / sideLen;
    const dur = 0.34;
    activeRunners.push({
      age: 0,
      dur,
      step(dt, age) {
        const t = clamp(age / dur, 0, 1);
        const arcH = Math.sin(t * Math.PI) * 1.35 * scale;
        const bow = Math.sin(t * Math.PI) * 0.85 * scale;
        ribbons.push(rid, [
          lerp(a[0], b[0], t) + sx * bow,
          lerp(a[1], b[1], t) + arcH,
          lerp(a[2], b[2], t) + sz * bow,
        ]);
      },
      done() { ribbons.end(rid); },
    });
  }

  // Helper: twin helical anime ribbons spiraling up around caster during charge
  function spawnRibbonHelix(origin, el, scale = 1) {
    const rids = [0, 1].map(() => ribbons.begin({
      palette: el.ribbon,
      style: 'anime',
      width: 0.30 * scale,
      life: 0.52,
      minStep: 0.10,
    }));
    const dur = 0.62;
    activeRunners.push({
      age: 0,
      dur,
      step(dt, age) {
        const t = clamp(age / dur, 0, 1);
        for (let i = 0; i < 2; i++) {
          const ang = t * TAU * 1.45 + i * Math.PI;
          const r = lerp(1.45, 0.36, t) * scale;
          const y = lerp(0.18, 2.35, t) * scale;
          ribbons.push(rids[i], [
            origin[0] + Math.cos(ang) * r,
            origin[1] + y,
            origin[2] + Math.sin(ang) * r,
          ]);
        }
      },
      done() { for (const rid of rids) ribbons.end(rid); },
    });
  }

  // Helper: thrown 3D ice crystal flying from origin -> target and shattering on arrival
  function spawnIceLance(origin, target, el, scale = 1) {
    const dir = normDir(origin, target);
    const c = iceErupt.crystal(origin, {
      dir,
      height: 1.55 * scale,
      rad: 0.52 * scale,
      shape: 4,
      grow: 0.10,
      shatter: 0.36,
    });
    const rid = ribbons.begin({ palette: el.ribbon, style: 'anime', width: 0.24 * scale, life: 0.34, minStep: 0.12 });
    const dur = 0.32;
    let roll = 0;
    activeRunners.push({
      age: 0,
      dur,
      step(dt, age) {
        const t = clamp(age / dur, 0, 1);
        roll += dt * 6.5;
        const p = [lerp(origin[0], target[0], t), lerp(origin[1], target[1], t), lerp(origin[2], target[2], t)];
        if (c && c.alive) c.move(p, dir, roll);
        ribbons.push(rid, p);
      },
      done() {
        ribbons.end(rid);
        if (c && c.alive) c.shatter(0.32);
        iceErupt.puff(target, { shards: 12, flecks: 16, vapor: 6, dir: [-dir[0], 0.45, -dir[2]], speed: [2.8, 7.5], size: 1.0 * scale });
      },
    });
  }

  // ---- Main single-effect trigger ----
  function play(id, opts = {}) {
    const el = applyElementPalettes(opts.element || currentElement);
    const scale = opts.scale ?? 1.0;
    const origin = asVec(opts.origin, [-3.0, heightAt(-3.0, 0) + 1.25, 0]);
    const target = asVec(opts.target, [2.6, heightAt(2.6, 0), 0]);
    const originGround = [origin[0], heightAt(origin[0], origin[2]), origin[2]];
    const targetGround = [target[0], heightAt(target[0], target[2]), target[2]];
    const targetMid = [targetGround[0], targetGround[1] + 1.15 * scale, targetGround[2]];
    const dir = opts.dir ? asVec(opts.dir) : normDir(origin, targetMid);
    const yaw = Math.atan2(dir[0], dir[2]);
    const midPt = [
      lerp(origin[0], targetMid[0], 0.48),
      lerp(origin[1], targetMid[1], 0.48),
      lerp(origin[2], targetMid[2], 0.48),
    ];

    switch (id) {
      // --- A. 6 Core 3D Anime Shapes
      case 'wave_crescent':
        waves.crescent(midPt, dir, {
          palette: el.wave, r0: 0.85 * scale, r1: 3.1 * scale, width: 1.05 * scale,
          arc: 2.35, tilt: 0.34, spinRate: 4.8, life: 0.62, chroma: 0.92,
        });
        pulseLight(midPt, el.lightHex, 5.2);
        break;
      case 'wave_spiral':
        waves.spiral([targetGround[0], targetGround[1] + 0.08, targetGround[2]], [0, 1, 0], {
          palette: el.wave, r0: 0.65 * scale, r1: 1.95 * scale, h0: 0.5 * scale, h1: 4.4 * scale,
          width: 0.56 * scale, turns: 1.65, spinRate: 7.0, life: 0.95, chroma: 0.92,
        });
        pulseLight(targetMid, el.lightHex, 6.2);
        break;
      case 'wave_ring':
        waves.ring(midPt, dir, {
          palette: el.wave, r0: 0.5 * scale, r1: 2.8 * scale, life: 0.56, chroma: 0.9,
        });
        pulseLight(midPt, el.lightHex, 4.6);
        break;
      case 'wave_curtain':
        waves.curtain([targetGround[0], targetGround[1] + 0.08, targetGround[2]], [0, 1, 0], {
          palette: el.wave, r0: 0.85 * scale, r1: 2.45 * scale, len0: 0.6 * scale, len1: 4.2 * scale,
          life: 0.78, chroma: 0.92,
        });
        pulseLight(targetMid, el.lightHex, 5.6);
        break;
      case 'wave_beam':
        waves.beam(origin, dir, {
          palette: el.wave, len: Math.max(4.5, Math.hypot(targetMid[0] - origin[0], targetMid[1] - origin[1], targetMid[2] - origin[2]) + 1.2),
          r0: 0.14 * scale, r1: 0.36 * scale, mode: 1, life: 0.44, chroma: 0.94,
        });
        pulseLight(midPt, el.lightHex, 6.0);
        break;
      case 'wave_dome':
        waves.dome([originGround[0], originGround[1] + 0.15, originGround[2]], [0, 1, 0], {
          palette: el.wave, r0: 0.6 * scale, r1: 2.5 * scale, life: 0.72, chroma: 0.88,
        });
        pulseLight(origin, el.lightHex, 5.0);
        break;
      case 'wave_burst': {
        // (Unreal translucent liquid dome + 360° splash fins + ground surge + swirling erosion ribbons + thrown beads)
        const at = [targetGround[0], targetGround[1] + 0.02, targetGround[2]], r1 = 2.6 * scale;
        waves.dome(at, [0, 1, 0], { palette: el.wave, mode: 2, r0: r1 * 0.24, r1, squash: 0.94, alpha: 1, life: 0.50 });
        waves.curtain(at, [0, 1, 0], { palette: el.wave, mode: 2, rad0: r1 * 0.14, rad1: r1 * 0.86, len0: r1 * 0.22, len1: r1 * 1.16, twist: 0.35, alpha: 1, delay: 0.03, life: 0.42 });
        waves.curtain(at, [0, 1, 0], { palette: el.wave, mode: 2, rad0: r1 * 0.22, rad1: r1 * 1.32, len0: r1 * 0.16, len1: r1 * 0.86, twist: -0.45, alpha: 0.98, delay: 0.085, life: 0.48 });
        waves.groundRing(at, { palette: el.wave, mode: 3, radius: 5.2 * scale, crestH: 0.78 * scale, alpha: 1, delay: 0.04, life: 0.54 });
        const bRids = [0, 1, 2].map((i) => ({
          id: ribbons.begin({ palette: el.ribbon, style: 'anime', width: (0.42 - i * 0.04) * scale, life: 0.34, minStep: 0.07 }),
          a0: (i / 3) * Math.PI * 2 + 0.4,
          sweep: 4.3 * (i % 2 === 0 ? 1 : -1),
          maxH: r1 * (0.72 + (i % 2) * 0.22),
        }));
        activeRunners.push({
          t: 0, dur: 0.32,
          step(dt, u) {
            const ease = 1 - Math.pow(1 - u, 2.4);
            for (const b of bRids) {
              if (b.id < 0) continue;
              const ang = b.a0 + b.sweep * u;
              const rr = r1 * (0.30 + 1.05 * ease);
              const yy = targetGround[1] + 0.12 + b.maxH * Math.sin(u * Math.PI * 0.88);
              ribbons.push(b.id, [targetGround[0] + Math.cos(ang) * rr, yy, targetGround[2] + Math.sin(ang) * rr]);
            }
          },
          done() { for (const b of bRids) if (b.id >= 0) ribbons.end(b.id); },
        });
        if (el.wave === 'water') {
          curlParticles.emitBeads(at, { count: 72, elev: [0.12, 1.38], speed: [6.0, 15.5], chunks: 0.18, scale });
          curlParticles.emitBeads(at, { count: 96, elev: [0.08, 1.48], speed: [4.0, 11.2], shell: r1 * 0.88 / scale, delay: 0.16, life: [0.36, 0.82], chunks: 0.24, scale });
        }
        pulseLight(targetGround, el.lightHex, 6.2);
        break;
      }
      case 'wave_ground':
        waves.groundRing([targetGround[0], targetGround[1] + 0.06, targetGround[2]], {
          palette: el.wave, r0: 0.5 * scale, r1: 4.8 * scale, life: 0.75, chroma: 0.9,
        });
        pulseLight(targetGround, el.lightHex, 5.4);
        break;
      case 'wave_flare':
        waves.flare(targetMid, {
          palette: el.wave, size0: 0.35 * scale, size1: 1.55 * scale, stretch: 2.2, life: 0.24, chroma: 0.92,
        });
        pulseLight(targetMid, el.lightHex, 6.4);
        break;

      // --- B. Painted Magic Circles, Anime Ribbons & Flipbooks
      case 'circle_aim':
        magicCircles.spawn({
          pos: [origin[0] + dir[0] * 0.95, origin[1] + 0.1, origin[2] + dir[2] * 0.95],
          normal: dir,
          r0: 0.45 * scale,
          r1: 1.18 * scale,
          style: el.circle,
          duration: 1.25,
        });
        pulseLight(origin, el.lightHex, 4.5);
        break;
      case 'circle_ground':
        magicCircles.spawn({
          pos: [originGround[0], originGround[1] + 0.08, originGround[2]],
          normal: [0, 1, 0],
          r0: 0.8 * scale,
          r1: 2.35 * scale,
          style: el.circle,
          duration: 1.45,
        });
        pulseLight(originGround, el.lightHex, 4.8);
        break;
      case 'ribbon_arc':
        spawnRibbonArc(origin, targetMid, el, scale);
        pulseLight(midPt, el.lightHex, 4.6);
        break;
      case 'ribbon_helix':
        spawnRibbonHelix(originGround, el, scale);
        pulseLight(origin, el.lightHex, 4.8);
        break;
      case 'fb_slash':
        flipbook.play('slash', midPt, { palette: el.flipbook, orient: 'plane', normal: [0, 1, 0], size: 3.4 * scale, life: 0.42 });
        pulseLight(midPt, el.lightHex, 4.8);
        break;
      case 'fb_flame':
        flipbook.play('flame', [targetGround[0], targetGround[1] + 0.15, targetGround[2]], { palette: el.flipbook, orient: 'upright', size: 2.8 * scale, life: 0.56 });
        pulseLight(targetMid, el.lightHex, 5.2);
        break;
      case 'fb_impact':
        flipbook.play('impact', targetMid, { palette: el.flipbook, orient: 'billboard', size: 2.6 * scale, life: 0.34 });
        pulseLight(targetMid, el.lightHex, 6.0);
        break;

      // --- C. UE5 Dynamic Waves, Air Shear & 3D Sakuga Smoke
      case 'ue5_smoke_donut':
        ue5Waves.smoke(targetGround, {
          scale: 0.92 * scale, radius: 5.4 * scale, life: 1.85,
          fireA: el.ue5Waves.mid, fireB: el.ue5Waves.edge, smokeCol: el.ue5Waves.smoke,
        });
        pulseLight(targetMid, el.lightHex, 5.6);
        break;
      case 'ue5_wave_air':
        ue5Waves.air([targetGround[0], targetGround[1] + 0.2, targetGround[2]], {
          scale: 0.95 * scale, radius: 5.8 * scale, life: 0.82,
          colA: el.ue5Waves.core, colB: el.ue5Waves.edge,
        });
        pulseLight(targetMid, el.lightHex, 5.0);
        break;
      case 'ue5_wave_energy':
        ue5Waves.energy([targetGround[0], targetGround[1] + 0.15, targetGround[2]], {
          scale: 0.95 * scale, radius: 4.8 * scale, life: 0.95,
          core: el.ue5Waves.core, mid: el.ue5Waves.mid, edge: el.ue5Waves.edge, spray: el.ue5Waves.spray,
        });
        pulseLight(targetMid, el.lightHex, 6.0);
        break;
      case 'air_blade':
        airShear.blade(midPt, {
          dir, radius: 2.4 * scale, arc: 2.2, speed: 12, life: 0.48,
          refract: 0.026, dispersion: 0.65, rimGain: 0.42, core: el.airCore, edge: el.airEdge,
        });
        break;
      case 'air_cone':
        airShear.cone(origin, {
          dir, radius: 1.45 * scale, length: 6.2 * scale, speed: 24, life: 0.46,
          refract: 0.024, dispersion: 0.62, rimGain: 0.34, core: el.airCore, edge: el.airEdge,
        });
        break;
      case 'air_dome':
        airShear.dome([targetGround[0], targetGround[1] + 0.15, targetGround[2]], {
          radius: 5.2 * scale, height: 3.4 * scale, echo: true, life: 0.64,
          refract: 0.024, dispersion: 0.64, rimGain: 0.32, core: el.airCore, edge: el.airEdge,
        });
        break;
      case 'sakuga_boom':
        animeSmoke.explosion(targetMid, { scale: 1.02 * scale, spikes: 12, count: 20, heat: 0.95 });
        pulseLight(targetMid, el.lightHex, 6.2);
        break;
      case 'sakuga_wave':
        animeSmoke.groundWave(targetGround, { scale: 0.95 * scale, count: 22, radius: 4.8 * scale });
        pulseLight(targetGround, el.lightHex, 5.2);
        break;
      case 'stylized_explosion':
        stylizedExplosion.burst(targetMid, { element: el.id, scale });
        airShear.dome([targetGround[0], targetGround[1] + 0.25, targetGround[2]], {
          radius: 4.4 * scale, height: 3.1 * scale, echo: false, life: 0.46,
          refract: 0.018, dispersion: 0.58, rimGain: 0.14, core: el.airCore, edge: el.airEdge,
        });
        juice.impulse(targetGround, {
          strength: 0.24, fovPunch: 1.4, color: el.lightRgb, radius: 5.5 * scale, duration: 0.34, flashGain: 0.16,
        });
        pulseLight(targetMid, el.lightHex, 7.2);
        break;

      // --- D. UE5 Lightning, 3D Vortex & Riot Boss Ultimates
      case 'lt_thunderbolt':
        lightning.object.visible = true;
        lightning.object.position.set(targetGround[0], targetGround[1], targetGround[2]);
        lightning.object.rotation.y = yaw;
        lightning.play('thunderbolt');
        lightningActive = true;
        lightningAge = 0;
        pulseLight(targetMid, el.lightHex, 7.2);
        break;
      case 'lt_tesla':
        lightning.object.visible = true;
        lightning.object.position.set(originGround[0], originGround[1], originGround[2]);
        lightning.object.rotation.y = yaw;
        lightning.play('tesla');
        lightningActive = true;
        lightningAge = 0;
        pulseLight(origin, el.lightHex, 6.4);
        break;
      case 'lt_groundweb':
        lightning.object.visible = true;
        lightning.object.position.set(targetGround[0], targetGround[1], targetGround[2]);
        lightning.object.rotation.y = yaw;
        lightning.play('groundweb');
        lightningActive = true;
        lightningAge = 0;
        pulseLight(targetGround, el.lightHex, 6.4);
        break;
      case 'lt_railstrike':
        lightning.object.visible = true;
        lightning.object.position.set(midPt[0], targetGround[1], midPt[2]);
        lightning.object.rotation.y = yaw;
        lightning.play('railstrike');
        lightningActive = true;
        lightningAge = 0;
        pulseLight(midPt, el.lightHex, 7.2);
        break;
      case 'vortex_colossus':
        vortex.spawn(targetGround, {
          palette: el.vortex, style: 'colossus', height: 8.2 * scale, r0: 0.40 * scale,
          r1: 1.50 * scale, crownFlare: 3.0 * scale, bend: 1.8 * scale, life: 3.2,
        });
        pulseLight(targetMid, el.lightHex, 6.4);
        break;
      case 'riot_slash':
        riot.object.visible = true;
        riot.object.position.set(targetGround[0], targetGround[1], targetGround[2]);
        riot.object.rotation.y = yaw;
        riot.play('slash');
        riotActive = true;
        riotAge = 0;
        pulseLight(targetMid, 0xffcc44, 6.5);
        break;
      case 'riot_implosion':
        riot.object.visible = true;
        riot.object.position.set(targetGround[0], targetGround[1], targetGround[2]);
        riot.object.rotation.y = yaw;
        riot.play('implosion');
        riotActive = true;
        riotAge = 0;
        pulseLight(targetMid, 0xffcc44, 7.0);
        break;
      case 'riot_meteor':
        riot.object.visible = true;
        riot.object.position.set(targetGround[0], targetGround[1], targetGround[2]);
        riot.object.rotation.y = yaw;
        riot.play('meteor');
        riotActive = true;
        riotAge = 0;
        pulseLight(targetMid, 0xffcc44, 7.2);
        break;

      // --- E. 3D Ice Crystals, Houdini VAT & Curl Particles
      case 'ice_crescent':
        iceErupt.crescent(targetGround, { scale: 0.62 * scale, yaw, radius: 2.6 * scale, duration: 2.8, mid: true });
        pulseLight(targetMid, 0x58c8ff, 5.6);
        break;
      case 'ice_ring':
        iceErupt.ring(targetGround, { scale: 0.72 * scale, radius: 2.8 * scale, duration: 3.0 });
        pulseLight(targetMid, 0x58c8ff, 5.6);
        break;
      case 'ice_lance':
        spawnIceLance(origin, targetMid, el, scale);
        pulseLight(midPt, 0x58c8ff, 5.0);
        break;
      case 'vat_fire_burst':
        vat.fireBurst([targetGround[0], targetGround[1] + 0.1, targetGround[2]], { scale: 0.92 * scale, heavy: true, soft: true });
        pulseLight(targetMid, 0xff7a22, 6.8);
        break;
      case 'vat_water_crown':
        vat.waterGeyser(targetGround, { scale: 1.05 * scale });
        pulseLight(targetMid, 0x4ae0e8, 5.4);
        break;
      case 'vat_phoenix':
        vat.phoenixRise([targetGround[0], targetGround[1] + 0.2, targetGround[2]], { scale: 0.56 * scale, yaw });
        pulseLight(targetMid, 0xff8c28, 6.8);
        break;
      case 'curl_sparks':
        if (el.id === 'frost' || el.id === 'lightning') {
          curlParticles.emitIceDissolve(targetMid, { radius: 0.85 * scale, height: 1.4 * scale, count: 28, scale: 0.95 * scale, life: 0.82 });
        } else if (el.id === 'water') {
          curlParticles.emitWaterDissolve(targetMid, { radius: 0.85 * scale, height: 1.4 * scale, count: 28, scale: 0.95 * scale, life: 0.82 });
        } else {
          curlParticles.emitFireDissolve(targetMid, { radius: 0.85 * scale, height: 1.4 * scale, count: 28, scale: 0.95 * scale, life: 0.82, ash: 0 });
        }
        break;

      // --- F. Ground Fracture, Aftermath, Parallax Decals & Juice
      case 'ground_fissure':
        groundFx.fissure(targetGround, {
          slot: 0, branches: 5, radius: 3.6 * scale, coreWeb: true,
          flameH: 0.95 * scale, flameScale: 0.95, spreadTime: 0.26, duration: 3.8, heavePlates: false,
        });
        smokeAfter.fissureSmoke(targetGround, {
          scale: 0.45 * scale, alphaScale: 0.44, countScale: 0.48, duration: 3.2,
          radius: 3.4 * scale, seams: groundFx.getCrackSeams(0),
        });
        pulseLight(targetGround, el.lightHex, 5.4);
        break;
      case 'ground_crater':
        groundFx.crater(targetGround, { scale: 0.92 * scale, duration: 3.8, radius: 3.8 * scale });
        smokeAfter.craterSmoke(targetGround, {
          scale: 0.48 * scale, duration: 3.2, radius: 3.6 * scale, seams: groundFx.getCrackSeams(0),
        });
        pulseLight(targetGround, el.lightHex, 6.2);
        break;
      case 'after_flames':
        aftermath.flames(targetGround, {
          radius: 3.4 * scale, life: 3.2,
          core: el.ue5After.core, mid: el.ue5After.mid, edge: el.ue5After.edge,
          base: el.ue5After.base, tintMix: el.ue5After.tintMix,
        });
        pulseLight(targetGround, el.lightHex, 5.0);
        break;
      case 'after_fluid':
        aftermath.fluid(targetGround, {
          radius: 3.6 * scale, life: 3.4,
          fluidCore: el.ue5After.fluidCore, edge: el.ue5After.edge,
          spray: el.ue5After.spray, base: el.ue5After.base,
        });
        pulseLight(targetGround, el.lightHex, 4.8);
        break;
      case 'decal_ground':
        if (el.id === 'frost' || el.id === 'lightning') {
          parallaxDecals.iceLake(targetGround, { radius: 3.2 * scale, duration: 3.6, heavy: true });
        } else if (el.id === 'water') {
          parallaxDecals.waterPool(targetGround, { radius: 3.4 * scale, duration: 3.8, heavy: true });
        } else {
          parallaxDecals.lavaCrater(targetGround, { radius: 3.2 * scale, duration: 3.6, heavy: true });
        }
        break;
      case 'charge_gather':
        anticipation.chargeGather(origin, { element: el.anticipation, radius: 2.3 * scale, duration: 0.65, rate: 30 });
        pulseLight(origin, el.lightHex, 4.4);
        break;
      case 'impact_frame':
        juice.impactFrame(targetMid, { element: el.impactEl, heavy: false });
        juice.impulse(targetGround, {
          strength: 0.42, fovPunch: 2.2, color: el.lightRgb, radius: 6.5 * scale, duration: 0.44, flashGain: 0.42,
        });
        pulseLight(targetMid, el.lightHex, 7.0);
        break;
      default:
        break;
    }
  }

  // ---- 3-Phase Staggered Skill Recipe Player ----
  function playRecipe(recipe = {}, opts = {}) {
    pendingBeats.length = 0;
    const el = opts.element || currentElement;
    const scale = opts.scale ?? 1.0;
    const origin = asVec(opts.origin, [-3.0, heightAt(-3.0, 0) + 1.25, 0]);
    const target = asVec(opts.target, [2.6, heightAt(2.6, 0), 0]);
    const phases = [
      { key: 'cast',   delay: 0.00 },
      { key: 'travel', delay: 0.42 },
      { key: 'impact', delay: 0.78 },
    ];
    for (const ph of phases) {
      const list = Array.isArray(recipe[ph.key]) ? recipe[ph.key] : [];
      for (let i = 0; i < list.length; i++) {
        const id = list[i];
        const stagger = ph.delay + i * 0.035;
        if (stagger <= 0.001) {
          play(id, { element: el, origin, target, scale });
        } else {
          pendingBeats.push({ left: stagger, id, opts: { element: el, origin, target, scale } });
        }
      }
    }
  }

  // ---- Per-Frame Update & Auxiliary Render Passes ----
  function update(dt, camera, baseFov = 46) {
    const stepDt = Math.min(Math.max(dt, 0), 0.1);

    // 1. Scheduled recipe beats
    for (let i = pendingBeats.length - 1; i >= 0; i--) {
      pendingBeats[i].left -= stepDt;
      if (pendingBeats[i].left <= 0) {
        const b = pendingBeats.splice(i, 1)[0];
        play(b.id, b.opts);
      }
    }

    // 2. Active motion runners (ribbons, flying crystals)
    for (let i = activeRunners.length - 1; i >= 0; i--) {
      const r = activeRunners[i];
      r.age += stepDt;
      r.step(stepDt, r.age);
      if (r.age >= r.dur) {
        if (r.done) r.done();
        activeRunners.splice(i, 1);
      }
    }

    // 3. Update every sub-kit
    waves.update(stepDt, camera);
    magicCircles.update(stepDt, camera);
    flipbook.update(stepDt, camera);
    ribbons.update(stepDt, camera);
    airShear.update(stepDt, camera);
    juice.stepRealTime(stepDt);
    juice.update(stepDt, camera, baseFov);
    anticipation.update(stepDt, camera);
    curlParticles.update(stepDt, camera);
    groundFx.update(stepDt, camera);
    smokeAfter.update(stepDt, camera);
    parallaxDecals.update(stepDt, camera);
    vat.update(stepDt, camera);
    iceErupt.update(stepDt, camera);
    ue5Waves.update(stepDt, camera);
    aftermath.update(stepDt, camera);
    vortex.update(stepDt, camera);
    animeSmoke.update(stepDt, camera);
    stylizedExplosion.update(stepDt, camera);
    if (lightningActive) {
      lightningAge += stepDt;
      lightning.update(stepDt, camera);
      if (lightningAge > 4.2) {
        lightningActive = false;
        lightning.clear();
        lightning.object.visible = false;
      }
    }
    if (riotActive) {
      riotAge += stepDt;
      riot.update(stepDt, camera);
      if (riotAge > 4.6) {
        riotActive = false;
        riot.clear();
        riot.object.visible = false;
      }
    }

    transientLight *= Math.exp(-stepDt * 3.8);
    if (transientLight < 0.02) transientLight = 0;

    // Combine screen juice across juice + lightning + riot
    const jImp = camera ? juice.getImpactState(camera) : { active: false, ink: 0, shock: 0, uvX: 0.5, uvY: 0.5 };
    const impact = Math.max(
      jImp.ink || 0,
      riotActive ? (riot.screen?.impact || 0) : 0,
      lightningActive ? (lightning.screen?.impact || 0) : 0,
    );
    const flash = Math.max(
      riotActive ? (riot.flash || 0) : 0,
      lightningActive ? (lightning.flash || 0) : 0,
    );

    return {
      impact,
      impactUvX: jImp.active ? jImp.uvX : 0.5,
      impactUvY: jImp.active ? jImp.uvY : 0.5,
      flash,
      lightIntensity: transientLight,
      lightHex: transientLightHex,
      lightPos: transientLightPos,
      animeSmokePalette: ANIME_SMOKE_PALETTES[getEl(currentElement).animeSmoke] || ANIME_SMOKE_PALETTES.ink,
    };
  }

  function renderAuxPasses(renderer, camera) {
    const hasAirShear = airShear.renderDistortion(renderer, camera);
    const hasWaveDistort = waves.renderDistortion(renderer, camera);
    const hasAnimeSmoke = animeSmoke.hasActiveSmoke;
    if (hasAnimeSmoke) animeSmoke.renderMask(renderer, camera);
    return { hasAirShear, hasWaveDistort, hasAnimeSmoke };
  }

  function setSize(w, h, dpr) {
    airShear.setSize(w, h, dpr);
    waves.setDistortionSize(w, h, dpr);
    animeSmoke.setSize(w, h, dpr);
  }

  function setFog({ colour, density } = {}) {
    const arr = Array.isArray(colour)
      ? colour
      : (colour?.isColor ? [colour.r, colour.g, colour.b]
        : (colour?.isVector3 ? [colour.x, colour.y, colour.z] : fogArr));
    const d = density ?? fogD;
    const fc = { colour: new THREE.Color(arr[0], arr[1], arr[2]), density: d };
    const fa = { colour: [...arr], density: d };

    for (const k of [waves, magicCircles, flipbook, ribbons, airShear, groundFx, smokeAfter, iceErupt, stylizedExplosion]) {
      if (k && k.setFog) k.setFog(fc);
    }
    for (const k of [anticipation, curlParticles, parallaxDecals, vat, ue5Waves, aftermath, vortex, lightning, riot]) {
      if (k && k.setFog) k.setFog(fa);
    }
  }

  function setNight(on) {
    nightMode = !!on;
    if (magicCircles.setNight) magicCircles.setNight(nightMode);
  }

  function clear() {
    pendingBeats.length = 0;
    for (const r of activeRunners) if (r.done) r.done();
    activeRunners.length = 0;
    transientLight = 0;
    lightningActive = false;
    lightningAge = 0;
    riotActive = false;
    riotAge = 0;
    for (const k of allSubKits) if (k && k.clear) k.clear();
    lightning.object.visible = false;
    riot.object.visible = false;
  }

  function warm(renderer, targetScene = null, targetCam = null) {
    if (!renderer) return;
    const prevRT = renderer.getRenderTarget();
    for (const k of allSubKits) {
      if (!k || !k.warm) continue;
      if (k === flipbook || k === ribbons || k === stylizedExplosion) k.warm(renderer, targetScene, targetCam);
      else k.warm(renderer);
    }
    // Restore caller's RT (e.g. composer HalfFloat RT) and compile every mesh in the real scene so Δprog = 0 in play
    renderer.setRenderTarget(prevRT);
    if (targetScene && targetCam) {
      const savedVis = [];
      object.traverse((node) => {
        savedVis.push([node, node.visible]);
        node.visible = true;
      });
      renderer.compile(targetScene, targetCam);
      for (const [node, v] of savedVis) node.visible = v;

      // Upload all textures upfront to avoid first-frame GPU upload stutter on mobile
      const texSet = new Set();
      const take = (v) => {
        if (v && v.isTexture && !v.isRenderTargetTexture) texSet.add(v);
        else if (Array.isArray(v)) v.forEach(take);
      };
      targetScene.traverse((o) => {
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of mats) {
          for (const k in m) if (k !== 'uniforms') take(m[k]);
          if (m.uniforms) for (const k in m.uniforms) take(m.uniforms[k]?.value);
        }
      });
      for (const t of texSet) renderer.initTexture(t);
    }
    renderer.setRenderTarget(prevRT);
  }

  function keepClear(heroRoot) {
    if (heroRoot && airShear.keepClear) airShear.keepClear(heroRoot);
  }

  const ready = Promise.all([
    flipbook.ready || Promise.resolve(),
    vat.ready || Promise.resolve(),
  ]);

  return {
    object,
    ready,
    kits: {
      waves, magicCircles, flipbook, ribbons, airShear, juice, anticipation, curlParticles,
      groundFx, smokeAfter, parallaxDecals, vat, iceErupt,
      ue5Waves, aftermath, vortex, animeSmoke, lightning, riot, stylizedExplosion,
    },
    play,
    playRecipe,
    setElement,
    get element() { return currentElement; },
    setFog,
    setNight,
    setSize,
    keepClear,
    renderAuxPasses,
    update,
    clear,
    warm,
    isActive: () => !!(pendingBeats.length || activeRunners.length || animeSmoke.hasActiveSmoke || vat.isActive() || curlParticles.isActive() || groundFx.isActive() || magicCircles.isActive() || stylizedExplosion.isActive()),
  };
}
