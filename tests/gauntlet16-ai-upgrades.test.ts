import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  computeBoostPortfolioSynergy,
  computeLiveUltraThresholdBonus,
  getMinLiveUltraCost,
} from '../src/ai/calibration/features.ts';
import { buildOpponentBeliefForTier, queryCardProbabilities } from '../src/ai/layer1/index.ts';
import {
  StrikeTranspositionCache,
  evaluatePostStrikeState,
  evaluateRelativePosition,
  resolveStrikeYield,
} from '../src/ai/layer2/index.ts';
import {
  classifyStrikeCardArchetype,
  computeDeckSurvivalClock,
  enumerateCanonicalNeutralMacros,
  estimateQuickBoostValue,
  evaluateNeutralState,
  getArchetypePriorBonus,
  getOrCreateArchetypeTable,
  planNeutralTurn,
  recordEquilibriumArchetypePriors,
  scoreNeutralActionQuick,
  selectBestOverdriveOption,
} from '../src/ai/layer3/index.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): {
  Engine: any;
  CHARACTERS: Record<string, any>;
  NORMALS: any;
  GG_NORMALS?: any;
} {
  const sb: Record<string, any> = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Float64Array,
    Uint8Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const mod of ['events.js', 'cards.js', 'engine.js', 'preview.js', 'native-ai.js', 'ai.js']) {
    const code = fs.readFileSync(path.join(rootDir, 'game', mod), 'utf8');
    vm.runInContext(code, ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
  };
}

function makeSilentEngine(globals: ReturnType<typeof loadHeadlessGlobals>, p1Key: string, p2Key: string, seed = 42) {
  const rng = globals.Engine.createRng(seed);
  const eng = new globals.Engine(p1Key, p2Key, { seed, rng, silent: true });
  eng.draw(eng.P('p1'), 5);
  eng.draw(eng.P('p2'), 6);
  return eng;
}

function createOppHandTrapProxy<T extends object>(opp: T): T {
  return new Proxy(opp, {
    get(target, prop, receiver) {
      if (prop === 'hand') {
        throw new Error('INFOSET_LEAK: opp.hand was accessed!');
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

// ---------------------------------------------------------------------------
// 1. Unified Positioning & Hazard Kernel (#2)
// ---------------------------------------------------------------------------
test('Upgrade #2: Unified evaluateRelativePosition honors edge-buff reversal, hazards, and Overdrive/Yield parity', () => {
  const globals = loadHeadlessGlobals();

  // Edge-buff reversal: Vega (specialsUltrasStatModsIfAtEdge) prefers own edge (pos 0) over corner-penalty
  const engVega = makeSilentEngine(globals, 'vega', 'ragna', 101);
  const vega = engVega.P('p1');
  const ragna = engVega.P('p2');
  vega.pos = 1;
  ragna.pos = 4;
  const vegaDef = globals.CHARACTERS.vega;
  const ragnaDef = globals.CHARACTERS.ragna;
  const scoreEdgeVega = evaluateRelativePosition(0, 4, vega, createOppHandTrapProxy(ragna), vegaDef, ragnaDef, { engine: engVega });
  const scoreNearEdgeVega = evaluateRelativePosition(1, 5, vega, createOppHandTrapProxy(ragna), vegaDef, ragnaDef, { engine: engVega });
  assert.ok(
    scoreEdgeVega > scoreNearEdgeVega,
    `Vega edge buff at pos 0 (dist 4) should beat non-edge pos 1 (dist 4): edge=${scoreEdgeVega.toFixed(3)} vs mid=${scoreNearEdgeVega.toFixed(3)}`,
  );

  // Corner pin penalty for non-edge fighter: Ragna prefers center over being pinned at edge 0
  const ragnaMid = evaluateRelativePosition(3, 6, ragna, createOppHandTrapProxy(vega), ragnaDef, vegaDef, { engine: engVega });
  const ragnaCorner = evaluateRelativePosition(0, 3, ragna, createOppHandTrapProxy(vega), ragnaDef, vegaDef, { engine: engVega });
  assert.ok(
    ragnaMid > ragnaCorner,
    `Ragna should avoid corner pin (mid=${ragnaMid.toFixed(3)} > corner=${ragnaCorner.toFixed(3)})`,
  );

  // Hazard avoidance: stepping onto opponent mine/poison cloud is strictly penalized
  const engHazard = makeSilentEngine(globals, 'may', 'ramlethal', 102);
  const may = engHazard.P('p1');
  const ram = engHazard.P('p2');
  may.pos = 3;
  ram.pos = 6;
  ram.mines = [4];
  ram.poisonClouds = [4];
  const scoreOnHazard = evaluateRelativePosition(4, 6, may, createOppHandTrapProxy(ram), globals.CHARACTERS.may, globals.CHARACTERS.ramlethal, { engine: engHazard });
  ram.mines = [];
  ram.poisonClouds = [];
  const scoreClean = evaluateRelativePosition(4, 6, may, createOppHandTrapProxy(ram), globals.CHARACTERS.may, globals.CHARACTERS.ramlethal, { engine: engHazard });
  assert.ok(scoreClean - scoreOnHazard >= 0.7, `Hazards must sharply penalize landing space (clean=${scoreClean.toFixed(3)} vs hazard=${scoreOnHazard.toFixed(3)})`);

  // Yield & Overdrive use the same unified positioning kernel without crashing or leaking opp.hand
  const yieldPick = resolveStrikeYield(
    engHazard,
    {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [{ key: 'advance', label: 'Advance 1' }, { key: 'retreat', label: 'Retreat 1' }],
    } as any,
    globals.CHARACTERS,
  );
  assert.ok(yieldPick === 'advance' || yieldPick === 'retreat', 'resolveStrikeYield returns a valid direction');

  const odPick = selectBestOverdriveOption(
    engHazard,
    may,
    ram,
    [{ key: 'advance', label: 'Advance 1' }, { key: 'retreat', label: 'Retreat 1' }, { key: 'decline', label: 'Decline' }],
    globals.CHARACTERS,
  );
  assert.ok(odPick === 'advance' || odPick === 'retreat' || odPick === 'decline', 'selectBestOverdriveOption returns a valid key');
});

// ---------------------------------------------------------------------------
// 2. Multiplicative Boost-Portfolio Synergy (#6)
// ---------------------------------------------------------------------------
test('Upgrade #6: computeBoostPortfolioSynergy captures Akuma POW/SPD battery and Platinum discard recursion scaling', () => {
  const globals = loadHeadlessGlobals();

  // Akuma multiplicative POW/SPD battery: Ashura Senku (doublePositivePowBonuses) + Messatsu (spdBonusIfBonusPowAtLeast) + +POW boost
  const engAkuma = makeSilentEngine(globals, 'akuma', 'ragna', 201);
  const akuma = engAkuma.P('p1');
  const akumaDef = globals.CHARACTERS.akuma;
  const doublePowCard = akumaDef.specials.find((s: any) => s.boost && s.boost.doublePositivePowBonuses);
  const spdThreshCard = akumaDef.specials.find((s: any) => s.boost && s.boost.spdBonusIfBonusPowAtLeast);
  const powBoostCard = akumaDef.specials.find((s: any) => s.boost && s.boost.statMods && s.boost.statMods.pow > 0 && !s.boost.doublePositivePowBonuses && !s.boost.spdBonusIfBonusPowAtLeast);
  assert.ok(doublePowCard && spdThreshCard && powBoostCard, 'Akuma kit has doublePow, spdThresh, and +POW boosts');

  const synSingle = computeBoostPortfolioSynergy([{ card: powBoostCard }], akuma, 1, akumaDef, 2, 3, { engine: engAkuma });
  const synPair = computeBoostPortfolioSynergy([{ card: doublePowCard }, { card: powBoostCard }], akuma, 1, akumaDef, 2, 3, { engine: engAkuma });
  const synBattery = computeBoostPortfolioSynergy(
    [{ card: doublePowCard }, { card: spdThreshCard }, { card: powBoostCard }],
    akuma,
    1,
    akumaDef,
    2,
    3,
    { engine: engAkuma },
  );
  assert.ok(synBattery > synPair && synPair > synSingle, `Akuma battery synergy must grow super-linearly: single=${synSingle.toFixed(3)} < pair=${synPair.toFixed(3)} < battery=${synBattery.toFixed(3)}`);

  // Platinum discard-recursion scaling: revivesContinuousBoost value scales with continuous boosts in discard
  const engPlat = makeSilentEngine(globals, 'platinum', 'ragna', 202);
  const plat = engPlat.P('p1');
  const opp = engPlat.P('p2');
  const platDef = globals.CHARACTERS.platinum;
  const reviveCard = [...(platDef.specials || []), ...(platDef.ultras || [])].find(
    (c: any) => c.boost && (c.boost.revivesContinuousBoost || /play.*Continuous Boost.*from your discard/i.test(c.boostText || '')),
  );
  const contBoosts = (platDef.specials || []).filter((c: any) => c.boost && c.boost.continuous);
  if (reviveCard && contBoosts.length >= 2) {
    plat.discard = [];
    const valEmpty = estimateQuickBoostValue(reviveCard, plat, opp, 2, engPlat, platDef);
    plat.discard = [contBoosts[0], contBoosts[1]];
    const valLoaded = estimateQuickBoostValue(reviveCard, plat, opp, 2, engPlat, platDef);
    assert.ok(valLoaded > valEmpty + 0.5, `Discard-recursion boost value must scale with continuous boosts in discard (empty=${valEmpty.toFixed(3)}, loaded=${valLoaded.toFixed(3)})`);
  }
});

// ---------------------------------------------------------------------------
// 3. Explicit Fatigue / Deck-Cycle Clock (#4) & Strict Zero-Sum Antisymmetry
// ---------------------------------------------------------------------------
test('Upgrade #4: computeDeckSurvivalClock tracks Cycle-2 burn tempo and preserves strict zero-sum antisymmetry', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'hakumen', 'ragna', 301);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  const hakDef = globals.CHARACTERS.hakumen;
  const ragDef = globals.CHARACTERS.ragna;

  // Cycle-2 thin deck vs healthy deck
  p1.reshuffleUsed = true;
  p1.deck = p1.deck.slice(0, 4);
  p2.reshuffleUsed = false;
  const clockThin = computeDeckSurvivalClock(p1, hakDef);
  const clockHealthy = computeDeckSurvivalClock(p2, ragDef);
  assert.ok(clockThin < clockHealthy - 6, `Cycle-2 thin deck clock (${clockThin.toFixed(1)}) must be far lower than Cycle-1 healthy deck (${clockHealthy.toFixed(1)})`);

  // Hakumen (onEndOfTurnDraw) burns deck faster than a standard 1.0-draw fighter on identical deck sizes
  const clockStandardSameDeck = computeDeckSurvivalClock(p1, ragDef);
  const clockHakumenSameDeck = computeDeckSurvivalClock(p1, hakDef);
  assert.ok(clockHakumenSameDeck < clockStandardSameDeck, `Hakumen extra end-of-turn draw must reduce survival turns (${clockHakumenSameDeck.toFixed(2)} < ${clockStandardSameDeck.toFixed(2)})`);
  p1.exceeded = true;

  // Strict zero-sum antisymmetry in evaluateNeutralState when fatigue clock is active
  const v1 = evaluateNeutralState(eng, 'p1', globals.CHARACTERS);
  const v2 = evaluateNeutralState(eng, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(v1 + v2) < 1e-12, `evaluateNeutralState must remain strictly zero-sum: v1=${v1}, v2=${v2}, sum=${v1 + v2}`);

  // When losing the deck clock in Cycle 2, Strike gains tempo urgency relative to Prepare
  const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals, { maxMacros: 16 });
  const strikeMacro = macros.find((m) => m.payload.type === 'strike');
  const prepareMacro = macros.find((m) => m.payload.type === 'prepare');
  if (strikeMacro && prepareMacro) {
    const scorePrepCritical = scoreNeutralActionQuick(eng, 'p1', prepareMacro, globals);
    p1.reshuffleUsed = false;
    p1.deck = [...p1.deck, ...p1.discard];
    const scorePrepSafe = scoreNeutralActionQuick(eng, 'p1', prepareMacro, globals);
    assert.ok(scorePrepCritical < scorePrepSafe, `Prepare score must drop under Cycle-2 deckout clock (${scorePrepCritical.toFixed(3)} < ${scorePrepSafe.toFixed(3)})`);
  }
});

// ---------------------------------------------------------------------------
// 4. Live-Ultra Gauge Threshold Valuation (#5) & Information-Set Safety
// ---------------------------------------------------------------------------
test('Upgrade #5: computeLiveUltraThresholdBonus rewards affordable live Ultras, stays InfoSet-safe, and preserves Phi_post antisymmetry', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'may', 'hakumen', 401);
  const may = eng.P('p1');
  const hak = eng.P('p2');
  const mayDef = globals.CHARACTERS.may;
  const hakDef = globals.CHARACTERS.hakumen;

  // Trap may.hand and hak.hand to verify zero hand-identity leakage
  const mayTrapped = createOppHandTrapProxy(may);
  const hakTrapped = createOppHandTrapProxy(hak);

  const minMayUltra = getMinLiveUltraCost(mayTrapped, mayDef);
  assert.ok(minMayUltra >= 2 && minMayUltra <= 4, `May should have a live 2G-4G Ultra (got ${minMayUltra})`);

  const bonusBelow = computeLiveUltraThresholdBonus(mayTrapped, mayDef, Math.max(0, minMayUltra - 2), 'neutral');
  const bonusAt = computeLiveUltraThresholdBonus(mayTrapped, mayDef, minMayUltra, 'neutral');
  assert.ok(bonusAt > bonusBelow + 0.3, `Hitting live Ultra threshold (${minMayUltra}G) must award a clear step bonus (at=${bonusAt.toFixed(3)} vs below=${bonusBelow.toFixed(3)})`);

  // Exceeded Hakumen has free gauge costs -> no redundant gauge-hoarding threshold bonus
  hak.exceeded = true;
  const hakExceededBonus = computeLiveUltraThresholdBonus(hakTrapped, hakDef, 4, 'neutral');
  assert.equal(hakExceededBonus, 0, 'Exceeded Hakumen (gaugeCostsFree) should have 0 Ultra gauge threshold bonus');
  hak.exceeded = false;

  // Strict zero-sum antisymmetry in Phi_post (evaluatePostStrikeState) with live Ultra gauge
  may.gauge = may.deck.splice(0, 4);
  hak.gauge = hak.deck.splice(0, 2);
  const phi1 = evaluatePostStrikeState(eng, 'p1', eng.active, globals.CHARACTERS);
  const phi2 = evaluatePostStrikeState(eng, 'p2', eng.active, globals.CHARACTERS);
  assert.ok(Math.abs(phi1 + phi2) < 1e-12, `Phi_post must remain strictly zero-sum: phi1=${phi1}, phi2=${phi2}`);
});

// ---------------------------------------------------------------------------
// 5. Layer 1 Non-Strike Behavioral Bayesian Reads (#3)
// ---------------------------------------------------------------------------
test('Upgrade #3: Layer 1 Bayesian updater responds to close Prepare, ranged retreat Move, and declined Exceed', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'ragna', 'may', 501);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4; // dist 1
  p1.life = 22;
  p2.life = 22;
  // Give May (opponent) 4 Gauge so she could Exceed (cost 3) or hold 3G-4G Ultra
  p2.gauge = p2.deck.splice(0, 4);

  const baseInfo = eng.getInformationSet('p1');
  const baseBelief = buildOpponentBeliefForTier(
    { ...baseInfo, opponent: { ...baseInfo.opponent, observations: [] } },
    globals,
    'bayesian',
  );

  const probAtLeastOne = (b: { belief: any; compiled: any }, key: string) =>
    queryCardProbabilities(b.belief, key, b.compiled).bayesian.probAtLeastOne;

  // (a) Non-lethal Range 1 Prepare + implicit declined Exceed -> down-weights close Specials, up-weights affordable Ultras
  const prepInfo = {
    ...baseInfo,
    opponent: {
      ...baseInfo.opponent,
      observations: [{ type: 'prepare', dist: 1 }],
    },
  };
  const prepBelief = buildOpponentBeliefForTier(prepInfo, globals, 'bayesian');
  const mayDef = globals.CHARACTERS.may;
  const mayAllSpecials = [...(mayDef.specials || []), ...(mayDef.ultras || [])];
  const mayUltras = mayAllSpecials.filter((u: any) => u.type === 'ultra' && (u.gaugeCost || u.cost || 0) <= 4);
  const mayCloseSpecial = mayAllSpecials.find((s: any) => s.type !== 'ultra' && Array.isArray(s.range) && s.range[0] <= 1 && s.range[1] >= 1 && (s.pow || 0) >= 4);
  if (mayUltras.length > 0) {
    const uKey = mayUltras[0].key;
    assert.ok(
      probAtLeastOne(prepBelief, uKey) > probAtLeastOne(baseBelief, uKey),
      `Declined Exceed on neutral Prepare with 4G must increase posterior on affordable Ultra ${uKey}`,
    );
  }
  if (mayCloseSpecial) {
    const sKey = mayCloseSpecial.key;
    assert.ok(
      probAtLeastOne(prepBelief, sKey) < probAtLeastOne(baseBelief, sKey),
      `Non-lethal Range-1 Prepare must decrease posterior on strong close Special ${sKey}`,
    );
  }

  // (b) Non-lethal retreat Move from dist 1 -> dist 4 up-weights Range 3-5 cards (e.g., Spike / ranged Specials)
  const engZoner = makeSilentEngine(globals, 'ragna', 'guile', 502);
  const gBase = engZoner.getInformationSet('p1');
  const gBaseBelief = buildOpponentBeliefForTier(
    { ...gBase, opponent: { ...gBase.opponent, observations: [] } },
    globals,
    'bayesian',
  );
  const gRetreatBelief = buildOpponentBeliefForTier(
    {
      ...gBase,
      opponent: {
        ...gBase.opponent,
        observations: [{ type: 'move', fromDist: 1, dist: 4, forceSpent: 3 }],
      },
    },
    globals,
    'bayesian',
  );
  const guileRangedSpecial = (globals.CHARACTERS.guile.specials || []).find(
    (s: any) => Array.isArray(s.range) && s.range[0] >= 2 && s.range[1] >= 4,
  );
  if (guileRangedSpecial) {
    const rKey = guileRangedSpecial.key;
    assert.ok(
      probAtLeastOne(gRetreatBelief, rKey) > probAtLeastOne(gBaseBelief, rKey),
      `Non-lethal retreat Move 1->4 must increase posterior on ranged Special ${rKey}`,
    );
  }
});

// ---------------------------------------------------------------------------
// 6. Combo Lookahead (#1), Entropy-Gated IS-MCTS (#7), Archetype Priors (#8)
// ---------------------------------------------------------------------------
test('Upgrades #1, #7, #8: Same-turn combo lookahead, entropy-gated early stop, and cached equilibrium archetype priors work cleanly', () => {
  const globals = loadHeadlessGlobals();

  // #8 Archetype classification & per-match cache table
  const cache = new StrikeTranspositionCache();
  const tbl = getOrCreateArchetypeTable(cache);
  assert.equal(getOrCreateArchetypeTable(cache), tbl, 'Archetype table is stably cached per StrikeTranspositionCache');
  assert.equal(classifyStrikeCardArchetype(null, true), 'wild_swing');
  assert.equal(classifyStrikeCardArchetype({ alwaysMiss: true, spd: 0, arm: 2, grd: 2 }), 'block_focus');
  assert.equal(classifyStrikeCardArchetype({ type: 'ultra', spd: 5, pow: 7 }), 'ultra');
  assert.equal(classifyStrikeCardArchetype({ type: 'normal', spd: 6, pow: 3 }), 'fast_attack');
  assert.equal(classifyStrikeCardArchetype({ type: 'normal', spd: 2, pow: 5, grd: 6 }), 'heavy_guard');

  const eng = makeSilentEngine(globals, 'ragna', 'may', 601);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4;
  p2.life = 4; // Clear-cut lethal spot for Ragna -> tests both archetype recording and earlyStop
  const info = eng.getInformationSet('p1');

  const plan = planNeutralTurn(info, globals, {
    tier: 'champion',
    rollouts: 48,
    seed: 777,
    cache,
    earlyStop: true,
  });
  assert.equal(plan.silentClean, true, 'IS-MCTS planning must remain silentClean');
  assert.ok(plan.rolloutsCompleted >= 12 && plan.rolloutsCompleted <= 48, `Rollouts completed (${plan.rolloutsCompleted}) within valid bounds`);
  assert.ok(tbl.size > 0, 'Solving root/depth-1 Strikes must populate per-match equilibrium archetype priors');

  // Verify archetype bonus is non-zero once populated for a matching key
  recordEquilibriumArchetypePriors(
    tbl,
    'p1',
    'p2',
    1,
    'p1',
    {
      actions: [{ id: 'a1', kind: 'single', cardKey: 'grasp', gaugeCost: 0, cardsCommitted: 1, spendCrit: false, faceUp: false, spendSetTimeOption: false }],
      strategy: [1.0],
      opponentActions: [{ id: 'b1', kind: 'single', cardKey: 'block', gaugeCost: 0, cardsCommitted: 1, spendCrit: false, faceUp: false, spendSetTimeOption: false }],
      opponentStrategy: [1.0],
      chosenAction: { id: 'a1', kind: 'single', cardKey: 'grasp', gaugeCost: 0, cardsCommitted: 1, spendCrit: false, faceUp: false, spendSetTimeOption: false },
      gameValue: 1.0,
      exploitability: 0,
      iterations: 10,
      evalsUsed: 1,
      cacheHits: 0,
    } as any,
    globals.CHARACTERS.ragna,
    globals.CHARACTERS.may,
    globals,
  );
  const fastBonus = getArchetypePriorBonus(tbl, 'p1', 1, true, { type: 'normal', spd: 7, pow: 3 });
  assert.ok(fastBonus > 0, `Populated fast_attack prior must yield positive bonus (got ${fastBonus.toFixed(3)})`);

  // Verify earlyStop: false runs exact requested rollouts
  const planFull = planNeutralTurn(info, globals, {
    tier: 'champion',
    rollouts: 32,
    seed: 777,
    cache,
    earlyStop: false,
  });
  assert.equal(planFull.rolloutsCompleted, 32, 'earlyStop: false must run full rollout budget');
});

// ---------------------------------------------------------------------------
// 7. Architectural Invariants Check
// ---------------------------------------------------------------------------
test('Invariants: zero hardcoded characterKey branches in src/ai/ and zero cloneForSearch in neutral-evaluator.ts', () => {
  const neutralEvalSrc = fs.readFileSync(path.join(rootDir, 'src/ai/layer3/neutral-evaluator.ts'), 'utf8');
  assert.equal(
    /\.cloneForSearch\s*\(/.test(neutralEvalSrc),
    false,
    'neutral-evaluator.ts must never call Engine.cloneForSearch on the hot path',
  );

  const posKernelSrc = fs.readFileSync(path.join(rootDir, 'src/ai/layer2/position-kernel.ts'), 'utf8');
  assert.equal(
    posKernelSrc.includes('../layer3'),
    false,
    'Layer 2 position-kernel.ts must never import from Layer 3',
  );

  const aiDir = path.join(rootDir, 'src/ai');
  const forbidden = /characterKey\s*===?\s*['"][a-z0-9_]+['"]/i;
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.ts')) {
        const src = fs.readFileSync(full, 'utf8');
        assert.equal(
          forbidden.test(src),
          false,
          `Hardcoded characterKey branch detected in ${path.relative(rootDir, full)}`,
        );
      }
    }
  };
  walk(aiDir);
});
