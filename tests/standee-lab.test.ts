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

  // HitParticleEngine board scope hook
  const hitFx = vm.runInContext('HitParticleEngine', ctx);
  assert.equal(typeof hitFx.setBoardScope, 'function');
});

test('StandeeLab fighter roster filtering distinguishes Multi-Frame, Single-Pose, and Plaque tiers', () => {
  const ctx = loadGameSandbox();
  const standeeOnly = ctx.StandeeLab.getFighterChoices(false);
  const standeeKeys = Object.keys(vm.runInContext('FIGHTER_STANDEES', ctx));
  assert.equal(standeeOnly.length, standeeKeys.length);
  assert.equal(standeeOnly.length, 9, 'Expected 9 FIGHTER_STANDEES fighters by default');
  assert.ok(standeeOnly.every((f: { hasStandee: boolean }) => f.hasStandee));
  const multi = standeeOnly.filter((f: { tier: string }) => f.tier === 'multi');
  const single = standeeOnly.filter((f: { tier: string }) => f.tier === 'single');
  assert.ok(multi.length >= 5, `Expected at least 5 multi-frame fighters, got ${multi.length}`);
  assert.ok(single.length >= 1, `Expected at least 1 single-pose fighter, got ${single.length}`);

  const allRoster = ctx.StandeeLab.getFighterChoices(true);
  assert.ok(allRoster.length > standeeOnly.length, 'All-roster mode must include plaque fighters');
  assert.ok(allRoster.some((f: { tier: string }) => f.tier === 'plaque'));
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

test('StandeeLab buildSyntheticStrikeInfo constructs valid timelines for Hit, Whiff, Guard Held, Stun, Ultra Lethal, Retreat, and Cross-Up', () => {
  const ctx = loadGameSandbox();

  // Hit & Whiff
  const hitInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'sweep', p2Card: 'block',
    hitLanded: true, guardOutcome: 'normal', confirmedLethal: false,
  });
  assert.equal(hitInfo.timeline[0].phase, 'reveal');
  assert.equal(hitInfo.timeline[hitInfo.timeline.length - 1].phase, 'cleanup');
  assert.ok(hitInfo.timeline.some((s: { phase: string }) => s.phase === 'hit'));

  const whiffInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'sweep', p2Card: 'block',
    hitLanded: false, guardOutcome: 'normal',
  });
  assert.ok(whiffInfo.timeline.some((s: { phase: string; hitLanded?: boolean }) => s.phase === 'range' && s.hitLanded === false));
  assert.ok(!whiffInfo.timeline.some((s: { phase: string }) => s.phase === 'hit'));

  // Guard Held vs Stun
  const guardInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'zangief', p1Pos: 3, p2Pos: 4, p1Card: 'assault', p2Card: 'sweep',
    hitLanded: true, guardOutcome: 'guard_held',
  });
  const firstHit = guardInfo.timeline.find((s: { phase: string }) => s.phase === 'hit');
  assert.ok(firstHit && firstHit.stunned === false && firstHit.guardBroken === false);

  const stunInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 3, p2Pos: 4, p1Card: 'sweep', p2Card: 'assault',
    hitLanded: true, guardOutcome: 'stun',
  });
  assert.ok(stunInfo.timeline.some((s: { phase: string; stunned?: boolean }) => s.phase === 'stunned' && s.stunned === true));

  // Cross Backdash Retreat (After: Retreat 3)
  const crossInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 4, p2Pos: 5, p1Card: 'cross', p2Card: 'block',
    hitLanded: true, guardOutcome: 'normal',
  });
  const afterStep = crossInfo.timeline.find((s: { phase: string }) => s.phase === 'after');
  assert.ok(afterStep && afterStep.p1Pos < 4, `Expected Cross after-step to retreat p1 from 4 (got ${afterStep?.p1Pos})`);

  // Dive Cross-Up (Before: Advance 3)
  const diveInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ken', p2Char: 'ryu', p1Pos: 3, p2Pos: 4, p1Card: 'dive', p2Card: 'block',
    hitLanded: true, guardOutcome: 'normal',
  });
  const beforeStep = diveInfo.timeline.find((s: { phase: string }) => s.phase === 'before');
  assert.ok(beforeStep && beforeStep.p1Pos > 4, `Expected Dive before-step to cross past p2 at 4 (got ${beforeStep?.p1Pos})`);

  // Ultra Confirmed Lethal
  const ultraInfo = ctx.StandeeLab.buildSyntheticStrikeInfo({
    p1Char: 'ryu', p2Char: 'ken', p1Pos: 2, p2Pos: 5, p1Card: 'metsu_hadoken', p2Card: 'block',
    hitLanded: true, guardOutcome: 'stun', confirmedLethal: true,
  });
  assert.equal(ultraInfo.sides.p1.cardType, 'ultra');
  assert.ok(ultraInfo.timeline.some((s: { phase: string; confirmedLethal?: boolean }) => s.phase === 'hit' && s.confirmedLethal === true));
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

  // Reset restores original spec values
  ctx.StandeeLab.resetFrameDraft('ryu', 'sweep_active');
  const resetDraft = ctx.StandeeLab.getFrameDraft('ryu', 'sweep_active');
  assert.equal(resetDraft.uvSockets.leadFoot.normX, origSock);

  // StandeeStage lab hooks clean reset
  ctx.StandeeStage.setLabTimeControl({ speed: 0.25, paused: true });
  assert.equal(ctx.StandeeStage.getStateSnapshot().labTimeSpeed, 0.25);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labPaused, true);
  ctx.StandeeStage.setLabContext(null);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labTimeSpeed, 1);
  assert.equal(ctx.StandeeStage.getStateSnapshot().labPaused, false);
});
