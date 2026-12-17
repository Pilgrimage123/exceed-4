// Zero-server inline Blob Web Worker bridge for the Modern Planner (ADR-0014, Milestone 1).
// Assembles `[cards.js, engine.js, compiled src/ai/*]` directly from the inlined bundle in
// `exceed_poc.html` so the game stays 100% playable over `file://` with zero extra network calls,
// while also exposing a deterministic synchronous fallback in headless Node/VM test sandboxes.
const ModernWorkerBridge = (() => {
  const CARDS_START = '/* __EXCEED_WORKER_CARDS_START__ */';
  const CARDS_END = '/* __EXCEED_WORKER_CARDS_END__ */';
  const ENGINE_START = '/* __EXCEED_WORKER_ENGINE_START__ */';
  const ENGINE_END = '/* __EXCEED_WORKER_ENGINE_END__ */';

  let worker = null;
  let blobUrl = null;
  let mainThreadHandler = null;
  let nextReqId = 1;
  let lastError = null;
  const pending = new Map();

  function sliceMarked(text, startMarker, endMarker) {
    const sIdx = text.indexOf(startMarker);
    if (sIdx === -1) return null;
    const eIdx = text.indexOf(endMarker, sIdx + startMarker.length);
    if (eIdx === -1) return null;
    return text.slice(sIdx + startMarker.length, eIdx);
  }

  function extractCoreSourcesFromDocument() {
    if (typeof document === 'undefined') return null;
    const scripts = document.scripts || (typeof document.querySelectorAll === 'function' ? document.querySelectorAll('script') : []);
    for (let i = 0; i < scripts.length; i++) {
      const txt = scripts[i] && scripts[i].textContent;
      if (!txt || txt.indexOf(CARDS_START) === -1) continue;
      const cardsSrc = sliceMarked(txt, CARDS_START, CARDS_END);
      const engineSrc = sliceMarked(txt, ENGINE_START, ENGINE_END);
      if (cardsSrc && engineSrc) return { cardsSrc, engineSrc };
    }
    return null;
  }

  function assembleInlineWorkerSource() {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const aiBundle = g.__EXCEED_MODERN_AI_BUNDLE__;
    if (typeof aiBundle !== 'string' || aiBundle.length === 0) {
      throw new Error('Compiled Modern AI bundle is missing from page');
    }
    const core = extractCoreSourcesFromDocument();
    if (!core) {
      throw new Error('Could not locate cards.js / engine.js source markers for inline Blob Worker');
    }
    return [
      '// Exceed Fighting System — Inline Blob Web Worker (cards.js + engine.js + src/ai/*)',
      core.cardsSrc,
      ';',
      core.engineSrc,
      ';',
      'globalThis.CHARACTERS = CHARACTERS;',
      'globalThis.NORMALS = NORMALS;',
      'if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS;',
      'globalThis.Engine = Engine;',
      aiBundle,
    ].join('\n');
  }

  function canUseBlobWorker() {
    return typeof Worker === 'function' &&
      typeof Blob === 'function' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function';
  }

  function ensureMainThreadHandler() {
    if (mainThreadHandler) return mainThreadHandler;
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    if (!g.ExceedModernAI && typeof g.__EXCEED_MODERN_AI_BUNDLE__ === 'string' && g.__EXCEED_MODERN_AI_BUNDLE__.length > 0) {
      const fn = new Function(g.__EXCEED_MODERN_AI_BUNDLE__);
      fn();
    }
    if (!g.ExceedModernAI || typeof g.ExceedModernAI.createModernWorkerHandler !== 'function') {
      throw new Error('Modern Planner main-thread bundle is unavailable');
    }
    mainThreadHandler = g.ExceedModernAI.createModernWorkerHandler({
      CHARACTERS: g.CHARACTERS,
      NORMALS: g.NORMALS,
      GG_NORMALS: g.GG_NORMALS,
      Engine: g.Engine,
    });
    return mainThreadHandler;
  }

  function ensureWorker() {
    if (worker) return worker;
    if (!canUseBlobWorker()) {
      throw new Error('Web Worker / Blob API is unavailable in this environment');
    }
    const src = assembleInlineWorkerSource();
    const blob = new Blob([src], { type: 'text/javascript' });
    blobUrl = URL.createObjectURL(blob);
    worker = new Worker(blobUrl);
    worker.onmessage = (ev) => {
      const msg = ev && ev.data;
      if (!msg || typeof msg.id !== 'number') return;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (entry.timer) clearTimeout(entry.timer);
      if (msg.ok) entry.resolve(msg);
      else entry.reject(new Error(msg.error || 'Modern Worker request failed'));
    };
    worker.onerror = (err) => {
      const message = (err && err.message) || 'Modern Worker crashed';
      lastError = message;
      for (const [id, entry] of pending.entries()) {
        pending.delete(id);
        if (entry.timer) clearTimeout(entry.timer);
        entry.reject(new Error(message));
      }
      terminate();
    };
    return worker;
  }

  function requestWithId(payload, opts = {}) {
    const id = nextReqId++;
    const timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 8000;
    const envelope = { ...payload, id };
    if (canUseBlobWorker()) {
      try {
        const w = ensureWorker();
        const promise = new Promise((resolve, reject) => {
          const timer = timeoutMs > 0
            ? setTimeout(() => {
                if (!pending.has(id)) return;
                pending.delete(id);
                reject(new Error(`Modern Worker request "${payload.type}" timed out after ${timeoutMs}ms`));
              }, timeoutMs)
            : null;
          pending.set(id, { resolve, reject, timer });
          w.postMessage(envelope);
        });
        return { id, promise };
      } catch (workerErr) {
        lastError = (workerErr && workerErr.message) || String(workerErr);
      }
    }
    // Fallback strictly to main-thread Modern Planner (never Classic JS)
    const promise = Promise.resolve().then(() => {
      const h = ensureMainThreadHandler();
      const res = h.handleRequest(envelope);
      if (res && res.ok) return res;
      throw new Error((res && res.error) || 'Main-thread Modern Planner request failed');
    });
    return { id, promise };
  }

  function request(payload, opts = {}) {
    return requestWithId(payload, opts).promise;
  }

  function cancel(targetId) {
    if (pending.has(targetId)) {
      const entry = pending.get(targetId);
      pending.delete(targetId);
      if (entry && entry.timer) clearTimeout(entry.timer);
      if (entry) entry.resolve({ id: targetId, ok: true, type: 'cancel', payload: { cancelled: true }, elapsedMs: 0 });
    }
    if (!worker) return;
    worker.postMessage({ id: nextReqId++, type: 'cancel', targetId });
  }

  function terminate() {
    if (worker) {
      try { worker.terminate(); } catch {}
      worker = null;
    }
    if (blobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(blobUrl); } catch {}
      blobUrl = null;
    }
    for (const [id, entry] of pending.entries()) {
      pending.delete(id);
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(new Error('Modern Worker terminated'));
    }
  }

  function status() {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    return Object.freeze({
      hasBundle: typeof g.__EXCEED_MODERN_AI_BUNDLE__ === 'string' && g.__EXCEED_MODERN_AI_BUNDLE__.length > 0,
      workerSupported: canUseBlobWorker(),
      workerActive: !!worker,
      pendingCount: pending.size,
      lastError,
    });
  }

  return {
    assembleInlineWorkerSource,
    status,
    request,
    requestWithId,
    ping(opts) { return request({ type: 'ping' }, opts); },
    sampleBelief(infoSet, seed = 1, count = 1, opts) {
      return request({ type: 'sample_belief', infoSet, seed, count }, opts);
    },
    enumerateLegalActions(infoSet, seed = 1, opts) {
      return request({ type: 'enumerate_legal_actions', infoSet, seed }, opts);
    },
    simulateNeutralStep(infoSet, action, opts = {}) {
      return request({
        type: 'simulate_neutral_step',
        infoSet,
        action,
        seed: opts.seed != null ? opts.seed : 1,
        determinization: opts.determinization,
      }, opts);
    },
    inspectForwardModel(infoSet, opts = {}) {
      return request({
        type: 'inspect_forward_model',
        infoSet,
        seed: opts.seed != null ? opts.seed : 1,
        determinization: opts.determinization,
      }, opts);
    },
    solveStrike(infoSet, options = {}, reqOpts = {}) {
      return request({
        type: 'solve_strike',
        infoSet,
        options,
      }, reqOpts);
    },
    planNeutral(infoSet, options = {}, reqOpts = {}) {
      return request({
        type: 'plan_neutral',
        infoSet,
        options,
      }, reqOpts);
    },
    advise(mode, infoSet, options = {}, reqOpts = {}) {
      return requestWithId({
        type: 'advise',
        infoSet,
        options: { ...options, mode },
      }, reqOpts);
    },
    chooseMulligan(infoSet, reqOpts = {}) {
      return request({ type: 'choose_mulligan', infoSet }, reqOpts);
    },
    chooseOverdrive(infoSet, options, reqOpts = {}) {
      return request({ type: 'choose_overdrive', infoSet, options }, reqOpts);
    },
    resolveStrikeYield(infoSet, yieldRequest, reqOpts = {}) {
      return request({ type: 'resolve_strike_yield', infoSet, request: yieldRequest }, reqOpts);
    },
    chooseDiscardToMaxHand(infoSet, reqOpts = {}) {
      return request({ type: 'choose_discard_to_max_hand', infoSet }, reqOpts);
    },
    resolveSync(payload) {
      return ensureMainThreadHandler().handleRequest({ ...payload, id: nextReqId++ });
    },
    cancel,
    terminate,
  };
})();
