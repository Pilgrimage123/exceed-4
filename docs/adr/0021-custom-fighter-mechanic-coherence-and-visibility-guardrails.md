# Custom Fighter Mechanic Coherence and Visibility Guardrails

## Status
accepted (2026-12-27)

Companion to `ADR-0020`, establishing seven mechanic-coherence, readability, and cross-season guardrails derived from the full 53-fighter **Custom Fighter** (`isCustom: true`) audit:

1. **No Dead Turn-Window Buffs:** Combat buffs triggered by turn-ending actions (`Move`, `Exceed`, `Prepare`, `Change Cards`) must either grant an immediate Strike or extra action (appropriately costed) or be backed by a visible card or **Board Token** if persisting across turns. Avoid invisible "until your next Strike" memory unless strongly justified by character theme.
2. **No Strictly-Free Universal-`Move` Replacements:** Movement Character Actions must cost **Force**, carry a meaningful positional or timing restriction, or be limited rather than strictly outclassing universal `Move` at `0` **Force**, and must cohere with the fighter's core loop.
3. **No Retroactive Speed Modifiers:** Effects evaluated after Speed comparison (such as bonuses triggered when an opponent moves earlier in a Strike) must never modify `SPD`.
4. **Season-Agnostic Property Checks Only:** Never match opponents' cards by hardcoded **Card Key** (e.g. `'assault'`, `'dive'`). Always evaluate structural properties (`type`, `minRange`/`maxRange`, `speed`, `movedThisStrike`).
5. **No Single-Normal Hate Clauses:** Replace micro-scoped anti-Grasp or single-card hate passives with readable mechanics that apply meaningfully across the roster.
6. **No Invisible State (UI Visibility Contract):** Every persistent fighter counter, status, or **Board Token** must be rendered in the HUD or Arena UI. Prune low-payoff bespoke trackers while keeping loreful, visibly rendered **Board Tokens** (such as Whirlwind, Poison Clouds, Mines, and Mooks).
7. **Ultra `Ignore Guard` / Guard Budget & Life Loss Discipline:** `Ignore Guard` on **Ultras** must be rare and archetype-justified (not a default 1-per-fighter template), Ultra Guard aligned toward official `0–2` norms (reserving higher Guard for dedicated slow juggernauts), and non-attack **Life Loss** reserved for rare, telegraphed signature mechanics with clear counterplay.

## Deferred Inquiry
- **Phase & Range Purity (`roo`, `poison`):** Roo's pre-reveal set-time movement + `rangeExclude: [2]` gap-range Special and Poison's set-time Range shift (which exposes pure-trap shrink options `Min +1` / `Max -1`) are noted for a separate follow-up inquiry and are not enforced by this ADR yet.

## Consequences
- Fixes **P0** dead/impossible mechanics on `cody`, `mrx`, and `adam`, **P1** micro-scoped/free-move/visibility/balance issues on `jet`, `blaze`, `skate`, `guy`, `maxthunder`, `rolento`, and `ash`, and **P2** text-vs-code mismatches on `axbattler`, `kitana`, `electra`, and `mai`.
- Schedules **P3** as a follow-up wave covering template `Ignore Guard` / Guard normalization across the 21 Final Fight + Streets of Rage fighters and non-attack **Life Loss** pruning across the 9 custom fighters that rely on it, followed by **Balance Gauntlet** re-verification.
- All updated English card/ability text and HUD i18n keys require matching Czech (`cs`) **Locale Overlay** entries (enforced by `tests/i18n.test.ts` per `ADR-0016` and `ADR-0018`).
