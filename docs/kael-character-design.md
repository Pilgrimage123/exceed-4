# Kael — Návrh nejjednoduššího začátečnického bojovníka (Core Exceed / bez sezóny)

**Datum:** 2026-12-25  
**Klíč:** `kael` (`isCustom: true`, `isCore: true`, `isStreetFighter: false`, `isMortalKombat: false`, bez `overdrive`, standardní `NORMALS`)  
**Sezóna / Sezónní mechanika:** **Žádná (Core Exceed)** — žádné *Critical*, žádné *Cancel*, žádné *Overdrive / Astral Heat*, žádné *Fatality*. Pouze čistá základní smyčka Exceedu (`Move / Strike / Prepare / Change Cards / Boost / Exceed`).  
**Archetyp:** **`footsies`** (čistý střední dosah / All-Rounder, `preferredRanges: [1, 3]`, `aggression: 0.60`, `defensiveHabit: 0.52`) — zároveň pomáhá vyrovnávat podstav `footsies` v rosteru (`docs/roster-archetype-balance-analysis.md`).  
**Balíček:** Striktně **30 karet** — standardní **`2×8` Normals (`16`)** + `5` unikátních Specials (`×2 = 10`) + `2` unikátní Ultras (`×2 = 4`).  
**Exceed Cost:** **`3` Gauge**  
**Cílové hodnocení (`fighter_rating.md`):**
- **Mechanical Complexity:** **`1.0 ★`** *(nejnižší v celé hře — 0 vlastních zón, 0 tokenů, 0 sezónních mechanik, 0 Character Action tlačítek, **0 vlastních interaktivních promptů**)*
- **Play Difficulty:** **`1.0 ★`** *(nejpřístupnější pilotování v celé hře — 0 rozsahových slepých míst, 0 sebe-poškození, 0 pastí na ekonomiku ruky, automatická ochrana před deck-outem)*
- **Status / Reuse Note (2026-12-26):** Kael je prozatím ponechán jako referenční návrh (neimplementován); jednotlivé části jeho návrhu (karty, statové profily, zero-prompt pasivní vzorce) lze v budoucnu znovu použít pro nové tematické bojovníky.

---

## 1. Designová filozofie: „Čistá učebnice Exceedu“

Cílem **Kaela** (*Potulný mistr arény / Core Fundamentals Duelist*) je být **absolutně prvním bojovníkem, po kterém nový hráč sáhne** — ještě jednodušším než `Ryu` (`1.5 / 1.5`, má *Critical* a recyklaci *Hadokenu*), `Potemkin` (`1.5 / 1.5`, má GGST *Cancel* a úzký Range 1) nebo `Giovanna` (`1.5 / 1.5`, má GGST *Cancel* a placenou Exceeded Action).

### Pět zásad návrhu
1. **Žádná sezónní mechanika, žádné dodatečné volby:** Hráč se učí čistě základní pravidla Exceedu (`Range`, `Power`, `Speed`, `Armor`, `Guard`, `Stun`, `Before / Hit`, `Advantage`, `Push / Close`, `Boost`, `Gauge`, `Exceed`).
2. **Standardní `2×8` Normals (`NORMALS`):** Záměrně nepoužívá `3/1` split, aby si začátečník osvojil přesnou základní Speed Ladder (`0–7`: *Block → Grasp*) a pravděpodobnosti EX párů.
3. **Automatická (zero-prompt) unikátní schopnost, která učí to nejdůležitější pravidlo:** *Vyhni se Stunu (`Damage > Guard`) a udržíš si karty v ruce.*
4. **Kompenzace absence sezónní mechaniky bez „power creepu“:** Protože Kael nemá Critical/Cancel/Overdrive/Fatality, jeho 7 karet má čisté, poctivé základní staty (bez „daně za Critical/Cancel“) a v Exceedu dostává jasný, srozumitelný upgrade na Specials/Ultras (`+1 POW, +1 GRD`).
5. **Plná konkurenceschopnost i zábava (cíl `40 %–60 %` WR v Balance Gauntletu):** Žádná karta není autopilotní tlačítko, každý Special/Ultra učí jednu konkrétní taktickou situaci v Exceedu.

---

## 2. Schopnosti postavy (Innate & Exceeded)

### Innate (`Normal Form` — *Rozvaha / Composure*)
> **After a Strike, if you were not Stunned and have 5 or fewer cards in hand, draw 1 card.**  
> *(Po skončení Strike, pokud jsi nebyl Omráčen a máš v ruce 5 nebo méně karet, dober 1 kartu.)*

- **Proč je to pro začátečníka dokonalé:**
  - **100 % automatické:** Nulové prompty, nulové klikání navíc, nulová šance zapomenout na schopnost.
  - **Učí klíčové pravidlo Exceedu:** Nový hráč okamžitě vidí praktickou odměnu za to, že vyhrál `Speed`, nebo že se bránil kartou s dostatečným `Guard`/`Armor` (*Focus*, *Sweep*, *Block*, *Iron Stance*) a nebyl Stunned.
  - **Ochrana před vyschnutím ruky i před deck-outem:** Začátečníci často utratí ruku za `Move` a `Boost` — Kael jim ruku plynule doplňuje. Díky stropu **`≤ 5 karet v ruce`** se ale dobírání samo zastaví, takže si hráč (ani AI) omylem nevyprázdní balíček do prohry na 2. Reshuffle.
  - **Nerozbíjí Normals:** Nemění `POW` ani `SPD` základních 8 Normals, takže všechny standardní tabulky a protihra soupeře zůstávají férové.

### Exceeded (`3` Gauge — *Mistrovství / Mastery*)
> **When you Exceed, draw 1 card and gain 2 Life.**  
> **Your Special and Ultra Attacks have `+1 POW` and `+1 GRD`.**  
> **After a Strike, if you were not Stunned and have 5 or fewer cards in hand, draw 1 card.**  
> *(Při Exceedu dober 1 kartu a získej 2 Životy. Tvé Special a Ultra útoky mají `+1 POW` a `+1 GRD`. Po Strike, pokud jsi nebyl Omráčen a máš v ruce ≤ 5 karet, dober 1 kartu.)*

- **Proč `3` Gauge a tento efekt:**
  - Okamžitá, hmatatelná a bezpromptová odměna za nasbírání 3 Gauge (`+1 karta, +2 Life`).
  - `+1 POW, +1 GRD` platí **jen pro Specials a Ultras** — nikdy nerozbije hranice Normals (např. *Sweep* zůstává na 6 POW, *Assault* na 4 POW), ale znatelně zvedne Kaelův tlak v druhé polovině zápasu a usnadní mu ne-Stunnutí pro *Composure* dobírání.

---

## 3. Kompletní sada 7 unikátních karet (5 Specials + 2 Ultras)

Každá ze 7 karet učí **jeden základní pilíř Exceedu** a má **0 interaktivních voleb (promptů)** — veškerý pohyb je deterministický (`Close N`, `Push N`).

| # | Karta | Typ | Cena | Dosah | POW / SPD / ARM / GRD | Efekt útoku (Strike) | Boost | Jaký pilíř Exceedu karta učí |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| **1** | **Step Jab** | Special | — | `1–2` | `4 / 5 / 0 / 0` | `Before: Close 1. Hit: Gain Advantage.` | `0F [+] +1 SPD.` | **Rychlost (`SPD`), `Before: Close` a `Advantage`** (rychlý iniciátor ze vzdálenosti 1–3) |
| **2** | **Iron Stance** | Special | — | `1–2` | `4 / 2 / 2 / 5` | `You cannot be Pushed or Pulled.` | `0F [+] +1 ARM, +2 GRD.` | **Obrana (`ARM` + `GRD`)** — ustojí těžký zásah bez Stunu a spustí *Composure* draw |
| **3** | **Breaker Palm** | Special | — | `1–2` | `5 / 3 / 0 / 3` | `Ignore Armor. Hit: Push 2.` | `1F [+] +2 POW.` | **`Ignore Armor` a odtlačení (`Push`)** — odpověď na *Block/Focus*/Armored soupeře |
| **4** | **Force Wave** | Special | — | `2–5` | `3 / 4 / 0 / 0` | `Hit: Push 1.` | `0F [+] +0~1 RNG, +1 POW.` | **Dálkový útok (`RNG`)** a prodlužování dosahu přes Boost |
| **5** | **Rising Counter** | Special | — | `1–2` | `4 / 4 / 0 / 2` | `If the opponent initiated, +2 SPD.` | `0F Add this card to your Gauge.` | **Obranný Reversal (`SPD 6` při obraně)** & **Boost přímo do Gauge** pro rychlý Exceed |
| **6** | **Tempest Flurry** | Ultra | `2G` | `1–2` | `5 / 5 / 0 / 2` | `Before: Close 2. Hit: Gain Advantage.` | `0F Close 2, then Strike.` | **Dostupná `2G` tempo Ultra** (dosáhne až z `R4`) & **okamžitý Strike Boost** |
| **7** | **Grand Impact** | Ultra | `3G` | `1–3` | `6 / 4 / 1 / 4` | `Ignore Guard. Hit: Push 2.` | `1F [+] +2 POW, +1 SPD.` | **Těžká `3G` finišovací Ultra** & **`Ignore Guard`** (zaručený Stun i proti vysokému Guardu) |

---

## 4. Statistický a bilanční audit (Pre-Implementation Check)

### 4.1 Souhrnné statistiky (7 unikátních karet)
- **`avgPow`:** **`4.43`** (v Exceedu `5.43` na Specials/Ultras) — přesně uprostřed zdravého Balance Gauntlet pásma (`4.1–4.7`).
- **`avgSpd`:** **`3.86`** (max `5`, obranně `6` na *Rising Counter*) — férová iniciativa, nekrade identitu rychlým rushdownům (`4.7–5.1`).
- **`avgArm`:** **`0.43`** (`2/7` karet: *Iron Stance* `2`, *Grand Impact* `1`).
- **`avgGrd`:** **`2.29`** (`5/7` karet s `GRD ≥ 2`, max `5`) — podporuje obrannou stabilitu bez neprostupné zdi.
- **Pokrytí dosahu (Range Coverage):**
  - `R1`: **6** karet · `R2`: **7** karet *(sweet spot `R2`)* · `R3`: **2** karty (+ *Step Jab* `Close 1` a *Tempest Flurry* `Close 2`) · `R4`: **1** karta (+ *Tempest Flurry* `Close 2`) · `R5`: **1** karta.
  - **0 rozsahových slepých míst** (na rozdíl od *Dhalsima* nebo *Axla*).

### 4.2 Audit klíčových slov a interaktivní zátěže
- `Ignore Armor`: **1×** (*Breaker Palm*) · `Ignore Guard`: **1×** (*Grand Impact*, `3G`) · `Stun Immunity`: **0×** · `Force Cost` na útoku: **0×**.
- **Počet vlastních promptů:** **`0`** (žádný `direction`, `teleport`, `deck_look`, `setTimeOption`, `optionalForceSpend`, `Critical`, `Cancel`, ani `Character Action`).
- **Kontrola protihry (Adversarial Red Team):**
  - *Jak porazit Kaela?* Vysokým `POW` + rychlostí (Stunneš ho dřív, než zaútočí → vypneš mu *Composure* dobírání) nebo dlouhým zoningem na `R6+` (kde má jen slabší *Force Wave* `R2–5` a musí platit Force za `Close`).
  - *Proč nemá autopilot tlačítko?* *Step Jab* (`0 GRD`) prohrává s *Focus* a rychlými reversaly; *Iron Stance* (`SPD 2`) prohrává se *Spike*; *Tempest Flurry* (`2G`, `5 POW`) neomráčí *Sweep* ani *Focus* bez Exceedu/Boostu; *Rising Counter* je silný jen v obraně (`+2 SPD`), v útoku láká jako `0F → Gauge` Boost.

### 4.3 Anti-Clone odlišení od nejbližších začátečnických peerů
| Osa | **Kael** (`Core`) | **Ryu** (`SF`) | **Potemkin** (`GG`) | **Giovanna** (`GG`) |
| :--- | :--- | :--- | :--- | :--- |
| **Sezónní mechanika** | **Žádná (Core)** | Critical (`1G`) | Cancel (`1G`) | Cancel (`1G`) |
| **Innate smyčka** | Automatický draw po ne-Stunnutém Strike (`≤ 5` karet) | `Action: Move 1` | `+1 POW/+1 ARM` při iniciaci na `R1` | `Action: Strike` s `Hit: Draw 1` |
| **Optimální dosah** | `R1–3` (peak `R2`, čisté Footsies) | `R1–4` (Shoto) | `R1` (těžký Grappler) | `R1–2` (Rushdown) |
| **Vlastní prompty** | **`0`** | `2` (Move směr, Hadoken recycle, Critical) | `2` (GG Cancel, Boost volby) | `3` (Action, Exceed hand→Gauge, Cancel) |

---

## 5. Vizuální identita (pro budoucí portrét dle `docs/new-fighter-design-and-portraits-guide.md`)

- **Postava:** **Kael** — mladší až středněvěký (cca 26–29 let) atletický bojovník bojových umění z neutrálního „Tréninkového dóžó / Arény“, bez vazby na konkrétní franšízu.
- **Odlišení siluety (od `Ryu`, `Ken`, `Liu Kang`):**
  - **Ne bílé ani červené gi!** Tmavo-břidlicové / námořnicky modré a teplé okrově-bronzové funkční tréninkové šaty bez rukávů, zpevněný kožený opasek s kovovou sponou, látkové tejpy omotané kolem předloktí (holé pěsti — žádné rukavice).
  - **Barva VFX:** Čistá **teplá jantarově-zlatá a bílá kinetická energie** (odlišená od Ryuovy modré, Kenovy ohnivé a Kyovy světle-modré).
  - **Výraz & póza:** Soustředěný, sebejistý bojový výraz (klidné soustředěné obočí, ne vzteklý řev), dynamický `10°` Dutch tilt ve středním výpadu s nataženou přední pěstí v 35mm perspektivě a vlajícím šátkem na pásku.

---

## 6. Technická poznámka pro případnou budoucí implementaci do kódu

Až se rozhodnete Kaela skutečně přidat do hry, celá mechanika už v jádru `game/engine.js` funguje bez jediného nového enginového primitiva:
1. **`game/engine.js`:** `canPayCritical` už kontroluje `!!CHARACTERS[key].isStreetFighter`, takže `isStreetFighter: false` bez `isMortalKombat` / `overdrive` / `GG_NORMALS` automaticky znamená **nulovou sezónní mechaniku**. Innate lze napsat v 5 řádcích přes existující `onAfterStrike(engine, player, _opp, ctx)` (`if (!ctx.wasStunned && player.hand.length <= 5) engine.draw(player, 1)`), a Exceeded `+1 POW / +1 GRD` na Specials/Ultras přes existující `attackStatMods`.
2. **Jediná drobná úprava mimo `cards.js`:** `game/fighter-preview.js` (ř. 327) a `game/shell.html` (ř. 5098, 5267) dnes přiřazují výchozí štítek `seasonKey: 'sf'` (`Street Fighter · Criticals (1 Gauge)`) každé postavě bez `isMortalKombat` / `overdrive` / `GG_NORMALS`. Pro Kaela stačí přidat větev `else if (char.isCore)` → `season: 'Core Exceed'`, `seasonMechanic: 'Core Rules (No Season Mechanic)'`, `seasonKey: 'core'` (+ povolit `isCore` v `scripts/validate-card-schema.mjs`, přidat český překlad v `game/locales/` a zařadit `'kael'` na **1. pozici `RECOMMENDED_BEGINNER_KEYS`** v `game/shell.html`).
