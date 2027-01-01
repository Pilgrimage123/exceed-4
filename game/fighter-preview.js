// ============================================================
// FIGHTER PREVIEW CARD — Arcade VFX Dossier, Full Unzoomed
// Portrait, Strategy, Fighter Complexity Stat, Full Combat
// Stats, and Clickable Deck Review
// ============================================================

var FighterPreview = (() => {
  const state = {
    isOpen: false,
    charKey: null,
    role: 'human', // 'human' | 'ai'
    activeTab: 'profile', // 'profile' | 'deck'
    deckFilter: 'all', // 'all' | 'special' | 'ultra' | 'normal'
    inspectedCardKey: null,
    inspectedDeckFilter: null,
    portraitZoomOpen: false,
    portraitZoomScaled: false,
  };

  // Canonical Mechanical Complexity ratings for all 83 playable fighters (Section 1 of fighter_rating.md)
  // Measures rules machinery, extra zones/tokens, non-standard deck rules, and interactive engine prompts.
  const FIGHTER_COMPLEXITY = {
    zato1:      { score: 5.0, stars: '★★★★★', rank: 1,  tier: 'Master',       hook: 'Eddie (eddiePos) — third board token with two space pickers, Eddie-origin range math, and post-Special removal' },
    happychaos: { score: 4.5, stars: '★★★★½', rank: 2,  tier: 'Very High',    hook: 'Dedicated sealedCards ammo zone, copies:0 starting Deus Ex Machina, face-up initiation, and one-shot Exceed-and-Revert' },
    cviper:     { score: 4.0, stars: '★★★★',  rank: 3,  tier: 'Very High',    hook: 'Every Continuous Boost triggers a follow-up Strike prompt (auto-Critical in Exceed) plus mid-Strike spend yields' },
    platinum:   { score: 4.0, stars: '★★★★',  rank: 4,  tier: 'Very High',    hook: 'Custom cleanup generator reveals top deck card to play free Continuous Boosts with sustain tracking and Overdrive triggers' },
    axl:        { score: 3.5, stars: '★★★½',  rank: 5,  tier: 'High',         hook: '+0~2 RNG / -1 SPD welded onto all Normals, deck-peek Strike (Sickle Storm), 3-action One Vision burst, and paid prompts' },
    hakumen:    { score: 3.5, stars: '★★★½',  rank: 6,  tier: 'High',         hook: 'End-of-turn deck-to-Gauge trigger, unique 8-Gauge Exceed clock, Overdrive hand retrieval, and free Gauge costs in Exceed' },
    nu13:       { score: 3.5, stars: '★★★½',  rank: 7,  tier: 'High',         hook: 'Set-time 1-Force prompt to rent +3~4 RNG on offense and defense, Exceed Hit: Advance 3 prompt, and Overdrive retreat' },
    anji:       { score: 3.5, stars: '★★★½',  rank: 8,  tier: 'High',         hook: 'Set-time 1-Force prompt on every offensive and defensive Strike (-1 SPD, +2 GRD/+2 ARM) plus three boost choices' },
    jacko:      { score: 3.5, stars: '★★★½',  rank: 9,  tier: 'High',         hook: '1-Force Action deploys a Continuous Boost from hand/Gauge into a Strike, plus live per-Boost range and stat scaling' },
    faust:      { score: 3.5, stars: '★★★½',  rank: 10, tier: 'High',         hook: 'Action reveals and force-boosts top deck card (top-2 choice in Exceed) without Cancel into an immediate Strike' },
    bang:       { score: 3.5, stars: '★★★½',  rank: 11, tier: 'High',         hook: 'Top-2 deck-sifting Action, Overdrive recursion raking every matching card copy from discard to hand, and EX bonus' },
    goldlewis:  { score: 3.5, stars: '★★★½',  rank: 12, tier: 'High',         hook: 'Non-standard 36-card deck with 10 distinct kit cards, 9-card hand limit, +2 opening hand draw, and four boost choices' },
    cammy:      { score: 3.5, stars: '★★★½',  rank: 13, tier: 'High',         hook: 'Pass-through range inclusion (sideSwapRangeInclude), stacked range-immunity windows, and sustain cleanup prompt' },
    dhalsim:    { score: 3.5, stars: '★★★½',  rank: 14, tier: 'High',         hook: '+1~1 RNG shifted onto all Normals, free top-4 and top-3 deck digs (Yoga Meditation & Agni’s Discipline), 3-space Yoga Teleport, and free Criticals at Range 3+ in Exceed' },
    juri:       { score: 3.5, stars: '★★★½',  rank: 15, tier: 'High',         hook: 'Dedicated face-up Fuha zone (max 3), ≥2 Fuha +1 GRD threshold on Specials/Ultras, set-time Fuha spend for +1 SPD + Fuha clauses, Exceed auto-Fuha install, and multi-Fuha Ultra spend' },
    ibuki:      { score: 3.5, stars: '★★★½',  rank: 47, tier: 'High',         hook: 'Kunai stockpile (start 3, max 6) earned via paid Move/Change Cards, secret set-time +1 POW/+1 SPD choice (+both in Exceed), variable Before/Hit Kunai spends, and Exceeded Afterimage micro-step' },
    rashid:     { score: 3.5, stars: '★★★½',  rank: 48, tier: 'High',         hook: 'Movable Whirlwind launchpad placed ahead on Setup/Prepare, +1 movement surfing via Tailwind, on-reveal Wind-Enhanced free Criticals, and +1 POW Updraft space control' },
    fang:       { score: 4.0, stars: '★★★★',  rank: 49, tier: 'Very High',    hook: 'Persistent Poisoned DoT status (non-lethal end-of-turn tick, Hit vs Exceed-Stun cure), up to 2 Poison Cloud trap tokens with entry & Strike-start triggers, and conditional Poison payoff boosts' },
    kimberly:   { score: 3.0, stars: '★★★',   rank: 50, tier: 'Intermediate', hook: 'Speed-shifted Normal Attacks (+1 SPD / −1 POW, flipping to +1 POW when initiating in Exceed), Genius at Play sustained Shuriken Bomb setplay, Bushin Beats boost detonation, and adjacent-space teleport mixups' },
    scorpion:   { score: 3.0, stars: '★★★',   rank: 51, tier: 'Intermediate', hook: 'Set-Aside Fatality (FINISH HIM! at ≤8 opp Life in Exceed), once-per-turn Pull Draw 1, Exceed Before: 1-Force Pull 1 prompt, and Hellport side-swap' },
    subzero:    { score: 3.0, stars: '★★★',   rank: 52, tier: 'Intermediate', hook: 'Set-Aside Fatality (FINISH HIM! at ≤6 opp Life in Exceed), Continuous Boost aura (-1 opp SPD, +1 ARM & Move 1 in Exceed), Ice Ball cleanup boost loop, Ice Klone retreat/miss trap, and Ground Freeze movement lock' },
    raiden:     { score: 3.0, stars: '★★★',   rank: 53, tier: 'Intermediate', hook: 'Set-Aside Fatality (FINISH HIM! at ≤8 opp Life in Exceed), 1-Force Normal-side adjacent placement + cross-up draw, Exceed {1} Push 2 yield with once-per-Strike 2 Life short-push burn, and Sparkport choice' },
    goro:       { score: 2.5, stars: '★★½',   rank: 54, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤7 opp Life in Exceed), +1 ARM on all Normals, 1-Force Close 2 + Strike action (+1 POW in Exceed), armor-breaking Shokan grapples, and Leaping Stomp adjacent placement' },
    johnnycage: { score: 2.5, stars: '★★½',   rank: 55, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤6 opp Life in Exceed), defensive Special/Ultra fortification (+1 GRD; +1 ARM/+1 GRD in Exceed), dual Face-Up or Defending Spotlight Gauge/Advantage trigger, and Nut Punch reversal' },
    sonya:      { score: 2.0, stars: '★★',    rank: 56, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤6 opp Life in Exceed), Range 2+ initiator bonus (+1 SPD; +1 POW/+1 SPD in Exceed with Retreat 1 & Draw 1), Square Wave cross-up bonus, and variable-step mobility boosts' },
    liukang:    { score: 2.0, stars: '★★',    rank: 57, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤6 opp Life in Exceed), Normal-Attack initiator passive (+1 POW; +1 POW/+1 SPD in Exceed with Close 2 & Draw 1), and Exceed Dragon Spirit (+1 Life on Special/Ultra hits)' },
    rose:       { score: 2.5, stars: '★★½',   rank: 58, tier: 'Moderate',     hook: 'Defensive Soul Barrier (+1 ARM when defending; +1 ARM/+1 GRD & Range 3+ +1 POW in Exceed), Range 4+ Soul Reflect projectile immunity, and sustained Soul Satellite pressure' },
    slayer:     { score: 2.5, stars: '★★½',   rank: 59, tier: 'Moderate',     hook: 'Defensive vampiric counters (+1 GRD & Ignore Armor on defending Specials/Ultras; +1 POW & 1–2 Life drain on unbroken hits), Dandy Step reversal (+2 SPD defending), and Cancelable GGST bait boosts' },
    makoto:     { score: 3.0, stars: '★★★',   rank: 60, tier: 'Intermediate', hook: 'Defensive Impact Counter (+1 ARM/+1 GRD on defending Specials/Ultras; +2 POW when hit & not Stunned in Exceed), 5+ damage Gauge/Life engine, dual-choice Overdrive, and Planet Crusher Astral Heat' },
    baraka:     { score: 2.0, stars: '★★',    rank: 61, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤7 opp Life in Exceed), Tarkatan Blades armor-piercing initiation (Range 1; Range 1–2 with +1 POW in Exceed), and direct bleed/shredding close specials' },
    laura:      { score: 2.5, stars: '★★½',   rank: 62, tier: 'Moderate',     hook: 'Dynamic Range 1 clinch aura (+1 POW/+1 GRD on Specials/Ultras; plus Ignore Armor in Exceed), Advantage-turn initiator bonus (+1 SPD; +1 SPD/+1 GRD in Exceed), Pull 2 Thunder Clap, and guard-breaking Sunset Wheel throws' },
    birdie:     { score: 2.0, stars: '★★',    rank: 63, tier: 'Moderate',     hook: 'Mid-range Range 2–3 Armor pocket (+1 ARM; +1 POW/+1 ARM in Exceed), forged-chain Pull throws, and stamina-restoring snack boosts' },
    gouken:     { score: 2.5, stars: '★★½',   rank: 64, tier: 'Moderate',     hook: 'Defensive after-Strike counter trigger (survived hit on defense adds top deck to Gauge and inflicts 1/2 Life Loss), Kongoshin wasHit retaliation, and defensive Exceed Armor' },
    kenshi:     { score: 2.5, stars: '★★½',   rank: 65, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤7 opp Life in Exceed), Range 2–4 defensive stat aura (+1 SPD/+1 ARM, +1 POW & Hit Push 1 in Exceed), and Blade Reflect miss punishment' },
    kitana:     { score: 2.5, stars: '★★½',   rank: 66, tier: 'Moderate',     hook: 'Set-Aside Fatality (FINISH HIM! at ≤7 opp Life in Exceed), Range 3+ initiator speed/power scaling, Exceed optional Retreat 1 prompt, Fan Lift movement lock, and Square Boost retreat choice' },
    mai:        { score: 3.0, stars: '★★★',   rank: 67, tier: 'Intermediate', hook: 'Range 2–3 spear-tip initiator scaling, Exceed Hit Push/Pull 1 prompt, 3-option Overdrive (Advance 1 / Retreat 1 / Draw 1), self-spacing Tsukihana/Suzuran, and Himeyuri Astral Heat' },
    urien:      { score: 3.0, stars: '★★★',   rank: 68, tier: 'Intermediate', hook: 'Continuous-Boost setup aura (+1 POW, +1 ARM in Exceed) paired with once-per-Strike Aegis mirror-bounce Life Loss (1/2 Life) on every Push or Pull, plus sustained Aegis Reflector lock' },
    rachel:     { score: 3.5, stars: '★★★½',  rank: 69, tier: 'High',         hook: 'Silpheed Wind directional Character Action (Push 1 or Pull 1, +Draw 1 in Exceed), 3-option Overdrive, sustained Range 2–4 Tiny Lobelia shock trap, Exceed Boost range/speed scaling, and Astral Heat' },
    jin:        { score: 3.0, stars: '★★★',   rank: 16, tier: 'Intermediate', hook: 'Set-time 1-Gauge prompt for After: Draw 2, Exceed on-hit forced discard, Overdrive draw loop, and five strike boosts' },
    mbison:     { score: 3.0, stars: '★★★',   rank: 17, tier: 'Intermediate', hook: 'Bespoke multi-card hand-to-Gauge selection mode (1–3 cards) with replacement draws and immediate Exceed Action prompt' },
    testament:  { score: 3.0, stars: '★★★',   rank: 18, tier: 'Intermediate', hook: 'Character-level normalsHitHook prompting for optional Push or Pull 1 on every connecting Normal (+Draw 1 in Exceed)' },
    chunli:     { score: 3.0, stars: '★★★',   rank: 19, tier: 'Intermediate', hook: 'Retreat-after-Boost prompt ordered before follow-up Strikes, plus dynamic Exceed +0~1 RNG per Continuous Boost' },
    millia:     { score: 3.0, stars: '★★★',   rank: 20, tier: 'Intermediate', hook: 'Post-strike generator opening a 3- or 4-option tactical menu whenever the opponent is stunned, plus two boost choices' },
    taokaka:    { score: 3.0, stars: '★★★',   rank: 21, tier: 'Intermediate', hook: 'Before-Strike mandatory Advance 2 chained into optional 1-Force Retreat 2 prompt, Overdrive move, and six strike boosts' },
    blanka:     { score: 3.0, stars: '★★★',   rank: 22, tier: 'Intermediate', hook: 'Surprise Hop (1F Advance 1–2 cross-up Strike), Exceed free pass-through Move Strikes + cross-up/Range-1 Life drain, and Wild Fang Force-for-Power' },
    balrog:     { score: 3.0, stars: '★★★',   rank: 23, tier: 'Intermediate', hook: 'Private face-down Charge Punch zone (max 1) forcing next Strike usage with +1/+2 POW and +1/+2 GRD, EX pairing with Charged cards, and kit punch windup bonuses' },
    ehonda:     { score: 3.0, stars: '★★★',   rank: 24, tier: 'Intermediate', hook: 'Once-per-Strike Edge of the Dohyo wall-push Life loss (non-stun), Exceed optional Push 1 on every hit, Oicho Throw Pull 0–1 then Push 2, and Salt Throw full-arena Continuous Boost wipe' },
    zangief:    { score: 2.5, stars: '★★½',   rank: 25, tier: 'Moderate',     hook: 'Range-1 conditional Critical stat grant (+1/+3 POW, +1 SPD), Exceed Pull 2, pass-through block, and throw placement' },
    nagoriyuki: { score: 2.5, stars: '★★½',   rank: 26, tier: 'Moderate',     hook: 'Zero active prompts; automated hooks (forced Reshuffle Exceed, Special draw-4/discard-2, Exceed Special lockout & self-damage)' },
    baiken:     { score: 2.5, stars: '★★½',   rank: 27, tier: 'Moderate',     hook: 'Paid 1-Force Pull 2 + Strike Character Action and a passive "3 or fewer cards in hand" threshold check across her kit' },
    chipp:      { score: 2.5, stars: '★★½',   rank: 28, tier: 'Moderate',     hook: 'Unconditional post-strike Advance or Retreat 1 prompt after every exchange and an on-Cancel draw prompt in Exceed' },
    vega:       { score: 2.5, stars: '★★½',   rank: 29, tier: 'Moderate',     hook: 'Edge-of-arena passive check (spaces 1 & 9 grant +2/+3 POW, +1 SPD on Specials/Ultras) plus four boost choices' },
    leo:        { score: 2.5, stars: '★★½',   rank: 30, tier: 'Moderate',     hook: 'Post-strike prompt for free Exceed on stun, Wild Swing stat bonus in Exceed, and automatic Revert on non-Strike turns' },
    sol:        { score: 2.5, stars: '★★½',   rank: 31, tier: 'Moderate',     hook: 'Tracks canceledThisTurn to grant +1/+2 POW on Strikes after any Cancel, paired with Cancelable Boost chaining' },
    noel:       { score: 2.5, stars: '★★½',   rank: 32, tier: 'Moderate',     hook: 'Set-time 1-Gauge prompt for +1 SPD when initiating, Exceed +1 SPD & Advantage, Overdrive step, and six strike boosts' },
    dan:        { score: 2.5, stars: '★★½',   rank: 33, tier: 'Moderate',     hook: 'Wild Swing Critical modifier (+1 POW, +1 SPD) paired with random hand-discard and top-deck gamble hooks' },
    ramlethal:  { score: 2.5, stars: '★★½',   rank: 34, tier: 'Moderate',     hook: 'Set-time 2-Force prompt to stretch any attack by +0~1 RNG (+1 POW in Exceed) and an optional Force spend on Dauro' },
    sagat:      { score: 2.5, stars: '★★½',   rank: 35, tier: 'Moderate',     hook: 'Optional face-up Strike initiation (revealing set card publicly for +1 SPD, plus +1 POW in Exceed) and SF Criticals' },
    akuma:      { score: 2.5, stars: '★★½',   rank: 36, tier: 'Moderate',     hook: 'Symmetric Critical modifier granting +2/+3 POW to both players simultaneously when Critical is paid' },
    guile:      { score: 2.5, stars: '★★½',   rank: 37, tier: 'Moderate',     hook: 'Modifies Change Cards so the first Gauge spent generates +2 extra Force, plus an Exceed follow-up Strike prompt' },
    ragna:      { score: 2.5, stars: '★★½',   rank: 38, tier: 'Moderate',     hook: 'Universal on-hit lifesteal hook (+1/+2 Life), Exceed draw/close/Strike sequence, Overdrive Push prompt, and Astral Heat' },
    tager:      { score: 2.0, stars: '★★',    rank: 39, tier: 'Moderate',     hook: 'Static selfMoveCap: 2 clamp on Advance/Retreat effects, set-time 1-Gauge Pull 2 prompt, and Overdrive Pull 2' },
    ino:        { score: 2.0, stars: '★★',    rank: 40, tier: 'Moderate',     hook: 'Paid 1-Force Character Action (Advance 2 and initiate a Strike, adding +1 POW in Exceed) and Cancelable GG boosts' },
    ky:         { score: 2.0, stars: '★★',    rank: 41, tier: 'Moderate',     hook: 'Once-per-turn on-Cancel trigger (Advance or Retreat 1, plus Draw 1 in Exceed) and Range 2 speed bonus on Stun Dipper' },
    may:        { score: 2.0, stars: '★★',    rank: 42, tier: 'Moderate',     hook: 'Single set-time 1-Force prompt when initiating a Strike for flat +1/+2 POW and an Exceed Draw 2 + Strike trigger' },
    ken:        { score: 2.0, stars: '★★',    rank: 43, tier: 'Moderate',     hook: 'One-button Character Action (Close 1, draw 1, adding optional Strike in Exceed) and initiator-conditional stat bonuses' },
    ryu:        { score: 1.5, stars: '★½',    rank: 44, tier: 'Low',          hook: 'Baseline shoto template: Action: Move 1 (+Draw 1 in Exceed), standard SF Criticals, and one Hadoken recycle prompt' },
    potemkin:   { score: 1.5, stars: '★½',    rank: 45, tier: 'Low',          hook: 'Zero character prompts or custom actions; a single automatic +1/+2 POW & ARM bonus when initiating at Range 1' },
    giovanna:   { score: 1.5, stars: '★½',    rank: 46, tier: 'Low',          hook: 'Direct rushdown Action: initiate a Strike with automatic Hit: Draw 1 (+1 POW & Draw 2 in Exceed)' },
    tyris:      { score: 1.25, stars: '★',    rank: 70, tier: 'Low',          hook: 'Standalone Sustained-Boost Potion engine: holding any Continuous Boost through Cleanup brews +1 top-deck Gauge (plus Exceed +1 POW/+1 SPD)' },
    axbattler:  { score: 1.0, stars: '★',     rank: 71, tier: 'Low',          hook: 'Zero custom actions or prompts; automatic once-per-Strike Push Draw 1 and Exceeded Range 2–4 +1 POW/+1 GRD pocket' },
    gilius:     { score: 1.0, stars: '★',     rank: 72, tier: 'Low',          hook: 'Zero custom actions or prompts; defending Specials/Ultras gain +1 GRD (+1 ARM/+1 GRD in Exceed) and survived hits trigger +2/+3 POW counter-swings' },
    deathadder: { score: 1.0, stars: '★',     rank: 73, tier: 'Low',          hook: 'Zero custom actions or prompts; pure Range 1 Ignore Armor on Specials/Ultras (+2 POW in Exceed) paired with Pull setup' },
    rolento:    { score: 3.0, stars: '★★★',   rank: 74, tier: 'Intermediate', hook: 'Continuous-Boost Mine Token trap placement (max 2 non-blocking mines), entry/Strike-end 2-Life triggers, Exceed Retreat 2 + Range-1 detonation, and Push/Pull Special/Ultra power boost' },
    haggar:     { score: 2.5, stars: '★★½',   rank: 75, tier: 'Moderate',     hook: 'Dynamic Range 1 armor/corner aura (+1 ARM; +2 POW & Ignore Armor at edge in Exceed), +1 edge-ward Push/Pull carry, and Double Lariat set-time 2-Life trade for +2 ARM & Stun Immunity' },
    maki:       { score: 2.5, stars: '★★½',   rank: 76, tier: 'Moderate',     hook: 'Fast 2-Gauge Exceed (optional Retreat 2), Range 2–3 Exceeded initiator bonus, and automatic Shadow Step after-Strike Retreat 1 prompt whenever she moved during the Strike' },
    poison:     { score: 2.5, stars: '★★½',   rank: 77, tier: 'Moderate',     hook: 'Range 2–4 initiator Speed/Power scaling plus Exceeded set-time 1-Force prompt offering four distinct Min/Max Range ±1 shifts on any attack' },
    guy:        { score: 2.5, stars: '★★½',   rank: 78, tier: 'Moderate',     hook: 'Once-per-Strike pass-through Draw 1 (+1 POW in Exceed), Bushin Ninjutsu Advance Action (scaling from 1 to 2 in Exceed), and cross-up Tornado Sweep bonus' },
    cody:       { score: 2.0, stars: '★★',    rank: 79, tier: 'Moderate',     hook: 'Move-action momentum trigger (movedActionThisTurn: +1 POW; +2 POW & +1 SPD in Exceed) and optional 1-space Move Exceed' },
    sodom:      { score: 2.0, stars: '★★',    rank: 80, tier: 'Moderate',     hook: 'Dual-distance initiator passive (+1/+2 SPD at Range 2–3, +1/+2 POW at Range 1) and optional 1-space Move Exceed' },
    abigail:    { score: 2.0, stars: '★★',    rank: 81, tier: 'Moderate',     hook: 'Continuous-Boost idle trade (+2 POW, -1 SPD min 0 in Base; sheds Speed penalty for +3 POW in Exceed) and heavy armored Ultras' },
    hugo:       { score: 1.5, stars: '★½',    rank: 82, tier: 'Low',          hook: 'Dynamic Range 1–2 Armor/Power aura (+1 ARM; +1 POW/+1 ARM in Exceed) and Exceed Close 2 with zero extra tokens or set-time prompts' },
    belger:     { score: 1.5, stars: '★½',    rank: 83, tier: 'Low',          hook: 'Range 4+ initiator firepower passive (+1 POW; +1 POW/+1 SPD in Exceed) and Retreat 2 Exceed with zero extra resource zones' },
    axel:       { score: 2.0, stars: '★★',    rank: 84, tier: 'Moderate',     hook: 'Blitz Action (Advance 1/2 then Strike, +1 POW in Exceed) and post-Strike Green Health recovery after trading damage on a Special or Ultra hit' },
    blaze:      { score: 2.5, stars: '★★½',   rank: 85, tier: 'Moderate',     hook: 'Set-time 1-Force defending throw-break (+1 SPD, +1/+2 GRD), Normal Push/Pull immunity, and Exceed hit Push/Pull 1 choice' },
    adam:       { score: 2.5, stars: '★★½',   rank: 86, tier: 'Moderate',     hook: 'Defending Special/Ultra Guard/Armor discipline and automatic +2 POW punish whenever the opponent moved earlier in the Strike' },
    maxthunder: { score: 3.0, stars: '★★★',   rank: 87, tier: 'Intermediate', hook: 'Self-Life Green Health bank (max 4, wiped on Stun), Range-1 vault-over heal throws, and Exceed Iron Curtain non-Stun snowball' },
    skate:      { score: 3.0, stars: '★★★',   rank: 88, tier: 'Intermediate', hook: 'Directional 2-space Rollerblade Action (with pass-through + Exceed Draw 1) and mid-Strike cross-up +POW/+SPD scaling' },
    roo:        { score: 3.0, stars: '★★★',   rank: 89, tier: 'Intermediate', hook: 'Set-time 1-Force initiating Move 1 feint, Wild Swing +POW/+SPD boost synergy, and [1, 3] gap-range Spring Bounce' },
    ash:        { score: 3.0, stars: '★★★',   rank: 90, tier: 'Intermediate', hook: 'Extreme Range-1 live aura (+2 POW, +1/+2 SPD, Ignore Armor in Exceed, -1 GRD), Overcharge self-Life option, and Exceed miss/Stun burn' },
    mrx:        { score: 3.5, stars: '★★★½',  rank: 91, tier: 'High',         hook: 'Two-phase Syndicate boss: places non-blocking Mook traps (max 2) and sacrifices all Continuous Boosts + Mooks on Exceed for turn burst' },
    shiva:      { score: 3.0, stars: '★★★',   rank: 92, tier: 'Intermediate', hook: 'Atemi Speed Parry: defending Specials/Ultras beating opponent revealed Speed gain +2 POW and Hit: Advantage' },
    nora:       { score: 3.5, stars: '★★★½',  rank: 93, tier: 'High',         hook: 'Cargo Ship whip setup/zoner: summons Galsia tokens (max 2), whips them into Super-Armored Galsiaaaaa! thugs, and zones Range 2–5' },
    jet:        { score: 3.0, stars: '★★★',   rank: 94, tier: 'Intermediate', hook: 'Retreat-triggered Airborne state evading unboosted Range-1-only Normals (+1 SPD on Specials/Ultras) and Exceed corner-vault' },
  };

  // Canonical Play Difficulty (Náročnost hraní / Pilot Difficulty) ratings for all 83 fighters (Section 2 of fighter_rating.md)
  // Measures tactical execution demand, spacing/resource error margins, self-bricking risk, and multi-turn setup pressure.
  const FIGHTER_DIFFICULTY = {
    zato1:      { score: 5.0, stars: '★★★★★', rank: 1,  tier: 'Master',       hook: 'Must choreograph a two-step plant-with-Normals / spend-with-Specials cycle while protecting Zato on two spatial fronts' },
    nagoriyuki: { score: 4.5, stars: '★★★★½', rank: 2,  tier: 'Very High',    hook: 'Extreme deck-clock management: Specials burn toward a forced Reshuffle Exceed that permanently bricks all 7 Specials' },
    cviper:     { score: 4.5, stars: '★★★★½', rank: 3,  tier: 'Very High',    hook: 'Requires assembling multi-card Continuous Boost chains before initiating; striking early or getting disrupted collapses output' },
    anji:       { score: 4.5, stars: '★★★★½', rank: 4,  tier: 'Very High',    hook: 'Buying +2 GRD/+2 ARM at set time costs 1 Force and -1 SPD; misreading opponent Speed or Power rapidly starves his hand' },
    jacko:      { score: 4.5, stars: '★★★★½', rank: 5,  tier: 'Very High',    hook: 'Weak baseline card stats require building and protecting a live Continuous Boost board over multiple turns before scaling fires' },
    baiken:     { score: 4.5, stars: '★★★★½', rank: 6,  tier: 'Very High',    hook: 'Unlocking her "3 or fewer cards in hand" bonuses forces razor-thin hand starvation where one forced discard removes defense' },
    tager:      { score: 4.0, stars: '★★★★',  rank: 7,  tier: 'Very High',    hook: 'Permanent self-move cap of 2 and 5-Gauge Exceed cost make walking down mobile zoners and timing Pull reads demanding' },
    happychaos: { score: 4.0, stars: '★★★★',  rank: 8,  tier: 'Very High',    hook: 'Sealing Ultras as ammo permanently shrinks his reshuffle pool, while face-up initiation telegraphs exact stats to the defender' },
    axl:        { score: 4.0, stars: '★★★★',  rank: 9,  tier: 'Very High',    hook: 'All Normals shift to Range 3+ (+0~2 RNG, -1 SPD), creating a lethal Range 1–2 blind spot if spacing slips once' },
    hakumen:    { score: 4.0, stars: '★★★★',  rank: 10, tier: 'Very High',    hook: 'Every Gauge spent fueling mid-Strike Special hooks directly delays his 8-Gauge Exceed awakening, demanding strict rationing' },
    nu13:       { score: 4.0, stars: '★★★★',  rank: 11, tier: 'Very High',    hook: 'Fragile zoner who must continually pay 1 Force at set time to rent +4 RNG reach; running dry leaves her stranded up close' },
    dhalsim:    { score: 4.0, stars: '★★★★',  rank: 12, tier: 'Very High',    hook: 'Every Normal loses Range 1 (+1~1 RNG), creating a brutal close-range blind spot that demands disciplined Yoga Teleport escapes and pushback' },
    chipp:      { score: 4.0, stars: '★★★★',  rank: 13, tier: 'Very High',    hook: 'Paper-thin defense means every post-strike 1-space step must accurately predict the opponent’s next range band' },
    vega:       { score: 4.0, stars: '★★★★',  rank: 14, tier: 'Very High',    hook: 'Corner-locked passive (spaces 1 & 9) constantly conflicts with his own diving Specials that pull him off the arena wall' },
    cammy:      { score: 3.5, stars: '★★★½',  rank: 15, tier: 'High',         hook: 'Relies on accurate cross-through distance math (sideSwapRangeInclude) and timing range-immunity windows against opponent bands' },
    millia:     { score: 3.5, stars: '★★★½',  rank: 16, tier: 'High',         hook: 'Her 4-option post-strike passive is dead unless she stuns the opponent, requiring high-initiative hit confirms over even trades' },
    taokaka:    { score: 3.5, stars: '★★★½',  rank: 17, tier: 'High',         hook: 'Mandatory Before: Advance 2 lunges can overshoot close targets unless 1 Force or exact starting range is budgeted for Retreat 2' },
    leo:        { score: 3.5, stars: '★★★½',  rank: 18, tier: 'High',         hook: 'Stun-gated free Exceed vanishes the moment he ends any turn without Striking, forcing relentless offensive sequencing' },
    sol:        { score: 3.5, stars: '★★★½',  rank: 19, tier: 'High',         hook: 'Must balance burning Gauge on Cancel chains for +1/+2 POW burst against starving his 3-Gauge Exceed and Ultra finishers' },
    noel:       { score: 3.5, stars: '★★★½',  rank: 20, tier: 'High',         hook: 'Paying 1 Gauge at set time for +1 SPD is an economy trap unless +1 SPD flips the exact initiative breakpoint' },
    blanka:     { score: 3.5, stars: '★★★½',  rank: 21, tier: 'High',         hook: 'High-tempo cross-up geometry: overshooting Rolling Attack or mistiming Surprise Hop leaves him stranded, while Exceed turns every pass-through into lethal pressure' },
    juri:       { score: 3.5, stars: '★★★½',  rank: 22, tier: 'High',         hook: 'Fuha stock setup specialist who must maintain ≥2 stored Fuha for +1 GRD defense while timing spends and Feng Shui Engine installs to unlock permanent Fuha clauses and Kaisen Dankairaku finishers' },
    ibuki:      { score: 4.0, stars: '★★★★',  rank: 47, tier: 'Very High',    hook: 'Zero-armor kunoichi with 3/1 Normals split (3× Cross/Dive, 1× Block/Focus) requiring disciplined Shinobi Footwork Kunai economy, secret Power/Speed mindgames, and Horokudama setplay' },
    rashid:     { score: 3.5, stars: '★★★½',  rank: 48, tier: 'High',         hook: 'Zero-Armor rushdown who must balance surfing his Whirlwind launchpad for cross-ups against burning it on Reveal for free Criticals while avoiding Stun on Going Viral!' },
    fang:       { score: 4.0, stars: '★★★★',  rank: 49, tier: 'Very High',    hook: 'Zero-Armor glass zoner whose Poison vanishes the instant he takes a Normal-side hit; demands tight trap geometry, defensive evades, and disciplined Exceed timing' },
    kimberly:   { score: 3.0, stars: '★★★',   rank: 50, tier: 'Intermediate', hook: 'Fragile Zero-Armor speedster whose −1 POW Normal tax demands exploiting +1 SPD initiative, banking 4 Gauge for Exceed, and cashing in sustained Shuriken Bomb boosts at the exact corner or cross-up window' },
    scorpion:   { score: 3.0, stars: '★★★',   rank: 51, tier: 'Intermediate', hook: 'Zero-Armor midrange harpooner who must sequence Pull draw loops and bank 2 Gauge in Exceed to threaten lethal Toasty! without walking into high-Armor trades' },
    subzero:    { score: 3.0, stars: '★★★',   rank: 52, tier: 'Intermediate', hook: 'Tempo-driven cryomancer who must keep Continuous Boosts active to chill opponent Speed, convert Ice Ball hits into free +2 POW setups, and close to Range 1–2 for Spine Rip' },
    raiden:     { score: 3.0, stars: '★★★',   rank: 53, tier: 'Intermediate', hook: 'Explosive corner-pushing mixup brawler who uses 1-Force adjacent teleports to cross up and draw cards, then pins opponents at the wall with Exceeded short-Push burn and Electric Decapitation' },
    goro:       { score: 2.0, stars: '★★',    rank: 54, tier: 'Low',          hook: 'Forgiving four-armed Shokan bruiser with +1 ARM Normals, Stun-immune leaps, and a 1-Force gap-closing Strike action that bullies foes into Range 1 for Torso Rip' },
    johnnycage: { score: 3.0, stars: '★★★',   rank: 55, tier: 'Intermediate', hook: 'Showman counter-puncher who baits aggression into fortified defensive Specials and Nut Punch reversals for Spotlight Gauge, while choosing risky Face-Up call-shots to close out Head Uppercut' },
    sonya:      { score: 3.0, stars: '★★★',   rank: 56, tier: 'Intermediate', hook: 'Disciplined midrange specialist who thrives at Range 2–4 with +1 SPD Precision and retreats, but must respect close-range blind spots while setting up Kiss of Death' },
    liukang:    { score: 2.0, stars: '★★',    rank: 57, tier: 'Low',          hook: 'Accessible Earthrealm champion with straightforward Normal-Attack pressure, reliable gap closers, Exceed Dragon Spirit healing, and clean Range 1–2 Dragon Transformation setups' },
    rose:       { score: 3.0, stars: '★★★',   rank: 58, tier: 'Intermediate', hook: 'Reactive mystic controller who thrives by absorbing pokes on defense, timing Soul Reflect against ranged threats, and pivoting to Range 3+ Soul Sparks once Exceeded' },
    slayer:     { score: 3.5, stars: '★★★½',  rank: 59, tier: 'High',         hook: 'Patient dandy counter-puncher who baits opponents into swinging into Dandy Step reversals and armor-piercing Pilebunker counters, demanding sharp guard math to stay unstunned and siphon Life' },
    makoto:     { score: 2.5, stars: '★★½',   rank: 60, tier: 'Moderate',     hook: 'Sturdy tonfa counter-brawler who absorbs incoming blows with defensive Armor/Guard and Exceeded +2 POW Impact Counters to hit 5+ damage Gauge breakpoints and snowball Overdrive' },
    baraka:     { score: 2.5, stars: '★★½',   rank: 61, tier: 'Moderate',     hook: 'Relentless Tarkatan shredder whose Range 1–2 armor-piercing slashes tear through defensive hands, trading defensive Block/Focus copies for direct damage toward Blade Impale' },
    laura:      { score: 3.0, stars: '★★★',   rank: 62, tier: 'Intermediate', hook: 'Clinch-focused Matsuda Jiu-Jitsu grappler who must drag foes to Range 1 with Thunder Clap and Pull hooks to activate +1 POW/+1 GRD clinch throws and Advantage Sunset Wheel vortexes' },
    birdie:     { score: 2.5, stars: '★★½',   rank: 63, tier: 'Moderate',     hook: 'Heavyweight chain bully who thrives inside the Range 2–3 sweet spot for free Armor and Pulls, trading slow Speed for durable trades and timely Banana Break healing' },
    gouken:     { score: 3.0, stars: '★★★',   rank: 64, tier: 'Intermediate', hook: 'Patient defensive grandmaster who must judge guard thresholds precisely so he absorbs hits without getting Stunned, cashing in Power of Nothingness Gauge and Life Loss before countering with Kongoshin' },
    kenshi:     { score: 3.0, stars: '★★★',   rank: 65, tier: 'Intermediate', hook: 'Midrange telekinetic counter-fighter who must hold the Range 2–4 defensive pocket, time Blade Reflect against ranged pokes, and convert defensive Push spacing into Telekinetic Shred' },
    kitana:     { score: 2.5, stars: '★★½',   rank: 66, tier: 'Moderate',     hook: 'Agile Edenian zoner whose Range 3+ Speed edge and Fan Lift lockdowns punish reckless gap-closers, though fragile close defense demands disciplined Square Boost retreats' },
    mai:        { score: 3.0, stars: '★★★',   rank: 67, tier: 'Intermediate', hook: 'Precision spear-tip footsies specialist who must land exact Range 2–3 spacing using Before-Strike shifts, Overdrive micro-steps, and Exceed Push/Pull confirms' },
    urien:      { score: 3.0, stars: '★★★',   rank: 68, tier: 'Intermediate', hook: 'Setup powerhouse whose 4-Gauge Exceed and Continuous-Boost dependency demand planting sustained barriers like Aegis Reflector before chaining Push/Pull mirror-bounce burst' },
    rachel:     { score: 3.5, stars: '★★★½',  rank: 69, tier: 'High',         hook: 'Tactical wind-and-trap controller who choreographs Silpheed Push/Pull turns and sustained Tiny Lobelia shock zones at Range 2–4 while protecting her board from fast rushdown' },
    balrog:     { score: 3.0, stars: '★★★',   rank: 23, tier: 'Intermediate', hook: 'Telegraphing a face-down Charged card locks in your next Strike; choosing the right punch to commit without getting spaced out or bricking an unpaid Ultra defines his high-low pressure' },
    testament:  { score: 3.0, stars: '★★★',   rank: 24, tier: 'Intermediate', hook: 'Rewards methodical midrange spacing, using every Normal hit’s Push or Pull 1 to nudge foes outside their sweet spot' },
    chunli:     { score: 3.0, stars: '★★★',   rank: 25, tier: 'Intermediate', hook: 'Modest single-hit damage requires weaving post-boost 1-space retreats and Continuous Boost stacks to win by spacing' },
    dan:        { score: 3.0, stars: '★★★',   rank: 26, tier: 'Intermediate', hook: 'High-variance self-discards and blind Critical Wild Swings require knowing when to gamble versus setting stable hand attacks' },
    sagat:      { score: 3.0, stars: '★★★',   rank: 27, tier: 'Intermediate', hook: 'Face-up Strikes buy +1 SPD initiative at the cost of revealing your exact card, requiring careful counter-punish reads' },
    akuma:      { score: 3.0, stars: '★★★',   rank: 28, tier: 'Intermediate', hook: 'Paying Critical grants +2/+3 POW to both players; triggering it without a Speed or Stun edge hands over lethal counter-damage' },
    ino:        { score: 3.0, stars: '★★★',   rank: 29, tier: 'Intermediate', hook: 'Her 1-Force Advance 2 + Strike Action closes in easily, but fragile defense means diving into high-Armor hands is punished' },
    platinum:   { score: 2.5, stars: '★★½',   rank: 30, tier: 'Moderate',     hook: 'Despite intricate cleanup rules, revealing and accepting free deck-top Continuous Boosts after every clash is nearly pure upside' },
    bang:       { score: 2.5, stars: '★★½',   rank: 31, tier: 'Moderate',     hook: 'Top-2 deck-sifting Action and Overdrive multi-copy recursion automatically filter draws and assemble high-power EX attacks' },
    zangief:    { score: 2.5, stars: '★★½',   rank: 32, tier: 'Moderate',     hook: 'Focused brawler objective (reach Range 1 and cash in +1/+3 POW Criticals) backed by heavy Armor/Guard that forgives chip' },
    ehonda:     { score: 2.5, stars: '★★½',   rank: 33, tier: 'Moderate',     hook: 'Forgiving Armored Specials and built-in Close 1–3 gap closers make walking foes into Spaces 1 and 9 natural while saving Salt Throw for Boost-heavy matchups' },
    ramlethal:  { score: 2.5, stars: '★★½',   rank: 34, tier: 'Moderate',     hook: 'Paying 2 Force at set time to stretch any attack by +1 RNG reliably converts midrange hands into clean hits' },
    faust:      { score: 2.0, stars: '★★',    rank: 35, tier: 'Low',          hook: 'One-button free Action force-boosts off the top of his deck and immediately initiates a Strike for effortless tempo' },
    goldlewis:  { score: 2.0, stars: '★★',    rank: 36, tier: 'Low',          hook: 'Starting with 9 cards in hand (and a 9-card limit) provides huge Force reserves and easy access to heavy Behemoth Typhoons' },
    jin:        { score: 2.0, stars: '★★',    rank: 37, tier: 'Low',          hook: 'Set-time 1-Gauge for After: Draw 2 plus Overdrive card draw keeps his hand perpetually full across balanced midrange bands' },
    mbison:     { score: 2.0, stars: '★★',    rank: 38, tier: 'Low',          hook: 'Cycling spare normals from hand directly into Gauge while drawing replacements smoothly accelerates Ultras and Exceed' },
    ky:         { score: 2.0, stars: '★★',    rank: 39, tier: 'Low',          hook: 'Well-rounded midrange kit whose free once-per-turn Cancel step (Advance/Retreat 1) makes spacing intuitive in any matchup' },
    may:        { score: 2.0, stars: '★★',    rank: 40, tier: 'Low',          hook: 'Direct initiator burst: spend 1 Force when initiating a Strike for flat +1/+2 POW to overpower trades with heavy swings' },
    guile:      { score: 1.5, stars: '★½',    rank: 41, tier: 'Low',          hook: 'Change Cards passive turns 1 Gauge into 3 drawn cards, keeping his hand overflowing while zoning safely with Sonic Booms' },
    ragna:      { score: 1.5, stars: '★½',    rank: 42, tier: 'Low',          hook: 'Lifesteal on every connecting hit (+1/+2 Life) and Overdrive sustain create a forgiving health cushion in neutral brawls' },
    ken:        { score: 1.5, stars: '★½',    rank: 43, tier: 'Low',          hook: 'Action: Close 1, draw 1 solves both approach spacing and card draw in a single click, making rushdown effortless to pilot' },
    ryu:        { score: 1.5, stars: '★½',    rank: 44, tier: 'Low',          hook: 'Textbook shoto fundamentals with clean range coverage, reliable Criticals, and zero self-punishing mechanics or blind spots' },
    potemkin:   { score: 1.5, stars: '★½',    rank: 45, tier: 'Low',          hook: 'Promptless +1/+2 POW & ARM at Range 1 paired with massive base toughness lets him trade and win close brawls effortlessly' },
    giovanna:   { score: 1.5, stars: '★½',    rank: 46, tier: 'Low',          hook: 'Self-refueling rushdown: Action: Strike draws cards on every hit, maintaining full hand economy and tempo automatically' },
    deathadder: { score: 1.5, stars: '★½',    rank: 70, tier: 'Low',          hook: 'Lumbering Speed 2–3 heavyweight whose 4-Gauge Exceed and strict Range 1 Ignore Armor demand steady Pulls to crack zoners cleanly' },
    tyris:      { score: 1.25, stars: '★',    rank: 71, tier: 'Low',          hook: 'Beginner-friendly setup mage who only asks to protect Sustained Boosts and Magic Potion through Cleanup without getting Stunned' },
    axbattler:  { score: 1.0, stars: '★',     rank: 72, tier: 'Low',          hook: 'Accessible spacing bruiser where every Push yields fresh cards and holding Range 2–4 in Exceed turns midrange trades automatic' },
    gilius:     { score: 1.0, stars: '★',     rank: 73, tier: 'Low',          hook: 'Forgiving armored counter tank whose high Special/Ultra Guard and cheap 1G/2G Thunder Ultras make absorbing pokes and striking back intuitive' },
    rolento:    { score: 3.0, stars: '★★★',   rank: 74, tier: 'Intermediate', hook: 'Tactical Mine trap geometry: balancing Continuous Boost placement against Push/Pull wires and Patriot Circles to shepherd opponents into 2-Life blasts' },
    haggar:     { score: 2.5, stars: '★★½',   rank: 75, tier: 'Moderate',     hook: 'Corner-herding grappler who weighs Double Lariat’s 2-Life Stun Immunity trade while marching opponents into Space 1 or 9 for Ignore Armor slams' },
    maki:       { score: 2.5, stars: '★★½',   rank: 76, tier: 'Moderate',     hook: 'Agile hit-and-run spacer who leverages a fast 2-Gauge Exceed and Shadow Step retreats while shielding fragile 0-Armor exchanges' },
    poison:     { score: 2.5, stars: '★★½',   rank: 77, tier: 'Moderate',     hook: 'Midrange whip controller whose Range-shift Exceed lets her stretch Whip of Love or shrink minimum ranges to catch closing rushdown' },
    guy:        { score: 2.5, stars: '★★½',   rank: 78, tier: 'Moderate',     hook: 'High-speed side-swap ninja who sequences Advance Actions and Bushin Flip passes to keep his hand loaded without eating unguarded counters' },
    cody:       { score: 2.0, stars: '★★',    rank: 79, tier: 'Moderate',     hook: 'Honest footsies brawler who converts simple Advance/Retreat Force moves into surging Criminal Upper and Ruffian Kick swings' },
    sodom:      { score: 2.0, stars: '★★',    rank: 80, tier: 'Moderate',     hook: 'Intuitive midrange/brawler hybrid: pokes fast with katana slashes at Range 2–3, then steps inside Range 1 for heavy power throws' },
    abigail:    { score: 2.5, stars: '★★½',   rank: 81, tier: 'Moderate',     hook: 'Lumbering tank who weathers slower -1 SPD Base swings with heavy Guard/Armor and Nitro Charge boosts until Exceed flips into +3 POW dominance' },
    hugo:       { score: 1.5, stars: '★½',    rank: 82, tier: 'Low',          hook: 'Straightforward armored powerhouse: walk to Range 1–2, absorb pokes with built-in Armor and Moonsault Press immunity, and crush with Gigas Breaker' },
    belger:     { score: 2.0, stars: '★★',    rank: 83, tier: 'Moderate',     hook: 'Classic long-range crossbow zoner: hold Range 4–8 with Repeating Crossbow and Executive Retreat while keeping Bodyguard Ambush ready up close' },
    axel:       { score: 2.0, stars: '★★',    rank: 84, tier: 'Moderate',     hook: 'Aggressive all-rounder: Blitz Actions force clean openings while surviving incoming damage with Specials/Ultras pays back Life' },
    blaze:      { score: 2.5, stars: '★★½',   rank: 85, tier: 'Moderate',     hook: 'Disciplined neutral fighter who times 1-Force defending throw-breaks and shrugs off Normal knockback to dictate Judo throw range' },
    adam:       { score: 3.0, stars: '★★★',   rank: 86, tier: 'Intermediate', hook: 'Patient counter-puncher who baits lunging Advance/Close moves behind Police Stance Guard and punishes with +2 POW swings' },
    maxthunder: { score: 3.0, stars: '★★★',   rank: 87, tier: 'Intermediate', hook: 'Risk-reward grappler who spends Life on Thunder Tackle/Iron Body without eating Stun before cashing Green Health back at Range 1' },
    skate:      { score: 3.5, stars: '★★★½',  rank: 88, tier: 'High',         hook: 'Fragile 0-Armor rollerblade rusher whose paper-thin Guard punishes misread cross-ups unless he exploits 2-space pass-through spacing' },
    roo:        { score: 3.5, stars: '★★★½',  rank: 89, tier: 'High',         hook: 'High-variance trickster juggling pre-reveal Move 1 feints, [1, 3] Spring Bounce gap spacing, and deliberate Wild Swing gambles' },
    ash:        { score: 4.0, stars: '★★★★',  rank: 90, tier: 'Very High',    hook: 'Razor-edge Range-1 glass cannon with almost no ranged kit, brittle 0–1 Guard, and Exceed self-burn on any miss or Stun' },
    mrx:        { score: 3.5, stars: '★★★½',  rank: 91, tier: 'High',         hook: 'Two-phase boss piloting: tax approaches with Mooks and Continuous Boosts early, then cash out the entire board on the exact Exceed turn' },
    shiva:      { score: 3.5, stars: '★★★½',  rank: 92, tier: 'High',         hook: 'Speed-read martial artist who turns defensive SPD wins into +2 POW Advantage swings rather than hiding behind heavy Armor' },
    nora:       { score: 3.5, stars: '★★★½',  rank: 93, tier: 'High',         hook: 'Setup/zoner piloting: deploy Galsia tokens around the opponent, whip them into Galsiaaaaa!, and corral foes with Push/Pull whips' },
    jet:        { score: 3.5, stars: '★★★½',  rank: 94, tier: 'High',         hook: 'Pendulum airborne zoner looping dive-ins with Retreat hovers and corner vaults while respecting boosted Range-1 approaches' },
  };

  function resolveComplexity(charKey, char) {
    if (FIGHTER_COMPLEXITY[charKey]) {
      const entry = FIGHTER_COMPLEXITY[charKey];
      const level = entry.score >= 4.0 ? 'high' : (entry.score >= 3.0 ? 'mid' : 'low');
      return {
        ...entry,
        scoreFormatted: entry.score.toFixed(1),
        pct: Math.round((entry.score / 5) * 100),
        level,
      };
    }
    // Fallback heuristic if an unlisted character key is ever inspected
    let score = 2.0;
    if (char && char.usesEddie) score = 5.0;
    else if (char && (char.exceedCost === 0 || char.overdrive)) score = 3.5;
    else if (char && char.action) score = 2.5;
    const starsFull = Math.floor(score);
    const hasHalf = score - starsFull >= 0.5;
    const stars = '★'.repeat(starsFull) + (hasHalf ? '½' : '');
    const tier = score >= 4.0 ? 'Very High' : (score >= 3.0 ? 'Intermediate' : (score >= 2.0 ? 'Moderate' : 'Low'));
    const level = score >= 4.0 ? 'high' : (score >= 3.0 ? 'mid' : 'low');
    return {
      score,
      scoreFormatted: score.toFixed(1),
      stars,
      rank: null,
      tier,
      hook: (char && char.blurb) ? char.blurb : 'Balanced tactical kit',
      pct: Math.round((score / 5) * 100),
      level,
    };
  }

  function resolveDifficulty(charKey, char, complexity) {
    const cplxScore = complexity ? complexity.score : 2.0;
    let entry = FIGHTER_DIFFICULTY[charKey];
    if (!entry) {
      const score = cplxScore;
      const starsFull = Math.floor(score);
      const hasHalf = score - starsFull >= 0.5;
      const stars = '★'.repeat(starsFull) + (hasHalf ? '½' : '');
      const tier = score >= 4.0 ? 'Very High' : (score >= 3.0 ? 'Intermediate' : (score >= 2.0 ? 'Moderate' : 'Low'));
      entry = {
        score,
        stars,
        rank: null,
        tier,
        hook: (char && char.blurb) ? char.blurb : 'Balanced piloting demand',
      };
    }
    const level = entry.score >= 4.0 ? 'high' : (entry.score >= 3.0 ? 'mid' : 'low');
    const delta = Number((entry.score - cplxScore).toFixed(1));
    const deltaFormatted = delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1);
    const deltaType = delta >= 0.5 ? 'harder' : (delta <= -0.5 ? 'forgiving' : 'aligned');
    let divergenceLabel = 'Aligned Rules Overhead & Pilot Difficulty';
    if (delta >= 1.5) {
      divergenceLabel = 'Simple Rules, Punishing Execution — High Pilot Risk';
    } else if (delta >= 0.5) {
      divergenceLabel = 'Higher Pilot Difficulty Than Rules Complexity';
    } else if (delta <= -1.0) {
      divergenceLabel = 'Heavy Rules Machinery, Forgiving Execution — Low Pilot Risk';
    } else if (delta <= -0.5) {
      divergenceLabel = 'More Forgiving to Pilot Than Rules Suggest';
    }
    return {
      ...entry,
      scoreFormatted: entry.score.toFixed(1),
      pct: Math.round((entry.score / 5) * 100),
      level,
      delta,
      deltaFormatted,
      deltaType,
      divergenceLabel,
    };
  }

  function complexitySegmentsHTML(score, level) {
    const segs = [];
    for (let i = 1; i <= 5; i++) {
      let fill = 'empty';
      if (score >= i) fill = 'full';
      else if (score >= i - 0.5) fill = 'half';
      segs.push(`<span class="fp-cplx-seg is-${fill} level-${level}"><i></i></span>`);
    }
    return `<div class="fp-complexity-meter" aria-hidden="true">${segs.join('')}</div>`;
  }

  function _fpT(key, params, fallback) {
    return typeof I18n !== 'undefined' ? I18n.t(key, params, fallback) : (fallback || key);
  }
  function _fpCardName(card, fb) {
    return typeof I18n !== 'undefined' ? I18n.cardName(card, fb) : (fb || (card && card.name) || '');
  }
  function _fpCardText(card, fb) {
    return typeof I18n !== 'undefined' ? I18n.cardText(card, fb) : (fb || (card && card.text) || '');
  }
  function _fpCardBoostText(card, fb) {
    return typeof I18n !== 'undefined' ? I18n.cardBoostText(card, fb) : (fb || (card && card.boostText) || '');
  }
  function _fpCardCritText(card, fb) {
    return typeof I18n !== 'undefined' ? I18n.cardCritText(card, fb) : (fb || (card && card.criticalText) || '');
  }
  function _fpCharField(charKey, field, fb) {
    return typeof I18n !== 'undefined' ? I18n.charField(charKey, field, fb) : (fb || '');
  }
  function _fpTier(tier) {
    if (!tier) return '';
    const key = String(tier).toLowerCase().replace(/\s+/g, '_');
    return _fpT(`tier.${key}`, {}, tier);
  }

  function cardCopies(c) {
    return c && c.copies != null ? c.copies : 2;
  }

  function cardCopyLabel(c) {
    const qty = cardCopies(c);
    if (c.isAstral) return _fpT('fp.copies_astral', { count: qty }, `×${qty} Astral Heat`);
    if (c.isFatality || c.type === 'fatality') return _fpT('fp.copies_fatality', { count: qty }, `×${qty} Fatality (Set Aside)`);
    if (qty === 0) return _fpT('fp.copies_in_play', {}, 'Starts in play');
    return `×${qty}`;
  }

  function getDeckEntries(charKey) {
    const char = CHARACTERS[charKey];
    if (!char) return [];
    const normalsPool = char.normals || NORMALS;
    const specials = (char.specials || []).filter(c => c.type === 'special');
    const fatalities = (char.specials || []).filter(c => c.isFatality || c.type === 'fatality');
    const astrals = (char.specials || []).filter(c => c.isAstral && !c.isFatality && c.type !== 'fatality');
    const uniques = (char.specials || []).filter(c => c.type !== 'special' && c.type !== 'ultra' && !c.isAstral && !c.isFatality && c.type !== 'fatality');
    const ultras = (char.specials || []).filter(c => c.type === 'ultra' && !c.isAstral && !c.isFatality);
    return [
      ...uniques.map(c => ({ card: c, category: 'unique' })),
      ...specials.map(c => ({ card: c, category: 'special' })),
      ...ultras.map(c => ({ card: c, category: 'ultra' })),
      ...astrals.map(c => ({ card: c, category: 'astral' })),
      ...fatalities.map(c => ({ card: c, category: 'fatality' })),
      ...normalsPool.map(c => ({ card: c, category: 'normal' })),
    ];
  }

  function getFilteredDeckEntries(charKey, filter) {
    const entries = getDeckEntries(charKey);
    if (!filter || filter === 'all') return entries;
    return entries.filter(e => e.category === filter);
  }

  function computeFighterStats(charKey) {
    const char = CHARACTERS[charKey];
    if (!char) return null;

    const normalsPool = char.normals || NORMALS;
    const kit = char.specials || [];
    const specials = kit.filter(c => c.type === 'special');
    const fatalities = kit.filter(c => c.isFatality || c.type === 'fatality');
    const astrals = kit.filter(c => c.isAstral && !c.isFatality && c.type !== 'fatality');
    const uniques = kit.filter(c => c.type !== 'special' && c.type !== 'ultra' && !c.isAstral && !c.isFatality && c.type !== 'fatality');
    const ultras = kit.filter(c => c.type === 'ultra' && !c.isAstral && !c.isFatality);
    const allCards = [...normalsPool, ...kit];

    const sumCopies = (list) => list.reduce((acc, c) => acc + cardCopies(c), 0);
    const normalsCopies = sumCopies(normalsPool);
    const specialsCopies = sumCopies(specials);
    const uniquesCopies = sumCopies(uniques);
    const ultrasCopies = sumCopies(ultras);
    const astralsCopies = sumCopies(astrals);
    const fatalitiesCopies = sumCopies(fatalities);
    const totalCards = normalsCopies + specialsCopies + uniquesCopies + ultrasCopies + astralsCopies;
    const startsInPlay = kit.filter(c => cardCopies(c) === 0).length;
    const hasAstral = astrals.length > 0;
    const hasFatality = fatalities.length > 0;

    let season = 'Street Fighter';
    let seasonMechanic = 'Criticals (1 Gauge)';
    let seasonKey = 'sf';
    if (char.isMortalKombat) {
      season = 'Mortal Kombat';
      seasonMechanic = 'FINISH HIM! (Fatalities)';
      seasonKey = 'mk';
    } else if (char.isGoldenAxe) {
      season = 'Golden Axe';
      seasonMechanic = 'Core Rules (No Season Mechanic)';
      seasonKey = 'ga';
    } else if (char.isFinalFight) {
      season = 'Final Fight';
      seasonMechanic = 'Core Rules (No Season Mechanic)';
      seasonKey = 'ff';
    } else if (char.isStreetsOfRage) {
      season = 'Streets of Rage';
      seasonMechanic = 'Core Rules (No Season Mechanic)';
      seasonKey = 'sor';
    } else if (char.overdrive) {
      season = 'BlazBlue';
      seasonMechanic = 'Overdrive & Astral Heat';
      seasonKey = 'bb';
    } else if (
      !char.isStreetFighter &&
      typeof GG_NORMALS !== 'undefined' &&
      (char.normals === GG_NORMALS || (Array.isArray(char.normals) && char.normals.some(n => String(n.key || '').startsWith('gg_'))))
    ) {
      season = 'Guilty Gear Strive';
      seasonMechanic = 'Cancelable Boosts';
      seasonKey = 'gg';
    }

    const complexity = resolveComplexity(charKey, char);
    const difficulty = resolveDifficulty(charKey, char, complexity);

    const rangedKit = kit.filter(c => Array.isArray(c.range) && c.range.length === 2);
    const rangeMin = rangedKit.length ? Math.min(...rangedKit.map(c => c.range[0])) : 1;
    const rangeMax = rangedKit.length ? Math.max(...rangedKit.map(c => c.range[1])) : 1;
    const rangeStart = rangeMin === 0 ? 0 : 1;

    const rangeCoverage = [];
    let maxCov = 0;
    for (let r = rangeStart; r <= 8; r++) {
      let count = 0;
      for (const c of rangedKit) {
        if (r >= c.range[0] && r <= c.range[1]) count += 1;
      }
      if (count > maxCov) maxCov = count;
      rangeCoverage.push({ range: r, count });
    }
    const sweetSpotRanges = maxCov > 0
      ? rangeCoverage.filter(x => x.count === maxCov).map(x => x.range)
      : [];
    let sweetSpotLabel = '—';
    if (sweetSpotRanges.length === 1) {
      sweetSpotLabel = `R${sweetSpotRanges[0]}`;
    } else if (sweetSpotRanges.length > 1) {
      const first = sweetSpotRanges[0];
      const last = sweetSpotRanges[sweetSpotRanges.length - 1];
      const contiguous = sweetSpotRanges.length === (last - first + 1);
      sweetSpotLabel = contiguous ? `R${first}–${last}` : `R${sweetSpotRanges.join(',')}`;
    }

    const numCards = kit.filter(c => typeof c.pow === 'number');
    const powMax = numCards.length ? Math.max(...numCards.map(c => c.pow)) : 0;
    const powAvg = numCards.length
      ? (numCards.reduce((s, c) => s + c.pow, 0) / numCards.length).toFixed(1)
      : '0.0';
    const spdMax = numCards.length ? Math.max(...numCards.map(c => c.spd)) : 0;
    const spdAvg = numCards.length
      ? (numCards.reduce((s, c) => s + c.spd, 0) / numCards.length).toFixed(1)
      : '0.0';
    const armMax = numCards.length ? Math.max(...numCards.map(c => c.arm || 0)) : 0;
    const armCards = numCards.filter(c => (c.arm || 0) > 0).length;
    const grdMax = numCards.length ? Math.max(...numCards.map(c => c.grd || 0)) : 0;
    const grdCards = numCards.filter(c => (c.grd || 0) > 0).length;

    const continuousBoostCount = allCards.filter(c => c.boost && c.boost.continuous).length;
    const cancelableBoostCount = allCards.filter(c => c.boost && c.boost.cancelable).length;
    const criticalCardCount = kit.filter(c => !!c.criticalText).length;

    const traits = [];
    if (char.action) traits.push('Character Action');
    if (char.usesEddie) traits.push('Puppet Token (Eddie)');
    if (char.usesGalsias) traits.push('Board Token (Galsia / Galsiaaaaa!)');
    if (char.canGoFaceUp) traits.push('Face-Up Strikes');
    if (char.selfMoveCap != null) traits.push('Self-Move Cap: 2 (Innate)');
    if (char.maxHandSize && char.maxHandSize !== 7) traits.push(`${char.maxHandSize}-Card Hand Limit`);
    if (char.gaugeCostsFree) traits.push('Free Gauge Costs (Exceed)');
    if (char.revertOnNonStrikeTurn) traits.push('Reverts Without Striking');
    if (char.exceedCost === 0 && char.exceedIsPenalty) traits.push('Auto-Exceeds on Reshuffle');
    if (char.canExceedAction === false && !char.exceedIsPenalty) traits.push('Exceeds via Trigger Only');
    if (continuousBoostCount > 0) traits.push(`${continuousBoostCount} Continuous Boosts`);
    if (cancelableBoostCount > 0) traits.push(`${cancelableBoostCount} Cancelable Boosts`);
    if (criticalCardCount > 0) traits.push(`${criticalCardCount} Critical Kit Cards`);
    if (hasAstral) traits.push('Astral Heat');
    if (hasFatality) traits.push('Set-Aside Fatality (FINISH HIM!)');
    if (startsInPlay > 0) traits.push(`${startsInPlay} Card Starts in Play`);

    const life = (typeof START_LIFE !== 'undefined' && START_LIFE) ? START_LIFE : 30;
    const exceedCostLabel = char.canExceedAction === false
      ? (char.exceedIsPenalty ? 'Reshuffle' : 'Passive / Card')
      : (char.exceedCost > 0 ? `${char.exceedCost} Gauge` : 'Reshuffle');
    const maxHand = char.maxHandSize || 7;
    const startHandSub = char.onStartingHand ? 'Starts with +2 cards' : 'Standard draw';
    const rangeDisplay = rangeMin === rangeMax ? `${rangeMin}` : `${rangeMin}–${rangeMax}`;

    return {
      char,
      season,
      seasonMechanic,
      seasonKey,
      complexity,
      difficulty,
      isCustom: !!char.isCustom,
      life,
      exceedCostLabel,
      maxHand,
      startHandSub,
      normalsPool,
      specials,
      ultras,
      astrals,
      fatalities,
      kit,
      normalsCopies,
      specialsCopies,
      ultrasCopies,
      astralsCopies,
      fatalitiesCopies,
      totalCards,
      startsInPlay,
      hasAstral,
      hasFatality,
      rangeMin,
      rangeMax,
      rangeDisplay,
      rangeCoverage,
      maxCov,
      sweetSpotLabel,
      powMax,
      powAvg,
      spdMax,
      spdAvg,
      armMax,
      armCards,
      grdMax,
      grdCards,
      traits,
    };
  }

  function formatAbilityText(text) {
    if (!text) return '';
    return boldCardKeywords(esc(text)).replace(/\n/g, '<br>');
  }

  function formatRangeValue(c) {
    if (!Array.isArray(c.range) || c.range.length < 2) return '—';
    return c.range[0] === c.range[1] ? String(c.range[0]) : `${c.range[0]}–${c.range[1]}`;
  }

  function portraitMarkup(charKey, charName) {
    const src = typeof fighterPhotoSrc === 'function'
      ? fighterPhotoSrc(charKey, { forceFull: true })
      : (typeof FIGHTER_PHOTOS !== 'undefined' ? FIGHTER_PHOTOS[charKey] : null);
    if (src) {
      return `<img class="fp-full-portrait" data-portrait-kind="full" data-fighter-key="${esc(charKey)}" src="${src}" alt="${esc(charName)} full unzoomed portrait" referrerpolicy="no-referrer" decoding="async" fetchpriority="high"/>`;
    }
    return `<div class="fp-portrait-fallback">${typeof fighterSilhouette === 'function' ? fighterSilhouette(charKey) : ''}</div>`;
  }

  const _preloadedPreviewKeys = new Set();
  const _preloadedPreviewImgs = [];
  function preload(charKey) {
    if (!charKey || _preloadedPreviewKeys.has(charKey)) return;
    if (typeof Image !== 'function') return;
    _preloadedPreviewKeys.add(charKey);
    const warm = (src) => {
      if (!src) return;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.src = src;
      _preloadedPreviewImgs.push(img);
      if (_preloadedPreviewImgs.length > 24) _preloadedPreviewImgs.shift();
    };
    const popout = resolvePopoutData(charKey);
    if (popout) {
      warm(popout.baseSrc);
      warm(popout.overhangSrc);
      return;
    }
    const src = typeof fighterPhotoSrc === 'function'
      ? fighterPhotoSrc(charKey, { forceFull: true })
      : (typeof FIGHTER_PHOTOS !== 'undefined' ? FIGHTER_PHOTOS[charKey] : null);
    warm(src);
  }

  let _deferredStandeeTimer = null;
  function scheduleStandeeWarmup(charKey) {
    if (typeof StandeeAssets === 'undefined' || !StandeeAssets.ensureLoaded) return;
    if (_deferredStandeeTimer) clearTimeout(_deferredStandeeTimer);
    _deferredStandeeTimer = setTimeout(() => {
      _deferredStandeeTimer = null;
      if (typeof StandeeAssets !== 'undefined' && StandeeAssets.ensureLoaded) {
        StandeeAssets.ensureLoaded(charKey);
      }
    }, 350);
  }

  function resolvePopoutData(charKey) {
    if (typeof fighterPopoutData === 'function') return fighterPopoutData(charKey);
    if (typeof FIGHTER_POPOUTS !== 'undefined' && FIGHTER_POPOUTS && FIGHTER_POPOUTS[charKey]) {
      const e = FIGHTER_POPOUTS[charKey];
      if (e && e.base && e.overhang) {
        const revSuffix = (typeof PORTRAIT_ASSET_REV === 'string' && PORTRAIT_ASSET_REV) ? `?v=${PORTRAIT_ASSET_REV}` : '';
        const withRev = (u) => (revSuffix && u.startsWith('/assets/portraits/') && !u.includes('?') ? `${u}${revSuffix}` : u);
        return {
          baseSrc: withRev(e.base),
          overhangSrc: withRev(e.overhang),
          panX: e.panX || '0%',
          zoomHeight: e.zoomHeight || '114%',
        };
      }
    }
    return null;
  }

  function getCertificationInfo(charKey) {
    const manifest = typeof CERTIFICATION_MANIFEST !== 'undefined' ? CERTIFICATION_MANIFEST : null;
    const entry = manifest && manifest.fighters ? manifest.fighters[charKey] : null;
    return {
      readinessTier: (entry && entry.readinessTier) || 'unverified',
      balanceStatus: (entry && entry.balanceStatus) || 'unscreened',
      calibrationEpoch: (entry && entry.calibrationEpoch) || null,
      currentEpoch: (manifest && manifest.currentCalibrationEpoch) || null,
      lastAuditedAt: (entry && entry.lastAuditedAt) || null,
      deferredClauses: (entry && Array.isArray(entry.deferredClauses)) ? entry.deferredClauses : [],
      balance: (entry && entry.balance) || null,
    };
  }

  function certTierLabel(tier) {
    const fb = tier === 'gold' ? 'Gold' : (tier === 'vetted' ? 'Vetted' : (tier === 'playable' ? 'Playable' : 'Unverified'));
    return _fpT(`cert.tier.${tier}`, {}, fb);
  }

  function certBalanceLabel(status) {
    const map = {
      unscreened: 'Unscreened',
      screened: 'Screened',
      balanced: 'Balanced',
      watchlist: 'Watchlist',
      stale: 'Stale',
    };
    return _fpT(`cert.balance.${status}`, {}, map[status] || status);
  }

  function certStripHTML(charKey) {
    const cert = getCertificationInfo(charKey);
    const b = cert.balance;
    const wrPct = b && typeof b.winRate === 'number' ? `${(b.winRate * 100).toFixed(1)}%` : null;
    const lifeDiff = b && typeof b.avgLifeDiff === 'number' ? `${b.avgLifeDiff >= 0 ? '+' : ''}${b.avgLifeDiff.toFixed(2)}` : null;
    const metaParts = [];
    if (b) {
      metaParts.push(`<span><strong>${esc(wrPct)}</strong> WR · n=${b.sampleSize} · r=${b.rollouts}${lifeDiff ? ` · ΔHP ${esc(lifeDiff)}` : ''}</span>`);
    }
    if (cert.calibrationEpoch) {
      metaParts.push(`<span>${esc(_fpT('fp.cert_epoch', {}, 'Epoch'))}: <strong>${esc(cert.calibrationEpoch)}</strong></span>`);
    }
    if (cert.lastAuditedAt) {
      metaParts.push(`<span>${esc(_fpT('fp.cert_audited', {}, 'Audited'))}: <strong>${esc(cert.lastAuditedAt)}</strong></span>`);
    }
    const noteHTML = b && b.note ? `<div class="fp-cert-note">${esc(b.note)}</div>` : '';
    const deferredHTML = cert.deferredClauses.length > 0
      ? `<div class="fp-cert-note">${esc(_fpT('fp.cert_deferred_n', { count: cert.deferredClauses.length }, `${cert.deferredClauses.length} documented deferred clause(s)`))}</div>`
      : '';
    return `
      <div class="fp-cert-strip" data-cert-tier="${esc(cert.readinessTier)}" data-balance-status="${esc(cert.balanceStatus)}">
        <div class="fp-cert-strip-head">
          <span class="fp-cert-title">${esc(_fpT('fp.cert_title', {}, 'Certification & Balance'))}</span>
          <span class="fp-cert-badges">
            <span class="fp-cert-pill tier-${esc(cert.readinessTier)}" title="${esc(_fpT('fp.cert_readiness', {}, 'Readiness Tier'))}">${esc(certTierLabel(cert.readinessTier))}</span>
            <span class="fp-bal-pill bal-${esc(cert.balanceStatus)}" title="${esc(_fpT('fp.cert_balance', {}, 'Balance Status'))}">${esc(certBalanceLabel(cert.balanceStatus))}</span>
          </span>
        </div>
        ${metaParts.length ? `<div class="fp-cert-meta">${metaParts.join('')}</div>` : ''}
        ${noteHTML}
        ${deferredHTML}
      </div>
    `;
  }

  function portraitStageHTML(stats, popout) {
    const c = stats.char;
    const cplx = stats.complexity;
    const diff = stats.difficulty;
    const cert = getCertificationInfo(c.key);
    const showCertPill = ['playable', 'vetted', 'gold'].includes(cert.readinessTier);
    const hudCertHTML = showCertPill
      ? ` <span class="fp-cert-pill tier-${esc(cert.readinessTier)}">${esc(certTierLabel(cert.readinessTier))}</span>`
      : '';
    const hudHTML = `
      <div class="fp-portrait-hud">
        <div class="fp-portrait-hud-row">
          <span class="fp-portrait-season">${esc(stats.season)}${stats.isCustom ? ` <span class="fp-portrait-custom-badge" title="${esc(_fpT('roster.custom_fighter', {}, 'Custom Fighter'))}">${esc(_fpT('roster.custom_badge', {}, 'CUSTOM'))}</span>` : ''}${hudCertHTML}</span>
          <span class="fp-portrait-delta delta-${esc(diff.deltaType)}" title="${esc(diff.divergenceLabel)}">Δ ${esc(diff.deltaFormatted)}</span>
        </div>
        <div class="fp-portrait-meters">
          <div class="fp-portrait-meter-col" title="${esc(_fpT('fp.mechanical_complexity', {}, 'Mechanical Complexity'))}: ${cplx.scoreFormatted} / 5.0 (${esc(_fpTier(cplx.tier))})">
            <div class="fp-portrait-meter-top">
              <span class="fp-portrait-meter-lbl">${esc(_fpT('roster.sort_complexity', {}, 'Complexity'))}</span>
              <span class="fp-portrait-cplx level-${cplx.level}">${cplx.scoreFormatted}<span class="fp-portrait-unit">/5</span></span>
            </div>
            ${complexitySegmentsHTML(cplx.score, cplx.level)}
          </div>
          <div class="fp-portrait-meter-col" title="${esc(_fpT('fp.play_difficulty', {}, 'Play Difficulty'))}: ${diff.scoreFormatted} / 5.0 (${esc(_fpTier(diff.tier))})">
            <div class="fp-portrait-meter-top">
              <span class="fp-portrait-meter-lbl">${esc(_fpT('roster.sort_difficulty', {}, 'Difficulty'))}</span>
              <span class="fp-portrait-cplx level-${diff.level}">${diff.scoreFormatted}<span class="fp-portrait-unit">/5</span></span>
            </div>
            ${complexitySegmentsHTML(diff.score, diff.level)}
          </div>
        </div>
      </div>
    `;

    const zoomAria = _fpT('fp.zoom_portrait_aria', { name: c.name }, `Zoom ${c.name} portrait`);
    const zoomTitle = _fpT('fp.zoom_portrait_title', {}, 'Zoom portrait');
    const zoomBtnHTML = `
      <button type="button" class="fp-portrait-zoom-btn" onclick="event.stopPropagation(); FighterPreview.openPortraitZoom()" aria-label="${esc(zoomAria)}" title="${esc(zoomTitle)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          <line x1="11" y1="8" x2="11" y2="14"></line>
          <line x1="8" y1="11" x2="14" y2="11"></line>
        </svg>
      </button>
    `;

    if (popout) {
      return `
        <div class="fp-portrait-stage has-popout is-zoomable" style="--fp-pop-pan-x:${esc(popout.panX)};--fp-pop-zoom:${esc(popout.zoomHeight)};" onclick="FighterPreview.openPortraitZoom()">
          <div class="fp-portrait-frame fp-portrait-frame-clip">
            <div class="fp-vfx-aura" aria-hidden="true"></div>
            <div class="fp-vfx-grid" aria-hidden="true"></div>
            <div class="fp-vfx-sparks" aria-hidden="true">
              <span class="fp-spark s1"></span>
              <span class="fp-spark s2"></span>
              <span class="fp-spark s3"></span>
              <span class="fp-spark s4"></span>
              <span class="fp-spark s5"></span>
              <span class="fp-spark s6"></span>
            </div>
            <span class="fp-corner-bracket tl" aria-hidden="true"></span>
            <span class="fp-corner-bracket tr" aria-hidden="true"></span>
            <span class="fp-corner-bracket bl" aria-hidden="true"></span>
            <span class="fp-corner-bracket br" aria-hidden="true"></span>
            <img class="fp-full-portrait fp-popout-art fp-popout-base" data-portrait-kind="full" data-portrait-layer="base" data-fighter-key="${esc(c.key)}" src="${popout.baseSrc}" alt="" aria-hidden="true" referrerpolicy="no-referrer" decoding="async" fetchpriority="high"/>
          </div>
          <img class="fp-popout-art fp-popout-overhang" data-portrait-kind="full" data-portrait-layer="overhang" data-fighter-key="${esc(c.key)}" src="${popout.overhangSrc}" alt="${esc(c.name)} out-of-bounds portrait" referrerpolicy="no-referrer" decoding="async" fetchpriority="high"/>
          ${zoomBtnHTML}
          ${hudHTML}
        </div>
      `;
    }

    return `
      <div class="fp-portrait-frame is-zoomable" onclick="FighterPreview.openPortraitZoom()">
        <div class="fp-vfx-aura" aria-hidden="true"></div>
        <div class="fp-vfx-grid" aria-hidden="true"></div>
        <div class="fp-vfx-sparks" aria-hidden="true">
          <span class="fp-spark s1"></span>
          <span class="fp-spark s2"></span>
          <span class="fp-spark s3"></span>
          <span class="fp-spark s4"></span>
          <span class="fp-spark s5"></span>
          <span class="fp-spark s6"></span>
        </div>
        <span class="fp-corner-bracket tl" aria-hidden="true"></span>
        <span class="fp-corner-bracket tr" aria-hidden="true"></span>
        <span class="fp-corner-bracket bl" aria-hidden="true"></span>
        <span class="fp-corner-bracket br" aria-hidden="true"></span>
        ${portraitMarkup(c.key, c.name)}
        ${zoomBtnHTML}
        ${hudHTML}
      </div>
    `;
  }

  function profileTabHTML(stats) {
    const c = stats.char;
    const cplx = stats.complexity;
    const diff = stats.difficulty;
    const deckSub = `${stats.normalsCopies}N · ${stats.specialsCopies}S · ${stats.ultrasCopies}U${stats.astralsCopies ? ` + ${stats.astralsCopies}A` : ''}${stats.fatalitiesCopies ? ` + ${stats.fatalitiesCopies}F` : ''}`;
    const signatureRows = stats.kit.map((card) => {
      const isFat = !!(card.isFatality || card.type === 'fatality');
      const isAst = !!(card.isAstral && !isFat);
      const rowCategory = isFat ? 'fatality' : (isAst ? 'astral' : (card.type || 'special'));
      const typeLabel = isFat
        ? _fpT('card.type_fatality', {}, 'Fatality')
        : (isAst
          ? _fpT('card.type_astral', {}, 'Astral Heat')
          : (card.type === 'ultra' ? _fpT('card.type_ultra', {}, 'Ultra') : _fpT('card.type_special', {}, 'Special')));
      const costText = (card.type === 'ultra' || isFat || isAst) && card.gaugeCost != null ? `${card.gaugeCost}${_fpT('badge.gauge_short', {}, 'G')}` : '';
      const copyMeta = isAst ? `×${cardCopies(card)}` : cardCopyLabel(card);
      return `<button type="button" class="fp-sig-row type-${esc(rowCategory)}" onclick="FighterPreview.inspectCard('${esc(card.key)}', 'all')">
        <span class="fp-sig-left">
          <span class="fp-sig-name">${esc(_fpCardName(card, card.name))}</span>
          <span class="fp-sig-meta">${esc(typeLabel)} · ${esc(copyMeta)}${costText ? ` · ${esc(costText)}` : ''}</span>
        </span>
        <span class="fp-sig-stats">
          ${statPillHTML('rng', formatRangeValue(card), { extraClass: 'stat-inline' })}
          ${statPillHTML('pow', card.pow, { extraClass: 'stat-inline' })}
          ${statPillHTML('spd', card.spd, { extraClass: 'stat-inline' })}
        </span>
        <span class="fp-sig-arrow" aria-hidden="true">›</span>
      </button>`;
    }).join('');

    const rangeBars = stats.rangeCoverage.map((cell) => {
      const pct = stats.maxCov > 0 ? Math.round((cell.count / stats.maxCov) * 100) : 0;
      const peakCls = cell.count > 0 && cell.count === stats.maxCov ? ' is-peak' : (cell.count === 0 ? ' is-zero' : '');
      return `<div class="fp-range-col${peakCls}" title="${esc(_fpT('fp.range_bar_title', { range: cell.range, count: cell.count }, `Range ${cell.range}: ${cell.count} unique Special/Ultra card${cell.count === 1 ? '' : 's'}`))}">
        <span class="fp-range-count">${cell.count}</span>
        <div class="fp-range-track"><div class="fp-range-fill" style="height:${pct}%"></div></div>
        <span class="fp-range-lbl">${esc(_fpT('fp.range_prefix', { range: cell.range }, `R${cell.range}`)) }</span>
      </div>`;
    }).join('');

    const blurbTxt = _fpCharField(c.key, 'blurb', c.blurb || '');
    const innateTxt = _fpCharField(c.key, 'innateText', c.innateText || '');
    const exceedTxt = _fpCharField(c.key, 'exceedText', c.exceedText || '');
    const overdriveTxt = c.overdrive ? _fpCharField(c.key, 'overdriveText', c.overdrive.text || '') : '';
    const fatCard = stats.fatalities && stats.fatalities.length > 0 ? stats.fatalities[0] : null;
    const fatName = fatCard ? _fpCardName(fatCard, fatCard.name) : '';
    const fatThreshold = fatCard && fatCard.fatalityThreshold != null ? fatCard.fatalityThreshold : 8;
    const fatCost = fatCard && fatCard.gaugeCost != null ? _fpT('badge.gauge_cost', { count: fatCard.gaugeCost }, `${fatCard.gaugeCost} Gauge`) : '';
    const fatSub = fatCost
      ? `${_fpT('fp.fatality_sub', {}, 'Set Aside')} · ${fatCost}`
      : _fpT('fp.fatality_sub', {}, 'Set Aside');
    const fatBody = fatCard
      ? _fpT(
        'fp.fatality_unlock_body',
        { name: fatName, threshold: fatThreshold },
        `${fatName} — Starts set aside. Unlocks to hand when Exceeded and the opponent is at ${fatThreshold} or less Life.`
      )
      : '';
    const exceedCostDisplay = c.canExceedAction === false ? '—' : _fpT('badge.gauge_cost', { count: c.exceedCost || 3 }, `${c.exceedCost || 3} Gauge`);

    return `
      <section class="fp-section">
        <div class="fp-section-head">
          <h3 class="fp-section-title">${esc(_fpT('fp.strategy_title', {}, 'Strategy & Playstyle'))}</h3>
          <span class="fp-section-note">${esc(_fpT('fp.kit_threatens', { range: stats.rangeDisplay, peak: stats.sweetSpotLabel }, `Kit threatens Range ${stats.rangeDisplay} · Peak at ${stats.sweetSpotLabel}`))}</span>
        </div>
        <p class="fp-blurb">${esc(blurbTxt)}</p>
        <div class="fp-abilities-grid">
          <div class="fp-ability-card">
            <div class="fp-ability-head">
              <span class="fp-ability-label">${esc(_fpT('fp.innate_ability', {}, 'Innate Ability'))}</span>
              <span class="fp-ability-sub">${esc(_fpT('fp.normal_form', {}, 'Normal Form'))}</span>
            </div>
            <div class="fp-ability-text">${formatAbilityText(innateTxt)}</div>
          </div>
          <div class="fp-ability-card is-exceed">
            <div class="fp-ability-head">
              <span class="fp-ability-label">${esc(_fpT('fp.exceeded_ability', {}, 'Exceeded Ability'))}</span>
              <span class="fp-ability-sub">${esc(exceedCostDisplay)}</span>
            </div>
            <div class="fp-ability-text">${formatAbilityText(exceedTxt)}</div>
          </div>
          ${c.overdrive ? `
          <div class="fp-ability-card is-overdrive">
            <div class="fp-ability-head">
              <span class="fp-ability-label">${esc(_fpT('fp.overdrive_trigger', {}, 'Overdrive Trigger'))}</span>
              <span class="fp-ability-sub">${esc(_fpT('fp.start_exceeded_turn', {}, 'Start of Exceeded Turn'))}</span>
            </div>
            <div class="fp-ability-text">${formatAbilityText(overdriveTxt)}</div>
          </div>` : ''}
          ${fatCard ? `
          <div class="fp-ability-card is-fatality">
            <div class="fp-ability-head">
              <span class="fp-ability-label">${esc(_fpT('card.type_fatality', {}, 'Fatality'))}</span>
              <span class="fp-ability-sub">${esc(fatSub)}</span>
            </div>
            <div class="fp-ability-text">${formatAbilityText(fatBody)}</div>
          </div>` : ''}
        </div>
      </section>

      <section class="fp-section">
        <div class="fp-section-head">
          <h3 class="fp-section-title">${esc(_fpT('fp.full_stats', {}, 'Full Fighter Stats'))}</h3>
          <span class="fp-section-note">${esc(_fpT('fp.computed_from', { count: stats.kit.length }, `Computed from ${stats.kit.length} unique kit cards`))}</span>
        </div>
        <div class="fp-complexity-banner level-${diff.level}">
          <div class="fp-ratings-split">
            <div class="fp-rating-pane level-${cplx.level}" data-stat="complexity" data-rating-axis="complexity">
              <div class="fp-complexity-banner-head">
                <span class="fp-complexity-title">${esc(_fpT('fp.mechanical_complexity', {}, 'Mechanical Complexity'))}</span>
                ${cplx.rank ? `<span class="fp-complexity-rank">${esc(_fpT('fp.rank_of', { rank: cplx.rank, total: Object.keys(FIGHTER_COMPLEXITY).length }, `Rank #${cplx.rank} / ${Object.keys(FIGHTER_COMPLEXITY).length}`))}</span>` : ''}
              </div>
              <div class="fp-rating-hero">
                <div class="fp-rating-score-group">
                  <span class="fp-rating-score">${cplx.scoreFormatted}<span class="fp-core-unit">/5</span></span>
                  <span class="fp-cplx-stars" aria-label="${esc(_fpT('fp.stars_aria', { score: cplx.scoreFormatted }, `${cplx.scoreFormatted} out of 5 stars`))}">${esc(cplx.stars)}</span>
                </div>
                <span class="fp-rating-load-pill">${esc(_fpT('fp.rules_load', { tier: _fpTier(cplx.tier) }, `${cplx.tier} Rules Load`))}</span>
              </div>
              <div class="fp-rating-meter-row">
                ${complexitySegmentsHTML(cplx.score, cplx.level)}
              </div>
              <div class="fp-complexity-hook">${esc(_fpCharField(c.key, 'complexityHook', cplx.hook))}</div>
            </div>

            <div class="fp-rating-pane level-${diff.level}" data-stat="difficulty" data-rating-axis="difficulty">
              <div class="fp-complexity-banner-head">
                <span class="fp-complexity-title">${esc(_fpT('fp.play_difficulty', {}, 'Play Difficulty'))}</span>
                ${diff.rank ? `<span class="fp-complexity-rank">${esc(_fpT('fp.rank_of', { rank: diff.rank, total: Object.keys(FIGHTER_DIFFICULTY).length }, `Rank #${diff.rank} / ${Object.keys(FIGHTER_DIFFICULTY).length}`))}</span>` : ''}
              </div>
              <div class="fp-rating-hero">
                <div class="fp-rating-score-group">
                  <span class="fp-rating-score">${diff.scoreFormatted}<span class="fp-core-unit">/5</span></span>
                  <span class="fp-cplx-stars" aria-label="${esc(_fpT('fp.stars_aria', { score: diff.scoreFormatted }, `${diff.scoreFormatted} out of 5 stars`))}">${esc(diff.stars)}</span>
                </div>
                <span class="fp-rating-load-pill">${esc(_fpT('fp.pilot_load', { tier: _fpTier(diff.tier) }, `${diff.tier} Pilot Load`))}</span>
              </div>
              <div class="fp-rating-meter-row">
                ${complexitySegmentsHTML(diff.score, diff.level)}
              </div>
              <div class="fp-complexity-hook">${esc(_fpCharField(c.key, 'difficultyHook', diff.hook))}</div>
            </div>
          </div>
          <div class="fp-divergence-bar delta-${esc(diff.deltaType)}">
            <span class="fp-divergence-badge">Δ ${esc(diff.deltaFormatted)} <span class="fp-divergence-axis">${esc(_fpT('fp.diff_minus_cplx', {}, '(Difficulty − Complexity)'))}</span></span>
            <span class="fp-divergence-text">${esc(_fpT(`fp.divergence.${diff.deltaType}`, {}, diff.divergenceLabel))}</span>
          </div>
        </div>
        ${certStripHTML(c.key)}

        <div class="fp-core-stats">
          <div class="fp-core-cell">
            <span class="fp-core-k">${esc(_fpT('fp.life', {}, 'Life'))}</span>
            <span class="fp-core-v">${stats.life}</span>
            <span class="fp-core-sub">${esc(_fpT('fp.starting_hp', {}, 'Starting HP'))}</span>
          </div>
          <div class="fp-core-cell">
            <span class="fp-core-k">${esc(_fpT('fp.exceed_cost', {}, 'Exceed Cost'))}</span>
            <span class="fp-core-v">${esc(exceedCostDisplay)}</span>
            <span class="fp-core-sub">${esc(c.canExceedAction === false ? (c.exceedIsPenalty ? _fpT('fp.exceed_forced_reshuffle', {}, 'Forced on reshuffle') : _fpT('action.exceed_ability', {}, 'Via ability / card effect')) : _fpT('fp.to_flip_exceed', {}, 'To flip Exceed'))}</span>
          </div>
          <div class="fp-core-cell">
            <span class="fp-core-k">${esc(_fpT('fp.hand_limit', {}, 'Hand Limit'))}</span>
            <span class="fp-core-v">${stats.maxHand}</span>
            <span class="fp-core-sub">${esc(_fpT('fp.start_hand_sub', { count: c.startHand || 5 }, `Start with ${c.startHand || 5}`))}</span>
          </div>
          <div class="fp-core-cell">
            <span class="fp-core-k">${esc(_fpT('fp.deck_size', {}, 'Deck Size'))}</span>
            <span class="fp-core-v">${stats.totalCards}</span>
            <span class="fp-core-sub">${esc(deckSub)}</span>
          </div>
        </div>

        <div class="fp-kit-stats">
          <div class="fp-stat-box stat-rng">
            <div class="fp-stat-head">${statIconSVG('rng')}<span>${esc(_fpT('stat.label.rng', {}, 'RNG'))}</span></div>
            <div class="fp-stat-val">${esc(stats.rangeDisplay)}</div>
            <div class="fp-stat-sub">${esc(_fpT('fp.best_range', { peak: stats.sweetSpotLabel }, `Best ${stats.sweetSpotLabel}`))}</div>
          </div>
          <div class="fp-stat-box stat-pow">
            <div class="fp-stat-head">${statIconSVG('pow')}<span>${esc(_fpT('stat.label.pow', {}, 'POW'))}</span></div>
            <div class="fp-stat-val">${stats.powMax} <span class="fp-stat-unit">${esc(_fpT('fp.max', {}, 'max'))}</span></div>
            <div class="fp-stat-sub">${esc(_fpT('fp.avg', { val: stats.powAvg }, `Avg ${stats.powAvg}`))}</div>
          </div>
          <div class="fp-stat-box stat-spd">
            <div class="fp-stat-head">${statIconSVG('spd')}<span>${esc(_fpT('stat.label.spd', {}, 'SPD'))}</span></div>
            <div class="fp-stat-val">${stats.spdMax} <span class="fp-stat-unit">${esc(_fpT('fp.max', {}, 'max'))}</span></div>
            <div class="fp-stat-sub">${esc(_fpT('fp.avg', { val: stats.spdAvg }, `Avg ${stats.spdAvg}`))}</div>
          </div>
          <div class="fp-stat-box stat-arm">
            <div class="fp-stat-head">${statIconSVG('arm')}<span>${esc(_fpT('stat.label.arm', {}, 'ARM'))}</span></div>
            <div class="fp-stat-val">${stats.armMax} <span class="fp-stat-unit">${esc(_fpT('fp.max', {}, 'max'))}</span></div>
            <div class="fp-stat-sub">${esc(_fpT('fp.n_of_total_cards', { n: stats.armCards, total: stats.kit.length }, `${stats.armCards}/${stats.kit.length} cards`))}</div>
          </div>
          <div class="fp-stat-box stat-grd">
            <div class="fp-stat-head">${statIconSVG('grd')}<span>${esc(_fpT('stat.label.grd', {}, 'GRD'))}</span></div>
            <div class="fp-stat-val">${stats.grdMax} <span class="fp-stat-unit">${esc(_fpT('fp.max', {}, 'max'))}</span></div>
            <div class="fp-stat-sub">${esc(_fpT('fp.n_of_total_cards', { n: stats.grdCards, total: stats.kit.length }, `${stats.grdCards}/${stats.kit.length} cards`))}</div>
          </div>
        </div>

        <div class="fp-range-chart">
          <div class="fp-range-chart-head">
            <span class="fp-range-chart-title">${esc(_fpT('fp.range_coverage_title', {}, 'Special & Ultra Range Coverage'))}</span>
            <span class="fp-range-chart-sub">${esc(_fpT('fp.range_coverage_sub', {}, 'Unique attacks reaching each space'))}</span>
          </div>
          <div class="fp-range-cols" style="grid-template-columns:repeat(${stats.rangeCoverage.length},minmax(0,1fr));">
            ${rangeBars}
          </div>
        </div>

        ${stats.traits.length ? `<div class="fp-traits-line">${stats.traits.map(t => `<span>${esc(t)}</span>`).join('<span class="fp-dot" aria-hidden="true">·</span>')}</div>` : ''}
      </section>

      <section class="fp-section">
        <div class="fp-section-head">
          <h3 class="fp-section-title">${esc(_fpT('fp.signature_cards', {}, 'Signature Cards'))}</h3>
          <button type="button" class="fp-inline-link-btn" onclick="FighterPreview.setTab('deck')">${esc(_fpT('fp.review_full_deck', { count: stats.totalCards }, `Review Full Deck (${stats.totalCards}) →`))}</button>
        </div>
        <div class="fp-sig-list">${signatureRows}</div>
      </section>
    `;
  }

  function deckTabHTML(stats) {
    const filter = state.deckFilter || 'all';
    const entries = getFilteredDeckEntries(stats.char.key, filter);
    const filters = [
      { key: 'all', label: _fpT('fp.filter_all', { count: stats.totalCards }, `All (${stats.totalCards})`) },
      { key: 'special', label: _fpT('fp.filter_special', { count: stats.specialsCopies }, `Specials (${stats.specialsCopies})`) },
      { key: 'ultra', label: _fpT('fp.filter_ultra', { count: stats.ultrasCopies }, `Ultras (${stats.ultrasCopies})`) },
      ...(stats.astralsCopies > 0 ? [{ key: 'astral', label: _fpT('fp.filter_astral', { count: stats.astralsCopies }, `Astral Heat (${stats.astralsCopies})`) }] : []),
      ...(stats.fatalitiesCopies > 0 ? [{ key: 'fatality', label: _fpT('fp.filter_fatality', { count: stats.fatalitiesCopies }, `Fatality (${stats.fatalitiesCopies})`) }] : []),
      { key: 'normal', label: _fpT('fp.filter_normal', { count: stats.normalsCopies }, `Normals (${stats.normalsCopies})`) },
    ];

    const filterButtons = filters.map(f => `
      <button type="button" class="fp-filter-btn${filter === f.key ? ' active' : ''}" data-filter="${esc(f.key)}" aria-pressed="${filter === f.key ? 'true' : 'false'}" onclick="FighterPreview.setDeckFilter('${f.key}')">${esc(f.label)}</button>
    `).join('');

    const cardsHTML = entries.map(({ card, category }) => {
      const typeLabel = category === 'fatality'
        ? _fpT('card.type_fatality', {}, 'Fatality')
        : (category === 'astral'
          ? _fpT('card.type_astral', {}, 'Astral Heat')
          : (category === 'ultra'
            ? _fpT('card.type_ultra', {}, 'Ultra')
            : (category === 'special'
              ? _fpT('card.type_special', {}, 'Special')
              : (category === 'unique' ? _fpT('card.type_unique', {}, 'Unique') : _fpT('card.type_normal', {}, 'Normal')))));
      const boostSummary = card.boost
        ? _fpCardBoostText(card, typeof boostEffectSummary === 'function' ? boostEffectSummary(card, { full: true }) : (card.boostText || ''))
        : _fpT('card.no_boost', {}, 'No Boost');
      const boostCost = (card.boost && card.boost.force) ? `[${card.boost.force}${_fpT('badge.force_short', {}, 'F')}] ` : '';
      const boostFlags = [
        card.boost && card.boost.continuous ? _fpT('keyword.continuous', {}, 'Continuous') : '',
        card.boost && card.boost.cancelable ? _fpT('keyword.cancelable', {}, 'Cancelable') : '',
      ].filter(Boolean).join(' · ');
      const cardAttackTxt = _fpCardText(card, card.text || '') || _fpT('card.standard_strike', {}, 'Standard strike.');
      const cardCritTxt = _fpCardCritText(card, card.criticalText || '');
      return `<button type="button" class="fp-deck-card type-${esc(category)}" onclick="FighterPreview.inspectCard('${esc(card.key)}', '${esc(filter)}')">
        <div class="fp-deck-card-head">
          <div class="fp-deck-card-title-wrap">
            <span class="fp-deck-card-name">${esc(_fpCardName(card, card.name))}</span>
            <span class="fp-deck-card-meta">${esc(typeLabel)} · ${esc(category === 'astral' ? `×${cardCopies(card)}` : cardCopyLabel(card))}${(card.type === 'ultra' || card.isFatality || card.type === 'fatality') && card.gaugeCost != null ? ` · ${esc(_fpT('badge.gauge_cost', { count: card.gaugeCost }, `${card.gaugeCost} Gauge`))}` : ''}${card.forceCost ? ` · ${esc(_fpT('badge.force_cost', { count: card.forceCost }, `${card.forceCost} Force`))}` : ''}</span>
          </div>
          <span class="fp-deck-inspect-cue">${esc(_fpT('fp.full_card', {}, 'Full card ›'))}</span>
        </div>
        <div class="fp-deck-card-stats">${statLine(card)}</div>
        <div class="fp-deck-card-text">${boldCardKeywords(esc(cardAttackTxt))}</div>
        ${cardCritTxt ? `<div class="fp-deck-card-crit">${boldCardKeywords(esc(cardCritTxt))}</div>` : ''}
        <div class="fp-deck-card-boost">
          <span class="fp-deck-boost-head">${esc(_fpT('card.boost_headline', {}, 'Boost'))}${boostFlags ? ` (${esc(boostFlags)})` : ''}</span>
          <span class="fp-deck-boost-body">${esc(boostCost + boostSummary)}</span>
        </div>
      </button>`;
    }).join('');

    return `
      <section class="fp-section fp-deck-section">
        <div class="fp-deck-toolbar">
          <div class="fp-filter-group" role="group" aria-label="${esc(_fpT('fp.filter_aria', {}, 'Filter deck cards'))}">${filterButtons}</div>
          <span class="fp-deck-hint">${esc(_fpT('fp.deck_hint', {}, 'Click any card for full Strike & Boost text'))}</span>
        </div>
        <div class="fp-deck-grid">${cardsHTML}</div>
      </section>
    `;
  }

  function cardDetailLightboxHTML() {
    if (!state.inspectedCardKey || !state.charKey) return '';
    const filter = state.inspectedDeckFilter || 'all';
    const entries = getFilteredDeckEntries(state.charKey, filter);
    const idx = entries.findIndex(e => e.card.key === state.inspectedCardKey);
    if (idx === -1) return '';
    const entry = entries[idx];
    const c = entry.card;
    const typeKey = c.isFatality || c.type === 'fatality'
      ? 'fatality'
      : (c.isAstral ? 'astral' : (c.type || entry.category || 'normal'));
    const typeLabel = _fpT(`card.type_${typeKey}`, {}, typeKey === 'astral' ? 'Astral Heat' : typeKey).toUpperCase();
    const charName = CHARACTERS[state.charKey] ? CHARACTERS[state.charKey].name : '';
    const hasPrev = entries.length > 1;
    const hasNext = entries.length > 1;
    const dispName = _fpCardName(c, c.name);
    const dispText = _fpCardText(c, c.text || '') || _fpT('card.standard_strike_full', {}, 'Standard strike (no additional effect text).');
    const dispCrit = _fpCardCritText(c, c.criticalText || '');
    const dispBoost = _fpCardBoostText(c, c.boostText || '') || _fpT('card.no_boost_effect', {}, 'No Boost effect.');

    return `<div class="fp-card-detail-backdrop" onclick="if(event.target===this) FighterPreview.closeCardDetail()">
      <div class="full-card-modal ${esc(typeKey)}" role="dialog" aria-modal="true" aria-label="${esc(_fpT('fp.full_card_aria', { name: dispName }, `${dispName} full card details`))}">
        <div class="full-card-top-bar">
          <div class="full-card-type-group">
            <span class="full-card-type-pill ${esc(typeKey)}">${esc(typeLabel)}</span>
            <span class="full-card-source">${esc(charName)} · ${esc(cardCopyLabel(c))}</span>
          </div>
          <button type="button" class="full-card-close-x" onclick="FighterPreview.closeCardDetail()" aria-label="${esc(_fpT('fp.close_card_detail', {}, 'Close card detail'))}">✕</button>
        </div>

        <div class="full-card-strike-half">
          <div class="full-card-title-row">
            <h2 class="full-card-name">${esc(dispName)}</h2>
            ${gaugeCostBadge(c)}${typeof attackForceCostBadge === 'function' ? attackForceCostBadge(c) : ''}
          </div>
          <div class="full-card-stats-grid">${statLine(c, { showFullLabel: true, extraClass: 'stat-pill-lg' })}</div>
          <div class="full-card-strike-body">
            ${boldCardKeywords(esc(dispText))}
          </div>
          ${dispCrit ? `<div class="full-card-crit-box">${boldCardKeywords(esc(dispCrit))}</div>` : ''}
        </div>

        <div class="full-card-split" aria-hidden="true">
          <span class="full-card-split-line"></span>
          <span class="full-card-split-tag">${esc(_fpT('fp.boost_half', {}, 'BOOST HALF'))}</span>
          <span class="full-card-split-line"></span>
        </div>

        <div class="full-card-boost-half">
          ${boostHeadline(c)}
          <div class="full-card-boost-body">
            ${forceCostBadge(c)}${boldCardKeywords(esc(dispBoost))}
          </div>
        </div>

        <div class="full-card-footer">
          <div class="full-card-actions">
            <button type="button" class="full-card-action-btn close-btn" onclick="FighterPreview.stepCardDetail(-1)" ${hasPrev ? '' : 'disabled'}>${esc(_fpT('fp.prev_card', {}, '← Prev'))}</button>
            <span class="fp-card-counter">${idx + 1} / ${entries.length}</span>
            <button type="button" class="full-card-action-btn close-btn" onclick="FighterPreview.stepCardDetail(1)" ${hasNext ? '' : 'disabled'}>${esc(_fpT('fp.next_card', {}, 'Next →'))}</button>
            <button type="button" class="full-card-action-btn strike-btn" onclick="FighterPreview.closeCardDetail()">${esc(_fpT('fp.back_to_fighter', {}, 'Back to Fighter'))}</button>
          </div>
          <div class="full-card-hint">${_fpT('fp.card_nav_hint', {}, 'Use <b>←</b> / <b>→</b> to browse deck · <b>Esc</b> to return')}</div>
        </div>
      </div>
    </div>`;
  }

  function resolveFullPortraitSrc(charKey, popout) {
    const fullSrc = typeof fighterPhotoSrc === 'function'
      ? fighterPhotoSrc(charKey, { forceFull: true })
      : (typeof FIGHTER_PHOTOS !== 'undefined' ? FIGHTER_PHOTOS[charKey] : null);
    if (fullSrc) return fullSrc;
    if (popout && popout.baseSrc) return popout.baseSrc;
    return null;
  }

  function portraitZoomLightboxHTML(stats, popout) {
    if (!state.portraitZoomOpen || !state.charKey || !stats) return '';
    const c = stats.char;
    const src = resolveFullPortraitSrc(c.key, popout);
    const scaled = !!state.portraitZoomScaled;
    const scaleLabel = scaled
      ? _fpT('fp.zoom_out', {}, 'Fit 1×')
      : _fpT('fp.zoom_in', {}, 'Zoom 1.45×');
    const closeAria = _fpT('fp.zoom_close_aria', {}, 'Close portrait zoom');
    const zoomHint = _fpT('fp.zoom_hint', {}, 'Tap portrait to toggle zoom · Esc to return');
    const artMarkup = src
      ? `<img class="fp-portrait-zoom-img" src="${src}" alt="${esc(c.name)} full portrait" referrerpolicy="no-referrer" decoding="async" onclick="event.stopPropagation(); FighterPreview.togglePortraitZoomScale()"/>`
      : `<div class="fp-portrait-fallback">${typeof fighterSilhouette === 'function' ? fighterSilhouette(c.key) : ''}</div>`;

    return `
      <div class="fp-portrait-zoom-backdrop" role="dialog" aria-modal="true" aria-label="${esc(_fpT('fp.zoom_portrait_aria', { name: c.name }, `Zoom ${c.name} portrait`))}" onclick="if(event.target===this) FighterPreview.closePortraitZoom()">
        <div class="fp-portrait-zoom-topbar">
          <div class="fp-portrait-zoom-title-wrap">
            <span class="fp-portrait-zoom-name">${esc(c.name)}</span>
            <span class="fp-portrait-zoom-meta">${esc(stats.season)}</span>
          </div>
          <div class="fp-portrait-zoom-actions">
            <button type="button" class="fp-portrait-zoom-ctrl" onclick="FighterPreview.prevFighter()" aria-label="${esc(_fpT('fp.prev_card', {}, '← Prev'))}">${esc(_fpT('fp.prev_card', {}, '← Prev'))}</button>
            <button type="button" class="fp-portrait-zoom-ctrl" onclick="FighterPreview.nextFighter()" aria-label="${esc(_fpT('fp.next_card', {}, 'Next →'))}">${esc(_fpT('fp.next_card', {}, 'Next →'))}</button>
            <button type="button" class="fp-portrait-zoom-ctrl${scaled ? ' active' : ''}" aria-pressed="${scaled ? 'true' : 'false'}" onclick="FighterPreview.togglePortraitZoomScale()">${esc(scaleLabel)}</button>
            <button type="button" class="fp-portrait-zoom-close" onclick="FighterPreview.closePortraitZoom()" aria-label="${esc(closeAria)}">✕</button>
          </div>
        </div>
        <div class="fp-portrait-zoom-stage${scaled ? ' is-scaled' : ''}" onclick="if(event.target===this) FighterPreview.closePortraitZoom()">
          ${artMarkup}
        </div>
        <div class="fp-portrait-zoom-hint">${esc(zoomHint)}</div>
      </div>
    `;
  }

  function getOrderedRosterKeys() {
    if (typeof CHARACTERS === 'undefined' || !CHARACTERS) return [];
    const allKeys = Object.keys(CHARACTERS);
    const rec = (typeof RECOMMENDED_BEGINNER_KEYS !== 'undefined' && Array.isArray(RECOMMENDED_BEGINNER_KEYS))
      ? RECOMMENDED_BEGINNER_KEYS.filter(k => CHARACTERS[k])
      : [];
    const recSet = new Set(rec);
    const rest = allKeys
      .filter(k => !recSet.has(k))
      .sort((a, b) => (CHARACTERS[a].name || a).localeCompare(CHARACTERS[b].name || b));
    return [...rec, ...rest];
  }

  function renderPreview() {
    if (typeof document === 'undefined') return;
    const overlay = document.getElementById('fighterPreviewOverlay');
    if (!overlay) return;

    if (!state.isOpen || !state.charKey || !CHARACTERS[state.charKey]) {
      overlay.style.display = 'none';
      if (overlay.setAttribute) overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = '';
      return;
    }

    const stats = computeFighterStats(state.charKey);
    const c = stats.char;
    const cplx = stats.complexity;
    const diff = stats.difficulty;
    const isAi = state.role === 'ai';
    const isRecommended = typeof RECOMMENDED_BEGINNER_KEYS !== 'undefined' && RECOMMENDED_BEGINNER_KEYS.includes(c.key);
    const matchupText = isAi && typeof pendingChar !== 'undefined' && pendingChar && CHARACTERS[pendingChar]
      ? _fpT('fp.opponent_vs', { name: CHARACTERS[pendingChar].name }, `Opponent vs. ${CHARACTERS[pendingChar].name}`)
      : (isAi ? _fpT('fp.cpu_opponent', {}, 'CPU Opponent') : _fpT('fp.your_fighter', {}, 'Your Fighter'));
    const kickerParts = [
      matchupText,
      stats.season,
      _fpT(`fp.mechanic.${stats.seasonKey}`, {}, stats.seasonMechanic),
    ];
    if (isRecommended) kickerParts.push(_fpT('roster.recommended', {}, 'Recommended'));

    const rosterOrder = getOrderedRosterKeys();
    const rosterIdx = Math.max(0, rosterOrder.indexOf(c.key));
    const prevKey = rosterOrder.length > 0
      ? rosterOrder[(rosterIdx - 1 + rosterOrder.length) % rosterOrder.length]
      : c.key;
    const nextKey = rosterOrder.length > 0
      ? rosterOrder[(rosterIdx + 1) % rosterOrder.length]
      : c.key;
    const prevFighterName = (CHARACTERS[prevKey] && CHARACTERS[prevKey].name) || prevKey;
    const nextFighterName = (CHARACTERS[nextKey] && CHARACTERS[nextKey].name) || nextKey;

    const confirmLabel = isAi
      ? _fpT('fp.select_opponent', { name: c.name }, `Select ${c.name} as Opponent →`)
      : _fpT('fp.select_fighter', { name: c.name }, `Select ${c.name} →`);
    const backLabel = isAi ? _fpT('fp.back_opponents', {}, '← Back to Opponents') : _fpT('fp.back_roster', {}, '← Back to Roster');
    const switchBtnLabel = state.activeTab === 'profile'
      ? _fpT('fp.review_deck', { count: stats.totalCards }, `Review Deck (${stats.totalCards})`)
      : _fpT('fp.back_profile', {}, '← Profile & Stats');
    const switchTarget = state.activeTab === 'profile' ? 'deck' : 'profile';

    const popout = resolvePopoutData(c.key);
    const popoutCls = popout ? ' has-popout' : '';

    overlay.innerHTML = `
      <div class="fp-modal role-${isAi ? 'ai' : 'human'} season-${stats.seasonKey} cplx-level-${cplx.level}${popoutCls}" role="dialog" aria-modal="true" aria-label="${esc(_fpT('fp.modal_aria', { name: c.name }, `${c.name} fighter card`))}">
        <div class="fp-top-energy-beam" aria-hidden="true"></div>
        <div class="fp-portrait-col${popoutCls}">
          ${portraitStageHTML(stats, popout)}
        </div>

        <div class="fp-dossier-col">
          <header class="fp-header">
            <div class="fp-header-watermark" aria-hidden="true">${esc(c.name)}</div>
            <div class="fp-header-main">
              <div class="fp-kicker">${kickerParts.map(p => `<span>${esc(p)}</span>`).join('<span class="fp-dot" aria-hidden="true">·</span>')}</div>
              <h2 class="fp-name">${esc(c.name)}</h2>
            </div>
            <div class="fp-header-actions">
              <div class="fp-fighter-stepper" role="group" aria-label="${esc(_fpT('fp.browse_fighters', {}, 'Browse fighters'))}">
                <button type="button" class="fp-step-fighter-btn fp-prev-fighter-btn" data-action="prev-fighter" onclick="FighterPreview.prevFighter()" aria-label="${esc(_fpT('fp.prev_fighter_aria', { name: prevFighterName }, `Previous Fighter: ${prevFighterName}`))}" title="${esc(_fpT('fp.prev_fighter_title', { name: prevFighterName }, `Previous Fighter: ${prevFighterName} (←)`))}"><span class="fp-step-full">${esc(_fpT('fp.prev_fighter', {}, '← Previous Fighter'))}</span><span class="fp-step-short" aria-hidden="true">${esc(_fpT('fp.prev_card', {}, '← Prev'))}</span></button>
                <span class="fp-roster-counter" aria-label="${esc(_fpT('fp.roster_counter_aria', { current: rosterIdx + 1, total: rosterOrder.length }, `Fighter ${rosterIdx + 1} of ${rosterOrder.length}`))}">${rosterIdx + 1} / ${rosterOrder.length}</span>
                <button type="button" class="fp-step-fighter-btn fp-next-fighter-btn" data-action="next-fighter" onclick="FighterPreview.nextFighter()" aria-label="${esc(_fpT('fp.next_fighter_aria', { name: nextFighterName }, `Next Fighter: ${nextFighterName}`))}" title="${esc(_fpT('fp.next_fighter_title', { name: nextFighterName }, `Next Fighter: ${nextFighterName} (→)`))}"><span class="fp-step-full">${esc(_fpT('fp.next_fighter', {}, 'Next Fighter →'))}</span><span class="fp-step-short" aria-hidden="true">${esc(_fpT('fp.next_card', {}, 'Next →'))}</span></button>
              </div>
              <button type="button" class="fp-close-btn" onclick="FighterPreview.close()" aria-label="${esc(_fpT('fp.close_modal', {}, 'Close fighter card'))}">✕</button>
            </div>
          </header>

          <div class="fp-tabs" role="tablist" aria-label="${esc(_fpT('fp.tabs_aria', {}, 'Fighter card sections'))}">
            <button type="button" class="fp-tab-btn${state.activeTab === 'profile' ? ' active' : ''}" role="tab" aria-selected="${state.activeTab === 'profile' ? 'true' : 'false'}" onclick="FighterPreview.setTab('profile')">${esc(_fpT('fp.tab_profile', {}, 'Profile & Stats'))}</button>
            <button type="button" class="fp-tab-btn${state.activeTab === 'deck' ? ' active' : ''}" role="tab" aria-selected="${state.activeTab === 'deck' ? 'true' : 'false'}" onclick="FighterPreview.setTab('deck')">${esc(_fpT('fp.tab_deck', { count: stats.totalCards }, `Deck Review (${stats.totalCards})`))}</button>
          </div>

          <div class="fp-body" id="fpBodyScroll">
            ${state.activeTab === 'deck' ? deckTabHTML(stats) : profileTabHTML(stats)}
          </div>

          <footer class="fp-footer">
            <div class="fp-footer-left">
              <button type="button" class="fp-btn fp-btn-back" onclick="FighterPreview.close()">${backLabel}</button>
            </div>
            <div class="fp-footer-right">
              <button type="button" class="fp-btn fp-btn-deck" onclick="FighterPreview.setTab('${switchTarget}')">${esc(switchBtnLabel)}</button>
              <button type="button" class="fp-btn fp-btn-confirm" onclick="FighterPreview.confirm()">${esc(confirmLabel)}</button>
            </div>
          </footer>
        </div>
      </div>
      ${cardDetailLightboxHTML()}
      ${portraitZoomLightboxHTML(stats, popout)}
    `;

    overlay.style.display = 'flex';
    if (overlay.setAttribute) overlay.setAttribute('aria-hidden', 'false');
    if (typeof setTimeout === 'function' && rosterOrder.length > 1) {
      const openKey = c.key;
      setTimeout(() => {
        if (!state.isOpen || state.charKey !== openKey) return;
        preload(nextKey);
        preload(prevKey);
      }, 120);
    }
  }

  function open(charKey, role = 'human') {
    if (!CHARACTERS[charKey]) return false;
    state.isOpen = true;
    state.charKey = charKey;
    state.role = role === 'ai' ? 'ai' : 'human';
    state.activeTab = 'profile';
    state.deckFilter = 'all';
    state.inspectedCardKey = null;
    state.inspectedDeckFilter = null;
    state.portraitZoomOpen = false;
    state.portraitZoomScaled = false;
    renderPreview();
    scheduleStandeeWarmup(charKey);
    return true;
  }

  function stepFighter(delta) {
    if (!state.isOpen || !state.charKey) return false;
    const order = getOrderedRosterKeys();
    if (order.length < 2) return false;
    const cur = order.indexOf(state.charKey);
    const idx = cur === -1 ? 0 : cur;
    const nextKey = order[(idx + delta + order.length) % order.length];
    if (!nextKey || !CHARACTERS[nextKey]) return false;
    state.charKey = nextKey;
    state.inspectedCardKey = null;
    state.inspectedDeckFilter = null;
    state.portraitZoomScaled = false;
    renderPreview();
    scheduleStandeeWarmup(nextKey);
    if (typeof document !== 'undefined') {
      const body = document.getElementById('fpBodyScroll');
      if (body) body.scrollTop = 0;
    }
    return true;
  }

  function prevFighter() {
    return stepFighter(-1);
  }

  function nextFighter() {
    return stepFighter(1);
  }

  function close() {
    state.isOpen = false;
    state.inspectedCardKey = null;
    state.inspectedDeckFilter = null;
    state.portraitZoomOpen = false;
    state.portraitZoomScaled = false;
    renderPreview();
  }

  function setTab(tab) {
    state.activeTab = tab === 'deck' ? 'deck' : 'profile';
    state.inspectedCardKey = null;
    renderPreview();
    if (typeof document !== 'undefined') {
      const body = document.getElementById('fpBodyScroll');
      if (body) body.scrollTop = 0;
    }
  }

  function setDeckFilter(filter) {
    const valid = ['all', 'special', 'ultra', 'astral', 'fatality', 'normal'];
    state.deckFilter = valid.includes(filter) ? filter : 'all';
    state.inspectedCardKey = null;
    renderPreview();
  }

  function inspectCard(cardKey, filter) {
    if (!state.charKey || !cardKey) return;
    state.inspectedCardKey = cardKey;
    state.inspectedDeckFilter = filter || state.deckFilter || 'all';
    renderPreview();
  }

  function closeCardDetail() {
    if (!state.inspectedCardKey) return false;
    state.inspectedCardKey = null;
    renderPreview();
    return true;
  }

  function stepCardDetail(delta) {
    if (!state.inspectedCardKey || !state.charKey) return;
    const filter = state.inspectedDeckFilter || 'all';
    const entries = getFilteredDeckEntries(state.charKey, filter);
    if (entries.length < 2) return;
    const cur = entries.findIndex(e => e.card.key === state.inspectedCardKey);
    if (cur === -1) return;
    const next = (cur + delta + entries.length) % entries.length;
    state.inspectedCardKey = entries[next].card.key;
    renderPreview();
  }

  function confirm() {
    const key = state.charKey;
    const role = state.role;
    if (!key || !CHARACTERS[key]) return;
    close();
    if (role === 'ai') {
      if (typeof commitAiCharacterSelection === 'function') commitAiCharacterSelection(key);
    } else {
      if (typeof commitCharacterSelection === 'function') commitCharacterSelection(key);
    }
  }

  function openPortraitZoom() {
    if (!state.isOpen || !state.charKey) return false;
    state.portraitZoomOpen = true;
    state.portraitZoomScaled = false;
    renderPreview();
    return true;
  }

  function closePortraitZoom() {
    if (!state.portraitZoomOpen) return false;
    state.portraitZoomOpen = false;
    state.portraitZoomScaled = false;
    renderPreview();
    return true;
  }

  function togglePortraitZoomScale() {
    if (!state.portraitZoomOpen) return false;
    state.portraitZoomScaled = !state.portraitZoomScaled;
    renderPreview();
    return state.portraitZoomScaled;
  }

  function isOpen() { return !!state.isOpen; }
  function isCardDetailOpen() { return !!(state.isOpen && state.inspectedCardKey); }
  function isPortraitZoomOpen() { return !!(state.isOpen && state.portraitZoomOpen); }
  function rerenderIfOpen() { if (state.isOpen) renderPreview(); }
  function getState() { return { ...state }; }

  return {
    open,
    preload,
    close,
    confirm,
    stepFighter,
    prevFighter,
    nextFighter,
    getOrderedRosterKeys,
    setTab,
    setDeckFilter,
    inspectCard,
    closeCardDetail,
    stepCardDetail,
    openPortraitZoom,
    closePortraitZoom,
    togglePortraitZoomScale,
    isOpen,
    isCardDetailOpen,
    isPortraitZoomOpen,
    rerenderIfOpen,
    getState,
    computeFighterStats,
    getDeckEntries,
    FIGHTER_COMPLEXITY,
    FIGHTER_DIFFICULTY,
  };
})();

function openFighterPreview(charKey, role) {
  return FighterPreview.open(charKey, role);
}
function closeFighterPreview() {
  FighterPreview.close();
}
function confirmFighterPreview() {
  FighterPreview.confirm();
}
function isFighterPreviewOpen() {
  return FighterPreview.isOpen();
}
function nextFighterPreview() {
  return FighterPreview.nextFighter();
}
function prevFighterPreview() {
  return FighterPreview.prevFighter();
}
