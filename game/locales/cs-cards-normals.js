// Czech ('cs') Locale Overlay — Universal & Guilty Gear Normals (16 cards)
(function () {
  if (typeof I18n === 'undefined') return;
  I18n.registerLocale('cs', {
    cards: {
      assault: {
        name: 'Výpad',
        text: 'Před: Přiblížení 2. Zásah: Výhoda.',
        boostText: 'Ústup až o 4.',
      },
      block: {
        name: 'Blok',
        text: 'Při zásahu utrať libovolné množství Energie za +2 Zbroje za každou Energii.\nPo: Přidej do Ukazatele na konci Úderu.',
        boostText: 'Jmenuj kartu. Soupeř ji musí odhodit, nebo odhalit Ruku bez ní.',
      },
      cross: {
        name: 'Kříž',
        text: 'Po: Ústup 3.',
        boostText: 'Postup až o 3.',
      },
      dive: {
        name: 'Skok',
        text: 'Před: Postup 3. Pokud dojde k prohození stran, nelze tě zasáhnout.',
        boostText: 'Odhodí vybrané Posílení.',
      },
      focus: {
        name: 'Soustředění',
        text: 'Soupeři s tebou nemohou pohnout. Po: Dober 1.',
        boostText: 'Jmenuj Základní kartu a proveď Úder. Soupeř musí provést Úder touto kartou, nebo odhalit Ruku bez ní.',
      },
      grasp: {
        name: 'Chvat',
        text: 'Zásah: Posuň soupeře o 1–2.',
        boostText: '[+] +2 Síla.',
      },
      spike: {
        name: 'Hrot',
        text: 'Ignoruje Obranu a Zbroj.',
        boostText: '[+] +1 Zbroj, +3 Obrana.',
      },
      sweep: {
        name: 'Podmet',
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] +2 Rychlost.',
      },

      // Guilty Gear Strive Normals
      gg_block: {
        name: 'Blok',
        text: 'Při zásahu utrať libovolné množství Energie za +2 Zbroje za každou Energii.\nPo: Přidej do Ukazatele na konci Úderu.',
        boostText: 'Jmenuj kartu. Soupeř musí odhodit její kopii, nebo odhalit Ruku bez ní.',
      },
      gg_cross: {
        name: 'Kříž',
        text: 'Po: Ústup 3.',
        boostText: 'Odtlačení nebo Přitažení 2. Pokud byl soupeř Přitažen za tebe, přidej tuto kartu do Ukazatele.',
      },
      gg_dive: {
        name: 'Skok',
        text: 'Před: Postup 3. Pokud dojde k prohození stran, nelze tě zasáhnout.',
        boostText: 'Odhodí Trvalé posílení ve hře.',
      },
      gg_dust: {
        name: 'Prach',
        text: 'Ignoruje Obranu a Zbroj.',
        boostText: '[+] +4 Obrana. Na začátku tvého tahu přidej tuto kartu do Ukazatele.',
      },
      gg_focus: {
        name: 'Soustředění',
        text: 'Soupeři tě nemohou Odtlačit ani Přitáhnout. Po: Dober 1.',
        boostText: '[+] Když zahájíš Úder, soupeř musí odpovědět Úderem naslepo.',
      },
      gg_grasp: {
        name: 'Chvat',
        text: 'Zásah: Odtlačení nebo Přitažení soupeře o 1–2.',
        boostText: '[+] Ihned: Dober 1. Zásah: +1 Síla. Přidej tuto kartu do Ukazatele.',
      },
      gg_slash: {
        name: 'Sek',
        text: 'Před: Přiblížení 2. Zásah: Výhoda.',
        boostText: 'Postup 3.',
      },
      gg_sweep: {
        name: 'Podmet',
        text: 'Zásah: Soupeř náhodně odhodí 1 kartu.',
        boostText: '[+] Tvůj útok se počítá jako EX útok: +1 Síla, +1 Rychlost, +1 Zbroj, +1 Obrana.',
      },
    },
  });
})();
