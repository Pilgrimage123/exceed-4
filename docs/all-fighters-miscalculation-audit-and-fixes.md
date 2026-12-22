# All-63-Fighters Miscalculation Audit & Fixes

**Date:** 2026-12-22  
**Scope:** Full-roster audit and generic AI / headless / live-UI parity fixes across all **63 playable fighters** (extending the Balance Gauntlet miscalculation audit in `docs/gauntlet-miscalculation-audit-and-fixes.md` to the entire Street Fighter, BlazBlue, Guilty Gear Strive, and custom MK/SF/BB/GGST roster).

Per `docs/cards-and-rules-external-audit.md` Rules 1 & 2, **no card stats, costs, or core gameplay rules in `game/cards.js` were modified**. Changes to `game/engine.js` and `game/ui.js` are strictly search-vs-execution / CPU-runner parity fixes. `game/ai.js` (Classic JS) was left untouched per ADR-0018.

---

## 1. Roster-Wide Audit Coverage

All 63 fighters in `CHARACTERS` were systematically audited across every neutral/combat branch where planner assumptions, fast rollouts, payload forwarding, or execution runners could diverge:

- **45 `onExceed` hooks** (`mayStrike`, `mayAction`, `mayHandToGauge`, draws, pushes/pulls/advances/retreats, poison clouds, sealing, discard-to-stock effects).
- **14 Character `action` hooks** (`needsHandToChargeChoice`, `needsHandToGaugeChoice`, `needsDirection`, `needsAdvanceSteps`, `mayStrike`, Rashid `windDraft` / Tailwind).
- **All 5 `forceCost` Specials** (`ragna_inferno_divider`, `tao_cat_spirit_one`, `tager_gigantic_tager_driver`, `tager_spark_bolt`, `bang_shuriken`) and **`exExtraGaugeCost`** (`goldlewis.gold_down_with_the_system`).
- **All 18 `boost.choice.kind` schemas**, **all 10 `optionalForceSpend` boosts** (including `triggersStrike` variants on `may`, `happychaos`, `zato1`, `goldlewis`), conditional strike boosts (`balrog_dash_low`, `ehonda_sumo_headbutt`), and **`optional_hand_to_gauge`** boosts (`sol`, `baiken`, `giovanna`).
- **All 10 BlazBlue Overdrive option sets** and all Cancel overrides (`ky`, `chipp`, `makoto`, etc.).
- **Zero hardcoded fighter-key branches in `src/ai/`** (eliminated the final two violations: `tager` in `force-pruner.ts` and `ky` in `neutral-evaluator.ts`).

---

## 2. Bugs Fixed

### 2.1 Enriched `probeOnExceedMeta` & Declarative `firstCancelOnly` (`src/ai/calibration/features.ts`)
- **Problem:**
  - `probeOnExceedMeta`'s dummy engine/player lacked `pushToward`, `retreatSelf`, `gainLife`, `simulateAdvance`, `spaceWord`, `nextUid`, `consumeKnownHandKey`, poison cloud stubs, a dummy hand card, discard specials/ultras, and a deferred hand-to-gauge second probe. As a result, `onExceed` probes silently crashed or returned false negatives for `happychaos` (`mayStrike`), `zangief` (`pushToward`), `birdie` (`gainLife` + pull), `kimberly` (`simulateAdvance`), `sonya` / `axl` / `sagat` (`retreatSelf`), `mbison` / `balrog` (`mayAction`), and `giovanna` (`mayHandToGauge`).
  - `neutral-evaluator.ts` hardcoded `charDef.key === 'ky'` to check whether a fighter's Cancel bonus applied only to the first Cancel of a turn.
- **Fix:**
  - Expanded `OnExceedProbeMeta` (`onExceedMayStrike`, `onExceedMayAction`, `onExceedMayHandToGauge`, `onExceedDraws`, `onExceedCloses`, `onExceedRetreats`) and supplied full safe dummy stubs + `{ deferHandToGauge: true }` second probe in `probeOnExceedMeta`.
  - Added `firstCancelOnly?: boolean` to `CancelBehaviorInfo` by probing `getCancelBehaviorInfo` with `firstCancelThisTurn: false` and comparing move/draw/bonus changes against `firstCancelThisTurn: true`, removing the hardcoded `ky` check.

### 2.2 Fast Rollout Strike Legality & Determinization Binding (`src/ai/layer3/ismcts.ts`)
- **Problem:**
  - `pickFastRolloutStrikeSelection` did not check `simEngine.canPayStrikeCard(player, c)` before choosing a hand card or `simEngine.canPayStrikeCard(player, c, { isEX: true, secondCard })` before choosing an EX pair. In IS-MCTS rollouts, this allowed illegal 0-Force plays of `forceCost: 1` Specials (`ragna`, `taokaka`, `tager`, `bang`) and illegal 3-to-4-Gauge EX plays of Goldlewis's `gold_down_with_the_system` (`exExtraGaugeCost: 2`, requiring 5 Gauge).
  - `bindPayloadToDeterminization` overwrote explicit `handToGaugeUid: null` (`:keep`) when `handToGaugeKey` was checked without guarding `srcBc.handToGaugeUid !== null`.
- **Fix:**
  - Enforced `simEngine.canPayStrikeCard` on both single and EX candidate selection in `pickFastRolloutStrikeSelection`.
  - Guarded `handToGaugeKey` rebinding in `bindPayloadToDeterminization` with `srcBc.handToGaugeUid !== null`.

### 2.3 Policy Payload Forwarding (`src/ai/layer3/policy.ts`)
- **Problem:** `chooseAction` dropped `boostChoice` and `followUpStrike` on `boost`, dropped `followUpStrike` on `changecards` (`guile`), and dropped `handToGaugeUid`, `handToGaugeKeys`, and `chargeCardKey` on `exceed` (`giovanna`, `mbison`, `balrog`).
- **Fix:** Forwarded all planned choice and follow-up payload fields intact on `boost`, `changecards`, and `exceed`.

### 2.4 Neutral Macro Branching, Force-Cost Hand Fit, & Overdrive Fixes (`src/ai/layer3/force-pruner.ts`)
- **Fixes:**
  - **`handRangeFitAtDist`:** Uses `engine.forceValueOfCard` and excludes cards whose `effectiveStrikeForceCost` exceeds remaining Force (fixing reach estimation for `forceCost: 1` cards).
  - **`optional_hand_to_gauge` `:keep` variant (`sol.fafnir`, `baiken.baiken_kabari`/`baiken_kenjyu`, `giovanna.gio_sol_poente`):** Explicitly sets `handToGaugeUid: null, handToGaugeKey: null` so `:keep` is never coerced into discarding a card to Gauge.
  - **`optionalForceSpend.triggersStrike` (`may_great_yamada_attack`, `hc_gun_down`, `zato_thats_a_lot`, `gold_bt_hurl`):** Accurately estimates `postDistEst` accounting for `self_retreat`, `self_close`, and boost movement summaries (e.g., May Close 3, Happy Chaos Retreat 1–2), and branches into `+optstrike` and `:nospend` macros.
  - **`mayFollowupStrike`:** Included `bSum.mayTriggerStrike` so optional post-boost strikes branch cleanly.
  - **Exceed macro branching:** Branched `exceed` vs `exceed+strike` for all `onExceedMayStrike` fighters (including `happychaos`), `exceed` (`:keep`) vs `exceed+gauge` for `giovanna` at any hand size `>= 1`, and `exceed` vs `exceed+action` with planned `chargeCardKey` (`balrog`) or `handToGaugeKeys` (`mbison`), using both `onExceedCloses` and `onExceedRetreats` for `postExceedDist`.
  - **Balrog Dash Low Cancel guard:** Suppressed the illegal `+cancel` macro when `card.boost.conditionalTriggersStrikeIfCharged && player.chargedCard` triggers a mandatory Strike.
  - **Overdrive option selector (`selectBestOverdriveOption`):** Removed the hardcoded `charDef?.key === 'tager'` check (generic label parsing already extracts `'Pull 2'`) and used `engine.simulateAdvance` for `opt.key === 'advance'` so Taokaka's Range 1–2 Advance cross-up evaluates true post-cross-up distance.

### 2.5 Neutral Evaluator Parity (`src/ai/layer3/neutral-evaluator.ts`)
- **Fixes:**
  - `applyBoostDistDelta`: added `self_retreat`, `self_close`, and `gauge_or_move` (`advance`/`retreat`/`gauge`) distance transitions.
  - `exceed` rollout prior: differentiated `followUpStrike: true` vs `false` using post-Exceed distance (respecting both `onExceedCloses` and `onExceedRetreats`).
  - `triggersStrikeNow`: recognized `optionalForceSpend.triggersStrike` when `bonusForceUids.length > 0`.
  - Replaced hardcoded `charDef.key === 'ky'` with declarative `rawCancelInfo.firstCancelOnly`.

### 2.6 Engine Legal Actions, Search Step, Headless Runner, & Live UI Parity (`game/engine.js`, `game/ui.js`)
- **`game/engine.js`:**
  - `getLegalNeutralActions`: used `this.paidMoveCostWithTailwind` on both advance and retreat paid moves so Rashid's Tailwind 1-Force discount through his Whirlwind is legally enumerated.
  - `applyNeutralStep`: aligned Rashid `prepare` `windDraft` default with headless/UI execution; guarded Giovanna Exceed with `action.handToGaugeKey !== null`; honored `action.chargeCardKey || action.chargeKey` on Balrog Exceed.
  - `runHeadlessMatch`: updated `runHandToGaugeAction(pid, plannedKeys)` to honor `action.handToGaugeKeys` on M. Bison `action` & `exceed`; guarded Giovanna Exceed with `action.handToGaugeKey !== null`; honored `action.chargeCardKey` on Balrog Exceed; honored `action.followUpStrike` on Guile Change Cards; computed `wantsBoostFollowupStrike` / `wantsDeckLookFollowupStrike` **once** before `mayRetreatAfterBoost` (eliminating double-consumption of `pendingFollowupStrikeDecision`); honored `action.windDraft` on Rashid `prepare`.
- **`game/ui.js` (CPU execution parity):**
  - Added `this.engine.consumeKnownHandKey(player, card.key)` on Giovanna Exceed hand-to-gauge.
  - Forwarded `chargeUid` (`action.chargeCardKey || action.chargeKey`) and `action.handToGaugeKeys` on Exceed `mayAction` (`balrog` / `mbison`).
  - Applied `this.engine.paidMoveCostWithTailwind` + `player._tailwindUsedThisAction` on CPU `move` `targetSpace` moves (`rashid`).
  - Computed `wantsBoostFollowupStrike` / `wantsDeckLookFollowupStrike` once before `mayRetreatAfterBoost`.
  - Added `&& !res.cannotCancel` guard on CPU boost Cancel inside `_executeCpuAction`.

---

## 3. Verification Results

1. **New Regression Suite (`tests/all-fighters-miscalculation-fixes.test.ts` — 10 tests, registered in `package.json` alongside `tests/gauntlet-miscalculation-fixes.test.ts`):**
   - Verified `probeOnExceedMeta` across `happychaos`, `sol`, `anji`, `ragna`, `may`, `bang`, `zangief`, `birdie`, `kimberly`, `sonya`, `axl`, `sagat`, `mbison`, `balrog`, `giovanna`.
   - Verified `optional_hand_to_gauge` `:keep` vs `:gauge` parity (`sol`, `baiken`, `giovanna`).
   - Verified `optionalForceSpend.triggersStrike` post-boost distance + `+optstrike` / `:nospend` branching (`may`, `happychaos`).
   - Verified Exceed macro branching (`happychaos`, `giovanna`, `balrog`, `mbison`), Balrog Dash Low Cancel suppression, Rashid Tailwind & Prepare `windDraft` parity, Overdrive selector (`tager`, `taokaka`), Goldlewis `exExtraGaugeCost` & Taokaka `forceCost` legality across Layer 2 and IS-MCTS, policy/UI/engine parity, zero hardcoded fighter-key branches in `src/ai/`, and Turn-1 macro enumeration + Modern policy execution across **all 63 playable fighters**.
2. **Full Test Suite (all 42 test files in `package.json`):**
   - All 42 test files passed with **0 failures** (`tests/calibration.test.ts` verified standalone within `< 2 us` `Phi_post` and `< 5 us` `V_leaf` hot-path budgets; `native/generated/card-dsl.json` refreshed via `npm run native:export-roster` so `tests/native-protocol.test.ts` passes cleanly).
   - Strict worker TypeScript check (`tsc --noEmit --strict src/ai/worker/index.ts`): **0 errors**.
3. **Post-Fix All-63-Fighters Headless Smoke Sweep (`Modern Warrior`, `rollouts: 8`, `maxTurns: 80`):**
   - **63 / 63 playable fighters** exercised across **32 complete matches** (`Engine.runHeadlessMatch`):
   - **Decisive KOs:** `32 / 32` (avg `33.8` turns, zero stalls)
   - **Illegal action fallbacks:** `0`
   - **Crashes:** `0`
4. **Bundle, Build & Lint:**
   - `node scripts/build-game.mjs` rebuilt `exceed_poc.html` cleanly.
   - `compile_applet` and `lint_applet` (`tsc --noEmit`) passed with 0 errors.

---

## 4. Follow-Up Tasks 1–4: Preview, Mid-Strike Yields, Layer 1/Layer 2 & Live E2E Parity

### 4.1 Task 1 — Strike Preview vs. Engine Resolution Parity (`game/preview.js`)
- Aligned `canPlayEXCard` / Gauge affordability preview with `game/engine.js` (`freeIfEmptyHand` EX cost exemption for Dan `haoh_gadouken`, `canAffordEXStrike` fallback).
- Added stochastic variance flagging (`hasStochasticVariance` for top-deck / Wild Swing variance such as Dan `koryuken`), Rashid Tailwind intermediate path detection (`pathEntersOrCrosses`) and Hit-time `oppOnWhirlwindAtHitStart` tracking across post-Hit pushes (`rashid_spinning_mixer`), Akuma `doublePositivePowBonuses` (`demon_armageddon`), Platinum pre-revive `plat_miracle_jeanne`, and Tager post-Gauge-payment `spdPerGaugeCard` (`tager_genesic_emerald_tager_buster`).
- Preserved fallback public boost modifiers (`_unresolved` marker on synthetic/test boosts so `computeVisibleBoostMods(oppPub)` respects test overrides cleanly).

### 4.2 Task 2 — Interactive Mid-Strike & Yield Choices Parity (`src/ai/layer2/yield-policy.ts`, `game/ai.js`, `game/ui.js`)
- Extended `resolveStrikeYield` and `StrikeYieldRequest` (`selfCannotHitIfSideSwap`, `named_choice_effect` `close`, `self_move` filtering against `rangeImmuneRanges`).
- Aligned `resolveAIStrikeRequest` and Coach `adviseCurrentDecision` `exec.kind` branches (`mid_wind_enhanced`, `mid_place_whirlwind`, `mid_altair_consume_whirlwind`, `mid_gauge_spend_scaling`, `mid_scorpion_exceed_pull`), preserved Initiator context (`isInitiator && this.pendingFreeCritical` / `iInitiated && this.pendingFreeCritical`), and passed `oppBoostMods: boostModsFromKeys(...)` into yield evaluation in `game/ui.js`.

### 4.3 Task 3 — Layer 1 Belief Engine & Layer 2 CFR+ Kit Parity (`src/ai/layer1/*`, `src/ai/layer2/*`)
- Achieved **100% reach parity** between Layer 1 `CardPool.canReach` and Layer 2 `canCardReachAtDist` across all **63 fighters** (`exceeded` true/false × `dist` 1..6 × `gauge` 0/1/3):
  - Fixed strict-TS coordinate narrowing (`atkNum`/`defNum`), `!freeGauge` guard on `minGaugeExtra` and `perGaugeSpendMax` (Exceeded Hakumen at 0 Gauge), exact landing validation via `beforeMoveAsFar` and `beforeMoveThenClose` (`vega`, `cammy`), and `oppHandCount` / spare-Force gating on `beforeOptionalForceSpendForPull` (Exceeded Scorpion) forwarded through `bayesian-updater.ts` `buildReachOpts`.
  - Verified deck composition (`30` / `32` main deck cards excluding out-of-play Astral/Fatality/Deus), zone conservation in `buildOpponentBeliefForTier`, Dan EX `enumerateActorStrikeActions`, finite `solveStrike` values, and strict IEEE-754 `v1 + v2 === 0` antisymmetry in `evaluatePostStrikeState`.

### 4.4 Task 4 — Regression Tests, Build & Headless Browser E2E Verification
- Added `tests/roster-parity-tasks1-3.test.ts` and registered it in `package.json` (**43 test files / 360 subtests passed, `0` failures**; `tsc --noEmit` **0 errors**; `node scripts/build-game.mjs` rebuilt `exceed_poc.html`).
- Verified live `http://localhost:3000` end-to-end in headless Chromium (`playwright-cli`): confirmed all 63 fighters load, `ModernWorkerBridge.status()` initializes cleanly, selecting Rashid vs Champion CPU Balrog renders the live arena, hovering EX `Eagle Spike` displays exact Tailwind `Before: Close 3` + `Hit: Push CPU 2 (-5 HP)` board telegraphs, executing a Strike + Champion CPU turn updates HP/Gauge/Discard/Round cleanly, and browser console recorded **0 errors and 0 warnings**.

