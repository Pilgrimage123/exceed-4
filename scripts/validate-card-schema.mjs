const ALLOWED_CHARACTER_KEYS = new Set([
  'key',
  'name',
  'blurb',
  'innateText',
  'exceedText',
  'exceedCost',
  'exceedIsPenalty',
  'gaugeCostsFree',
  'gaugeIsBoostArmory',
  'canGoFaceUp',
  'sealsUltras',
  'isStreetFighter',
  'isMortalKombat',
  'isGoldenAxe',
  'isFinalFight',
  'isStreetsOfRage',
  'isCustom',
  'overdrive',
  'revertOnNonStrikeTurn',
  'freePassThroughMove',
  'mayStrikeOnMovePassThrough',
  'mayStrikeAfterContinuousBoost',
  'mayStrikeAfterChangeCards',
  'mayRetreatAfterBoost',
  'mayMove1AfterContinuousBoost',
  'opponentStatModsIfOwnContinuousBoost',
  'canExceedAction',
  'maxHandSize',
  'lowHandThreshold',
  'selfMoveCap',
  'normalsRangeBonus',
  'normalsRangeMinBonus',
  'normalsStatMods',
  'normalsHitHook',
  'normalsAfterHook',
  'attackRangeBonus',
  'attackStatMods',
  'attackStatModsDynamicRange',
  'attackStatModsTracksOppMove',
  'attackBeforeHook',
  'attackBeforeChoiceHook',
  'attackHitHook',
  'attackAfterHook',
  'faceUpStatBonus',
  'chargedStatBonus',
  'rangeConditionalStatBonus',
  'specialsUltrasStatModsIfAtEdge',
  'wildSwingStatMods',
  'wildSwingCriticalStatMods',
  'wildSwingDeckPurge',
  'extraCriticalStatsIfOpponentAtRange1',
  'freeCriticalMinRange',
  'grantsMutualCriticalPow',
  'powBonusIfCanceledThisTurn',
  'sideSwapRangeInclude',
  'exceededSideSwapHit',
  'edgePushLifeLoss',
  'shortPushLifeLoss',
  'pushPullBoostLifeLoss',
  'pushDrawCards',
  'multiCancelBurst',
  'ultraCostAdjust',
  'changeCardsForceBonus',
  'actionForceCost',
  'actionStrikePowBonus',
  'actionStrikeHitHook',
  'invalidStrikeCard',
  'setTimeOption',
  'usesEddie',
  'specialsRangeFromEddie',
  'hasKunai',
  'startingKunai',
  'maxKunai',
  'hasFuha',
  'hasChargeZone',
  'usesWhirlwind',
  'usesPoison',
  'usesMines',
  'usesMooks',
  'usesGalsias',
  'exceedCornerVault',
  'greenHealthBank',
  'normalPushPullImmune',
  'defendingSpeedWinBonus',
  'specialHitBonusMoveTowardEdge',
  'cardCleanupFor',
  'onStartingHand',
  'onExceed',
  'onCancel',
  'onReshuffle',
  'onStrikeCleanup',
  'onAfterStrike',
  'onEndOfTurnDraw',
  'onPassThroughOpponent',
  'onWasHitAtRange1',
  'onPullOpponent',
  'beforeOptionalForceSpendForPull',
  'endOfTurnDrawChoice',
  'action',
  'specials',
  'normals',
  // AI / Presentation metadata
  'persona',
  'overdrivePreference',
  'prefersRangeDiversity',
  'preferredExceedReserveGauge',
  'optionalExceedLifeThreshold',
  'stunGatedPayoff',
  'silhouettePose',
]);

const ALLOWED_CARD_KEYS = new Set([
  'key',
  'name',
  'type',
  'owner',
  'copies',
  'range',
  'pow',
  'spd',
  'arm',
  'grd',
  'gaugeCost',
  'forceCost',
  'text',
  'boostText',
  'criticalText',
  'exBonusPow',
  'exExtraGaugeCost',
  'isAstral',
  'isFatality',
  'fatalityThreshold',
  'canInitiateFaceUp',
  'sealAfterUse',
  'neverLeavesPlay',
  'freeIfEmptyHand',
  'keepsEddieOnCleanup',
  'alwaysMiss',
  'noHitWithoutContinuousBoost',
  'guardEqualsHandSize',
  'spdPerGaugeCard',
  'rangeIncludeIfSideSwapped',
  'rangeExclude',
  'allowsExtraFuhaSpend',
  'hooks',
  'critical',
  'boost',
  'fuha',
  'setTimeOption',
  'notes',
]);

const ALLOWED_HOOK_KEYS = new Set([
  'before',
  'hit',
  'after',
  'afterStunCheck',
  'afterInteractiveMove',
  'afterLoseAllArmor',
  'afterSelfMove',
  'hitSelfMove',
  'beforeInteractiveMove',
  'beforeGaugeSpend',
  'beforeOptionalForceSpendForPow',
  'selfCannotHitIfSideSwap',
  'beforeOptionalKunaiSpend',
  'hitOptionalKunaiSpend',
  'interactiveAfter',
  'interactiveHit',
  'interactiveHitOnlyIfSideSwapped',
  'liveStatMods',
  'liveRangePowBonus',
  'statMods',
  'statModsVsOpponentAttack',
  'fromChargedCardStatMods',
  'dynamicRangeMaxBonus',
  'powBonusIfInitiating',
  'spdBonusIfInitiating',
  'spdBonusIfDefending',
  'armBonusIfDefending',
  'powBonusIfDefending',
  'grdBonusIfDefending',
  'rangeMaxBonusIfInitiating',
  'rangeMaxBonus',
  'rangeMinBonus',
  'optionalDiscardBoost',
  'powBonusIfOwnContinuousBoost',
  'powAndGuardBonusIfOppMoved',
  'spdBonusPerRangeAtSetTime',
  'bonusIfSideSwapped',
  'doublePositivePowBonuses',
  'ignoreArmor',
  'ignoreGuard',
  'spdBonusMultiplier',
  'drawIfInvalid',
  'stunImmune',
  'movementImmune',
  'rangeImmuneRanges',
  'blocksOpponentPassThrough',
  'hitImmuneToFasterAttacks',
  'immuneToMinRangeAtLeast',
  'selfArmorZero',
  'goesToGaugeEvenOnMiss',
  'selfBoostAndSustainAfterHit',
  'thenPush',
  'moveMin',
  'moveMax',
  'moveForceDirection',
  'optionalForceSpendForPow',
  'optionalGaugeSpend',
  'optionalRetreat',
  'onWasHitAtRange1',
  'onOpponentMiss',
  'winIfDealsDamage',
  'winOnHit',
  'opponentCannotMoveDuringStrike',
  'mayPutIntoPlayAsBoostOnCleanup',
  'beforeOptionalForceSpend',
  'hitOptionalForceSpend',
  'afterOptionalForceSpend',
  'beforeZonePick',
  'hitZonePick',
  'afterZonePick',
  'beforePlayNestedAttack',
  'beforeIfInitiatorMovedMinSpacesPow',
  'reactiveArmPerGauge',
  'lifeFloor',
  'beforeInteractiveDraw',
  'hitChoice',
  'onHitReturnAttackToDeckTop',
  'onHitOptionalReturnToDeckTopAndHandToGauge',
  'sustainBoostIfReturned',
  'beforeOptionalDiscardOwnBoost',
  'beforeOptionalFreeBoost',
  'hitOptionalSustainBoost',
  'afterStunPushPull',
  'inlineEffect',
]);

const ALLOWED_BOOST_KEYS = new Set([
  'force',
  'continuous',
  'cancelable',
  'choice',
  'resolve',
  'onHit',
  'onEndOfStrike',
  'onEndOfStrikeMinRange',
  'onEndOfStrikeMaxRange',
  'onEndOfStrikeLifeLoss',
  'onCleanupIfWasHit',
  'onWasHitAtRange1',
  'statMods',
  'initiatorStatMods',
  'defenderStatMods',
  'liveStatModsVsOpponentAttack',
  'conditionalAttackBuff',
  'opponentPowMod',
  'rangeMinBonus',
  'rangeMaxBonus',
  'doublePositivePowBonuses',
  'powPerGaugeCardMax',
  'spdBonusIfBonusPowAtLeast',
  'ignoreArmor',
  'ignoreGuard',
  'spdBonusMultiplier',
  'drawIfInvalid',
  'stunImmune',
  'movementImmune',
  'rangeImmuneRanges',
  'blocksOpponentPassThrough',
  'opponentCannotMove',
  'opponentSetsFirst',
  'triggersStrike',
  'bonusAction',
  'nowClose',
  'nowDraw',
  'conditionalTriggersStrikeIfCharged',
  'conditionalMayTriggerStrike',
  'forcesFreeCritical',
  'forcesOpponentWildSwingOnInitiate',
  'grantsBeforeAdvance',
  'grantsBeforeAdvanceIfAtEdge',
  'grantsBeforeInteractiveMove',
  'grantsBeforeClose',
  'grantsBeforePull',
  'grantsBeforeRetreat',
  'grantsBeforeCloseWithBonus',
  'grantsNormalsBeforeAdvance',
  'grantsBurstAction',
  'moveSpec',
  'wallJumpEdgeBonus',
  'statModsIfOppPoisoned',
  'afterPoisonIfNotHit',
  'afterRetreat',
  'afterMove',
  'afterAdvantage',
  'wildSwingStatMods',
  'normalsStatMods',
  'normalsIgnoreGuard',
  'afterLifeLossIfOppPoisoned',
  'afterPlacePoisonCloudOnSelf',
  'hitOptionalDetonatePoison',
  'gaugeBattery',
  'toGaugeInstead',
  'toGaugeAfterStrike',
  'toGaugeIfHitThisStrike',
  'toGaugeIfWasHitThisStrike',
  'toFuhaInstead',
  'sealAfterUse',
  'returnToHandIfExceeded',
  'sustainIfNotStunned',
  'sustainIfNotStunnedCost',
  'sustainIfNoNormalUsed',
  'sustainOnHitGaugeCost',
  'expireToGaugeAfterTurns',
  'expireToGaugeAtStartOfNextTurn',
  'discardsAnyContinuousBoost',
  'discardsAllContinuousBoosts',
  'discardsOppBoost',
  'advantageIfOpponentStunnedThisStrike',
  'advantageIfOpponentMisses',
  'drawIfOpponentStunnedThisStrike',
  'drawOnPassThrough',
  'afterLoseAllArmor',
  'optionalForceSpend',
  'optionalForceSpendForPowOnHit',
  'sharedBeforeAdvance',
  'sharedAfterDiscard',
  'sharedAfterDamageAndDiscard',
  'startOfTurnCloseAndDiscard',
  'oppSpendForceToDiscard',
  'postDefenderSetTrigger',
  'forcedWildSwing',
  'forcedFaceUp',
  'discardOppRandomIfOppStunnedThisStrike',
  'powPerDamageTakenThisStrike',
  'beforeIfWasHitPow',
  'beforeIfWasHitToGauge',
  'beforeOptionalGaugeSpend',
  'onHitInteractiveMove',
  'onHitChoice',
  'onHitZonePick',
  'onHitSelfMove',
  'afterOppMove',
  'onEndOfStrikeReturnAttackToDeckTop',
  'onHitReturnAttackToDeckTopAndSelfToGauge',
  'sustainAtRangeIfCost',
  'onCleanupReturnAttackToHandAndGauge',
  'afterSelfMove',
  'hitChoice',
  'targetPlayer',
]);

const ALLOWED_FUHA_KEYS = new Set(['statMods', 'rangeMaxBonus', 'ignoreArmor', 'after']);

const CHOICE_ALLOWED_FIELDS = {
  card_name: new Set(['kind']),
  normal_name: new Set(['kind']),
  range_name: new Set(['kind']),
  push_pull: new Set(['kind', 'amount', 'pullAmount']),
  optional_opp_move: new Set(['kind', 'direction', 'amount']),
  direction: new Set(['kind', 'amount', 'thenHandToGauge']),
  deck_look: new Set(['kind']),
  optional_hand_to_gauge: new Set(['kind']),
  discard_boost: new Set(['kind']),
  any_space: new Set(['kind']),
  boost_target: new Set(['kind', 'includeSelf']),
  self_advance: new Set(['kind', 'min', 'max', 'retreatFirst']),
  self_close: new Set(['kind', 'min', 'max']),
  self_retreat: new Set(['kind', 'min', 'max']),
  deck_arrange: new Set(['kind', 'count', 'pickToHand']),
  self_move_up_to: new Set(['kind', 'min', 'max']),
  teleport_space: new Set(['kind', 'maxDist', 'requiresEdge']),
  teleport_adjacent: new Set(['kind']),
  opp_hand_discard: new Set(['kind']),
  whirlwind_scouter: new Set(['kind']),
  poison_clouds: new Set(['kind', 'minRange', 'maxRange', 'maxCount']),
  galsia_space: new Set(['kind', 'minRange', 'maxRange']),
  eddie_space: new Set(['kind']),
  life_for_draw: new Set(['kind', 'max', 'lifePerDraw']),
  gauge_or_move: new Set(['kind', 'amount']),
  discard_continuous_boost: new Set(['kind', 'payCost']),
  deck_search: new Set(['kind', 'discardDownTo', 'maySkipDraw']),
  deck_peek_choice: new Set(['kind', 'mayDiscard', 'mayStrikeOrGauge']),
  opp_deck_peek: new Set(['kind', 'mayDiscard', 'peekOnly']),
  hand_to_deck_top: new Set(['kind', 'maySkipDraw', 'forcedWildSwing', 'optional']),
  hand_multi_discard: new Set(['kind', 'revealOppHand']),
  opp_hand_normals_discard: new Set(['kind', 'count']),
  boost_target_bounce: new Set(['kind', 'drawOrAction']),
  draw_or_strike: new Set(['kind']),
  zone_to_hand: new Set(['kind', 'zone', 'filter', 'count', 'optional', 'maySkipDraw', 'min', 'max']),
};

function validateHookObject(hookObj, label, errors, hasChargeZone) {
  if (!hookObj || typeof hookObj !== 'object') return;
  for (const k of Object.keys(hookObj)) {
    if (!ALLOWED_HOOK_KEYS.has(k)) {
      errors.push(`${label}: disallowed hook key "${k}"`);
    }
  }
  if (hookObj.fromChargedCardStatMods !== undefined && !hasChargeZone) {
    errors.push(`${label}: uses hooks.fromChargedCardStatMods without charDef.hasChargeZone`);
  }
}

function validateCard(card, label, errors, { hasFuha = true, hasChargeZone = true } = {}) {
  if (!card || typeof card !== 'object') {
    errors.push(`${label}: card entry must be an object`);
    return;
  }
  for (const k of Object.keys(card)) {
    if (!ALLOWED_CARD_KEYS.has(k)) {
      errors.push(`${label}: disallowed top-level card key "${k}"`);
    }
  }
  if (typeof card.boostText === 'string' && card.boostText.includes('\u2014')) {
    errors.push(`${label}: boostText contains forbidden em-dash (U+2014)`);
  }
  if (card.fuha !== undefined) {
    if (!hasFuha) {
      errors.push(`${label}: defines card.fuha without charDef.hasFuha`);
    }
    if (!card.fuha || typeof card.fuha !== 'object') {
      errors.push(`${label}: card.fuha must be an object`);
    } else {
      for (const fk of Object.keys(card.fuha)) {
        if (!ALLOWED_FUHA_KEYS.has(fk)) {
          errors.push(`${label}: disallowed fuha key "${fk}"`);
        }
      }
    }
  }
  if (card.hooks) {
    validateHookObject(card.hooks, `${label}.hooks`, errors, hasChargeZone);
  }
  if (card.critical) {
    validateHookObject(card.critical, `${label}.critical`, errors, hasChargeZone);
  }
  if (card.boost) {
    const b = card.boost;
    for (const bk of Object.keys(b)) {
      if (!ALLOWED_BOOST_KEYS.has(bk)) {
        errors.push(`${label}.boost: disallowed boost key "${bk}"`);
      }
    }
    if (b.toFuhaInstead && !hasFuha) {
      errors.push(`${label}.boost: uses toFuhaInstead without charDef.hasFuha`);
    }
    if (b.choice !== undefined) {
      const ch = b.choice;
      if (!ch || typeof ch !== 'object' || typeof ch.kind !== 'string') {
        errors.push(`${label}.boost.choice: must be an object with string kind`);
      } else if (!(ch.kind in CHOICE_ALLOWED_FIELDS)) {
        errors.push(`${label}.boost.choice: unknown choice kind "${ch.kind}"`);
      } else {
        const allowed = CHOICE_ALLOWED_FIELDS[ch.kind];
        for (const ck of Object.keys(ch)) {
          if (!allowed.has(ck)) {
            errors.push(`${label}.boost.choice.${ch.kind}: disallowed subfield "${ck}"`);
          }
        }
        if (ch.kind === 'self_move_up_to' && (!Number.isInteger(ch.max) || ch.max < 1)) {
          errors.push(`${label}.boost.choice.self_move_up_to: max must be integer >= 1 (got ${ch.max})`);
        }
        if (ch.kind === 'self_advance' && (!Number.isInteger(ch.max) || ch.max < 1)) {
          errors.push(`${label}.boost.choice.self_advance: max must be integer >= 1 (got ${ch.max})`);
        }
        if (ch.kind === 'self_close' && (!Number.isInteger(ch.max) || ch.max < 1)) {
          errors.push(`${label}.boost.choice.self_close: max must be integer >= 1 (got ${ch.max})`);
        }
        if (ch.kind === 'direction' && (!Number.isInteger(ch.amount) || ch.amount < 1)) {
          errors.push(`${label}.boost.choice.direction: amount must be integer >= 1`);
        }
        if (ch.kind === 'deck_arrange' && (!Number.isInteger(ch.count) || ch.count < 1)) {
          errors.push(`${label}.boost.choice.deck_arrange: count must be integer >= 1`);
        }
        if (ch.kind === 'teleport_space' && (!Number.isInteger(ch.maxDist) || ch.maxDist < 1)) {
          errors.push(`${label}.boost.choice.teleport_space: maxDist must be integer >= 1`);
        }
        if (ch.kind === 'life_for_draw' && (!Number.isInteger(ch.max) || ch.max < 1)) {
          errors.push(`${label}.boost.choice.life_for_draw: max must be integer >= 1`);
        }
        if (ch.kind === 'gauge_or_move' && (!Number.isInteger(ch.amount) || ch.amount < 1)) {
          errors.push(`${label}.boost.choice.gauge_or_move: amount must be integer >= 1`);
        }
      }
    }
  }
}

const GRANDFATHERED_CUSTOM_NON_30 = new Set([]);

function validateCustomFighterDeckRules(entryKey, ch, errors) {
  if (!ch.isCustom) return;

  const normalsArr = Array.isArray(ch.normals) ? ch.normals : [];
  if (normalsArr.length > 0) {
    if (normalsArr.length !== 8) {
      errors.push(`${entryKey}: custom fighter normals array must contain all 8 Normal types (got ${normalsArr.length})`);
    }
    let normalTotal = 0;
    let countOnes = 0;
    let countThrees = 0;
    const seenKeys = new Set();
    for (const n of normalsArr) {
      const nk = n?.key ?? 'unknown';
      if (seenKeys.has(nk)) {
        errors.push(`${entryKey}: duplicate normal key "${nk}"`);
      }
      seenKeys.add(nk);
      const copies = n?.copies ?? 2;
      if (!Number.isInteger(copies) || copies < 1 || copies > 3) {
        errors.push(`${entryKey}: normal "${nk}" must have 1, 2, or 3 copies (no 0-copy cuts or 4x copies; got ${copies})`);
      }
      if (copies === 1) countOnes++;
      if (copies === 3) countThrees++;
      normalTotal += copies;
    }
    if (normalTotal !== 16) {
      errors.push(`${entryKey}: custom fighter normals must total 16 copies (got ${normalTotal})`);
    }
    if (countOnes !== countThrees) {
      errors.push(`${entryKey}: custom fighter normals must use 2x8 or 3/1 split (got ${countThrees}x3 and ${countOnes}x1)`);
    }
  }

  let specialMainTotal = 0;
  for (const sp of ch.specials ?? []) {
    if (sp?.isAstral || sp?.isFatality) continue;
    specialMainTotal += sp?.copies ?? 2;
  }
  const normalSum = normalsArr.length > 0
    ? normalsArr.reduce((acc, n) => acc + (n?.copies ?? 2), 0)
    : 16;
  const mainDeckTotal = normalSum + specialMainTotal;
  if (!GRANDFATHERED_CUSTOM_NON_30.has(entryKey) && mainDeckTotal !== 30) {
    errors.push(`${entryKey}: custom fighter main deck must total 30 cards (got ${mainDeckTotal}; ${normalSum} normals + ${specialMainTotal} specials/ultras)`);
  }
}

export function validateCardCatalog(catalog) {
  const errors = [];
  if (!catalog || typeof catalog !== 'object') {
    return { ok: false, errors: ['Catalog must be an object'] };
  }

  const normals = Array.isArray(catalog.NORMALS) ? catalog.NORMALS : [];
  const ggNormals = Array.isArray(catalog.GG_NORMALS) ? catalog.GG_NORMALS : [];

  for (const c of normals) {
    validateCard(c, `NORMALS:${c?.key ?? 'unknown'}`, errors, { hasFuha: false, hasChargeZone: false });
  }
  for (const c of ggNormals) {
    validateCard(c, `GG_NORMALS:${c?.key ?? 'unknown'}`, errors, { hasFuha: false, hasChargeZone: false });
  }

  const chars = catalog.CHARACTERS ?? {};
  for (const [entryKey, ch] of Object.entries(chars)) {
    if (!ch || typeof ch !== 'object') {
      errors.push(`CHARACTERS["${entryKey}"]: must be an object`);
      continue;
    }
    if (ch.key !== entryKey) {
      errors.push(`CHARACTERS["${entryKey}"].key must equal "${entryKey}" (got "${ch.key}")`);
    }
    for (const pk of Object.keys(ch)) {
      if (!ALLOWED_CHARACTER_KEYS.has(pk)) {
        errors.push(`CHARACTERS["${entryKey}"]: disallowed character key "${pk}"`);
      }
    }
    const hasFuha = Boolean(ch.hasFuha);
    const hasChargeZone = Boolean(ch.hasChargeZone);
    for (const sp of ch.specials ?? []) {
      validateCard(sp, `${entryKey}:${sp?.key ?? 'unknown'}`, errors, { hasFuha, hasChargeZone });
    }
    validateCustomFighterDeckRules(entryKey, ch, errors);
  }

  return { ok: errors.length === 0, errors };
}

export function assertValidCardCatalog(catalog) {
  const res = validateCardCatalog(catalog);
  if (!res.ok) {
    throw new Error(`Card schema validation failed:\n${res.errors.join('\n')}`);
  }
}
