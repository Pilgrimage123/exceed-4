import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBalanceArchetypeDiagnostics,
  computeGauntletArchetypeGate,
  loadFighterMetadata,
} from '../scripts/benchmark-ai.mjs';

interface FighterMetaEntry {
  archetype: string;
  season: string;
  isCustom: boolean;
}

interface ArchetypeDiagnostics {
  byArchetype: Record<string, { winRate: number }>;
  polarizationSpread: number;
  diagnosticWarnings: string[];
}

test('computeBalanceArchetypeDiagnostics reports clean balanced splits with zero warnings', () => {
  const meta = {
    akuma: { archetype: 'rushdown', season: 'SF', isCustom: false },
    may: { archetype: 'rushdown', season: 'GGST', isCustom: false },
    axl: { archetype: 'zoner', season: 'GGST', isCustom: false },
    guile: { archetype: 'zoner', season: 'SF', isCustom: false },
  };
  const byOpponent = {
    akuma: { wins: 5, losses: 5, draws: 0, total: 10 },
    may: { wins: 6, losses: 4, draws: 0, total: 10 },
    axl: { wins: 4, losses: 6, draws: 0, total: 10 },
    guile: { wins: 5, losses: 5, draws: 0, total: 10 },
  };

  const diag = computeBalanceArchetypeDiagnostics(byOpponent, meta) as ArchetypeDiagnostics;
  assert.equal(diag.byArchetype.rushdown.winRate, 0.55);
  assert.equal(diag.byArchetype.zoner.winRate, 0.45);
  assert.ok(Math.abs(diag.polarizationSpread - 0.1) < 1e-9);
  assert.deepEqual(diag.diagnosticWarnings, []);
});

test('computeBalanceArchetypeDiagnostics flags <20%, >80%, and single-opponent sweeps', () => {
  const meta = {
    akuma: { archetype: 'rushdown', season: 'SF', isCustom: false },
    may: { archetype: 'rushdown', season: 'GGST', isCustom: false },
    axl: { archetype: 'zoner', season: 'GGST', isCustom: false },
    guile: { archetype: 'zoner', season: 'SF', isCustom: false },
    tager: { archetype: 'grappler', season: 'BB', isCustom: false },
    zangief: { archetype: 'grappler', season: 'SF', isCustom: false },
  };
  const byOpponent = {
    akuma: { wins: 9, losses: 1, draws: 0, total: 10 },
    may: { wins: 8, losses: 2, draws: 0, total: 10 },
    axl: { wins: 0, losses: 10, draws: 0, total: 10 },
    guile: { wins: 3, losses: 7, draws: 0, total: 10 },
    tager: { wins: 5, losses: 5, draws: 0, total: 10 },
    zangief: { wins: 5, losses: 5, draws: 0, total: 10 },
  };

  const diag = computeBalanceArchetypeDiagnostics(byOpponent, meta) as ArchetypeDiagnostics;
  assert.equal(diag.byArchetype.rushdown.winRate, 0.85);
  assert.equal(diag.byArchetype.zoner.winRate, 0.15);
  assert.equal(diag.byArchetype.grappler.winRate, 0.5);
  assert.ok(Math.abs(diag.polarizationSpread - 0.7) < 1e-9);
  assert.ok(diag.diagnosticWarnings.some((w) => w.startsWith('sweep:axl (0-10)')));
  assert.ok(diag.diagnosticWarnings.some((w) => w.startsWith('archetype:rushdown (85.0%')));
  assert.ok(diag.diagnosticWarnings.some((w) => w.startsWith('archetype:zoner (15.0%')));
});

test('computeGauntletArchetypeGate catches out-of-band archetype means and same-season pairs', () => {
  const meta = {
    akuma: { archetype: 'rushdown', season: 'SF', isCustom: false },
    ken: { archetype: 'rushdown', season: 'SF', isCustom: false },
    axl: { archetype: 'zoner', season: 'GGST', isCustom: false },
    guile: { archetype: 'zoner', season: 'SF', isCustom: false },
  };
  const summaries = {
    akuma: { wins: 50, losses: 50, draws: 0, totalGames: 100, winRate: 0.5 },
    ken: { wins: 52, losses: 48, draws: 0, totalGames: 100, winRate: 0.52 },
    axl: { wins: 58, losses: 42, draws: 0, totalGames: 100, winRate: 0.58 },
    guile: { wins: 56, losses: 44, draws: 0, totalGames: 100, winRate: 0.56 },
  };

  const gate = computeGauntletArchetypeGate(['akuma', 'ken', 'axl', 'guile'], summaries, meta);
  assert.deepEqual(gate.sameSeasonArchetypes, ['rushdown']);
  assert.deepEqual(gate.archetypeMeanOutOfBand, ['zoner']);

  const metaFixed = {
    ...meta,
    may: { archetype: 'rushdown', season: 'GGST', isCustom: false },
  };
  const summariesFixed = {
    akuma: summaries.akuma,
    may: { wins: 48, losses: 52, draws: 0, totalGames: 100, winRate: 0.48 },
    axl: { wins: 54, losses: 46, draws: 0, totalGames: 100, winRate: 0.54 },
    guile: { wins: 52, losses: 48, draws: 0, totalGames: 100, winRate: 0.52 },
  };
  const gateFixed = computeGauntletArchetypeGate(['akuma', 'may', 'axl', 'guile'], summariesFixed, metaFixed);
  assert.deepEqual(gateFixed.sameSeasonArchetypes, []);
  assert.deepEqual(gateFixed.archetypeMeanOutOfBand, []);
});

test('queued 14-fighter v1 roster satisfies ADR-0022 composition invariants', () => {
  const v1Roster = [
    'faust', 'ragna', 'ramlethal', 'akuma', 'may', 'tager', 'zangief',
    'axl', 'guile', 'bang', 'millia', 'hakumen', 'baiken', 'platinum',
  ];
  const meta = loadFighterMetadata(v1Roster) as Record<string, FighterMetaEntry>;

  const byArch = new Map<string, string[]>();
  const bySeason = new Map<string, number>();
  for (const f of v1Roster) {
    const info = meta[f];
    assert.ok(info, `Missing metadata for ${f}`);
    assert.equal(info.isCustom, false, `${f} must be an official fighter`);
    assert.notEqual(info.archetype, 'unknown', `${f} missing persona.style`);
    assert.ok(['SF', 'BB', 'GGST'].includes(info.season), `${f} unexpected season ${info.season}`);
    byArch.set(info.archetype, [...(byArch.get(info.archetype) || []), f]);
    bySeason.set(info.season, (bySeason.get(info.season) || 0) + 1);
  }

  assert.equal(v1Roster.length, 14);
  assert.equal(byArch.size, 7);
  for (const [arch, members] of byArch.entries()) {
    assert.equal(members.length, 2, `Archetype ${arch} should have 2 reps, got ${members.length}`);
    const distinctSeasons = new Set(members.map((m) => meta[m].season));
    assert.equal(distinctSeasons.size, 2, `Archetype ${arch} (${members.join(', ')}) must span 2 distinct seasons`);
  }
  for (const season of ['SF', 'BB', 'GGST']) {
    assert.ok((bySeason.get(season) || 0) >= 3, `Season ${season} should have >= 3 reps, got ${bySeason.get(season) || 0}`);
  }
});
