# Guilty Gear Strive (Exceed Season 7) — Complete Strategy Guides, Boost-to-Strike Reference, and Game AI Learning Analysis

> **Reference Scope Note:** Community Exceed strategy & Boost-to-Strike reference compilation. For authoritative card stats/rules see `game/cards.js` and [cards-and-rules-external-audit.md](./cards-and-rules-external-audit.md); for active AI architecture (superseding legacy `game/ai.js` notes below) see [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md).

## 1. Source Scope, Access Disclosure, and Verification

- **Explicit Source Disclosure:** Direct requests to `https://boardgamegeek.com/thread/2124941/compiled-list-of-strategy-guides` and individual BGG character guide threads return HTTP `403` (Cloudflare challenge), and the BGG XML API2 returns `Unauthorized`. To obtain complete, authentic primary material without guessing, all **20 Guilty Gear Strive character strategy guides** from the community's **Excess Exceed** Google Docs series—indexed alongside Tirankin's BGG thread 2124941 on `https://www.playexceed.com/guides/main.html` and authored/co-authored by the exact same community experts (RegularGearface with D/Tirankin, Petersonian, Chykka, Rose, Banazama, ReggiesWarOnEverything, Bluellama1, Andarel, migohunter, Polterghost)—were fetched in full (~465 KB total) and cross-verified card-by-card against this repository's `game/cards.js`.
- **Single BGG-Only Gap:** The standalone BGG meta-thread *"Strategic Fundamentals of Cancel"* (BGG thread `3144092`) could not be fetched directly due to Cloudflare `403`. Its core principles are reconstructed in §3 directly from the repeated Cancel theory sections across all 20 character guides.
- **Cross-Verification with `game/cards.js`:**
  - `game/cards.js` stores Strike card names (`name`), internal keys (`key`), stats, `boostText`, `boost.continuous`, and `boost.cancelable`, **but does NOT store the printed Boost titles**. Every unfamiliar Boost title below is mapped directly to its parent Strike card and verified against `boostText`.
  - **All GGST Boosts cost `{0}` Force** (`boost.force === 0`).
  - **Duplicate Boost Names Across Characters (Watch Out!):**
    - ***Smell of the Game*** = Sol Badguy's **Wild Throw** AND I-No's **Sultry Performance**.
    - ***Gatling*** = I-No's **Guitar Stamping** AND May's **Overhead Kiss**.
    - ***Huge*** = Goldlewis's **Behemoth Typhoon Crush** AND Potemkin's **Hammer Fall**.
  - **Card Name Spelling Discrepancies (`game/cards.js` vs. Guides):**
    - Jack-O: `game/cards.js` uses **`Servant Shout`** (`servant_shout`); guides use **`Servant Shoot`** (Boost: *Dopros*).
    - Anji: `game/cards.js` uses **`Kachofuugetsu Kai`** (`kachofuugetsu_kai`); guides use **`Kachoufuugetsu Kai`** (Boost: *Matsuri -Rock Parade-*).
    - Faust's boosts carry dual/item names in guides (*Donut / Banana Peel*, *Trumpet / Fanfare*, *Bomb / Meteor*, *Hammer / 100 T Weight*, *Alone Infection / Destructive Goodwill*).

---

## 2. Master Boost Name → Strike Card Reference Tables

Legend: **Cont** = Continuous `[+]`, **Inst** = Instant, **[C]** = Cancelable (`spend [1] Gauge after resolving to take another action`), **G** = Ultra Gauge cost, **R/P/S/A/G** = Range / Power / Speed / Armor / Guard.

### 2.1 Guilty Gear Strive Shared Normals (`GG_NORMALS` in `game/cards.js`)

| Unfamiliar Boost Name | Parent Strike Card (`key`) | Attack Stats (R / P / S / A / G) | Boost Type | Boost Effect (All `{0}` Force) |
| :--- | :--- | :--- | :--- | :--- |
| **Parry** | **Block** (`gg_block`) | `—` / 0 / 0 / 2 / 3 | Inst | Name a card; opponent discards a copy or reveals a hand with none. |
| **Area Shift** | **Cross** (`gg_cross`) | `1-2` / 3 / 6 / 0 / 0 | Inst **[C]** | Push or Pull 2. If opponent was Pulled past you, add this card to Gauge. |
| **Ukemi** | **Dive** (`gg_dive`) | `1` / 5 / 4 / 0 / 0 | Inst **[C]** | Discard a Continuous Boost in play. |
| **Faultless Defense** | **Dust** (`gg_dust`) | `2-3` / 5 / 3 / 0 / 4 | Cont **[C]** | `+4 GRD`. At the start of your turn, add this card to Gauge. |
| **Scramble** | **Focus** (`gg_focus`) | `1-2` / 4 / 1 / 2 / 5 | Cont **[C]** | When you initiate a Strike, opponent must respond with a Wild Swing. |
| **Let's Rock** | **Grasp** (`gg_grasp`) | `1` / 3 / 7 / 0 / 0 | Cont | `Now: Draw 1`. `Hit: +1 POW`, add this card to Gauge. *(Not cancelable!)* |
| **Dash** | **Slash** (`gg_slash`) | `1` / 4 / 5 / 0 / 0 | Inst **[C]** | `Advance 3`. |
| **Badass** | **Sweep** (`gg_sweep`) | `1-3` / 6 / 2 / 0 / 6 | Cont **[C]** | Attack is treated as EX (`+1 POW / +1 SPD / +1 ARM / +1 GRD`). |

### 2.2 Master Character Special & Ultra Boost → Strike Index (All 20 Fighters, A–Z)

| Character (Ex Cost) | Unfamiliar Boost Name | Parent Strike Card (`type`) | Stats (R/P/S/A/G) | Boost Type | Boost Effect Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Anji Mito** (`3`) | *Zessen* | **Fuujin** (Spec) | 1-2 / 3/5/0/3 | Cont **[C]** | `+1 POW`. Now: Push or Pull 1. |
| | *Shin: Ichishiki* | **Kou** (Spec) | 1-2 / 4/3/0/4 | Cont | `+1 SPD`. Hit: Push 1 or 2. |
| | *Issokutobi* | **Nagiha** (Spec) | 1-2 / 3/4/1/3 | Inst | Close 1. You may draw 1 or Strike. |
| | *Suigetsu No Hakobi* | **Rin** (Spec) | 1-2 / 4/3/0/3 | Cont **[C]** | `+1 ARM, +1 GRD`. Now: Advance or Retreat 1. |
| | *Okizeme* | **Shitsu** (Spec) | 2-4 / 3/2/0/3 | Cont **[C]** | Now: Draw 2. After: Advantage. |
| | *Fuuga* | **Issei Ougi: Sai** (Ult G3) | 1-3 / 3/3/3/3 | Cont **[C]** | Now: Look at top card of opp's deck. Hit: Add to Gauge. |
| | *Matsuri -Rock Parade-* | **Kachofuugetsu Kai** (Ult G2) | 1-2 / 0/3/0/0 | Inst | Name a Normal. Strike; opp must set it or reveal hand without it. |
| **Axl Low** (`3`) | *Wise Remarks* | **Axl Bomber** (Spec) | 1-2 / 4/3/0/5 | Cont **[C]** | `+1 POW`. After: If opponent is stunned, draw 1. |
| | *Make Oneself* | **Rainwater** (Spec) | 2-4 / 4/4/0/3 | Cont **[C]** | `+1 SPD`. Now: Advance or Retreat 1. |
| | *A Slow Waker* | **Sickle Flash** (Spec) | 3-8 / 2/5/0/0 | Inst **[C]** | Retreat 2 or 3. |
| | *Dogs on the Run* | **Snail** (Spec) | 2-3 / 3/6/0/0 | Inst **[C]** | Advance 2 or 3. |
| | *The March of the Wicked King* | **Winter Mantis** (Spec) | 1-2 / 5/2/0/0 | Inst | Spend up to `{2}`; per `{1}` spent, Push 1 and draw 2. |
| | *Out of the Box* | **One Vision** (Ult G4) | 1-2 / 5/5/0/0 | Cont | Action: Discard this from play and take 3 non-cancelable actions. |
| | *Idealism* | **Sickle Storm** (Ult G2) | 1-2 / 5/4/3/3 | Inst | Look at top 3 of deck; Boost or Strike with 1 (no Cancel); discard rest. |
| **Baiken** (`3`) | *Glare* | **Hiiragi** (Spec) | 1-2 / 1/3/0/6 | Inst **[C]** | Retreat up to 2. Draw 1. |
| | *Deadeye* | **Kabari** (Spec) | 2-4 / 3/5/0/0 | Cont **[C]** | `+1 SPD`. Now: You may add a card from hand to Gauge. |
| | *Swagger* | **Karatakewari** (Spec) | 1 / 5/4/0/0 | Inst **[C]** | Close up to 2. Draw 1. |
| | *Hidden Weapon* | **Tatami Gaeshi** (Spec) | 1-3 / 4/4/1/4 | Cont | `+1 POW`. Now: If `≤3` cards in hand, draw 1 and take another action. |
| | *Any Means Necessary* | **Youzansen** (Spec) | 1-2 / 5/4/0/0 | Cont | `+3 POW`. Now: Draw 1. Take 3 non-lethal damage. |
| | *Mirror of the World* | **Tsurane Sanzu-watashi** (Ult G3) | 1 / 5/5/0/0 | Cont | Stun Immunity. Before: `+1 POW` per damage taken this Strike. |
| | *Momentary Life* | **Kenjyu** (Ult G2) | 2-5 / 3/6/0/0 | Cont **[C]** | `+2 ARM`. Now: You may add a card from hand to Gauge. |
| **Chipp Zanuff** (`2`) | *Daijoubu!* | **Alpha Blade** (Spec) | 1-2 / 1/6/0/0 | Cont **[C]** | `+1 SPD, +1 POW`. Opponent's attack has `+3 POW`. |
| | *Shogun!* | **Beta Blade** (Spec) | 1-2 / 1/7/0/0 | Cont **[C]** | `+1 SPD`. Hit: Opponent discards a card. |
| | *Sushi!* | **Gamma Blade** (Spec) | 1-5 / 3/3/0/0 | Cont **[C]** | Now: Retreat 2. Before: If at edge of arena, Advance 3. |
| | *Sukiyaki!* | **Genrouzan** (Spec) | 1 / 3/2/0/0 | Cont **[C]** | Attacks at Range 1 do not hit you. After: Add to Gauge. |
| | *Harakiri!* | **Resshou** (Spec) | 1-2 / 2/5/0/0 | Cont **[C]** | `+1 SPD`. Now: Advance 2, draw 1. |
| | *Play The Hero* | **Banki Messai** (Ult G1) | 1 / 5/4/0/0 | Inst | Draw 3. Take another action. |
| | *Suck A Sage* | **Zansei Rouga** (Ult G2) | 1-2 / 2/9/0/0 | Cont **[C]** | `+2 SPD`. Opponent's attack has `+3 POW`. |
| **Faust** (`2`) | *Trumpet / Fanfare* | **Love** (Spec) | 2-4 / 4/4/0/0 | Cont **[C]** | Attack is EX. Now: Opp may spend `{2}` to discard this (still cancelable). |
| | *Bomb / Meteor* | **Mix Mix Mix** (Spec) | 1-2 / 4/2/0/5 | Inst | Now: Draw 2. Both players: `After: Take 3 non-lethal damage & discard this`. |
| | *Hammer / 100 T Weight* | **Scarecrow** (Spec) | 1 / 4/4/0/0 | Cont | Now: Push 1, Retreat 1, Draw 1. Hit: Add to Gauge. |
| | *Afro* | **Snip Snip Snip** (Spec) | 1 / 3/6/0/0 | Cont **[C]** | `-6 GRD`. Now: Draw 2. |
| | *Donut / Banana Peel* | **Thrust** (Spec) | 1-5 / 4/3/0/4 | Cont **[C]** | Both players: `Before: Advance 1`, `After: Discard this`. |
| | *Mini Faust* | **Bone-crushing Excitement** (Ult G4) | 1 / 7/3/0/0 | Cont | `+0~1 RNG`. Both players: `Before: +1 POW`. |
| | *Alone Infection / Destructive Goodwill* | **W-W-What Could this Be?** (Ult G2) | 2-5 / 3/6/0/0 | Inst | Advance or Retreat 2. Draw 1. |
| **Giovanna** (`3`) | *Microdash* | **Sepultura** (Spec) | 1-3 / 4/4/0/0 | Inst **[C]** | Advance or Retreat 1. Draw 1. |
| | *Step Dash* | **Sol Nascente** (Spec) | 1-2 / 3/6/0/0 | Inst **[C]** | Now: Draw 1. Before: Close 1. |
| | *Tension Rush* | **Sol Poente** (Spec) | 1-2 / 4/3/0/0 | Cont | `+1 POW, +1 ARM`. Now: May add a card from hand to Gauge. |
| | *Beatdown* | **Triple Kick** (Spec) | 1-3 / 2/5/0/0 | Cont **[C]** | Hit: Draw 2. |
| | *Pursuit* | **Trovão** (Spec) | 1 / 4/2/0/5 | Cont | Now: Close 2. Hit: Add to Gauge. |
| | *Rei* | **Tempestade** (Ult G1) | 1 / 3/6/0/0 | Cont **[C]** | `+1 SPD`. Hit: Advantage. |
| | *Trigger* | **Ventania** (Ult G4) | 1-2 / 6/7/0/0 | Inst **[C]** | Close 3. |
| **Goldlewis** (`2`) | *Huge* *(dup)* | **Behemoth Typhoon Crush** (Spec) | 1-2 / 5/2/0/6 | Cont **[C]** | `+0~1 RNG`. Hit: Push or Pull 1. |
| | *Thunderbird* | **Behemoth Typhoon Drop** (Spec) | 1-2 / 5/3/0/0 | Cont | Attacks at Range 4+ don't hit you. Start of your turn: Close 2 & discard. |
| | *The Kiss of Death* | **Behemoth Typhoon Hurl** (Spec) | 1 / 6/5/0/0 | Cont | `+1 POW, +1 SPD`. Now: May spend `{2}` to Strike. |
| | *Guts* | **Behemoth Typhoon Rise** (Spec) | 1-3 / 3/5/0/0 | Cont **[C]** | `+6 GRD`. Now: Draw 1. |
| | *Security Level Up* | **Behemoth Typhoon Slam** (Spec) | 2-4 / 4/4/3/3 | Cont | `+1 POW`. Now: Spend up to `{5}`; per `{1}` spent, draw 2. |
| | *Brute Strength* | **Behemoth Typhoon Smash** (Spec) | 1-2 / 4/3/0/3 | Cont | `+2 POW`. Hit: Advantage. |
| | *Absolute Defense* | **Behemoth Typhoon Spin** (Spec) | 2-3 / 6/2/1/4 | Cont **[C]** | Opponents cannot Advance past you. Start of your turn: Add to Gauge. |
| | *Skyfish* | **Behemoth Typhoon Swing** (Spec) | 1-2 / 3/4/0/0 | Cont **[C]** | `+1 POW`. Now: Spend up to `{3}`; per `{1}` spent, Close 1. |
| | *Cryptid Collector* | **Burn it Down** (Ult G3) | 4-8 / 5/3/0/6 | Inst | Advance or Retreat 1. May return a Special from discard to hand. |
| | *U.M.A.* | **Down With the System** (Ult G2) | 1-2 / 3/7/0/0 | Cont | `+1 POW, +1 ARM`. Now: May return a Special from discard to hand. |
| **Happy Chaos** (`3`) | *(None — in-play set card)* | **Deus Ex Machina** (Spec) | 1-5 / 4/4/0/5 | — | Always available when playing from Sealed/special board mechanics. |
| | *Love You* | **At the Ready** (Spec) | 1-2 / 2/6/0/0 | Cont | `+1 POW`. Now: May spend `{1}` to discard another Boost from play. |
| | *Scapegoat* | **Fire** (Spec) | 2-5 / 2/4/0/0 | Cont | `+2 ARM`. Now: Spend up to 3 life; draw 1 per life spent. |
| | *Super Focus* | **Cheap Shot** (Ult G1) | 1-4 / 0/6/0/0 | Inst **[C]** | Return a card from Sealed area to hand. Add this to Gauge. |
| | *Curse* | **Gun Down** (Ult G1) | 2-5 / 3/5/0/0 | Cont | Now: Retreat 1 or 2; may spend `{1}` to Strike. Hit: Add to Gauge. |
| | *Drift* | **Steady Aim** (Ult G1) | 3-8 / 4/2/0/6 | Inst | Advance 3. If Advanced past opp, take another action. Seal this. |
| **I-No** (`3`) | *Marlene* | **Antidepressant Scale** (Spec) | 2-3 / 3/5/0/0 | Cont **[C]** | `+4 GRD`. Hit: Advantage. |
| | *Hover Dash* | **Chemical Love** (Spec) | 2-4 / 2/6/0/0 | Inst **[C]** | Advance or Retreat 2. Draw 2. |
| | *Gatling* *(dup)* | **Guitar Stamping** (Spec) | 1-2 / 5/4/0/0 | Cont | Now: Draw 2. Hit: Advantage. |
| | *Sadism* | **Stroke the Big Tree** (Spec) | 1 / 3/5/0/3 | Cont | `+2 POW`. After: If opp is stunned, opp discards 2 random cards. |
| | *Smell of the Game* *(dup)* | **Sultry Performance** (Spec) | 1-2 / 4/4/0/0 | Cont **[C]** | Hit: `+1 POW`. Add this to Gauge. |
| | *The Midnight Carnival* | **Megalomania** (Ult G5) | 2-3 / 4/6/0/0 | Cont **[C]** | Hit: May discard 1 opp Gauge; else draw 1 and add this to Gauge. |
| | *Requiem* | **Ultimate Fortissimo** (Ult G3) | 1-3 / 4/3/6/0 | Cont **[C]** | `+1 POW, +1 SPD`. Hit: May spend `[2]` Gauge to sustain this. |
| **Jack-O** (`2`) | *Defend Command* | **Chain of Chiron** (Spec) | 2-3 / 3/5/0/0 | Cont | `+1 POW, +2 ARM`. After: Lose all Armor; may add to Gauge. |
| | *Summon Servant* | **Countdown** (Spec) | 0 / 1/2/3/4 | Inst **[C]** | Add a card from your discard pile to your Gauge. |
| | *Attack Command* | **Iron Pumpkin** (Spec) | 3-4 / 2/6/0/0 | Cont | `+1 SPD`. Hit: May add this to Gauge. |
| | *Dopros* | **Servant Shout** *(Shoot)* (Spec) | 1 / 5/4/0/0 | Cont | `+0~1 RNG`. Now: Draw 1. |
| | *Sweet Tooth* | **Throw Servant** (Spec) | 2-6 / 3/2/0/6 | Cont | Now: Retreat 2. Hit: Draw 1, add a card from hand to Gauge. |
| | *Perfection Can't Please Me* | **Cheer Servant On** (Ult G3) | 1-2 / 4/6/0/0 | Inst | Add top 2 cards of your deck to Gauge. |
| | *Juno* | **Forever Elysion Driver** (Ult G2) | 1 / 6/4/0/0 | Cont | `+1 SPD`. Hit: Advantage. |
| **Ky Kiske** (`2`) | *Faith* | **Dire Eclat** (Spec) | 1-2 / 5/4/0/4 | Cont | `+1 SPD, +3 GRD`. |
| | *Shock State* | **Foudre Arc** (Spec) | 1-2 / 4/4/0/3 | Cont | Now: Draw 1. Hit: `+1 POW`, Advantage. |
| | *Hope* | **Stun Dipper** (Spec) | 1-2 / 4/5/0/0 | Inst **[C]** | Add this to your Gauge. |
| | *Be Just or Be Dead* | **Stun Edge** (Spec) | 2-6 / 3/3/0/5 | Cont **[C]** | `+1 SPD`. After: If opponent is stunned, draw 1. |
| | *Holy Orders* | **Vapor Thrust** (Spec) | 1-2 / 3/5/0/0 | Cont **[C]** | `+1 SPD`. After: Advantage. |
| | *Thunderseal* | **Ride the Lightning** (Ult G4) | 1 / 6/1/2/6 | Cont **[C]** | `+0~1 RNG, +1 POW`. |
| | *Roar of the Spark* | **Sacred Edge** (Ult G4) | 2-6 / 5/6/0/0 | Inst **[C]** | Draw 2. |
| **Leo Whitefang** (`2`) | *Pride* | **Blitzschlag** (Spec) | 1-3 / 5/4/0/0 | Inst **[C]** | Advance or Retreat 1 or 2. |
| | *Stolz* | **Eisensturm** (Spec) | 1-2 / 5/3/1/4 | Inst **[C]** | Draw 2. May place a card from hand on top of deck. |
| | *Brynhildr Stance* | **Gravierte Würde** (Spec) | 2-6 / 5/2/0/5 | Inst | Exceed at no cost. Add this to Gauge and take another action. |
| | *Hail to the King* | **Kahn Schild** (Spec) | 1-2 / 3/1/0/6 | Cont **[C]** | Stun Immunity. Now: Draw 2. |
| | *Hellfire* | **Zweites Kaltes Gestöber** (Spec) | 1-2 / 3/5/0/0 | Cont **[C]** | `+1 POW, +1 SPD`. Now: Reveal your hand. |
| | *Roar of the Lion* | **Leidenschaft des Dirigenten** (Ult G3) | 1-2 / 6/0/0/0 | Cont | Wild Swings have `+2 POW`. Now: Strike. |
| | *Bared Fangs* | **Stahlwirbel** (Ult G4) | 2-8 / 6/0/0/0 | Cont | Wild Swings have `+2 SPD`. Now: Strike. |
| **May** (`3`) | *Blue Water, Blue Sky* | **Anchor Swing** (Spec) | 1-2 / 5/2/0/6 | Cont **[C]** | `+1 POW`. Now: Advance or Retreat 2. |
| | *Goooo!* | **Arisugawa Sparkle** (Spec) | 2-4 / 3/4/2/3 | Inst | Discard your hand. Draw 4. Strike. |
| | *Energetic* | **Mr. Dolphin** (Spec) | 1-2 / 4/4/0/0 | Cont | `+1 SPD`. Now: Advance 1. |
| | *Gatling* *(dup)* | **Overhead Kiss** (Spec) | 1 / 4/3/0/0 | Cont | Now: Draw 2. Hit: Advantage. |
| | *Relentless* | **Totsugeki!** (Spec) | 1 / 4/5/0/0 | Cont | `+1 POW, +4 GRD`. |
| | *Chaaarge!* | **Great Yamada Attack** (Ult G3) | 2-4 / 6/1/0/0 | Inst | Close 3. May spend `{1}` to Strike. |
| | *Disaster of Passion* | **Wonderful & Dynamic Goshogawara** (Ult G3) | 1-2 / 4/5/0/0 | Cont | `+1 POW, +1 SPD`. Now: Draw 1. |
| **Millia Rage** (`3`) | *Lust Shaker* | **Bad Moon** (Spec) | 1 / 4/6/0/0 | Cont **[C]** | Now: Draw 1. Hit: Spend up to `{3}`; per `{1}`, `+1 POW` & Push 1. |
| | *Turbo Fall* | **Iron Savior** (Spec) | 1-2 / 5/2/0/5 | Cont **[C]** | Before: Advance or Retreat 1. Hit: Advantage. |
| | *Mirazh* | **Low Kick** (Spec) | 1 / 2/7/0/0 | Inst | Advance 1. Draw 1. Take another action. |
| | *The Spider's Thread* | **Swing Braid** (Spec) | 1-2 / 3/5/0/0 | Cont **[C]** | `+1 SPD`. Now: May Pull 1. |
| | *Kapel* | **Tandem Top** (Spec) | 2-4 / 3/4/0/4 | Inst **[C]** | Advance or Retreat 2. If Advanced past opp, draw 1 & return to hand. |
| | *Love The Subhuman Self* | **Winger** (Ult G3) | 1-2 / 5/5/0/0 | Cont **[C]** | `+1 SPD`. Hit: Draw 1 or gain Advantage. |
| | *Writhe In Pain* | **Septem Voices** (Ult G2) | 2-4 / 4/5/0/0 | Cont **[C]** | `+1 POW`. Hit: Push/Pull 1; opp discards 1 random card. |
| **Nagoriyuki** (`0`*) | *Disciplined* | **Bloodsucking Universe** (Spec) | 1 / 4/4/0/0 | Cont | `+1 SPD`. Now: May spend `{1}` to discard another Boost from play. |
| | *What Do You Fight For?* | **Kamuriyuki** (Spec) | 1 / 4/5/0/0 | Inst | Return a card from your discard pile to hand. |
| | *Honour* | **Kirioroshi** (Spec) | 1-2 / 4/4/0/0 | Cont | `+1 POW, +1 ARM`. Now: Strike; set your attack face-up. |
| | *Fukyo* | **Shizuriyuki** (Spec) | 1-3 / 3/3/0/5 | Inst **[C]** | Advance or Retreat 2. Draw 2. Discard 1. |
| | *Drawing Stance* | **Zarameyuki** (Spec) | 2-5 / 5/2/0/6 | Cont **[C]** | `+0~2 RNG, -2 SPD`. Hit: Draw 1. |
| | *Nightless* | **Wasureyuki** (Ult G3) | 1-2 / 5/6/0/4 | Inst **[C]** | Add up to 3 cards from hand to Gauge. |
| | *Crawl* | **Zansetsu** (Ult G4) | 3-6 / 0/3/0/0 | Cont | `+0~1 RNG`. Hit: Advantage. |
| **Potemkin** (`4`) | *Kara Cancel* | **Garuda Impact** (Spec) | 1-2 / 5/4/0/0 | Inst **[C]** | Close 1. Draw 1. |
| | *Huge* *(dup)* | **Hammer Fall** (Spec) | 1 / 2/3/1/3 | Cont **[C]** | `+0~1 RNG`. Hit: Push or Pull 1. |
| | *Engage* | **Heat Knuckle** (Spec) | 1-2 / 5/1/0/5 | Cont | Now: Close 1. Start of your turn: Add to Gauge. |
| | *Megatona Furioso* | **Mega Fist** (Spec) | 1 / 3/5/0/0 | Cont **[C]** | `+1 POW`, Ignore Armor. |
| | *F.D.B.* | **Potemkin Buster** (Spec) | 1-2 / 6/3/0/3 | Cont **[C]** | Attacks at Range 4+ don't hit you. Start of turn: Add to Gauge. |
| | *Steadfast* | **Slide Head** (Spec) | 1-8 / 0/2/1/4 | Cont | Initiating: `+1 SPD`; else `+4 GRD`. Now: Close 1. |
| | *Armor-Clad Faith* | **Giganter Kai** (Ult G2) | 2-4 / 4/1/3/4 | Cont | `+4 ARM`. Now: Close 1. |
| | *Burly Heart* | **Heavenly Potemkin Buster** (Ult G4) | 1 / 11/0/0/7 | Cont | Initiating: `+2 POW`; else `+3 ARM`. Now: Close 1. |
| **Ramlethal** (`3`) | *Efficient* | **Agresa Ordono** (Spec) | 1-4 / 4/3/0/3 | Cont | `+4 GRD`. Now: Spend up to `{2}`; draw 2 per `{1}` spent. |
| | *Brigadier Sword* | **Bajoneto** (Spec) | 2-4 / 3/5/0/0 | Cont **[C]** | `+0~1 RNG`. Hit: Add to Gauge. |
| | *Lucifero* | **Dauro** (Spec) | 1 / 2/6/0/0 | Inst | Return a Special from discard to hand. Strike. |
| | *Delayed Explosion* | **Erarlumo** (Spec) | 1 / 3/5/0/0 | Cont | Now: Draw 2. Hit: Push 1; if pushed `<1`, `+2 POW`. |
| | *Impose* | **Sabrobato** (Spec) | 1-2 / 4/2/0/5 | Inst **[C]** | Close 1. Draw 2. |
| | *Diva of Despair* | **Calvados** (Ult G1) | 1-5 / 4/1/1/5 | Cont **[C]** | Now (R1): Push 2. Hit: Add to Gauge. |
| | *Necessary Discrepancy* | **Mortobato** (Ult G3) | 1-2 / 4/7/0/0 | Inst | Return all cards from Gauge to hand. Take another action. |
| **Sol Badguy** (`3`) | *Free* | **Bandit Bringer** (Spec) | 1 / 4/3/0/4 | Inst **[C]** | Advance or Retreat up to 2. |
| | *Outrage* | **Fafnir** (Spec) | 1-2 / 5/4/0/0 | Inst | Add a card from hand to Gauge. Take another action. |
| | *Rock You* | **Gun Flame** (Spec) | 1-3 / 4/5/0/0 | Cont **[C]** | Hit: `+1 POW`, Draw 1. After: If opp stunned, Advantage. |
| | *Keep Yourself Alive* | **Night Raid Vortex** (Spec) | 1 / 4/2/0/6 | Cont **[C]** | `+2 ARM`. Now: Draw 2. |
| | *Bandit Revolver* | **Volcanic Viper** (Spec) | 1-2 / 3/5/0/3 | Cont* **[C]** | Now: Close 1, Draw 1. Hit: Opp discards 1 random card. |
| | *Smell of the Game* *(dup)* | **Wild Throw** (Spec) | 1 / 5/3/0/3 | Cont* **[C]** | Hit: `+1 POW`. Add this to Gauge. |
| | *Find Your One Way* | **Heavy Mob Cemetery** (Ult G3) | 1 / 5/3/0/3 | Cont* **[C]** | Hit: `+1 POW`, Draw 2. |
| | *Flame of Corruption* | **Tyrant Rave** (Ult G2) | 1-2 / 3/7/0/0 | Cont **[C]** | Before: Close 1; if closed `<1`, `+2 POW`. |
| **Testament** (`2`) | *Exe Beast* | **Grave Reaper** (Spec) | 1-5 / 4/4/0/0 | Cont **[C]** | `+4 GRD`. Now: Retreat up to 2. |
| | *Courtesy* | **Scythe Swing** (Spec) | 2-4 / 5/2/0/5 | Cont **[C]** | Cleanup: If not stunned, may return your attack to hand & Gauge this. |
| | *Bloodstained Lineage* | **Unholy Diver** (Spec) | 2-3 / 1/6/0/0 | Cont | Now: Advance or Retreat 1. Hit: `+1 POW`, Advantage. |
| | *Elegance* | **Arbiter Sign - Falling** (Spec) | 3-6 / 5/3/0/3 | Cont **[C]** | `+1 SPD`. Now: Look at top card of opp's deck; may discard it. |
| | *As a Matter of Course* | **Arbiter Sign - Rising** (Spec) | 3-6 / 3/5/0/0 | Inst **[C]** | Return a card from Gauge to hand. Add this to Gauge. |
| | *Possession* | **Calamity One** (Ult G2) | 1-2 / 5/3/0/4 | Inst | Strike; after opp sets (before reveal), may draw 1 or Advance 2. |
| | *Like a Weed, Naturally* | **Nostrovia** (Ult G4) | 3 / 6/5/0/0 | Cont | `+0~1 RNG`. Now: Add top card of deck to Gauge. Retreat 1. |
| **Zato-1** (`2`) | *Still in the Dark* | **"Pierce"** (Spec) | 1 / 3/6/0/0 | Cont **[C]** | `+1 POW`. Now: May Push 1. |
| | *Break the Law* | **"That's a lot!"** (Spec) | 2-4 / 5/3/0/4 | Cont | Now: May spend `{1}` to Strike. After: Advance or Retreat 1 or 2. |
| | *Vanish into Dark* | **"Leap"** (Spec) | 1-3 / 4/5/0/0 | Cont | `+1 SPD`. Now: Place Eddie in your space. Advance or Retreat 2. |
| | *Fly By Night* | **"Oppose"** (Spec) | 0-1 / 0/2/2/5 | Inst **[C]** | Advance or Retreat 1. May add a card from hand to Gauge. |
| | *Drunkard Shade* | **Damned Fang** (Spec) | 1 / 4/3/0/0 | Cont **[C]** | Attacks at Range 4+ don't hit you. Start of turn: Add to Gauge. |
| | *Negative Edge* | **Invite Hell** (Spec) | 2-5 / 3/4/0/0 | Inst **[C]** | Place Eddie in any space. |
| | *Feel a Fear* | **Amorphous** (Ult G4) | 3 / 6/1/2/0 | Cont | Now: Strike. Hit: If opp is between you and Eddie, `+3 POW`. |
| | *Let Me Carve Your Way* | **Sun Void** (Ult G2) | 0-1 / 3/7/0/0 | Cont | `+1 POW`. Now: May spend `{2}` to return 2 Specials from discard to hand. |

> *Note on Sol's `Cont*` boosts (`Volcanic Viper`, `Wild Throw`, `Heavy Mob Cemetery`): Printed as `[+]` Continuous in GGST; `game/cards.js:814–865` currently marks them `continuous: false` (see §5.1 Bug #2).*
> *Note on Nagoriyuki's `Ex: 0`: Exceeds automatically (and detrimentally) when reshuffling his deck.*

---

## 3. Season 7 System Fundamentals & Cancel Theory (Synthesized Across All 20 Guides)

1. **Zero-Force Boosts + Cancel Economy:** Because every GGST boost costs `{0}` Force, neutral is dramatically faster and richer than S1–S5. Spending `[1]` Gauge to **Cancel** turns a setup turn into an unreactable `Boost → Strike` (or `MoveBoost → StatBoost → Strike`) sequence, converting Gauge directly into **Action Compression** (tempo + unreactable positioning + stat breakpoints).
2. **GGST Normals Have Inverted Roles vs. S1–S5:**
   - **No Backstep (`Assault` → `Slash`/`Dash`)**: GGST Normals have **no generic Retreat boost** (*Dash* is `Advance 3`; *Area Shift* is `Push/Pull 2`). Escaping melee or maintaining zoning requires character boosts (*Exe Beast*, *A Slow Waker*, *Glare*, *Fukyo*, *Hover Dash*) or *Cross* / corner-escaping *Dash*/*Dive*.
   - **Passive Gauge Batteries:** *Faultless Defense* (`Dust`, `+4 GRD`, auto-Gauges at start of next turn) and *Let's Rock* (`Grasp`, `Now: Draw 1; Hit: +1 POW & Gauge`, NOT cancelable) create **Two-Turn Trap / Threat-of-Defense** lines: you drop a boost without canceling, threatening to gain free Gauge if the opponent passes while holding a punishing defensive counter (*Sweep*, *Mega Fist*, *Tempestade*, *Rin*) if they strike into you.
   - **Area Shift (`Cross`) Gauge Refund:** Pulling an opponent *past* you refunds *Area Shift* to Gauge—making a Cancel out of *Area Shift* **Gauge-neutral** while simultaneously repositioning and potentially cornering the opponent.
   - **Scramble (`Focus`) vs. Reading:** Unlike S1 *Focus* (which names a Normal and forces a strike), GGST *Scramble* forces the opponent to Wild Swing when you initiate. It is strongest canceled right before an attack with high reward/low counterplay (or paired with topdeck peeking like Testament's *Elegance* or Anji's *Fuuga*), and weakest against Wild-Swing monsters (Leo, I-No).
   - **Badass (`Sweep`) as Universal Burst:** Cancelable `+1/+1/+1/+1` EX status without discarding a second copy—crucial for breaking Speed ties and Guard thresholds (e.g. making R1/R2 Speed-4/5 midspeeds outspeed *Cross* or stun *Sweep*/*Focus*).
3. **The "4-Gauge Exceed" & "Cancel vs. Exceed" Tension:**
   - Characters who rely on Cancels (Sol, Ky, Baiken, Millia) often delay Exceeding until **4 Gauge** (when Exceed costs 3) so they retain `[1]` Gauge immediately after flipping to Cancel into their newly upgraded kit—or Exceed *via* a Cancel (`Boost → Cancel → Exceed`) to avoid giving up tempo.
   - Conversely, several GGST characters have **Optional / Matchup-Dependent Exceeds** (Anji, Giovanna, Zato-1, late-game I-No at `≤10 HP`) or a **Penalty Exceed** (Nagoriyuki). Blindly racing to Exceed loses games when `[2–3]` Gauge spent on Cancels wins immediately.
4. **Reverse Mulligans for Wild-Swing Archetypes:**
   - Normal decks mulligan away *Block* and dead R1/Ultra cards. **Leo** and **I-No** (and to a lesser extent heavy Wild-Swingers) do the exact opposite: **KEEP *Block* (and whiff-prone R1 cards like *Grasp*/*Dive*) in hand** so they stay OUT of the deck and cannot ruin Wild Swings!
5. **Option-Bleed & Last-Copy Mixup Preservation:**
   - Every GGST guide stresses that **a mixup dies the instant both copies of one half hit the discard/boost pile**. Boosting *Let's Rock* (`Grasp`) or *Badass* (`Sweep`) permanently removes Speed-7 or Knockdown threats until reshuffle. Tracking both your own last copies and the opponent's spent counters (*Focus*, *Sweep*, *Grasp*, *Dive*) dictates when to pivot from neutral into lethal burst.

---

## 4. Detailed Strategy Guides — All 20 Guilty Gear Strive Fighters (A–Z)

### 4.1 Anji Mito (*by RegularGearface & D*)
- **Archetype & Gameplan:** Reactive midrange/close-range mixup brawler whose Innate lets him spend `{1}` Force after setting an attack for **`-1 SPD, +2 GRD`** (Exceed: **`-1 SPD, +2 GRD, +2 ARM`**, plus free Strike on Exceed). Turns low-Guard specials into un-stunnable juggernauts.
- **Optimal Ranges:** **R1–R2** primary mixup zone (*Fuujin* / *Rin* / *Nagiha* / *Kou* / normals); R3–R4 only via *Shitsu* or *Issokutobi* (`Nagiha`).
- **Gauge, Force & Exceed:** Exceed (`3G`) is **situational, NOT mandatory**—often skip Exceed vs. armor-ignoring or low-HP races and spend Gauge on Cancels (*Zessen*, *Suigetsu No Hakobi*, *Okizeme*, *Badass*) and *Kachoufuugetsu Kai* (`2G`). When spending `{1}` for Anji's ability, **only spend when `-1 SPD / +2 GRD` flips an actual Stun breakpoint** (e.g., making *Rin* Guard 5 or *Fuujin* Guard 5 against Speed 4–5 threats; never blindly spend on *Grasp*/*Cross* where losing Speed ruins the card).
- **Mulligan:** Keep *Nagiha* (*Issokutobi*), *Shitsu* (*Okizeme*), *Dust* (*Faultless Defense*), and R1–R2 staples (*Fuujin*, *Rin*). Pitch *Issei Ougi: Sai* and excess slow cards.
- **Card & Boost Breakdown:**
  - **Fuujin** (`1-2`, 3/5/0/3) / ***Zessen*** (Cont [C]: `+1 POW`, Push/Pull 1): Fast R1–2 pressure; with Anji's ability becomes 3/4/0/5 (stuns *Slash*/*Dive* at R1–2!). *Zessen* is prime cancelable micro-spacing + damage.
  - **Kou** (`1-2`, 4/3/0/4) / ***Shin: Ichishiki*** (Cont: `+1 SPD`, Hit Push 1–2): High-guard R1–2 anti-fast button (4/2/0/6 with ability); *Shin: Ichishiki* upgrades midspeeds cleanly.
  - **Nagiha** (`1-2`, 3/4/1/3) / ***Issokutobi*** (Inst: Close 1, draw 1 or Strike): Safe R1–2 poke with 1 Armor; *Issokutobi* is a **free-tempo gap closer** (Close 1 + Strike without spending Gauge!).
  - **Rin** (`1-2`, 4/3/0/3) / ***Suigetsu No Hakobi*** (Cont [C]: `+1 ARM, +1 GRD`, Adv/Ret 1): Core R1–2 payoff (with ability: 4/2/0/5; in Exceed: 4/2/2/5). *Suigetsu No Hakobi* is premium defensive cancelable setup.
  - **Shitsu** (`2-4`, 3/2/0/3) / ***Okizeme*** (Cont [C]: Draw 2; After: Advantage): Ranged setup poke. *Okizeme* is one of the best reload + guaranteed-Advantage boosts in GGST—drop it in neutral (forcing opp to strike into your boosted defense) or Cancel into *Rin*/*Fuujin*.
  - **Issei Ougi: Sai** (`1-3`, 3/3/3/3, `3G`) / ***Fuuga*** (Cont [C]: Peek opp topdeck; Hit: Gauge): Ultra-safe armored brick; *Fuuga* pairs cleanly with *Scramble* (`Focus`) to check whether forcing a Wild Swing wins automatically.
  - **Kachofuugetsu Kai** (`1-2`, 0/3/0/0, `2G`, Counter) / ***Matsuri -Rock Parade-*** (Inst: S1-style Reading—name a Normal and Strike): High-threat reversal at R1–2; *Matsuri* is a lethal sniper when opponent is low on options or holding *Sweep*/*Focus*.
- **Counterplay:** Punish Anji's Speed drops (`-1 SPD`) with *Dust* (Ignore Guard/Armor!) or *Sweep* when he overcommits `{1}` Force, and deny his Force economy so he can't repeatedly buy `+2 GRD`.

### 4.2 Axl Low (*by RegularGearface & D*)
- **Archetype & Gameplan:** Classic long-range zoner/space-controller who wins by turning R3–R6 into a one-sided tax zone, then cashing out on movement-locked or cornered opponents.
- **Optimal Ranges:** **R3–R5** sweet spot (*Sickle Flash*, *Rainwater*, *Snail*); can threaten up to R8 and defend R1–R2 with *Axl Bomber* / *Winter Mantis* / *Sickle Storm*.
- **Gauge, Force & Exceed:** Needs Gauge both for Cancels (*A Slow Waker*, *Dogs on the Run*, *Make Oneself*) and `3G` Exceed (which supercharges ranged control). Balance Force carefully: *The March of the Wicked King* (`Winter Mantis`) converts `{2}` Force into Push 2 + Draw 4—massive reload + spacing reset.
- **Mulligan:** Keep *Sickle Flash* (*A Slow Waker*), *Rainwater* (*Make Oneself*), *Snail*, and *Cross*/*Dive* for opening range establishment. Pitch *One Vision* and clunky melee cards.
- **Card & Boost Breakdown:**
  - **Sickle Flash** (`3-8`, 2/5/0/0) / ***A Slow Waker*** (Inst [C]: Retreat 2 or 3): Fast full-screen poke that punishes approaches; *A Slow Waker* is Axl's premier cancelable disengage tool (vital in GGST where Normals lack Backstep).
  - **Snail** (`2-3`, 3/6/0/0) / ***Dogs on the Run*** (Inst [C]: Advance 2 or 3): Speed-6 midrange check that beats *Slash*/*Dive*; *Dogs on the Run* lets Axl cross up out of the corner or close into *One Vision*/*Axl Bomber*.
  - **Rainwater** (`2-4`, 4/4/0/3) / ***Make Oneself*** (Cont [C]: `+1 SPD`, Adv/Ret 1): Workhorse midrange threat with optional Before Retreat 1; *Make Oneself* is a staple cancelable boost turning *Rainwater*/*Dust* into Speed 5/4 monsters.
  - **Axl Bomber** (`1-2`, 4/3/0/5) / ***Wise Remarks*** (Cont [C]: `+1 POW`; After if opp stunned: Draw 1): Best melee defensive/anti-rushdown answer (`5 GRD`); *Wise Remarks* fuels card advantage on stun confirms.
  - **Winter Mantis** (`1-2`, 5/2/0/0) / ***The March of the Wicked King*** (Inst: Spend up to `{2}` → Push 1 & Draw 2 per `{1}`): Close-range punish, though usually boosted as Axl's signature reload + pushback engine.
  - **One Vision** (`1-2`, 5/5/0/0, `4G`) / ***Out of the Box*** (Cont: Action—discard to take 3 non-cancelable actions): Both sides are terrifying. *Out of the Box* threatens a 3-action burst turn (e.g., `Move/Boost → Boost → Strike` or triple setup) that forces the opponent to attack on Axl's terms.
  - **Sickle Storm** (`1-2`, 5/4/3/3, `2G`) / ***Idealism*** (Inst: Top 3 of deck → Boost or Strike 1 without Cancel, discard rest): Cheap armored R1–2 reversal (`3 ARM / 3 GRD`); *Idealism* digs for answers when hand is bricked.
- **Counterplay:** Never let Axl comfortably sit at R4–5; force him into the corner where *A Slow Waker* and *Rainwater* retreats hit the wall, and punish *Winter Mantis* / slow setup turns with fast *Dive*/*Slash*/*Dash*.

### 4.3 Baiken (*by RegularGearface & Andarel*)
- **Archetype & Gameplan:** Tempo-aggressive **low-hand-size specialist** whose character ability (`Pull 2 + Strike` with *Tatami*/*Kabari* synergy) and card kickers (`≤3 cards in hand` after reveal) reward deliberately feathering hand size down to 3 or fewer cards.
- **Optimal Ranges:** **R1–R2** kill zone (pulls opponent in from R3–4 via her Character Action + *Kabari*/*Swagger*).
- **Gauge, Force & Exceed:** Needs `3G` to Exceed (upgrading Character Action Pull 2 to allow crossing past opponent + big lethality). **Hand-size feathering is critical:** Because you draw 1 at end of turn, hovering at **4 cards in hand** lets you set a card (dropping to 3 on reveal!) or play *Deadeye*/*Momentary Life* (putting a hand card into Gauge to drop straight to `≤3` AND gain Gauge simultaneously!).
- **Mulligan:** Keep *Tatami Gaeshi* (*Hidden Weapon*), *Kabari* (*Deadeye*), *Karatakewari* (*Swagger*), and *Slash*. Avoid keeping high-cost/slow clogs unless paired with Gauge-dump boosts.
- **Card & Boost Breakdown:**
  - **Tatami Gaeshi** (`1-3`, 4/4/1/4) / ***Hidden Weapon*** (Cont: `+1 POW`; Now if `≤3` cards in hand, Draw 1 + another action): Premier midrange/defensive workhorse; *Hidden Weapon* at `≤3` hand is a **0-Gauge Cancel** (free action + draw + `+1 POW`)!
  - **Kabari** (`2-4`, 3/5/0/0) / ***Deadeye*** (Cont [C]: `+1 SPD`; Now may add 1 hand card to Gauge): Fast ranged poke; *Deadeye* simultaneously fixes hand size down to `≤3`, builds Gauge for Exceed/Cancel, and adds `+1 SPD`.
  - **Youzansen** (`1-2`, 5/4/0/0) / ***Any Means Necessary*** (Cont: `+3 POW`, Draw 1, take 3 non-lethal damage): Massive burst at `≤3` hand; *Any Means Necessary* converts 3 life into a lethal `+3 POW` nuke (great when racing or finishing).
  - **Hiiragi** (`1-2`, 1/3/0/6, Counter) / ***Glare*** (Inst [C]: Retreat up to 2, Draw 1): Terrifying `6 GRD` counter/parry button that deters mindless rushdown; *Glare* is cancelable disengage + draw.
  - **Karatakewari** (`1`, 5/4/0/0) / ***Swagger*** (Inst [C]: Close up to 2, Draw 1): Hard-hitting R1 payoff; *Swagger* is cancelable gap-closer + cycle.
  - **Kenjyu** (`2-5`, 3/6/0/0, `2G`) / ***Momentary Life*** (Cont [C]: `+2 ARM`; Now may add 1 hand card to Gauge): Fast `2G` ranged finisher; *Momentary Life* is another hand-trimmer + Gauge generator + `+2 ARM` cancelable setup.
  - **Tsurane Sanzu-watashi** (`1`, 5/5/0/0, `3G`) / ***Mirror of the World*** (Cont: Stun Immunity; Before: `+1 POW` per damage taken this Strike): Massive R1 finisher; *Mirror of the World* turns heavy opponent attacks into instant blowouts (especially paired with *Any Means Necessary* self-damage or eating a trade).
- **Counterplay:** Punish Baiken's thin hand (≤3 cards = predictable options, vulnerable to *Sweep* random discard and *Parry*); threaten R3–4 outside her Pull-2 sweet spot without handing her free *Hiiragi* counters.

### 4.4 Chipp Zanuff (*by RegularGearface & Petersonian*)
- **Archetype & Gameplan:** Glass-cannon **hyper-speed rushdown & multi-cancel combo engine** (`25` max life or ultra-fragile trades, `2G` Exceed). Wins through blistering Speed (6–9), **multi-cancel chains** (e.g., *Harakiri!* + *Daijoubu!* + *Badass* into a Speed-6 *Dust*!), and **intentional whiff-dodging** via his `After: Advance/Retreat 1` / fast mobility.
- **Optimal Ranges:** **R1–R2** relentless pressure; can start chains from R3–R5 using *Harakiri!*, *Dash*, *Gamma Blade* (*Sushi!*).
- **Gauge, Force & Exceed:** Cheap `2G` Exceed fuels explosive speed/damage, AND Chipp generates tons of Gauge via *Genrouzan* (*Sukiyaki!*) and high-hit-rate pokes. **Multi-cancel chains (2+ cancels in one turn)** are Chipp's signature kill mechanism—never treat Gauge purely as a single-cancel bank.
- **Mulligan:** Keep *Resshou* (*Harakiri!*), *Genrouzan* (*Sukiyaki!*), *Alpha Blade*/*Beta Blade*, *Slash* (*Dash*), and *Dust* (for Speed-boosted Ignore Guard/Armor kill shots).
- **Card & Boost Breakdown:**
  - **Alpha Blade** (`1-2`, 1/6/0/0) / ***Daijoubu!*** (Cont [C]: `+1 SPD, +1 POW`; opp has `+3 POW`): Fast side-swap/evasive poke; *Daijoubu!* is purely for **guaranteed stun/kill turns**—never leave `+3 POW` for the opponent if you can lose the Speed clash!
  - **Beta Blade** (`1-2`, 1/7/0/0) / ***Shogun!*** (Cont [C]: `+1 SPD`; Hit: opp discards 1): Speed-7 reversal/check; *Shogun!* is safer Speed boost + hand disruption.
  - **Gamma Blade** (`1-5`, 3/3/0/0) / ***Sushi!*** (Cont [C]: Now Retreat 2; Before if at edge, Advance 3): Projectile pressure; *Sushi!* enables corner-edge slingshot resets and safe escapes.
  - **Resshou** (`1-2`, 2/5/0/0) / ***Harakiri!*** (Cont [C]: `+1 SPD`, Now Advance 2, Draw 1): Chipp's best all-around cancelable engine boost—gap close + cycle + Speed in one card!
  - **Genrouzan** (`1`, 3/2/0/0) / ***Sukiyaki!*** (Cont [C]: R1 attacks don't hit you; After: Gauge): Command grab / R1 stun; *Sukiyaki!* is an absurd defensive/tempo lock—at R1 it completely invalidates opponent melee while banking itself to Gauge!
  - **Banki Messai** (`1`, 5/4/0/0, `1G`) / ***Play The Hero*** (Inst: Draw 3, take another action): Ultra-cheap `1G` payoff OR a **0-Gauge Draw-3 + free action** reload!
  - **Zansei Rouga** (`1-2`, 2/9/0/0, `2G`) / ***Suck A Sage*** (Cont [C]: `+2 SPD`; opp has `+3 POW`): Speed-9 unblockable-speed sniper; *Suck A Sage* enables insane Speed-5/6 *Dust*/*Sweep* lethal combos (again, ONLY when opponent cannot win Speed or survive!).
- **Key Technique — Intentional Whiff-Dodging:** Chipp can deliberately play fast movement/evasive cards to make an opponent's invested narrow-range attack or projectile whiff while resetting positioning.
- **Counterplay:** Punish Chipp's *Daijoubu!* / *Suck A Sage* (`+3 POW` downside) with high-Guard/Armor bricks (*Focus*, *Sweep*, *Block*, Stun Immunity)—one clean trade takes a third of Chipp's health bar.

### 4.5 Faust (*by RegularGearface & Rose*)
- **Archetype & Gameplan:** Chaotic **topdeck-boost tempo gambler** whose Character Action plays the top card of his deck as a free (uncancelable) Boost and immediately Strikes! Succeeds NOT by luck, but by **curating a diverse-range hand** (so whatever movement/item pops off the top, he has a live Strike) and **tracking remaining movement boosts in his deck** (*Dash*, *Area Shift*, *Hammer*, *Alone Infection*).
- **Optimal Ranges:** **R1–R5** flexible—wants to hold answers across multiple bands (e.g., R1 *Grasp*/*Scarecrow* + R2–3 *Dust*/*Sweep* + R4–5 *Thrust*/*Love*).
- **Gauge, Force & Exceed:** Cheap `2G` Exceed amplifies item chaos/value. Because Faust's Character Action bypasses Boost hand-cost, he saves Force and cards while turning every deck flip into action compression.
- **Mulligan:** Hunt **range diversity** + ***Slash* (*Dash*)** and movement coverage; avoid holding 4 single-range cards that brick when topdeck boosts push/pull/advance!
- **Card & Boost Breakdown:**
  - **Thrust** (`1-5`, 4/3/0/4) / ***Donut / Banana Peel*** (Cont [C]: Both players `Before: Advance 1`, `After: Discard`): Huge `1-5` range blanket with 4 Guard (always hits after almost any topdeck movement!); *Donut/Banana Peel* shifts ranges unpredictably.
  - **Snip Snip Snip** (`1`, 3/6/0/0) / ***Afro*** (Cont [C]: `-6 GRD`, Now Draw 2): Speed-6 R1 check; *Afro* is a Draw-2 engine boost (strip opponent's/own Guard carefully—dangerous if you aren't winning Speed!).
  - **Love** (`2-4`, 4/4/0/0) / ***Trumpet / Fanfare*** (Cont [C]: EX attack; opp may spend `{2}` to discard, still cancelable): Solid midrange bomb; *Trumpet* taxes opponent for `{2}` Force or gives a free *Badass*!
  - **Mix Mix Mix** (`1-2`, 4/2/0/5) / ***Bomb / Meteor*** (Inst: Draw 2; both players `After: Take 3 non-lethal & discard`): `5 GRD` close-range grinder; *Bomb* adds Draw-2 + symmetrical 3-damage clock (great when ahead on life!).
  - **Scarecrow** (`1`, 4/4/0/0) / ***Hammer / 100 T Weight*** (Cont: Push 1, Retreat 1, Draw 1; Hit: Gauge): Close teleport/mixup; *Hammer* creates 2 spaces of separation + Draw + Gauge on hit.
  - **Bone-crushing Excitement** (`1`, 7/3/0/0, `4G`) / ***Mini Faust*** (Cont: `+0~1 RNG`; both players `Before: +1 POW`): Massive 7-POW nuke; *Mini Faust* expands range bands for reliable confirms.
  - **W-W-What Could this Be?** (`2-5`, 3/6/0/0, `2G`) / ***Alone Infection / Destructive Goodwill*** (Inst: Adv/Ret 2, Draw 1): Fast `2-5` Speed-6 sniper; boost is clean 2-space spacing + draw.
- **Counterplay:** Punish *Afro* (`-6 GRD`) and symmetrical item effects (*Bomb*, *Donut*); pay `{2}` on *Trumpet* only when Faust's EX attack would swing the game; track when Faust's *Slash*/*Thrust* are gone.

### 4.6 Giovanna (*by RegularGearface & Bluellama1*)
- **Archetype & Gameplan:** Relentless **R1–R2 rushdown pressure & two-turn trap specialist** who converts Gauge into Speed/Power/Advantage loops (*Tempestade* `1G` + *Let's Rock* / *Tension Rush*).
- **Optimal Ranges:** **R1** (lethal zone for *Tempestade*, *Trovão*, *Grasp*) and **R2–R3** entry via *Sepultura*, *Sol Nascente*, *Triple Kick*.
- **Gauge, Force & Exceed:** Exceed (`3G`) is **frequently optional/delayed**—spending Gauge on `1G` ***Tempestade***, *Microdash*, *Step Dash*, and *Badass* cancels often wins faster than spending `3G` to flip!
- **Two-Turn Trap Pattern:** Drop non-canceled ***Let's Rock*** (`Grasp`) or ***Tension Rush*** (`Sol Poente`) at R1–R2 while holding **`Tempestade`** (`1G`, R1, 3/6/0/0) or *Sweep*. If the opponent passes, you get free stats/Gauge; if they strike into you, your boosted defensive *Tempestade*/*Sweep* blows them up and refunds Gauge.
- **Mulligan:** Keep *Sepultura* (*Microdash*), *Sol Nascente* (*Step Dash*), *Triple Kick* (*Beatdown*), *Slash* (*Dash*), and *Tempestade* (if you have early Gauge generation). Pitch *Ventania* (`4G`).
- **Card & Boost Breakdown:**
  - **Triple Kick** (`1-3`, 2/5/0/0) / ***Beatdown*** (Cont [C]: Hit Draw 2): Wide R1–3 poke; *Beatdown* refuels hand on confirmed hits.
  - **Sepultura** (`1-3`, 4/4/0/0) / ***Microdash*** (Inst [C]: Adv/Ret 1, Draw 1): Core midrange strike; *Microdash* is cancelable spacing + cantrip.
  - **Trovão** (`1`, 4/2/0/5) / ***Pursuit*** (Cont: Now Close 2; Hit: Gauge): Guard-5 R1 grinder; *Pursuit* closes 2 and refunds Gauge on hit.
  - **Sol Nascente** (`1-2`, 3/6/0/0) / ***Step Dash*** (Inst [C]: Now Draw 1; Before: Close 1): Speed-6 anti-air/check; *Step Dash* gives draw + free Close 1 before attacking.
  - **Sol Poente** (`1-2`, 4/3/0/0) / ***Tension Rush*** (Cont: `+1 POW, +1 ARM`; Now may add hand card to Gauge): Mid-speed mixup; *Tension Rush* builds Gauge on demand while making your next defense armored.
  - **Tempestade** (`1`, 3/6/0/0, `1G`) / ***Rei*** (Cont [C]: `+1 SPD`; Hit: Advantage): **Defining `1G` Ultra**—cheap Speed-6 threat AND *Rei* is cancelable `+1 SPD` + Advantage!
  - **Ventania** (`1-2`, 6/7/0/0, `4G`) / ***Trigger*** (Inst [C]: Close 3): Speed-7 6-POW game-ender; *Trigger* is a cancelable 3-space teleport gap-closer.
- **Counterplay:** Respect Giovanna's `1G` *Tempestade* threat at R1; don't blindly initiate into her *Tension Rush*/*Let's Rock* traps without Armor/Guard (*Focus*, *Sweep*); use *Cross*/*Grasp* to keep her out of R1.

### 4.7 Goldlewis Dickinson (*by RegularGearface & D*)
- **Archetype & Gameplan:** Massive-hitting **Behemoth Typhoon bruiser** (8 distinct 1-copy/2-copy *Behemoth Typhoon* Specials covering different stat profiles + Security Level economy) who threatens overwhelming trades and huge Force-funded reloads (*Security Level Up*).
- **Optimal Ranges:** **R1–R2** primary crush zone; **R3** viable with *Spin* / *Rise* / *Slam* / *Huge*; **R4** defense relies almost exclusively on ***Slam*** (`2-4`, 4/4/3/3)!
- **Gauge, Force & Exceed:** Cheap `2G` Exceed boosts his massive pressure. Manages Force tightly for *Security Level Up* (`Slam`, spend up to `{5}` → draw 2 per `{1}`!), *Skyfish* (`Swing`, spend `{3}` → Close 1 per `{1}`), and *The Kiss of Death* (`Hurl`, spend `{2}` → Strike).
- **Mulligan (Critical Key-Piece Rule):** **ALWAYS keep *Behemoth Typhoon Slam*** (Goldlewis's ONLY reliable R4 defensive card: `2-4`, 4/4/3/3!) and early gap-closers (*Dash*, *Drop*/*Thunderbird*, *Swing*/*Skyfish*). Pitch slow R1 finishers until close.
- **Card & Boost Breakdown:**
  - **BT Rise** (`1-3`, 3/5/0/0) / ***Guts*** (Cont [C]: `+6 GRD`, Draw 1): Fast R1–3 poke; *Guts* is insane cancelable `+6 GRD` + draw (makes almost any follow-up unstunnable!).
  - **BT Swing** (`1-2`, 3/4/0/0) / ***Skyfish*** (Cont [C]: `+1 POW`; spend up to `{3}` to Close 1 each): Filler attack; *Skyfish* converts excess cards/Ultras into gap-closing + Power.
  - **BT Smash** (`1-2`, 4/3/0/3) / ***Brute Strength*** (Cont: `+2 POW`, Hit: Advantage): Solid R1–2 hitter; *Brute Strength* sets up monstrous damage + Advantage snowball.
  - **BT Spin** (`2-3`, 6/2/1/4) / ***Absolute Defense*** (Cont [C]: Opp can't Advance past you; start of turn: Gauge): Huge R2–3 armored swing; *Absolute Defense* locks cornered opponents from *Dive*-escaping while generating Gauge!
  - **BT Hurl** (`1`, 6/5/0/0) / ***The Kiss of Death*** (Cont: `+1 POW, +1 SPD`; may spend `{2}` to Strike): Terrifying Speed-5 6-POW R1 slam; *The Kiss of Death* converts `{2}` Force into an unreactable `Boost → Strike` without Gauge!
  - **BT Slam** (`2-4`, 4/4/3/3) / ***Security Level Up*** (Cont: `+1 POW`; spend up to `{5}` to draw 2 each): **Essential R4 defense** AND Goldlewis's mega-reload boost.
  - **BT Drop** (`1-2`, 5/3/0/0) / ***Thunderbird*** (Cont: R4+ attacks don't hit you; start of turn Close 2 & discard): Anti-zoner neutral shield that walks Goldlewis in for free!
  - **BT Crush** (`1-2`, 5/2/0/6) / ***Huge*** (Cont [C]: `+0~1 RNG`, Hit Push/Pull 1): `6 GRD` powerhouse; *Huge* extends R1 killers (*Hurl*, *Smash*) to R2–3.
  - **Down With the System** (`1-2`, 3/7/0/0, `2G`) / ***U.M.A.*** (Cont: `+1 POW, +1 ARM`; return a Special from discard): Speed-7 `2G` reversal/closer; *U.M.A.* recurs key Typhoons (*Slam*, *Hurl*, *Rise*).
  - **Burn it Down** (`4-8`, 5/3/0/6, `3G`) / ***Cryptid Collector*** (Inst: Adv/Ret 1; return a Special from discard): Long-range `6 GRD` orbital laser; *Cryptid Collector* recurs Specials with micro-spacing.
- **Counterplay:** Zone Goldlewis at R4+ once *Slam* and *Thunderbird* are down; punish *Skyfish* / *Security Level Up* hand depletion; never let him corner-lock you with *Absolute Defense* active.

### 4.8 Happy Chaos (*by RegularGearface & D*)
- **Archetype & Gameplan:** Hyper-technical **Ultra-Sealing gun-zoner & combo specialist** with `1G` Ultras (*Cheap Shot*, *Gun Down*, *Steady Aim*) that move to/from his **Sealed Area**, plus *Deus Ex Machina* (always-accessible board pressure).
- **Optimal Ranges:** **R2–R5+** dominant gun zone (*Gun Down*, *Fire*, *Steady Aim*, *Deus Ex Machina*); can still scrap at R1–2 with *At the Ready* and *Cheap Shot*.
- **Gauge, Force & Exceed (Critical Seal vs. Discard & 4-Gauge Exceed Rules):**
  - **NEVER pitch Ultras as Force if avoidable!** Pitching an Ultra sends it to Discard (unrecoverable until reshuffle), whereas **Sealing** Ultras makes them recoverable via *Super Focus* (`Cheap Shot`), *At the Ready*, and Exceed!
  - **The 4-Gauge Exceed Rule:** Happy Chaos's Exceed costs `3G` and pulls his Sealed Ultras back into play/hand—aim to Exceed when **3–5 Ultras are Sealed** AND at **4 Gauge** so you still hold `[1]` Gauge immediately after Exceeding to fire the `1G` Ultras you just recovered!
- **Mulligan (Key-Piece Rule):** **ALWAYS keep *Cheap Shot* (*Super Focus*)**—it is cancelable, pulls a card from Sealed, and **adds itself to Gauge**, jump-starting Happy Chaos's critical first Gauge! Also keep *Fire* / *At the Ready* / *Slash*.
- **Card & Boost Breakdown:**
  - **Deus Ex Machina** (`1-5`, 4/4/0/5, Special): Reliable `5 GRD` full-midrange workhorse.
  - **At the Ready** (`1-2`, 2/6/0/0) / ***Love You*** (Cont: `+1 POW`; may spend `{1}` to discard another Boost): Speed-6 melee check + Sealed synergy; *Love You* is a built-in *Ukemi* + `+1 POW`.
  - **Fire** (`2-5`, 2/4/0/0) / ***Scapegoat*** (Cont: `+2 ARM`; spend up to 3 life to draw 1 each): Ranged poke; *Scapegoat* converts life into massive card draw + Armor to keep gun pressure flowing.
  - **Cheap Shot** (`1-4`, 0/6/0/0, `1G` Ultra) / ***Super Focus*** (Inst [C]: Return Sealed card to hand; add this to Gauge): Fast `1G` utility strike; ***Super Focus*** is his #1 engine boost (Gauge generation + Sealed recursion + Cancelable!).
  - **Gun Down** (`2-5`, 3/5/0/0, `1G` Ultra) / ***Curse*** (Cont: Retreat 1–2; may spend `{1}` to Strike; Hit: Gauge): Core `1G` Speed-5 gun attack; *Curse* is Retreat + `{1}`-Force instant Strike + Gauge refund!
  - **Steady Aim** (`3-8`, 4/2/0/6, `1G` Ultra) / ***Drift*** (Inst: Advance 3; if past opp, take another action; Seal this): `6 GRD` sniper; *Drift* is a free-action side-swap escape out of the corner that Seals itself (recoverable later!).
- **Counterplay:** Rush down before Happy Chaos stocks Sealed Ultras + 4 Gauge; punish *Scapegoat* life spending; force him to pitch Ultras as Force (sending them to Discard instead of Sealed).

### 4.9 I-No (*by RegularGearface & D*)
- **Archetype & Gameplan:** Explosive **Wild-Swing-empowered rushdown / hover-mixup bully** whose deck thrives on high-value R1–R3 specials and aggressive Advantage chains (*Antidepressant Scale*, *Guitar Stamping*, *Sultry Performance*).
- **Optimal Ranges:** **R1–R3** constant offense (*Stroke the Big Tree*, *Sultry Performance*, *Guitar Stamping*, *Antidepressant Scale*); R4 entry via *Chemical Love* (*Hover Dash*).
- **Gauge, Force & Exceed:** Exceed (`3G`) is strong early/midgame, **but skip Exceed late-game at `≤10 HP`** when spending Gauge on Cancels (*Hover Dash*, *Marlene*, *Requiem*, *Badass*) or `3G` *Ultimate Fortissimo* closes the game faster.
- **Mulligan (Reverse Mulligan Rule):** Like Leo, I-No frequently Wild Swings—**KEEP *Block* (and whiff-prone R1 cards like *Grasp*/*Dive*) in hand** so they do NOT stay in the deck to ruin Wild Swings! Also keep *Chemical Love* (*Hover Dash*) and *Guitar Stamping* (*Gatling*).
- **Card & Boost Breakdown:**
  - **Sultry Performance** (`1-2`, 4/4/0/0) / ***Smell of the Game*** (Cont [C]: Hit `+1 POW`, Gauge): Solid close attack; *Smell of the Game* is a cancelable Gauge battery + Power bump.
  - **Chemical Love** (`2-4`, 2/6/0/0) / ***Hover Dash*** (Inst [C]: Adv/Ret 2, Draw 2): Speed-6 midrange poke; ***Hover Dash*** is I-No's premier cancelable movement + Draw-2 engine boost!
  - **Guitar Stamping** (`1-2`, 5/4/0/0) / ***Gatling*** (Cont: Now Draw 2; Hit: Advantage): Heavy R1–2 hitter; *Gatling* refuels hand and snowballs Advantage.
  - **Antidepressant Scale** (`2-3`, 3/5/0/0) / ***Marlene*** (Cont [C]: `+4 GRD`, Hit: Advantage): Fast midrange poke; *Marlene* turns risky attacks into Guard-protected Advantage starters.
  - **Stroke the Big Tree** (`1`, 3/5/0/3) / ***Sadism*** (Cont: `+2 POW`; After if opp stunned: opp discards 2 random): Low-profile R1 pressure; *Sadism* paired with a confirmed stun shreds the opponent's hand!
  - **Ultimate Fortissimo** (`1-3`, 4/3/6/0, `3G`) / ***Requiem*** (Cont [C]: `+1 POW, +1 SPD`; Hit may spend `[2]` Gauge to sustain): `6 ARM` brick-wall Ultra; *Requiem* is a devastating cancelable stat boost that can snowball across multiple turns.
  - **Megalomania** (`2-3`, 4/6/0/0, `5G`) / ***The Midnight Carnival*** (Cont [C]: Hit discard 1 opp Gauge, else Draw 1 & Gauge): Expensive Speed-6 finisher; *Midnight Carnival* denies opponent Exceed/Cancel Gauge or refunds itself.
- **Counterplay:** Punish her R1–R2 commitment with *Focus* / *Grasp* / *Dust* (Ignore Armor destroys *Ultimate Fortissimo*'s 6 Armor!), and pressure her when *Hover Dash* is spent.

### 4.10 Jack-O (*by RegularGearface & D*)
- **Archetype & Gameplan:** Unique **Gauge-as-Continuous-Boost-Armory** specialist whose Character Action lets her play Continuous Boosts directly from hand/Gauge (uncancelable) and recur boosts back into Gauge—building an absurd stat/Advantage engine once her Gauge is stocked with Continuous Boosts!
- **Optimal Ranges:** **R1–R3** boosted brawling (*Servant Shout*, *Forever Elysion Driver*, *Chain of Chiron*), with R3–R6 poke/setup via *Iron Pumpkin* and *Throw Servant*.
- **Gauge, Force & Exceed (Critical Armory Rule):** **NEVER treat Jack-O's Gauge as fungible Force/Exceed fodder!** Cards in Jack-O's Gauge are her **live Boost Armory**. When paying Force or `2G` Exceed cost, **always burn non-Continuous / low-value cards (*Countdown*, *Cheer Servant On*, *Slash*, *Cross*, *Dive*)** and **protect stocked Continuous Boosts (*Let's Rock*, *Badass*, *Attack Command*, *Defend Command*, *Dopros*, *Juno*, *Faultless Defense*)**!
- **Mulligan:** Keep *Countdown* (*Summon Servant*), *Cheer Servant On* (*Perfection Can't Please Me*), *Throw Servant* (*Sweet Tooth*), and prime Continuous Boosts (*Let's Rock*, *Iron Pumpkin*).
- **Card & Boost Breakdown:**
  - **Iron Pumpkin** (`3-4`, 2/6/0/0) / ***Attack Command*** (Cont: `+1 SPD`; Hit: may add to Gauge): Fast R3–4 poke; *Attack Command* is a **reusable `+1 SPD` Gauge-armory staple**!
  - **Countdown** (`0`, 1/2/3/4) / ***Summon Servant*** (Inst [C]: Add a card from discard to Gauge): Rarely struck; *Summon Servant* is a cancelable Armory loader that pulls spent Continuous Boosts straight into Gauge!
  - **Servant Shout** *(guide: Servant Shoot)* (`1`, 5/4/0/0) / ***Dopros*** (Cont: `+0~1 RNG`, Draw 1): Hard-hitting R1 attack; *Dopros* gives range extension + card draw from Gauge.
  - **Throw Servant** (`2-6`, 3/2/0/6) / ***Sweet Tooth*** (Cont: Retreat 2; Hit: Draw 1 + add hand card to Gauge): Guard-6 ranged brick; *Sweet Tooth* spaces safely and loads your Gauge Armory.
  - **Chain of Chiron** (`2-3`, 3/5/0/0) / ***Defend Command*** (Cont: `+1 POW, +2 ARM`; After: lose Armor, may add to Gauge): Solid midrange attack; *Defend Command* is a **reusable `+1 POW / +2 ARM` Armory staple**!
  - **Forever Elysion Driver** (`1`, 6/4/0/0, `2G`) / ***Juno*** (Cont: `+1 SPD`, Hit: Advantage): Hard-hitting `2G` R1 finisher; *Juno* is a repeatable Speed + Advantage win condition once stocked in Gauge.
  - **Cheer Servant On** (`1-2`, 4/6/0/0, `3G`) / ***Perfection Can't Please Me*** (Inst: Add top 2 of deck to Gauge): Fast `3G` finisher; boost rapidly stocks Gauge for `2G` Exceed or Armory fuel.
- **Counterplay:** Use ***Ukemi*** (`Dive`) aggressively to strip her Armory boosts; deny her early Gauge-loading turns by rushing her down before her Continuous Boost loop stabilizes.

### 4.11 Ky Kiske (*by RegularGearface & Petersonian*)
- **Archetype & Gameplan:** Disciplined **shoto fundamentals + Cancel-movement specialist** whose Character Ability adds free micro-movement on Cancels—turning every cancelable Speed/Guard boost (*Holy Orders*, *Be Just or Be Dead*, *Hope*, *Badass*) into simultaneous spacing + stat breakpoints!
- **Optimal Ranges:** **R1–R3** versatile midrange (*Dire Eclat*, *Foudre Arc*, *Stun Dipper*, *Vapor Thrust*) + **R2–R6** fireball control (*Stun Edge*, *Sacred Edge*).
- **Gauge, Force & Exceed:** Cheap `2G` Exceed supercharges his Cancel engine—Exceed early once you can retain Gauge to keep canceling. *Stun Dipper* (*Hope*, Inst [C]: Add to Gauge) is a **free-Gauge Cancel bridge**!
- **Mulligan:** Keep *Stun Dipper* (*Hope*), *Vapor Thrust* (*Holy Orders*), *Stun Edge*, *Foudre Arc*, and *Slash*. Pitch *Ride the Lightning* / *Sacred Edge* (`4G`) unless planning to boost *Roar of the Spark* (Draw 2 [C]).
- **Card & Boost Breakdown:**
  - **Foudre Arc** (`1-2`, 4/4/0/3) / ***Shock State*** (Cont: Draw 1; Hit: `+1 POW`, Advantage): Reliable R1–2 pressure; *Shock State* snowballs Advantage cleanly.
  - **Vapor Thrust** (`1-2`, 3/5/0/0) / ***Holy Orders*** (Cont [C]: `+1 SPD`; After: Advantage): Fast DP/poke; ***Holy Orders*** is arguably Ky's best boost—cancelable `+1 SPD` + **unconditional After Advantage** (even if blocked/whiffed, as long as not stunned)!
  - **Stun Edge** (`2-6`, 3/3/0/5) / ***Be Just or Be Dead*** (Cont [C]: `+1 SPD`; After if opp stunned: Draw 1): Guard-5 fireball; *Be Just or Be Dead* gives cancelable Speed + draw on stun.
  - **Stun Dipper** (`1-2`, 4/5/0/0) / ***Hope*** (Inst [C]: Add this to Gauge): Fast low-poke; ***Hope*** is a **0-net-Gauge Cancel trigger** (play *Hope* → puts itself in Gauge → spend that Gauge to Cancel + trigger Ky's Cancel movement!).
  - **Dire Eclat** (`1-2`, 5/4/0/4) / ***Faith*** (Cont: `+1 SPD, +3 GRD`): Strongest non-Ultra R1–2 button (`5 POW / 4 GRD`); *Faith* creates huge defensive/mid-speed breakpoints.
  - **Ride the Lightning** (`1`, 6/1/2/6, `4G`) / ***Thunderseal*** (Cont [C]: `+0~1 RNG, +1 POW`): Armored R1 nuke; *Thunderseal* turns *Dire Eclat*/*Grasp*/*Sweep* into terrifying extended-range threats.
  - **Sacred Edge** (`2-6`, 5/6/0/0, `4G`) / ***Roar of the Spark*** (Inst [C]: Draw 2): Speed-6 full-screen finisher; *Roar of the Spark* is a cancelable Draw-2 reload that triggers Ky's Cancel movement!
- **Counterplay:** Punish Ky when he drops to `0` Gauge (his kit becomes honest shoto buttons); contest his R2–R3 midrange with *Dust* (Ignore Guard) and track his spent *Holy Orders* / *Hope*.

### 4.12 Leo Whitefang (*by RegularGearface & D*)
- **Archetype & Gameplan:** Unstoppable **Wild-Swing / Brynhildr Stance juggernaut** who cheats Exceed for `0` Gauge via ***Brynhildr Stance*** (`Gravierte Würde`), stacks his own deck with ***Stolz*** (`Eisensturm`), and obliterates opponents with multi-canceled Wild Swing stat stacks (*Hellfire* + *Badass* + *Roar of the Lion* / *Bared Fangs*).
- **Optimal Ranges:** **R1–R2** (optimal Wild Swing density across *Blitzschlag*, *Eisensturm*, *Kahn Schild*, *Zweites*, *Sweep*, *Focus*, *Cross*).
- **Gauge, Force & Exceed:** **NEVER spend `2G` to Exceed manually if you can find *Gravierte Würde* (*Brynhildr Stance*)!** *Brynhildr Stance* Exceeds for FREE, adds itself to Gauge, AND gives you another action—save your Gauge for Cancels (*Pride*, *Stolz*, *Hail to the King*, *Hellfire*)!
- **Mulligan (Critical Reverse + Key-Piece Rule):**
  1. **Hunt *Gravierte Würde* (*Brynhildr Stance*) and *Blitzschlag* (*Pride*)** aggressively.
  2. **KEEP *Block* (and whiff-prone R1 cards like *Grasp*/*Dive*) IN HAND** so they are NOT sitting in your deck to brick Wild Swings!
- **Card & Boost Breakdown:**
  - **Gravierte Würde** (`2-6`, 5/2/0/5) / ***Brynhildr Stance*** (Inst: Exceed free, Gauge this, take another action): **Most important boost in Leo's deck**—instant free Exceed + Gauge + tempo!
  - **Eisensturm** (`1-2`, 5/3/1/4) / ***Stolz*** (Inst [C]: Draw 2; may place 1 card from hand on top of deck): Armored DP; ***Stolz*** is Leo's combo-enabler—stack your best attack on top of your deck, Cancel into *Hellfire*/*Roar of the Lion*/*Bared Fangs*, and guarantee a rigged Wild Swing!
  - **Blitzschlag** (`1-3`, 5/4/0/0) / ***Pride*** (Inst [C]: Adv/Ret 1 or 2): Great R1–3 Wild Swing hit; *Pride* is cancelable spacing to keep opponents in R1–R2.
  - **Kahn Schild** (`1-2`, 3/1/0/6) / ***Hail to the King*** (Cont [C]: Stun Immunity, Draw 2): High-Guard defensive brick; *Hail to the King* is cancelable Stun Immunity + Draw 2!
  - **Zweites Kaltes Gestöber** (`1-2`, 3/5/0/0) / ***Hellfire*** (Cont [C]: `+1 POW, +1 SPD`, reveal hand): Fast R1–2 hit; *Hellfire* is pure cancelable stat-stacking (revealing hand doesn't hurt when you're Wild Swinging!).
  - **Leidenschaft des Dirigenten** (`1-2`, 6/0/0/0, `3G`) / ***Roar of the Lion*** (Cont: Wild Swings `+2 POW`; Now: Strike): **Primarily boosted** to turn stacked/raw Wild Swings into 7–8 POW monsters!
  - **Stahlwirbel** (`2-8`, 6/0/0/0, `4G`) / ***Bared Fangs*** (Cont: Wild Swings `+2 SPD`; Now: Strike): **Primarily boosted** to make Wild Swings outspeed nearly everything!
- **Counterplay:** Zone Leo at R4+ (where his Wild Swings whiff heavily), *Ukemi* (`Dive`) his *Hail to the King* / *Hellfire* if uncanceled, and punish him hard before *Brynhildr Stance* flips him.

### 4.13 May (*by RegularGearface & D*)
- **Archetype & Gameplan:** High-damage **R1–R2 dolphin-rushdown powerhouse** with explosive card-cycling (*Arisugawa Sparkle* / *Goooo!*, *Overhead Kiss* / *Gatling*), massive Guard/Power boosts (*Relentless*), and immediate Strike threat on Exceed (`3G`).
- **Optimal Ranges:** **R1–R2** crush zone (*Totsugeki!*, *Mr. Dolphin*, *Anchor Swing*, *Overhead Kiss*, *Goshogawara*).
- **Gauge, Force & Exceed:** Exceed (`3G`) lets May **Strike immediately on flip**—use Exceed as a surprise tempo burst at R1–R2 when your hand is loaded! Save Gauge for *Blue Water, Blue Sky* and *Badass* cancels too.
- **Mulligan:** Keep *Mr. Dolphin* (*Energetic*), *Totsugeki!* (*Relentless*), *Anchor Swing* (*Blue Water, Blue Sky*), *Slash* (*Dash*), and *Arisugawa Sparkle* (*Goooo!*) if holding awkward hands.
- **Card & Boost Breakdown:**
  - **Totsugeki!** (`1`, 4/5/0/0) / ***Relentless*** (Cont: `+1 POW, +4 GRD`): Signature fast dolphin rush; *Relentless* turns May's already-huge attacks into unstunnable nukes.
  - **Mr. Dolphin** (`1-2`, 4/4/0/0) / ***Energetic*** (Cont: `+1 SPD`, Now Advance 1): Workhorse dolphin pressure; *Energetic* closes space + boosts Speed cleanly.
  - **Anchor Swing** (`1-2`, 5/2/0/6) / ***Blue Water, Blue Sky*** (Cont [C]: `+1 POW`, Now Adv/Ret 2): `6 GRD` heavy swing; *Blue Water, Blue Sky* is May's ONLY cancelable Special boost—vital for unreactable spacing + damage!
  - **Overhead Kiss** (`1`, 4/3/0/0) / ***Gatling*** (Cont: Draw 2; Hit: Advantage): Command grab; *Gatling* refuels hand and sets up Advantage loops.
  - **Arisugawa Sparkle** (`2-4`, 3/4/2/3) / ***Goooo!*** (Inst: Discard hand, Draw 4, Strike): Midrange armored projectile; ***Goooo!*** is an insane panic/tempo reload when your hand is down to 1–2 weak cards (free Draw 4 + instant Strike!).
  - **Wonderful & Dynamic Goshogawara** (`1-2`, 4/5/0/0, `3G`) / ***Disaster of Passion*** (Cont: `+1 POW, +1 SPD`, Draw 1): Fast `3G` whale finisher; boost is pure stat + draw value.
  - **Great Yamada Attack** (`2-4`, 6/1/0/0, `3G`) / ***Chaaarge!*** (Inst: Close 3; may spend `{1}` to Strike): Huge R2–4 slam; *Chaaarge!* closes 3 spaces and converts `{1}` Force into an unreactable gap-close Strike!
- **Counterplay:** Keep May at R3–R4 where her non-cancelable boosts expose her to counter-strikes; respect her `3G` Exceed immediate-Strike threat and *Chaaarge!* at R4.

### 4.14 Millia Rage (*by RegularGearface & D*)
- **Archetype & Gameplan:** Hyper-mobile **okizeme / cross-up / Advantage snowballer** whose Character Ability grants free micro-movement/draw/Advantage rewards and whose kit features the highest density of cancelable movement/Speed boosts in GGST (*Kapel*, *Mirazh*, *Turbo Fall*, *The Spider's Thread*, *Lust Shaker*).
- **Optimal Ranges:** **R1–R2** blender; constantly crosses over opponents with *Kapel* (`Tandem Top`) and *Dive* to dodge counterattacks and steal Advantage.
- **Gauge, Force & Exceed:** Needs `3G` Exceed to unlock full blender mode, balanced against constant `1G` Cancels. **Crucial trick:** ***Kapel*** (`Tandem Top`, Inst [C]: Adv/Ret 2; if you Advance *past* opponent, Draw 1 and **return *Tandem Top* to hand**!) gives infinite cross-up recycling + draw as long as you have Gauge to Cancel!
- **Mulligan:** Keep *Tandem Top* (*Kapel*), *Low Kick* (*Mirazh*), *Iron Savior* (*Turbo Fall*), *Bad Moon* (*Lust Shaker*), and *Slash*.
- **Card & Boost Breakdown:**
  - **Low Kick** (`1`, 2/7/0/0) / ***Mirazh*** (Inst: Advance 1, Draw 1, take another action): Speed-7 check; ***Mirazh*** is a **0-Gauge Cancel** (free Advance 1 + Draw 1 + action!).
  - **Tandem Top** (`2-4`, 3/4/0/4) / ***Kapel*** (Inst [C]: Adv/Ret 2; if Advanced past opp, Draw 1 & return to hand): Midrange Guard-4 disc; ***Kapel*** is Millia's signature repeatable cross-up engine!
  - **Bad Moon** (`1`, 4/6/0/0) / ***Lust Shaker*** (Cont [C]: Draw 1; Hit spend up to `{3}` for `+1 POW` & Push 1 each): Fast R1 overhead; *Lust Shaker* converts surplus hand cards into massive lethal damage + push.
  - **Iron Savior** (`1-2`, 5/2/0/5) / ***Turbo Fall*** (Cont [C]: Before Adv/Ret 1; Hit: Advantage): Guard-5 heavy hit; *Turbo Fall* grants mid-strike micro-spacing + Advantage snowball.
  - **Swing Braid** (`1-2`, 3/5/0/0) / ***The Spider's Thread*** (Cont [C]: `+1 SPD`, may Pull 1): Reliable fast poke; boost pulls opponents into R1 blender with `+1 SPD`.
  - **Septem Voices** (`2-4`, 4/5/0/0, `2G`) / ***Writhe In Pain*** (Cont [C]: `+1 POW`; Hit Push/Pull 1 & opp discards 1 random): Cheap `2G` midrange threat; boost disrupts opponent hands cleanly.
  - **Winger** (`1-2`, 5/5/0/0, `3G`) / ***Love The Subhuman Self*** (Cont [C]: `+1 SPD`; Hit Draw 1 or Advantage): Fast `3G` finisher; boost gives cancelable Speed + Advantage loop.
- **Counterplay:** Millia's raw damage per hit is modest without *Lust Shaker* or stacked boosts—use high-Guard/Armor bricks (*Focus*, *Sweep*, *Block*) to halt her Advantage chains and punish her fragile HP pool.

### 4.15 Nagoriyuki (*by RegularGearface & migohunter*)
- **Archetype & Gameplan:** Explosive **frontside rushdown god on a self-destruct clock**. Every Special triggers his Cleanup draw/discard ability (accelerating him rapidly toward reshuffle). Upon reshuffle he **Exceeds automatically (`0G` cost)**—which **invalidates ALL Specials** and makes his Normals **lose all Armor and deal 2 unpreventable self-damage** for a modest `+1 POW` bump!
- **Key Metric:** Do NOT obsess over "delaying Exceed as long as possible"—the true metric is **"how big a life lead do I hold when I Exceed?"** Use your absurdly strong frontside Specials (*Kirioroshi*, *Shizuriyuki*, *Kamuriyuki*, *Zarameyuki*) aggressively to build a massive life lead + Gauge war chest before reshuffle, then close out with Exceed-mode EX Normals + *Wasureyuki* + *Honour*/*Badass*/*Drawing Stance*/*Fukyo*!
- **Optimal Ranges:** **R1–R3** frontside slaughter; **R1–R3** Exceed mode (no R5+ reach except risky *Zansetsu* or *Drawing Stance*!).
- **Gauge, Force & Exceed Preparation:**
  - **Start preparing for Exceed LATE in Deck 1:** Keep key Normals (*Slash*, *Dust*, *Sweep*, *Grasp*, *Focus*) in hand and flush Normals out of Gauge before reshuffle so you aren't stranded with only invalid Specials!
  - Always pay the full `{2}` Force kicker on *Kirioroshi* (`7 POW` Ignore Armor!) and *Shizuriyuki* (massive draw) when landing them; be selective paying on *Zarameyuki* (don't pull yourself into a *Sweep*/*Focus*).
  - Bank Gauge for Exceed-mode Cancels (*Fukyo*, *Drawing Stance*, *Dash*, *Area Shift*, *Badass*) and `3G` *Wasureyuki* (still legal in Exceed!).
- **Mulligan:** Keep *Kirioroshi*, *Shizuriyuki* (*Fukyo*), *Kamuriyuki*, *Zarameyuki*, and *Slash*/*Cross*. Pitch *Zansetsu* and low-impact filler.
- **Card & Boost Breakdown:**
  - **Kamuriyuki** (`1`, 4/5/0/0) / ***What Do You Fight For?*** (Inst: Return a card from discard to hand): Better *Slash* on frontside (closes + Advantage + Special card draw); boost recurs crucial Normals/boosts in Exceed mode!
  - **Kirioroshi** (`1-2`, 4/4/0/0 → 7 POW Ignore Armor w/ Force) / ***Honour*** (Cont: `+1 POW, +1 ARM`; Now: Strike face-up): Centerpiece frontside killer; *Honour* turns Exceed-mode EX *Slash*/*Dive* into Sweep/Focus-stunning finishers!
  - **Shizuriyuki** (`1-3`, 3/3/0/5) / ***Fukyo*** (Inst [C]: Adv/Ret 2, Draw 2, Discard 1): Safe R1–3 hand-refiller; ***Fukyo*** is Nago's #1 Special boost—cancelable 2-space movement + loot, essential to avoid getting zoned in Exceed mode!
  - **Zarameyuki** (`2-5`, 5/2/0/6) / ***Drawing Stance*** (Cont [C]: `+0~2 RNG, -2 SPD`, Hit Draw 1): Opening projectile / Cross-catcher; *Drawing Stance* creates R3 *Grasp* / R1–5 *Sweep* / R4 *Kirioroshi* in Exceed/anti-zoner spots (always cancel!).
  - **Bloodsucking Universe** (`1`, 4/4/0/0) / ***Disciplined*** (Cont: `+1 SPD`; may spend `{1}` to discard another Boost): Command grab that slows deck-out slightly; *Disciplined* strips opponent stat boosts while adding `+1 SPD`!
  - **Wasureyuki** (`1-2`, 5/6/0/4, `3G`) / ***Nightless*** (Inst [C]: Add up to 3 hand cards to Gauge): Safe Speed-6 Ultra that **does NOT trigger Cleanup draw AND stays legal in Exceed mode**!
  - **Zansetsu** (`3-6`, 0/3/0/0, `4G`) / ***Crawl*** (Cont: `+0~1 RNG`, Hit: Advantage): Desperation Exceed-only revert (note: reverting is a `Before` trigger—doesn't have to hit); ***Crawl*** is a premier pressure boost enabling R3 *Kirioroshi* / R2 *Grasp*!
- **Counterplay:** Evasion (*Cross*, *Dive*) wrecks frontside Nago (he whiffs, gets no Gauge, AND still burns his deck clock!). Push him to reshuffle at life parity, then kite him out of R1–3 while his Normals bleed him dry.

### 4.16 Potemkin (*by RegularGearface & D*)
- **Archetype & Gameplan:** Implacable **R1 grappler mixup juggernaut** ("walk forward, be big"). Content to lose early strikes to force the opponent into **one R1 mixup** (*Potemkin Buster* vs. *Garuda Impact*, backed by *Slash*/*Sweep*/*Dust*), which deals 2–3 strikes' worth of damage—especially after `4G` Exceed doubles his R1 initiation bonus!
- **Optimal Ranges:** **R1** (his Innate ONLY triggers when **initiating at R1**, and stays active even if opponent *Crosses* mid-strike!). R2–R3 are neutral transition zones where he often Wild Swings on defense.
- **Capital-Case "Potemkin Neutral Game":** Instead of paying Force for raw `Move` actions, walk forward 1 space at a time using passive threat/battery boosts—***Steadfast*** (`Slide Head`), ***Engage*** (`Heat Knuckle`), ***Burly Heart*** (`Heavenly Potemkin Buster`), ***Armor-Clad Faith*** (`Giganter Kai`), and ***Faultless Defense*** (`Dust`). Each forces the opponent into a Lose-Lose dilemma: either strike into your massive Armor/Guard (draining their hand so they run out of answers at R1!) OR pass and hand you free Gauge + closer distance!
- **Gauge, Force & Exceed:** **Conserve Gauge for `4G` Exceed** (which also includes 2 spaces of closing movement!). Don't waste Cancels early—save Cancels for lethal kills (*Megatona Furioso* + *Badass* + Exceed *Slash*/*Buster*).
- **Mulligan:** Keep *Slide Head* (*Steadfast*), *Hammer Fall*, *Slash* (*Dash*), *Dive*, *Faultless Defense* (`Dust`), and any `Close 1` neutral boosts. **Pitch payouts early** (*Potemkin Buster*, *Garuda Impact*, *Badass*, *Area Shift*, *Megatona Furioso*, *Grasp*, *Block*)!
- **Card & Boost Breakdown:**
  - **Potemkin Buster** (`1-2`, 6/3/0/3) / ***F.D.B.*** (Cont [C]: R4+ attacks don't hit you; start of turn Gauge): Iconic R1 command grab (immune to *Grasp*, armors *Assault*, stuns *Sweep*/*Focus* in Exceed). Keep copies live—rarely EX it; only boost *F.D.B.* if horribly zoned.
  - **Garuda Impact** (`1-2`, 5/4/0/0) / ***Kara Cancel*** (Inst [C]: Close 1, Draw 1): Catches *Dive* (which beats *Buster*), stuns it, gains Advantage → *Potemkin Buster* next turn = win! Use *Kara Cancel* only when it puts you at R1 with another threat ready.
  - **Mega Fist** (`1`, 3/5/0/0) / ***Megatona Furioso*** (Cont [C]: `+1 POW`, Ignore Armor): Default R3 defensive option (pairs with *Steadfast*/*Burly Heart*). ***Megatona Furioso*** is a game-ending cancelable Ignore-Armor kill combo (`~10 HP` is lethal range!).
  - **Slide Head** (`1-8`, 0/2/1/4) / ***Steadfast*** (Cont: Initiating `+1 SPD`, else `+4 GRD`; Close 1): Full-screen Gauge + `After: Close 2` tool; *Steadfast* is core Potemkin Neutral Game!
  - **Heat Knuckle** (`1-2`, 5/1/0/5) / ***Engage*** (Cont: Close 1; start of turn Gauge): Safe R1 initiation filler / R5 intentional whiff-pull; *Engage* is pure Potemkin Neutral Game Gauge generation.
  - **Hammer Fall** (`1`, 2/3/1/3) / ***Huge*** (Cont [C]: `+0~1 RNG`, Hit Push/Pull 1): Armored 3-space movement attack; *Huge* makes R3 *Buster* / R3 *Garuda Impact* terrifying without even needing to Cancel!
  - **Heavenly Potemkin Buster** (`1`, 11/0/0/7, `4G`) / ***Burly Heart*** (Cont: Init `+2 POW`, else `+3 ARM`; Close 1): Rarely struck (too easy to whiff/Dive); ***Burly Heart*** is Potemkin's scariest boost (`+3 ARM` = an extra strike of life, or `+2 POW` lethal) — **boost almost every time!**
  - **Giganter Kai** (`2-4`, 4/1/3/4, `2G`) / ***Armor-Clad Faith*** (Cont: `+4 ARM`, Close 1): Best R4+ Ultra (nearly unstunnable + `After: Advantage`—if they *Dive* it, they land at R1 on YOUR turn!). *Armor-Clad Faith* buys massive life/time.
- **Counterplay:** Never let Potemkin initiate at R1; win multiple clean exchanges early; preserve *Dive* and *Cross* for his corner setups; read whether he's favoring *Buster* or *Garuda Impact*.

### 4.17 Ramlethal Valentine (*by RegularGearface & D*)
- **Archetype & Gameplan:** Resource-driven **range-extension control & recursion specialist** whose Character Ability lets her spend Force after setting an attack to extend its range (`+1` Range, plus `+1 POW` in `3G` Exceed)—breaking Speed curves at will (R2 *Grasp* beating *Sweep*, R4 *Slash*/*Dust*/*Sweep*, R1 *Sweep* catching *Cross*) and recurring exhausted threats via *Necessary Discrepancy* (`Mortobato`) and *Lucifero* (`Dauro`).
- **Optimal Ranges:** **R2–R4** zone of absolute control; weaker at R1 (escape via *Grasp*, *Cross*, *Diva of Despair*).
- **Gauge, Force & Exceed Economy:**
  - **Exceed (`3G`) early** when you need your first reload—its card-draw kicker equals a Gauge-funded Change Cards while upgrading your ability to `+1 POW` permanently.
  - **Force Budgeting Heuristic:** Keep at least **one reload boost** (*Delayed Explosion*, *Impose*, *Efficient*) + **one defensive card** (if initiating; if forced to choose, keep the reload and Wild Swing on defense!). Because her Specials overlap her Normals (*Bajoneto*≈R4 *Slash*, *Sabrobato*≈*Sweep*, *Agresa*≈R3 *Dust*), pitch redundant attacks confidently while protecting unique boosts (*Badass*, *Efficient*, *Delayed Explosion*) and EX candidates (*Sabrobato*, *Bajoneto*).
- **Mulligan:** Keep *Bajoneto*, *Agresa Ordono* (*Efficient*), *Erarlumo* (*Delayed Explosion*), *Grasp* (threaten R2 Speed-7!), and *Cross*/*Slash*. Pitch *Mortobato* early unless planning *Necessary Discrepancy* midgame.
- **Card & Boost Breakdown:**
  - **Bajoneto** (`2-4`, 3/5/0/0) / ***Brigadier Sword*** (Cont [C]: `+0~1 RNG`; Hit: Gauge): Core R4 opener/closer (bonus POW in corner; EX *Bajoneto* is lethal); *Brigadier Sword* stacks WITH her ability for `+2 RNG` and refunds Gauge on hit!
  - **Agresa Ordono** (`1-4`, 4/3/0/3) / ***Efficient*** (Cont: `+4 GRD`; spend up to `{2}` to draw 2 each): "Don't move" R4–5 complement to *Bajoneto*; ***Efficient*** (`{3}` total cards → draw 5 + `+4 GRD`) is Ram's default mega-reload!
  - **Sabrobato** (`1-2`, 4/2/0/5) / ***Impose*** (Inst [C]: Close 1, Draw 2): Backup *Sweep* (EX *Sabrobato* stuns *Focus* & *Sweep* in corner!); *Impose* is cancelable draw + positioning.
  - **Dauro** (`1`, 2/6/0/0) / ***Lucifero*** (Inst: Return a Special from discard to hand, Strike): R4 projectile-dodging defense; *Lucifero* recurs EX pieces or high-value boosts (*Efficient*, *Impose*) to play next turn!
  - **Erarlumo** (`1`, 3/5/0/0) / ***Delayed Explosion*** (Cont: Draw 2; Hit Push 1, if `<1` then `+2 POW`): Defensive *Slash* stand-in; *Delayed Explosion* beats Prepare on card sight AND lets R1 *Grasp* beat *Sweep* + gives `+2 POW` in corner!
  - **Calvados** (`1-5`, 4/1/1/5, `1G`) / ***Diva of Despair*** (Cont [C]: R1 Push 2; Hit: Gauge): Ultra-cheap `1G` engine Ultra (actually *builds* resources on initiation by pulling a Gauge from discard!); *Diva of Despair* is an unreactable R1 panic escape + 2-Force Ultra Gauge upgrade.
  - **Mortobato** (`1-2`, 4/7/0/0, `3G`) / ***Necessary Discrepancy*** (Inst: Return ALL cards from Gauge to hand, take another action): Expensive Speed-7 DP (usually replaced by R2 *Grasp*); ***Necessary Discrepancy*** is a massive recursion reload (note: leaves you at 0 Gauge so you can't Cancel immediately!).
- **Counterplay:** Pressure Ram at R1; represent risky R2 *Focus* reads against her *Grasp*; track her Force discards (information bleed!) and punish her immediately before/after a payout reload while her new hand is uncurated.

### 4.18 Sol Badguy (*by RegularGearface & D*)
- **Archetype & Gameplan:** Explosive **first-cancel brawler & corner-carry bully** whose Innate grants bonus stats/tempo on his **first Cancel each turn** (`+1 POW` / Exceed upgrades). Dominates R1–R2 through brutal mixups (*Wild Throw* vs. *Volcanic Viper* / *Fafnir* / *Dust* / *Sweep*) and cancelable gap-closers (*Free*, *Bandit Revolver*, *Flame of Corruption*).
- **Optimal Ranges:** **R1–R2** (especially pushing opponents into the corner for *Wild Throw* + *Tyrant Rave* / *Flame of Corruption* bonus Power!).
- **Gauge, Force & Exceed (Critical 4-Gauge Exceed & Single-Cancel Rules):**
  - **Single-Cancel Efficiency:** Sol's passive triggers on his **1st Cancel**—favor high-impact **1-Cancel turns** (`Boost → Cancel → Strike`) over burning multiple Cancels unnecessarily.
  - **The 4-Gauge Exceed Rule:** Because Exceed costs `3G` and Sol's Exceed form wants to Cancel immediately, aim to Exceed at **4 Gauge** (or `Boost → Cancel → Exceed` from 4 Gauge) so you aren't stranded at 0 Gauge after flipping!
  - Use *Outrage* (`Fafnir`, Inst: hand card → Gauge + take another action) to hit 4 Gauge or fund immediate Cancels without losing tempo!
- **Mulligan:** Keep *Fafnir* (*Outrage*), *Bandit Bringer* (*Free*), *Volcanic Viper* (*Bandit Revolver*), *Gun Flame* (*Rock You*), and *Slash*. Pitch *Heavy Mob Cemetery* (`3G`) early.
- **Card & Boost Breakdown:**
  - **Volcanic Viper** (`1-2`, 3/5/0/3; Init `+2 POW`, Def `+2 ARM`) / ***Bandit Revolver*** (Cont [C]: Close 1, Draw 1; Hit opp random discard): Sol's signature flexible DP/initiator (`5 POW` on offense, `2 ARM` on defense!); *Bandit Revolver* is cancelable gap-close + draw + disruption.
  - **Gun Flame** (`1-3`, 4/5/0/0) / ***Rock You*** (Cont [C]: Hit `+1 POW`, Draw 1; After if opp stunned: Advantage): Fast midrange fireball; *Rock You* snowballs Advantage on stun confirms.
  - **Night Raid Vortex** (`1`, 4/2/0/6) / ***Keep Yourself Alive*** (Cont [C]: `+2 ARM`, Draw 2): Guard-6 low-profile rush; *Keep Yourself Alive* is cancelable Armor + Draw-2 reload!
  - **Wild Throw** (`1`, 5/3/0/3, Ignore Armor, Movement Immune, Hit Pull 1 + Advantage) / ***Smell of the Game*** (Cont [C]: Hit `+1 POW`, Gauge): Corner-carry/Advantage command grab that demolishes *Focus*/*Block*! Protect at least 1 copy as a live R1 threat.
  - **Bandit Bringer** (`1`, 4/3/0/4) / ***Free*** (Inst [C]: Adv/Ret up to 2): Guard-4 jump-in; ***Free*** is Sol's #1 cancelable spacing tool (Adv/Ret 2 + triggers Sol's Cancel passive!).
  - **Fafnir** (`1-2`, 5/4/0/0) / ***Outrage*** (Inst: Add hand card to Gauge, take another action): Heavy R1–2 hitter; ***Outrage*** is a tempo-free Gauge builder (0-loss action that turns dead cards into Cancel/Exceed fuel!).
  - **Tyrant Rave** (`1-2`, 3/7/0/0, `2G`, Hit Push 2, `<2` → `+2 POW`) / ***Flame of Corruption*** (Cont [C]: Before Close 1, `<1` → `+2 POW`): Speed-7 corner finisher (`5 POW` in corner!); *Flame of Corruption* gives `+2 POW` at R1 or free Close 1 at R2!
  - **Heavy Mob Cemetery** (`1`, 5/3/0/3, `3G`, Init Close 3, Hit Draw 4) / ***Find Your One Way*** (Cont [C]: Hit `+1 POW`, Draw 2): Explosive R4 gap-closing Draw-4 Ultra; boost is cancelable damage + Draw 2.
- **Counterplay:** Starve Sol of Gauge (at 0 Gauge his Innate is offline); don't get cornered against *Tyrant Rave*/*Wild Throw*; punish predictable single-Cancel timings with *Focus*/*Sweep*/*Block* (unless *Wild Throw* is live).

### 4.19 Testament (*by RegularGearface & Polterghost*)
- **Archetype & Gameplan:** Hybrid **melee-augmented brawler + multi-fireball zoner + Gauge-recursion engine**. Because Exceed's engine favors advancing over retreating (especially in GGST with no Backstep), **Testament cannot zone full-time**—instead, they brawl capably in melee using their Character Ability (turning every Normal into a Grasp-like space-maker!), slip out to **R4+** for brief, lethal fireball windows (*Grave Reaper*, *Arbiter Sign Rising*, *Arbiter Sign Falling*), and infinitely recur *Sweep*/*Focus*/*Grasp* via *As a Matter of Course* (`Arbiter Sign - Rising`) and *Courtesy* (`Scythe Swing`).
- **Optimal Ranges:** **R4+** terrifying fireball wall (brief windows!); spends most of the game brawling at **R1–R3** looking for defensive *Grasp*/*Cross*/*Grave Reaper* space-makers to reopen R4+.
- **Gauge, Force & Exceed:** Cheap `2G` Exceed upgrades Normals with smooth draw—worth doing early when not immediately racing with *Calamity One* (`2G`) or Cancels (*Exe Beast*, *As a Matter of Course*, *Elegance*). **Control option bleed strictly:** Normals and Specials do NOT overlap—losing both copies of *Arbiter Sign Rising* lets opponents *Dive* freely, and losing *Sweep*/*Focus* collapses R1 defense!
- **Mulligan:** Keep *Grave Reaper* (*Exe Beast*), *Unholy Diver*, *Arbiter Sign Rising*, *Focus*, *Sweep*, *Grasp*. Avoid keeping *Nostrovia* (`4G`) early.
- **Card & Boost Breakdown:**
  - **Grave Reaper** (`1-5`, 4/4/0/0) / ***Exe Beast*** (Cont [C]: `+4 GRD`, Retreat up to 2): Dual-purpose fireball + R1/2 space-maker; ***Exe Beast*** is Testament's ONLY cancelable Retreat—almost always Cancel it to escape corners and launch fireballs!
  - **Arbiter Sign - Rising** (`3-6`, 3/5/0/0) / ***As a Matter of Course*** (Inst [C]: Return card from Gauge to hand, Gauge this): Fast anti-Dive fireball; ***As a Matter of Course*** is a **self-funding cancelable Gauge tutor** (pull back *Sweep*/*Focus* on demand, though watch out for opponent *Parry*!).
  - **Arbiter Sign - Falling** (`3-6`, 5/3/0/3, Ignore Armor) / ***Elegance*** (Cont [C]: `+1 SPD`; look at opp topdeck & may discard): Brutal Armor-ignoring fireball; ***Elegance*** pairs with *Scramble* (`Focus`) to peek the top card before deciding to Cancel, creating a guaranteed-win Reading!
  - **Scythe Swing** (`2-4`, 5/2/0/5) / ***Courtesy*** (Cont [C]: Cleanup if not stunned, return your attack to hand & Gauge this): Situational slow fireball (awful R1 blindspot); *Courtesy* loops *Sweep*/*Focus*/*Block* over and over!
  - **Unholy Diver** (`2-3`, 1/6/0/0) / ***Bloodstained Lineage*** (Cont: Adv/Ret 1; Hit `+1 POW`, Advantage): Dominant R3 defensive dodge that installs *Bloodstained Lineage* directly into play on opponent's turn!
  - **Calamity One** (`1-2`, 5/3/0/4, `2G`, Before Gauge recursion) / ***Possession*** (Inst: Strike; after opp sets & before reveal, Draw 1 or Advance 2): Corner-escape kick that recurs Gauge even if whiffed; ***Possession*** ("Schrödinger's Strike") is lethal at R4 because opponent must guard against BOTH R4 fireballs and R2/R1 normals!
  - **Nostrovia** (`3`, 6/5/0/0, `4G`) / ***Like a Weed, Naturally*** (Cont: `+0~1 RNG`; top of deck → Gauge; Retreat 1): Rarely struck (`4G`, narrow R3); boost upgrades Normals' reach while retreating (careful of accidentally gauging recursion pieces!).
- **Counterplay:** Rush Testament down into R1–2 melee; tax their hand until forced to Wild Swing (terrible R1 Wild Swing density!); hold *Dive*/*Dust* against their recurring *Sweep*/*Focus* loops; respect *Arbiter Sign Falling* first at R4+.

### 4.20 Zato-1 (*by RegularGearface & ReggiesWarOnEverything*)
- **Archetype & Gameplan:** Momentum-heavy **puppet snowballer** using **Eddie** to project range and staple **Hit: Advantage** onto Specials/Ultras! Plays Normals (especially on defense, or **empty *Cross* / empty *Sweep***!) to place Eddie without giving the opponent time to break formation, then chains Advantage turns with ***Negative Edge*** (`Invite Hell`) and ***Let Me Carve Your Way*** (`Sun Void`).
- **Optimal Ranges:** **R3–R4** midrange sweet spot with Eddie positioned adjacent to (or behind, for *Feel a Fear*) the opponent. Terrible R1 defense and terrible Wild Swings when Eddie is out!
- **Gauge, Force & Exceed:** Exceed (`2G`, removes Eddie placement range restriction, no kicker) is **optional**—skip Exceed in normal R3–4 brawls where Normals + *Negative Edge* place Eddie cleanly, and Exceed mainly in extreme-range zoning wars! Save Gauge for Cancels (*Negative Edge*, *Still in the Dark*, *Fly By Night*, *Badass*). Pitch *Amorphous*, *"Oppose"*, or *"That's a lot!"* for Force first.
- **Mulligan:** Keep *Invite Hell* (*Negative Edge*), *"Leap"*, *Cross* (T1 empty *Cross* sets Eddie aggressively!), *Sweep*, and *"That's a lot!"* (*Break the Law*). Pitch *Amorphous* (`4G`) early.
- **Card & Boost Breakdown:**
  - **"Leap"** (`1-3`, 4/5/0/0) / ***Vanish into Dark*** (Cont: `+1 SPD`, Place Eddie in your space, Adv/Ret 2): **Best attack by far** (at R3 beats every Normal + draws; from Eddie pushes to R5 + Advantage—recur constantly!). *Vanish into Dark* escapes R1 pressure and sets Eddie safely (not cancelable).
  - **Invite Hell** (`2-5`, 3/4/0/0, always from Zato) / ***Negative Edge*** (Inst [C]: Place Eddie in any space): **Most important boost**—ONLY cancelable way to place Eddie and Strike in the same turn, enabling 3-turn unbroken Advantage chains!
  - **"Pierce"** (`1`, 3/6/0/0) / ***Still in the Dark*** (Cont [C]: `+1 POW`, may Push 1): Great disruption from Eddie (makes narrow projectiles/jump-ins whiff!); *Still in the Dark* pushes opponents standing ON Eddie (R0 blindspot!) back into kill range!
  - **Damned Fang** (`1`, 4/3/0/0) / ***Drunkard Shade*** (Cont [C]: R4+ attacks don't hit you; start of turn Gauge): Mixup partner to *Pierce*/*Leap* (pulls into *Cross* setups); *Drunkard Shade* stalls scary zoners while generating Gauge.
  - **"Oppose"** (`0-1`, 0/2/2/5) / ***Fly By Night*** (Inst [C]: Adv/Ret 1; may add hand card to Gauge): Keeps Eddie on board + covers R0 (standing on Eddie!); *Fly By Night* self-funds its own Cancel for 1-space micro-adjustments.
  - **"That's a lot!"** (`2-4`, 5/3/0/4) / ***Break the Law*** (Cont: May spend `{1}` to Strike; After Adv/Ret 1–2): Prevents opponent *Cross* from Eddie R2; ***Break the Law*** grants `After` movement to reorder Eddie placement triggers (makes *Grasp* beat every Normal!).
  - **Amorphous** (`3`, 6/1/2/0, `4G`) / ***Feel a Fear*** (Cont: Strike; Hit if opp between Zato & Eddie, `+3 POW`): Usually boosted—turns sandwich Eddie setups (via *Negative Edge* / *Vanish* / *Grasp*/*Pierce* Push-Pull trigger ordering) into massive `+3 POW` blowouts!
  - **Sun Void** (`0-1`, 3/7/0/0, `2G`) / ***Let Me Carve Your Way*** (Cont: `+1 POW`; may spend `{2}` to return 2 Specials from discard to hand): Fast R0 blindspot poke; ***Let Me Carve Your Way*** loops *"Leap"*, *Negative Edge*, and *Break the Law* (**Trick:** spend 2 Specials currently in Gauge as the `{2}` cost to send them to discard and immediately recur them to hand!).
- **Counterplay:** Shift board spacing aggressively to strand Eddie out of position (forcing Zato onto weak defense / inconsistent Wild Swings); win raw stat-boost wars since Zato traded raw numbers for action compression.

---

## 5. First-Principles Game AI Analysis — What the Exceed AI Can Learn

Auditing all 20 guides directly against this repository's live AI code (`game/ai.js`, `game/ui.js`, `game/cards.js`, `src/ai/layer1/bayesian-updater.ts`, `native/src/lib.rs`, and `docs/exceed-ai-layer1..4*.md`) exposes **both concrete live bugs** and **high-leverage strategic blind spots**.

Following `HANDOFF.md` §4b's architectural invariant, every upgrade below is designed via **data-driven card/character primitives** rather than brittle `if (characterKey === ...)` scripts.

---

### 5.1 Immediate Bugs & Critical Blind Spots in Classic JS AI (`game/ai.js`, `game/ui.js`, `game/cards.js`)

#### 1. GGST Normal & Special Movement/Tech Boost Key-Mismatch Bug (`game/ai.js:1447–1478, 1555–1560`)
- **What Happens Today:**
  - `movementBoostReachableDist(cardKey, dist)` (`game/ai.js:1447–1459`) hardcodes `cardKey === 'cross'` (S1 Run) and `cardKey === 'assault'` (S1 Backstep).
  - `scoreBoostCardContextual` (`game/ai.js:1558`) hardcodes `if (card.key === 'dive') return scoreTechBoostCard(oppBoostsInPlay)`.
  - GGST Normals use keys `gg_slash` (*Dash*), `gg_cross` (*Area Shift*), `gg_dive` (*Ukemi*), `gg_focus` (*Scramble*), `gg_dust` (*Faultless Defense*), `gg_grasp` (*Let's Rock*), `gg_sweep` (*Badass*).
  - **Result:** For ALL 20 GGST fighters, *Dash*, *Area Shift*, *Ukemi*, AND every character's instant movement/tech boosts (*Free*, *Fukyo*, *Hover Dash*, *Microdash*, *Step Dash*, *Kapel*, *Pride*, *Kara Cancel*, *Exe Beast*, *Dogs on the Run*, *A Slow Waker*, *Disciplined*, *Love You*) completely bypass `scoreMovementBoostCard` and `scoreTechBoostCard`, scoring near `0` and getting dropped by `buildBoostCandidates`!
- **Concrete Fix (Data-Driven Primitive):**
  - Add declarative metadata fields on `card.boost` in `game/cards.js`:
    - `moveSpec: { kind: 'advance'|'retreat'|'close'|'push_pull'|'adv_or_ret', min: number, max: number }`
    - `discardsOppBoost: true` (covers `dive`, `gg_dive`, `bloodsucking_universe`, `at_the_ready`)
    - `forcesOppWildSwing: true` (`gg_focus`) — score proportional to `(oppBestHandStrikeEV - oppWildSwingEV)`!
    - `gaugeBattery: 'start_of_turn' | 'on_hit' | 'immediate'` (`gg_dust`, `gg_grasp`, `heat_knuckle`, `potemkin_buster`, `damned_fang`, `behemoth_typhoon_spin`) — score by `(marginalGaugeValue + defensiveTrapValue)`.
  - Replace hardcoded `cardKey` checks in `movementBoostReachableDist` and `scoreBoostCardContextual` with generic reads of `card.boost.moveSpec`, `card.boost.discardsOppBoost`, `card.boost.forcesOppWildSwing`, and `card.boost.gaugeBattery`.

#### 2. Broken Sol Badguy Boost Execution in `game/cards.js:814–865`
- **What Happens Today:** `volcanic_viper` (*Bandit Revolver*) and `heavy_mob_cemetery` (*Find Your One Way*) have `continuous: false` with `if (ctx.hitLanded)` inside `boost.resolve(ctx)`. Because `boost.resolve` fires at **boost-play time** (never during a Strike), `ctx.hitLanded` is always `undefined`—making both boosts silent no-ops for both humans and AI! `wild_throw` (*Smell of the Game*) similarly skips its Continuous `Hit: +1 POW`.
- **Concrete Fix:** Convert all three to `continuous: true` with `nowClose`/`nowDraw` + `hitRandomDiscard`/`statMods`/`toGaugeIfHitThisStrike` hooks matching `gg_grasp` (*Let's Rock*).

#### 3. Crippling `aiShouldCancel` Hard Reserve (`game/ui.js:1705–1709`) & Missing Cancel-Chain Lookahead (`game/ai.js:2099–2222`)
- **What Happens Today:**
  ```js
  aiShouldCancel(player) {
    const char = CHARACTERS[player.characterKey];
    const reserve = player.exceeded ? 1 : Math.max(1, char.exceedCost);
    return this.engine.gaugeCount(player) > reserve;
  }
  ```
  - **Fatal Failure Modes:**
    1. Sol (`exceedCost: 3`) at 3 Gauge **NEVER cancels**—shutting off his entire Innate passive!
    2. Potemkin (`exceedCost: 4`) at 4 Gauge **NEVER cancels** even for guaranteed lethal (*Megatona Furioso* + *Badass* → Strike)!
    3. Even when `gaugeCount > reserve`, `aiShouldCancel` fires **blindly** even when the AI has no lethal/high-value follow-up, OR cancels a trap boost (*Faultless Defense*, *Okizeme*) that was better left on board.
    4. `planThreeTurns` (`game/ai.js:2099–2222`) treats every Boost as ending the turn (`planApplyMyAction` increments turn and calls `planApplyOppTurn`), so the planner **cannot conceive** of `Dash → Cancel → Strike`, `Free → Cancel → Badass → Cancel → Strike`, `Hope → Cancel → Strike` (0-net-Gauge!), or `Boost → Cancel → Exceed` (Sol's 4-Gauge Exceed line)!
- **Concrete Fix:**
  - Add **Cancel-Chain Macro Actions** directly to `planCandidateActions` (`game/ai.js:2099`) whenever `st.gauge >= 1` and `b.card.boost.cancelable`:
    - `{ type: 'boost_cancel', uid: b.card.uid, _boost: b, followUp: 'strike' | 'exceed' | 'boost2' }`
    - In `planApplyMyAction`, apply the Boost state transition (mods + reposition + draw + net Gauge delta, accounting for self-refunding boosts like *Hope* or *Area Shift* cross-pull!), subtract `1` Gauge (plus any `onFirstCancelBonus` from `CHARACTERS[key]`), and **immediately** apply `followUp` **without** invoking `planApplyOppTurn` in between!
  - Store the chosen continuation plan on `ui` so `aiShouldCancel(player)` executes `plannedCancel === true` instead of a static `gauge > exceedCost` heuristic (with an emergency `certainLethal` override if the post-boost state unlocks lethal!).

#### 4. Static-Deck Wild Swing Sampling Bug (`game/ai.js:802–823`)
- **What Happens Today:** `wildSwingExpectedValue` samples uniformly from `deckKeysForCharacter(myCharacterKey)` (the static 30-card starting deck) instead of the AI's **actual remaining `me.deck`** (which is 100% legal/deducible from public zones + own hand!).
- **Why the Guides Prove This Matters:**
  - **Leo** and **I-No** actively hold *Block*/*Grasp*/*Dive* in hand specifically to purge them from the deck, and Leo uses *Stolz* (`Eisensturm`) to **put a known card on top of his deck**! Sampling the static full deck makes the AI completely blind to stacked decks and thinned high-EV Wild Swing decks!
  - **Zato-1** has terrible Wild Swings when Eddie is out, and **Faust** must track how many movement boosts (*Dash*, *Area Shift*, *Hammer*, *Alone Infection*) remain in `me.deck` before using his Character Action!
- **Concrete Fix:** Pass the actual remaining `me.deck` multiset (and exact `me.deck[top]` if known via *Stolz* / *Idealism*!) into `wildSwingExpectedValue` and `scoreCharacterAction` for Faust.

#### 5. Blind Opening Mulligan (`game/ai.js:1587–1614`)
- **What Happens Today:** `scoreMulliganCard` only sums `pow*1.0 + spd*0.6 + arm*0.8 + grd*0.5 + span*0.4 - (ultra ? 3 : 0)`.
- **Guide-Driven Failures:**
  - Always ditches *Block* for **Leo** & **I-No** (exact opposite of Reverse Mulligan!).
  - Ditches *Cheap Shot* (`pow: 0, ultra: -3`) for **Happy Chaos** despite *Super Focus* being his #1 mulligan keep!
  - Ditches *Gravierte Würde* (*Brynhildr Stance*) or *Slash* (*Dash*) because it ignores Boost utility completely!
  - Keeps *Potemkin Buster* / *Garuda Impact* for **Potemkin** instead of early closing tools (*Slide Head*, *Hammer Fall*, *Dash*)!
- **Concrete Fix:** Extend `scoreMulliganCard(card, characterMeta, hand)` to read declarative character/card tags:
  - `wildSwingDeckPurge: true` (Leo, I-No) → invert score on `alwaysMiss` (*Block*) and narrow R1-only whiff cards so they are **kept** in hand.
  - Add `+boostEarlyValue` (zero-Force movement, self-gauging *Super Focus* / *Hope* / *Outrage*, free-Exceed *Brynhildr Stance*, *Slide Head*).
  - Add **hand range-diversity bonus** (critical for Faust, valuable for everyone) and **early-range reachability check** (penalize R1-only payouts on turn 1 for slow walkers like Potemkin).

#### 6. Fungible Force/Gauge Picker (`game/ui.js:1715–1738`) Destroys Jack-O's Armory, Happy Chaos's Sealed Engine, and Last-Copy Mixups
- **What Happens Today:** `pickForceUidsForTarget` simply loops `twos` (all Ultras) then `ones` (hand + gauge in raw array order) with **zero valuation** of what is being destroyed!
- **Concrete Failures Exposed by Guides:**
  - **Jack-O:** Burns stocked Continuous Boosts (*Attack Command*, *Defend Command*, *Let's Rock*, *Juno*, *Badass*) from Gauge to pay Move/Exceed costs instead of burning instant/non-boost cards (*Countdown*, *Cheer Servant On*, *Slash*).
  - **Happy Chaos:** Always pitches `2`-Force Ultras FIRST (`for (const c of twos)`!), permanently sending his `1G` Ultras to Discard instead of letting them hit the **Sealed Area**!
  - **All Characters (Last-Copy Mixup Bleed):** Pitches the last remaining live copy of a mixup cornerstone (*Wild Throw*, *Grasp*, *Sweep*, *Focus*, *Arbiter Sign Rising*, *Potemkin Buster*) while keeping duplicate filler!
- **Concrete Fix:** Route `pickForceUidsForTarget` through a **Marginal Retention Value (MRV) cost** (already architected in `native/src/lib.rs:184` `choose_force_payment`!) where:
  - `discard_cost(card)` includes:
    1. **Last-Copy Mixup Premium:** `+1.8` if this is the last copy in `hand + deck` of a unique role (Speed `≥6` check, Ignore Armor, `GRD ≥5` defense, or R4+ projectile) AND the opponent still has unspent counters to the other half of the mixup.
    2. **Jack-O Gauge-Armory Premium:** If `char.gaugeIsBoostArmory && card.zone === 'gauge' && card.boost?.continuous`, add `+3.5` to `discard_cost`.
    3. **Happy Chaos Ultra-Discard Penalty:** If `char.sealsUltras && card.type === 'ultra' && !isLethalEmergency`, add `+4.0` to `discard_cost` (never pitch recoverable `1G` Ultras to Discard as Force unless preventing immediate lethal or securing `certainLethal`!).

#### 7. Fixed `w.exceeded = 2.5` & Blind Exceed Timing (`game/ai.js:1796, 1803, 2123`)
- **What Happens Today:** `PLAN_CONFIG.w.exceeded = 2.5` and `w.canExceed = 1.0` reward Exceeding unconditionally for every character.
- **Concrete Failures:**
  - **Nagoriyuki (`exceedCost: 0`):** Exceeding is a **major penalty** (loses Specials, takes 2 unpreventable damage per Normal)! In fact, `planEvaluate` should penalize low `deck` count when `!st.exceeded && char.exceedOnReshuffleIsPenalty` and reward **preserving Normals in hand** when `st.deck <= 5`!
  - **Sol / Happy Chaos (4-Gauge Rule):** Exceeding at exactly `3G` (leaving `0G`) strands Sol without his Cancel passive and strands Happy Chaos unable to fire his newly recovered `1G` Ultras! Add `char.preferredExceedReserveGauge = 1` (and for Happy Chaos, scale Exceed value by `sealedUltrasCount >= 3`)!
  - **Optional Exceeds (Anji, Giovanna, Zato-1, I-No at `≤10 HP`):** Discount `w.exceeded` dynamically when `oppLife <= 10` (short remaining horizon where `3G` spent on 3 Cancels out-damages a passive Exceed mode!).

#### 8. Character-Mechanic Micro-Policy Upgrades (`game/ai.js:2440–2520`, `game/ai.js:991–1175`)
- **Baiken Hand-Size Feathering (`≤3` on reveal):** Add a `handSizeThreshold` bonus in `planEvaluate` when `char.lowHandThreshold === 3` and `st.hand <= 4` (so setting an attack drops to `3`, or playing *Deadeye*/*Momentary Life* drops directly to `≤3` while gaining Gauge!).
- **Faust Action Scorer (`game/ai.js:2503`):** Currently returns near-flat `0.1`! Score Faust's Character Action dynamically using:
  - `(handRangeCoverageScore)` across R1–R5 (high when holding diverse ranges like *Thrust* + *Grasp* + *Sweep*),
  - `expectedTopdeckValue(me.deck)` computed from actual remaining cards in `me.deck` (high when *Trumpet*, *Afro*, *Hammer*, *Badass*, *Dash* remain dense; low if *Bomb* would kill low-HP Faust!).
- **Anji Spend-`{1}` Breakpoint Policy:** Evaluate `evalMatchup(card with -1 SPD, +2 GRD [+2 ARM if exceeded]) - evalMatchup(base card)` minus `{1}` Force MRV—never spend on Speed-6/7 pokes (*Grasp*/*Cross*) where `-1 SPD` loses ties, and ALWAYS spend when `+2 GRD` flips stun survival against opponent's likely Speed 4–6 responses.
- **Intentional Whiff-Dodge Credit (Chipp / Zato-1 / Potemkin *Heat Knuckle* / Ram *Dauro*):** Currently `evalMatchup` rewards dealing damage and penalizes missing without crediting **"forced an opponent's invested/narrow-range attack to whiff while improving board state (placing Eddie / dodging projectile / pulling opponent closer)"**. Ensuring `evalMatchupDetail` evaluates post-strike `oppDmg === 0` + `resultingDist` + `eddiePlaced` cleanly unlocks empty *Cross* (Zato), *Dauro* dodge (Ram), and Chipp whiff-evasions.

---

### 5.2 Structural Upgrades for the Modern 4-Layer Architecture (`src/ai/layer1/*`, `native/src/*`, `docs/exceed-ai-layer1..4*.md`)

| Layer | File / Doc | What Is Missing Today | Concrete Upgrade Inspired by GGST Guides |
| :--- | :--- | :--- | :--- |
| **Layer 1: Belief Engine** | `src/ai/layer1/bayesian-updater.ts` | Only 4 tells + generic `boost_played` (lines 400–423) which blindly penalizes in-range attacks whenever ANY boost is played. | **Add 4 GGST-specific Bayesian Tells & Fix `boost_played`:**<br>1. **Non-Canceled Trap/Battery Boost Tell:** When opponent plays a passive Gauge-battery/defensive boost (*Faultless Defense*, *Let's Rock*, *Steadfast*, *Tension Rush*, *Okizeme*) and passes, do **NOT** penalize their defensive/counter cards (*Sweep*, *Mega Fist*, *Tempestade*, *Focus*)—instead **boost** log-weights of high-value defensive counters!<br>2. **Declined-Cancel Tell:** Opponent plays a cancelable Boost while holding `≥1` Gauge and declines to Cancel → downweight immediate lethal/in-range combo finishers OR upweight Exceed-saving (when near `exceedCost`).<br>3. **Cancel-Into-Strike Commitment Tell:** Opponent spends `[1]` Gauge to Cancel a positional/Speed boost (`+1 SPD`, `Adv/Ret`) → sharply upweight cards whose range/Speed breakpoint matches the *post-boost* state.<br>4. **Reverse-Mulligan / Wild-Swing Prior (Leo/I-No):** Do not treat *Block* absence in early strikes as evidence it's in deck—condition deck-vs-hand occupancy priors on Wild-Swing archetypes holding *Block*/*Grasp* in hand! |
| **Layer 2: Strike Resolver** | `docs/exceed-ai-layer2-strike-resolver.md`, `native/src/lib.rs` (`solve_zero_sum_cfr`) | Payoff matrix assumes static post-reveal cards and fixed trigger ordering. | **Include Mid-Strike Micro-Decisions & Trigger Ordering in Payoff Rows:**<br>- Split rows for **Anji** (`Card` vs. `Card + Spend {1} for -1 SPD/+2 GRD`), **Ramlethal** (`Card` vs. `Card + Spend {1} for +1 RNG`), **Nagoriyuki** (optional `{2}` Force kickers), and **Zato-1** (`After` trigger ordering on *Cross* / *Break the Law* to pick Eddie's exact space + *Feel a Fear* sandwich).<br>- Score **Information/Setup Utility** inside non-terminal payoffs (e.g., Zato placing Eddie via empty *Cross* or *Unholy Diver* installing *Bloodstained Lineage* on defense) so CFR mixes intentional setup/whiff-dodges at Nash equilibrium. |
| **Layer 3: Neutral IS-MCTS** | `docs/exceed-ai-layer3-neutral-ismcts.md`, `native/src/lib.rs` (`select_puct`, `choose_force_payment`) | No Cancel-chain macro actions; `ForcePruner` lacks Jack-O Armory, Happy Chaos Seal-vs-Discard, and Last-Copy preservation. | **1. Atomic Cancel-Chain Edges in IS-PUCT:** Represent `Boost(b) → Cancel → Action(a)` (capped at depth 2) as single macro-edges with availability-normalized PUCT (`select_puct`), preventing opponent-turn interleaving bugs.<br>**2. Unified MRV `ForceCard.discard_cost`:** Feed exact Jack-O Gauge-Armory, Happy Chaos Ultra-Seal, and Last-Copy Mixup costs into `native/src/lib.rs:184` `choose_force_payment` DP solver.<br>**3. True Remaining-Deck Determinization for Own Wild Swings:** Sample own Wild Swings from actual `me.deck` (exact topcard if *Stolz*-stacked) instead of static deck pool. |
| **Layer 4: Meta-Learning** | `docs/exceed-ai-layer4-meta-learning-roadmap.md` (`StateEncoder`) | Planned state features omit GGST-critical thresholds and non-fungible zone structure. | **Add 7 Mandatory GGST State-Encoder Features:**<br>1. `gauge_minus_exceed_cost` (captures 4-Gauge Exceed threshold for Sol/Happy Chaos).<br>2. `gauge_continuous_boost_count` (captures Jack-O Armory power).<br>3. `sealed_ultras_count` (captures Happy Chaos Exceed payoff window).<br>4. `hand_at_or_below_3_after_play` binary flag (captures Baiken feathering).<br>5. `deck_remaining_move_boost_ratio` & `deck_remaining_normals_ratio` (captures Faust Action EV & Nagoriyuki pre-reshuffle Normal survival).<br>6. `own_last_copy_threat_count` & `opp_remaining_counters_vector` (mixup redundancy).<br>7. `first_cancel_available_this_turn` (captures Sol passive & Ky Cancel-movement). |

---

### 5.3 Implementation Risks & Practical Failure-Mode Mitigations

| Risk / Real-Practice Failure Mode | Root Cause | Concrete Mitigation |
| :--- | :--- | :--- |
| **1. Branching Explosion from Unlimited Cancels** | GGST rules allow unlimited Cancels per turn; naive expansion creates $O(B^k \cdot A)$ nodes per turn, blowing the browser 50–150ms latency budget. | Cap macro-chain depth at `maxCancels = 1` by default, allowing `maxCancels = 2` **only** for `{MoveBoost → StatBoost → Strike}` or when `char.multiCancelBurst` is set (Chipp, Leo) AND `st.gauge >= 2`. Prune any non-lethal cancel whose marginal $\Delta EV < 0.75$ damage-equivalents. |
| **2. Violating Data-Driven Invariant (`HANDOFF.md` §4b)** | Adding 20 separate `if (characterKey === ...)` blocks creates unmaintainable spaghetti and breaks future seasons. | Express every strategic insight as a **declarative schema attribute** in `game/cards.js` (`boost.moveSpec`, `boost.discardsOppBoost`, `boost.gaugeBattery`, `char.preferredExceedReserveGauge`, `char.exceedIsPenalty`, `char.gaugeIsBoostArmory`, `char.sealsUltras`, `char.wildSwingDeckPurge`, `char.lowHandThreshold`) consumed uniformly by `game/ai.js`, `game/ui.js`, and `native/`. |
| **3. Over-Preserving Resources While Dying** | High MRV penalties on Jack-O Armory boosts, Happy Chaos Ultras, or Last-Copy cards can make the AI refuse to pay Force for *Block* Armor or lethal movement! | Multiply all retention/preservation premiums by `survivalFactor = (oppThreatensLethal || securingCertainLethal) ? 0.0 : 1.0` so survival and guaranteed lethal strictly override long-term economy. |
| **4. Over-Triggering Bayesian Tells Against Bluffs** | In Layer 1, harsh log-weight penalties on "declined Cancel" or "passive Boost" can be exploited by human players deliberately slow-playing. | Bound per-tell log-weight shifts (`|delta| <= 0.85`), retain a non-zero exploration floor in Layer 2 CFR mixtures, and validate every tell via differential A/B headless matches (`npm test` + 200-game mirror/cross-matchup suites) before promoting weights. |
| **5. Stale Unit Tests & Planner Pinning (`test_ai_planner.js`)** | `game/ai.js` comments note that `test_ai_planner.js` pins linearity of `life` in `planEvaluate` and exact non-positive `gain` on opponent turns. | Keep all Cancel-chain transitions inside `planApplyMyAction` (never altering `planApplyOppTurn`'s `gain = 0` invariant or `planEvaluate`'s linear life weight), and verify existing tests (`npm test`) pass alongside new regression tests for GGST Normal boosts, Cancel chains, Jack-O Force selection, and Leo Reverse Mulligan. |

---

### 5.4 Lessons from the Season Overview Difficulty Flights, Counterplay Asymmetry (`(!)`) & Video-Game vs. Tabletop Rule Guardrails

Cross-checking the *Excess Exceed Season Overview & Roster* video summary against our card-by-card guides above and [`fighter_rating.md`](../fighter_rating.md) yields three additional system-level insights for the CPU AI:

1. **Counterplay Asymmetry (`(!)` Tag — `Millia, Ramlethal, Axl, Chipp`):**
   - Characters marked `(!)` in the Season Overview impose an asymmetric knowledge/positional burden on their **opponent**:
     - **Against Axl Low `(!)`:** All of Axl's shared Normals have `+0~2 RNG, -1 SPD`. Closing into **Range 1–2** puts the attacker inside Axl's long-poke blind spot where only *Axl Bomber*, *Winter Mantis*, *One Vision*, and *Sickle Storm* threaten.
     - **Against Ramlethal Valentine `(!)`:** Whenever Ramlethal holds `≥ 3` total cards across `Hand + Gauge`, her `setTimeOption` (`{2}` Force for `+0~1 RNG`, plus `+1 POW` in Exceed) extends *every* attack's threat band by 1 space; spacing evaluation must treat `maxRange + 1` as live whenever she can pay `{2}` Force.
     - **Against Millia Rage `(!)` & Leo Whitefang (`stunGatedPayoff`):** Because both fighters' `onAfterStrike` snowballs (*Millia's 4-option vortex*; *Leo's free 0-Gauge Exceed*) trigger **only when they Stun the opponent**, both piloting and defending against them must add an explicit **Stun-threshold EV premium (`±1.35 to 1.80`)** on `Damage > Guard`.
     - **Against Chipp Zanuff `(!)`:** Chipp's unconditional `After: Advance or Retreat 1` shifts distance by `±1` after every clash, and his *Daijoubu!* / *Suck A Sage* boosts grant the **opponent** `+3 POW`—rewarding high-Guard/Armor defensive calls (*Focus*, *Sweep*, *Block*) that survive his speed and one-shot him back.
2. **Why Human "Difficulty Flights" Diverge from AI Optimization Difficulty:**
   - **Novice / Beginner-Friendly Kits with Cliff-Edge Resource Triggers (*Sol Badguy, Baiken, Millia, I-No*):** Human beginners grasp *"Cancel once for +1/+2 POW"* (Sol) or *"play down to ≤ 3 cards in hand"* (Baiken) intuitively. Generic AI heuristics, however, struggle unless explicitly taught:
     - **Baiken (`lowHandThreshold: 3`):** Standard linear hand-size valuation (`w.hand`) causes the AI to `Prepare` *out* of her `≤ 3` card bonus window instead of staying at 3–4 cards and swinging.
     - **Sol Badguy (`powBonusIfCanceledThisTurn`):** Requires strict single-Cancel breakpoint gating and a `4-Gauge Exceed` reserve so he doesn't drain Ultra/Exceed Gauge on low-leverage Cancels.
     - **I-No (`actionForceCost: 1, alwaysStrikes: true`):** Requires checking that the post-`Advance 2` best Strike in hand has positive expected exchange value before paying `{1}` Force to dive in.
   - **Intermediate Kits with Unconditional Additive Engines (*Faust, Goldlewis*):** Despite higher Mechanical Complexity (`3.5`), Faust's free deck-top Boost + Strike action and Goldlewis's 9-card hand limit generate automatic card/stat advantage (`Play Difficulty 2.0`), explaining their top-tier AI win rates.
3. **Video-Game vs. Exceed Tabletop Rules Guardrails:**
   - Secondary summaries of *Guilty Gear: Strive* often hallucinate video-game mechanics that **do not exist in Exceed Season 7**. Never model or document:
     - **"Eddie Gauge / Attackable Eddie"** (Eddie has no HP or gauge and is ignored by movement),
     - **"Jack-O' Servant Tokens / Testament Succubus or Stain Tokens / Ky Shock State Tokens"** (none exist on the board; Jack-O' uses Continuous Boosts in play/Gauge, Testament uses Normal-hit `Push/Pull 1`, Ky uses first-Cancel movement),
     - **"Happy Chaos Bullet & Concentration Meters"** (he uses the **Sealed Area** via `sealCardFromHand`),
     - **"Nagoriyuki Blood Gauge Reduction on Bloodsucking Universe"** (his 30-card deck is his clock, and *Bloodsucking Universe* still triggers Special `Cleanup: Draw 4, Discard 2`),
     - **"Baiken Kabari Tether Movement Lock"** (no tether exists; she uses `{1} Action: Pull 2, Strike` and `≤ 3` hand-size scaling).

