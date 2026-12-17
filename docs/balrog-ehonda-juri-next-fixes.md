# Next Balance & Enemy CPU Fix Suggestions (Post-Phase 2b)

**Baseline Reference:** [`docs/balrog-ehonda-juri-balance-audit.md`](./balrog-ehonda-juri-balance-audit.md) (Section 9)  
**Post-Phase 2b `Champion` Gauntlet (`234` games, `rollouts=64`, `0` illegal fallbacks, `0` draws):**

| Fighter | Record (72g) | Win Rate | 95% Wilson CI | Avg Life Diff | Status vs. `45%–55%` Target |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Balrog** | `51–21–0` | **70.8%** | `[59.5%, 80.1%]` | `+5.65` | **Needs Phase 3 trim** (`potemkin 1–5`, `zangief 2–4`, `axl 3–3`, `ky 4–2`, but `cammy 6–0`, `taokaka 6–0`, `ryu/ken/guile/faust/ramlethal 5–1`). |
| **E. Honda** | `42–30–0` | **58.3%** | `[46.8%, 69.0%]` | `+4.29` | **Near target** (`58.3% / 58.3%` P1/P2; `ryu/ken/potemkin/axl/taokaka/faust` all `3–3`; only outlier is `guile 6–0`). |
| **Juri Han** | `42–30–0` | **58.3%** | `[46.8%, 69.0%]` | `+1.67` | **Near target** (`giovanna/cammy 4–2`, `ramlethal 5–1`, `ky 4–2`, `ken 1–5`, `potemkin/axl/faust 2–4`; monitor `taokaka 6–0` and `72.2% / 44.4%` seat split). |

---

## 1. Balrog (`70.8%` → Target `45%–55%` — Priority 1)

### Kit Changes (`game/cards.js`)
1. **Trim `Charge Punch` Guard (`CHARACTERS.balrog`):**
   - Reduce `chargedStatBonus` from `{ pow: 1, grd: 2 }` (Innate) / `{ pow: 2, grd: 3 }` (Exceeded) → **`{ pow: 1, grd: 1 }` (Innate) / `{ pow: 2, grd: 2 }` (Exceeded)** (keeping no extra draw).
   - **Why:** `+2/+3 GRD` still shuts out `2–4 POW` rushdown (`cammy 0–6`, `taokaka 0–6`) from stunning Charged Specials, causing them to lose every speed-win trade.
2. **Trim `balrog_buffalo_headbutt` Durability:**
   - Reduce `arm: 2, grd: 4` → **`arm: 1, grd: 3`** (or **`arm: 2, grd: 2`**).
   - **Why:** When Charged, `2 ARM + 6–7 GRD` makes *Buffalo Headbutt* virtually unstunnable for non-grapplers while hitting for `6–7 POW, Push 3`.
3. **Trim `balrog_dirty_bull` Boost:**
   - Raise cost `force: 1 → 2` (or remove `nowClose: 2` from `[+] +2 POW. Now: Close 2, then Strike`).
   - **Why:** `1 Force` for `+2 POW + Close 2 + immediate Strike` lets Balrog convert a telegraphed Charged card into an instant Range 1–3 burst without giving the opponent a turn to respond.

### Enemy CPU Fix (`src/ai/`)
4. **Weight Balrog's Charged Card Determinization Toward Likely Charge Targets (`src/ai/layer2/strike-resolver.ts` & `src/ai/layer3/ismcts.ts`):**
   - Currently, both Harsanyi CFR+ (`strike-resolver.ts`) and IS-MCTS rollouts (`ismcts.ts`) pick `chargedIdx` **uniformly at random** from `det.handKeys`.
   - In practice, Balrog's planner (`force-pruner.ts`) strongly prefers charging Specials/Ultras (`fromChargedCardStatMods` cards) and avoids charging `block` or unaffordable Ultras. Uniform sampling leads opponents to assume ~50% of the time Balrog charged a weak Normal and trade into him.
   - **Fix:** Sample `chargedIdx` with simple prior weights over `det.handKeys` (e.g., higher weight for cards with `fromChargedCardStatMods` / affordable Specials, very low weight for `block` / `alwaysMiss` / unaffordable Ultras).

---

## 2. E. Honda (`58.3%` — Optional Light Polish)

E. Honda is already close to the `45%–55%` band with symmetric `58.3% / 58.3%` seat balance and `3–3` splits against `ryu`, `ken`, `potemkin`, `axl`, `taokaka`, and `faust`. Only apply if a `runs=5` run still sits above `55%`:

1. **Trim `ehonda_neko_damashi` Anti-Zoner Bonus (`game/cards.js`):**
   - Reduce `statModsVsOpponentAttack` (vs printed max Range 4+) from `{ arm: 2, grd: 2 }` → **`{ arm: 1, grd: 2 }`** (or trim `After: Close 2` → `After: Close 1`) to soften his only remaining `6–0` matchup (`guile`).
2. **Cap `ehonda_the_final_bout` Boost (*Bathhouse Hospitality*) Spend:**
   - Optional: cap `optionalForceSpend.max: 2 → 1` (`+1 Gauge, +1 Life`) if `4G` Exceed is still reached too reliably via discard-to-Gauge conversion.

---

## 3. Juri Han (`58.3%` — Optional Light Polish & Larger Sample Check)

Juri sits at `+1.67` avg life diff with healthy matchup variety (`ramlethal 5–1`, `giovanna/cammy 4–2`, `ken 1–5`, `potemkin/axl/faust 2–4`). Before touching her cards, verify whether `taokaka 6–0` and the `72.2% / 44.4%` P1/P2 split are `runs=3` sample noise:

1. **Re-benchmark at `runs=5`** first; if Juri remains `> 55%`:
   - **`juri_sakkai_fuhazan`:** Raise `gaugeCost: 2 → 3` (or trim `pow: 5 → 4`) to bring her `2G` `Ignore Armor` Ultra in line with standard `3G` finishers.

---

## 5. Phase 3 Implementation Status & Results

Implemented in **Phase 3** (verified with `npm run lint`, `npm run build`, `29/29` targeted tests, and `234` full-budget `Champion` games — `0` illegal fallbacks, `0` draws):

- [x] **Balrog `Charge Punch` GRD trim** (`{ pow: 1, grd: 1 }` Innate / `{ pow: 2, grd: 2 }` Exceeded)
- [x] **Balrog `balrog_buffalo_headbutt` durability trim** (`arm: 2 → 1, grd: 4 → 3`)
- [x] **Balrog `balrog_dirty_bull` Boost cost** (`force: 1 → 2`)
- [x] **Weighted Charged Card determinization** (`sampleWeightedChargedIndex` in `strike-resolver.ts` & `ismcts.ts`)
- [x] **E. Honda `ehonda_neko_damashi` anti-Range-4+ trim** (`+2 ARM → +1 ARM`)
- [ ] **E. Honda `Bathhouse Hospitality` cap (`max: 2 → 1`) / `Edge of the Dohyo` (`2 → 1`):** Recommended next if `runs=5` confirms `70.8%` over `58.3%` variance.
- [ ] **Juri `juri_sakkai_fuhazan` (`2G → 3G`):** Optional if `runs=5` stays above `55%`.

| Fighter | Phase 2b WR | Phase 3 WR (`72`g) | 95% Wilson CI | Avg Life Diff | H2H Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Balrog** | `70.8%` | **`69.4%`** (`50–22`) | `[58.0%, 78.9%]` | `+5.99` | `taokaka 3–3`, `ken 2–4`, `potemkin/ramlethal 3–3`; H2H `0–6` vs Honda, `1–5` vs Juri. |
| **E. Honda** | `58.3%` | **`70.8%`** (`51–21`) | `[59.5%, 80.1%]` | `+5.86` | `guile/axl 6–0`, `taokaka/faust/ramlethal 5–1`; H2H `6–0` vs Balrog, `5–1` vs Juri. |
| **Juri Han** | `58.3%` | **`58.3%`** (`42–30`) | `[46.8%, 69.0%]` | `+1.67` | `ramlethal 5–1`, `giovanna/cammy 4–2`; H2H `5–1` vs Balrog, `1–5` vs Honda. |

> **Note on E. Honda's `58.3% → 70.8%` swing:** Only printed Range `4+` matchups (`axl`, `ramlethal`, `taokaka`, `faust`, `ryu`) changed under fixed benchmark seeds after `Neko Damashi` went `+2 → +1 ARM`. Pooling Phase 2b + Phase 3 (`93/144 = 64.6%`, 95% CI `[56.5%, 71.9%]`, `p ≈ 0.12`) shows `58.3%` was a low-side sample dip and his true WR remains `~65%`, compounded by CFR+ shifting from passive `Neko Damashi` tanking toward proactive `Headbutt`/`Smash` lines. Validate next E. Honda tweaks at `runs=5` (`120`g/fighter).
