// Czech ('cs') Locale Overlay — Golden Axe Roster (Ax Battler, Tyris Flare, Gilius Thunderhead & Death Adder, 28 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      axbattler: {
        blurb: 'Barbarský šampión s obouručním mečem ze světa Golden Axe. Každé Odtlačení mění v dobrání karty a po aktivaci Exceedu ovládá střední vzdálenost na Dosahu 2–4.',
        innateText: 'Základní — Jednou za Úder, když tvůj útok Odtlačí soupeře (i proti okraji arény), dober 1 kartu.',
        exceedText: 'Exceed — Při aktivaci Exceedu Odtlač soupeře o 1 a dober 1 kartu. Tvé Speciální a Ultra útoky na Dosahu 2–4 mají +1 Síla a +1 Obrana. Jednou za Úder, když tvůj útok Odtlačí soupeře, dober 1 kartu.',
      },
      tyris: {
        blurb: 'Ohnivá amazonka s mečem vládnoucí devítinádobové magii ohně. Udržuje ochranná Posílení a Magic Potiony přes Úklid a plní tak Ukazatel pro Dragon\'s Breath.',
        innateText: 'Základní — Při Úklidu, pokud máš stále ve hře alespoň 1 Trvalé posílení a nebyl jsi v tomto Úderu Omráčený, přidej vrchní kartu Balíčku do Ukazatele.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Ústup 1. Dokud máš ve hře alespoň 1 Trvalé posílení, tvé Speciální a Ultra útoky mají +1 Síla a +1 Rychlost. Při Úklidu, pokud máš stále ve hře alespoň 1 Trvalé posílení a nebyl jsi Omráčený, přidej vrchní kartu Balíčku do Ukazatele.',
      },
      gilius: {
        blurb: 'Neústupný trpasličí veterán s dvoubřitou válečnou sekerou a bleskovou magií. Posiluje obranu Speciálních a Ultra útoků a každý přežitý zásah oplácí drtivým protiúderem.',
        innateText: 'Základní — Když se bráníš Speciálním nebo Ultra útokem, má +1 Obrana. Kdykoli tě zasáhne útok a nejsi Omráčený, tvůj Speciální nebo Ultra útok má +2 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přiblížení 2 a dober 1 kartu. Když se bráníš Speciálním nebo Ultra útokem, má +1 Zbroj a +1 Obrana. Kdykoli tě zasáhne útok a nejsi Omráčený, tvůj Speciální nebo Ultra útok má +3 Síla.',
      },
      deathadder: {
        blurb: 'Dobyvatel v obsidiánové zbroji třímající ukradenou Golden Axe. Přitahuje soupeře na Dosah 1, kde Speciální a Ultra útoky projdou skrz Zbroj, než udeří Wrath of the Golden Axe.',
        innateText: 'Základní — Tvé Speciální a Ultra útoky na Dosahu 1 mají Ignoruje Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přitažení 2 (ne za sebe) a dober 1 kartu. Tvé Speciální a Ultra útoky na Dosahu 1 mají Ignoruje Zbroj a +2 Síla.',
      },
    },
    cards: {
      // Ax Battler
      ax_broadsword_slash: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      ax_flying_tackle: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        boostText: 'Postup 1 nebo Ústup 1. Dober 1.',
      },
      ax_chicken_leg_bizarrian: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2.',
        boostText: '[+] Ihned: Ústup 2. +1 Síla.',
      },
      ax_earth_tremor: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      ax_barbarian_parry: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.\nZásah: Odtlačení 1.',
        boostText: 'Ústup 1. Přidej tuto kartu do Ukazatele.',
      },
      ax_volcano_eruption: {
        text: 'Zásah: Odtlačení 2.',
        boostText: 'Odtlačení 2. Dober 1.',
      },
      ax_earthshaker: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla, +2 Rychlost.',
      },

      // Tyris Flare
      tyris_amazon_saber: {
        text: 'Před: Přiblížení 1.\nZásah: Získej Výhodu.',
        boostText: '[+] +1 Síla. Udržení: Pokud jsi nebyl Omráčený.',
      },
      tyris_red_dragon_mount: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 1.',
        boostText: '[+] Ihned: Postup 2 nebo Ústup 2. +1 Síla.',
      },
      tyris_ember_bolt: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Síla. Udržení: Pokud jsi nebyl Omráčený.',
      },
      tyris_flame_ward: {
        text: 'Zásah: Dober 1.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Udržení: Pokud jsi nebyl Omráčený.',
      },
      tyris_magic_potion: {
        text: 'Ignoruje Zbroj.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +1 Rychlost, +2 Obrana. Na začátku tvého příštího tahu přidej tuto kartu do Ukazatele.',
      },
      tyris_fire_pillars: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] Ihned: Dober 1. +1 Síla, +1 Rychlost.',
      },
      tyris_dragons_breath: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +3 Síla.',
      },

      // Gilius Thunderhead
      gilius_battle_axe_cleave: {
        text: 'Nemůžeš být Odtlačen ani Přitažen.',
        boostText: '[+] +2 Zbroj, +1 Obrana.',
      },
      gilius_dwarven_headbutt: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      gilius_iron_beard_overhead: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Síla, +2 Obrana.',
      },
      gilius_dwarven_tackle: {
        text: 'Před: Postup 1.\nZásah: Získej Výhodu.',
        boostText: '[+] +1 Rychlost, +2 Obrana.',
      },
      gilius_storm_brace: {
        text: 'Zásah: Dober 1.',
        boostText: '[+] +2 Zbroj. Pokud jsi byl v tomto Úderu zasažen, přidej tuto kartu do Ukazatele.',
      },
      gilius_thunder_bolt: {
        text: 'Zásah: Odtlačení 1. Získej Výhodu.',
        boostText: '[+] +1 Síla, +1 Zbroj, +2 Obrana.',
      },
      gilius_thunderheads_wrath: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 1.',
        boostText: '[+] +2 Síla, +2 Zbroj.',
      },

      // Death Adder
      deathadder_golden_axe_overhead: {
        text: 'Zásah: Přitažení 1 (ne za tebe).',
        boostText: '[+] +1 Síla, +1 Zbroj.',
      },
      deathadder_tyrants_choke_slam: {
        text: 'Zásah: Získej Výhodu.',
        boostText: 'Přitažení 2 (ne za tebe). Dober 1.',
      },
      deathadder_axe_shoulder_charge: {
        text: 'Před: Přiblížení 2.',
        boostText: '[+] Ihned: Přiblížení 1. +1 Zbroj, +2 Obrana.',
      },
      deathadder_golden_axe_shockwave: {
        text: 'Zásah: Přitažení 2 (ne za tebe).',
        boostText: '[+] Ihned: Přitažení 1 (ne za tebe). +1 Síla.',
      },
      deathadder_iron_march: {
        text: 'Před: Přiblížení 2. Nemůžeš být Odtlačen ani Přitažen.',
        boostText: 'Přiblížení 1. Přidej tuto kartu do Ukazatele.',
      },
      deathadder_crushing_judgment: {
        text: 'Před: Přiblížení 2.\nZásah: Přitažení 1 (ne za tebe).',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      deathadder_wrath_of_the_golden_axe: {
        text: 'Ignoruje Obranu.',
        boostText: '[+] +3 Síla, +1 Zbroj.',
      },
    },
  });
})();
