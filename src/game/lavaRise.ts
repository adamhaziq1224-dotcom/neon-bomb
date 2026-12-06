import {
  DASH_SPEED,
  JUMP_GRAVITY,
  JUMP_VELOCITY,
  PLAYER_RADIUS,
  STAMINA_REGEN_RATE,
} from './config';
import {
  clampLavaRiseLevelId,
  computeDoubleJumpStats,
  computeLavaHeightForLevel,
  DOUBLE_JUMP_TIERS,
  DoubleJumpExperienceStats,
  DoubleJumpTierSpec,
  GeneratedLavaLayout,
  generateLavaLayoutSeed,
  generateLavaRiseLevelLayout,
  getLavaRiseLevelConfig,
  getLavaZoneForHeight,
  LAVA_ELIMINATION_FLOOR,
  LAVA_RISE_LEVELS,
  LAVA_SPAWN_HEIGHT,
  LAVA_SPAWN_POS,
  LAVA_START_HEIGHT,
  LAVA_SUMMIT_HEIGHT,
  LAVA_SURVIVAL_DURATION,
  LAVA_TOWER_RADIUS,
  LAVA_ZONES,
  LavaLadderEntity,
  LavaMoveAxis,
  LavaPlatformEntity,
  LavaPlatformKind,
  LavaPlatformShape,
  LavaRiseLevelConfig,
  LavaTempState,
  LavaZoneSpec,
  ReachabilityReport,
  TOTAL_LAVA_RISE_LEVELS,
  validateLavaRiseReachability,
} from './lavaRiseLevels';
import {
  LavaDangerLevel,
  LavaRiseHudTelemetry,
  LavaRiseLevelId,
  PlayerState,
  Vector2,
} from './types';

export {
  clampLavaRiseLevelId,
  computeDoubleJumpStats,
  computeLavaHeightForLevel,
  DOUBLE_JUMP_TIERS,
  generateLavaLayoutSeed,
  generateLavaRiseLevelLayout,
  getLavaRiseLevelConfig,
  getLavaZoneForHeight,
  LAVA_ELIMINATION_FLOOR,
  LAVA_RISE_LEVELS,
  LAVA_SPAWN_HEIGHT,
  LAVA_SPAWN_POS,
  LAVA_START_HEIGHT,
  LAVA_SUMMIT_HEIGHT,
  LAVA_SURVIVAL_DURATION,
  LAVA_TOWER_RADIUS,
  LAVA_ZONES,
  TOTAL_LAVA_RISE_LEVELS,
  validateLavaRiseReachability,
};

export type {
  DoubleJumpExperienceStats,
  DoubleJumpTierSpec,
  GeneratedLavaLayout,
  LavaLadderEntity,
  LavaMoveAxis,
  LavaPlatformEntity,
  LavaPlatformKind,
  LavaPlatformShape,
  LavaRiseLevelConfig,
  LavaTempState,
  LavaZoneSpec,
  ReachabilityReport,
};

export const LAVA_COUNTDOWN_SECONDS = 3.0;
export const LAVA_CLIMB_BANNER_DURATION = 1.15;
export const LAVA_LADDER_CLIMB_SPEED = 14.8;
export const LAVA_DOUBLE_JUMP_VELOCITY = JUMP_VELOCITY * 0.94;
export const LAVA_SUPER_DOUBLE_JUMP_VELOCITY = JUMP_VELOCITY * 1.1;

export function computeLavaHeight(
  elapsedSeconds: number,
  levelId: LavaRiseLevelId | number = 1
): number {
  return computeLavaHeightForLevel(elapsedSeconds, levelId);
}

export function buildLavaRiseTowerLayout(
  levelId: LavaRiseLevelId | number = 1,
  seed?: number
): {
  platforms: LavaPlatformEntity[];
  ladders: LavaLadderEntity[];
  seed: number;
  towerHeight: number;
} {
  const generated = generateLavaRiseLevelLayout(levelId, seed);
  return {
    platforms: generated.platforms,
    ladders: generated.ladders,
    seed: generated.seed,
    towerHeight: generated.towerHeight,
  };
}

export interface LavaRiseSystemState {
  lavaLevelId: LavaRiseLevelId;
  lavaLevelName: string;
  lavaLevelSubtitle: string;
  layoutSeed: number;
  layoutVersion: number;
  countdownRemaining: number;
  lastCountdownWhole: number;
  climbBannerTimer: number;
  elapsedActiveTime: number;
  lavaHeight: number;
  startHeight: number;
  currentHeight: number;
  highestHeightReached: number;
  finalTowerHeight: number;
  currentZoneIndex: 1 | 2 | 3 | 4 | 5;
  checkpointReached: boolean;
  // Ladder & parkour assist state (strictly Lava Rise exclusive)
  isClimbingLadder: boolean;
  activeLadderId: number | null;
  nearLadderId: number | null;
  ladderCooldown: number;
  coyoteTimer: number;
  standingPlatformId: number | null;
  // Experience-Scaled Double Jump state (strictly Lava Rise exclusive)
  xp: number;
  runXpEarned: number;
  doubleJumpLevel: 1 | 2 | 3 | 4 | 5;
  airJumpsRemaining: number;
  maxAirJumps: number;
  doubleJumpBoostTimer: number;
  visitedPlatformIds: Set<number>;
  climbedLadderIds: Set<number>;
  lastAltitudeMilestone: number;
  // Level geometry
  platforms: LavaPlatformEntity[];
  ladders: LavaLadderEntity[];
  // Outcome state
  eliminated: boolean;
  eliminationReason: 'LAVA' | 'FALL' | null;
  victoryTriggered: boolean;
}

export interface LavaRiseStepEvents {
  countdownTicked: number | null; // 3, 2, 1, or 0 for "CLIMB!"
  zoneChanged: LavaZoneSpec | null;
  checkpointReachedNow: boolean;
  landedOnPlatform: LavaPlatformEntity | null;
  temporaryTriggered: LavaPlatformEntity | null;
  grabbedLadder: boolean;
  toppedOutLadder: boolean;
  xpGained: number;
  doubleJumpLeveledUp: number | null;
  eliminated: 'LAVA' | 'FALL' | null;
}

export function createLavaRiseSystem(
  levelId: LavaRiseLevelId | number = 1,
  initialXp = 0,
  seed?: number
): LavaRiseSystemState {
  const safeLevelId = clampLavaRiseLevelId(levelId);
  const cfg = getLavaRiseLevelConfig(safeLevelId);
  const generated = generateLavaRiseLevelLayout(safeLevelId, seed);
  const djStats = computeDoubleJumpStats(initialXp);
  const visited = new Set<number>();
  if (generated.platforms[0]) {
    visited.add(generated.platforms[0].id);
  }

  return {
    lavaLevelId: safeLevelId,
    lavaLevelName: cfg.name,
    lavaLevelSubtitle: cfg.subtitle,
    layoutSeed: generated.seed,
    layoutVersion: 1,
    countdownRemaining: LAVA_COUNTDOWN_SECONDS,
    lastCountdownWhole: 3,
    climbBannerTimer: 0,
    elapsedActiveTime: 0,
    lavaHeight: LAVA_START_HEIGHT,
    startHeight: LAVA_SPAWN_HEIGHT,
    currentHeight: LAVA_SPAWN_HEIGHT,
    highestHeightReached: LAVA_SPAWN_HEIGHT,
    finalTowerHeight: generated.towerHeight,
    currentZoneIndex: 1,
    checkpointReached: false,
    isClimbingLadder: false,
    activeLadderId: null,
    nearLadderId: null,
    ladderCooldown: 0,
    coyoteTimer: 0,
    standingPlatformId: generated.platforms[0]?.id ?? null,
    xp: djStats.xp,
    runXpEarned: 0,
    doubleJumpLevel: djStats.level,
    airJumpsRemaining: 1,
    maxAirJumps: 1,
    doubleJumpBoostTimer: 0,
    visitedPlatformIds: visited,
    climbedLadderIds: new Set<number>(),
    lastAltitudeMilestone: Math.floor(LAVA_SPAWN_HEIGHT / 10),
    platforms: generated.platforms,
    ladders: generated.ladders,
    eliminated: false,
    eliminationReason: null,
    victoryTriggered: false,
  };
}

/**
 * Awards Lava Rise experience (XP) and updates Double-Jump Level tier cleanly.
 */
export function awardLavaRiseXp(
  state: LavaRiseSystemState,
  amount: number
): { xpGained: number; leveledUpTo: number | null; stats: DoubleJumpExperienceStats } {
  const gain = Math.max(0, Math.floor(amount));
  const prevLevel = state.doubleJumpLevel;
  state.xp += gain;
  state.runXpEarned += gain;
  const stats = computeDoubleJumpStats(state.xp);
  state.doubleJumpLevel = stats.level;
  return {
    xpGained: gain,
    leveledUpTo: stats.level > prevLevel ? stats.level : null,
    stats,
  };
}

/**
 * Resets Lava Rise for a fresh run on `levelId` (defaults to current level),
 * ALWAYS regenerating a brand-new randomized, validated procedural tower layout
 * (unless an explicit deterministic `seed` is passed for unit tests).
 */
export function resetLavaRiseSystem(
  state: LavaRiseSystemState,
  withCountdown = true,
  levelId?: LavaRiseLevelId | number,
  seed?: number,
  persistedXp?: number
): void {
  const safeLevelId = clampLavaRiseLevelId(levelId ?? state.lavaLevelId);
  const cfg = getLavaRiseLevelConfig(safeLevelId);
  const nextSeed = seed !== undefined ? seed : generateLavaLayoutSeed(safeLevelId);
  const generated = generateLavaRiseLevelLayout(safeLevelId, nextSeed);

  if (persistedXp !== undefined) {
    state.xp = Math.max(0, Math.floor(persistedXp));
  }
  const djStats = computeDoubleJumpStats(state.xp);

  state.lavaLevelId = safeLevelId;
  state.lavaLevelName = cfg.name;
  state.lavaLevelSubtitle = cfg.subtitle;
  state.layoutSeed = generated.seed;
  state.layoutVersion += 1;
  state.platforms = generated.platforms;
  state.ladders = generated.ladders;
  state.finalTowerHeight = generated.towerHeight;

  state.countdownRemaining = withCountdown ? LAVA_COUNTDOWN_SECONDS : 0;
  state.lastCountdownWhole = withCountdown ? 3 : 0;
  state.climbBannerTimer = 0;
  state.elapsedActiveTime = 0;
  state.lavaHeight = LAVA_START_HEIGHT;
  state.startHeight = LAVA_SPAWN_HEIGHT;
  state.currentHeight = LAVA_SPAWN_HEIGHT;
  state.highestHeightReached = LAVA_SPAWN_HEIGHT;
  state.currentZoneIndex = 1;
  state.checkpointReached = false;
  state.isClimbingLadder = false;
  state.activeLadderId = null;
  state.nearLadderId = null;
  state.ladderCooldown = 0;
  state.coyoteTimer = 0;
  state.standingPlatformId = state.platforms[0]?.id ?? null;
  state.runXpEarned = 0;
  state.doubleJumpLevel = djStats.level;
  state.airJumpsRemaining = 1;
  state.maxAirJumps = 1;
  state.doubleJumpBoostTimer = 0;
  state.visitedPlatformIds = new Set<number>(state.platforms[0] ? [state.platforms[0].id] : []);
  state.climbedLadderIds = new Set<number>();
  state.lastAltitudeMilestone = Math.floor(LAVA_SPAWN_HEIGHT / 10);
  state.eliminated = false;
  state.eliminationReason = null;
  state.victoryTriggered = false;
}

export function positionPlayerForLavaRiseSpawn(player: PlayerState): void {
  player.x = LAVA_SPAWN_POS.x;
  player.y = LAVA_SPAWN_POS.y;
  player.z = LAVA_SPAWN_POS.z;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.yaw = Math.PI; // Facing -Z directly toward the opening jump & glowing tower shaft
  player.facingX = 0;
  player.facingZ = -1;
  player.isGrounded = true;
  player.groundY = LAVA_SPAWN_HEIGHT;
  player.isClimbingLadder = false;
  player.doubleJumpReady = true;
  player.dashTimer = 0;
  player.dashCooldown = 0;
}

/**
 * Checks whether XZ point (x, z) with `radius` overlaps a platform's top landing footprint.
 */
export function isOverPlatformXZ(
  p: LavaPlatformEntity,
  x: number,
  z: number,
  playerRadius: number
): boolean {
  if (p.tempState === 'GONE') return false;
  const pad = playerRadius * 0.65;
  if (p.shape === 'DISC') {
    const dx = x - p.x;
    const dz = z - p.z;
    const r = p.radius + pad;
    return dx * dx + dz * dz <= r * r;
  }
  const dx = x - p.x;
  const dz = z - p.z;
  const cos = Math.cos(-p.yaw);
  const sin = Math.sin(-p.yaw);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return (
    Math.abs(lx) <= p.width * 0.5 + pad &&
    Math.abs(lz) <= p.depth * 0.5 + pad
  );
}

/**
 * Triggers a jump in Lava Rise Personal Sector (strictly Lava Rise exclusive!):
 * 1. Climbing a ladder -> Crisp Jump-Off upward (resets Double Jump!)
 * 2. Grounded or within coyote window -> Primary Jump (Jump 1)
 * 3. Airborne with Double Jump remaining -> Experience-Scaled Mid-Air Double Jump!
 */
export function triggerLavaRiseJump(
  state: LavaRiseSystemState,
  player: PlayerState
): {
  triggered: boolean;
  isDoubleJump: boolean;
  fromLadder: boolean;
  doubleJumpLevel: number;
} {
  if (state.countdownRemaining > 0 || state.eliminated || state.victoryTriggered) {
    return {
      triggered: false,
      isDoubleJump: false,
      fromLadder: false,
      doubleJumpLevel: state.doubleJumpLevel,
    };
  }

  // Case 1: Jump off an active ladder
  if (state.isClimbingLadder) {
    const ladder = state.ladders.find((l) => l.id === state.activeLadderId);
    state.isClimbingLadder = false;
    state.activeLadderId = null;
    state.ladderCooldown = 0.28;
    player.isClimbingLadder = false;
    player.isGrounded = false;
    player.vy = JUMP_VELOCITY * 0.98;
    if (ladder) {
      if (player.y >= ladder.topY - 2.4) {
        player.vx = -ladder.facingX * 9.5;
        player.vz = -ladder.facingZ * 9.5;
      } else {
        player.vx = ladder.facingX * 8.0;
        player.vz = ladder.facingZ * 8.0;
      }
    }
    state.airJumpsRemaining = state.maxAirJumps;
    player.doubleJumpReady = state.airJumpsRemaining > 0;
    player.scaleX = 0.85;
    player.scaleY = 1.22;
    return {
      triggered: true,
      isDoubleJump: false,
      fromLadder: true,
      doubleJumpLevel: state.doubleJumpLevel,
    };
  }

  // Case 2: Grounded or Coyote-Time Primary Jump
  if (player.isGrounded || state.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.isGrounded = false;
    state.coyoteTimer = 0;
    state.standingPlatformId = null;
    state.airJumpsRemaining = state.maxAirJumps;
    player.doubleJumpReady = state.airJumpsRemaining > 0;
    player.scaleX = 0.86;
    player.scaleY = 1.22;
    return {
      triggered: true,
      isDoubleJump: false,
      fromLadder: false,
      doubleJumpLevel: state.doubleJumpLevel,
    };
  }

  // Case 3: Experience-Scaled Mid-Air Double Jump (Lava Rise exclusive!)
  if (state.airJumpsRemaining > 0) {
    state.airJumpsRemaining -= 1;
    const stats = computeDoubleJumpStats(state.xp);
    const boosted = state.doubleJumpBoostTimer > 0;
    player.vy = boosted ? stats.overdriveDoubleJumpVelocity : stats.doubleJumpVelocity;
    player.isGrounded = false;
    player.doubleJumpReady = state.airJumpsRemaining > 0;
    player.scaleX = 0.78;
    player.scaleY = 1.3;
    player.thrusterPower = 1.4 + (stats.level - 1) * 0.1;
    return {
      triggered: true,
      isDoubleJump: true,
      fromLadder: false,
      doubleJumpLevel: stats.level,
    };
  }

  return {
    triggered: false,
    isDoubleJump: false,
    fromLadder: false,
    doubleJumpLevel: state.doubleJumpLevel,
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function stepLavaRiseSystem(
  state: LavaRiseSystemState,
  player: PlayerState,
  worldInput: Vector2,
  rawInput: Vector2,
  dt: number,
  options: {
    // Speed abilities are strictly removed/disabled in Lava Rise; parameter kept optional for call-site safety & explicitly ignored.
    speedBoostActive?: boolean;
    doubleJumpOverdriveActive: boolean;
  }
): LavaRiseStepEvents {
  const events: LavaRiseStepEvents = {
    countdownTicked: null,
    zoneChanged: null,
    checkpointReachedNow: false,
    landedOnPlatform: null,
    temporaryTriggered: null,
    grabbedLadder: false,
    toppedOutLadder: false,
    xpGained: 0,
    doubleJumpLeveledUp: null,
    eliminated: null,
  };

  if (state.eliminated || state.victoryTriggered) {
    return events;
  }

  const djStats = computeDoubleJumpStats(state.xp);
  state.doubleJumpLevel = djStats.level;

  // Sync Double Jump overdrive boost (from collecting the 2X JUMP orb in Lava Rise)
  state.doubleJumpBoostTimer = options.doubleJumpOverdriveActive ? 1.0 : 0;
  state.maxAirJumps = options.doubleJumpOverdriveActive ? 2 : 1;
  if (player.isGrounded || state.isClimbingLadder) {
    state.airJumpsRemaining = state.maxAirJumps;
  }
  player.doubleJumpReady = state.airJumpsRemaining > 0;

  // 1. Pre-game countdown (3 -> 2 -> 1 -> CLIMB!): locks movement, lava height & timer
  if (state.countdownRemaining > 0) {
    state.countdownRemaining = Math.max(0, state.countdownRemaining - dt);
    const whole = Math.ceil(state.countdownRemaining);
    if (whole !== state.lastCountdownWhole) {
      state.lastCountdownWhole = whole;
      events.countdownTicked = whole;
      if (whole === 0) {
        state.climbBannerTimer = LAVA_CLIMB_BANNER_DURATION;
      }
    }
    player.vx = 0;
    player.vz = 0;
    player.vy = 0;
    player.x = LAVA_SPAWN_POS.x;
    player.y = LAVA_SPAWN_POS.y;
    player.z = LAVA_SPAWN_POS.z;
    player.isGrounded = true;
    player.groundY = LAVA_SPAWN_HEIGHT;
    player.idleTime += dt;
    state.lavaHeight = LAVA_START_HEIGHT;
    return events;
  }

  if (state.climbBannerTimer > 0) {
    state.climbBannerTimer = Math.max(0, state.climbBannerTimer - dt);
  }

  // 2. Advance elapsed survival time & compute level-calibrated deterministic rising lava height
  state.elapsedActiveTime = Math.min(LAVA_SURVIVAL_DURATION, state.elapsedActiveTime + dt);
  state.lavaHeight = computeLavaHeightForLevel(state.elapsedActiveTime, state.lavaLevelId);

  // 3. Update Moving & Temporary platforms first (saving prev position for grounded carry)
  for (let i = 0; i < state.platforms.length; i++) {
    const p = state.platforms[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;

    if (p.kind === 'MOVING' && p.moveAxis !== 'NONE' && p.moveAmp > 0) {
      const wave = Math.sin(state.elapsedActiveTime * p.moveSpeed + p.movePhase);
      if (p.moveAxis === 'X') {
        p.x = p.baseX + wave * p.moveAmp;
      } else if (p.moveAxis === 'Z') {
        p.z = p.baseZ + wave * p.moveAmp;
      } else if (p.moveAxis === 'Y') {
        p.y = p.baseY + wave * p.moveAmp;
      } else if (p.moveAxis === 'TANGENT') {
        const r = Math.hypot(p.baseX, p.baseZ) || 1;
        const tx = -p.baseZ / r;
        const tz = p.baseX / r;
        p.x = p.baseX + tx * wave * p.moveAmp;
        p.z = p.baseZ + tz * wave * p.moveAmp;
      }
    }

    if (p.kind === 'TEMPORARY') {
      if (p.tempState === 'SHAKING') {
        p.tempTimer -= dt;
        if (p.tempTimer <= 0) {
          p.tempState = 'GONE';
          p.tempTimer = p.tempRespawnDuration;
          if (state.standingPlatformId === p.id) {
            state.standingPlatformId = null;
            player.isGrounded = false;
          }
        }
      } else if (p.tempState === 'GONE') {
        p.tempTimer -= dt;
        if (p.tempTimer <= 0) {
          p.tempState = 'SOLID';
          p.tempTimer = 0;
        }
      }
    }
  }

  // Carry grounded player smoothly with moving platform delta
  if (player.isGrounded && state.standingPlatformId !== null) {
    const standPlat = state.platforms.find((p) => p.id === state.standingPlatformId);
    if (standPlat && standPlat.tempState !== 'GONE') {
      player.x += standPlat.x - standPlat.prevX;
      player.y += standPlat.y - standPlat.prevY;
      player.z += standPlat.z - standPlat.prevZ;
    }
  }

  // 4. Stamina & Dash cooldown updates
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }
  if (player.staminaRegenDelay > 0) {
    player.staminaRegenDelay = Math.max(0, player.staminaRegenDelay - dt);
  } else if (player.dashTimer <= 0 && player.stamina < player.maxStamina) {
    player.stamina = Math.min(player.maxStamina, player.stamina + STAMINA_REGEN_RATE * dt);
  }
  if (state.ladderCooldown > 0) {
    state.ladderCooldown = Math.max(0, state.ladderCooldown - dt);
  }

  // 5. Detect nearby climbable ladders (strictly Lava Rise exclusive)
  let closestLadder: LavaLadderEntity | null = null;
  let closestLadderDist = Infinity;
  for (let i = 0; i < state.ladders.length; i++) {
    const l = state.ladders[i];
    if (player.y < l.bottomY - 1.5 || player.y > l.topY + 1.0) continue;
    const d = Math.hypot(player.x - l.x, player.z - l.z);
    if (d <= 3.1 && d < closestLadderDist) {
      closestLadderDist = d;
      closestLadder = l;
    }
  }
  state.nearLadderId = closestLadder ? closestLadder.id : null;

  const wantsClimbUp = rawInput.y < -0.22;
  const wantsClimbDown = rawInput.y > 0.22;
  const inputMag = Math.hypot(worldInput.x, worldInput.y);
  if (
    !state.isClimbingLadder &&
    closestLadder &&
    state.ladderCooldown <= 0 &&
    player.dashTimer <= 0 &&
    (wantsClimbUp || (!player.isGrounded && inputMag > 0.2))
  ) {
    state.isClimbingLadder = true;
    state.activeLadderId = closestLadder.id;
    state.standingPlatformId = null;
    player.isClimbingLadder = true;
    player.isGrounded = false;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    state.airJumpsRemaining = state.maxAirJumps;
    player.doubleJumpReady = true;
    events.grabbedLadder = true;
  }

  const prevY = player.y;
  // IMPORTANT: Speed abilities are removed in Lava Rise; base speed stays intact (never reduced, never speed-boosted).
  const maxSpeed = player.baseSpeed;

  if (state.isClimbingLadder) {
    const ladder = state.ladders.find((l) => l.id === state.activeLadderId);
    if (!ladder) {
      state.isClimbingLadder = false;
      state.activeLadderId = null;
      player.isClimbingLadder = false;
    } else {
      const snapLerp = 1 - Math.exp(-16 * dt);
      const targetLx = ladder.x + ladder.facingX * 0.55;
      const targetLz = ladder.z + ladder.facingZ * 0.55;
      player.x += (targetLx - player.x) * snapLerp;
      player.z += (targetLz - player.z) * snapLerp;
      player.yaw = Math.atan2(-ladder.facingX, -ladder.facingZ);
      player.facingX = -ladder.facingX;
      player.facingZ = -ladder.facingZ;

      const climbDir = wantsClimbUp ? 1 : wantsClimbDown ? -1 : 0;
      player.vy = climbDir * LAVA_LADDER_CLIMB_SPEED;
      player.y += player.vy * dt;
      player.vx = 0;
      player.vz = 0;
      player.groundY = ladder.bottomY;
      if (Math.abs(climbDir) > 0.1) {
        player.moveCycle += Math.abs(player.vy) * dt * 0.9;
      }

      if (player.y >= ladder.topY - 0.15) {
        const topPlat = state.platforms.find((p) => p.id === ladder.topPlatformId);
        state.isClimbingLadder = false;
        state.activeLadderId = null;
        state.ladderCooldown = 0.35;
        player.isClimbingLadder = false;
        player.y = ladder.topY;
        player.vy = 0;
        player.isGrounded = true;
        player.groundY = ladder.topY;
        if (topPlat) {
          const inX = topPlat.x - ladder.x;
          const inZ = topPlat.z - ladder.z;
          const inDist = Math.hypot(inX, inZ) || 1;
          player.x = ladder.x + (inX / inDist) * 2.4;
          player.z = ladder.z + (inZ / inDist) * 2.4;
          state.standingPlatformId = topPlat.id;
          state.visitedPlatformIds.add(topPlat.id);
        }
        state.airJumpsRemaining = state.maxAirJumps;
        player.doubleJumpReady = true;
        events.toppedOutLadder = true;

        // First-time ladder climb XP award for experience-scaled double jump
        if (!state.climbedLadderIds.has(ladder.id)) {
          state.climbedLadderIds.add(ladder.id);
          const xpRes = awardLavaRiseXp(state, 18);
          events.xpGained += xpRes.xpGained;
          if (xpRes.leveledUpTo !== null) {
            events.doubleJumpLeveledUp = xpRes.leveledUpTo;
          }
        }
      } else if (player.y < ladder.bottomY - 0.2 && wantsClimbDown) {
        state.isClimbingLadder = false;
        state.activeLadderId = null;
        state.ladderCooldown = 0.25;
        player.isClimbingLadder = false;
      }
    }
  } else {
    // 6. Free horizontal & vertical parkour movement (preserves base speed & controls intact)
    let ix = worldInput.x;
    let iz = worldInput.y;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }

    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      // No speed boost multiplier in Lava Rise
      player.vx = player.dashDirX * DASH_SPEED;
      player.vz = player.dashDirZ * DASH_SPEED;
    } else {
      const targetVx = ix * maxSpeed;
      const targetVz = iz * maxSpeed;
      const airAccel = 14 * djStats.airControlMultiplier;
      const accelRate = !player.isGrounded ? airAccel : mag > 0.05 ? 23 : 19;
      const blend = 1 - Math.exp(-accelRate * dt);
      player.vx += (targetVx - player.vx) * blend;
      player.vz += (targetVz - player.vz) * blend;
      if (Math.abs(player.vx) < 0.15 && Math.abs(ix) < 0.01) player.vx = 0;
      if (Math.abs(player.vz) < 0.15 && Math.abs(iz) < 0.01) player.vz = 0;
    }

    player.x += player.vx * dt;
    player.z += player.vz * dt;

    // Enforce cylindrical tower shaft inner wall boundary
    const maxR = LAVA_TOWER_RADIUS - Math.max(PLAYER_RADIUS, player.radius);
    const radialDist = Math.hypot(player.x, player.z);
    if (radialDist > maxR && radialDist > 0.0001) {
      const nx = player.x / radialDist;
      const nz = player.z / radialDist;
      player.x = nx * maxR;
      player.z = nz * maxR;
      const outwardDot = player.vx * nx + player.vz * nz;
      if (outwardDot > 0) {
        player.vx -= outwardDot * nx;
        player.vz -= outwardDot * nz;
      }
    }

    // Apply gravity
    if (!player.isGrounded) {
      player.vy -= JUMP_GRAVITY * dt;
      player.y += player.vy * dt;
      state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
    }

    // Platform ground & landing collision resolution
    let supportedPlat: LavaPlatformEntity | null = null;
    let highestSupportY = -Infinity;

    if (player.isGrounded) {
      for (let i = 0; i < state.platforms.length; i++) {
        const p = state.platforms[i];
        if (!isOverPlatformXZ(p, player.x, player.z, player.radius)) continue;
        if (Math.abs(player.y - p.y) <= 0.75 && p.y > highestSupportY) {
          highestSupportY = p.y;
          supportedPlat = p;
        }
      }
      if (supportedPlat) {
        player.y = supportedPlat.y;
        player.vy = 0;
        player.groundY = supportedPlat.y;
        state.standingPlatformId = supportedPlat.id;
        state.coyoteTimer = 0.12;
      } else {
        player.isGrounded = false;
        state.standingPlatformId = null;
        state.coyoteTimer = 0.12;
      }
    } else if (player.vy <= 0) {
      for (let i = 0; i < state.platforms.length; i++) {
        const p = state.platforms[i];
        if (!isOverPlatformXZ(p, player.x, player.z, player.radius)) continue;
        const crossedTop = prevY >= p.y - 0.55 && player.y <= p.y + 0.15;
        if (crossedTop && p.y > highestSupportY) {
          highestSupportY = p.y;
          supportedPlat = p;
        }
      }
      if (supportedPlat) {
        player.y = supportedPlat.y;
        player.vy = 0;
        player.isGrounded = true;
        player.groundY = supportedPlat.y;
        state.standingPlatformId = supportedPlat.id;
        state.coyoteTimer = 0.12;
        state.airJumpsRemaining = state.maxAirJumps;
        player.doubleJumpReady = true;
        player.scaleX = 1.18;
        player.scaleY = 0.84;
        events.landedOnPlatform = supportedPlat;

        // First-time landing on a new platform awards Double-Jump XP!
        if (!state.visitedPlatformIds.has(supportedPlat.id)) {
          state.visitedPlatformIds.add(supportedPlat.id);
          const bonus =
            supportedPlat.kind === 'MOVING' ||
            supportedPlat.kind === 'TEMPORARY' ||
            supportedPlat.kind === 'NARROW' ||
            supportedPlat.kind === 'HIGH'
              ? 12
              : 8;
          const xpRes = awardLavaRiseXp(state, bonus);
          events.xpGained += xpRes.xpGained;
          if (xpRes.leveledUpTo !== null) {
            events.doubleJumpLeveledUp = xpRes.leveledUpTo;
          }
        }

        if (supportedPlat.kind === 'TEMPORARY' && supportedPlat.tempState === 'SOLID') {
          supportedPlat.tempState = 'SHAKING';
          supportedPlat.tempTimer = supportedPlat.tempShakeDuration;
          events.temporaryTriggered = supportedPlat;
        }
      } else {
        let shadowFloor = state.lavaHeight;
        for (let i = 0; i < state.platforms.length; i++) {
          const p = state.platforms[i];
          if (
            p.y <= player.y &&
            p.y > shadowFloor &&
            isOverPlatformXZ(p, player.x, player.z, player.radius)
          ) {
            shadowFloor = p.y;
          }
        }
        player.groundY = shadowFloor;
      }
    }

    if (
      supportedPlat &&
      supportedPlat.kind === 'TEMPORARY' &&
      supportedPlat.tempState === 'SOLID'
    ) {
      supportedPlat.tempState = 'SHAKING';
      supportedPlat.tempTimer = supportedPlat.tempShakeDuration;
      events.temporaryTriggered = supportedPlat;
    }

    // Update facing yaw & stride animation
    const speed = Math.hypot(player.vx, player.vz);
    const speedNorm = Math.min(1, speed / Math.max(1, maxSpeed));
    if (speed > 1.2) {
      player.facingX = player.vx / speed;
      player.facingZ = player.vz / speed;
      const targetYaw = Math.atan2(player.vx, player.vz);
      const turnBlend = 1 - Math.exp(-(player.dashTimer > 0 ? 29 : 19) * dt);
      player.yaw += shortestAngleDiff(player.yaw, targetYaw) * turnBlend;
      if (player.isGrounded) {
        player.moveCycle += speed * dt * 0.56;
      }
    }

    const desiredThruster = player.dashTimer > 0 ? 1.5 : !player.isGrounded ? 1.05 : speedNorm;
    player.thrusterPower += (desiredThruster - player.thrusterPower) * (1 - Math.exp(-15 * dt));

    const targetScaleX = player.dashTimer > 0 ? 0.86 : 1 - speedNorm * 0.05;
    const targetScaleY = player.dashTimer > 0 ? 1.14 : 1 + speedNorm * 0.05;
    const squashBlend = 1 - Math.exp(-15 * dt);
    player.scaleX += (targetScaleX - player.scaleX) * squashBlend;
    player.scaleY += (targetScaleY - player.scaleY) * squashBlend;
  }

  // Eye blink & idle timers
  player.idleTime += dt;
  player.blinkTimer -= dt;
  if (player.isBlinking && player.blinkTimer <= 0) {
    player.isBlinking = false;
    player.blinkTimer = 2.4 + Math.random() * 2.5;
  } else if (!player.isBlinking && player.blinkTimer <= 0) {
    player.isBlinking = true;
    player.blinkTimer = 0.13;
  }

  // 7. Track real vertical height, altitude XP milestones, zone transitions & 50% checkpoint
  state.currentHeight = player.y;
  if (player.y > state.highestHeightReached) {
    state.highestHeightReached = player.y;
    const milestone = Math.floor(state.highestHeightReached / 10);
    if (milestone > state.lastAltitudeMilestone) {
      const gainedSteps = milestone - state.lastAltitudeMilestone;
      state.lastAltitudeMilestone = milestone;
      const xpRes = awardLavaRiseXp(state, gainedSteps * 15);
      events.xpGained += xpRes.xpGained;
      if (xpRes.leveledUpTo !== null) {
        events.doubleJumpLeveledUp = xpRes.leveledUpTo;
      }
    }
  }

  const activeZone = getLavaZoneForHeight(player.y, state.finalTowerHeight);
  if (activeZone.index > state.currentZoneIndex) {
    state.currentZoneIndex = activeZone.index;
    events.zoneChanged = activeZone;
  }

  const checkpointY = state.startHeight + (state.finalTowerHeight - state.startHeight) * 0.45;
  if (!state.checkpointReached && state.highestHeightReached >= checkpointY) {
    state.checkpointReached = true;
    events.checkpointReachedNow = true;
  }

  // 8. Out-of-bounds fall & lava contact elimination checks
  if (player.y < LAVA_ELIMINATION_FLOOR) {
    state.eliminated = true;
    state.eliminationReason = 'FALL';
    events.eliminated = 'FALL';
    return events;
  }

  if (player.y <= state.lavaHeight + 0.35) {
    state.eliminated = true;
    state.eliminationReason = 'LAVA';
    events.eliminated = 'LAVA';
    return events;
  }

  return events;
}

export function buildLavaRiseHudTelemetry(
  state: LavaRiseSystemState,
  player: PlayerState,
  timeRemaining: number,
  duration = LAVA_SURVIVAL_DURATION
): LavaRiseHudTelemetry {
  const distanceToLava = Math.max(0, player.y - state.lavaHeight);
  let dangerLevel: LavaDangerLevel = 'SAFE';
  let dangerColor = '#00F5D4';
  if (distanceToLava <= 6.5) {
    dangerLevel = 'CRITICAL';
    dangerColor = '#FF2E63';
  } else if (distanceToLava <= 13.5) {
    dangerLevel = 'HOT';
    dangerColor = '#FF5722';
  } else if (distanceToLava <= 22.0) {
    dangerLevel = 'WARM';
    dangerColor = '#FACC15';
  }

  const zone = getLavaZoneForHeight(player.y, state.finalTowerHeight);
  const heightSpan = Math.max(1, state.finalTowerHeight - state.startHeight);
  const heightProgressPct = Math.max(
    0,
    Math.min(100, ((player.y - state.startHeight) / heightSpan) * 100)
  );
  const survivalProgressPct = Math.max(
    0,
    Math.min(100, ((duration - Math.max(0, timeRemaining)) / Math.max(1, duration)) * 100)
  );

  let statusLabel: LavaRiseHudTelemetry['statusLabel'] = 'SURVIVING';
  if (state.eliminated) {
    statusLabel = 'ELIMINATED';
  } else if (state.victoryTriggered) {
    statusLabel = 'VICTORY';
  } else if (state.countdownRemaining > 0) {
    statusLabel = 'COUNTDOWN';
  } else if (state.isClimbingLadder) {
    statusLabel = 'CLIMBING';
  } else if (dangerLevel === 'CRITICAL' || dangerLevel === 'HOT') {
    statusLabel = 'DANGER';
  }

  const djStats = computeDoubleJumpStats(state.xp);

  return {
    active: true,
    lavaLevelId: state.lavaLevelId,
    lavaLevelName: state.lavaLevelName,
    lavaLevelSubtitle: state.lavaLevelSubtitle,
    layoutSeed: state.layoutSeed,
    countdownRemaining: state.countdownRemaining,
    climbBannerActive: state.climbBannerTimer > 0,
    elapsedActiveTime: state.elapsedActiveTime,
    lavaHeight: state.lavaHeight,
    startHeight: state.startHeight,
    currentHeight: Math.max(0, player.y),
    highestHeightReached: Math.max(0, state.highestHeightReached),
    finalTowerHeight: state.finalTowerHeight,
    heightProgressPct,
    survivalProgressPct,
    distanceToLava,
    dangerLevel,
    dangerColor,
    currentZoneIndex: zone.index,
    currentZoneName: zone.name,
    isClimbingLadder: state.isClimbingLadder,
    nearLadder: state.nearLadderId !== null,
    doubleJumpAvailable: state.airJumpsRemaining > 0,
    doubleJumpBoostRemaining: state.doubleJumpBoostTimer,
    airJumpsRemaining: state.airJumpsRemaining,
    maxAirJumps: state.maxAirJumps,
    xp: djStats.xp,
    doubleJumpLevel: djStats.level,
    doubleJumpMaxLevel: djStats.maxLevel,
    doubleJumpTitle: djStats.title,
    doubleJumpXpProgressPct: djStats.xpProgressPct,
    doubleJumpPowerPct: Math.round(djStats.velocityMultiplier * 100),
    statusLabel,
  };
}
