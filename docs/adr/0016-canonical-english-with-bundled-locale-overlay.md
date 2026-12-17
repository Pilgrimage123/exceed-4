# Canonical English Card Data with Bundled Locale Overlay

## Status
accepted

`Exceed-Revival` ships as a zero-runtime-dependency single-bundle HTML application (`scripts/build-game.mjs` producing `exceed_poc.html` and offline `--standalone` builds), while `scripts/export-card-dsl.mjs`, the **Rules Oracle**, and 22 test suites parse and assert against canonical English text in `game/cards.js`. We keep `game/cards.js` and the **Rules Oracle** canonically English, and implement Czech (`cs`) localization as a zero-dependency **Locale Overlay** (`game/i18n.js` + modular `game/locales/cs-*.js` dictionaries keyed by **Card Key**, fighter ID, and message key) bundled directly into `exceed_poc.html`.

## Considered Options

- **Inline bilingual fields (`name_cs`, `text_cs`) inside `game/cards.js`**: Keeps translations next to card definitions, but bloats the 7,000+ line rules file, mixes translation churn with rules edits, and risks breaking card schema and DSL tooling.
- **Runtime HTTP fetch of external JSON locale files**: Decouples translations from JS bundles, but breaks `--standalone` offline builds and introduces async loading flicker on startup or language switch.
- **Canonical English data + bundled Locale Overlay (chosen)**: Preserves offline/standalone single-file parity, keeps `export-card-dsl.mjs` and the **Rules Oracle** untouched, and isolates all localized copy into dedicated overlay modules.

## Consequences

- `game/cards.js` remains the single canonical English rules/data source; `scripts/build-game.mjs` includes `game/i18n.js` and `game/locales/*.js` in the bundle.
- Adding a new fighter, card, UI mode, or How-to-Play entry requires updating the Czech **Locale Overlay**, enforced by an automated completeness and placeholder-parity gate (`tests/i18n.test.ts`) in `npm test`.
