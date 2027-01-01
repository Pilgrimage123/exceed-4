import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
