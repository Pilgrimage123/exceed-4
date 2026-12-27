// Czech ('cs') Locale Overlay — Street Fighter Roster (17 fighters, 119 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    characters: {
      ryu: {
        blurb: 'Zónovací a trestající shoto bojovník. Hadoken hrozí z dálky, Shoryuken trestá bezhlavé útoky zblízka a Metsu Shoryuken ukončuje zápasy.',
        innateText: 'Základní — Akce: Pohyb 1.',
        exceedText: 'Exceed — Akce: Pohyb 1 a dober 1.',
        actionLabel: 'Pohyb 1',
      },
      ken: {
        blurb: 'Neúnavný nátlakový bojovník. Schopnost přiblížení s dobráním ho drží u těla soupeře, Tatsumaki a Shinryuken trestají rychlé zkrácení vzdálenosti.',
        innateText: 'Základní — Akce: Přiblížení 1, dober 1.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 a Přibliž se až o 2. Akce: Přiblížení 1 a dober 1. Poté můžeš provést Úder.',
        actionLabel: 'Přiblížení 1, dober 1',
      },
      cammy: {
        blurb: 'Pohyblivá bojovnice založená na přeskocích přes soupeře — řada jejích karet Postoupí dost daleko na prohození stran a její pasivní schopnost z toho dělá jistý zásah.',
        innateText: 'Základní — Pokud během Úderu projdeš přes soupeře, Dosah tvého útoku ho zahrnuje.',
        exceedText: 'Exceed — Pokud během Úderu projdeš přes soupeře, Dosah tvého útoku ho zahrnuje a získá „Zásah: +1 Síla a Výhoda.“',
      },
      zangief: {
        blurb: 'Zápasník zaměřený na vynucení a trestání Dosahu 1 — řada jeho karet ho vyžaduje a jeho pasivní schopnost dává bonusy za Kritický efekt právě na blízko.',
        innateText: 'Základní — Pokud je soupeř při vyložení tvého útoku na Dosah 1, útok získá Kritický: +1 Síla, +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přitáhni až o 2. Pokud je soupeř při vyložení tvého útoku na Dosah 1, útok získá Kritický: +3 Síla, +1 Rychlost.',
      },
      cviper: {
        blurb: 'Motor Trvalých posílení. Hraj Posílení a odemykej navazující Údery.',
        innateText: 'Základní — Po vyhodnocení Trvalého posílení můžeš provést Úder.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 5.\nPo vyhodnocení Trvalého posílení můžeš provést Úder. Pokud tak učiníš, tvůj útok je Kritický.',
      },
      vega: {
        blurb: 'Kontrola okraje arény. Speciální karty získávají bonusy na krajích arény.',
        innateText: 'Základní — Pokud jsi při vyložení útoku na okraji arény, tvé Speciální a Ultra útoky mají +2 Sílu.',
        exceedText: 'Exceed — Pokud jsi při vyložení útoku na okraji arény, tvé Speciální a Ultra útoky mají +3 Sílu a +1 Rychlost.',
      },
      akuma: {
        blurb: 'Oboustranné zvyšování poškození. Kritické bonusy platí pro oba hráče.',
        innateText: 'Základní — Tvé útoky mají „Kritický: Oba hráči mají +2 Sílu.“',
        exceedText: 'Exceed — Tvé útoky mají „Kritický: Oba hráči mají +3 Sílu.“',
      },
      guile: {
        blurb: 'Generátor zdrojů. Výměna karet dává bonusovou Energii a navazující Úder.',
        innateText: 'Základní — Při akci Výměna karet dává první utracená karta z Ukazatele navíc {2}.',
        exceedText: 'Exceed — Při akci Výměna karet dává první utracená karta z Ukazatele navíc {2}.\nPokud jsi takto utratil kartu z Ukazatele, můžeš po dobrání karet provést Úder.',
      },
      chunli: {
        blurb: 'Tempo z Posílení a škálování Dosahu. Posílení přinášejí poziční výhody.',
        innateText: 'Základní — Po vyhodnocení Posílení můžeš Ustoupit o 1.\n(Pokud máš provést Úder, nejprve Ustup).',
        exceedText: 'Exceed — (stejné)\nZa každé Trvalé posílení ve hře mají tvé útoky +0~1 Dosah.',
      },
      dan: {
        blurb: 'Škálování Úderu naslepo a flexibilní dobírání. Praštěné provokace.',
        innateText: 'Základní — Tvé Údery naslepo mají „Kritický: +1 Síla a +1 Rychlost.“',
        exceedText: 'Exceed — (stejné)\nKdyž na konci tahu dobíráš kartu, můžeš ji dobrat z vrchu nebo ze spodku Balíčku. Poté můžeš jednu kartu odhodit.',
      },
      mbison: {
        blurb: 'Speciální akce na zdroje. Exceed umožní okamžitou přeměnu Ruky na Ukazatel.',
        innateText: 'Základní — Akce: Přidej kartu z Ruky do Ukazatele a dober 1.',
        exceedText: 'Exceed — Akce: Přidej až 3 karty z Ruky do Ukazatele a dober tolik karet.\nPři aktivaci Exceedu můžeš tuto akci provést okamžitě.',
        actionLabel: 'Karta z Ruky do Ukazatele',
      },
      sagat: {
        blurb: 'Mechanika odhalených Úderů pro statové bonusy. Exceed zvyšuje iniciativu.',
        innateText: 'Základní — Když zahajuješ Úder, můžeš svůj útok položit lícem nahoru pro +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 2 a Ustup až o 2.\nKdyž zahajuješ Úder, můžeš svůj útok položit lícem nahoru pro +1 Sílu a +1 Rychlost.',
      },
      blanka: {
        blurb: 'Přeskokový trikař a elektrický nátlak. Přeskakuje soupeře do náhlých Úderů a v režimu Lightning Beast trestá boj na blízko automatickou ztrátou životů.',
        innateText: 'Základní — {1} Akce: Postup 1 nebo 2. Pokud jsi prošel přes soupeře, proveď Úder.',
        exceedText: 'Exceed — Průchod přes soupeře nestojí žádnou Energii navíc a pokud tak učiníš během Pohybu, můžeš provést Úder. Kdykoli projdeš přes soupeře nebo tě zasáhne na Dosah 1, ztratí 1 život.',
        actionLabel: 'Překvapivý skok',
      },
      dhalsim: {
        blurb: 'Mistr dlouhého Dosahu a předvídání. Promítá Základní útoky do dálky za cenu slepého místa na Dosah 1, rovná vršek Balíčku a odpaluje Kritické efekty zdarma od Dosahu 3+.',
        innateText: 'Základní — Tvé Základní útoky mají +1~1 Dosah.',
        exceedText: 'Exceed — Tvé Základní útoky mají +1~1 Dosah. Když vyložíš útok na Dosah 3 nebo větším, můžeš aktivovat jeho Kritický efekt bez placení z Ukazatele.',
      },
      balrog: {
        blurb: 'Boxer zaměřený na nabité výpady. Ukládá údery lícem dolů na kartu postavy pro posílení příštího Úderu a drtí soupeře zblízka.',
        innateText: 'Základní — Akce: Polož kartu z Ruky lícem dolů na kartu postavy (max. 1). Musíš ji použít v příštím Úderu; pokud je to Speciální nebo Ultra karta, získá +1 Sílu a +1 Obranu.',
        exceedText: 'Exceed — Při aktivaci Exceedu můžeš tuto akci provést.\nAkce: Polož kartu z Ruky lícem dolů na kartu postavy (max. 1). Musíš ji použít v příštím Úderu; pokud je to Speciální nebo Ultra karta, získá +2 Sílu a +2 Obranu.',
        actionLabel: 'Nabít úder',
      },
      juri: {
        blurb: 'Přípravná bojovnice s technikou Fuha a instalací Feng Shui Engine. Ukládá až 3 zásoby Fuha pro posílení Obrany Speciálních/Ultra útoků a smrtících kopů, v Exceedu má všechny efekty Fuha trvale aktivní.',
        innateText: 'Základní — Akce: Polož kartu z Ruky na kartu postavy jako Fuha (max. 3). Dokud máš uložené alespoň 2 Fuha, tvé Speciální a Ultra útoky mají +1 Obrana. Při vyložení útoku můžeš odhodit Fuha pro +1 Rychlost a jeho Fuha efekt.',
        exceedText: 'Exceed — Při aktivaci Exceedu polož až 2 karty z odkládacího balíčku na kartu postavy jako Fuha (max. 3). Tvé efekty Fuha jsou vždy aktivní. Dokud máš uložené alespoň 2 Fuha, tvé Speciální a Ultra útoky mají +1 Obrana. Při vyložení útoku můžeš odhodit Fuha pro +1 Sílu a +1 Rychlost.',
        actionLabel: 'Uložit Fuha',
      },
      ehonda: {
        blurb: 'Obrněný sumo rváč zatlačující do rohu. Tlumí údery Zbrojí, tlačí soupeře na Pole arény 1 a 9 a u stěny trestá Ztrátou 2 životů.',
        innateText: 'Základní — Jednou za Úder, pokud bys Odtlačil soupeře za okraj arény, ztratí 2 životy.',
        exceedText: 'Exceed — Tvé útoky získají „Zásah: Můžeš Odtlačit 1.“ Jednou za Úder, pokud bys Odtlačil soupeře za okraj arény, ztratí 2 životy.',
      },
      ibuki: {
        blurb: 'Vysokorychlostní kunoichi zaměřená na setplay a mix-upy. Hromadí až 6 Kunai pomocí Práce nohou shinobi pro skryté nárůsty Síly a Rychlosti, Výhodu po křížení a neblokovatelnou Ztrátu životů.',
        innateText: 'Základní — Začínáš se 3 Kunai (max. 6). Při vyložení útoku můžeš utratit 1 Kunai pro +1 Síla nebo +1 Rychlost. Když provedeš akci Pohyb nebo Výměna karet a utratíš alespoň 1 Energii, získáš 1 Kunai.',
        exceedText: 'Exceed — Při vyložení útoku můžeš utratit 1 Kunai pro +1 Síla a +1 Rychlost. Když provedeš akci Pohyb nebo Výměna karet a utratíš alespoň 1 Energii, získáš 1 Kunai. Po: Pokud jsi během tohoto Úderu utratil alespoň 1 Kunai, můžeš Postoupit 1 nebo Ustoupit 1.',
      },
      rashid: {
        blurb: 'Vysoce mobilní větrný rushdown. Umisťuje pohyblivý Vír před sebe jako odrazový můstek pro delší pohyb, hrozí +1 Sílou při kontrole pole a spaluje Vír při odhalení pro Kritický efekt zdarma.',
        innateText: 'Základní — Příprava hry: Umísti Vír 1 pole před sebe. Po Přípravě: umísti jej 1 pole před sebe nebo jej posuň o 1 k soupeři.\nJednou za akci přidá Pohyb, Postup nebo Přiblížení přes Vír +1 pohyb.\nPři odhalení, pokud je Vír mezi tebou a soupeřem (nebo na něm), můžeš jej odstranit pro Kritický efekt (+1 Síla, pokud žádný nemá).\n+1 Síla proti soupeři na Víru.',
        exceedText: 'Exceed — Při Exceedu: umísti Vír do Dosahu 2 nebo jej posuň až o 2.\nPo Přípravě: umísti 1 pole před sebe nebo posuň až o 2 k soupeři.\nProjezd Vírem během Úderu také přidá +1 Sílu.\nProti soupeři na Víru: +1 Síla a "Zásah: Můžeš Odtlačit 1."',
      },
      fang: {
        blurb: 'Ničemný jedový zónovač a mistr pastí. Otravuje soupeře postupným ubíráním životů, rozmísťuje až 2 Jedové mraky a bez jediného bodu Zbroje se musí vyhýbat zásahům, jinak jed zmizí.',
        innateText: 'Základní — Otrávený soupeř na konci každého svého tahu ztratí 1 život (min. 1). Pokud tě zasáhne, Otrava zmizí. Jedové mraky (max 2, 1/pole) se aktivují při vstupu/začátku Úderu: Otrava a -1 život. Jednou za tah, když způsobíš poškození Otrávenému soupeři, můžeš Ustoupit 1. Po Úderu, nebyl-li jsi zasažen a soupeř je na Dosahu 1~2, můžeš utratit 1 Energii a Otrávit jej.',
        exceedText: 'Exceed — Při aktivaci Exceedu umísti 1 Jedový mrak na prázdné pole v Dosahu 1~3. Otrava zmizí jen tehdy, jsi-li Omráčen. Proti Otrávenému soupeři máš +1 Sílu.',
      },
      kimberly: {
        blurb: 'Nezastavitelná nindža školy Bušinrjú. S +1 Rychlostí vyhrává každý souboj Běžných útoků, nastražuje posílení Shuriken Bomb a v Exceed módu přepíná na bleskový rushdown s +1 Sílou při iniciaci.',
        innateText: 'Základní — Tvé Běžné útoky mají +1 Rychlost a −1 Síla.',
        exceedText: 'Exceed — Při Exceedu Postup až o 2. Tvé Běžné útoky mají +1 Rychlost. Tvé útoky mají +1 Síla, pokud jsi tento Úder zahájil.',
      },
      rose: {
        blurb: 'Italská věštkyně ovládající Soul Power. Pohlcuje soupeřovy výpady obrannou Zbrojí a Obranou, ruší dalekonosné projektily pomocí Soul Reflect a v Exceedu přechází do smrtící kontroly na Dosahu 3+.',
        innateText: 'Základní — Když se bráníš v Úderu, máš +1 Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu. Když se bráníš v Úderu, máš +1 Zbroj a +1 Obrana. Na Dosahu 3 nebo více mají tvé útoky +1 Síla.',
      },
      laura: {
        blurb: 'Brazilská zápasnice stylu Matsuda Jiu-Jitsu zaměřená na klinč. Stahuje soupeře na Dosah 1 za pomalými projektily Thunder Clap, řetězí Výhodu do chvatu Sunset Wheel a v Exceedu drtí i obrněné obránce.',
        innateText: 'Základní — Na Dosahu 1 mají tvé Speciální a Ultra útoky +1 Síla a +1 Obrana. Když zahájíš Úder v tahu získaném z Výhody, má tvůj útok +1 Rychlost.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přitažení 1 a dober 1 kartu. Na Dosahu 1 mají tvé Speciální a Ultra útoky +1 Síla, +1 Obrana a Ignoruje Zbroj. Když zahájíš Úder v tahu získaném z Výhody, má tvůj útok +1 Rychlost a +1 Obrana.',
      },
      birdie: {
        blurb: 'Britský punkový těžkotonážník s ocelovým řetězem. Ovládá střední Dosah 2–3 s bonusovou Zbrojí, přitahuje soupeře do těžkých chvatů a doplňuje životy svačinou.',
        innateText: 'Základní — Na Dosahu 2 nebo 3 mají tvé útoky +1 Zbroj.',
        exceedText: 'Exceed — Při aktivaci Exceedu Přitáhni až o 2 a získej 2 životy. Na Dosahu 2 nebo 3 mají tvé útoky +1 Síla a +1 Zbroj.',
      },
      gouken: {
        blurb: 'Velmistr Pěsti nicoty. V obraně pohlcuje rány bez omráčení, přetváří přežité zásahy v Ukazatel a ztrátu životů soupeře a trestá protiúdery Kongoshin a Denjin Hadoken.',
        innateText: 'Základní — Po Úderu, ve kterém ses bránil, pokud jsi byl zasažen a nebyl Omráčen, přidej vrchní kartu Balíčku do Ukazatele a soupeř ztratí 1 život.',
        exceedText: 'Exceed — Při aktivaci Exceedu získej 1 život a dober 1 kartu. Když se bráníš v Úderu, tvé útoky mají +1 Zbroj. Po Úderu, ve kterém ses bránil, pokud jsi byl zasažen a nebyl Omráčen, přidej vrchní kartu Balíčku do Ukazatele a soupeř ztratí 2 životy.',
      },
      urien: {
        blurb: 'Místopředseda Iluminátů a mistr bariér Aegis Reflector. Rozmisťuje Trvalá posílení, která z každého Odtlačení či Přitažení dělají zrcadlovou ztrátu životů a uzamykají soupeře na místě.',
        innateText: 'Základní — Jednou za Úder, když Odtlačíš nebo Přitáhneš soupeře a máš ve hře Trvalé posílení, soupeř ztratí 1 život.',
        exceedText: 'Exceed — Při aktivaci Exceedu dober 1 kartu a Odtlačení 2. Dokud máš ve hře Trvalé posílení, tvé útoky mají +1 Zbroj a jednou za Úder při Odtlačení nebo Přitažení soupeř ztratí 2 životy.',
      },
    },
    cards: {
      // Ryu
      donkey_kick: {
        text: 'Zásah: Odtlačení 2, Výhoda.',
        boostText: 'Přidej tuto kartu do Ukazatele.',
      },
      hadoken_ryu: {
        text: 'Po: Pokud jsi zasáhl, můžeš tuto kartu vrátit na vršek Balíčku; pokud tak učiníš, polož vrchní kartu odkládacího balíčku do Ukazatele.',
        boostText: '[+] +2 Síla, +1 Zbroj.',
        criticalText: 'Kritický: +2 Rychlost.',
      },
      one_inch_punch: {
        text: 'Ignoruje Zbroj. Zásah: Odtlačení 3.',
        boostText: 'Pohyb 1, poté proveď další akci.',
        criticalText: 'Kritický: +2 Zbroj.',
      },
      shoryuken_ryu: {
        text: 'Pokud Úder zahájil soupeř, +2 Rychlost.',
        boostText: '[+] Ignoruje Zbroj. Ihned: Úder. Zásah: tato karta jde do Ukazatele.',
        criticalText: 'Kritický, Před: Přiblížení 1.',
      },
      tatsumaki_ryu: {
        text: 'Před: Postup 2. Zásah: Pokud jsi během tohoto Úderu prošel přes soupeře, Výhoda.',
        boostText: '[+] +1 Síla, +1 Rychlost.',
      },
      metsu_hadoken: {
        text: 'Po: Pohyb až o 2.',
        boostText: '[+] +2 Síla, +2 Rychlost.',
      },
      metsu_shoryuken: {
        text: 'Pokud Úder zahájil soupeř, +3 Rychlost.',
        boostText: 'Pohyb 2, poté Úder.',
      },

      // Ken
      axe_kick: {
        text: 'Ignoruje Zbroj. Před: Přiblížení 1.',
        boostText: 'Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: +2 Rychlost.',
      },
      hadoken_ken: {
        text: 'Po: Pokud jsi zasáhl, můžeš tuto kartu vrátit na vršek Balíčku; pokud tak učiníš, polož vrchní kartu odkládacího balíčku do Ukazatele.',
        boostText: '[+] +1 Síla. Ihned: Úder.',
        criticalText: 'Kritický: +2 Síla.',
      },
      knee_bash: {
        text: 'Pokud jsi tento Úder zahájil, +0~1 Dosah.',
        boostText: '[+] Ihned: Dober 2. Zásah: Výhoda.',
        criticalText: 'Kritický, Před: Přiblížení 2.',
      },
      shoryuken_ken: {
        text: 'Pokud jsi tento Úder zahájil, +2 Rychlost.',
        boostText: '[+] +1 Rychlost. Ihned: Dober 1.',
        criticalText: 'Kritický, Před: Přiblížení 1.',
      },
      tatsumaki_ken: {
        text: 'Před: Postup 2. Zásah: Pokud jsi během tohoto Úderu prošel přes soupeře, ignoruje Obranu.',
        boostText: '[+] +1 Rychlost. Ihned: Úder.',
      },
      guren_senpukyaku: {
        text: 'Před: Postup 2. Pokud jsi NEPROŠEL přes soupeře, +3 Síla.',
        boostText: '[+] +2 Síla, +2 Rychlost.',
      },
      shinryuken: {
        text: 'Pokud jsi tento Úder zahájil, +4 Síla.',
        boostText: 'Přiblížení 3, poté Úder.',
      },

      // Cammy
      cannonball: {
        text: 'Před: Postup 3. Zásah: Přitažení 3, Výhoda.',
        boostText: '[+] +2 Rychlost. Na konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: Ignoruje Obranu.',
      },
      cannon_spike: {
        text: 'Zásah: Odtlačení nebo Přitažení 3 (podle tvé volby směru).',
        boostText: 'Ústup až o 4.',
      },
      dive_kick: {
        text: 'Před: Postup 2. Po: Útoky na Dosah 1 tě nezasáhnou.',
        boostText: '[+] Tvé Základní karty mají „Před: Postup 3.“ Úklid: Pokud jsi nepoužil Základní kartu, můžeš tuto kartu Udržet.',
      },
      razors_edge_slicer: {
        text: 'Před: Postup 4. Zásah: Pokud je soupeř na okraji arény, +2 Síla.',
        boostText: 'Pohyb 3.',
        criticalText: 'Kritický: Útoky na Dosah 4 nebo 5 tě nezasáhnou.',
      },
      spiral_arrow: {
        text: 'Před: Postup 4.',
        boostText: 'Pokud je soupeř na Dosah 1, Odtlačení 3.',
        criticalText: 'Kritický: +1 Zbroj, +4 Obrana.',
      },
      cqc: {
        text: 'Útoky na Dosah 1 tě nezasáhnou. Zásah: Odtlačení nebo Přitažení o libovolný počet polí.',
        boostText: '[+] Útoky na Dosah 1 tě nezasáhnou. Na konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
      },
      gyro_drive_smasher: {
        text: 'Útoky na Dosah 4 nebo 5 tě nezasáhnou. Před: Postup co nejdále. Zásah: Přitažení o libovolný počet polí; +1 Síla za každé takto přitažené pole.',
        boostText: 'Ústup až o 3, poté Úder.',
      },

      // Zangief
      atomic_suplex: {
        text: 'Zásah: Odtlačení 3.',
        boostText: '[+] +2 Zbroj. Ihned: Přiblížení 2.',
        criticalText: 'Kritický, Po: Přiblížení 3.',
      },
      banishing_flat: {
        text: 'Po: Přiblížení 2.',
        boostText: '[+] +0~1 Dosah. Ihned: Úder.',
        criticalText: 'Kritický: Útoky na Dosah 4 a více tě nezasáhnou.',
      },
      double_lariat: {
        text: 'Soupeři s tebou nemohou pohnout.',
        boostText: 'Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Po: Pohyb 1 nebo 2.',
      },
      flying_power_bomb: {
        text: 'Před: Přiblížení 2.',
        boostText: 'Jmenuj Dosah. Soupeř musí odhodit kartu, která tento Dosah zahrnuje, nebo odhalit Ruku bez ní.',
        criticalText: 'Kritický: Imunita proti Omráčení.',
      },
      spinning_piledriver: {
        text: 'Ignoruje Zbroj a Obranu. Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +2 Zbroj. Po: Pokud jsi byl v tomto Úderu zasažen, přidej tuto kartu do Ukazatele.',
      },
      siberian_blizzard: {
        text: 'Soupeři nemohou projít přes tebe. Před: Přiblížení 1. Zásah: Dober 2.',
        boostText: 'Postup 1 a dober 3.',
      },
      ultimate_atomic_buster: {
        text: 'Zásah: Ty i soupeř odhodíte všechny karty z Ruky.',
        boostText: '[+] +1 Síla, Imunita proti Omráčení. Po: Pokud jsi byl v tomto Úderu zasažen, přidej tuto kartu do Ukazatele.',
      },

      // C. Viper
      burning_kick: {
        text: 'Po: Přiblížení 1.',
        boostText: '[+] +1 Síla, ignoruje Zbroj.',
        criticalText: 'Kritický, Zásah: Soupeř má -2 Sílu, Výhoda.',
      },
      emergency_combination: {
        text: 'Před: Pokud máš ve hře Trvalé posílení, +2 Síla.',
        boostText: 'Dober 2 karty.\nPřidej tuto kartu do Ukazatele.',
      },
      seismic_hammer: {
        text: 'Po: Pohyb až o 2.',
        boostText: '[+] +1 Síla, +5 Obrana.',
        criticalText: 'Kritický: +3 Rychlost.',
      },
      temple_massage: {
        text: 'Zásah: Utrať až {4}; +1 Síla za každý bod.',
        boostText: 'Najdi v odkládacím balíčku Trvalé posílení.\nMůžeš ho zahrát za jeho cenu.',
        criticalText: 'Kritický, Zásah: Dober 3 karty.',
      },
      thunder_knuckle: {
        text: 'Před: Přiblížení 1.',
        boostText: '[+] Zásah: Utrať až {4}; +1 Síla za každý bod.',
        criticalText: 'Kritický: Ignoruje Obranu.',
      },
      burning_dance: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 8.\nPo: Přiblížení 8.',
        boostText: '[+] Soupeř má +3 Sílu.\nIhned: Dober 3.\nProveď další akci.',
      },
      burst_time: {
        text: 'Imunita proti Omráčení.\nPokud nemáš ve hře žádné Trvalé posílení,\ntvůj útok nezasáhne.',
        boostText: '[+] +3 Zbroj, +1 Obrana.',
      },

      // Vega
      flying_barcelona_attack: {
        text: 'Před: Postup co nejdále, poté Přiblížení 1.',
        boostText: 'Postup co nejdále.',
        criticalText: 'Kritický: +2 Síla.',
      },
      pounce: {
        text: 'Před: Přiblížení 2.\nZásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: 'Ústup až o 2, poté Úder.',
        criticalText: 'Kritický: +2 Zbroj.',
      },
      rolling_crystal_flash: {
        text: 'Za každé pole mezi tebou a soupeřem +1 Rychlost.\nPřed: Přiblížení 5.\nZásah: Odtlačení 3.',
        boostText: 'Pohyb 3.\nPokud jsi prošel přes soupeře,\npřidej tuto kartu do Ukazatele.',
      },
      scarlet_terror: {
        text: 'Před: Přiblížení 2.',
        boostText: 'Pokud jsi na okraji arény, přesuň se na libovolné Pole arény a proveď Úder.\nBěhem tohoto Úderu získáš své základní bonusy.',
        criticalText: 'Kritický: +2 Rychlost.',
      },
      sky_high_claw: {
        text: 'Před: Přiblížení 3.',
        boostText: 'Pohyb 3.\nPokud jsi prošel přes soupeře,\nvylož Trvalé posílení z odkládacího balíčku do hry.',
        criticalText: 'Kritický: +2 Síla.',
      },
      bloody_high_claw: {
        text: 'Před: Pokud jsi 3+ polí za soupeřem, +3 Síla.\nZásah: Pohyb až o 8.',
        boostText: '[+] +0~1 Dosah a tvé útoky jsou Kritické.\nÚklid: Pokud nejsi Omráčen, utrať {1} pro Udržení.',
      },
      splendid_claw: {
        text: 'Před: Přiblížení 3.\nZásah: Soupeř náhodně odhodí 3 karty.',
        boostText: '[+] +1 Síla, +1 Zbroj.\nÚklid: Pokud nejsi Omráčen, utrať {1} pro Udržení.',
      },

      // Akuma
      gohadoken: {
        text: '',
        boostText: '[+] +1 Síla.\nIhned: Ztrať až 5 životů a dober tolik karet.',
        criticalText: 'Kritický: +1 Rychlost, -2 Síla.',
      },
      goshoryuken: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2.',
        boostText: 'Přidej tuto kartu do Ukazatele nebo Pohyb 1. Poté proveď další akci.',
      },
      hyakkishu: {
        text: 'Před: Přiblížení 2.\nPo: Po zbytek Úderu tě útoky na Dosah 1 nezasáhnou.',
        boostText: '[+] Ihned: Úder. Soupeř vyloží svou kartu jako první.\nPo: Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: Ignoruje Zbroj.',
        notes: 'Stále vyhráváš remízy v Rychlosti.',
      },
      tatsumaki_zankukyaku: {
        text: 'Před: Postup 2.\nZásah: Pokud jsi během tohoto Úderu prošel přes soupeře, náhodně odhodí 1 kartu.',
        boostText: '[+] +1 Rychlost.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      zugaihasatsu: {
        text: 'Zásah: Pokud má soupeř Obranu 4+, +2 Síla.',
        boostText: '[+] +2 Síla.\nZásah: Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Zásah: Výhoda.',
      },
      demon_armageddon: {
        text: 'Všechny kladné bonusy k Síle se zdvojnásobují.',
        boostText: '[+] Všechny kladné bonusy k Síle se zdvojnásobují.',
        notes: 'Errata: na prvním tisku chybí symbol [+]. Stále jde o Trvalé posílení.',
      },
      wrath_of_the_raging_demon: {
        text: 'Ignoruje Zbroj.\nPřed: Přiblížení 2.',
        boostText: '[+] Pokud máš bonus +3 Síly nebo více, +3 Rychlost.',
        notes: 'Errata: na prvním tisku chybí symbol [+]. Stále jde o Trvalé posílení.',
      },

      // Guile
      double_sweep_kick: {
        text: 'Před: Postup 2.\nZásah: Výhoda.',
        boostText: '[+] +0~1 Dosah.\nNa konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
      },
      flash_kick: {
        text: 'Zásah: Odtlačení 2.\nPo: Pohyb 1.',
        boostText: '[+] +2 Síla.\nNa konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: +2 Síla.',
      },
      reverse_spin_kick: {
        text: 'Ignoruje Obranu.',
        boostText: '[+] +1 Zbroj, +3 Obrana.\nNa konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Zásah: Soupeř musí náhodně odhodit 2 karty.',
      },
      sonic_boom: {
        text: 'Po: Pohyb 1 nebo 2.',
        boostText: '[+] +2 Rychlost.\nNa konci tvého příštího tahu přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: +2 Síla.',
      },
      spinning_back_knuckle: {
        text: 'Zásah: Pohyb 1. Soupeř musí náhodně odhodit 1 kartu.',
        boostText: 'Přiblížení 2. Pokud po něm nejsi na Dosah 1, můžeš provést další akci.',
        criticalText: 'Kritický: +2 Síla.',
      },
      flash_explosion: {
        text: 'Zásah: Odtlačení 3.\nPo: Pohyb 2.',
        boostText: '[+] +2 Obrana a tvé útoky jsou Kritické.\nÚklid: Pokud jsi nebyl Omráčen, můžeš toto Posílení Udržet.',
      },
      sonic_hurricane: {
        text: 'Po: Pohyb až o 3.',
        boostText: '[+] +2 Rychlost.\nIhned: Úder.',
      },

      // Chun-Li
      flipping_axe_kick: {
        text: 'Před: Postup 2.',
        boostText: '[+] +1 Síla.\nZásah: Výhoda a přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: +2 Síla.',
      },
      head_stomp_chunli: {
        text: 'Před: Postup 3. Pokud jsi tímto pohybem prošel přes soupeře, Dosah tvého útoku ho zahrnuje.',
        boostText: '[+] +1 Rychlost.\nZásah: Výhoda a přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Zásah: +1 Síla a dober 1.',
      },
      kikoken: {
        text: 'Po: Ztrať veškerou Zbroj, poté Pohyb 1.',
        boostText: '[+] Ignoruje Zbroj.\nIhned: Úder.\nZásah: Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický: +4 Zbroj.',
      },
      lightning_legs: {
        text: '',
        boostText: '[+] Po: Pokud jsi zasáhl, vrať svůj útok na vršek Balíčku a přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Po: Pokud jsi zasáhl, můžeš tuto kartu vrátit na vršek Balíčku. Pokud tak učiníš, Udrž jedno ze svých Posílení.',
      },
      spinning_bird_kick: {
        text: 'Před: Postup 3.\nZásah: Pokud jsi během tohoto Úderu prošel přes soupeře, Odtlačení nebo Přitažení 2.',
        boostText: '[+] Ignoruje Obranu.\nIhned: Úder.\nZásah: Přidej tuto kartu do Ukazatele.',
      },
      hosenka: {
        text: 'Před: Přiblížení 2.',
        boostText: 'Soupeř musí odhodit 3 Základní karty, nebo odhalit Ruku a odhodit všechny Základní karty.',
        criticalText: 'Kritický: +2 Síla.',
      },
      kikousho: {
        text: 'Útoky na Dosah 4+ tě nezasáhnou.\nPo: Pokud tento útok nezasáhl, dober 1 kartu a přidej vrchní 2 karty z odkládacího balíčku do Ukazatele.',
        boostText: '[+] Imunita proti Omráčení.\nIhned: Úder.\nZásah: Přidej tuto kartu do Ukazatele.',
      },

      // Dan
      dankukyaku: {
        text: 'Před: Postup 3. Pokud jsi během tohoto pohybu prošel přes soupeře, tento útok nezasáhne.\nPo: Polož kartu z Ruky na vršek Balíčku.',
        boostText: 'Pohyb 3, poté přidej kartu z Ruky do Ukazatele.',
      },
      gadouken: {
        text: 'Po: Pokud jsi zasáhl, můžeš tuto kartu vrátit na vršek Balíčku. Pokud tak učiníš, přidej kartu z Ruky do Ukazatele.',
        boostText: 'Podívej se na soupeřovu Ruku. Odhodí libovolný počet karet ze své Ruky, poté proveď Úder.',
      },
      koryuken: {
        text: 'Zásah: Odhodí vrchní kartu Balíčku. Tento útok má +X Sílu, kde X je tištěná Síla odhozené karty.',
        boostText: '[+] Tvé útoky jsou Kritické.\nÚklid: Pokud nejsi Omráčen, můžeš toto Posílení Udržet.',
      },
      saikyo_haraigoshi: {
        text: 'Zásah: Náhodně odhodí až 3 karty z Ruky. Za každou odhozenou kartu Přitažení 1 a +1 Síla.',
        boostText: 'Podívej se na vrchní kartu Balíčku. Můžeš provést Úder. Pokud tak neučiníš, přidej ji do Ukazatele.',
      },
      legendary_taunt: {
        text: 'Před: Postup až o 3. Můžeš dobrat 1 kartu. Poté můžeš zahrát a vyhodnotit další útok z Ruky (včetně jeho efektů Před, Zásah a Po).',
        boostText: 'Najdi v Balíčku libovolnou kartu a přidej si ji do Ruky. Odhazuj, dokud ti v Ruce nezůstane 1 karta. Můžeš přeskočit dobrání na konci tohoto tahu.',
      },
      haoh_gadouken: {
        text: 'Pokud nemáš v Ruce žádné karty, ignoruj cenu této karty v Ukazateli.\nÚtoky na Dosah 2~5 tě nezasáhnou.',
        boostText: '[+] Zásah: Pokud nemáš v Ruce žádné karty, +4 Síla.',
        notes: 'Errata: na prvním tisku chybí symbol [+]. Stále jde o Trvalé posílení.',
      },
      shisso_buraiken: {
        text: 'Pokud nemáš v Ruce žádné karty, ignoruj cenu této karty v Ukazateli.\nPřed: Přiblížení 2.\nZásah: Výhoda.',
        boostText: 'Polož kartu z Ruky na vršek Balíčku. Můžeš přeskočit dobrání na konci tohoto tahu.',
      },

      // M. Bison
      devil_reverse: {
        text: 'Po: Ústup až o 2.',
        boostText: 'Pokud má soupeř v Ruce více karet než ty, dober 3. Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Zásah: Postup nebo Ústup 3.',
        notes: 'Říká se tomu Bison Dollars.',
      },
      head_stomp_mbison: {
        text: 'Po: Přiblížení 2. Pokud je soupeř Omráčen, Odtlačení nebo Přitažení až o 2.',
        boostText: '[+] Imunita proti Omráčení.\nTvé útoky jsou Kritické.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
      },
      psycho_crusher: {
        text: 'Před: Postup 3.',
        boostText: '[+] +1 Síla za každou kartu v tvém Ukazateli (max. 5).',
        criticalText: 'Kritický, Zásah: Postup nebo Ústup 3, poté dober 1.',
      },
      sliding_kick: {
        text: 'Před: Přiblížení 2.',
        boostText: 'Ústup 2. Pokud jsi na Dosah 3, proveď další akci.',
        criticalText: 'Kritický, Zásah: +2 Síla, Odtlačení 2.',
      },
      somersault_skull_diver: {
        text: 'Před: Postup 1 nebo 2.\nZásah: Odtlačení 2.',
        boostText: 'Jmenuj kartu. Soupeř ji musí odhodit, nebo odhalit Ruku bez ní.\nPokud byla takto odhozena karta, proveď Úder.',
        criticalText: 'Kritický: +1 Síla, +6 Obrana a ignoruje Zbroj.',
      },
      nightmare_booster: {
        text: 'Po: Přiblížení 1 nebo 2.',
        boostText: 'Odhal Ruku. Přidej vrchní 3 karty z odkládacího balíčku do Ukazatele.',
        criticalText: 'Kritický, Zásah: Soupeřův útok nezasáhne, Výhoda.',
      },
      psycho_punisher: {
        text: 'Před: Přiblížení 2.\nPo: Postup 1 nebo 2.',
        boostText: 'Pohyb až o 5.',
        criticalText: 'Kritický, Zásah: +2 Síla, Výhoda.',
      },

      // Sagat
      low_step_kick: {
        text: 'Před: Přiblížení 1.',
        boostText: '[+] Pokud je tvůj příští útok „Tiger Uppercut“, má +2 Sílu, +2 Rychlost, +2 Obranu a je Kritický.',
        criticalText: 'Kritický: Ignoruje Obranu.',
      },
      low_tiger_shot: {
        text: 'Zásah: Odtlačení 1.\nPo: Pokud jsi zasáhl, můžeš tuto kartu vrátit na vršek Balíčku. Pokud tak učiníš, přidej vrchní kartu odkládacího balíčku do Ukazatele.',
        boostText: 'Ústup 2. Pokud jsi na Dosah 3, proveď další akci.',
        criticalText: 'Kritický, Zásah: +1 Síla, dober 1.',
      },
      tiger_knee: {
        text: 'Před: Přiblížení 2.\nZásah: Výhoda.',
        boostText: '[+] +1 Rychlost.\nZásah: Přidej tuto kartu do Ukazatele.',
        criticalText: 'Kritický, Po: Pokud je soupeř Omráčen, Odtlačení 3.',
      },
      tiger_shot: {
        text: 'Zásah: Odtlačení 1. Přidej vrchní kartu odkládacího balíčku do Ukazatele, poté dober 1.',
        boostText: '[+] +0~1 Dosah.\nIhned: Úder.',
        criticalText: 'Kritický, Zásah: Dober 1, poté soupeř musí odhodit 1 kartu.',
      },
      tiger_uppercut: {
        text: 'Před: Přiblížení 1.\nPo: Ztrať veškerou Zbroj.',
        boostText: 'Pokud je soupeř na Dosah 1, musí náhodně odhodit 2 karty. Poté proveď Úder.',
        criticalText: 'Kritický, Zásah: Odtlačení 2.',
      },
      tiger_cannon: {
        text: 'Zásah: Odtlačení 3, Výhoda.',
        boostText: '[+] +4 Rychlost.',
      },
      tiger_destruction: {
        text: 'Před: Postup 3.',
        boostText: '[+] +0~1 Dosah, +2 Zbroj, +2 Obrana.',
      },

      // Blanka
      blanka_rolling_attack: {
        text: 'Před: Postup až o 3.\nZásah: Ústup 2.',
        boostText: '[+] Pokud má soupeřův útok max. Dosah 3 nebo více, +2 Zbroj a +2 Obrana.',
        criticalText: 'Kritický: +2 Síla. Pokud jsi během tohoto Úderu prošel přes soupeře, Po: Ústup 2.',
      },
      blanka_electric_thunder: {
        text: 'Kdykoli tě soupeř zasáhne na Dosah 1 během tohoto Úderu, ztratí 2 životy.\nZásah: Můžeš Odtlačit 1.',
        boostText: '[+] +2 Síla, +2 Obrana. Kdykoli tě soupeř zasáhne na Dosah 1 během tohoto Úderu, přidej vrchní kartu Balíčku do Ukazatele a dober 1.',
        criticalText: 'Kritický: +0~1 Dosah a +2 Obrana.',
      },
      blanka_vertical_roll: {
        text: 'Pokud má soupeřův útok Rychlost 5 nebo více, +3 Obrana.\nPo: Ústup 1.',
        boostText: 'Ústup 1, poté Postup až o 3.',
        criticalText: 'Kritický: +2 Síla a ignoruje Zbroj.',
      },
      blanka_wild_fang: {
        text: 'Ignoruje Obranu.\nPřed: Můžeš utratit až {2}. Tento útok získá +2 Sílu za každou utracenou Energii.\nZásah: Ústup 2, poté Přitažení 1.',
        boostText: '[+] +1 Síla. Na konci Úderu, pokud je soupeř na Dosah 1~2, ztratí 2 životy.',
        criticalText: 'Kritický: +1 Rychlost. Zásah: Získáš Výhodu.',
      },
      blanka_amazon_river_run: {
        text: 'Pokud má soupeřův útok min. Dosah 2 nebo více, +2 Rychlost a +2 Obrana.\nPřed: Přiblížení 2.\nZásah: Získáš Výhodu.',
        boostText: 'Postup až o 2, poté Úder.',
        criticalText: 'Kritický: +1 Síla. Soupeřovy útoky s min. Dosahem 2 nebo více tě nezasáhnou.',
      },
      blanka_ground_shave_rolling: {
        text: 'Před: Postup až o 3.\nPokud jsi během tohoto Úderu prošel přes soupeře, +2 Síla a ignoruje Obranu.\nPo: Ústup 1.',
        boostText: '[+] +2 Síla a +1 Rychlost.',
      },
      blanka_shout_of_earth: {
        text: 'Imunita proti Omráčení a ignoruje Zbroj.\nNa Dosah 1 má +2 Sílu.\nZásah: Můžeš Odtlačit 2.',
        boostText: '[+] +1 Síla, ignoruje Zbroj a Imunita proti Omráčení.',
      },

      // Dhalsim
      dhalsim_yoga_fire: {
        text: 'Zásah: Odtlačení 1.',
        boostText: 'Podívej se na vrchní 4 karty Balíčku. 1 si dej do Ruky a zbytek polož na vršek nebo spodek Balíčku v libovolném pořadí.\nProveď další akci.',
        criticalText: 'Kritický: +1 Síla a +0~1 Dosah.',
      },
      dhalsim_yoga_flame: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] +2 Síla a ignoruje Obranu.',
        criticalText: 'Kritický: +1 Síla, ignoruje Zbroj a ignoruje Obranu.',
      },
      dhalsim_yoga_blast: {
        text: 'Pokud se soupeř během tohoto Úderu pohnul alespoň o 1 pole, tento útok má +2 Sílu a +3 Obranu.\nZásah: Odtlačení 2.',
        boostText: '[+] Ihned: Podívej se na vrchní 3 karty Balíčku. 1 si dej do Ruky a zbytek polož na vršek nebo spodek Balíčku v libovolném pořadí.\n+1 Rychlost. Zásah: Odtlačení 1.',
        criticalText: 'Kritický: +1 Síla a +2 Obrana.',
      },
      dhalsim_yoga_mummy: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        boostText: 'Pohyb až o 2, poté Úder.',
        criticalText: 'Kritický: +1 Síla. Zásah: Získáš Výhodu.',
      },
      dhalsim_yoga_teleport: {
        text: 'Před: Umísti se na libovolné neobsazené Pole arény až o 3 pole daleko (včetně obsazených polí).',
        boostText: 'Umísti se na libovolné neobsazené Pole arény až o 3 pole daleko (včetně obsazených polí). Proveď další akci.',
        criticalText: 'Kritický: +2 Síla. Zásah: Získáš Výhodu.',
      },
      dhalsim_yoga_inferno: {
        text: 'Na Dosah 3 a více má tento útok +1 Rychlost.\nIgnoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +3 Síla a ignoruje Zbroj.',
      },
      dhalsim_yoga_catastrophe: {
        text: 'Imunita proti Omráčení.\nZásah: Odtlačení 2 a získáš Výhodu.\nPo: Pohyb až o 2.',
        boostText: '[+] +2 Síla, +0~1 Dosah a Imunita proti Omráčení.',
      },

      // Balrog
      balrog_dash_straight: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.\nPokud je použito z karty postavy, +1 Rychlost.',
        boostText: 'Přidej tuto kartu do Ukazatele. Pokud máš na kartě postavy uloženou kartu, dober 1.',
        criticalText: 'Kritický: +2 Síla.',
      },
      balrog_dash_low: {
        text: 'Před: Přiblížení 2.\nZásah: Získáš Výhodu.',
        boostText: 'Přiblížení 2. Pokud máš na kartě postavy uloženou kartu, proveď Úder.',
        criticalText: 'Kritický: Zásah: Soupeř náhodně odhodí 1 kartu.',
      },
      balrog_dash_swing_blow: {
        text: 'Ignoruje Obranu.\nPřed: Přiblížení 2.\nPokud je použito z karty postavy, +1 Zbroj a +1 Obrana.',
        boostText: '[+] +2 Síla a ignoruje Zbroj.',
        criticalText: 'Kritický: +1 Rychlost.',
      },
      balrog_buffalo_headbutt: {
        text: 'Zásah: Odtlačení 3.',
        boostText: '[+] +2 Zbroj. Zásah: Odtlačení 2.',
        criticalText: 'Kritický: Imunita proti Omráčení.',
      },
      balrog_turn_punch: {
        text: 'Útoky na Dosah 4+ tě nezasáhnou.\nPřed: Přiblížení 2.\nPokud je použito z karty postavy, +1 Síla.',
        boostText: '[+] Útoky na Dosah 4+ tě nezasáhnou. Ihned: Přiblížení 2.',
        criticalText: 'Kritický: Imunita proti Omráčení.',
      },
      balrog_crazy_buffalo: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2 a získáš Výhodu.',
        boostText: 'Přidej tuto kartu do Ukazatele a dober 2.',
      },
      balrog_dirty_bull: {
        text: 'Ignoruje Zbroj a Obranu.\nZásah: Odtlačení 3 a soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +2 Síla. Ihned: Přiblížení 2, poté Úder.',
      },

      // Juri Han
      juri_fuhajin: {
        text: 'Po: Polož vrchní kartu odkládacího balíčku na kartu postavy jako Fuha (max. 3).',
        boostText: 'Polož tuto kartu na kartu postavy jako Fuha (max. 3) a dober 1.',
        criticalText: 'Kritický: +2 Síla.',
      },
      juri_saihasho: {
        text: 'Fuha: +0~2 Dosah a +1 Síla.\nPo: Přiblížení 2.',
        boostText: '[+] +1 Rychlost. Zásah: Soupeř náhodně odhodí 1 kartu.',
      },
      juri_ankensatsu: {
        text: 'Ignoruje Obranu.\nPřed: Přiblížení 1.\nFuha: +2 Síla.',
        boostText: '[+] Úklid: Pokud jsi byl zasažen, Postup 2 a získáš Výhodu.',
        criticalText: 'Kritický: Zásah: Získáš Výhodu.',
      },
      juri_tensenrin: {
        text: 'Fuha: +1 Síla a +1 Obrana.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Síla. Zásah: Přiblížení 1 a dober 1.',
      },
      juri_shikusen: {
        text: 'Před: Přiblížení 3.\nFuha: +1 Síla a Po: Ústup 2.',
        boostText: 'Postup nebo Ústup až o 2, poté Úder.',
      },
      juri_sakkai_fuhazan: {
        text: 'Fuha: +0~1 Dosah a ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Rychlost. Ihned: Úder.',
      },
      juri_kaisen_dankairaku: {
        text: 'Ignoruje Obranu.\nPřed: Přiblížení 2. Při vyložení tohoto útoku můžeš odhodit libovolný počet dalších Fuha pro +1 Sílu za každé.\nZásah: Odtlačení 2.',
        boostText: 'Podívej se na soupeřovu Ruku a odhodí z ní 1 kartu.',
      },

      // E. Honda
      ehonda_hundred_hand_slap: {
        text: 'Před: Utrať až {2} pro +1 Sílu za každý bod.\nZásah: Odtlačení 1 (+1 za každou utracenou Energii). Získáš Výhodu.',
        boostText: '[+] +1 Síla, +1 Zbroj a „Zásah: Odtlačení 1.“',
        criticalText: 'Kritický: +1 Síla a ignoruje Zbroj.',
      },
      ehonda_sumo_headbutt: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        boostText: 'Přiblížení 2, poté dober 1.\nPokud jsi na Dosah 1, můžeš provést Úder.',
        criticalText: 'Kritický: +1 Rychlost, +1 Síla a +1 Zbroj.',
      },
      ehonda_sumo_smash: {
        text: 'Před: Postup 2 (můžeš projít přes soupeře). Pokud jsi přes něj prošel, +2 Síla.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Zbroj a +1 Obrana. Soupeři tě nemohou Odtlačit ani Přitáhnout.',
        criticalText: 'Kritický: +1 Zbroj a +2 Obrana.',
      },
      ehonda_oicho_throw: {
        text: 'Ignoruje Obranu.\nZásah: Můžeš Přitáhnout 1, poté Odtlačení 2.',
        boostText: 'Získej 1 život a dober 1.',
        criticalText: 'Kritický: +1 Rychlost a +2 Síla.',
      },
      ehonda_neko_damashi: {
        text: 'Proti útokům s tištěným max. Dosahem 4+ máš +1 Zbroj a +2 Obranu.\nPo: Přiblížení 1.',
        boostText: 'Odhodí všechna Trvalá posílení ve hře. Postup až o 2, poté dober 1.',
        criticalText: 'Kritický: Před: Přiblížení 1 a +2 Síla.',
      },
      ehonda_ultimate_killer_head_ram: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 3.',
        boostText: '[+] +1 Síla, +1 Zbroj a tvé útoky jsou Kritické.',
        criticalText: 'Kritický: +1 Rychlost, +1 Zbroj a +1 Obrana.',
      },
      ehonda_the_final_bout: {
        text: 'Ignoruje Obranu.\nPřed: Přiblížení 1.\nZásah: Odtlačení 4.',
        boostText: 'Utrať až {1}. Za každou utracenou Energii přidej vrchní kartu odkládacího balíčku do Ukazatele a získej 1 život.',
        criticalText: 'Kritický: Ignoruje Zbroj.',
      },
      // Ibuki
      ibuki_kunai: {
        text: 'Před: Můžeš utratit až 2 Kunai pro +1 Síla a +0~1 Dosah za každý.',
        boostText: 'Získej 2 Kunai, pak lízni 1.',
      },
      ibuki_kazekiri: {
        text: 'Zásah: Odtlačení 2.',
        boostText: '[+] Nyní: Postup 2. +1 Rychlost.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
      },
      ibuki_tsumuji: {
        text: 'Zásah: Můžeš utratit 1 Kunai pro zisk Výhody.',
        boostText: '[+] Nyní: Ústup 2. +2 Obrana.',
      },
      ibuki_neck_breaker: {
        text: 'Před: Přiblížení 2.\nZásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +2 Síla. Zásah: Odtlačení 2.',
        criticalText: 'Kritický: Ignoruje Obranu.',
      },
      ibuki_rokushaku_horokudama: {
        text: 'Po: Pokud soupeř nebyl během tohoto Úderu omráčen, získej 2 Kunai.',
        boostText: '[+] +1 Obrana. Úklid: Pokud je soupeř na Dosahu 1~2, ztratí 2 životy.',
        criticalText: 'Kritický: +2 Obrana.',
      },
      ibuki_hashinsho: {
        text: 'Před: Přiblížení 2. Můžeš utratit až 2 Kunai pro +1 Síla za každý.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Síla, +1 Rychlost. Úklid: Získej 2 Kunai.',
      },
      ibuki_kasumi_suzaku: {
        text: 'Před: Můžeš Ustoupit 1.\nZásah: Můžeš utratit až 4 Kunai; soupeř ztratí 1 život za každý utracený Kunai.',
        boostText: 'Doplň si Kunai na 6, pak lízni 1.',
      },
      // Rashid
      rashid_spinning_mixer: {
        text: 'Před: Postup 1.\nZásah: Odtlačení 1, pak Postup 1.',
        boostText: 'Postup 2. Umísti Vír na pole, na kterém jsi začal. Proveď další akci.',
        criticalText: 'Kritický: +2 Síla.\nZásah: Výhoda.',
      },
      rashid_eagle_spike: {
        text: 'Před: Přiblížení 3.\nZásah: Odtlačení 2.',
        boostText: '[+] +1 Rychlost.\nPokud jsi při odhalení na okraji arény, +2 Síla a Před: Postup 2.',
        criticalText: 'Kritický: +2 Rychlost.\nPřed: Přiblížení 2.',
      },
      rashid_whirlwind_shot: {
        text: 'Před: Umísti Vír mezi sebe a soupeře (nebo na své pole, jste-li u sebe).\nZásah: Přitažení 1.\nPo: Posuň Vír o 1 k soupeři.',
        boostText: 'Podívej se soupeři do Ruky. Umísti Vír na své pole nebo jej posuň až o 2. Proveď další akci.',
        criticalText: 'Kritický: +2 max. Dosah, +1 Rychlost.\nPo: Můžeš Postoupit 2.',
      },
      rashid_arabian_cyclone: {
        text: 'Zásah: Umísti Vír na soupeřovo pole.\nPo: Můžeš Postoupit 2 nebo Ustoupit 2.',
        boostText: '[+] +1 Síla, +1 Obrana.\nIhned: Postup 1 nebo Ústup 1, pak umísti Vír na pole, na kterém jsi začal.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.\nZásah: Výhoda.',
      },
      rashid_arabian_skyhigh: {
        text: 'Před: Postup 1 nebo 2. Pokud jsi prošel přes soupeře, +2 Síla a +2 Obrana.\nZásah: Odtlačení 1.',
        boostText: 'Postup 2 nebo 3. Pokud jsi prošel přes soupeře, dober 1 a proveď další akci.',
        criticalText: 'Kritický: +1 Rychlost.\nPo: Můžeš Ustoupit 2.',
      },
      rashid_ysaar: {
        text: 'Před: Umísti Vír na své pole, pak jej posuň o 2 k soupeři; pokud vstoupí na soupeřovo pole, Odtlačení 1.\nZásah: Odtlačení 1 a Výhoda.\nPo: Posuň Vír až o 2 k soupeři, pak můžeš Postoupit až o 2.',
        boostText: '[+] Po: Pokud jsi během tohoto Úderu prošel přes soupeře, dober 1.\nÚklid: Nebyl-li jsi omráčen, udrž.',
      },
      rashid_altair: {
        text: 'Před: Postup 1. Pokud je Vír na tvém nebo soupeřově poli, můžeš jej odstranit pro +2 Síla a Ignoruje Obranu (při <=8 životech získáš tento bonus bez odstranění Víru).\nZásah: Odtlačení 2.',
        boostText: '[+] +2 Zbroj, +3 Obrana.',
      },
      // F.A.N.G
      fang_nishikyu: {
        text: 'Zásah: Otrav soupeře.\nPo: Umísti 1 Jedový mrak na soupeřovo pole.',
        criticalText: 'Kritický: +1 Síla, +0~1 Dosah.',
        boostText: 'Umísti až 2 Jedové mraky na prázdná pole v Dosahu 2~4.',
      },
      fang_ryobenda: {
        text: 'Před: Umísti 1 Jedový mrak na prázdné pole mezi vámi (nebo na soupeřovo pole, jste-li vedle sebe).\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: +2 Obrana.',
        boostText: '[+] +2 Obrana. Po: Nebyl-li jsi během tohoto Úderu zasažen a soupeř je na Dosahu 1~3, otrav soupeře.',
      },
      fang_sotoja: {
        text: 'Před: Přiblížení 2.\nZásah: Je-li soupeř Otrávený, +2 Síla; jinak jej otrav.',
        criticalText: 'Kritický: +1 Rychlost a Ignoruje Obranu.',
        boostText: '[+] Před: Přiblížení 2. Je-li soupeř Otrávený, +1 Síla.',
      },
      fang_senpukuga: {
        text: 'Před: Má-li soupeřův útok Rychlost 5+, +2 Zbroj a +1 Síla.\nZásah: Odtlačení 1 a otrav soupeře.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] +2 Zbroj. Po: Ústup 2.',
      },
      fang_sodokuja: {
        text: 'Zásah: Otrav soupeře a Odtlačení 2.',
        boostText: '[+] +2 Síla. Zásah: Můžeš odstranit Otravu soupeře pro ztrátu 2 životů.',
      },
      fang_shishiruirui: {
        text: 'Před: Přiblížení 3.\nZásah: Je-li soupeř Otrávený, +2 Síla a Odtlačení 2; jinak jej otrav.',
        boostText: 'Postup 2 nebo Ústup 2, umísti 1 Jedový mrak na pole, které jsi opustil, a poté proveď Úder.',
      },
      fang_dokunomu: {
        text: 'Před: Otrav soupeře.\nZásah: Umísti 1 Jedový mrak na každé prázdné pole sousedící se soupeřem.\nPo: Ústup 2.',
        boostText: '[+] +1 Rychlost, +1 Síla. Po: Umísti 1 Jedový mrak na své pole, pak Ústup 2.',
      },
      // Kimberly
      kimberly_vagabond_edge: {
        text: 'Před: Přiblížení 1.\nZásah: Pokud jsi na Dosahu 1, získej Výhodu.',
        criticalText: 'Kritický: +2 Síla a Ignoruje Zbroj.',
        boostText: '[+] Tvé Běžné útoky mají +1 Síla a Ignorují Obranu.',
      },
      kimberly_sprint: {
        text: 'Před: Přiblížení 3.\nPo: Ústup 2.',
        criticalText: 'Kritický: +1 Rychlost a Ignoruje Obranu.',
        boostText: 'Pohyb 1, poté dober kartu.',
      },
      kimberly_bushin_senpukyaku: {
        text: 'Před: Přiblížení 1.\nZásah: Odtlačení 2. Pokud je soupeř na okraji arény, +2 Síla.',
        criticalText: 'Kritický: +1 Rychlost a +2 Obrana.',
        boostText: '[+] +1 Rychlost\nPřed: Postup 2.',
      },
      kimberly_hidden_variable: {
        text: 'Útoky na Dosahu 3+ tě nezasáhnou.\nPřed: Přesuň se na volné pole sousedící se soupeřem.\nZásah: Získej Výhodu.',
        criticalText: 'Kritický: +2 Rychlost.',
        boostText: '[+] +2 Obrana\nPo: Pohyb 2.',
      },
      kimberly_shuriken_bomb: {
        text: 'Zásah: Získej Výhodu.\nPo: Pokud tento útok nezasáhl, Ústup 1.',
        criticalText: 'Kritický: +1~1 Dosah a +2 Síla.',
        boostText: '[+] Tvé Běžné útoky mají „Zásah: +2 Síla a Výhoda.“\nÚklid: Pokud jsi nepoužil Běžný útok, můžeš tuto kartu udržet.',
      },
      kimberly_bushin_beats: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1. Můžeš odhodit posílení Shuriken Bomb (Genius at Play) ze hry pro +3 Síla a Ignoruje Zbroj.',
        boostText: 'Přiblížení až o 2, poté přidej tuto kartu do Ukazatele.',
      },
      kimberly_bushin_scramble: {
        text: 'Před: Postup 2 nebo 3.\nZásah: Odtlačení nebo Přitažení 2. Pokud jsi během tohoto Úderu prošel přes soupeře, +2 Síla.',
        boostText: 'Postup až o 3, poté proveď Úder.',
      },
      // Rose
      rose_soul_spark: {
        text: 'Zásah: Odtlačení 1.',
        criticalText: 'Kritický: +2 Rychlost.',
        boostText: '[+] +0~1 Dosah, +1 Síla.',
      },
      rose_soul_spiral: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: Ignoruje Obranu.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
      rose_soul_reflect: {
        text: 'Útoky na Dosahu 4+ tě nezasáhnou.\nZásah: Přidej vrchní kartu Balíčku do Ukazatele.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] Útoky na Dosahu 4+ tě nezasáhnou. +1 Obrana.',
      },
      rose_soul_throw: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 2. Získej Výhodu.',
        criticalText: 'Kritický: +1 Síla, +2 Obrana.',
        boostText: '[+] +1 Síla. Ignoruje Zbroj.',
      },
      rose_soul_piede: {
        text: 'Před: Ústup 1.\nZásah: Dober 1.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      rose_aura_soul_spark: {
        text: 'Ignoruje Zbroj.\nZásah: Odtlačení 3.',
        boostText: '[+] +2 Síla, +1 Obrana.',
      },
      rose_soul_satellite: {
        text: 'Před: Přiblížení 1.\nZásah: Získej Výhodu. Dober 1.',
        boostText: '[+] +1 Síla, +1 Rychlost, +1 Obrana. Udrž: Pokud jsi nebyl Omráčen.',
      },
      // Laura
      laura_bolt_charge: {
        text: 'Před: Přiblížení 2.\nZásah: Získej Výhodu.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] +1 Rychlost. Před: Postup 1.',
      },
      laura_thunder_clap: {
        text: 'Zásah: Přitažení 2. Získej Výhodu.',
        criticalText: 'Kritický: +1 Síla, +2 Rychlost.',
        boostText: '[+] +0~1 Dosah. Zásah: Přitažení 1. Získej Výhodu.',
      },
      laura_sunset_wheel: {
        text: 'Ignoruje Obranu.\nZásah: Získej Výhodu.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
      laura_split_river: {
        text: 'Před: Postup 2. Pokud jsi přešel přes soupeře, +1 Síla.\nZásah: Přitažení 1.',
        criticalText: 'Kritický: Ignoruje Obranu.',
        boostText: 'Pohyb až o 2, poté proveď Úder.',
      },
      laura_linear_movement: {
        text: 'Před: Přiblížení 1.\nZásah: Přitažení 1.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
        boostText: 'Dober 1. Postup 2 nebo Ústup 2.',
      },
      laura_inazuma_spin_hold: {
        text: 'Před: Přiblížení 2.\nIgnoruje Zbroj.\nZásah: Získej Výhodu.',
        boostText: '[+] +1 Síla, +1 Rychlost. Ignoruje Zbroj.',
      },
      laura_shock_stance: {
        text: 'Před: Přiblížení 2.\nZásah: Přitažení 2. Dober 1.',
        boostText: '[+] +1 Síla, +1 Obrana. Udrž: Pokud jsi nebyl Omráčen.',
      },
      // Birdie
      birdie_hanging_chain: {
        text: 'Zásah: Přitažení 2.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] +0~1 Dosah, +1 Zbroj.',
      },
      birdie_bull_head: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 1.',
        criticalText: 'Kritický: Ignoruje Zbroj.',
        boostText: '[+] +2 Zbroj, +1 Obrana.',
      },
      birdie_bull_horn: {
        text: 'Před: Postup 2.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: +2 Rychlost.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
      birdie_bull_revenger: {
        text: 'Ignoruje Zbroj.\nZásah: Přitažení 1. Získej 1 život.',
        criticalText: 'Kritický: +1 Síla, +2 Obrana.',
        boostText: 'Přitažení 2. Dober 1.',
      },
      birdie_banana_break: {
        text: 'Zásah: Přidej vrchní kartu Balíčku do Ukazatele. Odtlačení 1.',
        criticalText: 'Kritický: +1 Síla, +2 Rychlost.',
        boostText: 'Získej 2 životy. Dober 1.',
      },
      birdie_killing_head: {
        text: 'Ignoruje Zbroj.\nZásah: Přitažení 2.',
        boostText: '[+] +2 Síla, +1 Zbroj.',
      },
      birdie_skip_to_my_chain: {
        text: 'Zásah: Přitažení 2. Získej 2 životy.',
        boostText: '[+] +1 Síla, +1 Rychlost, +1 Zbroj. Udrž: Pokud jsi nebyl Omráčen.',
      },
      // Gouken
      gouken_gohadoken: {
        text: 'Zásah: Odtlačení 1.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
        boostText: '[+] +0~1 Dosah, +1 Zbroj.',
      },
      gouken_kongoshin: {
        text: 'Před: Pokud jsi byl během tohoto Úderu zasažen, +2 Síla a Ignoruje Obranu.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: +1 Zbroj, +2 Obrana.',
        boostText: '[+] +1 Zbroj, +2 Obrana. V obraně +1 Síla.',
      },
      gouken_tatsumaki_gorasen: {
        text: 'Zásah: Odtlačení 2. Dober 1.',
        criticalText: 'Kritický: +1 Síla, +1 Zbroj.',
        boostText: '[+] +1 Zbroj. Imunita vůči Omráčení.',
      },
      gouken_senkugoshoha: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      gouken_hyakkishu: {
        text: 'Před: Postup 2. Ignoruje Zbroj.',
        criticalText: 'Kritický: Zásah: Získej Výhodu.',
        boostText: 'Ústup 2. Dober 1.',
      },
      gouken_forbidden_shoryuken: {
        text: 'V obraně +2 Rychlost.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: +2 Síla. Ignoruje Obranu.',
        boostText: 'Získej 2 životy. Dober 1.',
      },
      gouken_denjin_hadoken: {
        text: 'Ignoruje Obranu.\nZásah: Odtlačení 3.',
        criticalText: 'Kritický: +2 Síla. Ignoruje Zbroj.',
        boostText: '[+] +2 Síla, +1 Zbroj.',
      },
      // Urien
      urien_metallic_sphere: {
        text: 'Zásah: Odtlačení 1.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
        boostText: '[+] +0~1 Dosah, +1 Rychlost.',
      },
      urien_chariot_tackle: {
        text: 'Před: Přiblížení 2.\nZásah: Odtlačení 2.',
        criticalText: 'Kritický: Ignoruje Obranu.',
        boostText: 'Přiblížení 2, poté proveď Úder.',
      },
      urien_dangerous_headbutt: {
        text: 'Zásah: Odtlačení 2. Získej Výhodu.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] +1 Zbroj, +2 Obrana. Udrž: Pokud jsi nebyl Omráčen.',
      },
      urien_violence_knee_drop: {
        text: 'Před: Postup 1 nebo 2. Ignoruje Zbroj.\nZásah: Odtlačení 1.',
        criticalText: 'Kritický: +1 Síla, +1 Rychlost.',
        boostText: 'Odtlačení 1. Dober 1.',
      },
      urien_temporal_thunder: {
        text: 'Zásah: Přitažení 2.',
        criticalText: 'Kritický: Ignoruje Zbroj.',
        boostText: 'Dober 1. Přidej vrchní kartu Balíčku do Ukazatele.',
      },
      urien_aegis_reflector: {
        text: 'Soupeř se během tohoto Úderu nemůže pohybovat.\nZásah: Odtlačení 2. Získej Výhodu.',
        criticalText: 'Kritický: +2 Síla.',
        boostText: '[+] Soupeř se během tohoto Úderu nemůže pohybovat. +1 Zbroj. Udrž: Pokud jsi nebyl Omráčen.',
      },
      urien_tyrant_slaughter: {
        text: 'Před: Přiblížení 2. Ignoruje Obranu.\nZásah: Odtlačení 3.',
        criticalText: 'Kritický: +2 Síla. Ignoruje Zbroj.',
        boostText: 'Přiblížení 2. Dober 1.',
      },
    },
  });
})();
