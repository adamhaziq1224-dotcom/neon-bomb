import { JUMP_GRAVITY, JUMP_VELOCITY, PLAYER_BASE_SPEED } from './config';
import { LavaRiseLevelId } from './types';

export const LAVA_TOWER_RADIUS = 38;
export const LAVA_SURVIVAL_DURATION = 120;
export const LAVA_START_HEIGHT = -6.0;
export const LAVA_SPAWN_HEIGHT = 4.0;
export const LAVA_SUMMIT_HEIGHT = 140.0;
export const LAVA_ELIMINATION_FLOOR = -18.0;

export const LAVA_SPAWN_POS = {
  x: 0,
  y: LAVA_SPAWN_HEIGHT,
  z: 22,
} as const;

export type LavaPlatformKind =
  | 'LARGE_SAFE'
  | 'SMALL'
  | 'NARROW'
  | 'HIGH'
  | 'SIDE'
  | 'MOVING'
  | 'TEMPORARY'
  | 'REST';

export type LavaPlatformShape = 'BOX' | 'DISC';
export type LavaTempState = 'SOLID' | 'SHAKING' | 'GONE';
export type LavaMoveAxis = 'NONE' | 'X' | 'Z' | 'Y' | 'TANGENT';

export interface LavaPlatformEntity {
  id: number;
  routeOrder: number; // >= 0 for primary climb route, -1 for optional side/shortcut platform
  kind: LavaPlatformKind;
  zoneIndex: 1 | 2 | 3 | 4 | 5;
  shape: LavaPlatformShape;
  baseX: number;
  baseY: number;
  baseZ: number;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  width: number;
  height: number;
  depth: number;
  radius: number;
  yaw: number;
  checkered: boolean;
  hasHazardCross: boolean;
  moveAxis: LavaMoveAxis;
  moveAmp: number;
  moveSpeed: number;
  movePhase: number;
  tempState: LavaTempState;
  tempTimer: number;
  tempShakeDuration: number;
  tempRespawnDuration: number;
  color: string;
  accentColor: string;
}

export interface LavaLadderEntity {
  id: number;
  x: number;
  z: number;
  bottomY: number;
  topY: number;
  facingX: number;
  facingZ: number;
  width: number;
  zoneIndex: 1 | 2 | 3 | 4 | 5;
  topPlatformId: number;
}

export interface LavaZoneSpec {
  index: 1 | 2 | 3 | 4 | 5;
  name: string;
  minY: number;
  maxY: number;
  accentColor: string;
}

export const LAVA_ZONES: ReadonlyArray<LavaZoneSpec> = [
  { index: 1, name: 'ZONE 1 · THE ESCAPE', minY: 0, maxY: 32, accentColor: '#FF9100' },
  { index: 2, name: 'ZONE 2 · THE ASCENT', minY: 32, maxY: 64, accentColor: '#FF6D00' },
  { index: 3, name: 'ZONE 3 · THE BROKEN TOWER', minY: 64, maxY: 96, accentColor: '#FF5722' },
  { index: 4, name: 'ZONE 4 · THE HOT ZONE', minY: 96, maxY: 128, accentColor: '#FF3D00' },
  { index: 5, name: 'ZONE 5 · THE FINAL ASCENT', minY: 128, maxY: 220, accentColor: '#FACC15' },
];

export function getLavaZoneForHeight(y: number, towerHeight = LAVA_SUMMIT_HEIGHT): LavaZoneSpec {
  const span = Math.max(80, towerHeight - LAVA_SPAWN_HEIGHT);
  const progress = Math.max(0, Math.min(1, (y - LAVA_SPAWN_HEIGHT) / span));
  if (progress >= 0.8) return LAVA_ZONES[4];
  if (progress >= 0.6) return LAVA_ZONES[3];
  if (progress >= 0.4) return LAVA_ZONES[2];
  if (progress >= 0.2) return LAVA_ZONES[1];
  return LAVA_ZONES[0];
}

// ============================================================================
// EXPERIENCE-SCALED DOUBLE-JUMP SYSTEM (LAVA RISE EXCLUSIVE)
// ============================================================================

export interface DoubleJumpTierSpec {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  minXp: number;
  nextLevelXp: number | null;
  velocityMultiplier: number;
  airControlMultiplier: number;
  accentColor: string;
}

export const DOUBLE_JUMP_TIERS: ReadonlyArray<DoubleJumpTierSpec> = [
  {
    level: 1,
    title: 'INITIATE',
    minXp: 0,
    nextLevelXp: 150,
    velocityMultiplier: 0.94,
    airControlMultiplier: 1.0,
    accentColor: '#FF9100',
  },
  {
    level: 2,
    title: 'CLIMBER',
    minXp: 150,
    nextLevelXp: 400,
    velocityMultiplier: 1.01,
    airControlMultiplier: 1.08,
    accentColor: '#FACC15',
  },
  {
    level: 3,
    title: 'VAULTER',
    minXp: 400,
    nextLevelXp: 750,
    velocityMultiplier: 1.08,
    airControlMultiplier: 1.16,
    accentColor: '#38BDF8',
  },
  {
    level: 4,
    title: 'SKYRUNNER',
    minXp: 750,
    nextLevelXp: 1200,
    velocityMultiplier: 1.15,
    airControlMultiplier: 1.24,
    accentColor: '#00F5D4',
  },
  {
    level: 5,
    title: 'INFERNO APEX',
    minXp: 1200,
    nextLevelXp: null,
    velocityMultiplier: 1.22,
    airControlMultiplier: 1.32,
    accentColor: '#FF2E63',
  },
];

export interface DoubleJumpExperienceStats {
  xp: number;
  level: 1 | 2 | 3 | 4 | 5;
  maxLevel: 5;
  title: string;
  velocityMultiplier: number;
  doubleJumpVelocity: number;
  overdriveDoubleJumpVelocity: number;
  airControlMultiplier: number;
  xpProgressPct: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  accentColor: string;
}

export function computeDoubleJumpStats(rawXp: number): DoubleJumpExperienceStats {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let tier = DOUBLE_JUMP_TIERS[0];
  for (let i = DOUBLE_JUMP_TIERS.length - 1; i >= 0; i--) {
    if (xp >= DOUBLE_JUMP_TIERS[i].minXp) {
      tier = DOUBLE_JUMP_TIERS[i];
      break;
    }
  }

  const xpIntoLevel = xp - tier.minXp;
  const xpNeededForNext = tier.nextLevelXp !== null ? tier.nextLevelXp - tier.minXp : 0;
  const xpProgressPct =
    tier.nextLevelXp !== null && xpNeededForNext > 0
      ? Math.max(0, Math.min(100, (xpIntoLevel / xpNeededForNext) * 100))
      : 100;

  return {
    xp,
    level: tier.level,
    maxLevel: 5,
    title: tier.title,
    velocityMultiplier: tier.velocityMultiplier,
    doubleJumpVelocity: JUMP_VELOCITY * tier.velocityMultiplier,
    overdriveDoubleJumpVelocity: JUMP_VELOCITY * (tier.velocityMultiplier + 0.1),
    airControlMultiplier: tier.airControlMultiplier,
    xpProgressPct,
    xpIntoLevel,
    xpNeededForNext,
    accentColor: tier.accentColor,
  };
}

// ============================================================================
// 6 RANDOMIZED LAVA RISE VERTICAL PARKOUR LEVEL CONFIGURATIONS
// ============================================================================

export interface LavaRiseLevelConfig {
  id: LavaRiseLevelId;
  name: string;
  subtitle: string;
  difficultyLabel: 'STANDARD' | 'MODERATE' | 'HIGH' | 'SEVERE' | 'EXTREME' | 'APEX';
  description: string;
  accentColor: string;
  secondaryColor: string;
  lavaTintHex: number;
  wallRingColorHex: number;
  towerHeight: number;
  lavaPeakHeight120s: number;
  lavaCurveKeyframes: readonly [number, number, number, number]; // y at 30s, 60s, 90s, 120s
  // Procedural platform generation controls
  minEdgeGap: number;
  maxEdgeGap: number;
  minStepDy: number;
  maxStepDy: number;
  minPlatformSize: number;
  maxPlatformSize: number;
  movingProbability: number;
  movingSpeedRange: readonly [number, number];
  movingAmpRange: readonly [number, number];
  temporaryProbability: number;
  tempShakeDuration: number;
  narrowProbability: number;
  shortcutProbability: number;
  recoveryEverySteps: number;
  targetLadderCount: number;
  zigzagSwitchChance: number;
  crossShaftChance: number;
  sizeTag: string;
  challengeTag: string;
}

export const TOTAL_LAVA_RISE_LEVELS = 6;

export const LAVA_RISE_LEVELS: ReadonlyArray<LavaRiseLevelConfig> = [
  {
    id: 1,
    name: 'ESCAPE',
    subtitle: 'Foundational Vertical Parkour',
    difficultyLabel: 'STANDARD',
    description:
      'Wide futuristic slabs, moderate randomized gaps, branching climb routes, and glowing ladders to outpace the opening magma surge.',
    accentColor: '#FF9100',
    secondaryColor: '#00F5D4',
    lavaTintHex: 0xff5a14,
    wallRingColorHex: 0xff8c24,
    towerHeight: 146,
    lavaPeakHeight120s: 132,
    lavaCurveKeyframes: [24, 56, 94, 132],
    minEdgeGap: 2.3,
    maxEdgeGap: 5.3,
    minStepDy: 2.0,
    maxStepDy: 2.65,
    minPlatformSize: 7.4,
    maxPlatformSize: 9.8,
    movingProbability: 0.08,
    movingSpeedRange: [0.95, 1.25],
    movingAmpRange: [2.4, 3.2],
    temporaryProbability: 0.06,
    tempShakeDuration: 1.05,
    narrowProbability: 0.0,
    shortcutProbability: 0.36,
    recoveryEverySteps: 6,
    targetLadderCount: 6,
    zigzagSwitchChance: 0.34,
    crossShaftChance: 0.24,
    sizeTag: 'LARGE PADS',
    challengeTag: 'MULTI-ROUTE ESCAPE',
  },
  {
    id: 2,
    name: 'FRACTURE',
    subtitle: 'Unpredictable Zig-Zag Ascent',
    difficultyLabel: 'MODERATE',
    description:
      'Staggered medium platforms with sudden left/right switchbacks, inward cross-shaft jumps, and varied elevations demanding route planning.',
    accentColor: '#F59E0B',
    secondaryColor: '#38BDF8',
    lavaTintHex: 0xff4800,
    wallRingColorHex: 0xf59e0b,
    towerHeight: 154,
    lavaPeakHeight120s: 140,
    lavaCurveKeyframes: [26, 60, 100, 140],
    minEdgeGap: 3.1,
    maxEdgeGap: 6.4,
    minStepDy: 2.1,
    maxStepDy: 2.8,
    minPlatformSize: 6.0,
    maxPlatformSize: 8.2,
    movingProbability: 0.14,
    movingSpeedRange: [1.05, 1.38],
    movingAmpRange: [2.8, 3.6],
    temporaryProbability: 0.12,
    tempShakeDuration: 0.95,
    narrowProbability: 0.12,
    shortcutProbability: 0.42,
    recoveryEverySteps: 7,
    targetLadderCount: 6,
    zigzagSwitchChance: 0.56,
    crossShaftChance: 0.34,
    sizeTag: 'MED-LARGE',
    challengeTag: 'ZIG-ZAG SWITCHBACKS',
  },
  {
    id: 3,
    name: 'OVERLOAD',
    subtitle: 'Precision Long-Jump Parkour',
    difficultyLabel: 'HIGH',
    description:
      'Tighter platforms, longer forward & diagonal leaps, steeper elevation climbs, risky shortcuts, and scarce recovery decks.',
    accentColor: '#FF5722',
    secondaryColor: '#FACC15',
    lavaTintHex: 0xf93b00,
    wallRingColorHex: 0xff5722,
    towerHeight: 162,
    lavaPeakHeight120s: 148,
    lavaCurveKeyframes: [28, 64, 106, 148],
    minEdgeGap: 3.9,
    maxEdgeGap: 7.4,
    minStepDy: 2.2,
    maxStepDy: 2.95,
    minPlatformSize: 5.0,
    maxPlatformSize: 6.9,
    movingProbability: 0.18,
    movingSpeedRange: [1.15, 1.48],
    movingAmpRange: [3.0, 4.0],
    temporaryProbability: 0.18,
    tempShakeDuration: 0.88,
    narrowProbability: 0.24,
    shortcutProbability: 0.46,
    recoveryEverySteps: 8,
    targetLadderCount: 5,
    zigzagSwitchChance: 0.62,
    crossShaftChance: 0.38,
    sizeTag: 'MED-SMALL',
    challengeTag: 'LONG PRECISION LEAPS',
  },
  {
    id: 4,
    name: 'SHIFT',
    subtitle: 'Multi-Axis Moving Platforms',
    difficultyLabel: 'SEVERE',
    description:
      'Gliding platforms oscillate horizontally, tangentially, and vertically. Time your jumps cleanly or pivot onto alternate static flanks.',
    accentColor: '#00E5FF',
    secondaryColor: '#FF9100',
    lavaTintHex: 0xff5500,
    wallRingColorHex: 0x00e5ff,
    towerHeight: 166,
    lavaPeakHeight120s: 152,
    lavaCurveKeyframes: [29, 66, 109, 152],
    minEdgeGap: 3.5,
    maxEdgeGap: 7.0,
    minStepDy: 2.15,
    maxStepDy: 2.85,
    minPlatformSize: 5.4,
    maxPlatformSize: 7.2,
    movingProbability: 0.48,
    movingSpeedRange: [1.22, 1.66],
    movingAmpRange: [3.0, 4.3],
    temporaryProbability: 0.12,
    tempShakeDuration: 0.86,
    narrowProbability: 0.14,
    shortcutProbability: 0.45,
    recoveryEverySteps: 8,
    targetLadderCount: 6,
    zigzagSwitchChance: 0.54,
    crossShaftChance: 0.36,
    sizeTag: 'MEDIUM',
    challengeTag: 'TIMING MOVING GATES',
  },
  {
    id: 5,
    name: 'COLLAPSE',
    subtitle: 'Unstable Fracturing Tower',
    difficultyLabel: 'EXTREME',
    description:
      'Shattering temporary blocks vanish moments after touchdown alongside narrow beams, wide voids, and rare safe anchor decks.',
    accentColor: '#F43F5E',
    secondaryColor: '#FACC15',
    lavaTintHex: 0xe11d48,
    wallRingColorHex: 0xf43f5e,
    towerHeight: 170,
    lavaPeakHeight120s: 156,
    lavaCurveKeyframes: [30, 68, 112, 156],
    minEdgeGap: 4.1,
    maxEdgeGap: 7.8,
    minStepDy: 2.2,
    maxStepDy: 2.98,
    minPlatformSize: 4.5,
    maxPlatformSize: 6.1,
    movingProbability: 0.16,
    movingSpeedRange: [1.28, 1.68],
    movingAmpRange: [3.1, 4.2],
    temporaryProbability: 0.44,
    tempShakeDuration: 0.78,
    narrowProbability: 0.32,
    shortcutProbability: 0.48,
    recoveryEverySteps: 10,
    targetLadderCount: 5,
    zigzagSwitchChance: 0.68,
    crossShaftChance: 0.42,
    sizeTag: 'SMALL & NARROW',
    challengeTag: 'VANISHING PLATFORMS',
  },
  {
    id: 6,
    name: 'INFERNO',
    subtitle: 'Ultimate Randomized Vertical Survival',
    difficultyLabel: 'APEX',
    description:
      'Maximum volcanic pressure combining moving tracks, fracturing blocks, narrow bridges, long jumps, ladders, and high-risk shortcuts.',
    accentColor: '#FF2E63',
    secondaryColor: '#FACC15',
    lavaTintHex: 0xdc2626,
    wallRingColorHex: 0xff2e63,
    towerHeight: 178,
    lavaPeakHeight120s: 164,
    lavaCurveKeyframes: [32, 72, 118, 164],
    minEdgeGap: 4.3,
    maxEdgeGap: 8.2,
    minStepDy: 2.25,
    maxStepDy: 3.05,
    minPlatformSize: 4.3,
    maxPlatformSize: 6.8,
    movingProbability: 0.3,
    movingSpeedRange: [1.3, 1.75],
    movingAmpRange: [3.2, 4.4],
    temporaryProbability: 0.3,
    tempShakeDuration: 0.74,
    narrowProbability: 0.26,
    shortcutProbability: 0.54,
    recoveryEverySteps: 11,
    targetLadderCount: 6,
    zigzagSwitchChance: 0.72,
    crossShaftChance: 0.46,
    sizeTag: 'MIXED CHAOS',
    challengeTag: 'ALL HAZARDS COMBINED',
  },
];

export function clampLavaRiseLevelId(level: number): LavaRiseLevelId {
  const n = Math.floor(Number.isFinite(level) ? level : 1);
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  if (n === 5) return 5;
  return 6;
}

export function getLavaRiseLevelConfig(levelId: LavaRiseLevelId | number): LavaRiseLevelConfig {
  const safeId = clampLavaRiseLevelId(levelId);
  return LAVA_RISE_LEVELS[safeId - 1];
}

/**
 * Deterministic synchronized lava height strictly tied to the 120-second survival timer
 * and tuned per Lava Rise level (1..6) so rising magma applies real climbing pressure
 * without ever slowing down the player's base speed.
 */
export function computeLavaHeightForLevel(
  elapsedSeconds: number,
  levelId: LavaRiseLevelId | number = 1
): number {
  const cfg = getLavaRiseLevelConfig(levelId);
  const [y30, y60, y90, y120] = cfg.lavaCurveKeyframes;
  const t = Math.max(0, Math.min(LAVA_SURVIVAL_DURATION, elapsedSeconds));

  if (t <= 30) {
    return LAVA_START_HEIGHT + (y30 - LAVA_START_HEIGHT) * (t / 30);
  }
  if (t <= 60) {
    return y30 + (y60 - y30) * ((t - 30) / 30);
  }
  if (t <= 90) {
    return y60 + (y90 - y60) * ((t - 60) / 30);
  }
  return y90 + (y120 - y90) * ((t - 90) / 30);
}

// ============================================================================
// SEEDED PRNG & PHYSICS REACHABILITY MATH
// ============================================================================

let seedEntropyCounter = 1;

export function generateLavaLayoutSeed(levelId: LavaRiseLevelId): number {
  seedEntropyCounter = (seedEntropyCounter + 1) % 100000;
  const now = Date.now() >>> 0;
  const rand = Math.floor(Math.random() * 0x7fffffff) >>> 0;
  const mixed = (now ^ (rand * 2654435761) ^ (levelId * 7919) ^ (seedEntropyCounter * 104729)) >>> 0;
  return (mixed % 899999999) + 100000000;
}

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes maximum realistic single-jump horizontal reach (units) at elevation delta `dy`
 * using the game's actual player movement speed, jump velocity, and gravity.
 */
export function computeSingleJumpHorizontalReach(dy: number): number {
  const maxPeak = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * JUMP_GRAVITY); // ~3.608u
  if (dy >= maxPeak - 0.12) return 0;
  const disc = Math.max(0, JUMP_VELOCITY * JUMP_VELOCITY - 2 * JUMP_GRAVITY * Math.max(0, dy));
  const airTime = (JUMP_VELOCITY + Math.sqrt(disc)) / JUMP_GRAVITY;
  // 0.72 efficiency factor leaves clean margin for human timing without needing speed boosts
  return PLAYER_BASE_SPEED * 0.72 * airTime;
}

function getPlatformFootprintRadius(p: Pick<LavaPlatformEntity, 'shape' | 'radius' | 'width' | 'depth'>): number {
  return p.shape === 'DISC' ? p.radius : Math.hypot(p.width * 0.5, p.depth * 0.5);
}

function getPlatformMinHalfExtent(p: Pick<LavaPlatformEntity, 'shape' | 'radius' | 'width' | 'depth'>): number {
  return p.shape === 'DISC' ? p.radius : Math.min(p.width, p.depth) * 0.5;
}

function makePlatform(
  id: number,
  def: {
    routeOrder: number;
    kind: LavaPlatformKind;
    zoneIndex: 1 | 2 | 3 | 4 | 5;
    shape: LavaPlatformShape;
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    radius: number;
    yaw?: number;
    checkered?: boolean;
    hasHazardCross?: boolean;
    moveAxis?: LavaMoveAxis;
    moveAmp?: number;
    moveSpeed?: number;
    movePhase?: number;
    tempShakeDuration?: number;
    levelAccent: string;
  }
): LavaPlatformEntity {
  const paletteByKind: Record<LavaPlatformKind, { color: string; accent: string }> = {
    LARGE_SAFE: { color: '#334155', accent: def.levelAccent },
    SMALL: { color: '#475569', accent: '#FACC15' },
    NARROW: { color: '#1E293B', accent: '#FB7185' },
    HIGH: { color: '#3B4259', accent: '#FF5722' },
    SIDE: { color: '#2E3A52', accent: '#38BDF8' },
    MOVING: { color: '#1E293B', accent: '#00E5FF' },
    TEMPORARY: { color: '#4A2538', accent: '#F43F5E' },
    REST: { color: '#273043', accent: '#00F5D4' },
  };
  const pal = paletteByKind[def.kind];
  return {
    id,
    routeOrder: def.routeOrder,
    kind: def.kind,
    zoneIndex: def.zoneIndex,
    shape: def.shape,
    baseX: Number(def.x.toFixed(2)),
    baseY: Number(def.y.toFixed(2)),
    baseZ: Number(def.z.toFixed(2)),
    x: Number(def.x.toFixed(2)),
    y: Number(def.y.toFixed(2)),
    z: Number(def.z.toFixed(2)),
    prevX: Number(def.x.toFixed(2)),
    prevY: Number(def.y.toFixed(2)),
    prevZ: Number(def.z.toFixed(2)),
    width: Number(def.width.toFixed(2)),
    height: Number(def.height.toFixed(2)),
    depth: Number(def.depth.toFixed(2)),
    radius: Number(def.radius.toFixed(2)),
    yaw: Number((def.yaw ?? 0).toFixed(3)),
    checkered: Boolean(def.checkered),
    hasHazardCross: Boolean(def.hasHazardCross),
    moveAxis: def.moveAxis ?? 'NONE',
    moveAmp: Number((def.moveAmp ?? 0).toFixed(2)),
    moveSpeed: Number((def.moveSpeed ?? 1.2).toFixed(2)),
    movePhase: Number((def.movePhase ?? 0).toFixed(2)),
    tempState: 'SOLID',
    tempTimer: 0,
    tempShakeDuration: def.tempShakeDuration ?? 0.9,
    tempRespawnDuration: 3.2,
    color: pal.color,
    accentColor: pal.accent,
  };
}

export interface ReachabilityReport {
  valid: boolean;
  checkedSteps: number;
  maxStepDy: number;
  maxEdgeGap: number;
  overlapCount: number;
  issues: string[];
}

/**
 * Strictly validates every generated Lava Rise layout before gameplay starts:
 * 1. Zero platforms spawning inside or too close to starting lava.
 * 2. Zero platforms exceeding tower shaft walls.
 * 3. Zero overlapping/intersecting platform footprints at similar heights.
 * 4. Every sequential primary-route step is reachable via real jump physics or a connected ladder.
 * 5. No trivial bypass letting the player jump straight from spawn to the upper tower.
 * 6. No dead-end side/shortcut platforms isolated from the primary climbing route.
 */
export function validateLavaRiseReachability(
  platforms: LavaPlatformEntity[],
  ladders: LavaLadderEntity[],
  levelConfig?: LavaRiseLevelConfig
): ReachabilityReport {
  const issues: string[] = [];
  let overlapCount = 0;

  const primary = platforms
    .filter((p) => p.routeOrder >= 0)
    .sort((a, b) => a.routeOrder - b.routeOrder);

  if (primary.length < 15) {
    issues.push(`Too few primary climb platforms (${primary.length})`);
  }

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.baseY <= LAVA_START_HEIGHT + 2.0) {
      issues.push(`Platform ${p.id} spawns too close to or inside starting lava (y=${p.baseY})`);
    }
    const radialExtent = Math.hypot(p.baseX, p.baseZ) + getPlatformFootprintRadius(p);
    if (radialExtent > LAVA_TOWER_RADIUS + 1.2) {
      issues.push(`Platform ${p.id} exceeds tower shaft radius (${radialExtent.toFixed(1)}u)`);
    }
  }

  // Overlap check across all pairs at nearby elevations
  for (let i = 0; i < platforms.length; i++) {
    const a = platforms[i];
    const rA = getPlatformMinHalfExtent(a);
    for (let j = i + 1; j < platforms.length; j++) {
      const b = platforms[j];
      if (Math.abs(a.baseY - b.baseY) > 2.0) continue;
      const rB = getPlatformMinHalfExtent(b);
      const dist = Math.hypot(a.baseX - b.baseX, a.baseZ - b.baseZ);
      if (dist < rA + rB - 0.15) {
        overlapCount++;
        issues.push(`Platforms ${a.id} and ${b.id} overlap horizontally (dist=${dist.toFixed(2)})`);
      }
    }
  }

  let maxStepDy = 0;
  let maxEdgeGap = 0;
  const maxSingleJumpDy = 3.25; // Peak single jump is 3.61u
  const maxAllowedEdgeGap = Math.max(9.6, (levelConfig?.maxEdgeGap ?? 8.5) + 1.4);

  for (let i = 1; i < primary.length; i++) {
    const a = primary[i - 1];
    const b = primary[i];
    const dy = b.baseY - a.baseY;
    const centerDist = Math.hypot(b.baseX - a.baseX, b.baseZ - a.baseZ);
    const radA = getPlatformMinHalfExtent(a);
    const radB = getPlatformMinHalfExtent(b);
    const edgeGap = Math.max(0, centerDist - radA - radB);

    const hasConnectingLadder = ladders.some(
      (l) =>
        l.topPlatformId === b.id &&
        l.bottomY <= a.baseY + 0.7 &&
        Math.hypot(l.x - a.baseX, l.z - a.baseZ) <= Math.max(radA, getPlatformFootprintRadius(a)) + 10.5
    );

    if (!hasConnectingLadder) {
      maxStepDy = Math.max(maxStepDy, dy);
      maxEdgeGap = Math.max(maxEdgeGap, edgeGap);
      const physReach = computeSingleJumpHorizontalReach(Math.max(0, dy));
      const allowedGap = Math.min(maxAllowedEdgeGap, physReach + 0.8);
      if (dy > maxSingleJumpDy) {
        issues.push(
          `Step ${a.routeOrder}->${b.routeOrder} vertical gap too high without ladder (dy=${dy.toFixed(2)})`
        );
      }
      if (edgeGap > allowedGap) {
        issues.push(
          `Step ${a.routeOrder}->${b.routeOrder} horizontal gap too wide (gap=${edgeGap.toFixed(2)}, allowed=${allowedGap.toFixed(2)})`
        );
      }
    }
  }

  // Anti-bypass check: no non-adjacent upper platform (>45u above spawn) within trivial jump of spawn
  const spawn = primary[0];
  if (spawn) {
    for (let i = 1; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.baseY >= spawn.baseY + 45) {
        const hasDirectLadderFromSpawn = ladders.some(
          (l) => l.topPlatformId === p.id && l.bottomY <= spawn.baseY + 2
        );
        if (hasDirectLadderFromSpawn) {
          issues.push(`Trivial bypass ladder connects spawn directly to y=${p.baseY}`);
        }
      }
    }
  }

  // Ensure no side/shortcut platform traps the player in a dead end:
  // every optional platform must have a primary platform reachable within safe jump or controlled drop.
  for (let i = 0; i < platforms.length; i++) {
    const opt = platforms[i];
    if (opt.routeOrder >= 0) continue;
    const radOpt = getPlatformMinHalfExtent(opt);
    const hasExit = primary.some((target) => {
      const dy = target.baseY - opt.baseY;
      if (dy > 3.25 || dy < -9.5) return false;
      const edgeGap = Math.max(
        0,
        Math.hypot(target.baseX - opt.baseX, target.baseZ - opt.baseZ) -
          radOpt -
          getPlatformMinHalfExtent(target)
      );
      return edgeGap <= 9.2;
    });
    if (!hasExit) {
      issues.push(`Optional platform ${opt.id} is an isolated dead end`);
    }
  }

  return {
    valid: issues.length === 0,
    checkedSteps: Math.max(0, primary.length - 1),
    maxStepDy,
    maxEdgeGap,
    overlapCount,
    issues,
  };
}

export interface GeneratedLavaLayout {
  levelId: LavaRiseLevelId;
  seed: number;
  towerHeight: number;
  platforms: LavaPlatformEntity[];
  ladders: LavaLadderEntity[];
  report: ReachabilityReport;
}

function buildSingleAttemptLayout(
  config: LavaRiseLevelConfig,
  seed: number
): { platforms: LavaPlatformEntity[]; ladders: LavaLadderEntity[] } {
  const rng = createSeededRng(seed);
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const platforms: LavaPlatformEntity[] = [];
  const ladders: LavaLadderEntity[] = [];
  let nextPlatformId = 1;
  let nextLadderId = 1;

  const pushPlat = (
    def: Omit<Parameters<typeof makePlatform>[1], 'levelAccent'>
  ): LavaPlatformEntity => {
    const p = makePlatform(nextPlatformId++, { ...def, levelAccent: config.accentColor });
    platforms.push(p);
    return p;
  };

  const attachLadder = (
    topPlatform: LavaPlatformEntity,
    bottomY: number,
    towardX: number,
    towardZ: number
  ): LavaLadderEntity => {
    const dx = towardX - topPlatform.baseX;
    const dz = towardZ - topPlatform.baseZ;
    const mag = Math.hypot(dx, dz) || 1;
    const nx = dx / mag;
    const nz = dz / mag;
    const edgeOffset =
      topPlatform.shape === 'DISC'
        ? topPlatform.radius + 0.35
        : Math.max(topPlatform.width, topPlatform.depth) * 0.5 + 0.35;
    const lx = topPlatform.baseX + nx * edgeOffset;
    const lz = topPlatform.baseZ + nz * edgeOffset;
    const ladder: LavaLadderEntity = {
      id: nextLadderId++,
      x: Number(lx.toFixed(2)),
      z: Number(lz.toFixed(2)),
      bottomY: Number(bottomY.toFixed(2)),
      topY: topPlatform.baseY,
      facingX: Number(nx.toFixed(3)),
      facingZ: Number(nz.toFixed(3)),
      width: 2.8,
      zoneIndex: topPlatform.zoneIndex,
      topPlatformId: topPlatform.id,
    };
    ladders.push(ladder);
    return ladder;
  };

  const hasConflict = (x: number, y: number, z: number, footRadius: number, minHalf: number): boolean => {
    // 1. Inside shaft wall with comfortable clearance
    if (Math.hypot(x, z) + footRadius > LAVA_TOWER_RADIUS - 1.8) return true;
    // 2. Above lava floor
    if (y <= LAVA_START_HEIGHT + 3.0) return true;
    // 2b. Keep third-person spawn camera sightline (behind z=22 looking toward -Z) unobstructed
    if (y < LAVA_SPAWN_HEIGHT + 18 && z > LAVA_SPAWN_POS.z - 5 && Math.abs(x) < 15 + footRadius) {
      return true;
    }
    // 3. No overlapping footprints & no direct vertical stacking right overhead
    for (let i = 0; i < platforms.length; i++) {
      const other = platforms[i];
      const dy = Math.abs(y - other.baseY);
      const dist = Math.hypot(x - other.baseX, z - other.baseZ);
      const otherMinHalf = getPlatformMinHalfExtent(other);
      if (dy <= 2.35 && dist < minHalf + otherMinHalf + 0.85) {
        return true;
      }
      // Prevent boring stacked columns or headroom collisions directly overhead
      if (dy > 2.35 && dy < 6.4 && dist < Math.min(minHalf, otherMinHalf) * 0.72) {
        return true;
      }
    }
    return false;
  };

  // 1. Spawn Anchor Deck (always safe at y = 4.0, z = 22 facing -Z into the tower)
  const spawnPad = pushPlat({
    routeOrder: 0,
    kind: 'LARGE_SAFE',
    zoneIndex: 1,
    shape: 'BOX',
    x: 0,
    y: LAVA_SPAWN_HEIGHT,
    z: LAVA_SPAWN_POS.z,
    width: 13.4,
    height: 1.5,
    depth: 9.6,
    radius: 6.5,
    checkered: false,
  });

  // 2. Immediate Visible First Jump directly in front of spawn camera (-Z) with randomized left/right offset
  const openSide = rng() < 0.5 ? -1 : 1;
  const step1X = openSide * randRange(3.2, 8.2);
  const step1Z = randRange(9.4, 12.6);
  const step1W = randRange(config.minPlatformSize + 0.6, config.maxPlatformSize + 0.5);
  const step1D = randRange(config.minPlatformSize * 0.88, config.maxPlatformSize * 0.92);
  let prevPlat = pushPlat({
    routeOrder: 1,
    kind: 'LARGE_SAFE',
    zoneIndex: 1,
    shape: rng() < 0.35 ? 'DISC' : 'BOX',
    x: step1X,
    y: LAVA_SPAWN_HEIGHT + randRange(2.05, 2.55),
    z: step1Z,
    width: step1W,
    height: 1.15,
    depth: step1D,
    radius: Math.max(step1W, step1D) * 0.5,
    yaw: randRange(-0.45, 0.45),
    checkered: true,
    hasHazardCross: rng() < 0.35,
  });

  // Also mount a vertical shortcut ladder on the opposite edge of spawnPad for immediate ladder discovery
  const spawnLadderSide = -openSide;
  const spawnShortcutY = LAVA_SPAWN_HEIGHT + 7.2;
  const spawnShortcut = pushPlat({
    routeOrder: -1,
    kind: 'SIDE',
    zoneIndex: 1,
    shape: 'BOX',
    x: spawnLadderSide * 10.6,
    y: spawnShortcutY,
    z: LAVA_SPAWN_POS.z - 1.5,
    width: 6.4,
    height: 1.1,
    depth: 6.4,
    radius: 3.4,
    checkered: true,
  });
  attachLadder(spawnShortcut, spawnPad.baseY, spawnPad.baseX, spawnPad.baseZ);

  // Plan which vertical heights get vertical climbable truss ladders
  const ladderTargets: number[] = [];
  const climbSpan = config.towerHeight - LAVA_SPAWN_HEIGHT - 18;
  const interiorLadders = Math.max(3, config.targetLadderCount - 2);
  for (let i = 1; i <= interiorLadders; i++) {
    const frac = i / (interiorLadders + 1);
    const jitter = randRange(-4.5, 4.5);
    ladderTargets.push(LAVA_SPAWN_HEIGHT + 12 + frac * climbSpan + jitter);
  }
  let nextLadderTargetIdx = 0;

  // Direction state: flips unpredictably for zig-zag/switchback parkour (no monotonous spiral!)
  let angularDir = openSide;
  let routeOrder = 2;
  let stepsSinceRecovery = 1;
  let movingCount = 0;
  let tempCount = 0;
  let narrowCount = 0;

  const targetApproachY = config.towerHeight - 7.5;

  while (prevPlat.baseY < targetApproachY && routeOrder < 92) {
    const curY = prevPlat.baseY;
    const zone = getLavaZoneForHeight(curY, config.towerHeight);
    const shouldPlaceLadderTier =
      nextLadderTargetIdx < ladderTargets.length &&
      curY >= ladderTargets[nextLadderTargetIdx] &&
      curY < targetApproachY - 8;

    const isRecoveryStep =
      !shouldPlaceLadderTier && stepsSinceRecovery >= config.recoveryEverySteps;

    // Pick platform kind & dimensions based on level config & variety guarantees
    let kind: LavaPlatformKind = 'SMALL';
    let shape: LavaPlatformShape = 'BOX';
    let width = randRange(config.minPlatformSize, config.maxPlatformSize);
    let depth = randRange(config.minPlatformSize * 0.86, config.maxPlatformSize * 0.96);
    let moveAxis: LavaMoveAxis = 'NONE';
    let moveAmp = 0;
    let moveSpeed = 1.2;
    let movePhase = randRange(0, Math.PI * 2);
    let checkered = false;
    let hasHazardCross = false;

    if (shouldPlaceLadderTier || isRecoveryStep) {
      kind = 'REST';
      shape = rng() < 0.3 ? 'DISC' : 'BOX';
      width = randRange(8.6, 10.4);
      depth = shape === 'DISC' ? width : randRange(7.4, 8.8);
      stepsSinceRecovery = 0;
    } else {
      stepsSinceRecovery++;
      const roll = rng();
      const forceMoving =
        config.movingProbability >= 0.35 && routeOrder > 8 && movingCount < 4 && roll < 0.72;
      const forceTemp =
        config.temporaryProbability >= 0.35 && routeOrder > 10 && tempCount < 4 && roll < 0.72;
      const forceNarrow =
        config.narrowProbability >= 0.24 && routeOrder > 12 && narrowCount < 3 && roll < 0.65;

      if (forceMoving || roll < config.movingProbability) {
        kind = 'MOVING';
        shape = 'BOX';
        width = Math.max(5.2, randRange(config.minPlatformSize, config.maxPlatformSize));
        depth = Math.max(4.8, randRange(config.minPlatformSize * 0.85, config.maxPlatformSize * 0.9));
        const axes: LavaMoveAxis[] = ['X', 'Z', 'TANGENT', 'Y'];
        // Y-axis vertical movers appear mostly on Level 4 & Level 6
        const axisPool = config.id === 4 || config.id === 6 ? axes : axes.slice(0, 3);
        moveAxis = axisPool[Math.floor(rng() * axisPool.length)];
        moveAmp =
          moveAxis === 'Y'
            ? randRange(1.4, 2.2)
            : randRange(config.movingAmpRange[0], config.movingAmpRange[1]);
        moveSpeed = randRange(config.movingSpeedRange[0], config.movingSpeedRange[1]);
        movingCount++;
      } else if (forceTemp || roll < config.movingProbability + config.temporaryProbability) {
        kind = 'TEMPORARY';
        shape = rng() < 0.32 ? 'DISC' : 'BOX';
        width = randRange(config.minPlatformSize, config.maxPlatformSize * 0.94);
        depth = shape === 'DISC' ? width : randRange(config.minPlatformSize * 0.88, config.maxPlatformSize * 0.92);
        hasHazardCross = shape === 'DISC';
        tempCount++;
      } else if (
        forceNarrow ||
        roll < config.movingProbability + config.temporaryProbability + config.narrowProbability
      ) {
        kind = 'NARROW';
        shape = 'BOX';
        width = randRange(2.9, 3.6);
        depth = randRange(7.4, 9.4);
        checkered = true;
        narrowCount++;
      } else if (roll < 0.68) {
        kind = rng() < 0.45 ? 'HIGH' : 'SIDE';
        shape = rng() < 0.42 ? 'DISC' : 'BOX';
        width = randRange(config.minPlatformSize, config.maxPlatformSize);
        depth = shape === 'DISC' ? width : randRange(config.minPlatformSize * 0.85, config.maxPlatformSize * 0.95);
        checkered = shape === 'BOX' && rng() < 0.6;
        hasHazardCross = shape === 'DISC';
      } else {
        kind = config.id === 1 ? 'LARGE_SAFE' : 'SMALL';
        shape = rng() < 0.3 ? 'DISC' : 'BOX';
        width = randRange(config.minPlatformSize, config.maxPlatformSize);
        depth = shape === 'DISC' ? width : randRange(config.minPlatformSize * 0.88, config.maxPlatformSize * 0.95);
        checkered = shape === 'BOX' && rng() < 0.72;
        hasHazardCross = shape === 'DISC';
      }
    }

    const minHalfB = shape === 'DISC' ? width * 0.5 : Math.min(width, depth) * 0.5;
    const footRadiusB = shape === 'DISC' ? width * 0.5 : Math.hypot(width * 0.5, depth * 0.5);
    const prevMinHalf = getPlatformMinHalfExtent(prevPlat);

    // Switch angular travel direction dynamically to create unpredictable zig-zags & route choices!
    if (rng() < config.zigzagSwitchChance) {
      angularDir *= -1;
    }

    const prevAngle = Math.atan2(prevPlat.baseZ, prevPlat.baseX);
    const prevRadial = Math.hypot(prevPlat.baseX, prevPlat.baseZ);

    let placed: LavaPlatformEntity | null = null;

    if (shouldPlaceLadderTier) {
      // Ladder step climbs 5.6..7.2u straight up with a climbable truss ladder facing prevPlat
      const ladderDy = randRange(5.6, 7.0);
      const targetY = Math.min(config.towerHeight - 6, curY + ladderDy);
      for (let attempt = 0; attempt < 36; attempt++) {
        const angOffset = angularDir * randRange(0.24, 0.52) + (attempt > 18 ? randRange(-0.8, 0.8) : 0);
        const angle = prevAngle + angOffset;
        const r = randRange(13.5, 25.0);
        const cx = Math.cos(angle) * r;
        const cz = Math.sin(angle) * r;
        const centerDist = Math.hypot(cx - prevPlat.baseX, cz - prevPlat.baseZ);
        const edgeGap = centerDist - prevMinHalf - minHalfB;
        if (edgeGap < 1.2 || edgeGap > 7.2) continue;
        if (hasConflict(cx, targetY, cz, footRadiusB, minHalfB)) continue;

        placed = pushPlat({
          routeOrder: routeOrder++,
          kind: 'REST',
          zoneIndex: zone.index,
          shape,
          x: cx,
          y: targetY,
          z: cz,
          width,
          height: 1.35,
          depth,
          radius: Math.max(width, depth) * 0.5,
          yaw: -angle,
          checkered: false,
          hasHazardCross: false,
        });
        attachLadder(placed, prevPlat.baseY, prevPlat.baseX, prevPlat.baseZ);
        nextLadderTargetIdx++;
        break;
      }
    }

    // Standard randomized parkour jump placement (varied close, medium, long, elevated, sideways, cross-shaft)
    if (!placed) {
      const jumpStyleRoll = rng();
      const isLongJump = jumpStyleRoll < 0.34;
      const isElevatedJump = !isLongJump && jumpStyleRoll < 0.64;
      const isCrossShaft = rng() < config.crossShaftChance;

      for (let attempt = 0; attempt < 48; attempt++) {
        const relax = attempt > 24 ? 0.65 : 1.0;
        const dy = isElevatedJump
          ? randRange(Math.max(config.minStepDy, 2.35), config.maxStepDy)
          : isLongJump
          ? randRange(config.minStepDy, Math.min(config.maxStepDy, 2.45))
          : randRange(config.minStepDy, config.maxStepDy - 0.15);

        const maxPhysGap = computeSingleJumpHorizontalReach(dy) - 0.8;
        const gapMin = config.minEdgeGap * (attempt > 30 ? 0.72 : 1.0);
        const gapMax = Math.min(config.maxEdgeGap, maxPhysGap);
        const desiredEdgeGap = isLongJump
          ? randRange(Math.min(gapMax, gapMin + (gapMax - gapMin) * 0.55), gapMax)
          : randRange(gapMin, Math.max(gapMin + 0.6, gapMax * relax));

        const desiredCenterDist = prevMinHalf + minHalfB + desiredEdgeGap;

        let cx: number;
        let cz: number;
        let yaw = 0;

        if (isCrossShaft && attempt < 28) {
          // Cut inward/sideways across the interior tower shaft instead of hugging the rim
          const inwardAngle = prevAngle + Math.PI + randRange(-0.95, 0.95);
          cx = prevPlat.baseX + Math.cos(inwardAngle) * desiredCenterDist;
          cz = prevPlat.baseZ + Math.sin(inwardAngle) * desiredCenterDist;
          yaw = Math.atan2(cx - prevPlat.baseX, cz - prevPlat.baseZ);
        } else {
          // Varied radial + angular offset (left/right switchback, inward/outward weave)
          const targetRadial =
            prevRadial < 12
              ? randRange(16, 27)
              : prevRadial > 26
              ? randRange(10, 21)
              : randRange(9, 27.5);
          const dirAngle =
            Math.atan2(Math.sin(prevAngle + angularDir * 0.9), Math.cos(prevAngle + angularDir * 0.9)) +
            randRange(-0.85, 0.85);
          const rawX = prevPlat.baseX + Math.cos(dirAngle) * desiredCenterDist;
          const rawZ = prevPlat.baseZ + Math.sin(dirAngle) * desiredCenterDist;
          // Blend subtly toward targetRadial so we explore inner & outer shaft rings dynamically
          const rawR = Math.hypot(rawX, rawZ) || 1;
          const blendedR = Math.min(
            LAVA_TOWER_RADIUS - footRadiusB - 2.0,
            Math.max(4.5, rawR * 0.78 + targetRadial * 0.22)
          );
          const ang = Math.atan2(rawZ, rawX);
          cx = Math.cos(ang) * blendedR;
          cz = Math.sin(ang) * blendedR;
          yaw = Math.atan2(cx - prevPlat.baseX, cz - prevPlat.baseZ);
        }

        const actualDist = Math.hypot(cx - prevPlat.baseX, cz - prevPlat.baseZ);
        const actualEdgeGap = actualDist - prevMinHalf - minHalfB;
        if (actualEdgeGap < gapMin * 0.72 || actualEdgeGap > Math.min(gapMax, maxPhysGap)) {
          continue;
        }
        const targetY = curY + dy;
        if (hasConflict(cx, targetY, cz, footRadiusB, minHalfB)) continue;

        // Avoid spawning a moving platform whose oscillation clips the shaft wall
        if (kind === 'MOVING' && Math.hypot(cx, cz) + footRadiusB + moveAmp > LAVA_TOWER_RADIUS - 1.2) {
          moveAmp = Math.max(1.8, LAVA_TOWER_RADIUS - 1.5 - Math.hypot(cx, cz) - footRadiusB);
        }

        placed = pushPlat({
          routeOrder: routeOrder++,
          kind,
          zoneIndex: zone.index,
          shape,
          x: cx,
          y: targetY,
          z: cz,
          width,
          height: kind === 'REST' ? 1.35 : 1.05,
          depth,
          radius: Math.max(width, depth) * 0.5,
          yaw,
          checkered,
          hasHazardCross,
          moveAxis,
          moveAmp,
          moveSpeed,
          movePhase,
          tempShakeDuration: config.tempShakeDuration,
        });
        break;
      }
    }

    // Guaranteed safe fallback step if tight random sampling couldn't fit
    if (!placed) {
      let fallbackAngle = prevAngle + angularDir * 0.48;
      let fallbackR = prevRadial > 18 ? 14.5 : 22.5;
      let fx = Math.cos(fallbackAngle) * fallbackR;
      let fz = Math.sin(fallbackAngle) * fallbackR;
      const fy = curY + 2.35;
      // Keep low-altitude fallback steps out of the spawn camera sightline corridor
      if (fy < LAVA_SPAWN_HEIGHT + 18 && fz > LAVA_SPAWN_POS.z - 5 && Math.abs(fx) < 18) {
        angularDir *= -1;
        fallbackAngle = prevAngle + angularDir * 0.62;
        fallbackR = 16.5;
        fx = Math.cos(fallbackAngle) * fallbackR;
        fz = Math.min(LAVA_SPAWN_POS.z - 7.5, Math.sin(fallbackAngle) * fallbackR);
      }
      placed = pushPlat({
        routeOrder: routeOrder++,
        kind: 'SMALL',
        zoneIndex: zone.index,
        shape: 'BOX',
        x: fx,
        y: fy,
        z: fz,
        width: Math.max(5.2, config.minPlatformSize),
        height: 1.05,
        depth: Math.max(5.2, config.minPlatformSize),
        radius: Math.max(5.2, config.minPlatformSize) * 0.5,
        yaw: -fallbackAngle,
        checkered: true,
      });
    }

    // Optional branching alternate / risky shortcut platform alongside primary progression!
    if (
      routeOrder > 3 &&
      rng() < config.shortcutProbability &&
      placed.kind !== 'REST'
    ) {
      const sideSign = rng() < 0.5 ? -1 : 1;
      const stepDx = placed.baseX - prevPlat.baseX;
      const stepDz = placed.baseZ - prevPlat.baseZ;
      const stepLen = Math.hypot(stepDx, stepDz) || 1;
      const perpX = (-stepDz / stepLen) * sideSign;
      const perpZ = (stepDx / stepLen) * sideSign;
      const optW = randRange(4.8, 6.2);
      const optR = optW * 0.5;
      const offsetDist = getPlatformMinHalfExtent(placed) + optR + randRange(3.2, 5.4);
      const ox = placed.baseX + perpX * offsetDist;
      const oz = placed.baseZ + perpZ * offsetDist;
      const oy = placed.baseY + randRange(0.4, 1.35);

      if (!hasConflict(ox, oy, oz, optR + 0.5, optR)) {
        const optKind: LavaPlatformKind =
          placed.kind === 'MOVING' ? 'SIDE' : rng() < 0.5 ? 'HIGH' : 'SIDE';
        pushPlat({
          routeOrder: -1,
          kind: optKind,
          zoneIndex: placed.zoneIndex,
          shape: rng() < 0.5 ? 'DISC' : 'BOX',
          x: ox,
          y: oy,
          z: oz,
          width: optW,
          height: 1.0,
          depth: optW,
          radius: optR,
          yaw: placed.yaw,
          checkered: optKind === 'HIGH',
          hasHazardCross: optKind === 'SIDE',
        });
      }
    }

    prevPlat = placed;
  }

  // Final Summit Crown Deck at y = config.towerHeight (central elevated platform + Summit Ladder!)
  // First ensure prevPlat is within clean ladder/jump reach of the central summit deck
  const distToCenter = Math.hypot(prevPlat.baseX, prevPlat.baseZ);
  if (distToCenter > 19.5) {
    const dirX = -prevPlat.baseX / distToCenter;
    const dirZ = -prevPlat.baseZ / distToCenter;
    const bridgeDist = Math.min(distToCenter - 13.5, 9.5);
    const bx = prevPlat.baseX + dirX * bridgeDist;
    const bz = prevPlat.baseZ + dirZ * bridgeDist;
    const by = Math.min(config.towerHeight - 4.5, prevPlat.baseY + 2.2);
    prevPlat = pushPlat({
      routeOrder: routeOrder++,
      kind: 'HIGH',
      zoneIndex: 5,
      shape: 'BOX',
      x: bx,
      y: by,
      z: bz,
      width: 6.4,
      height: 1.1,
      depth: 6.4,
      radius: 3.4,
      yaw: Math.atan2(dirX, dirZ),
      checkered: true,
    });
  }

  const summitDeck = pushPlat({
    routeOrder: routeOrder++,
    kind: 'REST',
    zoneIndex: 5,
    shape: 'DISC',
    x: 0,
    y: config.towerHeight,
    z: 0,
    width: 20,
    height: 1.8,
    depth: 20,
    radius: 10.0,
    checkered: false,
    hasHazardCross: false,
  });

  attachLadder(summitDeck, prevPlat.baseY, prevPlat.baseX, prevPlat.baseZ);

  return { platforms, ladders };
}

/**
 * Generates a fresh, randomized, physics-validated 3D vertical parkour layout
 * for any of the 6 Lava Rise levels. Automatically retries with deterministic salt
 * if any candidate seed violates reachability, non-overlap, or boundary constraints.
 */
export function generateLavaRiseLevelLayout(
  levelId: LavaRiseLevelId | number = 1,
  seed?: number
): GeneratedLavaLayout {
  const safeLevelId = clampLavaRiseLevelId(levelId);
  const config = getLavaRiseLevelConfig(safeLevelId);
  const baseSeed = seed !== undefined ? seed >>> 0 : generateLavaLayoutSeed(safeLevelId);

  let bestAttempt: GeneratedLavaLayout | null = null;

  for (let retry = 0; retry < 12; retry++) {
    const attemptSeed = ((baseSeed + retry * 104729) >>> 0) || 1;
    const { platforms, ladders } = buildSingleAttemptLayout(config, attemptSeed);
    const report = validateLavaRiseReachability(platforms, ladders, config);
    const candidate: GeneratedLavaLayout = {
      levelId: safeLevelId,
      seed: attemptSeed,
      towerHeight: config.towerHeight,
      platforms,
      ladders,
      report,
    };
    if (report.valid) {
      return candidate;
    }
    if (!bestAttempt || report.issues.length < bestAttempt.report.issues.length) {
      bestAttempt = candidate;
    }
  }

  // Final deterministic repair: prune any flagged optional dead-end platforms if needed
  if (bestAttempt) {
    const primaryIds = new Set(
      bestAttempt.platforms.filter((p) => p.routeOrder >= 0).map((p) => p.id)
    );
    const prunedPlatforms = bestAttempt.platforms.filter(
      (p) => primaryIds.has(p.id) || bestAttempt!.ladders.some((l) => l.topPlatformId === p.id)
    );
    const repairedReport = validateLavaRiseReachability(
      prunedPlatforms,
      bestAttempt.ladders,
      config
    );
    return {
      ...bestAttempt,
      platforms: prunedPlatforms,
      report: repairedReport,
    };
  }

  const fallback = buildSingleAttemptLayout(config, baseSeed);
  return {
    levelId: safeLevelId,
    seed: baseSeed,
    towerHeight: config.towerHeight,
    platforms: fallback.platforms,
    ladders: fallback.ladders,
    report: validateLavaRiseReachability(fallback.platforms, fallback.ladders, config),
  };
}
