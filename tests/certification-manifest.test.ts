import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  DEFAULT_CARD_DSL_PATH,
  DEFAULT_MANIFEST_PATH,
  DEFAULT_PORTRAIT_MANIFEST_PATH,
  computeKitHash,
  loadIsCustomByFighter,
  validateCertificationManifest,
} from '../scripts/validate-certification-manifest.mjs';

function loadFixtures() {
  return {
    manifest: JSON.parse(fs.readFileSync(DEFAULT_MANIFEST_PATH, 'utf8')),
    cardDsl: JSON.parse(fs.readFileSync(DEFAULT_CARD_DSL_PATH, 'utf8')),
    portraitManifest: JSON.parse(fs.readFileSync(DEFAULT_PORTRAIT_MANIFEST_PATH, 'utf8')),
    isCustomByFighter: loadIsCustomByFighter(),
  };
}

test('checked-in certification manifest passes all invariants across 94 fighters', () => {
  const result = validateCertificationManifest();
  assert.equal(result.ok, true, `Expected 0 errors, got:\n${result.errors.join('\n')}`);
  assert.equal(result.errors.length, 0);
  assert.equal(result.fighterCount, 94);
  assert.equal(result.tierCounts.vetted, 14);
  assert.equal(result.tierCounts.playable, 4);
  assert.equal(result.tierCounts.unverified, 76);
  assert.equal(result.tierCounts.gold, 0);
  assert.equal(result.balanceCounts.balanced, 3);
  assert.equal(result.balanceCounts.screened, 4);
  assert.equal(result.balanceCounts.watchlist, 3);
  assert.equal(result.balanceCounts.stale, 8);
  assert.equal(result.balanceCounts.unscreened, 76);
});

test('validator rejects Custom Fighter at playable with unscreened balanceStatus', () => {
  const fx = loadFixtures();
  fx.manifest.fighters.axbattler.balanceStatus = 'unscreened';
  fx.manifest.fighters.axbattler.balance = null;
  const result = validateCertificationManifest(fx);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e: string) => e.includes('[axbattler]') && e.includes('Custom Fighter at playable')),
    `Unexpected errors: ${result.errors.join('; ')}`,
  );
});

test('validator rejects Custom Fighter at vetted with screened balanceStatus', () => {
  const fx = loadFixtures();
  fx.manifest.fighters.axbattler.readinessTier = 'vetted';
  const result = validateCertificationManifest(fx);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e: string) => e.includes('[axbattler]') && e.includes('Custom Fighter at vetted')),
    `Unexpected errors: ${result.errors.join('; ')}`,
  );
});

test('validator allows Official Fighter at vetted with watchlist balanceStatus', () => {
  const fx = loadFixtures();
  const res = validateCertificationManifest(fx);
  assert.equal(res.ok, true);
  assert.equal(fx.isCustomByFighter.may, false);
  assert.equal(fx.manifest.fighters.may.readinessTier, 'vetted');
  assert.equal(fx.manifest.fighters.may.balanceStatus, 'watchlist');
});

test('validator rejects gold tier with non-empty deferredClauses', () => {
  const fx = loadFixtures();
  fx.manifest.fighters.baiken.readinessTier = 'gold';
  fx.manifest.fighters.baiken.deferredClauses = ['deferred: example clause'];
  const result = validateCertificationManifest(fx);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e: string) => e.includes('[baiken]') && e.includes('gold requires 0 deferredClauses')),
    `Unexpected errors: ${result.errors.join('; ')}`,
  );
});

test('validator rejects playable+ fighter without approved portrait', () => {
  const fx = loadFixtures();
  fx.portraitManifest.fighters.ragna.status = 'draft';
  const result = validateCertificationManifest(fx);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e: string) => e.includes('[ragna]') && e.includes('approved portrait')),
    `Unexpected errors: ${result.errors.join('; ')}`,
  );
});

test('validator rejects active balanced fighter with drifted kitHash until marked stale', () => {
  const fx = loadFixtures();
  const fakeHash = '0'.repeat(64);
  assert.notEqual(fakeHash, computeKitHash(fx.cardDsl.characters.guile));
  fx.manifest.fighters.guile.kitHash = fakeHash;

  const drifted = validateCertificationManifest(fx);
  assert.equal(drifted.ok, false);
  assert.ok(
    drifted.errors.some((e: string) => e.includes('[guile]') && e.includes('kitHash drift')),
    `Unexpected errors: ${drifted.errors.join('; ')}`,
  );

  fx.manifest.fighters.guile.balanceStatus = 'stale';
  const markedStale = validateCertificationManifest(fx);
  assert.equal(markedStale.ok, true, `Expected stale entry to pass, got: ${markedStale.errors.join('; ')}`);
});

test('built exceed_poc.html embeds CERTIFICATION_MANIFEST and Readiness UI controls', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const htmlPath = path.join(root, 'exceed_poc.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(/const CERTIFICATION_MANIFEST = (\{.*?\});/s);
  assert.ok(match, 'exceed_poc.html must embed const CERTIFICATION_MANIFEST = {...};');
  const embedded = JSON.parse(match[1]);
  assert.equal(Object.keys(embedded.fighters).length, 94);
  assert.equal(embedded.currentCalibrationEpoch, 'gauntlet14-v1');
  assert.ok(html.includes('data-roster-tier="playable"'), 'Missing Playable+ filter button');
  assert.ok(html.includes('data-roster-tier="vetted"'), 'Missing Vetted+ filter button');
  assert.ok(html.includes('data-roster-tier="gold"'), 'Missing Gold filter button');
  assert.ok(html.includes('fighter-card-cert-badge'), 'Missing fighter-card-cert-badge style/markup');
  assert.ok(html.includes('fp-cert-strip'), 'Missing fp-cert-strip dossier section');
});

test('Czech UI locale defines all Readiness certification keys', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const ctx: Record<string, any> = {
    console,
    Math,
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
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { language: 'en' },
    window: { location: { search: '' } },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'game/i18n.js'), 'utf8'), ctx, { filename: 'game/i18n.js' });
  vm.runInContext(fs.readFileSync(path.join(root, 'game/locales/cs-ui.js'), 'utf8'), ctx, { filename: 'game/locales/cs-ui.js' });
  const ui = vm.runInContext('I18n.getLocaleData("cs").ui', ctx) as Record<string, string>;
  const requiredKeys = [
    'roster.readiness',
    'roster.readiness_aria',
    'roster.tier_all',
    'roster.tier_playable_plus',
    'roster.tier_vetted_plus',
    'roster.tier_gold',
    'roster.empty_filter',
    'roster.reset_filter',
    'cert.tier.unverified',
    'cert.tier.playable',
    'cert.tier.vetted',
    'cert.tier.gold',
    'cert.tier_title.playable',
    'cert.tier_title.vetted',
    'cert.tier_title.gold',
    'cert.balance.unscreened',
    'cert.balance.screened',
    'cert.balance.balanced',
    'cert.balance.watchlist',
    'cert.balance.stale',
    'fp.cert_title',
    'fp.cert_readiness',
    'fp.cert_balance',
    'fp.cert_epoch',
    'fp.cert_audited',
    'fp.cert_deferred_n',
  ];
  const missing = requiredKeys.filter((k) => typeof ui[k] !== 'string' || !ui[k].trim());
  assert.deepEqual(missing, [], `Missing Czech UI keys: ${missing.join(', ')}`);
});
