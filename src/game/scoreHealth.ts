import {
  COIN_BASE_SCORE,
  COMBO_DECAY_DURATION,
  DODGE_BASE_SCORE,
  LEVEL_CLEAR_BONUS_BASE,
  LEVEL_CLEAR_BONUS_PER_LEVEL,
  LOW_HEALTH_THRESHOLD,
  MAX_PLAYER_HP,
  PLAYER_DAMAGE_ANIM_DURATION,
  PLAYER_HIT_FLASH_DURATION,
  PLAYER_INVULN_DURATION,
} from './config';
import { PlayerState } from './types';

export type DamageOutcome =
  | { type: 'IGNORED_INVULN' }
  | { type: 'BLOCKED_SHIELD' }
  | { type: 'DAMAGED'; amount: number; hpAfter: number }
  | { type: 'LETHAL'; amount: number };

export interface ComboState {
  count: number;
  multiplier: number;
  timer: number;
  maxTimer: number;
}

export function getComboMultiplier(comboCount: number): number {
  if (comboCount >= 15) return 4.0;
  if (comboCount >= 10) return 3.0;
  if (comboCount >= 7) return 2.5;
  if (comboCount >= 4) return 2.0;
  if (comboCount >= 2) return 1.5;
  return 1.0;
}

export function createComboState(): ComboState {
  return {
    count: 0,
    multiplier: 1.0,
    timer: 0,
    maxTimer: COMBO_DECAY_DURATION,
  };
}

export function registerDodgeCombo(
  combo: ComboState,
  doubleScoreActive: boolean
): { awardedPoints: number; newCount: number; multiplier: number; tierUp: boolean } {
  const prevMult = combo.multiplier;
  combo.count += 1;
  combo.multiplier = getComboMultiplier(combo.count);
  combo.timer = combo.maxTimer;
  const awardedPoints = Math.round(
    calculateScoreAward(DODGE_BASE_SCORE * combo.multiplier, doubleScoreActive)
  );
  return {
    awardedPoints,
    newCount: combo.count,
    multiplier: combo.multiplier,
    tierUp: combo.multiplier > prevMult,
  };
}

export function updateComboState(combo: ComboState, dt: number): void {
  if (combo.count <= 0) return;
  combo.timer = Math.max(0, combo.timer - dt);
  if (combo.timer <= 0) {
    resetComboState(combo);
  }
}

export function resetComboState(combo: ComboState): void {
  combo.count = 0;
  combo.multiplier = 1.0;
  combo.timer = 0;
}

export function calculateScoreAward(
  basePoints: number,
  doubleScoreActive: boolean,
  comboMultiplier = 1.0
): number {
  if (basePoints <= 0) return 0;
  const scaled = basePoints * Math.max(1, comboMultiplier);
  return doubleScoreActive ? scaled * 2 : scaled;
}

export function calculateCoinScore(doubleScoreActive: boolean, comboMultiplier = 1.0): number {
  return Math.round(calculateScoreAward(COIN_BASE_SCORE, doubleScoreActive, comboMultiplier));
}

export function calculateLevelBonus(level: number, remainingHp: number): number {
  return LEVEL_CLEAR_BONUS_BASE + (level - 1) * LEVEL_CLEAR_BONUS_PER_LEVEL + Math.round(remainingHp * 3);
}

export function isLowHealth(hp: number): boolean {
  return hp > 0 && hp <= LOW_HEALTH_THRESHOLD;
}

export function healPlayer(player: PlayerState, amount: number): number {
  if (amount <= 0 || player.hp <= 0) return 0;
  const before = player.hp;
  player.hp = Math.min(player.maxHp, MAX_PLAYER_HP, player.hp + amount);
  return player.hp - before;
}

/**
 * Applies damage to the player respecting invulnerability and Energy Shield.
 * When HP reaches 0, the run ends immediately (no extra health / auto-revive).
 */
export function applyPlayerDamage(
  player: PlayerState,
  rawDamage: number,
  options: { bypassInvuln?: boolean; isToxicDot?: boolean } = {}
): DamageOutcome {
  if (rawDamage <= 0) {
    return { type: 'IGNORED_INVULN' };
  }

  if (!options.bypassInvuln && player.invulnerableTimer > 0) {
    return { type: 'IGNORED_INVULN' };
  }

  // Energy Shield absorbs one damage event completely
  if (player.shieldActive) {
    player.shieldActive = false;
    player.invulnerableTimer = 0.75;
    player.hitFlashTimer = PLAYER_HIT_FLASH_DURATION;
    return { type: 'BLOCKED_SHIELD' };
  }

  const damage = Math.max(1, Math.round(rawDamage));
  const nextHp = Math.max(0, player.hp - damage);

  if (nextHp <= 0) {
    player.hp = 0;
    player.hitFlashTimer = 0.25;
    player.damageAnimTimer = PLAYER_DAMAGE_ANIM_DURATION;
    return { type: 'LETHAL', amount: damage };
  }

  player.hp = nextHp;
  player.hitFlashTimer = PLAYER_HIT_FLASH_DURATION;
  player.damageAnimTimer = options.isToxicDot ? 0.24 : PLAYER_DAMAGE_ANIM_DURATION;
  if (!options.isToxicDot) {
    player.invulnerableTimer = PLAYER_INVULN_DURATION;
  }
  return { type: 'DAMAGED', amount: damage, hpAfter: player.hp };
}
