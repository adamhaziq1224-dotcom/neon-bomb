import {
  clampToCircularArena,
  samplePointInCircle,
  samplePointNearAnchorInCircle,
} from './collision';
import {
  BOMB_SPECS,
  SLOW_MOTION_BOMB_FACTOR,
  TOXIC_ZONE_DAMAGE,
  TOXIC_ZONE_DURATION,
  TOXIC_ZONE_TICK_INTERVAL,
} from './config';
import { pickWeightedBombType } from './levelManager';
import {
  BombEntity,
  BombType,
  CircularArena,
  ExplosionEntity,
  LevelDifficulty,
  ToxicZoneEntity,
} from './types';

export interface BombSystemState {
  nextId: number;
  bombs: BombEntity[];
  explosions: ExplosionEntity[];
  toxicZones: ToxicZoneEntity[];
  bombPool: BombEntity[];
  explosionPool: ExplosionEntity[];
  toxicZonePool: ToxicZoneEntity[];
  spawnTimer: number;
}

const MAX_POOLED_BOMBS = 40;
const MAX_POOLED_EXPLOSIONS = 24;
const MAX_POOLED_TOXIC_ZONES = 16;

function createEmptyBomb(): BombEntity {
  return {
    id: 0,
    type: BombType.STANDARD,
    x: 0,
    y: 0,
    z: 0,
    spawnHeight: 27,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 1.35,
    blastRadius: 7.2,
    damage: 18,
    rotation: 0,
    spinSpeed: 0,
    pulsePhase: 0,
    spawnTime: 0,
    tickTimer: 0.25,
    detonated: false,
  };
}

function createEmptyExplosion(): ExplosionEntity {
  return {
    id: 0,
    bombType: BombType.STANDARD,
    x: 0,
    z: 0,
    maxRadius: 7.2,
    currentRadius: 1,
    damage: 18,
    age: 0,
    duration: 0.46,
    activeDamageDuration: 0.23,
    hasDamagedPlayer: false,
    dodgeEvaluated: false,
    primaryColor: '#FF5722',
    secondaryColor: '#FFB300',
  };
}

function createEmptyToxicZone(): ToxicZoneEntity {
  return {
    id: 0,
    x: 0,
    z: 0,
    radius: 7.5,
    age: 0,
    duration: TOXIC_ZONE_DURATION,
    tickInterval: TOXIC_ZONE_TICK_INTERVAL,
    tickCooldown: 0.15,
    damagePerTick: TOXIC_ZONE_DAMAGE,
  };
}

export function releaseBombEntity(sys: BombSystemState, bomb: BombEntity): void {
  if (sys.bombPool.length < MAX_POOLED_BOMBS) {
    sys.bombPool.push(bomb);
  }
}

export function releaseExplosionEntity(sys: BombSystemState, exp: ExplosionEntity): void {
  if (sys.explosionPool.length < MAX_POOLED_EXPLOSIONS) {
    sys.explosionPool.push(exp);
  }
}

export function releaseToxicZoneEntity(sys: BombSystemState, zone: ToxicZoneEntity): void {
  if (sys.toxicZonePool.length < MAX_POOLED_TOXIC_ZONES) {
    sys.toxicZonePool.push(zone);
  }
}

export function createBombSystem(): BombSystemState {
  return {
    nextId: 1,
    bombs: [],
    explosions: [],
    toxicZones: [],
    bombPool: Array.from({ length: 24 }, createEmptyBomb),
    explosionPool: Array.from({ length: 12 }, createEmptyExplosion),
    toxicZonePool: Array.from({ length: 8 }, createEmptyToxicZone),
    spawnTimer: 0.18,
  };
}

export function resetBombSystem(sys: BombSystemState): void {
  for (let i = 0; i < sys.bombs.length; i++) {
    releaseBombEntity(sys, sys.bombs[i]);
  }
  for (let i = 0; i < sys.explosions.length; i++) {
    releaseExplosionEntity(sys, sys.explosions[i]);
  }
  for (let i = 0; i < sys.toxicZones.length; i++) {
    releaseToxicZoneEntity(sys, sys.toxicZones[i]);
  }
  sys.bombs.length = 0;
  sys.explosions.length = 0;
  sys.toxicZones.length = 0;
  sys.spawnTimer = 0.18;
}

/**
 * Stealth Predictive Bomb Director:
 * Intentionally pressures the player's vicinity without feeling blatantly aimed at their head.
 * Blends three organic patterns:
 *  - Predictive lead (~38%): projects ahead of the player's current velocity + natural angular scatter
 *  - Flanking ring (~44%): drops 9..30u away around the player to naturally corral escape lanes
 *  - Wider perimeter decoy (~18%): drops 30..58u away so the threat cloud looks organically chaotic
 * Also avoids obvious dead-center bullseyes unless a rare flush-out roll occurs.
 */
export function sampleSubtleNearPlayerPoint(
  anchorX: number,
  anchorZ: number,
  anchorVx: number,
  anchorVz: number,
  arena: CircularArena,
  margin: number,
  rng: () => number = Math.random
): { x: number; z: number } {
  const modeRoll = rng();
  const speed = Math.hypot(anchorVx, anchorVz);

  let rawX: number;
  let rawZ: number;

  if (modeRoll < 0.38 && speed > 2.5) {
    // Predictive lead ahead of movement path with subtle cross-axis scatter
    const leadSec = 0.42 + rng() * 0.52;
    const scatterAngle = rng() * Math.PI * 2;
    const scatterDist = 5.5 + rng() * 13.5;
    rawX = anchorX + anchorVx * leadSec + Math.cos(scatterAngle) * scatterDist;
    rawZ = anchorZ + anchorVz * leadSec + Math.sin(scatterAngle) * scatterDist;
  } else if (modeRoll < 0.82) {
    // Asymmetric flanking ring around the player (close enough to force dodges, rarely dead-center)
    const angle = rng() * Math.PI * 2;
    const minRing = speed < 1.5 && rng() < 0.28 ? 2.5 : 8.5;
    const dist = minRing + Math.pow(rng(), 0.85) * 23.5;
    rawX = anchorX + Math.cos(angle) * dist;
    rawZ = anchorZ + Math.sin(angle) * dist;
  } else {
    // Wider mid-arena decoy drop so the director feels completely natural and unscripted
    const angle = rng() * Math.PI * 2;
    const dist = 28 + rng() * 30;
    rawX = anchorX + Math.cos(angle) * dist;
    rawZ = anchorZ + Math.sin(angle) * dist;
  }

  const clamped = clampToCircularArena(rawX, rawZ, margin, arena);
  return { x: clamped.x, z: clamped.z };
}

export function spawnBomb(
  sys: BombSystemState,
  arena: CircularArena,
  difficulty: LevelDifficulty,
  anchorX = 0,
  anchorZ = 0,
  forcedType?: BombType,
  rng: () => number = Math.random,
  placement?: 'arena' | 'near',
  anchorVx = 0,
  anchorVz = 0
): BombEntity {
  const type = forcedType ?? pickWeightedBombType(difficulty.bombWeights, rng);
  const spec = BOMB_SPECS[type];
  const margin = spec.radius + 4;

  // Balanced circular arena spawning with subtle near-player pressure director:
  // ~62% use the stealth near-player pressure director (predictive lead + flanking scatter + decoys),
  // ~38% drop uniformly across the entire 100-unit circular coliseum (including off-camera sectors).
  const useFullArena = placement === 'arena' ? true : placement === 'near' ? false : rng() < 0.38;
  let pos = useFullArena
    ? samplePointInCircle(arena, margin, rng)
    : sampleSubtleNearPlayerPoint(anchorX, anchorZ, anchorVx, anchorVz, arena, margin, rng);

  // Avoid stacking directly on top of another newly spawned bomb (zero-closure loop)
  const minSepSq = (spec.radius * 3) * (spec.radius * 3);
  const highY = spec.spawnHeight * 0.6;
  for (let attempt = 0; attempt < 4; attempt++) {
    let crowded = false;
    for (let j = 0; j < sys.bombs.length; j++) {
      const b = sys.bombs[j];
      if (b.y <= highY) continue;
      const dx = b.x - pos.x;
      const dz = b.z - pos.z;
      if (dx * dx + dz * dz < minSepSq) {
        crowded = true;
        break;
      }
    }
    if (!crowded) break;
    pos = useFullArena
      ? samplePointInCircle(arena, margin, rng)
      : samplePointNearAnchorInCircle(anchorX, anchorZ, 7, 36, arena, margin, rng);
  }

  const speedJitter = 0.94 + rng() * 0.16;
  const vy = -spec.baseFallSpeed * difficulty.speedMultiplier * speedJitter;

  // Acquire pooled BombEntity (zero heap churn during sustained combat)
  const bomb = sys.bombPool.pop() ?? createEmptyBomb();
  bomb.id = sys.nextId++;
  bomb.type = type;
  bomb.x = pos.x;
  bomb.y = spec.spawnHeight;
  bomb.z = pos.z;
  bomb.spawnHeight = spec.spawnHeight;
  bomb.vx = 0;
  bomb.vy = vy;
  bomb.vz = 0;
  bomb.radius = spec.radius;
  bomb.blastRadius = Number((spec.blastRadius * difficulty.explosionRadiusMultiplier).toFixed(2));
  bomb.damage = spec.damage;
  bomb.rotation = rng() * Math.PI * 2;
  bomb.spinSpeed = (rng() - 0.5) * (type === BombType.FAST ? 5.2 : 2.6);
  bomb.pulsePhase = rng() * Math.PI * 2;
  bomb.spawnTime = 0;
  bomb.tickTimer = 0.28;
  bomb.detonated = false;

  sys.bombs.push(bomb);
  return bomb;
}

/**
 * Spawns a dramatic radial Central Energy Core bomb cluster (3 bombs around the core ring)
 * with generous spacing so players can read the warning circles and dash or weave cleanly.
 */
export function spawnCoreBombCluster(
  sys: BombSystemState,
  arena: CircularArena,
  difficulty: LevelDifficulty,
  rng: () => number = Math.random
): BombEntity[] {
  const created: BombEntity[] = [];
  const baseAngle = rng() * Math.PI * 2;
  const count = 3;
  for (let i = 0; i < count; i++) {
    if (sys.bombs.length >= 38) break;
    const angle = baseAngle + (i / count) * Math.PI * 2;
    const ringR = 11 + rng() * 12;
    const type = i === 0 && difficulty.level >= 2 ? BombType.HEAVY : BombType.STANDARD;
    const b = spawnBomb(sys, arena, difficulty, 0, 0, type, rng, 'arena');
    b.x = Math.cos(angle) * ringR;
    b.z = Math.sin(angle) * ringR;
    b.y = b.spawnHeight + i * 3.5; // Slight stagger for rhythmic chain-like drops
    created.push(b);
  }
  return created;
}

export function detonateBomb(sys: BombSystemState, bomb: BombEntity): ExplosionEntity {
  bomb.detonated = true;
  const spec = BOMB_SPECS[bomb.type];

  const duration =
    bomb.type === BombType.MEGA
      ? 0.62
      : bomb.type === BombType.HEAVY
      ? 0.54
      : 0.45;

  // Acquire pooled ExplosionEntity
  const explosion = sys.explosionPool.pop() ?? createEmptyExplosion();
  explosion.id = sys.nextId++;
  explosion.bombType = bomb.type;
  explosion.x = bomb.x;
  explosion.z = bomb.z;
  explosion.maxRadius = bomb.blastRadius;
  explosion.currentRadius = bomb.radius * 0.75;
  explosion.damage = bomb.damage;
  explosion.age = 0;
  explosion.duration = duration;
  explosion.activeDamageDuration = duration * 0.5;
  explosion.hasDamagedPlayer = false;
  explosion.dodgeEvaluated = false;
  explosion.primaryColor = spec.primaryColor;
  explosion.secondaryColor = spec.secondaryColor;

  sys.explosions.push(explosion);

  if (bomb.type === BombType.TOXIC) {
    const toxicZone = sys.toxicZonePool.pop() ?? createEmptyToxicZone();
    toxicZone.id = sys.nextId++;
    toxicZone.x = bomb.x;
    toxicZone.z = bomb.z;
    toxicZone.radius = bomb.blastRadius * 0.9;
    toxicZone.age = 0;
    toxicZone.duration = TOXIC_ZONE_DURATION;
    toxicZone.tickInterval = TOXIC_ZONE_TICK_INTERVAL;
    toxicZone.tickCooldown = 0.15;
    toxicZone.damagePerTick = TOXIC_ZONE_DAMAGE;
    sys.toxicZones.push(toxicZone);
  }

  return explosion;
}

export interface BombUpdateEvents {
  spawned: BombEntity[];
  detonated: { bomb: BombEntity; explosion: ExplosionEntity }[];
  ticked: { bomb: BombEntity; urgency: number }[];
}

export function updateBombSystem(
  sys: BombSystemState,
  dt: number,
  arena: CircularArena,
  difficulty: LevelDifficulty,
  anchorX: number,
  anchorZ: number,
  options: { slowMotionActive: boolean; freezeActive: boolean; anchorVx?: number; anchorVz?: number },
  rng: () => number = Math.random
): BombUpdateEvents {
  const events: BombUpdateEvents = {
    spawned: [],
    detonated: [],
    ticked: [],
  };

  const bombTimeScale = options.freezeActive
    ? 0
    : options.slowMotionActive
    ? SLOW_MOTION_BOMB_FACTOR
    : 1;

  const avx = options.anchorVx ?? 0;
  const avz = options.anchorVz ?? 0;

  // High arena-wide simultaneous cap so all 5 sectors of the 130u circular arena stay active
  const effectiveCap = Math.min(36, difficulty.maxSimultaneousBombs + 5);

  if (!options.freezeActive) {
    sys.spawnTimer -= dt * (options.slowMotionActive ? 0.65 : 1);
    if (sys.spawnTimer <= 0 && sys.bombs.length < effectiveCap) {
      // Primary drop uses stealth near-player pressure director + circular arena blend
      events.spawned.push(spawnBomb(sys, arena, difficulty, anchorX, anchorZ, undefined, rng, undefined, avx, avz));
      // Fast-paced paired salvo: adds an arena-wide drop so off-camera sectors stay alive
      if (rng() < difficulty.burstChance && sys.bombs.length < effectiveCap) {
        events.spawned.push(spawnBomb(sys, arena, difficulty, anchorX, anchorZ, undefined, rng, 'arena', avx, avz));
      }
      // Occasional third-bomb flanking drop at higher intensity
      if (rng() < difficulty.burstChance * 0.45 && sys.bombs.length < effectiveCap) {
        events.spawned.push(spawnBomb(sys, arena, difficulty, anchorX, anchorZ, undefined, rng, 'near', avx, avz));
      }
      sys.spawnTimer = difficulty.spawnInterval * (0.72 + rng() * 0.3);
    }
  }

  const moveDt = dt * bombTimeScale;
  for (let i = sys.bombs.length - 1; i >= 0; i--) {
    const bomb = sys.bombs[i];
    bomb.spawnTime += dt;
    bomb.pulsePhase += dt * (options.freezeActive ? 1.5 : 9.5);

    if (moveDt > 0) {
      bomb.x += bomb.vx * moveDt;
      bomb.y += bomb.vy * moveDt;
      bomb.z += bomb.vz * moveDt;
      bomb.rotation += bomb.spinSpeed * moveDt;

      // Countdown ticking audio cue accelerates as bomb nears impact
      const urgency = Math.max(0, Math.min(1, 1 - bomb.y / Math.max(1, bomb.spawnHeight)));
      bomb.tickTimer -= dt;
      if (bomb.tickTimer <= 0 && urgency > 0.25) {
        events.ticked.push({ bomb, urgency });
        bomb.tickTimer = Math.max(0.11, 0.34 - urgency * 0.22);
      }

      const clamped = clampToCircularArena(bomb.x, bomb.z, bomb.radius + 1, arena);
      bomb.x = clamped.x;
      bomb.z = clamped.z;
      if (clamped.hitWall) {
        bomb.vx = -bomb.vx;
        bomb.vz = -bomb.vz;
      }

      // Detonate upon striking the circular arena floor (y <= bomb.radius)
      if (bomb.y <= bomb.radius * 0.85) {
        bomb.y = bomb.radius * 0.85;
        const explosion = detonateBomb(sys, bomb);
        events.detonated.push({ bomb, explosion });
        sys.bombs.splice(i, 1);
        releaseBombEntity(sys, bomb);
      }
    }
  }

  for (let i = sys.explosions.length - 1; i >= 0; i--) {
    const exp = sys.explosions[i];
    exp.age += dt;
    const progress = Math.min(1, exp.age / exp.duration);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    exp.currentRadius = exp.maxRadius * (0.26 + 0.74 * easeOut);

    if (exp.age >= exp.duration) {
      sys.explosions.splice(i, 1);
      releaseExplosionEntity(sys, exp);
    }
  }

  for (let i = sys.toxicZones.length - 1; i >= 0; i--) {
    const zone = sys.toxicZones[i];
    zone.age += dt;
    if (zone.tickCooldown > 0) {
      zone.tickCooldown = Math.max(0, zone.tickCooldown - dt);
    }
    if (zone.age >= zone.duration) {
      sys.toxicZones.splice(i, 1);
      releaseToxicZoneEntity(sys, zone);
    }
  }

  return events;
}
