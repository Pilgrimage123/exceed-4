import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { assertValidCardCatalog } from '../scripts/validate-card-schema.mjs';
import { canonicalTraceHash, canonicalizeTrace, NATIVE_AI_PROTOCOL_VERSION } from '../src/ai/native-protocol.ts';

test('native protocol has a stable version and canonical state hash', () => {
  assert.equal(NATIVE_AI_PROTOCOL_VERSION, 1);
  const trace = { b: [2, { z: true, a: 'x' }], a: 1 };
  assert.deepEqual(canonicalizeTrace(trace), { a: 1, b: [2, { a: 'x', z: true }] });
  assert.equal(canonicalTraceHash({ a: 1 }), '9c3e82dd6fcae8b1');
  // Must match Rust's UTF-8 FNV-1a canonical_hash byte-for-byte on non-ASCII strings.
  assert.equal(canonicalTraceHash({ name: 'Chun-Li—é' }), '75575cda03f23a7c');
});

test('checked-in card-dsl.json is fresh and uses normalized normalsPool references', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const checkedIn = fs.readFileSync(path.join(root, 'native', 'generated', 'card-dsl.json'), 'utf8').replace(/\r\n/g, '\n');
  const generated = execFileSync(process.execPath, [path.join(root, 'scripts', 'export-card-dsl.mjs'), '--stdout'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  }).replace(/\r\n/g, '\n');
  assert.equal(checkedIn, generated, 'native/generated/card-dsl.json is stale; run npm run native:export-roster');
  const parsed = JSON.parse(checkedIn) as {
    normals: Array<{ beforeMove?: unknown }>;
    characters: Record<string, { normals?: unknown; normalsPool?: string; specials: Array<{ key: string; beforeMove?: unknown }> }>;
  };
  assert.ok(parsed.normals.every((c) => 'beforeMove' in c), 'normals should include beforeMove metadata');
  for (const [key, charDef] of Object.entries(parsed.characters)) {
    assert.equal(charDef.normals, undefined, `${key} should not embed a duplicate normals array`);
    assert.ok(charDef.normalsPool === 'standard' || charDef.normalsPool === 'gg', `${key} missing normalsPool`);
    assert.ok(charDef.specials.every((c) => 'beforeMove' in c), `${key} specials should include beforeMove metadata`);
  }
  for (const ggFighter of ['axl', 'sol', 'ky', 'zato1']) {
    assert.equal(parsed.characters[ggFighter]?.normalsPool, 'gg', `${ggFighter} should export normalsPool === 'gg'`);
  }
  for (const stdFighter of ['ryu', 'ken', 'ragna']) {
    assert.equal(parsed.characters[stdFighter]?.normalsPool, 'standard', `${stdFighter} should export normalsPool === 'standard'`);
  }
});

test('game/cards.js passes strict 3-bucket card schema validation and axl_bomber regression', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const cardsSource = fs.readFileSync(path.join(root, 'game', 'cards.js'), 'utf8');
  const sb: Record<string, unknown> = {};
  vm.createContext(sb);
  vm.runInContext(`${cardsSource}\nglobalThis.__cat = { NORMALS, GG_NORMALS, CHARACTERS };`, sb, { filename: 'game/cards.js' });
  const cat = sb.__cat as { NORMALS: unknown[]; GG_NORMALS: unknown[]; CHARACTERS: Record<string, { specials: Array<{ key: string; hooks?: { powBonusIfInitiating?: number } }> }> };
  assertValidCardCatalog(cat);
  const axlBomber = cat.CHARACTERS.axl.specials.find((c) => c.key === 'axl_bomber');
  assert.equal(axlBomber?.hooks?.powBonusIfInitiating, 2);
});

test('P3: NativeCpuAI supports boost cancelPlan resolution, legality gating, and snapshot parity fields without leaking opponent hand', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const sb: Record<string, unknown> = { console, Math, JSON, Date, Set, Map, Array, Object, Number, String, Boolean, Error, TextEncoder };
  vm.createContext(sb);
  for (const rel of ['game/cards.js', 'game/engine.js', 'game/native-ai.js', 'game/ai.js']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(src, sb, { filename: rel });
  }

  const res = vm.runInContext(`(() => {
    const e = new Engine('sol', 'ky');
    const sol = e.P('p1'), ky = e.P('p2');
    sol.pos = 2; ky.pos = 6;
    sol.life = 7; // lethalEmergency threshold <= 8
    const dash = sol.deck.find(c => c.key === 'gg_dive');
    const slash = sol.deck.find(c => c.key === 'gg_slash');
    const tyrant = sol.deck.find(c => c.key === 'tyrant_rave');
    // Remove all copies of tyrant_rave from deck so the one in hand is a last-copy cornerstone threat
    sol.deck = sol.deck.filter(c => c.key !== 'tyrant_rave' && c.uid !== dash.uid && c.uid !== slash.uid);
    sol.hand = [dash, slash, tyrant];
    sol.gauge = sol.deck.splice(0, 2);
    ky.hand = ky.deck.splice(0, 5);

    const oppPub = publicInfoOf(ky);
    const snap = NativeCpuAI.decisionSnapshot(sol, oppPub, false, { seed: 99, turnNumber: 5 });

    const resolvedStrikePlan = NativeCpuAI.resolveNativeActionToEngineAction(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'strike' } },
      sol
    );
    const resolvedBoostPlan = NativeCpuAI.resolveNativeActionToEngineAction(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'boost', secondBoostKey: 'gg_slash' } },
      sol
    );
    const rejectedMissingSecond = NativeCpuAI.resolveNativeActionToEngineAction(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'boost', secondBoostKey: 'gg_dust' } },
      sol
    );

    const legalCancelStrike = isNativeActionLegal(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'strike' } },
      sol, oppPub, false
    );
    const legalCancelBoost = isNativeActionLegal(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'boost', secondBoostKey: 'gg_slash' } },
      sol, oppPub, false
    );
    const illegalCancelNoGauge = isNativeActionLegal(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'strike' } },
      { ...sol, gauge: [] }, oppPub, false
    );
    const illegalCancelNonCancelable = isNativeActionLegal(
      { type: 'boost', cardKey: 'gg_block', cancelPlan: { followUp: 'strike' } },
      { ...sol, hand: [sol.deck.find(c => c.key === 'gg_block')] }, oppPub, false
    );
    const illegalCancelMissingSecond = isNativeActionLegal(
      { type: 'boost', cardKey: 'gg_dive', cancelPlan: { followUp: 'boost', secondBoostKey: 'gg_dust' } },
      sol, oppPub, false
    );

    return {
      lethalEmergency: snap.lethalEmergency,
      hasLastCopyTyrant: snap.lastCopyThreatKeys.includes('tyrant_rave'),
      deckRemainingMatchesLen: snap.deckRemainingKeys.length === sol.deck.length,
      oppHandHidden: snap.opponent.handKeys === undefined,
      snapFrozen: Object.isFrozen(snap) && Object.isFrozen(snap.lastCopyThreatKeys) && Object.isFrozen(snap.deckRemainingKeys),
      resolvedStrikeFollowUp: resolvedStrikePlan && resolvedStrikePlan.cancelPlan && resolvedStrikePlan.cancelPlan.followUp,
      resolvedSecondBoostUidOk: !!(resolvedBoostPlan && resolvedBoostPlan.cancelPlan && resolvedBoostPlan.cancelPlan.secondBoostUid === slash.uid),
      rejectedMissingSecondIsNull: rejectedMissingSecond === null,
      legalCancelStrike,
      legalCancelBoost,
      illegalCancelNoGauge,
      illegalCancelNonCancelable,
      illegalCancelMissingSecond,
    };
  })()`, sb) as {
    lethalEmergency: boolean;
    hasLastCopyTyrant: boolean;
    deckRemainingMatchesLen: boolean;
    oppHandHidden: boolean;
    snapFrozen: boolean;
    resolvedStrikeFollowUp: string | null;
    resolvedSecondBoostUidOk: boolean;
    rejectedMissingSecondIsNull: boolean;
    legalCancelStrike: boolean;
    legalCancelBoost: boolean;
    illegalCancelNoGauge: boolean;
    illegalCancelNonCancelable: boolean;
    illegalCancelMissingSecond: boolean;
  };

  assert.equal(res.lethalEmergency, true);
  assert.equal(res.hasLastCopyTyrant, true);
  assert.equal(res.deckRemainingMatchesLen, true);
  assert.equal(res.oppHandHidden, true);
  assert.equal(res.snapFrozen, true);
  assert.equal(res.resolvedStrikeFollowUp, 'strike');
  assert.equal(res.resolvedSecondBoostUidOk, true);
  assert.equal(res.rejectedMissingSecondIsNull, true);
  assert.equal(res.legalCancelStrike, true);
  assert.equal(res.legalCancelBoost, true);
  assert.equal(res.illegalCancelNoGauge, false);
  assert.equal(res.illegalCancelNonCancelable, false);
  assert.equal(res.illegalCancelMissingSecond, false);
});

