# The mocap packs (for whoever makes her moves next)

On 9 Dec 2026 the user sent two free motion-capture packs and asked for them to be put in the project so that the other agents could carry on from them ("เอาลงโปรเจคได้ไหม เผื่อน้องจะได้มาทำต่อได้"). Nothing in the game uses them yet: they are material for moves to come, tried first on a page of their own like every move (`AGENTS.md`), held to the magic jump's standard (`README.md`, *The animation standard*).

## What is in the repo, and what is not

The packs' own files are **not** here, and must never be committed: this repo is public (GitHub Pages serves it), and both packs may be used in a game but not handed on as files (below). `assets/animations/packs/` is in `.gitignore` for them, as `assets/animations/mixamo/` is for Mixamo's moves.

What is here is every clip baked onto the game's characters, in the game's own clip format (the same as `character-anim.js` and every `*-anim.js`: `CHARACTER_ANIM`, 30 frames a second, a turn per VRoid bone, the hips' path in hips heights):

- `rapa-mage-anim.js` (4.4 MB): RapaMotion's *Mage Collection Samples*, all 9 clips.
- `mco-demo-anim.js` (2.9 MB): MoCap Online's free demo pack, its 23 body clips.

Each clip is **whole and as captured**: not cut, not posed for her, feet not laid on the ground by IK, the travel kept in the hips' path (except the `_IPC` ones, made in place). The retarget was checked by pictures of every clip on Vivi beside its source skeleton, from the front and the side (9 Dec 2026): the poses match, the feet stand on the ground.

To try one on a trial page:

```js
import { loadCharacter } from './stylized-character.js';
import { VIVI_GLB } from './vivi-data.js';
import { CHARACTER_ANIM as MAGE } from './rapa-mage-anim.js';
const vivi = await loadCharacter(VIVI_GLB, MAGE);
vivi.play('AS_Feminine_Mage_PowerUp_01', 0);
```

These two files are big: never import them into `index.html` or `vfx-gym.html`. A move that stays gets its own small baked file, cut and posed for her by its own tool, as the fire's and the ice's moves are. Read a clip back into Python with `BakedClip` in `tools/make-souls-magic-anim.py` (it reads any baked `*-anim.js`), or, with the packs on your machine, from the `.vrma` files (below).

## RapaMotion: Mage Collection Samples (`rapa-mage-anim.js`)

A free sample of RapaMotion's Mage series (itch.io `rapamotion.itch.io/magesamples`, also on Gumroad and Fab): 9 moves captured at 60 frames a second, here at 30. The pack ships each move for many skeletons; its Mixamo ones are used (`Mixamo_Ybot`: a man's moves, `Mixamo_Xbot`: the three *Feminine* ones, which suit her best). Its pages say royalty-free and nothing more: treated like Mixamo's, used in the game, never handed on.

| Clip | Length | What it is |
|---|---|---|
| `AS_Mage_Ability_Disk_Throw_Loop` | 5.8 s, loop | an arm swung high, a knee up: a disk thrown over and over |
| `AS_Mage_Ability_Spell_HighRtLight_02` | 4.0 s | a light spell cast high with the right hand |
| `AS_Mage_Ability_SuperBlast_High_EXT` | 44.3 s | a long charged blast: gathered, then both hands pushed out high and held |
| `AS_Mage_Elemental_Air_Conjure_01` | 10.0 s | air conjured: a wide, low stance, the arms sweeping |
| `AS_Mage_Elemental_Fire_Volley_01` | 8.4 s | fire thrown from one hand and the other (tried once as the magic combo's second cast and left out: `README.md`) |
| `AS_Mage_Powerup_Light_01` | 5.2 s | a light power-up, the head bowed, then lifted |
| `AS_Feminine_Mage_Air_02` | 11.1 s | a woman's air move: a knee up, a turn, a step on (1.1 hips heights forward) |
| `AS_Feminine_Mage_CloudCover_01` | 8.1 s | a woman's cloud cover: an arm swept out to the side |
| `AS_Feminine_Mage_PowerUp_01` | 8.4 s | a woman's power-up: the arms spread wide, the knees bent |

## MoCap Online: the free demo pack (`mco-demo-anim.js`)

MoCap Online's *Free MoCap Animation Sampler Pack* (mocaponline.com, also on itch.io), version 2.1: a few clips from its Mobility, Rifle, Ninja, Zombie and LIFE packs, on its MotusMan skeleton (the pack's `FBX/` folder). The free pack comes with MoCap Online's Standard License: a game may use the clips, free or sold, but the files themselves may not be given away, handed on or made public (sharing them within the team making the game is allowed). See mocaponline.com/pages/licensing.

A clip ending `_IPC` is made in place; its twin without it is the same move with its travel kept in the hips' path (take it out, or let the page carry her along it, as `player-moves.js` does with her blink's stop).

| Clip | Length | What it is |
|---|---|---|
| `MOB1_Stand_Relaxed_Idle` | 4.1 s, loop | standing at ease |
| `MOB1_Stand_Relaxed_Fgt_v4` | 6.8 s | standing at ease, shifting about |
| `MOB1_Walk_F`, `_IPC` | 1.2 s, loop | a walk (1.6 hips heights a step pair) |
| `MOB1_Jog_F`, `_IPC` | 0.8 s, loop | a jog (2.8 hips heights a cycle) |
| `MOB1_CrouchWalk_F`, `_IPC` | 1.2 s, loop | a deep crouching walk |
| `MOB1_Stand_Relaxed_to_Walk_F`, `_IPC` | 1.7 s | from standing into a walk |
| `Convo_12_Gesturing_Up_C_Center_Loop` | 17.0 s, loop | talking, one arm lifted as it gestures |
| `Crowd_Seat_LapHds_To_Std_Polite_Clap_Seat_1` | 16.0 s | one of an audience: up, a polite clap, down into a seat |
| `Office_Desk_Laptop` | 14.1 s | sat at a desk, typing (sits on nothing: give it a seat) |
| `Ninja1_Combat_Forward_Roll_v1` | 2.9 s | a fighter's forward roll (3.2 hips heights) |
| `Zombie_Chase_1_Loop`, `_IPC` | 2.6 s, loop | a zombie's lurching chase, arms out |
| `W2_Stand_Relaxed_Idle_v2`, `W2_Stand_Aim_Idle_v2`, `W2_Stand_Aim_To_Relaxed`, `W2_Walk_Aim_F_Loop` (`_IPC`), `W2_Jog_Aim_F_Loop` (`_IPC`) | 0.7–4.7 s | a rifleman's: his hands hold a rifle that is not there |

Where a loop's ends do not quite meet in the capture, the joint shows: the walk's left toes, the talk's right hand.

Not baked: the clips the pack has only for CryEngine (`FightPch_Knockout_V6`, `Zombie_OnFire_2B`, `Convo_08_Directions_A_Left_Loop`, `Walk_08_Listen_Music_Loop`, `MOB1_Stand_Relaxed_To_Walk_L135_Fwd`) or only for Unreal 4's mannequin (`MOB1_Stand_Relaxed_Fgt_v1`, `MOB1_Stand_Relaxed_Idle_v2`, `W2_Walk_F_Loop`): the tools read neither. Nor its rifle, pistol or MotusMan himself.

## Making them again

Ask the user for the two zips (`MageCollectionSamplesFree.zip`, `MCO_Demo_Pack_v2_1.zip`: handing them to whoever works on the game is fine, putting them anywhere public is not) or download them again from the pages above. Then, in the repo folder:

```sh
P=assets/animations/packs                      # in .gitignore: never commit what is in it
unzip MageCollectionSamplesFree.zip -d $P
unzip MCO_Demo_Pack_v2_1.zip 'FBX/*' -d $P/MCO_Demo_Pack
npm install --no-save three@0.170.0
node tools/mixamo-to-vrma.mjs $P/rapa-mage $P/MageCollectionSamplesFree/Mixamo_Ybot/*.fbx $P/MageCollectionSamplesFree/Mixamo_Xbot/*.fbx
find $P/MCO_Demo_Pack/FBX/Animation -name '*.fbx' -not -path '*/M4/*' -not -path '*/Pistol/*' -print0 | xargs -0 node tools/mixamo-to-vrma.mjs $P/mco-demo
```

That leaves a `.vrma` of every clip in `$P/rapa-mage` and `$P/mco-demo`, which `tools/vrma_pose.py` and every move-making tool read like the library's. Then bake, each clip `name:file` (`:loop` or `:once` where the name does not say; the list is at the top of each baked file):

```sh
python3 tools/bake-character-anim.py $P/rapa-mage rapa-mage-anim.js \
  AS_Mage_Ability_Disk_Throw_Loop:AS_Mage_Ability_Disk_Throw_Loop_Mixamo \
  AS_Mage_Ability_Spell_HighRtLight_02:AS_Mage_Ability_Spell_HighRtLight_02_Mixamo \
  AS_Mage_Ability_SuperBlast_High_EXT:AS_Mage_Ability_SuperBlast_High_EXT_Mixamo \
  AS_Mage_Elemental_Air_Conjure_01:AS_Mage_Elemental_Air_Conjure_01_Mixamo \
  AS_Mage_Elemental_Fire_Volley_01:AS_Mage_Elemental_Fire_Volley_01_Mixamo \
  AS_Mage_Powerup_Light_01:AS_Mage_Powerup_Light_01_Mixamo \
  AS_Feminine_Mage_Air_02:Xbot_AS_Feminine_Mage_Air_02 \
  AS_Feminine_Mage_CloudCover_01:Xbot_AS_Feminine_Mage_CloudCover_01 \
  AS_Feminine_Mage_PowerUp_01:Xbot_AS_Feminine_Mage_PowerUp_01
python3 tools/bake-character-anim.py $P/mco-demo mco-demo-anim.js \
  MOB1_Stand_Relaxed_Idle:MOB1_Stand_Relaxed_Idle:loop MOB1_Stand_Relaxed_Fgt_v4:MOB1_Stand_Relaxed_Fgt_v4 \
  MOB1_Walk_F_IPC:MOB1_Walk_F_IPC:loop MOB1_Walk_F:MOB1_Walk_F:loop \
  MOB1_Jog_F_IPC:MOB1_Jog_F_IPC:loop MOB1_Jog_F:MOB1_Jog_F:loop \
  MOB1_CrouchWalk_F_IPC:MOB1_CrouchWalk_F_IPC:loop MOB1_CrouchWalk_F:MOB1_CrouchWalk_F:loop \
  MOB1_Stand_Relaxed_to_Walk_F_IPC:MOB1_Stand_Relaxed_to_Walk_F_IPC MOB1_Stand_Relaxed_to_Walk_F:MOB1_Stand_Relaxed_to_Walk_F \
  Convo_12_Gesturing_Up_C_Center_Loop:Convo_12_Gesturing_Up_C_Center_Loop \
  "Crowd_Seat_LapHds_To_Std_Polite_Clap_Seat_1:Crowd_Seat_LapHds To_Std_Polite_Clap_Seat_1" \
  Office_Desk_Laptop:Office_Desk_Laptop Ninja1_Combat_Forward_Roll_v1:Ninja1_Combat_Forward_Roll_v1 \
  Zombie_Chase_1_Loop_IPC:Zombie_Chase_1_Loop_IPC Zombie_Chase_1_Loop:Zombie_Chase_1_Loop \
  W2_Stand_Relaxed_Idle_v2:W2_Stand_Relaxed_Idle_v2:loop W2_Stand_Aim_Idle_v2:W2_Stand_Aim_Idle_v2:loop \
  W2_Stand_Aim_To_Relaxed:W2_Stand_Aim_To_Relaxed \
  W2_Walk_Aim_F_Loop_IPC:W2_Walk_Aim_F_Loop_IPC W2_Walk_Aim_F_Loop:W2_Walk_Aim_F_Loop \
  W2_Jog_Aim_F_Loop_IPC:W2_Jog_Aim_F_Loop_IPC W2_Jog_Aim_F_Loop:W2_Jog_Aim_F_Loop
```

Two things `tools/mixamo-to-vrma.mjs` learned for them (9 Dec 2026; Mixamo's own files come out as before):

- **MotusMan rests as its skin was bound.** The clip files' own transforms are some pose from the take (sat down, crouched over a rifle), not a rest; every one carries the skinned MotusMan, bound in T-pose, so the rest is read from the skin's bind matrices and then stood in the library's T-pose (his legs are 6° out and 5° back of straight).
- **A rig stood in T-pose is measured with straight legs.** RapaMotion's files rest with arms down and legs spread; their hips height measured as they rest put her hips 9 % too high (her feet off the ground). It is now the hips over the tops of the legs, plus the legs' lengths, plus the ankles' height.
