// ============================================================
// EXCEED REVIVAL — BILINGUAL RUNTIME & LOCALE OVERLAY (ADR-0016, ADR-0017)
// Zero-dependency i18n registry supporting canonical English ('en') and
// bundled Czech ('cs') overlays without mutating canonical card/engine state.
// ============================================================

const I18n = (() => {
  const STORAGE_KEY = 'exceed_lang';
  const SUPPORTED_LANGS = Object.freeze(['en', 'cs']);
  const listeners = new Set();

  const locales = {
    en: {
      ui: Object.create(null),
      cards: Object.create(null),
      characters: Object.create(null),
      howtoplay: Object.create(null),
      log: Object.create(null),
      coach: Object.create(null),
    },
    cs: {
      ui: Object.create(null),
      cards: Object.create(null),
      characters: Object.create(null),
      howtoplay: Object.create(null),
      log: Object.create(null),
      coach: Object.create(null),
    },
  };

  function normalizeLang(raw) {
    if (typeof raw !== 'string') return null;
    const lower = raw.trim().toLowerCase();
    if (lower === 'cs' || lower.startsWith('cs-') || lower.startsWith('cs_')) return 'cs';
    if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en';
    return null;
  }

  function detectInitialLang(env = {}) {
    const search = typeof env.search === 'string'
      ? env.search
      : (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string' ? window.location.search : '');
    if (search) {
      try {
        const params = new URLSearchParams(search);
        const urlLang = normalizeLang(params.get('lang'));
        if (urlLang) return urlLang;
      } catch {}
    }

    const storage = env.storage !== undefined
      ? env.storage
      : (typeof localStorage !== 'undefined' ? localStorage : null);
    if (storage && typeof storage.getItem === 'function') {
      try {
        const saved = normalizeLang(storage.getItem(STORAGE_KEY));
        if (saved) return saved;
      } catch {}
    }

    const navLang = typeof env.navigatorLanguage === 'string'
      ? env.navigatorLanguage
      : (typeof navigator !== 'undefined' && navigator.language ? navigator.language : '');
    const detected = normalizeLang(navLang);
    return detected === 'cs' ? 'cs' : 'en';
  }

  let currentLang = detectInitialLang();

  function syncDocumentLang() {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentLang;
    }
  }
  syncDocumentLang();

  function getLang() {
    return currentLang;
  }

  function setLang(lang, opts = {}) {
    const normalized = normalizeLang(lang) || 'en';
    const persist = opts.persist !== false;
    if (persist && typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      try {
        localStorage.setItem(STORAGE_KEY, normalized);
      } catch {}
    }
    const changed = normalized !== currentLang;
    currentLang = normalized;
    syncDocumentLang();
    if (typeof document !== 'undefined') {
      applyDomTranslations(document);
    }
    if (changed || opts.forceNotify) {
      for (const fn of [...listeners]) {
        try {
          fn(currentLang);
        } catch (err) {
          if (typeof console !== 'undefined' && console.error) {
            console.error('[I18n.onChange]', err);
          }
        }
      }
    }
    return currentLang;
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function registerLocale(lang, patch = {}) {
    const targetLang = normalizeLang(lang);
    if (!targetLang || !locales[targetLang] || !patch || typeof patch !== 'object') return;
    const bucket = locales[targetLang];
    for (const section of ['ui', 'cards', 'characters', 'howtoplay', 'log', 'coach']) {
      if (patch[section] && typeof patch[section] === 'object') {
        Object.assign(bucket[section], patch[section]);
      }
    }
  }

  function getLocaleData(lang = currentLang) {
    return locales[normalizeLang(lang) || 'en'] || locales.en;
  }

  // Czech 3-form pluralization: 1 -> form[0], 2-4 -> form[1], 0 / 5+ / decimals -> form[2]
  function pluralCs(n, forms) {
    const num = Number(n);
    const abs = Math.abs(num);
    if (!Number.isFinite(abs)) return forms[2] || forms[0] || '';
    if (abs === 1) return forms[0] || '';
    if (Number.isInteger(abs) && abs >= 2 && abs <= 4) return forms[1] || forms[2] || forms[0] || '';
    return forms[2] || forms[1] || forms[0] || '';
  }

  function pluralEn(n, forms) {
    const num = Number(n);
    if (Math.abs(num) === 1) return forms[0] || '';
    return forms[1] || forms[0] || '';
  }

  function interpolate(template, params = {}, lang = currentLang) {
    if (typeof template !== 'string') return '';
    // First handle plural blocks: {count|one|few|many} or {count|one|other}
    let out = template.replace(/\{([a-zA-Z0-9_]+)\|([^}]+)\}/g, (match, varName, rawForms) => {
      const forms = rawForms.split('|');
      const val = params && params[varName] != null ? params[varName] : 0;
      if (lang === 'cs' && forms.length >= 3) {
        return pluralCs(val, forms);
      }
      return pluralEn(val, forms);
    });
    // Then handle simple {var} placeholders
    out = out.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, varName) => {
      if (params && Object.prototype.hasOwnProperty.call(params, varName) && params[varName] != null) {
        return String(params[varName]);
      }
      return match;
    });
    return out;
  }

  function lookupSectionKey(section, key, lang = currentLang) {
    if (!key) return undefined;
    const loc = locales[lang];
    if (loc && loc[section] && Object.prototype.hasOwnProperty.call(loc[section], key)) {
      return loc[section][key];
    }
    if (lang !== 'en' && locales.en[section] && Object.prototype.hasOwnProperty.call(locales.en[section], key)) {
      return locales.en[section][key];
    }
    return undefined;
  }

  function t(key, params = {}, fallbackEn = '') {
    const lang = currentLang;
    const raw = lookupSectionKey('ui', key, lang);
    if (typeof raw === 'string') {
      return interpolate(raw, params, lang);
    }
    if (fallbackEn) {
      return interpolate(fallbackEn, params, 'en');
    }
    return key;
  }

  function resolveCardKey(cardOrKey) {
    if (!cardOrKey) return null;
    if (typeof cardOrKey === 'string') return cardOrKey;
    return cardOrKey.key || null;
  }

  function cardOverlay(cardOrKey, lang = currentLang) {
    const key = resolveCardKey(cardOrKey);
    if (!key) return null;
    const loc = locales[lang];
    return (loc && loc.cards && loc.cards[key]) || null;
  }

  function cardName(cardOrKey, fallbackName) {
    const fallback = fallbackName !== undefined
      ? fallbackName
      : (cardOrKey && typeof cardOrKey === 'object' ? (cardOrKey.name || cardOrKey.key || '') : String(cardOrKey || ''));
    if (currentLang === 'en') return fallback;
    const ov = cardOverlay(cardOrKey, currentLang);
    return (ov && ov.name) ? ov.name : fallback;
  }

  function cardField(cardOrKey, field, fallback) {
    const fb = fallback !== undefined
      ? fallback
      : (cardOrKey && typeof cardOrKey === 'object' ? (cardOrKey[field] || '') : '');
    if (currentLang === 'en' || !fb) return fb;
    const ov = cardOverlay(cardOrKey, currentLang);
    return (ov && ov[field]) ? ov[field] : fb;
  }

  function cardText(cardOrKey, fallback) {
    return cardField(cardOrKey, 'text', fallback);
  }

  function cardBoostName(cardOrKey, fallback) {
    const fb = fallback !== undefined
      ? fallback
      : (cardOrKey && typeof cardOrKey === 'object' && cardOrKey.boost ? (cardOrKey.boost.name || '') : '');
    if (currentLang === 'en' || !fb) return fb;
    const ov = cardOverlay(cardOrKey, currentLang);
    return (ov && ov.boostName) ? ov.boostName : fb;
  }

  function cardBoostText(cardOrKey, fallback) {
    return cardField(cardOrKey, 'boostText', fallback);
  }

  function cardCritText(cardOrKey, fallback) {
    return cardField(cardOrKey, 'criticalText', fallback);
  }

  function cardNotes(cardOrKey, fallback) {
    return cardField(cardOrKey, 'notes', fallback);
  }

  function charField(charKey, field, fallback = '') {
    if (currentLang === 'en' || !charKey) return fallback;
    const loc = locales[currentLang];
    const ov = loc && loc.characters && loc.characters[charKey];
    return (ov && ov[field] !== undefined && ov[field] !== '') ? ov[field] : fallback;
  }

  function howToPlay(key, fallback = '') {
    if (!key) return fallback;
    if (currentLang === 'en') return fallback || key;
    const val = lookupSectionKey('howtoplay', key, currentLang);
    return val !== undefined ? val : (fallback || key);
  }

  const NORMAL_NAME_TO_KEY = {
    Assault: 'assault',
    Block: 'block',
    Cross: 'cross',
    Dive: 'dive',
    Focus: 'focus',
    Grasp: 'grasp',
    Spike: 'spike',
    Sweep: 'sweep',
    Dust: 'gg_dust',
    Slash: 'gg_slash',
  };

  function localizeCardNameText(raw, lang = currentLang) {
    if (!raw || lang === 'en') return raw;
    return String(raw).split(',').map((part) => {
      const trimmed = part.trim();
      const key = NORMAL_NAME_TO_KEY[trimmed];
      if (key) {
        const ov = cardOverlay(key, lang);
        if (ov && ov.name) return ov.name;
      }
      return trimmed;
    }).join(', ');
  }

  function resolveLogParams(rawParams = {}, lang = currentLang) {
    const out = Object.assign({}, rawParams);
    if (out.cardKey) {
      const ov = cardOverlay(out.cardKey, lang);
      out.cardName = (lang !== 'en' && ov && ov.name) ? ov.name : (out.cardName || out.cardFallback || out.cardKey);
    } else if (out.cardName && lang !== 'en') {
      out.cardName = localizeCardNameText(out.cardName, lang);
    }
    if (out.cards && lang !== 'en') {
      out.cards = localizeCardNameText(out.cards, lang);
    }
    if (Array.isArray(out.cardKeys)) {
      const names = out.cardKeys.map((entry) => {
        const k = typeof entry === 'string' ? entry : entry.key;
        const fb = typeof entry === 'string' ? entry : (entry.name || entry.key);
        const ov = cardOverlay(k, lang);
        return (lang !== 'en' && ov && ov.name) ? ov.name : fb;
      });
      out.cardList = names.join(', ');
    }
    if (out.boostKey) {
      const ov = cardOverlay(out.boostKey, lang);
      out.boostName = (lang !== 'en' && ov && (ov.boostName || ov.name))
        ? (ov.boostName || ov.name)
        : (out.boostName || out.boostFallback || out.boostKey);
    }
    return out;
  }

  function formatLogSpec(spec, fallbackText = '') {
    if (!spec || !spec.key) return fallbackText;
    const lang = currentLang;
    if (lang === 'en' && fallbackText) return fallbackText;
    const tmpl = lookupSectionKey('log', spec.key, lang);
    if (typeof tmpl !== 'string') return fallbackText || spec.key;
    const resolved = resolveLogParams(spec.params || {}, lang);
    return interpolate(tmpl, resolved, lang);
  }

  function formatLogEvent(ev) {
    if (!ev) return '';
    if (typeof ev === 'string') return ev;
    const fallback = ev.text || '';
    if (currentLang === 'en' || !ev.i18n) return fallback;
    const body = formatLogSpec(ev.i18n, '');
    if (!body) return fallback;
    if (ev.isFx && ev.kind && typeof fxIcon === 'function') {
      const icon = fxIcon(ev.kind);
      return icon ? `${icon} ${body}`.trim() : body;
    }
    return body;
  }

  function formatCoachSpec(spec, fallbackText = '') {
    if (!spec || !spec.key) return fallbackText;
    const lang = currentLang;
    if (lang === 'en' && fallbackText) return fallbackText;
    const tmpl = lookupSectionKey('coach', spec.key, lang);
    if (typeof tmpl !== 'string') return fallbackText || spec.key;
    const resolved = resolveLogParams(spec.params || {}, lang);
    if (resolved.actionSpec) {
      resolved.actionLabel = formatStrikeActionSpec(resolved.actionSpec, resolved.fallbackAction || '');
    }
    if (resolved.gradeKey) {
      resolved.grade = t(`grade.${resolved.gradeKey}`, {}, resolved.gradeKey);
    }
    return interpolate(tmpl, resolved, lang);
  }

  function formatStrikeActionSpec(spec, fallbackLabel = '') {
    if (!spec) return fallbackLabel;
    if (currentLang === 'en' && fallbackLabel) return fallbackLabel;
    const base = (spec.kind === 'wild_swing' || !spec.cardKey)
      ? t('action.wild_swing', {}, 'Wild Swing')
      : spec.kind === 'ex'
        ? `EX ${cardName(spec.cardKey, spec.cardFallback || spec.cardKey)}`
        : cardName(spec.cardKey, spec.cardFallback || spec.cardKey);
    const tags = [];
    if (spec.fromChargedCard) tags.push(t('tag.charged', {}, 'Charged'));
    if (spec.spendCrit) tags.push(t('keyword.critical', {}, 'Critical'));
    if (spec.faceUp) tags.push(t('tag.face_up', {}, 'Face-Up'));
    if (spec.spendSetTimeOption) tags.push(t('tag.set_time_option', {}, 'Set-Time Option'));
    if (spec.fuhaSpent && spec.fuhaSpent > 0) tags.push(`Fuha ×${spec.fuhaSpent}`);
    return tags.length > 0 ? `${base} (${tags.join(', ')})` : base;
  }

  function formatCoachAdvice(advice) {
    if (!advice) return advice;
    if (currentLang === 'en') return advice;
    const contextLabel = advice.contextSpec
      ? formatCoachSpec(advice.contextSpec, advice.contextLabel)
      : advice.contextLabel;
    const headline = advice.headlineSpec
      ? formatCoachSpec(advice.headlineSpec, advice.headline)
      : (advice.actionSpec ? formatStrikeActionSpec(advice.actionSpec, advice.headline) : advice.headline);
    const exactPlay = advice.exactPlaySpec
      ? formatCoachSpec(advice.exactPlaySpec, advice.exactPlay)
      : (advice.actionSpec ? formatStrikeActionSpec(advice.actionSpec, advice.exactPlay) : advice.exactPlay);
    const why = advice.whySpec
      ? formatCoachSpec(advice.whySpec, advice.why)
      : advice.why;
    const reason = advice.reasonSpec
      ? formatCoachSpec(advice.reasonSpec, advice.reason)
      : advice.reason;
    const reasons = Array.isArray(advice.reasonSpecs) && advice.reasonSpecs.length > 0
      ? advice.reasonSpecs.map((sp, i) => formatCoachSpec(sp, (advice.reasons && advice.reasons[i]) || ''))
      : advice.reasons;
    const breakpoints = Array.isArray(advice.breakpointSpecs) && advice.breakpointSpecs.length > 0
      ? advice.breakpointSpecs.map((sp, i) => formatCoachSpec(sp, (advice.breakpoints && advice.breakpoints[i]) || ''))
      : advice.breakpoints;
    const alternatives = Array.isArray(advice.alternatives)
      ? advice.alternatives.map((alt) => ({
          ...alt,
          label: alt.actionSpec
            ? formatStrikeActionSpec(alt.actionSpec, alt.label)
            : (alt.labelSpec ? formatCoachSpec(alt.labelSpec, alt.label) : alt.label),
          detail: alt.detailSpec ? formatCoachSpec(alt.detailSpec, alt.detail) : alt.detail,
        }))
      : advice.alternatives;
    const reviewSrc = advice.postStrikeReview || advice.review;
    const review = reviewSrc
      ? {
          ...reviewSrc,
          grade: reviewSrc.gradeKey
            ? t(`grade.${reviewSrc.gradeKey}`, {}, reviewSrc.grade)
            : reviewSrc.grade,
          playedLabel: reviewSrc.playedSpec
            ? formatStrikeActionSpec(reviewSrc.playedSpec, reviewSrc.playedLabel || reviewSrc.playedActionId)
            : reviewSrc.playedLabel,
          optimalLabel: reviewSrc.optimalSpec
            ? formatStrikeActionSpec(reviewSrc.optimalSpec, reviewSrc.optimalLabel || reviewSrc.bestActionId)
            : reviewSrc.optimalLabel,
          summary: reviewSrc.summarySpec
            ? formatCoachSpec(reviewSrc.summarySpec, reviewSrc.summary)
            : reviewSrc.summary,
        }
      : reviewSrc;
    return {
      ...advice,
      contextLabel,
      headline,
      exactPlay,
      why,
      reason,
      reasons,
      breakpoints,
      alternatives,
      review,
      postStrikeReview: advice.postStrikeReview ? review : advice.postStrikeReview,
    };
  }

  function applyDomTranslations(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    if (typeof document !== 'undefined') {
      const titleEl = document.querySelector('title[data-i18n]');
      if (titleEl) {
        document.title = t(titleEl.getAttribute('data-i18n'), {}, titleEl.textContent);
      }
    }
    const textEls = root.querySelectorAll('[data-i18n]');
    for (const el of textEls) {
      const key = el.getAttribute('data-i18n');
      if (!key) continue;
      if (!el.dataset.i18nEn) el.dataset.i18nEn = el.textContent;
      el.textContent = t(key, {}, el.dataset.i18nEn);
    }
    const titleEls = root.querySelectorAll('[data-i18n-title]');
    for (const el of titleEls) {
      const key = el.getAttribute('data-i18n-title');
      if (!key) continue;
      if (!el.dataset.i18nTitleEn) el.dataset.i18nTitleEn = el.getAttribute('title') || '';
      el.setAttribute('title', t(key, {}, el.dataset.i18nTitleEn));
    }
    const ariaEls = root.querySelectorAll('[data-i18n-aria]');
    for (const el of ariaEls) {
      const key = el.getAttribute('data-i18n-aria');
      if (!key) continue;
      if (!el.dataset.i18nAriaEn) el.dataset.i18nAriaEn = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', t(key, {}, el.dataset.i18nAriaEn));
    }
    const placeholderEls = root.querySelectorAll('[data-i18n-placeholder]');
    for (const el of placeholderEls) {
      const key = el.getAttribute('data-i18n-placeholder');
      if (!key) continue;
      if (!el.dataset.i18nPlaceholderEn) el.dataset.i18nPlaceholderEn = el.getAttribute('placeholder') || '';
      el.setAttribute('placeholder', t(key, {}, el.dataset.i18nPlaceholderEn));
    }
    const langBtns = root.querySelectorAll('[data-lang-btn]');
    for (const btn of langBtns) {
      const active = btn.getAttribute('data-lang-btn') === currentLang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  return {
    STORAGE_KEY,
    SUPPORTED_LANGS,
    detectInitialLang,
    getLang,
    setLang,
    onChange,
    registerLocale,
    getLocaleData,
    pluralCs,
    pluralEn,
    interpolate,
    t,
    cardName,
    cardField,
    cardText,
    cardBoostName,
    cardBoostText,
    cardCritText,
    cardNotes,
    charField,
    howToPlay,
    formatLogSpec,
    formatLogEvent,
    formatCoachSpec,
    formatStrikeActionSpec,
    formatCoachAdvice,
    applyDomTranslations,
  };
})();
