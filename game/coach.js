// Async Cancellable Trainer & Coach Controller (Milestone 3, ADR-0014).
// Routes Beginner Coach, Study Mode, "Execute Advice", and Post-Strike Review
// through cancellable `ModernWorkerBridge.advise(mode, humanInfoSet)` at Champion
// (tau = 0), immediately preempting stale requests when the human acts or when
// an Enemy CPU turn begins. Strictly consumes `engine.getInformationSet(human.id)`.
const ModernTrainer = (() => {
  let activeRequestId = null;
  let activeDecisionSig = null;
  let completedCount = 0;
  let preemptedCount = 0;
  let lastAdvice = null;
  let lastStrikeSnapshot = null;

  function isAvailable() {
    if (typeof ModernWorkerBridge === 'undefined' || !ModernWorkerBridge.status) return false;
    const st = ModernWorkerBridge.status();
    return !!(st.hasBundle && st.workerSupported);
  }

  function preempt(reason = 'state_change') {
    if (activeRequestId != null) {
      preemptedCount++;
      try {
        if (typeof ModernWorkerBridge !== 'undefined' && ModernWorkerBridge.cancel) {
          ModernWorkerBridge.cancel(activeRequestId);
        }
      } catch {}
      activeRequestId = null;
      activeDecisionSig = null;
    }
    return reason;
  }

  function mapExecToUiExec(advice, player, opp, uiController) {
    if (!advice || !advice.exec) return null;
    const ex = advice.exec;
    if (ex.kind === 'neutral' && ex.action && uiController && typeof uiController._buildNativeActionExec === 'function') {
      const a = ex.action;
      const mapped = { ...a };
      if (a.type === 'boost' && a.cardKey && player && Array.isArray(player.hand)) {
        if (!mapped.uid || !player.hand.some((c) => c.uid === mapped.uid)) {
          const card = player.hand.find((c) => c.key === a.cardKey);
          if (card) mapped.uid = card.uid;
        }
      }
      if (a.type === 'changecards' && Array.isArray(a.forceCardKeys) && player) {
        const used = new Set();
        const uids = [];
        for (const e of a.forceCardKeys) {
          const key = typeof e === 'string' ? e : e.key;
          const zone = typeof e === 'string' ? 'hand' : (e.zone || 'hand');
          const arr = zone === 'gauge' ? player.gauge : player.hand;
          const match = arr && arr.find((c) => c.key === key && !used.has(c.uid));
          if (match) {
            used.add(match.uid);
            uids.push(match.uid);
          }
        }
        mapped.uids = uids;
        mapped.n = a.count || uids.length || 1;
      }
      return uiController._buildNativeActionExec(mapped, player, opp);
    }
    if (ex.kind === 'strike' && player && Array.isArray(player.hand)) {
      let selection = { type: 'wildswing' };
      if (ex.fromChargedCard && player.chargedCard) {
        if (ex.strikeKind === 'ex') {
          const match = player.hand.find((c) => c.key === player.chargedCard.key);
          if (match) {
            selection = { type: 'ex_charged', secondUid: match.uid, faceUp: !!ex.faceUp };
          } else {
            selection = { type: 'charged', faceUp: !!ex.faceUp };
          }
        } else {
          selection = { type: 'charged', faceUp: !!ex.faceUp };
        }
      } else if (ex.strikeKind === 'ex' && ex.cardKey) {
        const copies = player.hand.filter((c) => c.key === ex.cardKey);
        if (copies.length >= 2) {
          selection = { type: 'ex', uid1: copies[0].uid, uid2: copies[1].uid, uids: [copies[0].uid, copies[1].uid], faceUp: !!ex.faceUp };
        }
      } else if (ex.strikeKind === 'single' && ex.cardKey) {
        const card = player.hand.find((c) => c.key === ex.cardKey);
        if (card) {
          selection = { type: 'hand', uid: card.uid, faceUp: !!ex.faceUp };
        }
      }
      if (ex.fuhaSpent != null) {
        selection.fuhaSpent = ex.fuhaSpent;
      }
      const isDef = advice.mode === 'defend_select';
      return { kind: isDef ? 'defend' : 'strike', selection };
    }
    return null;
  }

  function recordPreStrikeSnapshot(infoSet, isInitiator) {
    lastStrikeSnapshot = infoSet ? { infoSet, isInitiator: !!isInitiator } : null;
  }

  function requestAsyncAdvice(uiController, mode, decisionSig, opts = {}) {
    if (!isAvailable() || !uiController || !uiController.engine) return null;
    preempt('new_request');

    const human = typeof uiController.human === 'function' ? uiController.human() : null;
    const opp = typeof uiController.ai === 'function' ? uiController.ai() : null;
    if (!human || !opp) return null;

    const infoSet = uiController.engine.getInformationSet(human.id);
    if (mode === 'strike_select' || mode === 'defend_select') {
      recordPreStrikeSnapshot(infoSet, mode === 'strike_select');
    }

    const reqOptions = {
      isInitiator: mode !== 'defend_select',
      activeReadingKey: opts.activeReadingKey || null,
      pendingFreeCritical: !!opts.pendingFreeCritical,
      oppKnownStrikeKey: opts.oppKnownStrikeKey || null,
      oppKnownStrikeIsEx: !!opts.oppKnownStrikeIsEx,
      rollouts: opts.rollouts != null ? opts.rollouts : 120,
    };

    const handle = ModernWorkerBridge.advise(mode, infoSet, reqOptions, { timeoutMs: 8000 });
    const reqId = handle.id;
    activeRequestId = reqId;
    activeDecisionSig = decisionSig;

    handle.promise.then((res) => {
      if (activeRequestId !== reqId) return;
      activeRequestId = null;
      activeDecisionSig = null;
      if (!res || !res.ok || !res.payload || res.payload.cancelled) return;
      if (typeof uiController.getCoachDecisionSig === 'function' && uiController.getCoachDecisionSig() !== decisionSig) {
        return;
      }

      const advice = res.payload;
      completedCount++;
      lastAdvice = advice;

      const mappedExec = mapExecToUiExec(advice, uiController.human(), uiController.ai(), uiController);
      const existingCoach = (uiController.trainerReport && uiController.trainerReport.coach) || {};
      const alts = Array.isArray(advice.alternatives)
        ? advice.alternatives.map((a) => ({
            label: a.label,
            score: a.ev,
            winPct: Math.round((a.winEstimate || 0.5) * 100),
            sharePct: a.share != null ? Math.round(a.share * 100) : null,
          }))
        : (existingCoach.alternatives || []);

      uiController.hintText = advice.why ? `${advice.headline} — ${advice.why}` : advice.headline;
      uiController.trainerReport = {
        ...(uiController.trainerReport || {}),
        kind: mode === 'awaiting_action' ? 'neutral' : mode,
        text: uiController.hintText,
        source: 'modern_worker',
        turn: uiController.engine.turn,
        mode: uiController.mode,
        decisionSig,
        coach: {
          ...existingCoach,
          mode: advice.mode || mode,
          contextLabel: advice.contextLabel || existingCoach.contextLabel || 'Champion Coach',
          headline: advice.headline,
          exactPlay: advice.exactPlay || advice.headline,
          why: advice.why || '',
          reasons: advice.reasons && advice.reasons.length ? [...advice.reasons] : (existingCoach.reasons || []),
          breakpoints: advice.breakpoints && advice.breakpoints.length ? [...advice.breakpoints] : (existingCoach.breakpoints || []),
          alternatives: alts.length ? alts : (existingCoach.alternatives || []),
          boardRead: existingCoach.boardRead || (typeof uiController.getCoachBoardRead === 'function' ? uiController.getCoachBoardRead() : null),
          exec: mappedExec || existingCoach.exec || null,
          winEstimate: advice.winEstimate,
          elapsedMs: res.elapsedMs,
        },
      };
      if (typeof render === 'function' && (!opts || !opts.noRender)) {
        render();
      }
    }).catch(() => {
      if (activeRequestId === reqId) {
        activeRequestId = null;
        activeDecisionSig = null;
      }
    });

    return reqId;
  }

  function requestPostStrikeReview(humanPlayedActionId, onReview) {
    if (!isAvailable() || !lastStrikeSnapshot || !humanPlayedActionId) return null;
    preempt('post_strike_review');
    const snap = lastStrikeSnapshot;
    const handle = ModernWorkerBridge.advise('post_strike_review', snap.infoSet, {
      isInitiator: snap.isInitiator,
      humanPlayedActionId,
    }, { timeoutMs: 8000 });
    const reqId = handle.id;
    activeRequestId = reqId;
    handle.promise.then((res) => {
      if (activeRequestId !== reqId) return;
      activeRequestId = null;
      if (res && res.ok && res.payload && !res.payload.cancelled) {
        completedCount++;
        lastAdvice = res.payload;
        if (typeof onReview === 'function') onReview(res.payload);
      }
    }).catch(() => {
      if (activeRequestId === reqId) activeRequestId = null;
    });
    return reqId;
  }

  function status() {
    return Object.freeze({
      available: isAvailable(),
      inFlight: activeRequestId != null,
      activeRequestId,
      activeDecisionSig,
      completedCount,
      preemptedCount,
      hasLastAdvice: !!lastAdvice,
    });
  }

  return {
    isAvailable,
    preempt,
    requestAsyncAdvice,
    requestPostStrikeReview,
    recordPreStrikeSnapshot,
    status,
  };
})();
