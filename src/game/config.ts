import {
  BombType,
  CircularArena,
  PowerUpType,
  QualityPreset,
  QualitySettings,
  SectorId,
} from './types';

// Expanded 3D circular arena (+30% larger: 130u -> 169u radius / 338u diameter circular coliseum)
export const ARENA_RADIUS = 169;
export const DEFAULT_ARENA: CircularArena = {
  radius: ARENA_RADIUS,
  centerX: 0,
  centerZ: 0,
};

export const GAMEPLAY_PACE_SCALE = 0.8; // Tuned to 80% pace for smoother readability & control
export const MAX_PLAYER_HP = 100;
export const LOW_HEALTH_THRESHOLD = 30;
export const PLAYER_BASE_SPEED = 25.6; // World units per second (80% pace)
export const PLAYER_RADIUS = 1.35;
export const PLAYER_INVULN_DURATION = 1.05;
export const PLAYER_HIT_FLASH_DURATION = 0.12;
export const PLAYER_DAMAGE_ANIM_DURATION = 0.36;

// Device-adaptive rendering quality presets for smooth FPS on tablets, laptops and mobile browsers
export const QUALITY_CONFIGS: Record<QualityPreset, QualitySettings> = {
  [QualityPreset.LOW]: {
    preset: QualityPreset.LOW,
    label: 'LOW',
    maxPixelRatio: 1.0,
    bloomEnabled: false,
    bloomStrength: 0,
    shadowsEnabled: false,
    maxParticles: 80,
    particleEmitScale: 0.5,
    envLightCount: 0,
    rainDropCount: 160,
    steamPuffCount: 24,
    ambientMoteCount: 36,
    explosionLightEnabled: false,
  },
  [QualityPreset.MEDIUM]: {
    preset: QualityPreset.MEDIUM,
    label: 'MED',
    maxPixelRatio: 1.5,
    bloomEnabled: true,
    bloomStrength: 0.42,
    shadowsEnabled: false,
    maxParticles: 160,
    particleEmitScale: 0.75,
    envLightCount: 2,
    rainDropCount: 340,
    steamPuffCount: 48,
    ambientMoteCount: 72,
    explosionLightEnabled: true,
  },
  [QualityPreset.HIGH]: {
    preset: QualityPreset.HIGH,
    label: 'HIGH',
    maxPixelRatio: 2.0,
    bloomEnabled: true,
    bloomStrength: 0.52,
    shadowsEnabled: true,
    maxParticles: 280,
    particleEmitScale: 1.0,
    envLightCount: 4,
    rainDropCount: 540,
    steamPuffCount: 76,
    ambientMoteCount: 120,
    explosionLightEnabled: true,
  },
};

export function detectRecommendedQuality(device: {
  isSoftwareGl: boolean;
  isMobile: boolean;
  isTablet?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
}): QualityPreset {
  if (device.isSoftwareGl) return QualityPreset.LOW;
  const cores = device.hardwareConcurrency ?? 4;
  const mem = device.deviceMemory ?? 8;
  if (device.isMobile || device.isTablet) {
    return cores <= 4 || mem <= 4 ? QualityPreset.LOW : QualityPreset.MEDIUM;
  }
  if (cores <= 4 || mem <= 4) {
    return QualityPreset.MEDIUM;
  }
  return QualityPreset.HIGH;
}

// Dash, Jump & Stamina mechanics (80% pace — preserves dash distance & jump peak height)
export const MAX_PLAYER_STAMINA = 100;
export const DASH_STAMINA_COST = 35;
export const STAMINA_REGEN_RATE = 26.4; // Stamina per second (80% pace)
export const STAMINA_REGEN_DELAY = 0.275; // Post-dash regen onset
export const DASH_DURATION = 0.18; // Burst duration preserving ~12.4u dash distance
export const DASH_COOLDOWN = 0.59; // Balanced dash cadence (seconds)
export const DASH_SPEED = 68.8; // Burst velocity (80% pace, world units/sec)
export const JUMP_VELOCITY = 17.2; // Vertical impulse (80% pace)
export const JUMP_GRAVITY = 41.0; // Preserves ~3.6u peak height at 80% speed

// Dodge Combo scoring
export const COMBO_DECAY_DURATION = 6.8;
export const DODGE_BASE_SCORE = 40;
export const DODGE_ENGAGEMENT_MARGIN = 19; // Extra units outside blastRadius that qualify as a close dodge

export const SURVIVAL_SCORE_PER_SECOND = 18;
export const COIN_BASE_SCORE = 100;
export const LEVEL_CLEAR_BONUS_BASE = 500;
export const LEVEL_CLEAR_BONUS_PER_LEVEL = 250;

export const SPEED_BOOST_MULTIPLIER = 1.55;
export const SLOW_MOTION_BOMB_FACTOR = 0.36;
export const MAGNET_PULL_RADIUS = 32;
export const MAGNET_PULL_SPEED = 43.2;

export const TOXIC_ZONE_DURATION = 5.8;
export const TOXIC_ZONE_TICK_INTERVAL = 0.72;
export const TOXIC_ZONE_DAMAGE = 9;

// Proportionally expanded sector boundaries for the 169-unit circular arena (+30%)
export const CENTRAL_CORE_RADIUS = 38; // ~22.5% of 169
export const OUTER_RING_INNER_RADIUS = 128; // ~75.7% of 169

export interface ZoneInfo {
  id: SectorId;
  name: string;
  shortName: string;
  color: string;
  fogColor: number;
  fogDensity: number;
}

export interface CyberpunkSectorDef {
  id: SectorId;
  index: number;
  name: string;
  shortName: string;
  code: string;
  startDeg: number;
  endDeg: number;
  midDeg: number;
  color: string;
  secondaryColor: string;
  hex: number;
  secondaryHex: number;
  fogColor: number;
  fogDensity: number;
}

/**
 * Six 60-degree futuristic cyberpunk sectors ringing the Central Bomb Core:
 *  1. Spike District   (-150° .. -90°)  — Dark steel, hazard stripes, hydraulic spikes, steam
 *  2. Phantom Grid     (-90°  .. -30°)  — Purple holo tiles, floating platforms, magenta glitch
 *  3. Inferno District (-30°  ..  30°)  — Molten lava cracks, dark smelter steel, volcanic smoke
 *  4. Laser District   ( 30°  ..  90°)  — Security glass decks, blue laser scanners, holo warnings
 *  5. Volt District    ( 90°  .. 150°)  — Power station, blue Tesla coils, generators, cables
 *  6. Iron District    (150°  .. 210°)  — Mechanical crushers, heavy pistons, pipes, amber lights
 */
export const SIX_CYBERPUNK_SECTORS: readonly CyberpunkSectorDef[] = [
  {
    id: SectorId.SPIKE_DISTRICT,
    index: 1,
    name: 'SPIKE DISTRICT',
    shortName: 'S1 · SPIKE',
    code: 'SEC-01',
    startDeg: -150,
    endDeg: -90,
    midDeg: -120,
    color: '#FF9100',
    secondaryColor: '#FACC15',
    hex: 0xff9100,
    secondaryHex: 0xfacc15,
    fogColor: 0x120c0a,
    fogDensity: 0.00255,
  },
  {
    id: SectorId.PHANTOM_GRID,
    index: 2,
    name: 'PHANTOM GRID',
    shortName: 'S2 · PHANTOM',
    code: 'SEC-02',
    startDeg: -90,
    endDeg: -30,
    midDeg: -60,
    color: '#D946EF',
    secondaryColor: '#A855F7',
    hex: 0xd946ef,
    secondaryHex: 0xa855f7,
    fogColor: 0x100720,
    fogDensity: 0.00245,
  },
  {
    id: SectorId.INFERNO_DISTRICT,
    index: 3,
    name: 'INFERNO DISTRICT',
    shortName: 'S3 · INFERNO',
    code: 'SEC-03',
    startDeg: -30,
    endDeg: 30,
    midDeg: 0,
    color: '#FF4500',
    secondaryColor: '#FB923C',
    hex: 0xff4500,
    secondaryHex: 0xfb923c,
    fogColor: 0x1a0908,
    fogDensity: 0.00285,
  },
  {
    id: SectorId.LASER_DISTRICT,
    index: 4,
    name: 'LASER DISTRICT',
    shortName: 'S4 · LASER',
    code: 'SEC-04',
    startDeg: 30,
    endDeg: 90,
    midDeg: 60,
    color: '#38BDF8',
    secondaryColor: '#67E8F9',
    hex: 0x38bdf8,
    secondaryHex: 0x67e8f9,
    fogColor: 0x051124,
    fogDensity: 0.00215,
  },
  {
    id: SectorId.VOLT_DISTRICT,
    index: 5,
    name: 'VOLT DISTRICT',
    shortName: 'S5 · VOLT',
    code: 'SEC-05',
    startDeg: 90,
    endDeg: 150,
    midDeg: 120,
    color: '#00F5D4',
    secondaryColor: '#38BDF8',
    hex: 0x00f5d4,
    secondaryHex: 0x38bdf8,
    fogColor: 0x061622,
    fogDensity: 0.00235,
  },
  {
    id: SectorId.IRON_DISTRICT,
    index: 6,
    name: 'IRON DISTRICT',
    shortName: 'S6 · IRON',
    code: 'SEC-06',
    startDeg: 150,
    endDeg: 210,
    midDeg: 180,
    color: '#F59E0B',
    secondaryColor: '#F97316',
    hex: 0xf59e0b,
    secondaryHex: 0xf97316,
    fogColor: 0x130f0c,
    fogDensity: 0.00275,
  },
] as const;

/**
 * Classifies any (x, z) point inside the 169-unit circular arena into the Central Bomb Core,
 * Outer Arena Ring, or one of the six 60-degree Cyberpunk Sectors.
 */
export function getArenaZone(x: number, z: number): ZoneInfo {
  const dist = Math.hypot(x, z);
  if (dist < CENTRAL_CORE_RADIUS) {
    return {
      id: SectorId.CENTRAL_CORE,
      name: 'CENTRAL BOMB CORE',
      shortName: 'BOMB CORE',
      color: '#00E5FF',
      fogColor: 0x060b1f,
      fogDensity: 0.0022,
    };
  }
  if (dist >= OUTER_RING_INNER_RADIUS) {
    return {
      id: SectorId.OUTER_RING,
      name: 'OUTER ARENA RING',
      shortName: 'OUTER RING',
      color: '#FACC15',
      fogColor: 0x080a1c,
      fogDensity: 0.00235,
    };
  }
  let deg = (Math.atan2(z, x) * 180) / Math.PI; // -180..180
  if (deg < -150) deg += 360; // Map [-180, -150) into [180, 210) for Sector 6 Iron District
  for (let i = 0; i < SIX_CYBERPUNK_SECTORS.length; i++) {
    const s = SIX_CYBERPUNK_SECTORS[i];
    if (deg >= s.startDeg && deg < s.endDeg) {
      return {
        id: s.id,
        name: s.name,
        shortName: s.shortName,
        color: s.color,
        fogColor: s.fogColor,
        fogDensity: s.fogDensity,
      };
    }
  }
  const fallback = SIX_CYBERPUNK_SECTORS[5];
  return {
    id: fallback.id,
    name: fallback.name,
    shortName: fallback.shortName,
    color: fallback.color,
    fogColor: fallback.fogColor,
    fogDensity: fallback.fogDensity,
  };
}

export interface BombSpec {
  type: BombType;
  label: string;
  radius: number;
  baseFallSpeed: number; // World units per second falling along -Y (+16-18% faster pace)
  spawnHeight: number;
  blastRadius: number;
  damage: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  shakeTrauma: number;
  hitstop: number;
}

export const BOMB_SPECS: Record<BombType, BombSpec> = {
  [BombType.STANDARD]: {
    type: BombType.STANDARD,
    label: 'Standard Bomb',
    radius: 1.4,
    baseFallSpeed: 24.8,
    spawnHeight: 29,
    blastRadius: 7.8,
    damage: 18,
    primaryColor: '#FF5722',
    secondaryColor: '#FFB300',
    glowColor: '#FF6D00',
    shakeTrauma: 0.36,
    hitstop: 0.016,
  },
  [BombType.FAST]: {
    type: BombType.FAST,
    label: 'Fast Bomb',
    radius: 0.98,
    baseFallSpeed: 36.8,
    spawnHeight: 33,
    blastRadius: 5.9,
    damage: 14,
    primaryColor: '#FF1E6E',
    secondaryColor: '#FF80AB',
    glowColor: '#FF0055',
    shakeTrauma: 0.28,
    hitstop: 0.012,
  },
  [BombType.HEAVY]: {
    type: BombType.HEAVY,
    label: 'Heavy Bomb',
    radius: 2.05,
    baseFallSpeed: 18.4,
    spawnHeight: 28,
    blastRadius: 12.0,
    damage: 28,
    primaryColor: '#FF3D00',
    secondaryColor: '#FF9100',
    glowColor: '#FF2A00',
    shakeTrauma: 0.62,
    hitstop: 0.025,
  },
  [BombType.TOXIC]: {
    type: BombType.TOXIC,
    label: 'Toxic Bomb',
    radius: 1.6,
    baseFallSpeed: 21.6,
    spawnHeight: 29,
    blastRadius: 9.2,
    damage: 14,
    primaryColor: '#39FF14',
    secondaryColor: '#B9FF66',
    glowColor: '#22C55E',
    shakeTrauma: 0.38,
    hitstop: 0.018,
  },
  [BombType.MEGA]: {
    type: BombType.MEGA,
    label: 'Mega Bomb',
    radius: 2.55,
    baseFallSpeed: 16.4,
    spawnHeight: 33,
    blastRadius: 15.6,
    damage: 38,
    primaryColor: '#E11D48',
    secondaryColor: '#C026D3',
    glowColor: '#F43F5E',
    shakeTrauma: 0.82,
    hitstop: 0.032,
  },
};

export interface PowerUpSpec {
  type: PowerUpType;
  name: string;
  shortLabel: string;
  duration: number;
  color: string;
  secondaryColor: string;
  glow: string;
  spawnWeight: number;
}

export const POWERUP_SPECS: Record<PowerUpType, PowerUpSpec> = {
  [PowerUpType.SHIELD]: {
    type: PowerUpType.SHIELD,
    name: 'Energy Shield',
    shortLabel: 'SHIELD',
    duration: 16,
    color: '#00F5D4',
    secondaryColor: '#67E8F9',
    glow: 'rgba(0, 245, 212, 0.55)',
    spawnWeight: 18,
  },
  [PowerUpType.SPEED]: {
    type: PowerUpType.SPEED,
    name: 'Speed Boost',
    shortLabel: 'SPEED',
    duration: 7.5,
    color: '#38BDF8',
    secondaryColor: '#93C5FD',
    glow: 'rgba(56, 189, 248, 0.55)',
    spawnWeight: 18,
  },
  [PowerUpType.SLOW_MOTION]: {
    type: PowerUpType.SLOW_MOTION,
    name: 'Slow Motion',
    shortLabel: 'SLOW',
    duration: 6.5,
    color: '#A855F7',
    secondaryColor: '#D8B4FE',
    glow: 'rgba(168, 85, 247, 0.55)',
    spawnWeight: 15,
  },
  [PowerUpType.MAGNET]: {
    type: PowerUpType.MAGNET,
    name: 'Coin Magnet',
    shortLabel: 'MAGNET',
    duration: 9,
    color: '#FB7185',
    secondaryColor: '#FDA4AF',
    glow: 'rgba(251, 113, 133, 0.55)',
    spawnWeight: 17,
  },
  [PowerUpType.DOUBLE_SCORE]: {
    type: PowerUpType.DOUBLE_SCORE,
    name: 'Double Score',
    shortLabel: '2X',
    duration: 10,
    color: '#FACC15',
    secondaryColor: '#FEF08A',
    glow: 'rgba(250, 204, 21, 0.55)',
    spawnWeight: 17,
  },
  [PowerUpType.FREEZE]: {
    type: PowerUpType.FREEZE,
    name: 'Cryo Freeze',
    shortLabel: 'FREEZE',
    duration: 4.5,
    color: '#67E8F9',
    secondaryColor: '#ECFEFF',
    glow: 'rgba(103, 232, 249, 0.65)',
    spawnWeight: 13,
  },
};

export const POWERUP_ORDER: PowerUpType[] = [
  PowerUpType.SHIELD,
  PowerUpType.SPEED,
  PowerUpType.SLOW_MOTION,
  PowerUpType.MAGNET,
  PowerUpType.DOUBLE_SCORE,
  PowerUpType.FREEZE,
];
