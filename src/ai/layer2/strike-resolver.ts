/**
 * Exceed Fighting System — Layer 2: Factored Strike Matrix Builder & Resolver (Milestone 2)
 *
 * Bridges Layer 1 (`CompiledBeliefModel`) + Headless Rules Oracle (`Engine.fromInformationSet`
 * + `cloneForSearch`) + Shared Yield Policy (`resolveStrikeYield`) + Zero-Sum CFR+ Kernels
 * (`solveHarsanyiCfrPlus`, `solveWaterFillCfrPlus`) with a combat-complete per-turn
 * transposition cache and exact stochastic Wild Swing expectations.
 */

import {
  CompiledBeliefModel,
  buildCardPoolFromRawData,
  buildOpponentBeliefForTier,
  extractExtraOppBoostKeys,
  extractOwnPublicBoostKeys,
  queryCardProbabilities,
} from '../layer1/index.ts';
import { scorePersonaStrikeBias } from '../layer3/persona.ts';
import type { EngineGlobals, InformationSetSnapshot } from '../worker/protocol.ts';
import {
  type HarsanyiTypeSpec,
  pruneStrictlyDominatedRows,
  solveHarsanyiCfrPlus,
  solveWaterFillCfrPlus,
} from './cfr.ts';
import {
  type OppUnseenSummaryOrResolver,
  type UnseenOpponentSummary,
  canCardReachAtDist,
  cardIntrinsicQuality,
  evaluateNormalizedUtility,
  evaluatePostStrikeState,
} from './evaluator.ts';
import {
  canCardReachAtDistWithSetOption,
  getCardBeforeMoveAmount,
  getEffectiveCardGaugeCost,
  getSetTimeOptionCombatInfo,
} from '../calibration/features.ts';
import type {
  EquilibriumActionEntry,
  EquilibriumResult,
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  StrikeAction,
  StrikeSolveMode,
  StrikeSolveOptions,
  StrikeTranspositionCacheLike,
} from './types.ts';
import { resolveStrikeYield, selectCheapestForceUids } from './yield-policy.ts';

/** Bounded LRU transposition cache for per-turn Strike cells and equilibrium results. */
export class StrikeTranspositionCache implements StrikeTranspositionCacheLike {
  private readonly maxCells: number;
  private readonly maxEqs: number;
  private readonly cells = new Map<string, number>();
  private readonly eqs = new Map<string, Omit<EquilibriumResult, 'chosenAction' | 'chosenIndex' | 'cacheHit'>>();

  constructor(maxCells = 16_384, maxEqs = 4_096) {
    this.maxCells = maxCells;
    this.maxEqs = maxEqs;
  }

  get cellSize(): number {
    return this.cells.size;
  }

  get eqSize(): number {
    return this.eqs.size;
  }

  getCell(key: string): number | undefined {
    const v = this.cells.get(key);
    if (v !== undefined) {
      this.cells.delete(key);
      this.cells.set(key, v);
    }
    return v;
  }

  setCell(key: string, value: number): void {
    if (this.cells.has(key)) {
      this.cells.delete(key);
    } else if (this.cells.size >= this.maxCells) {
      const oldest = this.cells.keys().next().value;
      if (oldest !== undefined) this.cells.delete(oldest);
    }
    this.cells.set(key, value);
  }

  getEquilibrium(key: string) {
    const v = this.eqs.get(key);
    if (v !== undefined) {
      this.eqs.delete(key);
      this.eqs.set(key, v);
    }
    return v;
  }

  setEquilibrium(key: string, value: Omit<EquilibriumResult, 'chosenAction' | 'chosenIndex' | 'cacheHit'>): void {
    if (this.eqs.has(key)) {
      this.eqs.delete(key);
    } else if (this.eqs.size >= this.maxEqs) {
      const oldest = this.eqs.keys().next().value;
      if (oldest !== undefined) this.eqs.delete(oldest);
    }
    this.eqs.set(key, value);
  }

  clear(): void {
    this.cells.clear();
    this.eqs.clear();
  }
}

export function makeStrikeActionId(a: Omit<StrikeAction, 'id'>): string {
  const base = a.kind === 'wild_swing' ? 'ws' : `${a.kind}:${a.cardKey}`;
  const flags =
    (a.fromChargedCard ? '+ch' : '') +
    (a.spendCrit ? '+c' : '') +
    (a.faceUp ? '+f' : '') +
    (a.spendSetTimeOption ? (a.setTimeChoiceKey ? `+o_${a.setTimeChoiceKey}` : '+o') : '') +
    (a.fuhaSpent && a.fuhaSpent > 0 ? `+fu${a.fuhaSpent}` : '') +
    (a.kunaiMode && a.kunaiMode !== 'none' ? `+ku_${a.kunaiMode}` : '');
  return base + flags;
}

function makeAction(spec: Omit<StrikeAction, 'id'>): StrikeAction {
  return { ...spec, id: makeStrikeActionId(spec) };
}

function cardHasMechanicalCritical(
  card: Layer2CardInstance,
  charDef: Record<string, any> | undefined,
  dist: number,
  fromWildSwing: boolean,
): boolean {
  if (card.critical != null) return true;
  if (charDef && charDef.grantsMutualCriticalPow) return true;
  if (charDef && charDef.extraCriticalStatsIfOpponentAtRange1 && dist === 1) return true;
  if (fromWildSwing && charDef && charDef.wildSwingCriticalStatMods) return true;
  return false;
}

function canPlayerWildSwing(player: Layer2EnginePlayer): boolean {
  return player.deck.length > 0 || (!player.reshuffleUsed && player.discard.length > 0);
}

function bucketLife(life: number): number {
  if (life <= 12) return Math.max(0, life);
  return 12 + Math.floor((life - 12) / 2) * 2;
}

function boostModSignature(player: Layer2EnginePlayer): string {
  if (!player.boostsInPlay || player.boostsInPlay.length === 0) return '-';
  return player.boostsInPlay
    .map((b) => (b.turnsUntilExpire != null ? `${b.card.key}:${b.turnsUntilExpire}` : b.card.key))
    .sort()
    .join(',');
}

function actorHandSignature(player: Layer2EnginePlayer): string {
  if (!Array.isArray(player.hand) || player.hand.length === 0) return '-';
  return player.hand
    .map((c) => c.key)
    .sort()
    .join(',');
}

function poisonCloudsSignature(player: Layer2EnginePlayer): string {
  if (!Array.isArray(player.poisonClouds) || player.poisonClouds.length === 0) return '-';
  return [...player.poisonClouds].sort((a, b) => a - b).join(',');
}

function minesSignature(player: Layer2EnginePlayer): string {
  if (!Array.isArray(player.mines) || player.mines.length === 0) return '-';
  return [...player.mines].sort((a, b) => a - b).join(',');
}

function continuousInDiscardSignature(player: Layer2EnginePlayer): string {
  const keys: string[] = [];
  if (Array.isArray(player.discard)) {
    for (const c of player.discard) {
      if (c && c.boost && c.boost.continuous) keys.push(c.key);
    }
  }
  return keys.length > 0 ? keys.sort().join(',') : '-';
}

function buildCombatPrefix(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
): string {
  const me = engine.P(actorId);
  const opp = engine.P(engine.other(actorId));
  const meTs = (me.turnState || {}) as Record<string, any>;
  const oppTs = (opp.turnState || {}) as Record<string, any>;
  const meSs = (me.strikeState || {}) as Record<string, any>;
  const oppSs = (opp.strikeState || {}) as Record<string, any>;
  return [
    initiatorId === actorId ? 'I' : 'D',
    me.characterKey,
    opp.characterKey,
    me.pos,
    opp.pos,
    me.eddiePos ?? -1,
    opp.eddiePos ?? -1,
    me.whirlwindPos ?? -1,
    opp.whirlwindPos ?? -1,
    me.exceeded ? 1 : 0,
    opp.exceeded ? 1 : 0,
    boostModSignature(me),
    boostModSignature(opp),
    Math.max(0, me.life),
    Math.max(0, opp.life),
    me.gauge.length,
    opp.gauge.length,
    me.hand.length,
    actorHandSignature(me),
    opp.hand.length,
    me.deck.length,
    opp.deck.length,
    me.reshuffleUsed ? 1 : 0,
    opp.reshuffleUsed ? 1 : 0,
    me.knownDeckTop.length > 0 ? me.knownDeckTop.join(',') : '-',
    opp.knownDeckTop.length > 0 ? opp.knownDeckTop.join(',') : '-',
    me.chargedCard ? me.chargedCard.key : '-',
    opp.chargedCard ? 1 : 0,
    me.fuhaCards ? me.fuhaCards.length : 0,
    opp.fuhaCards ? opp.fuhaCards.length : 0,
    me.kunai || 0,
    opp.kunai || 0,
    meTs.hadAdvantageThisTurn ? 1 : 0,
    oppTs.hadAdvantageThisTurn ? 1 : 0,
    meTs.canceledThisTurn ? 1 : 0,
    oppTs.canceledThisTurn ? 1 : 0,
    meTs.actionStrikeThisTurn ? 1 : 0,
    oppTs.actionStrikeThisTurn ? 1 : 0,
    meTs.firstCancelThisTurn === false ? 0 : 1,
    oppTs.firstCancelThisTurn === false ? 0 : 1,
    meTs.fangRetreatUsedThisTurn ? 1 : 0,
    oppTs.fangRetreatUsedThisTurn ? 1 : 0,
    meTs.scorpionPullDrawUsedThisTurn ? 1 : 0,
    oppTs.scorpionPullDrawUsedThisTurn ? 1 : 0,
    meTs.movedActionThisTurn ? 1 : 0,
    oppTs.movedActionThisTurn ? 1 : 0,
    meSs.focusActive ? 1 : 0,
    oppSs.focusActive ? 1 : 0,
    (me as Record<string, any>)._deusSummoned ? 1 : 0,
    (opp as Record<string, any>)._deusSummoned ? 1 : 0,
    continuousInDiscardSignature(me),
    continuousInDiscardSignature(opp),
    me.poisoned ? 1 : 0,
    opp.poisoned ? 1 : 0,
    poisonCloudsSignature(me),
    poisonCloudsSignature(opp),
    minesSignature(me),
    minesSignature(opp),
    Array.isArray(me.sealedCards) ? me.sealedCards.length : 0,
    Array.isArray(opp.sealedCards) ? opp.sealedCards.length : 0,
    Array.isArray(me.overdrive) ? me.overdrive.length : 0,
    Array.isArray(opp.overdrive) ? opp.overdrive.length : 0,
    me.fatalityState || 'none',
    opp.fatalityState || 'none',
  ].join('|');
}

/**
 * Enumerates factored legal Strike actions for the AI actor (Trap 2 guardrail):
 *   (single | ex | wild_swing) x binary pre-reveal commitments (spendCrit, faceUp, spendSetTimeOption)
 *   only when legal and mechanically non-no-op.
 */
export function enumerateActorStrikeActions(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
  globals: EngineGlobals,
  opts: {
    activeReadingKey?: string | null;
    pendingFreeCritical?: boolean;
  } = {},
): StrikeAction[] {
  const player = engine.P(actorId);
  const opp = engine.P(engine.other(actorId));
  const distNow = Math.abs(player.pos - opp.pos);
  const isInitiator = actorId === initiatorId;
  const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;

  // Forced Wild Swing (e.g., opponent initiated with GG Focus boost) — unless actor has a Charged Card
  if (!player.chargedCard && !isInitiator && engine.mustWildSwing(opp, player)) {
    return [
      makeAction({
        kind: 'wild_swing',
        cardKey: null,
        gaugeCost: 0,
        cardsCommitted: 0,
        spendCrit: false,
        faceUp: false,
        spendSetTimeOption: false,
        ...(charDef?.hasFuha ? { fuhaSpent: 0 } : {}),
      }),
    ];
  }

  const gaugeCount = engine.gaugeCount(player);
  const canPayCrit = engine.canPayCritical(player);
  const canFaceUpFn = charDef && typeof charDef.canGoFaceUp === 'function' ? charDef.canGoFaceUp : null;

  // Group hand cards by key
  const byKey = new Map<string, Layer2CardInstance[]>();
  for (const c of player.hand) {
    const arr = byKey.get(c.key);
    if (arr) arr.push(c);
    else byKey.set(c.key, [c]);
  }

  // Focus Reading constraint when defender holds the named key
  const readingKey = !isInitiator && opts.activeReadingKey ? opts.activeReadingKey : null;
  const forcedReadingCopies = readingKey ? byKey.get(readingKey) : undefined;
  const restrictToReading = !!(forcedReadingCopies && forcedReadingCopies.length > 0);

  const actions: StrikeAction[] = [];

  const emitVariants = (
    kind: 'single' | 'ex',
    card: Layer2CardInstance,
    cardsCommitted: 0 | 1 | 2,
    fromChargedCard = false,
    secondCard?: Layer2CardInstance,
  ) => {
    const costCard =
      kind === 'ex' && typeof (engine as Record<string, any>).buildExCard === 'function'
        ? ((engine as Record<string, any>).buildExCard(card, secondCard || card) as Layer2CardInstance)
        : (kind === 'ex' ? ({ ...card, isEX: true, _baseCard: card } as Layer2CardInstance) : card);
    const hasCustomEngineCost =
      kind === 'ex' && typeof (engine as Record<string, any>).buildExCard === 'function' && typeof engine.effectiveUltraGaugeCost === 'function';
    const exExtra =
      !hasCustomEngineCost && kind === 'ex' && !(charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player))
        ? (Number(card.exExtraGaugeCost) || 0)
        : 0;
    const baseGauge = getEffectiveCardGaugeCost(engine, player, costCard) + exExtra;
    if (!fromChargedCard && baseGauge > gaugeCount) return;
    if (!fromChargedCard && !engine.isValidStrikeCard(player, card, { isInitiator })) return;

    const strikeForceCost =
      typeof (engine as Record<string, any>).effectiveStrikeForceCost === 'function'
        ? Number((engine as Record<string, any>).effectiveStrikeForceCost(player, card)) || 0
        : Number((card as Record<string, any>).forceCost) || 0;
    let remForceAfterCommit = 0;
    if (!fromChargedCard && (strikeForceCost > 0 || engine.setTimeOptionFor(player, card, isInitiator)?.cost?.force)) {
      let skipped = 0;
      for (const hc of player.hand) {
        if (hc.key === card.key && skipped < cardsCommitted) {
          skipped++;
          continue;
        }
        remForceAfterCommit += engine.forceValueOfCard(hc);
      }
      for (const gc of player.gauge) remForceAfterCommit += engine.forceValueOfCard(gc);
      if (strikeForceCost > 0 && remForceAfterCommit < strikeForceCost) return;
    }

    const freeCrit = !!(opts.pendingFreeCritical || engine.hasFreeCriticalBoost(player, card));
    const hasCrit = cardHasMechanicalCritical(card, charDef, distNow, false);
    const critOptions: boolean[] = [false];
    if (baseGauge <= gaugeCount && hasCrit && (freeCrit || (canPayCrit && gaugeCount >= baseGauge + 1))) {
      if (freeCrit) {
        // Free Critical strictly dominates not taking free Critical
        critOptions.length = 0;
        critOptions.push(true);
      } else {
        critOptions.push(true);
      }
    }

    const faceUpOptions: boolean[] = isInitiator && canFaceUpFn && canFaceUpFn(card) ? [false, true] : [false];

    const setOptOffer = engine.setTimeOptionFor(player, card, isInitiator);
    const setOptVariants: { spend: boolean; choiceKey?: string | null }[] = [{ spend: false, choiceKey: null }];
    if (setOptOffer) {
      const optCost = setOptOffer.cost || {};
      const gaugeOk = !optCost.gauge || gaugeCount >= baseGauge + optCost.gauge;
      const lifeOk = !optCost.life || player.life > optCost.life;
      // Ensure force cost can still be paid after committing card(s) and strike forceCost
      let remForce = remForceAfterCommit;
      if (fromChargedCard || (strikeForceCost === 0 && !optCost.force)) {
        remForce = 0;
        let skipped = 0;
        for (const hc of player.hand) {
          if (hc.key === card.key && skipped < cardsCommitted) {
            skipped++;
            continue;
          }
          remForce += engine.forceValueOfCard(hc);
        }
        for (const gc of player.gauge) remForce += engine.forceValueOfCard(gc);
      }
      const forceOk = !optCost.force || remForce - strikeForceCost >= optCost.force;
      if (gaugeOk && forceOk && lifeOk) {
        if (Array.isArray(setOptOffer.choices) && setOptOffer.choices.length > 0) {
          for (const ch of setOptOffer.choices) {
            setOptVariants.push({ spend: true, choiceKey: ch.key });
          }
        } else {
          const setOptInfo = getSetTimeOptionCombatInfo(charDef, !!player.exceeded);
          const hasStatBonus = !!(
            setOptInfo &&
            (setOptInfo.powBonus !== 0 || setOptInfo.spdBonus !== 0 || setOptInfo.armBonus !== 0 || setOptInfo.grdBonus !== 0)
          );
          let isProvableNoOp = false;
          if (setOptInfo && !hasStatBonus) {
            const oppMoveImmune = opp.boostsInPlay.some(
              (b) => !!(b && b.card && b.card.boost && (b.card.boost as Record<string, any>).movementImmune),
            );
            if (setOptInfo.pullAmount > 0 && setOptInfo.rangeBonus === 0) {
              if (distNow <= 1 || oppMoveImmune || card.alwaysMiss) {
                isProvableNoOp = true;
              } else {
                const actualPull = Math.min(setOptInfo.pullAmount, Math.max(0, distNow - 1));
                const pullDir = opp.pos > player.pos ? -1 : 1;
                const simOppAfterPull = { ...opp, pos: opp.pos + pullDir * actualPull };
                const postPullDist = Math.abs(player.pos - simOppAfterPull.pos);
                const reachesBase = canCardReachAtDist(card, distNow, player, opp, charDef, undefined, isInitiator);
                const reachesPostPull = canCardReachAtDist(card, postPullDist, player, simOppAfterPull, charDef, undefined, isInitiator);
                if (!reachesPostPull) {
                  isProvableNoOp = true;
                } else {
                  const excCostOpt = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
                  if (reachesBase) {
                    if (!player.exceeded && excCostOpt >= 4 && gaugeCount <= excCostOpt && (card.pow || 0) < opp.life) {
                      isProvableNoOp = true;
                    } else if (!player.exceeded && gaugeCount <= excCostOpt && card.type === 'normal' && (card.pow || 0) < opp.life) {
                      isProvableNoOp = true;
                    }
                  } else if (
                    !player.exceeded &&
                    excCostOpt >= 4 &&
                    gaugeCount >= 2 &&
                    gaugeCount <= excCostOpt &&
                    card.type === 'normal' &&
                    (card.pow || 0) < opp.life
                  ) {
                    if ((card.pow || 0) <= 3) {
                      isProvableNoOp = true;
                    } else if ((card.pow || 0) <= 4) {
                      const hasOtherInRange = player.hand.some(
                        (hc) =>
                          hc &&
                          hc.uid !== card.uid &&
                          !hc.alwaysMiss &&
                          getEffectiveCardGaugeCost(engine, player, hc) <= gaugeCount &&
                          canCardReachAtDist(hc, distNow, player, opp, charDef, undefined, isInitiator),
                      );
                      if (hasOtherInRange) isProvableNoOp = true;
                    }
                  }
                }
              }
            } else if (setOptInfo.rangeBonus > 0 && setOptInfo.pullAmount === 0) {
              if (card.alwaysMiss) {
                isProvableNoOp = true;
              } else {
                const reachesBase = canCardReachAtDist(card, distNow, player, opp, charDef, undefined, isInitiator);
                const reachesWithOpt = canCardReachAtDistWithSetOption(
                  card,
                  distNow,
                  player,
                  opp,
                  charDef,
                  Math.max(0, remForce - strikeForceCost),
                  Math.max(0, gaugeCount - baseGauge),
                  isInitiator,
                );
                if (!reachesBase && !reachesWithOpt) {
                  isProvableNoOp = true;
                } else if (reachesBase) {
                  const oppCharDef = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
                  const oppHasBeforeRetreatBoost = opp.boostsInPlay.some(
                    (b) => Number((b?.card?.boost as Record<string, any> | undefined)?.grantsBeforeRetreat) > 0,
                  );
                  const oppHasBeforeRetreatSpecial =
                    !!(oppCharDef && Array.isArray(oppCharDef.specials) && oppCharDef.specials.some(
                      (sc: any) => typeof sc?.text === 'string' && /Before:[^\n]*Retreat\s+[1-9]/i.test(sc.text),
                    ));
                  const maxBaseRange = Array.isArray(card.range) ? Number(card.range[1]) || 0 : 0;
                  if (maxBaseRange >= distNow + 1 || (!oppHasBeforeRetreatBoost && !oppHasBeforeRetreatSpecial)) {
                    isProvableNoOp = true;
                  }
                }
              }
            }
          }
          if (!isProvableNoOp) {
            setOptVariants.push({ spend: true, choiceKey: null });
          }
        }
      }
    }

    const hasFuhaChar = !!(charDef && charDef.hasFuha);
    const fuhaStored = hasFuhaChar && player.fuhaCards ? player.fuhaCards.length : 0;
    const fuhaOptions: number[] = [0];
    if (fuhaStored > 0 && !card.alwaysMiss) {
      if (card.allowsExtraFuhaSpend) {
        for (let f = 1; f <= fuhaStored; f++) fuhaOptions.push(f);
      } else {
        fuhaOptions.push(1);
      }
    }
    const hasKunaiChar = !!(charDef && charDef.hasKunai);
    const kunaiAvail = hasKunaiChar ? (player.kunai || 0) : 0;
    const kunaiOptions: readonly ('none' | 'pow' | 'spd' | 'both')[] =
      hasKunaiChar && kunaiAvail > 0 && !card.alwaysMiss
        ? (player.exceeded ? ['none', 'both'] : ['none', 'pow', 'spd'])
        : ['none'];

    for (const spendCrit of critOptions) {
      const critCost = spendCrit && !freeCrit ? 1 : 0;
      for (const faceUp of faceUpOptions) {
        for (const setOptVar of setOptVariants) {
          const spendSetTimeOption = setOptVar.spend;
          const optGauge = spendSetTimeOption && setOptOffer?.cost?.gauge ? setOptOffer.cost.gauge : 0;
          if (!fromChargedCard && baseGauge + critCost + optGauge > gaugeCount) continue;
          for (const fuhaSpent of fuhaOptions) {
            for (const kunaiMode of kunaiOptions) {
              actions.push(
                makeAction({
                  kind,
                  cardKey: card.key,
                  gaugeCost: Math.min(gaugeCount, baseGauge + critCost + optGauge),
                  cardsCommitted,
                  spendCrit,
                  faceUp,
                  spendSetTimeOption,
                  ...(spendSetTimeOption && setOptVar.choiceKey ? { setTimeChoiceKey: setOptVar.choiceKey } : {}),
                  ...(fromChargedCard ? { fromChargedCard: true } : {}),
                  ...(hasFuhaChar ? { fuhaSpent } : {}),
                  ...(hasKunaiChar ? { kunaiMode } : {}),
                }),
              );
            }
          }
        }
      }
    }
  };

  // Balrog's Charged Card: mandatory Strike card (may still be EX'd with a matching copy in hand)
  if (player.chargedCard) {
    const ch = player.chargedCard;
    emitVariants('single', ch, 0, true);
    const matchingHand = byKey.get(ch.key);
    if (matchingHand && matchingHand.length >= 1) {
      const canPayEx = typeof engine.canPayStrikeCard === 'function'
        ? engine.canPayStrikeCard(player, ch, { isEX: true, secondCard: matchingHand[0] })
        : ((ch.gaugeCost || 0) + (ch.exExtraGaugeCost || 0) <= gaugeCount);
      if (canPayEx) {
        emitVariants('ex', ch, 1, true, matchingHand[0]);
      }
    }
    return actions;
  }

  for (const [key, copies] of byKey.entries()) {
    if (restrictToReading && key !== readingKey) continue;
    const sample = copies[0];
    emitVariants('single', sample, 1);
    const allowEx = copies.length >= 2 && (!restrictToReading || player.hand.length >= 3);
    if (allowEx) {
      emitVariants('ex', sample, 2, false, copies[1]);
    }
  }

  // Wild Swing (omitted only if forced to play a specific Reading card from hand)
  if (!restrictToReading && canPlayerWildSwing(player)) {
    actions.push(
      makeAction({
        kind: 'wild_swing',
        cardKey: null,
        gaugeCost: 0,
        cardsCommitted: 0,
        spendCrit: false,
        faceUp: false,
        spendSetTimeOption: false,
        ...(charDef?.hasFuha ? { fuhaSpent: 0 } : {}),
      }),
    );
    const hasCritMechanic = !!(
      charDef?.wildSwingCriticalStatMods ||
      charDef?.grantsMutualCriticalPow ||
      (charDef?.extraCriticalStatsIfOpponentAtRange1 && distNow === 1)
    );
    if (canPayCrit && gaugeCount >= 1 && hasCritMechanic) {
      actions.push(
        makeAction({
          kind: 'wild_swing',
          cardKey: null,
          gaugeCost: 1,
          cardsCommitted: 0,
          spendCrit: true,
          faceUp: false,
          spendSetTimeOption: false,
          ...(charDef?.hasFuha ? { fuhaSpent: 0 } : {}),
        }),
      );
    }
  }

  // Fallback safety: if hand has only unaffordable Ultras and deck can wild swing, ensure non-empty
  if (actions.length === 0) {
    actions.push(
      makeAction({
        kind: 'wild_swing',
        cardKey: null,
        gaugeCost: 0,
        cardsCommitted: 0,
        spendCrit: false,
        faceUp: false,
        spendSetTimeOption: false,
        ...(charDef?.hasFuha ? { fuhaSpent: 0 } : {}),
      }),
    );
  }

  return actions;
}

interface OpponentCandidateSpec {
  readonly action: StrikeAction;
  readonly cap: number;
  readonly familyKey: string;
}

/**
 * Enumerates opponent Strike candidates strictly from Layer 1's CompiledBeliefModel
 * without reading any hidden opponent hand contents.
 */
function enumerateOpponentCandidates(
  engine: Layer2EngineInstance,
  oppId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
  compiledBelief: CompiledBeliefModel,
  globals: EngineGlobals,
  opts: {
    mode: StrikeSolveMode;
    oppKnownFaceUpKey?: string | null;
    oppKnownFaceUpEx?: boolean;
    oppSetHint?: StrikeSolveOptions['oppSetHint'];
  },
): {
  candidates: OpponentCandidateSpec[];
  familyIds: number[];
  familyCaps: number[];
  wildSwingIndex: number;
} {
  const opp = engine.P(oppId);
  const actor = engine.P(engine.other(oppId));
  const distNow = Math.abs(actor.pos - opp.pos);
  const oppIsInitiator = oppId === initiatorId;
  const oppChar = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
  const pool = compiledBelief.state.pool;

  // Case 1b: Opponent set first (e.g. Fakeout) and publicly Wild Swung
  if (opts.oppSetHint && opts.oppSetHint.fromWildSwing) {
    const ws = makeAction({
      kind: 'wild_swing',
      cardKey: null,
      gaugeCost: 0,
      cardsCommitted: 0,
      spendCrit: false,
      faceUp: false,
      spendSetTimeOption: false,
    });
    return {
      candidates: [{ action: ws, cap: 1.0, familyKey: '__ws__' }],
      familyIds: [0],
      familyCaps: [1.0],
      wildSwingIndex: 0,
    };
  }

  // Case 1: Opponent's attack is already known face-up (e.g., actor defending against face-up attack)
  if (opts.oppKnownFaceUpKey && pool.hasKey(opts.oppKnownFaceUpKey)) {
    const desc = pool.getByKey(opts.oppKnownFaceUpKey);
    const kind = opts.oppKnownFaceUpEx ? 'ex' : 'single';
    const probeFaceUp = (globals.Engine as unknown as {
      createCardInstance: (charKey: string, cardKey: string, uidFn?: () => string) => Layer2CardInstance;
    }).createCardInstance(opp.characterKey, desc.key);
    const oppFreeEmpty = !!(
      (probeFaceUp as Record<string, any>).freeIfEmptyHand &&
      (kind === 'ex' ? opp.hand.length <= 2 : opp.hand.length <= 1)
    );
    const faceUpGauge = oppFreeEmpty
      ? 0
      : getEffectiveCardGaugeCost(engine, opp, probeFaceUp) +
        (kind === 'ex' && !(oppChar && typeof oppChar.gaugeCostsFree === 'function' && oppChar.gaugeCostsFree(opp))
          ? (Number(probeFaceUp.exExtraGaugeCost) || 0)
          : 0);
    const oppGaugeCount = engine.gaugeCount(opp);
    const freeCrit = engine.hasFreeCriticalBoost(opp, probeFaceUp);
    const hasCrit = cardHasMechanicalCritical(probeFaceUp, oppChar, distNow, kind === 'ex');
    const canOppCrit =
      !probeFaceUp.alwaysMiss &&
      hasCrit &&
      (freeCrit || (engine.canPayCritical(opp) && oppGaugeCount >= faceUpGauge + 1));
    const critChoices = canOppCrit ? (freeCrit ? [true] : [false, true]) : [false];
    const candidates: OpponentCandidateSpec[] = [];
    const famIds: number[] = [];
    for (const sc of critChoices) {
      candidates.push({
        action: makeAction({
          kind,
          cardKey: desc.key,
          gaugeCost: sc && !freeCrit ? Math.min(oppGaugeCount, faceUpGauge + 1) : faceUpGauge,
          cardsCommitted: kind === 'ex' ? 2 : 1,
          spendCrit: sc,
          faceUp: true,
          spendSetTimeOption: false,
        }),
        cap: 1.0,
        familyKey: desc.key,
      });
      famIds.push(0);
    }
    return {
      candidates,
      familyIds: famIds,
      familyCaps: [1.0],
      wildSwingIndex: -1,
    };
  }

  const oppHasCharged = !!opp.chargedCard;
  const oppCharDef = globals.CHARACTERS ? globals.CHARACTERS[opp.characterKey] : undefined;
  const oppSpecMap = new Map<string, Record<string, any>>();
  if (oppHasCharged && oppCharDef && Array.isArray(oppCharDef.specials)) {
    for (const s of oppCharDef.specials) {
      if (s && s.key) oppSpecMap.set(s.key, s);
    }
  }
  const oppChargeDist = oppHasCharged ? Math.abs(actor.pos - opp.pos) : undefined;

  // Case 2: Actor initiated with GG Focus boost -> opponent MUST Wild Swing (unless Charged)
  if (!oppIsInitiator && !oppHasCharged && engine.mustWildSwing(actor, opp)) {
    const ws = makeAction({
      kind: 'wild_swing',
      cardKey: null,
      gaugeCost: 0,
      cardsCommitted: 0,
      spendCrit: false,
      faceUp: false,
      spendSetTimeOption: false,
    });
    return {
      candidates: [{ action: ws, cap: 1.0, familyKey: '__ws__' }],
      familyIds: [0],
      familyCaps: [1.0],
      wildSwingIndex: 0,
    };
  }

  const gaugeCount = engine.gaugeCount(opp);
  const canPayCrit = engine.canPayCritical(opp);
  const oppHasFuhaChar = !!(oppChar && oppChar.hasFuha);
  const oppFuhaStored = oppHasFuhaChar && Array.isArray(opp.fuhaCards) ? opp.fuhaCards.length : 0;
  const candidates: OpponentCandidateSpec[] = [];
  const familyIndexByKey = new Map<string, number>();
  const familyIds: number[] = [];
  const familyCaps: number[] = [];

  const registerFamily = (key: string, cap: number): number => {
    let idx = familyIndexByKey.get(key);
    if (idx === undefined) {
      idx = familyCaps.length;
      familyIndexByKey.set(key, idx);
      familyCaps.push(cap);
    }
    return idx;
  };

  const hintRequireEx = !!(opts.oppSetHint && !opts.oppSetHint.fromWildSwing && opts.oppSetHint.isEX);
  const hintForbidEx = !!(opts.oppSetHint && !opts.oppSetHint.fromWildSwing && !opts.oppSetHint.isEX && opts.oppSetHint.cardsCommitted === 1);
  const hintForbidWs = !!(opts.oppSetHint && !opts.oppSetHint.fromWildSwing);

  for (let i = 0; i < pool.size; i++) {
    const desc = pool.cards[i];
    // Build a probe instance to validate character invalidStrikeCard / cost overrides / critical clauses
    const probeCard = (globals.Engine as unknown as {
      createCardInstance: (charKey: string, cardKey: string, uidFn?: () => string) => Layer2CardInstance;
    }).createCardInstance(opp.characterKey, desc.key);
    const rawEffGaugeCost = getEffectiveCardGaugeCost(engine, opp, probeCard);
    const oppIsFreeEmptySingle = !!(
      (probeCard as Record<string, any>).freeIfEmptyHand &&
      (oppHasCharged ? opp.hand.length <= 0 : opp.hand.length <= 1)
    );
    const effGaugeCost = oppIsFreeEmptySingle ? 0 : rawEffGaugeCost;
    if (!oppHasCharged && effGaugeCost > gaugeCount) continue;
    if (!engine.isValidStrikeCard(opp, probeCard, { isInitiator: oppIsInitiator })) continue;
    const oppStrikeForceCost =
      typeof (engine as Record<string, any>).effectiveStrikeForceCost === 'function'
        ? Number((engine as Record<string, any>).effectiveStrikeForceCost(opp, probeCard)) || 0
        : Number((probeCard as Record<string, any>).forceCost) || 0;
    const approxRemForceSingle = Math.max(0, opp.hand.length - (oppHasCharged ? 0 : 1)) + opp.gauge.length;
    const approxRemForceEx = Math.max(0, opp.hand.length - (oppHasCharged ? 1 : 2)) + opp.gauge.length;
    if (!oppHasCharged && oppStrikeForceCost > 0 && approxRemForceSingle < oppStrikeForceCost) continue;

    const breakdown = compiledBelief.queryCardIndex(i);
    if (breakdown.probAtLeastOne <= 1e-9) continue;
    if (opts.mode === 'waterfill' && breakdown.probAtLeastOne < 0.02 && candidates.length > 0) continue;

    const famIdx = registerFamily(desc.key, breakdown.probAtLeastOne);
    const freeCrit =
      typeof engine.hasFreeCriticalBoost === 'function' && !!engine.hasFreeCriticalBoost(opp, probeCard);
    const hasMechCrit = cardHasMechanicalCritical(probeCard, oppChar, distNow, false);
    const hasPaidCrit =
      !freeCrit &&
      canPayCrit &&
      gaugeCount >= effGaugeCost + 1 &&
      hasMechCrit;
    const canFaceUp = !!(oppIsInitiator && oppChar && typeof oppChar.canGoFaceUp === 'function' && oppChar.canGoFaceUp(probeCard));
    const setOptOffer = engine.setTimeOptionFor(opp, probeCard, oppIsInitiator);
    const setOptVariants: { spend: boolean; choiceKey?: string | null }[] = [{ spend: false, choiceKey: null }];
    let setOptGauge = 0;
    if (setOptOffer) {
      const optCost = setOptOffer.cost || {};
      setOptGauge = optCost.gauge || 0;
      const gaugeOk = !setOptGauge || gaugeCount >= effGaugeCost + setOptGauge;
      const lifeOk = !optCost.life || opp.life > optCost.life;
      // Opponent has at least 1 other card in hand/gauge if hand.length >= 2 or gauge.length >= 1
      const approxRemForce = approxRemForceSingle - oppStrikeForceCost;
      const forceOk = !optCost.force || approxRemForce >= optCost.force;
      if (gaugeOk && forceOk && lifeOk) {
        if (Array.isArray(setOptOffer.choices) && setOptOffer.choices.length > 0) {
          for (const ch of setOptOffer.choices) {
            setOptVariants.push({ spend: true, choiceKey: ch.key });
          }
        } else {
          setOptVariants.push({ spend: true, choiceKey: null });
        }
      }
    }

    const critFlags = freeCrit && hasMechCrit ? [true] : (hasPaidCrit ? [false, true] : [false]);
    const faceUpFlags = canFaceUp ? [false, true] : [false];
    const oppFuhaOptions: number[] = [0];
    if (oppFuhaStored > 0 && !probeCard.alwaysMiss) {
      if (probeCard.allowsExtraFuhaSpend) {
        for (let f = 1; f <= oppFuhaStored; f++) oppFuhaOptions.push(f);
      } else {
        oppFuhaOptions.push(1);
      }
    }
    const oppHasKunaiChar = !!(oppChar && oppChar.hasKunai);
    const oppKunaiAvail = oppHasKunaiChar ? (opp.kunai || 0) : 0;
    const oppKunaiOptions: readonly ('none' | 'pow' | 'spd' | 'both')[] =
      oppHasKunaiChar && oppKunaiAvail > 0 && !probeCard.alwaysMiss
        ? (opp.exceeded ? ['none', 'both'] : ['none', 'pow', 'spd'])
        : ['none'];

    const oppIsFreeEmptyEx = !!(
      (probeCard as Record<string, any>).freeIfEmptyHand &&
      (oppHasCharged ? opp.hand.length <= 1 : opp.hand.length <= 2)
    );
    const exExtraOpp = !(oppChar && typeof oppChar.gaugeCostsFree === 'function' && oppChar.gaugeCostsFree(opp))
      ? (Number((probeCard as Record<string, any>).exExtraGaugeCost) || 0)
      : 0;
    const exGaugeNeeded = oppIsFreeEmptyEx ? 0 : rawEffGaugeCost + exExtraOpp;

    for (const spendCrit of critFlags) {
      const cCost = spendCrit && !freeCrit ? 1 : 0;
      for (const faceUp of faceUpFlags) {
        for (const setOptVar of setOptVariants) {
          const spendSetTimeOption = setOptVar.spend;
          const oCost = spendSetTimeOption ? setOptGauge : 0;
          if (!oppHasCharged && effGaugeCost + cCost + oCost > gaugeCount) continue;
          for (const fuhaSpent of oppFuhaOptions) {
            for (const kunaiMode of oppKunaiOptions) {
              // Single-card column (omitted when public oppSetHint already revealed an EX 2-card set)
              if (!hintRequireEx) {
                candidates.push({
                  action: makeAction({
                    kind: 'single',
                    cardKey: desc.key,
                    gaugeCost: Math.min(gaugeCount, effGaugeCost + cCost + oCost),
                    cardsCommitted: oppHasCharged ? 0 : 1,
                    spendCrit,
                    faceUp,
                    spendSetTimeOption,
                    ...(spendSetTimeOption && setOptVar.choiceKey ? { setTimeChoiceKey: setOptVar.choiceKey } : {}),
                    ...(oppHasCharged ? { fromChargedCard: true } : {}),
                    ...(oppHasFuhaChar ? { fuhaSpent } : {}),
                    ...(oppHasKunaiChar ? { kunaiMode } : {}),
                  }),
                  cap: oppHasCharged
                    ? (breakdown.probAtLeastOne / Math.max(1, opp.hand.length + 1)) *
                      getChargedCardPriorWeight(desc.key, oppSpecMap.get(desc.key), gaugeCount, oppChargeDist)
                    : breakdown.probAtLeastOne,
                  familyKey: desc.key,
                });
                familyIds.push(famIdx);
              }

              // EX column when P(H_c >= 2) > 0 (and EX gauge cost is affordable)
              if (
                !hintForbidEx &&
                breakdown.probExReady > 1e-9 &&
                (opts.mode !== 'waterfill' || breakdown.probExReady >= 0.02 || hintRequireEx) &&
                exGaugeNeeded + cCost + oCost <= gaugeCount &&
                (oppHasCharged || oppStrikeForceCost === 0 || approxRemForceEx >= oppStrikeForceCost)
              ) {
                candidates.push({
                  action: makeAction({
                    kind: 'ex',
                    cardKey: desc.key,
                    gaugeCost: exGaugeNeeded + cCost + oCost,
                    cardsCommitted: oppHasCharged ? 1 : 2,
                    spendCrit,
                    faceUp,
                    spendSetTimeOption,
                    ...(spendSetTimeOption && setOptVar.choiceKey ? { setTimeChoiceKey: setOptVar.choiceKey } : {}),
                    ...(oppHasCharged ? { fromChargedCard: true } : {}),
                    ...(oppHasFuhaChar ? { fuhaSpent } : {}),
                    ...(oppHasKunaiChar ? { kunaiMode } : {}),
                  }),
                  cap: breakdown.probExReady,
                  familyKey: desc.key,
                });
                familyIds.push(famIdx);
              }
            }
          }
        }
      }
    }
  }

  if (oppHasCharged && candidates.length > 0) {
    // Normalize single-card Charged caps per card family so duplicate copies don't leave sum(colCaps) < 1.0
    const singleCapByFam = new Map<number, number>();
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].action.kind === 'single' && !singleCapByFam.has(familyIds[i])) {
        singleCapByFam.set(familyIds[i], candidates[i].cap);
      }
    }
    let sumSingleCap = 0;
    for (const c of singleCapByFam.values()) sumSingleCap += c;
    if (sumSingleCap > 1e-9) {
      const scale = 1.0 / sumSingleCap;
      for (let i = 0; i < candidates.length; i++) {
        if (candidates[i].action.kind === 'single') {
          candidates[i] = { ...candidates[i], cap: Math.min(1.0, candidates[i].cap * scale) };
        }
      }
      for (let f = 0; f < familyCaps.length; f++) {
        const weightedSingle = singleCapByFam.get(f);
        const scaledWeighted = weightedSingle !== undefined ? weightedSingle * scale : 0;
        familyCaps[f] = Math.min(1.0, Math.max(familyCaps[f] * scale, scaledWeighted));
      }
    }
  }

  let wildSwingIndex = -1;
  if ((!oppHasCharged && !hintForbidWs && canPlayerWildSwing(opp)) || candidates.length === 0) {
    wildSwingIndex = candidates.length;
    const wsFam = registerFamily('__ws__', 1.0);
    candidates.push({
      action: makeAction({
        kind: 'wild_swing',
        cardKey: null,
        gaugeCost: 0,
        cardsCommitted: 0,
        spendCrit: false,
        faceUp: false,
        spendSetTimeOption: false,
      }),
      cap: 1.0,
      familyKey: '__ws__',
    });
    familyIds.push(wsFam);
  }

  return { candidates, familyIds, familyCaps, wildSwingIndex };
}

/**
 * Ensures `player.hand` contains at least `count` copies of `cardKey` without changing
 * `player.hand.length` (swapping placeholder cards for virtual opponent candidate evaluation).
 */
function ensureVirtualCardCopiesInHand(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  cardKey: string,
  count: 1 | 2,
  globals: EngineGlobals,
): Layer2CardInstance[] {
  const matching = player.hand.filter((c) => c.key === cardKey);
  if (matching.length >= count) {
    return matching.slice(0, count);
  }
  const createCard = (globals.Engine as unknown as {
    createCardInstance: (charKey: string, key: string, uidFn?: () => string) => Layer2CardInstance;
  }).createCardInstance;

  let needed = count - matching.length;
  let synthSeq = 1;
  for (let i = 0; i < player.hand.length && needed > 0; i++) {
    if (player.hand[i].key === cardKey) continue;
    const inst = createCard(player.characterKey, cardKey, () => `v_${player.id}_${cardKey}_${synthSeq++}`);
    player.hand[i] = inst;
    matching.push(inst);
    needed--;
  }
  while (needed > 0) {
    const inst = createCard(player.characterKey, cardKey, () => `v_${player.id}_${cardKey}_${synthSeq++}`);
    player.hand.push(inst);
    matching.push(inst);
    needed--;
  }
  return matching.slice(0, count);
}

function commitConcreteAction(
  sim: Layer2EngineInstance,
  playerId: 'p1' | 'p2',
  action: StrikeAction,
  isInitiator: boolean,
  isVirtualSide: boolean,
  globals: EngineGlobals,
  pendingFreeCritical: boolean,
  fromWildSwing = false,
): { card: Layer2CardInstance; fromWildSwing: boolean; exSecondCard?: Layer2CardInstance; faceUp?: boolean; criticalPaid?: boolean } | null {
  const player = sim.P(playerId);
  const opp = sim.P(sim.other(playerId));
  if (!action.cardKey) return null;

  let sel: { card: Layer2CardInstance; fromWildSwing: boolean; exSecondCard?: Layer2CardInstance; faceUp?: boolean; criticalPaid?: boolean; fromChargedCard?: boolean; fuhaSpent?: number } | null;
  if (fromWildSwing) {
    if (player.deck.length === 0 && !player.reshuffleUsed && player.discard.length > 0) {
      player.deck = player.discard.splice(0);
      player.reshuffleUsed = true;
      player.knownDeckTop = [];
      player.knownDeckBottom = [];
    }
    const deckIdx = player.deck.findIndex((c) => c.key === action.cardKey);
    let card: Layer2CardInstance;
    if (deckIdx !== -1) {
      [card] = player.deck.splice(deckIdx, 1);
    } else {
      if (player.deck.length > 0) {
        player.deck.pop();
      }
      const createCard = (globals.Engine as unknown as {
        createCardInstance: (charKey: string, key: string, uidFn?: () => string) => Layer2CardInstance;
      }).createCardInstance;
      card = createCard(player.characterKey, action.cardKey, () => `ws_${player.id}_${action.cardKey}`);
    }
    if (!sim.isValidStrikeCard(player, card, { isInitiator })) return null;
    sel = { card, fromWildSwing: true };
  } else if (action.fromChargedCard) {
    if (isVirtualSide) {
      const createCard = (globals.Engine as unknown as {
        createCardInstance: (charKey: string, key: string, uidFn?: () => string) => Layer2CardInstance;
      }).createCardInstance;
      if (!player.chargedCard || player.chargedCard.key !== action.cardKey) {
        player.chargedCard = createCard(player.characterKey, action.cardKey, () => `v_ch_${player.id}_${action.cardKey}`);
      }
      if (action.kind === 'ex') {
        ensureVirtualCardCopiesInHand(sim, player, action.cardKey, 1, globals);
      }
    }
    if (!player.chargedCard) return null;
    let choice: Record<string, unknown> = { type: 'charged' };
    if (action.kind === 'ex') {
      const match = player.hand.find((c) => c.key === player.chargedCard!.key);
      if (match) choice = { type: 'ex_charged', uid2: match.uid };
    }
    sel = sim.resolveStrikeCardSelection(player, choice);
    if (!sel) return null;
  } else {
    const neededCopies: 1 | 2 = action.kind === 'ex' ? 2 : 1;
    let copies: Layer2CardInstance[];
    if (isVirtualSide) {
      copies = ensureVirtualCardCopiesInHand(sim, player, action.cardKey, neededCopies, globals);
    } else {
      copies = player.hand.filter((c) => c.key === action.cardKey);
      if (copies.length < neededCopies) {
        copies = ensureVirtualCardCopiesInHand(sim, player, action.cardKey, neededCopies, globals);
      }
    }

    const choice =
      action.kind === 'ex'
        ? { type: 'ex', uid1: copies[0].uid, uid2: copies[1].uid }
        : { type: 'hand', uid: copies[0].uid };

    sel = sim.resolveStrikeCardSelection(player, choice);
    if (!sel) return null;
  }

  if (action.spendSetTimeOption) {
    const offer = sim.setTimeOptionFor(player, sel.card, isInitiator);
    const fCost = offer && offer.cost && offer.cost.force ? offer.cost.force : 0;
    const chosenUids =
      fCost > 0
        ? selectCheapestForceUids(sim, player, opp, fCost, globals.CHARACTERS).uids
        : null;
    sim.applySetTimeOption(player, opp, sel.card, chosenUids, action.setTimeChoiceKey ?? null);
  }
  if (action.faceUp) {
    sel.faceUp = true;
    sim.setFaceUpThisStrike(player, true);
  }
  if (action.spendCrit) {
    const freeCrit = pendingFreeCritical || sim.hasFreeCriticalBoost(player, sel.card);
    if (!freeCrit && sim.canPayCritical(player)) {
      const spent = sim.spendGauge(player, 1);
      player.discard.push(...spent);
    }
    sel.criticalPaid = true;
  } else {
    sel.criticalPaid = false;
  }
  if (!fromWildSwing && action.fuhaSpent && action.fuhaSpent > 0 && typeof sim.spendFuha === 'function') {
    const stored = player.fuhaCards ? player.fuhaCards.length : 0;
    const actual = Math.min(action.fuhaSpent, stored);
    if (actual > 0) {
      sim.spendFuha(player, actual);
      sel.fuhaSpent = actual;
    }
  }
  if (!fromWildSwing && action.kunaiMode && action.kunaiMode !== 'none' && typeof sim.spendSetTimeKunai === 'function') {
    if (sim.spendSetTimeKunai(player)) {
      (sel as Record<string, unknown>).kunaiMode = action.kunaiMode;
    }
  }
  return sel;
}

/**
 * Evaluates a single concrete non-Wild-Swing Strike pair (actorAction vs oppAction)
 * on a fresh silent clone of `baseEngine`, driving all 8 generator yields via
 * the shared deterministic `resolveStrikeYield` micro-policy and scoring with Phi_0(s').
 */
function evaluateConcreteCell(
  baseEngine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
  actorAction: StrikeAction,
  oppAction: StrikeAction,
  globals: EngineGlobals,
  pendingFreeCritical: boolean,
  cellSeed: number,
  useAnalyticBaseline = false,
  actorFromWildSwing = false,
  oppFromWildSwing = false,
  oppUnseenSummary?: OppUnseenSummaryOrResolver,
): number {
  const sim = baseEngine.cloneForSearch({ seed: cellSeed });
  const oppId = sim.other(actorId);
  const actorIsInit = actorId === initiatorId;

  const actorSel = commitConcreteAction(
    sim,
    actorId,
    actorAction,
    actorIsInit,
    false,
    globals,
    pendingFreeCritical,
    actorFromWildSwing,
  );
  const oppSel = commitConcreteAction(
    sim,
    oppId,
    oppAction,
    !actorIsInit,
    true,
    globals,
    false,
    oppFromWildSwing,
  );
  if (!actorSel || !oppSel) {
    return evaluatePostStrikeState(sim, actorId, sim.active, globals.CHARACTERS, undefined, {
      useAnalyticBaseline,
      oppUnseenSummary,
    });
  }

  const attackerSel = actorIsInit ? actorSel : oppSel;
  const defenderSel = actorIsInit ? oppSel : actorSel;
  const gaugePay: Record<string, boolean> = {
    [actorId]: !!actorSel.criticalPaid,
    [oppId]: !!oppSel.criticalPaid,
  };

  const res = sim.runStrikeAuto(
    { initiator: initiatorId, attackerSel, defenderSel, gaugePay },
    (req) => resolveStrikeYield(sim, req, globals.CHARACTERS),
  );
  const nextActive = res && res.nextActive ? res.nextActive : sim.other(initiatorId);
  return evaluatePostStrikeState(sim, actorId, nextActive, globals.CHARACTERS, undefined, {
    useAnalyticBaseline,
    oppUnseenSummary,
  });
}

/**
 * Computes exact legal Wild Swing top-of-deck probability distribution for the actor's
 * own known deck (respecting knownDeckTop, empty-deck reshuffle, and invalid/unaffordable flips).
 */
function canAffordStrikeForceCost(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  card: Layer2CardInstance,
): boolean {
  const fCost =
    typeof (engine as Record<string, any>).effectiveStrikeForceCost === 'function'
      ? Number((engine as Record<string, any>).effectiveStrikeForceCost(player, card)) || 0
      : Number((card as Record<string, any>).forceCost) || 0;
  if (fCost <= 0) return true;
  if (typeof (engine as Record<string, any>).canPayForce === 'function') {
    return !!(engine as Record<string, any>).canPayForce(player, fCost);
  }
  let avail = 0;
  for (const c of player.hand) avail += engine.forceValueOfCard(c);
  for (const c of player.gauge) avail += engine.forceValueOfCard(c);
  return avail >= fCost;
}

function computeActorWildSwingDist(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
): { dist: Map<string, number>; expectedInvalidFlips: number; fromKnownDeckTop: boolean } {
  const player = engine.P(actorId);
  const gaugeCount = engine.gaugeCount(player);
  const sourceCards =
    player.deck.length > 0
      ? player.deck
      : !player.reshuffleUsed
        ? player.discard
        : [];

  if (sourceCards.length === 0) {
    return { dist: new Map(), expectedInvalidFlips: 0, fromKnownDeckTop: false };
  }

  // If actor's top of deck is known (top is at end of knownDeckTop array)
  if (player.deck.length > 0 && player.knownDeckTop.length > 0) {
    const topKey = player.knownDeckTop[player.knownDeckTop.length - 1];
    const topCard = player.deck.find((c) => c.key === topKey);
    if (
      topCard &&
      engine.isValidStrikeCard(player, topCard) &&
      getEffectiveCardGaugeCost(engine, player, topCard) <= gaugeCount &&
      canAffordStrikeForceCost(engine, player, topCard)
    ) {
      return { dist: new Map([[topKey, 1.0]]), expectedInvalidFlips: 0, fromKnownDeckTop: true };
    }
  }

  const legalCounts = new Map<string, number>();
  let legalTotal = 0;
  let invalidTotal = 0;
  for (const c of sourceCards) {
    if (
      engine.isValidStrikeCard(player, c) &&
      getEffectiveCardGaugeCost(engine, player, c) <= gaugeCount &&
      canAffordStrikeForceCost(engine, player, c)
    ) {
      legalCounts.set(c.key, (legalCounts.get(c.key) || 0) + 1);
      legalTotal++;
    } else {
      invalidTotal++;
    }
  }

  const dist = new Map<string, number>();
  if (legalTotal > 0) {
    for (const [k, cnt] of legalCounts.entries()) {
      dist.set(k, cnt / legalTotal);
    }
  }
  const expectedInvalidFlips = legalTotal > 0 ? invalidTotal / legalTotal : 0;
  return { dist, expectedInvalidFlips, fromKnownDeckTop: false };
}

/**
 * Computes opponent legal Wild Swing top-of-deck distribution from Layer 1 exact marginals.
 */
function computeOppWildSwingDistFromBelief(
  engine: Layer2EngineInstance,
  oppId: 'p1' | 'p2',
  oppIsInitiator: boolean,
  compiledBelief: CompiledBeliefModel,
  globals: EngineGlobals,
): { dist: Map<string, number>; expectedInvalidFlips: number } {
  const opp = engine.P(oppId);
  const gaugeCount = engine.gaugeCount(opp);
  const pool = compiledBelief.state.pool;
  const createCard = (globals.Engine as unknown as {
    createCardInstance: (charKey: string, key: string) => Layer2CardInstance;
  }).createCardInstance;

  const raw = new Map<string, number>();
  let sum = 0;
  let invalidSum = 0;
  for (let i = 0; i < pool.size; i++) {
    const desc = pool.cards[i];
    const pTop = queryCardProbabilities(compiledBelief.state, desc.key, compiledBelief).bayesian.probTopOfDeck;
    if (pTop <= 1e-9) continue;
    const probe = createCard(opp.characterKey, desc.key);
    const effCost = getEffectiveCardGaugeCost(engine, opp, probe);
    if (
      desc.isFatality ||
      effCost > gaugeCount ||
      !canAffordStrikeForceCost(engine, opp, probe) ||
      !engine.isValidStrikeCard(opp, probe, { isInitiator: oppIsInitiator })
    ) {
      invalidSum += pTop;
      continue;
    }
    raw.set(desc.key, pTop);
    sum += pTop;
  }
  const dist = new Map<string, number>();
  if (sum > 1e-12) {
    for (const [k, p] of raw.entries()) dist.set(k, p / sum);
  }
  const expectedInvalidFlips = sum > 1e-12 ? invalidSum / sum : 0;
  return { dist, expectedInvalidFlips };
}

function sampleIndexFromDistribution(probs: readonly number[], rng: () => number): number {
  const r = rng();
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (r <= acc) return i;
  }
  return Math.max(0, probs.length - 1);
}

function normalizeOpponentSnapshotForStrike(
  oppPool: ReturnType<typeof buildCardPoolFromRawData>,
  oppSnap: InformationSetSnapshot['opponent'],
  oppKnownFaceUpKey?: string | null,
  oppKnownFaceUpEx?: boolean,
  extraOppBoostKeys?: readonly string[],
): InformationSetSnapshot['opponent'] & { revealedStrike?: readonly string[] } {
  const astralInHandOrPlay = oppSnap.astralState === 'in_hand' || oppSnap.astralState === 'public';
  const fatalityInHand = oppSnap.fatalityState === 'in_hand';
  let expectedPoolCards = 0;
  const publicCounts = new Map<string, number>();
  const bump = (keys?: readonly string[]) => {
    if (!keys) return;
    for (const k of keys) publicCounts.set(k, (publicCounts.get(k) || 0) + 1);
  };
  bump(oppSnap.discardKeys);
  bump(oppSnap.gaugeKeys);
  bump(extractOwnPublicBoostKeys(oppSnap, oppPool, extraOppBoostKeys));
  bump(oppSnap.sealedKeys);
  bump(oppSnap.fuhaKeys);
  bump(oppSnap.overdriveKeys);
  bump(oppSnap.removedKeys);

  for (let i = 0; i < oppPool.size; i++) {
    const desc = oppPool.cards[i];
    const pub = publicCounts.get(desc.key) || 0;
    const oopDefault = desc.totalCopies - desc.initialDeckCopies;
    let oop = 0;
    if (oopDefault > 0) {
      const summonedIntoPlay =
        (desc.isAstral && astralInHandOrPlay) ||
        (desc.isFatality && fatalityInHand) ||
        (desc.key === 'hc_deus_ex_machina' &&
          (!!oppSnap.deusSummoned || !!oppSnap.exceeded || oppKnownFaceUpKey === 'hc_deus_ex_machina'));
      oop = summonedIntoPlay ? 0 : Math.max(0, oopDefault - pub);
    }
    expectedPoolCards += Math.max(0, desc.totalCopies - pub - oop);
  }

  const chargedCount = oppSnap.hasChargedCard ? 1 : 0;
  let deficit = expectedPoolCards - (oppSnap.handCount + oppSnap.deckCount + chargedCount);
  if (deficit <= 0) return oppSnap;

  const revealedStrike: string[] = [];
  if (oppKnownFaceUpKey && oppPool.hasKey(oppKnownFaceUpKey)) {
    const copies = oppKnownFaceUpEx && deficit >= 2 ? 2 : 1;
    for (let i = 0; i < copies; i++) revealedStrike.push(oppKnownFaceUpKey);
    deficit -= copies;
  }

  const adjustedHandCount = oppSnap.handCount + Math.max(0, deficit);
  const rev =
    oppSnap.revealedHand && oppSnap.revealedHand.handCount === adjustedHandCount
      ? oppSnap.revealedHand
      : null;

  return {
    ...oppSnap,
    handCount: adjustedHandCount,
    revealedHand: rev,
    ...(revealedStrike.length > 0 ? { revealedStrike } : {}),
  };
}

/**
 * Main Layer 2 Strike Resolver entry point.
 *
 * Reconstructs a silent headless Engine strictly from `infoSet` (zero hidden-hand leaks),
 * compiles Layer 1 exact belief state, enumerates factored actions, builds the zero-sum
 * payoff matrix with exact Wild Swing expectations and transposition caching, prunes strictly
 * dominated rows, solves via Harsanyi CFR+ or Water-Filling CFR+, and samples a concrete StrikeAction.
 */
function computeOppUnseenSummaryAt(
  engine: Layer2EngineInstance,
  oppId: 'p1' | 'p2',
  compiledBelief: CompiledBeliefModel,
  globals: EngineGlobals,
  dist: number,
  gauge: number,
): UnseenOpponentSummary {
  const opp = engine.P(oppId);
  const actor = engine.P(engine.other(oppId));
  const oppChar = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
  const pool = compiledBelief.state.pool;
  const createCard = (globals.Engine as unknown as {
    createCardInstance: (charKey: string, key: string) => Layer2CardInstance;
  }).createCardInstance;

  let totalWeight = 0;
  let qualSum = 0;
  let reachWeight = 0;
  let validWeight = 0;
  let expectedExPairs = 0;

  for (let i = 0; i < pool.size; i++) {
    const desc = pool.cards[i];
    const br = compiledBelief.queryCardIndex(i);
    const expCopies = br.expectedCopiesInHand;
    if (expCopies <= 1e-9) continue;
    const probe = createCard(opp.characterKey, desc.key);
    const q = cardIntrinsicQuality(probe, dist, opp, actor, gauge, oppChar);
    qualSum += expCopies * q;
    totalWeight += expCopies;
    const effCost = getEffectiveCardGaugeCost(engine, opp, probe);
    if (!probe.alwaysMiss && effCost <= gauge) {
      validWeight += expCopies;
      if (canCardReachAtDist(probe, dist, opp, actor, oppChar)) {
        reachWeight += expCopies;
      }
    }
    expectedExPairs += br.probExReady;
  }

  return {
    expectedPerCardQuality: totalWeight > 0 ? qualSum / totalWeight : 0.35,
    expectedRangeFit: validWeight > 0 ? reachWeight / validWeight : 0,
    expectedExPairs,
  };
}

export function solveStrike(
  infoSet: InformationSetSnapshot,
  globals: EngineGlobals,
  opts: StrikeSolveOptions = {},
): EquilibriumResult {
  const mode: StrikeSolveMode = opts.mode ?? 'harsanyi';
  const tierDefaults =
    opts.tier === 'student'
      ? { beliefMode: 'flat' as const, personaWeight: 1.0, strikeSharpening: Infinity, sampleCount: 16, maxIterations: 48 }
      : opts.tier === 'warrior'
        ? { beliefMode: 'conservation' as const, personaWeight: 0.45, strikeSharpening: 2.5, sampleCount: 24, maxIterations: 80 }
        : opts.tier === 'champion'
          ? { beliefMode: 'bayesian' as const, personaWeight: 0.0, strikeSharpening: 1.0, sampleCount: 48, maxIterations: 120 }
          : null;
  const beliefMode = opts.beliefMode ?? tierDefaults?.beliefMode ?? 'bayesian';
  const personaWeight = opts.personaWeight ?? tierDefaults?.personaWeight ?? 0;
  const strikeSharpening = opts.strikeSharpening ?? tierDefaults?.strikeSharpening ?? 1.0;
  const effSampleCount = opts.sampleCount ?? tierDefaults?.sampleCount;
  const effMaxIterations = opts.maxIterations ?? tierDefaults?.maxIterations;
  const seed = opts.seed != null ? opts.seed >>> 0 : 1;
  const rng = globals.Engine.createRng(seed);
  const actorId: 'p1' | 'p2' = infoSet.actor.id === 'p2' ? 'p2' : 'p1';
  const oppId: 'p1' | 'p2' = actorId === 'p1' ? 'p2' : 'p1';
  const actorInitiates =
    opts.actorInitiates != null ? opts.actorInitiates : infoSet.activePlayer === 'actor';
  const initiatorId: 'p1' | 'p2' = actorInitiates ? actorId : oppId;

  // 1. Compile Layer 1 tier-appropriate belief model for the opponent
  const oppChar = globals.CHARACTERS[infoSet.opponent.characterKey];
  if (!oppChar) {
    throw new Error(`Unknown opponent characterKey: ${infoSet.opponent.characterKey}`);
  }
  const oppPool = buildCardPoolFromRawData(oppChar, globals.NORMALS);
  const extraOppBoostKeys = extractExtraOppBoostKeys(infoSet, oppPool, globals);
  const normOppSnap = normalizeOpponentSnapshotForStrike(
    oppPool,
    infoSet.opponent,
    opts.oppKnownFaceUpKey,
    opts.oppKnownFaceUpEx,
    extraOppBoostKeys,
  );
  const effectiveInfoSet: InformationSetSnapshot =
    normOppSnap === infoSet.opponent ? infoSet : { ...infoSet, opponent: normOppSnap };

  // 2. Reconstruct silent headless Engine strictly from normalized InformationSet
  const baseEngine = globals.Engine.fromInformationSet(effectiveInfoSet, null, { seed }) as unknown as Layer2EngineInstance;

  const { compiled: compiledBelief } = buildOpponentBeliefForTier(effectiveInfoSet, globals, beliefMode);
  const oppUnseenCache = new Map<number, UnseenOpponentSummary>();
  const oppUnseenSummary: OppUnseenSummaryOrResolver = (_opp, _actor, d, g) => {
    const k = (d << 5) | Math.min(31, Math.max(0, g));
    let hit = oppUnseenCache.get(k);
    if (!hit) {
      hit = computeOppUnseenSummaryAt(baseEngine, oppId, compiledBelief, globals, d, g);
      oppUnseenCache.set(k, hit);
    }
    return hit;
  };

  // 3. Enumerate factored AI actions & belief-grounded opponent candidates
  const actorActions = enumerateActorStrikeActions(baseEngine, actorId, initiatorId, globals, {
    activeReadingKey: opts.activeReadingKey,
    pendingFreeCritical: opts.pendingFreeCritical,
  });

  const { candidates: oppCandidates, familyIds, familyCaps, wildSwingIndex } = enumerateOpponentCandidates(
    baseEngine,
    oppId,
    initiatorId,
    compiledBelief,
    globals,
    {
      mode,
      oppKnownFaceUpKey: opts.oppKnownFaceUpKey,
      oppKnownFaceUpEx: opts.oppKnownFaceUpEx,
      oppSetHint: opts.oppSetHint,
    },
  );
  const oppActions = oppCandidates.map((c) => c.action);

  const cache = opts.cache || new StrikeTranspositionCache();
  const combatPrefix = buildCombatPrefix(baseEngine, actorId, initiatorId);

  const useAnalyticBaseline = !!opts.useAnalyticBaseline;

  // Check Equilibrium-level transposition cache
  const beliefSig = oppCandidates.map((c) => `${c.action.id}:${Math.round(c.cap * 100)}`).join(',');
  const hintSig = opts.oppSetHint
    ? `${opts.oppSetHint.fromWildSwing ? 'w' : ''}${opts.oppSetHint.isEX ? 'e' : 's'}${opts.oppSetHint.cardsCommitted}`
    : '';
  let priorSig = '';
  if (opts.opponentPriorByKey && (opts.exploitLambda ?? 0) > 0) {
    let h = 2166136261;
    const pKeys = Object.keys(opts.opponentPriorByKey).sort();
    for (let i = 0; i < pKeys.length; i++) {
      const pk = pKeys[i];
      const pv = Math.round((opts.opponentPriorByKey[pk] || 0) * 1000);
      h ^= pv;
      h = Math.imul(h, 16777619);
    }
    priorSig = (h >>> 0).toString(36);
  }
  const eqCacheKey = [
    mode,
    beliefMode,
    useAnalyticBaseline ? 'ana' : 'cal',
    opts.fastWildSwing ? 'fws' : 'ews',
    combatPrefix,
    actorActions.map((a) => a.id).join(','),
    beliefSig,
    opts.exploitLambda ?? 0,
    priorSig,
    opts.activeReadingKey ?? '',
    opts.oppKnownFaceUpKey ?? '',
    hintSig,
  ].join('#');

  const selectActionIndexForTier = (
    actions: readonly StrikeAction[],
    entries: readonly EquilibriumActionEntry[],
    strategy: readonly number[],
  ): number => {
    const actorP = baseEngine.P(actorId);
    const oppP = baseEngine.P(oppId);
    const aChar = globals.CHARACTERS[actorP.characterKey] as Record<string, any> | undefined;
    if (personaWeight <= 0 && strikeSharpening <= 1.0) {
      return sampleIndexFromDistribution(strategy, rng);
    }
    if (strikeSharpening === Infinity) {
      // Student: deterministic argmax over EV + strong Character Persona bias
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < actions.length; i++) {
        const act = actions[i];
        const card = act.fromChargedCard && actorP.chargedCard
          ? actorP.chargedCard
          : (act.cardKey ? actorP.hand.find((c) => c.key === act.cardKey) : null);
        const pBias = scorePersonaStrikeBias(act, card, baseEngine, actorP, oppP, aChar, actorInitiates, personaWeight);
        const sc = entries[i].expectedValue + pBias;
        if (sc > bestScore + 1e-12) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      return bestIdx;
    }
    // Warrior: sharpened low-entropy distribution tilted by moderate Character Persona bias
    const weights = new Array<number>(actions.length);
    let wSum = 0;
    for (let i = 0; i < actions.length; i++) {
      const act = actions[i];
      const card = act.fromChargedCard && actorP.chargedCard
        ? actorP.chargedCard
        : (act.cardKey ? actorP.hand.find((c) => c.key === act.cardKey) : null);
      const pBias = scorePersonaStrikeBias(act, card, baseEngine, actorP, oppP, aChar, actorInitiates, personaWeight);
      const w = Math.pow(Math.max(0, strategy[i]) + 1e-4, strikeSharpening) * Math.exp(pBias * 0.75);
      weights[i] = w;
      wSum += w;
    }
    const probs = wSum > 0 ? weights.map((w) => w / wSum) : strategy;
    return sampleIndexFromDistribution(probs, rng);
  };

  const cachedEq = cache.getEquilibrium(eqCacheKey);
  if (cachedEq) {
    const chosenIndex = selectActionIndexForTier(cachedEq.actions, cachedEq.entries, cachedEq.strategy);
    return {
      ...cachedEq,
      chosenIndex,
      chosenAction: cachedEq.actions[chosenIndex],
      cacheHit: true,
    };
  }

  // Fast-path when AI has only 1 legal action (e.g., forced Wild Swing)
  let cellEvalCount = 0;
  let cellCacheHits = 0;
  const cellEvalPrefix = useAnalyticBaseline ? 'ana|' : 'cal|';

  const evalCachedConcrete = (
    aAct: StrikeAction,
    oAct: StrikeAction,
    aFromWs = false,
    oFromWs = false,
  ): number => {
    const cKey = `${cellEvalPrefix}${combatPrefix}|${aFromWs ? 'W' : 'H'}:${aAct.id}|${oFromWs ? 'W' : 'H'}:${oAct.id}`;
    const hit = cache.getCell(cKey);
    if (hit !== undefined) {
      cellCacheHits++;
      return hit;
    }
    cellEvalCount++;
    const val = evaluateConcreteCell(
      baseEngine,
      actorId,
      initiatorId,
      aAct,
      oAct,
      globals,
      !!opts.pendingFreeCritical,
      seed + cellEvalCount * 17,
      useAnalyticBaseline,
      aFromWs,
      oFromWs,
      oppUnseenSummary,
    );
    cache.setCell(cKey, val);
    return val;
  };

  // Precompute legal Wild Swing distributions
  const capDistTopK = (dist: Map<string, number>, k: number): Map<string, number> => {
    if (dist.size <= k) return dist;
    const entries = [...dist.entries()].sort((a, b) => b[1] - a[1]).slice(0, k);
    let sum = 0;
    for (const [, p] of entries) sum += p;
    const out = new Map<string, number>();
    const inv = sum > 0 ? 1 / sum : 1 / entries.length;
    for (const [key, p] of entries) out.set(key, p * inv);
    return out;
  };
  const rawActorWs = computeActorWildSwingDist(baseEngine, actorId);
  const rawOppWs = computeOppWildSwingDistFromBelief(baseEngine, oppId, !actorInitiates, compiledBelief, globals);
  const actorWs = opts.fastWildSwing
    ? {
        dist: capDistTopK(rawActorWs.dist, 4),
        expectedInvalidFlips: rawActorWs.expectedInvalidFlips,
        fromKnownDeckTop: rawActorWs.fromKnownDeckTop,
      }
    : rawActorWs;
  const oppWsDist = opts.fastWildSwing ? capDistTopK(rawOppWs.dist, 4) : rawOppWs.dist;
  const oppWsInvalidFlips = rawOppWs.expectedInvalidFlips;

  const singleActionOf = (cardKey: string, spendCrit = false): StrikeAction =>
    makeAction({
      kind: 'single',
      cardKey,
      gaugeCost: spendCrit ? 1 : 0,
      cardsCommitted: 1,
      spendCrit,
      faceUp: false,
      spendSetTimeOption: false,
    });

  const actorWsMillCost =
    actorWs.dist.size > 0 && actorWs.expectedInvalidFlips > 0
      ? Math.min(actorWs.expectedInvalidFlips, Math.max(0, baseEngine.P(actorId).deck.length - 1)) * 0.30
      : 0;
  const oppWsMillGain =
    oppWsDist.size > 0 && oppWsInvalidFlips > 0
      ? Math.min(oppWsInvalidFlips, Math.max(0, baseEngine.P(oppId).deck.length - 1)) * 0.30
      : 0;

  // Helper: evaluate any (actorAction, concreteOppAction) strictly zero-sum (no asymmetric penalties)
  const evalActorVsConcreteOpp = (
    aAct: StrikeAction,
    concreteOpp: StrikeAction,
    oFromWs = false,
  ): number => {
    if (aAct.kind !== 'wild_swing') {
      return evalCachedConcrete(aAct, concreteOpp, false, oFromWs);
    }
    if (actorWs.dist.size === 0) {
      return -10_000;
    }
    let exp = 0;
    for (const [cardKey, prob] of actorWs.dist.entries()) {
      exp += prob * evalCachedConcrete(singleActionOf(cardKey, !!aAct.spendCrit), concreteOpp, true, oFromWs);
    }
    if (actorWsMillCost > 0 && Math.abs(exp) < 5_000) {
      exp -= actorWsMillCost;
    }
    return exp;
  };

  // 4. Build N x M zero-sum payoff matrix U
  const N = actorActions.length;
  const M = oppActions.length;
  const payoffs: number[][] = Array.from({ length: N }, () => new Array<number>(M).fill(0));

  // Pre-evaluate non-WS columns first, then compute WS column as exact expectation over oppWsDist
  for (let i = 0; i < N; i++) {
    const aAct = actorActions[i];
    for (let j = 0; j < M; j++) {
      const oAct = oppActions[j];
      if (oAct.kind === 'wild_swing') continue;
      payoffs[i][j] = evalActorVsConcreteOpp(aAct, oAct, false);
    }
  }

  if (wildSwingIndex >= 0) {
    for (let i = 0; i < N; i++) {
      const aAct = actorActions[i];
      if (oppWsDist.size === 0) {
        payoffs[i][wildSwingIndex] = 10_000;
      } else {
        let exp = 0;
        for (const [oppCardKey, prob] of oppWsDist.entries()) {
          exp += prob * evalActorVsConcreteOpp(aAct, singleActionOf(oppCardKey), true);
        }
        if (oppWsMillGain > 0 && Math.abs(exp) < 5_000) {
          exp += oppWsMillGain;
        }
        payoffs[i][wildSwingIndex] = exp;
      }
    }
  }

  // 5. Strict AI Row Dominance Pruning (preserving type-safe opponent columns)
  const { keptRowIndices, reducedPayoffs, prunedCount } = pruneStrictlyDominatedRows(payoffs);

  // Build optional empirical opponent prior vector aligned to oppActions
  let oppPriorVec: number[] | null = null;
  if (opts.opponentPriorByKey && (opts.exploitLambda ?? 0) > 0) {
    oppPriorVec = oppActions.map((a) => {
      const byId = opts.opponentPriorByKey![a.id];
      if (byId != null) return byId;
      if (a.cardKey && opts.opponentPriorByKey![a.cardKey] != null) {
        return opts.opponentPriorByKey![a.cardKey];
      }
      return 0.05;
    });
  }

  // 6. Solve equilibrium in reduced row space
  let reducedStrategy: readonly number[];
  let oppStrategy: readonly number[];
  let gameValue: number;
  let exploitability: number;
  let iterations: number;

  const pruneEps = opts.pruneEpsilon ?? 0.01;

  if (reducedPayoffs.length === 1) {
    reducedStrategy = [1.0];
    // Compute exact opponent best response against our single surviving action
    const row0 = reducedPayoffs[0];
    const colCaps = oppCandidates.map((c) => c.cap);
    const wf = solveWaterFillCfrPlus([row0], { colCaps, familyIds, familyCaps, maxIterations: 1, pruneEpsilon: 0 });
    oppStrategy = wf.opponentProbabilities;
    gameValue = wf.value;
    exploitability = 0;
    iterations = 1;
  } else if (mode === 'waterfill') {
    const colCaps = oppCandidates.map((c) => c.cap);
    const res = solveWaterFillCfrPlus(reducedPayoffs, {
      colCaps,
      familyIds,
      familyCaps,
      maxIterations: effMaxIterations ?? 50,
      exploitLambda: opts.exploitLambda ?? 0,
      oppPrior: oppPriorVec,
      pruneEpsilon: pruneEps,
    });
    reducedStrategy = res.probabilities;
    oppStrategy = res.opponentProbabilities;
    gameValue = res.value;
    exploitability = res.exploitability;
    iterations = res.iterations;
  } else {
    // Formulation A: Sampled-Type Harsanyi Bayesian CFR+ (K exact Layer 1 hand determinizations)
    const K = Math.max(1, Math.min(128, effSampleCount ?? 48));
    const oppP = baseEngine.P(oppId);
    const oppGauge = baseEngine.gaugeCount(oppP);
    const types: HarsanyiTypeSpec[] = [];

    // Precompute Wild Swing eligibility & memoize oFromWs=true payoff vectors per topLegalKey
    const oppWsEligibleByKey = new Map<string, boolean>();
    const createOppCard = (globals.Engine as unknown as {
      createCardInstance: (charKey: string, key: string) => Layer2CardInstance;
    }).createCardInstance;
    for (let i = 0; i < oppPool.size; i++) {
      const desc = oppPool.cards[i];
      if (desc.isFatality) {
        oppWsEligibleByKey.set(desc.key, false);
        continue;
      }
      const probe = createOppCard(oppP.characterKey, desc.key);
      const effCost = getEffectiveCardGaugeCost(baseEngine, oppP, probe);
      const legal =
        effCost <= oppGauge &&
        canAffordStrikeForceCost(baseEngine, oppP, probe) &&
        baseEngine.isValidStrikeCard(oppP, probe, { isInitiator: !actorInitiates });
      oppWsEligibleByKey.set(desc.key, legal);
    }
    const wsPayoffsByTopKey = new Map<string, number[]>();

    const oppHasCharged = !!oppP.chargedCard;
    const oppCharDef = globals.CHARACTERS ? globals.CHARACTERS[baseEngine.P(oppId).characterKey] : undefined;
    const chargeDist = Math.abs(baseEngine.P(actorId).pos - baseEngine.P(oppId).pos);
    for (let k = 0; k < K; k++) {
      const det = compiledBelief.sampleDeterminization(rng);
      let sampledChargedKey: string | undefined;
      const handCounts = new Map<string, number>();
      if (oppHasCharged && det.handKeys.length > 0) {
        const chargedIdx = sampleWeightedChargedIndex(det.handKeys, oppCharDef, oppGauge, rng, chargeDist);
        sampledChargedKey = det.handKeys[chargedIdx];
        for (let i = 0; i < det.handKeys.length; i++) {
          if (i === chargedIdx) continue;
          const hk = det.handKeys[i];
          handCounts.set(hk, (handCounts.get(hk) || 0) + 1);
        }
      } else {
        for (const hk of det.handKeys) {
          handCounts.set(hk, (handCounts.get(hk) || 0) + 1);
        }
      }

      const legalColIndices: number[] = [];
      for (let j = 0; j < M; j++) {
        const oa = oppActions[j];
        if (oa.kind === 'wild_swing') {
          legalColIndices.push(j);
        } else if (oa.fromChargedCard) {
          if (oa.cardKey && oa.cardKey === sampledChargedKey) {
            if (oa.kind === 'single') {
              legalColIndices.push(j);
            } else if (oa.kind === 'ex' && (handCounts.get(oa.cardKey) || 0) >= 1) {
              legalColIndices.push(j);
            }
          }
        } else if (oa.cardKey) {
          const cnt = handCounts.get(oa.cardKey) || 0;
          if ((oa.kind === 'single' && cnt >= 1) || (oa.kind === 'ex' && cnt >= 2)) {
            legalColIndices.push(j);
          }
        }
      }
      if (legalColIndices.length === 0 && wildSwingIndex >= 0) {
        legalColIndices.push(wildSwingIndex);
      }
      if (legalColIndices.length === 0) {
        for (let j = 0; j < M; j++) legalColIndices.push(j);
      }

      // Compute type-conditioned Wild Swing expectation over det.deckTopToBottomKeys using oFromWs=true
      let wsPayoffs: number[] | null = null;
      if (wildSwingIndex >= 0 && det.deckTopToBottomKeys.length > 0) {
        // First legal card from top of determinized deck is the exact Wild Swing card for type k
        let topLegalKey: string | null = null;
        let invalidFlipsCount = 0;
        for (const dk of det.deckTopToBottomKeys) {
          if (oppWsEligibleByKey.get(dk)) {
            topLegalKey = dk;
            break;
          }
          invalidFlipsCount++;
        }
        if (topLegalKey) {
          let cachedRow = wsPayoffsByTopKey.get(topLegalKey);
          if (!cachedRow) {
            cachedRow = new Array<number>(keptRowIndices.length);
            const wsOppAction = singleActionOf(topLegalKey);
            for (let ri = 0; ri < keptRowIndices.length; ri++) {
              const origRow = keptRowIndices[ri];
              cachedRow[ri] = evalActorVsConcreteOpp(actorActions[origRow], wsOppAction, true);
            }
            wsPayoffsByTopKey.set(topLegalKey, cachedRow);
          }
          const millBonus = invalidFlipsCount > 0 ? invalidFlipsCount * 0.30 : 0;
          wsPayoffs = millBonus > 0
            ? cachedRow.map((v) => (Math.abs(v) < 5_000 ? v + millBonus : v))
            : cachedRow;
        }
      }

      types.push({
        legalColIndices,
        wildSwingColIndex: wildSwingIndex,
        wildSwingPayoffs: wsPayoffs,
      });
    }

    const res = solveHarsanyiCfrPlus(reducedPayoffs, types, {
      maxIterations: effMaxIterations ?? 250,
      exploitabilityTol: opts.exploitabilityTol ?? 1e-3,
      exploitLambda: opts.exploitLambda ?? 0,
      oppPrior: oppPriorVec,
      pruneEpsilon: pruneEps,
    });
    reducedStrategy = res.probabilities;
    oppStrategy = res.opponentProbabilities;
    gameValue = res.value;
    exploitability = res.exploitability;
    iterations = res.iterations;
  }

  // Map reduced strategy back onto full actorActions array
  const fullStrategy = new Array<number>(N).fill(0);
  for (let ri = 0; ri < keptRowIndices.length; ri++) {
    fullStrategy[keptRowIndices[ri]] = reducedStrategy[ri];
  }

  const entries: EquilibriumActionEntry[] = actorActions.map((action, i) => {
    let ev = 0;
    for (let j = 0; j < M; j++) {
      ev += payoffs[i][j] * (oppStrategy[j] || 0);
    }
    return { action, probability: fullStrategy[i], expectedValue: ev };
  });

  const silentClean = baseEngine.silent === true && baseEngine.log.length === 0 && baseEngine.events.length === 0;
  const eqBase: Omit<EquilibriumResult, 'chosenAction' | 'chosenIndex' | 'cacheHit'> = {
    mode,
    actorId,
    initiatorId,
    actions: actorActions,
    strategy: fullStrategy,
    entries,
    opponentActions: oppActions,
    opponentStrategy: oppStrategy,
    gameValue,
    normalizedValue: evaluateNormalizedUtility(gameValue),
    exploitability,
    iterations,
    prunedRowCount: prunedCount,
    cellEvalCount,
    cellCacheHits,
    silentClean,
  };
  cache.setEquilibrium(eqCacheKey, eqBase);

  const chosenIndex = selectActionIndexForTier(actorActions, entries, fullStrategy);
  return {
    ...eqBase,
    chosenIndex,
    chosenAction: actorActions[chosenIndex],
    cacheHit: false,
  };
}

/**
 * Prior weight for a candidate Charged Card key given its descriptor, opponent Gauge,
 * and optional current Range (reflecting Balrog's Charge picker reach/affordability biases).
 */
export function getChargedCardPriorWeight(
  cardKey: string,
  spec: Record<string, any> | undefined,
  oppGauge: number,
  dist?: number,
): number {
  if (cardKey === 'block' || cardKey === 'gg_block') return 0.05;
  if (!spec) return 0.15;
  if (spec.alwaysMiss) return 0.05;
  if (spec.type === 'ultra' && (Number(spec.gaugeCost) || 0) > oppGauge) return 0.05;
  let w = spec.hooks && spec.hooks.fromChargedCardStatMods ? 3.0 : 1.8;
  if (dist != null && Array.isArray(spec.range)) {
    const minR = Number(spec.range[0]) || 1;
    const effMax = (Number(spec.range[1]) || 1) + getCardBeforeMoveAmount(spec as Layer2CardInstance);
    if (dist >= minR && dist <= effMax) w *= 1.45;
    else if (dist > effMax + 1) w *= 0.35;
  }
  return w;
}

/**
 * Samples which card in a determinized hand pool is the opponent's hidden
 * face-down Charged Card, weighting Specials/Ultras (and `fromChargedCardStatMods`
 * cards, conditioned on current Range) higher than Normals and heavily down-weighting Block / unaffordable Ultras.
 */
export function sampleWeightedChargedIndex(
  handKeys: readonly string[],
  charDef: Record<string, any> | undefined,
  oppGauge: number,
  rng: () => number,
  dist?: number,
): number {
  if (handKeys.length <= 1) return 0;
  const specMap = new Map<string, Record<string, any>>();
  if (charDef && Array.isArray(charDef.specials)) {
    for (const s of charDef.specials) {
      if (s && s.key) specMap.set(s.key, s);
    }
  }
  let total = 0;
  const weights = new Array<number>(handKeys.length);
  for (let i = 0; i < handKeys.length; i++) {
    const hk = handKeys[i];
    const w = getChargedCardPriorWeight(hk, specMap.get(hk), oppGauge, dist);
    weights[i] = w;
    total += w;
  }
  if (total <= 0) return Math.floor(rng() * handKeys.length);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}
