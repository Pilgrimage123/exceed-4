// Czech ('cs') Locale Overlay — Mortal Kombat Roster (Scorpion, Sub-Zero & Raiden, 24 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      scorpion: {
        blurb: 'Nemrtvý přízrak z klanu Shirai Ryu. Přitahuje soupeře do pekelných plamenů, teleportuje se za jejich záda a zakončuje boj smrtící Fatalitou.',
        innateText: 'Základní — Jednou za tah, když Přitáhneš soupeře, dober 1 kartu.\nDOKONČI HO! — Začíná s Fatalitou Toasty! odloženou stranou. Odemkne se do Ruky, když jsi v Exceedu a soupeř má 8 nebo méně životů.',
        exceedText: 'Exceed — Před: Můžeš utratit {1} pro Přitažení 1.\nDOKONČI HO! — Odemkni Toasty! do Ruky, když má soupeř 8 nebo méně životů.',
      },
      subzero: {
        blurb: 'Velmistr klanu Lin Kuei Kuai Liang. Zmrazuje rychlost soupeře trvalými Posíleními, nastražuje ledové klony a zakončuje boj Fatalitou Spine Rip.',
        innateText: 'Základní — Dokud máš ve hře Trvalé Posílení, soupeř má -1 Rychlost.\nDOKONČI HO! — Začíná s Fatalitou Spine Rip odloženou stranou. Odemkne se do Ruky, když jsi v Exceedu a soupeř má 6 nebo méně životů.',
        exceedText: 'Exceed — Dokud máš ve hře Trvalé Posílení, soupeř má -1 Rychlost a ty máš +1 Zbroj. Když zahraješ Trvalé Posílení, můžeš se Pohybovat o 1.\nDOKONČI HO! — Odemkni Spine Rip do Ruky, když má soupeř 6 nebo méně životů.',
      },
      raiden: {
        blurb: 'Bůh hromu a ochránce Říše Země. Teleportuje se vedle soupeře pro křížové útoky, tlačí ho do rohu drtivými údery a zakončuje boj Fatalitou Electric Decapitation.',
        innateText: 'Základní — Akce: Utrať {1}. Umísti se na prázdné pole sousedící se soupeřem. Pokud jsi prošel přes soupeře, dober 1 kartu.\nDOKONČI HO! — Začíná s Fatalitou Electric Decapitation odloženou stranou. Odemkne se do Ruky, když jsi v Exceedu a soupeř má 8 nebo méně životů.',
        exceedText: 'Exceed — Zásah: Můžeš utratit {1} pro Odtlačení 2. Jednou za Úder, pokud soupeř nemůže být Odtlačen o plnou vzdálenost, ztratí 2 životy.\nDOKONČI HO! — Odemkni Electric Decapitation do Ruky, když má soupeř 8 nebo méně životů.',
        actionLabel: 'Umístit vedle soupeře',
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
        boostText: 'Získej 1 Ukazatel a dober 1 kartu.',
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
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 8 životech soupeře. Jen Útočník.)\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
      subzero_ice_ball: {
        text: 'Zásah: Získej Výhodu. Pokud by tato karta měla při Úklidu jít do Ukazatele, můžeš ji místo toho položit do hry jako její Posílení.',
        boostText: '[+] +2 Síla.',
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
        text: 'Před: Ignoruje Zbroj.\nZásah: Získej 1 Ukazatel.',
        boostText: '[+] +1 Síla. Ignoruje Obranu.',
      },
      raiden_storm_cell: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] +2 Zbroj, +2 Obrana.',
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
        text: 'DOKONČI HO! (Odemkne se v Exceedu při ≤ 8 životech soupeře. Jen Útočník.)\nPřed: Přiblížení 1.\nZásah: Pokud tento útok způsobí poškození, vyhráváš hru.\nÚklid: Odstraň tuto kartu ze hry.',
        boostText: 'Fatalita: Nelze zahrát jako Posílení, utratit za Energii ani odhodit.',
      },
    },
  });
})();
