// Czech ('cs') Locale Overlay — Final Fight Roster (10 fighters, 70 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      haggar: {
        blurb: 'Starosta Metro City se smrtícím suplexem a železnou vůlí zápasníka. Zahání soupeře do polí 1 a 9 pomocí +1 bonusového posunu při Odtlačení i Přitažení a v Exceedu drtí rohy údery ignorujícími Zbroj.',
        innateText: 'Základní — Tvé Speciální a Ultra útoky na Dosahu 1 mají +1 Zbroj. Když tvůj Speciální nebo Ultra útok zasáhne a Odtlačí nebo Přitáhne soupeře, posuň ho o 1 pole dál směrem k Poli 1 nebo Poli 9, pokud se tím směrem pohybuje.',
        exceedText: 'Exceed — Při aktivaci Exceedu Odtlač nebo Přitáhni soupeře o 2 pole a dober 1 kartu. Tvé Speciální a Ultra útoky na Dosahu 1 mají +1 Zbroj a (pokud je soupeř na Poli 1 nebo Poli 9) +2 Síla a Ignoruje Zbroj. Zahánění do rohu platí dál.',
      },
      cody: {
        blurb: 'Pouliční rváč, který mění obyčejný pohyb v drtivou setrvačnost. Zaplatí 1 Energii, aby vykročil vpřed nebo vzad přímo do nabitého Criminal Upperu nebo Ruffian Kicku.',
        innateText: 'Základní — Akce (1 Energie): Pohni se o 1 (smíš projít), potom Úder. Speciální a Ultra útoky během tohoto Úderu mají +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu se můžeš pohnout až o 1 pole a dobereš 1 kartu. Akce (1 Energie): Pohni se až o 2 (smíš projít), potom Úder. Speciální a Ultra útoky během tohoto Úderu mají +2 Síla.',
        actionLabel: 'Pohyb 1, potom Úder (+1 Síla)',
        actionLabelExceeded: 'Pohyb 2, potom Úder (+2 Síla)',
      },
      guy: {
        blurb: 'Mistr nindžucu stylu Bushin-ryu a bleskových přeběhů přes soupeře. Svou akcí Postup se vrhá skrz protivníky, aby dobíral karty a zasypával pomalejší obranu.',
        innateText: 'Základní — Jednou za Tah, když přejdeš přes soupeře, dober 1 kartu.\nAkce (1 Energie): Postup 1 (smíš projít přes soupeře).',
        exceedText: 'Exceed — Při aktivaci Exceedu Postup 2 (smíš projít přes soupeře) a dober 1 kartu. Jednou za Tah, když přejdeš přes soupeře, dober 1 kartu; během Úderu navíc tento útok získá +1 Síla.\nAkce (1 Energie): Postup 2 (smíš projít přes soupeře).',
        actionLabel: 'Postup 1',
        actionLabelExceeded: 'Postup 2',
      },
      maki: {
        blurb: 'Hbitá mistryně tonfy ze školy Bushin-ryu s rychlým Exceedem za 2 karty z Ukazatele. Trestá pomalé útoky vysokou Rychlostí a po každém pohybu v Úderu se může stáhnout Ústupem 1.',
        innateText: 'Základní — Po Úderu, během něhož jsi se pohnul (Postup nebo Ústup), můžeš provést Ústup 1.',
        exceedText: 'Exceed — Při aktivaci Exceedu můžeš provést Ústup až o 2 pole a dobereš 1 kartu. Když zahájíš Speciální nebo Ultra útok na Dosahu 2–3, má +1 Síla a +1 Rychlost. Po Úderu, během něhož jsi se pohnul, můžeš provést Ústup 1.',
      },
      poison: {
        blurb: 'Pragmatická bojovnice s bičem z Metro City ovládající střední vzdálenost. Řídí pásmo Dosahu 2–4 vysokou Rychlostí a v Exceedu za 1 Energii při vyložení mění Dosah libovolného útoku.',
        innateText: 'Základní — Když zahájíš Speciální nebo Ultra útok na Dosahu 2–4, má +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu Odtlačení 1, Ústup 1 a dober 1 kartu. Když zahájíš Speciální nebo Ultra útok na Dosahu 2–4, má +1 Síla a +1 Rychlost. Při vyložení útoku můžeš utratit 1 Energii pro zvýšení nebo snížení jeho minimálního nebo maximálního Dosahu o 1 (min. 1).',
      },
      hugo: {
        blurb: 'Obrovitý kolos z Metro City a neoblomná zeď Zbroje. Prochází lehkými útoky na Dosahu 1–2 díky vrstvené Zbroji a Obraně a pak soupeře rozdrtí kartou Gigas Breaker.',
        innateText: 'Základní — Tvé Speciální a Ultra útoky na Dosahu 1–2 mají +1 Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přiblížení 2 a dober 1 kartu. Tvé Speciální a Ultra útoky na Dosahu 1–2 mají +1 Síla a +1 Zbroj.',
      },
      abigail: {
        blurb: 'Burácející obr se 7 Trvalými posíleními a kolosální Zbrojí. Na Základní straně drží těžší tempo (+2 Síla / −1 Rychlost, min. 0), dokud v Exceedu neodhodí omezení a nezaútočí s +3 Síla.',
        innateText: 'Základní — Dokud máš ve hře Trvalé posílení, tvé Speciální a Ultra útoky mají +2 Síla a −1 Rychlost (min. 0).',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Přiblížení 1. Dokud máš ve hře Trvalé posílení, tvé Speciální a Ultra útoky mají +3 Síla.',
      },
      sodom: {
        blurb: 'Velitel gangu Mad Gear s dvojicí katan a dvojím bojovým postojem. Na Dosahu 2–3 seká s vyšší Rychlostí a na Dosahu 1 přechází do silových chvatů s vyšší Sílou.',
        innateText: 'Základní — Když zahájíš Speciální nebo Ultra útok, získá +1 Rychlost na Dosahu 2–3, nebo +1 Síla na Dosahu 1.',
        exceedText: 'Exceed — Při aktivaci Exceedu se můžeš pohnout až o 1 pole a dobereš 1 kartu. Když zahájíš Speciální nebo Ultra útok, získá +2 Rychlost na Dosahu 2–3, nebo +2 Síla na Dosahu 1.',
      },
      belger: {
        blurb: 'Vypočítavý šéf gangu Mad Gear s opakovací kuší. Ovládá dlouhé uličky na Dosahu 4–8 pomocí Odtlačení a odhazování karet soupeře a drží protivníky mimo Dosah 2.',
        innateText: 'Základní — Když zahájíš Speciální nebo Ultra útok na Dosahu 4 nebo větším, má +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu Ústup 2 a dober 1 kartu. Když zahájíš Speciální nebo Ultra útok na Dosahu 4 nebo větším, má +1 Síla a +1 Rychlost.',
      },
      rolento: {
        blurb: 'Taktik Rudých baretů proměňující ulice Metro City v minové pole. Pomocí Trvalých posílení klade pod soupeře Miny za 2 ztráty života a dráty s Odtlačením či Přitažením je do nich zahání.',
        innateText: 'Základní — Kdykoli zahraješ Trvalé posílení, umísti 1 žeton Miny na aktuální Pole arény soupeře (max. 2 neblokující Miny na desce). Kdykoli soupeř vstoupí na pole s Minou nebo na něm ukončí Úder, Minu odstraň a soupeř ztratí 2 životy.',
        exceedText: 'Exceed — Při aktivaci Exceedu Ústup 2 a odpal všechny Miny (je-li některá v Dosahu 1 od soupeře, způsobí mu ztrátu 2 životů). Tvé Speciální a Ultra útoky s Odtlačením nebo Přitažením mají +1 Síla. Kladení Min platí dál.',
      },
    },
    cards: {
      // Mike Haggar
      haggar_double_lariat: {
        text: 'Při vyložení můžeš ztratit 2 životy za +2 Zbroj a Imunitu proti Omráčení.\nPokud Úder zahájil soupeř, +2 Rychlost.',
        boostText: '[+] +1 Síla, +1 Zbroj.',
      },
      haggar_giant_haggar_press: {
        text: 'Před: Přiblížení 2.\nZásah: Posuň soupeře o 2.',
        boostText: '[+] Ihned: Přiblížení 2. +1 Síla.',
      },
      haggar_violent_axe: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      haggar_backbreaker: {
        text: 'Zásah: Odtlačení 1. Získej Výhodu.',
        boostText: 'Přitažení 2 (ne za tebe).',
      },
      haggar_mega_crash: {
        text: 'Před: Ztrať 1 život.\nZásah: Odtlačení 2.',
        boostText: 'Ztrať 1 život. Ústup až o 3. Dober 1.',
      },
      haggar_spinning_piledriver: {
        text: 'Před: Přiblížení 1.\nZásah: Postup 1 (smíš projít přes soupeře) a Odtlačení 2.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      haggar_final_haggar_buster: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2.',
        boostText: '[+] +3 Síla, +1 Obrana.',
      },

      // Cody Travers
      cody_rock_toss: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      cody_criminal_upper: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.',
        boostText: '[+] Ihned: Přiblížení 1. +1 Rychlost.',
      },
      cody_ruffian_kick: {
        text: 'Před: Postup 1.\nZásah: Odtlačení 2.',
        boostText: '[+] Ihned: Postup 1. +1 Síla.',
      },
      cody_bad_spray: {
        text: 'Ignoruje Zbroj.\nZásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Rychlost, +2 Obrana.',
      },
      cody_combat_knife: {
        text: 'Zásah: Dober 1.',
        boostText: '[+] +1 Síla, +1 Obrana.',
      },
      cody_dead_end_irony: {
        text: 'Před: Přiblížení 2.\nZásah: Získej Výhodu.',
        boostText: 'Pohyb 1, poté proveď Úder.',
      },
      cody_final_destruction: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla, +2 Rychlost.',
      },

      // Guy
      guy_bushin_flip: {
        text: 'Před: Postup 3 (smíš projít přes soupeře).',
        boostText: 'Postup až o 2. Dober 1.',
      },
      guy_hayagake: {
        text: 'Před: Přiblížení 2.\nZásah: Získej Výhodu.',
        boostText: 'Přiblížení 1, poté proveď Úder.',
      },
      guy_hozanto: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      guy_bushin_izuna_otoshi: {
        text: 'Zásah: Postup 1 (smíš projít přes soupeře) a dober 1.',
        boostText: '[+] +1 Síla. Zásah: Získej Výhodu.',
      },
      guy_tornado_sweep: {
        text: 'Pokud jsi během tohoto Úderu přešel přes soupeře, +2 Síla.',
        boostText: '[+] +1 Rychlost. Zásah: Dober 1.',
      },
      guy_bushin_gokusaiken: {
        text: 'Před: Postup 2.\nZásah: Dober 1. Získej Výhodu.',
        boostText: 'Postup 2 (smíš projít přes soupeře), poté proveď Úder.',
      },
      guy_bushin_hasoken: {
        text: 'Před: Přiblížení 1. Ignoruje Obranu.',
        boostText: '[+] +2 Síla, +2 Rychlost.',
      },

      // Maki Genryusai
      maki_genko: {
        text: 'Před: Postup 2 (smíš projít přes soupeře).\nZásah: Odtlačení 1.',
        boostText: '[+] Ihned: Postup 1. +1 Rychlost.',
      },
      maki_reppukyaku: {
        text: 'Před: Přiblížení 1.\nZásah: Ústup 2.',
        boostText: '[+] +1 Rychlost. Po: Ústup 2.',
      },
      maki_tengu_daoshi: {
        text: 'Zásah: Posuň soupeře o 2 (Odtlačení nebo Přitažení).',
        boostText: 'Odtlačení nebo Přitažení 1.',
      },
      maki_hassoukyaku: {
        text: 'Ignoruje Zbroj.\nPo: Ústup 1.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      maki_tonfa_spin: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.',
        boostText: 'Ústup 1. Přidej tuto kartu do Ukazatele.',
      },
      maki_bushin_gouraiha: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 2.',
        boostText: '[+] Ihned: Dober 1. +1 Síla, +1 Rychlost.',
      },
      maki_ajaratengu: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.\nZásah: Ústup 2.',
        boostText: 'Ústup 1, poté proveď Úder.',
      },

      // Poison
      poison_aeolus_edge: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      poison_whip_of_love: {
        text: 'Zásah: Odtlačení 2.',
        boostText: 'Odtlačení 1. Ústup 1.',
      },
      poison_love_me_tender: {
        text: 'Před: Postup 1.\nZásah: Ústup 2.',
        boostText: '[+] Ihned: Ústup 2. +1 Rychlost.',
      },
      poison_kissed_by_a_goddess: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Zásah: Odtlačení 1.',
      },
      poison_shocking_heel: {
        text: 'Ignoruje Zbroj.\nZásah: Dober 1.',
        boostText: '[+] +1 Síla, +1 Obrana.',
      },
      poison_love_storm: {
        text: 'Zásah: Odtlačení 2. Ústup 1.',
        boostText: 'Ústup 2. Dober 1.',
      },
      poison_kiss: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +0~1 Dosah.',
      },

      // Andore (Hugo)
      hugo_meat_squasher: {
        text: 'Před: Postup 3.\nZásah: Odtlačení 1.',
        boostText: '[+] Ihned: Přiblížení 1. +1 Zbroj, +2 Obrana.',
      },
      hugo_monster_lariat: {
        text: 'Před: Přiblížení 2.',
        boostText: '[+] +1 Síla, +1 Zbroj.',
      },
      hugo_palm_bomber: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: 'Odtlačení 1. Dober 1.',
      },
      hugo_shootdown_backbreaker: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.\nZásah: Získej Výhodu.',
        boostText: '[+] +2 Zbroj. Zásah: Odtlačení 1.',
      },
      hugo_moonsault_press: {
        text: 'Nemůžeš být Odtlačen ani Přitažen.',
        boostText: 'Přidej tuto kartu do Ukazatele.',
      },
      hugo_gigas_breaker: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      hugo_hammer_frenzy: {
        text: 'Ignoruje Obranu.\nZásah: Získej Výhodu.',
        boostText: '[+] +3 Síla, +1 Zbroj.',
      },

      // Abigail
      abigail_nitro_charge: {
        text: 'Před: Přiblížení 2.',
        boostText: '[+] +1 Zbroj. Před: Přiblížení 1.',
      },
      abigail_bay_area_sunrise: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] +1 Síla, +1 Obrana.',
      },
      abigail_hungabee: {
        text: 'Pokud Úder zahájil soupeř, +1 Rychlost a +1 Zbroj.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Zásah: Odtlačení 1.',
      },
      abigail_tire_toss: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      abigail_abigail_punch: {
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Rychlost, +1 Obrana.',
      },
      abigail_abigail_smasher: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla. Ihned: Proveď Úder.',
      },
      abigail_metro_city_express: {
        text: 'Před: Postup 2. Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +3 Síla, +1 Zbroj.',
      },

      // Sodom
      sodom_jigoku_scrape: {
        text: 'Zásah: Přitažení 1 (ne za tebe).',
        boostText: '[+] Ihned: Přitažení 1 (ne za tebe). +1 Rychlost.',
      },
      sodom_shiraha_catch: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Zásah: Dober 1.',
      },
      sodom_kouten_oki: {
        text: 'Ignoruje Zbroj.\nPo: Ústup 1.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      sodom_butsumetsu_buster: {
        text: 'Před: Přiblížení 2.\nZásah: Posuň soupeře o 1.',
        boostText: '[+] Ihned: Přiblížení 1. +1 Síla, +1 Obrana.',
      },
      sodom_daikyou_burning: {
        text: 'Před: Postup 3 (smíš projít přes soupeře).',
        boostText: 'Postup 1. Přidej tuto kartu do Ukazatele.',
      },
      sodom_meido_no_miyage: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2.',
        boostText: 'Pohyb 1, poté proveď Úder.',
      },
      sodom_tenchuu_satsu: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.',
        boostText: '[+] +2 Síla, +1 Zbroj.',
      },

      // Belger
      belger_repeating_crossbow: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~2 Dosah.',
      },
      belger_tri_bolt_volley: {
        text: 'Ignoruje Zbroj.',
        boostText: '[+] +1 Síla, +0~1 Dosah.',
      },
      belger_executive_retreat: {
        text: 'Po: Ústup 2.',
        boostText: 'Odtlačení 2.',
      },
      belger_bodyguard_ambush: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Obrana. Zásah: Odtlačení 2.',
      },
      belger_bribe_and_extort: {
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: 'Odtlačení 1. Přidej tuto kartu do Ukazatele.',
      },
      belger_mad_gear_crossfire: {
        text: 'Zásah: Odtlačení 2. Ústup 1.',
        boostText: 'Ústup 2, poté proveď Úder.',
      },
      belger_penthouse_escape: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +0~1 Dosah.',
      },

      // Rolento
      rolento_patriot_circle: {
        text: 'Zásah: Odtlačení 1. Ústup 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      rolento_stinger: {
        text: 'Před: Ústup 1.\nZásah: Odtlačení 2.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      rolento_mekong_delta_escape: {
        text: 'Před: Ústup 2.\nPokud Úder zahájil soupeř, +1 Rychlost.',
        boostText: 'Ústup 2. Dober 1.',
      },
      rolento_mekong_delta_attack: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 1.',
        boostText: '[+] Ihned: Postup 1. +1 Rychlost.',
      },
      rolento_trick_landing_wire: {
        text: 'Ignoruje Zbroj.\nZásah: Přitažení 1 (ne za tebe).',
        boostText: '[+] +1 Zbroj, +2 Obrana. Zásah: Odtlačení 1.',
      },
      rolento_take_no_prisoners: {
        text: 'Zásah: Přitažení 2 (ne za tebe).',
        boostText: 'Odtlačení nebo Přitažení 2.',
      },
      rolento_steel_rain: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2. Ústup 1.',
        boostText: '[+] +2 Síla, +0~1 Dosah.',
      },
    },
  });
})();
