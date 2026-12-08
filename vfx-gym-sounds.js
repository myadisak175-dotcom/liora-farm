/* ==========================================================================
   vfx-gym-sounds.js  —  the gym's skills heard (vfx-gym.html): fire, ice and water, and ☀️ ตะวันถล่ม
   ("มา ทำเสียง ให้ สกิล เรา กัน ค่ะ ใช้ของ ที่เรามี howler.js earshot อะไรก็แล้วแต่ใส่มา ให้หมดเลยค่ะ ถ้าไม่พอ เอา
   eleven lab", 5 Dec 2026.) One job: each piece of sound begun so that its moment is heard as the thing it belongs
   to is seen.

   The pieces (assets/audio/gym/*.mp3) are made by tools/make-gym-sounds.py: what is in each is told there. Water
   and the ultimate: made with earshot, the tool she sent. Fire: her ElevenLabs takes ("ใส่มา จัดให้หน่อย เลย ค่ะ
   ทั้ง จังหวะ กระแทก จังหวะร่าย เสียง ambient เสียงวัตถุ เสียง อนุภาค"), in the five layers she named, below. Ice: her
   ElevenLabs takes too ("จัดเต็ม มา เลยค่ะ"; "น้ำแข็งเวท กรุบ คม": nothing shrill, no glass), in the same layers. No
   library plays them: the browser's own Web Audio, as the game's other skills use (spear-rain-sounds.js); the gym has
   no steps to wake the sound, so this file wakes its own at the first touch or key.

     shot      an orb is made in her hand and will leave it: the element's shot (a quick one, each of a volley's five)
               or its charged one (a roar that gathers and goes). Its moment: it leaves her hand
     fly       it has left her hand: its own sound in the air, until it lands
     hit       it lands: the element's small burst, or the charged one's great one
     ☀️ ตะวันถล่ม, by vfx-sunfall.js' beats:
       cast       ult-open     the circle drawn, its rim catching, the rise to the lances going up (1.50 s), the pillar
       skyStar    ult-sky      the star's crack, then the ring of fire tearing across the sky
       sunRise    ult-sun      the sun hanging and burning (it dies as the sun draws together); ult-meteor-in for
                               each of the twelve meteors, heard coming down, its moment the landing; ult-meteor-bed,
                               the ground rumbling from the first landing until the sun falls
       meteorHit  ult-meteor-hit-big (the four big ones, near) or ult-meteor-hit (the others, farther: softer, a
                               little late) ("เหมือน เสียงปืนกล แก้ เป็น เสียง อุกกาบาต ตก ลง มา")
       condense   ult-fall     it draws together and falls: a rise cut dead a moment before
       impact     ult-nuke     the crack, the boom, and the long roll under the mushroom cloud as it climbs
       phoenix    ult-phoenix  fire rushing up, the cry as its wings break out of the cloud, three beats of great
                               wings; ult-fade as it burns away

   THE FIRE'S LAYERS: the five she named, and the ground (a piece's `layer`; heard.mix has a gain for each, to tune
   by ear):
     cast       the cast's beat     shot: fire-shot (four takes, one after another), its crest as the orb leaves her
                                    hand; the charged one: fire-meteor (two), a swell over the 0.96 s it gathers,
                                    a breath drawn in, and the roar as it goes
     impact     the impact's beat   hit: fire-hit (four), the blow as it is seen; the meteor's: fire-blast (two)
     object     the thing itself    fly: fire-fly (two; the meteor: fire-fly-big), the fireball's own flame in the
                                    air, falling a little as it goes away from her; it dies where it lands
     particle   its particles       fire-sparks (two) spat as it leaves her hand; fire-embers (three; the meteor's:
                                    fire-embers-big) crackling a moment after it lands
     ambient    what is left        fire-smoulder after a small one (no more than one in half a second); fire-burn
                burning             for five seconds where the meteor came down
     rock       the ground          ("น่าจะ มี พวก เสียง หิน แตก กระจายมา ด้วยนะ"; earshot's stone, none of her takes)
                                    fire-rocks (three): the ground cracks under a blow that cracks it (her own
                                    landing from the charged leap). A hit with info.small (the fire's quick shot and
                                    volley: a puff of flame that breaks nothing) has none. fire-rocks-big
                                    (two): the meteor breaks it and throws its rocks (the kit's eighteen chunks):
                                    the break under the blast, then 0.8 to 2.3 s on the rocks coming down, a knock
                                    where each lands and where it bounces
   THE ICE'S, the same layers (KIT, below, names each element's pieces):
     cast       ice-shot (four), its crest as the arrow leaves her hand; ice-circle (three), each of a volley's
                five rune circles as it appears and opens, a soft clear wind; the charged one: ice-grand (two),
                its two circles opening, the gathering heard as it grows (cold wind, rising air, ice cracking
                as it freezes), the air drawn in, then the snap of ice and a cold roar as the spear goes
     impact     ice-hit (four); the spear's: ice-burst (four), the ground erupting in ice
     object     ice-fly (two; the spear: ice-fly-big), the cold air it cuts, until it lands
     particle   ice-frost (two) spat as it leaves; ice-crackle (three; the spear's: ice-crackle-big), frost crackling
                over the ground a moment after it lands
     ambient    ice-chill after a small one; ice-freeze, the frozen ground settling for five seconds
     rock       the crown: where an arrow lands a crown of crystals grows, trembles and shatters (vfx-vat.js'
                iceShatter): ice-crown (three; the spear's: ice-crown-big), its strain and its cracks where the bake
                says, 0.95 s after the blow (the spear's: 1.23 s); not heard when the page says no crown is drawn
                (info.ground false: the 🧊 VAT chip off)
   THE WATER'S, the same layers, her ElevenLabs takes since 7 Dec 2026 ("น้ำอนิเมะ RPG"; earshot's before; a layer an
   element has no piece for is simply not heard):
     cast       water-shot (four): the combo's casts and a quick throw, the splash as it leaves her hand (the combo's
                fourth a little lower, its drops the big ones); the charged throw (🔱 ปาหอก let go, the lance hurled up
                for ↑ ฝนหอก): water-lance (two)
     impact     water-hit (four), a slap and its splashes; the charged one's and the rain's great spear: water-burst (four)
     object     water-fly (two; the lance: water-fly-big), a jet's rush, until it lands
     particle   water-drops (two; the charged one's: water-drops-big), droplets thrown up a moment after the slap
     ambient    water-drip after a small one (no more than one in half a second); water-puddle (two, in turn) where the
                charged one came down: the water washing out over the ground with the ground's wave, its spray coming
                down on it, 1.3 s (8 Dec 2026: the drops and trickle for four seconds before it were "ใช้ไม่ได้")
   Its held charge (🔱 ปาหอก, the rain's): heard.held('water', 'open'): the water gathers (water-charge: a swell full in
   about a second, the vortex turning on under it while she holds); 'throw', leaves: it dies away as the lance leaves
   her hand; 'drop': given up, at once. (The fire's held cast keeps the game's charge hum: charge-hum.js.)
   Its rain (↑ ฝนหอก): heard.rain('begin', { lead }): the lance hurled up (water-lance); 'launch', when (vfx-water-main.js'
   onRainLaunch: s from now that the seal opens, the first spear lands, the last, the great one): the seal opening
   (water-rain-open), the falling water's hiss from the first landing to just after the last (water-rain-fall), the
   great spear rushing down (water-fly-big); 'strike', { great }: a spear lands. One lands every 45 ms: a blow for each
   would be a machine gun ("เหมือนเสียงปืนกล"), so a hit is heard now and then, 80 to 240 ms apart, never evenly,
   softer or louder, higher or lower; the rest are in the hiss. The great spear: the burst, its drops, its puddle.
   Its beam (💦 บีมน้ำ: vfx-water-stream.js made big, 8 Dec 2026, in place of the stream; held, it fires, as the stream
   was; her ElevenLabs takes, "เสียงใหม่"): heard.beam('charge'): the water gathers between her hands (water-beam-charge:
   a swirl and a deep hum rising; a third of a second of it is heard before the blast); 'fire', { due }: it pours `due` s
   from now (water-beam-fire: its blast, then the torrent roaring on for as long as she holds, 4.4 s of it), the
   gathering dying under it; 'end': she lets go, the roar dies as the last of it runs out; 'hit', { first }: it strikes a
   thing: the first of this pour (the burst and its big drops) or one it is swung onto (a hit, its drops); 'last': the
   last of it lands (big drops, a puddle); 'drop': given up before it poured.

     const heard = createGymSounds({ sunfall: SUNFALL_TIME })
     heard.shot(element, info, leaves)     the kits' onCast: element 'fire' | 'ice' | 'water'; info.heavy: the charged
                                           one; info.kind 'volley': one of five; info.finisher: a combo's last beat
                                           (lower, and its blow's drops the big ones); leaves: s from now it leaves
                                           her hand
     heard.fly(element, info)              the kits' onFly: heard only as it leaves (info.launching)
     heard.hit(element, info)              the kits' onImpact (info.heavy; info.small: it broke nothing; info.ground
                                           false: what would break there is not drawn)
     heard.ult(name, data)                 vfx-sunfall.js' onBeat
     heard.circle(element, { index, of, due })   a circle of magic opening alone (the ice's arch: ice-arch, each
                                           forming with a crunch): its crest due s from now, each of `of` a little
                                           fuller and higher
     heard.held(element, what, leaves)     a held charge, 'water' (water-charge) or 'ice' (ice-hold: a cold wind
                                           swirling up, ice creaking): 'open' | 'throw' (leaves: s from now) | 'drop'
                                           (whatever is held)
     heard.rain(what, data)                the water's rain: 'begin' ({ lead }) | 'launch' (when) | 'strike' ({ great })
     heard.beam(what, data)                the water's beam: 'charge' | 'fire' ({ due }) | 'end' | 'hit' ({ first }) |
                                           'last' | 'drop'
     heard.stop()                          what is heard dies away at once (the page is cleared)
     heard.on = false                      silent (the page's 🔊 chip)
     heard.pace = 0.5                      the page runs slow: what is timed ahead comes that much later
     heard.mix.particle = 0.6              a layer's gain (cast, impact, object, particle, ambient, rock: 1 each)
     heard.volume = 1      heard.stats (for a test, or the console)

   Her live parry (6 Dec 2026): heard.parry('cast' | 'raise' | 'take' | 'struck' | 'back', info), told by
   parry-drill.js' and hex-parry.js' events (the method says what each is). First earshot's; then, the same night, her
   ElevenLabs takes ("Eleven lab"; she chose "บาเรียเวทอนิเมะ": a barrier of clear magic, its perfect parry a clear keen
   ring): every piece but the far burst. What each take is and how it is cut: tools/make-gym-sounds.py.

   Her voice (8 Dec 2026): heard.say(line, { due }), its moment `due` s from now; the layer `voice`. On every combo,
   a line a beat, rising to the cry: 'fu' (a soft closed breath), 'hup' (a crisp one), 'ha' (an open one), each of two
   takes in turn ("เพิ่ม เสียงจังหวะ อื่น … ทำ เป็น เสียงหายใจแนวๆ อื่น"), then 'ya', the rising "Ya!" of the game's old
   water finisher (assets/audio/finish-1.mp3). All cut by tools/make-gym-voice.py. A breath's moment is its attack: she
   breathes out as the blow leaves her hand. The cry's is the blow it comes before: she cries out as it is made, and it
   lands on her heels. (Before them the same day, Gigi's voice on every beat, the volley and the ultimate: "เสียงไม่ไหว …
   ไม่ต้องพูดขนาดนี้ก็ได้นะ", then "เสียงน้ำของเก่าเราดีมาก พูดแค่ย๊า".) One mouth: a line cuts short the one she was saying.

   The small sounds (8 Dec 2026: "ไล่เก็บ พวก เสียง เล็กๆ กันดี กว่า เช่นเสียง พุ่งน้ำแข็ง เสียง ตอน ชาจ เสียง คลื่น ดีเทล
   เสียงเล็กๆ"): what was seen and not heard, each under what it goes with. Her ElevenLabs takes, each element in its
   style; cut by tools/make-gym-small-sounds.py (what each is, there):
     heard.swing(element, { beat, wave, due })   a slash of the combo (คลื่นฟัน), its crest due s from now: the ice's
                                           (ice-slash), the water's (water-slash), a beat fuller than the one before; the
                                           fourth's two crossed, the second a breath after and lower; wave: the crescent
                                           that flies on to what she casts at (lower)
     heard.gust(element, { big, due })     the wind about her feet on the combo's big beats: the ice's frost wind
                                           (ice-gust), the water's swirl (water-swirl); big: the fourth
     heard.dart(element, { index, of, due, sky })   one thrown crystal leaving (พุ่งน้ำแข็ง: ice-dart), each of `of` a
                                           little louder and higher; sky: one of the sky rain's leaving for the ground
                                           (lower, softer, no more than one in 110 ms)
     heard.form(element, { grand })        a crystal of the sky rain freezing into being (ice-form; no more than one in
                                           120 ms, but the great one)
     heard.hail('begin' | 'end')           the sky rain's rush (ice-rain): from its first crystal, swelling and dying
                                           away; 'end', the great one lands: what is left of it dies at once
     heard.step(element, level)            a level of a held charge reached (ตอนชาร์จ): the water's surge
                                           (water-surge), the fire's flare (fire-flare), each level higher and fuller
     heard.leap(element, { due })          the fire's fourth beat: her leap off the ground (fire-leap), its crest due s
                                           from now

   A sound told to begin before the sound is awake (the very first touch: a browser wakes it as the finger comes
   up) is looked for a while longer and then comes in from where it would have been.
   ========================================================================== */

export const MADE = 12;        // raise when the files are made again (they are fetched with ?v=MADE)

// name: top: s into it that its moment lies (tools/make-gym-sounds.py prints them); gain: of its level; layer: which
// of the five it is (the fire's)
export const PIECES = {
  'fire-shot-1':     { top: 0.240, gain: 0.88, layer: 'cast' },
  'fire-shot-2':     { top: 0.240, gain: 0.88, layer: 'cast' },
  'fire-shot-3':     { top: 0.240, gain: 0.88, layer: 'cast' },
  'fire-shot-4':     { top: 0.240, gain: 0.88, layer: 'cast' },
  'fire-meteor-1':   { top: 0.960, gain: 1.00, layer: 'cast' },
  'fire-meteor-2':   { top: 0.960, gain: 1.00, layer: 'cast' },
  'fire-hit-1':      { top: 0.010, gain: 0.80, layer: 'impact' },
  'fire-hit-2':      { top: 0.010, gain: 0.80, layer: 'impact' },
  'fire-hit-3':      { top: 0.010, gain: 0.80, layer: 'impact' },
  'fire-hit-4':      { top: 0.010, gain: 0.80, layer: 'impact' },
  'fire-blast-1':    { top: 0.010, gain: 0.72, layer: 'impact' },
  'fire-blast-2':    { top: 0.010, gain: 0.72, layer: 'impact' },
  'fire-fly-1':      { top: 0.000, gain: 0.80, layer: 'object' },
  'fire-fly-2':      { top: 0.000, gain: 0.80, layer: 'object' },
  'fire-fly-big':    { top: 0.000, gain: 0.80, layer: 'object' },
  'fire-sparks-1':   { top: 0.030, gain: 0.80, layer: 'particle' },
  'fire-sparks-2':   { top: 0.030, gain: 0.80, layer: 'particle' },
  'fire-embers-1':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'fire-embers-2':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'fire-embers-3':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'fire-embers-big': { top: 0.000, gain: 0.65, layer: 'particle' },
  'fire-smoulder':   { top: 0.000, gain: 1.00, layer: 'ambient' },
  'fire-burn':       { top: 0.000, gain: 0.90, layer: 'ambient' },
  'fire-rocks-1':    { top: 0.010, gain: 0.80, layer: 'rock' },
  'fire-rocks-2':    { top: 0.010, gain: 0.80, layer: 'rock' },
  'fire-rocks-3':    { top: 0.010, gain: 0.80, layer: 'rock' },
  'fire-rocks-big-1': { top: 0.010, gain: 0.80, layer: 'rock' },
  'fire-rocks-big-2': { top: 0.010, gain: 0.80, layer: 'rock' },
  'ice-shot-1':      { top: 0.200, gain: 0.88, layer: 'cast' },
  'ice-shot-2':      { top: 0.200, gain: 0.88, layer: 'cast' },
  'ice-shot-3':      { top: 0.200, gain: 0.88, layer: 'cast' },
  'ice-shot-4':      { top: 0.200, gain: 0.88, layer: 'cast' },
  'ice-circle-1':    { top: 0.000, gain: 0.85, layer: 'cast' },      // (as the circle appears: it opens 0.075 s on)
  'ice-circle-2':    { top: 0.000, gain: 0.85, layer: 'cast' },
  'ice-circle-3':    { top: 0.000, gain: 0.85, layer: 'cast' },
  'ice-arch-1':      { top: 0.180, gain: 1.00, layer: 'cast' },      // (the ice charge's arch: each circle as it forms)
  'ice-arch-2':      { top: 0.150, gain: 1.00, layer: 'cast' },
  'ice-arch-3':      { top: 0.220, gain: 1.00, layer: 'cast' },
  'ice-arch-4':      { top: 0.200, gain: 1.00, layer: 'cast' },
  'ice-hold-1':      { top: 0.000, gain: 0.62, layer: 'cast' },      // (the ice charge held: heard.held, under the circles' crunches)
  'ice-hold-2':      { top: 0.000, gain: 0.62, layer: 'cast' },
  'ice-grand-1':     { top: 0.900, gain: 1.00, layer: 'cast' },
  'ice-grand-2':     { top: 0.900, gain: 1.00, layer: 'cast' },
  'ice-hit-1':       { top: 0.010, gain: 0.92, layer: 'impact' },
  'ice-hit-2':       { top: 0.010, gain: 0.92, layer: 'impact' },
  'ice-hit-3':       { top: 0.010, gain: 0.92, layer: 'impact' },
  'ice-hit-4':       { top: 0.010, gain: 0.92, layer: 'impact' },
  'ice-burst-1':     { top: 0.010, gain: 0.85, layer: 'impact' },
  'ice-burst-2':     { top: 0.010, gain: 0.85, layer: 'impact' },
  'ice-burst-3':     { top: 0.010, gain: 0.85, layer: 'impact' },
  'ice-burst-4':     { top: 0.010, gain: 0.85, layer: 'impact' },
  'ice-fly-1':       { top: 0.000, gain: 0.80, layer: 'object' },
  'ice-fly-2':       { top: 0.000, gain: 0.80, layer: 'object' },
  'ice-fly-big':     { top: 0.000, gain: 0.80, layer: 'object' },
  'ice-frost-1':     { top: 0.030, gain: 0.80, layer: 'particle' },
  'ice-frost-2':     { top: 0.030, gain: 0.80, layer: 'particle' },
  'ice-crackle-1':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'ice-crackle-2':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'ice-crackle-3':   { top: 0.000, gain: 0.90, layer: 'particle' },
  'ice-crackle-big': { top: 0.000, gain: 0.65, layer: 'particle' },
  'ice-chill':       { top: 0.000, gain: 1.00, layer: 'ambient' },
  'ice-freeze':      { top: 0.000, gain: 0.90, layer: 'ambient' },
  'ice-crown-1':     { top: 0.010, gain: 0.80, layer: 'rock' },      // (from the blow: its crown shatters 0.95 s on)
  'ice-crown-2':     { top: 0.010, gain: 0.80, layer: 'rock' },
  'ice-crown-3':     { top: 0.010, gain: 0.80, layer: 'rock' },
  'ice-crown-big-1': { top: 0.010, gain: 0.80, layer: 'rock' },      // (the spear's: 1.23 s on)
  'ice-crown-big-2': { top: 0.010, gain: 0.80, layer: 'rock' },
  'water-shot-1':    { top: 0.200, gain: 0.78, layer: 'cast' },
  'water-shot-2':    { top: 0.200, gain: 0.78, layer: 'cast' },
  'water-shot-3':    { top: 0.200, gain: 0.78, layer: 'cast' },
  'water-shot-4':    { top: 0.200, gain: 0.78, layer: 'cast' },
  'water-lance-1':   { top: 0.300, gain: 1.00, layer: 'cast' },
  'water-lance-2':   { top: 0.300, gain: 1.00, layer: 'cast' },
  'water-charge':    { top: 0.000, gain: 0.85, layer: 'cast' },      // (held: heard.held; faded where she lets go)
  'water-hit-1':     { top: 0.020, gain: 0.80, layer: 'impact' },
  'water-hit-2':     { top: 0.010, gain: 0.80, layer: 'impact' },
  'water-hit-3':     { top: 0.010, gain: 0.80, layer: 'impact' },
  'water-hit-4':     { top: 0.010, gain: 0.80, layer: 'impact' },
  'water-burst-1':   { top: 0.020, gain: 0.76, layer: 'impact' },
  'water-burst-2':   { top: 0.020, gain: 0.76, layer: 'impact' },
  'water-burst-3':   { top: 0.020, gain: 0.76, layer: 'impact' },
  'water-burst-4':   { top: 0.020, gain: 0.76, layer: 'impact' },
  'water-fly-1':     { top: 0.000, gain: 0.75, layer: 'object' },
  'water-fly-2':     { top: 0.000, gain: 0.75, layer: 'object' },
  'water-fly-big':   { top: 0.000, gain: 0.80, layer: 'object' },
  'water-drops-1':   { top: 0.000, gain: 0.72, layer: 'particle' },
  'water-drops-2':   { top: 0.000, gain: 0.72, layer: 'particle' },
  'water-drops-big': { top: 0.000, gain: 0.61, layer: 'particle' },
  'water-drip':      { top: 0.000, gain: 0.90, layer: 'ambient' },
  'water-puddle-1':  { top: 0.000, gain: 0.95, layer: 'ambient' },      // (the water's ground, 8 Dec 2026: tools/make-gym-small-sounds.py)
  'water-puddle-2':  { top: 0.000, gain: 0.95, layer: 'ambient' },
  'water-beam-charge-1': { top: 0.000, gain: 0.66 },                  // (held: from her press, faded where she lets go)
  'water-beam-charge-2': { top: 0.000, gain: 0.66 },
  'water-beam-fire-1':   { top: 0.060, gain: 0.92, layer: 'cast' },    // (its moment: the blast as the water leaves her)
  'water-beam-fire-2':   { top: 0.060, gain: 0.92, layer: 'cast' },
  'water-beam-fire-3':   { top: 0.060, gain: 0.92, layer: 'cast' },
  'water-beam-fire-4':   { top: 0.060, gain: 0.92, layer: 'cast' },
  'water-rain-open': { top: 0.400, gain: 0.85, layer: 'cast' },      // (its moment: the seal opens in the sky)
  'water-rain-fall': { top: 0.000, gain: 0.70, layer: 'object' },    // (from just before the first spear lands)
  'ult-open':     { top: 0.000, gain: 0.72 },      // (from her cast: the launch is 1.5 s into it, as it is into the skill)
  'ult-sky':      { top: 0.080, gain: 0.75 },
  'ult-sun':      { top: 0.000, gain: 0.85 },
  'ult-meteor-in-1':  { top: 0.516, gain: 0.72 },     // (a meteor coming down: its moment, the landing, is its end)
  'ult-meteor-in-2':  { top: 0.500, gain: 0.72 },
  'ult-meteor-in-3':  { top: 0.500, gain: 0.72 },
  'ult-meteor-in-4':  { top: 0.500, gain: 0.72 },
  'ult-meteor-hit-big-1': { top: 0.010, gain: 0.85 },
  'ult-meteor-hit-big-2': { top: 0.010, gain: 0.85 },
  'ult-meteor-hit-big-3': { top: 0.010, gain: 0.85 },
  'ult-meteor-hit-big-4': { top: 0.010, gain: 0.85 },
  'ult-meteor-hit-1': { top: 0.000, gain: 0.30 },
  'ult-meteor-hit-2': { top: 0.000, gain: 0.30 },
  'ult-meteor-hit-3': { top: 0.000, gain: 0.30 },
  'ult-meteor-hit-4': { top: 0.000, gain: 0.30 },
  'ult-meteor-bed':   { top: 0.000, gain: 0.50 },
  'ult-fall':     { top: 0.000, gain: 0.70 },      // (from the sun drawing together: silent as it lands, 0.8 s on)
  'ult-nuke':     { top: 0.050, gain: 1.00 },      // (the loudest thing there is: everything else stands under it)
  'ult-phoenix':  { top: 0.000, gain: 0.62 },      // (from the phoenix's beat: its cry 0.88 s on, as its wings break out)
  'ult-fade':     { top: 0.000, gain: 0.90 },
  // her live parry (heard.parry, below): her ElevenLabs takes; the far burst earshot's
  'parry-cast-1':    { top: 0.950, gain: 0.90, layer: 'cast' },
  'parry-cast-2':    { top: 0.950, gain: 0.90, layer: 'cast' },
  'parry-cast-3':    { top: 0.950, gain: 0.90, layer: 'cast' },
  'parry-raise-1':   { top: 0.010, gain: 0.90, layer: 'cast' },
  'parry-raise-2':   { top: 0.010, gain: 0.90, layer: 'cast' },
  'parry-raise-3':   { top: 0.010, gain: 0.90, layer: 'cast' },
  'parry-take-1':    { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-take-2':    { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-take-3':    { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-take-4':    { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-perfect-1': { top: 0.010, gain: 1.00, layer: 'impact' },
  'parry-perfect-2': { top: 0.010, gain: 1.00, layer: 'impact' },
  'parry-struck-1':  { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-struck-2':  { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-struck-3':  { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-struck-4':  { top: 0.010, gain: 0.90, layer: 'impact' },
  'parry-back':      { top: 0.010, gain: 0.85, layer: 'particle' },
  // her voice (heard.say; tools/make-gym-voice.py): the cry's top is the blow after it; a breath's, its attack, on the blow
  'voice-ya':        { top: 0.340, gain: 1.00, layer: 'voice' },
  'voice-fu-1':      { top: 0.094, gain: 1.00, layer: 'voice' },
  'voice-fu-2':      { top: 0.078, gain: 1.00, layer: 'voice' },
  'voice-hup-1':     { top: 0.077, gain: 1.00, layer: 'voice' },
  'voice-hup-2':     { top: 0.077, gain: 1.00, layer: 'voice' },
  'voice-ha-1':      { top: 0.098, gain: 1.00, layer: 'voice' },
  'voice-ha-2':      { top: 0.106, gain: 1.00, layer: 'voice' },
  // the small sounds (tools/make-gym-small-sounds.py): a whoosh's top is its crest; a charge's level and a crystal forming,
  // told only as they happen, their attack
  'ice-dart-1':      { top: 0.062, gain: 1.00, layer: 'object' },
  'ice-dart-2':      { top: 0.052, gain: 1.00, layer: 'object' },
  'ice-dart-3':      { top: 0.056, gain: 1.00, layer: 'object' },
  'ice-slash-1':     { top: 0.093, gain: 1.00, layer: 'cast' },
  'ice-slash-2':     { top: 0.098, gain: 1.00, layer: 'cast' },
  'ice-gust-1':      { top: 0.233, gain: 1.00, layer: 'cast' },
  'ice-gust-2':      { top: 0.328, gain: 1.00, layer: 'cast' },
  'ice-form-1':      { top: 0.049, gain: 1.00, layer: 'particle' },
  'ice-form-2':      { top: 0.086, gain: 1.00, layer: 'particle' },
  'ice-form-3':      { top: 0.093, gain: 1.00, layer: 'particle' },
  'ice-rain':        { top: 0.000, gain: 1.00, layer: 'object' },      // (its moment its beginning, the first crystal: its crest 0.695 s on)
  'water-slash-1':   { top: 0.063, gain: 1.00, layer: 'cast' },
  'water-slash-2':   { top: 0.015, gain: 1.00, layer: 'cast' },
  'water-swirl-1':   { top: 0.148, gain: 1.00, layer: 'cast' },
  'water-swirl-2':   { top: 0.136, gain: 1.00, layer: 'cast' },
  'water-surge-1':   { top: 0.000, gain: 1.00, layer: 'cast' },
  'water-surge-2':   { top: 0.000, gain: 1.00, layer: 'cast' },
  'fire-flare-1':    { top: 0.005, gain: 1.00, layer: 'cast' },
  'fire-flare-2':    { top: 0.029, gain: 1.00, layer: 'cast' },
  'fire-leap-1':     { top: 0.249, gain: 1.00, layer: 'cast' },
  'fire-leap-2':     { top: 0.313, gain: 1.00, layer: 'cast' },
};
// Each element's pieces besides its shot (ELEMENT-shot), its blow (ELEMENT-hit) and its flight (ELEMENT-fly,
// ELEMENT-fly-big); a piece it has none of is simply not heard:
//   big     its charged one: the cast, the blow
//   sparks  spat as it leaves her hand
//   circle  a volley's rune circles, each heard as it appears (the charged one's are in its own piece)
//   after   a moment after it lands (a small one, the charged one)
//   left    what is left there (a small one: no more than one in half a second; the charged one); leftAt: s after the
//           blow each begins (0.12, 0.30 if not said)
//   ground  what breaks where it lands (small, charged), and how far its pitch may stray: the ice's crown shatters
//           inside its piece where the bake says (a pitch that strays moves that moment with it: hardly at all)
//   the small sounds (the header): slash, gust (the combo's), dart, form, hail (the ice's thrown crystals, the sky
//   rain's), step (a held charge's levels), leap (the fire's fourth beat)
const KIT = {
  fire: { big: ['fire-meteor', 'fire-blast'], sparks: 'fire-sparks', charge: 'fire-burn', after: ['fire-embers', 'fire-embers-big'],
          left: ['fire-smoulder', 'fire-burn'], ground: ['fire-rocks', 'fire-rocks-big'], stray: [0.08, 0.04],
          step: 'fire-flare', leap: 'fire-leap' },
  ice: { big: ['ice-grand', 'ice-burst'], sparks: 'ice-frost', circle: 'ice-circle', arch: 'ice-arch', charge: 'ice-hold', after: ['ice-crackle', 'ice-crackle-big'],
         left: ['ice-chill', 'ice-freeze'], ground: ['ice-crown', 'ice-crown-big'], stray: [0.015, 0.015],
         slash: 'ice-slash', gust: 'ice-gust', dart: 'ice-dart', form: 'ice-form', hail: 'ice-rain' },
  water: { big: ['water-lance', 'water-burst'], charge: 'water-charge', after: ['water-drops', 'water-drops-big'],
           left: ['water-drip', 'water-puddle'], leftAt: [0.12, 0.05], stray: [0.06, 0.04],
           slash: 'water-slash', gust: 'water-swirl', step: 'water-surge' },
};
// a sound that has several takes (NAME-1 ...): each once before any comes again, never the same twice running
const SETS = { 'fire-shot': 4, 'fire-meteor': 2, 'fire-hit': 4, 'fire-blast': 2, 'fire-fly': 2, 'fire-sparks': 2, 'fire-embers': 3, 'fire-rocks': 3, 'fire-rocks-big': 2,
  'ice-shot': 4, 'ice-circle': 3, 'ice-grand': 2, 'ice-hit': 4, 'ice-burst': 4, 'ice-fly': 2, 'ice-frost': 2, 'ice-crackle': 3, 'ice-crown': 3, 'ice-crown-big': 2,
  'water-shot': 4, 'water-lance': 2, 'water-hit': 4, 'water-burst': 4, 'water-fly': 2, 'water-drops': 2, 'ice-arch': 4, 'ice-hold': 2,
  'water-beam-charge': 2, 'water-beam-fire': 4,
  'ult-meteor-in': 4, 'ult-meteor-hit': 4, 'ult-meteor-hit-big': 4,
  'parry-cast': 3, 'parry-raise': 3, 'parry-take': 4, 'parry-perfect': 2, 'parry-struck': 4,
  'voice-fu': 2, 'voice-hup': 2, 'voice-ha': 2,
  'ice-dart': 3, 'ice-slash': 2, 'ice-gust': 2, 'ice-form': 3, 'water-slash': 2, 'water-swirl': 2, 'water-surge': 2,
  'fire-flare': 2, 'fire-leap': 2, 'water-puddle': 2,
};
const HERO = (i) => i % 3 === 1;   // which of the ultimate's twelve meteors are the big ones: vfx-sunfall.js' own rule
const has = (name) => !!(PIECES[name] || SETS[name]);
const GLIDE = [0.88, 0.8];    // a thing going away from her: its sound falls to so much of its pitch, over so many s
const LANDS = 0.07;           // s its own sound takes to die where it lands
const AT = new URL('./assets/audio/gym/', import.meta.url).href;
const MASTER = 1.0;           // the whole of it, at volume 1
const STOP = 0.12;            // s what is heard takes to die away when it is stopped
const WAIT = 8, EVERY = 80;   // a sound told before the sound is awake: looked for so many times, so many ms apart

export function createGymSounds({ sunfall = null, volume = 1 } = {}) {
  let ctx = null, out = null, vol = volume, on = true, pace = 1, failed = null, seed = 20261205;
  const raw = {}, bufs = {}, voices = new Set(), flights = [], last = {}, bags = {};
  const mix = { cast: 1, impact: 1, object: 1, particle: 1, ambient: 1, rock: 1, voice: 1 };
  const stats = { played: 0, late: 0, dropped: 0, by: {}, layers: {}, last: [] };
  const parried = {};     // her parry's sounds: when each kind was last told, and how many in that same moment
  const lefted = {};      // when each element's small one last left something (no more than one in half a second)
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // the files: fetched at once (no touch is needed for that), decoded when the sound is awake
  for (const name of Object.keys(PIECES)) {
    fetch(`${AT}${name}.mp3?v=${MADE}`).then((r) => { if (!r.ok) throw new Error(name + ': HTTP ' + r.status); return r.arrayBuffer(); })
      .then((b) => { raw[name] = b; if (ctx) decode(name); })
      .catch((err) => { failed = failed || err; console.warn('[gym sounds]', err); });
  }
  function decode(name) {
    const b = raw[name];
    if (!b || bufs[name] || !ctx) return;
    delete raw[name];
    ctx.decodeAudioData(b, (buf) => { bufs[name] = buf; }, (err) => { failed = failed || err; console.warn('[gym sounds] not decoded:', name, err); });
  }
  // the sound, woken by a touch or a key (a browser lets it begin nowhere else): a gain and a limiter of its own
  // (the ultimate has a dozen pieces sounding at once)
  function wake() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (err) { failed = failed || err; return; }
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -5; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.14;
      out = ctx.createGain(); out.gain.value = on ? MASTER * vol : 0;
      out.connect(limiter).connect(ctx.destination);
      for (const name of Object.keys(PIECES)) decode(name);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* (not yet: the next touch) */ });
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, true);
  const lag = () => Math.min(0.15, (ctx && (ctx.outputLatency || ctx.baseLatency)) || 0);

  let speaking = null;   // (the line she is saying: heard.say)
  const beaming = { charge: null, fire: null };      // (the water's beam, while it is heard: heard.beam)
  let holding = null;    // (the water's held charge, while it is heard: heard.held)
  const rained = { next: -1e9, dive: null };      // (the rain's: when a landing may next be heard; the great spear's dive)
  const small = { darted: -1e9, formed: -1e9, hail: null };      // (the sky rain's: when a dart, a forming may next be heard; its rush)
  // a piece, its moment `due` s from now (told `gone` s ago)
  function begin(name, due, gain, rate, gone, glide) {
    const p = PIECES[name], buf = bufs[name];
    if (!buf) { stats.dropped++; return null; }
    const now = ctx.currentTime;
    // where it would begin for its moment to fall when it is due. In time for that: begun a little sooner still, by
    // what the phone takes to play it. Too late for that (a blow is told as it lands): begun now, from so far into
    // itself, but never past the 10 ms before its moment (a blow keeps its attack; it is heard the phone's delay late)
    const ideal = now + due - gone - p.top / rate;
    const start = Math.max(now, ideal - lag());
    let skip = ideal < now ? (now - ideal) * rate : 0;
    if (skip > p.top + 0.12) stats.late++;
    if (skip <= p.top + 0.02) skip = Math.max(0, skip - 0.010);
    if (skip >= buf.duration - 0.05) { stats.dropped++; return null; }      // (nothing of it left to hear)
    const src = ctx.createBufferSource(), g = ctx.createGain(), level = p.gain * gain * (p.layer ? mix[p.layer] : 1);
    src.buffer = buf; src.playbackRate.value = rate;
    if (glide) { src.playbackRate.setValueAtTime(rate, start); src.playbackRate.linearRampToValueAtTime(rate * GLIDE[0], start + GLIDE[1]); }
    g.gain.value = level;
    if (skip > 0.004) { g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(level, start + 0.003); }      // (no click where it is cut into)
    src.connect(g).connect(out);
    src.start(start, skip);
    const voice = { src, g, name, level };
    voices.add(voice);
    src.onended = () => { voices.delete(voice); try { g.disconnect(); } catch (err) { /* (gone already) */ } };
    stats.played++; stats.by[name] = (stats.by[name] || 0) + 1;
    if (p.layer) stats.layers[p.layer] = (stats.layers[p.layer] || 0) + 1;
    stats.last.push({ name, due: +due.toFixed(3), begins: +(start - now).toFixed(3), skip: +skip.toFixed(3) });
    if (stats.last.length > 12) stats.last.shift();
    return voice;
  }
  // (what it gives back: for end(), below)
  function play(name, { due = 0, gain = 1, rate = 1, glide = false } = {}) {
    const h = { voice: null, over: false };
    if (!on || !PIECES[name]) return h;
    wake();
    const told = performance.now(), d = due / Math.max(0.05, pace);
    const go = (left) => {
      if (h.over) return;
      if (ctx && ctx.state === 'running' && bufs[name]) h.voice = begin(name, d, gain, rate, (performance.now() - told) / 1000, glide);
      else if (left > 0 && !failed) setTimeout(go, EVERY, left - 1);
      else stats.dropped++;
    };
    go(WAIT);
    return h;
  }
  function quiet(v, secs) {
    const t = ctx.currentTime;
    try {
      v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + secs);
      v.src.stop(t + secs + 0.03);
    } catch (err) { /* (ended already) */ }
  }
  // one sound dies away over `secs` (not begun yet: it never is)
  function end(h, secs) { h.over = true; if (h.voice && ctx) quiet(h.voice, secs); }
  // every voice of a piece (or of all whose names begin NAME-) dies away over `secs`
  function fade(name, secs = 0.4) {
    if (!ctx) return;
    for (const v of voices) if (!name || v.name === name || v.name.startsWith(name + '-')) quiet(v, secs);
  }
  // one sound's level brought to so much of itself over `secs`, from `after` s from now (the page's pace counted)
  function duck(h, to, after, secs) {
    const v = h && h.voice;
    if (!v || !ctx) return;
    const t = ctx.currentTime + after / Math.max(0.05, pace);
    try { v.g.gain.setValueAtTime(v.level, t); v.g.gain.linearRampToValueAtTime(v.level * to, t + secs); } catch (err) { /* (ended already) */ }
  }
  // a sound's next take: each of them once, in a new order every round, before any comes again
  function pick(name) {
    const n = SETS[name];
    if (!n) return name;
    let bag = bags[name];
    if (!bag || !bag.length) {
      bag = bags[name] = Array.from({ length: n }, (_, i) => i + 1);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (n > 1 && bag[n - 1] === last[name]) bag.reverse();      // (taken from its end: never the same twice running)
    }
    return `${name}-${last[name] = bag.pop()}`;
  }
  const sway = (by) => 1 + (rnd() * 2 - 1) * by;      // a little higher or lower each time: never the same thing twice
  // Her voice: a line of hers (the header), its moment `due` s from now. Her own pitch, never swayed. One
  // mouth: the line she was saying dies over 40 ms as this one begins (its moment less its top), or never begins
  function say(line, { due = 0 } = {}) {
    const set = `voice-${line}`;
    if (!line || !on || !has(set)) return;      // (a beat with no line: nothing)
    const name = pick(set), d = Math.max(0, due), was = speaking;
    if (was) {
      const v = was.voice;
      if (v && ctx) {
        const t = ctx.currentTime + Math.max(0, d / Math.max(0.05, pace) - PIECES[name].top - 0.03);
        try { v.g.gain.setValueAtTime(v.level, t); v.g.gain.linearRampToValueAtTime(0, t + 0.04); v.src.stop(t + 0.06); } catch (err) { /* (ended already) */ }
      } else was.over = true;
    }
    speaking = play(name, { due: d });
  }

  return {
    get volume() { return vol; },
    set volume(v) { vol = Math.min(2, Math.max(0, +v || 0)); if (out) out.gain.value = on ? MASTER * vol : 0; },
    get on() { return on; },
    set on(v) { on = !!v; if (out) out.gain.value = on ? MASTER * vol : 0; if (!on) fade(null, STOP); },
    get pace() { return pace; },
    set pace(v) { pace = Math.max(0.05, +v || 1); },
    get mix() { return mix; },
    get context() { wake(); return ctx; },
    get stats() { return { ...stats, by: { ...stats.by }, layers: { ...stats.layers }, flying: flights.length, state: ctx ? ctx.state : 'asleep', ready: Object.keys(bufs).length, of: Object.keys(PIECES).length, failed: failed ? String(failed) : null, sounding: voices.size }; },

    shot(element, info = {}, leaves = 0.2) {
      const K = KIT[element];
      if (!K) return;
      if (info.heavy) { play(pick(K.big[0]), { due: leaves }); return; }
      const volley = info.kind === 'volley';
      // a volley's rune circle, heard as it appears and opens ("เสียงวงเวท ตอนปล่อยน้ำแข็ง5 อัน"): its arrow goes through it
      if (volley && K.circle && has(K.circle)) play(pick(K.circle), { rate: sway(0.05) });
      // (a combo's last beat, info.finisher: the same splash a little lower, fuller)
      const rate = info.finisher ? 0.9 + 0.03 * rnd() : sway(volley ? 0.07 : 0.035);
      play(pick(`${element}-shot`), { due: leaves, gain: volley ? 0.82 : 1, rate });
      // sparks (the ice's frost) spat as it leaves her hand
      if (K.sparks && has(K.sparks)) play(pick(K.sparks), { due: leaves, gain: volley ? 0.7 : 1, rate: sway(0.12) });
    },
    fly(element, info = {}) {
      if (!KIT[element] || !info.launching) return;
      const heavy = info.kind !== 'quick' && info.kind !== 'volley', name = heavy ? `${element}-fly-big` : `${element}-fly`;
      if (!has(name)) return;
      flights.push({ element, heavy, h: play(pick(name), { gain: info.kind === 'volley' ? 0.8 : 1, rate: sway(0.06), glide: true }) });
      if (flights.length > 12) end(flights.shift().h, STOP);      // (one that never landed)
    },
    hit(element, info = {}) {
      const K = KIT[element];
      if (!K) return;
      const heavy = !!info.heavy, volley = info.kind === 'volley', k = heavy ? 1 : 0, fin = !heavy && !!info.finisher;
      // the thing that flew is no more: its own sound dies where it lands (the one longest in the air, of its kind)
      const i = flights.findIndex((f) => f.element === element && f.heavy === heavy);
      if (i >= 0) end(flights.splice(i, 1)[0].h, LANDS);
      if (heavy) play(pick(K.big[1]));
      else play(pick(`${element}-hit`), { gain: volley ? 0.85 : 1, rate: fin ? 0.86 + 0.03 * rnd() : sway(0.07) });
      // what breaks where it lands: the fire's ground cracks, and under the charged one breaks and its rocks come
      // down; the ice's crown of crystals trembles and shatters. Not heard where it is not seen: info.small (the
      // fire's quick shot and volley, a puff of flame that breaks nothing, since they were given their tier of
      // force), info.ground false (the page draws no crown: the 🧊 VAT chip is off). A volley's five a little
      // apart, never evenly
      const ground = K.ground && K.ground[k];
      if (ground && has(ground) && !info.small && info.ground !== false) {
        play(pick(ground), { due: volley ? 0.03 * rnd() : 0, gain: volley ? 0.75 : 1, rate: sway(K.stray[k]) });
      }
      // a moment after: the fire's embers, the ice's frost crackling over the ground, the water's drops (a combo's
      // last beat: the charged one's)
      const after = K.after && K.after[fin ? 1 : k];
      if (after && has(after)) play(pick(after), { due: heavy ? 0.10 : 0.04 + 0.05 * rnd(), gain: volley ? 0.75 : 1, rate: sway(0.10) });
      // what is left: the fire burning, the cold (after small ones: no more than one in half a second, a volley lands five)
      const left = K.left && K.left[k], now = performance.now();
      if (left && has(left) && (heavy || now - (lefted[element] ?? -1e9) > 500)) {
        if (!heavy) lefted[element] = now;
        play(pick(left), { due: (K.leftAt || [0.12, 0.30])[k], rate: heavy ? 1 : sway(0.08) });
      }
    },
    ult(name, d = {}) {
      const T = sunfall || {};
      if (name === 'cast') play('ult-open');
      else if (name === 'skyStar') play('ult-sky');
      else if (name === 'sunRise') {
        const sun = play('ult-sun');
        // the twelve meteors, each heard coming down so that it lands as it is seen to (their landings: 'meteorHit'),
        // the big ones louder and lower; and the ground rumbling under them from the first
        const first = (T.rain ?? 3.9) - (T.sun ?? 3.2) + (T.rainFlight ?? 0.48), n = T.rainCount ?? 12, step = T.rainStep ?? 0.115;
        for (let i = 0; i < n; i++) {
          const big = HERO(i);      // (and the first at its full: the rain begins)
          play(pick('ult-meteor-in'), { due: first + i * step, gain: big || !i ? 1 : 0.55 + 0.15 * rnd(), rate: big ? 0.88 + 0.06 * rnd() : sway(0.08) });
        }
        play('ult-meteor-bed', { due: first });
        duck(sun, 0.55, first, 0.4);      // (the sun's bed steps back as they land, so that they are heard coming down)
      } else if (name === 'meteorHit') {
        // a big one near, on the moment; the others farther: softer, and a little late, as sound from farther is (no two
        // alike, none sharp: twelve sharp blows evenly spaced were heard as a machine gun)
        if (d.hero) play(pick('ult-meteor-hit-big'), { gain: 0.9 + 0.1 * rnd(), rate: sway(0.05) });
        else play(pick('ult-meteor-hit'), { due: d.index ? 0.012 + 0.035 * rnd() : 0, gain: 0.75 + 0.3 * rnd(), rate: sway(0.07) });      // (the first on its moment: the rain begins)
      } else if (name === 'condense') { fade('ult-sun', 0.45); play('ult-fall'); }
      else if (name === 'fall') fade('ult-meteor-bed', 0.3);
      else if (name === 'impact') { fade('ult-fall', 0.03); fade('ult-meteor', 0.05); play('ult-nuke'); }
      else if (name === 'phoenix') { play('ult-phoenix'); play('ult-fade', { due: (T.lift ?? 10.8) - (T.phoenix ?? 8.4) }); }
    },
    // Her live parry (hex-parry.js, parry-drill.js; "ทำ เสียง ค่ะ", then "Eleven lab", 6 Dec 2026), on the drill's and the
    // guard's events:
    //   cast    a circle of magic opens; its bolt leaves in d.leaves s (the piece's moment). A volley's circles open
    //           together: one sound for them (no more than one in 0.3 s)
    //   raise   she presses: the shields open
    //   take    a blow taken on a shield (d.perfect: at the last moment: it rings, and the bolt goes back)
    //   struck  a blow not taken
    //   back    the bolt thrown back bursts in its circle, some nine metres off (heard that much later)
    // Several blows in the same moment (a ring of six): the first as it is, the second softer and a breath after,
    // the rest not heard: six of one sound at once is one sound six times as loud.
    parry(what, d = {}) {
      const t = performance.now();
      const crowd = (key, within) => {
        const k = t - (parried[key] ?? -1e9) < within ? (parried[key + 'N'] = (parried[key + 'N'] || 0) + 1) : (parried[key + 'N'] = 0);
        parried[key] = t;
        return k;
      };
      if (what === 'cast') { if (!crowd('cast', 300)) play(pick('parry-cast'), { due: d.leaves ?? 0.95, rate: sway(0.04) }); }
      else if (what === 'raise') play(pick('parry-raise'), { rate: sway(0.05) });
      else if (what === 'take' || what === 'struck') {
        const k = crowd(what, 60);
        if (k > 1) return;
        const name = what === 'struck' ? 'parry-struck' : d.perfect ? 'parry-perfect' : 'parry-take';
        play(pick(name), { due: k ? 0.035 : 0, gain: k ? 0.6 : 1, rate: sway(k ? 0.08 : 0.03) });
      } else if (what === 'back') { const k = crowd('back', 60); if (k < 2) play('parry-back', { due: 0.026 + 0.03 * k, gain: k ? 0.6 : 1, rate: sway(0.06) }); }
    },
    // A circle of magic opening on its own (the ice's held lance, its arch: one at a time, 8 Dec 2026): the element's
    // circle, its crest `due` s from now (as it locks); each of `of` a little fuller and higher than the one before
    circle(element, { index = 0, of = 1, due = 0 } = {}) {
      const K = KIT[element];
      const name = K && (K.arch || K.circle);      // (the ice's arch has its own: ice-arch; else the volley's circle)
      if (!name || !has(name)) return;
      const up = of > 1 ? index / (of - 1) : 0;
      play(pick(name), { due, gain: 0.78 + 0.17 * up, rate: (0.94 + 0.14 * up) * sway(0.02) });
    },
    // 💦 บีมน้ำ (held, it fires): what each is, in the header
    beam(what, d = {}) {
      if (what === 'charge') {
        if (beaming.charge) end(beaming.charge, 0.08);
        beaming.charge = play(pick('water-beam-charge'), { rate: sway(0.02) });
      } else if (what === 'fire') {
        const due = Math.max(0, d.due ?? 0), c = beaming.charge;
        if (c) { beaming.charge = null; duck(c, 0, Math.max(0, due - 0.05), 0.14); setTimeout(() => end(c, 0.02), (due + 0.25) * 1000 / Math.max(0.05, pace)); }
        if (beaming.fire) end(beaming.fire, 0.1);
        beaming.fire = play(pick('water-beam-fire'), { due, rate: sway(0.02) });
      } else if (what === 'end') {
        if (beaming.fire) { end(beaming.fire, 0.45); beaming.fire = null; }
      } else if (what === 'hit') {
        if (d.first) {
          play(pick('water-burst'), { gain: 0.95, rate: 0.9 * sway(0.03) });
          play('water-drops-big', { due: 0.12, gain: 0.8, rate: sway(0.05) });
        } else {
          play(pick('water-hit'), { gain: 0.95, rate: 0.92 * sway(0.04) });
          play(pick('water-drops'), { due: 0.1, gain: 0.8, rate: sway(0.05) });
        }
      } else if (what === 'last') {
        play('water-drops-big', { gain: 0.7, rate: sway(0.05) });
        play(pick('water-puddle'), { due: 0.10, gain: 0.8 });
      } else if (what === 'drop') {
        for (const key of ['charge', 'fire']) if (beaming[key]) { end(beaming[key], 0.12); beaming[key] = null; }
      }
    },
    // Ground cracking open as earth-forge cracks spread (existing fire-rocks & embers; zero ringing/glass/anvil)
    crack(element = 'fire', { gain = 0.65, embers = false } = {}) {
      const K = KIT[element];
      if (!K) return;
      const gName = K.ground && K.ground[0];
      if (gName && has(gName)) play(pick(gName), { gain, rate: sway(K.stray ? K.stray[0] : 0.08) });
      if (embers && K.after && K.after[0] && has(K.after[0])) {
        play(pick(K.after[0]), { due: 0.04, gain: gain * 0.85, rate: sway(0.10) });
      }
    },
    // A held charge, the element's own (KIT .charge): the water's (🔱 ปาหอก, the rain's; vfx-water-main.js' onCast
    // 'lance' / 'rainCharge' / 'lanceThrow'), the ice's (💠 หอกรูน; vfx-ice-sigil.js' 'charge' / 'lanceThrow'): 'open'
    // she takes it, it gathers; 'throw' it leaves her hand `leaves` s from now: the gathering dies as it goes; 'drop'
    // given up (a roll, the gym cleared): at once, whatever is held
    held(element, what, leaves = 0) {
      if (what === 'drop') { if (holding) end(holding, 0.12); holding = null; return; }      // (whatever is held)
      const K = KIT[element];
      if (!K || !K.charge || !has(K.charge)) return;
      if (what === 'open') {
        if (holding) end(holding, 0.08);
        holding = play(pick(K.charge), { gain: element === 'fire' ? 0.68 : 1, rate: sway(0.02) });
      } else if (holding && what === 'throw') {
        const h = holding;
        holding = null;
        duck(h, 0, Math.max(0, leaves - 0.06), 0.18);
        setTimeout(() => end(h, 0.02), (Math.max(0, leaves) + 0.3) * 1000 / Math.max(0.05, pace));
      }
    },
    // The water's rain (↑ ฝนหอก, vfx-water-main.js): 'begin' { lead } the lance hurled up, leaving her hand lead s
    // from now; 'launch' { open, first, last, great } (s from now) the seal opens, the spears land from first to
    // last, the great one after them; 'strike' { great } one lands
    rain(what, d = {}) {
      if (what === 'begin') play(pick('water-lance'), { due: d.lead ?? 0.3, rate: sway(0.03) });
      else if (what === 'launch') {
        if (d.open != null) play('water-rain-open', { due: d.open, rate: sway(0.03) });
        if (d.first != null) {
          const bed = play('water-rain-fall', { due: Math.max(0, d.first - 0.25) });
          duck(bed, 0, (d.last ?? d.first + 1) + 0.25, 0.45);      // (dies after the last has landed)
        }
        // the great spear rushing down: from as it takes shape to where it lands (its landing ends it)
        if (d.great != null) rained.dive = play('water-fly-big', { due: Math.max(0, d.great - 0.5), gain: 0.9, rate: 0.92 });
      } else if (what === 'strike') {
        if (d.great) {
          if (rained.dive) { end(rained.dive, LANDS); rained.dive = null; }
          play(pick('water-burst'), { rate: sway(0.03) });
          play('water-drops-big', { due: 0.10 });
          play(pick('water-puddle'), { due: 0.05 });
          return;
        }
        // a spear lands every 45 ms: a blow for each would be a machine gun ("เหมือนเสียงปืนกล"). Now and then one,
        // never evenly (80 to 240 ms after the last heard), each softer or louder, higher or lower: the rest are in
        // the rain's hiss
        const t = performance.now();
        if (t < rained.next) return;
        rained.next = t + 80 + 160 * rnd();
        play(pick('water-hit'), { due: 0.012 * rnd(), gain: 0.42 + 0.25 * rnd(), rate: sway(0.12) });
      }
    },
    // ---- The small sounds (the header; 8 Dec 2026, "ไล่เก็บ พวก เสียง เล็กๆ … เสียง พุ่งน้ำแข็ง เสียง ตอน ชาจ เสียง คลื่น"):
    // what was seen and not heard. Each under what it goes with: a breath of the move, never its blow
    swing(element, { beat = 0, wave = false, due = 0 } = {}) {
      const name = KIT[element] && KIT[element].slash;
      if (!name || !has(name)) return;
      const up = Math.min(3, beat) / 3;      // (each beat a little fuller and lower than the one before)
      const rate = wave ? 0.86 * sway(0.03) : (1.06 - 0.08 * up) * sway(0.04);
      play(pick(name), { due, gain: wave ? 0.9 : 0.62 + 0.2 * up, rate });
      if (beat >= 3 && !wave) play(pick(name), { due: due + 0.025, gain: 0.62, rate: rate * 0.9 });      // (the fourth: two, crossed)
    },
    gust(element, { big = false, due = 0 } = {}) {
      const name = KIT[element] && KIT[element].gust;
      if (name && has(name)) play(pick(name), { due, gain: big ? 0.85 : 0.55, rate: (big ? 0.92 : 1.04) * sway(0.04) });
    },
    dart(element, { index = 0, of = 1, due = 0, sky = false } = {}) {
      const name = KIT[element] && KIT[element].dart;
      if (!name || !has(name)) return;
      if (sky) {      // (the sky rain's: a crystal leaves every 80 ms or so; one now and then, 110 to 200 ms apart, never evenly)
        const t = performance.now();
        if (t < small.darted) return;
        small.darted = t + 110 + 90 * rnd();
        play(pick(name), { due, gain: 0.42 + 0.22 * rnd(), rate: 0.82 * sway(0.08) });
        return;
      }
      const up = of > 1 ? index / (of - 1) : 0;
      play(pick(name), { due, gain: 0.55 + 0.25 * up, rate: (0.98 + 0.1 * up) * sway(0.03) });
    },
    form(element, { grand = false } = {}) {
      const name = KIT[element] && KIT[element].form;
      if (!name || !has(name)) return;
      const t = performance.now();
      if (!grand && t < small.formed) return;
      small.formed = t + 120 + 100 * rnd();
      play(pick(name), { gain: grand ? 1 : 0.5 + 0.3 * rnd(), rate: grand ? 0.86 : sway(0.1) });
    },
    hail(what) {
      if (what === 'begin') {
        if (small.hail) end(small.hail, 0.1);
        small.hail = play(KIT.ice.hail, { gain: 0.9, rate: sway(0.03) });
      } else if (what === 'end' && small.hail) { end(small.hail, 0.06); small.hail = null; }
    },
    step(element, level = 1) {
      const name = KIT[element] && KIT[element].step;
      if (!name || !has(name)) return;
      const lv = Math.max(1, Math.min(3, level));
      play(pick(name), { gain: 0.6 + 0.15 * lv, rate: (0.9 + 0.08 * lv) * sway(0.015) });
    },
    leap(element, { due = 0 } = {}) {
      const name = KIT[element] && KIT[element].leap;
      if (name && has(name)) play(pick(name), { due, rate: sway(0.03) });
    },
    say,
    stop() { for (const f of flights) f.h.over = true; flights.length = 0; beaming.charge = beaming.fire = null; holding = null; rained.dive = null; small.hail = null; if (speaking) speaking.over = true; speaking = null; fade(null, STOP); },
  };
}
