import {
  EnergyCoreRingZone,
  LaserBeamEntity,
  LaserDangerLevel,
  LaserPatternType,
  LaserSurvivalHudTelemetry,
  PlayerState,
} from './types';

// ============================================================================
// ENERGY CORE — LASER SURVIVAL ARENA DIMENSIONS & RING BOUNDARIES
// ============================================================================

export const ENERGY_CORE_ARENA_RADIUS = 110;
export const ENERGY_CORE_OUTER_RING_MIN = 72;
export const ENERGY_CORE_MIDDLE_RING_MIN = 38;
export const ENERGY_CORE_INNER_RING_MIN = 14;
export const ENERGY_CORE_PEDESTAL_RADIUS = 8.2;
export const ENERGY_CORE_COUNTDOWN_SECONDS = 3.0;

// 8 Perimeter Laser Emitter Turret positions around the Outer Ring rim (matching image_df76e9f6.png)
export const PERIMETER_TURRET_COUNT = 8;
export const PERIMETER_TURRET_RADIUS = 105.5;

// 4 Cross-Laser Sub-Turret Node positions on the Middle Ring deck (matching image_17e60ec0.png)
export const SUB_TURRET_POSITIONS: ReadonlyArray<{ x: number; z: number; baseAngle: number }> = [
  { x: 52, z: 52, baseAngle: Math.PI * 0.25 },
  { x: -52, z: 52, baseAngle: Math.PI * 0.75 },
  { x: -52, z: -52, baseAngle: Math.PI * 1.25 },
  { x: 52, z: -52, baseAngle: Math.PI * 1.75 },
];

export interface LaserPhaseConfig {
  phaseIndex: 1 | 2 | 3 | 4 | 5 | 6;
  phaseName: string;
  dangerLevel: LaserDangerLevel;
  dangerColor: string;
  rotationSpeedMultiplier: number;
  sweepInterval: number;
  multiInterval: number;
}

/**
 * Classifies any world XZ position on the Energy Core Containment Platform into its concentric ring zone.
 */
export function getEnergyCoreRingZone(x: number, z: number): {
  zone: EnergyCoreRingZone;
  color: string;
  radius: number;
} {
  const r = Math.hypot(x, z);
  if (r >= ENERGY_CORE_OUTER_RING_MIN) {
    return { zone: 'OUTER RING', color: '#00E5FF', radius: r };
  }
  if (r >= ENERGY_CORE_MIDDLE_RING_MIN) {
    return { zone: 'MIDDLE RING', color: '#38BDF8', radius: r };
  }
  if (r >= ENERGY_CORE_INNER_RING_MIN) {
    return { zone: 'INNER RING', color: '#FF2E63', radius: r };
  }
  return { zone: 'CORE PERIMETER', color: '#00F5D4', radius: r };
}

/**
 * Smoothly pushes the player outside the central Energy Core reactor socket pedestal (r = 8.2)
 * so the player never clips inside the central core base or gets stuck on corners.
 */
export function resolveEnergyCorePedestalCollision(player: PlayerState): boolean {
  const minDist = ENERGY_CORE_PEDESTAL_RADIUS + player.radius;
  const dist = Math.hypot(player.x, player.z);
  if (dist >= minDist) return false;

  if (dist < 0.001) {
    player.x = 0;
    player.z = minDist;
  } else {
    const nx = player.x / dist;
    const nz = player.z / dist;
    player.x = nx * minDist;
    player.z = nz * minDist;
    // Project out inward radial velocity so sliding around the central reactor feels frictionless
    const radialDot = player.vx * nx + player.vz * nz;
    if (radialDot < 0) {
      player.vx -= radialDot * nx;
      player.vz -= radialDot * nz;
    }
  }
  return true;
}

/**
 * Computes the 6 progressive Laser Survival difficulty phases across the round duration.
 */
export function getLaserSurvivalPhaseInfo(
  elapsedSeconds: number,
  totalDuration: number
): LaserPhaseConfig {
  const progress = Math.max(0, Math.min(1, elapsedSeconds / Math.max(1, totalDuration)));

  if (progress < 0.15) {
    return {
      phaseIndex: 1,
      phaseName: 'PHASE 1/6 · INITIAL CALIBRATION',
      dangerLevel: 'LOW',
      dangerColor: '#00F5D4',
      rotationSpeedMultiplier: 1.0,
      sweepInterval: 999,
      multiInterval: 999,
    };
  }
  if (progress < 0.32) {
    return {
      phaseIndex: 2,
      phaseName: 'PHASE 2/6 · ACCELERATED BEAM',
      dangerLevel: 'MODERATE',
      dangerColor: '#00E5FF',
      rotationSpeedMultiplier: 1.28,
      sweepInterval: 6.2,
      multiInterval: 999,
    };
  }
  if (progress < 0.5) {
    return {
      phaseIndex: 3,
      phaseName: 'PHASE 3/6 · CROSS-BEAM MATRIX',
      dangerLevel: 'ELEVATED',
      dangerColor: '#38BDF8',
      rotationSpeedMultiplier: 1.38,
      sweepInterval: 7.4,
      multiInterval: 999,
    };
  }
  if (progress < 0.68) {
    return {
      phaseIndex: 4,
      phaseName: 'PHASE 4/6 · SWEEP OVERDRIVE',
      dangerLevel: 'HIGH',
      dangerColor: '#FACC15',
      rotationSpeedMultiplier: 1.48,
      sweepInterval: 4.5,
      multiInterval: 999,
    };
  }
  if (progress < 0.85) {
    return {
      phaseIndex: 5,
      phaseName: 'PHASE 5/6 · MULTI-TURRET CONVERGENCE',
      dangerLevel: 'SEVERE',
      dangerColor: '#FF9100',
      rotationSpeedMultiplier: 1.56,
      sweepInterval: 5.2,
      multiInterval: 5.4,
    };
  }
  return {
    phaseIndex: 6,
    phaseName: 'PHASE 6/6 · FINAL SURVIVAL',
    dangerLevel: 'APEX',
    dangerColor: '#FF2E63',
    rotationSpeedMultiplier: 1.68,
    sweepInterval: 3.9,
    multiInterval: 4.3,
  };
}

/**
 * Computes exact shortest distance from point (px, pz) to 2D line segment (x1, z1) -> (x2, z2),
 * along with the closest point on the segment for directional knockback and spark emission.
 */
export function pointToSegmentDistanceXZ(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): { distance: number; closestX: number; closestZ: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-6) {
    return {
      distance: Math.hypot(px - x1, pz - z1),
      closestX: x1,
      closestZ: z1,
    };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const closestX = x1 + t * dx;
  const closestZ = z1 + t * dz;
  return {
    distance: Math.hypot(px - closestX, pz - closestZ),
    closestX,
    closestZ,
  };
}

/**
 * Checks whether a single LaserBeamEntity hits the player in 3D space.
 * - Lasers in 'WARNING' or 'FADING' phase NEVER damage the player.
 * - Players jumping above `beam.clearHeight` cleanly leap over horizontal laser beams!
 */
export function checkLaserBeamHitsPlayer(
  beam: LaserBeamEntity,
  player: PlayerState
): { hit: boolean; hitX: number; hitZ: number } {
  if (beam.phase !== 'ACTIVE' || beam.damageCooldown > 0) {
    return { hit: false, hitX: player.x, hitZ: player.z };
  }
  // Vertical clearance check: jumping over low horizontal beams rewards timing & skill
  if (player.y >= beam.clearHeight) {
    return { hit: false, hitX: player.x, hitZ: player.z };
  }

  const seg = pointToSegmentDistanceXZ(
    player.x,
    player.z,
    beam.x1,
    beam.z1,
    beam.x2,
    beam.z2
  );
  const hitThreshold = player.radius * 0.88 + beam.beamRadius;
  if (seg.distance <= hitThreshold) {
    return { hit: true, hitX: seg.closestX, hitZ: seg.closestZ };
  }
  return { hit: false, hitX: seg.closestX, hitZ: seg.closestZ };
}

/**
 * Updates a laser beam's world-space endpoints (x1, z1) -> (x2, z2) from its current pattern parameters.
 */
export function recomputeLaserBeamEndpoints(beam: LaserBeamEntity): void {
  if (beam.patternType === 'SWEEP') {
    // Linear chord perpendicular to sweepAngle at offset `sweepCurrentOffset` from center
    const nx = Math.cos(beam.sweepAngle);
    const nz = Math.sin(beam.sweepAngle);
    const tx = -nz;
    const tz = nx;
    const maxR = ENERGY_CORE_ARENA_RADIUS - 3.5;
    const clampedOffset = Math.max(-maxR + 8, Math.min(maxR - 8, beam.sweepCurrentOffset));
    const halfChord = Math.sqrt(Math.max(64, maxR * maxR - clampedOffset * clampedOffset));
    const cx = nx * clampedOffset;
    const cz = nz * clampedOffset;
    beam.x1 = cx - tx * halfChord;
    beam.z1 = cz - tz * halfChord;
    beam.x2 = cx + tx * halfChord;
    beam.z2 = cz + tz * halfChord;
    return;
  }

  // Radial or diameter beam pivoting around (pivotX, pivotZ)
  const cos = Math.cos(beam.angle);
  const sin = Math.sin(beam.angle);
  beam.x1 = beam.pivotX + cos * beam.radialStart;
  beam.z1 = beam.pivotZ + sin * beam.radialStart;
  beam.x2 = beam.pivotX + cos * (beam.radialStart + beam.length);
  beam.z2 = beam.pivotZ + sin * (beam.radialStart + beam.length);
}

export interface LaserSurvivalSystemState {
  beams: LaserBeamEntity[];
  nextId: number;
  countdownRemaining: number;
  elapsedSeconds: number;
  currentPhaseIndex: 1 | 2 | 3 | 4 | 5 | 6;
  sweepCooldown: number;
  multiCooldown: number;
  sweepCounter: number;
  multiCounter: number;
  crossUnlocked: boolean;
  subCrossUnlocked: boolean;
}

export interface LaserHitEvent {
  beam: LaserBeamEntity;
  damage: number;
  hitX: number;
  hitZ: number;
  label: string;
}

export interface LaserUpdateEvents {
  countdownTicked: number | null; // 3, 2, 1, or 0 ("SURVIVE!")
  phaseChanged: LaserPhaseConfig | null;
  warningStarted: LaserBeamEntity[];
  activated: LaserBeamEntity[];
  hits: LaserHitEvent[];
}

export function createLaserSurvivalSystem(): LaserSurvivalSystemState {
  const sys: LaserSurvivalSystemState = {
    beams: [],
    nextId: 1,
    countdownRemaining: ENERGY_CORE_COUNTDOWN_SECONDS,
    elapsedSeconds: 0,
    currentPhaseIndex: 1,
    sweepCooldown: 3.5,
    multiCooldown: 4.0,
    sweepCounter: 0,
    multiCounter: 0,
    crossUnlocked: false,
    subCrossUnlocked: false,
  };
  resetLaserSurvivalSystem(sys, 0, 86);
  return sys;
}

/**
 * Resets the Laser Survival system for a fresh Level 01 (Energy Core) run.
 * Spawns the initial Type A Rotating Laser in WARNING phase at a safe angle away from the player.
 */
export function resetLaserSurvivalSystem(
  sys: LaserSurvivalSystemState,
  playerSpawnX = 0,
  playerSpawnZ = 86,
  withCountdown = true
): void {
  sys.beams.length = 0;
  sys.nextId = 1;
  sys.countdownRemaining = withCountdown ? ENERGY_CORE_COUNTDOWN_SECONDS : 0;
  sys.elapsedSeconds = 0;
  sys.currentPhaseIndex = 1;
  sys.sweepCooldown = 2.2;
  sys.multiCooldown = 2.8;
  sys.sweepCounter = 0;
  sys.multiCounter = 0;
  sys.crossUnlocked = false;
  sys.subCrossUnlocked = false;

  // Player spawn angle (typically +PI/2 at x=0, z=86); spawn primary Type A Rotating Laser 135° away
  const playerAngle = Math.atan2(playerSpawnZ, playerSpawnX);
  const safeStartAngle = playerAngle + Math.PI * 0.75;

  const primaryBeam = spawnRotatingLaser(sys, {
    patternType: 'ROTATING',
    angle: safeStartAngle,
    angularSpeed: 0.65,
    radialStart: ENERGY_CORE_PEDESTAL_RADIUS + 0.8,
    length: ENERGY_CORE_ARENA_RADIUS - (ENERGY_CORE_PEDESTAL_RADIUS + 3.5),
    warningDuration: 1.35,
    activeDuration: 999,
    color: '#00E5FF',
    secondaryColor: '#38BDF8',
    turretIndex: 0,
  });

  // Also spawn an opposing perimeter-to-core laser beam 180° opposite so the arena immediately feels alive
  const secondaryBeam = spawnRotatingLaser(sys, {
    patternType: 'ROTATING',
    angle: safeStartAngle + Math.PI,
    angularSpeed: 0.65,
    radialStart: ENERGY_CORE_PEDESTAL_RADIUS + 0.8,
    length: ENERGY_CORE_ARENA_RADIUS - (ENERGY_CORE_PEDESTAL_RADIUS + 3.5),
    warningDuration: 1.5,
    activeDuration: 999,
    color: '#00F5D4',
    secondaryColor: '#00E5FF',
    turretIndex: 4,
  });

  // When initialized without countdown (e.g. live 3D menu preview), set primary beams ACTIVE immediately
  if (!withCountdown) {
    primaryBeam.phase = 'ACTIVE';
    secondaryBeam.phase = 'ACTIVE';
  }
}

export function spawnRotatingLaser(
  sys: LaserSurvivalSystemState,
  opts: {
    patternType?: LaserPatternType;
    pivotX?: number;
    pivotZ?: number;
    angle: number;
    angularSpeed: number;
    radialStart: number;
    length: number;
    warningDuration?: number;
    activeDuration?: number;
    color?: string;
    secondaryColor?: string;
    turretIndex?: number;
    damage?: number;
  }
): LaserBeamEntity {
  const beam: LaserBeamEntity = {
    id: sys.nextId++,
    patternType: opts.patternType ?? 'ROTATING',
    phase: 'WARNING',
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 0,
    pivotX: opts.pivotX ?? 0,
    pivotZ: opts.pivotZ ?? 0,
    angle: opts.angle,
    angularSpeed: opts.angularSpeed,
    length: opts.length,
    radialStart: opts.radialStart,
    sweepAngle: 0,
    sweepStartOffset: 0,
    sweepEndOffset: 0,
    sweepCurrentOffset: 0,
    beamHeight: 0.72,
    clearHeight: 1.38,
    beamRadius: 0.68,
    timer: 0,
    warningDuration: opts.warningDuration ?? 1.5,
    activeDuration: opts.activeDuration ?? 8.5,
    fadeDuration: 0.45,
    damage: opts.damage ?? 34,
    damageCooldown: 0,
    color: opts.color ?? '#00E5FF',
    secondaryColor: opts.secondaryColor ?? '#38BDF8',
    turretIndex: opts.turretIndex ?? -1,
  };
  recomputeLaserBeamEndpoints(beam);
  sys.beams.push(beam);
  return beam;
}

/**
 * Spawns a Type B Cross Laser (two perpendicular intersecting laser beams forming a 4-way cross)
 * centered either on the main Energy Core reactor or on one of the Middle Ring sub-turrets.
 */
export function spawnCrossLaserPair(
  sys: LaserSurvivalSystemState,
  opts: {
    pivotX?: number;
    pivotZ?: number;
    baseAngle: number;
    angularSpeed: number;
    armRadius: number;
    warningDuration?: number;
    activeDuration?: number;
    color?: string;
    secondaryColor?: string;
    turretIndex?: number;
  }
): [LaserBeamEntity, LaserBeamEntity] {
  const arm = opts.armRadius;
  const beamA = spawnRotatingLaser(sys, {
    patternType: 'CROSS',
    pivotX: opts.pivotX ?? 0,
    pivotZ: opts.pivotZ ?? 0,
    angle: opts.baseAngle,
    angularSpeed: opts.angularSpeed,
    radialStart: -arm,
    length: arm * 2,
    warningDuration: opts.warningDuration ?? 1.6,
    activeDuration: opts.activeDuration ?? 999,
    color: opts.color ?? '#00F5D4',
    secondaryColor: opts.secondaryColor ?? '#00E5FF',
    turretIndex: opts.turretIndex ?? 2,
    damage: 34,
  });
  const beamB = spawnRotatingLaser(sys, {
    patternType: 'CROSS',
    pivotX: opts.pivotX ?? 0,
    pivotZ: opts.pivotZ ?? 0,
    angle: opts.baseAngle + Math.PI * 0.5,
    angularSpeed: opts.angularSpeed,
    radialStart: -arm,
    length: arm * 2,
    warningDuration: opts.warningDuration ?? 1.6,
    activeDuration: opts.activeDuration ?? 999,
    color: opts.color ?? '#00F5D4',
    secondaryColor: opts.secondaryColor ?? '#00E5FF',
    turretIndex: opts.turretIndex ?? 4,
    damage: 34,
  });
  return [beamA, beamB];
}

/**
 * Spawns a Type C Laser Sweep that warns for `warningDuration` at the outer rim before sweeping
 * linearly across the circular containment platform.
 */
export function spawnSweepLaser(
  sys: LaserSurvivalSystemState,
  opts: {
    sweepAngle: number;
    startOffset?: number;
    endOffset?: number;
    warningDuration?: number;
    activeDuration?: number;
    color?: string;
    secondaryColor?: string;
    turretIndex?: number;
  }
): LaserBeamEntity {
  const startOff = opts.startOffset ?? -88;
  const endOff = opts.endOffset ?? 88;
  const beam: LaserBeamEntity = {
    id: sys.nextId++,
    patternType: 'SWEEP',
    phase: 'WARNING',
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 0,
    pivotX: 0,
    pivotZ: 0,
    angle: opts.sweepAngle,
    angularSpeed: 0,
    length: ENERGY_CORE_ARENA_RADIUS * 1.8,
    radialStart: 0,
    sweepAngle: opts.sweepAngle,
    sweepStartOffset: startOff,
    sweepEndOffset: endOff,
    sweepCurrentOffset: startOff,
    beamHeight: 0.72,
    clearHeight: 1.38,
    beamRadius: 0.68,
    timer: 0,
    warningDuration: opts.warningDuration ?? 1.55,
    activeDuration: opts.activeDuration ?? 3.4,
    fadeDuration: 0.4,
    damage: 35,
    damageCooldown: 0,
    color: opts.color ?? '#FF2E63',
    secondaryColor: opts.secondaryColor ?? '#FF8FA3',
    turretIndex: opts.turretIndex ?? 1,
  };
  recomputeLaserBeamEndpoints(beam);
  sys.beams.push(beam);
  return beam;
}

/**
 * Spawns a Type D Multi-Turret Laser Convergence wave from perimeter emitter towers
 * (inspired by the 8-turret cyan laser convergence in image_df76e9f6.png),
 * oriented with guaranteed safe escape corridors away from the player's immediate position.
 */
export function spawnMultiTurretWave(
  sys: LaserSurvivalSystemState,
  playerX: number,
  playerZ: number,
  beamCount: number,
  activeDuration = 3.6
): LaserBeamEntity[] {
  const created: LaserBeamEntity[] = [];
  const playerAngle = Math.atan2(playerZ, playerX);
  // Offset the turret fan by 30° from the player's current angle so it never spawns directly on the player even before warning
  const baseOffset = playerAngle + Math.PI / 6;

  for (let i = 0; i < beamCount; i++) {
    const turretIdx = (sys.multiCounter * 3 + i * 2) % PERIMETER_TURRET_COUNT;
    const turretAngle = baseOffset + (i / beamCount) * Math.PI * 2;
    const tx = Math.cos(turretAngle) * PERIMETER_TURRET_RADIUS;
    const tz = Math.sin(turretAngle) * PERIMETER_TURRET_RADIUS;
    // Aim chord across the inner ring at a slight tangential offset so a clear central & outer gap remains
    const aimAngle = turretAngle + Math.PI + (i % 2 === 0 ? 0.22 : -0.22);

    const beam = spawnRotatingLaser(sys, {
      patternType: 'MULTI',
      pivotX: tx,
      pivotZ: tz,
      angle: aimAngle,
      angularSpeed: (i % 2 === 0 ? 1 : -1) * 0.24,
      radialStart: 2.5,
      length: ENERGY_CORE_ARENA_RADIUS * 1.72,
      warningDuration: 1.55,
      activeDuration,
      color: i % 2 === 0 ? '#00E5FF' : '#FF2E63',
      secondaryColor: '#67E8F9',
      turretIndex: turretIdx,
      damage: 32,
    });
    created.push(beam);
  }
  sys.multiCounter++;
  return created;
}

/**
 * Steps the entire Energy Core Laser Survival simulation forward by `dt` seconds.
 */
export function updateLaserSurvivalSystem(
  sys: LaserSurvivalSystemState,
  dt: number,
  player: PlayerState,
  totalDuration: number,
  modifiers: { slowMotionActive?: boolean; freezeActive?: boolean } = {}
): LaserUpdateEvents {
  const events: LaserUpdateEvents = {
    countdownTicked: null,
    phaseChanged: null,
    warningStarted: [],
    activated: [],
    hits: [],
  };

  // 1. Pre-gameplay 3-2-1 Countdown Phase (player sees pulsing warning laser sightlines on the deck)
  if (sys.countdownRemaining > 0) {
    const prevCeil = Math.ceil(sys.countdownRemaining);
    sys.countdownRemaining = Math.max(0, sys.countdownRemaining - dt);
    const nextCeil = Math.ceil(sys.countdownRemaining);
    if (nextCeil !== prevCeil) {
      events.countdownTicked = nextCeil;
    }
    // Gently pre-rotate warning sightlines during countdown so player can read initial trajectory
    for (let i = 0; i < sys.beams.length; i++) {
      const b = sys.beams[i];
      b.angle += b.angularSpeed * 0.18 * dt;
      recomputeLaserBeamEndpoints(b);
    }
    // When countdown finishes (0), ignite the initial pre-warned beams immediately!
    if (sys.countdownRemaining <= 0) {
      for (let i = 0; i < sys.beams.length; i++) {
        const b = sys.beams[i];
        if (b.phase === 'WARNING') {
          b.phase = 'ACTIVE';
          b.timer = 0;
          events.activated.push(b);
        }
      }
    }
    return events;
  }

  const timeFactor = modifiers.freezeActive
    ? 0.15
    : modifiers.slowMotionActive
    ? 0.48
    : 1.0;
  const simDt = dt * timeFactor;

  sys.elapsedSeconds += dt;
  const phaseCfg = getLaserSurvivalPhaseInfo(sys.elapsedSeconds, totalDuration);

  // 2. Check for Phase Transitions & Progressive Pattern Unlocks
  if (phaseCfg.phaseIndex !== sys.currentPhaseIndex) {
    sys.currentPhaseIndex = phaseCfg.phaseIndex;
    events.phaseChanged = phaseCfg;

    // Phase 3 unlocks Type B: Central 4-Way Cross Laser Matrix
    if (phaseCfg.phaseIndex >= 3 && !sys.crossUnlocked) {
      sys.crossUnlocked = true;
      const playerAngle = Math.atan2(player.z, player.x);
      const pair = spawnCrossLaserPair(sys, {
        pivotX: 0,
        pivotZ: 0,
        baseAngle: playerAngle + Math.PI * 0.25,
        angularSpeed: -0.52,
        armRadius: ENERGY_CORE_ARENA_RADIUS - 4,
        warningDuration: 1.65,
        activeDuration: 999,
        color: '#00F5D4',
        secondaryColor: '#00E5FF',
      });
      events.warningStarted.push(pair[0], pair[1]);
    }

    // Phase 5 unlocks Middle-Ring Off-Center Cross-Turret Nodes (matching image_17e60ec0.png)
    if (phaseCfg.phaseIndex >= 5 && !sys.subCrossUnlocked) {
      sys.subCrossUnlocked = true;
      const node = SUB_TURRET_POSITIONS[0];
      const pair = spawnCrossLaserPair(sys, {
        pivotX: node.x,
        pivotZ: node.z,
        baseAngle: node.baseAngle,
        angularSpeed: 0.72,
        armRadius: 42,
        warningDuration: 1.6,
        activeDuration: 999,
        color: '#38BDF8',
        secondaryColor: '#00E5FF',
        turretIndex: 8,
      });
      events.warningStarted.push(pair[0], pair[1]);
    }
  }

  // 3. Periodic Type C Laser Sweep Spawner (Phases 2..6)
  if (phaseCfg.phaseIndex >= 2) {
    sys.sweepCooldown -= simDt;
    if (sys.sweepCooldown <= 0) {
      sys.sweepCooldown = phaseCfg.sweepInterval;
      // Choose sweep angle perpendicular to player angle so it always sweeps from the far rim toward center
      const playerAngle = Math.atan2(player.z, player.x);
      const sweepAngle = playerAngle + Math.PI + (sys.sweepCounter % 2 === 0 ? 0.35 : -0.35);
      const sweep = spawnSweepLaser(sys, {
        sweepAngle,
        startOffset: -86,
        endOffset: 86,
        warningDuration: 1.55,
        activeDuration: phaseCfg.phaseIndex >= 4 ? 3.0 : 3.5,
        color: '#FF2E63',
        secondaryColor: '#FF8FA3',
        turretIndex: sys.sweepCounter % PERIMETER_TURRET_COUNT,
      });
      events.warningStarted.push(sweep);
      sys.sweepCounter++;
    }
  }

  // 4. Periodic Type D Multi-Turret Convergence Spawner (Phases 5..6)
  if (phaseCfg.phaseIndex >= 5) {
    sys.multiCooldown -= simDt;
    if (sys.multiCooldown <= 0) {
      sys.multiCooldown = phaseCfg.multiInterval;
      const count = phaseCfg.phaseIndex >= 6 ? 3 : 2;
      const wave = spawnMultiTurretWave(sys, player.x, player.z, count, 3.4);
      for (let i = 0; i < wave.length; i++) {
        events.warningStarted.push(wave[i]);
      }
    }
  }

  // 5. Update All Active & Warning Laser Beams + Collision Detection
  for (let i = sys.beams.length - 1; i >= 0; i--) {
    const beam = sys.beams[i];
    if (beam.damageCooldown > 0) {
      beam.damageCooldown = Math.max(0, beam.damageCooldown - dt);
    }

    beam.timer += simDt;

    if (beam.phase === 'WARNING') {
      // Gently pre-rotate rotating/cross warning beams at 25% speed so player reads direction of rotation
      if (beam.patternType !== 'SWEEP') {
        beam.angle += beam.angularSpeed * phaseCfg.rotationSpeedMultiplier * 0.25 * simDt;
      }
      recomputeLaserBeamEndpoints(beam);

      if (beam.timer >= beam.warningDuration) {
        beam.phase = 'ACTIVE';
        beam.timer = 0;
        events.activated.push(beam);
      }
      continue;
    }

    if (beam.phase === 'ACTIVE') {
      if (beam.patternType === 'SWEEP') {
        const sweepProgress = Math.max(
          0,
          Math.min(1, beam.timer / Math.max(0.1, beam.activeDuration))
        );
        beam.sweepCurrentOffset =
          beam.sweepStartOffset +
          (beam.sweepEndOffset - beam.sweepStartOffset) * sweepProgress;
      } else {
        beam.angle += beam.angularSpeed * phaseCfg.rotationSpeedMultiplier * simDt;
      }
      recomputeLaserBeamEndpoints(beam);

      // Evaluate 3D Player-Laser Collision
      const hitResult = checkLaserBeamHitsPlayer(beam, player);
      if (hitResult.hit) {
        beam.damageCooldown = 0.65;
        const label =
          beam.patternType === 'CROSS'
            ? 'CROSS-LASER MATRIX HIT!'
            : beam.patternType === 'SWEEP'
            ? 'LASER SWEEP IMPACT!'
            : beam.patternType === 'MULTI'
            ? 'TURRET CONVERGENCE HIT!'
            : 'ROTATING LASER HIT!';
        events.hits.push({
          beam,
          damage: beam.damage,
          hitX: hitResult.hitX,
          hitZ: hitResult.hitZ,
          label,
        });
      }

      if (beam.timer >= beam.activeDuration) {
        beam.phase = 'FADING';
        beam.timer = 0;
      }
      continue;
    }

    if (beam.phase === 'FADING') {
      if (beam.timer >= beam.fadeDuration) {
        sys.beams.splice(i, 1);
      }
    }
  }

  return events;
}

/**
 * Builds the live HUD telemetry snapshot for Personal Sector Level 01: ENERGY CORE — LASER SURVIVAL.
 */
export function buildLaserSurvivalHudTelemetry(
  sys: LaserSurvivalSystemState,
  playerX: number,
  playerZ: number,
  totalDuration: number
): LaserSurvivalHudTelemetry {
  const phaseCfg = getLaserSurvivalPhaseInfo(sys.elapsedSeconds, totalDuration);
  const ringZone = getEnergyCoreRingZone(playerX, playerZ);
  let activeCount = 0;
  let warningCount = 0;
  for (let i = 0; i < sys.beams.length; i++) {
    if (sys.beams[i].phase === 'ACTIVE') activeCount++;
    else if (sys.beams[i].phase === 'WARNING') warningCount++;
  }
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((sys.elapsedSeconds / Math.max(1, totalDuration)) * 100))
  );

  return {
    active: true,
    countdownRemaining: sys.countdownRemaining,
    phaseIndex: phaseCfg.phaseIndex,
    phaseName: phaseCfg.phaseName,
    dangerLevel: phaseCfg.dangerLevel,
    dangerColor: phaseCfg.dangerColor,
    activeLaserCount: activeCount,
    warningLaserCount: warningCount,
    survivalProgressPct: progressPct,
    currentZoneLabel: ringZone.zone,
  };
}
