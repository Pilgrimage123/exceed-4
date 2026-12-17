# Fighter Rating — Critical Analysis: Mechanical Complexity vs. Play Difficulty & Win Rate

Ratings for all **46** playable fighters in this Exceed implementation (`CHARACTERS` in
`game/cards.js`), evaluated across **three distinct axes**:

1. **Mechanical Complexity (*Komplexita mechanik / pravidel*)** — how heavy the fighter's
   *rules machinery* is: how many bespoke subsystems, extra zones or tokens, non-standard
   deck/hand rules, and forced interactive engine prompts (`G.mode` generator yields) the
   fighter adds on top of the baseline Exceed turn loop (`Move / Strike / Prepare / Change
   Cards / Boost / Exceed`).
2. **Play Difficulty (*Náročnost hraní / Pilot Difficulty*)** — how demanding and
   unforgiving the fighter is to *pilot effectively*: how tight their spacing, resource,
   and card-economy error margins are, how severely a misplay punishes the player
   (self-bricking, self-damage, hand starvation, range blind spots), and how much
   multi-turn foresight or opponent-hand reading is required to win.
3. **Win Rate (*Úspěšnost v AI-vs-AI*)** — empirical performance in a deterministic
   164-game Champion AI-vs-AI round-robin benchmark (run across the 41-fighter baseline roster prior to adding Blanka, Dhalsim, Balrog, E. Honda, and Juri).

Each axis is rated with **stars** (`★` to `★★★★★`, half-stars possible), a numeric
**score** (`1.0`–`5.0`), and a strict **rank order** (`1` = highest out of `46` for Complexity/Difficulty; `1–41` for the baseline Win Rate table).

**Basis:** all judgements below come strictly from the mechanics as *implemented* in
`game/cards.js`, `game/engine.js` (`resolveStrikeSteps`, `liveStats`, turn lifecycle),
and `game/ui.js` (`G.mode` decision prompts). Printed-but-deferred card text is treated
as absent.

---

## 0. Critical Analysis of the Prior Single-Axis "Complexity" Rating

The previous version of this document (and `FIGHTER_COMPLEXITY` in `game/fighter-preview.js`,
which labeled a single score *"Complexity"* with the sub-caption *"Pilot Load"*)
**conflated Mechanical Complexity with Play Difficulty**. Treating rules overhead and
piloting difficulty as a single number produced four systematic distortions across the
roster:

### Distortion A — Simple Rules Mistaken for High Complexity (or Vice Versa) Because of Punishing Failure States
- **Nagoriyuki** was previously ranked **#5 in Complexity (`4.0 ★★★★`)**. Critically,
  Nagoriyuki has **zero** Character Action, **zero** set-time prompts, **zero** card
  generator yields, and only **one** optional boost choice across his entire kit. Every
  part of his Blood Rage lifecycle (`canExceedAction: false`, `onReshuffle` forced
  Exceed, `cardCleanupFor` draw-4/discard-2 or 2 non-lethal self-damage, and
  `invalidStrikeCard` locking out all 7 Specials in Exceed) is **100% automatic**. His
  true **Mechanical Complexity is `2.5 (★★½)`** (#21). What is extreme (`4.5 ★★★★½`, #2)
  is his **Play Difficulty**: managing his deck-depletion clock before Reshuffle
  permanently bricks all 7 Specials and strips his Armor on every Normal requires elite
  macro planning and hand hoarding.
- **Iron Tager** was previously ranked **#14 in Complexity (`3.0 ★★★`)** with the caption
  *"Hard cap: he can never self-move more than 2"*. A static movement clamp
  (`selfMoveCap: 2`) is a trivial one-line rule (`Mechanical Complexity: 2.0 ★★`, #34),
  not a complex rules subsystem. What makes Tager challenging is **Play Difficulty
  (`4.0 ★★★★`, #13)**: navigating a 9-space arena with capped self-mobility, a heavy
  5-Gauge Exceed cost, and committing Gauge to set-time `Pull 2` reads without getting
  kited by mobile zoners.
- **Baiken** (`3.0` → **`2.5` Complexity / `4.5` Play Difficulty**): checking whether
  `hand.length <= 3` (`liveStatMods`) is mechanically simple (`2.5`), whereas
  deliberately starving your own hand to `≤ 3` cards in a game where hand cards pay for
  movement, Boosts, EX pairs, and defensive responses is a razor-thin piloting tightrope
  (`4.5` Play Difficulty, reflected in her 14.3% AI win rate).
- **Vega** (`3.0` → **`2.5` Complexity / `4.0` Play Difficulty**): checking whether you
  start a Strike on space `1` or `9` (`pos === 0 || pos === 8`) is a simple passive condition
  (`2.5`), but piloting a corner-dependent fighter whose own Specials (`Rolling Crystal
  Flash`, `Scarlet Terror`, `Pounce`) repeatedly advance him *off* the wall demands
  constant multi-turn movement choreography (`4.0` Play Difficulty).
- **Chipp Zanuff** (`2.5` → **`2.5` Complexity / `4.0` Play Difficulty**): an
  unconditional `After: Advance or Retreat 1` prompt is easy to understand (`2.5`), but
  piloting a low-Guard glass cannon where a single wrong 1-space step puts you into a
  brawler's sweet spot is brutally punishing (`4.0`).

### Distortion B — Heavy Rules Machinery Mistaken for High Play Difficulty
- **Faust** carries high **Mechanical Complexity (`3.5 ★★★½`, #10)**: his Character
  Action reveals and force-boosts the top card of his deck (or chooses between the top 2
  when Exceeded) without Cancel eligibility and immediately initiates a Strike, alongside
  Boost-in-play conditional scaling. Yet his **Play Difficulty is Low (`2.0 ★★`, #30)**:
  pressing his free Action button automatically generates a free Continuous/instant Boost
  plus an immediate Strike in one action, producing massive tempo and an 85.7% win rate
  with minimal pilot risk.
- **Platinum the Trinity** has very high **Mechanical Complexity (`4.0 ★★★★`, #4)**: a
  bespoke `onStrikeCleanup` generator that reveals the top card of her deck after every
  clash, conditionally plays Continuous Boosts for free via `putContinuousBoostIntoPlay`,
  tracks one-shot `_sustainOnce` flags, prompts to sustain a Continuous Boost in Exceed,
  and triggers free Continuous Boosts from Overdrive. Yet her **Play Difficulty is
  Moderate (`2.5 ★★½`, #26)**: almost every prompt she faces is strictly additive value
  (*"reveal and accept a free Continuous Boost"*), snowballing stats forgivingly (75.0%
  win rate).
- **Goldlewis Dickinson** was previously under-rated in **Mechanical Complexity (`2.5` →
  `3.5 ★★★½`, #12)** because he breaks standard Exceed deck geometry (10 unique kit cards
  and a 36-card deck instead of 7 / 30, a 9-card hand limit, `+2` starting hand draw,
  initiator-conditional `liveStatMods`, and 4 interactive boost choices). Conversely, his
  **Play Difficulty is Low (`2.0 ★★`, #31)**: starting with 9 cards in hand provides huge
  Force reserves and effortless access to high-Power Behemoth Typhoons (75.0% win rate).
- **Jin Kisaragi** & **M. Bison** both sit at **Intermediate Mechanical Complexity
  (`3.0 ★★★`)** due to multi-step resource engines (Jin's set-time `[1]` for `After: Draw
  2` + Overdrive loop + 5 strike-triggering boosts; Bison's bespoke multi-card
  `action_gauge_select` hand-to-Gauge UI mode), but both have **Low Play Difficulty
  (`2.0 ★★`)** because their engines flood their hand or Gauge unconditionally with zero
  positional downside.

### Distortion C — Resource-Cannibalizing Prompts That Look Simple on Paper
- **Anji Mito** (`3.5` Complexity / **`4.5` Play Difficulty**), **Noel Vermillion** (`2.5`
  Complexity / **`3.5` Play Difficulty**), and **Sol Badguy** (`2.5` Complexity / **`3.5`
  Play Difficulty**) all feature straightforward set-time or Cancel prompts. However, each
  prompt asks the pilot to burn scarce card or Gauge economy (`{1}` for `-1 SPD / +2 GRD`
  on Anji; `[1]` for `+1 SPD` on Noel; `1 Gauge` per Cancel for `+1/+2 POW` on Sol). Paying
  when the stat delta does not flip an exact Speed, Stun, or lethal breakpoint drains their
  Exceed/Ultra reserves and loses the game on economy (all three sit in the bottom 12.5%
  of AI-vs-AI win rates precisely because generic heuristics over-spend or under-time
  these prompts).

### Summary Divergence Matrix (`Δ = Play Difficulty − Mechanical Complexity`)

| Archetype Quadrant | Fighters | Characteristic Profile |
|---|---|---|
| **I. Simple Rules, Punishing Execution (`Δ ≥ +1.0`)** | **Nagoriyuki** (`+2.0`), **Baiken** (`+2.0`), **Iron Tager** (`+2.0`), **Chipp** (`+1.5`), **Vega** (`+1.5`), **Anji Mito** (`+1.0`), **Jack-O** (`+1.0`), **Leo** (`+1.0`), **Sol Badguy** (`+1.0`), **Noel** (`+1.0`), **I-No** (`+1.0`) | Few bespoke rules subsystems, but razor-thin hand, Gauge, mobility, or positional margins where one mistake bricks the kit or loses the exchange. |
| **II. Heavy Machinery, Forgiving Execution (`Δ ≤ -1.0`)** | **Platinum** (`-1.5`), **Faust** (`-1.5`), **Goldlewis** (`-1.5`), **Bang** (`-1.0`), **Jin** (`-1.0`), **M. Bison** (`-1.0`), **Guile** (`-1.0`), **Ragna** (`-1.0`) | Multi-step engine hooks, deck-manipulation modes, or non-standard deck rules that automatically generate card/stat advantage with low risk. |
| **III. True Technical Masters (`Complexity ≥ 3.5` & `Difficulty ≥ 3.5`)** | **Zato-1** (`5.0 / 5.0`), **C. Viper** (`4.0 / 4.5`), **Happy Chaos** (`4.5 / 4.0`), **Anji Mito** (`3.5 / 4.5`), **Jack-O** (`3.5 / 4.5`), **Axl Low** (`3.5 / 4.0`), **Hakumen** (`3.5 / 4.0`), **ν-No. 13** (`3.5 / 4.0`), **Dhalsim** (`3.5 / 4.0`), **Cammy** (`3.5 / 3.5`), **Juri** (`3.5 / 3.5`) | High rules/prompt density paired with demanding multi-turn setup, two-front spatial math, or fragile range deadzones. |
| **IV. Accessible Fundamentals (`Complexity ≤ 2.5` & `Difficulty ≤ 2.5`)** | **Ryu** (`1.5 / 1.5`), **Potemkin** (`1.5 / 1.5`), **Giovanna** (`1.5 / 1.5`), **Ken** (`2.0 / 1.5`), **Ky Kiske** (`2.0 / 2.0`), **May** (`2.0 / 2.0`), **Zangief** (`2.5 / 2.5`), **Ramlethal** (`2.5 / 2.5`) | Clean, intuitive rules with honest stat bands and forgiving turn-to-turn gameplans. |

### Recommended Beginner Roster (`RECOMMENDED_BEGINNER_KEYS` in `game/shell.html`)

The 6 fighters shown in the **"Recommended for beginners"** grid (`RECOMMENDED_BEGINNER_KEYS = ['ryu', 'ken', 'giovanna', 'potemkin', 'may', 'ky']`) are the **6 lowest-complexity fighters in Quadrant IV (*Accessible Fundamentals*)** — every single one has **Mechanical Complexity `1.5–2.0` (Ranks `#41–#46 / 46`)** and **Low Play Difficulty `1.5–2.0` (Ranks `#39–#46 / 46`, `|Δ| ≤ 0.5`)** with `50.0%–87.5%` AI win rates:

| UI Slot | Fighter (`key`) | Season | Mech. Complexity | Play Difficulty | Win Rate | Beginner Archetype & Core Teaching Hook |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | **Ryu** (`ryu`) | Street Fighter | `1.5 ★½` (`#44`) | `1.5 ★½` (`#44`, Low) | `87.5%` (`5.0 ★★★★★`) | **All-Rounder Shoto:** `Action: Move 1` (`+ Draw 1` in Exceed), clean short-to-long range bands, and standard Criticals. |
| **2** | **Ken** (`ken`) | Street Fighter | `2.0 ★★` (`#43`) | `1.5 ★½` (`#43`, Low) | `50.0%` (`3.0 ★★★`) | **Aggressive Approach Shoto:** `Action: Close 1, draw 1` solves approach spacing and card draw in one click, teaching initiator bonuses. |
| **3** | **Giovanna** (`giovanna`) | Guilty Gear Strive | `1.5 ★½` (`#46`) | `1.5 ★½` (`#46`, Low) | `75.0%` (`4.5 ★★★★½`) | **Self-Refueling Rushdown:** `Action: Strike` draws cards on every hit (`+1 POW & Draw 2` in Exceed), keeping hand economy full automatically. |
| **4** | **Potemkin** (`potemkin`) | Guilty Gear Strive | `1.5 ★½` (`#45`) | `1.5 ★½` (`#45`, Low) | `75.0%` (`4.5 ★★★★½`) | **Armored Point-Blank Brawler:** Zero prompts or custom actions; automatic `+1/+2 POW & ARM` when initiating at Range 1. |
| **5** | **May** (`may`) | Guilty Gear Strive | `2.0 ★★` (`#42`) | `2.0 ★★` (`#40`, Low) | `62.5%` (`4.0 ★★★★`) | **Heavy Initiator Burst:** One optional set-time `{1}` Force spend when initiating for flat `+1/+2 POW`, teaching Force-for-power conversion cleanly. |
| **6** | **Ky Kiske** (`ky`) | Guilty Gear Strive | `2.0 ★★` (`#41`) | `2.0 ★★` (`#39`, Low) | `62.5%` (`4.0 ★★★★`) | **Balanced Midrange Duelist:** Once-per-turn `onCancel` step (`Advance or Retreat 1`) introduces Cancelable Boosts and forgiving midrange spacing. |

- **Why Legacy Picks `cammy` and `zangief` Were Replaced:** Earlier builds inherited `cammy` and `zangief` from the original 4-fighter Street Fighter proof-of-concept. In the full 41-fighter audit, **Cammy (`3.5` Complexity `#13` / `3.5` Play Difficulty `#14`)** is a **Quadrant III Technical Master** requiring cross-through distance math (`sideSwapRangeInclude`), range-immunity timing, and sustain prompts, while **Zangief (`2.5` Complexity `#20` / `2.5` Play Difficulty `#28`)** carries Moderate load compared to **May (`2.0 / 2.0`)** and **Ky Kiske (`2.0 / 2.0`)**.
- **Next-Step "Graduation" Picks (`1.5 ★½` Play Difficulty, `2.5 ★★½` Complexity):** Once a new player is comfortable with the baseline turn loop, **Guile** (`2.5` Complexity / `1.5` Difficulty, `87.5%` win rate — Gauge-fueled `Change Cards` zoner) and **Ragna the Bloodedge** (`2.5` Complexity / `1.5` Difficulty, `62.5%` win rate — universal on-hit lifesteal entry point to BlazBlue's Overdrive mechanic) offer the lowest pilot difficulty in Quadrant II.

### Cross-Validation with Community "Difficulty Flights" (*Excess Exceed Season 7 Overview*) & Counterplay Asymmetry (`(!)`)

Cross-referencing our 3-axis ratings against RegularGearface's community **Season 7 Difficulty Flights** (*Novice / Beginner-Friendly / Intermediate / Advanced*) and **`(!)` Counterplay Asymmetry** tags reveals why human **Onboarding Floor** (*how fast a new player grasps what their buttons do*) diverges from **Optimization Landscape / Pilot Difficulty** (*how forgiving the kit is to pilot or search over without leaking value*):

| Community Flight (*RegularGearface*) | Season 7 Fighters | Mech. Complexity | Play Difficulty | AI Win Rate | Alignment & Discrepancy Diagnosis |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Novice** | **Giovanna, Ky Kiske, May** | `1.5–2.0` | `1.5–2.0` | `62.5%–75.0%` | **Exact Match (Quadrant IV):** Low rules overhead, smooth value curves, and high AI win rates. All 3 sit in `RECOMMENDED_BEGINNER_KEYS`. |
| **Novice (Discrepancy #1)** | **Sol Badguy** | `2.5 ★★½` (`#26`) | **`3.5 ★★★½` (`#18`)** | **`12.5%` (`#40`)** | **Low Floor, Steep Economy Cliff (Quadrant I):** Easy for a human to *understand* (`Cancel → +1/+2 POW`), but unforgiving when an AI or novice leaks `1G` on low-leverage Cancels instead of holding the **4-Gauge Exceed threshold** or saving Gauge for *Tyrant Rave* / *Heavy Mob Cemetery*. |
| **Beginner-Friendly** | **Potemkin, Ramlethal `(!)`** | `1.5–2.5` | `1.5–2.5` | `57.1%–75.0%` | **Strong Match (Quadrant IV):** Promptless Range-1 power (*Potemkin*) or on-demand `{2}` Force `+1 RNG` reach (*Ramlethal*) translate cleanly for both beginners and AI search. |
| **Beginner-Friendly (Discrepancy #2)** | **Baiken, Millia Rage `(!)`, I-No** | `2.0–3.0` | **`3.0–4.5`** | **`14.3%–28.6%`** | **Intuitive Concept, Non-Monotonic Optimization:**<br>• **Baiken (`2.5` Cplx / `4.5` Diff):** A human beginner plays cards aggressively and naturally lands at `≤ 3 cards in hand`, unlocking her kit bonuses. A generic AI card-economy heuristic (`w.hand`) *penalizes* low hand counts and Prepares/draws *out* of her `≤ 3` threshold!<br>• **Millia (`3.0` Cplx / `3.5` Diff):** Her 4-option `onAfterStrike` vortex is completely dead unless she **Stuns** the opponent (`Damage > Guard`), requiring explicit Stun-confirm weighting.<br>• **I-No (`2.0` Cplx / `3.0` Diff):** Her `{1} Action: Advance 2, Strike` is simple to click, but diving into Range 1 with low Guard loses damage races unless post-move exchange EV is positive. |
| **Intermediate (Discrepancy #3)** | **Faust, Goldlewis** | **`3.5 ★★★½`** | **`2.0 ★★` (Low)** | **`75.0%–85.7%`** | **Heavy Rules Machinery, Self-Playing Value (Quadrant II):** Rated *Intermediate* for humans because of non-standard rules (36-card deck / 9-card hand limit on *Goldlewis*; uncancelable top-deck forced Boost on *Faust*), yet their subsystems generate massive, unconditional card/tempo advantage (`Δ = -1.5`). |
| **Intermediate** | **Anji, Axl `(!)`, Chipp `(!)`, Jack-O', Leo, Testament** | `2.5–3.5` | `3.0–4.5` | `0.0%–50.0%` | **Match (Quadrants I & III):** Require breakpoint math (`{1}` Force on *Anji*), Range 1–2 blind-spot protection (*Axl*), multi-Cancel Glass-Cannon evasion (*Chipp*), Gauge-Armory protection (*Jack-O'*), or Stun-gated free Exceeds (*Leo*). |
| **Advanced** | **Happy Chaos, Nagoriyuki, Zato-1** | `2.5–5.0` | **`4.0–5.0`** | `37.5%–87.5%` | **Exact Match on Pilot Difficulty (`#1, #2, #8`):** The three most demanding macro/spatial kits in Season 7 (Eddie dual-origin puppetry, Blood Rage deck-depletion clock, and Sealed-Ultra ammo management). |

#### The Fourth Dimension: Counterplay Asymmetry (`(!)`)
RegularGearface's `(!)` marker identifies fighters who are **significantly harder to play *against* than to pilot** (*Millia Rage `(!)`, Ramlethal Valentine `(!)`, Axl Low `(!)`, Chipp Zanuff `(!)`*):
- **Ramlethal Valentine (`2.5` Complexity / `2.5` Play Difficulty `(!)`):** Easy to pilot, but forces the opponent to play around `+1 Range` on every set card whenever she holds `≥ 2 Force` and punishes cornered opponents with `+2 POW` push-collision bonuses (*Bajoneto*, *Delayed Explosion*).
- **Millia Rage (`3.0` Complexity / `3.5` Play Difficulty `(!)`):** Forces the opponent to prioritize **Stun avoidance** (`Guard ≥ incoming Damage`) over raw damage trades, because letting Millia land a Stun unlocks her `onAfterStrike` vortex (`Draw 1 / Advance 2 / Retreat 2 / Advantage`).
- **Axl Low (`3.5` Complexity / `4.0` Play Difficulty `(!)`):** Taxes opponent approaches across Ranges 3–8 with `+0~2 RNG` Normals, but hides an exploitable **Range 1–2 Normal deadzone** where all of his shared Normals whiff.
- **Chipp Zanuff (`2.5` Complexity / `4.0` Play Difficulty `(!)`):** Shifts spacing by `±1` after every strike (`After: Advance or Retreat 1`) and baits opponents with `+3 POW to opponent` speed boosts (*Daijoubu!*, *Suck A Sage*) that must be answered with high-Guard/Armor walls rather than speed races.

---

## 1. Mechanical Complexity (*Komplexita mechanik / pravidel*)

Scale anchor: **1.5** = standard 30-card deck, promptless passive or one-button Action,
and vanilla-shaped specials. **5.0** = a fighter that introduces a third board entity,
multiple bespoke UI modes, and dual-origin range resolution.

| # | Fighter | Stars | Score | Tier | Play Diff. (Δ) | Mechanical & Rules Overhead Profile |
|---|---|---|---|---|---|---|
| 1 | Zato-1 | ★★★★★ | 5.0 | Master | 5.0 (`0.0`) | Eddie (`eddiePos`) — third board token with two board-space pickers (`place_eddie_choice`, `eddie_space_choice`), Eddie-origin range math, and post-Special removal |
| 2 | Happy Chaos | ★★★★½ | 4.5 | Very High | 4.0 (`-0.5`) | Dedicated `sealedCards` ammo zone, `copies: 0` starting `Deus Ex Machina`, face-up initiation predicate, and one-shot Exceed-and-Revert |
| 3 | C. Viper | ★★★★ | 4.0 | Very High | 4.5 (`+0.5`) | Every Continuous Boost triggers a `may_strike_choice` follow-up prompt (auto-Critical in Exceed) plus optional mid-Strike spend yields |
| 4 | Platinum the Trinity | ★★★★ | 4.0 | Very High | 2.5 (`-1.5`) | Custom `onStrikeCleanup` generator reveals top deck card to play free Continuous Boosts with `_sustainOnce` tracking, Exceed sustain choice, and Overdrive boost play |
| 5 | Axl Low | ★★★½ | 3.5 | High | 4.0 (`+0.5`) | `+0~2 RNG / -1 SPD` welded onto all Normals, `peekTopN` deck-look Strike (`Sickle Storm`), 3-action burst state (`One Vision`), and optional Gauge/retreat prompts |
| 6 | Hakumen | ★★★½ | 3.5 | High | 4.0 (`+0.5`) | End-of-turn deck-to-Gauge trigger, unique 8-Gauge Exceed clock, Overdrive-to-hand retrieval prompt, and `gaugeCostsFree` Exceed cost override |
| 7 | ν-No. 13 | ★★★½ | 3.5 | High | 4.0 (`+0.5`) | Set-time `{1}` prompt to rent `+3~4 RNG` on offense and defense, Exceed `Hit: Advance 3` prompt, Overdrive retreat, and Astral Heat |
| 8 | Anji Mito | ★★★½ | 3.5 | High | 4.5 (`+1.0`) | Set-time `{1}` prompt on every offensive and defensive Strike (`-1 SPD, +2 GRD/+2 ARM`), Exceed bonus Strike prompt, and three interactive boost choices |
| 9 | Jack-O | ★★★½ | 3.5 | High | 4.5 (`+1.0`) | Paid `{1}` Action plays a Continuous Boost from hand/Gauge into an immediate Strike, plus live per-Boost range and stat scaling (`dynamicRangeMaxBonus`) |
| 10 | Faust | ★★★½ | 3.5 | High | 2.0 (`-1.5`) | Character Action reveals and force-boosts the top deck card (top-2 choice in Exceed) without Cancel eligibility into an immediate Strike, plus Boost-in-play hooks |
| 11 | Bang Shishigami | ★★★½ | 3.5 | High | 2.5 (`-1.0`) | Top-2 deck-sifting Action (`draw 1, discard 1`), Overdrive recursion raking every copy of a card from discard to hand, EX power modifier, and Astral Heat |
| 12 | Goldlewis Dickinson | ★★★½ | 3.5 | High | 2.0 (`-1.5`) | Non-standard 36-card deck with 10 distinct kit cards, 9-card hand limit, `+2` opening hand hook, initiator `liveStatMods`, and four interactive boost choices |
| 13 | Cammy | ★★★½ | 3.5 | High | 3.5 (`0.0`) | Pass-through range inclusion (`sideSwapRangeInclude` + Exceed hit bonus), stacked range-immunity windows, `sustain_choice` prompt, and interactive throw placement |
| 14 | Dhalsim | ★★★½ | 3.5 | High | 4.0 (`+0.5`) | `+1~1 RNG` shifted onto all Normals, top-4/top-3 deck arrangement (*Yoga Meditation* & *Agni's Discipline*), 3-space *Yoga Teleport*, and free Criticals at Range 3+ in Exceed |
| 15 | Juri | ★★★½ | 3.5 | High | 3.5 (`0.0`) | Dedicated face-up `fuhaCards` zone (max 3), set-time Fuha spend for `+1 SPD` + Fuha clauses, Exceed auto-Fuha install, multi-Fuha Ultra spend, and commit-before-reveal *Pure Sadism* |
| 16 | Jin Kisaragi | ★★★ | 3.0 | Intermediate | 2.0 (`-1.0`) | Set-time `[1]` Gauge prompt for `After: Draw 2`, Exceed on-hit forced opponent discard + after-draw, Overdrive draw loop, Astral Heat, and five strike boosts |
| 17 | M. Bison | ★★★ | 3.0 | Intermediate | 2.0 (`-1.0`) | Dedicated multi-card selection UI mode (`action_gauge_select`) converting 1–3 hand cards to Gauge and drawing replacements, plus immediate Exceed Action prompt |
| 18 | Testament | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | `normalsHitHook` generator prompting for optional `Push or Pull 1` on every connecting Normal (`+ Draw 1` in Exceed) plus Unholy Diver placement |
| 19 | Chun-Li | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | `mayRetreatAfterBoost` prompt after every Boost resolution (ordered before follow-up Strikes) and dynamic Exceed `+0~1 RNG` per Continuous Boost |
| 20 | Millia Rage | ★★★ | 3.0 | Intermediate | 3.5 (`+0.5`) | Post-strike `onAfterStrike` generator opening a 3- or 4-option tactical menu (`Draw 1 / Advance 2 / Retreat 2 / Advantage`) on stun, plus two boost choices |
| 21 | Taokaka | ★★★ | 3.0 | Intermediate | 3.5 (`+0.5`) | Wild Swing / Exceed `attackBeforeHook` chaining mandatory `Advance 2` into an optional `{1}` `Retreat 2` prompt, Overdrive movement prompt, and six strike boosts |
| 22 | Blanka | ★★★ | 3.0 | Intermediate | 3.5 (`+0.5`) | *Surprise Hop* (1F Advance 1–2 cross-up Strike), Exceed free pass-through Move Strikes + cross-up/Range-1 Life drain, and *Wild Fang* Force-for-Power |
| 23 | Balrog | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | Private face-down Charge Punch zone (max 1) locking in next Strike with `+2/+3 POW` and `+1/+2 GRD`, EX pairing with Charged cards, and kit punch windup bonuses |
| 24 | E. Honda | ★★★ | 3.0 | Intermediate | 2.5 (`-0.5`) | Once-per-Strike *Edge of the Dohyo* wall-push Life loss (non-stun), Exceed optional `Push 1` on every hit, *Oicho Throw* `Pull 0–1 then Push 2`, and *Salt Throw* full-arena Continuous Boost wipe |
| 25 | Zangief | ★★½ | 2.5 | Moderate | 2.5 (`0.0`) | Range-1 conditional Critical stat bonus (`+1/+3 POW, +1 SPD`), Exceed `Pull up to 2` trigger, pass-through blocking, and interactive throw placement |
| 26 | Nagoriyuki | ★★½ | 2.5 | Moderate | 4.5 (`+2.0`) | Zero active prompts; automated lifecycle hooks (`canExceedAction: false`, `onReshuffle` forced Exceed, `cardCleanupFor` draw/discard or self-damage, `invalidStrikeCard`) |
| 27 | Baiken | ★★½ | 2.5 | Moderate | 4.5 (`+2.0`) | Paid `{1}` Character Action (`Pull 2 + Strike`) and a passive `hand.length <= 3` threshold check (`liveStatMods`) across her kit |
| 28 | Chipp Zanuff | ★★½ | 2.5 | Moderate | 4.0 (`+1.5`) | Unconditional `onAfterStrike` prompt (`Advance or Retreat 1`) after every exchange and an `onCancel` draw prompt while Exceeded |
| 29 | Vega | ★★½ | 2.5 | Moderate | 4.0 (`+1.5`) | Edge-of-arena passive check (`pos === 0 || pos === 8` grants `+2/+3 POW, +1 SPD` on Specials/Ultras) plus four movement/revival boost choices |
| 30 | Leo Whitefang | ★★½ | 2.5 | Moderate | 3.5 (`+1.0`) | Post-strike `onAfterStrike` prompt for free Exceed on stun, Wild Swing stat bonus in Exceed, and automatic `revertOnNonStrikeTurn` at turn end |
| 31 | Sol Badguy | ★★½ | 2.5 | Moderate | 3.5 (`+1.0`) | Tracks `canceledThisTurn` to grant `+1/+2 POW` on Strikes after any Cancel, paired with Cancelable Boost chaining across an 8-card kit |
| 32 | Noel Vermillion | ★★½ | 2.5 | Moderate | 3.5 (`+1.0`) | Set-time `[1]` Gauge prompt for `+1 SPD` when initiating, Exceed `+1 SPD & Hit: Advantage`, Overdrive 1-space reposition, and six strike-triggering boosts |
| 33 | Dan | ★★½ | 2.5 | Moderate | 3.0 (`+0.5`) | `wildSwingCriticalStatMods` adding `Critical: +1 POW, +1 SPD` to blind Wild Swings alongside random discard and top-deck gamble hooks |
| 34 | Ramlethal Valentine | ★★½ | 2.5 | Moderate | 2.5 (`0.0`) | Set-time `{2}` Force prompt to stretch any attack by `+0~1 RNG` (`+1 POW` in Exceed) and an optional Force spend on Dauro |
| 35 | Sagat | ★★½ | 2.5 | Moderate | 3.0 (`+0.5`) | `canGoFaceUp` option when initiating a Strike (revealing the set card for `+1 SPD`, plus `+1 POW` in Exceed) and Street Fighter Criticals |
| 36 | Akuma | ★★½ | 2.5 | Moderate | 3.0 (`+0.5`) | `grantsMutualCriticalPow` modifier where paying Critical grants `+2/+3 POW` to both players simultaneously |
| 37 | Guile | ★★½ | 2.5 | Moderate | 1.5 (`-1.0`) | Modifies `Change Cards` so the first Gauge spent generates `+2` extra Force, plus an Exceed follow-up `mayStrikeAfterChangeCards` prompt |
| 38 | Ragna the Bloodedge | ★★½ | 2.5 | Moderate | 1.5 (`-1.0`) | Universal on-hit lifesteal hook (`+1/+2 Life`), Exceed draw/close/Strike sequence, Overdrive (`1 non-lethal damage, may Push 1`), and Astral Heat |
| 39 | Iron Tager | ★★ | 2.0 | Moderate | 4.0 (`+2.0`) | Static `selfMoveCap: 2` clamp on Advance/Retreat effects, set-time `[1]` Gauge prompt to `Pull 2`, and Overdrive `Pull 2` |
| 40 | I-No | ★★ | 2.0 | Moderate | 3.0 (`+1.0`) | Paid `{1}` Character Action (`Advance 2 + Strike`, adding `+1 POW` in Exceed) and Cancelable Guilty Gear boosts |
| 41 | Ky Kiske | ★★ | 2.0 | Moderate | 2.0 (`0.0`) | Once-per-turn `onCancel` trigger (`Advance or Retreat 1`, plus `Draw 1` in Exceed) and a `Range 2: +2 SPD` check on Stun Dipper |
| 42 | May | ★★ | 2.0 | Moderate | 2.0 (`0.0`) | Single set-time `{1}` Force prompt when initiating a Strike for flat `+1/+2 POW` and an Exceed `Draw 2 + Strike` trigger |
| 43 | Ken | ★★ | 2.0 | Moderate | 1.5 (`-0.5`) | One-button Character Action (`Close 1, draw 1`, adding `may Strike` in Exceed) and initiator-conditional stat bonuses |
| 44 | Ryu | ★½ | 1.5 | Low | 1.5 (`0.0`) | Baseline shoto template: `Action: Move 1` (`+ Draw 1` in Exceed), standard Street Fighter Criticals, and one Hadoken recycle prompt |
| 45 | Potemkin | ★½ | 1.5 | Low | 1.5 (`0.0`) | Zero character prompts or custom actions; a single automatic `rangeConditionalStatBonus` (`+1/+2 POW & ARM` when initiating at Range 1) |
| 46 | Giovanna | ★½ | 1.5 | Low | 1.5 (`0.0`) | Direct rushdown Action (`Action: Strike` with automatic `Hit: Draw 1`, upgrading to `+1 POW & Draw 2` in Exceed) |

---

## 2. Play Difficulty (*Náročnost hraní / Pilot Difficulty*)

Scale anchor: **1.5** = forgiving, self-sustaining gameplan with broad range coverage or
high innate durability. **5.0** = razor-thin spatial and resource execution where a
single missequenced turn bricks the character's kit or exposes a fatal blind spot.

| # | Fighter | Stars | Score | Tier | Mech. Cplx. (Δ) | Tactical & Piloting Demand Profile |
|---|---|---|---|---|---|---|
| 1 | Zato-1 | ★★★★★ | 5.0 | Master | 5.0 (`0.0`) | Must choreograph a two-step plant-with-Normals / spend-with-Specials cycle while defending Zato's body and managing Eddie's disposable board position |
| 2 | Nagoriyuki | ★★★★½ | 4.5 | Very High | 2.5 (`+2.0`) | Extreme deck-clock management: Specials burn through his deck (`Draw 4, Discard 2`) toward a forced Reshuffle Exceed that permanently bricks all 7 Specials and inflicts 2 self-damage per Normal |
| 3 | C. Viper | ★★★★½ | 4.5 | Very High | 4.0 (`+0.5`) | Requires assembling multi-card Continuous Boost chains before initiating; striking prematurely or getting interrupted mid-setup leaves her under-statted |
| 4 | Anji Mito | ★★★★½ | 4.5 | Very High | 3.5 (`+1.0`) | Buying `+2 GRD/+2 ARM` at set time costs `{1}` and `-1 SPD`; misreading the opponent's Speed or Power tier drains his hand economy without saving him |
| 5 | Jack-O | ★★★★½ | 4.5 | Very High | 3.5 (`+1.0`) | Low baseline card stats require building and protecting a live Continuous Boost board over multiple turns before her range and power scaling come online |
| 6 | Baiken | ★★★★½ | 4.5 | Very High | 2.5 (`+2.0`) | Unlocking her kit's `≤ 3 cards in hand` bonuses forces the pilot to play on the brink of hand starvation, where one unexpected discard removes defensive options |
| 7 | Iron Tager | ★★★★ | 4.0 | Very High | 2.0 (`+2.0`) | Permanent `selfMoveCap: 2` and a 5-Gauge Exceed cost make walking down mobile zoners and timing Gauge-funded `Pull 2` reads a demanding positional puzzle |
| 8 | Happy Chaos | ★★★★ | 4.0 | Very High | 4.5 (`-0.5`) | Sealing Ultras as ammunition permanently shrinks his reshuffle pool, and face-up initiation telegraphs his exact attack stats to the defender |
| 9 | Axl Low | ★★★★ | 4.0 | Very High | 3.5 (`+0.5`) | All Normals shift to Range 3+ (`+0~2 RNG, -1 SPD`), creating a lethal Range 1–2 blind spot where rushdown fighters crush him if spacing slips once |
| 10 | Hakumen | ★★★★ | 4.0 | Very High | 3.5 (`+0.5`) | Every Gauge spent on mid-Strike Special boosts directly delays his 8-Gauge Exceed transformation, demanding strict macro resource discipline |
| 11 | ν-No. 13 | ★★★★ | 4.0 | Very High | 3.5 (`+0.5`) | Fragile zoner who must continually pay `{1}` at set time to keep her `+4 RNG` reach active; running out of Force leaves her defenseless up close |
| 12 | Dhalsim | ★★★★ | 4.0 | Very High | 3.5 (`+0.5`) | Every Normal loses Range 1 (`+1~1 RNG`), creating a brutal close-range blind spot that demands disciplined *Yoga Teleport* escapes and pushback |
| 13 | Chipp Zanuff | ★★★★ | 4.0 | Very High | 2.5 (`+1.5`) | Paper-thin defense means every post-strike 1-space reposition must accurately predict the opponent's next range band while rationing Cancel Gauge |
| 14 | Vega | ★★★★ | 4.0 | Very High | 2.5 (`+1.5`) | Corner-locked passive (`space 1 or 9`) constantly conflicts with his own diving Specials that pull him out of the corner mid-exchange |
| 15 | Cammy | ★★★½ | 3.5 | High | 3.5 (`0.0`) | Relies on precise cross-through distance math (`sideSwapRangeInclude`) and timing range-immunity windows against the opponent's active range bracket |
| 16 | Millia Rage | ★★★½ | 3.5 | High | 3.0 (`+0.5`) | Her 4-option post-strike passive is completely dead unless she *stuns* the opponent, requiring high-initiative hit confirms rather than even trades |
| 17 | Taokaka | ★★★½ | 3.5 | High | 3.0 (`+0.5`) | Mandatory `Before: Advance 2` lunges can overshoot close-range targets unless the pilot budgets `{1}` Force or exact starting range for the `Retreat 2` bounce |
| 18 | Leo Whitefang | ★★★½ | 3.5 | High | 2.5 (`+1.0`) | Stun-gated free Exceed vanishes the moment he ends any turn without Striking (`revertOnNonStrikeTurn`), forcing relentless offensive sequencing |
| 19 | Sol Badguy | ★★★½ | 3.5 | High | 2.5 (`+1.0`) | Must balance burning Gauge on Cancel chains for `+1/+2 POW` burst against starving his 3-Gauge Exceed and high-impact Ultra finishers |
| 20 | Noel Vermillion | ★★★½ | 3.5 | High | 2.5 (`+1.0`) | Paying `[1]` Gauge at set time for `+1 SPD` is an economy trap unless the pilot calculates that `+1 SPD` will flip the exact initiative breakpoint |
| 21 | Blanka | ★★★½ | 3.5 | High | 3.0 (`+0.5`) | High-tempo cross-up geometry: overshooting *Rolling Attack* or mistiming *Surprise Hop* leaves him stranded, while Exceed turns every pass-through into lethal pressure |
| 22 | Juri | ★★★½ | 3.5 | High | 3.5 (`0.0`) | Demands strict Fuha resource tempo: banking stocks early without sacrificing board position, then timing *Feng Shui Engine* to unlock permanent Fuha clauses and explosive *Kaisen Dankairaku* finishers |
| 23 | Balrog | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | Telegraphing a face-down Charged card locks in your next Strike; choosing the right punch to commit without getting spaced out or bricking an unpaid Ultra defines his high-low pressure |
| 24 | Testament | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | Rewards methodical midrange spacing, using every Normal hit's `Push or Pull 1` to nudge opponents one space outside their optimal attack band |
| 25 | Chun-Li | ★★★ | 3.0 | Intermediate | 3.0 (`0.0`) | Modest single-hit damage requires weaving post-boost 1-space retreats and Continuous Boost stacks to win through attrition and spacing |
| 26 | Dan | ★★★ | 3.0 | Intermediate | 2.5 (`+0.5`) | High-variance self-discards and blind Critical Wild Swings require knowing when to gamble on deck rolls versus setting stable hand attacks |
| 27 | Sagat | ★★★ | 3.0 | Intermediate | 2.5 (`+0.5`) | Face-up Strikes buy `+1 SPD` initiative at the cost of revealing your exact card, requiring careful calculation of whether the defender can punish full knowledge |
| 28 | Akuma | ★★★ | 3.0 | Intermediate | 2.5 (`+0.5`) | Paying Critical grants `+2/+3 POW` to *both* players; triggering it without a Speed or Stun advantage hands the opponent lethal counter-damage |
| 29 | I-No | ★★★ | 3.0 | Intermediate | 2.0 (`+1.0`) | Her `{1}` `Advance 2 + Strike` Action closes distance at will, but fragile defense means diving into high-Armor or fast-reversal hands is heavily punished |
| 30 | Platinum the Trinity | ★★½ | 2.5 | Moderate | 4.0 (`-1.5`) | Despite intricate cleanup rules, revealing and accepting free deck-top Continuous Boosts after every clash is nearly pure upside that snowballs naturally |
| 31 | Bang Shishigami | ★★½ | 2.5 | Moderate | 3.5 (`-1.0`) | His top-2 deck-sifting Action and Overdrive multi-copy recursion automatically filter draws and assemble high-power EX attacks with minimal friction |
| 32 | Zangief | ★★½ | 2.5 | Moderate | 2.5 (`0.0`) | Straightforward brawler objective (reach Range 1 and cash in `+1/+3 POW, +1 SPD` Criticals) backed by heavy Armor/Guard that forgives approach chip |
| 33 | E. Honda | ★★½ | 2.5 | Moderate | 3.0 (`-0.5`) | Forgiving Armored Specials and built-in Close 1–3 gap closers make walking foes into Spaces 1 and 9 natural while saving *Salt Throw* for Boost-heavy matchups |
| 34 | Ramlethal Valentine | ★★½ | 2.5 | Moderate | 2.5 (`0.0`) | Paying `{2}` at set time to stretch any attack by `+1 RNG` reliably converts midrange hands into clean hits without complex positional gymnastics |
| 35 | Faust | ★★ | 2.0 | Low | 3.5 (`-1.5`) | One-button free Action force-boosts off the top of his deck and immediately initiates a Strike, generating automatic tempo and stat stacks |
| 36 | Goldlewis Dickinson | ★★ | 2.0 | Low | 3.5 (`-1.5`) | Starting with 9 cards in hand (and a 9-card hand limit) provides massive Force reserves and consistent access to heavy Behemoth Typhoon attacks |
| 37 | Jin Kisaragi | ★★ | 2.0 | Low | 3.0 (`-1.0`) | Set-time `[1]` Gauge for `After: Draw 2` plus Overdrive card draw keeps his hand perpetually full across balanced midrange attack bands |
| 38 | M. Bison | ★★ | 2.0 | Low | 3.0 (`-1.0`) | Converting spare normals from hand directly into Gauge while drawing replacements smoothly accelerates his Ultras and Exceed with low risk |
| 39 | Ky Kiske | ★★ | 2.0 | Low | 2.0 (`0.0`) | Well-rounded midrange kit whose free once-per-turn Cancel step (`Advance/Retreat 1`) makes spacing adjustments intuitive in any matchup |
| 40 | May | ★★ | 2.0 | Low | 2.0 (`0.0`) | Direct initiator burst: spend `{1}` Force when initiating a Strike for flat `+1/+2 POW` to overpower trades with heavy anchor swings |
| 41 | Guile | ★½ | 1.5 | Low | 2.5 (`-1.0`) | His `Change Cards` passive turns 1 Gauge into 3 drawn cards, keeping his hand overflowing while zoning safely with fast projectiles and reversals |
| 42 | Ragna the Bloodedge | ★½ | 1.5 | Low | 2.5 (`-1.0`) | Lifesteal on every connecting hit (`+1/+2 Life`) and Overdrive sustain create a forgiving health cushion that wins straightforward damage races |
| 43 | Ken | ★½ | 1.5 | Low | 2.0 (`-0.5`) | `Action: Close 1, draw 1` solves both approach spacing and card draw in a single click, making his aggressive gameplan effortless to pilot |
| 44 | Ryu | ★½ | 1.5 | Low | 1.5 (`0.0`) | Textbook shoto fundamentals with clean range coverage, reliable Criticals, and zero self-punishing mechanics or positional deadzones |
| 45 | Potemkin | ★½ | 1.5 | Low | 1.5 (`0.0`) | Promptless `+1/+2 POW & ARM` at Range 1 paired with massive base toughness lets him trade and win point-blank brawls effortlessly |
| 46 | Giovanna | ★½ | 1.5 | Low | 1.5 (`0.0`) | Self-refueling rushdown: `Action: Strike` draws cards on every hit, maintaining full hand economy and relentless tempo automatically |

---

## 3. Win Rate (*Úspěšnost v AI-vs-AI*)

**Methodology:** deterministic 164-game Champion AI-vs-AI round-robin sample run
through the real `GameController` and bundled `exceed_poc.html` (8 scheduled games per
fighter — 4 as P1, 4 as P2 — against rotated roster opponents; undecided turn-cap
draws are excluded from the denominator). Because this measures **in-engine AI-vs-AI**
performance rather than human tournament play, kits with **Low Play Difficulty**
(especiallyQuadrant II fighters like **Faust**, **Goldlewis**, **Platinum**, **Jin**, and
**Guile**, whose complex mechanics generate automatic value, and Quadrant IV fundamentals
like **Ryu**, **Giovanna**, and **Potemkin**) strongly outperform Quadrant I/III kits
whose edge depends on multi-turn human setup or razor-thin resource rationing (**Anji
Mito**, **Sol Badguy**, **Noel**, **Jack-O**, **Chipp**, **Baiken**).

Scale anchor: **5.0** = ≥ 80% decided win rate, **3.0** = 45–54%, **1.0** = < 10%.

| # | Fighter | Stars | Score | Decided W–L (Rate) | Cplx / Diff | AI-vs-AI Strength & Piloting Profile |
|---|---|---|---|---|---|---|
| 1 | Guile | ★★★★★ | 5.0 | 7–1 (87.5%) | 2.5 / 1.5 | Gauge-into-Force Change Cards engine plus Exceed follow-up Strikes snowball card advantage effortlessly |
| 2 | Happy Chaos | ★★★★★ | 5.0 | 7–1 (87.5%) | 4.5 / 4.0 | High-impact face-up specials and sealed-deck ammo pressure overwhelm standard trades before deck depletion |
| 3 | Ryu | ★★★★★ | 5.0 | 7–1 (87.5%) | 1.5 / 1.5 | Clean stat bands, reliable Street Fighter Criticals, and zero awkward AI decision traps |
| 4 | Faust | ★★★★★ | 5.0 | 6–1 (85.7%) | 3.5 / 2.0 | Free deck-top Boosts plus Action-triggered Strikes generate constant tempo and stat boosts (`Δ -1.5`) |
| 5 | Nagoriyuki | ★★★★★ | 5.0 | 4–1 (80.0%) | 2.5 / 4.5 | Massive Exceed-state Ultra/Normal stats dominate once forced Exceed triggers (3 turn-cap draws) |
| 6 | Dan | ★★★★½ | 4.5 | 6–2 (75.0%) | 2.5 / 3.0 | Wild Swing Critical stat bonuses and cheap Exceed swing close exchanges |
| 7 | Giovanna | ★★★★½ | 4.5 | 6–2 (75.0%) | 1.5 / 1.5 | Action-triggered Strikes with on-hit card draw keep hand and tempo full |
| 8 | Goldlewis Dickinson | ★★★★½ | 4.5 | 6–2 (75.0%) | 3.5 / 2.0 | 9-card hand limit and initiator bonuses produce consistently strong Attack selection (`Δ -1.5`) |
| 9 | Jin Kisaragi | ★★★★½ | 4.5 | 6–2 (75.0%) | 3.0 / 2.0 | Overdrive ticking plus efficient set-time draws sustain late-game hand quality (`Δ -1.0`) |
| 10 | Platinum the Trinity | ★★★★½ | 4.5 | 6–2 (75.0%) | 4.0 / 2.5 | Free cleanup Continuous Boosts and Overdrive boost triggers build huge stat stacks (`Δ -1.5`) |
| 11 | Potemkin | ★★★★½ | 4.5 | 6–2 (75.0%) | 1.5 / 1.5 | Promptless Range 1 +POW/+ARM passive wins point-blank brawls reliably |
| 12 | Zangief | ★★★★½ | 4.5 | 6–2 (75.0%) | 2.5 / 2.5 | Street Fighter Critical bonus at Range 1 punishes close-range trades brutally |
| 13 | Bang Shishigami | ★★★★ | 4.0 | 5–3 (62.5%) | 3.5 / 2.5 | Deck-sifting Action and Overdrive recursion keep high-value specials circulating (`Δ -1.0`) |
| 14 | Ky Kiske | ★★★★ | 4.0 | 5–3 (62.5%) | 2.0 / 2.0 | Free first Cancel tempo and Range 2 speed spikes convert cleanly under AI heuristics |
| 15 | May | ★★★★ | 4.0 | 5–3 (62.5%) | 2.0 / 2.0 | Direct Force-for-POW initiator bursts match the AI planner's exchange math well |
| 16 | Ragna the Bloodedge | ★★★★ | 4.0 | 5–3 (62.5%) | 2.5 / 1.5 | Consistent lifesteal on hit and Overdrive persistence win attrition races (`Δ -1.0`) |
| 17 | Sagat | ★★★★ | 4.0 | 5–3 (62.5%) | 2.5 / 3.0 | Face-up Strike speed bonuses and SF Criticals give strong initiative control |
| 18 | Ramlethal Valentine | ★★★½ | 3.5 | 4–3 (57.1%) | 2.5 / 2.5 | Set-time range extension converts midrange hands into reliable hits |
| 19 | Akuma | ★★★ | 3.0 | 4–4 (50.0%) | 2.5 / 3.0 | High-variance mutual Critical POW spikes cut both ways equally |
| 20 | Cammy | ★★★ | 3.0 | 4–4 (50.0%) | 3.5 / 3.5 | Side-swapping and range immunity trade evenly across mixed matchups |
| 21 | Hakumen | ★★★ | 3.0 | 4–4 (50.0%) | 3.5 / 4.0 | Expensive 8-Gauge Exceed clock delays Overdrive, offset by strong Gauge-fueled Strikes |
| 22 | Ken | ★★★ | 3.0 | 4–4 (50.0%) | 2.0 / 1.5 | Reliable close-and-draw Action and SF Criticals produce balanced results |
| 23 | M. Bison | ★★★ | 3.0 | 4–4 (50.0%) | 3.0 / 2.0 | Hand-to-Gauge engine accelerates Exceed and Ultras cleanly (`Δ -1.0`) |
| 24 | Testament | ★★★ | 3.0 | 4–4 (50.0%) | 3.0 / 3.0 | Normal-hit reposition gives steady spacing without explosive burst |
| 25 | Axl Low | ★★½ | 2.5 | 3–5 (37.5%) | 3.5 / 4.0 | Long-range Normals pressure at distance, but AI struggles to protect his Range 1–2 blind spot |
| 26 | Chun-Li | ★★½ | 2.5 | 3–5 (37.5%) | 3.0 / 3.0 | Post-boost Retreat helps spacing, though lower raw damage trails heavier hitters |
| 27 | Iron Tager | ★★½ | 2.5 | 3–5 (37.5%) | 2.0 / 4.0 | Self-movement cap of 2 (`Δ +2.0`) limits approach options against mobile kits |
| 28 | Taokaka | ★★½ | 2.5 | 3–5 (37.5%) | 3.0 / 3.5 | Optional Force spends and mandatory lunges occasionally misalign range |
| 29 | Zato-1 | ★★½ | 2.5 | 3–5 (37.5%) | 5.0 / 5.0 | Eddie placement adds range reach, but AI under-optimizes plant-then-spend sequencing |
| 30 | ν-No. 13 | ★★½ | 2.5 | 3–5 (37.5%) | 3.5 / 4.0 | Set-time +4 Range rental shines at distance, but Force/spacing upkeep is fragile |
| 31 | I-No | ★★ | 2.0 | 2–5 (28.6%) | 2.0 / 3.0 | Action-triggered Advance-2 Strike closes in easily, but fragile defense loses damage races |
| 32 | Leo Whitefang | ★★ | 2.0 | 2–5 (28.6%) | 2.5 / 3.5 | Free Exceed on Stun spikes output, but mandatory non-Strike Revert breaks momentum |
| 33 | C. Viper | ★★ | 2.0 | 2–6 (25.0%) | 4.0 / 4.5 | Continuous-Boost chaining is potent when aligned, but AI often strikes before setting up |
| 34 | Millia Rage | ★★ | 2.0 | 2–6 (25.0%) | 3.0 / 3.5 | Stun-gated four-option passive triggers too infrequently in evenly traded AI strikes |
| 35 | Vega | ★★ | 2.0 | 2–6 (25.0%) | 2.5 / 4.0 | Edge-of-arena bonuses conflict with attack movement that pulls him off the wall (`Δ +1.5`) |
| 36 | Baiken | ★½ | 1.5 | 1–6 (14.3%) | 2.5 / 4.5 | Low-hand-size (`≤ 3`) triggers conflict with AI's preference for healthy hand counts (`Δ +2.0`) |
| 37 | Chipp Zanuff | ★½ | 1.5 | 1–6 (14.3%) | 2.5 / 4.0 | Reposition-heavy low-guard kit suffers when trading directly into high-POW hitters (`Δ +1.5`) |
| 38 | Jack-O | ★½ | 1.5 | 1–6 (14.3%) | 3.5 / 4.5 | Boost-count scaling requires multi-turn setup that generic heuristics rarely sustain (`Δ +1.0`) |
| 39 | Noel Vermillion | ★½ | 1.5 | 1–7 (12.5%) | 2.5 / 3.5 | Spending Gauge for +1 SPD starves her Overdrive/Ultra tempo without breakpoint discipline (`Δ +1.0`) |
| 40 | Sol Badguy | ★½ | 1.5 | 1–7 (12.5%) | 2.5 / 3.5 | Gauge competition between Cancel chains and Ultras depresses conversion (`Δ +1.0`) |
| 41 | Anji Mito | ★ | 1.0 | 0–8 (0.0%) | 3.5 / 4.5 | Defensive Guard-buying at set time drains hand resources faster than tempo recovers (`Δ +1.0`) |

### Empirical Validation: Why Play Difficulty Explains Win Rate Far Better Than Mechanical Complexity

Separating **Mechanical Complexity** from **Play Difficulty** immediately explains the
previously paradoxical AI-vs-AI win-rate distribution:

- Under the old single-axis Complexity rating, four "high-complexity" fighters sat at the
  very top of the win-rate table: **Faust (`85.7%`)**, **Platinum (`75.0%`)**, **Goldlewis
  (`75.0%`)**, and **Jin (`75.0%`)**. Once separated, all four are revealed as **Quadrant
  II fighters (`Δ ≤ -1.0`)**: their rules machinery is heavy (`3.0`–`4.0` Mechanical
  Complexity), but their **Play Difficulty is Low-to-Moderate (`2.0`–`2.5`)** because
  their subsystems generate unconditional card, Boost, or Force advantage.
- Conversely, every single fighter in the bottom win-rate tier (`0.0%`–`25.0%`: **Anji
  Mito, Sol Badguy, Noel, Jack-O, Chipp, Baiken, Vega, Millia, C. Viper**) has a **Play
  Difficulty of `3.5` to `4.5`** (`Δ +0.5` to `+2.0`), regardless of whether their raw
  rules complexity is `2.5` (Baiken, Chipp, Vega, Sol, Noel) or `4.0` (C. Viper).
