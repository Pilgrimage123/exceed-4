/**
 * Exceed Fighting System — Layer 3: Async Champion Trainer / Coach Engine (Milestone 3)
 *
 * Powers Beginner Coach, Study Mode, "Execute Advice", and Post-Strike Review strictly
 * at Champion strength (tau = 0, deterministic position-derived seed) using ONLY
 * `humanInfoSet` (ADR-0004: zero opponent hidden-hand leakage).
 */

import {
  StrikeTranspositionCache,
  resolveStrikeYield,
  solveStrike,
} from '../layer2/index.ts';
import type {
  EquilibriumResult,
  Layer2EngineInstance,
  StrikeAction,
  StrikeYieldRequest,
} from '../layer2/types.ts';
import type { EngineGlobals, InformationSetSnapshot } from '../worker/protocol.ts';
import { planNeutralTurn } from './ismcts.ts';
import { chooseModernMulliganKeys } from './policy.ts';
import type {
  TrainerAdviceOptions,
  TrainerAdviceResult,
  TrainerAlternative,
} from './types.ts';

function buildStrikeActionSpec(action: StrikeAction, cardNames: ReadonlyMap<string, string>): Record<string, unknown> {
  return {
    kind: action.kind,
    cardKey: action.cardKey || null,
    cardFallback: action.cardKey ? (cardNames.get(action.cardKey) || action.cardKey) : undefined,
    fromChargedCard: !!action.fromChargedCard,
    spendCrit: !!action.spendCrit,
    faceUp: !!action.faceUp,
    spendSetTimeOption: !!action.spendSetTimeOption,
    ...(action.fuhaSpent ? { fuhaSpent: action.fuhaSpent } : {}),
    ...(action.kunaiMode && action.kunaiMode !== 'none' ? { kunaiMode: action.kunaiMode } : {}),
  };
}

function deterministicPositionSeed(infoSet: InformationSetSnapshot, mode: string): number {
  const sig = [
    mode,
    infoSet.turnNumber,
    infoSet.actor.characterKey,
    infoSet.opponent.characterKey,
    infoSet.actor.pos,
    infoSet.opponent.pos,
    infoSet.actor.life,
    infoSet.opponent.life,
    (infoSet.actor.handKeys || []).slice().sort().join(','),
    infoSet.actor.gaugeKeys.length,
    infoSet.opponent.gaugeKeys.length,
    infoSet.actor.chargedCardKey || '',
    infoSet.opponent.hasChargedCard ? 1 : 0,
    (infoSet.actor.fuhaKeys || []).length,
    (infoSet.opponent.fuhaKeys || []).length,
    infoSet.actor.boostKeys.slice().sort().join(','),
    infoSet.opponent.boostKeys.slice().sort().join(','),
  ].join('|');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < sig.length; i++) {
    h ^= sig.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function formatStrikeActionLabel(
  action: StrikeAction,
  cardNames: ReadonlyMap<string, string>,
): string {
  const base =
    action.kind === 'wild_swing' || !action.cardKey
      ? 'Wild Swing'
      : action.kind === 'ex'
        ? `EX ${cardNames.get(action.cardKey) || action.cardKey}`
        : cardNames.get(action.cardKey) || action.cardKey;
  const tags: string[] = [];
  if (action.fromChargedCard) tags.push('Charged');
  if (action.spendCrit) tags.push('Critical');
  if (action.faceUp) tags.push('Face-Up');
  if (action.spendSetTimeOption) tags.push('Set-Time Option');
  if (action.fuhaSpent && action.fuhaSpent > 0) tags.push(`Fuha ×${action.fuhaSpent}`);
  if (action.kunaiMode && action.kunaiMode !== 'none') {
    tags.push(action.kunaiMode === 'both' ? 'Kunai +1/+1' : action.kunaiMode === 'pow' ? 'Kunai +1 POW' : 'Kunai +1 SPD');
  }
  return tags.length > 0 ? `${base} (${tags.join(', ')})` : base;
}

function buildCardNameMap(infoSet: InformationSetSnapshot, globals: EngineGlobals): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of globals.NORMALS || []) {
    if (n && n.key) map.set(n.key, n.name || n.key);
  }
  for (const n of globals.GG_NORMALS || []) {
    if (n && n.key) map.set(n.key, n.name || n.key);
  }
  const actorChar = globals.CHARACTERS[infoSet.actor.characterKey] as Record<string, any> | undefined;
  if (actorChar) {
    for (const c of [...(actorChar.normals || []), ...(actorChar.specials || [])]) {
      if (c && c.key) map.set(c.key, c.name || c.key);
    }
    if (actorChar.astral && actorChar.astral.key) {
      map.set(actorChar.astral.key, actorChar.astral.name || actorChar.astral.key);
    }
  }
  return map;
}

function gradeEvDelta(evDelta: number): 'Optimal' | 'Good' | 'Inaccuracy' | 'Blunder' {
  if (evDelta >= -0.35) return 'Optimal';
  if (evDelta >= -1.25) return 'Good';
  if (evDelta >= -2.75) return 'Inaccuracy';
  return 'Blunder';
}

/**
 * Computes Champion-strength deterministic coaching advice strictly from `humanInfoSet`.
 */
export function advisePosition(
  infoSet: InformationSetSnapshot,
  globals: EngineGlobals,
  opts: TrainerAdviceOptions,
): TrainerAdviceResult {
  const mode = opts.mode;
  const seed = opts.seed != null ? opts.seed >>> 0 : deterministicPositionSeed(infoSet, mode);
  const cache = opts.cache || new StrikeTranspositionCache();
  const cardNames = buildCardNameMap(infoSet, globals);
  const dist = Math.abs(infoSet.actor.pos - infoSet.opponent.pos);

  // 1. Opening Mulligan Advice
  if (mode === 'mulligan_select') {
    const eng = globals.Engine.fromInformationSet(infoSet, null, { seed }) as unknown as Layer2EngineInstance;
    const actorId = infoSet.actor.id === 'p2' ? 'p2' : 'p1';
    const actor = eng.P(actorId);
    const charDef = globals.CHARACTERS[infoSet.actor.characterKey] as Record<string, any> | undefined;
    const oppCharDef = globals.CHARACTERS[infoSet.opponent.characterKey] as Record<string, any> | undefined;
    const setAsideUids = chooseModernMulliganKeys(actor.hand, charDef, oppCharDef);
    const setAsideSet = new Set(setAsideUids);
    const setAsideKeys = actor.hand.filter((c) => setAsideSet.has(c.uid)).map((c) => c.key);
    const setAsideNames = setAsideKeys.map((k) => cardNames.get(k) || k);
    const headline =
      setAsideNames.length === 0
        ? 'Keep your entire opening hand'
        : `Mulligan ${setAsideNames.length}: ${setAsideNames.join(', ')}`;
    return {
      mode,
      source: 'modern_worker',
      tier: 'champion',
      contextLabel: 'Opening Mulligan (Champion)',
      contextSpec: { key: 'coach.ctx.mulligan' },
      headline,
      headlineSpec:
        setAsideNames.length === 0
          ? { key: 'coach.mulligan.keep_all' }
          : { key: 'coach.mulligan.swap_n', params: { count: setAsideKeys.length, cardKeys: setAsideKeys } },
      exactPlay: setAsideNames.length === 0 ? 'Confirm Mulligan (0 cards)' : `Set aside ${setAsideNames.join(', ')}`,
      exactPlaySpec:
        setAsideNames.length === 0
          ? { key: 'coach.mulligan.confirm_zero' }
          : { key: 'coach.mulligan.set_aside', params: { cardKeys: setAsideKeys } },
      why:
        setAsideNames.length === 0
          ? 'Your opening hand balances Turn-1 Range 4 coverage, playable attacks, and strong EX pair potential.'
          : 'Returning slow/unaffordable bricks improves Turn-1 Range 3–4 reachability and early EX pair odds.',
      whySpec: { key: setAsideNames.length === 0 ? 'coach.mulligan.why_keep' : 'coach.mulligan.why_swap' },
      reasons: [
        'Turn 1 begins at Range 4; keeping flexible range bands and zero-cost tools controls early neutral.',
        'High-Gauge Ultras and passive low-economy cards are better cycled back into the deck.',
      ],
      reasonSpecs: [{ key: 'coach.mulligan.reason_1' }, { key: 'coach.mulligan.reason_2' }],
      breakpoints: [],
      breakpointSpecs: [],
      alternatives: [],
      winEstimate: 0.5,
      cancelled: false,
      exec: { kind: 'mulligan', cardKeys: setAsideKeys },
      neutralPlan: null,
      strikeEquilibrium: null,
      postStrikeReview: null,
    };
  }

  // 2. Mid-Strike Interactive Prompt Advice (delegated to shared deterministic resolveStrikeYield)
  if (mode === 'mid_strike_choice' && opts.midStrikeRequest) {
    const eng = globals.Engine.fromInformationSet(infoSet, null, { seed }) as unknown as Layer2EngineInstance;
    const actorId = infoSet.actor.id === 'p2' ? 'p2' : 'p1';
    const req = {
      ...opts.midStrikeRequest,
      playerId: actorId,
    } as unknown as StrikeYieldRequest;
    const decision = resolveStrikeYield(eng, req, globals.CHARACTERS);
    const summary = JSON.stringify(decision);
    return {
      mode,
      source: 'modern_worker',
      tier: 'champion',
      contextLabel: 'Mid-Strike Prompt (Champion)',
      contextSpec: { key: 'coach.ctx.mid_strike' },
      headline: `Recommended choice: ${summary}`,
      headlineSpec: { key: 'coach.mid_strike.headline', params: { summary } },
      exactPlay: summary,
      why: 'Evaluated deterministically with the shared post-Strike potential model to protect life and card equity.',
      whySpec: { key: 'coach.mid_strike.why' },
      reasons: ['Matches the exact zero-randomness decision used inside Champion Strike search.'],
      reasonSpecs: [{ key: 'coach.mid_strike.reason_1' }],
      breakpoints: [],
      breakpointSpecs: [],
      alternatives: [],
      winEstimate: 0.5,
      cancelled: false,
      exec: { kind: 'mid_strike', decision },
      neutralPlan: null,
      strikeEquilibrium: null,
      postStrikeReview: null,
    };
  }

  // 3. Strike / Defend / Post-Strike Review (Layer 2 Harsanyi Equilibrium at Champion)
  if (mode === 'strike_select' || mode === 'defend_select' || mode === 'post_strike_review') {
    const isInitiator = opts.isInitiator != null ? opts.isInitiator : mode !== 'defend_select';
    const eq: EquilibriumResult = solveStrike(infoSet, globals, {
      mode: 'harsanyi',
      actorInitiates: isInitiator,
      sampleCount: 48,
      maxIterations: 160,
      exploitLambda: 0, // Pure GTO Champion reference for Trainer
      activeReadingKey: opts.activeReadingKey || null,
      pendingFreeCritical: !!opts.pendingFreeCritical,
      oppKnownFaceUpKey: opts.oppKnownStrikeKey || null,
      oppKnownFaceUpEx: !!opts.oppKnownStrikeIsEx,
      seed,
      cache,
    });

    // Pick deterministic primary equilibrium recommendation by Nash mix support
    // (avoiding 0%-probability dominated rows beating Nash actions on residual CFR noise)
    const ranked = [...eq.entries].sort((a, b) => {
      const aSupp = a.probability >= 0.02 ? 1 : 0;
      const bSupp = b.probability >= 0.02 ? 1 : 0;
      if (bSupp !== aSupp) return bSupp - aSupp;
      if (Math.abs(b.probability - a.probability) > 0.05) {
        return b.probability - a.probability;
      }
      if (Math.abs(b.expectedValue - a.expectedValue) > 1e-6) {
        return b.expectedValue - a.expectedValue;
      }
      return b.probability - a.probability;
    });
    const best = ranked[0] || {
      action: eq.chosenAction,
      probability: 1,
      expectedValue: eq.gameValue,
    };
    const bestLabel = formatStrikeActionLabel(best.action, cardNames);
    const winEst = 0.5 + 0.5 * Math.max(-1, Math.min(1, eq.normalizedValue));

    const alternatives: TrainerAlternative[] = ranked.slice(0, 4).map((e) => ({
      label: formatStrikeActionLabel(e.action, cardNames),
      ev: Number(e.expectedValue.toFixed(2)),
      winEstimate: Number((0.5 + 0.5 * Math.tanh(e.expectedValue / 15.0)).toFixed(3)),
      share: Number(e.probability.toFixed(3)),
      payload: e.action,
      actionSpec: buildStrikeActionSpec(e.action, cardNames),
    }));
    const bestSpec = buildStrikeActionSpec(best.action, cardNames);

    let postStrikeReview: TrainerAdviceResult['postStrikeReview'] = null;
    let headline = `Play ${bestLabel}`;
    let headlineSpec: { key: string; params?: Record<string, unknown> } = {
      key: 'coach.strike.play',
      params: { actionSpec: bestSpec },
    };
    let why = `Top equilibrium Strike at Range ${dist} (EV ${best.expectedValue >= 0 ? '+' : ''}${best.expectedValue.toFixed(2)}, Nash mix ${(best.probability * 100).toFixed(0)}%).`;
    let whySpec: { key: string; params?: Record<string, unknown> } = {
      key: 'coach.strike.why_top',
      params: {
        dist,
        ev: `${best.expectedValue >= 0 ? '+' : ''}${best.expectedValue.toFixed(2)}`,
        mix: (best.probability * 100).toFixed(0),
      },
    };

    if (mode === 'post_strike_review' && opts.humanPlayedActionId) {
      const played =
        eq.entries.find((e) => e.action.id === opts.humanPlayedActionId) ||
        eq.entries.find((e) => e.action.cardKey === opts.humanPlayedActionId);
      const playedEv = played ? played.expectedValue : best.expectedValue;
      const evDelta = playedEv - best.expectedValue;
      const grade = gradeEvDelta(evDelta);
      const gradeKey = grade.toLowerCase();
      const playedSpec = played ? buildStrikeActionSpec(played.action, cardNames) : undefined;
      postStrikeReview = {
        playedActionId: played ? played.action.id : opts.humanPlayedActionId,
        playedEv: Number(playedEv.toFixed(2)),
        bestActionId: best.action.id,
        bestEv: Number(best.expectedValue.toFixed(2)),
        evDelta: Number(evDelta.toFixed(2)),
        grade,
        gradeKey,
        ...(playedSpec ? { playedSpec } : {}),
        optimalSpec: bestSpec,
      };
      headline = `${grade}: ${played ? formatStrikeActionLabel(played.action, cardNames) : opts.humanPlayedActionId}`;
      headlineSpec = {
        key: 'coach.review.headline',
        params: {
          gradeKey,
          actionSpec: playedSpec,
          fallbackAction: opts.humanPlayedActionId,
        },
      };
      why =
        grade === 'Optimal'
          ? `Your choice matched the Champion equilibrium line (EV delta ${evDelta.toFixed(2)}).`
          : `Best alternative was ${bestLabel} (${evDelta >= 0 ? '+' : ''}${evDelta.toFixed(2)} EV compared to optimal).`;
      whySpec =
        grade === 'Optimal'
          ? { key: 'coach.review.why_optimal', params: { delta: evDelta.toFixed(2) } }
          : {
              key: 'coach.review.why_alt',
              params: {
                actionSpec: bestSpec,
                delta: `${evDelta >= 0 ? '+' : ''}${evDelta.toFixed(2)}`,
              },
            };
    }

    const reasons: string[] = [
      `Equilibrium value: ${eq.gameValue >= 0 ? '+' : ''}${eq.gameValue.toFixed(2)} HP-eq (${(winEst * 100).toFixed(0)}% win rate estimate).`,
      `Computed over exact Layer 1 opponent hand/deck probabilities at Range ${dist} with ${eq.prunedRowCount} strictly dominated lines pruned.`,
    ];
    const reasonSpecs: { key: string; params?: Record<string, unknown> }[] = [
      {
        key: 'coach.strike.reason_ev',
        params: {
          ev: `${eq.gameValue >= 0 ? '+' : ''}${eq.gameValue.toFixed(2)}`,
          winPct: (winEst * 100).toFixed(0),
        },
      },
      {
        key: 'coach.strike.reason_layer1',
        params: { dist, pruned: eq.prunedRowCount },
      },
    ];
    if (best.action.spendCrit) {
      reasons.push('Spending 1 Gauge for Critical pays off against the opponent’s live defensive distribution.');
      reasonSpecs.push({ key: 'coach.strike.reason_crit' });
    }
    if (best.action.kind === 'ex') {
      reasons.push('Committing the EX pair wins key Speed/Guard breakpoints in this exchange.');
      reasonSpecs.push({ key: 'coach.strike.reason_ex' });
    }
    const supportCount = ranked.filter((e) => e.probability >= 0.05).length;

    return {
      mode,
      source: 'modern_worker',
      tier: 'champion',
      contextLabel:
        mode === 'post_strike_review'
          ? 'Post-Strike Review (Champion)'
          : isInitiator
            ? 'Initiate Strike (Champion)'
            : 'Defend Strike (Champion)',
      contextSpec: {
        key:
          mode === 'post_strike_review'
            ? 'coach.ctx.review'
            : isInitiator
              ? 'coach.ctx.initiate'
              : 'coach.ctx.defend',
      },
      headline,
      headlineSpec,
      exactPlay: bestLabel,
      actionSpec: bestSpec,
      why,
      whySpec,
      reasons,
      reasonSpecs,
      breakpoints: [
        `Range ${dist} · ${isInitiator ? 'Active Player (wins Speed ties)' : 'Defender (loses Speed ties)'}`,
        `Mixed Strategy Support: ${supportCount} line(s)`,
      ],
      breakpointSpecs: [
        { key: isInitiator ? 'coach.bp.range_active' : 'coach.bp.range_defender', params: { dist } },
        { key: 'coach.bp.mixed_support', params: { count: supportCount } },
      ],
      alternatives,
      winEstimate: Number(winEst.toFixed(3)),
      cancelled: false,
      exec:
        mode === 'post_strike_review'
          ? null
          : {
              kind: 'strike',
              strikeKind: best.action.kind,
              cardKey: best.action.cardKey,
              fromChargedCard: !!best.action.fromChargedCard,
              ...(best.action.fuhaSpent != null ? { fuhaSpent: best.action.fuhaSpent } : {}),
              ...(best.action.kunaiMode && best.action.kunaiMode !== 'none' ? { kunaiMode: best.action.kunaiMode } : {}),
              spendCrit: best.action.spendCrit,
              faceUp: best.action.faceUp,
              spendSetTimeOption: best.action.spendSetTimeOption,
            },
      neutralPlan: null,
      strikeEquilibrium: eq,
      postStrikeReview,
    };
  }

  // 4. Neutral Turn Advice (Layer 3 SO-ISMCTS at Champion, tau = 0)
  const plan = planNeutralTurn(infoSet, globals, {
    tier: 'champion',
    rollouts: opts.rollouts ?? 250,
    softmaxTau: 0,
    seed,
    cache,
    isCancelled: opts.isCancelled,
  });

  const best = plan.rootActions[0];
  const alternatives: TrainerAlternative[] = plan.rootActions.slice(0, 4).map((r) => ({
    label: r.label,
    ev: Number(r.qValue.toFixed(3)),
    winEstimate: Number(r.winEstimate.toFixed(3)),
    share: Number(r.visitShare.toFixed(3)),
    payload: r.payload,
  }));

  const reasons: string[] = [
    `Selected across ${plan.rolloutsCompleted} belief-consistent rollouts (${best ? Math.round(best.visitShare * 100) : 100}% search share, ${(plan.winEstimate * 100).toFixed(0)}% win estimate).`,
  ];
  const reasonSpecs: { key: string; params?: Record<string, unknown> }[] = [
    {
      key: 'coach.neutral.reason_rollouts',
      params: {
        rollouts: plan.rolloutsCompleted,
        share: best ? Math.round(best.visitShare * 100) : 100,
        winPct: (plan.winEstimate * 100).toFixed(0),
      },
    },
  ];
  if (plan.chosenAction.forceCardKeys && plan.chosenAction.forceCardKeys.length > 0) {
    const payNames = plan.chosenAction.forceCardKeys
      .map((e) => {
        const key = typeof e === 'string' ? e : e.key;
        const zone = typeof e === 'string' ? 'hand' : e.zone || 'hand';
        return `${cardNames.get(key) || key} [${zone === 'gauge' ? 'Gauge' : 'Hand'}]`;
      })
      .join(', ');
    reasons.push(`Lowest-cost Force payment: ${payNames}.`);
    reasonSpecs.push({
      key: 'coach.neutral.reason_force',
      params: {
        cardKeys: plan.chosenAction.forceCardKeys.map((e) => (typeof e === 'string' ? e : e.key)),
      },
    });
  }
  if (infoSet.actor.reshuffleUsed && infoSet.actor.deckCount <= 4) {
    reasons.push(`Cycle-1 deck conservation active (${infoSet.actor.deckCount} cards left in deck).`);
    reasonSpecs.push({
      key: 'coach.neutral.reason_deck_save',
      params: { count: infoSet.actor.deckCount },
    });
  }

  return {
    mode: 'awaiting_action',
    source: 'modern_worker',
    tier: 'champion',
    contextLabel: 'Neutral Turn (Champion IS-MCTS)',
    contextSpec: { key: 'coach.ctx.neutral' },
    headline: plan.chosenMacro.label,
    exactPlay: plan.chosenMacro.label,
    why: `Top neutral plan at Range ${dist} balancing initiative, Force economy, EX pairs, and Layer 2 Strike value.`,
    whySpec: { key: 'coach.neutral.why', params: { dist } },
    reasons,
    reasonSpecs,
    breakpoints: [
      `Range ${dist} · Hand ${infoSet.actor.handCount} · Gauge ${infoSet.actor.gaugeKeys.length} · Deck ${infoSet.actor.deckCount}`,
    ],
    breakpointSpecs: [
      {
        key: 'coach.bp.neutral_state',
        params: {
          dist,
          hand: infoSet.actor.handCount,
          gauge: infoSet.actor.gaugeKeys.length,
          deck: infoSet.actor.deckCount,
        },
      },
    ],
    alternatives,
    winEstimate: Number(plan.winEstimate.toFixed(3)),
    cancelled: plan.cancelled,
    exec: {
      kind: 'neutral',
      action: plan.chosenAction,
    },
    neutralPlan: plan,
    strikeEquilibrium: null,
    postStrikeReview: null,
  };
}
