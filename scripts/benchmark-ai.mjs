#!/usr/bin/env node
/**
 * scripts/benchmark-ai.mjs
 *
 * Canonical Strength Benchmark & Promotion Gate Harness for Exceed Fighting System AI.
 * Governed by docs/modern-planner-js-ts-implementation-plan.md (§2.4 & §5.4) and ADR-0014.
 *
 * Modes:
 *   --mode=classic   : Frozen Classic JS self-play baseline (Phase 0)
 *   --mode=promotion : Modern Planner Champion vs Frozen Classic JS Champion across
 *                      both seats on 8 archetype pairs + 10 Quadrant I/III fighters
 *   --mode=ladder    : Modern Planner Champion vs Warrior and Warrior vs Student Elo check
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { compileModernAiBundle } from './build-game.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const gameDir = path.join(rootDir, 'game');

const CORE_MODULES = ['events.js', 'cards.js', 'engine.js', 'preview.js', 'native-ai.js', 'ai.js'];

function createSandbox(includeModernBundle = false) {
  const sb = {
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
  for (const mod of CORE_MODULES) {
    const fullPath = path.join(gameDir, mod);
    const code = fs.readFileSync(fullPath, 'utf8');
    vm.runInContext(code, ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  if (includeModernBundle) {
    const modernBundle = typeof includeModernBundle === 'string' ? includeModernBundle : compileModernAiBundle();
    vm.runInContext(modernBundle, ctx, { filename: 'compiled-modern-ai-bundle.js' });
  }
  return ctx;
}

const ARCHETYPE_PAIRS = [
  ['ryu', 'ken'],
  ['guile', 'potemkin'],
  ['sol', 'ky'],
  ['ragna', 'may'],
  ['chunli', 'zangief'],
  ['faust', 'akuma'],
  ['jin', 'dan'],
  ['hakumen', 'goldlewis'],
];

const QUADRANT_1_3_FIGHTERS = new Set([
  'anji', 'sol', 'noel', 'baiken', 'chipp', 'jacko', 'cviper', 'millia', 'vega', 'zato1',
]);

const QUADRANT_PAIRS = [
  ['anji', 'ryu'],
  ['sol', 'ken'],
  ['noel', 'ragna'],
  ['baiken', 'ky'],
  ['chipp', 'potemkin'],
  ['jacko', 'may'],
  ['cviper', 'guile'],
  ['millia', 'chunli'],
  ['vega', 'zangief'],
  ['zato1', 'sol'],
];

// Calibrated 12-fighter Balance Gauntlet (ADR-0019): official-only, >=3 per season (3 SF, 4 BB, 5 GGST).
// Frozen pool; under canonical Fighter Archetypes (GLOSSARY.md): 3 rushdown, 3 mixup, 2 zoner, 2 footsies, 1 grappler, 1 counter, 0 setup.
const BALANCE_GAUNTLET = [
  'ragna',     // footsies (BB)
  'akuma',     // rushdown (SF)
  'ken',       // rushdown (SF)
  'ino',       // mixup (GGST)
  'may',       // rushdown (GGST)
  'tager',     // grappler (BB)
  'axl',       // zoner (GGST)
  'guile',     // zoner (SF)
  'bang',      // mixup (BB)
  'millia',    // mixup (GGST)
  'ramlethal', // footsies (GGST)
  'hakumen',   // counter (BB)
];

export function classifyFighterSeason(charDef) {
  if (!charDef) return 'unknown';
  if (charDef.isStreetFighter) return 'SF';
  if (charDef.overdrive) return 'BB';
  if (charDef.isMortalKombat) return 'MK';
  if (charDef.isGoldenAxe) return 'GA';
  return 'GGST';
}

let cachedCharacterDefs = null;
export function loadFighterMetadata(fighterKeys) {
  if (!cachedCharacterDefs) {
    const ctx = createSandbox(false);
    cachedCharacterDefs = ctx.CHARACTERS || {};
  }
  const meta = {};
  for (const k of fighterKeys) {
    const charDef = cachedCharacterDefs[k];
    meta[k] = {
      archetype: charDef?.persona?.style || 'unknown',
      season: classifyFighterSeason(charDef),
      isCustom: !!charDef?.isCustom,
    };
  }
  return meta;
}

export function computeBalanceArchetypeDiagnostics(byOpponent, metadataByFighter) {
  const buckets = {};
  const diagnosticWarnings = [];

  for (const [opp, m] of Object.entries(byOpponent || {})) {
    const arch = metadataByFighter?.[opp]?.archetype || 'unknown';
    if (!buckets[arch]) {
      buckets[arch] = { archetype: arch, opponents: [], wins: 0, losses: 0, draws: 0, total: 0, winRate: 0 };
    }
    buckets[arch].opponents.push(opp);
    buckets[arch].wins += m.wins || 0;
    buckets[arch].losses += m.losses || 0;
    buckets[arch].draws += m.draws || 0;
    buckets[arch].total += m.total || 0;

    if ((m.wins || 0) + (m.losses || 0) > 0 && ((m.wins || 0) === 0 || (m.losses || 0) === 0)) {
      diagnosticWarnings.push(`sweep:${opp} (${m.wins || 0}-${m.losses || 0}${m.draws ? `-${m.draws}` : ''})`);
    }
  }

  const byArchetype = {};
  const activeRates = [];
  for (const arch of Object.keys(buckets).sort()) {
    const b = buckets[arch];
    b.winRate = b.total > 0 ? (b.wins + 0.5 * b.draws) / b.total : 0;
    byArchetype[arch] = b;
    if (b.total > 0) {
      activeRates.push(b.winRate);
      if (b.winRate < 0.2 || b.winRate > 0.8) {
        diagnosticWarnings.push(
          `archetype:${arch} (${(b.winRate * 100).toFixed(1)}%, ${b.wins}-${b.losses}${b.draws ? `-${b.draws}` : ''})`,
        );
      }
    }
  }

  const polarizationSpread = activeRates.length >= 2
    ? Math.max(...activeRates) - Math.min(...activeRates)
    : 0;

  return { byArchetype, polarizationSpread, diagnosticWarnings };
}

export function computeGauntletArchetypeGate(fighters, summaries, metadataByFighter) {
  const groups = {};
  for (const f of fighters) {
    const arch = metadataByFighter?.[f]?.archetype || 'unknown';
    const season = metadataByFighter?.[f]?.season || 'unknown';
    if (!groups[arch]) {
      groups[arch] = { archetype: arch, fighters: [], seasonsSet: new Set(), wins: 0, losses: 0, draws: 0, totalGames: 0, rateSum: 0 };
    }
    const g = groups[arch];
    const s = summaries[f] || { wins: 0, losses: 0, draws: 0, totalGames: 0, winRate: 0 };
    g.fighters.push(f);
    g.seasonsSet.add(season);
    g.wins += s.wins || 0;
    g.losses += s.losses || 0;
    g.draws += s.draws || 0;
    g.totalGames += s.totalGames || 0;
    g.rateSum += s.winRate || 0;
  }

  const byArchetype = {};
  const archetypeMeanOutOfBand = [];
  const sameSeasonArchetypes = [];
  for (const arch of Object.keys(groups).sort()) {
    const g = groups[arch];
    const seasons = [...g.seasonsSet].sort();
    const meanWinRate = g.fighters.length ? g.rateSum / g.fighters.length : 0;
    byArchetype[arch] = {
      archetype: arch,
      fighters: g.fighters,
      seasons,
      distinctSeasons: seasons.length,
      wins: g.wins,
      losses: g.losses,
      draws: g.draws,
      totalGames: g.totalGames,
      meanWinRate,
    };
    if (meanWinRate < 0.45 || meanWinRate > 0.55) {
      archetypeMeanOutOfBand.push(arch);
    }
    if (g.fighters.length >= 2 && seasons.length < 2) {
      sameSeasonArchetypes.push(arch);
    }
  }

  return { byArchetype, archetypeMeanOutOfBand, sameSeasonArchetypes };
}

function wilsonInterval(k, n, z = 1.95996) {
  if (n === 0) return [0, 0];
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = arr.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function runBenchmark(opts = {}) {
  const ctx = createSandbox(false);
  const runsPerMatchup = opts.runs || 1;
  const baseSeed = opts.seed || 10000;
  const maxTurns = opts.maxTurns || 90;
  const difficulty = opts.difficulty || 'champion';

  const scheduled = [];
  const addPair = (c1, c2, isQuad) => {
    scheduled.push({ p1: c1, p2: c2, isQuad });
    scheduled.push({ p1: c2, p2: c1, isQuad });
  };

  for (const [a, b] of ARCHETYPE_PAIRS) {
    addPair(a, b, QUADRANT_1_3_FIGHTERS.has(a) || QUADRANT_1_3_FIGHTERS.has(b));
  }
  for (const [a, b] of QUADRANT_PAIRS) {
    addPair(a, b, true);
  }

  const results = [];
  let seedCounter = baseSeed;

  for (let r = 0; r < runsPerMatchup; r++) {
    for (const match of scheduled) {
      seedCounter++;
      const res = vm.runInContext(
        `Engine.runHeadlessMatch("${match.p1}", "${match.p2}", { seed: ${seedCounter}, maxTurns: ${maxTurns}, difficulty: "${difficulty}" })`,
        ctx,
      );
      results.push({
        p1: match.p1,
        p2: match.p2,
        isQuad: match.isQuad,
        winner: res.winner,
        reason: res.reason,
        turns: res.turns,
        rounds: res.rounds,
        p1Life: res.p1Life,
        p2Life: res.p2Life,
        illegalFallbacks: res.illegalFallbacks || 0,
      });
    }
  }

  const total = results.length;
  const p1Wins = results.filter((r) => r.winner === 'p1').length;
  const p2Wins = results.filter((r) => r.winner === 'p2').length;
  const draws = results.filter((r) => !r.winner || r.winner === 'draw').length;
  const selfMills = results.filter((r) => r.reason === 'deckout').length;
  const illegalTotal = results.reduce((acc, r) => acc + r.illegalFallbacks, 0);
  const turnsArr = results.map((r) => r.turns);
  const meanTurns = turnsArr.reduce((a, b) => a + b, 0) / (total || 1);
  const p95Turns = percentile(turnsArr, 95);
  const quadResults = results.filter((r) => r.isQuad);
  const quadTotal = quadResults.length;
  const quadP1Wins = quadResults.filter((r) => r.winner === 'p1').length;
  const [ciLow, ciHigh] = wilsonInterval(p1Wins, total);

  return {
    totalGames: total,
    p1Wins,
    p2Wins,
    draws,
    seat1WinRate: total ? p1Wins / total : 0,
    wilsonCi95: [ciLow, ciHigh],
    quadrant1And3WinRate: quadTotal ? quadP1Wins / quadTotal : 0,
    quadrantTotalGames: quadTotal,
    selfMillRate: total ? selfMills / total : 0,
    meanTurns: Number(meanTurns.toFixed(1)),
    p95Turns,
    illegalFallbacks: illegalTotal,
    results,
  };
}

/**
 * Promotion Gate Benchmark (ADR-0001 / ADR-0014 / Milestone 3 §5.4):
 * Runs Modern Planner Champion vs Frozen Classic JS Champion in both seats.
 */
export function runPromotionGateBenchmark(opts = {}) {
  const ctx = createSandbox(true);
  const baseSeed = opts.seed || 20000;
  const maxTurns = opts.maxTurns || 80;
  const rollouts = opts.rollouts || 64;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 80;
  const pairs = opts.quick
    ? [...ARCHETYPE_PAIRS.slice(0, 4), ...QUADRANT_PAIRS]
    : [...ARCHETYPE_PAIRS, ...QUADRANT_PAIRS];

  const results = [];
  let seedCounter = baseSeed;
  const globals = {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };

  for (const [fA, fB] of pairs) {
    // Match 1: Modern as P1 (fA) vs Classic as P2 (fB)
    // Match 2: Classic as P1 (fB) vs Modern as P2 (fA)
    const seats = [
      { p1: fA, p2: fB, modernSeat: 'p1', modernFighter: fA },
      { p1: fB, p2: fA, modernSeat: 'p2', modernFighter: fA },
    ];
    for (const s of seats) {
      seedCounter++;
      const modernPolicy = ctx.ExceedModernAI.createModernAiPolicy('champion', globals, {
        seed: seedCounter * 31,
        rollouts,
        rootStrikeSamples,
        rootStrikeIterations,
      });
      const res = ctx.Engine.runHeadlessMatch(s.p1, s.p2, {
        seed: seedCounter,
        maxTurns,
        difficulty: 'champion',
        p1Policy: s.modernSeat === 'p1' ? modernPolicy : undefined,
        p2Policy: s.modernSeat === 'p2' ? modernPolicy : undefined,
      });
      const modernWon = res.winner === s.modernSeat;
      const classicWon = res.winner && res.winner !== s.modernSeat && res.winner !== 'draw';
      results.push({
        p1: s.p1,
        p2: s.p2,
        modernSeat: s.modernSeat,
        modernFighter: s.modernFighter,
        isQuadFighter: QUADRANT_1_3_FIGHTERS.has(s.modernFighter),
        winner: res.winner,
        modernWon,
        classicWon: !!classicWon,
        reason: res.reason,
        turns: res.turns,
        illegalFallbacks: res.illegalFallbacks || 0,
      });
    }
  }

  const total = results.length;
  const modernWins = results.filter((r) => r.modernWon).length;
  const classicWins = results.filter((r) => r.classicWon).length;
  const draws = total - modernWins - classicWins;
  const illegalFallbacks = results.reduce((a, r) => a + r.illegalFallbacks, 0);
  const [ciLow, ciHigh] = wilsonInterval(modernWins, total);

  const quadGames = results.filter((r) => r.isQuadFighter);
  const quadModernWins = quadGames.filter((r) => r.modernWon).length;
  const perQuadFighter = {};
  for (const f of QUADRANT_1_3_FIGHTERS) {
    const fg = results.filter((r) => r.modernFighter === f);
    if (fg.length > 0) {
      const w = fg.filter((r) => r.modernWon).length;
      perQuadFighter[f] = { wins: w, total: fg.length, wr: w / fg.length };
    }
  }
  const zeroPercentQuadFighters = Object.entries(perQuadFighter)
    .filter(([, s]) => s.wins === 0)
    .map(([f]) => f);

  const overallWr = total ? modernWins / total : 0;
  const quadWr = quadGames.length ? quadModernWins / quadGames.length : 0;
  const gatePassed =
    illegalFallbacks === 0 &&
    overallWr >= 0.55 &&
    ciLow > 0.5 &&
    quadWr >= 0.55 &&
    zeroPercentQuadFighters.length === 0;

  return {
    totalGames: total,
    modernWins,
    classicWins,
    draws,
    overallWinRate: overallWr,
    wilsonCi95: [ciLow, ciHigh],
    quadrantWinRate: quadWr,
    quadrantTotalGames: quadGames.length,
    perQuadFighter,
    zeroPercentQuadFighters,
    illegalFallbacks,
    gatePassed,
    results,
  };
}

/**
 * Difficulty Ladder Monotonicity Check: Champion > Warrior > Student.
 */
export function runLadderBenchmark(opts = {}) {
  const ctx = createSandbox(true);
  const baseSeed = opts.seed || 30000;
  const maxTurns = opts.maxTurns || 75;
  const matchups = opts.pairs || [
    ['ryu', 'ken'],
    ['sol', 'ky'],
    ['ragna', 'may'],
    ['guile', 'potemkin'],
  ];
  const globals = {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };

  const runTierDuel = (strongTier, weakTier, seedOffset) => {
    let strongWins = 0;
    let total = 0;
    let illegal = 0;
    let seed = baseSeed + seedOffset;
    for (const [fA, fB] of matchups) {
      for (const strongSeat of ['p1', 'p2']) {
        seed++;
        const strongPol = ctx.ExceedModernAI.createModernAiPolicy(strongTier, globals, {
          seed: seed * 17,
          rollouts: strongTier === 'champion' ? 60 : strongTier === 'warrior' ? 24 : 10,
          rootStrikeSamples: strongTier === 'champion' ? 28 : strongTier === 'warrior' ? 16 : 8,
        });
        const weakPol = ctx.ExceedModernAI.createModernAiPolicy(weakTier, globals, {
          seed: seed * 29,
          rollouts: weakTier === 'champion' ? 60 : weakTier === 'warrior' ? 24 : 10,
          rootStrikeSamples: weakTier === 'champion' ? 28 : weakTier === 'warrior' ? 16 : 8,
        });
        const res = ctx.Engine.runHeadlessMatch(fA, fB, {
          seed,
          maxTurns,
          p1Policy: strongSeat === 'p1' ? strongPol : weakPol,
          p2Policy: strongSeat === 'p2' ? strongPol : weakPol,
        });
        total++;
        illegal += res.illegalFallbacks || 0;
        if (res.winner === strongSeat) strongWins++;
      }
    }
    return { strongTier, weakTier, strongWins, total, winRate: total ? strongWins / total : 0, illegal };
  };

  const champVsWarrior = runTierDuel('champion', 'warrior', 0);
  const warriorVsStudent = runTierDuel('warrior', 'student', 1000);
  const champVsStudent = runTierDuel('champion', 'student', 2000);

  return {
    champVsWarrior,
    warriorVsStudent,
    champVsStudent,
    monotonic:
      champVsWarrior.winRate >= 0.5 &&
      warriorVsStudent.winRate >= 0.5 &&
      champVsStudent.winRate > 0.5,
  };
}

/**
 * Milestone 4 Strength Benchmark:
 * Head-to-head match between Calibrated (Phi_post + V_leaf) Modern Planner
 * and Analytic Bootstrap (Phi_0 + H_neutral) Modern Planner across all 41 fighters in both seats.
 */
export function runCalibratedVsBaselineBenchmark(opts = {}) {
  const ctx = createSandbox(true);
  const baseSeed = opts.seed || 40000;
  const maxTurns = opts.maxTurns || 75;
  const rollouts = opts.rollouts || 48;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 64;
  const tier = opts.tier || 'champion';
  const globals = {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };

  const fighters = Object.keys(ctx.CHARACTERS).sort();
  const limit = opts.pairsLimit || fighters.length;
  const results = [];
  let seedCounter = baseSeed;

  for (let i = 0; i < limit; i++) {
    const fA = fighters[i];
    const fB = fighters[(i + 7) % fighters.length];
    const seats = [
      { p1: fA, p2: fB, calSeat: 'p1', calFighter: fA },
      { p1: fB, p2: fA, calSeat: 'p2', calFighter: fA },
    ];
    for (const s of seats) {
      seedCounter++;
      const calPol = ctx.ExceedModernAI.createModernAiPolicy(tier, globals, {
        seed: seedCounter * 31,
        rollouts,
        rootStrikeSamples,
        rootStrikeIterations,
        useAnalyticBaseline: false,
      });
      const basePol = ctx.ExceedModernAI.createModernAiPolicy(tier, globals, {
        seed: seedCounter * 31,
        rollouts,
        rootStrikeSamples,
        rootStrikeIterations,
        useAnalyticBaseline: true,
      });
      const res = ctx.Engine.runHeadlessMatch(s.p1, s.p2, {
        seed: seedCounter,
        maxTurns,
        p1Policy: s.calSeat === 'p1' ? calPol : basePol,
        p2Policy: s.calSeat === 'p2' ? calPol : basePol,
      });
      const calWon = res.winner === s.calSeat;
      const baseWon = !!res.winner && res.winner !== s.calSeat && res.winner !== 'draw';
      results.push({
        p1: s.p1,
        p2: s.p2,
        calSeat: s.calSeat,
        calFighter: s.calFighter,
        winner: res.winner,
        calWon,
        baseWon,
        turns: res.turns,
        illegalFallbacks: res.illegalFallbacks || 0,
      });
    }
  }

  const total = results.length;
  const calWins = results.filter((r) => r.calWon).length;
  const baseWins = results.filter((r) => r.baseWon).length;
  const draws = total - calWins - baseWins;
  const decisive = calWins + baseWins;
  const illegalFallbacks = results.reduce((a, r) => a + r.illegalFallbacks, 0);
  const [ciLow, ciHigh] = wilsonInterval(calWins, total);

  return {
    totalGames: total,
    fightersTested: limit,
    calWins,
    baseWins,
    draws,
    winRate: total ? calWins / total : 0,
    decisiveWinRate: decisive ? calWins / decisive : 0.5,
    wilsonCi95: [ciLow, ciHigh],
    illegalFallbacks,
    results,
  };
}

function runWorkerMatchTasks(data) {
  const ctx = createSandbox(data.modernBundle);
  const globals = {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };
  const out = [];
  for (const t of data.tasks) {
    if (data.kind === 'calibrated') {
      const calPol = ctx.ExceedModernAI.createModernAiPolicy(t.tier, globals, {
        seed: t.seed * 31,
        rollouts: t.rollouts,
        rootStrikeSamples: t.rootStrikeSamples,
        rootStrikeIterations: t.rootStrikeIterations,
        useAnalyticBaseline: false,
      });
      const basePol = ctx.ExceedModernAI.createModernAiPolicy(t.tier, globals, {
        seed: t.seed * 31,
        rollouts: t.rollouts,
        rootStrikeSamples: t.rootStrikeSamples,
        rootStrikeIterations: t.rootStrikeIterations,
        useAnalyticBaseline: true,
      });
      const res = ctx.Engine.runHeadlessMatch(t.p1, t.p2, {
        seed: t.seed,
        maxTurns: t.maxTurns,
        p1Policy: t.calSeat === 'p1' ? calPol : basePol,
        p2Policy: t.calSeat === 'p2' ? calPol : basePol,
      });
      const calWon = res.winner === t.calSeat;
      const baseWon = !!res.winner && res.winner !== t.calSeat && res.winner !== 'draw';
      out.push({
        p1: t.p1,
        p2: t.p2,
        calSeat: t.calSeat,
        calFighter: t.calFighter,
        winner: res.winner,
        calWon,
        baseWon,
        turns: res.turns,
        illegalFallbacks: res.illegalFallbacks || 0,
      });
    } else if (data.kind === 'promotion') {
      const modernPolicy = ctx.ExceedModernAI.createModernAiPolicy('champion', globals, {
        seed: t.seed * 31,
        rollouts: t.rollouts,
        rootStrikeSamples: t.rootStrikeSamples,
        rootStrikeIterations: t.rootStrikeIterations,
      });
      const res = ctx.Engine.runHeadlessMatch(t.p1, t.p2, {
        seed: t.seed,
        maxTurns: t.maxTurns,
        difficulty: 'champion',
        p1Policy: t.modernSeat === 'p1' ? modernPolicy : undefined,
        p2Policy: t.modernSeat === 'p2' ? modernPolicy : undefined,
      });
      const modernWon = res.winner === t.modernSeat;
      const classicWon = !!res.winner && res.winner !== t.modernSeat && res.winner !== 'draw';
      out.push({
        p1: t.p1,
        p2: t.p2,
        modernSeat: t.modernSeat,
        modernFighter: t.modernFighter,
        isQuadFighter: QUADRANT_1_3_FIGHTERS.has(t.modernFighter),
        winner: res.winner,
        modernWon,
        classicWon,
        reason: res.reason,
        turns: res.turns,
        illegalFallbacks: res.illegalFallbacks || 0,
      });
    } else if (data.kind === 'balance') {
      const p1PolRaw = ctx.ExceedModernAI.createModernAiPolicy('champion', globals, {
        seed: t.seed * 31 + 1,
        rollouts: t.rollouts,
        rootStrikeSamples: t.rootStrikeSamples,
        rootStrikeIterations: t.rootStrikeIterations,
      });
      const p2PolRaw = ctx.ExceedModernAI.createModernAiPolicy('champion', globals, {
        seed: t.seed * 31 + 2,
        rollouts: t.rollouts,
        rootStrikeSamples: t.rootStrikeSamples,
        rootStrikeIterations: t.rootStrikeIterations,
      });
      const trackers = t.skipTelemetry
        ? null
        : { p1: createPolicyTelemetryTracker(), p2: createPolicyTelemetryTracker() };
      const p1Pol = trackers ? wrapPolicyForTelemetry(p1PolRaw, trackers.p1, ctx) : p1PolRaw;
      const p2Pol = trackers ? wrapPolicyForTelemetry(p2PolRaw, trackers.p2, ctx) : p2PolRaw;
      const res = ctx.Engine.runHeadlessMatch(t.p1, t.p2, {
        seed: t.seed,
        maxTurns: t.maxTurns,
        difficulty: 'champion',
        p1Policy: p1Pol,
        p2Policy: p2Pol,
      });
      const telemetry = t.skipTelemetry ? null : extractBalanceMatchTelemetry(res, ctx, trackers);
      const item = {
        p1: t.p1,
        p2: t.p2,
        seed: t.seed,
        targetFighter: t.targetFighter,
        targetSeat: t.targetSeat,
        opponent: t.opponent,
        isH2H: !!t.isH2H,
        winner: res.winner,
        reason: res.reason,
        turns: res.turns,
        p1Life: res.p1Life,
        p2Life: res.p2Life,
        p1ReshuffleUsed: res.p1ReshuffleUsed,
        p2ReshuffleUsed: res.p2ReshuffleUsed,
        illegalFallbacks: res.illegalFallbacks || 0,
        telemetry,
      };
      if (data.streamResults && parentPort) {
        parentPort.postMessage({ type: 'result', item });
      } else {
        out.push(item);
      }
    }
  }
  return out;
}

function createPolicyTelemetryTracker() {
  return {
    setTimeOptionPaid: 0,
    paidSetTimeTurns: new Set(),
    overdriveChoices: { push: 0, pull: 0, advance: 0, retreat: 0, draw: 0, heal: 0, returnCard: 0, decline: 0 },
    lethalOpportunities: 0,
    lethalMisses: 0,
  };
}

function wrapPolicyForTelemetry(pol, tracker, ctx) {
  return {
    ...pol,
    chooseOverdrive(engine, player, opp, options) {
      const key = typeof pol.chooseOverdrive === 'function' ? pol.chooseOverdrive(engine, player, opp, options) : null;
      if (key === 'push' || key === 'pull' || key === 'advance' || key === 'retreat' || key === 'draw' || key === 'heal' || key === 'decline') {
        tracker.overdriveChoices[key]++;
      } else if (key === 'close') {
        tracker.overdriveChoices.advance++;
      } else if (key != null) {
        tracker.overdriveChoices.returnCard++;
      }
      return key;
    },
    shouldPaySetTimeOption(engine, player, opp, card, isInitiator) {
      const res = typeof pol.shouldPaySetTimeOption === 'function'
        ? pol.shouldPaySetTimeOption(engine, player, opp, card, isInitiator)
        : null;
      if (res && res.pay) {
        tracker.setTimeOptionPaid++;
        tracker.paidSetTimeTurns.add(engine.turn || 0);
      }
      return res;
    },
    chooseAction(engine, player, opp) {
      const act = pol.chooseAction(engine, player, opp);
      const dist = Math.abs(player.pos - opp.pos);
      const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : (player.gauge?.length || 0);
      const charDef = ctx.CHARACTERS ? ctx.CHARACTERS[player.characterKey] : null;
      const gaugeFree = !!(charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player));
      let hasDirectLethal = false;
      for (const c of player.hand || []) {
        if (!c || c.alwaysMiss) continue;
        const gCost = gaugeFree ? 0 : (c.cost || 0);
        if (gCost > gauge) continue;
        if (typeof engine.isValidStrikeCard === 'function' && !engine.isValidStrikeCard(player, c, { isInitiator: true })) continue;
        if (typeof engine.canPayStrikeCard === 'function' && !engine.canPayStrikeCard(player, c)) continue;
        const rng = Array.isArray(c.range) ? c.range : null;
        if (!rng || dist < rng[0] || dist > rng[1]) continue;
        if ((c.pow || 0) >= opp.life) {
          hasDirectLethal = true;
          break;
        }
      }
      if (hasDirectLethal) {
        tracker.lethalOpportunities++;
        const actType = act && act.type;
        const isAggressiveOrCombo =
          actType === 'strike' ||
          actType === 'exceed' ||
          actType === 'action' ||
          (actType === 'boost' && (act.followUpStrike || act.cancel || (() => {
            const c = (player.hand || []).find((h) => h && (h.uid === act.uid || h.key === act.cardKey));
            return !!(c && c.boost && (c.boost.triggersStrike || c.boost.bonusAction));
          })()));
        if (!isAggressiveOrCombo) {
          tracker.lethalMisses++;
        }
      }
      return act;
    },
  };
}

function createTacticalAccumulator() {
  return {
    exceedTurns: [],
    setTimeOptionPaid: 0,
    setTimeOptionHits: 0,
    overdriveChoices: { push: 0, pull: 0, advance: 0, retreat: 0, draw: 0, heal: 0, returnCard: 0, decline: 0 },
    lethalOpportunities: 0,
    lethalMisses: 0,
    koLossGaugeSum: 0,
    koLossCount: 0,
    cycle2DeckoutLosses: 0,
  };
}

function mergeTacticalTelemetry(dst, seatTel) {
  if (!seatTel) return;
  if (seatTel.exceedTurn !== null && seatTel.exceedTurn !== undefined) {
    dst.exceedTurns.push(seatTel.exceedTurn);
  }
  const tac = seatTel.tactical;
  if (!tac) return;
  dst.setTimeOptionPaid += tac.setTimeOptionPaid || 0;
  dst.setTimeOptionHits += tac.setTimeOptionHits || 0;
  for (const k of Object.keys(dst.overdriveChoices)) {
    dst.overdriveChoices[k] += tac.overdriveChoices?.[k] || 0;
  }
  dst.lethalOpportunities += tac.lethalOpportunities || 0;
  dst.lethalMisses += tac.lethalMisses || 0;
  if (typeof tac.endGaugeAtKoLoss === 'number') {
    dst.koLossGaugeSum += tac.endGaugeAtKoLoss;
    dst.koLossCount++;
  }
  if (tac.cycle2DeckoutLoss) {
    dst.cycle2DeckoutLosses++;
  }
}

function finalizeTacticalTelemetry(acc, totalGames) {
  const g = Math.max(1, totalGames);
  const exceedRate = acc.exceedTurns.length / g;
  const medianExceedTurn = acc.exceedTurns.length ? percentile(acc.exceedTurns, 50) : null;
  const setTimeOptionHitRate = acc.setTimeOptionPaid > 0 ? acc.setTimeOptionHits / acc.setTimeOptionPaid : null;
  const lethalMissRate = acc.lethalOpportunities > 0 ? acc.lethalMisses / acc.lethalOpportunities : 0;
  const avgUnspentGaugeAtKo = acc.koLossCount > 0 ? Number((acc.koLossGaugeSum / acc.koLossCount).toFixed(2)) : null;
  const cycle2DeckoutLossRate = acc.cycle2DeckoutLosses / g;
  return {
    exceedCount: acc.exceedTurns.length,
    exceedRate: Number(exceedRate.toFixed(3)),
    medianExceedTurn,
    setTimeOptionPaid: acc.setTimeOptionPaid,
    setTimeOptionHits: acc.setTimeOptionHits,
    setTimeOptionHitRate: setTimeOptionHitRate === null ? null : Number(setTimeOptionHitRate.toFixed(3)),
    overdriveChoices: { ...acc.overdriveChoices },
    lethalOpportunities: acc.lethalOpportunities,
    lethalMisses: acc.lethalMisses,
    lethalMissRate: Number(lethalMissRate.toFixed(3)),
    avgUnspentGaugeAtKo,
    koLossCount: acc.koLossCount,
    cycle2DeckoutLosses: acc.cycle2DeckoutLosses,
    cycle2DeckoutLossRate: Number(cycle2DeckoutLossRate.toFixed(3)),
  };
}

function formatTacticalLine(fighter, tac) {
  const exc = `${(tac.exceedRate * 100).toFixed(0)}%${tac.medianExceedTurn !== null ? ` (med T${tac.medianExceedTurn})` : ''}`;
  const setOpt = tac.setTimeOptionPaid > 0
    ? `${tac.setTimeOptionHits}/${tac.setTimeOptionPaid} (${((tac.setTimeOptionHitRate || 0) * 100).toFixed(0)}%)`
    : '0';
  const od = tac.overdriveChoices;
  const odTotal = Object.values(od).reduce((a, b) => a + b, 0);
  const odStr = odTotal > 0
    ? Object.entries(od).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}`).join(' ')
    : 'none';
  const lethalStr = `${tac.lethalMisses}/${tac.lethalOpportunities}`;
  const koGauge = tac.avgUnspentGaugeAtKo !== null ? tac.avgUnspentGaugeAtKo.toFixed(1) : '-';
  const deckout = `${(tac.cycle2DeckoutLossRate * 100).toFixed(0)}%`;
  return `  ${fighter.padEnd(11, ' ')} exc=${exc.padEnd(14, ' ')} setOpt=${setOpt.padEnd(11, ' ')} lethalMiss=${lethalStr.padEnd(7, ' ')} koGauge=${koGauge.padEnd(5, ' ')} c2Deckout=${deckout.padEnd(4, ' ')} OD=[${odStr}]`;
}

function emptySeatTelemetry() {
  return {
    exceedTurn: null,
    turnsAtRange1: 0,
    cards: {},
    tactical: {
      setTimeOptionPaid: 0,
      setTimeOptionHits: 0,
      overdriveChoices: { push: 0, pull: 0, advance: 0, retreat: 0, draw: 0, heal: 0, returnCard: 0, decline: 0 },
      lethalOpportunities: 0,
      lethalMisses: 0,
      endGaugeAtKoLoss: null,
      cycle2DeckoutLoss: false,
    },
    blanka: {
      surpriseHopUses: 0,
      surpriseHopCrossUps: 0,
      passThroughMoveStrikes: 0,
      lifeLossDealtTotal: 0,
      lifeLossLightningBeast: 0,
      lifeLossElectricThunder: 0,
      lifeLossOvercharge: 0,
      staticChargeTriggers: 0,
      rollingCrossUps: 0,
      rollingWhiffs: 0,
      groundShaveCrossUps: 0,
      wildFangForceSpends: [0, 0, 0],
    },
    dhalsim: {
      range1NormalWhiffs: 0,
      yogaTeleportStrikes: 0,
      yogaTeleportHits: 0,
      yogaIllusionBoosts: 0,
      yogaMeditationUses: 0,
      yogaMeditationGaugeBonuses: 0,
      agnisDisciplineUses: 0,
      freeCriticals: 0,
      yogaBlastMoveBonuses: 0,
    },
    balrog: {
      chargePunchUses: 0,
      chargedStrikes: 0,
      chargedExStrikes: 0,
      chargedHits: 0,
      chargedWhiffs: 0,
    },
    ehonda: {
      edgePushTriggers: 0,
      edgePushLifeLoss: 0,
      ozekiPushTriggers: 0,
      hundredHandSlapForceSpends: [0, 0, 0],
      saltThrowBoosts: 0,
      saltThrowDiscardedBoosts: 0,
      bathhouseBoosts: 0,
    },
    juri: {
      storeFuhaActions: 0,
      fuhajinBoostFuha: 0,
      fuhajinAfterFuha: 0,
      exceedDiscardToFuha: 0,
      fuhaSpentStrikes: 0,
      fuhaSpentTotal: 0,
      kaisenMultiFuhaStrikes: 0,
      kaisenExtraFuhaSpent: 0,
      kasatsushuTriggers: 0,
    },
  };
}

function ensureCardStat(cards, key) {
  if (!cards[key]) {
    cards[key] = { strike: 0, boost: 0, hit: 0, whiff: 0, critPaid: 0, critFree: 0 };
  }
  return cards[key];
}

function extractBalanceMatchTelemetry(res, ctx, trackers = null) {
  const e = res.engine;
  const seats = { p1: emptySeatTelemetry(), p2: emptySeatTelemetry() };
  if (!e || !Array.isArray(e.events)) return seats;

  const p1Name = e.P('p1').name;
  const p2Name = e.P('p2').name;
  const cardByName = new Map();
  for (const ch of Object.values(ctx.CHARACTERS)) {
    for (const sp of ch.specials || []) cardByName.set(sp.name, sp);
  }
  for (const nm of ctx.NORMALS || []) cardByName.set(nm.name, nm);
  for (const nm of ctx.GG_NORMALS || []) cardByName.set(nm.name, nm);

  const exceededState = { p1: false, p2: false };
  const pendingCritBySeat = { p1: null, p2: null };
  const pendingChargedBySeat = { p1: false, p2: false };
  let recentSaltThrowSeat = null;
  let recentSaltThrowTurn = -1;
  const resolveSeat = (pid, text) =>
    pid || (text.startsWith(p1Name) ? 'p1' : text.startsWith(p2Name) ? 'p2' : null);

  for (const ev of e.events) {
    const text = ev.text || '';
    const pid = ev.playerId === 'p1' || ev.playerId === 'p2' ? ev.playerId : null;

    if (text.includes('EXCEEDS!') || text.includes('Exceeds!')) {
      const seat = resolveSeat(pid, text);
      if (seat) {
        exceededState[seat] = true;
        if (seats[seat].exceedTurn === null) seats[seat].exceedTurn = ev.turn || 1;
      }
    }

    // Parse Round header for [Critical], [Charged], and [Fuha×N] activations per seat
    if (text.startsWith('——— Round') && text.includes(' plays ')) {
      pendingCritBySeat.p1 = null;
      pendingCritBySeat.p2 = null;
      pendingChargedBySeat.p1 = false;
      pendingChargedBySeat.p2 = false;
      const parts = text.split(', ');
      for (const part of parts) {
        const seat = part.includes(`${p1Name} plays `) ? 'p1' : part.includes(`${p2Name} plays `) ? 'p2' : null;
        if (!seat) continue;
        const m = part.match(/plays\s+([^([]+)/);
        const cName = m ? m[1].trim() : '';
        const cDef = cardByName.get(cName);
        const key = cDef ? cDef.key : cName;
        if (part.includes('[Critical]') && key) {
          pendingCritBySeat[seat] = key;
          ensureCardStat(seats[seat].cards, key).critPaid++;
        }
        if (part.includes('[Charged]')) {
          pendingChargedBySeat[seat] = true;
          seats[seat].balrog.chargedStrikes++;
          if (part.includes('(EX)')) seats[seat].balrog.chargedExStrikes++;
        }
        const fuhaMatch = part.match(/\[Fuha×(\d+)\]/);
        if (fuhaMatch) {
          const n = parseInt(fuhaMatch[1], 10);
          seats[seat].juri.fuhaSpentStrikes++;
          seats[seat].juri.fuhaSpentTotal += n;
          if (key === 'juri_kaisen_dankairaku' && n > 1) {
            seats[seat].juri.kaisenMultiFuhaStrikes++;
            seats[seat].juri.kaisenExtraFuhaSpent += (n - 1);
          }
        }
      }
    }

    if (ev.kind === 'strike_activate' && ev.payload) {
      const p = ev.payload;
      const attId = p.attackerId;
      if (attId === 'p1' || attId === 'p2') {
        const cardDef = cardByName.get(p.cardName);
        const key = cardDef ? cardDef.key : p.cardName;
        const cs = ensureCardStat(seats[attId].cards, key);
        cs.strike++;
        if (p.inRange) {
          cs.hit++;
          if (pendingChargedBySeat[attId]) seats[attId].balrog.chargedHits++;
        } else {
          cs.whiff++;
          if (pendingChargedBySeat[attId]) seats[attId].balrog.chargedWhiffs++;
          if (cardDef && cardDef.type === 'normal' && p.rng === 1) {
            seats[attId].dhalsim.range1NormalWhiffs++;
          }
          if (key === 'blanka_rolling_attack') seats[attId].blanka.rollingWhiffs++;
        }
        pendingChargedBySeat[attId] = false;
        if (key === 'dhalsim_yoga_teleport') {
          seats[attId].dhalsim.yogaTeleportStrikes++;
          if (p.inRange) seats[attId].dhalsim.yogaTeleportHits++;
        }
        if (exceededState[attId] && p.rng >= 3 && pendingCritBySeat[attId] === key && e.P(attId).characterKey === 'dhalsim') {
          seats[attId].dhalsim.freeCriticals++;
          cs.critFree++;
          pendingCritBySeat[attId] = null;
          seats[attId].dhalsim._lastFreeCritTurn = ev.turn || -1;
        }
      }
    }

    // Track neutral Boosts, Surprise Hop, Move+Strike, Range-1 turns, Life Loss, Criticals
    if (ev.kind === 'move' && pid) {
      if (text.includes('uses Surprise Hop')) {
        seats[pid].blanka.surpriseHopUses++;
        if (text.includes('crossed up into a Strike')) {
          seats[pid].blanka.surpriseHopCrossUps++;
        }
      }
      if (text.includes('Lightning Beast') && text.includes('Strike')) {
        seats[pid].blanka.passThroughMoveStrikes++;
      }
      if (text.includes('Ozeki of the Bathhouse pushes')) {
        const sourceId = pid === 'p1' ? 'p2' : 'p1';
        seats[sourceId].ehonda.ozekiPushTriggers++;
      }
    }

    if (ev.kind === 'hit' && ev.payload && typeof ev.payload.amount === 'number') {
      // Life loss dealt TO pid -> credit to other seat
      const targetId = pid;
      const sourceId = targetId === 'p1' ? 'p2' : targetId === 'p2' ? 'p1' : null;
      if (sourceId && text.includes('loses') && text.includes('Life')) {
        const amt = ev.payload.amount;
        seats[sourceId].blanka.lifeLossDealtTotal += amt;
        if (text.includes('Lightning Beast')) seats[sourceId].blanka.lifeLossLightningBeast += amt;
        else if (text.includes('Electric Thunder')) seats[sourceId].blanka.lifeLossElectricThunder += amt;
        else if (text.includes('Overcharge')) seats[sourceId].blanka.lifeLossOvercharge += amt;
        else if (text.includes('Edge of the Dohyo')) {
          seats[sourceId].ehonda.edgePushTriggers++;
          seats[sourceId].ehonda.edgePushLifeLoss += amt;
        }
      }
    }

    if (text.includes('Static Charge') && pid) {
      seats[pid].blanka.staticChargeTriggers++;
    }

    // Balrog Charge Punch & Juri Fuha tracking
    if (text.includes('(Charge Punch)')) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].balrog.chargePunchUses++;
    }
    if (text.includes('onto their Character Card as Fuha')) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].juri.storeFuhaActions++;
    } else if (text.includes('is placed onto') && text.includes('as Fuha')) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].juri.fuhajinBoostFuha++;
    } else if (text.includes('from discard as Fuha (Fuhajin)')) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].juri.fuhajinAfterFuha++;
    } else if (text.includes('from discard as Fuha')) {
      const seat = resolveSeat(pid, text);
      if (seat) {
        const m = text.match(/places (.+?) from discard as Fuha/);
        const count = m ? m[1].split(', ').length : 1;
        seats[seat].juri.exceedDiscardToFuha += count;
      }
    }
    if (text.includes('Kasatsushu') && text.includes('Advantage')) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].juri.kasatsushuTriggers++;
    }

    // Exact Boost play parsing (avoids double-counting continuous/discard logs)
    if (text.includes(' boosts with ')) {
      const seat = resolveSeat(pid, text);
      if (seat) {
        const bm = text.match(/ boosts with (.+?)\.\s*$/);
        const bName = bm ? bm[1].trim() : '';
        const bDef = cardByName.get(bName);
        if (bDef && bDef.boost) {
          ensureCardStat(seats[seat].cards, bDef.key).boost++;
        } else {
          for (const [name, def] of cardByName.entries()) {
            if (def.boost && text.includes(name)) {
              ensureCardStat(seats[seat].cards, def.key).boost++;
              break;
            }
          }
        }
        if (bName === 'Yoga Fire') seats[seat].dhalsim.yogaMeditationUses++;
        if (bName === 'Yoga Blast') seats[seat].dhalsim.agnisDisciplineUses++;
        if (bName === 'Yoga Teleport') seats[seat].dhalsim.yogaIllusionBoosts++;
        if (bName === 'Neko Damashi') {
          seats[seat].ehonda.saltThrowBoosts++;
          recentSaltThrowSeat = seat;
          recentSaltThrowTurn = ev.turn || 0;
        }
        if (bName === 'The Final Bout') {
          seats[seat].ehonda.bathhouseBoosts++;
        }
      }
    } else if (text.includes('boost is discarded.') && recentSaltThrowSeat && (ev.turn || 0) === recentSaltThrowTurn) {
      seats[recentSaltThrowSeat].ehonda.saltThrowDiscardedBoosts++;
    }

    if (text.includes('adds the top card of their deck to Gauge') && (text.includes('(Yoga Fire)') || text.includes('(Yoga Meditation)'))) {
      const seat = resolveSeat(pid, text);
      if (seat) seats[seat].dhalsim.yogaMeditationGaugeBonuses++;
    }

    if (text.includes('FREE Critical') || text.includes('free Critical')) {
      const seat = resolveSeat(pid, text);
      if (seat && seats[seat].dhalsim._lastFreeCritTurn !== (ev.turn || -1)) {
        seats[seat].dhalsim.freeCriticals++;
        seats[seat].dhalsim._lastFreeCritTurn = ev.turn || -1;
      }
    }

    if (text.includes('Yoga Blast') && text.includes('moved') && pid) {
      seats[pid].dhalsim.yogaBlastMoveBonuses++;
    }

    if (text.includes('Wild Fang') && text.includes('spends')) {
      const seat = resolveSeat(pid, text);
      const m = text.match(/spends\s+(\d+)\s+Force/);
      if (seat && m) {
        const f = Math.min(2, Math.max(0, parseInt(m[1], 10)));
        seats[seat].blanka.wildFangForceSpends[f]++;
      }
    }

    if (text.includes('Hundred Hand Slap') && text.includes('spends')) {
      const seat = resolveSeat(pid, text);
      const m = text.match(/spends\s+(\d+)\s+Force/);
      if (seat && m) {
        const f = Math.min(2, Math.max(0, parseInt(m[1], 10)));
        seats[seat].ehonda.hundredHandSlapForceSpends[f]++;
      }
    }

    if (text.includes('crossed up') || text.includes('moves past')) {
      const seat = resolveSeat(pid, text);
      if (seat) {
        if (text.includes('Rolling Attack')) seats[seat].blanka.rollingCrossUps++;
        if (text.includes('Ground Shave Rolling')) seats[seat].blanka.groundShaveCrossUps++;
      }
    }
  }

  // Approximate turns at Range 1 from strike_activate rng === 1 or timeline
  for (const ev of e.events) {
    if (ev.kind === 'strike_activate' && ev.payload && ev.payload.rng === 1) {
      const attId = ev.payload.attackerId;
      if (attId === 'p1' || attId === 'p2') seats[attId].turnsAtRange1++;
    }
    if (ev.kind === 'strike_activate' && ev.payload && ev.payload.inRange && trackers) {
      const attId = ev.payload.attackerId;
      if ((attId === 'p1' || attId === 'p2') && trackers[attId]?.paidSetTimeTurns?.has(ev.turn || 0)) {
        seats[attId].tactical.setTimeOptionHits++;
      }
    }
  }

  for (const seat of ['p1', 'p2']) {
    const oppSeat = seat === 'p1' ? 'p2' : 'p1';
    const pObj = e.P(seat);
    const lost = res.winner === oppSeat;
    if (trackers && trackers[seat]) {
      seats[seat].tactical.setTimeOptionPaid = trackers[seat].setTimeOptionPaid;
      seats[seat].tactical.overdriveChoices = { ...trackers[seat].overdriveChoices };
      seats[seat].tactical.lethalOpportunities = trackers[seat].lethalOpportunities;
      seats[seat].tactical.lethalMisses = trackers[seat].lethalMisses;
    }
    if (lost && res.reason === 'ko') {
      seats[seat].tactical.endGaugeAtKoLoss = Array.isArray(pObj.gauge) ? pObj.gauge.length : 0;
    }
    if (lost && res.reason === 'deckout' && pObj.reshuffleUsed) {
      seats[seat].tactical.cycle2DeckoutLoss = true;
    }
  }

  return seats;
}

if (!isMainThread && workerData && workerData.__benchmarkWorker) {
  const out = runWorkerMatchTasks(workerData);
  if (workerData.streamResults) {
    parentPort.postMessage({ type: 'done' });
  } else {
    parentPort.postMessage(out);
  }
}

async function dispatchParallelTasks(kind, tasks, workersCount, onResult = null) {
  if (!tasks.length) return [];
  const workers = Math.max(1, Math.min(workersCount || os.cpus().length || 4, tasks.length));
  const modernBundle = compileModernAiBundle();
  if (workers === 1) {
    const out = runWorkerMatchTasks({ kind, tasks, modernBundle, streamResults: false });
    if (onResult) {
      for (const item of out) onResult(item);
    }
    return out;
  }
  const buckets = Array.from({ length: workers }, () => []);
  for (let i = 0; i < tasks.length; i++) buckets[i % workers].push(tasks[i]);
  const streamResults = typeof onResult === 'function' && kind === 'balance';
  const promises = buckets.map(
    (bucket) =>
      new Promise((resolve, reject) => {
        const collected = [];
        const w = new Worker(__filename, {
          workerData: { __benchmarkWorker: true, kind, tasks: bucket, modernBundle, streamResults },
        });
        w.on('message', (msg) => {
          if (streamResults) {
            if (msg && msg.type === 'result') {
              collected.push(msg.item);
              onResult(msg.item);
            } else if (msg && msg.type === 'done') {
              resolve(collected);
            }
          } else {
            resolve(msg);
          }
        });
        w.on('error', reject);
        w.on('exit', (code) => {
          if (code !== 0) reject(new Error(`Benchmark worker exited with code ${code}`));
        });
      }),
  );
  const parts = await Promise.all(promises);
  return parts.flat();
}

export async function runCalibratedVsBaselineParallel(opts = {}) {
  const ctx = createSandbox(false);
  const fighters = Object.keys(ctx.CHARACTERS).sort();
  const limit = opts.pairsLimit || fighters.length;
  const baseSeed = opts.seed || 40000;
  const maxTurns = opts.maxTurns || 75;
  const rollouts = opts.rollouts || 32;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 64;
  const tier = opts.tier || 'champion';
  const runs = opts.runs || 1;
  const tasks = [];
  let seedCounter = baseSeed;

  for (let r = 0; r < runs; r++) {
    for (let i = 0; i < limit; i++) {
      const fA = fighters[i];
      const fB = fighters[(i + 7 + r * 3) % fighters.length];
      for (const s of [
        { p1: fA, p2: fB, calSeat: 'p1', calFighter: fA },
        { p1: fB, p2: fA, calSeat: 'p2', calFighter: fA },
      ]) {
        seedCounter++;
        tasks.push({ ...s, seed: seedCounter, maxTurns, rollouts, rootStrikeSamples, rootStrikeIterations, tier });
      }
    }
  }

  const results = await dispatchParallelTasks('calibrated', tasks, opts.workers);
  const total = results.length;
  const calWins = results.filter((r) => r.calWon).length;
  const baseWins = results.filter((r) => r.baseWon).length;
  const draws = total - calWins - baseWins;
  const decisive = calWins + baseWins;
  const illegalFallbacks = results.reduce((a, r) => a + r.illegalFallbacks, 0);
  const [ciLow, ciHigh] = wilsonInterval(calWins, total);

  return {
    totalGames: total,
    fightersTested: limit,
    calWins,
    baseWins,
    draws,
    winRate: total ? calWins / total : 0,
    decisiveWinRate: decisive ? calWins / decisive : 0.5,
    wilsonCi95: [ciLow, ciHigh],
    illegalFallbacks,
    results,
  };
}

export async function runPromotionGateParallel(opts = {}) {
  const baseSeed = opts.seed || 20000;
  const maxTurns = opts.maxTurns || 80;
  const rollouts = opts.rollouts || 64;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 80;
  const runs = opts.runs || 1;
  const pairs = opts.quick
    ? [...ARCHETYPE_PAIRS.slice(0, 4), ...QUADRANT_PAIRS]
    : [...ARCHETYPE_PAIRS, ...QUADRANT_PAIRS];

  const tasks = [];
  let seedCounter = baseSeed;
  for (let r = 0; r < runs; r++) {
    for (const [fA, fB] of pairs) {
      for (const s of [
        { p1: fA, p2: fB, modernSeat: 'p1', modernFighter: fA },
        { p1: fB, p2: fA, modernSeat: 'p2', modernFighter: fA },
      ]) {
        seedCounter++;
        tasks.push({ ...s, seed: seedCounter, maxTurns, rollouts, rootStrikeSamples, rootStrikeIterations });
      }
    }
  }

  const results = await dispatchParallelTasks('promotion', tasks, opts.workers);
  const total = results.length;
  const modernWins = results.filter((r) => r.modernWon).length;
  const classicWins = results.filter((r) => r.classicWon).length;
  const draws = total - modernWins - classicWins;
  const illegalFallbacks = results.reduce((a, r) => a + r.illegalFallbacks, 0);
  const [ciLow, ciHigh] = wilsonInterval(modernWins, total);

  const quadGames = results.filter((r) => r.isQuadFighter);
  const quadModernWins = quadGames.filter((r) => r.modernWon).length;
  const perQuadFighter = {};
  for (const f of QUADRANT_1_3_FIGHTERS) {
    const fg = results.filter((r) => r.modernFighter === f);
    if (fg.length > 0) {
      const w = fg.filter((r) => r.modernWon).length;
      perQuadFighter[f] = { wins: w, total: fg.length, wr: w / fg.length };
    }
  }
  const zeroPercentQuadFighters = Object.entries(perQuadFighter)
    .filter(([, s]) => s.wins === 0)
    .map(([f]) => f);

  const overallWr = total ? modernWins / total : 0;
  const quadWr = quadGames.length ? quadModernWins / quadGames.length : 0;
  const gatePassed =
    illegalFallbacks === 0 &&
    overallWr >= 0.55 &&
    ciLow > 0.5 &&
    quadWr >= 0.55 &&
    zeroPercentQuadFighters.length === 0;

  return {
    totalGames: total,
    modernWins,
    classicWins,
    draws,
    overallWinRate: overallWr,
    wilsonCi95: [ciLow, ciHigh],
    quadrantWinRate: quadWr,
    quadrantTotalGames: quadGames.length,
    perQuadFighter,
    zeroPercentQuadFighters,
    illegalFallbacks,
    gatePassed,
    results,
  };
}

export async function runBalanceBenchmarkParallel(opts = {}) {
  const fighters = opts.fighters && opts.fighters.length ? opts.fighters : ['blanka', 'dhalsim'];
  const opponents = opts.opponents && opts.opponents.length ? opts.opponents : BALANCE_GAUNTLET;
  const runs = opts.runs || 5;
  const baseSeed = opts.seed || 30000;
  const maxTurns = opts.maxTurns || 100;
  const rollouts = opts.rollouts || 64;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 80;

  const tasks = [];
  let seedCounter = baseSeed;
  const scheduledPairs = new Set();

  for (const f of fighters) {
    for (const opp of opponents) {
      if (f === opp) continue;
      for (let r = 0; r < runs; r++) {
        for (const s of [
          { p1: f, p2: opp, targetFighter: f, targetSeat: 'p1', opponent: opp, isH2H: false },
          { p1: opp, p2: f, targetFighter: f, targetSeat: 'p2', opponent: opp, isH2H: false },
        ]) {
          seedCounter++;
          tasks.push({ ...s, seed: seedCounter, maxTurns, rollouts, rootStrikeSamples, rootStrikeIterations });
        }
      }
    }
  }

  // Direct head-to-head between target fighters (deduplicated)
  if (!opts.noH2h) {
    for (let i = 0; i < fighters.length; i++) {
      for (let j = i + 1; j < fighters.length; j++) {
        const fA = fighters[i];
        const fB = fighters[j];
        const pairKey = [fA, fB].sort().join('|');
        if (scheduledPairs.has(pairKey)) continue;
        scheduledPairs.add(pairKey);
        for (let r = 0; r < runs; r++) {
          for (const s of [
            { p1: fA, p2: fB, targetFighter: fA, targetSeat: 'p1', opponent: fB, isH2H: true },
            { p1: fB, p2: fA, targetFighter: fA, targetSeat: 'p2', opponent: fB, isH2H: true },
          ]) {
            seedCounter++;
            tasks.push({ ...s, seed: seedCounter, maxTurns, rollouts, rootStrikeSamples, rootStrikeIterations });
          }
        }
      }
    }
  }

  const results = await dispatchParallelTasks('balance', tasks, opts.workers);

  const mergeTelemetry = (dst, src) => {
    if (!src) return;
    if (src.exceedTurn !== null) {
      dst.exceedCount++;
      dst.exceedTurnSum += src.exceedTurn;
    }
    dst.turnsAtRange1 += src.turnsAtRange1 || 0;
    for (const [k, v] of Object.entries(src.cards || {})) {
      if (!dst.cards[k]) dst.cards[k] = { strike: 0, boost: 0, hit: 0, whiff: 0, critPaid: 0, critFree: 0 };
      dst.cards[k].strike += v.strike || 0;
      dst.cards[k].boost += v.boost || 0;
      dst.cards[k].hit += v.hit || 0;
      dst.cards[k].whiff += v.whiff || 0;
      dst.cards[k].critPaid += v.critPaid || 0;
      dst.cards[k].critFree += v.critFree || 0;
    }
    for (const k of Object.keys(dst.blanka)) {
      if (k === 'wildFangForceSpends') {
        for (let idx = 0; idx < 3; idx++) dst.blanka.wildFangForceSpends[idx] += (src.blanka?.wildFangForceSpends?.[idx] || 0);
      } else {
        dst.blanka[k] += src.blanka?.[k] || 0;
      }
    }
    for (const k of Object.keys(dst.dhalsim)) {
      dst.dhalsim[k] += src.dhalsim?.[k] || 0;
    }
    for (const k of Object.keys(dst.balrog)) {
      dst.balrog[k] += src.balrog?.[k] || 0;
    }
    for (const k of Object.keys(dst.ehonda)) {
      if (k === 'hundredHandSlapForceSpends') {
        for (let idx = 0; idx < 3; idx++) dst.ehonda.hundredHandSlapForceSpends[idx] += (src.ehonda?.hundredHandSlapForceSpends?.[idx] || 0);
      } else {
        dst.ehonda[k] += src.ehonda?.[k] || 0;
      }
    }
    for (const k of Object.keys(dst.juri)) {
      dst.juri[k] += src.juri?.[k] || 0;
    }
  };

  const metadataByFighter = loadFighterMetadata([...new Set([...fighters, ...opponents])]);
  const summaries = {};
  for (const f of fighters) {
    const fg = results.filter((r) => !r.isH2H && r.targetFighter === f);
    const total = fg.length;
    let wins = 0, losses = 0, draws = 0;
    let p1Games = 0, p1Wins = 0, p2Games = 0, p2Wins = 0;
    let turnSum = 0, lifeDiffSum = 0, illegalFallbacks = 0;
    const reasons = { ko: 0, fatality: 0, deckout: 0, turn_cap: 0 };
    const byOpp = {};
    const aggTel = { ...emptySeatTelemetry(), exceedCount: 0, exceedTurnSum: 0 };
    const tacAcc = createTacticalAccumulator();

    for (const r of fg) {
      const seat = r.targetSeat;
      const oppSeat = seat === 'p1' ? 'p2' : 'p1';
      const won = r.winner === seat;
      const lost = r.winner === oppSeat;
      if (won) wins++;
      else if (lost) losses++;
      else draws++;

      if (seat === 'p1') { p1Games++; if (won) p1Wins++; }
      else { p2Games++; if (won) p2Wins++; }

      turnSum += r.turns || 0;
      const myLife = seat === 'p1' ? r.p1Life : r.p2Life;
      const oppLife = seat === 'p1' ? r.p2Life : r.p1Life;
      lifeDiffSum += (myLife - oppLife);
      illegalFallbacks += r.illegalFallbacks || 0;
      reasons[r.reason] = (reasons[r.reason] || 0) + 1;

      if (!byOpp[r.opponent]) byOpp[r.opponent] = { wins: 0, losses: 0, draws: 0, total: 0 };
      byOpp[r.opponent].total++;
      if (won) byOpp[r.opponent].wins++;
      else if (lost) byOpp[r.opponent].losses++;
      else byOpp[r.opponent].draws++;

      mergeTelemetry(aggTel, r.telemetry?.[seat]);
      mergeTacticalTelemetry(tacAcc, r.telemetry?.[seat]);
    }

    const decisive = wins + losses;
    const points = wins + 0.5 * draws;
    const [ciLow, ciHigh] = wilsonInterval(points, total);
    const diag = computeBalanceArchetypeDiagnostics(byOpp, metadataByFighter);
    summaries[f] = {
      fighter: f,
      archetype: metadataByFighter[f]?.archetype || 'unknown',
      totalGames: total,
      wins,
      losses,
      draws,
      winRate: total ? points / total : 0,
      decisiveWinRate: decisive ? wins / decisive : 0.5,
      wilsonCi95: [ciLow, ciHigh],
      p1WinRate: p1Games ? p1Wins / p1Games : 0,
      p2WinRate: p2Games ? p2Wins / p2Games : 0,
      meanTurns: total ? Number((turnSum / total).toFixed(1)) : 0,
      avgLifeDiff: total ? Number((lifeDiffSum / total).toFixed(2)) : 0,
      reasons,
      illegalFallbacks,
      byOpponent: byOpp,
      byArchetype: diag.byArchetype,
      polarizationSpread: diag.polarizationSpread,
      diagnosticWarnings: diag.diagnosticWarnings,
      telemetry: aggTel,
      tactical: finalizeTacticalTelemetry(tacAcc, total),
    };
  }

  const h2hGames = results.filter((r) => r.isH2H);
  return {
    totalGames: results.length,
    fighters,
    opponents,
    runsPerSeat: runs,
    rollouts,
    summaries,
    h2hGames,
    results,
  };
}

export async function runGauntletRoundRobinParallel(opts = {}) {
  const fighters = opts.fighters && opts.fighters.length ? opts.fighters : BALANCE_GAUNTLET;
  const runs = opts.runs || 3;
  const baseSeed = opts.seed || 40000;
  const maxTurns = opts.maxTurns || 100;
  const rollouts = opts.rollouts || 64;
  const rootStrikeSamples = opts.rootStrikeSamples || 24;
  const rootStrikeIterations = opts.rootStrikeIterations || 80;
  const collectTelemetry = !!opts.telemetry;

  const tasks = [];
  let seedCounter = baseSeed;

  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const fA = fighters[i];
      const fB = fighters[j];
      for (let r = 0; r < runs; r++) {
        // Use identical paired seed across seat swap [fA, fB] and [fB, fA] to reduce shuffle variance
        seedCounter++;
        const pairSeed = seedCounter;
        for (const [p1, p2] of [[fA, fB], [fB, fA]]) {
          tasks.push({
            p1,
            p2,
            targetFighter: p1,
            targetSeat: 'p1',
            opponent: p2,
            isH2H: true,
            skipTelemetry: !collectTelemetry,
            seed: pairSeed,
            maxTurns,
            rollouts,
            rootStrikeSamples,
            rootStrikeIterations,
          });
        }
      }
    }
  }

  const taskKey = (t) => `${t.p1}|${t.p2}|${t.seed}`;
  const validKeys = new Set(tasks.map(taskKey));
  const completedByKey = new Map();
  const checkpointPath = opts.checkpoint ? path.resolve(opts.checkpoint) : null;
  if (checkpointPath && fs.existsSync(checkpointPath)) {
    const lines = fs.readFileSync(checkpointPath, 'utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      const rec = JSON.parse(line);
      const k = taskKey(rec);
      if (validKeys.has(k)) completedByKey.set(k, rec);
    }
  }
  if (checkpointPath) {
    fs.mkdirSync(path.dirname(checkpointPath), { recursive: true });
  }

  const pendingAll = tasks.filter((t) => !completedByKey.has(taskKey(t)));
  const batchLimit = opts.batch && opts.batch > 0 ? opts.batch : pendingAll.length;
  const toRun = pendingAll.slice(0, batchLimit);
  const packRecord = (item) => {
    if (!collectTelemetry) {
      const { telemetry: _telemetry, ...clean } = item;
      return clean;
    }
    const compactTel = item.telemetry
      ? {
          p1: { exceedTurn: item.telemetry.p1?.exceedTurn ?? null, tactical: item.telemetry.p1?.tactical ?? null },
          p2: { exceedTurn: item.telemetry.p2?.exceedTurn ?? null, tactical: item.telemetry.p2?.tactical ?? null },
        }
      : null;
    const { telemetry: _full, ...rest } = item;
    return { ...rest, telemetry: compactTel };
  };
  const newResults = await dispatchParallelTasks('balance', toRun, opts.workers, (item) => {
    const packed = packRecord(item);
    completedByKey.set(taskKey(packed), packed);
    if (checkpointPath) {
      fs.appendFileSync(checkpointPath, `${JSON.stringify(packed)}\n`, 'utf8');
    }
  });
  for (const item of newResults) {
    const packed = packRecord(item);
    completedByKey.set(taskKey(packed), packed);
  }
  const results = tasks.map((t) => completedByKey.get(taskKey(t))).filter(Boolean);
  const isComplete = results.length === tasks.length;

  const acc = {};
  for (const f of fighters) {
    acc[f] = {
      totalGames: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      p1Games: 0,
      p1Wins: 0,
      p1Draws: 0,
      p2Games: 0,
      p2Wins: 0,
      p2Draws: 0,
      turnSum: 0,
      lifeDiffSum: 0,
      illegalFallbacks: 0,
      reasons: { ko: 0, fatality: 0, deckout: 0, turn_cap: 0 },
      byOpponent: {},
      tactical: createTacticalAccumulator(),
    };
  }

  for (const r of results) {
    for (const [seat, oppSeat, fighter, opp] of [
      ['p1', 'p2', r.p1, r.p2],
      ['p2', 'p1', r.p2, r.p1],
    ]) {
      const s = acc[fighter];
      if (!s) continue;
      s.totalGames++;
      const won = r.winner === seat;
      const lost = r.winner === oppSeat;
      if (won) s.wins++;
      else if (lost) s.losses++;
      else s.draws++;

      if (seat === 'p1') {
        s.p1Games++;
        if (won) s.p1Wins++;
        else if (!lost) s.p1Draws++;
      } else {
        s.p2Games++;
        if (won) s.p2Wins++;
        else if (!lost) s.p2Draws++;
      }

      s.turnSum += r.turns || 0;
      const myLife = seat === 'p1' ? r.p1Life : r.p2Life;
      const oppLife = seat === 'p1' ? r.p2Life : r.p1Life;
      const lifeDiff = myLife - oppLife;
      s.lifeDiffSum += lifeDiff;
      s.illegalFallbacks += r.illegalFallbacks || 0;
      s.reasons[r.reason] = (s.reasons[r.reason] || 0) + 1;

      if (!s.byOpponent[opp]) {
        s.byOpponent[opp] = { wins: 0, losses: 0, draws: 0, total: 0, lifeDiffSum: 0 };
      }
      s.byOpponent[opp].total++;
      s.byOpponent[opp].lifeDiffSum += lifeDiff;
      if (won) s.byOpponent[opp].wins++;
      else if (lost) s.byOpponent[opp].losses++;
      else s.byOpponent[opp].draws++;

      if (collectTelemetry && r.telemetry?.[seat]) {
        mergeTacticalTelemetry(s.tactical, r.telemetry[seat]);
      }
    }
  }

  const metadataByFighter = loadFighterMetadata(fighters);
  const summaries = {};
  let totalP1Wins = 0;
  let totalP2Wins = 0;
  for (const r of results) {
    if (r.winner === 'p1') totalP1Wins++;
    else if (r.winner === 'p2') totalP2Wins++;
  }
  const seatTotal = results.length || 1;
  const totalDrawsCount = results.length - totalP1Wins - totalP2Wins;
  const seatBalance = {
    p1Wins: totalP1Wins,
    p2Wins: totalP2Wins,
    draws: totalDrawsCount,
    p1WinRate: (totalP1Wins + 0.5 * totalDrawsCount) / seatTotal,
    p2WinRate: (totalP2Wins + 0.5 * totalDrawsCount) / seatTotal,
  };
  for (const f of fighters) {
    const s = acc[f];
    const total = s.totalGames;
    const decisive = s.wins + s.losses;
    const points = s.wins + 0.5 * s.draws;
    const [ciLow, ciHigh] = wilsonInterval(points, total);
    const byOpponent = {};
    for (const [opp, m] of Object.entries(s.byOpponent)) {
      const mPts = m.wins + 0.5 * m.draws;
      byOpponent[opp] = {
        wins: m.wins,
        losses: m.losses,
        draws: m.draws,
        total: m.total,
        winRate: m.total ? mPts / m.total : 0,
        avgLifeDiff: m.total ? Number((m.lifeDiffSum / m.total).toFixed(2)) : 0,
      };
    }
    summaries[f] = {
      fighter: f,
      archetype: metadataByFighter[f]?.archetype || 'unknown',
      season: metadataByFighter[f]?.season || 'unknown',
      totalGames: total,
      wins: s.wins,
      losses: s.losses,
      draws: s.draws,
      winRate: total ? points / total : 0,
      decisiveWinRate: decisive ? s.wins / decisive : 0.5,
      wilsonCi95: [ciLow, ciHigh],
      p1WinRate: s.p1Games ? (s.p1Wins + 0.5 * s.p1Draws) / s.p1Games : 0,
      p2WinRate: s.p2Games ? (s.p2Wins + 0.5 * s.p2Draws) / s.p2Games : 0,
      meanTurns: total ? Number((s.turnSum / total).toFixed(1)) : 0,
      avgLifeDiff: total ? Number((s.lifeDiffSum / total).toFixed(2)) : 0,
      reasons: s.reasons,
      illegalFallbacks: s.illegalFallbacks,
      byOpponent,
      ...(collectTelemetry ? { tactical: finalizeTacticalTelemetry(s.tactical, total) } : {}),
    };
  }

  const outOfBand = fighters.filter((f) => summaries[f].winRate < 0.4 || summaries[f].winRate > 0.6);
  const ciOutside35_65 = fighters.filter(
    (f) => summaries[f].wilsonCi95[1] < 0.35 || summaries[f].wilsonCi95[0] > 0.65,
  );
  const blowouts = [];
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const fA = fighters[i];
      const fB = fighters[j];
      const m = summaries[fA].byOpponent[fB];
      if (m && m.wins + m.losses > 0 && (m.wins === 0 || m.losses === 0)) {
        blowouts.push({
          fA,
          fB,
          fAWins: m.wins,
          fBWins: m.losses,
          draws: m.draws,
          avgLifeDiff: m.avgLifeDiff,
        });
      }
    }
  }
  const archGate = computeGauntletArchetypeGate(fighters, summaries, metadataByFighter);
  const totalIllegalFallbacks = results.reduce((a, r) => a + (r.illegalFallbacks || 0), 0);
  const totalDraws = results.filter((r) => r.winner !== 'p1' && r.winner !== 'p2').length;
  const drawRate = results.length ? totalDraws / results.length : 0;
  const certified =
    outOfBand.length === 0 &&
    ciOutside35_65.length === 0 &&
    totalIllegalFallbacks === 0 &&
    drawRate <= 0.05 &&
    archGate.archetypeMeanOutOfBand.length === 0 &&
    archGate.sameSeasonArchetypes.length === 0;

  return {
    totalGames: results.length,
    expectedGames: tasks.length,
    isComplete,
    fighters,
    runsPerPair: runs,
    rollouts,
    seatBalance,
    summaries,
    archetypeSummaries: archGate.byArchetype,
    gate: {
      outOfBand,
      ciOutside35_65,
      archetypeMeanOutOfBand: archGate.archetypeMeanOutOfBand,
      sameSeasonArchetypes: archGate.sameSeasonArchetypes,
      blowouts,
      totalIllegalFallbacks,
      totalDraws,
      drawRate,
      certified: isComplete && certified,
    },
    results: results.map(({ telemetry: _telemetry, ...rest }) => rest),
  };
}

// CLI Execution
if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const modeArg = process.argv.find((a) => a.startsWith('--mode='));
  const mode = modeArg ? modeArg.split('=')[1] : 'classic';
  const isQuick = process.argv.includes('--quick');
  const rolloutsArg = process.argv.find((a) => a.startsWith('--rollouts='));
  const rollouts = rolloutsArg ? parseInt(rolloutsArg.split('=')[1], 10) : (mode === 'balance' || mode === 'gauntlet-rr' ? 64 : (isQuick ? 48 : 80));
  const workersArg = process.argv.find((a) => a.startsWith('--workers='));
  const workers = workersArg ? parseInt(workersArg.split('=')[1], 10) : os.cpus().length;
  const runsArg = process.argv.find((a) => a.startsWith('--runs='));
  const runs = runsArg ? parseInt(runsArg.split('=')[1], 10) : (mode === 'balance' ? 5 : (mode === 'gauntlet-rr' ? 3 : 1));
  const seedArg = process.argv.find((a) => a.startsWith('--seed='));
  const seed = seedArg ? parseInt(seedArg.split('=')[1], 10) : undefined;
  const fightersArg = process.argv.find((a) => a.startsWith('--fighters='));
  const fighters = fightersArg
    ? fightersArg.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean)
    : (mode === 'gauntlet-rr' ? BALANCE_GAUNTLET : ['blanka', 'dhalsim']);
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  const outPath = outArg ? outArg.slice('--out='.length) : null;
  const checkpointArg = process.argv.find((a) => a.startsWith('--checkpoint='));
  const checkpointPath = checkpointArg ? checkpointArg.slice('--checkpoint='.length) : null;
  const batchArg = process.argv.find((a) => a.startsWith('--batch='));
  const batch = batchArg ? parseInt(batchArg.split('=')[1], 10) : 0;
  const noH2h = process.argv.includes('--no-h2h');
  const collectTelemetry = process.argv.includes('--telemetry');

  const t0 = Date.now();
  if (mode === 'calibrated') {
    const limitArg = process.argv.find((a) => a.startsWith('--limit='));
    const pairsLimit = limitArg ? parseInt(limitArg.split('=')[1], 10) : undefined;
    console.log(
      `[benchmark-ai] Running Calibrated (Phi_post + V_leaf) vs Analytic (Phi_0 + H_neutral) across 41 fighters (rollouts=${rollouts}, runs=${runs}, workers=${workers})...`,
    );
    const rep = await runCalibratedVsBaselineParallel({ rollouts, pairsLimit, runs, workers });
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`[benchmark-ai] Completed ${rep.totalGames} games (${rep.fightersTested} fighters, both seats) in ${dt}s.`);
    console.log(`- Calibrated vs Analytic: ${rep.calWins}W - ${rep.baseWins}L - ${rep.draws}D (${(rep.winRate * 100).toFixed(1)}% overall, ${(rep.decisiveWinRate * 100).toFixed(1)}% decisive)`);
    console.log(`- 95% Wilson CI: [${(rep.wilsonCi95[0] * 100).toFixed(1)}%, ${(rep.wilsonCi95[1] * 100).toFixed(1)}%]`);
    console.log(`- Illegal Fallbacks: ${rep.illegalFallbacks}`);
  } else if (mode === 'promotion') {
    console.log(
      `[benchmark-ai] Running Promotion Gate (Modern Champion vs Frozen Classic Champion, rollouts=${rollouts}, runs=${runs}, quick=${isQuick}, workers=${workers})...`,
    );
    const rep = await runPromotionGateParallel({ quick: isQuick, rollouts, runs, workers });
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`[benchmark-ai] Completed ${rep.totalGames} games in ${dt}s.`);
    console.log(`- Overall Modern WR: ${rep.modernWins}/${rep.totalGames} (${(rep.overallWinRate * 100).toFixed(1)}%), 95% Wilson CI [${(rep.wilsonCi95[0] * 100).toFixed(1)}%, ${(rep.wilsonCi95[1] * 100).toFixed(1)}%]`);
    console.log(`- Quadrant I/III WR: ${(rep.quadrantWinRate * 100).toFixed(1)}% (${rep.quadrantTotalGames} games), 0%-WR fighters: ${rep.zeroPercentQuadFighters.length ? rep.zeroPercentQuadFighters.join(', ') : 'none'}`);
    console.log(
      `- Quadrant Breakdown: ${Object.entries(rep.perQuadFighter)
        .map(([f, s]) => `${f}:${s.wins}/${s.total}`)
        .join(', ')}`,
    );
    console.log(`- Illegal Fallbacks: ${rep.illegalFallbacks}`);
    console.log(`- Promotion Gate Passed: ${rep.gatePassed ? 'YES' : 'NO'}`);
  } else if (mode === 'balance') {
    console.log(
      `[benchmark-ai] Running Balance & Telemetry Audit (Modern Champion vs Modern Champion, fighters=${fighters.join(',')}, runs=${runs}/seat, rollouts=${rollouts}, workers=${workers})...`,
    );
    const rep = await runBalanceBenchmarkParallel({ fighters, runs, rollouts, workers, noH2h });
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`[benchmark-ai] Completed ${rep.totalGames} games in ${dt}s.`);
    for (const [f, s] of Object.entries(rep.summaries)) {
      console.log(
        `\n=== ${f.toUpperCase()} (${s.wins}W-${s.losses}L-${s.draws}D, ${(s.winRate * 100).toFixed(1)}% WR, CI [${(s.wilsonCi95[0] * 100).toFixed(1)}%, ${(s.wilsonCi95[1] * 100).toFixed(1)}%], P1 ${(s.p1WinRate * 100).toFixed(1)}% / P2 ${(s.p2WinRate * 100).toFixed(1)}%, meanTurns=${s.meanTurns}, avgLifeDiff=${s.avgLifeDiff}, illegal=${s.illegalFallbacks}) ===`,
      );
      console.log(
        `  Matchups: ${Object.entries(s.byOpponent)
          .map(([opp, m]) => `${opp}:${m.wins}-${m.losses}${m.draws ? `-${m.draws}` : ''}`)
          .join(', ')}`,
      );
      if (s.byArchetype) {
        console.log(
          `  By Archetype: ${Object.values(s.byArchetype)
            .map((a) => `${a.archetype}:${a.wins}-${a.losses}${a.draws ? `-${a.draws}` : ''} (${(a.winRate * 100).toFixed(1)}%)`)
            .join(', ')}`,
        );
        console.log(`  Polarization Spread: ${((s.polarizationSpread || 0) * 100).toFixed(1)}%`);
        if (s.diagnosticWarnings?.length) {
          console.log(`  Diagnostic Warnings: ${s.diagnosticWarnings.join(', ')}`);
        }
      }
      if (collectTelemetry && s.tactical) {
        console.log(`  Tactical:${formatTacticalLine(f, s.tactical).slice(1)}`);
      }
    }
    if (rep.h2hGames.length > 0) {
      const byPair = new Map();
      for (const g of rep.h2hGames) {
        const key = `${g.targetFighter}|${g.opponent}`;
        if (!byPair.has(key)) byPair.set(key, { fA: g.targetFighter, fB: g.opponent, games: [] });
        byPair.get(key).games.push(g);
      }
      for (const { fA, fB, games } of byPair.values()) {
        const fAWins = games.filter((g) => g.winner === g.targetSeat).length;
        const fBWins = games.filter((g) => g.winner && g.winner !== g.targetSeat && g.winner !== 'draw').length;
        const draws = games.length - fAWins - fBWins;
        const lifeDiff = games.reduce((acc, g) => acc + (g.targetSeat === 'p1' ? (g.p1Life - g.p2Life) : (g.p2Life - g.p1Life)), 0) / (games.length || 1);
        const fAPoints = fAWins + 0.5 * draws;
        console.log(`\n=== HEAD-TO-HEAD (${fA} vs ${fB}): ${fAWins}-${fBWins}-${draws} (${((fAPoints / (games.length || 1)) * 100).toFixed(1)}% ${fA}, avgLifeDiff=${lifeDiff.toFixed(2)}) ===`);
      }
    }
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(path.resolve(outPath), JSON.stringify(rep, null, 2), 'utf8');
      console.log(`[benchmark-ai] Saved full balance JSON to ${path.resolve(outPath)}`);
    }
  } else if (mode === 'gauntlet-rr') {
    console.log(
      `[benchmark-ai] Running Gauntlet Round-Robin (Modern Champion vs Modern Champion, N=${fighters.length} fighters, runs=${runs}/seat-pair, rollouts=${rollouts}, workers=${workers}${collectTelemetry ? ', telemetry=ON' : ''})...`,
    );
    const rep = await runGauntletRoundRobinParallel({
      fighters,
      runs,
      seed,
      rollouts,
      workers,
      checkpoint: checkpointPath,
      batch,
      telemetry: collectTelemetry,
    });
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(
      `[benchmark-ai] Completed ${rep.totalGames}/${rep.expectedGames} games (${rep.isComplete ? 'COMPLETE' : 'PARTIAL'}) in ${dt}s.`,
    );
    const ranked = Object.values(rep.summaries).sort((a, b) => b.winRate - a.winRate || b.avgLifeDiff - a.avgLifeDiff);
    for (let idx = 0; idx < ranked.length; idx++) {
      const s = ranked[idx];
      const flag = s.winRate < 0.4 || s.winRate > 0.6 ? ' [OUT-OF-BAND]' : '';
      console.log(
        `  ${String(idx + 1).padStart(2, ' ')}. ${s.fighter.padEnd(11, ' ')} ${`${s.wins}W-${s.losses}L-${s.draws}D`.padEnd(11, ' ')} ${(s.winRate * 100).toFixed(1).padStart(5, ' ')}%  CI [${(s.wilsonCi95[0] * 100).toFixed(1)}%, ${(s.wilsonCi95[1] * 100).toFixed(1)}%]  P1 ${(s.p1WinRate * 100).toFixed(1)}% / P2 ${(s.p2WinRate * 100).toFixed(1)}%  diff=${s.avgLifeDiff >= 0 ? '+' : ''}${s.avgLifeDiff}  turns=${s.meanTurns}  illegal=${s.illegalFallbacks}${flag}`,
      );
    }
    if (collectTelemetry) {
      console.log('- Tactical Telemetry (Per Fighter):');
      for (const s of ranked) {
        if (s.tactical) console.log(formatTacticalLine(s.fighter, s.tactical));
      }
    }
    if (rep.archetypeSummaries) {
      console.log('- By Archetype:');
      for (const a of Object.values(rep.archetypeSummaries)) {
        const flags = [];
        if (a.meanWinRate < 0.45 || a.meanWinRate > 0.55) flags.push('[OUT-OF-BAND]');
        if (a.fighters.length >= 2 && a.distinctSeasons < 2) flags.push('[SAME-SEASON]');
        console.log(
          `  ${a.archetype.padEnd(10, ' ')} ${(a.meanWinRate * 100).toFixed(1).padStart(5, ' ')}%  [${a.fighters.join(', ')}]  seasons=${a.seasons.join('/')}${flags.length ? ` ${flags.join(' ')}` : ''}`,
        );
      }
    }
    console.log(
      `- Archetype Mean Out-of-Band (<45% or >55%): ${rep.gate.archetypeMeanOutOfBand?.length ? rep.gate.archetypeMeanOutOfBand.join(', ') : 'none'}`,
    );
    console.log(
      `- Same-Season Archetype Pairs: ${rep.gate.sameSeasonArchetypes?.length ? rep.gate.sameSeasonArchetypes.join(', ') : 'none'}`,
    );
    console.log(
      `- Blowout Pairs (0%/100%): ${rep.gate.blowouts.length ? rep.gate.blowouts.map((b) => `${b.fA} vs ${b.fB} (${b.fAWins}-${b.fBWins})`).join(', ') : 'none'}`,
    );
    console.log(
      `- Out-of-Band (<40% or >60%): ${rep.gate.outOfBand.length ? rep.gate.outOfBand.join(', ') : 'none'}`,
    );
    console.log(
      `- Seat Balance: P1 ${rep.seatBalance.p1Wins}W (${(rep.seatBalance.p1WinRate * 100).toFixed(1)}%) vs P2 ${rep.seatBalance.p2Wins}W (${(rep.seatBalance.p2WinRate * 100).toFixed(1)}%), Draws ${rep.seatBalance.draws}`,
    );
    console.log(
      `- Illegal Fallbacks: ${rep.gate.totalIllegalFallbacks}, Draws: ${rep.gate.totalDraws}/${rep.totalGames} (${(rep.gate.drawRate * 100).toFixed(1)}%)`,
    );
    console.log(`- CERTIFIED: ${rep.gate.certified ? 'YES' : 'NO'}`);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(path.resolve(outPath), JSON.stringify(rep, null, 2), 'utf8');
      console.log(`[benchmark-ai] Saved round-robin JSON to ${path.resolve(outPath)}`);
    }
  } else if (mode === 'ladder') {
    console.log(`[benchmark-ai] Running Modern Difficulty Ladder (Champion > Warrior > Student)...`);
    const rep = runLadderBenchmark();
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    const totalIllegal = rep.champVsWarrior.illegal + rep.warriorVsStudent.illegal + rep.champVsStudent.illegal;
    console.log(`[benchmark-ai] Completed ladder in ${dt}s.`);
    console.log(`- Champion vs Warrior: ${rep.champVsWarrior.strongWins}/${rep.champVsWarrior.total} (${(rep.champVsWarrior.winRate * 100).toFixed(1)}%)`);
    console.log(`- Warrior vs Student:  ${rep.warriorVsStudent.strongWins}/${rep.warriorVsStudent.total} (${(rep.warriorVsStudent.winRate * 100).toFixed(1)}%)`);
    console.log(`- Champion vs Student: ${rep.champVsStudent.strongWins}/${rep.champVsStudent.total} (${(rep.champVsStudent.winRate * 100).toFixed(1)}%)`);
    console.log(`- Illegal Fallbacks: ${totalIllegal}`);
    console.log(`- Strict Monotonicity: ${rep.monotonic ? 'YES' : 'NO'}`);
  } else {
    console.log(`[benchmark-ai] Starting headless Classic baseline (${runs} run(s) per seat/matchup)...`);
    const report = runBenchmark({ runs });
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    console.log(`[benchmark-ai] Completed ${report.totalGames} games in ${dt}s.`);
    console.log(`- Seat Balance: P1 ${report.p1Wins}W (${(report.seat1WinRate * 100).toFixed(1)}%), P2 ${report.p2Wins}W, Draws ${report.draws}`);
    console.log(`- 95% Wilson CI: [${(report.wilsonCi95[0] * 100).toFixed(1)}%, ${(report.wilsonCi95[1] * 100).toFixed(1)}%]`);
    console.log(`- Quadrant I/III Matchups: ${report.quadrantTotalGames} games, ${(report.quadrant1And3WinRate * 100).toFixed(1)}% P1 WR`);
    console.log(`- Game Length: Mean ${report.meanTurns} turns, P95 ${report.p95Turns} turns`);
    console.log(`- Self-Mill Rate: ${(report.selfMillRate * 100).toFixed(1)}%`);
    console.log(`- Illegal Fallbacks: ${report.illegalFallbacks}`);
  }
}
