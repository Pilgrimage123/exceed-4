import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { solveStrike, StrikeTranspositionCache } from '../src/ai/layer2/index.ts';
import { planNeutralTurn } from '../src/ai/layer3/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const gameDir = path.join(rootDir, 'game');

function loadSandbox() {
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
    vm.runInContext(fs.readFileSync(path.join(gameDir, mod), 'utf8'), ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  return {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };
}

test('UI ModernWorkerBridge catch handlers log errors and use local fallbacks (no silent prepare/wildswing)', () => {
  const uiSrc = fs.readFileSync(path.join(gameDir, 'ui.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(
    /\.catch\(\(\)\s*=>\s*\{/.test(uiSrc),
    false,
    'game/ui.js must not contain silent empty .catch(() => { handlers',
  );
  for (const tag of [
    '[ModernWorkerBridge] chooseMulligan failed',
    '[ModernWorkerBridge] chooseOverdrive failed',
    '[ModernWorkerBridge] chooseDiscardToMaxHand failed',
    '[ModernWorkerBridge] solveStrike (defense) failed',
    '[ModernWorkerBridge] resolveStrikeYield failed',
    '[ModernWorkerBridge] planNeutral failed',
    '[ModernWorkerBridge] solveStrike (initiate) failed',
  ]) {
    assert.ok(uiSrc.includes(tag), `Expected error log tag in game/ui.js: ${tag}`);
  }
  assert.ok(
    uiSrc.includes('wRes.payload.answer !== undefined'),
    'resolve_strike_yield must check !== undefined rather than coercing missing payload to false',
  );
  const declIdx = uiSrc.indexOf('const runLocalInitStrike = () => {');
  const callIdx = uiSrc.indexOf("ModernWorkerBridge.solveStrike(reqPayload.infoSet, reqPayload.options).then((res) => {\n        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;\n        this.cpuThinking = false;\n        finishInitStrike");
  assert.ok(declIdx !== -1 && callIdx !== -1 && declIdx < callIdx, 'runLocalInitStrike must be declared before async solveStrike');
});

test('StrikeTranspositionCache separates distinct fighter state (kunai, hadAdvantageThisTurn, canceledThisTurn)', () => {
  const globals = loadSandbox();
  const makeEngine = (f1: string, f2: string, seed: number) => {
    const e = new globals.Engine(f1, f2, { seed, silent: true });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    return e;
  };

  // Laura Advantage bonus: hadAdvantageThisTurn must not collide in cache
  const cacheLaura = new StrikeTranspositionCache();
  const e1 = makeEngine('laura', 'ryu', 4201);
  e1.players.p1.pos = 4;
  e1.players.p2.pos = 5;
  e1.players.p1.turnState.hadAdvantageThisTurn = false;
  const r1 = solveStrike(e1.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 101,
    cache: cacheLaura,
  });
  const eqSizeAfterFirst = cacheLaura.eqSize;

  const e2 = makeEngine('laura', 'ryu', 4201);
  e2.players.p1.pos = 4;
  e2.players.p2.pos = 5;
  e2.players.p1.turnState.hadAdvantageThisTurn = true;
  const r2 = solveStrike(e2.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 101,
    cache: cacheLaura,
  });
  assert.equal(r2.cacheHit, false, 'Laura hadAdvantageThisTurn=true must not reuse false cache entry');
  assert.ok(cacheLaura.eqSize > eqSizeAfterFirst, 'Cache must store separate equilibrium entry');
  assert.ok(Number.isFinite(r1.gameValue) && Number.isFinite(r2.gameValue));

  // Slayer Cancel bonus: canceledThisTurn must not collide in cache
  const cacheSlayer = new StrikeTranspositionCache();
  const s1 = makeEngine('slayer', 'ryu', 4202);
  s1.players.p1.pos = 4;
  s1.players.p2.pos = 5;
  s1.players.p1.turnState.canceledThisTurn = false;
  solveStrike(s1.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 102,
    cache: cacheSlayer,
  });
  const slayerEqCount = cacheSlayer.eqSize;

  const s2 = makeEngine('slayer', 'ryu', 4202);
  s2.players.p1.pos = 4;
  s2.players.p2.pos = 5;
  s2.players.p1.turnState.canceledThisTurn = true;
  const sRes2 = solveStrike(s2.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 102,
    cache: cacheSlayer,
  });
  assert.equal(sRes2.cacheHit, false, 'Slayer canceledThisTurn=true must not reuse false cache entry');
  assert.ok(cacheSlayer.eqSize > slayerEqCount, 'Cache must store separate Slayer canceledThisTurn entry');

  // Kunai count must not collide in cache
  const cacheKunai = new StrikeTranspositionCache();
  const k1 = makeEngine('chipp', 'ryu', 4203);
  k1.players.p1.pos = 4;
  k1.players.p2.pos = 5;
  k1.players.p1.kunai = 0;
  solveStrike(k1.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 103,
    cache: cacheKunai,
  });
  const kEqCount = cacheKunai.eqSize;

  const k2 = makeEngine('chipp', 'ryu', 4203);
  k2.players.p1.pos = 4;
  k2.players.p2.pos = 5;
  k2.players.p1.kunai = 2;
  const kRes2 = solveStrike(k2.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 24,
    seed: 103,
    cache: cacheKunai,
  });
  assert.equal(kRes2.cacheHit, false, 'Different kunai counts must not collide in Strike cache');
  assert.ok(cacheKunai.eqSize > kEqCount);
});

test('Champion planNeutralTurn selects highest Q-value among well-explored actions and stays silent-clean', () => {
  const globals = loadSandbox();
  const eng = new globals.Engine('ryu', 'ken', { seed: 777, silent: true });
  eng.draw(eng.P('p1'), 5);
  eng.draw(eng.P('p2'), 5);
  eng.P('p1').pos = 3;
  eng.P('p2').pos = 4;

  const plan = planNeutralTurn(eng.getInformationSet('p1'), globals, {
    tier: 'champion',
    rollouts: 36,
    seed: 777,
  });
  assert.equal(plan.silentClean, true);
  assert.ok(plan.rootActions.length >= 2);
  const maxVisits = Math.max(...plan.rootActions.map((a) => a.visits));
  const minStableVisits = Math.max(2, Math.floor(maxVisits * 0.3));
  const stable = plan.rootActions.filter((a) => a.visits >= minStableVisits);
  const bestStableQ = Math.max(...stable.map((a) => a.qValue));
  assert.equal(
    plan.rootActions[0].qValue,
    bestStableQ,
    'Champion root pick must maximize Q-value among adequately explored edges',
  );
});
