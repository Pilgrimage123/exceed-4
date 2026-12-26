import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { validateCardCatalog } from '../scripts/validate-card-schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadModularGame() {
  const files = [
    'game/events.js',
    'game/cards.js',
    'game/engine.js',
    'game/preview.js',
    'game/ai.js',
    'game/portraits.js',
    'game/render.js',
    'game/ui.js',
  ];
  const code = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  const elements = new Map<string, any>();
  const getOrCreate = (id: string) => {
    let el = elements.get(id);
    if (!el) {
      el = { innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {} }, dataset: {} };
      elements.set(id, el);
    }
    return el;
  };
  const sandbox: Record<string, any> = {
    console, Math, Object, Array, Map, Set, Number, String, Boolean, RegExp, Date, Error, JSON,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: {
      body: { classList: { add() {}, remove() {} }, dataset: {} },
      getElementById: getOrCreate,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: {},
    location: { reload: () => {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'modular-game' });
  return {
    evalExpr: <T = any>(expr: string): T => vm.runInContext(expr, sandbox) as T,
    sources: Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')])),
  };
}

test('All fighters build 30-card decks and have portraits & popouts', () => {
  const { evalExpr } = loadModularGame();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const badDecks = [];
    const missingPhotos = [];
    const missingPopouts = [];
    for (const k of keys) {
      const d = buildDeck(k, Engine.createRng(1));
      if (d.length < 30) badDecks.push({ k, len: d.length });
      if (!FIGHTER_PHOTOS[k]) missingPhotos.push(k);
      if (!FIGHTER_POPOUTS[k] || !FIGHTER_POPOUTS[k].base || !FIGHTER_POPOUTS[k].overhang) missingPopouts.push(k);
    }
    return { count: keys.length, badDecks, missingPhotos, missingPopouts };
  })()`);

  assert.ok(res.count >= 48, `Expected at least 48 fighters (got ${res.count})`);
  assert.deepEqual(JSON.parse(JSON.stringify(res.badDecks)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(res.missingPhotos)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(res.missingPopouts)), []);
});

test('Every boost.resolve(ctx) across all fighters only reads ctx.* properties populated by Engine.playBoost', () => {
  const { evalExpr, sources } = loadModularGame();
  const playBoostSrc = sources['game/engine.js'];
  const ctxMatch = playBoostSrc.match(/const ctx = \{([\s\S]*?)\};/);
  assert.ok(ctxMatch, 'Could not locate const ctx = {...} in Engine.playBoost');
  const populatedKeys = new Set<string>([
    'engine', 'player', 'opponent', 'namedCardKey', 'namedRange', 'targetBoostUid',
    'pushPullDirection', 'moveDirection', 'eddieSpace', 'advanceSteps', 'teleportSpace',
    'extra', 'handToGaugeUid', 'gaugeInsteadOfDiscard', 'bonusForceSpent',
    'grantBonusAction', 'grantTriggersStrike', 'grantMayTriggerStrike',
  ]);
  for (const m of ctxMatch[1].matchAll(/\b([a-zA-Z0-9_]+)\s*:/g)) {
    populatedKeys.add(m[1]);
  }

  const badReads = evalExpr(`(() => {
    const all = [...NORMALS, ...GG_NORMALS];
    for (const ch of Object.values(CHARACTERS)) all.push(...(ch.specials || []));
    const allowed = new Set(${JSON.stringify([...populatedKeys])});
    const bad = [];
    for (const c of all) {
      if (!c.boost || typeof c.boost.resolve !== 'function') continue;
      const fnSrc = c.boost.resolve.toString();
      const paramMatch = fnSrc.match(/^(?:function\\s*)?\\(?\\s*([a-zA-Z0-9_$]+)/);
      const param = paramMatch ? paramMatch[1] : 'ctx';
      const re = new RegExp('\\\\b' + param.replace(/[$]/g, '\\\\$') + '\\\\.([a-zA-Z0-9_]+)', 'g');
      let m;
      while ((m = re.exec(fnSrc)) !== null) {
        if (!allowed.has(m[1])) bad.push({ card: (c.owner || 'shared') + ':' + c.key, prop: m[1] });
      }
    }
    return bad;
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(badReads)), []);
});

function readModernAiModuleSource(tsRelPath: string, bundleModuleKey: string): string {
  const diskPath = path.join(ROOT, tsRelPath);
  if (fs.existsSync(diskPath)) {
    return fs.readFileSync(diskPath, 'utf8');
  }
  const html = fs.readFileSync(path.join(ROOT, 'exceed_poc.html'), 'utf8');
  const idx = html.indexOf('globalThis.__EXCEED_MODERN_AI_BUNDLE__ = ');
  assert.notEqual(idx, -1, 'Missing __EXCEED_MODERN_AI_BUNDLE__ in exceed_poc.html');
  const endIdx = html.indexOf('\n', idx);
  const rhs = html.slice(idx + 'globalThis.__EXCEED_MODERN_AI_BUNDLE__ = '.length, endIdx === -1 ? undefined : endIdx).trim().replace(/;$/, '');
  const bundleCode = JSON.parse(rhs) as string;
  const modHeader = `  "${bundleModuleKey}": function`;
  const start = bundleCode.indexOf(modHeader);
  assert.notEqual(start, -1, `Missing compiled module "${bundleModuleKey}" in __EXCEED_MODERN_AI_BUNDLE__`);
  const nextMod = bundleCode.indexOf('\n  },\n  "', start);
  return bundleCode.slice(start, nextMod === -1 ? undefined : nextMod);
}

test('Every boost.choice.kind and mid-strike yield type is handled across UI, Engine, and Modern Planner (ADR-0018)', () => {
  const { evalExpr, sources } = loadModularGame();
  const uiSrc = sources['game/ui.js'];
  const engineSrc = sources['game/engine.js'];
  const prunerSrc = readModernAiModuleSource('src/ai/layer3/force-pruner.ts', 'layer3/force-pruner.js');
  const yieldPolicySrc = readModernAiModuleSource('src/ai/layer2/yield-policy.ts', 'layer2/yield-policy.js');

  // All boost.choice.kinds are now implemented across UI, Engine, and Modern Planner.
  const deferredChoiceCards = new Set<string>([]);
  const kinds: { kind: string; card: string }[] = evalExpr(`(() => {
    const all = [...NORMALS, ...GG_NORMALS];
    for (const ch of Object.values(CHARACTERS)) all.push(...(ch.specials || []));
    const out = [];
    for (const c of all) {
      if (c.boost && c.boost.choice && c.boost.choice.kind) {
        out.push({ kind: c.boost.choice.kind, card: (c.owner || 'shared') + ':' + c.key });
      }
    }
    return out;
  })()`);

  const distinctKinds = [...new Set(kinds.filter((x) => !deferredChoiceCards.has(x.card)).map((x) => x.kind))];
  for (const kind of distinctKinds) {
    assert.ok(uiSrc.includes(`'${kind}'`), `ui.js missing boost.choice.kind handler for "${kind}"`);
    assert.ok(
      prunerSrc.includes(`'${kind}'`),
      `src/ai/layer3/force-pruner.ts missing buildCanonicalBoostChoice handler for "${kind}"`,
    );
    const inEngineExtra = engineSrc.includes(`'${kind}'`);
    assert.ok(inEngineExtra, `engine.js missing handler for boost.choice.kind "${kind}"`);
  }

  // Extract all yield { type: '...' } from engine.js + cards.js
  const yieldTypes = new Set<string>();
  const cardsSrc = sources['game/cards.js'];
  for (const srcText of [engineSrc, cardsSrc]) {
    for (const m of srcText.matchAll(/yield\s*\{[\s\S]{0,120}?type:\s*'([a-z0-9_]+)'/g)) {
      yieldTypes.add(m[1]);
    }
  }
  assert.ok(yieldTypes.size >= 10, `Expected at least 10 mid-strike yield types (got ${yieldTypes.size})`);

  for (const yt of yieldTypes) {
    assert.ok(uiSrc.includes(`'${yt}'`), `ui.js driveStrikeGen missing yield type "${yt}"`);
    assert.ok(yieldPolicySrc.includes(`'${yt}'`), `src/ai/layer2/yield-policy.ts missing yield type "${yt}"`);
  }
});

test('All characters with .action produce clean charActionLabel() and respect normalOnly in engine & AI', () => {
  const { evalExpr } = loadModularGame();
  const res = evalExpr(`(() => {
    const broken = [];
    const illegalNormalOnly = [];
    const aiIllegalNormalOnly = [];
    for (const [k, ch] of Object.entries(CHARACTERS)) {
      if (!ch.action) continue;
      const e = new Engine(k, 'ryu', { silent: true, seed: 11 });
      const p1 = e.P('p1');
      const normLabel = charActionLabel(p1);
      if (!normLabel || normLabel.length === 0) broken.push({ k, side: 'normal', normLabel });
      if (ch.action.normalOnly) {
        p1.exceeded = true;
        if (e.getLegalNeutralActions('p1').some(a => a.type === 'action')) {
          illegalNormalOnly.push(k);
        }
        const aiPick = scoreCharacterAction(k, {
          mePublicFull: p1,
          oppPublic: publicInfoOf(e.P('p2'), e),
          dist: 3,
          handCount: 5,
          inRangeCount: 2,
          boostMods: e.activeBoostMods(p1),
        });
        if (aiPick !== -Infinity) aiIllegalNormalOnly.push(k);
      } else {
        p1.exceeded = true;
        const exLabel = charActionLabel(p1);
        if (!exLabel || exLabel.length === 0 || /^When you Exceed/i.test(exLabel)) {
          broken.push({ k, side: 'exceed', exLabel });
        }
      }
    }
    return { broken, illegalNormalOnly, aiIllegalNormalOnly };
  })()`);

  assert.deepEqual(JSON.parse(JSON.stringify(res.broken)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(res.illegalNormalOnly)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(res.aiIllegalNormalOnly)), []);
});

test('Cross-roster regressions: toGaugeInstead+bonusAction, movedThisStrike isolation, post-KO cleanup guard, and Tiger Knee Critical', () => {
  const { evalExpr } = loadModularGame();
  const res = evalExpr(`(() => {
    // 1. Leo Gravierte Würde & Akuma Goshoryuken: toGaugeInstead + bonusAction
    const e1 = new Engine('leo', 'ryu', { silent: true, seed: 21 });
    const l1 = e1.P('p1'), l2 = e1.P('p2');
    e1.draw(l1, 5);
    const gw = l1.hand.find(c => c.key === 'gravierte_würde') || l1.deck.splice(l1.deck.findIndex(c => c.key === 'gravierte_würde'), 1)[0];
    if (!l1.hand.includes(gw)) l1.hand.push(gw);
    const leoRes = e1.playBoost(l1, l2, gw.uid, [], {});

    const e2 = new Engine('akuma', 'ryu', { silent: true, seed: 22 });
    const a1 = e2.P('p1'), a2 = e2.P('p2');
    e2.draw(a1, 5);
    const gsr = a1.hand.find(c => c.key === 'goshoryuken') || a1.deck.splice(a1.deck.findIndex(c => c.key === 'goshoryuken'), 1)[0];
    if (!a1.hand.includes(gsr)) a1.hand.push(gsr);
    const akumaPay = a1.hand.find(c => c.uid !== gsr.uid);
    const akumaRes = e2.playBoost(a1, a2, gsr.uid, [akumaPay.uid], {});

    // 2. movedThisStrike does not leak from neutral move into next Strike (Yoga Blast)
    const e3 = new Engine('dhalsim', 'ryu', { silent: true, seed: 23 });
    const d1 = e3.P('p1'), d2 = e3.P('p2');
    e3.draw(d1, 5); e3.draw(d2, 5);
    d1.pos = 2; d2.pos = 5;
    e3.advanceSelf(d2, d1, 1, true); // neutral move before Strike -> movedThisStrike must reset at Strike start
    d1.pos = 3; d2.pos = 5;
    const pull = (p, key) => {
      let i = p.hand.findIndex(c => c.key === key);
      if (i !== -1) return p.hand[i];
      i = p.deck.findIndex(c => c.key === key);
      const [c] = p.deck.splice(i, 1);
      p.hand.push(c);
      return c;
    };
    const yBlast = pull(d1, 'dhalsim_yoga_blast'); // SPD 3, POW 4 (+2 only if opp moved THIS Strike)
    const sweep = pull(d2, 'sweep');               // SPD 2, no Before move
    e3.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: yBlast, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: sweep, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => null);

    // 3. Post-KO cleanup guard: Nagoriyuki on 1-card deck + reshuffleUsed scoring KO must WIN, not deck-out!
    const e4 = new Engine('nagoriyuki', 'ryu', { silent: true, seed: 24 });
    const n1 = e4.P('p1'), n2 = e4.P('p2');
    e4.draw(n1, 5); e4.draw(n2, 5);
    n1.pos = 4; n2.pos = 5;
    n2.life = 2;
    n1.reshuffleUsed = true;
    n1.deck = [n1.deck[0]];
    const nagoSpec = n1.hand.find(c => c.type === 'special') || pull(n1, 'nago_shizuriyuki');
    const block2 = pull(n2, 'block');
    e4.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: nagoSpec, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: block2, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => ({ uids: [] }));

    // 4. Sagat Tiger Knee Critical preview
    const e5 = new Engine('sagat', 'ryu', { silent: true, seed: 25 });
    const s1 = e5.P('p1');
    e5.draw(s1, 5);
    s1.gauge.push(s1.deck.pop());
    const tk = pull(s1, 'tiger_knee');
    const tkPreview = SimulateStrikePreview.run(e5.getInformationSet('p1'), tk, { isInitiator: true, criticalPaid: true });

    return {
      leoBonus: !!leoRes.bonusAction,
      akumaBonus: !!akumaRes.bonusAction,
      ryuLifeAfterBlast: d2.life,
      nagoWinner: e4.winner,
      nagoGameOver: e4.gameOver,
      tkCanCrit: tkPreview.canPreviewCritical,
    };
  })()`);

  assert.equal(res.leoBonus, true, 'Leo Gravierte Würde toGaugeInstead preserves bonusAction');
  assert.equal(res.akumaBonus, true, 'Akuma Goshoryuken toGaugeInstead preserves bonusAction');
  assert.equal(res.ryuLifeAfterBlast, 26, 'Yoga Blast does not inherit movedThisStrike from prior neutral move');
  assert.equal(res.nagoGameOver, true);
  assert.equal(res.nagoWinner, 'p1', 'Nagoriyuki KO win is not turned into a post-KO deck-out loss');
  assert.equal(res.tkCanCrit, true, 'Sagat Tiger Knee is previewable as Critical');
});

test('Schema validator catches em-dash boostText, invalid fuha keys, invalid boost.choice subfields, and missing hasChargeZone/hasFuha', () => {
  const baseCard = {
    key: 'test_card',
    name: 'Test Card',
    type: 'special',
    owner: 'test_char',
    range: [1, 2],
    pow: 3,
    spd: 4,
    arm: 0,
    grd: 0,
    text: 'Hit: Push 1.',
    boostText: 'Flavor \u2014 +1 POW.',
    boost: { force: 0, continuous: false, choice: { kind: 'self_move_up_to', max: 0 } },
    fuha: { badFuhaKey: 1 },
    hooks: { fromChargedCardStatMods: { pow: 1 } },
  };
  const res = validateCardCatalog({
    NORMALS: [],
    GG_NORMALS: [],
    CHARACTERS: {
      test_char: {
        key: 'wrong_key',
        name: 'Test',
        exceedCost: 3,
        unknownCharProp: true,
        specials: [baseCard],
      },
    },
  });
  assert.equal(res.ok, false);
  const joined = res.errors.join('\n');
  assert.ok(joined.includes('em-dash'), 'catches em-dash in boostText');
  assert.ok(joined.includes('disallowed fuha key'), 'catches invalid fuha key');
  assert.ok(joined.includes('self_move_up_to'), 'catches invalid self_move_up_to max');
  assert.ok(joined.includes('disallowed character key'), 'catches unknown character key');
  assert.ok(joined.includes('must equal "test_char"'), 'catches key mismatch');
  assert.ok(joined.includes('without charDef.hasFuha'), 'catches Fuha without hasFuha');
  assert.ok(joined.includes('without charDef.hasChargeZone'), 'catches Charge without hasChargeZone');
});

test('Every fighter defines a valid explicit persona with real signatureKeys and balanced roster archetype distribution', () => {
  const { evalExpr } = loadModularGame();
  const res = evalExpr(`(() => {
    const validStyles = ['rushdown', 'zoner', 'mixup', 'grappler', 'footsies', 'setup', 'counter'];
    const validSet = new Set(validStyles);
    const counts = Object.fromEntries(validStyles.map(s => [s, 0]));
    const customCounts = Object.fromEntries(validStyles.map(s => [s, 0]));
    let customTotal = 0;
    const issues = [];
    const keys = Object.keys(CHARACTERS);
    for (const k of keys) {
      const ch = CHARACTERS[k];
      const p = ch.persona;
      if (!p || typeof p !== 'object') {
        issues.push(k + ': missing explicit persona');
        continue;
      }
      if (!validSet.has(p.style)) {
        issues.push(k + ': invalid persona.style "' + p.style + '"');
      } else {
        counts[p.style]++;
        if (ch.isCustom === true) {
          customCounts[p.style]++;
          customTotal++;
        }
      }
      if (!Array.isArray(p.preferredRanges) || p.preferredRanges.length !== 2 || p.preferredRanges[0] < 1 || p.preferredRanges[1] > 8 || p.preferredRanges[0] > p.preferredRanges[1]) {
        issues.push(k + ': invalid preferredRanges ' + JSON.stringify(p.preferredRanges));
      }
      if (typeof p.aggression !== 'number' || p.aggression < 0 || p.aggression > 1) {
        issues.push(k + ': invalid aggression ' + p.aggression);
      }
      if (typeof p.defensiveHabit !== 'number' || p.defensiveHabit < 0 || p.defensiveHabit > 1) {
        issues.push(k + ': invalid defensiveHabit ' + p.defensiveHabit);
      }
      const specKeys = new Set((ch.specials || []).map(s => s.key));
      if (!Array.isArray(p.signatureKeys) || p.signatureKeys.length === 0) {
        issues.push(k + ': missing signatureKeys');
      } else {
        for (const sk of p.signatureKeys) {
          if (!specKeys.has(sk)) issues.push(k + ': unknown signatureKey "' + sk + '"');
        }
      }
    }
    const n = keys.length;
    const exp = n / validStyles.length;
    const chi2 = validStyles.reduce((acc, s) => acc + Math.pow(counts[s] - exp, 2) / exp, 0);
    return { n, counts, customTotal, customCounts, chi2, issues };
  })()`);

  assert.deepEqual(JSON.parse(JSON.stringify(res.issues)), []);
  assert.ok(res.chi2 < 12.59, `Roster archetype distribution must remain balanced (chi2=${res.chi2.toFixed(2)} >= 12.59; counts=${JSON.stringify(res.counts)})`);
  for (const [style, count] of Object.entries(res.counts as Record<string, number>)) {
    const share = count / res.n;
    assert.ok(share >= 0.09, `Archetype "${style}" is under-represented (${count}/${res.n} = ${(share * 100).toFixed(1)}% < 9%)`);
    assert.ok(share <= 0.26, `Archetype "${style}" is over-represented (${count}/${res.n} = ${(share * 100).toFixed(1)}% > 26%)`);
  }
  const aggroCount = (res.counts.rushdown || 0) + (res.counts.mixup || 0);
  const aggroShare = aggroCount / res.n;
  assert.ok(
    aggroShare <= 0.41,
    `Aggro cluster (rushdown + mixup) is over-represented (${aggroCount}/${res.n} = ${(aggroShare * 100).toFixed(1)}% > 41%)`,
  );
  if (res.customTotal > 0) {
    const customRushdown = res.customCounts.rushdown || 0;
    const customRushdownShare = customRushdown / res.customTotal;
    assert.ok(
      customRushdownShare <= 0.32,
      `Custom Fighter rushdown share is over-represented (${customRushdown}/${res.customTotal} = ${(customRushdownShare * 100).toFixed(1)}% > 32%)`,
    );
  }
});

