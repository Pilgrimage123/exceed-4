// Czech ('cs') Locale Overlay — BlazBlue Roster (12 fighters, 96 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      ragna: {
        blurb: 'Životy vysávající rváč. Každý zásah léčí a aktivace Exceedu přinese zásadní obrat.',
        innateText: 'Základní — Zásah: Získej 1 život.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1, Přibliž se až o 1 a proveď Úder.\nZásah: +1 Síla a získej 2 životy.',
        overdriveText: 'Utrp 1 nesmrtící poškození, poté můžeš Odtlačit 1.',
      },
      jin: {
        blurb: 'Zónovač zaměřený na karetní výhodu. Platí Ukazatelem za dobírání a zmrazuje soupeře na místě.',
        innateText: 'Základní — Při vyložení útoku můžeš utratit [1] a získat „Po: Dober 2.“',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 2.\nZásah: Soupeř musí odhodit 1 kartu. Po: Dober 1.',
        overdriveText: 'Dober 1.',
      },
      noel: {
        blurb: 'Rychlostní střelkyně. Kupuje iniciativu za Ukazatel a pak si drží tah.',
        innateText: 'Základní — Když zahajuješ Úder, můžeš utratit [1] pro +1 Rychlost.',
        exceedText: 'Exceed — Když zahajuješ Úder, tvůj útok má +1 Rychlost a „Zásah: Výhoda.“',
        overdriveText: 'Přiblížení nebo Ústup 1.',
      },
      taokaka: {
        blurb: 'Chaotický nápor. Údery naslepo skáčou vpřed; v Exceedu se vrhá vpřed každý útok.',
        innateText: 'Základní — Když zahajuješ Úder Úderem naslepo, tvůj útok má „Před: Postup 2, poté můžeš utratit {1} pro Ústup 2.“',
        exceedText: 'Exceed — Když zahajuješ Úder, tvůj útok má „Před: Postup 2, poté můžeš Ustoupit o 2.“',
        overdriveText: 'Postup nebo Ústup 2.',
      },
      tager: {
        blurb: 'Nepohnutelný magnet. Po vlastních je pomalý, ale přitahuje soupeře na Dosah 1 a drží ho tam.',
        innateText: 'Základní — Pokud bys měl Postoupit nebo Ustoupit o 3 či více, posuň se jen o 2.\nKdyž zahajuješ Úder, můžeš utratit [1] pro Přitažení 2.',
        exceedText: 'Exceed — Pokud bys měl Postoupit nebo Ustoupit o 3 či více, můžeš se posunout jen o 2.\nTvé útoky mají +1 Sílu a +4 Obranu.',
        overdriveText: 'Můžeš Přitáhnout 2.',
      },
      nu13: {
        blurb: 'Zónovačka přivolávající meče. Za Energii si kupuje Dosah a v Exceedu zasáhne téměř odkudkoli.',
        innateText: 'Základní — Při vyložení útoku můžeš utratit {1} pro +3~4 Dosah.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1.\nTvé útoky mají +0~4 Dosah a „Zásah: Můžeš Postoupit o 3.“',
        overdriveText: 'Ústup 1.',
      },
      bang: {
        blurb: 'Ninja prohledávající Balíček. Každý tah hledá potřebnou kartu a pak udeří posílenými EX Údery.',
        innateText: 'Základní — Akce: Podívej se na vrchní 2 karty Balíčku, 1 dober a druhou odhodí.',
        exceedText: 'Exceed — Při aktivaci Exceedu proveď Úder.\nTvé EX útoky mají +1 Sílu.',
        overdriveText: 'Vrať do Ruky všechny kopie karty odhozené efektem Přetížení (včetně jí samé) z odkládacího balíčku.',
        actionLabel: 'Podívej se na vrchní 2 karty Balíčku, 1 dober a druhou odhoď',
      },
      hakumen: {
        blurb: 'Stroj na Ukazatel s obrovskou cenou Exceedu — nasbírej osm karet a pak jsou všechny Ultra údery zdarma.',
        innateText: 'Základní — Po dobrání na konci tahu přidej vrchní kartu Balíčku do Ukazatele (lícem nahoru).',
        exceedText: 'Exceed — Při aktivaci Exceedu zamíchej odkládací balíček do Balíčku.\nVšechny ceny v Ukazateli se snižují na 0 a berou se jako plně zaplacené.',
        overdriveText: 'Vrať kartu ze svého Přetížení do Ruky.',
      },
      platinum: {
        blurb: 'Motor Posílení. Po každé výměně otočí zdarma Trvalé posílení z vrchu Balíčku a v Exceedu si udrží to, které se jí hodí.',
        innateText: 'Základní — Úklid: Můžeš odhalit vrchní kartu Balíčku. Pokud má Trvalé posílení, zahraj ho a Udrž ho; jinak ji odhoď.',
        exceedText: 'Exceed — Úklid: Můžeš odhalit vrchní kartu Balíčku. Pokud má Trvalé posílení, zahraj ho; jinak ji odhoď. V obou případech můžeš Udržet jedno ze svých Trvalých posílení.',
        overdriveText: 'Pokud má odhozená karta Trvalé posílení, zahraj toto Posílení.',
      },
      makoto: {
        blurb: 'Nespoutaná veverčí bojovnice protiúderů s těžkými mosaznými tonfami. Odráží soupeřovy rány obrněnými Speciálními protiúdery, vrací tvrdé zásahy za 5+ poškození pro Ukazatel a zakončuje Astrálním úderem Planet Crusher.',
        innateText: 'Základní — Když se bráníš Speciálním nebo Ultra útokem, má +1 Zbroj a +1 Obrana. Po: Pokud tvůj útok způsobil 5 nebo více poškození, přidej vrchní kartu Balíčku do Ukazatele.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a získej 1 život. Když se bráníš Speciálním nebo Ultra útokem, má +1 Zbroj a +1 Obrana. Kdykoli jsi zasažena útokem a nejsi Omráčena, tvůj Speciální nebo Ultra útok má +2 Síla. Po: Pokud tvůj útok způsobil 5 nebo více poškození, získej 1 život a přidej vrchní kartu Balíčku do Ukazatele.',
        overdriveText: 'Vyber: Přiblížení 1 nebo Dober 1.',
      },
      mai: {
        blurb: 'Přesná kopinice s magickým kopím Gallia Sphyra. Ovládá střední boj přesně na Dosahu 2–3, vklouzne do ideální vzdálenosti útoky Tsukihana a Suzuran a ladí rozestup Přetížením.',
        innateText: 'Základní — Když zahájíš Úder na Dosahu 2 nebo 3, tvůj útok má +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu. Když zahájíš Úder na Dosahu 2 nebo 3, tvůj útok má +1 Síla a +1 Rychlost. Zásah (Dosah 2–3): Můžeš Odtlačit 1 nebo Přitáhnout 1.',
        overdriveText: 'Vyber jednu možnost: Postup 1, Ústup 1 nebo Dober 1.',
      },
      rachel: {
        blurb: 'Aristokratická upírka ovládající vítr Silpheed a hromosvodné pasti. Každý tah posouvá soupeře větrem, udržuje bleskové zóny Tiny Lobelia na Dosahu 2–4 a znehybňuje útěky žabákem George XIII.',
        innateText: 'Základní — Akce: Odtlačení 1 nebo Přitažení 1.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Odtlačení 2. Akce: Odtlačení 1 nebo Přitažení 1 a dober 1. Dokud máš ve hře Trvalé posílení, tvé útoky mají +1 Rychlost a +0~1 Dosah.',
        overdriveText: 'Vyber jednu možnost: Odtlačení 1, Přitažení 1 nebo Dober 1.',
        actionLabel: 'Odtlačení 1 nebo Přitažení 1',
      },
    },
    cards: {
      // Ragna
      ragna_blood_scythe: {
        text: 'Před: Postup 1.\nZásah: Přidej vrchní kartu odkládacího balíčku do Ukazatele.',
        boostText: '[+] Ihned: Přiblížení 1 a dober 1.\nZásah: Získej 2 životy.',
      },
      ragna_dead_spike: {
        text: 'Zásah: Odtlačení 1.\nPo: Přiblížení 1 nebo 2.',
        boostText: '[+] +1 Rychlost.\nZásah: Odtlačení 1 nebo 2.',
      },
      ragna_gauntlet_hades: {
        text: 'Ignoruje Zbroj.\nPřed: Postup 1 nebo 2. Pokud jsi Postoupil přes soupeře, tento útok nezasáhne.',
        boostText: '[+] Ihned: Dober 2.\nZásah: Výhoda.',
      },
      ragna_hells_fang: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2 a Výhoda.',
        boostText: '[+] +1 Síla, +2 Zbroj.\nIhned: Můžeš utratit 2 životy pro dobrání 1 karty.',
      },
      ragna_inferno_divider: {
        text: 'Zásah: Pokud jsi tento Úder zahájil, +2 Síla a Odtlačení 1.',
        boostText: '[+] +1 Síla a Imunita proti Omráčení.',
      },
      ragna_carnage_scissors: {
        text: 'Útoky na Dosah 4–5 tě nezasáhnou.\nPřed: Přiblížení 4.',
        boostText: '[+] +2 Síla.\nIhned, Dosah 1: Odtlačení 2 a Úder.',
      },
      ragna_devoured_by_darkness: {
        text: 'V Exceedu +0~1 Dosah a +1 Rychlost.\nZásah: Získej 3 životy.',
        boostText: 'Utrať až 5 životů a dober tolik karet. Proveď další akci.',
      },
      ragna_black_onslaught: {
        text: 'Před: Pokud máš přesně 1 život, +6 Síla.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Jin
      jin_crystal_strike: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 1.',
        boostText: '[+] Ignoruje Zbroj.\nIhned: Úder. Zásah: Přidej tuto kartu do Ukazatele.',
      },
      jin_dual_ice_strike: {
        text: 'Zásah: Odtlačení 2. Pokud je soupeř na okraji arény, Výhoda.',
        boostText: '[+] Soupeř se nemůže hýbat.\nNa konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
      },
      jin_ice_blade: {
        text: 'Zásah: Přiblížení až o 2, poté dober 1.',
        boostText: 'Odtlačení 1, dober 1, proveď další akci.',
      },
      jin_permafrost: {
        text: 'Zásah: Pokud máš v Ruce více karet než soupeř, +2 Síla.\nPo: Přiblížení 1 a dober 1.',
        boostText: '[+] +4 Obrana.\nIhned: Dober 2.',
      },
      jin_violent_ice: {
        text: 'Zásah: Pokud jsi tento Úder zahájil, +2 Síla.',
        boostText: '[+] Ihned: Úder.\nZásah: +1 Síla. Můžeš Postoupit nebo Ustoupit o 1. Výhoda.',
      },
      jin_ice_fang: {
        text: 'Exceed: +1 Síla, +1 Zbroj.\nZásah: Přiblížení 1–3.',
        boostText: 'Oba hráči doberou nebo odhodí karty, dokud nebudou mít v Ruce 4 karty.',
      },
      jin_moonsong: {
        text: 'Zásah: Výhoda.',
        boostText: '[+] +2 Rychlost.\nIhned: Úder.',
      },
      jin_arctic_dungeon: {
        text: 'X = počet karet v tvé Ruce.\nZásah: Soupeř musí odhodit celou Ruku.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Noel
      noel_assault_through: {
        text: 'Před: Postup 1.\nZásah: Odtlačení 3, Výhoda.',
        boostText: 'Přiblížení 1 a Úder.',
      },
      noel_muzzle_filter: {
        text: 'Před: Přiblížení 1.\nZásah: Můžeš utratit {1}. Pokud tak učiníš, ignoruje Obranu.',
        boostText: 'Dober 3 a Úder.',
      },
      noel_optic_barrel: {
        text: 'Před: Můžeš utratit {1} pro +1~2 Dosah.\nPo: Můžeš Postoupit o 2.',
        boostText: '[+] +1 Síla.\nIhned: Úder.',
      },
      noel_spring_raid: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2.',
        boostText: '[+] Ihned: Přiblížení 2.\nZásah: Přidej tuto kartu do Ukazatele a Výhoda.',
      },
      noel_type_one: {
        text: 'Před: Postup 2. Pokud jsi Postoupil přes soupeře, jeho útoky tě nezasáhnou.',
        boostText: '[+] +1 Rychlost.\nZásah: Přidej tuto kartu do Ukazatele a Výhoda.',
      },
      noel_bullet_storm: {
        text: 'Ignoruje Zbroj.',
        boostText: 'Podívej se na soupeřovu Ruku, poté proveď Úder.',
      },
      noel_zero_gun_fenrir: {
        text: 'Zásah: Odtlačení 2, dober 2.',
        boostText: '[+] Ihned: Úder.\nPřed: Postup 2.',
      },
      noel_valkyrie_veil: {
        text: 'Imunita proti Omráčení.\nPřed: Pokud jsi byl zasažen, +4 Síla a můžeš dobrat 1–4 karty.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Taokaka
      tao_cat_spirit_one: {
        text: 'Zásah: Utrať až {2} pro +1 Sílu za každý bod.\nPo: Ústup 2.',
        boostText: '[+] Ihned: Úder.\nZásah: Dober 2.',
      },
      tao_double_paw_strike: {
        text: 'Před, Dosah 1: +2 Síla.\nZásah: Odtlačení 1.',
        boostText: 'Postup 3.',
      },
      tao_kitty_litter_special: {
        text: 'Zásah: Přiblížení 2, Výhoda.\nPo: Dober 1.',
        boostText: 'Postup nebo Ústup 1, poté Úder.',
      },
      tao_slashy_slashy: {
        text: 'Zásah: Utrať až {2}. Za každý bod dober 1 a +1 Síla.\nPo: Odtlačení 2.',
        boostText: 'Podívej se na vrchní kartu Balíčku. Můžeš ji odhodit nebo vrátit zpět. Poté proveď Úder naslepo.',
      },
      tao_trick_edge: {
        text: 'Ignoruje Obranu.\nPřed: Pokud jsi na okraji arény, Přiblížení 3.',
        boostText: 'Pokud je soupeř na Dosah 1, Ústup 2 a Úder.',
      },
      tao_hexa_edge: {
        text: 'Zásah: Odtlačení 2, Výhoda.',
        boostText: '[+] Ihned: Polož kartu z Ruky na vršek Balíčku, poté proveď Úder naslepo. Zásah: Výhoda.',
      },
      tao_imma_beat_the_crap_outta_you: {
        text: 'Před: Přiblížení 2.',
        boostText: '[+] Ihned: Úder.\nZásah: Postup nebo Ústup 3.',
      },
      tao_attack_meow_pow: {
        text: 'Před: Postup 4.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Iron Tager
      tager_atomic_collider: {
        text: 'Před: Přitažení 2.\nZásah: Přitažení 1 nebo 2.',
        boostText: '[+] +2 Síla.\nIhned: Úder.',
      },
      tager_crimson_punisher: {
        text: 'Ignoruje Zbroj.\nPo: Přiblížení 1.',
        boostText: '[+] +0~1 Dosah.\nIhned: Úder.',
      },
      tager_gigantic_tager_driver: {
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +3 Zbroj.',
      },
      tager_sledgehammer: {
        text: 'Před: Přiblížení 1.\nZásah: Přiblížení 1.',
        boostText: 'Pokud je soupeř na Dosah 1, přidej tuto kartu do Ukazatele a dober 1.',
      },
      tager_spark_bolt: {
        text: 'Za každou kartu v Ukazateli +1 Rychlost.\nZásah: Přitažení 2, Výhoda.',
        boostText: '[+] -2 Rychlost, +4 Zbroj.\nNelze tě Odtlačit ani Přitáhnout.',
      },
      tager_genesic_emerald_tager_buster: {
        text: 'Před: Utrať až [2] pro Přitažení 1 za každou utracenou kartu z Ukazatele.',
        boostText: 'Přiblížení 2, Úder.',
      },
      tager_magna_tech_wheel: {
        text: 'Před: Utrať až [2] pro Přiblížení 1 za každou utracenou kartu z Ukazatele.\nZásah, Exceed: +4 Síla.',
        boostText: '[+] +2 Síla, +2 Zbroj, +2 Obrana.',
      },
      tager_king_of_tager: {
        text: 'Když jsi zasažen, po efektech Zásahu +3 Zbroj za každou kartu v Ukazateli.\nPřed: Přitažení 1 nebo 2.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Nu-13
      nu_sickle_storm: {
        text: 'Zásah: Pokud jsi na Dosah 5+, Výhoda. Jinak Odtlačení nebo Přitažení 2.',
        boostText: '[+] +1 Rychlost.\nZásah: Můžeš Odtlačit nebo Přitáhnout 1.',
      },
      nu_spike_chaser: {
        text: 'Před: Utrať až {3} pro +0~1 Dosah za každý bod.\nPo: Ústup 2.',
        boostText: '[+] -2~0 Dosah.\nIhned: Dober 1.',
      },
      nu_supra_rage: {
        text: 'Před: Můžeš Ustoupit o 1.\nZásah: Odtlačení 1.',
        boostText: 'Postup nebo Ústup 3.',
      },
      nu_sword_dance: {
        text: 'Před: Dober 2.\nZásah: Utrať až {4} pro +1 Sílu za každý bod.',
        boostText: '[+] Soupeři se nemohou hýbat.\nNa začátku tvého příštího tahu přidej tuto kartu do Ukazatele.',
      },
      nu_sword_summoner: {
        text: 'Zásah, Dosah 4: +3 Síla.\nPo: Pokud je soupeř Omráčen, dober 1.',
        boostText: 'Ústup 2. Pokud jsi na Dosah 4–5, proveď Úder.',
      },
      nu_calamity_sword: {
        text: '',
        boostText: 'Zamíchej svou Ruku do Balíčku. Dober 5.',
      },
      nu_legacy_edge: {
        text: 'Útoky na Dosah 5+ tě nezasáhnou.\nZásah: Výhoda, poté Postup nebo Ústup až o 8.',
        boostText: 'Pokud je soupeř na Dosah 1, Odtlačení 3 a dober 2.',
      },
      nu_sword_of_destruction: {
        text: 'Zásah, Dosah 1: +10 Síla.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Bang
      bang_shuriken: {
        text: 'Před: Dober 1, poté můžeš zahrát Posílení z Ruky bez placení ceny (neprováděj Úder ani další akce).',
        boostText: 'Vrať Trvalé posílení ze hry do Ruky jeho vlastníka.\nDober 1 nebo proveď další akci.',
      },
      bang_pulverizing_blast: {
        text: 'Před: Postup 3.\nPo: Pokud jsi byl zasažen, Postup nebo Ústup až o 2.',
        boostText: 'Postup 3. Pokud jsi takto Postoupil přes soupeře, Postup nebo Ústup 1, poté dober 1.',
      },
      bang_palm_thrust: {
        text: 'Zásah: Odtlačení 2, Výhoda.\nPo: Pokud je soupeř Omráčen, můžeš se Přiblížit o 2.',
        boostText: '[+] Ihned: Dober 1.\nPo: Postup nebo Ústup 1.',
      },
      bang_void_tempest_kick: {
        text: 'Ignoruje Obranu.\nZásah: Soupeř náhodně odhodí 1 kartu.\nPo: Dober 1.',
        boostText: '[+] Zásah: +1 Síla, Výhoda. Poté přidej tuto kartu do Ukazatele.',
      },
      bang_fatal_eruption: {
        text: 'Zásah: Odtlačení 8, Přiblížení 4 a dober 1.',
        boostText: '[+] Před: Můžeš Postoupit nebo Ustoupit o 2.',
      },
      bang_hyper_shadowstep: {
        text: 'Cena v Ukazateli je 0, pokud máš v Přetížení 4 unikátní Speciální karty.\nPřed: Přiblížení 8, poté Postup 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.\nIhned: Úder.',
      },
      bang_infinite_chaos: {
        text: 'Zásah: Můžeš přidat libovolnou kartu z odkládacího balíčku do Ukazatele.',
        boostText: '[+] +1 Rychlost.\nIhned: Postup 2, poté Úder.\nPo, Exceed: Vrať tuto kartu do Ruky.',
      },
      bang_the_ultimate_bang: {
        text: 'Před: Ústup až o 1.\nZásah: +1 Síla za každou kartu v odkládacím balíčku.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Hakumen
      haku_enma: {
        text: 'Před: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, Přiblížení 1.',
        boostText: '[+] Útoky na Dosah 4~5 tě nezasáhnou.\nÚklid: Pokud je soupeř na Dosah 4 nebo 5, můžeš utratit {1} pro Udržení.',
      },
      haku_guren: {
        text: 'Zásah: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, Přiblížení 1–2 a Výhoda.',
        boostText: '[+] Před: Utrať až [3] pro +1 Sílu za každou kartu.',
      },
      haku_renka: {
        text: 'Zásah: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, Odtlačení 1–2.',
        boostText: '[+] +0~1 Dosah.\nIhned: Úder.',
      },
      haku_yanagi: {
        text: 'Před: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, Přiblížení 2.\nZásah: Pokud jsi byl zasažen, +2 Síla.',
        boostText: '[+] Zásah: Postup až o 1. Soupeř náhodně odhodí 1 kartu.',
      },
      haku_zantetsu: {
        text: 'Před: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, ignoruje Zbroj.\nZásah: Musíš utratit [1], pokud můžeš. Pokud tak učiníš, +3 Síla.',
        boostText: 'Pokud jsi na Dosah 3, Přiblížení 2 a Úder.',
      },
      haku_kokuujin_shippu: {
        text: 'Zásah, Dosah 1~2: +4 Síla.',
        boostText: '[+] Imunita proti Omráčení.\nPřed: Pokud jsi byl zasažen, +3 Síla a přidej tuto kartu do Ukazatele.',
      },
      haku_kokuujin_yukikaze: {
        text: 'Imunita proti Omráčení. Tvé životy nemohou během tohoto Úderu klesnout pod 1.\nPřed: Pokud jsi byl zasažen, +6 Síla a Přiblížení 8.\nZásah: Postup 2.',
        boostText: '[+] +0~1 Dosah, +2 Zbroj, +2 Obrana.',
      },
      haku_akumetsu: {
        text: 'Soupeři se nemohou hýbat. Útoky na Dosah 1 tě nezasáhnou.\nÚklid: Zapečeť tuto kartu.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },

      // Platinum
      plat_dramatic_sammy: {
        text: 'Ignoruje Zbroj a Obranu.\nPřed: Postup 1–2.\nZásah: Výhoda. Můžeš Udržet jedno ze svých Trvalých posílení.',
        boostText: '[+] Zásah, Dosah 2: +2 Síla.',
      },
      plat_dream_sally: {
        text: 'Zásah: Pokud se soupeř během tohoto Úderu pohnul nebo byl posunut, +2 Síla.',
        boostText: '[+] Po: Dober 1, poté vrať svůj útok na vršek Balíčku.',
      },
      plat_happy_magicka: {
        text: 'Zásah: Pokud jsi byl zasažen, soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +2 Rychlost.\nPřed: Ústup 2.',
      },
      plat_mami_circular: {
        text: 'Před: Postup 3. Pokud jsi Postoupil přes soupeře, ignoruje Zbroj.',
        boostText: '[+] -1 Rychlost, +5 Obrana.',
      },
      plat_mystique_momo: {
        text: 'Před: Můžeš odhodit jedno ze svých Trvalých posílení ze hry pro +2 Sílu.',
        boostText: '[+] Před: Přitažení 2.',
      },
      plat_cure_dot_typhoon: {
        text: 'Před: Postup 1 nebo 2.\nPo: Můžeš položit kartu z odkládacího balíčku na vršek Balíčku.',
        boostText: '[+] +1~2 Dosah, +1 Rychlost.',
      },
      plat_miracle_jeanne: {
        text: 'Před: Můžeš zahrát až 2 Trvalá posílení z odkládacího balíčku.\nPo: Udrž všechna svá Posílení.',
        boostText: '[+] +2 Zbroj.\nZásah: Pokud má soupeř Obranu 3 nebo více, +2 Síla. Jinak -1 Síla.',
      },
      plat_shining_layered_force: {
        text: 'Před: Odtlačení nebo Přitažení 2.\nZásah: Odtlačení 8.',
        boostText: 'Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },
      // Makoto Nanaya
      makoto_comet_cannon: {
        text: 'Po: Přiblížení 2.',
        boostText: '[+] +1 Rychlost, +0~1 Dosah.',
      },
      makoto_asteroid_vision: {
        text: 'Před: Postup 2. Pokud jsi přešel přes soupeře, +1 Síla.',
        boostText: 'Postup 2, poté proveď Úder.',
      },
      makoto_lightning_arrow: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] Před: Přiblížení 2. +1 Síla.',
      },
      makoto_lunatic_upper: {
        text: 'Pokud Úder zahájil soupeř, +1 Rychlost.\nIgnoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Obrana. Při obraně +1 Zbroj, +1 Síla.',
      },
      makoto_mars_chopper: {
        text: 'Před: Přiblížení 1. Ignoruje Obranu.',
        boostText: '[+] +1 Síla, +2 Obrana.',
      },
      makoto_big_bang_smash: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 3. Získej Výhodu.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
      makoto_particle_flare: {
        text: 'Před: Přiblížení 2. Ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      makoto_planet_crusher: {
        text: 'Před: Přiblížení 2. Ignoruje Zbroj.\nZásah: Odtlačení 4.',
        boostText: 'Přiblížení 3. Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },
      // Mai Natsume
      mai_outseal: {
        text: 'Zásah: Odtlačení 1.\nPo: Ústup 1.',
        boostText: '[+] +1 Rychlost, +0~1 Dosah.',
      },
      mai_suzuran: {
        text: 'Před: Přiblížení 1.\nZásah: Získej Výhodu.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      mai_gallia_sphyra: {
        text: 'Ignoruje Zbroj.\nZásah: Přitažení 2. Dober 1.',
        boostText: '[+] +1 Síla, +0~1 Dosah.',
      },
      mai_tsukihana: {
        text: 'Před: Ústup 1.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      mai_kagetsu: {
        text: 'Zásah: Odtlačení 2.\nPo: Ústup 1.',
        boostText: '[+] +2 Zbroj, +1 Obrana.',
      },
      mai_shikizakura: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Pohyb až o 2. Dober 1.',
      },
      mai_senhime: {
        text: 'Před: Přiblížení 1. Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      mai_himeyuri: {
        text: 'Ignoruje Zbroj a Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: 'Pohyb až o 2. Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },
      // Rachel Alucard
      rachel_tiny_lobelia: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] Konec Úderu: Pokud je soupeř na Dosahu 2–4, ztratí 1 život. Udrž: Pokud jsi nebyl Omráčen.',
      },
      rachel_george_xiii: {
        text: 'Soupeř se během tohoto Úderu nemůže pohybovat.\nZásah: Odtlačení 1.',
        boostText: '[+] Soupeř se během tohoto Úderu nemůže pohybovat.',
      },
      rachel_sword_iris: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: 'Odtlačení 1. Dober 1.',
      },
      rachel_impish_gypsophila: {
        text: 'Zásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Ústup 1, poté proveď Úder.',
      },
      rachel_pumpkin: {
        text: 'Zásah: Přitažení 2. Dober 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      rachel_baden_baden_lily: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Odtlačení 2. Dober 1.',
      },
      rachel_tempest_dahlia: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      rachel_clownish_calendula: {
        text: 'Ignoruje Zbroj a Ignoruje Obranu.\nZásah: Odtlačení 4.',
        boostText: 'Odtlačení 2. Dober 2. Zapečeť tuto kartu a proveď další akci.',
      },
    },
  });
})();
