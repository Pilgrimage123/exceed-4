import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code = scriptMatches.map((m) => m[1]).join('\n;\n');
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    JSON,
    Date,
    RegExp,
    Error,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    Float32Array,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    document: {
      getElementById: () => ({ innerHTML: '', textContent: '', style: {}, setAttribute: () => {}, classList: { add: () => {}, remove: () => {} } }),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      body: { dataset: {} },
      readyState: 'loading',
    },
    window: undefined,
    localStorage: undefined,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  return ctx;
}

test('StandeeLab replaces PortraitTester in exceed_poc.html and exposes full lab APIs', () => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  assert.ok(html.includes('id="standeeLabBtn"'), 'Expected #standeeLabBtn in built bundle');
  assert.ok(html.includes('id="standeeLabOverlay"'), 'Expected #standeeLabOverlay in built bundle');
  assert.ok(!html.includes('id="portraitTesterBtn"'), 'Old #portraitTesterBtn should be removed');
  assert.ok(!html.includes('id="portraitTesterOverlay"'), 'Old #portraitTesterOverlay should be removed');
  assert.ok(!html.includes('TESTER_ALT_PORTRAITS'), 'Old TESTER_ALT_PORTRAITS should be removed');

  const ctx = loadGameSandbox();
  assert.equal(ctx.PortraitTester, undefined, 'PortraitTester global must be removed');
  assert.ok(ctx.StandeeLab, 'StandeeLab global must be defined');
  assert.equal(typeof ctx.openStandeeLab, 'function');
  assert.equal(typeof ctx.closeStandeeLab, 'function');

  // StandeeStage lab hooks
  assert.equal(typeof ctx.StandeeStage.setLabContext, 'function');
  assert.equal(typeof ctx.StandeeStage.resetLabStage, 'function');
  assert.equal(typeof ctx.StandeeStage.setLabTimeControl, 'function');
  assert.equal(typeof ctx.StandeeStage.stepLabFrame, 'function');
  assert.equal(typeof ctx.StandeeStage.setLabOverlays, 'function');
  const snap = ctx.StandeeStage.getStateSnapshot();
  assert.ok('stageClockSec' in snap && 'fps' in snap && 'stageParticles' in snap && 'stageVfx' in snap);

  // HitParticleEngine board scope hook & dedup bypass in lab mode
  const hitFx = vm.runInContext('HitParticleEngine', ctx);
  assert.equal(typeof hitFx.setBoardScope, 'function');
  hitFx.setBoardScope({ querySelector: () => null, querySelectorAll: () => [] });
  const b1 = hitFx.triggerHit({ kind: 'hit', actor: 'p1', defenderId: 'p2', damage: 4, roundNum: 7 });
  const b2 = hitFx.triggerHit({ kind: 'hit', actor: 'p1', defenderId: 'p2', damage: 4, roundNum: 7 });
  assert.ok(b1 && b2 && b2.id > b1.id, 'Lab boardScope must bypass HitParticleEngine replay dedup');
  hitFx.setBoardScope(null);
});

test('StandeeLab roster is Standee-only (all 18) with accurate multi/custom/generic filters', () => {
  const ctx = loadGameSandbox();
  const standeeKeys = Object.keys(vm.runInContext('FIGHTER_STANDEES', ctx));
  assert.equal(standeeKeys.length, 18, 'Expected 18 FIGHTER_STANDEES fighters');

  const all = ctx.StandeeLab.getFighterChoices('all');
  const multi = ctx.StandeeLab.getFighterChoices('multi');
  const custom = ctx.StandeeLab.getFighterChoices('custom');
  const generic = ctx.StandeeLab.getFighterChoices('generic');
  const counts = ctx.StandeeLab.getRosterCounts();

  assert.equal(all.length, standeeKeys.length);
  assert.ok(all.every((f: { hasStandee: boolean }) => f.hasStandee));
  assert.equal(counts.all, 18);
  assert.equal(counts.multi, multi.length);
  assert.equal(counts.custom, custom.length);
  assert.equal(counts.generic, generic.length);
  assert.ok(multi.length >= 5, `Expected >= 5 multi-frame fighters, got ${multi.length}`);
  assert.equal(custom.length, 8, `Expected 8 custom-choreo fighters, got ${custom.length}`);
  assert.equal(generic.length, 10, `Expected 10 generic-rig fighters, got ${generic.length}`);
});

test('StandeeLab uses each fighter real card pool (GG_NORMALS, GORO_NORMALS, Specials/Ultras)', () => {
  const ctx = loadGameSandbox();
  const potCards = ctx.StandeeLab.getCardsForFighter('potemkin');
  assert.ok(potCards.some((c: { key: string }) => c.key === 'gg_sweep' || c.key === 'gg_grasp' || c.key === 'gg_dust' || c.key.startsWith('gg_')),
    'Potemkin must receive GG_NORMALS cards');
  assert.ok(potCards.some((c: { key: string }) => c.key === 'potemkin_buster'), 'Potemkin must include signature specials');

  const goroCards = ctx.StandeeLab.getCardsForFighter('goro');
  assert.ok(goroCards.some((c: { key: string; type?: string }) => c.key.includes('goro') || c.type === 'ultra'), 'Goro must include real specials/ultras');
});

test('StandeeLab ships 6 QA presets covering core standee invariants', () => {
  const ctx = loadGameSandbox();
  assert.equal(ctx.StandeeLab.QA_PRESETS.length, 6);
  for (const preset of ctx.StandeeLab.QA_PRESETS) {
    const applied = ctx.StandeeLab.applyPreset(preset.id);
    assert.ok(applied, `Preset ${preset.id} should apply cleanly`);
    assert.equal(ctx.StandeeLab.state.activePresetId, preset.id);
    assert.ok(ctx.StandeeLab.state.p1Pos >= 0 && ctx.StandeeLab.state.p1Pos <= 8);
    assert.ok(ctx.StandeeLab.state.p2Pos >= 0 && ctx.StandeeLab.state.p2Pos <= 8);
  }
});

test('StandeeLab resolveStrikeViaEngine drives real headless Engine across standee fighters and outcome overrides', () => {
  const ctx = loadGameSandbox();

  // Multi-fighter headless Rules Oracle check
  const sampleMatchups = [
    { p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'sweep', p2Card: 'block' },
    { p1Char: 'cammy', p2Char: 'zangief', p1Pos: 3, p2Pos: 4, p1Card: 'cross', p2Card: 'block' },
    { p1Char: 'tyris', p2Char: 'deathadder', p1Pos: 2, p2Pos: 4, p1Card: 'sweep', p2Card: 'block' },
    { p1Char: 'potemkin', p2Char: 'may', p1Pos: 3, p2Pos: 4, p1Card: 'potemkin_buster', p2Card: 'gg_block' },
    { p1Char: 'hakumen', p2Char: 'goro', p1Pos: 2, p2Pos: 4, p1Card: 'haku_zantetsu', p2Card: 'block' },
  ];
  for (const m of sampleMatchups) {
    const info = ctx.StandeeLab.resolveStrikeViaEngine({ ...m, outcomeOverride: 'auto' });
    assert.ok(info && Array.isArray(info.timeline) && info.timeline.length >= 3,
      `Expected valid Engine timeline for ${m.p1Char} vs ${m.p2Char}`);
    assert.equal(info.timeline[0].phase, 'reveal');
    assert.equal(info.timeline[info.timeline.length - 1].phase, 'cleanup');
  }

  // Real Cross Backdash Retreat from Engine (After: Retreat 3)
  const crossInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 4, p2Pos: 5, p1Card: 'cross', p2Card: 'block', outcomeOverride: 'auto',
  });
  const afterStep = crossInfo.timeline.find((s: { phase: string }) => s.phase === 'after');
  assert.ok(afterStep && afterStep.p1Pos < 4, `Expected real Engine Cross after-step to retreat p1 from 4 (got ${afterStep?.p1Pos})`);

  // Real Dive Cross-Up from Engine (Before: Advance 3)
  const diveInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ken', p2Char: 'ryu', p1Pos: 3, p2Pos: 4, p1Card: 'dive', p2Card: 'block', outcomeOverride: 'auto',
  });
  const beforeStep = diveInfo.timeline.find((s: { phase: string }) => s.phase === 'before');
  assert.ok(beforeStep && beforeStep.p1Pos > 4, `Expected real Engine Dive before-step to cross past p2 at 4 (got ${beforeStep?.p1Pos})`);

  // Outcome overrides
  const whiffInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'sweep', p2Card: 'block', outcomeOverride: 'force_whiff',
  });
  assert.ok(whiffInfo.timeline.some((s: { phase: string; hitLanded?: boolean }) => s.phase === 'range' && s.hitLanded === false));
  assert.ok(!whiffInfo.timeline.some((s: { phase: string }) => s.phase === 'hit'));

  const guardInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ryu', p2Char: 'zangief', p1Pos: 3, p2Pos: 4, p1Card: 'assault', p2Card: 'sweep', outcomeOverride: 'guard_held',
  });
  const firstHit = guardInfo.timeline.find((s: { phase: string }) => s.phase === 'hit');
  assert.ok(firstHit && firstHit.stunned === false && firstHit.guardBroken === false);

  const stunInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 3, p2Pos: 4, p1Card: 'sweep', p2Card: 'assault', outcomeOverride: 'stun',
  });
  assert.ok(stunInfo.timeline.some((s: { phase: string; stunned?: boolean }) => s.phase === 'stunned' && s.stunned === true));

  const lethalInfo = ctx.StandeeLab.resolveStrikeViaEngine({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'metsu_hadoken', p2Card: 'block', outcomeOverride: 'lethal',
  });
  assert.ok(lethalInfo.timeline.some((s: { phase: string; confirmedLethal?: boolean }) => s.phase === 'hit' && s.confirmedLethal === true));
});

test('StandeeLab Move Catalog and Auto-Showcase cover all 4 categories and auto-range placement', () => {
  const ctx = loadGameSandbox();
  const cat = ctx.StandeeLab.getMoveCatalog('ryu');
  assert.ok(cat.strikes.length > 10, 'Expected full Ryu strikes list');
  assert.ok(cat.boosts.length > 0, 'Expected Ryu boosts list');
  assert.ok(cat.neutrals.length === 4, 'Expected 4 neutral/exceed items');
  assert.ok(cat.moves.length === 5, 'Expected 5 board move items');
  assert.ok(cat.cues.length === 4, 'Expected 4 telegraph cue items');

  const strikesQueue = ctx.StandeeLab.buildShowcaseQueue('ryu', 'strikes');
  const fullQueue = ctx.StandeeLab.buildShowcaseQueue('ryu', 'full');
  assert.equal(strikesQueue.length, cat.strikes.length);
  assert.ok(fullQueue.length > strikesQueue.length);

  // Auto-range puts p2 within the card's printed Range
  const autoP2 = ctx.StandeeLab.computeAutoRangePos(2, { range: [3, 5] });
  assert.ok(Math.abs(autoP2 - 2) >= 3 && Math.abs(autoP2 - 2) <= 5);
});

test('StandeeLab Frame & Socket Inspector supports breakout detection, draft editing, JSON export, and reset', () => {
  const ctx = loadGameSandbox();
  const ryuFrames = ctx.StandeeLab.getFrameList('ryu');
  assert.ok(ryuFrames.length >= 9, `Expected >= 9 Ryu frames, got ${ryuFrames.length}`);
  const sweepFrame = ryuFrames.find((f: { key: string }) => f.key === 'sweep_active');
  assert.ok(sweepFrame && sweepFrame.isBreakout === true, 'Expected ryu sweep_active to be marked as Breakout Frame');

  const origSock = sweepFrame.uvSockets.leadFoot.normX;
  ctx.StandeeLab.updateDraftSocket('ryu', 'sweep_active', 'leadFoot', 0.91234, 0.12345);
  ctx.StandeeLab.updateDraftCalibration('ryu', 'sweep_active', 'anchorXRatio', 0.42);
  const draft = ctx.StandeeLab.getFrameDraft('ryu', 'sweep_active');
  assert.equal(draft.uvSockets.leadFoot.normX, 0.9123);
  assert.equal(draft.uvSockets.leadFoot.h, 0.1235);
  assert.equal(draft.calibration.anchorXRatio, 0.42);

  const exported = JSON.parse(ctx.StandeeLab.exportFrameJson('ryu', 'sweep_active'));
  assert.equal(exported.uvSockets.leadFoot.normX, 0.9123);
  assert.equal(exported.calibration.anchorXRatio, 0.42);

  ctx.StandeeLab.resetFrameDraft('ryu', 'sweep_active');
  const resetDraft = ctx.StandeeLab.getFrameDraft('ryu', 'sweep_active');
  assert.equal(resetDraft.uvSockets.leadFoot.normX, origSock);

  ctx.StandeeStage.setLabTimeControl({ speed: 0.25, paused: true });
  assert.equal(ctx.StandeeStage.getStateSnapshot().labTimeSpeed, 0.25);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labPaused, true);
  ctx.StandeeStage.setLabContext(null);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labTimeSpeed, 1);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labPaused, false);
});
