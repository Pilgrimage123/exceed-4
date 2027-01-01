/**
 * Exceed Fighting System — Layer 2: Shared Deterministic Strike Yield Micro-Policy
 *
 * Unifies all `*resolveStrikeSteps` generator yields under ONE deterministic,
 * zero-coin-flip micro-policy evaluated on Phi_0(s'):
 *   1. optional_retreat
 *   2. grasp_move
 *   3. block_force
 *   4. optional_force_spend_pow
 *   5. optional_gauge_spend
 *   6. hadoken_recycle
 *   7. sustain_choice
 *   8. sustain_choice_paid
 *   9. place_eddie (Zato-1 Normals After)
 *  10. may_exceed_choice (Leo Whitefang Stun Exceed)
 *  11. named_choice_effect (Millia, Chipp, Platinum, Happy Chaos)
 *
 * Used identically inside headless Layer 2 matrix cells and live Enemy CPU prompts.
 */

import {
  canCardReachWithWindChoice,
  computeAdvanceAsFarPullDistance,
  countHelpfulOwnBoosts,
  getBoostEffectSummary,
  isPullScalingAdvanceAsFarCard,
} from '../calibration/features.ts';
import { canCardReachAtDist, evaluatePostStrikeState, scoreContinuousBoostCard } from './evaluator.ts';
import { evaluateRelativePosition } from './position-kernel.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  StrikeYieldRequest,
} from './types.ts';

function scoreYieldOnForwardClone(
  engine: Layer2EngineInstance,
  playerId: 'p1' | 'p2',
  charactersMap: Record<string, any> | undefined,
  mutateFn: (sim: Layer2EngineInstance, simPlayer: Layer2EnginePlayer, simOpp: Layer2EnginePlayer) => void,
): number | null {
  if (typeof engine.cloneForSearch !== 'function') return null;
  try {
    const sim = engine.cloneForSearch({ seed: 1 });
    const simP = sim.P(playerId);
    const simOpp = sim.P(sim.other(playerId));
    mutateFn(sim, simP, simOpp);
    return evaluatePostStrikeState(sim, playerId, sim.active, charactersMap);
  } catch {
    return null;
  }
}

function effectiveGaugeCost(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  if (!card || (card.type !== 'ultra' && !card.isFatality && card.type !== 'fatality')) return 0;
  if (charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player)) return 0;
  if (charDef && typeof charDef.ultraCostAdjust === 'function' && card.type === 'ultra') {
    const adj = charDef.ultraCostAdjust(player, card);
    if (adj != null) return Math.max(0, Number(adj) || 0);
  }
  return card.gaugeCost || 0;
}

function cardRetentionCost(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  dist: number,
  inHand: boolean,
  pairCounts: Map<string, number>,
  charDef: Record<string, any> | undefined,
): number {
  const fv = card.type === 'ultra' ? 2 : 1;
  if (!inHand) {
    // Protect Continuous Boosts in Gauge for armory fighters (e.g., Jack-O)
    const isArmoryBoost = !!(charDef && charDef.gaugeIsBoostArmory && card.boost && card.boost.continuous);
    return (fv === 2 ? 1.35 : 0.85) + (isArmoryBoost ? 1.25 : 0);
  }
  let score = 0.7 + 0.14 * (card.pow || 0) + 0.08 * (card.spd || 0);
  if (canCardReachAtDist(card, dist, player, opponent, charDef)) {
    score += 0.55;
  }
  if ((pairCounts.get(card.key) || 0) >= 2 && !card.alwaysMiss) {
    score += 0.6;
  }
  if (card.type === 'ultra') {
    if (charDef && charDef.sealsUltras) {
      // Keep Ultras in hand to Seal on Hit for +1 POW + Advantage
      score += 1.05;
    } else {
      score += effectiveGaugeCost(card, player, charDef) <= player.gauge.length ? 0.9 : -0.15;
    }
  }
  if (card.alwaysMiss) {
    score -= 0.25;
  }
  return score;
}

function scoreBoostReachImpact(
  boostCard: Layer2CardInstance | null | undefined,
  dist: number,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  const b = boostCard && (boostCard.boost as Record<string, any> | undefined);
  if (!b || !((b.rangeMinBonus || 0) > 0 || (b.grantsBeforeRetreat || 0) > 0)) return 0;
  if (!Array.isArray(player.hand) || player.hand.length === 0) return 0;
  const gaugeCount = player.gauge ? player.gauge.length : 0;
  const baseBoosts = player.boostsInPlay.filter((e) => e && e.card && e.card.uid !== boostCard!.uid);
  const withoutPlayer: Layer2EnginePlayer = { ...player, boostsInPlay: baseBoosts };
  const withPlayer: Layer2EnginePlayer = { ...player, boostsInPlay: [...baseBoosts, { card: boostCard! }] };
  let withoutReach = 0;
  let withReach = 0;
  for (let i = 0; i < player.hand.length; i++) {
    const c = player.hand[i];
    if (!c || c.alwaysMiss || effectiveGaugeCost(c, player, charDef) > gaugeCount) continue;
    if (canCardReachAtDist(c, dist, withoutPlayer, opp, charDef)) withoutReach++;
    if (canCardReachAtDist(c, dist, withPlayer, opp, charDef)) withReach++;
  }
  if (withoutReach > 0 && withReach === 0) return -2.25;
  if (withReach < withoutReach) return -0.75 * (withoutReach - withReach);
  if (withoutReach === 0 && withReach > 0) return 0.25;
  return 0;
}

function remainingCombatValueForDiscardBoost(card: Layer2CardInstance | null | undefined): number {
  const b = card && (card.boost as Record<string, any> | undefined);
  if (!b) return 0;
  const mods = b.statMods || {};
  const grdMod = mods.grd || 0;
  let v = 0.45 * (mods.pow || 0) + 0.35 * (mods.arm || 0) + (grdMod >= 0 ? 0.2 : 0.12) * grdMod;
  if (b.opponentPowMod) v -= 0.48 * b.opponentPowMod;
  if (b.stunImmune) v += 0.8;
  if (b.ignoreArmor) v += 0.65;
  if (b.ignoreGuard) v += 0.55;
  if (b.forcesOpponentWildSwingOnInitiate) v += 1.1;
  if (b.doublePositivePowBonuses) v += 1.15;
  if (b.hitChoice === 'draw_or_advantage') v += 0.65;
  if (typeof b.onHit === 'function') v += 0.45;
  if (typeof b.onEndOfStrike === 'function') v += 0.45;
  if (typeof b.onCleanupIfWasHit === 'function') v += 0.65;
  if (b.toGaugeIfHitThisStrike || b.toGaugeIfWasHitThisStrike || b.toGaugeAfterStrike) v += 0.25;
  return v;
}

/**
 * Picks lowest-retention-cost Force UIDs achieving >= `needForce` across Hand & Gauge,
 * preserving live in-range cards, EX pairs, Boost Armory Gauge, and Exceed Gauge floor when possible.
 */
export function selectCheapestForceUids(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  needForce: number,
  charactersMap?: Record<string, any>,
): { uids: string[]; totalForce: number; opportunityCost: number } {
  if (needForce <= 0) return { uids: [], totalForce: 0, opportunityCost: 0 };
  const dist = Math.abs(player.pos - opponent.pos);
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const pairCounts = new Map<string, number>();
  for (const c of player.hand) {
    pairCounts.set(c.key, (pairCounts.get(c.key) || 0) + 1);
  }
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const protectGauge = !player.exceeded && exceedCost > 0 && player.gauge.length <= exceedCost;

  interface Candidate {
    uid: string;
    fv: number;
    cost: number;
    costPerForce: number;
  }

  const candidates: Candidate[] = [];
  for (const c of player.hand) {
    if (c.isFatality || c.type === 'fatality') continue;
    const fv = engine.forceValueOfCard(c);
    if (fv <= 0) continue;
    const cost = cardRetentionCost(c, player, opponent, dist, true, pairCounts, charDef);
    candidates.push({ uid: c.uid, fv, cost, costPerForce: cost / fv });
  }
  for (const c of player.gauge) {
    if (c.isFatality || c.type === 'fatality') continue;
    const fv = engine.forceValueOfCard(c);
    if (fv <= 0) continue;
    const baseCost = cardRetentionCost(c, player, opponent, dist, false, pairCounts, charDef);
    const cost = protectGauge ? baseCost + 1.15 : baseCost;
    candidates.push({ uid: c.uid, fv, cost, costPerForce: cost / fv });
  }

  candidates.sort((a, b) => a.costPerForce - b.costPerForce || a.fv - b.fv || a.uid.localeCompare(b.uid));

  const picked: string[] = [];
  let forceSum = 0;
  let oppCost = 0;
  // Pass 1: exact fit without overspending 2-Force Ultras on a 1-Force remainder when 1-Force exists
  for (const cand of candidates) {
    if (forceSum + cand.fv > needForce) continue;
    picked.push(cand.uid);
    forceSum += cand.fv;
    oppCost += cand.cost;
    if (forceSum >= needForce) break;
  }
  // Pass 2: allow minimum overshoot if exact fit wasn't possible
  if (forceSum < needForce) {
    const used = new Set(picked);
    for (const cand of candidates) {
      if (used.has(cand.uid)) continue;
      picked.push(cand.uid);
      used.add(cand.uid);
      forceSum += cand.fv;
      oppCost += cand.cost;
      if (forceSum >= needForce) break;
    }
  }
  return { uids: picked, totalForce: forceSum, opportunityCost: oppCost };
}

function scoreBoardPosition(
  myPos: number,
  oppPos: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
): number {
  const myChar = charactersMap ? charactersMap[player.characterKey] : undefined;
  const oppChar = charactersMap ? charactersMap[opponent.characterKey] : undefined;
  return evaluateRelativePosition(myPos, oppPos, player, opponent, myChar, oppChar);
}

function simulateSelfMove(
  myPos: number,
  oppPos: number,
  direction: 'advance' | 'retreat',
  amount: number,
): number {
  let pos = myPos;
  const towardStep = oppPos > myPos ? 1 : -1;
  const stepDir = direction === 'advance' ? towardStep : -towardStep;
  for (let i = 0; i < amount; i++) {
    let next = pos + stepDir;
    if (direction === 'advance' && next === oppPos) {
      next += stepDir;
    }
    if (next < 0 || next > 8) break;
    if (next === oppPos) break;
    pos = next;
  }
  return pos;
}

function simulateClose(
  myPos: number,
  oppPos: number,
  amount: number,
): number {
  const dist = Math.abs(oppPos - myPos);
  if (dist <= 1 || amount <= 0) return myPos;
  const towardStep = oppPos > myPos ? 1 : -1;
  const actual = Math.min(amount, dist - 1);
  return Math.max(0, Math.min(8, myPos + towardStep * actual));
}

function simulatePushTarget(
  defenderPos: number,
  attackerPos: number,
  direction: 'advance' | 'retreat',
  amount: number,
): number {
  // 'advance' = pull defender toward attacker (passing through attacker if enough steps)
  // 'retreat' = push defender away from attacker
  let pos = defenderPos;
  const towardStep = defenderPos > attackerPos ? -1 : 1;
  const stepDir = direction === 'advance' ? towardStep : -towardStep;
  for (let i = 0; i < amount; i++) {
    let next = pos + stepDir;
    if (next === attackerPos) {
      next += stepDir;
    }
    if (next < 0 || next > 8) break;
    pos = next;
  }
  return pos;
}

function scoreEddieSpace(
  space: number,
  player: Layer2EnginePlayer,
  oppPos: number,
  gaugeCount: number,
): number {
  const eddieDist = Math.abs(space - oppPos);
  const keyCounts = new Map<string, number>();
  for (const c of player.hand) {
    if (c && c.type !== 'normal') keyCounts.set(c.key, (keyCounts.get(c.key) || 0) + 1);
  }

  let score = 0;
  let matchingSpecials = 0;
  for (const c of player.hand) {
    if (!c || c.type === 'normal' || c.alwaysMiss || !c.range) continue;
    if (c.key === 'zato_invite_hell') continue;
    const affordable = (c.gaugeCost || 0) <= gaugeCount;
    if (eddieDist >= c.range[0] && eddieDist <= c.range[1]) {
      matchingSpecials++;
      let cardVal = 1.45 + 0.18 * (c.pow || 0) + 0.12 * (c.spd || 0);
      if (c.type === 'ultra') cardVal += affordable ? 0.85 : -0.7;
      if ((keyCounts.get(c.key) || 0) >= 2 && affordable) cardVal += 0.45;
      if ((c as Record<string, any>).keepsEddieOnCleanup) cardVal += 0.35;
      score += affordable ? cardVal : cardVal * 0.35;
    }
  }

  // Baseline puppet pressure even when holding mostly Normals: Range 1-2 covers most Specials on future draws
  if (eddieDist === 1 || eddieDist === 2) score += 0.95;
  else if (eddieDist === 0 || eddieDist === 3) score += 0.55;
  else score -= 0.15 * (eddieDist - 3);

  // Slight tie-breaker favoring central puppet coverage (harder for opponent to escape)
  score += 0.12 * (1 - Math.abs(space - 4) / 4);
  if (matchingSpecials > 0) score += 0.35;
  return score;
}

/**
 * Shared deterministic micro-policy for all `*resolveStrikeSteps` generator yields.
 * Never consumes randomness — guaranteed 100% deterministic for reproducible matrix cells
 * and identical behavior between headless search and live Enemy CPU prompts.
 */
export function resolveStrikeYield(
  engine: Layer2EngineInstance,
  req: StrikeYieldRequest,
  charactersMap?: Record<string, any>,
  lookaheadDepth = 0,
): unknown {
  const player = engine.P(req.playerId);
  const opp = engine.P(engine.other(req.playerId));
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const canClone = lookaheadDepth === 0 && typeof engine.cloneForSearch === 'function';

  switch (req.type) {
    case 'optional_retreat': {
      const amt = req.amount || 1;
      const engAny = engine as Record<string, any>;
      const effAmt = typeof engAny.cappedSelfMove === 'function'
        ? (Number(engAny.cappedSelfMove(player, amt, true)) || 0)
        : amt;
      if (effAmt <= 0) return false;
      const retDir = player.pos <= opp.pos ? -1 : 1;
      const newPos = Math.max(0, Math.min(8, player.pos + retDir * effAmt));
      const curDist = Math.abs(player.pos - opp.pos);
      const newDist = Math.abs(newPos - opp.pos);

      const reqAny = req as unknown as Record<string, any>;
      let matchedBeforeCard: any = null;
      if (charDef && !Array.isArray(reqAny.cardRange)) {
        const allCards = [...(charDef.normals || []), ...(charDef.specials || [])];
        matchedBeforeCard = allCards.find((c: any) =>
          c && c.hooks && c.hooks.optionalRetreat &&
          ((reqAny.cardKey && c.key === reqAny.cardKey) || (req.cardName && c.name === req.cardName)),
        ) || null;
      }
      const hasCardRef = Boolean(reqAny.cardKey || req.cardName);
      const isBefore = reqAny.timing === 'before' || Array.isArray(reqAny.cardRange) || !!matchedBeforeCard || (!reqAny.timing && !hasCardRef);
      if (isBefore) {
        const hasEngineEffRange = Array.isArray(reqAny.cardRange) && reqAny.cardRange.length >= 2;
        const rawRange: [number, number] | null = hasEngineEffRange
          ? [Number(reqAny.cardRange[0]), Number(reqAny.cardRange[1])]
          : (matchedBeforeCard && Array.isArray(matchedBeforeCard.range)
              ? matchedBeforeCard.range
              : (!hasCardRef ? [2, 4] : null));
        if (rawRange) {
          let minR = rawRange[0];
          let maxR = rawRange[1];
          // Engine's req.cardRange is already getEffectiveRangeBand(...); only apply modifiers on raw card fallback
          if (!hasEngineEffRange) {
            for (const be of player.boostsInPlay) {
              const bb = be && be.card && be.card.boost;
              if (!bb) continue;
              if (bb.rangeMinBonus) minR += Number(bb.rangeMinBonus) || 0;
              if (bb.rangeMaxBonus) maxR += Number(bb.rangeMaxBonus) || 0;
            }
            const stAny = player.strikeState as Record<string, any> | undefined;
            if (stAny) {
              if (stAny.setOptionRangeMinBonus) minR += Number(stAny.setOptionRangeMinBonus) || 0;
              if (stAny.setOptionRangeBonus) maxR += Number(stAny.setOptionRangeBonus) || 0;
            }
            const cardObj = matchedBeforeCard || (charDef && reqAny.cardKey
              ? [...(charDef.normals || []), ...(charDef.specials || [])].find((c: any) => c && c.key === reqAny.cardKey)
              : undefined);
            if (cardObj && cardObj.type === 'normal' && charDef) {
              if (typeof charDef.normalsRangeMinBonus === 'function') minR += charDef.normalsRangeMinBonus(player) || 0;
              if (typeof charDef.normalsRangeBonus === 'function') maxR += charDef.normalsRangeBonus(player) || 0;
            }
            if (cardObj && charDef && typeof charDef.attackRangeBonus === 'function') {
              maxR += charDef.attackRangeBonus(player, cardObj) || 0;
            }
            minR = Math.max(rawRange[0] === 0 ? 0 : 1, minR);
          }
          const oppImm = (d: number) =>
            opp.boostsInPlay.some((b) => {
              const imm = b && b.card && b.card.boost && (b.card.boost as Record<string, any>).rangeImmuneRanges;
              return Array.isArray(imm) && imm.includes(d);
            });
          const curInBand = curDist >= minR && curDist <= maxR && !oppImm(curDist);
          const newInBand = newDist >= minR && newDist <= maxR && !oppImm(newDist);
          if (newInBand && !curInBand) return true;
          if (!newInBand && curInBand) return false;
        }
      }
      if (canClone) {
        const stayPhi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, () => {});
        const movePhi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, sp) => {
          sp.pos = newPos;
        });
        if (stayPhi !== null && movePhi !== null) return movePhi > stayPhi;
      }
      const curScore = scoreBoardPosition(player.pos, opp.pos, player, opp, charactersMap);
      const newScore = scoreBoardPosition(newPos, opp.pos, player, opp, charactersMap);
      return newScore > curScore;
    }

    case 'grasp_move': {
      const mMin = req.min != null ? req.min : 1;
      const mMax = req.max != null ? req.max : 2;
      const dirs: ('advance' | 'retreat')[] = req.forceDirection
        ? [req.forceDirection]
        : ['retreat', 'advance'];
      const charDef = charactersMap ? (charactersMap[player.characterKey] as Record<string, any> | undefined) : undefined;
      const pushDraw = Number(charDef?.pushDrawCards) || 0;
      const pushDrawAlreadyUsed = !!(player.strikeState as Record<string, any> | undefined)?.pushDrawTriggeredThisStrike;
      const edgeBurn = req.edgePushDamage != null
        ? req.edgePushDamage
        : ((charDef && typeof charDef.edgePushLifeLoss === 'number') ? charDef.edgePushLifeLoss : 0);
      const oppPushImmune = opp.strikeState?.focusActive ||
        opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.movementImmune));
      const thenPush = req.thenPush || 0;
      const oppHpSlope = 1.0 + 4.5 / (Math.max(1, opp.life) + 4.0);

      let bestDir: 'advance' | 'retreat' = dirs[0];
      let bestAmt = mMin;
      let bestScore = -Infinity;

      const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
      const hasPullScalingFollowup =
        !req.powPerPullSpace &&
        req.cardKey !== 'gyro_drive_smasher' &&
        Array.isArray(player.hand) &&
        player.hand.some(
          (hc) =>
            hc &&
            isPullScalingAdvanceAsFarCard(hc) &&
            effectiveGaugeCost(hc, player, charDef) <= gaugeCount,
        );
      const basePullNow = hasPullScalingFollowup
        ? computeAdvanceAsFarPullDistance(player.pos, opp.pos).actualMoved
        : 0;
      const isGyroPull = req.cardKey === 'gyro_drive_smasher';
      const activePullScale = req.powPerPullSpace ? Number(req.powPerPullSpace) : isGyroPull ? 1 : 0;

      for (const dir of dirs) {
        for (let amt = mMin; amt <= mMax; amt++) {
          let newOppPos = opp.pos;
          let triggersEdge = false;
          if (dir === 'retreat') {
            if (!oppPushImmune) {
              const pushDir = player.pos <= opp.pos ? 1 : -1;
              const rawPos = opp.pos + pushDir * amt;
              triggersEdge = rawPos < 0 || rawPos > 8;
              newOppPos = Math.max(0, Math.min(8, rawPos));
            }
          } else {
            newOppPos = oppPushImmune ? opp.pos : simulatePushTarget(opp.pos, player.pos, dir, amt);
          }
          const pulledMoved = Math.abs(newOppPos - opp.pos);
          if (thenPush > 0 && !oppPushImmune) {
            const postDir = player.pos <= newOppPos ? 1 : -1;
            const rawAfter = newOppPos + postDir * thenPush;
            if (rawAfter < 0 || rawAfter > 8) triggersEdge = true;
            newOppPos = Math.max(0, Math.min(8, rawAfter));
          }
          const actualMoved = Math.abs(newOppPos - opp.pos);
          let sc: number | null = canClone
            ? scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, _sp, so) => {
                so.pos = newOppPos;
              })
            : null;
          if (sc === null) {
            sc = scoreBoardPosition(player.pos, newOppPos, player, opp, charactersMap);
          }
          if ((req as unknown as Record<string, any>).timing === 'before' && Array.isArray((req as unknown as Record<string, any>).cardRange)) {
            // Engine passes getEffectiveRangeBand(...) in req.cardRange; also check opponent rangeImmuneRanges
            const effR = (req as unknown as Record<string, any>).cardRange as [number, number];
            const minR = Number(effR[0]);
            const maxR = Number(effR[1]);
            const newDist = Math.abs(player.pos - newOppPos);
            const oppImm = opp.boostsInPlay.some((b) => {
              const imm = b && b.card && b.card.boost && (b.card.boost as Record<string, any>).rangeImmuneRanges;
              return Array.isArray(imm) && imm.includes(newDist);
            });
            if (newDist >= minR && newDist <= maxR && !oppImm) {
              sc += 10;
            }
          }
          if (triggersEdge && edgeBurn > 0) {
            sc += edgeBurn >= opp.life ? 10_000 : Math.min(edgeBurn, opp.life) * oppHpSlope;
          }
          if (dir === 'retreat' && pushDraw > 0 && !oppPushImmune && !pushDrawAlreadyUsed) {
            if (player.reshuffleUsed && player.deck.length <= 1) {
              sc -= 8.0;
            } else {
              sc += (player.hand.length <= 5 ? 1.35 : 0.65) * pushDraw;
            }
          }
          if (activePullScale > 0 && dir === 'advance') {
            const bonusPow = activePullScale * (req.powPerPullSpace ? pulledMoved : actualMoved);
            if (isGyroPull) {
              const oppArm =
                Number((opp.strikeState as Record<string, any> | undefined)?.arm) ||
                opp.boostsInPlay.reduce((s, b) => s + (Number(b.card?.boost?.statMods?.arm) || 0), 0);
              const basePow = 5 + (player.exceeded && player.strikeState?.sideSwapped ? 1 : 0);
              const estTotalDmg = basePow + bonusPow - Math.max(0, oppArm);
              if (estTotalDmg >= opp.life) {
                sc += 10_000;
              } else {
                sc += Math.max(1.2, oppHpSlope) * bonusPow;
              }
            } else {
              sc += bonusPow;
            }
          } else if (hasPullScalingFollowup) {
            const nextPull = computeAdvanceAsFarPullDistance(player.pos, newOppPos).actualMoved;
            sc += (nextPull - basePullNow) * 0.32;
          }
          if (sc > bestScore + 1e-9) {
            bestScore = sc;
            bestDir = dir;
            bestAmt = amt;
          }
        }
      }
      return { direction: bestDir, amount: bestAmt };
    }

    case 'block_force': {
      // Block / GG Block reactive Force-for-Armor: +2 ARM per Force spent
      const maxForce = req.maxForce || 0;
      if (maxForce <= 0 || req.ignoreArmor) {
        return { uids: [] };
      }
      const rawPow = req.attackerPow || 0;
      const baseArm = req.defenderArmBase || 0;
      const grd = req.defenderGuard || 0;
      const baseDmg = Math.max(0, rawPow - baseArm);
      if (baseDmg <= 0) return { uids: [] };

      const life = Math.max(1, player.life);
      const hpSlope = 1.0 + 4.5 / (life + 4.0);
      let bestForce = 0;
      let bestNet = -Infinity;
      let bestUids: string[] = [];

      const capForce = Math.min(maxForce, Math.ceil(baseDmg / 2));
      for (let f = 0; f <= capForce; f++) {
        const dmgAfter = Math.max(0, rawPow - (baseArm + 2 * f));
        const lethalPenalty = dmgAfter >= life ? -10_000 : 0;
        const stunPenalty = dmgAfter > grd ? -1.8 : 0;
        const hpTerm = -dmgAfter * hpSlope;
        const { uids, opportunityCost } = selectCheapestForceUids(engine, player, opp, f, charactersMap);
        let handSpent = 0;
        if (f > 0 && uids.length > 0) {
          const paidSet = new Set(uids);
          for (let hi = 0; hi < player.hand.length; hi++) {
            if (paidSet.has(player.hand[hi].uid)) handSpent++;
          }
        }
        const remHand = player.hand.length - handSpent;
        const starvationPenalty =
          baseDmg < life && dmgAfter < life
            ? (remHand === 0 ? 1.45 : remHand === 1 ? 0.35 : 0)
            : 0;
        const net = lethalPenalty + stunPenalty + hpTerm - opportunityCost - starvationPenalty;
        if (net > bestNet + 1e-9) {
          bestNet = net;
          bestForce = f;
          bestUids = uids;
        }
      }
      return bestForce > 0 ? { uids: bestUids } : { uids: [] };
    }

    case 'optional_kunai_spend': {
      const reqAny = req as unknown as Record<string, any>;
      const maxSpend = reqAny.max || 0;
      if (maxSpend <= 0) return { amount: 0 };
      if (reqAny.timing === 'before') {
        const dist = typeof reqAny.dist === 'number' ? reqAny.dist : Math.abs(player.pos - opp.pos);
        const minR = Array.isArray(reqAny.cardRange) ? reqAny.cardRange[0] : 1;
        const maxR = Array.isArray(reqAny.cardRange) ? reqAny.cardRange[1] : 1;
        const rangePer = Number(reqAny.rangeMaxPer) || 0;
        if (dist < minR) return { amount: 0 };
        let minForRange = 0;
        if (dist > maxR) {
          if (rangePer <= 0 || dist > maxR + maxSpend * rangePer) return { amount: 0 };
          minForRange = Math.ceil((dist - maxR) / rangePer);
        }
        const powPer = Number(reqAny.powPer) || 0;
        if (powPer <= 0) return { amount: minForRange };
        const curPow = Number(reqAny.currentPow) || 0;
        const defArm = Number(reqAny.defenderArm) || 0;
        const defGrd = Number(reqAny.defenderGrd) || 0;
        const defLife = Math.max(1, Number(reqAny.defenderLife) || opp.life);
        const stunImmune = !!reqAny.defenderStunImmune;
        const isFirst = !!reqAny.isFirstActivation;
        const oppHpSlope = 1.0 + 4.5 / (defLife + 4.0);
        let best = minForRange;
        let bestNet = -Infinity;
        for (let k = minForRange; k <= maxSpend; k++) {
          const dealt = Math.max(0, curPow + k * powPer - defArm);
          const lethalBonus = dealt >= defLife ? 10_000 : 0;
          const stunBonus = isFirst && !stunImmune && dealt > defGrd ? 2.6 : 0;
          const net = lethalBonus + stunBonus + Math.min(dealt, defLife) * oppHpSlope - k * 0.55;
          if (net > bestNet + 1e-9) {
            bestNet = net;
            best = k;
          }
        }
        return { amount: best };
      }
      if (reqAny.timing === 'hit') {
        const defLife = Number(reqAny.defenderLife ?? opp.life);
        if (defLife <= 0) return { amount: 0 };
        if (reqAny.grantsAdvantage) return { amount: 1 };
        const lifeLossPer = Number(reqAny.lifeLossPer) || 0;
        if (lifeLossPer > 0) {
          const needLethal = Math.ceil(defLife / lifeLossPer);
          if (needLethal <= maxSpend) return { amount: needLethal };
          return { amount: maxSpend };
        }
      }
      return { amount: 0 };
    }

    case 'optional_force_spend_pow': {
      // C. Viper Temple Massage / Thunder Knuckle, Blanka Wild Fang, E. Honda Hundred Hand Slap
      if (req.timing === 'before' && req.inRange === false) return { uids: [], amount: 0 };
      const maxSpend = req.max || 0;
      if (maxSpend <= 0) return { uids: [], amount: 0 };
      const currentPow = req.currentPow || 0;
      const powPerForce = req.powPerForce || 1;
      const drawPerForce = Number((req as unknown as Record<string, any>).drawPerForce) || 0;
      const pushPerForce = req.pushPerForce || 0;
      const edgeBurn = (pushPerForce > 0 && req.edgePushDamage) ? req.edgePushDamage : 0;
      const oppPushImmune = opp.strikeState?.focusActive ||
        opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.movementImmune));
      const pushDir = player.pos <= opp.pos ? 1 : -1;
      const defArm = req.defenderArm || 0;
      const defGrd = req.defenderGrd || 0;
      const defLife = Math.max(1, req.defenderLife || opp.life);
      const stunImmune = !!req.defenderStunImmune;
      const isFirst = !!req.isFirstActivation;
      const oppHpSlope = 1.0 + 4.5 / (defLife + 4.0);

      let bestSpend = 0;
      let bestUids: string[] = [];
      let bestNet = -Infinity;

      const oppCharDefPow = charactersMap ? charactersMap[opp.characterKey] : undefined;
      const stunPayoff = Number(charDef?.stunGatedPayoff) || 0;
      const oppIsR1Brawler = !!(
        oppCharDefPow &&
        ((oppCharDefPow.extraCriticalStatsIfOpponentAtRange1 && opp.gauge.length >= 1) || oppCharDefPow.rangeConditionalStatBonus)
      );
      const curPowDist = Math.abs(player.pos - opp.pos);

      for (let f = 0; f <= maxSpend; f++) {
        const dealt = Math.max(0, currentPow + f * powPerForce - defArm);
        let wallLoss = 0;
        if (edgeBurn > 0 && !oppPushImmune) {
          const rawPos = opp.pos + pushDir * (1 + f * pushPerForce);
          if (rawPos < 0 || rawPos > 8) wallLoss = edgeBurn;
        }
        const totalOppLoss = dealt + wallLoss;
        const lethalBonus = totalOppLoss >= defLife ? 10_000 : 0;
        const effGrd = (req as unknown as Record<string, any>).ignoreGuard ? 0 : defGrd;
        const stunBonus = isFirst && !stunImmune && dealt > effGrd
          ? 2.6 + (player.exceeded ? 1.4 : 0.75) * stunPayoff
          : 0;
        const pushEscapeBonus = pushPerForce > 0 && !oppPushImmune && oppIsR1Brawler && curPowDist === 1 && f >= 1 ? 0.45 : 0;
        const dmgVal = Math.min(totalOppLoss, defLife) * oppHpSlope;
        const drawSafe = !(player.reshuffleUsed && player.deck.length <= 2);
        const drawVal = drawPerForce > 0 ? (drawSafe ? f * drawPerForce * 1.15 : -f * drawPerForce * 4.0) : 0;
        const { uids, opportunityCost } = selectCheapestForceUids(engine, player, opp, f, charactersMap);
        if (f > 0 && uids.length === 0) continue;
        const net = lethalBonus + stunBonus + pushEscapeBonus + dmgVal + drawVal - opportunityCost;
        if (net > bestNet + 1e-9) {
          bestNet = net;
          bestSpend = f;
          bestUids = uids;
        }
      }
      return { uids: bestUids, amount: bestSpend };
    }

    case 'optional_gauge_spend': {
      // Axl Bomber: Hit -> may spend N Gauge for Advantage
      const amt = req.amount || 1;
      const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
      if (gauge < amt) return false;
      const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
      const breaksExceed = !player.exceeded && exceedCost > 0 && gauge >= exceedCost && gauge - amt < exceedCost;
      const gaugeCostVal = amt * 0.65 + (breaksExceed ? 0.95 : 0);
      const advBenefit = req.grantsAdvantage ? 1.55 + (opp.life <= 8 ? 0.7 : 0) : 0.6;
      return advBenefit > gaugeCostVal;
    }

    case 'gauge_spend_scaling': {
      // Declarative Before scaling Gauge spend (e.g., Iron Tager Ultras, Hakumen Guren Boost):
      const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
      const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
      const maxSpend = Math.max(0, Math.min(Number(req.max) || 0, gauge));
      if (maxSpend === 0) return 0;
      const isMoveEffect = req.effect === 'pull' || req.effect === 'close' || req.effect === 'advance';
      const powPerGaugeRaw = Number(req.powPerGauge) || 0;
      if (!isMoveEffect && powPerGaugeRaw > 0) {
        const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
        const hasFreeGaugeExceed = !!(charDef && typeof charDef.gaugeCostsFree === 'function');
        if (player.exceeded) {
          return Math.min(maxSpend, opp.life <= 12 ? maxSpend : Math.max(1, Math.min(2, maxSpend)));
        }
        if (opp.life <= 9) return maxSpend;
        if (gauge > exceedCost) return Math.min(maxSpend, gauge - exceedCost);
        if (exceedCost >= 6 && !hasFreeGaugeExceed && gauge >= 3 && opp.life <= 12) return 1;
        return 0;
      }
      if (req.effect === 'pull') {
        const oppMoveImmune = !!(
          opp.strikeState?.focusActive ||
          opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.movementImmune))
        );
        if (oppMoveImmune) return 0;
      } else if (req.effect === 'close' || req.effect === 'advance') {
        const selfLocked = opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.opponentCannotMove));
        if (selfLocked) return 0;
      }
      const perGauge = Math.max(1, Number(req.perGauge) || 1);
      const cardDef = charDef && Array.isArray(charDef.specials)
        ? charDef.specials.find((c: any) => c && c.key === req.cardKey)
        : undefined;
      const cardRange = cardDef && Array.isArray(cardDef.range) ? cardDef.range : null;
      if (!cardRange) return 0;
      let rangeMaxBonus = Number(player.strikeState && (player.strikeState as Record<string, any>).setOptionRangeBonus) || 0;
      for (const b of player.boostsInPlay) {
        if (b && b.card && b.card.boost && b.card.boost.rangeMaxBonus) {
          rangeMaxBonus += Number(b.card.boost.rangeMaxBonus) || 0;
        }
      }
      const minR = cardRange[0];
      const maxR = cardRange[1] + rangeMaxBonus;
      const curDist = Math.abs(player.pos - opp.pos);
      const powPerGauge = Math.max(0, Number(req.powPerGauge) || 0);
      if (curDist >= minR && curDist <= maxR) {
        if (powPerGauge > 0 && cardDef) {
          const basePow = (cardDef.pow || 0);
          if (basePow < opp.life) {
            for (let spend = 1; spend <= maxSpend; spend++) {
              const moveAmt = spend * perGauge;
              const postDist =
                req.effect === 'advance'
                  ? (moveAmt < curDist ? curDist - moveAmt : Math.max(1, 1 + moveAmt - curDist))
                  : Math.max(1, curDist - moveAmt);
              if (postDist >= minR && postDist <= maxR && basePow + spend * powPerGauge >= opp.life) {
                return spend;
              }
            }
          }
        }
        return 0;
      }
      for (let spend = 1; spend <= maxSpend; spend++) {
        const moveAmt = spend * perGauge;
        const postDist =
          req.effect === 'advance'
            ? (moveAmt < curDist ? curDist - moveAmt : Math.max(1, 1 + moveAmt - curDist))
            : Math.max(1, curDist - moveAmt);
        if (postDist >= minR && postDist <= maxR) return spend;
      }
      return 0;
    }

    case 'hadoken_recycle': {
      // Ryu Hadoken After: if hit, return Hadoken to top of deck and move top discard to Gauge.
      const discardCount = req.discardCount != null ? req.discardCount : player.discard.length;
      if (player.reshuffleUsed && player.deck.length <= 4) return true;
      if (discardCount >= 1) return true;
      const dist = Math.abs(player.pos - opp.pos);
      return dist >= 3 && player.deck.length <= 6;
    }

    case 'sustain_choice': {
      // Free sustain of an active continuous boost: account for current range and reach impact
      const entry = player.boostsInPlay.find((b) => b.card.key === req.cardKey || b.card.name === req.cardName);
      if (!entry) return true;
      const dist = Math.abs(player.pos - opp.pos);
      const val = scoreContinuousBoostCard(entry.card, dist) + scoreBoostReachImpact(entry.card, dist, player, opp, charDef);
      return val >= 0;
    }

    case 'sustain_choice_paid': {
      const cost = req.cost || 1;
      const dist = Math.abs(player.pos - opp.pos);
      const entry = player.boostsInPlay.find((b) => b.card.key === req.cardKey || b.card.name === req.cardName);
      let boostVal = entry
        ? scoreContinuousBoostCard(entry.card, dist) + scoreBoostReachImpact(entry.card, dist, player, opp, charDef)
        : 1.0;
      const entryBoost = entry && (entry.card.boost as Record<string, any> | undefined);
      if (entryBoost && Array.isArray(entryBoost.rangeImmuneRanges)) {
        if (entryBoost.rangeImmuneRanges.includes(dist)) {
          // Active range immunity at current distance shuts down opponent's attacks right now
          boostVal += 0.85;
        } else {
          // Outside immune range band, paying Force/Gauge to sustain is rarely worthwhile
          boostVal -= 0.15;
        }
      }
      if (boostVal <= 0) return false;
      if (req.currency === 'gauge') {
        const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
        const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
        const breaksExceed = !player.exceeded && exceedCost > 0 && gauge >= exceedCost && gauge - cost < exceedCost;
        const totalCost = cost * 0.65 + (breaksExceed ? 0.95 : 0);
        return boostVal > totalCost;
      }
      // Force cost sustain
      const { opportunityCost } = selectCheapestForceUids(engine, player, opp, cost, charactersMap);
      return boostVal > opportunityCost;
    }

    case 'place_eddie': {
      const spaces = Array.isArray(req.spaces) ? req.spaces : [];
      if (spaces.length === 0) return null;
      const oppPos = req.opponentPos != null ? req.opponentPos : opp.pos;
      const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;

      let bestSpace: number | null = spaces[0];
      let bestScore = -Infinity;
      for (const sp of spaces) {
        let sc = scoreEddieSpace(sp, player, oppPos, gaugeCount);
        if (canClone) {
          const phi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, simP) => {
            simP.eddiePos = sp;
          });
          if (phi !== null) sc = phi + 0.35 * sc;
        }
        if (sc > bestScore + 1e-9) {
          bestScore = sc;
          bestSpace = sp;
        }
      }

      const curPos = req.currentPos != null ? req.currentPos : player.eddiePos;
      if (curPos != null) {
        let curScore = scoreEddieSpace(curPos, player, oppPos, gaugeCount);
        if (canClone) {
          const curPhi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, simP) => {
            simP.eddiePos = curPos;
          });
          if (curPhi !== null) curScore = curPhi + 0.35 * curScore;
        }
        if (curScore > bestScore + 0.15) return null;
      }
      return bestSpace;
    }

    case 'may_exceed_choice': {
      // Free 0-Gauge Exceed (e.g., Leo Whitefang Innate on Stun)
      if (charDef && charDef.exceedIsPenalty) return false;
      return true;
    }

    case 'wind_enhanced_choice': {
      const reqAny = req as unknown as Record<string, any>;
      const resolvingCards = (engine as unknown as Record<string, any>)._resolvingCards as Record<string, any> | undefined;
      const pCard =
        (resolvingCards && resolvingCards[req.playerId]) ||
        (charDef && reqAny.cardKey
          ? [...(charDef.normals || []), ...(charDef.specials || [])].find((c: any) => c && c.key === reqAny.cardKey)
          : undefined);
      let reachKeep = true;
      let reachBurn = true;
      if (pCard && !pCard.alwaysMiss) {
        const dist = Math.abs(player.pos - opp.pos);
        const isInit = !!reqAny.isInitiator;
        reachKeep = canCardReachWithWindChoice(pCard, dist, player, opp, charDef, false, isInit);
        reachBurn = canCardReachWithWindChoice(pCard, dist, player, opp, charDef, true, isInit);
        if (reachBurn && !reachKeep) return true;
        if (reachKeep && !reachBurn) return false;
      }
      if (canClone) {
        const phiKeep = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, () => {});
        const phiBurn = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, simP) => {
          (simP as unknown as Record<string, any>).whirlwindPos = null;
        });
        if (phiKeep !== null && phiBurn !== null) {
          const bonus = reachBurn ? (reqAny.hasCritical ? 1.5 : 0.65) : 0;
          return phiBurn + bonus >= phiKeep;
        }
      }
      return reachBurn && (!!reqAny.hasCritical || (opp.life ?? 30) <= 6);
    }

    case 'place_whirlwind': {
      const reqAny = req as unknown as Record<string, any>;
      const spaces: number[] = Array.isArray(reqAny.validSpaces) ? reqAny.validSpaces : [];
      if (spaces.length === 0) return player.pos;
      // Place 1 space ahead of Rashid so he can immediately surf it next action
      const dir = opp.pos >= player.pos ? 1 : -1;
      const preferred = player.pos + dir;
      if (spaces.includes(preferred)) return preferred;
      return spaces[0];
    }

    case 'altair_consume_whirlwind': {
      return opp.life > 3;
    }

    case 'named_choice_effect': {
      // Generic declarative handler for Millia, Chipp, Platinum, Happy Chaos, etc.
      const options = Array.isArray(req.options) ? req.options : [];
      if (options.length === 0) return null;

      const curPosScore = scoreBoardPosition(player.pos, opp.pos, player, opp, charactersMap);
      const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
      // Infer 2-step vs 1-step movement declaratively from option set (Millia has draw/adv/ret 2; Chipp has adv/ret 1)
      const moveSteps = options.some((o) => o.key === 'draw') ? 2 : 1;

      let bestKey: string | null = req.allowDecline ? null : options[0].key;
      let bestScore = req.allowDecline ? 0 : -Infinity;

      for (const opt of options) {
        let sc = -Infinity;
        if (opt.key === 'advantage' || opt.key === 'advance_advantage') {
          // Extra turn / Advantage is top value when holding playable cards and not already advantaged
          if (player.advantage) {
            sc = 0.1;
          } else {
            const dist = Math.abs(player.pos - opp.pos);
            const hasReach = player.hand.some(
              (c) => effectiveGaugeCost(c, player, charDef) <= player.gauge.length && canCardReachAtDist(c, dist, player, opp, charDef),
            );
            const emptyHandPenalty = player.hand.length === 0 ? -0.65 : 0;
            sc = 2.85 + emptyHandPenalty + (hasReach ? 0.55 : 0) + (opp.life <= 10 ? 0.65 : 0);
          }
          if (opt.key === 'advance_advantage') {
            const nextPos = simulateSelfMove(player.pos, opp.pos, 'advance', 2);
            sc += (scoreBoardPosition(nextPos, opp.pos, player, opp, charactersMap) - curPosScore) * 0.5;
          }
        } else if (opt.key === 'pow_bonus') {
          const oppArm = Number(opp.strikeState?.arm) || 0;
          const oppGrd = Number(opp.strikeState?.grd) || 0;
          const baseDmg = Math.max(0, (Number(player.strikeState?.pow) || 3) - oppArm);
          const lethal = baseDmg + 2 >= opp.life;
          const stuns = !opp.strikeState?.stunImmune && baseDmg <= oppGrd && baseDmg + 2 > oppGrd;
          sc = lethal ? 8.0 : stuns ? 4.2 : 1.75;
        } else if (typeof opt.key === 'string' && /^draw_(\d+)$/.test(opt.key)) {
          const drawAmt = Math.max(1, parseInt(opt.key.slice(5), 10) || 1);
          if (player.reshuffleUsed && player.deck.length < drawAmt) {
            sc = -10.0; // NEVER voluntarily draw into fatal 2nd Reshuffle
          } else if (player.reshuffleUsed && player.deck.length - drawAmt <= 1) {
            sc = -3.0;
          } else {
            const hlAfter = player.hand.length + drawAmt;
            const overflow = Math.max(0, hlAfter - maxHand);
            const needCards = Math.max(0, Math.min(maxHand, 6) - player.hand.length);
            const useful = Math.min(drawAmt, needCards + 1);
            sc = useful * 0.75 - overflow * 0.45 - (player.reshuffleUsed ? drawAmt * 0.2 : 0);
          }
        } else if (typeof opt.key === 'string' && /^(push|pull)_(\d+)$/.test(opt.key)) {
          const m = /^(push|pull)_(\d+)$/.exec(opt.key)!;
          const dir = m[1];
          const amt = parseInt(m[2], 10) || 1;
          const nextOppPos = dir === 'push'
            ? simulatePushTarget(opp.pos, player.pos, 'retreat', amt)
            : Math.max(0, Math.min(8, opp.pos + (opp.pos > player.pos ? -1 : 1) * Math.min(amt, Math.max(0, Math.abs(opp.pos - player.pos) - 1))));
          const nextScore = scoreBoardPosition(player.pos, nextOppPos, player, opp, charactersMap);
          sc = nextScore - curPosScore;
          if (dir === 'push' && player.life <= 7 && Math.abs(player.pos - nextOppPos) > Math.abs(player.pos - opp.pos)) {
            sc += 0.45;
          }
        } else if (typeof opt.key === 'string' && /^advance_(\d+)$/.test(opt.key)) {
          const amt = parseInt(opt.key.slice(8), 10) || 1;
          const nextPos = simulateSelfMove(player.pos, opp.pos, 'advance', amt);
          sc = scoreBoardPosition(nextPos, opp.pos, player, opp, charactersMap) - curPosScore;
        } else if (typeof opt.key === 'string' && opt.key.startsWith('saikyo_discard_')) {
          const k = Math.max(0, parseInt(opt.key.slice('saikyo_discard_'.length), 10) || 0);
          const oppDef = Number(opp.strikeState?.arm) || 0;
          const baseDmg = Math.max(0, (Number(player.strikeState?.pow) || 2) - oppDef);
          const lethalWithK = baseDmg + k >= opp.life && baseDmg + k - 1 < opp.life;
          if (lethalWithK) sc = 5.0 + k * 0.2;
          else if (player.hand.length >= 4) sc = 0.8 + k * 0.25;
          else if (k === 1 && player.hand.length >= 2) sc = 0.55;
          else sc = -0.35 * k;
        } else if (opt.key === 'return_and_gauge') {
          const needGauge = !player.exceeded && player.gauge.length < (typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3);
          const handLow = player.hand.length <= 1;
          sc = handLow ? -0.8 : (needGauge ? 0.95 : 0.35);
        } else if (opt.key === 'discard_boost_bonus') {
          sc = opp.life <= 5 ? 0.2 : 3.2;
        } else if (opt.key === 'draw') {
          if (player.reshuffleUsed && player.deck.length <= 2) {
            sc = -5.0; // Cycle-1 self-mill guard
          } else {
            const hl = player.hand.length;
            const drawMatch = /(\d+)/.exec(String(opt.label || ''));
            const drawAmt = drawMatch ? Math.max(1, parseInt(drawMatch[1], 10)) : 1;
            const baseDraw = hl === 0 ? 2.45 : hl <= 3 ? 1.85 : hl === 4 ? 1.25 : hl === 5 ? 0.7 : hl >= maxHand ? 0.15 : 0.4;
            sc = drawAmt >= 2 ? baseDraw : baseDraw - 0.35;
          }
        } else if (opt.key === 'advance' || opt.key === 'retreat' || opt.key === 'close') {
          const optDigit = /(\d+)/.exec(`${opt.label || ''} ${opt.key || ''}`);
          const optSteps = optDigit ? Math.max(1, parseInt(optDigit[1], 10)) : moveSteps;
          const nextPos = opt.key === 'close'
            ? simulateClose(player.pos, opp.pos, optSteps)
            : simulateSelfMove(player.pos, opp.pos, opt.key, optSteps);
          const nextScore = scoreBoardPosition(nextPos, opp.pos, player, opp, charactersMap);
          sc = nextScore - curPosScore;
          // Mild preference for retreating when critically low HP and out of lethal range
          if (opt.key === 'retreat' && player.life <= 7 && Math.abs(nextPos - opp.pos) > Math.abs(player.pos - opp.pos)) {
            sc += 0.45;
          }
        } else if (opt.key === 'move_1' || opt.key === 'move_2') {
          // Rashid Ysaar After: move Whirlwind 1 or 2 toward opponent.
          const step = opt.key === 'move_2' ? 2 : 1;
          const wwPos = (player as unknown as Record<string, any>).whirlwindPos;
          if (typeof wwPos === 'number') {
            const wwDist = Math.abs(opp.pos - wwPos);
            sc = step <= wwDist ? (step === wwDist ? 1.8 : 0.9 + 0.1 * step) : -0.2;
          } else {
            sc = 0.5;
          }
        } else if (opt.key === 'fang_poison_force') {
          const oppAny = opp as unknown as Record<string, any>;
          sc = !oppAny.poisoned && player.hand.length >= 2 ? 2.4 : -2.0;
        } else if (opt.key === 'detonate_poison') {
          sc = opp.life <= 6 || player.life <= 8 ? 2.6 : (player.exceeded ? -0.25 : 0.35);
        } else if (typeof opt.key === 'string' && opt.key.startsWith('poison_space_')) {
          const sp = Number(opt.key.slice('poison_space_'.length));
          sc = 2.0 - Math.abs(sp - opp.pos) * 0.25;
        } else if (typeof opt.key === 'string' && opt.key.startsWith('discard_own_boost_')) {
          const idx = parseInt(opt.key.slice('discard_own_boost_'.length), 10);
          const entry = (Number.isInteger(idx) && idx >= 0 ? player.boostsInPlay[idx] : undefined) as Record<string, any> | undefined;
          const distNow = Math.abs(player.pos - opp.pos);
          const bMinBonus = Number(entry?.card?.boost?.rangeMinBonus) || 0;
          const bGrantsRetreat = Number(entry?.card?.boost?.grantsBeforeRetreat) || 0;
          let rescuesRange = false;
          if (bMinBonus > 0 || bGrantsRetreat > 0) {
            const resolvingCards = (engine as unknown as Record<string, any>)._resolvingCards as Record<string, any> | undefined;
            const rCard = resolvingCards && resolvingCards[req.playerId];
            if (rCard && Array.isArray(rCard.range)) {
              const totalMin = player.boostsInPlay.reduce((s, be) => s + (Number(be?.card?.boost?.rangeMinBonus) || 0), 0);
              const curMinR = Math.max(rCard.range[0] === 0 ? 0 : 1, rCard.range[0] + totalMin);
              const nextMinR = Math.max(rCard.range[0] === 0 ? 0 : 1, rCard.range[0] + totalMin - bMinBonus);
              if (bMinBonus > 0 && distNow < curMinR && distNow >= nextMinR) {
                rescuesRange = true;
              } else if (bGrantsRetreat > 0) {
                const probeCard = rCard.hooks && (rCard.hooks as Record<string, any>).beforeOptionalDiscardOwnBoost
                  ? { ...rCard, hooks: { ...rCard.hooks, beforeOptionalDiscardOwnBoost: undefined } }
                  : rCard;
                const withoutEntryPlayer: Layer2EnginePlayer = {
                  ...player,
                  boostsInPlay: player.boostsInPlay.filter((_, bi) => bi !== idx),
                };
                if (
                  !canCardReachAtDist(probeCard, distNow, player, opp, charDef) &&
                  canCardReachAtDist(probeCard, distNow, withoutEntryPlayer, opp, charDef)
                ) {
                  rescuesRange = true;
                }
              }
            } else if (bMinBonus > 0 && distNow === 2) {
              rescuesRange = true;
            }
          }
          if (rescuesRange) {
            sc = 6.0;
          } else if (entry && !entry._sustainOnce && !entry.sustainedForever) {
            const remVal = remainingCombatValueForDiscardBoost(entry.card);
            sc = (opp.life <= 6 ? 2.5 : 1.75) - remVal;
          } else {
            const bVal = entry
              ? scoreContinuousBoostCard(entry.card, distNow) + scoreBoostReachImpact(entry.card, distNow, player, opp, charDef)
              : 1.0;
            sc = (opp.life <= 6 ? 2.4 : 1.35) - bVal - 0.55;
          }
        } else if (typeof opt.key === 'string' && opt.key.startsWith('sustain_boost_')) {
          const idx = parseInt(opt.key.slice('sustain_boost_'.length), 10);
          const entry = (Number.isInteger(idx) && idx >= 0 ? player.boostsInPlay[idx] : undefined) as Record<string, any> | undefined;
          const distNow = Math.abs(player.pos - opp.pos);
          if (!entry || entry._sustainOnce || entry.sustainedForever) {
            sc = -5.0;
          } else {
            sc = scoreContinuousBoostCard(entry.card, distNow) + scoreBoostReachImpact(entry.card, distNow, player, opp, charDef);
          }
        } else if (opt.key === 'reveal') {
          // Platinum Cleanup: reveal top deck -> play Continuous Boost & sustain
          const distNow = Math.abs(player.pos - opp.pos);
          const knownTopKey =
            Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0
              ? player.knownDeckTop[player.knownDeckTop.length - 1]
              : null;
          if (knownTopKey != null) {
            const kDef =
              (charDef && Array.isArray(charDef.specials) ? charDef.specials.find((c: any) => c && c.key === knownTopKey) : undefined) ||
              (charDef && Array.isArray(charDef.normals) ? charDef.normals.find((c: any) => c && c.key === knownTopKey) : undefined) ||
              (Array.isArray(player.deck) ? player.deck.find((c: any) => c && c.key === knownTopKey) : undefined) ||
              (Array.isArray(player.discard) ? player.discard.find((c: any) => c && c.key === knownTopKey) : undefined) ||
              (Array.isArray(player.hand) ? player.hand.find((c: any) => c && c.key === knownTopKey) : undefined) ||
              (Array.isArray(player.gauge) ? player.gauge.find((c: any) => c && c.key === knownTopKey) : undefined);
            if (!kDef || !(kDef.boost && kDef.boost.continuous)) {
              sc = -3.0;
            } else if (player.reshuffleUsed && (player.deck.length <= 4 || (player.deck.length <= 6 && player.life >= opp.life))) {
              sc = -3.0;
            } else {
              const bVal = scoreContinuousBoostCard(kDef, distNow) + 0.35 * scoreBoostReachImpact(kDef, distNow, player, opp, charDef);
              const helpfulBoosts = countHelpfulOwnBoosts(player, distNow);
              if (bVal <= -0.35 || (player.reshuffleUsed && player.deck.length <= 2)) {
                sc = -2.0;
              } else {
                sc = Math.max(0.45, 0.95 + bVal - (helpfulBoosts >= 2 ? 0.65 : 0));
              }
            }
          } else {
            // Order-independent Information Set statistics over player's unordered remaining deck
            const deckLen = Array.isArray(player.deck) ? player.deck.length : 0;
            if (deckLen === 0) {
              sc = -4.0;
            } else {
              let contCount = 0;
              let contValSum = 0;
              for (let di = 0; di < deckLen; di++) {
                const dc = player.deck[di];
                if (dc && dc.boost && dc.boost.continuous) {
                  contCount++;
                  contValSum += scoreContinuousBoostCard(dc, distNow) + 0.35 * scoreBoostReachImpact(dc, distNow, player, opp, charDef);
                }
              }
              if (contCount === 0) {
                sc = -4.0;
              } else {
                const pCont = contCount / deckLen;
                const avgContVal = contValSum / contCount;
                const helpfulBoosts = countHelpfulOwnBoosts(player, distNow);
                const baseDeckBurn = player.reshuffleUsed
                  ? (deckLen <= 4 ? 4.5 : deckLen <= 7 ? 2.1 : deckLen <= 11 ? 0.95 : 0.35)
                  : (deckLen <= 4 ? 0.35 : 0.05);
                const missPenalty = player.reshuffleUsed ? 1.25 : 0.35;
                const stackDiscount = helpfulBoosts >= 2 ? 0.75 : helpfulBoosts === 1 ? 0.25 : 0;
                sc = pCont * (0.75 + avgContVal - stackDiscount) - (1 - pCont) * missPenalty - baseDeckBurn;
              }
            }
          }
        } else if (opt.key === 'seal') {
          // Happy Chaos Innate Hit: seal Ultra from hand for +1 POW and Advantage
          const ultra = player.hand.find((c) => c.type === 'ultra');
          if (!ultra) {
            sc = -5.0;
          } else {
            const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
            const ultraAffordable = (ultra.gaugeCost || 0) <= gauge;
            // +1 POW + Advantage is huge tempo unless we are down to our very last card and can't capitalize
            sc = 2.2 + (opp.life <= 8 ? 1.1 : 0) - (ultraAffordable && player.hand.length <= 1 ? 1.4 : 0);
          }
        } else if (typeof opt.key === 'string' && opt.key.startsWith('free_boost_')) {
          const uid = opt.key.slice('free_boost_'.length);
          const card = player.hand.find((c) => String(c.uid) === uid);
          if (!card || !card.boost) {
            sc = -5.0;
          } else {
            const distNow = Math.abs(player.pos - opp.pos);
            const b = card.boost as Record<string, any>;
            const bSum = getBoostEffectSummary(card, distNow);
            let val = 0;
            if (b.continuous) {
              const rawCont = scoreContinuousBoostCard(card, distNow);
              val += b.targetPlayer === 'opponent' ? -rawCont : rawCont;
              if (b.targetPlayer !== 'opponent') {
                val += scoreBoostReachImpact(card, distNow, player, opp, charDef);
              }
            }
            // Note: engine plays beforeOptionalFreeBoost with suppressBonusActionAndStrike: true
            if (bSum.draw > 0) {
              val += (player.reshuffleUsed && player.deck.length <= bSum.draw + 1) ? -2.0 : 0.55 * bSum.draw;
            }
            if (bSum.gainGauge > 0) val += 0.55 * bSum.gainGauge;
            const gainLife = bSum.gainLife ?? 0;
            const oppLifeLoss = bSum.oppLifeLoss ?? 0;
            const selfDamage = bSum.selfDamage ?? 0;
            const oppDraw = bSum.oppDraw ?? 0;
            if (gainLife > 0 && player.life < player.maxLife) val += 0.3 * gainLife;
            if (oppLifeLoss > 0) val += 0.45 * oppLifeLoss;
            if (selfDamage > 0) val -= (player.life <= 8 ? 0.6 : 0.2) * selfDamage;
            if (oppDraw > 0) val -= 0.75 * oppDraw;
            if (b.choice && b.choice.kind === 'boost_target_bounce' && opp.boostsInPlay.length > 0) val += 0.65;
            // Small opportunity cost for burning a card from hand (higher when hand is thin)
            const burnCost = player.hand.length <= 2 ? 0.65 : 0.25;
            sc = val - burnCost;
          }
        } else {
          // Boost UID sustain choice (e.g., Platinum Exceed sustain one Continuous Boost)
          const distNow = Math.abs(player.pos - opp.pos);
          const boostEntry = player.boostsInPlay.find((b) => b && b.card && b.card.uid === opt.key);
          if (boostEntry) {
            sc = scoreContinuousBoostCard(boostEntry.card, distNow) + scoreBoostReachImpact(boostEntry.card, distNow, player, opp, charDef);
          } else {
            sc = 0.25;
          }
        }

        if (sc > bestScore + 1e-9) {
          bestScore = sc;
          bestKey = opt.key;
        }
      }
      return bestKey;
    }

    case 'self_move': {
      const spaces = Array.isArray(req.spaces) ? req.spaces : [];
      if (spaces.length === 0) return req.defaultSpace != null ? req.defaultSpace : player.pos;
      const oppPos = req.opponentPos != null ? req.opponentPos : opp.pos;
      const startPos = req.selfPos != null ? req.selfPos : player.pos;
      const startSide = startPos < oppPos;
      const cardRange = req.cardRange;

      const cardDef = charDef && req.cardKey
        ? [...(charDef.normals || []), ...(charDef.specials || [])].find((c: any) => c && c.key === req.cardKey)
        : undefined;
      const selfSwapCannotHit = !!(cardDef && cardDef.hooks && cardDef.hooks.selfCannotHitIfSideSwap);

      let bestSpace = req.defaultSpace != null && spaces.includes(req.defaultSpace) ? req.defaultSpace : spaces[0];
      let bestScore = -Infinity;

      for (const sp of spaces) {
        const phi = canClone
          ? scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (_s, simP) => {
              simP.pos = sp;
            })
          : null;
        let sc = phi !== null ? phi : scoreBoardPosition(sp, oppPos, player, opp, charactersMap);
        const dist = Math.abs(sp - oppPos);
        const reqSelfAny = req as unknown as Record<string, any>;
        const hasEngineSelfRange = Array.isArray(cardRange) && cardRange.length >= 2;
        const fallbackAttCard = reqSelfAny.attCard || cardDef;
        const rawSelfRange: [number, number] | null = hasEngineSelfRange
          ? [Number(cardRange[0]), Number(cardRange[1])]
          : (fallbackAttCard && Array.isArray(fallbackAttCard.range) ? fallbackAttCard.range : null);
        if (req.timing === 'before' && rawSelfRange) {
          let effMinR = rawSelfRange[0];
          let effMaxR = rawSelfRange[1];
          // Engine's req.cardRange is already getEffectiveRangeBand(...); only apply modifiers on raw card fallback
          if (!hasEngineSelfRange) {
            for (const be of player.boostsInPlay) {
              const bb = be && be.card && be.card.boost;
              if (!bb) continue;
              if (bb.rangeMinBonus) effMinR += Number(bb.rangeMinBonus) || 0;
              if (bb.rangeMaxBonus) effMaxR += Number(bb.rangeMaxBonus) || 0;
            }
            const stAny = player.strikeState as Record<string, any> | undefined;
            if (stAny) {
              if (stAny.setOptionRangeMinBonus) effMinR += Number(stAny.setOptionRangeMinBonus) || 0;
              if (stAny.setOptionRangeBonus) effMaxR += Number(stAny.setOptionRangeBonus) || 0;
            }
            if (fallbackAttCard && fallbackAttCard.type === 'normal' && charDef) {
              if (typeof charDef.normalsRangeMinBonus === 'function') effMinR += charDef.normalsRangeMinBonus(player) || 0;
              if (typeof charDef.normalsRangeBonus === 'function') effMaxR += charDef.normalsRangeBonus(player) || 0;
            }
            if (fallbackAttCard && charDef && typeof charDef.attackRangeBonus === 'function') {
              effMaxR += charDef.attackRangeBonus(player, fallbackAttCard) || 0;
            }
            effMinR = Math.max(rawSelfRange[0] === 0 ? 0 : 1, effMinR);
          }
          const oppRangeImmune = opp.boostsInPlay.some((b) => {
            const imm = b && b.card && b.card.boost && (b.card.boost as Record<string, any>).rangeImmuneRanges;
            return Array.isArray(imm) && imm.includes(dist);
          });
          const swapWhiffs = selfSwapCannotHit && (sp < oppPos) !== startSide;
          const inBand = dist >= effMinR && dist <= effMaxR && !oppRangeImmune && !swapWhiffs;
          sc += inBand
            ? 6.0
            : -4.0 - Math.min(Math.abs(dist - effMinR), Math.abs(dist - effMaxR)) * 0.5 - (swapWhiffs ? 4.0 : 0);
          if (req.prefersCrossUp && !swapWhiffs && (sp < oppPos) !== startSide) {
            sc += 2.25;
          }
        }
        if (sc > bestScore + 1e-9) {
          bestScore = sc;
          bestSpace = sp;
        }
      }
      return bestSpace;
    }

    case 'scorpion_exceed_pull_choice': {
      const pullAmt = req.pullAmount || 1;
      const curDist = req.dist != null ? req.dist : Math.abs(player.pos - opp.pos);
      const cardRange = Array.isArray(req.cardRange) ? req.cardRange : null;
      if (!cardRange) return { uids: [] };
      const [minR, maxR] = cardRange;
      const currentlyInRange = curDist >= minR && curDist <= maxR;
      const pulledDist = Math.max(1, curDist - pullAmt);
      const pulledInRange = pulledDist >= minR && pulledDist <= maxR;
      if (currentlyInRange || !pulledInRange) return { uids: [] };
      const oppImmune = !!(
        opp.strikeState?.focusActive ||
        opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.movementImmune))
      );
      if (oppImmune) return { uids: [] };
      const pick = selectCheapestForceUids(engine, player, opp, 1, charactersMap);
      if (pick.totalForce < 1 || pick.uids.length === 0) return { uids: [] };
      const fatCard = player.fatalityCard || player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || null;
      const fThresh = (fatCard && fatCard.fatalityThreshold != null) ? fatCard.fatalityThreshold : 8;
      if (req.isFatality || (req.defenderLife != null && req.defenderLife <= fThresh) || pick.totalForce === 1 || pick.opportunityCost <= 3.6) {
        return { uids: pick.uids };
      }
      return { uids: [] };
    }

    case 'ice_ball_cleanup_boost_choice': {
      // Sub-Zero Ice Ball: put into play as [+]+2 POW Continuous Boost (also triggers
      // Sub-Zero's -1 opp SPD chill / +1 ARM Exceed aura) instead of adding to Gauge.
      // Keep as Gauge only if we urgently need 1 Gauge to unlock Exceed or pay for Spine Rip.
      const gaugeCount = player.gauge.length;
      const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
      const exceedCost = (charDef && charDef.exceedCost) || 3;
      const needsGaugeForFatality = player.exceeded && player.fatalityState === 'in_hand' && gaugeCount < 2;
      const urgentExceed = !player.exceeded && gaugeCount === exceedCost - 1 && opp.life <= 10;
      if (needsGaugeForFatality || urgentExceed) return false;
      return true;
    }

    case 'raiden_exceed_push_choice': {
      const pick = selectCheapestForceUids(engine, player, opp, 1, charactersMap);
      if (pick.totalForce < 1 || pick.uids.length === 0) return { uids: [] };

      const atkPos = req.attackerPos != null ? req.attackerPos : player.pos;
      const defPos = req.defenderPos != null ? req.defenderPos : opp.pos;
      const pushAmt = req.pushAmount ?? req.amount ?? 2;
      const oppImmune = !!req.defenderImmune || !!(
        opp.strikeState?.focusActive ||
        opp.boostsInPlay.some((b) => !!(b.card && b.card.boost && b.card.boost.movementImmune))
      );
      const pushDir = atkPos <= defPos ? 1 : -1;
      const newOppPos = oppImmune ? defPos : Math.max(0, Math.min(8, defPos + pushDir * pushAmt));
      const actualPush = Math.abs(newOppPos - defPos);
      const triggersShortBurn = !req.shortPushTriggered && (oppImmune || actualPush < pushAmt);
      const burnDmg = triggersShortBurn ? (req.shortPushDamage ?? 2) : 0;

      if (burnDmg >= opp.life) {
        return { uids: pick.uids };
      }

      if (canClone) {
        const paidSet = new Set(pick.uids);
        const stayPhi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, () => {});
        const pushPhi = scoreYieldOnForwardClone(engine, req.playerId, charactersMap, (sim, simP, simOpp) => {
          simOpp.pos = newOppPos;
          simOpp.life = Math.max(0, simOpp.life - burnDmg);
          if (simOpp.life <= 0) {
            sim.winner = simP.id;
            sim.gameOver = true;
          }
          simP.hand = simP.hand.filter((c) => {
            if (paidSet.has(c.uid)) {
              simP.discard.push(c);
              return false;
            }
            return true;
          });
          simP.gauge = simP.gauge.filter((c) => {
            if (paidSet.has(c.uid)) {
              simP.discard.push(c);
              return false;
            }
            return true;
          });
        });
        if (stayPhi !== null && pushPhi !== null) {
          const fatCard = player.fatalityCard || player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || null;
      const fThresh = (fatCard && fatCard.fatalityThreshold != null) ? fatCard.fatalityThreshold : 8;
          const fatalityUnlockBonus =
            burnDmg > 0 && player.fatalityState === 'set_aside' && opp.life > fThresh && opp.life - burnDmg <= fThresh
              ? 1.5
              : 0;
          return pushPhi + fatalityUnlockBonus > stayPhi + 0.05 ? { uids: pick.uids } : { uids: [] };
        }
      }

      if (triggersShortBurn && pick.opportunityCost <= 2.35) {
        return { uids: pick.uids };
      }
      const curScore = scoreBoardPosition(atkPos, defPos, player, opp, charactersMap);
      const nextScore = scoreBoardPosition(atkPos, newOppPos, player, opp, charactersMap);
      return nextScore + (burnDmg > 0 ? 2.4 : 0) > curScore + pick.opportunityCost
        ? { uids: pick.uids }
        : { uids: [] };
    }

    case 'zone_card_pick': {
      const pool = Array.isArray((req as any).cards) ? (req as any).cards : [];
      if (pool.length === 0) return [];
      const count = Math.max(1, Number((req as any).count) || 1);
      const fromZone = (req as any).fromZone || 'discard';
      const toZone = (req as any).toZone || 'gauge';
      if ((req as any).allowDecline && fromZone === 'hand' && pool.length <= 2) {
        return [];
      }
      const sourceZoneArr: readonly Layer2CardInstance[] =
        fromZone === 'hand'
          ? player.hand
          : fromZone === 'gauge'
            ? player.gauge
            : player.discard;
      const specList: readonly any[] = charDef
        ? [...(charDef.specials || []), ...(charDef.ultras || []), ...(charDef.normals || [])]
        : [];
      const resolveFull = (entry: any): Layer2CardInstance => {
        if (entry && entry.boost) return entry as Layer2CardInstance;
        const foundZone =
          sourceZoneArr.find((z) => z && z.uid === entry?.uid) ||
          sourceZoneArr.find((z) => z && z.key === entry?.key);
        if (foundZone) return foundZone;
        const foundDef = specList.find((z) => z && z.key === entry?.key);
        return (foundDef || entry) as Layer2CardInstance;
      };
      interface ZonePickItem {
        uid: string;
        card: Layer2CardInstance;
      }
      const items: ZonePickItem[] = pool.map((entry: any) => ({ uid: String(entry.uid), card: resolveFull(entry) }));
      const distNow = Math.abs(player.pos - opp.pos);

      const hasCleanupBoostPlay = !!(
        charDef &&
        (charDef.overdrivePreference === 'continuous_boost' ||
          (typeof charDef.onStrikeCleanup === 'function' && /boostsInPlay|peekTopN/.test(String(charDef.onStrikeCleanup))))
      );
      if (toZone === 'deck_top' && hasCleanupBoostPlay) {
        const conts = items.filter((it: ZonePickItem) => {
          const b = it.card && (it.card.boost as Record<string, any> | undefined);
          return !!(b && b.continuous && b.targetPlayer !== 'opponent');
        });
        const evalCont = (card: Layer2CardInstance) =>
          scoreContinuousBoostCard(card, distNow) + 0.35 * scoreBoostReachImpact(card, distNow, player, opp, charDef);
        if (conts.length > 0) {
          conts.sort((a: ZonePickItem, b: ZonePickItem) => evalCont(b.card) - evalCont(a.card));
          if (!(req as any).allowDecline || evalCont(conts[0].card) > -0.35) {
            return conts.slice(0, count).map((it: ZonePickItem) => it.uid);
          }
        }
        if ((req as any).allowDecline && player.deck.length > 3) {
          return [];
        }
      }

      const handCounts = new Map<string, number>();
      for (const hc of player.hand) {
        if (hc && hc.key) handCounts.set(hc.key, (handCounts.get(hc.key) || 0) + 1);
      }
      const isArmory = !!(charDef && charDef.gaugeIsBoostArmory);
      const rankItem = (c: Layer2CardInstance): number => {
        if (toZone === 'gauge') {
          // Moving a card from discard into Gauge is free Gauge resource
          if (isArmory && c.boost && c.boost.continuous) return 3.0 + scoreContinuousBoostCard(c, distNow);
          // For hand -> gauge, prefer pitching the lowest-value non-EX/non-lethal card
          if (fromZone === 'hand') {
            const exPenalty = (handCounts.get(c.key) || 0) >= 2 && !c.alwaysMiss ? 1.8 : 0;
            const reachPenalty = canCardReachAtDist(c, distNow, player, opp, charDef) ? 0.9 : 0;
            const ultraPenalty = c.type === 'ultra' && !c.freeIfEmptyHand ? 1.2 : (c.freeIfEmptyHand ? 1.6 : 0);
            const boostPenalty = c.boost && (c.boost.force || 0) === 0 && c.boost.continuous ? 0.5 : 0;
            return 2.0 - (exPenalty + reachPenalty + ultraPenalty + boostPenalty + (c.pow || 0) * 0.12);
          }
          // Prefer putting weaker/low-value cards into Gauge rather than burying key reshuffle finishers unless reshuffleUsed
          const keepForReshuffle = !player.reshuffleUsed ? ((c.isAstral ? 2.5 : c.type === 'ultra' ? 1.2 : 0) + (c.pow || 0) * 0.08) : 0;
          return 1.5 - keepForReshuffle;
        }
        if (toZone === 'deck_top' && fromZone === 'hand') {
          const holdsTopDeckPowAttack = player.hand.some((hc) =>
            hc && !hc.alwaysMiss && (hc.pow || 0) === 0 && typeof hc.text === 'string' && /top card of your deck.*printed POW/i.test(hc.text),
          );
          if (holdsTopDeckPowAttack && (c.pow || 0) >= 5 && !c.freeIfEmptyHand && (handCounts.get(c.key) || 0) === 1) {
            return 2.5 + (c.pow || 0) * 0.35;
          }
          const exPenalty = (handCounts.get(c.key) || 0) >= 2 && !c.alwaysMiss ? 1.6 : 0;
          const reachPenalty = canCardReachAtDist(c, distNow, player, opp, charDef) ? 0.8 : 0;
          const ultraKeep = c.freeIfEmptyHand ? 1.8 : 0;
          return 1.8 - (exPenalty + reachPenalty + ultraKeep + (c.pow || 0) * 0.1);
        }
        const exBonus = handCounts.has(c.key) && !c.alwaysMiss ? 1.15 : 0;
        const reaches = canCardReachAtDist(c, distNow, player, opp, charDef) ? 0.55 : 0;
        const boostBonus = c.boost && c.boost.continuous ? 0.65 : 0;
        return boostBonus + exBonus + reaches + (c.pow || 0) * 0.25 + (c.spd || 0) * 0.15;
      };
      items.sort((a: ZonePickItem, b: ZonePickItem) => rankItem(b.card) - rankItem(a.card));
      return items.slice(0, count).map((it: ZonePickItem) => it.uid);
    }

    case 'nested_attack_select': {
      const cands = Array.isArray((req as any).cards) ? (req as any).cards : [];
      if (cands.length === 0) return null;
      const dist = Math.abs(player.pos - opp.pos);
      const estPow = (c: any): number => {
        const live = player.hand.find((hc) => hc && hc.uid === c.uid) || c;
        const base = Number(live.pow) || 0;
        if (base === 0 && typeof live.text === 'string' && /top card of your deck.*printed POW/i.test(live.text)) {
          const topKnown = Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0 ? player.knownDeckTop[player.knownDeckTop.length - 1] : null;
          if (topKnown && Array.isArray(player.deck) && player.deck.length > 0) {
            const topCard = player.deck[player.deck.length - 1];
            if (topCard && topCard.key === topKnown) return Number(topCard.pow) || 0;
          }
          return 4.5;
        }
        return base;
      };
      const inRange = cands.filter((c: any) => {
        const live = player.hand.find((hc) => hc && hc.uid === c.uid) || c;
        if (live.alwaysMiss) return false;
        return canCardReachAtDist(live, dist, player, opp, charDef, undefined, true);
      });
      if (inRange.length === 0) return null;
      inRange.sort((a: any, b: any) => (estPow(b) - estPow(a)) || ((b.spd || 0) - (a.spd || 0)));
      return inRange[0].uid;
    }

    case 'wild_swing_validate': {
      // NEVER decline into a fatal second Reshuffle loss.
      if (player.reshuffleUsed && player.deck.length === 0) return true;
      const gCost = Number(req.gaugeCost) || 0;
      const fCost = Number(req.forceCost) || 0;
      const drawIfInv = Number(req.drawIfInvalid) || 0;
      const cardDef =
        (req.cardKey && charDef && Array.isArray(charDef.specials)
          ? charDef.specials.find((c: any) => c && c.key === req.cardKey)
          : undefined) ||
        (req.cardKey && Array.isArray(player.deck)
          ? player.deck.find((c: any) => c && c.key === req.cardKey)
          : undefined) ||
        null;
      const dist = Math.abs(player.pos - opp.pos);
      const canReach = cardDef ? canCardReachAtDist(cardDef, dist, player, opp, charDef) : true;
      const cardPow = cardDef ? Number(cardDef.pow) || 0 : 0;
      const cardArm = cardDef ? Number(cardDef.arm) || 0 : 0;
      const cardGrd = cardDef ? Number(cardDef.grd) || 0 : 0;
      // Always keep if it looks likely to KO when in range.
      if (canReach && cardPow > 0 && cardPow >= opp.life) return true;
      // If card cannot reach and costs significant Gauge/Force (and doesn't protect us defensively), decline to save resources.
      const totalCostVal = gCost * 1.35 + fCost * 0.9;
      if (!canReach && totalCostVal >= 1.35 && cardArm < 2 && cardGrd < 5) return false;
      // If declining draws extra cards (e.g. Leo Stahlwirbel) and card is out of range or expensive relative to payoff, decline.
      if (drawIfInv > 0 && !canReach && !player.reshuffleUsed) return false;
      if (drawIfInv > 0 && gCost >= 2 && cardPow < opp.life && !player.reshuffleUsed && player.hand.length <= 3) return false;
      // Preserve Exceed threshold when Wild Swing revealed a costly low-value Ultra that whiffs.
      const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
      if (!player.exceeded && gCost >= 2 && player.gauge.length >= exceedCost && player.gauge.length - gCost < exceedCost && !canReach) {
        return false;
      }
      return true;
    }

    default:
      return false;
  }
}
