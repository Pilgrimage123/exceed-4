//! Native, deterministic primitives shared by the command-line, server, and WASM CPU AI.
//!
//! This crate deliberately owns no hidden game state.  Browser and native adapters send
//! canonical public snapshots, which keeps the JS engine usable as a differential oracle.

use std::cmp::Ordering;

pub const PROTOCOL_VERSION: u32 = 1;
pub const BOARD_SPACES: u8 = 9;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CardType { Normal, Special, Ultra }

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CardCount {
    pub key: String,
    pub copies: u8,
    pub force: u8,
    pub range: Option<(u8, u8)>,
    pub card_type: CardType,
    pub gauge_cost: u8,
    pub is_astral: bool,
}

impl CardCount {
    pub fn new(
        key: impl Into<String>,
        copies: u8,
        force: u8,
        range: Option<(u8, u8)>,
        card_type: CardType,
        gauge_cost: u8,
        is_astral: bool,
    ) -> Self {
        Self { key: key.into(), copies, force, range, card_type, gauge_cost, is_astral }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CardBelief {
    pub card: CardCount,
    pub public: u8,
    pub known_hand: u8,
    pub out_of_play: u8,
    pub excluded_from_hand: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BeliefState {
    entries: Vec<CardBelief>,
    hand_size: u8,
    deck_size: u8,
}

impl BeliefState {
    pub fn new(entries: Vec<CardBelief>, hand_size: u8, deck_size: u8) -> Result<Self, String> {
        let state = Self { entries, hand_size, deck_size };
        state.assert_invariants()?;
        Ok(state)
    }

    pub fn entries(&self) -> &[CardBelief] { &self.entries }
    pub fn hand_size(&self) -> u8 { self.hand_size }
    pub fn deck_size(&self) -> u8 { self.deck_size }

    pub fn set_excluded_from_hand(&mut self, index: usize, excluded: bool) -> Result<(), String> {
        let entry = self.entries.get_mut(index).ok_or_else(|| "card index out of range".to_string())?;
        let prev = entry.excluded_from_hand;
        entry.excluded_from_hand = excluded;
        if let Err(err) = self.assert_invariants() {
            self.entries[index].excluded_from_hand = prev;
            return Err(err);
        }
        Ok(())
    }

    pub fn assert_invariants(&self) -> Result<(), String> {
        let known: u16 = self.entries.iter().map(|e| e.known_hand as u16).sum();
        if known > self.hand_size as u16 { return Err("known hand exceeds public hand size".into()); }
        let mut unknown = 0u16;
        for e in &self.entries {
            let used = e.public as u16 + e.known_hand as u16 + e.out_of_play as u16;
            if used > e.card.copies as u16 { return Err(format!("card conservation violated for {}", e.card.key)); }
            unknown += e.card.copies as u16 - used;
        }
        if unknown != self.hand_size as u16 + self.deck_size as u16 - known {
            return Err("unknown cards do not equal unknown hand plus deck slots".into());
        }
        let eligible: u16 = self.entries.iter()
            .filter(|e| !e.excluded_from_hand)
            .map(|e| e.card.copies as u16 - e.public as u16 - e.known_hand as u16 - e.out_of_play as u16)
            .sum();
        if eligible < self.hand_size as u16 - known { return Err("not enough eligible cards for unknown hand slots".into()); }
        Ok(())
    }

    pub fn unknown_hand_slots(&self) -> u8 {
        let known: u16 = self.entries.iter().map(|e| e.known_hand as u16).sum();
        (self.hand_size as u16).saturating_sub(known) as u8
    }

    pub fn unknown_copies(&self, index: usize) -> u8 {
        let e = &self.entries[index];
        e.card.copies.saturating_sub(e.public.saturating_add(e.known_hand).saturating_add(e.out_of_play))
    }

    /// Exact uniform-prior P(the opponent holds at least one copy of `index`).
    /// Behavioral log-odds belong in the adapter layer; conservation always stays here.
    pub fn probability_at_least_one(&self, index: usize) -> f64 {
        let entry = &self.entries[index];
        if entry.known_hand > 0 { return 1.0; }
        let hand = self.unknown_hand_slots() as u64;
        if entry.excluded_from_hand || hand == 0 { return 0.0; }
        let target = self.unknown_copies(index) as u64;
        if target == 0 { return 0.0; }
        let eligible: u64 = (0..self.entries.len())
            .filter(|&i| !self.entries[i].excluded_from_hand)
            .map(|i| self.unknown_copies(i) as u64)
            .sum();
        if eligible < hand { return 0.0; }
        if eligible - target < hand { return 1.0; }
        // Product ratio avoids binomial overflow (inf / inf -> NaN) for large decks.
        let mut p_none = 1.0;
        for j in 0..hand {
            p_none *= (eligible - target - j) as f64 / (eligible - j) as f64;
        }
        (1.0 - p_none).clamp(0.0, 1.0)
    }

    pub fn probability_ex_ready(&self, index: usize) -> f64 {
        let entry = &self.entries[index];
        let required = 2i32 - entry.known_hand as i32;
        if required <= 0 { return 1.0; }
        if entry.excluded_from_hand { return 0.0; }
        let target = self.unknown_copies(index) as u64;
        let hand = self.unknown_hand_slots() as u64;
        if target < required as u64 || hand < required as u64 { return 0.0; }
        let eligible: u64 = (0..self.entries.len())
            .filter(|&i| !self.entries[i].excluded_from_hand)
            .map(|i| self.unknown_copies(i) as u64)
            .sum();
        if eligible < hand { return 0.0; }

        let p_zero = if eligible - target < hand {
            0.0
        } else {
            let mut prod = 1.0;
            for j in 0..hand {
                prod *= (eligible - target - j) as f64 / (eligible - j) as f64;
            }
            prod
        };
        if required == 1 {
            return (1.0 - p_zero).clamp(0.0, 1.0);
        }

        // required == 2: P(X >= 2) = 1 - P(X = 0) - P(X = 1) via overflow-safe product ratio.
        let p_one = if eligible - target < hand - 1 {
            0.0
        } else {
            let mut prod = (target as f64 * hand as f64) / (eligible - hand + 1) as f64;
            for j in 0..(hand - 1) {
                prod *= (eligible - target - j) as f64 / (eligible - j) as f64;
            }
            prod
        };
        (1.0 - p_zero - p_one).clamp(0.0, 1.0)
    }
}

pub fn choose(n: u64, k: u64) -> f64 {
    if k > n { return 0.0; }
    let k = k.min(n - k);
    let mut result = 1.0;
    for i in 1..=k { result = result * (n - k + i) as f64 / i as f64; }
    result
}

/// Canonical Force payment selection allowing overpayment (`total_force >= min_force`).
/// Lower `discard_cost` means more disposable; ties prefer less wasted Force.
#[derive(Clone, Debug, PartialEq)]
pub struct ForceCard { pub id: String, pub force: u8, pub discard_cost: f64 }

pub fn choose_force_payment(cards: &[ForceCard], min_force: u8, forbidden_ids: &[&str]) -> Option<Vec<String>> {
    let target = min_force as usize;
    let mut dp: Vec<Option<(f64, usize, Vec<usize>)>> = vec![None; target + 1];
    dp[0] = Some((0.0, 0, Vec::new()));
    for (i, card) in cards.iter().enumerate() {
        if forbidden_ids.contains(&card.id.as_str()) { continue; }
        let f = card.force as usize;
        if f == 0 && target > 0 { continue; }
        for prev in (0..=target).rev() {
            if let Some((prev_cost, prev_force, ref prev_indices)) = dp[prev] {
                let next_s = prev.saturating_add(f).min(target);
                let next_cost = prev_cost + card.discard_cost;
                let next_force = prev_force + f;
                let better = dp[next_s].as_ref().map_or(true, |(old_cost, old_force, _)| {
                    next_cost < *old_cost || (next_cost == *old_cost && next_force < *old_force)
                });
                if better {
                    let mut next_indices = prev_indices.clone();
                    next_indices.push(i);
                    dp[next_s] = Some((next_cost, next_force, next_indices));
                }
            }
        }
    }
    dp[target].as_ref().map(|(_, _, indices)| {
        indices.iter().map(|&i| cards[i].id.clone()).collect()
    })
}

/// Zone where a Force-eligible card currently resides.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ForceZone { Hand, Gauge }

/// Declarative per-card traits used to compute context-sensitive Force discard cost
/// matching `game/ai.js`'s `computeForceDiscardCost` (P0/P3 parity).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ForceCardTraits {
    pub card_type: CardType,
    pub zone: ForceZone,
    pub is_continuous_boost: bool,
    pub is_always_miss: bool,
    pub is_cornerstone_threat: bool,
    pub in_range_now: bool,
    pub is_ex_pair_in_hand: bool,
    pub live_copies_in_hand_and_deck: u8,
}

/// Declarative character & board context for Force discard valuation (zero character-key branching).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ForceDiscardContext {
    pub gauge_is_boost_armory: bool,
    pub seals_ultras_instead_of_discard: bool,
    pub wild_swing_deck_purge: bool,
    pub reshuffle_used: bool,
    pub normals_bonus_when_exceeded: bool,
    pub exceeded: bool,
    pub gauge_count: u8,
    pub exceed_cost: u8,
    pub preferred_exceed_reserve_gauge: u8,
    pub lethal_emergency: bool,
}

/// Computes the MRV Force-discard opportunity cost for a candidate card in Hand or Gauge.
/// Mirrors `game/ai.js` `computeForceDiscardCost`:
/// - Jack-O Gauge Boost Armory continuous boosts: +3.5
/// - Happy Chaos sealed Ultras: +4.0
/// - Leo/I-No `wild_swing_deck_purge` Block retention: +1.2
/// - Nagoriyuki pre-reshuffle Normal retention: +2.2
/// - Last-copy cornerstone Special/Ultra: +1.6
/// - `lethal_emergency` zeros preservation premiums so survival takes precedence.
pub fn compute_force_discard_cost(card: &ForceCardTraits, ctx: &ForceDiscardContext) -> f64 {
    let survival_factor: f64 = if ctx.lethal_emergency { 0.0 } else { 1.0 };
    let mut cost: f64 = match card.zone {
        ForceZone::Gauge => 1.0,
        ForceZone::Hand => match card.card_type {
            CardType::Ultra => 1.8,
            CardType::Special => 1.35,
            CardType::Normal => 1.0,
        },
    };

    if card.zone == ForceZone::Hand {
        if card.in_range_now {
            cost += 0.7;
        }
        if card.is_ex_pair_in_hand {
            cost += 1.4;
        }
        if ctx.seals_ultras_instead_of_discard && card.card_type == CardType::Ultra {
            cost += 4.0 * survival_factor;
        }
        if ctx.wild_swing_deck_purge && card.is_always_miss {
            cost += 1.2 * survival_factor;
        }
        if ctx.normals_bonus_when_exceeded && !ctx.reshuffle_used && card.card_type == CardType::Normal {
            cost += 2.2 * survival_factor;
        }
        if card.live_copies_in_hand_and_deck <= 1
            && card.is_cornerstone_threat
            && card.card_type != CardType::Normal
        {
            cost += 1.6 * survival_factor;
        }
    } else if ctx.gauge_is_boost_armory && card.is_continuous_boost {
        cost += 3.5 * survival_factor;
    } else if !ctx.gauge_is_boost_armory {
        let reserve = ctx.exceed_cost.saturating_add(ctx.preferred_exceed_reserve_gauge);
        let need_for_exceed = !ctx.exceeded && ctx.gauge_count <= reserve;
        cost += if need_for_exceed { 0.9 } else { -0.2 };
    }

    cost.max(0.05)
}

/// Seven GGST-specific Layer 4 value/policy feature channels (P3 #3).
pub const GGST_FEATURE_COUNT: usize = 7;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GgstStateFeatures {
    pub gauge_minus_exceed_cost: f32,
    pub gauge_continuous_boost_count: f32,
    pub sealed_ultras_count: f32,
    pub hand_at_or_below_3_after_play: f32,
    pub deck_remaining_move_boost_ratio: f32,
    pub deck_remaining_normals_ratio: f32,
    pub first_cancel_available_this_turn: f32,
}

impl GgstStateFeatures {
    pub fn from_counts(
        gauge_count: u8,
        exceed_cost: u8,
        gauge_continuous_boosts: u8,
        sealed_ultras: u8,
        projected_hand_after_play: u8,
        deck_remaining_total: u8,
        deck_remaining_move_boosts: u8,
        deck_remaining_normals: u8,
        first_cancel_available_this_turn: bool,
    ) -> Self {
        let denom = if deck_remaining_total == 0 { 1.0 } else { deck_remaining_total as f32 };
        let move_ratio = if deck_remaining_total == 0 {
            0.0
        } else {
            (deck_remaining_move_boosts as f32 / denom).clamp(0.0, 1.0)
        };
        let normals_ratio = if deck_remaining_total == 0 {
            0.0
        } else {
            (deck_remaining_normals as f32 / denom).clamp(0.0, 1.0)
        };
        Self {
            gauge_minus_exceed_cost: (gauge_count as i16 - exceed_cost as i16) as f32,
            gauge_continuous_boost_count: gauge_continuous_boosts as f32,
            sealed_ultras_count: sealed_ultras as f32,
            hand_at_or_below_3_after_play: if projected_hand_after_play <= 3 { 1.0 } else { 0.0 },
            deck_remaining_move_boost_ratio: move_ratio,
            deck_remaining_normals_ratio: normals_ratio,
            first_cancel_available_this_turn: if first_cancel_available_this_turn { 1.0 } else { 0.0 },
        }
    }

    pub fn to_array(&self) -> [f32; GGST_FEATURE_COUNT] {
        [
            self.gauge_minus_exceed_cost,
            self.gauge_continuous_boost_count,
            self.sealed_ultras_count,
            self.hand_at_or_below_3_after_play,
            self.deck_remaining_move_boost_ratio,
            self.deck_remaining_normals_ratio,
            self.first_cancel_available_this_turn,
        ]
    }
}

/// Cancel-chain follow-up macro intent matching `NativeCancelPlan` in `native-protocol.ts`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CancelFollowUp { Strike, Exceed, Boost }

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CancelPlan {
    pub follow_up: CancelFollowUp,
    pub second_boost_key: Option<String>,
}

/// Minimum marginal Strike EV gain required for non-burst depth-2 Move -> Cancel -> Stat chains.
pub const CANCEL_CHAIN_DEPTH2_EV_THRESHOLD: f64 = 0.75;

/// Gating predicate for depth-2 Cancel chains (`Boost1 -> Cancel -> Boost2 -> Cancel -> Strike`).
/// Caps search branching while enabling multi-Cancel bursts (e.g., Chipp/Giovanna) and
/// high-payoff Move-boost -> Cancel -> Stat-boost setups.
pub fn allow_cancel_chain_depth2(
    multi_cancel_burst: bool,
    is_move_then_stat: bool,
    marginal_delta_ev: f64,
) -> bool {
    multi_cancel_burst || (is_move_then_stat && marginal_delta_ev >= CANCEL_CHAIN_DEPTH2_EV_THRESHOLD)
}

#[derive(Clone, Debug, PartialEq)]
pub struct MixedStrategy { pub probabilities: Vec<f64>, pub value: f64, pub exploitability: f64 }

/// Regret-matching+ for a zero-sum matrix whose rows are the AI's actions.
pub fn solve_zero_sum_cfr(payoffs: &[Vec<f64>], iterations: usize) -> Result<MixedStrategy, String> {
    solve_zero_sum_cfr_rnr(payoffs, iterations, None, 0.0)
}

/// Restricted Nash Response RNR(lambda) zero-sum CFR+ solver.
/// When `exploit_lambda > 0.0` and `opp_prior` is provided, blends the opponent's
/// strategy at each iteration with `(1 - lambda) * regret_mix + lambda * opp_prior`
/// so the AI exploits observed opponent tendencies while bounding worst-case exploitability.
pub fn solve_zero_sum_cfr_rnr(
    payoffs: &[Vec<f64>],
    iterations: usize,
    opp_prior: Option<&[f64]>,
    exploit_lambda: f64,
) -> Result<MixedStrategy, String> {
    let rows = payoffs.len();
    let cols = payoffs.first().map_or(0, Vec::len);
    if rows == 0 || cols == 0 || payoffs.iter().any(|row| row.len() != cols) { return Err("payoff matrix must be rectangular and non-empty".into()); }
    let lambda = exploit_lambda.clamp(0.0, 0.35);
    let normalized_prior = opp_prior
        .filter(|p| p.len() == cols)
        .map(normalize);
    let mut row_regret = vec![0.0_f64; rows];
    let mut col_regret = vec![0.0_f64; cols];
    let mut average = vec![0.0_f64; rows];
    let mut col_average = vec![0.0_f64; cols];
    let mut row = vec![0.0_f64; rows];
    let mut col = vec![0.0_f64; cols];
    let mut row_values = vec![0.0_f64; rows];
    let mut col_values = vec![0.0_f64; cols];
    let tau = lambda * 8.0;
    for t in 0..iterations.max(1) {
        fill_regret_strategy(&row_regret, &mut row);
        if lambda > 0.0 {
            if let Some(ref p) = normalized_prior {
                let inv_step = 1.0 / (t + 1) as f64;
                let mut tot = 0.0;
                for c in 0..cols {
                    let v = col_regret[c].max(0.0) * inv_step + tau * p[c];
                    col[c] = v;
                    tot += v;
                }
                if tot > f64::EPSILON {
                    for c in 0..cols {
                        col[c] = (1.0 - lambda) * (col[c] / tot) + lambda * p[c];
                    }
                } else {
                    col.copy_from_slice(p);
                }
            } else {
                fill_regret_strategy(&col_regret, &mut col);
            }
        } else {
            fill_regret_strategy(&col_regret, &mut col);
        }
        row_values.fill(0.0);
        col_values.fill(0.0);
        let mut value = 0.0;
        for r in 0..rows {
            let p_row = &payoffs[r];
            let r_prob = row[r];
            for c in 0..cols {
                let pay = p_row[c];
                row_values[r] += col[c] * pay;
                col_values[c] += r_prob * pay;
                value += r_prob * col[c] * pay;
            }
        }
        for r in 0..rows { row_regret[r] = (row_regret[r] + row_values[r] - value).max(0.0); average[r] += row[r]; }
        for c in 0..cols { col_regret[c] = (col_regret[c] + value - col_values[c]).max(0.0); col_average[c] += col[c]; }
    }
    let probabilities = normalize(&average);
    let col_probs = normalize(&col_average);
    let worst = (0..cols).map(|c| (0..rows).map(|r| probabilities[r] * payoffs[r][c]).sum::<f64>()).fold(f64::INFINITY, f64::min);
    let best_response = (0..rows).map(|r| (0..cols).map(|c| col_probs[c] * payoffs[r][c]).sum::<f64>()).fold(f64::NEG_INFINITY, f64::max);
    Ok(MixedStrategy { probabilities, value: worst, exploitability: (best_response - worst).max(0.0) })
}

fn fill_regret_strategy(regret: &[f64], out: &mut [f64]) {
    let mut total = 0.0;
    for (i, &r) in regret.iter().enumerate() {
        let v = r.max(0.0);
        out[i] = v;
        total += v;
    }
    if total <= f64::EPSILON {
        let u = 1.0 / out.len() as f64;
        out.fill(u);
    } else {
        let inv = 1.0 / total;
        for v in out.iter_mut() { *v *= inv; }
    }
}
fn normalize(values: &[f64]) -> Vec<f64> { let total: f64 = values.iter().sum(); if total <= f64::EPSILON { vec![1.0 / values.len() as f64; values.len()] } else { values.iter().map(|v| v / total).collect() } }

#[derive(Clone, Debug, PartialEq)]
pub struct PuctEdge { pub prior: f64, pub visits: u32, pub availability: u32, pub value_sum: f64 }

/// Availability-normalized IS-PUCT prevents an action from looking bad merely because a
/// determinization did not make it legal.
pub fn select_puct(edges: &[PuctEdge], exploration: f64, fpu: f64) -> Option<usize> {
    edges.iter().enumerate().filter(|(_, edge)| edge.availability > 0).max_by(|(_, a), (_, b)| {
        let score = |edge: &PuctEdge| {
            let q = if edge.visits == 0 { fpu } else { edge.value_sum / edge.visits as f64 };
            q + exploration * edge.prior * ((edge.availability as f64).sqrt() / (1.0 + edge.visits as f64))
        };
        score(a).partial_cmp(&score(b)).unwrap_or(Ordering::Equal)
    }).map(|(index, _)| index)
}

/// FNV-1a is intentionally simple to implement identically in the JS trace adapter.
pub fn canonical_hash(canonical_json: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in canonical_json.as_bytes() { hash ^= *byte as u64; hash = hash.wrapping_mul(0x100000001b3); }
    format!("{hash:016x}")
}

#[unsafe(no_mangle)]
pub extern "C" fn exceed_ai_protocol_version() -> u32 { PROTOCOL_VERSION }

#[cfg(test)]
mod tests {
    use super::*;
    fn belief() -> BeliefState {
        BeliefState::new(vec![
            CardBelief { card: CardCount::new("a", 2, 1, Some((1, 1)), CardType::Normal, 0, false), public: 0, known_hand: 0, out_of_play: 0, excluded_from_hand: false },
            CardBelief { card: CardCount::new("b", 2, 1, Some((1, 2)), CardType::Normal, 0, false), public: 0, known_hand: 0, out_of_play: 0, excluded_from_hand: false },
            CardBelief { card: CardCount::new("block", 2, 1, None, CardType::Normal, 0, false), public: 2, known_hand: 0, out_of_play: 0, excluded_from_hand: false },
        ], 2, 2).unwrap()
    }
    #[test] fn belief_probability_is_exact() { assert!((belief().probability_at_least_one(0) - 5.0 / 6.0).abs() < 1e-12); assert!((belief().probability_ex_ready(0) - 1.0 / 6.0).abs() < 1e-12); assert_eq!(belief().probability_at_least_one(2), 0.0); }
    #[test] fn exclusion_is_hard_constraint() { let mut state = belief(); state.set_excluded_from_hand(0, true).unwrap(); assert_eq!(state.probability_at_least_one(0), 0.0); }
    #[test] fn astral_out_of_play_and_large_deck_ex_ready() {
        let state = BeliefState::new(vec![
            CardBelief { card: CardCount::new("astral", 1, 2, Some((1, 2)), CardType::Ultra, 3, true), public: 0, known_hand: 0, out_of_play: 1, excluded_from_hand: true },
            CardBelief { card: CardCount::new("filler", 200, 1, Some((1, 2)), CardType::Normal, 0, false), public: 0, known_hand: 0, out_of_play: 0, excluded_from_hand: false },
            CardBelief { card: CardCount::new("target", 4, 1, Some((1, 2)), CardType::Special, 0, false), public: 0, known_hand: 0, out_of_play: 0, excluded_from_hand: false },
        ], 150, 54).unwrap();
        assert_eq!(state.probability_at_least_one(0), 0.0);
        let p_ex = state.probability_ex_ready(2);
        assert!(p_ex.is_finite() && p_ex > 0.0 && p_ex < 1.0, "expected finite p_ex, got {p_ex}");
    }
    #[test] fn force_pruner_preserves_expensive_cards() { let cards = vec![ForceCard { id: "cheap".into(), force: 1, discard_cost: 1.0 }, ForceCard { id: "pair".into(), force: 1, discard_cost: 9.0 }, ForceCard { id: "ultra".into(), force: 2, discard_cost: 3.0 }]; assert_eq!(choose_force_payment(&cards, 2, &[]), Some(vec!["ultra".into()])); }
    #[test] fn force_pruner_allows_overpayment_with_ultra() {
        let cards = vec![ForceCard { id: "ultra".into(), force: 2, discard_cost: 3.0 }];
        assert_eq!(choose_force_payment(&cards, 1, &[]), Some(vec!["ultra".into()]));
    }
    #[test] fn force_pruner_respects_forbidden_at_u8_max_and_ex_pair() {
        let cards = vec![
            ForceCard { id: "ex1".into(), force: 2, discard_cost: 0.1 },
            ForceCard { id: "ex2".into(), force: 2, discard_cost: 0.1 },
            ForceCard { id: "ok".into(), force: 1, discard_cost: 1.0 },
        ];
        assert_eq!(choose_force_payment(&cards, 2, &["ex1", "ex2"]), None);
        assert_eq!(choose_force_payment(&cards, 1, &["ex1", "ex2"]), Some(vec!["ok".into()]));
        let many: Vec<ForceCard> = (0..70).map(|i| ForceCard { id: format!("c{i}"), force: 1, discard_cost: 1.0 }).collect();
        assert_eq!(choose_force_payment(&many, 2, &[]).map(|v| v.len()), Some(2));
    }
    #[test] fn cfr_finds_matching_pennies_mix() {
        let result = solve_zero_sum_cfr(&vec![vec![1.0, -1.0], vec![-1.0, 1.0]], 10_000).unwrap();
        assert!((result.probabilities[0] - 0.5).abs() < 0.03);
        assert!(result.exploitability < 0.05, "exploitability was {}", result.exploitability);
    }
    #[test] fn puct_uses_availability_and_fpu() {
        let edges = vec![
            PuctEdge { prior: 0.4, visits: 0, availability: 100, value_sum: 0.0 },
            PuctEdge { prior: 0.6, visits: 0, availability: 4, value_sum: 0.0 },
        ];
        assert_eq!(select_puct(&edges, 1.35, -0.15), Some(0));
        let unvisited_vs_good = vec![
            PuctEdge { prior: 0.5, visits: 10, availability: 10, value_sum: 8.0 },
            PuctEdge { prior: 0.1, visits: 0, availability: 10, value_sum: 0.0 },
        ];
        assert_eq!(select_puct(&unvisited_vs_good, 1.35, -0.15), Some(0));
    }
    #[test] fn hash_is_stable() {
        assert_eq!(canonical_hash("{\"a\":1}"), "9c3e82dd6fcae8b1");
        assert_eq!(canonical_hash("{\"name\":\"Chun-Li—é\"}"), canonical_hash("{\"name\":\"Chun-Li\u{2014}\u{00e9}\"}"));
        println!("utf8_hash={}", canonical_hash("{\"name\":\"Chun-Li—é\"}"));
    }
    #[test] fn ggst_force_discard_cost_respects_archetype_premiums_and_lethal_override() {
        let base_ctx = ForceDiscardContext {
            gauge_is_boost_armory: false,
            seals_ultras_instead_of_discard: false,
            wild_swing_deck_purge: false,
            reshuffle_used: false,
            normals_bonus_when_exceeded: false,
            exceeded: false,
            gauge_count: 2,
            exceed_cost: 3,
            preferred_exceed_reserve_gauge: 0,
            lethal_emergency: false,
        };
        let armory_ctx = ForceDiscardContext { gauge_is_boost_armory: true, ..base_ctx.clone() };
        let cont_gauge = ForceCardTraits {
            card_type: CardType::Special,
            zone: ForceZone::Gauge,
            is_continuous_boost: true,
            is_always_miss: false,
            is_cornerstone_threat: false,
            in_range_now: false,
            is_ex_pair_in_hand: false,
            live_copies_in_hand_and_deck: 2,
        };
        let plain_gauge = ForceCardTraits { is_continuous_boost: false, ..cont_gauge.clone() };
        assert!(compute_force_discard_cost(&cont_gauge, &armory_ctx) - compute_force_discard_cost(&plain_gauge, &armory_ctx) >= 3.49);

        let hc_ctx = ForceDiscardContext { seals_ultras_instead_of_discard: true, ..base_ctx.clone() };
        let hc_ultra = ForceCardTraits {
            card_type: CardType::Ultra,
            zone: ForceZone::Hand,
            is_continuous_boost: false,
            is_always_miss: false,
            is_cornerstone_threat: true,
            in_range_now: false,
            is_ex_pair_in_hand: false,
            live_copies_in_hand_and_deck: 1,
        };
        let normal_hc_cost = compute_force_discard_cost(&hc_ultra, &hc_ctx);
        let emergency_hc_cost = compute_force_discard_cost(&hc_ultra, &ForceDiscardContext { lethal_emergency: true, ..hc_ctx });
        assert!(normal_hc_cost - emergency_hc_cost >= 5.5);

        let leo_ctx = ForceDiscardContext { wild_swing_deck_purge: true, ..base_ctx.clone() };
        let block = ForceCardTraits {
            card_type: CardType::Normal,
            zone: ForceZone::Hand,
            is_continuous_boost: false,
            is_always_miss: true,
            is_cornerstone_threat: false,
            in_range_now: false,
            is_ex_pair_in_hand: false,
            live_copies_in_hand_and_deck: 2,
        };
        assert!(compute_force_discard_cost(&block, &leo_ctx) > compute_force_discard_cost(&block, &base_ctx) + 1.1);

        let nago_ctx = ForceDiscardContext { normals_bonus_when_exceeded: true, ..base_ctx };
        let normal_card = ForceCardTraits { is_always_miss: false, ..block };
        assert!(compute_force_discard_cost(&normal_card, &nago_ctx) >= 3.19);
    }
    #[test] fn ggst_state_features_and_cancel_depth2_gate() {
        let feats = GgstStateFeatures::from_counts(5, 3, 2, 1, 3, 20, 4, 10, true);
        let arr = feats.to_array();
        assert_eq!(arr[0], 2.0);
        assert_eq!(arr[1], 2.0);
        assert_eq!(arr[2], 1.0);
        assert_eq!(arr[3], 1.0);
        assert!((arr[4] - 0.2).abs() < 1e-6);
        assert!((arr[5] - 0.5).abs() < 1e-6);
        assert_eq!(arr[6], 1.0);
        let empty = GgstStateFeatures::from_counts(0, 3, 0, 0, 5, 0, 0, 0, false).to_array();
        assert_eq!(empty[0], -3.0);
        assert_eq!(empty[3], 0.0);
        assert_eq!(empty[4], 0.0);
        assert_eq!(empty[5], 0.0);
        assert_eq!(empty[6], 0.0);

        assert!(allow_cancel_chain_depth2(true, false, 0.0));
        assert!(allow_cancel_chain_depth2(false, true, 0.75));
        assert!(!allow_cancel_chain_depth2(false, true, 0.74));
        assert!(!allow_cancel_chain_depth2(false, false, 2.0));
    }
    #[test] fn cfr_rnr_exploits_biased_opponent_prior() {
        let payoffs = vec![vec![6.0, -4.0], vec![-4.0, 6.0]];
        let nash = solve_zero_sum_cfr_rnr(&payoffs, 400, Some(&[0.85, 0.15]), 0.0).unwrap();
        let rnr = solve_zero_sum_cfr_rnr(&payoffs, 400, Some(&[0.85, 0.15]), 0.30).unwrap();
        assert!((nash.probabilities[0] - 0.5).abs() < 0.05);
        assert!(rnr.probabilities[0] > nash.probabilities[0] + 0.15);
    }
}
