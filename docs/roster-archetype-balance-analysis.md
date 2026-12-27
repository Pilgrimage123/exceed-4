# Analýza archetypů bojovníků & návrh vyvážení Custom rosteru

**Datum:** 2026-12-26 *(aktualizováno po Option B předesignování 5 Custom Rushdown bojovníků při `N = 73`)*  
**Rozsah:** Všech **73** hratelných bojovníků v `game/cards.js` (**41 Official** + **32 Custom** napříč sezónami `Street Fighter`, `Guilty Gear Strive`, `BlazBlue`, `Mortal Kombat` a `Golden Axe`).  
**Zdroje dat:** `game/cards.js` (`CHARACTERS[key].persona`, statistiky karet, rozsahy, sezónní příznaky), `src/ai/layer3/persona.ts` (`PersonaStyle`, `resolveCharacterPersona`), `tests/roster-consistency.test.ts`, `fighter_rating.md` a `docs/new-fighter-design-and-portraits-guide.md`.

---

## 1. Exekutivní shrnutí (Verdikt po Option B předesignování 5 Custom postav při `N = 73`)

> **Je poměr archetypů v aktuálním 73-bojovníkovém rosteru vyvážený? ANO — téměř ideálně rovnoměrný (`χ² = 0.93`, `p = 0.99`).**

Oproti původnímu 63-bojovníkovému stavu (`χ² = 28.89` raw / `19.56` efektivně, `p < 0.01 ❌`) a mezistavu `N = 73` (`χ² = 7.45`, `rushdown 18 = 24.7 %`) byly provedeny čtyři klíčové kroky:
1. **Implementována Vlna 1 (`+6`):** `Gouken` (`SF counter`), `Kenshi` (`MK counter`), `Kitana` (`MK zoner`), `Mai Natsume` (`BB footsies`), `Urien` (`SF setup`), `Rachel Alucard` (`BB setup`) — uzavřely se **všechny 4 prázdné buňky** hlavních sezón (`SF×Counter`, `MK×Counter`, `MK×Zoner`, `BB×Footsies`).
2. **Implementován začátečnický kvartet `Golden Axe` (`+4`):** `Ax Battler` (`footsies`), `Tyris Flare` (`setup`), `Gilius Thunderhead` (`counter`), `Death Adder` (`grappler`) — vše s `1.0 ★` komplexitou, čímž se vyrovnala i osa **Archetyp × Náročnost** (`Counter` a `Setup` už nejsou výhradně pro experty).
3. **Kritický audit a oprava `persona` v `game/cards.js` (`7` postav + trvalý guardrail test):**
   - Doplněna explicitní `persona` pro všechny 4 dříve neanotované oficiální postavy (`bang → mixup`, `ramlethal → footsies`, `ino → mixup`, `may → rushdown`).
   - Překlasifikovány 3 mechanicky jednoznačně špatně označené hybridy: **`goldlewis` (`rushdown → grappler`)**, **`ragna` (`rushdown → footsies`)**, **`rose` (`zoner → counter`)**.
   - Přidán automatický test v `tests/roster-consistency.test.ts` ověřující, že **všech 73 postav má validní explicitní `persona` se skutečnými `signatureKeys`**, každý archetyp leží v pásmu **`9 %–26 %`** a `χ² < 12.59`.
4. **Option B — plnohodnotné mechanické předesignování 5 Custom `rushdown` postav (`2026-12-26`, bez přidání nových postav či portrétů):**
   - **`slayer`** (`GG`): `rushdown` → **`counter`** (Dandy counter-hit upír: při obraně Speciály/Ultra `+1 GRD` + `Ignore Armor`, v Exceedu `+1 POW` a lifesteal po nezomráčeném zásahu; `Dandy Step` `+2 SPD` při obraně; `3× gg_focus, gg_sweep`).
   - **`laura`** (`SF`): `rushdown` → **`grappler`** (Matsuda Jiu-Jitsu klinč grappler: živá Range 1 aura `+1 POW / +1 GRD` + Exceed `Ignore Armor` přes `attackStatModsDynamicRange: true`, `Pull 2` *Thunder Clap*, `Ignore Guard` *Sunset Wheel*, `Pull 1` na *Split River* / *Linear Movement* / `onExceed`).
   - **`johnnycage`** (`MK`): `rushdown` → **`counter`** (Showman counter-puncher: obranné Speciály/Ultra `+1 GRD` / Exceed `+1 ARM, +1 GRD` + Spotlight Gauge/Advantage při Zásahu jak Lícem nahoru, tak při obraně; `Nut Punch` `+2 SPD` reversal; `Rising Shadow` obranný Boost; `3× Focus, Sweep`).
   - **`makoto`** (`BB`): `rushdown` → **`counter`** (Tonfa impact counter-brawler: obranné Speciály/Ultra `+1 ARM, +1 GRD`, v Exceedu `+2 POW` při zásahu bez omráčení přes `attackBeforeHook`, opraveny ADR-0020 Boosty a odstraněno `Ignore Guard` z Astral Heat *Planet Crusher*; `3× Focus, Sweep`).
   - **`juri`** (`SF`): `rushdown` → **`setup`** (Fuha stock setup specialistka: při `≥ 2` uložených Fuha mají Speciály/Ultra `+1 GRD`, mírná kalibrace rychlosti/obrany karet, `3× Cross, Sweep / 1× Assault, Grasp`).

### Co zůstává k hlídání do budoucna
- **`Rushdown` (`13 / 73 = 17.8 %`) a aggro klastr `R+M` (`24 / 73 = 32.9 %`) jsou nyní zcela vyvážené** — Custom roster má dokonce dokonale ploché rozložení (`5 rushdown, 7 counter, 5 grappler, 5 setup, 4 footsies, 3 mixup, 3 zoner`).
- **Volitelná budoucí expanze (`MK` a `BB`):** Pokud se v budoucnu přidají další postavy, nejvhodnější jsou **`Grappler`** v `BB` (`1`) nebo `MK` (`1`) či **`Zoner`** v `MK` (`1`), bez přidávání čistého `Rushdown` v `SF`.
- **`Golden Axe` držet jako kompaktní 4-postavový začátečnický set** (`1.0 ★`).

---

## 2. Metodika a kritický audit `persona.ts` (`73 / 73` explicitně)

Kanonický AI systém v `src/ai/layer3/persona.ts` rozlišuje **7 primárních archetypů (`PersonaStyle`)**:

| Archetyp | Charakteristika v Exceed |
| :--- | :--- |
| **`rushdown`** | Vysoká agrese na `Range 1–2`, rychlé přibližování, řetězení iniciativy a tlaku (`Advantage`, `Close`, Cancel/Exceed burst). |
| **`zoner`** | Kontrola střední až dlouhé vzdálenosti (`Range 2–6+`), projektily, držení odstupu a trestání přiblížení. |
| **`mixup`** | Mobilita, cross-upy (`Advance` za soupeře), teleporty, nepředvídatelné úhly a vysoká rychlost (`SPD`), většinou s nízkou obranou. |
| **`grappler`** | Dominuje na `Range 1–2` (nebo `2–3` přes `Pull`), vysoký `POW` a `ARM`/`GRD`, pomalejší `SPD`, silné `Critical`/throw odměny. |
| **`footsies`** | Vyvážený střední dosah (`Range 1–4`), hra o prostor (spacing), whiff-punish a adaptivní přechod mezi útokem a obranou. |
| **`setup`** | Budování výhody přes více tahů: board tokeny (`Eddie`, `Aegis`, `Lightning Rod`, `Fuha`), Continuous Boost motory/armory, pasti nebo manipulace s balíčkem. |
| **`counter`** | Obranně-reaktivní styl (`defensiveHabit` vysoko), parry/guard/armor okna, trestání soupeřovy iniciativy a trpělivá ekonomika. |

### Provedené opravy `persona` a redesigny v `game/cards.js` (2026-12-25 → 2026-12-26)

| Bojovník | Sezóna | Původní stav | Nová explicitní `persona` | Kritické mechanické odůvodnění |
| :--- | :---: | :---: | :---: | :--- |
| **Bang Shishigami** (`bang`) | BB | *chyběla* (fallback `rushdown`) | **`mixup`** `[1, 3]` (`0.74 / 0.36`) | Ninja s top-2 siftingem, cross-up `Advance 3` / `Close 8 + Advance 1` a `SPD 6–9`; `persona.ts` zachovává bonus na Character Action i pro `mixup`. |
| **Ramlethal Valentine** (`ramlethal`) | GG | *chyběla* (fallback `rushdown`) | **`footsies`** `[2, 4]` (`0.62 / 0.46`) | Midrange šermířka (`{2}` za `+0~1 RNG`, rohové push bonusy); `R1–2 rushdown` zkresloval Student/Warrior AI. |
| **I-No** (`ino`) | GG | *chyběla* (fallback `rushdown`) | **`mixup`** `[1, 3]` (`0.78 / 0.32`) | `{1} Action: Advance 2 + Strike`, `Before: Advance 3`, `Hit: Retreat 3`, `0 GRD` na 5/7 kartách — učebnicový hoverdash cross-up `mixup` (akční bonus zachován). |
| **May** (`may`) | GG | *chyběla* (fallback `rushdown`) | **`rushdown`** `[1, 2]` (`0.78 / 0.36`) | **Záměrně ponechána `rushdown`** (ne `grappler`): `Close 3` *Totsugeki*, `Close 2` *Mr. Dolphin*, `{1}` initiator burst a `SPD 5 (+3)` *Goshogawara* reversal. |
| **Goldlewis Dickinson** (`goldlewis`) | GG | `rushdown` `[1, 3]` | **`grappler`** `[1, 3]` (`0.72 / 0.48`) | 6/10 Behemoth Typhoonů má `SPD 2–3` a masivní `GRD 6 / ARM 3` + `Pull` efekty; odstranění `rushdown` brání Student/Warrior AI honit rychlé wake-upy místo obrněných tradeů. |
| **Ragna the Bloodedge** (`ragna`) | BB | `rushdown` `[1, 2]` | **`footsies`** `[1, 3]` (`0.70 / 0.42`) | All-rounder s `Dead Spike` (`R2–4`), `Blood Scythe` (`GRD 6`), `Gauntlet Hades` (`GRD 4`) a univerzálním lifestealem; `[1, 3]` zahrnuje `Dead Spike`. |
| **Rose** (`rose`) | SF | `zoner` `[2, 5]` | **`counter`** `[2, 5]` (`0.48 / 0.64`) | Její design doc ji přímo definuje jako *Defensive Counter-Controller*; Innate/Exceed dává čistě obranné `+1 ARM / +1 GRD` a 5/7 karet má dosah `R1–2`/`R1–3` včetně `Soul Reflect`. |
| **Slayer** (`slayer`) | GG | `rushdown` `[1, 2]` | **`counter`** `[1, 2]` (`0.54 / 0.66`) | **Option B redesign (2026-12-26):** Obranné Speciály/Ultra `+1 GRD` + `Ignore Armor` (`+1 POW` v Exceedu), lifesteal po obraně bez omráčení, `Dandy Step` `+2 SPD` reversal a `3× gg_focus, gg_sweep`. |
| **Laura** (`laura`) | SF | `rushdown` `[1, 2]` | **`grappler`** `[1, 2]` (`0.68 / 0.48`) | **Option B redesign (2026-12-26):** Dynamická Range 1 aura `+1 POW / +1 GRD` (+ `Ignore Armor` v Exceedu), `Ignore Guard` *Sunset Wheel*, `Pull 2` *Thunder Clap*, `Pull 1` na *Split River* / *Linear Movement* / Exceed. |
| **Johnny Cage** (`johnnycage`) | MK | `rushdown` `[1, 3]` | **`counter`** `[1, 3]` (`0.50 / 0.66`) | **Option B redesign (2026-12-26):** Obranné Speciály/Ultra `+1 GRD` (`+1 ARM, +1 GRD` v Exceedu), Spotlight Gauge/Advantage při Zásahu Lícem nahoru i při obraně, `Nut Punch` `+2 SPD` reversal, `3× Focus, Sweep`. |
| **Makoto Nanaya** (`makoto`) | BB | `rushdown` `[1, 2]` | **`counter`** `[1, 2]` (`0.52 / 0.64`) | **Option B redesign (2026-12-26):** Obranné Speciály/Ultra `+1 ARM, +1 GRD`, v Exceedu `+2 POW` při zásahu bez omráčení (`attackBeforeHook`), 5+ DMG Gauge/Life motor, oprava ADR-0020 Boostů a Astral Heat. |
| **Juri Han** (`juri`) | SF | `rushdown` `[1, 3]` | **`setup`** `[1, 3]` (`0.58 / 0.46`) | **Option B redesign (2026-12-26):** Při `≥ 2` uložených Fuha mají Speciály/Ultra `+1 GRD`, kalibrované rychlosti/obrany karet a `3× Cross, Sweep / 1× Assault, Grasp`. |

---

## 3. Poměr archetypů a statistické vyhodnocení (`N = 73`)

### 3.1 Celkový poměr všech 73 bojovníků (63 původně → 73 po Vlně 1/GA → 73 po Option B)

Teoretický rovnoměrný podíl při 7 archetech je **`14.3 %`** (**`10.43`** bojovníků na archetyp při `N = 73`). Pro bojovou hru typu Exceed to však **není povinný ani nejzdravější cíl** (viz §3.4) — přirozenější jsou vážená pásma (**~15–22 %** proaktivní jádro, **~10–15 %** specialisté), zatímco automatický guardrail v `tests/roster-consistency.test.ts` hlídá **`9 %–26 %`** na archetyp, `R+M ≤ 41 %` a `χ² < 12.59` (`p > 0.05`).

| Archetyp | Původní raw (`N = 63`) | Před Option B (`N = 73`) | Aktuální (`N = 73`) | Podíl (`N = 73`) | Official (41) | Custom (32) | Odchylka od `10.43` | Stav |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`rushdown`** | 23 (`36.5 %`) | 18 (`24.7 %`) | **13** | **17.8 %** | 8 (`19.5 %`) | 5 (`15.6 %`) | +2.6 | **Vyváženo ✅** |
| **`mixup`** | 9 (`14.3 %`) | 11 (`15.1 %`) | **11** | **15.1 %** | 8 (`19.5 %`) | 3 (`9.4 %`) | +0.6 | **Vyváženo ✅** |
| **`zoner`** | 10 (`15.9 %`) | 10 (`13.7 %`) | **10** | **13.7 %** | 7 (`17.1 %`) | 3 (`9.4 %`) | −0.4 | **Vyváženo ✅** |
| **`footsies`** | 6 (`9.5 %`) | 10 (`13.7 %`) | **10** | **13.7 %** | 6 (`14.6 %`) | 4 (`12.5 %`) | −0.4 | **Vyváženo ✅** |
| **`setup`** | 6 (`9.5 %`) | 9 (`12.3 %`) | **10** | **13.7 %** | 5 (`12.2 %`) | 5 (`15.6 %`) | −0.4 | **Vyváženo ✅** |
| **`counter`** | 3 (`4.8 %`) | 7 (`9.6 %`) | **10** | **13.7 %** | 3 (`7.3 %`) | 7 (`21.9 %`) | −0.4 | **Vyváženo ✅** |
| **`grappler`** | 6 (`9.5 %`) | 8 (`11.0 %`) | **9** | **12.3 %** | 4 (`9.8 %`) | 5 (`15.6 %`) | −1.4 | **Vyváženo ✅** |
| **Celkem** | **63** (`χ² = 28.89 ❌`) | **73** (`χ² = 7.45`) | **73** | **100 %** | **41** | **32** | **`χ² = 0.93`** | **Téměř ideální (`p = 0.99 ✅`)** |

### 3.2 Matice `Sezóna × Archetyp` (`N = 73`, 100 % explicitní `persona`)

| Sezóna | Celkem (Off / Cust) | `rushdown` | `zoner` | `mixup` | `grappler` | `footsies` | `setup` | `counter` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Street Fighter (`SF`)** | **26** (12 / 14) | 6 | 4 | 5 | **4** ✅ | 2 | **3** ✅ | 2 |
| **Guilty Gear (`GG`)** | **21** (20 / 1) | 4 | 3 | 3 | 2 | 3 | 3 | **3** ✅ |
| **BlazBlue (`BB`)** | **12** (9 / 3) | 1 | 2 | 2 | 1 | 2 | 2 | **2** ✅ |
| **Mortal Kombat (`MK`)** | **10** (0 / 10) | 2 | 1 | 1 | 1 | 2 | 1 | **2** ✅ |
| **Golden Axe (`GA`, Core 1.0★)** | **4** (0 / 4) | 0 | 0 | 0 | 1 | 1 | 1 | 1 |
| **Celkem** | **73** (41 / 32) | **13** | **10** | **11** | **9** | **10** | **10** | **10** |

### 3.3 Makro-klastry (taktický profil rosteru při `N = 73`)
- **Agresivní close-range (`Rushdown + Mix-Up`):** `24 / 73` (**32.9 %**; pokles z původních `50.8 %` raw a `39.7 %` před Option B; u Custom `8 / 32 = 25.0 %`).
- **Prostor & kontrola (`Zoner + Footsies`):** `20 / 73` (**27.4 %**; u Custom `7 / 32 = 21.9 %`).
- **Taktická / specializovaná osa (`Grappler + Setup + Counter`):** `29 / 73` (**39.7 %**; nárůst z `25.4 %`; u Custom `17 / 32 = 53.1 %`, čímž Custom roster přesně vyvažuje oficiální náklon k `Rushdown + Mix-Up`).

### 3.4 Filozofie rovnováhy: Proč není nutný (ani přirozený) přesně stejný počet archetypů
Těsná blízkost k poměru `1/7` (`χ² = 0.93`) po Option B je užitečný vedlejší výsledek odlehčení přetíženého `Rushdownu`, **nikoli** trvalý cíl, který by bylo nutné silou udržovat u budoucích postav:

1. **Oficiální roster i samotný žánr jsou přirozeně asymetrické:** I **41 oficiálních bojovníků** v Exceed má přirozené rozvrstvení ve prospěch proaktivních stylů (`Rushdown 8, Mix-Up 8, Zoner 7, Footsies 6`) oproti užším specialistům (`Setup 5, Grappler 4, Counter 3`) — stejně jako předlohy *Street Fighter*, *Guilty Gear*, *BlazBlue* a *Mortal Kombat*.
2. **Designový prostor, tempo zápasů a apel na hráče:**
   - *Designový prostor:* Proaktivní archetypy (`Rushdown`, `Mix-Up`, `Footsies`) unesou více mechanicky odlišných sad, aniž by působily jako klony.
   - *Zdraví matchupů a mirrorů:* Příliš mnoho pasivních `Counterů` vytváří pomalé patové duely (*Counter vs. Counter*), příliš mnoho `Grapplerů` činí zápasy extrémně výkyvovými kolem `Range 1` a nadbytek `Setup` postav zbytečně zvyšuje pravidlovou složitost celého rosteru.
   - *Preference hráčů:* Většina hráčů přirozeně sahá po intuitivních proaktivních stylech a specialisty bere jako výraznou protihru či koření.
3. **Vážená zdravá pásma místo matematického `1/7` (`14.3 %`):**
   - **Proaktivní jádro (`rushdown`, `mixup`, `footsies`, `zoner`):** cílové pásmo **~15–22 %** na archetyp.
   - **Specializované styly (`grappler`, `setup`, `counter`):** cílové pásmo **~10–15 %** na archetyp.
   - **Co skutečně hlídat:** Nepotřebujeme rovnat všech 7 přihrádek na stejné číslo — stačí bránit **hladovění** (např. dřívější `3` `Countery` nebo prázdné sezónní buňky a absence začátečnických variant) a **přehušťování / klonování** (`> 26 %` u jednoho archetypu nebo `Rushdown + Mix-Up > 41 %`, což hlídá `tests/roster-consistency.test.ts`).
4. **Kanonická identita má přednost před statistikou:** Redesign 5 postav v Option B dával smysl hlavně proto, že přirozeně odpovídal jejich bojové identitě (Laura jako BJJ klinč grappler, Juri přes zásoby Fuha, Slayer/Makoto/Johnny Cage jako counter-puncher/parry sady) a vyřešil tlačenici v `Rushdownu`. Do budoucna má při návrhu nových postav vést **věrnost postavě, odlišitelnost mechanik a pestrost obtížnosti** uvnitř vážených pásem, nikoli honba za `χ² ≈ 0`.

---

## 4. Historický přehled původních 63 bojovníků podle archetypu *(snapshot 2026-12-24 před Vlnou 1, Golden Axe a auditem `persona`)*

### 4.1 `Rushdown` — 20 efektivně (23 raw)
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Ragna the Bloodedge** (`ragna`) | BB | Official | `R1–2` | `0.78 / 0.35` | Lifesteal brawler / all-rounder |
| **Taokaka** (`taokaka`) | BB | Official | `R1–2` | `0.80 / 0.32` | Skákací `Before: Advance 2` / mix-up |
| **Makoto Nanaya** (`makoto`) | BB | Custom | `R1–2` | `0.80 / 0.34` | 5+ DMG Gauge engine & Overdrive |
| **Ken** (`ken`) | SF | Official | `R1–2` | `0.82 / 0.35` | Agresivní shoto (`Close 1, draw 1`) |
| **Akuma** (`akuma`) | SF | Official | `R1–3` | `0.85 / 0.30` | Skleněné dělo, vzájemný Critical `+POW` |
| **M. Bison** (`mbison`) | SF | Official | `R1–3` | `0.76 / 0.40` | Hand-to-Gauge engine + Ultra rush |
| **Balrog** (`balrog`) | SF | Custom | `R1–2` | `0.80 / 0.44` | Face-down Charge Punch boxer |
| **Juri Han** (`juri`) | SF | Custom | `R1–3` | `0.78 / 0.34` | Fuha resource rushdown + Feng Shui Engine |
| **Rashid** (`rashid`) | SF | Custom | `R1–2` | `0.84 / 0.25` | Whirlwind surfing rushdown / cross-up |
| **Kimberly** (`kimberly`) | SF | Custom | `R1–2` | `0.78 / 0.34` | `+1 SPD` Normals + Shuriken Bomb |
| **Laura** (`laura`) | SF | Custom | `R1–2` | `0.79 / 0.34` | Hybrid **Rushdown / Vortex Grappler** |
| **Sol Badguy** (`sol`) | GG | Official | `R1–2` | `0.84 / 0.34` | Cancel-chain `+POW` brawler |
| **Leo Whitefang** (`leo`) | GG | Official | `R1–3` | `0.78 / 0.36` | Stun-gated free Exceed stance |
| **Giovanna** (`giovanna`) | GG | Official | `R1–2` | `0.80 / 0.34` | Self-refueling `Action: Strike` rushdown |
| **I-No** (`ino`) | GG | Official | `R1–2`* | `0.78 / 0.35`* | `{1} Advance 2 + Strike` *(chybí explicitní `persona`)* |
| **Goldlewis Dickinson** (`goldlewis`) | GG | Official | `R1–3` | `0.72 / 0.48` | Heavy brawler (36 karet, 9-card hand) |
| **Slayer** (`slayer`) | GG | Custom | `R1–2` | `0.78 / 0.36` | Cancel-step counter-hit vampire bruiser |
| **Johnny Cage** (`johnnycage`) | MK | Custom | `R1–3` | `0.70 / 0.34` | Face-up Spotlight rushdown |
| **Liu Kang** (`liukang`) | MK | Custom | `R1–3` | `0.72 / 0.40` | Empowered Normal-Attack rushdown |
| **Baraka** (`baraka`) | MK | Custom | `R1–2` | `0.82 / 0.30` | Armor-piercing bleed shredder |

### 4.2 `Zoner` — 10
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Jin Kisaragi** (`jin`) | BB | Official | `R2–5` | `0.52 / 0.58` | Mid-long control + draw engine |
| **ν-No. 13** (`nu13`) | BB | Official | `R3–6` | `0.52 / 0.55` | Čistý long-range (`{1}` za `+3~4 RNG`) |
| **Guile** (`guile`) | SF | Official | `R2–5` | `0.42 / 0.72` | Defenzivní projectile zoner + Gauge Change Cards |
| **Sagat** (`sagat`) | SF | Official | `R2–5` | `0.55 / 0.58` | Face-up initiative zoner |
| **Dhalsim** (`dhalsim`) | SF | Custom | `R3–6` | `0.45 / 0.62` | `+1~1 RNG` Normals, teleport & deck foresight |
| **F.A.N.G** (`fang`) | SF | Custom | `R2–4` | `0.56 / 0.62` | Hybrid **Trap Zoner / Setup DoT** (`Poison Clouds`) |
| **Rose** (`rose`) | SF | Custom | `R2–5` | `0.48 / 0.62` | Hybrid **Zoner / Counter** (`Soul Barrier` + `Reflect`) |
| **Axl Low** (`axl`) | GG | Official | `R3–6` | `0.48 / 0.60` | `+0~2 RNG` Normals, Range 3–8 kontrola |
| **Testament** (`testament`) | GG | Official | `R3–6` | `0.50 / 0.56` | Mid-long spacing (`Push/Pull 1` na Normals) |
| **Happy Chaos** (`happychaos`) | GG | Official | `R2–5` | `0.62 / 0.42` | Agresivní gunslinger zoner se `sealedCards` municí |

### 4.3 `Mix-Up` — 10 efektivně (9 raw)
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Noel Vermillion** (`noel`) | BB | Official | `R2–4` | `0.68 / 0.40` | `[1]` pro `+1 SPD`, řetězení Boost-Strike |
| **Bang Shishigami** (`bang`) | BB | Official | `R1–3`† | `0.78 / 0.35`* | Top-2 sifting + Overdrive EX *(chybí `persona`, raw `rushdown`)* |
| **Cammy** (`cammy`) | SF | Official | `R1–2` | `0.78 / 0.32` | Pass-through cross-up & range immunity |
| **Vega** (`vega`) | SF | Official | `R1–3` | `0.72 / 0.42` | Wall-edge (`space 1/9`) mobilní dravec |
| **Dan** (`dan`) | SF | Official | `R1–3` | `0.74 / 0.38` | Wild Swing Critical gambler |
| **Blanka** (`blanka`) | SF | Custom | `R1–3` | `0.74 / 0.42` | Cross-up `Surprise Hop` & Range-1 retaliation |
| **Ibuki** (`ibuki`) | SF | Custom | `R1–3` | `0.80 / 0.30` | Hybrid **Mix-Up / Setplay** (Kunai + Horokudama) |
| **Millia Rage** (`millia`) | GG | Official | `R1–2` | `0.76 / 0.35` | Stun-gated 4-option oki vortex |
| **Chipp Zanuff** (`chipp`) | GG | Official | `R1–2` | `0.86 / 0.25` | Hit-and-run glass cannon (`After: ±1`) |
| **Raiden** (`raiden`) | MK | Custom | `R1–3` | `0.64 / 0.36` | Adjacent teleport cross-up + corner-push burn |

### 4.4 `Grappler` — 7 efektivně (6 raw)
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Iron Tager** (`tager`) | BB | Official | `R1–2` | `0.65 / 0.52` | Magnetický `Pull 2`, `selfMoveCap: 2` |
| **Zangief** (`zangief`) | SF | Official | `R1–1` | `0.72 / 0.48` | Range-1 Critical juggernaut |
| **E. Honda** (`ehonda`) | SF | Custom | `R1–2` | `0.76 / 0.56` | Armored sumo + `Edge of the Dohyo` ring-out |
| **Birdie** (`birdie`) | SF | Custom | `R2–3` | `0.64 / 0.56` | Mid-range `R2–3` armored chain grappler |
| **Potemkin** (`potemkin`) | GG | Official | `R1–2` | `0.62 / 0.55` | Promptless `R1` `+POW/+ARM` těžký grappler |
| **May** (`may`) | GG | Official | `R1–2`* | `0.78 / 0.35`* | Heavy anchor brawler *(chybí `persona`, raw `rushdown`)* |
| **Goro** (`goro`) | MK | Custom | `R1–2` | `0.72 / 0.50` | `+1 ARM` Normals, čtyřruký Shokan brute |

### 4.5 `Footsies` — 7 efektivně (6 raw)
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Ryu** (`ryu`) | SF | Official | `R1–4` | `0.58 / 0.55` | Učebnicový all-rounder shoto |
| **Chun-Li** (`chunli`) | SF | Official | `R1–3` | `0.66 / 0.46` | Post-boost Retreat spacing & poke attrition |
| **Ky Kiske** (`ky`) | GG | Official | `R1–3` | `0.60 / 0.52` | Cancel-step midrange duelist |
| **Ramlethal Valentine** (`ramlethal`) | GG | Official | `R2–4`† | `0.78 / 0.35`* | `{2}` za `+1 RNG` midrange *(chybí `persona`, raw `rushdown`)* |
| **Nagoriyuki** (`nagoriyuki`) | GG | Official | `R1–3` | `0.66 / 0.45` | Dlouhé normály + Blood Rage deck-clock |
| **Scorpion** (`scorpion`) | MK | Custom | `R2–4` | `0.62 / 0.38` | Midrange harpooner (`Pull` → draw loop) |
| **Sonya Blade** (`sonya`) | MK | Custom | `R2–4` | `0.64 / 0.42` | `Range 2+` Precision & taktický ústup |

### 4.6 `Setup` — 6
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Platinum the Trinity** (`platinum`) | BB | Official | `R1–3` | `0.56 / 0.50` | Free top-deck Continuous Boost snowball |
| **C. Viper** (`cviper`) | SF | Official | `R1–3` | `0.62 / 0.45` | Continuous Boost → follow-up Strike řetězce |
| **Faust** (`faust`) | GG | Official | `R1–4` | `0.56 / 0.48` | Náhodný top-deck force-boost + Strike |
| **Jack-O** (`jacko`) | GG | Official | `R1–3` | `0.58 / 0.44` | Gauge-as-Armory + škálování dle Boostů ve hře |
| **Zato-1** (`zato1`) | GG | Official | `R2–4` | `0.56 / 0.45` | Puppet token `Eddie` (duální původ dosahu) |
| **Sub-Zero** (`subzero`) | MK | Custom | `R1–3` | `0.56 / 0.44` | Continuous Boost chill aura + `Ice Klone` trap |

### 4.7 `Counter` — 3
| Bojovník (`key`) | Sezóna | Typ | Preferovaný dosah | `agg / def` | Poznámka / sekundární profil |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Hakumen** (`hakumen`) | BB | Official | `R1–3` | `0.45 / 0.78` | 8-Gauge trpělivá ekonomika + Overdrive counter-burst |
| **Anji Mito** (`anji`) | GG | Official | `R1–3` | `0.52 / 0.66` | Set-time `{1}` pro `-1 SPD / +2 GRD (+2 ARM)` |
| **Baiken** (`baiken`) | GG | Official | `R1–3` | `0.66 / 0.52` | Counter-swordmaster, `≤ 3` karet v ruce |

*\* Hodnoty z fallbacku `resolveCharacterPersona()` (chybějící `persona` v `game/cards.js`). † Doporučený efektivní rozsah po doplnění `persona`.*

---

## 5. Stav expanzního plánu (`63 → 73` hotovo, volitelná zúžená Vlna 2 `73 → 77`)

### Co už bylo splněno
- ✅ **Audit `persona` (`73 / 73` explicitně + `tests/roster-consistency.test.ts` guardrail):** Všech 73 postav má validní explicitní `persona`; test hlídá pásmo **`9 %–26 %`**, aggro klastr **`≤ 41 %`** a `χ² < 12.59`.
- ✅ **Vlna 1 (`+6`) + Golden Axe (`+4`):** `Gouken`, `Kenshi`, `Kitana`, `Mai Natsume`, `Urien`, `Rachel Alucard` a začátečnický kvartet `Golden Axe` (`1.0 ★`) uzavřely všechny 4 nulové buňky hlavních sezón i mezeru v obtížnosti specialistů.
- ✅ **Option B (`5` Custom redesignů):** `Slayer`, `Laura`, `Johnny Cage`, `Makoto Nanaya` a `Juri Han` přesunuli těžiště z přehuštěného `Rushdownu` (`18 → 13 = 17.8 %`) do `Counter` (`10`), `Grappler` (`9`) a `Setup` (`10`) při `χ² = 0.93` (`p = 0.99`).

### Aktualizovaná pravidla pro případnou další expanzi
1. **Řídit se váženými pásmy (§3.4), ne rovností `1/7`:** Proaktivní archetypy držet v přirozeně vyšším pásmu (`~15–22 %`) a specialisty v pásmu (`~10–15 %`) při dodržení testových limitů (`9 %–26 %`, `R+M ≤ 41 %`, `χ² < 12.59`).
2. **Priorita pro případné rozšíření (`MK` a `BB`):** Největší sezónní mezery jsou už jen v **`BB` (`12`)** a **`MK` (`10`)** — ideálně **`+1~2 Grappler`** (`Bullet` [BB], `Jax Briggs` [MK]) nebo podle potřeby unikátní mechaniky (`Zoner` / `Setup` / `Footsies`) tam, kde postava přináší nový herní háček bez duplikování stávajících sad.
3. **Vyvažovat i `Archetyp × Play Difficulty`:** U budoucích `Counter` a `Grappler` postav cílit na střední náročnost (`2.5–3.0 ★`) místo dalších `4.0+ ★` zdrojových pastí.
4. **Soulad s pravidly repozitáře (`docs/new-fighter-design-and-portraits-guide.md`):** 30 karet v hlavním balíčku, `3/1` Normal split bez `0`-copy cutů, 6-osý Anti-Clone test.

---

### Vlna 1 — ✅ IMPLEMENTOVÁNO (6 bojovníků, uzavřelo všechny 4 nulové buňky)

| # | Bojovník | Sezóna | Archetyp | Dosah | Normal Split (`3/1`) | Co řeší v rosteru |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| **1** | **Gouken** | SF | **`counter`** | `R2–4` | `3× Focus, Block` / `1× Dive, Assault` | Maže **`SF × Counter = 0`** a **`Custom Counter = 0`** |
| **2** | **Kenshi** | MK | **`counter`** | `R2–4` | `3× Focus, Spike` / `1× Dive, Grasp` | Maže **`MK × Counter = 0`** |
| **3** | **Kitana** | MK | **`zoner`** | `R2–6` | `3× Spike, Cross` / `1× Grasp, Focus` | Maže **`MK × Zoner = 0`** |
| **4** | **Mai Natsume** | BB | **`footsies`** | `R2–4` | `3× Cross, Sweep` / `1× Block, Grasp` | Maže **`BB × Footsies = 0`** (+ první kopiník v celé hře) |
| **5** | **Urien** | SF | **`setup`** | `R1–4` | `3× Focus, Sweep` / `1× Cross, Dive` | První **`Custom SF Setup`** (doplňuje jedinou `C. Viper`) |
| **6** | **Rachel Alucard** | BB | **`setup`** | `R2–5` | `3× Cross, Focus` / `1× Grasp, Dive` | První **`Custom BB Setup`** (posiluje `Setup` i `BB`) |

#### Detailní návrh Vlny 1 (mechaniky & Anti-Clone odlišení)

1. **Gouken (`SF` · `Counter` · Exceed `3G`)**
   - **Jádro mechaniky (*Kongoshin* & *Denjin*):** Při obraně (když nezačíná Strike) získává jeho obranný útok nebo `Block` protiúderný bonus (*Kongoshin*: pokud není Stunned a soupeř zasáhl, způsobí **1–2 Life Loss** nebo získá `+1 Gauge` / `Advantage`). V Exceedu odemyká nabíjený *Denjin Hadoken* (`Critical` dává `Ignore Guard` + `Push 2`).
   - **Odlišení (vs. `Ryu`, `Rose`, `Anji`):** Na rozdíl od *Ryua* nebojuje o agresivní střední tempo; na rozdíl od *Rose* (která hlavně neguje projektily na `R4+`) trestá kontaktní i střední výpady přes *Kongoshin* parry bez pálení Force jako *Anji*.
   - **Vizuální silueta:** Mohutný bělovousý mistr s modlitebními korály kolem krku, bez rukávů, modrá *Denjin* blesková aura (SF4 kánon).

2. **Kenshi (`MK` · `Counter` · Exceed `3G` · Fatality `≤ 7` Life)**
   - **Jádro mechaniky (*Sento Telekinetic Riposte*):** Při obraně na `Range 2–4` má `+1 SPD, +1 ARM` (v Exceedu i `Hit: Push 1`). Speciálka *Blade Reflect* poskytuje `Range 3+` projectile-counter (odráží dmg zpět jako Life Loss). Fatality: *Telekinetic Shred* (`R2–4`, `2G`).
   - **Odlišení (vs. `Hakumen`, `Scorpion`, `Baiken`):** Nemá 8-Gauge hodiny jako *Hakumen* ani low-hand trest jako *Baiken*; je to první *telekinetický* mid-range counter se `FINISH HIM!` tlakem.
   - **Vizuální silueta:** Červená páska přes oči, černočervená zbroj a levitující katana *Sento* s azurovou duchovní aurou.

3. **Kitana (`MK` · `Zoner` · Exceed `3G` · Fatality `≤ 7` Life)**
   - **Jádro mechaniky (*Edenian Steel Fans*):** *Fan Toss* (`R2–6`) s recyklací/draw na zásah z dálky; *Fan Lift* jako anti-approach kontrola (zastaví soupeřův `Before: Advance/Close` a dá `Advantage`); Exceed přidává `+1 POW` na `Range 3+` a volitelný `Retreat 1` po zásahu. Fatality: *Royal Decapitation* (`R2–4`, `2G`).
   - **Odlišení (vs. `Guile`, `Dhalsim`, `Axl`):** Na rozdíl od *Dhalsima* a *Axla* si **nedeformuje Normals** (nemá fatální `Range 1` deadzone) a místo `Change Cards` ekonomiky (*Guile*) staví na rychlé `Fan Toss` + `Fan Lift` pastičce a Fatality finišeru.
   - **Vizuální silueta:** Královská modrá a ocelové rozvinuté vějíře s ostrými čepelemi.

4. **Mai Natsume (`BB` · `Footsies` · Exceed `3G` · Overdrive + Astral Heat)**
   - **Jádro mechaniky (*Gallia Sphyra* Tip Spacing):** Její kopí odměňuje přesný hrot na **`Range 2–3`** (`+1 POW` při iniciaci na `R2–3`; v Exceedu `+1 POW, +1 SPD` a `Hit: Push or Pull 1`). *Overdrive* na začátku tahu umožní volitelný `Move 1` pro dokonalé udržení sweet-spotu `R2–3`. Astral Heat: *Himeyuri* (`R2–4`).
   - **Odlišení (vs. `Ky`, `Ramlethal`, `Jin`):** Žádné projektily jako *Jin*, žádné `{2}` prodlužování jako *Ramlethal* — čistý *sweet-spot* kopinický spacing s Overdrive mikro-pohybem.
   - **Vizuální silueta:** Dlouhé bílo-modré kopí *Gallia Sphyra* a plášť — první čistý polearm bojovník v celém 75-postavovém rosteru.

5. **Urien (`SF` · `Setup` · Exceed `4G`)**
   - **Jádro mechaniky (*Aegis Reflector*):** Umisťuje na vybrané pole arény zrcadlovou bariéru (1 neblokující board token, max 1; v Exceedu až 2). Soupeř zatlačený (`Push/Pull`) přes nebo na pole *Aegis Reflectoru* utrpí **2 Life Loss** a token zmizí; navíc bariéra dává Urienovi `+1 POW` při útoku přes ni.
   - **Odlišení (vs. `F.A.N.G`, `Zato-1`, `C. Viper`):** Na rozdíl od *F.A.N.G* nejde o postupný jed, ale o **kolizní odrazovou klec** kombinující `Push`/`Pull` (Chariot Tackle, Metallic Sphere) s tvrdým damage burstem.
   - **Vizuální silueta:** Monumentální bronzový titán v bílém bederním rouchu (SF3 kánon) se zlatým zrcadlovým štítem *Aegis*.

6. **Rachel Alucard (`BB` · `Setup` · Exceed `3G` · Overdrive + Astral Heat)**
   - **Jádro mechaniky (*Silpheed Wind* & *Lightning Rods*):** Pokládá na pole arény token *Lightning Rod* (max 2) a disponuje akcí *Silpheed* (posun soupeře nebo sebe o 1 pole — v Exceedu dává bonus při zásahu poblíž bleskosvodu). *Overdrive* zdarma pokládá nový *Lightning Rod* nebo dobírá kartu. Astral Heat: *Clownish Calendula*.
   - **Odlišení (vs. `Platinum`, `Jack-O`, `Rashid`):** Na rozdíl od *Rashida* (který po větru surfuje do close-range rushdownu) Rachel **kontroluje arénu z dálky (`R2–5`)** a odpálením bleskosvodů trestá pohyb soupeře.
   - **Vizuální silueta:** Gotická upíří aristokratka s paraplíčkem *Nago* a fialovo-zlatými blesky.

---

### Vlna 2 — Vyrovnávacích 6 bojovníků (plné dotažení archetypů i sezón)

| # | Bojovník | Sezóna | Archetyp | Dosah | Normal Split (`3/1`) | Co řeší v rosteru |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| **7** | **Azrael** | BB | **`counter`** | `R1–3` | `3× Focus, Sweep` / `1× Cross, Dive` | Druhý **`BB Counter`** (`Counter`: `5 → 6`) |
| **8** | **Jade** | MK | **`counter`** | `R2–4` | `3× Focus, Spike` / `1× Grasp, Assault` | Anti-zoner **`MK Counter`** (`Counter`: `6 → 7`) |
| **9** | **Bedman?** | GG | **`setup`** | `R1–4` | `3× gg_focus, gg_sweep` / `1× gg_cross, gg_grasp` | Druhý **`Custom GG`** & **`Setup` (`8 → 9`)** |
| **10** | **Johnny** | GG | **`footsies`** | `R2–4` | `3× gg_spike, gg_cross` / `1× gg_block, gg_grasp` | Třetí **`Custom GG`** & **`Footsies` (`8 → 9`)** |
| **11** | **Bullet** | BB | **`grappler`** | `R1–2` | `3× Grasp, Assault` / `1× Block, Spike` | Mobilní **`BB Grappler`** (`Grappler`: `7 → 8`) |
| **12** | **Jax Briggs** | MK | **`grappler`** | `R1–2` | `3× Grasp, Focus` / `1× Cross, Dive` | Druhý **`MK Grappler`** (`Grappler`: `8 → 9`, MK → 12!) |

#### Detailní návrh Vlny 2 (mechaniky & Anti-Clone odlišení)

7. **Azrael (`BB` · `Counter` · Exceed `4G` · Overdrive + Astral Heat)**
   - **Jádro mechaniky (*Growler Field* & *Weakpoint*):** Obranný Absorb (*Growler Field*) neguje soupeřův projektil/zásah a nabije Azraelovi žeton *Phalanx* (nebo aplikuje *Weakpoint* — příští Azraelův Strike získá `Ignore Armor, Ignore Guard` a `+2 POW`). *Overdrive* přidává `+1 ARM` a odemyká drtivé protiúdery. Astral Heat: *Patriot Apocalypse*.
   - **Odlišení (vs. `Hakumen`, `Potemkin`):** Těžký agresivnější counter-brawler, který trestá projektily přímým nabitím „odvetného děla“.

8. **Jade (`MK` · `Counter` · Exceed `3G` · Fatality `≤ 6` Life)**
   - **Jádro mechaniky (*Dodging Shadows*):** Kontinuální Boosty a Exceed jí dávají **imunitu proti útokům z `Range 3+`** (anti-zoner counter!), zatímco její dlouhá hůl Bo trestá na `Range 2–3` s vysokou `GRD` a *Shadow Kick* protiúdery. Fatality: *Staff Impale* (`R1–3`, `2G`).
   - **Odlišení (vs. `Kenshi`, `Rose`):** Zatímco *Kenshi* bojuje telekinezí a odrazem, *Jade* aktivně prochází skrz projektily (*Dodging Shadows*) a dominuje v anti-zoner zápasech.

9. **Bedman? (`GG` · `Setup` · Exceed `3G` · GGST Cancel)**
   - **Jádro mechaniky (*Error 6E*):** Každý zahraný Special uloží do stavu „čekající Error“, který se spustí jako bonusový efekt při příštím Cancelu nebo na konci následujícího tahu (`malfunction` výbuch, posun nebo `+POW`). Perfektně využívá sezónní **GGST Cancel** zcela jinak než *Jack-O*, *Zato-1* i *Faust*.
   - **Odlišení:** Unikátní *delayed-trigger* rytmus a masivní mechanická silueta oživlé postele.

10. **Johnny (`GG` · `Footsies` · Exceed `3G` · GGST Cancel)**
    - **Jádro mechaniky (*Mist Finer* & *Deal* karty):** Položená karta (*Deal* Continuous Boost) mění jeho `Range 2–4` sek *Mist Finer* v bleskově rychlý whiff-punish (`+2 SPD` nebo `Guard Break`), přičemž GGST Cancel umožňuje plynulé přechody mezi hody karet a seky.
    - **Odlišení (vs. `Ky`, `Nagoriyuki`, `Ramlethal`):** Středně-vzdálený *iaijutsu* footsies specialista s výraznou pirátsko-kovbojskou siluetou.

11. **Bullet (`BB` · `Grappler` · Exceed `3G` · Overdrive + Astral Heat)**
    - **Jádro mechaniky (*Heat-Up* 0→2):** Rychlý, neobrněný grappler (`0` ARM na většině karet!), který každým zasaženým úchopem (*Lock-On*, *Cutting Shear*) zvyšuje svůj **Heat Level** (`+1 POW` / odemčené `Ignore Guard` efekty). *Overdrive* ji okamžitě nastaví na *Max Heat*. Astral Heat: *Blackout*.
    - **Odlišení (vs. `Iron Tager`, `Zangief`, `Goro`):** Pravý opak pomalého magnetického tanku *Tagera* — první **vysoko-tempový Heat-Up grappler** v celé hře!

12. **Jax Briggs (`MK` · `Grappler` · Exceed `3G` · Fatality `≤ 7` Life)**
    - **Jádro mechaniky (*Bionic Heat-Up* & *Ground Pound*):** Kombinuje blízké řetězené úchopy (*Gotcha Grab*, *Quad Slam*) s anti-zoner otřesem *Ground Pound* (`R2–6`, nízký dmg, ale `Hit: Pull 2` / `Opponent discards 1`), který nutí zonery k pohybu. Fatality: *Head Clap* (`R1`, `2G`).
    - **Odlišení (vs. `Goro`, `E. Honda`, `Birdie`):** Na rozdíl od *Gora* nemá `+1 ARM` na Normals ani teleport — místo toho kombinuje anti-kiting *Ground Pound* a *Gotcha Grab* stupňování poškození.

---

### Alternativní / bonusoví kandidáti (pokud preferujete jinou franšízu nebo postavu)
- **Street Fighter:** **Q** nebo **Marisa** (`Counter` — pokud chcete 2. SF Counter), **Menat** (`Setup` — Soul Sphere alternativa k Urienovi), **Karin Kanzuki** nebo **Fei Long** (`Footsies` — pokud chcete prvního Custom SF Footsies).
- **Mortal Kombat:** **Cyrax** (`Setup` — bomby a síť jako alternativa k 2. MK Counteru), **Shang Tsung** (`Setup` / `Zoner` — Soul Steal), **Nightwolf** (`Counter`).
- **BlazBlue:** **Es** (`Footsies` — alternativa k Mai Natsume), **Kagura Mutsuki** (`Counter` — alternativa k Azraelovi), **Kokonoe** (`Setup` — gravitační pasti).
- **Guilty Gear Strive:** **Venom** (`Setup` — biliárové koule), **Dizzy** (`Zoner` / `Setup`), **Bridget** (`Footsies` / `Mix-Up`).

---

## 6. Porovnání „Před vs. Po Option B vs. Volitelné rozšíření“ (`63 → 73 → 75`)

### 6.1 Distribuce archetypů (vše explicitní `persona`)

| Archetyp | Výchozí raw (`N = 63`) | Před Option B (`N = 73`) | **Aktuální po Option B (`N = 73`) ✅** | Volitelné `+2 Grappler` (`N = 75`) | Custom (`22 → 32 → 34`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`rushdown`** | 23 (`36.5 %`) | 18 (`24.7 %`) | **13 (`17.8 %`)** | 13 (`17.3 %`) | `10 → 5 → 5` (`14.7 %`) |
| **`mixup`** | 9 (`14.3 %`) | 11 (`15.1 %`) | **11 (`15.1 %`)** | 11 (`14.7 %`) | `3 → 3 → 3` (`8.8 %`) |
| **`zoner`** | 10 (`15.9 %`) | 10 (`13.7 %`) | **10 (`13.7 %`)** | 10 (`13.3 %`) | `3 → 3 → 3` (`8.8 %`) |
| **`footsies`** | 6 (`9.5 %`) | 10 (`13.7 %`) | **10 (`13.7 %`)** | 10 (`13.3 %`) | `2 → 4 → 4` (`11.8 %`) |
| **`setup`** | 6 (`9.5 %`) | 9 (`12.3 %`) | **10 (`13.7 %`)** | 10 (`13.3 %`) | `1 → 5 → 5` (`14.7 %`) |
| **`counter`** | 3 (`4.8 %`) | 7 (`9.6 %`) | **10 (`13.7 %`)** | 10 (`13.3 %`) | `0 → 7 → 7` (`20.6 %`) |
| **`grappler`** | 6 (`9.5 %`) | 8 (`11.0 %`) | **9 (`12.3 %`)** | **11 (`14.7 %`)** | `3 → 5 → 7` (`20.6 %`) |
| **Chi-kvadrát (`χ²`, `df=6`)** | `28.89` *(p < 0.01 ❌)* | `7.45` *(p = 0.28 ✅)* | **`0.93` *(p = 0.99 ✅)*** | **`0.69` *(p = 0.99 ✅)*** | — |
| **Aggro klastr (`R + M`)** | `50.8 %` | `39.7 %` | **`32.9 %`** | **`32.0 %`** | `59.1 % → 25.0 % → 23.5 %` |

---

## 7. Aktuální stav kroků

1. ✅ **Hotovo — Hygiene & kritický audit `persona`:** Všech `73` postav v `game/cards.js` má explicitní `persona` (`bang`, `may`, `ramlethal`, `ino` doplněny; `goldlewis → grappler`, `ragna → footsies`, `rose → counter`), hlídáno trvalým testem v `tests/roster-consistency.test.ts`.
2. ✅ **Hotovo — Vlna 1 (`+6`) + Golden Axe (`+4`) + Option B (`5` redesignů):** Všech `28` buněk v matici `4 hlavní sezóny × 7 archetypů` je obsazeno, `Rushdown` klesl na `17.8 %`, `χ² = 0.93` (`p = 0.99`).
3. **Zásada pro další vývoj:** Nesnažit se o nucenou `1/7` paritu (`14.3 %`) — držet proaktivní archetypy v pásmu **~15–22 %** a specialisty v pásmu **~10–15 %** a nechávat vést **kanonickou identitu a herní jedinečnost** (případné další přírůstky směrovat prioritně do méně početných sezón `MK` / `BB`, např. `Bullet` nebo `Jax Briggs`).
4. **Ověření každého nového bojovníka:** `npm test` (včetně persona/balance guardrailu v `tests/roster-consistency.test.ts`) + `Balance Gauntlet` (`node scripts/benchmark-ai.mjs --mode=balance --fighters=<key> --runs=5 --rollouts=64`, cíl `40 %–60 %` WR, `0` illegal fallbacks).

---

## 8. Návrh expanze *Final Fight* (`+9`) & *Streets of Rage* (`+10`) (`N = 73 → 92`, pouze design MD)

Kompletní kartové a mechanické specifikace všech **19** postav z příručky `Final_Fight___Streets_of_Rage_Guide_8eb04603.md` byly zpracovány do dvou samostatných návrhových dokumentů:
- **[`docs/final-fight-characters-design.md`](./final-fight-characters-design.md)** (`9` postav, Core Exceed pravidla, komplexita **`1.5 ★½ – 2.0 ★★`** na úrovni Ryua): `Mike Haggar` (`grappler`), `Cody Travers` (`footsies`), `Guy` (`rushdown`), `Maki Genryusai` (`mixup`), `Poison` (`zoner`), `Andore / Hugo` (`grappler`), `Abigail` (`setup`), `Sodom` (`footsies`), `Belger` (`zoner`).
- **[`docs/streets-of-rage-characters-design.md`](./streets-of-rage-characters-design.md)** (`10` postav, hlubší *SoR 2–4* mechaniky, komplexita **`2.0 ★★ – 3.5 ★★★½`**): `Axel Stone` (`rushdown`), `Blaze Fielding` (`footsies`), `Adam Hunter` (`counter`), `Max Thunder` (`grappler`), `Eddie "Skate" Hunter` (`mixup`), `Roo (Victy)` (`mixup`), `Ash` (`rushdown`), `Mr. X` (`setup`), `Shiva` (`counter`), `Electra` (`zoner`).

### Dodržení doporučeného poměru archetypů (`+19` samostatně i při `N = 92`)

| Archetyp | Aktuální (`N = 73`) | Final Fight (`9`) | Streets of Rage (`10`) | Vlna FF+SoR (`19`) | Po implementaci (`N = 92`) | Cílové pásmo (§3.4) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`rushdown`** | 13 (`17.8 %`) | 1 (`guy`) | 2 (`axel`, `ash`) | **3 (`15.8 %`)** | **16 (`17.4 %`)** | ~15–22 % ✅ |
| **`mixup`** | 11 (`15.1 %`) | 1 (`maki`) | 2 (`skate`, `roo`) | **3 (`15.8 %`)** | **14 (`15.2 %`)** | ~15–22 % ✅ |
| **`footsies`** | 10 (`13.7 %`) | 2 (`cody`, `sodom`) | 1 (`blaze`) | **3 (`15.8 %`)** | **13 (`14.1 %`)** | ~15–22 % ✅ |
| **`zoner`** | 10 (`13.7 %`) | 2 (`poison`, `belger`) | 1 (`electra`) | **3 (`15.8 %`)** | **13 (`14.1 %`)** | ~15–22 % ✅ |
| **`grappler`** | 9 (`12.3 %`) | 2 (`haggar`, `hugo`) | 1 (`maxthunder`) | **3 (`15.8 %`)** | **12 (`13.0 %`)** | ~10–15 % ✅ |
| **`setup`** | 10 (`13.7 %`) | 1 (`abigail`) | 1 (`mrx`) | **2 (`10.5 %`)** | **12 (`13.0 %`)** | ~10–15 % ✅ |
| **`counter`** | 10 (`13.7 %`) | 0 | 2 (`adam`, `shiva`) | **2 (`10.5 %`)** | **12 (`13.0 %`)** | ~10–15 % ✅ |
| **Souhrn / Kontrola** | `χ² = 0.93` | **9** | **10** | **`R+M = 31.6 %`** | **`χ² = 0.98` (`p = 0.99`), `R+M = 32.6 %`** | `9–26 %`, `R+M ≤ 41 %`, `Cust R ≤ 32 %` (`15.7 %`) ✅ |

- **Bonus Crossover Box (`+2`: `Rolento` [FF `setup`] + `Jet` [SoR `zoner`], inspirováno `Exceed_Crossover_Box_43514ea0.md`):** Při zahrnutí obou bonusových postav (`N = 73 → 94`) klesne **`χ²` ještě níž na `0.87` (`p = 0.99`)** (`zoner 14 = 14.9 %`, `setup 13 = 13.8 %`, `R+M = 31.9 %`, `Cust R = 15.1 %`), a oba dokumenty přebírají klíčové mechanické nápady (*Haggar* corner-herding & *Mega Crash*, *Poison* `±1 RNG` shift, *Max Thunder* Green-Health bank + *Iron Curtain*, *Mr. X* dvoufázový *The Throne → Off the Throne*, a volitelný režim *Street Drops*).

