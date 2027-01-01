# Exceed Revival

Digital implementation and AI engine for the Exceed Fighting System card game.

## Language

**Arena Space**:
One of the nine linear positions (`0` through `8` internally, displayed as `1` through `9`) occupied by fighters and board tokens.
_Avoid_: Tile, square, slot

**Range**:
The relative distance (`1` through `8`) between two fighters on the arena, distinct from **Arena Space** (`0` through `8`).
_Avoid_: Distance, spaces away

**Reveal-Locked Range**:
The **Range** measured when a Strike is revealed, used by `"When you initiate at Range X"` effects so subsequent `Before:` movement does not grant or strip those bonuses.
_Avoid_: Initial distance, pre-move range

**Live Range**:
The current **Range** after `Before:` movement resolves, used by `"While at Range X"` effects that dynamically turn on or off as fighters reposition mid-Strike.
_Avoid_: Dynamic distance, post-move range

**Card Key**:
The canonical template identifier of a card (e.g., `sweep`, `hadoken`) shared by all physical copies of that card, used across the **Information Set** and **Modern Planner** Worker boundary instead of runtime instance UIDs.
_Avoid_: Card ID, UID

**Classic JS**:
The frozen legacy JavaScript planner retained strictly as a reproducible **Strength Benchmark** baseline until retired by the **Promotion Gate**.
_Avoid_: Legacy AI, old CPU

**Modern Planner**:
The game-theoretic planner powering the **Enemy CPU** and **Trainer** via exact belief modeling, zero-sum Strike equilibrium, and information-set neutral search directly over the **Rules Oracle**.
_Avoid_: Modern Native, Rust bot, new AI

**Headless Forward Model**:
Silent, side-effect-free cloned execution of the **Rules Oracle** used by the **Modern Planner** to simulate candidate Strike exchanges and multi-turn trajectories without mutating live match or UI state.
_Avoid_: Shadow simulator, fake engine, regex evaluator

**Promotion Gate**:
The release bar requiring strict **Information Set** isolation, zero illegal actions, overall **Strength Benchmark** superiority, and Quadrant I/III archetype recovery against the frozen **Classic JS** baseline before **Classic JS** is retired.
_Avoid_: Action parity check, Differential Promotion Gate, DSL parity gate

**Information Set**:
The complete set of public game state plus a player's own private hand, unordered remaining own-deck card composition, and known deck top or bottom cards, excluding hidden own-deck order and all hidden opponent cards.
_Avoid_: Game state, private state

**Enemy CPU**:
The opponent seat's decision-making at the selected **Difficulty Tier**, restricted to its own **Information Set**, and distinct from the **Trainer** and **Beginner Coach**, which may reuse its analysis but never act for a seat.
_Avoid_: CPU AI, opponent AI, bot

**Difficulty Tier**:
A named strength setting of the **Enemy CPU** (`Student`, `Warrior`, `Champion`), scaling from predictable, **Character Persona**-driven play at lower tiers to unexploitable, bias-free expert play at `Champion` without injecting artificial randomness.
_Avoid_: AI level, randomness setting

**Character Persona**:
A fighter's declarative, lore- and kit-grounded combat tendencies (**Fighter Archetype**, preferred **Range** band, stance, and signature moves) that shape predictable **Enemy CPU** habits on lower **Difficulty Tiers** and drop to zero at `Champion`.
_Avoid_: AI script, character hack, personality table

**Fighter Archetype**:
One of the seven canonical combat classifications (`rushdown`, `zoner`, `mixup`, `grappler`, `footsies`, `setup`, `counter`) assigned to every fighter via its **Character Persona** to govern lower-tier AI habits and roster balance tracking.
_Avoid_: Style bucket, combat class, persona style, play style

**Rules Oracle**:
The single canonical rules engine that defines legal actions and state transitions for both live play and the **Modern Planner**'s **Headless Forward Model**, prohibiting duplicate or regex-approximated rules engines.
_Avoid_: Shadow evaluator, AI simulator, quick eval

**Strength Benchmark**:
A reproducible, checked-in self-play measurement of an **Enemy CPU** configuration's win rate against a fixed baseline across a fixed set of matchups and game counts.
_Avoid_: Playtest feel, rating guess

**Balance Gauntlet**:
A calibrated set of official archetype-representative fighters verified to be mutually balanced via round-robin self-play, used as the fixed opponent pool when evaluating individual fighter balance.
_Avoid_: Test roster, benchmark pool, stratified gauntlet

**Gauntlet Archetype Skew**:
Systematic over- or under-performance of the **Balance Gauntlet** as a conglomerate against one or more **Fighter Archetypes**, caused by pool composition imbalance, **Modern Planner** blind spots, or intrinsic matchup asymmetry.
_Avoid_: Pool bias, archetype drift

**Matchup Polarization**:
The spread between a fighter's strongest and weakest **Fighter Archetype** win rates against the **Balance Gauntlet**, tracked diagnostically alongside overall win rate to surface missing counterplay or AI blind spots.
_Avoid_: RPS spread, blowout ratio

**Trainer**:
The human-perspective advisory engine that evaluates positions at full-strength GTO strictly from the player's Information Set.
_Avoid_: Hint engine, advisor

**Beginner Coach**:
The plain-language onboarding presentation layer offering on-demand move tips and contextual mode guidance without raw search metrics.
_Avoid_: Onboarding tips, tutorial mode

**Study Mode**:
The opt-in glass-box presentation layer exposing search lines, Nash mixes, opponent hand-threat probabilities, and post-strike EV review.
_Avoid_: Debug overlay, pro HUD

**Strike Preview**:
A pure, fog-of-war-safe projection of a candidate attack's post-`Before` Arena Space, Range coverage, projected damage, and lethal status derived solely from the active player's `Information Set`.
_Avoid_: Attack sim, hover calc

**Public-State Lethal**:
A pre-reveal indicator that a playable attack deals damage greater than or equal to the opponent's remaining life against currently visible board modifiers, before hidden opponent responses are known.
_Avoid_: Guaranteed kill, sure lethal

**Confirmed Lethal**:
A post-reveal KO state verified by deterministic Strike resolution after both attacks are face-up.
_Avoid_: Hover lethal, predicted KO

**Trigger Timeline**:
The ordered two-pass sequence of Strike resolution phases (`Reveal & Speed`, `Faster: Before -> Range -> Hit & Damage -> After`, `Slower: Before -> Range -> Hit & Damage -> After or STUNNED`, `Cleanup`).
_Avoid_: Combat log, beat list

**Force**:
The spendable resource generated by discarding cards from Hand or Gauge to pay for Move, Boosts, Change Cards, and Force-cost effects; Normals and Specials generate 1 Force, and Ultras generate 2 Force.
_Avoid_: Mana, energy, discard cost

**Force Overpayment**:
Paying a Force cost with cards whose total Force exceeds the requirement (such as pitching a 2-Force Ultra for a 1-Force cost), with any excess Force lost.
_Avoid_: Exact Force only, overcharge

**Gauge**:
The face-up resource zone populated primarily by attacks that connect during Cleanup, spent to pay for Ultras, Exceeding, Criticals, and Cancels, or discarded as Force.
_Avoid_: Meter, super bar

**Ultra**:
A high-impact signature card whose Strike side costs Gauge to reveal and counts as 2 Force when discarded from Hand or Gauge to pay a Force cost.
_Avoid_: Super, finisher

**Advantage**:
A Strike-granted priority state giving the holder the next turn regardless of who initiated; if multiple Advantage grants occur in one Strike, the most recent grant wins.
_Avoid_: Priority, extra turn

**Stun**:
The interruption state triggered immediately when a faster attack deals damage strictly greater than the defender's effective Guard, discarding the slower card before it can activate.
_Avoid_: Guard break, cancel

**Place**:
Repositioning a fighter or board token directly to a target **Arena Space** (such as teleporting or placing Eddie), distinct from moving — does not count as a Move, does not trigger pass-through effects, and does not count as having moved during a Strike.
_Avoid_: Teleport move, warp step

**Life Loss**:
Direct reduction of a fighter's life total from a non-attack effect, distinct from attack damage — bypasses Armor and cannot cause **Stun**.
_Avoid_: Burn damage, true damage, chip damage

**Custom Fighter**:
A community or homebrew fighter created specifically for *Exceed Revival* rather than adapted from an official published Exceed set, tagged with `isCustom` and optionally hideable on Fighter Select.
_Avoid_: Mod fighter, OC, fan character

**Reshuffle**:
Returning the discard pile to form a new deck, allowed once per game (either manually or automatically on an empty-deck draw/Wild Swing); needing a second reshuffle loses the game immediately.
_Avoid_: Deck-out, mill loss

**Overdrive**:
BlazBlue mechanic where Gauge spent to Exceed is placed into an Overdrive stack instead of Discard; at the start of each subsequent turn, one Overdrive card discards to trigger the fighter's Overdrive bonus, and the fighter automatically Reverts when the stack empties.
_Avoid_: Super mode, overdrive gauge

**Astral Heat**:
A BlazBlue fighter's single-copy finisher that begins outside the deck and enters hand in place of the end-of-turn draw when the fighter takes the manual Reshuffle action (not an automatic empty-deck reshuffle).
_Avoid_: Ultimate card, astral finish

**Fatality**:
A Mortal Kombat fighter's single-copy finisher that starts set aside, enters hand when the fighter is Exceeded and the opponent is at or below its Life threshold (`FINISH HIM!`), and wins the game if it deals damage.
_Avoid_: Finisher, instant-kill card

**Revert**:
Flipping an Exceeded fighter back to their Innate side (for example when BlazBlue Overdrive empties or via a fighter's rules).
_Avoid_: Un-exceed, de-transform

**Critical**:
Street Fighter mechanic allowing a fighter to spend 1 Gauge when setting a Strike to unlock printed `Critical:` bonuses on that card (or legally spend 1 Gauge on a card without Critical text as a bluff).
_Avoid_: Crit meter, bonus trigger

**Cancel**:
Guilty Gear Strive mechanic allowing a fighter to spend 1 Gauge immediately after resolving a Cancelable (`⏱ 1`) Boost to take another action on the same turn, repeatable while Gauge remains.
_Avoid_: Roman cancel, free action

**Sustain**:
Keeping a Continuous Boost in play past normal end-of-Strike cleanup (free, conditional, or paid depending on card text).
_Avoid_: Keep boost, hold boost

**Hostile Boost**:
A Continuous Boost placed into the opponent's play area while still owned by its caster, returning to its caster's discard on cleanup and never counting as the recipient's own Continuous Boost for boost-gated abilities.
_Avoid_: Enemy debuff slot, attached curse

**Seal**:
Removing a card from play into the sealed zone for the remainder of the match so it does not go to Discard or Gauge and cannot return on Reshuffle.
_Avoid_: Exile, banish, burn

**EX Strike**:
Setting two matching copies of the same card together for `+1` Power, `+1` Speed, `+1` Armor, and `+1` Guard, discarding the second copy on reveal.
_Avoid_: Double attack, pair strike

**Wild Swing**:
Setting the top card of the deck face-down sight unseen as a Strike; always legal and mandatory when hand is empty or a set attack is unaffordable/illegal. If the revealed card is an affordable Force Special or Ultra, the player may decline to pay its cost to invalidate it and Wild Swing again.
_Avoid_: Blind attack, topdeck strike

**Turn**:
A single player's active decision window (1-indexed), spanning any chained Cancels or Extra Actions until turn control passes or a Strike concludes, distinct from individual log action entries.
_Avoid_: Round, step

**Match Event**:
A typed, engine-emitted record of a state transition during play that feeds the combat log, visual effects, Strike breakdown, and UI/audio observers, distinct from **Trigger Timeline** snapshots.
_Avoid_: FX item, log entry

**Interaction Mode**:
The single active human decision state currently awaiting input from the player, paired with its contextual help copy.
_Avoid_: UI mode, modal flag

**Source Art**:
The raw, uncropped uploaded or generated fighter image kept off-repo during creation or ingest, while the checked-in **Full Portrait** serves as the repo's delivery baseline.
_Avoid_: Raw upload, input photo

**Fighter Portrait**:
The processed visual identity pair for a fighter, consisting of a **Full Portrait** and a `4:5` **Headshot** derived from **Source Art**.
_Avoid_: Player portrait, avatar, thumbnail

**Standee**:
Full-body arena fighter artwork with directional facing and animation frames, distinct from **Fighter Portrait**.
_Avoid_: Sprite, cutout, token art

**Action Frame**:
A dedicated pose asset for a **Standee** swapped in for a specific Strike phase (such as windup, active impact, or retreat) using crisp cuts rather than opacity cross-fades.
_Avoid_: Keyframe sprite, anim cell, morph frame

**Breakout Frame**:
An **Action Frame** whose horizontal canvas expands beyond the standard portrait frame so wide sweeps, weapons, and lunges keep full standing height without squishing.
_Avoid_: Wide sprite, stretched cell

**Standee Socket**:
A named anatomical or weapon anchor point on a **Standee** frame where procedural combat effects attach so they move with the fighter.
_Avoid_: Hardpoint, emitter offset, muzzle box

**Standee Lab**:
The in-app visual studio for inspecting **Standee** choreography, **Action Frames**, **Breakout Frames**, **Standee Sockets**, and combat visual effects outside of a live match.
_Avoid_: Sprite tester, animation debugger, portrait tester

**Contact-Locked Impact**:
Synchronizing defender recoil, hit sparks, callouts, impact frames, knockback glides, and impact audio to the exact post-Superfreeze visual contact or projectile arrival frame rather than phase start.
_Avoid_: Early recoil, phase-start burst, fixed-delay hit

**Socket-Targeted Lunge**:
Computing melee lunge travel from the active attacking **Standee Socket** so connected hits physically touch the defender across legal **Ranges** while whiffed swings stop visibly short.
_Avoid_: Fixed lunge, blind reach bridge

**Impact Zone**:
The vertical or directional strike height (`low`, `mid`, `overhead`, `uppercut`, or `projectile`) that determines how a defender visually recoils on contact, distinct from rules-level zone choices.
_Avoid_: Hit zone, hit height

**Superfreeze**:
The brief pre-activation pause and diagonal **Pop-out** banner framing an **Ultra**, **Astral Heat**, or **Fatality** activation when it resolves.
_Avoid_: Superflash, ultra cutscene

**Impact Frame**:
A brief high-contrast silhouette flash on **Ultra**, **Astral Heat**, **Fatality**, or **Confirmed Lethal** hit contact.
_Avoid_: Hit flash, KO strobe

**Battle Scar**:
A transient, fading floor mark left on an **Arena Space** by a heavy impact or **Ultra** that clears automatically over time or on match reset.
_Avoid_: Floor decal, arena stain

**VFX Escalation Law**:
The visual rule that **Standee** artwork remains free of baked-in energy effects, physical Normals stay grounded until **Exceeded**, and inherently magical or elemental Specials and Ultras render subdued while Innate and intensify when **Exceeded**, **Critical**, or **EX**.
_Avoid_: Exceed-only VFX hack, baked aura

**Stage Summon**:
A transient, visual-only creature, mount, weapon, or spell manifestation rendered during a Strike choreography with zero board occupancy or rules state, distinct from a rules-governed **Board Token**.
_Avoid_: Summon entity, cosmetic token, VFX puppet

**Full Portrait**:
The waist-up or full-figure processed fighter image used on Fighter Select cards and info panels.
_Avoid_: Full photo, card image

**Headshot**:
The `4:5` face-centered processed fighter image used across HUD squares, Arena tokens, and zoomed Fighter Select views.
_Avoid_: Face crop, bust, icon

**Pop-out**:
The layered transparent fighter cutout displayed in the Fighter Preview panel so a fighter's head, limbs, or effects break out beyond the card frame.
_Avoid_: Cutout, sticker, overlay

**Portrait Manifest**:
The checked-in per-fighter recipe and approval-lock record governing how **Source Art** is transformed into **Fighter Portraits**.
_Avoid_: Batch JSON, import config

**Pipeline-Damaged**:
A **Fighter Portrait** defect introduced by automated backdrop removal, cropping, or encoding while the underlying **Source Art** remains intact.
_Avoid_: Broken cutout, bad export

**Source-Damaged**:
A defect inherent in the raw **Source Art** itself (such as anatomy flaws, style mismatch, or low resolution) that requires replacement artwork.
_Avoid_: Bad art, ugly raw

**Locale Overlay**:
A bundled language dictionary keyed by **Card Key**, fighter ID, and message key that supplies localized display text at render time without mutating canonical English card data or the **Rules Oracle**.
_Avoid_: Translation fork, inline bilingual card, runtime JSON pack

**Structured Log Spec**:
A language-neutral `{ key, params }` descriptor attached to a **Match Event** alongside canonical English fallback text so the Fight Log can re-render historical entries live when switching languages.
_Avoid_: Formatted log string, translated event

**Board Token**:
An arena-bound non-fighter entity (such as Zato-1's Eddie or Rashid's Whirlwind) occupying an **Arena Space** that does not block movement, may share a space with either fighter, and is placed or moved solely by character or card rules.
_Avoid_: Puppet slot, hazard tile

**Public Threat Profile**:
A **Range**-indexed model of an opponent's reachable threats and deadzones derived strictly from the **Information Set** (remaining unseen card pool, affordable **Ultras**, active continuous boosts, and passive range modifiers).
_Avoid_: Threat band, danger zone, enemy range

**Texel Calibration**:
Empirical tuning of the **Modern Planner**'s scalar evaluation weights and win-probability scale against on-policy self-play outcomes using regularized logistic log-loss, preserving causal signs and a single evaluator backbone.
_Avoid_: MLP tuning, weight hacking, neural eval

**Fighter Readiness Tier**:
One of the four monotonic certification levels (`Unverified`, `Playable`, `Vetted`, `Gold`) measuring a fighter's cross-layer rules, AI, localization, and presentation readiness.
_Avoid_: cert level, quality grade, readiness rank

**Balance Status**:
An orthogonal **Balance Gauntlet** measurement state (`unscreened`, `screened`, `balanced`, `watchlist`, `stale`) tracking a fighter's empirical win-rate stability independently of its **Fighter Readiness Tier**.
_Avoid_: WR badge, tier status, balance grade

**Certification Manifest**:
The checked-in machine-readable source of truth recording every fighter's **Fighter Readiness Tier**, **Balance Status**, evidence links, and **Calibration Epoch** stamp.
_Avoid_: cert JSON, registry table, status file

**Calibration Epoch**:
A versioned identifier for the **Balance Gauntlet** pool and **Modern Planner** evaluator snapshot used to detect when recorded **Balance Status** results have become `stale`.
_Avoid_: gauntlet version, AI era, benchmark run
