# Fighter Audit Experience & Methodology

A practical, battle-tested field guide synthesizing our engineering experience auditing and fixing **53 fighters** across *Exceed Revival*: the 12 calibrated **Balance Gauntlet** fighters (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`) and the 41 non-gauntlet fighters completed across Waves 1–4 (Official BlazBlue, Official Street Fighter, Official Guilty Gear Strive, and Custom Street Fighter).

> **Companion Docs:**
> - **94-fighter differential & semantic audit field report (Waves 5–8):** [`./full-roster-94-audit-experience.md`](./full-roster-94-audit-experience.md)
> - Failure-class catalog (per-wave appendix): [`./fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md)
> - New **Custom Fighter** Definition-of-Done: [`./custom-fighter-authoring-lessons.md`](./custom-fighter-authoring-lessons.md)
> - External audit rules & §4 conflict boundary: [`./cards-and-rules-external-audit.md`](./cards-and-rules-external-audit.md)
> - Legacy **Classic JS** post-mortem: [`./ai-mechanics-retrospective.md`](./ai-mechanics-retrospective.md)
> - Cross-layer & gauntlet ADRs: [`./adr/0018-custom-fighter-cross-layer-contract.md`](./adr/0018-custom-fighter-cross-layer-contract.md) · [`./adr/0019-calibrated-balance-gauntlet.md`](./adr/0019-calibrated-balance-gauntlet.md) · [`./adr/0020-custom-fighter-balance-and-boost-discipline.md`](./adr/0020-custom-fighter-balance-and-boost-discipline.md)

Use this document **alongside** `./fighter-ai-audit-playbook.md` when auditing Wave 5 (`scorpion`, `subzero`, `raiden`, `goro`, `johnnycage`, `sonya`, `liukang`, `baraka`, `makoto`, `slayer`) or any future fighter.

---

## 1. The 6-Layer Parity Mental Model

Most bugs in *Exceed Revival* do **not** live inside a single function — they live in the **seams** between layers that disagree about the same card, hook, **Range**, or resource cost:

| Layer | Location | Responsibility | Common Seam Failure |
| :--- | :--- | :--- | :--- |
| **1. Card Catalog** | `game/cards.js` | Printed stats, hooks, `critical`, `boost`, `persona`, `setTimeOption`, `text`/`boostText`/`criticalText` | Mandatory fixed move on `"1 or 2"` text; missing `setTimeOption.available`; static `triggersStrike: true`; stale `// DEFERRED:` comments |
| **2. Rules Oracle** | `game/engine.js` | Authoritative combat, neutral actions, **Information Set**, **Sustain**, **Reshuffle**, **Overdrive**, **Astral Heat**, **Fatality** | Missing `shuffleDeck` / `consumeKnownHandKey` calls; `Range 0` clamped to `1`; `interactiveHit: 'grasp_move'` shadowing `hooks.hit`; unguarded post-KO hooks |
| **3. Human UI & Renderer** | `game/ui.js`, `game/render.js` | **Interaction Mode** prompts, turn-end continuation, card tiles, Critical boxes, Czech **Locale Overlay** | Missing turn-end flags set in `engine.js` (e.g., `laura` `hadAdvantageThisTurn`); dead prompts on invalid choices (e.g., edge-gated teleport) |
| **4. Strike Preview** | `game/preview.js` | Projected damage/stats/whiffing from the active player's **Information Set** | Stubbed `beforeEngine` / `hitEngine` methods; missing resource counters (Kunai, Whirlwind, Poison); `afterSelfMove` unsimulated |
| **5. Modern Planner** | `src/ai/calibration/features.ts`, `src/ai/layer1/*`, `src/ai/layer2/*`, `src/ai/layer3/*` | Reachability, affordability, belief updates, **Strike** resolution, **Character Persona**, **Enemy CPU** neutral planning | Raw `gaugeCost` checks; fake credit on deferred Boosts; dummy-engine wall-clamping; missing cache-key state; invalid `preferredRanges` tuple length |
| **6. Schema, DSL & Tests** | `scripts/validate-card-schema.mjs`, `native/generated/card-dsl.json`, `tests/non-gauntlet-ai-audit.test.ts`, `tests/custom-fighters-audit.test.ts` | Cross-field schema gate, exported card DSL, automated regression & parity suites | New `boost`/hook key forgotten in validator; stale `card-dsl.json` after editing `game/cards.js`; parallel timing flakes |

> **Frozen Classic JS Boundary (ADR-0018):** Leave `game/ai.js` (**Classic JS**) untouched unless fixing a hard crash or an illegal action. Active parity work targets the **Modern Planner** (`src/ai/`).

---

## 2. End-to-End Audit Workflow

Follow this 5-phase cadence for every fighter wave. Never skip the read-only audit or the approval gate.

### Phase 1: Dump & Static Triage (Read-Only)
- For large waves (`10+` fighters), parallelize read-only audits across 3 `research` subagents (`3–5` fighters each) while running the automated 72-position sweep yourself. Tell subagents up front to use local `.\node_modules\.bin\tsx.cmd -` piped from a PowerShell here-string (never `npx`/`npx.cmd`).
1. Dump every card for each fighter (`key`, `range`, `gaugeCost`, `forceCost`, `text`, `criticalText`, `boostText`, `hooks`, `critical`, `boost`, `boost.resolve.toString()`) using a quick Node VM script loading `events.js`, `cards.js`, and `engine.js` (set `globalThis.CHARACTERS = CHARACTERS` inside the VM sandbox).
2. Check fighter-level metadata:
   - Explicit `persona` present **and** `preferredRanges.length === 2` (length-3 silently falls back to `[1, 2]`).
   - Innate-only `setTimeOption` has `available(_engine, player) { return !player.exceeded; }`.
   - `exceedIsPenalty` / `invalidStrikeCard` / `gaugeCostsFree` / `ultraCostAdjust` flags accounted for in `src/ai/`.
   - **Information Set** hygiene: `shuffleDeck` on shuffles, `knownDeckTop`/`publicKnownDeckTop` shifted on direct `deck.pop()` and pushed with **Card Keys** (`c.key`, never `c.uid`), `consumeKnownHandKey` on hand-to-**Gauge** splices, `recordHandReveal` on reveals.
3. Classify every `// DEFERRED:` comment against current `engine.js`, `ui.js`, and `validate-card-schema.mjs` primitives (see Pattern 8 below).
4. Verify exact card numbers directly from `game/cards.js` before drafting any finding or assertion.

### Phase 2: Automated Empirical Probes (Read-Only)
1. **72-position parity sweep:** Test all non-overlapping `(p1Pos, p2Pos)` pairs in `[0..8]` × Innate vs. **Exceed** × Initiating vs. Defending × relevant **Gauge**/**Critical**/**Board Token** states, comparing:
   - **Rules Oracle** (`Engine`)
   - **Strike Preview** (`SimulateStrikePreview.run`)
   - `canCardReachAtDist` (`src/ai/calibration/features.ts`)
   - Layer 1 `CardPool.canReach` (`src/ai/layer1/types.ts`)
2. **Boost-in-Play × 72-position parity sweep:** For every continuous boost with range or movement modifiers (`rangeMinBonus`, `rangeMaxBonus`, `grantsBeforeAdvance`, `grantsBeforeClose`, `grantsBeforeRetreat`, `grantsBeforePull`, `grantsBeforeInteractiveMove`, `sharedBeforeAdvance`), sweep all 72 non-overlapping `(p1Pos, p2Pos)` pairs with the boost in play and `8` Gauge (to avoid Wild Swing substitution), comparing `Engine` (`{ silent: false }`, checking `timeline` for `phase === 'range' && actor === 'p1' && hitLanded === true`) against `canCardReachAtDist` and Layer 1 `CardPool.canReach`. Exclude random-deck-boost attacks (e.g., `faust_what_could_this_be`).
3. **Boost sweep:** Run `getBoostEffectSummary(card, dist)` and `estimateQuickBoostValue(card, player, opp, dist, engine, charDef)` across key distances (`dist = 1..8`), edge positions, and empty/full hands. Confirm **zero** fake credit on unimplemented deferred Boosts and **zero** stale pruning on live `beforeOptionalGaugeSpend` / `sharedBeforeAdvance` Boosts.
4. **Baseline smoke matches:** Run a single `Modern Champion` match per fighter (`illegalFallbacks === 0`, clean termination) to spot crashes, loops, or stuck states before editing anything.
5. **Separate harness artifacts from real bugs:** Before filing a sweep mismatch, check whether end-of-turn state (e.g., `fang_dokunomu` Poison 1-life tick on defending turn end), Wild Swing substitution from insufficient Gauge, or `SimulateStrikePreview`'s `useOptionalBranch: true` flag (`optionalRetreat`) caused it.

### Phase 3: Approval Gate (`cards-and-rules-external-audit.md` Rule 1)
Present concrete, categorized findings **before** modifying any `game/*` file or rules doc:
- **Category A:** Mechanical / **Rules Oracle** / Human UI / Schema / **Strike Preview** fixes.
- **Category B:** **Modern Planner** / AI / **Character Persona** fixes.
- **Category C:** Confirmed genuine `// DEFERRED:` clauses (unimplemented & uncredited) and §4 external source conflicts (untouched).

**Hard rules during the audit:**
- **Zero stat/balance tuning:** Do not touch printed `POW`, `SPD`, `ARM`, `GRD`, or printed costs.
- Log materially shifted fighters to `docs/custom-fighter-wr-watchlist.md` for post-audit benchmarking.

### Phase 4: Data-Driven Implementation & 4-Way Sync
- Fix root causes **declaratively** from card properties, hooks, or memoized card-text scans — never add fighter-key branches in `src/ai/`.
- Cache any card-text parsing in a `WeakMap` to protect hot-path budgets (`Phi_0 < 2 us`, `Phi_post < 2 us`, `V_leaf < 5 us`).
- Whenever adding a new `boost` key, `hook` key, or `boost.choice.kind`, perform the **4-way sync**:
  1. `scripts/validate-card-schema.mjs` (`ALLOWED_BOOST_KEYS`, `ALLOWED_HOOK_KEYS`, `CHOICE_ALLOWED_FIELDS`)
  2. `game/engine.js` (`playBoost` / `applyNeutralStep` / `resolveStrikeSteps`)
  3. `game/ui.js` (human prompt + AI execution path)
  4. `src/ai/layer3/force-pruner.ts` (`buildCanonicalBoostChoice`)
- Whenever editing `game/cards.js`, always regenerate the native DSL: `npm.cmd run native:export-roster` (`native/generated/card-dsl.json`).

### Phase 5: Verification Gate
1. `node scripts/validate-card-schema.mjs` (0 errors)
2. `npm.cmd run native:export-roster` (all 63 fighters exported cleanly)
3. Strict worker TS check:
   ```powershell
   .\node_modules\.bin\tsc.cmd --ignoreConfig --allowImportingTsExtensions --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck src/ai/worker/index.ts
   ```
4. `npm.cmd run lint` and `npm.cmd run build` (0 errors)
5. Automated regression suites:
   - Official non-gauntlet waves → `tests/non-gauntlet-ai-audit.test.ts`
   - **Custom Fighter** waves → `tests/custom-fighters-audit.test.ts`
   - Relevant shared suites (`roster-consistency`, `gauntlet-ai-audit`, `native-protocol`, `belief-engine`, `strike-preview`, `i18n`, `calibration`, `layer2-strike`, `layer3-ismcts`)
   - If `calibration.test.ts` or `layer2-strike.test.ts` flakes on timing under parallel load, **re-run standalone** before diagnosing a regression.
6. Per-fighter `Modern Champion` smoke matches: confirm clean termination and `illegalFallbacks === 0`.
7. Update `docs/fighter-ai-audit-playbook.md`, `CHANGELOG.md`, the wave issue ticket under `.scratch/non-gauntlet-audit/issues/`, and `docs/custom-fighter-wr-watchlist.md` (if materially shifted).

---

## 3. High-Signal Bug Patterns (Lessons from 53 Fighters)

### Pattern 1: Reachability & 1D Arena Topology
- **Range `0` clamping (`zato1`):** Never clamp `minR = Math.max(1, minR)` unconditionally — Eddie-origin `[0, 1]` attacks (`zato_oppose`, `zato_sun_void`) must allow `minR = 0` when `card.range[0] === 0` across `engine.js`, `preview.js`, `features.ts`, and Layer 1 `CardPool.canReach`.
- **`min`-range modifiers (`nu13`, `platinum`):** Supporting only `rangeMaxBonus` / `setOptionRangeBonus` turns `+3~4 RNG` into `+0~4 RNG` and drops `-2~0 RNG`. Always wire `rangeMinBonus` / `setOptionRangeMinBonus` end-to-end.
- **Side-swap-only (`range: null`) & `missOnSideSwap` (`chunli.head_stomp_chunli`, `ragna_gauntlet_hades`):** Never early-return `false` on `!card.range` when `rangeIncludeIfSideSwapped` is true. Test every choice in `1 or 2` for overshoot misses.
- **Critical range shifts & self-whiff guard (`blanka`, `dhalsim`, `rashid`, `kimberly`):** Evaluate both base `[minR, maxR]` and critical-shifted `[critMinR, critMaxR]` bands (including free Exceed/Whirlwind Criticals). In `ismcts.ts`, never pay Critical if `range[0] + critical.rangeMinBonus > dist` (`kimberly_shuriken_bomb` at Range 2).
- **Wall-clamping & sequential movement (`taokaka`, `ibuki`, `rose`, `potemkin`, `leo`):** Apply exact wall-clamping for `Before: Retreat` / `Advance` when positions are known. Simulate a character's initiating `attackBeforeHook` **sequentially** before the card's own `Before:` move (never sum them). Gate `"Before: If you were hit..."` cards (`potemkin.heat_knuckle`, `leo.kahn_schild`, `hakumen.haku_kokuujin_yukikaze`) on `strikeState.wasHit` so they do not grant fake initiating reach.

### Pattern 2: Mandatory Moves & Hook Dispatch Traps
- **Fixed moves causing self-whiffs:** Convert mandatory `advanceSelf(2)` / `retreatSelf(1)` on `"Advance 1 or 2"` / `"Retreat up to 1"` / `"Move 3"` cards to **Interaction Mode** choices (`beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 }`, `optionalRetreat`, `choice: { kind: 'direction', amount: 3 }`).
- **Mandatory `onExceed` movement (`birdie`):** `CHARACTERS.birdie.onExceed` pulled `2` unconditionally instead of `"Pull up to 2"`, pushing/pulling foes out of Birdie's own Range 2–3 sweet spot.
- **`interactiveHit: 'grasp_move'` shadowing `hooks.hit` (`goldlewis` `gold_bt_spin`):** `engine.js` and `preview.js` dispatch `interactiveHit === 'grasp_move'` and `hooks.hit` via `if ... else if`. Any additional on-hit effect (like `Advantage`) **must** live in `hooks.afterInteractiveMove`.
- **`card.alwaysMiss` dropping defensive stats (`rose`, `birdie`):** Returning `{}` early from `attackStatMods` on `card.alwaysMiss` strips defensive `+1 ARM`/`+1 GRD` on `Block`. Gate only `mods.pow` on `!(card && card.alwaysMiss)`.
- **Post-`Before:` distance re-evaluation (`rose`, `birdie`):** Distance-sensitive `attackStatMods` evaluated only at Reveal miss `Before:` movement changes. Record `revealDist` in `liveStats` and apply `(newM - oldM)` deltas after `Before:` completes (leaving Speed order fixed) in both `engine.js` and `preview.js`.

### Pattern 3: Boost Lifecycle, Dummy-Engine Probing & Honest Valuation
- **`_sustainOnce` vs. `sustainedForever` (`testament`, `jacko`, `faust`):** Reserve `sustainedForever: true` strictly for burst-action Boosts (e.g., `one_vision`). Use `_sustainOnce: true` on `selfBoostAndSustainAfterHit`, `jacko_throw_servant`, `jacko_cheer_servant_on`, and `faust_what_could_this_be`, and recompute `attStats` if `hooks.before` changes `boostsInPlay`.
- **Dummy-engine wall-clamp (`startP = 0`):** Placing `dummyPlayer` at `pos = 0` silently clamps `retreatSelf(N)` to `0` at `dist = 1..3`, dropping conditional `grantBonusAction` / `grantTriggersStrike` flags (`mbison.sliding_kick`, `sagat.low_tiger_shot`, `nu13.nu_sword_summoner`). Give `dummyPlayer` retreat room: `startP = Math.max(0, Math.min(4, ARENA_MAX_POS - d))`.
- **Opponent-vs-self draw attribution (`juri_shikusen`):** Inside `getBoostEffectSummary`, route `dummyEngine.draw(p, n)` to `oppDraw` when `p === dummyOpp` — ignoring `p` credits `"Opponent draws 1"` as a self draw!
- **Conditional `ctx.grantTriggersStrike` / `ctx.grantBonusAction`:** Never leave static `triggersStrike: true` or `bonusAction: true` on range-, edge-, hand-size-, or cross-up-gated Boosts (`tao_trick_edge`, `nu_sword_summoner`, `vega.scarlet_terror`, `hc_steady_aim`, `baiken_tatami_gaeshi`). Set the flag dynamically inside `resolve(ctx)`.
- **Sentinel probes & `optionalForceSpend`:** Count discard-to-**Gauge** via sentinel objects into `discardToGaugeMax` (never fold into static `gainGauge`). Populate `bonusForceUids` in `buildCanonicalBoostChoice` for `optionalForceSpend` Boosts (`hc_gun_down`, `gold_bt_*`, `zato_*`). Track `gainLife`, `gainKunai`, `drawIfCharged`, `placesWhirlwind`, `mayTriggerStrike`, `drawIfOppMoreHand`, and `revivesContinuousBoost` explicitly.
- **Zero fake credit on deferred Boosts:** Remove phantom heuristic points for unimplemented `// DEFERRED:` stubs (e.g., `cviper.temple_massage`), empty deferred continuous Boosts (`scythe_swing`), and non-executable `spendScalePow` text flags. Always verify against `game/engine.js` before pruning a boost as deferred (`hakumen.haku_guren` `beforeOptionalGaugeSpend` and `faust.faust_thrust` `sharedBeforeAdvance` are live).

### Pattern 4: **Information Set** & Turn-State Hygiene
- **`shuffleDeck(player)`:** Whenever a card shuffles a deck, call `engine.shuffleDeck(player)` so `knownDeckTop`, `publicKnownDeckTop`, and `knownDeckBottom` are cleared.
- **Direct `deck.pop()` / top-deck mutations:** Always shift `knownDeckTop` and `publicKnownDeckTop` (or use `addTopDeckToGauge` as fixed on `testament.nostrovia`).
- **Card Keys, never UIDs (`faust`):** Push `c.key` (**Card Key**), **never** runtime `c.uid`, into `knownDeckTop` / `publicKnownDeckTop`.
- **Hand-to-Gauge splices & reveals:** Call `consumeKnownHandKey` on every hand-to-**Gauge** splice (`sol.fafnir`, `baiken_kabari`, `baiken_kenjyu`, `gio_sol_poente`, `nago_wasureyuki`) and `recordHandReveal` on reveals (`mbison.nightmare_booster`, `leo.zweites_kaltes_gestöber`).
- **UI turn-end state parity (`laura`):** Any per-turn flag set when consuming `player.advantage` in `game/engine.js` (`hadAdvantageThisTurn`) **must** also be set in both human and AI turn-continuation branches in `game/ui.js`.
- **Automatic reshuffles & Strike-end Exceed (`nagoriyuki`):** Fire `char.onReshuffle` on automatic empty-deck reshuffles (`draw()`, Wild Swing) and flush `exceedAtEndOfTurn` at the end of Strike turns.

### Pattern 5: Cost Overrides, Special States & Cache Keys
- **Effective costs, never raw `gaugeCost`:** Route all affordability checks through `effectiveGaugeCostForCard` / `getEffectiveCardGaugeCost` (covers `gaugeCostsFree`, `ultraCostAdjust`, and `freeIfEmptyHand`). In Layer 2 `strike-resolver.ts`, enforce `effectiveStrikeForceCost` in both `enumerateActorStrikeActions` and `enumerateOpponentActions` (and subtract it from `remForce` for `setTimeOption`).
- **`exceedIsPenalty` & `invalidStrikeCard`:** Propagate both flags across all 4 AI layers (`features.ts`, `layer1/roster-adapter.ts`, `layer2/evaluator.ts`, `layer2/yield-policy.ts`, `layer3/neutral-evaluator.ts`, `layer3/force-pruner.ts`, `layer3/ismcts.ts`).
- **Transposition cache keys:** Hash `turnState.actionStrikeThisTurn` in both `buildCombatPrefix` (`layer2/strike-resolver.ts`) and `buildStrikeMemoKey` (`layer3/ismcts.ts`).
- **Hand sizes > 7 (`goldlewis`):** Never clamp `HAND_UTILITY_TABLE` at 7 cards for fighters with `maxHandSize > 7`.

### Pattern 6: **Strike Preview** (`game/preview.js`) Parity
- Wire `beforeEngine` opponent-move helpers (`pushAway`, `pushToward`, `pullNoPass`) to `applyOppHitMove` (respecting `movementImmune`) and token placement (`placeEddie`, `placeWhirlwind`, etc.).
- Ensure `hitEngine` handles `simMe` correctly (`sol.fafnir`, `ky_sacred_edge`, `rashid_spinning_mixer`).
- Handle `card.hooks.afterSelfMove` (`dhalsim_yoga_catastrophe`) and `forceEdgeInnateBonusThisTurn` (`vega.scarlet_terror`).
- Wire fighter-specific resources (`gainKunai`, `beforeOptionalKunaiSpend`, `hitOptionalKunaiSpend`, `hitOptionalDetonatePoison`, Tailwind movement) and mark `hasStochasticVariance: true` on random effects (`faust_what_could_this_be`).
- Never assume every `boost.onEndOfStrike` deals damage (`hasOverchargeBoost` false-positive on `ibuki_hashinsho`, which gains 2 Kunai) — gate damage-only preview logic on `onEndOfStrikeMaxRange != null` or explicit damage metadata.

### Pattern 7: **Character Persona** & Rollout/Evaluation Edge Cases
- **`preferredRanges` tuple length (`fang`):** `src/ai/layer3/persona.ts` enforces `preferredRanges.length === 2`. A 3-element array like `[2, 3, 4]` is silently rejected and falls back to `[1, 2]`. Always assert `resolveCharacterPersona(char).preferredRanges.length === 2`.
- **`applyBoostDistDelta` choice order & zero steps (`blanka`, `dhalsim`, `juri`):** Respect `retreatFirst` order and `advanceSteps` for `self_advance`, `moveDirection` / `pushPullDirection`, and `steps === 0` for `self_move_up_to`.
- **Charged-card rollout early return (`balrog`):** Let `player.chargedCard` fall through to paid-Critical evaluation in `ismcts.ts`, gate `liveReach` charged cards on **Gauge** affordability, and restrict `chargedStatBonus` POW to `special` / `ultra`.

### Pattern 8: Stale vs. Genuine `// DEFERRED:` Triage Rule
| Question | If YES | If NO |
| :--- | :--- | :--- |
| Is it listed in `cards-and-rules-external-audit.md` §4 as an external source conflict? | Leave untouched and document as §4 conflict | Continue |
| Do existing `engine.js`, `ui.js`, and `validate-card-schema.mjs` primitives already cover it (e.g., `beforeInteractiveMove`, `grasp_move`, `teleport_space`, `drawPerForce`, `life_for_draw`, `recordHandReveal`)? | **Stale deferral** — propose promotion in Category A | **Genuine deferral** — leave unimplemented, remove fake AI credit, document in Category C |

---

## 4. Tooling, Probe & Environment Gotchas (Time-Savers)

Save time on Windows and avoid false-positive probes:

1. **PowerShell ExecutionPolicy blocks `npm` / `npx` `.ps1` shims, and `npx.cmd` hangs on multi-line `-e` arguments:**
   - Use `npm.cmd` for npm scripts and avoid `npx` / `npx.cmd`.
   - Pipe PowerShell here-strings directly into local binaries:
     - `@' ... '@ | .\node_modules\.bin\tsx.cmd -`
     - `.\node_modules\.bin\tsc.cmd`
2. **Watch exact probe signatures (wrong args cause silent false positives):**
   - `new Engine(p1Char, p2Char, { silent: true })` — positional char keys, NOT `{ p1Char, p2Char }`.
   - `eng.resolveStrikeSteps({ initiator, attackerSel, defenderSel })` — NOT `eng.runStrike(...)`.
   - `Engine.runHeadlessMatch(p1Char, p2Char, p1Policy, p2Policy, opts)` — requires `game/ai.js` loaded in the VM sandbox (for `publicInfoOf`).
   - `canCardReachAtDist(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating)` — **arg 6 is `boostRangeMaxBonus` (pass `undefined`), NOT `gaugeCount`!**
   - `SimulateStrikePreview.run(infoSet, rawCard, opts)` — returns `{ willWhiff, effectiveStats, ... }` (not `prev.stats`).
   - `estimateQuickBoostValue(card, player, opp, dist, engine, charDef)` — full 6-arg order.
   - `buildCardPoolFromRawData(charDef, NORMALS)` — not `buildCardPoolFromCharacter`.
   - `pool.cards.find(c => c.key === '...')` — `CardPool` exposes `.cards`, NOT `.byKey`.
   - `resolveCharacterPersona(charDef)` — 1 arg (the character definition object), NOT `(key, CHARACTERS)`.
   - `createModernAiPolicy(tier, globals, opts)` — 3 args: `tier` first, `globals` second, `opts` third.
   - `enumerateActorStrikeActions(eng, 'p1', 'p1', globals)` — not `enumerateActorActions`.
   - `resolveStrikeYield(engine, req, CHARACTERS)` — `engine` first, `req` second, `CHARACTERS` third.
   - `SimulateStrikePreview.run(eng.getInformationSet('p1'), card, { isEX: false, isInitiator: true, useOptionalBranch })` — pass the **Information Set**, not raw `Engine`.
   - `new Engine(..., { silent: false })` — `silent: true` suppresses `lastStrikeInfo` (`null`), breaking `timeline`-based reach probes. Check `ev.phase === 'range' && ev.actor === 'p1' && ev.hitLanded === true` with a zero-speed dummy defender card (`spd: 0, pow: 0, stun: false, range: null, hooks: {}`).
   - `eng.resolveStrikeSteps({ initiator, attackerSel, defenderSel, gaugePay })` — single options object, not positional args.
   - `pool.canReach(cardDescriptor, dist, opts)` — takes a `CardDescriptor` object (`pool.cards.find(c => c.key === key)`), NOT an index.
   - `Array.from(...)` when comparing VM arrays with Node-realm `assert.deepEqual`.
   - `npm.cmd run native:export-roster` exports all **94** fighters to `native/generated/card-dsl.json`.
   - In `payCrit` parity probes, keep `gaugePay` on the tested actor (`{ p1: payCrit, p2: false }`) rather than swapping it on defending tests.
3. **VM-realm vs. Node-realm `assert.deepEqual`:**
   - `assert.deepEqual([], [])` across VM and Node realms fails under `node:assert/strict` due to prototype mismatch. Assert `.length === 0` instead.
4. **Bare `\r` line endings in `game/cards.js`:**
   - Lines between `blurb:` and `specials:` on several fighters (e.g., `cviper`–`mbison`) contain bare `\r` separators. Anchor edits on `specials:` downward to avoid `edit_file` target mismatches.
5. **Parallel hot-path timing flakes:**
   - `tests/calibration.test.ts` (`Phi_post < 2 us`, `V_leaf < 5 us`) and `tests/layer2-strike.test.ts` (`2,000 Phi_0` evaluations) can flake under parallel CPU contention. Always re-run them standalone before diagnosing a regression.
6. **72-position sweep harness artifacts:**
   - Double-check apparent mismatches that occur only on turn-end triggers (e.g., Poison ticking down 1 Life on defending turn end for `fang_dokunomu`) before classifying them as reachability bugs.
7. **Safe exact-match edits in `game/cards.js`:**
   - Short generic `hooks.before` / `boost` blocks repeat across fighters (e.g., `ky_stun_edge` matched `mbison.psycho_punisher` and `millia.winger`). Always include the card's `key:` line or unique surrounding lines in `edit_file` targets.

---

## 5. Quick Pre-Commit / Wave-Close Checklist

- [ ] Read-only audit presented and explicitly approved before editing `game/*` (Rule 1).
- [ ] Zero printed card stats (`POW`, `SPD`, `ARM`, `GRD`, costs) modified.
- [ ] Every stale `// DEFERRED:` promoted; every genuine `// DEFERRED:` left unimplemented and uncredited.
- [ ] Every fighter has an explicit `persona` with `preferredRanges.length === 2`.
- [ ] `setTimeOption.available`, `Range 0`, `rangeMinBonus`, `critical.range*Bonus`, and `freeIfEmptyHand` checked across all 4 AI layers.
- [ ] `shuffleDeck`, `knownDeckTop` (Card Keys, not UIDs), `consumeKnownHandKey`, `recordHandReveal`, and UI turn-end flags synced.
- [ ] 4-way sync done for any new boost/hook/choice primitive (`validate-card-schema.mjs`, `engine.js`, `ui.js`, `force-pruner.ts`).
- [ ] `node scripts/validate-card-schema.mjs` passed.
- [ ] `npm.cmd run native:export-roster` run after `game/cards.js` edits (63 fighters).
- [ ] Strict worker `tsc`, `npm.cmd run lint`, and `npm.cmd run build` passed with `0` errors.
- [ ] Wave regression tests + 72-position parity sweep added to the right suite (`tests/non-gauntlet-ai-audit.test.ts` or `tests/custom-fighters-audit.test.ts`) and passing.
- [ ] `tests/calibration.test.ts` and `tests/layer2-strike.test.ts` verified green (standalone if needed).
- [ ] Every fighter in the wave passed a `Modern Champion` smoke match (`illegalFallbacks === 0`, clean termination).
- [ ] `docs/fighter-ai-audit-playbook.md`, `CHANGELOG.md`, wave issue ticket, and `docs/custom-fighter-wr-watchlist.md` updated.

---

## 6. Deep 14-Gauntlet Audit Lessons (Round 2: Self-Play & Enemy Counterplay)

A second-pass audit of the 14 calibrated Balance Gauntlet fighters (`ragna`, `ramlethal`, `akuma`, `may`, `tager`, `zangief`, `axl`, `guile`, `bang`, `millia`, `hakumen`, `baiken`, `platinum`, `faust`) focused specifically on **two blind spots that survive standard 72-position reachability sweeps**: (1) how well the AI exploits its own situational/modal abilities, and (2) how accurately the AI plays *against* an opponent's active continuous boosts, counter-hit traps, and shared board modifiers. Six reusable engineering lessons emerged:

### Lesson 1: Never Double-Count Engine-Computed `req.cardRange` in Yield Policy
- **What happened:** In `game/engine.js`, all live `before` strike yields (`optional_retreat`, `grasp_move`, `self_move`) already compute `effRangeArr = getEffectiveRangeBand(...)` and pass it as `req.cardRange`. Adding `rangeMinBonus` / `rangeMaxBonus` on top of `req.cardRange` inside `src/ai/layer2/yield-policy.ts` double-counted `plat_cure_dot_typhoon` (`+1~2 RNG` applied twice on `plat_shining_layered_force`), immediately caught by the 72-position Boost-in-Play parity sweep.
- **Rule:** When `Array.isArray(req.cardRange) && req.cardRange.length >= 2`, treat it as already effective; only apply boost, `setTimeOption`, and character range modifiers when falling back to raw `card.range`. Conversely, **always** check opponent `rangeImmuneRanges` (`haku_enma` `[4, 5]`), because `getEffectiveRangeBand` only computes the attacker's band and never filters defender immunity ranges.

### Lesson 2: Cross-Owner Boost Placement (`ownerId !== player.id`) Breaks Single-List Loops
- **What happened (Category A — 6-Layer Seam Drop):** `faust_love` defines `oppSpendForceToDiscard: 2` without `targetPlayer: 'opponent'`, so it sits in Faust's (`opp`) `boostsInPlay`. `game/engine.js` (`getLegalNeutralActions` and `applyNeutralStep`) searched only `player.boostsInPlay`, making `discard_opp_boost` impossible for Faust's opponent to ever trigger—and the action type was also missing from `runHeadlessMatch`, `game/render.js`, `game/ui.js`, and `src/ai/layer3/*`.
- **What happened (Category B — Hostile Self-Debuffs):** Conversely, `faust_snip_snip_snip` (`targetPlayer: 'opponent'`, `-6 GRD`) sits in the *victim's* `player.boostsInPlay` with `ownerId !== player.id`. Boost removers (`gg_dive` `discardsAnyContinuousBoost`, `bang_shuriken` `boost_target_bounce`) scored only `opp.boostsInPlay` and completely ignored cleansing hostile debuffs attached to themselves.
- **Rule:** Whenever an action or boost interacts with "enemy" or "any" continuous boosts, scan `[opp.boostsInPlay, player.boostsInPlay]` and distinguish ownership via `entry.ownerId !== player.id` (and signed `scoreContinuousBoostCard(entry.card, dist)`). Whenever adding a new neutral action type (`discard_opp_boost`), complete the full **6-layer sync**: `engine.js` (`getLegalNeutralActions` + `applyNeutralStep` + `runHeadlessMatch`), `render.js`, `ui.js` (human + coach + CPU), `worker/protocol.ts`, and `layer3` (`force-pruner.ts` + `neutral-evaluator.ts` + `ismcts.ts` + `policy.ts`).

### Lesson 3: Multi-State Probing for Hand-Size-Conditional Boosts
- **What happened:** `getBoostEffectSummary` probed `boost.resolve(ctx)` only with an empty dummy hand (`hand: []`), causing hand-size-gated boosts (`baiken_tatami_gaeshi`: `"If you have 3 or fewer cards in hand, Draw 1 and take another action"`) to look like unconditional Draw 1 + Bonus Action even at 5–7 cards.
- **Rule:** Detect `hand.length <= T` thresholds in `resolve` and run a second high-hand control probe (`T + 3` cards) to record `lowHandThreshold`, `highHandDraw`, and `highHandBonusAction` declaratively. Both `estimateQuickBoostValue` and `scoreNeutralActionQuick` (`keepsTurnOrStrikes`, `effBoostDraw`) must consult those fields against the actor's post-play hand size (`player.hand.length - 1`).

### Lesson 4: ADR-0004 Public-Only Naming Math (`confirmed` vs. Unseen Pool)
- **What happened:** `buildCanonicalBoostChoice` hardcoded `range_name` (`zangief.flying_power_bomb`) to `Math.max(1, Math.min(4, dist))`, missing Range 5–8 zoners completely. When replaced with a public-pool range scorer (`1..8`), weighting a confirmed card in `revealedHand` at only `6x` still allowed ~16 unrevealed deck cards at Range 2 to outvote a 100%-guaranteed hit on a revealed Range 3–8 card.
- **Rule:** Under strict ADR-0004 isolation (verify with a runtime `Proxy` throwing on `opp.hand` / `opp.deck`), a confirmed card in `revealedHand` has hit probability `1.0` vs. `~handSize / unseenPool` per unrevealed copy. Weight confirmed reveals strongly (`24x`) so guaranteed hits dominate speculative pool averages while retaining optimal public-pool range selection when nothing is revealed.

### Lesson 5: Propagate Shared Defender Modifiers Into `getPublicThreatProfile`
- **What happened:** `getPublicThreatProfile` constructed `defView` with `boostsInPlay: []`, so when the active player had a shared movement boost (`faust_thrust` `sharedBeforeAdvance`), opponent threat profiles omitted the forced advance that brings close-range enemy attacks into range from Range 4.
- **Rule:** Propagate defender `sharedBeforeAdvance` into `defView.boostsInPlay`, the fast-path `FastProfileEntry`, and the string cache key (`|sa${defSharedAdv}`). Always assert strict zero-sum antisymmetry (`|evaluateNeutralState(p1) + evaluateNeutralState(p2)| < 1e-12`) with shared boosts active.

### Lesson 6: Audit Reactive Counterplay, End-of-Turn Lifecycle, & Rollout Drift Together
- **Counterplay:** Audit `scoreContinuousBoostCard` and `scoreOpponentBoostCounterplay` side by side against every boost field in `game/cards.js`—reactive/engine triggers (`beforeIfWasHitPow`, `beforeIfWasHitToGauge`, `powPerDamageTakenThisStrike`, `doublePositivePowBonuses`, `spdBonusIfBonusPowAtLeast`, `forcesFreeCritical`, `beforeOptionalGaugeSpend`, `sharedAfterDamageAndDiscard`, `returnToHandIfExceeded`) are frequently added to cards without wiring opponent Strike-initiation deterrents. Always pass `oppCharDef` at every `scoreOpponentBoostCounterplay` call site.
- **Turn & Choice Edge Cases:** Explicitly audit (a) `sustain_choice` / `sustain_choice_paid` with live `dist`, `scoreBoostReachImpact`, and active `rangeImmuneRanges`; (b) `draw_or_advantage` at 0 cards in hand (avoiding forced Wild Swings) and when already Advantaged; (c) Cycle-2 `isSuicidalNeutralAction` for fighters with `onEndOfTurnDraw` extra mill (`hakumen`); (d) wall-clamping (`0..8`) and opponent `movementImmune` on Exceeded Pull actions (`baiken`); and (e) Force-bonus overspend penalties (`guile` `changeCardsForceBonus` wasting `+2` Gauge Force on `cc:1`).
- **Rollout Parity (`ismcts.ts`):** Keep `pickFastRolloutStrikeSelection` in sync with `normalsStatMods` (`axl` `-1 SPD`), cached `getSetTimeOptionCombatInfo` (`may` `+1/+2 POW`, Exceeded `ramlethal` `+1 POW`), high-guard `Before: If you were hit` counters (`baiken_hiiragi` `grd >= 5`), `hitImmuneToFasterAttacks`, `beforeOptionalFreeBoost`, and `sharedAfterDamageAndDiscard`.

### Lesson 7: Post-Feature Seam Verification (UI Mode Reuse, Force Overpayment, i18n, Coach, & Live Worker UIDs)
- **What happened:** After wiring `discard_opp_boost` across Engine, Layer 3, Render, and UI, a dedicated post-implementation seam check caught five real user-facing defects that unit tests on Engine/AI alone did not catch:
  1. **Stale exact-equality (`===`) Force Confirm buttons (`game/render.js`):** `move_force_select`, `boost_force_select`, and `action_force_select` checked `selectedValue === g.sel.force/need` instead of `>=` (unlike `set_time_option_force_select` and every `confirm*Force()` handler). Any human overpaying Force with a 2-Force Ultra (e.g., 2/1 on a 1-Force move/boost or 3/2 on `faust_love`) had their Confirm button permanently disabled.
  2. **UI mode reuse prompt leakage (`game/render.js`, `game/ai.js`):** Reusing `action_force_select` for `discard_opp_boost` left the prompt bar saying `"Pay 2 Force for character action"` and Coach saying `"Action Force Payment"` instead of naming the opponent's boost (`"Pay 2 Force to discard Love"` / `"Discard Boost Force Payment"`).
  3. **Missing active-human-turn guard (`game/ui.js`):** `actionDiscardOppBoost` lacked the `mode !== 'awaiting_action' || engine.active !== humanId || engine.gameOver` guard enforced on `selectActionCard` / `clickBoardSpace`.
  4. **Raw internal card keys & unlocalized labels (`src/ai/layer3/force-pruner.ts`, `game/render.js`, `game/locales/cs-ui.js`):** `force-pruner.ts` formatted the macro label as `Discard Opponent Boost (faust_love, 2F)` (leaking `faust_love` into Champion Coach), and `render.js` used raw English strings instead of `_t(...)` + `_cardName(...)` with Czech keys in `cs-ui.js`.
  5. **Classic Coach / legality seam drift (`game/ui.js`, `game/ai.js`):** `describeSuggestion`, `formatPlanActionLabel`, `coachVerifyNeutralAction`, and `isLegalClassicAction` all lacked `discard_opp_boost` branches, causing Classic/fallback Coach to emit raw `"discard_opp_boost"` or `"Prepare is the safe default"`.
  6. **Silent `maxMacros` priority eviction in real full-hand states (`src/ai/layer3/force-pruner.ts`):** `enumerateCanonicalNeutralMacros` caps branching at `maxMacros = 16` via `priority(m)`. Because `discard_opp_boost` was missing from `priority(m)`, it fell into the `return 10` default (below every Move, Boost, and Change Cards) and was silently dropped on realistic full hands (`macros.length > 16`)—invisible to small-hand unit tests, but immediately caught by a live Worker `plan_neutral` boundary test on a real full hand!
- **Rule:** Whenever adding a new neutral action or reusing a Force-picker UI mode, run a **5-point UI/Coach/Worker seam checklist**: (a) assign an explicit `priority(m)` tier in `force-pruner.ts` and test `plan_neutral` with a realistic full hand (`macros.length > 16`); (b) render the live prompt HTML with both exact payment and Ultra overpayment (`selectedValue >= need`) to verify Confirm is enabled and copy matches the sub-mode; (c) assert active-human-turn guard + `_t(...)`/`_cardName(...)` localization; (d) assert `formatPlanActionLabel`, `describeSuggestion`, `coachVerifyNeutralAction`, and `force-pruner.ts` produce human card names (never raw keys); and (e) assert a live Worker `plan_neutral` roundtrip preserves exact live `boostUid`/`forceUids` through `GameController._executeCpuAction`.
