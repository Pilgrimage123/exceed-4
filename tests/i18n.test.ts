import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { validateCardCatalog } from '../scripts/validate-card-schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadI18nAndCards() {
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
  for (const rel of [
    'game/events.js',
    'game/cards.js',
    'game/i18n.js',
    'game/locales/cs-ui.js',
    'game/locales/cs-cards-normals.js',
    'game/locales/cs-cards-sf.js',
    'game/locales/cs-cards-gg.js',
    'game/locales/cs-cards-bb.js',
    'game/locales/cs-cards-mk.js',
    'game/locales/cs-cards-ga.js',
    'game/locales/cs-cards-ff.js',
    'game/locales/cs-cards-sor.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return {
    characters: vm.runInContext('CHARACTERS', ctx) as Record<string, any>,
    normals: vm.runInContext('NORMALS', ctx) as any[],
    ggNormals: vm.runInContext('GG_NORMALS', ctx) as any[],
    cs: vm.runInContext('I18n.getLocaleData("cs")', ctx) as {
      characters: Record<string, any>;
      cards: Record<string, any>;
    },
  };
}

test('Czech locale overlay covers every fighter, card, and required text field (blocking gate)', () => {
  const { characters, normals, ggNormals, cs } = loadI18nAndCards();
  const missingChars: string[] = [];
  const missingCharFields: string[] = [];
  const missingCards: string[] = [];
  const missingCardFields: string[] = [];

  for (const [key, ch] of Object.entries(characters)) {
    const tr = cs.characters[key];
    if (!tr) {
      missingChars.push(key);
      continue;
    }
    for (const field of ['blurb', 'innateText', 'exceedText']) {
      if (ch[field] && (typeof tr[field] !== 'string' || !tr[field].trim())) {
        missingCharFields.push(`${key}.${field}`);
      }
    }
  }

  const allCards = [
    ...normals.map((c) => ({ owner: 'shared', card: c })),
    ...ggNormals.map((c) => ({ owner: 'shared', card: c })),
  ];
  for (const [key, ch] of Object.entries(characters)) {
    for (const sp of ch.specials ?? []) {
      allCards.push({ owner: key, card: sp });
    }
  }

  for (const { owner, card } of allCards) {
    const tr = cs.cards[card.key];
    if (!tr) {
      missingCards.push(`${owner}:${card.key}`);
      continue;
    }
    for (const field of ['text', 'boostText', 'criticalText']) {
      if (card[field] && (typeof tr[field] !== 'string' || !tr[field].trim())) {
        missingCardFields.push(`${owner}:${card.key}.${field}`);
      }
    }
  }

  assert.deepEqual(missingChars, [], `Missing Czech character entries: ${missingChars.join(', ')}`);
  assert.deepEqual(missingCharFields, [], `Missing Czech character fields: ${missingCharFields.join(', ')}`);
  assert.deepEqual(missingCards, [], `Missing Czech card entries: ${missingCards.join(', ')}`);
  assert.deepEqual(missingCardFields, [], `Missing Czech card fields: ${missingCardFields.join(', ')}`);
});

test('validateCardCatalog enforces 30-card cap and 2x8/3/1 Normal splits for new custom fighters', () => {
  const { normals, ggNormals } = loadI18nAndCards();
  const baseSpecials = Array.from({ length: 7 }, (_, i) => ({
    key: `sp_${i}`,
    name: `Sp ${i}`,
    type: i < 5 ? 'special' : 'ultra',
    owner: 'probe',
    range: [1, 2],
    pow: 4,
    spd: 4,
    arm: 0,
    grd: 0,
    text: 'Test.',
    boostText: '[+] +1 POW.',
    hooks: {},
    boost: { force: 0, continuous: true, statMods: { pow: 1 } },
  }));

  // Valid 30-card 3/1 custom fighter passes
  const validNormals = normals.map((n, i) => ({
    ...n,
    copies: i === 0 ? 3 : i === 1 ? 1 : 2,
  }));
  const validRes = validateCardCatalog({
    NORMALS: normals,
    GG_NORMALS: ggNormals,
    CHARACTERS: {
      probe: { key: 'probe', name: 'Probe', isCustom: true, normals: validNormals, specials: baseSpecials },
    },
  });
  assert.equal(validRes.ok, true, `Expected valid 30-card 3/1 custom fighter to pass: ${validRes.errors.join('; ')}`);

  // Invalid 0-copy / 4x Normal split fails
  const badNormals = normals.map((n, i) => ({
    ...n,
    copies: i === 0 ? 4 : i === 1 ? 0 : 2,
  }));
  const badSplitRes = validateCardCatalog({
    NORMALS: normals,
    GG_NORMALS: ggNormals,
    CHARACTERS: {
      probe: { key: 'probe', name: 'Probe', isCustom: true, normals: badNormals, specials: baseSpecials },
    },
  });
  assert.equal(badSplitRes.ok, false);
  assert.ok(badSplitRes.errors.some((e) => e.includes('no 0-copy cuts or 4x copies')));

  // Invalid >30-card main deck fails
  const extraSpecials = [...baseSpecials, { ...baseSpecials[0], key: 'sp_extra', name: 'Extra' }];
  const badSizeRes = validateCardCatalog({
    NORMALS: normals,
    GG_NORMALS: ggNormals,
    CHARACTERS: {
      probe: { key: 'probe', name: 'Probe', isCustom: true, normals: validNormals, specials: extraSpecials },
    },
  });
  assert.equal(badSizeRes.ok, false);
  assert.ok(badSizeRes.errors.some((e) => e.includes('must total 30 cards')));
});
