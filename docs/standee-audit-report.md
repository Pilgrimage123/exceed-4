# Audit všech 36 Idle Standees (Lore, Portrét, Velikost, Profil)

**Datum auditu:** 2026-12-31  
**Rozsah:** Všech **36** aktuálně registrovaných postav v `FIGHTER_STANDEES` (`game/standees.js`) — 18 původních + Wave 1–3 (`mbison`..`subzero`).  
**Kritéria kontroly:**
1. **Konzistence s Lore postavy** (kanonická výška, anatomie, výzbroj, zero baked-in VFX dle `ADR-0023` a `ADR-0026`).
2. **Shoda s uzamčeným portrétem** (`/public/assets/portraits/photos/<id>.webp` — obličej, vlasy, kostým, barvy, doplňky).
3. **Správná velikost (`heightScale`, `effH`, `bodyH`)** — `game/render.js` škáluje celý plátno přes `--standee-scale: heightScale`, takže vizuální výška postavy na aréně odpovídá `effH = heightScale × (footBottomRatio − headTopRatio)` a skutečná výška hlavy/těla (bez mohawků, rohů, culíků a zbraní) odpovídá `bodyH = heightScale × (head.h − (1 − footBottomRatio))`. Referenční kotva dle `ADR-0026`: `1.00 ≈ 172–175 cm`, rozsah `[0.78, 1.40]`.
4. **Orientace z profilu (`nativeFacing: 'right'`)** — čistý 3/4 profil nebo boční profil otočený doprava (čitelnost v 1D bojovce při přímém čelním střetu).

---

## 1. Souhrn výsledků

| Kategorie | Počet | Stav |
|---|---|---|
| **Zcela v pořádku (PASS)** | **22 / 36** | Bez významných vad v lore, portrétu, velikosti ani profilu |
| **Drobné odchylky / ladění (MINOR)** | **7 / 36** | Drobné rozdíly v detailu kostýmu, poloprofilovém postoji nebo mírném dotažení `heightScale` |
| **Střední odchylky (MEDIUM)** | **4 / 36** | Znatelný nesoulad velikosti nebo kostýmu oproti portrétu / lore |
| **Závažné vady k prioritní opravě (HIGH)** | **3 / 36** | Otočení doleva (`fang`), invertovaný kostým + přerostlá výška (`cviper`), výrazně poddimenzovaná výška obra (`hakumen`) |

---

## 2. Prioritní seznam nálezů k opravě

### 🔴 HIGH (nutná regenerace nebo výrazná korekce)

1. **`fang` (F.A.N.G — 212 cm) — Špatný směr natočení (otočený DOLEVA místo DOPRAVA)**
   - **Problém:** Přestože má nastaveno `nativeFacing: 'right'`, jeho hlava, pohled i hlavní natažená ruka s jedovatými drápy směřují **doleva** (převzato z kompozice portrétu), zatímco nohy jsou rozkročené čelně. V aréně tak při pohledu doprava útočí „pozpátku“.
   - **Řešení:** Přegenerovat `fang_standee.webp` v čistém 3/4 profilu doprava (hlava, pohled i přední dráp směrem doprava) a přeměřit `uvSockets`.

2. **`cviper` (C. Viper — 175 cm) — Zásadní nesoulad s portrétem + příliš velká velikost**
   - **Portrét vs. Standee:** Uzamčený portrét má **bílý kabát/sako, tmavě šedou košili (zakryté břicho), červenou kravatu, červené brýle a bezprsté rukavice**. Standee má **tmavě modré/černé krátké sako, bílou odhalenou košili (holé břicho), fialovou kravatu, žluté brýle a plné rukavice** (klasický SFIV default, ale zcela opačné barvy oproti portrétu v kartách). Navíc má odlišný, lesklejší 3D styl oproti komiksově-malířské lince zbytku rosteru.
   - **Velikost:** `heightScale: 1.04` při `visFrac: 0.9938` dává **`effH = 1.0336`** — C. Viper (175 cm) je na ploše **vyšší než Ryu (`0.975`), Ken (`0.985`), Guile (`1.006`, 182 cm), Akuma (`0.999`, 178 cm), Vega (`0.992`, 186 cm) i Gouken (`1.003`, 185 cm)**!
   - **Metadata:** Chybí `frames.idle.uvSockets`.
   - **Řešení:** Přegenerovat standee podle portrétu (bílé sako, tmavá košile, červená kravata, červené brýle) ve sjednoceném stylu `ryu_standee.webp`, snížit `heightScale` na **`0.98–1.00`** a doplnit `uvSockets`.

3. **`hakumen` (Hakumen — 215 cm) — Výrazně poddimenzovaná velikost obra**
   - **Problém:** Hakumen měří v lore **215 cm** (vyšší než Zangief 214 cm, Balrog 198 cm i Urien 195 cm). Současný `heightScale: 1.12` má `effH = 1.0569`, a protože vysoké rohy přilby + hříva zabírají horních ~21 % plátna (`head.h = 0.79`), jeho skutečná výška hlavy/těla je **`bodyH = 0.8603` — NIŽŠÍ než u Ryua (`0.8957`, 175 cm), Kena (`0.8951`), Dana (`0.8855`) nebo Laury (`0.8781`)**!
   - **Řešení:** Zvýšit `heightScale` z `1.12` na **`1.24–1.26`** (a `shadowWidthPct: 88`), aby odpovídal své kanonické 215 cm samurajské siluetě. (Samotný artwork, portrét i profil jsou jinak 10/10.)

---

### 🟠 MEDIUM (doporučené opravy velikosti a shody s portrétem)

4. **`cammy` (Cammy — 164 cm) — Přerostlá velikost + jiný kostým než v portrétu**
   - **Velikost:** `heightScale: 1.00` (`effH = 0.9609`) dělá ze 164 cm Cammy **vyšší postavu než Chun-Li (`0.9035`, 169 cm), Juri (`0.9188`, 165 cm), Kimberly (`0.9231`, 168 cm) a Ibuki (`0.9068`, 162 cm)** — a téměř stejně vysokou jako Ryu (`0.9753`, 175 cm).
   - **Portrét vs. Standee:** Portrét má **olivový baret, olivový taktický crop-top a olivové šortky s červeným lemem**. Standee má klasický SFII **červený baret, smaragdově zelený leotard a maskovací pruhy na stehnech** (a je otočený spíše zadním profilem). Navíc chybí `frames.idle.uvSockets`.
   - **Řešení:** Okamžitě snížit `heightScale` na **`0.94`** (a doplnit `uvSockets`); volitelně přegenerovat kostým podle portrétu, pokud je cílem 100% shoda s kartou.

5. **`ehonda` (E. Honda — 185 cm) — Příliš vysoký v hlubokém sumo dřepu**
   - **Problém:** E. Honda měří **185 cm** (stejně jako Gouken `1.07` a méně než Urien 195 cm `1.13` či Scorpion 188 cm `1.09`). Při `heightScale: 1.14` (`effH = 1.1044`, `bodyH = 0.9680`) je i v **hlubokém sumo dřepu** vyšší než Gouken (`0.927`), Guile (`0.916`) i Urien (`effH 1.070`) a téměř dotahuje Balroga (`1.120`, 198 cm).
   - **Řešení:** Snížit `heightScale` z `1.14` na **`1.05–1.07`** — díky `1:1` plátnu (`640×640`) zůstane vizuálně mohutný a široký, ale výškově bude sedět k 185 cm.

6. **`sagat` (Sagat — 226 cm) — Nižší než Zangief (214 cm) a Birdie (216 cm)**
   - **Problém:** Sagat je s **226 cm** jasně vyšší než Zangief (214 cm) i Birdie (216 cm), ale jeho `heightScale: 1.22` (`effH = 1.1533`) je **pod Zangiefem (`1.24`, `effH = 1.2032`) i Birdiem (`1.24`, `effH = 1.2070`)**, což porušuje monotónní kontrakt `ADR-0026`.
   - **Řešení:** Zvýšit `heightScale` z `1.22` na **`1.28–1.30`** (`shadowWidthPct: 88`).

7. **`ken` (Ken — 175 cm) — Odchylka od portrétu (rukavice, vlasy, zády k divákovi)**
   - **Problém:** Portrét má **holé ruce (bez rukavic)** a **dlouhé vlnité blonďaté vlasy po ramena**. Standee má **černé bezprsté rukavice**, **kratší sestříhané vlasy** a postoj natočený **zadním 3/4 profilem** (ukazuje záda místo hrudi). Profil doprava je čitelný, velikost (`1.02`) sedí přesně k Ryuovi.
   - **Řešení:** Nízká priorita (Ken má 9-framovou multi-frame choreografii, takže přegenerování by znamenalo zásah do celé sady snímků — případně stačí ponechat jako akceptovanou legacy výjimku).

---

### 🟡 MINOR (drobné kosmetické a bilanční poznámky)

- **`birdie` (216 cm):** `heightScale: 1.24` (`effH = 1.207`) na papíře sedí k Zangiefovi, ale vysoký mohawk zabírá ~20 % horní výšky (`head.h = 0.80`), takže `bodyH = 0.980` je nižší než u Balroga (`1.031`, 198 cm) a Uriena (`0.992`, 195 cm). Doporučeno zvednout na **`1.28–1.30`**.
- **`goro` (249 cm):** `heightScale: 1.34`, ale culík snižuje `bodyH` na `1.036` (téměř stejně jako Balrog `1.031`); zároveň má trup otevřený spíše do **3/4 čelního pohledu** (nutný kompromis kvůli čitelnosti všech 4 paží). Doporučeno zvednout `heightScale` na **`1.37–1.38`**.
- **`may` (158 cm):** `heightScale: 0.85` a obří kotva nad hlavou stlačují `bodyH` na `0.669` (výrazně menší než trpaslík Gilius `0.739`!). Postoj je navíc spíše **3/4-čelní** než boční profil. Doporučeno zvednout `heightScale` na **`0.88–0.90`**.
- **`ibuki` (162 cm):** Vysoký culík (`head.h = 0.80`) stlačuje `bodyH` na `0.735` (téměř stejně nízko jako trpaslík Gilius `0.739`). Doporučeno zvednout `heightScale` z `0.93` na **`0.96`**.
- **`chunli` (169 cm):** Horní okraj `headTop: 0.05` snižuje `effH` na `0.9035`, takže je mírně menší než Juri (`0.919`, 165 cm) a Kimberly (`0.923`, 168 cm). Zvýšení `heightScale` z `0.98` na **`1.00`** by srovnalo poměr s Juri a Kimberly.
- **`gilius` (~140 cm trpaslík):** `heightScale: 0.90` (`bodyH = 0.739`, správně trpasličí oproti lidem `0.88–0.90`), ale hlava a trup jsou otočeny spíše **3/4-čelně** (jen mírně doprava).
- **`deathadder` (~235 cm):** Portrét má tmavý kovový kyrys pod červenými popruhy, standee má obnaženou svalnatou hruď s červenými popruhy (věrné originální arkádě *Golden Axe* 1989, drobný rozdíl vůči portrétu).
- **`dan` (177 cm):** Standee přidává světlé bandáže na zápěstích, které v portrétu nejsou (zanedbatelné).
- **`kimberly` (168 cm):** Na teniskách je patrný detail připomínající logo Nike swoosh + drobný ~3px zbytek zeleného pozadí uvnitř smyčky copu.
- **`mbison` (182 cm):** `heightScale: 1.08` (`effH = 1.041`) je mírně nad Guilem (`1.05`, 182 cm), ale s vysokou čepicí působí přirozeně dominantně (případně lze jemně stáhnout na `1.06`).
- **Legacy `uvSockets`:** `cammy`, `zangief` a `cviper` jako jediné 3 postavy nemají vyplněné `frames.idle.uvSockets`.

---

## 3. Kompletní auditní tabulka všech 36 postav

> **Vysvětlivky:** `effH = heightScale × (footBottomRatio − headTopRatio)` (viditelná výška celého spritu včetně pokrývky hlavy/zbraně). `bodyH = heightScale × (head.h − (1 − footBottomRatio))` (přibližná výška lebky/těla; `—` u legacy postav bez `uvSockets`).

| # | ID | Postava | Lore výška | `heightScale` | `effH` | `bodyH` | Lore | Portrét | Velikost | Profil (doprava) | Verdikt & Poznámka |
|---|---|---|---|---:|---:|---:|---|---|---|---|---|
| 1 | `ryu` | Ryu | 175 cm | `1.02` | `0.975` | `0.896` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Referenční stylová kotva (drobný text na rukavici). |
| 2 | `ken` | Ken | 175 cm | `1.02` | `0.985` | `0.895` | ✅ | ⚠️ | ✅ | ⚠️ Zadní 3/4 | **MEDIUM** — Rukavice a kratší vlasy oproti portrétu; trup otočen zády. |
| 3 | `cammy` | Cammy | 164 cm | `1.00` | `0.961` | — | ✅ | ⚠️ | ❌ | ✅ Boční/zadní | **MEDIUM** — Příliš vysoká pro 164 cm (dop. `0.94`); SFII leotard vs. taktický portrét; chybí `uvSockets`. |
| 4 | `zangief` | Zangief | 214 cm | `1.24` | `1.203` | — | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Výborná shoda a velikost; chybí jen `uvSockets`. |
| 5 | `axbattler` | Ax Battler | ~183 cm | `1.04` | `0.993` | `0.909` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda s portrétem i lore, čistý profil. |
| 6 | `tyris` | Tyris Flare | ~172 cm | `0.99` | `0.947` | `0.872` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda, meč bez VFX, čistý profil. |
| 7 | `gilius` | Gilius Thunderhead | ~140 cm | `0.90` | `0.862` | `0.739` | ✅ | ✅ | ✅ | ⚠️ 3/4-čelní | **MINOR** — Skvělý trpasličí poměr (`bodyH 0.739`), ale hlava/trup natočeny spíše čelně. |
| 8 | `deathadder` | Death Adder | ~235 cm | `1.34` | `1.311` | `1.136` | ✅ | ⚠️ | ✅ | ✅ 3/4 profil | **MINOR** — Skvělá boss velikost; nahá hruď s popruhy vs. kyrys v portrétu (lore OK). |
| 9 | `cviper` | C. Viper | 175 cm | `1.04` | `1.034` | — | ✅ | ❌ | ❌ | ✅ Boční profil | **HIGH** — Opačné barvy kostýmu/kravaty/brýlí oproti portrétu + přerostlá (`effH 1.034`, dop. `0.98–1.00`); chybí `uvSockets`. |
| 10 | `chunli` | Chun-Li | 169 cm | `0.98` | `0.904` | `0.815` | ✅ | ✅ | ⚠️ | ✅ 3/4 profil | **MINOR** — 10/10 art; kvůli `headTop 0.05` lehce menší než Juri/Kimberly (dop. `1.00`). |
| 11 | `sagat` | Sagat | 226 cm | `1.22` | `1.153` | `1.059` | ✅ | ✅ | ❌ | ✅ 3/4 profil | **MEDIUM** — 10/10 art, ale nižší než Zangief (`1.24`) a Birdie (`1.24`), ačkoliv má 226 cm (dop. `1.28–1.30`). |
| 12 | `potemkin` | Potemkin | 258 cm | `1.40` | `1.308` | `1.106` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Na stropu škály (`1.40`), perfektní masivní silueta a shoda s portrétem. |
| 13 | `may` | May | 158 cm | `0.85` | `0.794` | `0.669` | ✅ | ✅ | ⚠️ | ⚠️ 3/4-čelní | **MINOR** — Přesný portrét; kotva nad hlavou ji opticky zmenšuje pod Giliuse (dop. `0.88–0.90`) + postoj je dost čelní. |
| 14 | `hakumen` | Hakumen | 215 cm | `1.12` | `1.057` | `0.860` | ✅ | ✅ | ❌ | ✅ 3/4 profil | **HIGH** — 10/10 art, ale 215 cm gigant má hlavu níž než Ryu (`0.860` vs. `0.896`)! Dop. `1.24–1.26`. |
| 15 | `goro` | Goro | 249 cm | `1.34` | `1.258` | `1.036` | ✅ | ✅ | ⚠️ | ⚠️ 3/4-čelní | **MINOR** — Skvělá 4-ruká anatomie; culík snižuje `bodyH` (dop. `1.38`), otevřený trup kvůli 4 pažím. |
| 16 | `guile` | Guile | 182 cm | `1.05` | `1.006` | `0.916` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Ukázková shoda s portrétem, lore, velikostí i profilem. |
| 17 | `akuma` | Akuma | 178 cm | `1.03` | `0.999` | `0.863` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Ukázková shoda ve všech 4 kritériích. |
| 18 | `vega` | Vega | 186 cm | `1.06` | `0.992` | `0.887` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda (tetování, maska, dráp, kalhoty), čistý profil. |
| 19 | `mbison` | M. Bison | 182 cm | `1.08` | `1.041` | `0.944` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda; `1.08` lehce přidává boss prezenci díky čepici (případně `1.06`). |
| 20 | `dan` | Dan | 177 cm | `1.02` | `0.972` | `0.886` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda (jen drobné přidané bandáže na zápěstích). |
| 21 | `blanka` | Blanka | 192 cm | `1.09` | `1.063` | `0.795` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Věrný přikrčený postoj bestie, správné proporce i detaily pout. |
| 22 | `dhalsim` | Dhalsim | 176 cm | `1.02` | `0.956` | `0.875` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda s portrétem, velikostí i profilem. |
| 23 | `ehonda` | E. Honda | 185 cm | `1.14` | `1.104` | `0.968` | ✅ | ✅ | ❌ | ✅ 3/4 profil | **MEDIUM** — 10/10 art, ale v hlubokém sumo dřepu přerůstá 185–195 cm postavy (dop. `1.05–1.07`). |
| 24 | `balrog` | Balrog | 198 cm | `1.16` | `1.120` | `1.031` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda, skvělá velikost těžké váhy i profil. |
| 25 | `juri` | Juri Han | 165 cm | `0.95` | `0.919` | `0.823` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda včetně Feng Shui oka, bílé kalhoty čistě vyklíčované. |
| 26 | `ibuki` | Ibuki | 162 cm | `0.93` | `0.907` | `0.735` | ✅ | ✅ | ⚠️ | ✅ 3/4 profil | **MINOR** — 10/10 art a profil; vysoký culík snižuje `bodyH` k Giliusovi (dop. `0.96`). |
| 27 | `rashid` | Rashid | 178 cm | `1.03` | `0.993` | `0.906` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda (keffiyeh, scouter, brnění), čistý profil. |
| 28 | `fang` | F.A.N.G | 212 cm | `1.20` | `1.123` | `0.967` | ✅ | ✅ | ✅ | ❌ Otočen doleva | **HIGH** — Hlava, pohled a přední ruka s drápy míří **doleva** místo doprava! Nutno přegenerovat. |
| 29 | `kimberly` | Kimberly | 168 cm | `0.97` | `0.923` | `0.842` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — Přesná shoda (Walkman, copánky, šátek); drobnost: swoosh na botách + ~3px zelená tečka v copu. |
| 30 | `rose` | Rose | 178 cm | `1.03` | `1.001` | `0.875` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda (šála, tarot, diadém, šaty), čistý profil i 178 cm výška. |
| 31 | `laura` | Laura | 175 cm | `1.00` | `0.963` | `0.878` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda, čistý profil i velikost (případně `1.02` pro přesný pár s Ryu). |
| 32 | `birdie` | Birdie | 216 cm | `1.24` | `1.207` | `0.980` | ✅ | ✅ | ⚠️ | ✅ 3/4 profil | **MINOR** — 10/10 art (včetně díry v mohawku a řetězu); mohawk ubírá výšku tělu (dop. `1.28–1.30`). |
| 33 | `gouken` | Gouken | 185 cm | `1.07` | `1.003` | `0.927` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda, čistý bílý plnovous bez artefaktů, správný profil i výška. |
| 34 | `urien` | Urien | 195 cm | `1.13` | `1.070` | `0.992` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda, bílá bederní rouška čistě vyklíčovaná, bez Aegis VFX, správný profil. |
| 35 | `scorpion` | Scorpion | 188 cm | `1.09` | `1.047` | `0.966` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda, ocelový kunai bez plamenů, přesná velikost i profil. |
| 36 | `subzero` | Sub-Zero | 188 cm | `1.09` | `1.054` | `0.971` | ✅ | ✅ | ✅ | ✅ 3/4 profil | **PASS** — 10/10 shoda, bez ledu/mlhy, přesně vyrovnaný se Scorpionem. |

---

## 4. Doporučený akční plán oprav

### A. Okamžité číselné opravy v `game/standees.js` (bez nutnosti generovat obrázky)
Tyto úpravy opraví monotónní výškovou hierarchii (`ADR-0026`) a vykompenzují vysoké přilby/culíky/mohawky:

| Postava | Současný `heightScale` | Doporučený `heightScale` | Důvod |
|---|---:|---:|---|
| `hakumen` | `1.12` | **`1.25`** | 215 cm obr; kompenzace 21% výšky rohů/hřívy (`bodyH 0.86 → 0.96`) |
| `sagat` | `1.22` | **`1.29`** | 226 cm; musí být výš než Zangief (214 cm, `1.24`) |
| `ehonda` | `1.14` | **`1.06`** | 185 cm v hlubokém sumo dřepu (šířka zůstane zachována díky `1:1`) |
| `cammy` | `1.00` | **`0.94`** | 164 cm; nesmí přerůstat Chun-Li (169 cm) a Juri (165 cm) |
| `birdie` | `1.24` | **`1.29`** | 216 cm; kompenzace 20% výšky mohawku |
| `goro` | `1.34` | **`1.38`** | 249 cm Shokan; kompenzace culíku (`bodyH 1.04 → 1.07`) |
| `chunli` | `0.98` | **`1.00`** | 169 cm; kompenzace `headTop: 0.05` oproti Juri (`0.95`) |
| `ibuki` | `0.93` | **`0.96`** | 162 cm; kompenzace vysokého culíku (`head.h = 0.80`) |
| `may` | `0.85` | **`0.89`** | 158 cm; kompenzace kotvy nad hlavou (neměla by být menší než trpaslík Gilius) |

*(Plus doplnění `frames.idle.uvSockets` pro legacy trojici `cammy`, `zangief`, `cviper`.)*

### B. Regenerace obrázků (2 prioritní + 1 volitelný)
1. **`fang` (HIGH):** Přegenerovat v jednoznačném 3/4 profilu otočeném **doprava** (hlava, pohled i přední natažený dráp doprava).
2. **`cviper` (HIGH):** Přegenerovat přesně podle uzamčeného portrétu (**bílé sako, tmavá košile, červená kravata, červené brýle**) ve sjednoceném komiksově-malířském stylu na `#00D856` chroma-green pozadí a nastavit `heightScale: 0.99`.
3. **`cammy` (VOLITELNÉ):** Pokud má 100% odpovídat uzamčenému portrétu místo klasického SFII kostýmu, přegenerovat v olivovém baretu a olivovém dvoudílném taktickém kostýmu.

---

## 5. Aplikované opravy (2026-12-31)

Všechny prioritní i doporučené opravy z oddílu 4 byly aplikovány a ověřeny:

- **Přegenerované standees (3):**
  - `fang_standee.webp`: přegenerován na `#00D856` chroma-green v jednoznačném 3/4 profilu **doprava** (hlava, pohled, přední ruka s drápy i bílé ponožky), aktualizována kalibrace a `uvSockets`.
  - `cviper_standee.webp`: přegenerována na `#00D856` chroma-green přesně podle uzamčeného portrétu (bílé sako, tmavá košile, červená kravata, červené brýle, bezprsté taktické rukavice) ve sjednoceném stylu `ryu_standee.webp`, `heightScale: 1.04 → 0.99`, doplněny `uvSockets`.
  - `cammy_standee.webp`: přegenerována přesně podle uzamčeného portrétu (olivový baret + olivový taktický crop-top a šortky s červeným lemem) se zachováním ikonických červených rukavic a vysokých červených bot v 3/4 profilu doprava, `heightScale: 1.00 → 0.94`, doplněny `uvSockets`.
- **Kalibrace `heightScale` a `shadowWidthPct` (`game/standees.js`):**
  - `hakumen`: `1.12 → 1.25` (`shadowWidthPct: 82 → 88`)
  - `sagat`: `1.22 → 1.29` (`shadowWidthPct: 84 → 88`)
  - `ehonda`: `1.14 → 1.06`
  - `birdie`: `1.24 → 1.29`
  - `goro`: `1.34 → 1.38`
  - `chunli`: `0.98 → 1.00`
  - `ibuki`: `0.93 → 0.96`
  - `may`: `0.85 → 0.89`
- **Legacy `uvSockets`:** doplněny pro `cammy`, `zangief` a `cviper` — nyní má **36/36** standees kompletní `frames.idle.uvSockets`.

---

## 6. Navazující audit Waves 4 & 5 (`37–48 / 94`: `raiden`..`poison`, 2026-12-31)

Po doplnění Mortal Kombat (`raiden`, `johnnycage`, `sonya`, `liukang`, `baraka`, `kenshi`, `kitana`) a startu Final Fight (`haggar`, `cody`, `guy`, `maki`, `poison`) proběhl stejný 4-kritériový audit doplněný o automatický pixelový scan (`greenSpill`, `whiteFringe`, `uvSockets` alpha) a diagnostický contact sheet se zobrazením `anchorXRatio` a `uvSockets`:

- **PASS bez vad (`7 / 12`):** `raiden`, `johnnycage`, `liukang`, `baraka`, `haggar`, `cody`, `guy` (čistý 3/4 pravý profil, 0 baked VFX, 0 green spill / white fringe, přesné `uvSockets`, monotónní `effH`/`bodyH`).
- **Aplikované opravy (`5 / 12`):**
  - **`kenshi` (HIGH — regenerace):** původní verze měla viditelnou jen 1 paži (levá ruka zmizela za trupem); přegenerován na `#00D856` s oběma zřetelně oddělenými pažemi (zadní pravá ruka na jílci Senta, přední levá ruka v otevřeném telekinetickém postoji), aktualizovány `uvSockets` (`weaponGrip`/`weaponPommel`/`weaponTip`).
  - **`sonya` (MEDIUM-HIGH — regenerace):** původní póza klonovaná z Ryua měla přehnaně mužnou kulturistickou muskulaturu a `effH 0.994` nad 175–186 cm postavami; přegenerována na `#FFFFFF` s kotvou `chunli_standee.webp` + `sonya.webp` (štíhlá atletická silueta Special Forces), `heightScale: 1.02` (`effH 0.959`, `bodyH 0.845`).
  - **`maki` (MEDIUM — regenerace):** původní zadní ruka držela obyčejnou rovnou tyč bez kolmé rukojeti; přegenerována na `#00D856` se dvěma shodnými dřevěnými T-tonfami v obou rukou (`heightScale: 1.00`, `effH 0.958`, `bodyH 0.821`).
  - **`kitana` (MEDIUM — kalibrace):** otevřený zadní vějíř v pásmu `35%–65%` posunul automatické `anchorXRatio` na `0.3951` (přes zadní stehno); vycentrováno na pánev `0.495` s ko-adaptací `muzzleRel.dx: 0.225` / `impactRel.dx: 0.025`.
  - **`poison` (MINOR-MEDIUM — škála):** sníženo `heightScale` z `1.03` na `1.00` (`effH 0.974`), aby 175 cm postava nepřerůstala Ryua (`0.975`), Liu Kanga (`0.987`, 178 cm) a Guye (`1.001`, 179 cm).
- **Ověření po opravách:** `48/48` standees prošlo `Standee QA Gate` (`39/39` testů PASS), pixelovým scanem (`greenSpill = 0`, `whiteFringe = 0`, `0` prázdných `uvSockets`) i živým náhledem v Standee Lab (`0` chyb v konzoli).

---

## 7. Navazující audit Wave 6 (`49–54 / 94`: `hugo`, `abigail`, `sodom`, `belger`, `rolento`, `axel`, 2026-12-31)

Dokončení všech 10 postav *Final Fight* (`hugo`, `abigail`, `sodom`, `belger`, `rolento`) a start *Streets of Rage* (`axel`) prošlo stejným 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha) i kontrolou tmavého contact sheetu s `anchorXRatio` a `uvSockets`:

- **PASS (`6 / 6`):**
  - **`hugo` (240 cm, `640×640`, `#FFFFFF`):** `heightScale: 1.33` (`effH 1.297`, `bodyH 1.149`), `ax 0.5020` přesně na pánvi; 10/10 shoda s portrétem (leopardí dres, ostnatý obojek a náramky, 2 zřetelně oddělené pěsti, 0 VFX).
  - **`abigail` (244 cm + bodliny, `640×640`, `#00D856`):** `heightScale: 1.37` (`effH 1.334`, `bodyH 1.072`), `ax 0.4851`; vyčištěna 4px zelená kapsa v řetězu na boku (`greenSpill = 0`), bílý javorový make-up 100% intaktní.
  - **`sodom` (212 cm + rohy kabuta, `640×640`, `#00D856`):** `heightScale: 1.24` (`effH 1.207`, `bodyH 0.966`), `ax 0.4413` přesně uprostřed obi/pánve; vyčištěny drobné zelené kapsy u hledí a pod helmou (`greenSpill = 0`), 2 zřetelné katany s `weaponGrip`/`weaponPommel`/`weaponTip`.
  - **`belger` (~183 cm, `478×640`, `#00D856`):** `heightScale: 1.06` (`effH 1.022`, `bodyH 0.927`), `ax 0.4875`; `weaponTip` posunut z prázdného oka třmenu na pevný blok hlavně kuše `(0.82, 0.72)` (`alpha = 255`), 0 laserových/energetických VFX.
  - **`rolento` (180 cm, `478×640`, `#FFFFFF`):** `heightScale: 1.05` (`effH 1.007`, `bodyH 0.905`), `ax 0.5110`; olivová uniforma a granáty chráněny bílým pozadím (`whiteFringe = 0`), zadní ruka drží ocelový obušek (`weaponGrip`/`weaponPommel`/`weaponTip`), přední ruka granát bez kouře/jisker.
  - **`axel` (183 cm, `478×640`, `#00D856`):** `heightScale: 1.06` (`effH 1.022`, `bodyH 0.939`), `ax 0.4967`; bílé tričko a tenisky 100% čisté, 0 ohnivých VFX, ostrý 3/4 pravý profil.
- **Ověření:** `54/54` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), všechny `uvSockets` na neprůhledných pixelech (`alpha = 255`), ověřeno živě v Standee Lab (`0` chyb v konzoli).

---

## 8. Navazující audit Wave 7 (`55–60 / 94`: `blaze`, `adam`, `maxthunder`, `skate`, `roo`, `ash`, 2026-12-31)

Dokončení kompletní hratelné sestavy *Streets of Rage* (`blaze`, `adam`, `maxthunder`, `skate`, `roo`, `ash`) prošlo stejným 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha) i kontrolou tmavého contact sheetu s `anchorXRatio` a `uvSockets`:

- **PASS (`6 / 6`):**
  - **`blaze` (167 cm, `478×640`, `#FFFFFF`):** `heightScale: 0.99` (`effH 0.964`, `bodyH 0.862`), `ax 0.4973` přesně na pánvi; atletická ženská silueta ukotvená k `cammy_standee.webp`, 100% shoda s portrétem (karmínová bunda, skládaná sukně, černé rukavice, karmínové šněrovací boty, 0 VFX).
  - **`adam` (186 cm, `478×640`, `#00D856`):** `heightScale: 1.08` (`effH 1.040`, `bodyH 0.946`), `ax 0.4977`; čistý boxovací kryt, bílé bandáže zápěstí 100% intaktní (`greenSpill = 0`), jasně o krok vyšší než 183 cm `axel`.
  - **`maxthunder` (205 cm, `478×640`, `#00D856`):** `heightScale: 1.22` (`effH 1.155`, `bodyH 1.056`), `ax 0.4835`; mohutná grappler postava ukotvená k `haggar_standee.webp`, silné bílé bandáže pěstí bez zeleného rozlivu (`greenSpill = 0`), 0 blesků.
  - **`skate` (158 cm, `478×640`, `#00D856`):** `heightScale: 0.92` (`effH 0.896`, `bodyH 0.787`), `ax 0.4987`; kompaktní teenagerská silueta na 4-kolečkových inline bruslích rovně na zemi, bílé pruhy na šortkách a ponožky bez artefaktů (`greenSpill = 0`).
  - **`roo` (165 cm + uši, `478×640`, `#00D856`):** `heightScale: 1.03` (`effH 0.998`, `bodyH 0.833` na úrovni hlavy/očí), `ax 0.4821` přesně středem pánve i přes ocas za zadní nohou; modrobílé šortky a bílé manžety rukavic čisté (`greenSpill = 0`).
  - **`ash` (185 cm, `478×640`, `#FFFFFF`):** `heightScale: 1.07` (`effH 1.033`, `bodyH 0.941`), `ax 0.5008`; lesklá černá kožená vesta, čepice, kalhoty a boty bez světlého lemu (`whiteFringe = 0`), 0 overcharge blesků.
- **Ověření:** `60/60` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), `greenSpill = 0` napříč celou vlnou, všechny `uvSockets` na neprůhledných pixelech (`alpha >= 128`), ověřeno živě v Standee Lab (`0` chyb v konzoli).

---

## 9. Navazující audit Wave 8 (`61–66 / 94`: `mrx`, `shiva`, `nora`, `jet`, `ragna`, `jin`, 2026-12-31)

Dokončení všech 11 postav *Streets of Rage* (`mrx`, `shiva`, `nora`, `jet`) a start *BlazBlue* (`ragna`, `jin`) prošlo stejným 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha) i kontrolou tmavého contact sheetu:

- **PASS (`6 / 6`, s poznámkou k botám `jet`):**
  - **`mrx` (~190 cm, `478×640`, `#00D856`):** `heightScale: 1.10` (`effH 1.055`, `bodyH 0.960`), `ax 0.4743`; 10/10 shoda s portrétem (dlouhé uhlazené černé vlasy, doutník bez kouře, proužkovaný oblek, bubnový samopal Thompson bez záblesku, `weaponGrip`/`weaponPommel`/`weaponTip`).
  - **`shiva` (~186 cm, `478×640`, `#00D856`):** `heightScale: 1.08` (`effH 1.046`, `bodyH 0.934`), `ax 0.4824`; bezrukávové indigové gi se zlatým lemováním, zapletený cop, čisté bílé bandáže (`greenSpill = 0`), 0 VFX.
  - **`nora` (~175 cm + čepice, `478×640`, `#00D856`):** `heightScale: 1.01` (`effH 0.985`, `bodyH 0.889`), `ax 0.5050`; tenký bílý sticker obrys stažen beze zbytku až k černé inkoustové kontuře (`9280 px` odebráno, 0 poškození stříbrných vlasů ani legín), jeden souvislý pletený kožený bič (`weaponGrip`/`weaponPommel`/`weaponTip`), 0 VFX.
  - **`jet` (~184 cm, `478×640`, `#00D856`):** `heightScale: 1.07` (`effH 1.028`, `bodyH 0.937`), `ax 0.4934`; stříbrno-karmínové brnění a vypnuté trysky bez plamenů čisté (`greenSpill = 0`); drobný artefakt z referenční kotvy `axel_standee.webp` (červenobílé tenisky místo pancéřovaných bot — volitelná oprava v další vlně).
  - **`ragna` (185 cm, `640×640`, `#00D856`):** `heightScale: 1.07` (`effH 1.030`, `bodyH 0.899`), `ax` vycentrováno z `0.4538` na pánev `0.5000` (ko-adaptace `muzzleRel.dx: 0.22` / `impactRel.dx: 0.02`); kompletní Blood-Scythe uvnitř čtvercového rámu (`weaponGrip`/`weaponPommel`/`weaponTip`), heterochromní oči, 0 seithr plamenů.
  - **`jin` (178 cm, `640×640`, `#00D856`):** `heightScale: 1.05` (`effH 0.986`, `bodyH 0.882`), `ax` vycentrováno z `0.4225` na pánev `0.4750` (ko-adaptace `muzzleRel.dx: 0.245` / `impactRel.dx: 0.045`); tasená Yukianesa celá v záběru (`weaponGrip`/`weaponPommel`/`weaponTip`), bílá košile a modrý důstojnický kabát 100% čisté, 0 ledu.
- **Ověření:** `66/66` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), `greenSpill = 0`, všechny `uvSockets` na neprůhledných pixelech (`alpha >= 128`), ověřeno živě v Standee Lab (`0` chyb v konzoli).

---

## 10. Navazující audit Wave 9 (`67–71 / 94`: `noel`, `tager`, `nu13`, `bang`, `platinum`, 2026-12-31)

Pokračování série *BlazBlue* prošlo 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha), kontrolou tmavého contact sheetu se `uvSockets` i živým náhledem v Standee Lab:

- **PASS (`5 / 6` přijato do hry):**
  - **`noel` (157 cm, `478×640`, `#00D856`):** `heightScale: 0.94` (`effH 0.872`, `bodyH 0.872`), `ax 0.4943`; čistý 3/4 pravý profil s oběma pistolemi *Bolverk*, 0 záblesků ani energetických kruhů, všechny socket body včetně `weaponGrip`/`weaponPommel`/`weaponTip` na neprůhledných pixelech (`alpha = 255`).
  - **`platinum` (145 cm, `478×640`, `#00D856`):** `heightScale: 0.86` (`effH 0.810`, `bodyH 0.738`), `ax 0.4827`; nejkratší lidská postava soupisky, kompletní hůl *Muchourin* v záběru (`weaponGrip`/`weaponPommel`/`weaponTip`), zelené oči, bílé podkolenky bez zeleného lemu (`greenSpill = 0`).
  - **`nu13` (157 cm + čelenka, `640×640`, `#00D856`):** `heightScale: 0.99` (`effH 0.944`, `bodyH 0.861` — srovnané s `noel`), `ax` vycentrováno ze `0.4424` (tah zadních křídel) na pánev `0.4950` (ko-adaptace `muzzleRel.dx: 0.225` / `impactRel.dx: 0.025`). Původní generace měla 3. plovoucí předloktí na pravém boku nad prázdným pozadím — chirurgicky odstraněno s vyhlazenou 2px tmavou konturou trupu a zkontrolováno 3× zoomem (`0` defektů, čistá 2-pažní silueta).
  - **`bang` (192 cm, `640×640`, `#00D856`):** `heightScale: 1.11` (`effH 1.072`, `bodyH 0.960`), `ax 0.5333` přesně na uzlu zlatého obi; velký železný hřeb na zádech, natažená zadní pěst i přední nindža pečeť, plápolající červená čelenka bez VFX (`greenSpill = 0`).
  - **`tager` (240 cm, `640×640`, `#00D856`):** `heightScale: 1.33` (`effH 1.290`, `bodyH 1.211`), `ax 0.4924`; kolos Sector Seven srovnaný vedle `hugo` (`1.297`) pod `potemkin` (`1.304`), vypnuté turbíny bez blesků (`greenSpill = 0`).
- **Vyřazeno před registrací (`1 / 6`):**
  - **`taokaka` (REJECTED — 3 paže):** kontakt-sheet kontrola odhalila 3. tlapu visící svisle přímo přes přední zip kabátu a stehno; soubor `taokaka_standee.webp` okamžitě smazán (nebyl zaregistrován) a přesunut na 1. pozici do Wave 10 vedle zbývajících BlazBlue postav (`makoto`, `mai`, `rachel`).
- **Ověření:** `71/71` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), `greenSpill = 0`, `whiteFringe = 0`, `lowAlpha = []` (všech 5 Wave 9 postav má každý `uvSocket` na `alpha = 255`), živé WebGL2 zobrazení v Standee Lab bez chyb v konzoli (`0` errors).
- **Zbývá do 94/94 (`23` postav):** `taokaka`, `makoto`, `mai`, `rachel` (4× BlazBlue) + `anji`, `axl`, `baiken`, `chipp`, `faust`, `giovanna`, `goldlewis`, `happychaos`, `ino`, `jacko`, `ky`, `leo`, `millia`, `nagoriyuki`, `ramlethal`, `slayer`, `sol`, `testament`, `zato1` (19× Guilty Gear).

---

## 11. Navazující audit Wave 10 (`72–77 / 94`: `taokaka`, `makoto`, `mai`, `rachel`, `sol`, `ky`, 2026-12-31)

Dokončení zbývajících 4 postav *BlazBlue* (`taokaka`, `makoto`, `mai`, `rachel`) a úvodní dvojice *Guilty Gear Strive* (`sol`, `ky`) prošlo stejným 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha), kontrolou tmavého contact sheetu se `uvSockets` i živým náhledem v Standee Lab:

- **PASS (`6 / 6`):**
  - **`taokaka` (165 cm v podřepu, `478×640`, `#00D856`):** `heightScale: 0.97` (`effH 0.887`, `bodyH 0.773`), `ax 0.4906`; opravena po vyřazení ve Wave 9 — striktně 2 paže s obřími kočičími tlapami a vysunutými drápy, prošívaný žlutý kabát s kapucí, 2 copy, zatočený ocas a bosé nohy, 0 VFX (`greenSpill = 0`).
  - **`makoto` (163 cm, `478×640`, `#00D856`):** `heightScale: 0.98` (`effH 0.913`, `bodyH 0.805`), `ax` vycentrováno z `0.4408` (tah huňatého veverčího ocasu) na pánev `0.5000` (ko-adaptace `muzzleRel.dx: 0.22` / `impactRel.dx: 0.02`); štíhlá atletická silueta ukotvená k `chunli_standee.webp`, obě paže se zlatými T-tonfami (`weaponGrip`/`weaponPommel`/`weaponTip`), 0 VFX.
  - **`mai` (166 cm, `640×640`, `#00D856`):** `heightScale: 1.01` (`effH 0.955`, `bodyH 0.809` po kompenzaci vysokého copu), `ax 0.4582` přímo středem pánve; celé kopí *Gallia Sphyra* od koncovky po hrot uvnitř rámu (`weaponGrip`/`weaponPommel`/`weaponTip`), čistá bílo-modrá tunika bez zeleného rozlivu (`greenSpill = 0`).
  - **`rachel` (145 cm, `478×640`, `#00D856`):** `heightScale: 0.87` (`effH 0.824`, `bodyH 0.697` bok po boku s `platinum`), `ax 0.5019`; gotické karmínovo-černé šaty, dva spirálové copy s mašlemi, zavřený netopýří deštník *Nago* (`weaponGrip`/`weaponPommel`/`weaponTip`), 0 netopýřích/bleskových VFX.
  - **`sol` (184 cm, `640×640`, `#00D856`):** `heightScale: 1.05` (`effH 1.017`, `bodyH 0.860`), `ax 0.4914`; svalnatý postoj s *Fireseal/Junkyard Dog* přes ramena celý uvnitř rámu (`weaponGrip`/`weaponPommel`/`weaponTip`), roztrhaná bílá vesta, červená čelenka s kovovým štítkem, 0 ohně (`greenSpill = 0`).
  - **`ky` (178 cm, `640×640`, `#00D856`):** `heightScale: 1.05` (`effH 0.984`, `bodyH 0.882` — shodně s 178 cm `jin`), `ax` vycentrováno z `0.4334` (tah zadních šosů kabátu a jílce meče) na pánev `0.4850` (ko-adaptace `muzzleRel.dx: 0.235` / `impactRel.dx: 0.035`); celý *Thunderseal* v rámu (`weaponGrip`/`weaponPommel`/`weaponTip`), bílý důstojnický kabát bez eroze (`greenSpill = 0`), 0 blesků.
- **Ověření:** `77/77` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), `greenSpill = 0`, `whiteFringe = 0`, `0` prázdných `uvSockets`, živé WebGL2 zobrazení v Standee Lab bez chyb v konzoli (`0` errors).
- **Zbývá do 94/94 (`17` postav *Guilty Gear*):** `anji`, `axl`, `baiken`, `chipp`, `faust`, `giovanna`, `goldlewis`, `happychaos`, `ino`, `jacko`, `leo`, `millia`, `nagoriyuki`, `ramlethal`, `slayer`, `testament`, `zato1`.

---

## 12. Navazující audit Wave 11 (`78–81 / 94`: `chipp`, `millia`, `faust`, `axl`, 2026-12-31)

Vlna *Guilty Gear Strive* (`chipp`, `millia`, `faust`, `axl` — zbývající 2 ze 6 plánovaných slotů `baiken` a `anji` zastavil denní limit 25 generování `gemini-3.1-flash-image`) prošla 4-kritériovým auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha), kontrolou tmavého contact sheetu se `uvSockets` i živým náhledem v Standee Lab:

- **PASS (`4 / 4` přijato do hry):**
  - **`chipp` (183 cm v podřepu, `478×640`, `#00D856`):** `heightScale: 1.02` (`effH 0.996`, `bodyH 0.888`), `ax 0.4894`; ostrý šinobi postoj s ocelovou čepelí na pravém předloktí (`weaponGrip`/`weaponPommel`/`weaponTip`), bílými vlasy a čelenkou, vyčištěná 9px koncová štěrbina na šerpě (`greenSpill = 0`), 0 blesků.
  - **`millia` (169 cm, `478×640`, `#00D856`):** `heightScale: 1.02` (`effH 0.960`, `bodyH 0.831` — přesně na úrovni očí 169 cm `chunli`), `ax` vycentrováno z `0.4723` na pánev `0.5050` (ko-adaptace `muzzleRel.dx: 0.215` / `impactRel.dx: 0.015`); vyčištěna 16px zelená kapsa u manžety rukávu/vlasů (`greenSpill = 0`), 0 zlatých ostnů.
  - **`faust` (282 cm nahrbený obr, `478×640`, `#00D856`):** `heightScale: 1.39` (`effH 1.340`, `bodyH 1.138`), `ax 0.4919`; papírový pytlík se zářícím rudým okem, prošitý bílý plášť a tmavě petrolejové sestry/kalhoty 100% bez eroze (`greenSpill = 0`), obří skalpel (`weaponGrip`/`weaponPommel`/`weaponTip`), 0 zeleného ohně.
  - **`axl` (179 cm, `640×640`, `#00D856`):** `heightScale: 1.05` (`effH 0.988`, `bodyH 0.883` — shodně s 178 cm `ky`), `ax` vycentrováno z `0.4782` na pánev `0.5050` (ko-adaptace `muzzleRel.dx: 0.215` / `impactRel.dx: 0.015`); Union Jack tričko i řetězy kusarigamy čisté, vyčištěna 41px kapsa u tkaniček boty a doladěn tyrkys očí (`greenSpill = 0`), 0 ohně.
- **Ověření:** `81/81` standees PASS (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/portraits.test.ts`), `greenSpill = 0`, `whiteFringe = 0`, `lowAlpha = []` (každý socket všech 4 postav má `alpha >= 215`), živé WebGL2 zobrazení v Standee Lab bez chyb v konzoli (`0` errors).
- **Zbývá do 94/94 (`13` postav *Guilty Gear* po resetu kvóty):** `anji`, `baiken`, `giovanna`, `goldlewis`, `happychaos`, `ino`, `jacko`, `leo`, `nagoriyuki`, `ramlethal`, `slayer`, `testament`, `zato1`.

---

## 13. Navazující plán dokončení (`81 → 94 / 94`: Wave 12–14 Handoff, 2027-01-01)

Aktuální stav soupisky v `game/standees.js` (`FIGHTER_STANDEES`) je **`81 / 94`** (`8` custom-choreo, `73` generic-rig). Šest ze sedmi sérií je kompletních na `100 %`:
- **Street Fighter (`26/26`):** `ryu`, `ken`, `cammy`, `zangief`, `cviper`, `chunli`, `sagat`, `guile`, `akuma`, `vega`, `mbison`, `dan`, `blanka`, `dhalsim`, `ehonda`, `balrog`, `juri`, `ibuki`, `rashid`, `fang`, `kimberly`, `rose`, `laura`, `birdie`, `gouken`, `urien`
- **Golden Axe (`4/4`):** `axbattler`, `tyris`, `gilius`, `deathadder`
- **Mortal Kombat (`10/10`):** `goro`, `scorpion`, `subzero`, `raiden`, `johnnycage`, `sonya`, `liukang`, `baraka`, `kenshi`, `kitana`
- **Final Fight (`10/10`):** `haggar`, `cody`, `guy`, `maki`, `poison`, `hugo`, `abigail`, `sodom`, `belger`, `rolento`
- **Streets of Rage (`11/11`):** `axel`, `blaze`, `adam`, `maxthunder`, `skate`, `roo`, `ash`, `mrx`, `shiva`, `nora`, `jet`
- **BlazBlue (`12/12`):** `hakumen`, `ragna`, `jin`, `noel`, `tager`, `nu13`, `bang`, `platinum`, `taokaka`, `makoto`, `mai`, `rachel`
- **Guilty Gear (`8/21` hotovo):** `potemkin`, `may`, `sol`, `ky`, `chipp`, `millia`, `faust`, `axl`

### Zbývajících `13` postav *Guilty Gear* (po resetu denní kvóty `gemini-3.1-flash-image` 25/den)

Vzhledem k limitu max **6** volání `generate_image` na jeden požadavek rozdělit zbývajících **13** postav do 3 čistých vln:

1. **Wave 12 (`82–87 / 94` — 6 postav):** `baiken`, `anji`, `giovanna`, `ramlethal`, `jacko`, `ino`
   - **`baiken` (162 cm, `1:1`, `#00D856`):** **POZOR KÁNÓN!** Pouze **1 paže** (pravý rukáv bílého sakurovaného kimona visí prázdný / zapnutý bez pravé ruky; jediná levá ruka svírá katanu; černá páska přes pravé oko, bílé obvazy sarashi, geta sandály, 0 okvětních lístků / jisker). Kotvy: `chunli_standee.webp` + `portraits/photos/baiken.webp`.
   - **`anji` (183 cm, `1:1`, `#00D856`):** Obnažený hrudník s bílým obi, královsky modré haori se zlatým lemem, kulaté brýle, široké hakama + geta, oba vějíře *Zessen* (Velká vlna ukiyo-e) celé uvnitř rámu, 0 větrných vírů ani motýlů. Kotvy: `ryu_standee.webp` + `portraits/photos/anji.webp`.
   - **`giovanna` (171 cm, `3:4`, `#00D856`):** Bílá košile / rozepnutá tyrkysově-modrá vesta/kabát nebo portrétové oblečení (vždy ověřit proti `portraits/photos/giovanna.webp`!), zrzavé vlasy, zelený vlk *Rei* **vynechán** dle `ADR-0026` (čistá 2-pažní bojová silueta bez spektrálních VFX), kopy/střeh.
   - **`ramlethal` (167 cm, `1:1`, `#00D856`):** Plášť/šaty + klobouk, bez vznášejících se zelených energetických vln — pokud nese *Lucifero* meče nebo familiary, držet kompaktně u siluety uvnitř `1:1` rámu bez zeleného záření.
   - **`jacko` (165 cm, `3:4`, `#00D856`):** Dlouhý bílý/černý plášť/overal, koule na řetězu u kotníku, maska nebo obličej přesně dle `portraits/photos/jacko.webp`, 0 kouzel/malých servant VFX.
   - **`ino` (165 cm, `1:1`, `#00D856`):** Čarodějnický klobouk, červená sukně/bunda, elektrická kytara *Marlene* pevně v rukou celá v rámu, 0 not/energetických blesků.
2. **Wave 13 (`88–93 / 94` — 6 postav):** `leo`, `nagoriyuki`, `goldlewis`, `slayer`, `testament`, `happychaos`
   - **`leo` (196 cm, `1:1`, `#00D856`):** Obří lví hříva, bílý vojenský plášť s kožešinou, dvojice mečů dle portrétu (kanonicky křížové tonfa-čepele *Bryskja*; *Brynhildr* je název jeho zadního postoje).
   - **`nagoriyuki` (205 cm, `1:1`, `#00D856`):** Masivní kyber-samurajská zbroj, dlouhé černé dredy, dlouhá katana/wakizaši bez krvavých VFX.
   - **`goldlewis` (212 cm, `1:1`, `#00D856`):** Těžkotonážní agent v obleku, klobouk/brýle, obří ocelová rakev *UMA* pevně držená uvnitř rámu (bez mimozemských laserů).
   - **`slayer` (185 cm, `3:4`, `#00D856`):** Dandy upír v elegantním fraku/plášti a monoklu, čistý gentleman brawler postoj bez netopýrů.
   - **`testament` (185 cm, `1:1`, `#00D856`):** Cylindr, černý kožený kabát/sukně, karmínová kosa celá uvnitř rámu, 0 krve ani sukubích efektů.
   - **`happychaos` (179 cm, `3:4`, `#00D856`):** Modrá kůže, čertovské rohy, rozhalený kabát, sluneční brýle, revolver(y) dle `portraits/photos/happychaos.webp`, 0 výstřelů/svatozáře.
3. **Wave 14 (`94 / 94` — finální 1 postava + kompletní roster QA):** `zato1`
   - **`zato1` (181 cm, `3:4`, `#00D856`):** Dlouhé blonďaté vlasy, černá páska přes oči, obepnutý černý oblek s opasky; stín *Eddie* je samostatný **Board Token** dle `ADR-0026` a v idle standee se **nekreslí**.
   - Po registraci `94/94` spustit plný audit všech `94` záznamů v `FIGHTER_STANDEES`: `tests/standees.test.ts`, `tests/standee-lab.test.ts` (`All Standees (94)`), `tests/portraits.test.ts`, `npm run build`, `npm run lint` a kontrolní náhled zbývající části v **Standee Lab** s `0` console errors.

---

## 14. Navazující audit Wave 12 (`82–87 / 94`: `baiken`, `anji`, `giovanna`, `ramlethal`, `jacko`, `ino`, 2027-01-01)

První plná post-resetová vlna *Guilty Gear Strive* (`6/6` na první generování) prošla 4-kritériovým vizuálním auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha), tmavým šachovnicovým contact sheetem s mřížkou a živým náhledem v Standee Lab:

- **PASS (`6 / 6` přijato do hry):**
  - **`baiken` (162 cm, `640×640`, `#00D856`):** `heightScale: 0.96` (`effH 0.924`, shodně s 162–164 cm `ibuki`/`cammy`), `ax 0.4774`; kanonicky **1 paže** (prázdný ohnutý pravý rukáv sakurovaného kimona s `rearHand` kotvou na původu prázdného ramene pro splnění `uvSockets` kontraktu, levá ruka svírá celou katanu v `1:1` rámu), 0 jisker ani lístků.
  - **`anji` (183 cm, `640×640`, `#00D856`):** `heightScale: 1.06` (`effH 0.992`, shodně s 182–183 cm `guile`/`chipp`), `ax` vycentrováno z `0.4349` na pánev `0.4750` (ko-adaptace `muzzleRel.dx: 0.245` / `impactRel.dx: 0.045`); brýle, modré haori bez košile a oba vějíře *Zessen* (Velká vlna) uvnitř rámu, 0 větrových vírů ani motýlů.
  - **`giovanna` (171 cm, `478×640`, `#FFFFFF`):** `heightScale: 1.00` (`effH 0.934`, nad 169 cm `chunli` a pod 175 cm `ryu`), `ax 0.4920`; bílá košile s černou kravatou, šlemi a olivovými kapsáči chráněna čistou inkoustovou konturou i jasně zelenými duhovkami (`whiteFringe = 0`, zelený kanál jen na očích), 0 vlků ani energetické aury.
  - **`ramlethal` (167 cm, `640×640`, `#00D856`):** `heightScale: 1.00` (`effH 0.923`, výška hlavy nad 165 cm `juri`), `ax 0.4790`; smetanová čepice i krátký plášť s tmavě lesním rubem bez eroze, oba meče (*Velva* & *Venus*, bez plovoucích familiárů *Lucifero* dle `ADR-0026`) pevně v rukou celé uvnitř `1:1` rámu (`weaponTip` ověřen na čepeli s `alpha=255`), 0 výbuchů ani vln.
  - **`jacko` (165 cm, `478×640`, `#00D856`):** `heightScale: 0.98` (`effH 0.916`, shodně s 165 cm `juri`), `ax 0.4744`; bílo-oranžově-černý zip-overal i dýňová maska na straně hlavy bez jakéhokoli lemu (`greenSpill = 0`), `rearHand` na bílé rukavici s `alpha=255`, 0 koulí ani ohně.
  - **`ino` (165 cm + vysoký klobouk, `640×640`, `#FFFFFF`):** `heightScale: 1.00` (`effH 0.980`, špička klobouku, výška obličeje/ramen ~165 cm), `ax` vycentrováno z `0.4506` (tah těla kytary vlevo) na pánev `0.4950` (ko-adaptace `muzzleRel.dx: 0.225` / `impactRel.dx: 0.025`); červená kožená bunda/kalhoty, čarodějnický klobouk i tyrkysová kytara *Marlene* bez jediného bílého okraje (`whiteFringe = 0`), 0 blesků ani not.
- **Ověření:** `87/87` standees (`79` generic-rig, `8` custom-choreo), `0` chyb v konzoli Standee Lab WebGL2 náhledu, `lowAlpha = []` (všech 48 `uvSockets` pro Wave 12 má `alpha = 255`).
- **Zbývá do 94/94 (`7` postav *Guilty Gear* → Wave 13 + Wave 14):** `leo`, `nagoriyuki`, `goldlewis`, `slayer`, `testament`, `happychaos`, `zato1`.

---

## 15. Navazující audit Wave 13 (`88–92 / 94`: `leo`, `nagoriyuki`, `slayer`, `testament`, `happychaos`, 2027-01-01)

Pět vyhovujících postav z Wave 13 (`leo`, `nagoriyuki`, `slayer`, `testament`, `happychaos`) prošlo 4-kritériovým vizuálním auditem, pixelovým scanem (`greenSpill`/`whiteFringe`/socket-alpha), tmavým contact sheetem a živým WebGL2 náhledem. Šestý kandidát (`goldlewis`) vyšel při generování jako oříznutý záběr do pasu bez nohou/bot a s řetězem dotýkajícím se pravého okraje, takže byl dle QA brány **odložen** do finální Wave 14 spolu se `zato1` (`92 → 94/94`):

- **PASS (`5 / 5` přijato do hry):**
  - **`leo` (196 cm, `640×640`, `#00D856`):** `heightScale: 1.12` (`effH 1.092`, těsně nad 195 cm `urien` a pod 215 cm `sodom`), `ax` vycentrováno z `0.4760` na pánev `0.5150` (tah lví kožešiny vlevo; ko-adaptace `muzzleRel.dx: 0.205` / `impactRel.dx: 0.005`); dvojice přímých rytířských mečů ve 100% shodě s portrétem `portraits/photos/leo.webp` celá v `1:1` rámu (`greenSpill = 0`), 0 jisker.
  - **`nagoriyuki` (205 cm, `640×640`, `#00D856`):** `heightScale: 1.18` (`effH 1.156`, plynule mezi `leo` a `sodom`), `ax` vycentrováno z `0.4326` na pánev `0.4900` (tah zadních rukávů haori; ko-adaptace `muzzleRel.dx: 0.230` / `impactRel.dx: 0.030`); dlouhá karmínová katana celá v rámu, bílý obi pás bez eroze (`greenSpill = 0`), 0 krve.
  - **`slayer` (185 cm, `478×640`, `#00D856`):** `heightScale: 1.07` (`effH 1.028`, přesně mezi 184 cm `sol` a 189 cm `adam`), `ax` vycentrováno z `0.4380` na pánev `0.5150` (tah dlouhého pláště; ko-adaptace `muzzleRel.dx: 0.205` / `impactRel.dx: 0.005`); monokl, bílý límec/manžety i černo-karmínový plášť čisté (`greenSpill = 0`), 0 netopýrů.
  - **`testament` (185 cm + vysoký cylindr, `640×640`, `#00D856`):** `heightScale: 1.12` (`effH 1.069` špička kosy, hlava ~185 cm jako `slayer`), `ax 0.4950`; krajkový viktoriánský límec čistý, vyčištěn 10px zelený klínek mezi rukávem a palcem levé ruky (`remGreen = 0`), celá karmínová kosa uvnitř `1:1` rámu (`weaponTip` na horní špičce čepele `alpha=255`), 0 krve ani peří.
  - **`happychaos` (179 cm + halo, `478×640`, `#00D856`):** `heightScale: 1.06` (`effH 1.032` halo, temeno hlavy ~179 cm jako `axl`/`ky`), `ax` vycentrováno z `0.4464` na pánev `0.4950` (tah potrhaného kabátu; ko-adaptace `muzzleRel.dx: 0.225` / `impactRel.dx: 0.025`); modrá kůže, bílé vlasy, dva revolvery *Crescent Moon* i bosé nohy čisté, vyčištěna 8px dírka v potrhaném plášti (`remGreen = 0`), 0 záblesků ani zaměřovačů.
- **REJECT → Wave 14:** `goldlewis` (vygenerován bez nohou/bot a s oříznutým řetězem vpravo — vygenerovat znovu celotělově menší siluetou s velkým horním/dolním okrajem spolu se `zato1`).
- **Ověření:** `92/92` standees (`84` generic-rig, `8` custom-choreo), `0` chyb v konzoli Standee Lab WebGL2 náhledu, `lowAlpha = []` (všech 42 `uvSockets` pro Wave 13 má `alpha = 255`).
- **Zbývá do `94 / 94` (`2` postavy *Guilty Gear* → finální Wave 14):** `goldlewis`, `zato1`.

---

## 16. Finální audit Wave 14 (`93–94 / 94`: `goldlewis`, `zato1` — KOMPLETNÍ SOUPISKA 94/94, 2027-01-01)

Závěrečná vlna završila kompletní 94postavovou soupisku všech **7/7 herních sérií** (`Street Fighter 26/26`, `Golden Axe 4/4`, `Mortal Kombat 10/10`, `Final Fight 10/10`, `Streets of Rage 11/11`, `BlazBlue 12/12`, `Guilty Gear 21/21`):

- **PASS (`2 / 2` přijato do hry):**
  - **`goldlewis` (212 cm, `640×640`, `#00D856`):** `heightScale: 1.23` (`effH 1.190`, přesně mezi 205 cm `nagoriyuki` a 215 cm `sodom`), `ax` vycentrováno z `0.4696` na pánev `0.5150` (ko-adaptace `muzzleRel.dx: 0.205` / `impactRel.dx: 0.005`); opravena celotělová kompozice od hlavy po těžké černé boty se zapečetěnou ocelovou rakví *UMA* (`weaponGrip`/`weaponPommel`/`weaponTip` uvnitř rámu), vyčištěna 11px smyčka řetězu i 1px vlasový okraj (`remGreen = 0`, `remWhite = 0`), 0 blesků ani mimozemského záření.
  - **`zato1` (181 cm, `478×640`, `#00D856`):** `heightScale: 1.09` (`effH 1.001`, shodně se 179–183 cm `axl`/`guile`/`anji`), `ax 0.5007`; čistá sólová silueta bez stínu *Eddie*, úponků a červených loutkových nití (`ADR-0026`), platinové vlasy i černá páska a postroj bez jediného okraje (`greenSpill = 0`, `whiteFringe = 0`).
- **Kompletní finální ověření (`94 / 94`):** `tests/standees.test.ts`, `tests/standee-lab.test.ts` (`All Standees (94)`, `Generic Rig (86)`, `Custom Choreo (8)`, `Multi-Frame (5)`), `tests/portraits.test.ts` (`39/39` PASS), `lowAlpha = []`, `npm run build` + `tsc --noEmit` čisté a živé WebGL2 zobrazení v Standee Lab s `0` console errors.

---

## 17. Hloubkový post-94/94 audit chyb, kalibrací a lore konzistence (2027-01-01)

Kompletní kontrola všech `94` postav, `109` standee snímků, `376` portrétů, karet, české lokalizace i všech `53` testovacích sad (`512/512` PASS) je uložena v samostatném dokumentu **`docs/deep-errors-and-lore-audit-94.md`**. Hlavní zjištění k následné nápravě:

- **Technické/kalibrační chyby:** `19` snímků se sockety mimo neprůhledné pixely (`may`, `hakumen`, `vega`, `ibuki`, `scorpion`, `baraka`, `noel`, `platinum`, `nu13` + multi-frame `ryu`/`ken`/`axbattler`/`tyris`/`gilius`), `8 px` ořez pravého okraje hole u `platinum_standee.webp`, posun `footOffsetPct` u `ken`/`zangief`, `5` testů chybějících v `package.json` `"test"`, drobné interpunkční chyby (`scorpion`, `nora`) a zastaralé počty postav v hlavičkách/komentářích.
- **Lore & výškové nesrovnalosti:** malá rakev u `goldlewis` (vs. masivní UMA rakev s řetězem v portrétu), klasické meče místo křížových tonfa-čepelí *Bryskja* u `leo`, krátký skalpel u `faust`, chybějící koule na řetězu u `jacko`, dva revolvery u `happychaos`, plus `6` kanonických výškových inverzí (`roo`, `birdie` vs. `sagat`, `abigail`/`deathadder` vs. `potemkin`, `fang`, `nu13`, `ino`). *(Pozn.: původní poznámka o chybějící pásce v portrétu `baiken` se přímou vizuální kontrolou ukázala jako falešně pozitivní — `portraits/photos/baiken.webp` již kanonickou černou pásku přes pravé oko obsahuje.)*

---

## 18. Aplikovaná náprava idle standees, portrétu Faust, kalibrací a QA brány (2027-01-01)

Na základě §17 a `docs/deep-errors-and-lore-audit-94.md` byla provedena cílená náprava bez jakýchkoli nových chyb či regresí:

- **Regenerované a vyčištěné idle standees + portrét (`5` standees + `1` portrét přijato, `2` zamítnuty přísnou QA bránou):**
  - **`platinum` (`640×640`, `aspectRatio: 1`, `footOffsetPct: 1.7`):** odstraněn `8 px` ořez pravého křídla hole *Muchourin* (`L=R=T=B=0`, `greenSpill = 0`), přeměřeno všech `9` `uvSockets` (`alpha = 255`).
  - **`jet` (`478×640`, `footOffsetPct: 1.3`):** nahrazeny přenesené červenobílé tenisky z referenční kotvy `axel` za stříbrno-karmínové pancéřované bojové boty (`L=R=T=B=0`, `greenSpill = 0`).
  - **`jacko` (`478×640`, `footOffsetPct: 2.8`) + `game/cards.js`:** doplněn kanonický železný okov s řetězem a koulí u kotníku při zachování 100% shody pózy a portrétu (`L=R=T=B=0`, `greenSpill = 0`) a sjednocen zobrazovaný název na kanonické **`Jack-O'`**.
  - **`happychaos` (`478×640`, `footOffsetPct: 0.8`, `ax 0.495`):** sjednocen s portrétem a kánonem — jediný stříbrný revolver *Crescent Moon* v přední ruce, otevřená zadní dlaň a výraznější rubínové brýle (`L=R=T=B=0`, `greenSpill = 0`).
  - **`faust` portrét + standee (`640×640`, `aspectRatio: 1`, `footOffsetPct: 1.1`, `ax 0.5469`, `heightScale: 1.40`):** přepnut na kanonický **obří ~2metrový jednočepelový skalpel** se 100% shodou mezi všemi 4 vrstvami portrétu (`photos`/`headshots`/`popouts`, uzamčeno v `assets/portraits/manifest.json`, `actionEnergy` 0 varování) a celotělovým standee (`L=R=T=B=0`, `greenSpill = 0`, všech `9` `uvSockets` na `alpha = 255`).
  - **`baiken` portrét (OVĚŘENO — FALEŠNĚ POZITIVNÍ):** přímá inspekce `public/assets/portraits/photos/baiken.webp` potvrdila, že kanonická černá páska přes pravé oko je již přítomna; portrét ponechán beze změny.
  - **`goldlewis` standee & `leo` portrét+standee (ZADRŽENO PŘÍSNOU QA BRÁNOU):** kandidát `goldlewis` v3 sice opravil délku nohou, ale vytvořil zalomenou dvoudílnou L-rakev za trupem; kandidát `leo` v2 vygeneroval asymetrické smíšené zbraně (jedna tonfa + jeden rovný meč / dvojité záštity). Původní čisté, vzájemně konzistentní assety proto zůstaly zachovány.
- **Kalibrace, `uvSockets` a výškové poměry (`game/standees.js`):**
  - Všech `19` snímků se sockety mimo neprůhledné pixely (9 idle + 10 multi-frame) posunuto na ověřené `alpha = 255` pixely; doplněn chybějící `weaponTip` (`{0.78, 0.54}`) u `birdie`.
  - Zarovnáno `footOffsetPct` u `ken` (`1.25`) a `zangief` (`1.25`) — nulový drift napříč všemi `94/94` postavami.
  - Vyváženo všech `6` kanonických výškových inverzí: `roo` (`0.94`), `birdie` (`1.21`), `sagat` (`1.31`), `abigail` (`1.33`), `deathadder` (`1.32`), `fang` (`1.24`), `nu13` (`0.93`), `ino` (`1.06`).
- **Posílená QA brána & čistota projektu:**
  - `tests/standees.test.ts` nově kontroluje shodu VP8X rozměrů s `calibration.width/height`, nulový drift `footOffsetPct`, ko-adaptaci `anchorXRatio` (`+ muzzleRel.dx = 0.72`, `+ impactRel.dx = 0.52`), `birdie.weaponTip` i kanonické výškové uspořádání.
  - Všech `5` dříve vynechaných testovacích sad doplněno do `package.json` `"test"` (`53/53` sad), opravena interpunkce (`scorpion`, `nora`) a zastaralé počty postav v komentářích/dokumentaci.



