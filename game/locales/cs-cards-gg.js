// Czech ('cs') Locale Overlay — Guilty Gear Strive Roster (21 fighters, 152 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      testament: {
        blurb: 'Zónovací specialista. Základní karty hrozí posunem zdarma při každém zásahu.',
        innateText: 'Základní — Tvé Základní karty mají „Zásah: Můžeš Odtlačit nebo Přitáhnout 1.“',
        exceedText: 'Exceed — Tvé Základní karty mají „Zásah: Dober 1. Můžeš Odtlačit nebo Přitáhnout 1.“',
      },
      potemkin: {
        blurb: 'Zápasník s drtivou odměnou na Dosah 1.',
        innateText: 'Základní — Když zahajuješ Úder na Dosah 1, +1 Síla a +1 Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přiblížení 2. Když zahajuješ Úder na Dosah 1, +2 Síla a +2 Zbroj.',
      },
      leo: {
        blurb: 'Rváč postavený na tempu Exceedu. Exceed přidává mobilitu Úderům naslepo.',
        innateText: 'Základní — Po: Pokud je soupeř Omráčen, můžeš aktivovat Exceed (bez placení ceny).',
        exceedText: 'Exceed — Tvé Údery naslepo mají +1 Sílu a +1 Rychlost. Když ukončíš tah bez Úderu, proveď Návrat.',
      },
      millia: {
        blurb: 'Pohyblivá náporová bojovnice. Omráčení soupeře otevírá široký výběr odměn.',
        innateText: 'Základní — Po: Pokud je soupeř Omráčen, můžeš dobrat 1, Postoupit o 2 nebo Ustoupit o 2.',
        exceedText: 'Exceed — Po: Pokud je soupeř Omráčen, můžeš dobrat 1, Postoupit o 2, Ustoupit o 2 nebo získat Výhodu.',
      },
      axl: {
        blurb: 'Zónovač z Guilty Gear, jehož Základní karty mají vlastní sadu — jeho pasivní schopnost natahuje Dosah za cenu Rychlosti, dokud neaktivuje Exceed.',
        innateText: 'Základní — Tvé Základní karty mají +0~2 Dosah a -1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 2 a Ustup až o 2. Tvé Základní karty mají +0~2 Dosah.',
      },
      sol: {
        blurb: 'GGST nápor s řetězením Zrušení. Gun Flame a další Zrušitelná posílení na sebe plynule navazují.',
        innateText: 'Základní — Když provedeš Úder, pokud jsi tento tah použil Zrušení, +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu proveď Úder.\nKdyž provedeš Úder, pokud jsi tento tah použil Zrušení, +2 Síla.',
      },
      chipp: {
        blurb: 'Rychlý nindža typu udeř a uteč. Každá výměna končí přesunem a Zrušení doplňuje Ruku.',
        innateText: 'Základní — Po: Můžeš Postoupit nebo Ustoupit o 1.',
        exceedText: 'Exceed — Když použiješ Zrušení, můžeš dobrat 1.\nPo: Můžeš Postoupit nebo Ustoupit o 1.',
      },
      ky: {
        blurb: 'Vyvážený zónovač. Dobírání ze Zrušení posiluje ekonomiku akcí.',
        innateText: 'Základní — Poprvé v každém tahu, kdy použiješ Zrušení, můžeš Postoupit nebo Ustoupit o 1.',
        exceedText: 'Exceed — Poprvé v každém tahu, kdy použiješ Zrušení, dober 1 a poté můžeš Postoupit nebo Ustoupit o 1.',
      },
      anji: {
        blurb: 'Obranný protiútočník. Každý útok si může koupit Obranu a po Exceedu Zbroj.',
        innateText: 'Základní — Po vyložení útoku můžeš utratit {1}. Pokud tak učiníš, -1 Rychlost a +2 Obrana.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 a proveď Úder.\nPo vyložení útoku můžeš utratit {1}. Pokud tak učiníš, -1 Rychlost a +2 Zbroj.',
      },
      may: {
        blurb: 'Agresivní bojovnice s kotvou. Zahájení Úderu se vždy vyplatí posílit o Energii pro vyšší Sílu.',
        innateText: 'Základní — Když zahajuješ Úder, můžeš utratit {1}. Pokud tak učiníš, +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 2 a proveď Úder.\nKdyž zahajuješ Úder, můžeš utratit {1}. Pokud tak učiníš, +2 Síla.',
      },
      ramlethal: {
        blurb: 'Šermířka přizpůsobující Dosah. Dva body Energie prodlouží jakýkoli útok o jedno pole.',
        innateText: 'Základní — Po vyložení útoku můžeš utratit {2}. Pokud tak učiníš, +0~1 Dosah.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 3.\nPo vyložení útoku můžeš utratit {2}. Pokud tak učiníš, +0~1 Dosah a +1 Síla.',
      },
      nagoriyuki: {
        blurb: 'Samuraj s Krvavým hněvem. Zamíchání balíčku ho donutí k Exceedu, který zablokuje jeho Speciální karty.',
        innateText: 'Základní — Při Zamíchání balíčku aktivuj Exceed na konci tahu.\nTvé Speciální karty mají „Úklid: Dober 4. Odhodí 2.“',
        exceedText: 'Exceed — Tvé Speciální karty jsou neplatné. Tvé Základní karty mají +1 Sílu a „Úklid: Ztrať veškerou Zbroj. Utrp 2 nesmrtící poškození.“',
      },
      baiken: {
        blurb: 'Mistryně protiútoků s katanou. Přitahuje soupeře do Dosahu a sílí s prázdnou Rukou.',
        innateText: 'Základní — {1} Akce: Přitažení 2 bez přitažení za sebe. Proveď Úder.',
        exceedText: 'Exceed — {1} Akce: Přitažení 2. Proveď Úder. +1 Síla.',
        actionLabel: 'Přitažení 2, Úder',
      },
      faust: {
        blurb: 'Nepředvídatelný doktor. Každá akce zahraje náhodné Posílení z vrchu Balíčku a hned udeří.',
        innateText: 'Základní — Akce: Zahraj Posílení z vrchní karty Balíčku (lícem nahoru, nelze použít Zrušení). Proveď Úder.',
        exceedText: 'Exceed — Akce: Odhal vrchní 2 karty Balíčku. Zahraj Posílení z jedné z nich (nelze použít Zrušení). Proveď Úder.',
        actionLabel: 'Posílení z Balíčku, Úder',
      },
      giovanna: {
        blurb: 'Nápor s duchem větru. Její akce je bezplatný Úder, který při zásahu vždy dobírá.',
        innateText: 'Základní — Akce: Proveď Úder se „Zásah: Dober 1.“',
        exceedText: 'Exceed — Při aktivaci Exceedu můžeš přidat kartu z Ruky do Ukazatele.\n{1} Akce: Proveď Úder s +1 Sílou a „Zásah: Dober 2.“',
        actionLabel: 'Úder s dobráním',
      },
      ino: {
        blurb: 'Kytaristka spoléhající na setrvačnost. Přiblíží se o dvě pole a udeří v jediné akci.',
        innateText: 'Základní — {1} Akce: Postup 2. Proveď Úder.',
        exceedText: 'Exceed — {1} Akce: Postup 2. Proveď Úder s +1 Sílou.',
        actionLabel: 'Postup 2, Úder',
      },
      jacko: {
        blurb: 'Loutkářka. Vyvolává služebníky a útočí zpoza nich; její karty sílí podle počtu Posílení ve hře.',
        innateText: 'Základní — {1} Akce: Zahraj Trvalé posílení z Ruky (nelze použít Zrušení). Proveď Úder.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 3.\n{1} Akce: Zahraj Trvalé posílení z Ruky nebo Ukazatele (nelze použít Zrušení). Proveď Úder.',
        actionLabel: 'Trvalé posílení, Úder',
      },
      happychaos: {
        blurb: 'Pistolník používající vlastní Balíček jako munici — Zapečetěné karty se pak vracejí najednou.',
        innateText: 'Základní — Zásah: Můžeš zapečetit Ultra kartu z Ruky. Pokud tak učiníš, +1 Síla a Výhoda.',
        exceedText: 'Exceed — Při aktivaci Exceedu proveď Úder kartou Deus Ex Machina. Během Úklidu proveď Návrat.',
      },
      zato1: {
        blurb: 'Loutkový zónovač. Umístí Eddieho k soupeři a všechny Speciální i Ultra útoky pak měří Dosah od něj.',
        innateText: 'Základní — Eddie začíná mimo hru.\nTvé Základní karty mají „Po: Můžeš umístit Eddieho na Pole arény v Dosahu tohoto útoku.“\nDokud je Eddie ve hře, tvé Speciální a Ultra karty měří Dosah od Eddieho a mají „Zásah: Výhoda“ a „Úklid: Odstraň Eddieho ze hry.“',
        exceedText: 'Exceed — Tvé Základní karty mají „Po: Můžeš umístit Eddieho na libovolné Pole arény.“',
      },
      goldlewis: {
        blurb: 'Těžkotonážní bijec s rakví. Drží devět karet, takže má vždy po ruce správnou variantu Behemoth Typhoonu.',
        innateText: 'Základní — Tvůj maximální limit Ruky je 9.\nDo úvodní Ruky dober 2 karty navíc (před mulliganem).',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 2.\nTvůj maximální limit Ruky je 9.\nTvé Speciální karty mají „Zásah: Dober 2.“',
      },
      slayer: {
        blurb: 'Aristokratický upír a zakladatel Cechu vrahů. Láká soupeře do útoku za Zrušitelnými posíleními GGST, odráží výpady Zbroj prorážejícími protiúdery Pilebunker a vysává životy, když odolá omráčení.',
        innateText: 'Základní — Když se bráníš v Úderu, tvé Speciální a Ultra útoky mají +1 Obrana a Ignoruje Zbroj. Po Úderu, ve kterém ses bránil, pokud jsi nebyl Omráčen a způsobil jsi poškození, získej 1 život.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu. Když se bráníš v Úderu, tvé Speciální a Ultra útoky mají +1 Síla, +1 Obrana a Ignoruje Zbroj. Po Úderu, pokud jsi nebyl Omráčen a způsobil jsi poškození, získej 1 život (2 životy při obraně).',
      },
    },
    cards: {
      // Testament
      grave_reaper: {
        text: 'Před, Dosah 1: Odtlačení 3.\nZásah: Dober 2. Přidej kartu z Ruky do Ukazatele.',
        boostText: '[+] +4 Obrana.\nIhned: Ústup až o 2.',
      },
      scythe_swing: {
        text: 'Zásah: Odtlačení nebo Přitažení 1.\nPo: Přiblížení nebo Ústup 1.',
        boostText: '[+] Úklid: Pokud jsi nebyl Omráčen, můžeš vrátit svůj útok do Ruky. Pokud tak učiníš, přidej tuto kartu do Ukazatele.',
      },
      unholy_diver: {
        text: 'Po: Pokud jsi zasáhl, můžeš tuto kartu zahrát jako její Posílení a Udržet ji (vyhodnoť její efekt Ihned).',
        boostText: '[+] Ihned: Postup nebo Ústup 1.\nZásah: +1 Síla. Výhoda.',
      },
      arbiter_sign_falling: {
        text: 'Ignoruje Zbroj.\nZásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Rychlost.\nIhned: Podívej se na vrchní kartu soupeřova Balíčku. Můžeš ji odhodit.',
      },
      arbiter_sign_rising: {
        text: 'Zásah: Dober 1.\nPo: Pokud je soupeř Omráčen, Výhoda.',
        boostText: 'Vrať kartu ze svého Ukazatele do Ruky. Přidej tuto kartu do Ukazatele.',
      },
      calamity_one: {
        text: 'Před: Můžeš vrátit kartu ze svého Ukazatele do Ruky. Pokud tak učiníš, +2 Síla.',
        boostText: 'Proveď Úder; poté, co soupeř vyloží svůj útok (ale před odhalením), můžeš dobrat 1 nebo Postoupit o 2.',
      },
      nostrovia: {
        text: 'Zásah: Odtlačení 2; pokud byl soupeř Odtlačen o méně než 2 pole, +2 Síla.',
        boostText: '[+] +0~1 Dosah.\nIhned: Přidej vrchní kartu Balíčku do Ukazatele. Ústup 1.',
      },

      // Potemkin
      garuda_impact: {
        text: 'Zásah: Výhoda. Soupeř musí odhodit 2 karty.',
        boostText: 'Přiblížení 1. Dober 1.',
      },
      hammer_fall: {
        text: 'Před: Přiblížení 3.',
        boostText: '[+] +0~1 Dosah.\nZásah: Odtlačení nebo Přitažení 1.',
      },
      heat_knuckle: {
        text: 'Před: Pokud jsi byl zasažen, Přitažení 2 bez přitažení za sebe.\nZásah: Odtlačení 3.',
        boostText: '[+] Ihned: Přiblížení 1.\nNa začátku tvého tahu přidej tuto kartu do Ukazatele.',
      },
      mega_fist: {
        text: 'Před: Postup 1 nebo 2.\nZásah: Dober 2.',
        boostText: '[+] +1 Síla a ignoruje Zbroj.',
      },
      potemkin_buster: {
        text: 'Nelze tě Odtlačit ani Přitáhnout.\nZásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] Útoky na Dosah 4+ tě nezasáhnou.\nNa začátku tvého tahu přidej tuto kartu do Ukazatele.',
      },
      slide_head: {
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.\nPo: Přiblížení 2.',
        boostText: '[+] Pokud jsi zahájil Úder, +1 Rychlost. Jinak +4 Obrana.\nIhned: Přiblížení 1.',
      },
      giganter_kai: {
        text: 'Útoky na Dosah 4+ tě nezasáhnou.\nPo: Přiblížení 3, Výhoda.',
        boostText: '[+] +4 Zbroj.\nIhned: Přiblížení 1.',
      },
      heavenly_potemkin_buster: {
        text: 'Před: Postup 3.',
        boostText: '[+] Pokud jsi zahájil Úder, +2 Síla. Jinak +3 Zbroj.\nIhned: Přiblížení 1.',
      },

      // Leo
      blitzschlag: {
        text: 'Pokud to byl Úder naslepo, zdvojnásob jeho bonusy k Rychlosti.\nZásah: Výhoda.',
        boostText: 'Postup nebo Ústup 1 nebo 2.',
      },
      eisensturm: {
        text: 'Po: Přiblížení 1.\nÚklid, Exceed: Dober 1. Návrat.',
        boostText: 'Dober 2. Můžeš položit kartu z Ruky na vršek Balíčku.',
      },
      'gravierte_würde': {
        text: 'Po: Přiblížení 2.\nÚklid, Exceed: Dober 1. Návrat.',
        boostText: 'Aktivuj Exceed (bez placení ceny). Přidej tuto kartu do Ukazatele a proveď další akci.',
      },
      kahn_schild: {
        text: 'Exceed: -2 Rychlost, +2 Zbroj.\nPřed: Pokud jsi byl zasažen, Přiblížení až o 2.',
        boostText: '[+] Imunita proti Omráčení.\nIhned: Dober 2.',
      },
      'zweites_kaltes_gestöber': {
        text: 'Před: Postup 2. Pokud jsi Postoupil přes soupeře, aktivuj Exceed (bez placení ceny).\nZásah: Výhoda.',
        boostText: '[+] +1 Síla, +1 Rychlost.\nIhned: Odhal Ruku.',
      },
      leidenschaft_des_dirigenten: {
        text: 'Útoky na Dosah 2 tě nezasáhnou.',
        boostText: '[+] Tvé Údery naslepo mají +2 Sílu.\nIhned: Úder.',
      },
      stahlwirbel: {
        text: 'Pokud je tato karta neplatná, dober 1 (před jejím nahrazením).\nExceed: Vynásob bonusy k Rychlosti tohoto útoku 10×.',
        boostText: '[+] Tvé Údery naslepo mají +2 Rychlost.\nIhned: Úder.',
      },

      // Millia
      bad_moon: {
        text: 'Pokud jsi zahájil Úder, ignoruje Zbroj.\nPřed: Postup 1 nebo 2.',
        boostText: '[+] Ihned: Dober 1.\nZásah: Utrať až {3}. Za každý bod +1 Síla a Odtlačení 1.',
      },
      iron_savior: {
        text: 'Před: Přiblížení 3.\nPo: Pokud je soupeř Omráčen, musí náhodně odhodit 1 kartu.',
        boostText: '[+] Před: Postup nebo Ústup 1.\nZásah: Výhoda.',
      },
      low_kick: {
        text: 'Zásah: Výhoda.',
        boostText: 'Postup 1. Dober 1. Proveď další akci.',
      },
      swing_braid: {
        text: 'Před: Postup 2. Pokud jsi Postoupil přes soupeře, ignoruje Obranu.',
        boostText: '[+] +1 Rychlost.\nIhned: Můžeš Přitáhnout 1.',
      },
      tandem_top: {
        text: 'Zásah: Dober 2.\nPo: Můžeš Postoupit nebo Ustoupit o 2.',
        boostText: 'Postup nebo Ústup 2. Pokud jsi Postoupil přes soupeře, dober 1 a vrať tuto kartu do Ruky.',
      },
      winger: {
        text: 'Zásah, Dosah 1: +2 Síla.\nPo: Postup 2.',
        boostText: '[+] +1 Rychlost.\nZásah: Můžeš dobrat 1 nebo získat Výhodu.',
      },
      septem_voices: {
        text: 'Zásah: Odtlačení nebo Přitažení 1. Dober 1. Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Síla.\nZásah: Odtlačení nebo Přitažení 1. Soupeř náhodně odhodí 1 kartu.',
      },

      // Axl
      axl_bomber: {
        text: 'Pokud jsi zahájil Úder, +2 Síla.\nZásah: Postup 2. Můžeš utratit [1]. Pokud tak učiníš, Výhoda.',
        boostText: '[+] +1 Síla.\nPo: Pokud je soupeř Omráčen, dober 1.',
        notes: 'Soupeře lze Omráčit i tehdy, když hraješ jako druhý.',
      },
      rainwater: {
        text: 'Před: Můžeš Ustoupit o 1.\nZásah: Ústup 1.',
        boostText: '[+] +1 Rychlost. Ihned: Postup nebo Ústup 1.',
      },
      sickle_flash: {
        text: 'Zásah: Odtlačení 1. Pokud byl soupeř Odtlačen o méně než 1 pole, +2 Síla.',
        boostText: 'Ústup 2 nebo 3.',
      },
      snail: {
        text: 'Zásah: Odtlačení 1. Dober 1.',
        boostText: 'Postup 2 nebo 3.',
      },
      winter_mantis: {
        text: 'Ignoruje Obranu a Zbroj.\nPřed: Přitažení 8 bez přitažení za sebe.\nZásah: Postup 2.',
        boostText: 'Utrať až {2}. Za každý bod Odtlačení 1 a dober 2.',
      },
      one_vision: {
        text: 'Zásah: Dober 4, Výhoda.\nPo: Zahraj tuto kartu jako její Posílení a Udrž ji.',
        boostText: '[+] Akce: Odhodí tuto kartu ze hry a proveď 3 akce; nelze u nich použít Zrušení.',
        notes: 'Úder stále ukončí tvůj tah bez ohledu na zbývající akce.',
      },
      sickle_storm: {
        text: 'Před: Přiblížení 1. Ztrať veškerou Zbroj.\nPo: Pokud je soupeř Omráčen, Odtlačení 2.',
        boostText: 'Podívej se na vrchní 3 karty Balíčku. Můžeš s jednou z nich provést Posílení nebo Úder (nelze použít Zrušení). Zbytek odhoď.',
      },

      // Sol
      bandit_bringer: {
        text: 'Ignoruje Obranu.\nPřed: Postup 2.',
        boostText: 'Postup nebo Ústup až o 2.',
      },
      fafnir: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 1, Přiblížení 1.',
        boostText: 'Přidej kartu z Ruky do Ukazatele.\nProveď další akci.',
      },
      gun_flame: {
        text: 'Zásah: Výhoda.\nPo: +2 Zbroj, Přiblížení 2.',
        boostText: '[+] Zásah: +1 Síla.\nDober 1.\nPo: Pokud je soupeř Omráčen, Výhoda.',
      },
      night_raid_vortex: {
        text: 'Před: Přiblížení 3; pokud ses přiblížil o méně než 3 pole, dober 1.',
        boostText: '[+] +2 Zbroj. Ihned: Dober 2.',
      },
      volcanic_viper: {
        text: 'Pokud jsi zahájil Úder, +2 Síla.\nJinak +2 Zbroj.',
        boostText: '[+] Ihned: Přiblížení 1, dober 1.\nZásah: Soupeř náhodně odhodí 1 kartu.',
      },
      wild_throw: {
        text: 'Ignoruje Zbroj.\nNelze tě Odtlačit ani Přitáhnout.\nZásah: Přitažení 1, Výhoda.',
        boostText: '[+] Zásah: +1 Síla.\nPřidej tuto kartu do Ukazatele.',
      },
      heavy_mob_cemetery: {
        text: 'Před: Pokud jsi zahájil Úder, Přiblížení 3.\nZásah: Dober 4.',
        boostText: '[+] Zásah: +1 Síla, dober 2.',
      },
      tyrant_rave: {
        text: 'Zásah: Odtlačení 2; pokud byl soupeř Odtlačen o méně než 2 pole, +2 Síla.',
        boostText: '[+] Před: Přiblížení 1; pokud ses přiblížil o méně než 1 pole, +2 Síla.',
      },

      // Chipp
      chipp_alpha_blade: {
        text: 'Před: Postup 3. Pokud jsi Postoupil přes soupeře, +3 Síla.',
        boostText: '[+] +1 Rychlost, +1 Síla.\nSoupeřův útok má +3 Sílu.',
      },
      chipp_beta_blade: {
        text: 'Zásah: Dober 1.\nPo: Přiblížení 1.',
        boostText: '[+] +1 Rychlost.\nZásah: Soupeř musí odhodit 1 kartu.',
      },
      chipp_gamma_blade: {
        text: 'Zásah: Výhoda.\nPo: Můžeš Postoupit o 3.',
        boostText: '[+] Ihned: Ústup 2.\nPřed: Pokud jsi na okraji arény, Postup 3.',
      },
      chipp_genrouzan: {
        text: 'Ignoruje Obranu.\nPřed: Přiblížení 2.',
        boostText: '[+] Útoky na Dosah 1 tě nezasáhnou.\nPo: Přidej tuto kartu do Ukazatele.',
      },
      chipp_resshou: {
        text: 'Zásah: Dober 2.\nPo: Můžeš získat Výhodu nebo vrátit tuto kartu do Ruky.',
        boostText: '[+] +1 Rychlost.\nIhned: Postup 2, dober 1.',
      },
      chipp_banki_messai: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2, dober 2.',
        boostText: 'Dober 3. Proveď další akci.',
      },
      chipp_zansei_rouga: {
        text: 'Před: Utrať až [4]. Za každou utracenou kartu z Ukazatele +1 Síla a Postup 3.',
        boostText: '[+] +2 Rychlost.\nSoupeřův útok má +3 Sílu.',
      },

      // Ky
      ky_dire_eclat: {
        text: 'Zásah: Odtlačení 2. Pokud byl soupeř Odtlačen o méně než 2 pole, dober 2.',
        boostText: '[+] +1 Rychlost, +3 Obrana.',
      },
      ky_foudre_arc: {
        text: 'Před: Postup 3. Pokud jsi nepostoupil přes soupeře, dober 1.',
        boostText: '[+] Ihned: Dober 1.\nZásah: +1 Síla, Výhoda.',
      },
      ky_stun_dipper: {
        text: 'Před: Přiblížení 2.\nZásah, Dosah 2: Soupeř náhodně odhodí 1 kartu.',
        boostText: 'Přidej tuto kartu do Ukazatele.',
      },
      ky_stun_edge: {
        text: 'Zásah, Dosah 2: +2 Síla, Výhoda.\nPo: Postup až o 2.',
        boostText: '[+] +1 Rychlost.\nPo: Pokud je soupeř Omráčen, dober 1.',
      },
      ky_vapor_thrust: {
        text: 'Dosah 2: +2 Rychlost.\nPo: Postup 3.',
        boostText: '[+] +1 Rychlost.\nZásah: Výhoda.',
      },
      ky_ride_the_lightning: {
        text: 'Před: Přiblížení 4.\nZásah: Odtlačení 2, Výhoda.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      ky_sacred_edge: {
        text: 'Zásah: Přiblížení až o 4. Výhoda.',
        boostText: 'Dober 2.',
      },

      // Anji
      anji_fuujin: {
        text: 'Před: Přiblížení 2. Pokud jsi byl zasažen, +2 Síla.\nZásah: Dober 1, Výhoda.',
        boostText: '[+] +1 Síla.\nIhned: Odtlačení nebo Přitažení 1.',
      },
      anji_kou: {
        text: 'Před: Postup 3. Pokud jsi byl zasažen, +2 Síla.',
        boostText: '[+] +1 Rychlost.\nZásah: Odtlačení 1 nebo 2.',
      },
      anji_nagiha: {
        text: 'Zásah: Ústup 2.\nPo: Dober 2.',
        boostText: 'Přiblížení 1. Můžeš dobrat 1 nebo provést Úder.',
      },
      anji_rin: {
        text: 'Ignoruje Obranu a Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Zbroj, +1 Obrana.\nIhned: Postup nebo Ústup 1.',
      },
      anji_shitsu: {
        text: 'Zásah: Výhoda.\nPo: Dober 1. Můžeš Postoupit nebo Ustoupit o 1.',
        boostText: '[+] Ihned: Dober 2.\nPo: Výhoda.',
      },
      anji_issei_ougi_sai: {
        text: 'Zásah: Dober 3. Soupeř musí odhodit 3 karty.',
        boostText: '[+] Ihned: Podívej se na vrchní kartu soupeřova Balíčku.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      anji_kachofuugetsu_kai: {
        text: 'Imunita proti Omráčení.\nPřed: Pokud jsi byl zasažen, +6 Síla a Přiblížení 3.',
        boostText: 'Jmenuj Základní kartu. Proveď Úder; soupeř musí vyložit tuto Základní kartu nebo odhalit Ruku bez ní.',
      },

      // May
      may_anchor_swing: {
        text: 'Před: Přiblížení 1.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +1 Síla.\nIhned: Postup nebo Ústup 2.',
      },
      may_arisugawa_sparkle: {
        text: 'Po: Přiblížení 1. Dober 1.',
        boostText: 'Odhodí svou Ruku. Dober 4. Proveď Úder.',
      },
      may_mr_dolphin: {
        text: 'Před: Přiblížení 2. Pokud ses přiblížil o méně než 2 pole, +2 Síla.',
        boostText: '[+] +1 Rychlost.\nIhned: Postup 1.',
      },
      may_overhead_kiss: {
        text: 'Ignoruje Zbroj a Obranu.\nZásah: Odtlačení 2. Výhoda.',
        boostText: '[+] Ihned: Dober 2.\nZásah: Výhoda.',
      },
      may_totsugeki: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2. Výhoda.',
        boostText: '[+] +1 Síla, +4 Obrana.',
      },
      may_great_yamada_attack: {
        text: 'Imunita proti Omráčení.\nPo: Přiblížení 3.',
        boostText: 'Přiblížení 3. Můžeš utratit {1}. Pokud tak učiníš, proveď Úder.',
      },
      may_goshogawara: {
        text: 'Pokud Úder zahájil soupeř, +3 Rychlost.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.\nIhned: Dober 1.',
      },

      // Ramlethal
      ram_agresa_ordono: {
        text: 'Zásah: Přiblížení nebo Ústup 1. Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +4 Obrana.\nIhned: Utrať až {2}. Za každý bod dober 2.',
      },
      ram_bajoneto: {
        text: 'Zásah: Odtlačení 2; pokud byl soupeř Odtlačen o méně než 2 pole, +2 Síla.\nPo: Přiblížení 2, Výhoda.',
        boostText: '[+] +0~1 Dosah.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      ram_dauro: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        boostText: 'Vrať Speciální kartu z odkládacího balíčku do Ruky. Proveď Úder.',
      },
      ram_erarlumo: {
        text: 'Před: Přiblížení 2.\nZásah: Dober 2. Přidej kartu z Ruky do Ukazatele.',
        boostText: '[+] Ihned: Dober 2.\nZásah: Odtlačení 1; pokud byl soupeř Odtlačen o méně než 1 pole, +2 Síla.',
      },
      ram_sabrobato: {
        text: 'Zásah: Odtlačení 1; pokud byl soupeř Odtlačen o méně než 1 pole, +2 Síla a dober 1.',
        boostText: 'Přiblížení 1. Dober 2.',
      },
      ram_calvados: {
        text: 'Zásah: Odtlačení 2.\nPo: Pokud jsi zahájil Úder, přidej kartu z odkládacího balíčku do Ukazatele.',
        boostText: '[+] Ihned, Dosah 1: Odtlačení 2.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      ram_mortobato: {
        text: '',
        boostText: 'Vrať všechny karty z Ukazatele do Ruky. Proveď další akci.',
      },

      // Nagoriyuki
      nago_bloodsucking_universe: {
        text: 'Ignoruje Obranu.\nZásah: Zamíchej 2 karty z odkládacího balíčku do Balíčku.',
        boostText: '[+] +1 Rychlost.\nIhned: Můžeš utratit {1}. Pokud tak učiníš, odhoď jiné Posílení ze hry.',
      },
      nago_kamuriyuki: {
        text: 'Před: Přiblížení 3.\nPo: Výhoda.',
        boostText: 'Vrať kartu z odkládacího balíčku do Ruky.',
      },
      nago_kirioroshi: {
        text: 'Před: Můžeš utratit {2}. Pokud tak učiníš, +3 Síla a ignoruje Zbroj.',
        boostText: '[+] +1 Síla a +1 Zbroj.\nIhned: Proveď Úder; vylož svůj útok lícem nahoru.',
      },
      nago_shizuriyuki: {
        text: 'Zásah: Můžeš utratit {2}. Pokud tak učiníš, +3 Síla a dober 2.',
        boostText: 'Postup nebo Ústup 2. Dober 2. Odhodí 1 kartu.',
      },
      nago_zarameyuki: {
        text: 'Po: Můžeš utratit {2}. Pokud tak učiníš, +3 Zbroj a Přiblížení 2.',
        boostText: '[+] +0~2 Dosah, -2 Rychlost.\nZásah: Dober 1.',
      },
      nago_wasureyuki: {
        text: 'Zásah: Vrať kartu z odkládacího balíčku do Ruky.',
        boostText: 'Přidej až 3 karty z Ruky do Ukazatele.',
      },
      nago_zansetsu: {
        text: 'Před, Exceed: +6 Síla. Dober 2. Návrat.',
        boostText: '[+] +0~1 Dosah.\nZásah: Výhoda.',
      },

      // Baiken
      baiken_hiiragi: {
        text: 'Pokud máš v Ruce 3 nebo méně karet, +2 Zbroj.\nPřed: Pokud jsi byl zasažen, +6 Síla a Přiblížení 2.',
        boostText: 'Ústup až o 2. Dober 1.',
      },
      baiken_kabari: {
        text: 'Zásah: Přitažení 3 bez přitažení za sebe. Můžeš Postoupit o 2 a získat Výhodu; jinak +2 Síla.',
        boostText: '[+] +1 Rychlost.\nIhned: Můžeš přidat kartu z Ruky do Ukazatele.',
      },
      baiken_karatakewari: {
        text: 'Zásah: Odtlačení 2. Pokud máš v Ruce 3 nebo méně karet, +2 Síla.',
        boostText: 'Přiblížení až o 2. Dober 1.',
      },
      baiken_tatami_gaeshi: {
        text: 'Zásah: Odtlačení 1. Dober 1.\nPo: Přiblížení 2.',
        boostText: '[+] +1 Síla.\nIhned: Pokud máš v Ruce 3 nebo méně karet, dober 1 a proveď další akci.',
      },
      baiken_youzansen: {
        text: 'Ignoruje Zbroj.\nPokud máš v Ruce 3 nebo méně karet, +2 Rychlost.',
        boostText: '[+] +3 Síla.\nIhned: Dober 1. Utrp 3 nesmrtící poškození.',
      },
      baiken_tsurane_sanzu_watashi: {
        text: 'Pokud máš v Ruce 3 nebo méně karet, +3 Rychlost.',
        boostText: '[+] Imunita proti Omráčení.\nPřed: Za každý bod poškození utrpěný v tomto Úderu +1 Síla.',
      },
      baiken_kenjyu: {
        text: 'Zásah: Výhoda.\nPo: Přiblížení 2.',
        boostText: '[+] +2 Zbroj.\nIhned: Můžeš přidat kartu z Ruky do Ukazatele.',
      },

      // Faust
      faust_love: {
        text: 'Před: Můžeš odhodit Posílení ze své zóny Posílení. Pokud tak učiníš, +2 Síla.\nPo: Ústup 1.',
        boostText: '[+] Tvůj útok je EX.\nIhned: Soupeř může utratit {2}. Pokud tak učiníš, odhoď toto Posílení (stále je Zrušitelné).',
      },
      faust_mix_mix_mix: {
        text: 'Před: Postup nebo Ústup 2.\nPo: Postup nebo Ústup 2.',
        boostText: '[+] Ihned: Dober 2.\nOba hráči mají „Po: Utrp 3 nesmrtící poškození a odhoď tuto kartu (druhý hráč efekt ztratí).“',
      },
      faust_scarecrow: {
        text: 'Pokud máš ve hře Posílení, -2 Rychlost a „Zásah: +2 Síla.“\nPřed: Přiblížení 8.',
        boostText: '[+] Ihned: Odtlačení 1. Ústup 1. Dober 1.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      faust_snip_snip_snip: {
        text: 'Ignoruje Obranu.\nPo: Pokud jsi zasáhl, přidej tuto kartu do soupeřovy zóny Posílení (ignoruj efekty Ihned) a Udrž ji.',
        boostText: '[+] -6 Obrana.\nIhned: Dober 2.',
      },
      faust_thrust: {
        text: 'Zásah: Přitažení 2. Pokud je soupeř na Dosah 1, +3 Síla a Odtlačení 2.',
        boostText: '[+] Oba hráči mají „Před: Postup 1“ a „Po: Odhodí tuto kartu (druhý hráč efekt ztratí).“',
      },
      faust_bone_crushing_excitement: {
        text: 'Útoky s vyšší Rychlostí tě nezasáhnou.\nPřed: Postup 3.',
        boostText: '[+] +0~1 Dosah.\nOba hráči mají „Před: +1 Síla.“',
      },
      faust_what_could_this_be: {
        text: 'Před: Zahraj Posílení z vrchních 2 karet Balíčku (postupně) a Udrž je.',
        boostText: 'Postup nebo Ústup 2. Dober 1.',
      },

      // Giovanna
      gio_sepultura: {
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.\nPo: Přiblížení nebo Ústup 1.',
        boostText: 'Postup nebo Ústup 1. Dober 1.',
      },
      gio_sol_nascente: {
        text: 'Po: Postup nebo Ústup 1.',
        boostText: '[+] Ihned: Dober 1.\nPřed: Přiblížení 1.',
      },
      gio_sol_poente: {
        text: 'Před: Postup 1. Pokud jsi Postoupil přes soupeře, ignoruje Obranu.',
        boostText: '[+] +1 Síla, +1 Zbroj.\nIhned: Můžeš přidat kartu z Ruky do Ukazatele.',
      },
      gio_triple_kick: {
        text: 'Zásah: Dober 2. Utrať až {3}; za každý bod +1 Síla.',
        boostText: '[+] Zásah: Dober 2.',
      },
      gio_trovao: {
        text: 'Před: Přiblížení 3.',
        boostText: '[+] Ihned: Přiblížení 2.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      gio_tempestade: {
        text: 'Před: Postup 3.\nZásah: Výhoda.',
        boostText: '[+] +1 Rychlost.\nZásah: Výhoda.',
      },
      gio_ventania: {
        text: 'Před: Pokud jsi zahájil Úder, Přiblížení 2.',
        boostText: 'Přiblížení 3.',
      },

      // I-No
      ino_antidepressant_scale: {
        text: 'Před: Pokud jsi zahájil Úder po pohybu o 2 nebo více polí, +2 Síla.\nZásah: Ústup 1. Výhoda.',
        boostText: '[+] +4 Obrana.\nZásah: Výhoda.',
      },
      ino_chemical_love: {
        text: 'Zásah: Přitažení 1. Dober 1.',
        boostText: 'Postup nebo Ústup 2. Dober 2.',
      },
      ino_guitar_stamping: {
        text: 'Před: Postup 1.\nZásah: Ústup 3. Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] Ihned: Dober 2.\nZásah: Výhoda.',
      },
      ino_stroke_the_big_tree: {
        text: 'Před: Přiblížení 2. Pokud ses přiblížil o méně než 2 pole, ignoruje Obranu.\nZásah: Výhoda.',
        boostText: '[+] +2 Síla.\nPo: Pokud je soupeř Omráčen, musí náhodně odhodit 2 karty.',
      },
      ino_sultry_performance: {
        text: 'Před: Postup 3.\nZásah: Dober 2. Postup nebo Ústup 1.',
        boostText: '[+] Zásah: +1 Síla. Přidej tuto kartu do Ukazatele.',
      },
      ino_megalomania: {
        text: 'Zásah: Výhoda. Soupeř musí odhodit celou Ruku.',
        boostText: '[+] Zásah: Můžeš odhodit kartu ze soupeřova Ukazatele. Jinak dober 1 a přidej tuto kartu do Ukazatele.',
      },
      ino_ultimate_fortissimo: {
        text: 'Po: Ztrať veškerou Zbroj.',
        boostText: '[+] +1 Síla, +1 Rychlost.\nZásah: Můžeš utratit [2]. Pokud tak učiníš, Udrž tuto kartu.',
      },

      // Jack-O'
      jacko_chain_of_chiron: {
        text: 'Po: Postup nebo Ústup 1.',
        boostText: '[+] +1 Síla, +2 Zbroj.\nPo: Ztrať veškerou Zbroj. Můžeš přidat tuto kartu do Ukazatele.',
      },
      jacko_countdown: {
        text: 'Před: Za každé Posílení ve hře +0~1 Dosah a +1 Síla.',
        boostText: 'Přidej kartu z odkládacího balíčku do Ukazatele.',
      },
      jacko_iron_pumpkin: {
        text: 'Zásah: Dober 1.',
        boostText: '[+] +1 Rychlost.\nZásah: Můžeš přidat tuto kartu do Ukazatele.',
      },
      jacko_servant_shout: {
        text: 'Před: Pokud máš ve hře Posílení, +0~3 Dosah.',
        boostText: '[+] +0~1 Dosah.\nIhned: Dober 1.',
      },
      jacko_throw_servant: {
        text: 'Po: Můžeš zahrát a Udržet Trvalé posílení z Ruky nebo Ukazatele (nelze použít Zrušení).',
        boostText: '[+] Ihned: Ústup 2.\nZásah: Dober 1. Přidej kartu z Ruky do Ukazatele.',
      },
      jacko_cheer_servant_on: {
        text: 'Zásah: Můžeš Udržet jedno ze svých Posílení. Výhoda.',
        boostText: 'Přidej vrchní 2 karty Balíčku do Ukazatele.',
      },
      jacko_forever_elysion_driver: {
        text: 'Zásah: Dober 3.',
        boostText: '[+] +1 Rychlost.\nZásah: Výhoda.',
      },

      // Happy Chaos
      hc_deus_ex_machina: {
        text: 'Zásah: Zamíchej své Zapečetěné karty do Balíčku. Dober 3.',
      },
      hc_at_the_ready: {
        text: 'Zásah: Můžeš dobrat 2 nebo vrátit kartu ze svých Zapečetěných karet do Ruky.',
        boostText: '[+] +1 Síla.\nIhned: Můžeš utratit {1}. Pokud tak učiníš, odhoď jiné Posílení ze hry.',
      },
      hc_fire: {
        text: 'Zásah: Utrať až {3}. Za každý bod +1 Síla a dober 1.',
        boostText: '[+] +2 Zbroj.\nIhned: Utrať až 3 životy. Za každý utracený život dober 1.',
      },
      hc_cheap_shot: {
        text: 'Zásah: Odtlačení nebo Přitažení 1.\nPo: Pokud je soupeř Omráčen, musí odhodit 2 karty.',
        boostText: 'Vrať kartu ze svých Zapečetěných karet do Ruky. Přidej tuto kartu do Ukazatele.',
      },
      hc_gun_down: {
        text: 'Ignoruje Obranu.\nZásah: Soupeř musí odhodit 1 kartu.\nPo: Zapečeť tuto kartu.',
        boostText: '[+] Ihned: Ústup 1 nebo 2. Můžeš utratit {1}. Pokud tak učiníš, proveď Úder.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      hc_steady_aim: {
        text: 'Můžeš zahájit tento Úder lícem nahoru. Pokud tak učiníš, má +2 Sílu a ignoruje Zbroj.\nPo: Zapečeť tuto kartu.',
        boostText: 'Postup 3. Pokud jsi Postoupil přes soupeře, proveď další akci. Zapečeť tuto kartu.',
      },

      // Zato-1
      zato_pierce: {
        text: 'Zásah: Odtlačení nebo Přitažení 1.\nPo: Pokud je soupeř Omráčen, dober 2.',
        boostText: '[+] +1 Síla.\nIhned: Můžeš Odtlačit 1.',
      },
      zato_thats_a_lot: {
        text: 'Po: Postup až o 2.',
        boostText: '[+] Ihned: Můžeš utratit {1}. Pokud tak učiníš, proveď Úder.\nPo: Postup nebo Ústup 1 nebo 2.',
      },
      zato_leap: {
        text: 'Zásah: Odtlačení 1 od zdroje tohoto útoku. Dober 1.',
        boostText: '[+] +1 Rychlost.\nIhned: Umísti Eddieho na své Pole arény. Postup nebo Ústup 2.',
      },
      zato_oppose: {
        text: 'Během Úklidu neodstraňuj Eddieho ze hry.\nPřed: Pokud jsi byl zasažen, +3 Síla.',
        boostText: 'Postup nebo Ústup 1. Můžeš přidat kartu z Ruky do Ukazatele.',
      },
      zato_damned_fang: {
        text: 'Ignoruje Obranu.\nZásah: Přitažení 2 (směrem k Zato-1). Dober 2.',
        boostText: '[+] Útoky na Dosah 4+ tě nezasáhnou.\nNa začátku tvého tahu přidej tuto kartu do Ukazatele.',
      },
      zato_invite_hell: {
        text: 'Před: Pokud je Eddie ve hře, +2 Síla a umísti Eddieho na své Pole arény (před výpočtem Dosahu).\nZásah: Dober 1.',
        boostText: 'Umísti Eddieho na libovolné Pole arény.',
      },
      zato_amorphous: {
        text: 'Imunita proti Omráčení.\nPo: Dober 3.',
        boostText: '[+] Ihned: Proveď Úder.\nZásah: Pokud je soupeř mezi tebou a Eddiem, +3 Síla.',
      },
      zato_sun_void: {
        text: 'Během Úklidu neodstraňuj Eddieho ze hry.',
        boostText: '[+] +1 Síla.\nIhned: Můžeš utratit {2}. Pokud tak učiníš, vrať 2 Speciální karty z odkládacího balíčku do Ruky.',
      },

      // Goldlewis
      gold_bt_crush: {
        text: 'Ignoruje Zbroj.\nPo: Přiblížení 2.',
        boostText: '[+] +0~1 Dosah.\nZásah: Odtlačení nebo Přitažení 1.',
      },
      gold_bt_drop: {
        text: 'Ignoruje Obranu.\nZásah: Soupeř náhodně odhodí 2 karty.',
        boostText: '[+] Útoky na Dosah 4+ tě nezasáhnou.\nNa začátku tvého tahu Přiblížení 2 a odhoď tuto kartu.',
      },
      gold_bt_hurl: {
        text: 'Před: Přiblížení 1.\nZásah: Přitažení 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.\nIhned: Můžeš utratit {2}. Pokud tak učiníš, proveď Úder.',
      },
      gold_bt_rise: {
        text: 'Pokud jsi zahájil Úder, +2 Síla.\nZásah: Odtlačení 2. Dober 1.',
        boostText: '[+] +6 Obrana.\nIhned: Dober 1.',
      },
      gold_bt_slam: {
        text: 'Zásah: Odtlačení nebo Přitažení 1.\nPo: Ztrať veškerou Zbroj.',
        boostText: '[+] +1 Síla.\nIhned: Utrať až {5}. Za každý bod dober 2.',
      },
      gold_bt_smash: {
        text: 'Pokud jsi zahájil Úder, +2 Zbroj.\nPo: Dober 2.',
        boostText: '[+] +2 Síla.\nZásah: Výhoda.',
      },
      gold_bt_spin: {
        text: 'Pokud jsi zahájil Úder, +2 Obrana.\nZásah: Odtlačení nebo Přitažení 2, Výhoda.',
        boostText: '[+] Soupeři nemohou Postoupit přes tebe.\nNa začátku tvého tahu přidej tuto kartu do Ukazatele.',
      },
      gold_bt_swing: {
        text: 'Pokud jsi zahájil Úder, +2 Rychlost.\nZásah: Přiblížení 1, Výhoda.',
        boostText: '[+] +1 Síla.\nIhned: Utrať až {3}. Za každý bod Přiblížení 1.',
      },
      gold_burn_it_down: {
        text: 'Zásah: Přiblížení 8.',
        boostText: 'Postup nebo Ústup 1. Můžeš vrátit Speciální kartu z odkládacího balíčku do Ruky.',
      },
      gold_down_with_the_system: {
        text: 'Při ověření: pokud je tato karta EX, získá +4 Sílu a stojí o [2] více.',
        boostText: '[+] +1 Síla, +1 Zbroj.\nIhned: Můžeš vrátit Speciální kartu z odkládacího balíčku do Ruky.',
      },
      // Slayer
      slayer_mappa_hunch: {
        text: 'Před: Přiblížení 2.\nZásah: Získej Výhodu.',
        boostText: '[+] Před: Přiblížení 1. +1 Síla.',
      },
      slayer_pilebunker: {
        text: 'Před: Postup 1.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +1 Obrana.',
      },
      slayer_dandy_step: {
        text: 'Před: Ústup 1. Pokud Úder zahájil soupeř, +2 Rychlost.\nZásah: Postup 2. Dober 1.',
        boostText: 'Pohyb až o 2.',
      },
      slayer_bloodsucking_universe: {
        text: 'Ignoruje Obranu.\nZásah: Získej 2 životy.',
        boostText: '[+] +1 Zbroj, +1 Obrana. Zásah: Získej 1 život.',
      },
      slayer_masters_hammer: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 1. Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Zbroj, +2 Obrana.',
      },
      slayer_super_mappa_hunch: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 3.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
      slayer_last_horizon: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.\nZásah: Odtlačení 3. Získej Výhodu.',
        boostText: '[+] +2 Síla, +1 Zbroj. Ihned: Proveď Úder.',
      },
    },
  });
})();
