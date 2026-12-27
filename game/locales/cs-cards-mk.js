// Czech ('cs') Locale Overlay — Mortal Kombat Roster (Scorpion, Sub-Zero, Raiden, Goro, Johnny Cage, Sonya Blade, Liu Kang & Baraka, 64 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      scorpion: {
        blurb: 'Nemrtvý přízrak z klanu Shirai Ryu. Přitahuje soupeře do pekelných plamenů, teleportuje se za jejich záda a zakončuje boj smrtící Fatalitou.',
        innateText: 'Základní — Jednou za tah, když Přitáhneš soupeře, dober 1 kartu.',
        exceedText: 'Exceed — Jednou za tah, když Přitáhneš soupeře, dober 1 kartu. Před: Můžeš utratit {1} pro Přitažení 1.',
      },
      subzero: {
        blurb: 'Velmistr klanu Lin Kuei Kuai Liang. Zmrazuje rychlost soupeře trvalými Posíleními, nastražuje ledové klony a zakončuje boj Fatalitou Spine Rip.',
        innateText: 'Základní — Dokud máš ve hře Trvalé Posílení, soupeř má -1 Rychlost.',
        exceedText: 'Exceed — Dokud máš ve hře Trvalé Posílení, soupeř má -1 Rychlost a ty máš +1 Zbroj. Když zahraješ Trvalé Posílení, můžeš se Pohybovat o 1.',
      },
      raiden: {
        blurb: 'Bůh hromu a ochránce Říše Země. Teleportuje se vedle soupeře pro křížové útoky, tlačí ho do rohu drtivými údery a zakončuje boj Fatalitou Electric Decapitation.',
        innateText: 'Základní — Akce: Utrať {1}. Umísti se na prázdné pole sousedící se soupeřem. Pokud ses umístil na opačnou stranu soupeře, dober 1 kartu.',
        exceedText: 'Exceed — Zásah: Můžeš utratit {1} pro Odtlačení 2. Jednou za Úder, pokud soupeř nemůže být Odtlačen o plnou vzdálenost, ztratí 2 životy.',
        actionLabel: 'Umístit vedle soupeře',
      },
      goro: {
        blurb: 'Čtyřruký princ kmene Shokan a neúprosný válečník Outworldu. Odráží údery obrněnými normálními útoky, skáče přímo před soupeře a drtí je Fatalitou Torso Rip.',
        innateText: 'Základní — Tvé Normální útoky mají +1 Zbroj. Akce {1}: Přibliž se o 2 a proveď Úder.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Přibliž se o 2. Tvé Normální útoky mají +1 Zbroj. Akce {1}: Přibliž se o 2 a proveď Úder s +1 Síla.',
        actionLabel: 'Přiblížení 2, Úder',
      },
      johnnycage: {
        blurb: 'Hollywoodský showman a mistr protiúderů Říše Země. Mění soupeřovu agresi v Ukazatel zeleného stínu za obrněnými Speciálními protiúdery, případně hlásí úder lícem nahoru a zakončuje Fatalitou Head Uppercut.',
        innateText: 'Základní — Když se bráníš Speciálním nebo Ultra útokem, má +1 Obrana. Když zahájíš Úder Speciálním nebo Ultra útokem, můžeš ho vyložit lícem nahoru za +1 Síla. Zásah (Lícem nahoru nebo Při obraně): Přidej vrchní kartu Balíčku do Ukazatele.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu. Když se bráníš Speciálním nebo Ultra útokem, má +1 Zbroj a +1 Obrana. Když zahájíš Úder Speciálním nebo Ultra útokem, můžeš ho vyložit lícem nahoru za +1 Síla a +1 Rychlost. Zásah (Lícem nahoru nebo Při obraně): Přidej vrchní kartu Balíčku do Ukazatele a získej Výhodu.',
      },
      sonya: {
        blurb: 'Poručice Speciálních sil Říše Země. Ovládá střední vzdálenost bonusem na Dosah 2+, pálí Energy Ringy a akrobatické výpady a zakončuje cíle Fatalitou Kiss of Death.',
        innateText: 'Základní — Když zahájíš Úder na Dosah 2 nebo více, máš +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu proveď Ústup 1 a dober 1 kartu. Když zahájíš Úder na Dosah 2 nebo více, máš +1 Síla a +1 Rychlost.',
      },
      liukang: {
        blurb: 'Šaolinský mnich a vyvolený šampion Říše Země. Trestá soupeře posílenými Normálními útoky, neúprosnými kopy Flying Dragon a Bicycle Kick a zakončuje boj Fatalitou Dragon Transformation.',
        innateText: 'Základní — Když zahájíš Úder Normálním útokem, máš +1 Síla.',
        exceedText: 'Exceed — Při aktivaci Exceedu proveď Přiblížení 2 a dober 1 kartu. Když zahájíš Úder Normálním útokem, máš +1 Síla a +1 Rychlost. Zásah (Speciální nebo Ultra): Získej 1 život.',
      },
      baraka: {
        blurb: 'Zuřivý tarkatanský válečník s párem výsuvných čepelí v předloktích. Rozřezává obrněné soupeře zblízka, způsobuje krvácení útokem Gutted a zakončuje boj Fatalitou Blade Impale.',
        innateText: 'Základní — Když zahájíš Úder na Dosahu 1, tvůj útok Ignoruje Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu Postup 2 a dober 1 kartu. Když zahájíš Úder na Dosahu 1–2, tvůj útok má +1 Síla a Ignoruje Zbroj.',
      },
      kenshi: {
        blurb: 'Slepý telekinetický šermíř s rodovým mečem Sento. Ovládá střední obranu na Dosahu 2–4, odráží projektily zpět jako ztrátu životů a Ukazatel útokem Blade Reflect a zakončuje Fatalitou Telekinetic Shred.',
        innateText: 'Základní — Když se bráníš v Úderu na Dosahu 2–4, tvé útoky mají +1 Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Ústup 1. Když se bráníš v Úderu na Dosahu 2–4, tvé útoky mají +1 Síla a +1 Zbroj. Zásah (V obraně): Odtlačení 1.',
      },
      kitana: {
        blurb: 'Princezna Edenie s párem ocelových bojových vějířů. Drží soupeře na Dosahu 3–6 rychlými hody Fan Toss, zastavuje přiblížení vichrem Fan Lift a zakončuje boj Fatalitou Royal Decapitation.',
        innateText: 'Základní — Když zahájíš Úder na Dosahu 3 nebo více, má tvůj útok +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu Ústup 1 a dober 1 kartu. Když zahájíš Úder na Dosahu 3 nebo více, má tvůj útok +1 Síla a +1 Rychlost. Zásah (Dosah 3+): Můžeš Ustoupit o 1.',
      },
    },
    cards: {
      scorpion_spear: {
        text: 'Zásah: Přitažení 3.',
        boostText: '[+] +0~1 Dosah. Zásah: Přitažení 2.',
      },
      scorpion_hellport: {
        text: 'Před: Postup 3. Pokud jsi přešel přes soupeře, +1 Síla.',
        boostText: 'Přesuň se na pole přímo za soupeřem, poté proveď Úder.',
      },
      scorpion_hellfire: {
        text: 'Před: Ignoruje Zbroj.',
        boostText: '[+] +2 Síla. Ignoruje Zbroj.',
      },
      scorpion_leg_takedown: {
        text: 'Zásah: Odtlačení 1. Získej Výhodu.',
        boostText: '[+] +1 Rychlost, +2 Obrana.',
      },
      scorpion_demon_breath: {
        text: 'Před: Ústup 1.',
        boostText: 'Přidej vrchní kartu Balíčku do Ukazatele.',
      },
      scorpion_netherrealm_chains: {
        text: 'Zásah: Přitažení 3. Získej Výhodu.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      scorpion_inferno_slam: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 2.',
        boostText: '[+] +3 Síla, +2 Zbroj.',
      },
      scorpion_toasty: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 7 životech soupeře. Jen Útočník.)\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      subzero_ice_ball: {
        text: 'Zásah: Získej Výhodu. Pokud by tato karta měla při Úklidu jít do Ukazatele, můžeš ji místo toho položit do hry jako její Posílení.',
        boostText: '[+] +2 Síla, +1 Obrana.',
      },
      subzero_ice_slide: {
        text: 'Před: Přiblížení 3. Pokud ses posunul o 2 nebo více polí, +1 Síla.\nZásah: Odtlačení 1.',
        boostText: '[+] Před: Přiblížení 2.',
      },
      subzero_ice_klone: {
        text: 'Před: Ústup 1 nebo 2.',
        boostText: '[+] Před: Ústup 1. Pokud soupeřův útok mine, získej Výhodu.',
      },
      subzero_ground_freeze: {
        text: 'Během tohoto Úderu soupeř nemůže Postupovat ani Ustupovat.\nZásah: Odtlačení 1 nebo Přitažení 1.',
        boostText: '[+] Soupeř nemůže Postupovat ani Ustupovat.',
      },
      subzero_kori_blade: {
        text: 'Tento útok ignoruje Zbroj.',
        boostText: '[+] +1 Síla. Tvé útoky ignorují Zbroj.',
      },
      subzero_deep_freeze: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        boostText: '[+] +2 Zbroj, +2 Obrana.',
      },
      subzero_ice_shower: {
        text: 'Zásah: Získej Výhodu.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      subzero_spine_rip: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 6 životech soupeře. Jen Útočník.)\nZásah: Vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      raiden_electric_fly: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2.',
        boostText: '[+] Před: Přiblížení 2. Zásah: Odtlačení 2.',
      },
      raiden_lightning_bolt: {
        text: 'Před: Pokud je soupeř na okraji arény, +2 Síla.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Dosah, +1 Rychlost.',
      },
      raiden_shocker: {
        text: 'Před: Ignoruje Zbroj.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      raiden_storm_cell: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] +2 Zbroj, +1 Obrana.',
      },
      raiden_sparkport: {
        text: 'Před: Postup 2 nebo Ústup 2.\nZásah: Získej Výhodu.',
        boostText: 'Umísti se na prázdné pole sousedící se soupeřem.',
      },
      raiden_shock_therapy: {
        text: 'Před: Umísti se na prázdné pole sousedící se soupeřem.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      raiden_wrath_of_the_elder_gods: {
        text: 'Před: Ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +3 Síla. Zásah: Odtlačení 3.',
      },
      raiden_electric_decapitation: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 7 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      goro_shokan_grab: {
        text: 'Před: Ignoruje Obranu.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Síla, +1 Zbroj.',
      },
      goro_green_fireball: {
        text: 'Před: Pokud je soupeř na dosah 4 nebo více, +1 Síla.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +1 Dosah, +1 Rychlost.',
      },
      goro_punch_walk: {
        text: 'Před: Postup 2. Ignoruje Zbroj.\nZásah: Postup 1.',
        boostText: '[+] Před: Přiblížení 2. +1 Síla.',
      },
      goro_telestomp: {
        text: 'Před: Umísti se na prázdné pole sousedící se soupeřem.',
        boostText: 'Umísti se na prázdné pole sousedící se soupeřem.',
      },
      goro_chest_lunge: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1. Získej Výhodu.',
        boostText: 'Dober 2. Přiblížení 1.',
      },
      goro_dragon_fangs: {
        text: 'Před: Přiblížení 2. Ignoruje Zbroj.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] +2 Síla.',
      },
      goro_shokan_slam: {
        text: 'Před: Ignoruje Obranu. Během tohoto Úderu nemůžeš být Omráčen ani posunut.\nZásah: Odtlačení 3.',
        boostText: '[+] +3 Síla. Nemůžeš být Omráčen.',
      },
      goro_torso_rip: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 7 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1. Ignoruje Obranu.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      johnnycage_shadow_kick: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 1.',
        boostText: '[+] Před: Přiblížení 2. +1 Rychlost.',
      },
      johnnycage_nut_punch: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.\nIgnoruje Obranu.\nZásah: Odtlačení 1. Soupeř odhodí 1 kartu.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      johnnycage_forceball: {
        text: 'Před: Ústup 1.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      johnnycage_rising_shadow: {
        text: 'Před: Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Obrana. Při obraně +1 Zbroj, +1 Síla.',
      },
      johnnycage_flip_kick: {
        text: 'Před: Postup 2 nebo Ústup 2.\nZásah: Odtlačení 1.',
        boostText: 'Pohyb až o 2. Dober 1 kartu.',
      },
      johnnycage_shadow_rush: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1. Dober 1 kartu.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      johnnycage_showstopper: {
        text: 'Před: Postup 2. Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla, +1 Obrana.',
      },
      johnnycage_head_uppercut: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 6 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      sonya_energy_ring: {
        text: 'Před: Ústup 1.\nZásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      sonya_leg_grab: {
        text: 'Před: Ignoruje Obranu.\nZásah: Postup 2.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      sonya_square_wave: {
        text: 'Před: Postup 3. Pokud jsi přešel přes soupeře, +1 Síla.\nZásah: Odtlačení 1.',
        boostText: 'Postup 2, poté proveď Úder.',
      },
      sonya_arc_kick: {
        text: 'Před: Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Zbroj. Po: Ústup 1.',
      },
      sonya_tactical_roll: {
        text: 'Před: Ústup 1 nebo 2.\nZásah: Získej Výhodu.',
        boostText: 'Pohyb až o 2. Dober 1 kartu.',
      },
      sonya_ring_barrage: {
        text: 'Před: Ústup 1. Ignoruje Zbroj.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] +1 Síla, +1 Rychlost, +0~1 Dosah.',
      },
      sonya_special_forces_assault: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.\nZásah: Odtlačení 2.',
        boostText: 'Ústup 1. Dober 1 kartu, poté proveď Úder.',
      },
      sonya_kiss_of_death: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 6 životech soupeře. Jen Útočník.)\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      liukang_flying_dragon_kick: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2.',
        boostText: '[+] Před: Přiblížení 2. +1 Síla.',
      },
      liukang_dragon_fireball: {
        text: 'Zásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      liukang_low_fireball: {
        text: 'Před: Ústup 1. Ignoruje Obranu.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      liukang_bicycle_kick: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 2. Získej Výhodu. Získej 1 život.',
        boostText: '[+] Tvé Normální útoky mají „Zásah: Odtlačení 1.“',
      },
      liukang_shaolin_stance: {
        text: 'Před: Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +1 Zbroj, +2 Obrana. V obraně +1 Rychlost.',
      },
      liukang_flaming_bicycle: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 3. Získej Výhodu.',
        boostText: 'Získej 2 životy. Přiblížení 1.',
      },
      liukang_dragons_wrath: {
        text: 'Před: Postup 2. Ignoruje Zbroj.\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      liukang_dragon_fatality: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 6 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      // Baraka
      baraka_chop_chop: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 1.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      baraka_blade_spark: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      baraka_blade_charge: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      baraka_blade_spin: {
        text: 'Zásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] Zásah: Soupeř ztratí 1 život.',
      },
      baraka_gutted: {
        text: 'Ignoruje Obranu.\nZásah: Soupeř ztratí 1 život.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      baraka_tarkatan_rush: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Soupeř ztratí 1 život. Přiblížení 2.',
      },
      baraka_severed_fury: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      baraka_blade_impale: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 7 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1. Ignoruje Zbroj.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      // Kenshi
      kenshi_spirit_charge: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] +1 Rychlost, +0~1 Dosah.',
      },
      kenshi_blade_reflect: {
        text: 'Útoky na Dosahu 4 a více tě nezasáhnou. Když soupeřův útok mine, soupeř ztratí 1 život a přidáš vrchní kartu Balíčku do Ukazatele.',
        boostText: '[+] +2 Zbroj, +1 Obrana.',
      },
      kenshi_tele_flurry: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        boostText: '[+] +2 Síla. Ignoruje Zbroj.',
      },
      kenshi_rising_karma: {
        text: 'V obraně +1 Rychlost.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: '[+] V obraně +1 Síla, +1 Rychlost, +1 Zbroj.',
      },
      kenshi_telekinetic_push: {
        text: 'Zásah: Odtlačení 3. Dober 1.',
        boostText: 'Ústup 1, poté proveď Úder.',
      },
      kenshi_sento_slash: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Ústup 2. Dober 1.',
      },
      kenshi_spectral_tempest: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      kenshi_telekinetic_shred: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 7 životech soupeře. Jen Útočník.)\nIgnoruje Zbroj.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      // Kitana
      kitana_fan_toss: {
        text: 'Zásah: Odtlačení 1.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      kitana_fan_lift: {
        text: 'Soupeř se během tohoto Úderu nemůže pohybovat.\nZásah: Získej Výhodu.',
        boostText: '[+] Soupeř se během tohoto Úderu nemůže pohybovat. +1 Síla.',
      },
      kitana_square_boost: {
        text: 'Před: Ústup 1 nebo 2.\nZásah: Odtlačení 2.',
        boostText: 'Ústup 2, poté proveď Úder.',
      },
      kitana_throat_slice: {
        text: 'Před: Postup 2. Ignoruje Zbroj.\nPo: Ústup 2.',
        boostText: '[+] +2 Síla, +1 Rychlost.',
      },
      kitana_edenian_razors: {
        text: 'Zásah: Odtlačení 2.\nPo: Ústup 1.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Po: Ústup 1.',
      },
      kitana_fan_nado: {
        text: 'Zásah: Odtlačení 2. Získej Výhodu.',
        boostText: 'Ústup 2. Dober 1.',
      },
      kitana_royal_storm: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +0~1 Dosah.',
      },
      kitana_royal_decapitation: {
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 6 životech soupeře. Jen Útočník.)\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
    },
  });
})();
