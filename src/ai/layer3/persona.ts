/**
 * Exceed Fighting System — Layer 3: Declarative Character Persona & Predictable Tier Bias
 *
 * Implements ADR-0015:
 *   - Resolves a fighter's declarative `charDef.persona` (or deterministic kit-derived fallback)
 *   - Zero characterKey if/else branches (supports all 43+ fighters and Custom Fighters)
 *   - Applies bounded, deterministic lore-faithful habits at `Student` (weight = 1.0) and
 *     `Warrior` (weight = 0.45), dropping to exact 0.0 at `Champion`.
 */

import { canCardReachAtDistWithSetOption } from '../layer2/evaluator.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  StrikeAction,
} from '../layer2/types.ts';
import type { NeutralMacroAction } from './types.ts';

export type PersonaStyle =
  | 'rushdown'
  | 'zoner'
  | 'grappler'
  | 'footsies'
  | 'mixup'
  | 'counter'
  | 'setup';

export interface CharacterPersona {
  readonly style: PersonaStyle;
  readonly preferredRanges: readonly [number, number];
  readonly aggression: number;
  readonly defensiveHabit: number;
  readonly signatureKeys: readonly string[];
}

const VALID_STYLES = new Set<PersonaStyle>([
  'rushdown',
  'zoner',
  'grappler',
  'footsies',
  'mixup',
  'counter',
  'setup',
]);

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Resolves a fighter's CharacterPersona from `charDef.persona` with deterministic
 * kit-derived fallbacks so Custom Fighters and unannotated fighters work seamlessly.
 */
export function resolveCharacterPersona(charDef: Record<string, any> | undefined): CharacterPersona {
  const raw = charDef && typeof charDef.persona === 'object' ? (charDef.persona as Record<string, any>) : null;
  const specials: Record<string, any>[] = charDef && Array.isArray(charDef.specials) ? charDef.specials : [];

  // Infer preferred range band & style from kit
  let closeCount = 0;
  let midCount = 0;
  let longCount = 0;
  let highArmGrd = 0;
  let highSpd = 0;
  let beforeCloseCount = 0;
  const inferredSigs: string[] = [];

  for (const s of specials) {
    if (!s || s.isAstral || s.isFatality || s.alwaysMiss) continue;
    if (s.type === 'special' || s.type === 'ultra') {
      if (inferredSigs.length < 3 && s.key) inferredSigs.push(String(s.key));
    }
    if ((s.spd || 0) >= 5) highSpd++;
    if ((s.arm || 0) >= 2 || (s.grd || 0) >= 5) highArmGrd++;
    if (typeof s.text === 'string' && /Before:\s*Close\s+\d/i.test(s.text)) beforeCloseCount++;
    if (Array.isArray(s.range) && s.range.length === 2) {
      const [lo, hi] = s.range;
      if (lo <= 1) closeCount++;
      if (lo <= 3 && hi >= 2) midCount++;
      if (hi >= 4) longCount++;
    }
  }

  let inferredStyle: PersonaStyle = 'footsies';
  let inferredRanges: [number, number] = [1, 3];
  let inferredAgg = 0.6;
  let inferredDef = 0.45;

  if (charDef && (charDef.usesEddie || charDef.gaugeIsBoostArmory)) {
    inferredStyle = 'setup';
    inferredRanges = longCount >= 3 ? [2, 4] : [1, 3];
    inferredAgg = 0.55;
    inferredDef = 0.45;
  } else if (charDef && charDef.extraCriticalStatsIfOpponentAtRange1) {
    inferredStyle = 'grappler';
    inferredRanges = [1, 2];
    inferredAgg = 0.72;
    inferredDef = 0.45;
  } else if (longCount >= 3 && longCount > closeCount) {
    inferredStyle = 'zoner';
    inferredRanges = [3, 6];
    inferredAgg = 0.5;
    inferredDef = 0.55;
  } else if (highArmGrd >= 2 && highSpd <= 2 && beforeCloseCount < 2) {
    inferredStyle = 'counter';
    inferredRanges = [1, 3];
    inferredAgg = 0.45;
    inferredDef = 0.7;
  } else if ((closeCount >= 4 && highSpd >= 3) || (closeCount >= 4 && beforeCloseCount >= 2)) {
    inferredStyle = 'rushdown';
    inferredRanges = [1, 2];
    inferredAgg = 0.78;
    inferredDef = 0.35;
  } else if (charDef && (charDef.sideSwapRangeInclude || charDef.mayStrikeOnMovePassThrough)) {
    inferredStyle = 'mixup';
    inferredRanges = [1, 2];
    inferredAgg = 0.72;
    inferredDef = 0.38;
  } else if (midCount >= 3) {
    inferredStyle = 'footsies';
    inferredRanges = [1, 3];
    inferredAgg = 0.6;
    inferredDef = 0.48;
  }

  const style: PersonaStyle =
    raw && VALID_STYLES.has(raw.style) ? raw.style : inferredStyle;

  let preferredRanges: readonly [number, number] = inferredRanges;
  if (
    raw &&
    Array.isArray(raw.preferredRanges) &&
    raw.preferredRanges.length === 2 &&
    Number.isFinite(raw.preferredRanges[0]) &&
    Number.isFinite(raw.preferredRanges[1])
  ) {
    const lo = Math.max(1, Math.min(8, Math.round(raw.preferredRanges[0])));
    const hi = Math.max(lo, Math.min(8, Math.round(raw.preferredRanges[1])));
    preferredRanges = [lo, hi];
  }

  const aggression =
    raw && typeof raw.aggression === 'number' && Number.isFinite(raw.aggression)
      ? clamp01(raw.aggression)
      : inferredAgg;

  const defensiveHabit =
    raw && typeof raw.defensiveHabit === 'number' && Number.isFinite(raw.defensiveHabit)
      ? clamp01(raw.defensiveHabit)
      : inferredDef;

  const signatureKeys: readonly string[] =
    raw && Array.isArray(raw.signatureKeys) && raw.signatureKeys.length > 0
      ? raw.signatureKeys.map((k) => String(k))
      : inferredSigs;

  return {
    style,
    preferredRanges,
    aggression,
    defensiveHabit,
    signatureKeys,
  };
}

function rangeDistancePenalty(dist: number, band: readonly [number, number]): number {
  if (dist < band[0]) return band[0] - dist;
  if (dist > band[1]) return dist - band[1];
  return 0;
}

/**
 * Neutral-turn Character Persona bias for lower Difficulty Tiers.
 * Returns exact 0 when `weight <= 0` (Champion).
 */
export function scorePersonaNeutralBias(
  macro: NeutralMacroAction,
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  weight: number,
): number {
  if (weight <= 0) return 0;
  const persona = resolveCharacterPersona(charDef);
  const dist = Math.abs(player.pos - opp.pos);
  const curGap = rangeDistancePenalty(dist, persona.preferredRanges);
  const inPreferred = curGap === 0;
  const t = macro.payload.type;

  let bias = 0;

  if (t === 'strike') {
    if (inPreferred) {
      bias += 0.45 * persona.aggression;
    } else {
      bias -= 0.25 * (1 - persona.aggression);
    }
  } else if (t === 'move' && typeof macro.targetSpace === 'number') {
    const nextDist = Math.abs(macro.targetSpace - opp.pos);
    const nextGap = rangeDistancePenalty(nextDist, persona.preferredRanges);
    if (nextGap < curGap) {
      bias += 0.42 * (curGap - nextGap) * (0.5 + 0.5 * persona.aggression);
    } else if (nextGap > curGap) {
      // Zoners / counters retreating to preferred range when pressured
      bias -= 0.3 * (nextGap - curGap) * (1 - persona.defensiveHabit * 0.4);
    }
    if (persona.style === 'zoner' && nextDist >= persona.preferredRanges[0] && dist < persona.preferredRanges[0]) {
      bias += 0.35;
    }
  } else if (t === 'boost' && macro.cardKey) {
    const isSig = persona.signatureKeys.includes(macro.cardKey);
    if (isSig) bias += 0.35;
    if (persona.style === 'setup') bias += 0.28;
    if (macro.payload.followUpStrike && inPreferred) bias += 0.25 * persona.aggression;
  } else if (t === 'action') {
    if (persona.style === 'rushdown' || persona.style === 'mixup' || persona.style === 'setup') {
      bias += 0.25 * persona.aggression;
    }
  } else if (t === 'exceed') {
    bias += 0.35 * persona.aggression;
  } else if (t === 'prepare' || t === 'changecards') {
    if (inPreferred) {
      bias -= 0.28 * persona.aggression;
    } else {
      bias += 0.18 * persona.defensiveHabit;
    }
  }

  return bias * weight;
}

/**
 * Strike-exchange Character Persona bias for lower Difficulty Tiers.
 * Encourages signature moves & lore-authentic habits (so humans can learn and counter them).
 * Returns exact 0 when `weight <= 0` (Champion).
 */
export function scorePersonaStrikeBias(
  action: StrikeAction,
  card: Layer2CardInstance | null | undefined,
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  isInitiator: boolean,
  weight: number,
): number {
  if (weight <= 0) return 0;
  const persona = resolveCharacterPersona(charDef);
  const dist = Math.abs(player.pos - opp.pos);
  const inPreferred = rangeDistancePenalty(dist, persona.preferredRanges) === 0;
  const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;

  if (action.kind === 'wild_swing' || !card) {
    return -0.35 * weight;
  }

  let totalForce = 0;
  for (const hc of player.hand) totalForce += engine.forceValueOfCard(hc);
  for (const gc of player.gauge) totalForce += engine.forceValueOfCard(gc);
  const remForce = Math.max(0, totalForce - engine.forceValueOfCard(card));
  const reaches =
    !card.alwaysMiss &&
    canCardReachAtDistWithSetOption(card, dist, player, opp, charDef, remForce, gaugeCount, isInitiator);

  let bias = 0;

  if (persona.signatureKeys.includes(card.key)) {
    bias += reaches ? 0.95 : 0.15;
  }

  if (card.type === 'ultra' && reaches) {
    bias += 0.65 * persona.aggression;
  } else if (card.type === 'special' && reaches) {
    bias += 0.38;
  }

  if (action.kind === 'ex' && reaches) {
    bias += 0.28 * persona.aggression;
  }

  if (action.spendCrit && reaches) {
    bias += 0.25 * persona.aggression;
  }

  if (action.faceUp && reaches) {
    bias += 0.25 * persona.aggression;
  }

  if (!isInitiator) {
    const isDefensive = card.alwaysMiss || (card.arm || 0) >= 2 || (card.grd || 0) >= 4;
    if (isDefensive) {
      bias += 0.6 * persona.defensiveHabit;
    } else if (reaches && (card.spd || 0) >= 5 && (persona.style === 'counter' || persona.style === 'rushdown')) {
      // Predictable fast counter-hit / wake-up reversal habit (e.g., Shoryuken / fast poke)
      bias += 0.45 * persona.aggression;
    }
  } else if (inPreferred && reaches && (card.pow || 0) >= 5) {
    bias += 0.25 * persona.aggression;
  }

  return bias * weight;
}
