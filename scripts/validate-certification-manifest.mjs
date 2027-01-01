#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export const DEFAULT_MANIFEST_PATH = path.join(ROOT, 'game', 'certification-manifest.json');
export const DEFAULT_CARD_DSL_PATH = path.join(ROOT, 'native', 'generated', 'card-dsl.json');
export const DEFAULT_PORTRAIT_MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
export const DEFAULT_EVENTS_JS_PATH = path.join(ROOT, 'game', 'events.js');
export const DEFAULT_CARDS_JS_PATH = path.join(ROOT, 'game', 'cards.js');

export const VALID_TIERS = ['unverified', 'playable', 'vetted', 'gold'];
export const VALID_BALANCE_STATUSES = ['unscreened', 'screened', 'balanced', 'watchlist', 'stale'];
export const CERTIFIED_TIERS = new Set(['playable', 'vetted', 'gold']);
export const ACTIVE_BALANCE_STATUSES = new Set(['screened', 'balanced', 'watchlist']);
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const SHA256_RE = /^[0-9a-f]{64}$/;

export function computeKitHash(characterDsl) {
  return crypto.createHash('sha256').update(JSON.stringify(characterDsl)).digest('hex');
}

export function loadIsCustomByFighter(
  eventsPath = DEFAULT_EVENTS_JS_PATH,
  cardsPath = DEFAULT_CARDS_JS_PATH,
) {
  const sandbox = {
    console,
    Math,
    Object,
    Array,
    Map,
    Set,
    Number,
    String,
    Boolean,
    RegExp,
    Date,
    Error,
    JSON,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const src = `${fs.readFileSync(eventsPath, 'utf8')}\n;\n${fs.readFileSync(cardsPath, 'utf8')}`;
  vm.runInContext(src, sandbox, { filename: 'game/cards.js' });
  const entries = vm.runInContext(
    'Object.entries(CHARACTERS).map(([k, v]) => [k, Boolean(v && v.isCustom)])',
    sandbox,
  );
  return Object.fromEntries(entries);
}

function validateBalanceRecord(key, status, balance, errors) {
  if (balance === null) {
    if (status === 'screened' || status === 'balanced' || status === 'watchlist') {
      errors.push(`[${key}] balanceStatus "${status}" requires a non-null balance object`);
    }
    return;
  }

  if (typeof balance !== 'object' || Array.isArray(balance)) {
    errors.push(`[${key}] balance must be an object or null`);
    return;
  }

  const requiredNumbers = ['sampleSize', 'rollouts', 'winRate', 'avgLifeDiff', 'illegalFallbacks', 'draws'];
  for (const field of requiredNumbers) {
    if (typeof balance[field] !== 'number' || Number.isNaN(balance[field])) {
      errors.push(`[${key}] balance.${field} must be a finite number`);
      return;
    }
  }

  if (status === 'screened') {
    if (balance.sampleSize < 24) {
      errors.push(`[${key}] screened requires sampleSize >= 24 (got ${balance.sampleSize})`);
    }
    if (balance.rollouts < 16) {
      errors.push(`[${key}] screened requires rollouts >= 16 (got ${balance.rollouts})`);
    }
    if (balance.winRate < 0.4 || balance.winRate > 0.6) {
      errors.push(`[${key}] screened requires 0.40 <= winRate <= 0.60 (got ${balance.winRate})`);
    }
    if (balance.illegalFallbacks !== 0) {
      errors.push(`[${key}] screened requires illegalFallbacks === 0 (got ${balance.illegalFallbacks})`);
    }
    if (balance.draws !== 0) {
      errors.push(`[${key}] screened requires draws === 0 (got ${balance.draws})`);
    }
  } else if (status === 'balanced') {
    if (balance.sampleSize < 72) {
      errors.push(`[${key}] balanced requires sampleSize >= 72 (got ${balance.sampleSize})`);
    }
    if (balance.rollouts < 64) {
      errors.push(`[${key}] balanced requires rollouts >= 64 (got ${balance.rollouts})`);
    }
    if (balance.winRate < 0.4 || balance.winRate > 0.6) {
      errors.push(`[${key}] balanced requires 0.40 <= winRate <= 0.60 (got ${balance.winRate})`);
    }
    if (balance.illegalFallbacks !== 0) {
      errors.push(`[${key}] balanced requires illegalFallbacks === 0 (got ${balance.illegalFallbacks})`);
    }
    if (balance.sampleSize <= 0 || balance.draws / balance.sampleSize > 0.05) {
      const rate = balance.sampleSize > 0 ? (balance.draws / balance.sampleSize).toFixed(4) : 'NaN';
      errors.push(`[${key}] balanced requires draw rate <= 0.05 (got ${rate})`);
    }
  }
}

export function validateCertificationManifest(options = {}) {
  const manifest =
    options.manifest ?? JSON.parse(fs.readFileSync(options.manifestPath ?? DEFAULT_MANIFEST_PATH, 'utf8'));
  const cardDsl =
    options.cardDsl ?? JSON.parse(fs.readFileSync(options.cardDslPath ?? DEFAULT_CARD_DSL_PATH, 'utf8'));
  const portraitManifest =
    options.portraitManifest ??
    JSON.parse(fs.readFileSync(options.portraitManifestPath ?? DEFAULT_PORTRAIT_MANIFEST_PATH, 'utf8'));
  const isCustomByFighter = options.isCustomByFighter ?? loadIsCustomByFighter();

  const errors = [];
  const tierCounts = Object.fromEntries(VALID_TIERS.map((t) => [t, 0]));
  const balanceCounts = Object.fromEntries(VALID_BALANCE_STATUSES.map((s) => [s, 0]));

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return {
      ok: false,
      errors: ['Manifest root must be a JSON object'],
      fighterCount: 0,
      tierCounts,
      balanceCounts,
    };
  }

  if (manifest.schemaVersion !== 1) {
    errors.push(`schemaVersion must be 1 (got ${JSON.stringify(manifest.schemaVersion)})`);
  }
  if (typeof manifest.currentCalibrationEpoch !== 'string' || !manifest.currentCalibrationEpoch.trim()) {
    errors.push('currentCalibrationEpoch must be a non-empty string');
  }
  if (
    !Array.isArray(manifest.tiers) ||
    manifest.tiers.length !== VALID_TIERS.length ||
    !VALID_TIERS.every((t, i) => manifest.tiers[i] === t)
  ) {
    errors.push(`tiers must equal ${JSON.stringify(VALID_TIERS)}`);
  }
  if (
    !Array.isArray(manifest.balanceStatuses) ||
    manifest.balanceStatuses.length !== VALID_BALANCE_STATUSES.length ||
    !VALID_BALANCE_STATUSES.every((s, i) => manifest.balanceStatuses[i] === s)
  ) {
    errors.push(`balanceStatuses must equal ${JSON.stringify(VALID_BALANCE_STATUSES)}`);
  }

  const dslCharacters = cardDsl?.characters ?? {};
  const dslKeys = Object.keys(dslCharacters);
  const portraitFighters = portraitManifest?.fighters ?? {};
  const manifestFighters = manifest.fighters;

  if (!manifestFighters || typeof manifestFighters !== 'object' || Array.isArray(manifestFighters)) {
    errors.push('fighters must be an object keyed by fighter key');
    return {
      ok: false,
      errors,
      fighterCount: 0,
      tierCounts,
      balanceCounts,
    };
  }

  const manifestKeys = Object.keys(manifestFighters);
  const dslKeySet = new Set(dslKeys);
  const manifestKeySet = new Set(manifestKeys);

  for (const key of dslKeys) {
    if (!manifestKeySet.has(key)) {
      errors.push(`[${key}] missing from certification manifest`);
    }
  }
  for (const key of manifestKeys) {
    if (!dslKeySet.has(key)) {
      errors.push(`[${key}] present in certification manifest but missing from card-dsl.json`);
    }
  }

  for (const key of manifestKeys) {
    const entry = manifestFighters[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`[${key}] entry must be an object`);
      continue;
    }

    const { readinessTier, balanceStatus, calibrationEpoch, kitHash, lastAuditedAt, deferredClauses, balance, evidence } =
      entry;

    if (!VALID_TIERS.includes(readinessTier)) {
      errors.push(`[${key}] invalid readinessTier: ${JSON.stringify(readinessTier)}`);
    } else {
      tierCounts[readinessTier] += 1;
    }

    if (!VALID_BALANCE_STATUSES.includes(balanceStatus)) {
      errors.push(`[${key}] invalid balanceStatus: ${JSON.stringify(balanceStatus)}`);
    } else {
      balanceCounts[balanceStatus] += 1;
    }

    if (!Array.isArray(deferredClauses) || !deferredClauses.every((c) => typeof c === 'string')) {
      errors.push(`[${key}] deferredClauses must be an array of strings`);
    }
    if (!Array.isArray(evidence) || !evidence.every((e) => typeof e === 'string')) {
      errors.push(`[${key}] evidence must be an array of strings`);
    }

    if (lastAuditedAt !== null && (typeof lastAuditedAt !== 'string' || !DATE_RE.test(lastAuditedAt))) {
      errors.push(`[${key}] lastAuditedAt must be YYYY-MM-DD or null (got ${JSON.stringify(lastAuditedAt)})`);
    }
    if (kitHash !== null && (typeof kitHash !== 'string' || !SHA256_RE.test(kitHash))) {
      errors.push(`[${key}] kitHash must be a 64-char hex SHA-256 or null`);
    }
    if (calibrationEpoch !== null && (typeof calibrationEpoch !== 'string' || !calibrationEpoch.trim())) {
      errors.push(`[${key}] calibrationEpoch must be a non-empty string or null`);
    }

    const isCertified = CERTIFIED_TIERS.has(readinessTier);
    if (isCertified) {
      if (!lastAuditedAt) {
        errors.push(`[${key}] ${readinessTier} requires non-null lastAuditedAt`);
      }
      if (!Array.isArray(evidence) || evidence.length === 0) {
        errors.push(`[${key}] ${readinessTier} requires non-empty evidence array`);
      }
      const portraitStatus = portraitFighters[key]?.status;
      if (portraitStatus !== 'approved') {
        errors.push(
          `[${key}] ${readinessTier} requires approved portrait in assets/portraits/manifest.json (got ${JSON.stringify(portraitStatus ?? null)})`,
        );
      }
    }

    if (readinessTier === 'gold' && Array.isArray(deferredClauses) && deferredClauses.length > 0) {
      errors.push(`[${key}] gold requires 0 deferredClauses (got ${deferredClauses.length})`);
    }

    const isCustom = Boolean(isCustomByFighter[key]);
    if (isCustom) {
      if (readinessTier === 'playable' && !['screened', 'balanced', 'stale'].includes(balanceStatus)) {
        errors.push(
          `[${key}] Custom Fighter at playable requires balanceStatus in screened|balanced|stale (got ${balanceStatus})`,
        );
      }
      if (
        (readinessTier === 'vetted' || readinessTier === 'gold') &&
        !['balanced', 'stale'].includes(balanceStatus)
      ) {
        errors.push(
          `[${key}] Custom Fighter at ${readinessTier} requires balanceStatus in balanced|stale (got ${balanceStatus})`,
        );
      }
    }

    if (VALID_BALANCE_STATUSES.includes(balanceStatus)) {
      validateBalanceRecord(key, balanceStatus, balance, errors);
    }

    if (ACTIVE_BALANCE_STATUSES.has(balanceStatus)) {
      if (calibrationEpoch !== manifest.currentCalibrationEpoch) {
        errors.push(
          `[${key}] balanceStatus "${balanceStatus}" calibrationEpoch "${calibrationEpoch}" does not match current "${manifest.currentCalibrationEpoch}" (re-run or mark stale)`,
        );
      }
      if (dslKeySet.has(key)) {
        const expectedHash = computeKitHash(dslCharacters[key]);
        if (kitHash !== expectedHash) {
          errors.push(
            `[${key}] balanceStatus "${balanceStatus}" kitHash drift detected (expected ${expectedHash.slice(0, 12)}…, got ${kitHash ? kitHash.slice(0, 12) + '…' : 'null'}) — re-run or mark stale`,
          );
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    fighterCount: manifestKeys.length,
    tierCounts,
    balanceCounts,
  };
}

function main() {
  const result = validateCertificationManifest();
  const tierSummary = VALID_TIERS.map((t) => `${t}=${result.tierCounts[t]}`).join(', ');
  const balanceSummary = VALID_BALANCE_STATUSES.map((s) => `${s}=${result.balanceCounts[s]}`).join(', ');
  console.log(`Certification manifest: ${result.fighterCount} fighters`);
  console.log(`  Readiness tiers:  ${tierSummary}`);
  console.log(`  Balance statuses: ${balanceSummary}`);
  if (!result.ok) {
    console.error(`Validation failed with ${result.errors.length} error(s):`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log('  Validation: OK (0 errors)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
