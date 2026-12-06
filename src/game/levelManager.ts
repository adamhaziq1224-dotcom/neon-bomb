import {
  BombType,
  LavaRiseLevelId,
  LavaRiseLevelProgressItem,
  LevelDifficulty,
  PersonalSectorAchievement,
  PersonalSectorId,
  PersonalSectorProgressItem,
  PersonalSectorSaveState,
  WorldEnvironmentTheme,
} from './types';

/**
 * Survival duration per level:
 * Level 1 = 60s, Level 2 = 75s, Level 3 = 90s, Level 4 = 105s, Level 5 = 120s, +15s each level.
 */
export function getLevelDuration(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 60 + (safeLevel - 1) * 15;
}

/**
 * Progressive, bounded difficulty curve so every level gets faster, denser, and more varied
 * without crossing into unfair / unplayable territory.
 */
export function getLevelDifficulty(level: number, elapsedProgress = 0): LevelDifficulty {
  const safeLevel = Math.max(1, Math.floor(level));
  const clampedProgress = Math.max(0, Math.min(1, elapsedProgress));
  const lvlIndex = safeLevel - 1;

  // Difficulty ramps smoothly at 80% pace across the expanded 130u circular arena
  const inLevelRamp = clampedProgress * 0.28;

  // Spawn interval slowed to 80% cadence: starts ~0.55s on L1, bounded floor 0.21s at high levels
  const baseSpawnInterval = Math.max(0.24, 0.55 * Math.pow(0.86, lvlIndex));
  const spawnInterval = Math.max(0.21, baseSpawnInterval * (1 - inLevelRamp * 0.5));

  // Fall speed multiplier: 1.0 on L1, scales progressively and caps at 1.85
  const speedMultiplier = Math.min(1.85, 1 + lvlIndex * 0.11 + inLevelRamp * 0.42);

  // Arena-wide simultaneous bombs: starts at 14 on L1 to keep the larger 130u coliseum lively, caps at 30
  const maxSimultaneousBombs = Math.min(
    30,
    14 + Math.floor(lvlIndex * 2.5) + (clampedProgress > 0.5 ? 2 : 0)
  );

  // Explosion danger radius multiplier: starts at 1.0, caps at 1.30
  const explosionRadiusMultiplier = Math.min(1.3, 1 + lvlIndex * 0.045);

  // Chance to spawn a multi-bomb salvo across the circular arena: starts at 0.30 and caps at 0.68
  const burstChance = Math.min(0.68, 0.3 + lvlIndex * 0.075 + clampedProgress * 0.09);

  // Bomb variety unlocks smoothly across levels while keeping all 5 bomb types represented
  const bombWeights: Record<BombType, number> = {
    [BombType.STANDARD]: Math.max(18, 44 - lvlIndex * 4),
    [BombType.FAST]: Math.min(35, 27 + lvlIndex * 2),
    [BombType.HEAVY]: Math.min(25, 17 + lvlIndex * 2),
    [BombType.TOXIC]: safeLevel === 1 ? (clampedProgress > 0.16 ? 15 : 9) : Math.min(24, 16 + lvlIndex * 2),
    [BombType.MEGA]: safeLevel === 1 ? (clampedProgress > 0.36 ? 8 : 3) : Math.min(19, 8 + (safeLevel - 2) * 3),
  };

  return {
    level: safeLevel,
    durationSeconds: getLevelDuration(safeLevel),
    spawnInterval,
    speedMultiplier,
    maxSimultaneousBombs,
    explosionRadiusMultiplier,
    burstChance,
    bombWeights,
  };
}

const STATIC_BOMB_TYPES: readonly BombType[] = [
  BombType.STANDARD,
  BombType.FAST,
  BombType.HEAVY,
  BombType.TOXIC,
  BombType.MEGA,
];

export function pickWeightedBombType(
  weights: Record<BombType, number>,
  rng: () => number = Math.random
): BombType {
  let total = 0;
  for (let i = 0; i < STATIC_BOMB_TYPES.length; i++) {
    const w = weights[STATIC_BOMB_TYPES[i]];
    if (w > 0) total += w;
  }
  if (total <= 0) return BombType.STANDARD;

  let roll = rng() * total;
  for (let i = 0; i < STATIC_BOMB_TYPES.length; i++) {
    const type = STATIC_BOMB_TYPES[i];
    const w = weights[type];
    if (w <= 0) continue;
    roll -= w;
    if (roll <= 0) return type;
  }
  return BombType.STANDARD;
}

export interface LevelMissionBrief {
  level: number;
  codename: string;
  zoneFocus: string;
  threatLabel: 'MODERATE' | 'HIGH' | 'SEVERE' | 'EXTREME' | 'APEX';
  accentColor: string;
  description: string;
  durationSeconds: number;
  maxSimultaneousBombs: number;
  speedMultiplier: number;
}

const LEVEL_THEMES: ReadonlyArray<{
  codename: string;
  zoneFocus: string;
  threatLabel: LevelMissionBrief['threatLabel'];
  accentColor: string;
  description: string;
}> = [
  {
    codename: 'CORE AWAKENING',
    zoneFocus: 'Central Bomb Core',
    threatLabel: 'MODERATE',
    accentColor: '#00E5FF',
    description: 'Initial bombardment across the hexagonal energy core and inner districts.',
  },
  {
    codename: 'SPIKE OVERDRIVE',
    zoneFocus: 'Spike & Iron Districts',
    threatLabel: 'HIGH',
    accentColor: '#FF9100',
    description: 'Accelerated bomb salvos paired with hydraulic floor spikes and crusher sweeps.',
  },
  {
    codename: 'PHANTOM PROTOCOL',
    zoneFocus: 'Phantom Grid',
    threatLabel: 'HIGH',
    accentColor: '#D946EF',
    description: 'Unstable holographic tiles vanish beneath heavy and toxic ordnance drops.',
  },
  {
    codename: 'LASER LOCKDOWN',
    zoneFocus: 'Laser & Volt Districts',
    threatLabel: 'SEVERE',
    accentColor: '#38BDF8',
    description: 'Rotating security laser beams and high-voltage Tesla arcs sweep the mid-ring.',
  },
  {
    codename: 'INFERNO SURGE',
    zoneFocus: 'Inferno District',
    threatLabel: 'SEVERE',
    accentColor: '#FF4500',
    description: 'Molten floor fractures erupt alongside dense multi-bomb cluster barrages.',
  },
  {
    codename: 'VOLT TEMPEST',
    zoneFocus: 'Volt District & Outer Ring',
    threatLabel: 'EXTREME',
    accentColor: '#00F5D4',
    description: 'High-frequency fast bombs and outer ring plasma barriers compress safe routes.',
  },
  {
    codename: 'CRIMSON ECLIPSE',
    zoneFocus: 'Full Arena Coliseum',
    threatLabel: 'EXTREME',
    accentColor: '#FF2E63',
    description: 'Heavy Mega-Bomb warheads and synchronized sector hazards test peak reflexes.',
  },
  {
    codename: 'INFINITY CITADEL',
    zoneFocus: 'All 8 Cyberpunk Zones',
    threatLabel: 'APEX',
    accentColor: '#FACC15',
    description: 'Maximum coliseum alert: relentless bombardment across the entire 338u arena.',
  },
];

export const TOTAL_SELECTABLE_LEVELS = 8;

export function getLevelMissionBrief(level: number): LevelMissionBrief {
  const safeLevel = Math.max(1, Math.floor(level));
  const diff = getLevelDifficulty(safeLevel, 0);
  const theme = LEVEL_THEMES[(safeLevel - 1) % LEVEL_THEMES.length];
  return {
    level: safeLevel,
    codename: theme.codename,
    zoneFocus: theme.zoneFocus,
    threatLabel: theme.threatLabel,
    accentColor: theme.accentColor,
    description: theme.description,
    durationSeconds: diff.durationSeconds,
    maxSimultaneousBombs: diff.maxSimultaneousBombs,
    speedMultiplier: Number(diff.speedMultiplier.toFixed(2)),
  };
}

export function getSelectableLevelCatalog(count = TOTAL_SELECTABLE_LEVELS): LevelMissionBrief[] {
  const total = Math.max(1, Math.floor(count));
  const list: LevelMissionBrief[] = [];
  for (let lvl = 1; lvl <= total; lvl++) {
    list.push(getLevelMissionBrief(lvl));
  }
  return list;
}

export function isLevelUnlocked(level: number, unlockedLevel: number): boolean {
  const safeLevel = Math.max(1, Math.floor(level));
  const safeUnlocked = Math.max(1, Math.floor(unlockedLevel));
  return safeLevel <= safeUnlocked;
}

// ============================================================================
// PERSONAL SECTOR MODE — DEDICATED SINGLE-SECTOR WORLDS (LEVELS 01 – 04)
// ============================================================================

export interface PersonalSectorConfig {
  levelNumber: number;
  sectorId: PersonalSectorId;
  worldTheme: WorldEnvironmentTheme;
  sectorName: string;
  subtitle: string;
  difficulty: 'MODERATE' | 'HIGH' | 'SEVERE' | 'EXTREME';
  durationSeconds: number;
  accentColor: string;
  secondaryColor: string;
  paletteLabels: string[];
  previewImageUrl: string;
  challengeDescription: string;
  environmentFeatures: string[];
  gameplayMechanics: string[];
  excludedEnvironments: string[];
}

export const TOTAL_PERSONAL_SECTORS = 4;

export const PERSONAL_SECTOR_CATALOG: ReadonlyArray<PersonalSectorConfig> = [
  {
    levelNumber: 1,
    sectorId: PersonalSectorId.ENERGY_CORE,
    worldTheme: 'ENERGY_CORE',
    sectorName: 'ENERGY CORE — LASER SURVIVAL',
    subtitle: '3D Multi-Ring Containment Platform & Laser Tracer Arena',
    difficulty: 'MODERATE',
    durationSeconds: 60,
    accentColor: '#00E5FF',
    secondaryColor: '#FF2E63',
    paletteLabels: ['Cyan', 'Electric Blue', 'Crimson Danger', 'Dark Metallic'],
    previewImageUrl: '/assets/aistudio/image_df76e9f6.png',
    challengeDescription:
      'Survive on a brand-new 3D circular containment platform suspended in a deep cyber-void. Dodge and jump over Rotating Lasers, 4-Way Cross Lasers, Linear Laser Sweeps, and 8-Turret Convergence beams across the Outer, Middle, and Inner Rings.',
    environmentFeatures: [
      'Suspended 3D Outer, Middle & Inner Containment Rings over a cyber-void abyss',
      '8 Perimeter Laser Emitter Turret Towers & 4 Cross-Laser Sub-Turret Nodes',
      'Central floating Holographic Energy Core Reactor & gyroscope rings',
      'Glowing cyan energy channels & crimson inner danger boundary ring',
    ],
    gameplayMechanics: [
      'Type A & B: Rotating Radial Lasers & 4-Way Intersecting Cross Lasers',
      'Type C & D: Linear Arena Laser Sweeps & Multi-Turret Convergence Waves',
      '1.5s Visual + Audio Laser Trajectory Warning before high-voltage activation',
      '6-Phase progressive laser survival difficulty with jump & dash evasion',
    ],
    excludedEnvironments: ['Classic Coliseum map', 'Neon City streets', 'Industrial Zone machinery'],
  },
  {
    levelNumber: 2,
    sectorId: PersonalSectorId.NEON_CITY,
    worldTheme: 'NEON_CITY',
    sectorName: 'NEON CITY',
    subtitle: 'Cyberpunk Rooftop Grids & Holographic Skyways',
    difficulty: 'HIGH',
    durationSeconds: 75,
    accentColor: '#D946EF',
    secondaryColor: '#00E5FF',
    paletteLabels: ['Cyan', 'Magenta', 'Electric Blue', 'Purple'],
    previewImageUrl: '/assets/aistudio/image_6fff3e48.png',
    challengeDescription:
      'Traverse high-altitude cyberpunk city streets and rooftop grids. Dodge gliding holographic traffic barriers, vanishing phantom tiles, and rapid neon bomb salvos.',
    environmentFeatures: [
      'Cyberpunk city streets & elevated rooftop grid pathways',
      'Futuristic skyscrapers with glowing neon signage',
      'Vertical magenta & cyan sky laser projections',
      'Holographic skyway arches & urban neon monoliths',
    ],
    gameplayMechanics: [
      'Gliding Neon Moving Blocks across urban lanes',
      'Disappearing Holographic Glitch Tiles (Phantom Grid)',
      'High-speed Fast Bomb & street scanner barrages',
      'Timed urban platforming & dash evasion routes',
    ],
    excludedEnvironments: ['Energy Core reactor', 'Industrial Zone machinery'],
  },
  {
    levelNumber: 3,
    sectorId: PersonalSectorId.INDUSTRIAL_ZONE,
    worldTheme: 'INDUSTRIAL_ZONE',
    sectorName: 'INDUSTRIAL ZONE',
    subtitle: 'Automated Smelter Foundry & Conveyor Gantries',
    difficulty: 'SEVERE',
    durationSeconds: 90,
    accentColor: '#FF9100',
    secondaryColor: '#FF4500',
    paletteLabels: ['Amber', 'Orange', 'Dark Metallic', 'Industrial Grey'],
    previewImageUrl: '/assets/aistudio/image_24cca231.png',
    challengeDescription:
      'Survive a heavy automated factory world filled with conveyor drift walkways, rotating mechanical crusher arms, hydraulic floor spikes, and suspended molten smelter cauldrons.',
    environmentFeatures: [
      'Heavy factory-inspired metallic architecture & pipes',
      'Suspended molten smelter cauldrons on steel chains',
      'Motorized conveyor deck lanes with yellow hazard stripes',
      'Industrial ventilation stacks & amber warning beacons',
    ],
    gameplayMechanics: [
      'Rotating Mechanical Crusher Sweeper blades',
      'Retractable Hydraulic Industrial Floor Spikes',
      'Active Conveyor Belt drift forces & smelter rifts',
      'Heavy Bomb & Mega Warhead industrial ordnance drops',
    ],
    excludedEnvironments: ['Neon City streets', 'Energy Core structures'],
  },
  {
    levelNumber: 4,
    sectorId: PersonalSectorId.LAVA_RISE,
    worldTheme: 'LAVA_RISE',
    sectorName: 'LAVA RISE — THE VERTICAL SURVIVAL',
    subtitle: '6 Randomized Volcanic Parkour Levels & Circuit-Magma Tower',
    difficulty: 'EXTREME',
    durationSeconds: 120,
    accentColor: '#FF5722',
    secondaryColor: '#FACC15',
    paletteLabels: ['Circuit Magma', 'Molten Gold', 'Tech Steel', 'Cyan Trim'],
    previewImageUrl: '/assets/aistudio/image_08b422cb.png',
    challengeDescription:
      'Conquer 6 unique randomized vertical parkour towers (ESCAPE → INFERNO) while glowing circuit-magma rises relentlessly below. Every run generates a fresh validated route with climbable ladders and an experience-scaled Double Jump.',
    environmentFeatures: [
      '6 Unique Randomized Levels: Escape, Fracture, Overload, Shift, Collapse & Inferno',
      'Glowing Orange-Gold Circuit-Board Molten Lava Floor & Monolithic Basalt Spires',
      'Fresh Procedural Validated Platform Layout on Every Start & Restart',
      'Glowing Vertical Truss Ladders, Moving Tracks, Narrow Beams & Fracturing Tiles',
    ],
    gameplayMechanics: [
      '120-Second Continuous Rising-Lava Vertical Survival per Level (02:00 → 00:00)',
      'Exclusive Climbable Vertical Ladders (Lava Rise Only)',
      'Experience-Scaled Double Jump (LV.1 → LV.5 XP Progression, Lava Rise Only)',
      'Pure Parkour Skill: Zero Speed Boosts — Route Planning & Timing Decide Survival',
    ],
    excludedEnvironments: ['Classic Coliseum map', 'Energy Core Laser Arena', 'Neon City streets'],
  },
];

export function getPersonalSectorConfig(
  levelOrId: number | PersonalSectorId
): PersonalSectorConfig {
  if (typeof levelOrId === 'number') {
    const clamped = Math.max(1, Math.min(TOTAL_PERSONAL_SECTORS, Math.floor(levelOrId)));
    return PERSONAL_SECTOR_CATALOG[clamped - 1];
  }
  const found = PERSONAL_SECTOR_CATALOG.find((item) => item.sectorId === levelOrId);
  return found ?? PERSONAL_SECTOR_CATALOG[0];
}

export function getPersonalSectorDifficulty(
  sectorLevel: number,
  elapsedProgress = 0
): LevelDifficulty {
  const cfg = getPersonalSectorConfig(sectorLevel);
  const clampedProgress = Math.max(0, Math.min(1, elapsedProgress));
  const idx = cfg.levelNumber - 1;
  const inLevelRamp = clampedProgress * 0.3;

  const baseSpawnInterval = Math.max(0.24, (0.52 - idx * 0.06) * (1 - inLevelRamp * 0.45));
  const speedMultiplier = Math.min(1.75, 1.04 + idx * 0.14 + inLevelRamp * 0.36);
  const maxSimultaneousBombs = Math.min(
    28,
    14 + idx * 4 + (clampedProgress >= 0.5 ? 2 : 0) + (clampedProgress >= 0.8 ? 2 : 0)
  );
  const explosionRadiusMultiplier = Math.min(1.28, 1.0 + idx * 0.06);
  const burstChance = Math.min(0.65, 0.32 + idx * 0.09 + clampedProgress * 0.1);

  let bombWeights: Record<BombType, number>;
  if (cfg.sectorId === PersonalSectorId.ENERGY_CORE) {
    // Energy Core emphasizes precision plasma standard bombs, electric fast bombs, and periodic core mega pulses
    bombWeights = {
      [BombType.STANDARD]: 44,
      [BombType.FAST]: 28,
      [BombType.HEAVY]: 12,
      [BombType.TOXIC]: 6,
      [BombType.MEGA]: clampedProgress >= 0.45 ? 14 : 6,
    };
  } else if (cfg.sectorId === PersonalSectorId.NEON_CITY) {
    // Neon City emphasizes high-velocity fast neon bombs, holographic toxic clouds, and agile urban dodging
    bombWeights = {
      [BombType.STANDARD]: 30,
      [BombType.FAST]: 38,
      [BombType.HEAVY]: 14,
      [BombType.TOXIC]: 20,
      [BombType.MEGA]: clampedProgress >= 0.45 ? 12 : 6,
    };
  } else {
    // Industrial Zone emphasizes heavy foundry ordnance, mega warheads, and slag eruptions
    bombWeights = {
      [BombType.STANDARD]: 24,
      [BombType.FAST]: 20,
      [BombType.HEAVY]: 34,
      [BombType.TOXIC]: 14,
      [BombType.MEGA]: clampedProgress >= 0.35 ? 18 : 10,
    };
  }

  return {
    level: cfg.levelNumber,
    durationSeconds: cfg.durationSeconds,
    spawnInterval: baseSpawnInterval,
    speedMultiplier,
    maxSimultaneousBombs,
    explosionRadiusMultiplier,
    burstChance,
    bombWeights,
  };
}

export interface PersonalSectorStageStatus {
  stageIndex: 1 | 2 | 3 | 4;
  stageLabel: string;
  checkpointReached: boolean;
}

export function getPersonalSectorStage(elapsedProgress: number): PersonalSectorStageStatus {
  const p = Math.max(0, Math.min(1, elapsedProgress));
  if (p < 0.2) {
    return {
      stageIndex: 1,
      stageLabel: 'STAGE 1/4 · STARTING AREA',
      checkpointReached: false,
    };
  }
  if (p < 0.5) {
    return {
      stageIndex: 2,
      stageLabel: 'STAGE 2/4 · EXPLORATION SECTION',
      checkpointReached: false,
    };
  }
  if (p < 0.8) {
    return {
      stageIndex: 3,
      stageLabel: 'STAGE 3/4 · MAIN CHALLENGE',
      checkpointReached: true,
    };
  }
  return {
    stageIndex: 4,
    stageLabel: 'STAGE 4/4 · FINAL CHALLENGE',
    checkpointReached: true,
  };
}

/**
 * Computes conveyor platform drift velocity for Level 03 (Industrial Zone).
 * Returns { vx: 0, vz: 0 } for all other sectors or modes.
 */
export function computePersonalSectorConveyorForce(
  sectorId: PersonalSectorId | null,
  x: number,
  z: number
): { vx: number; vz: number; onConveyor: boolean } {
  if (sectorId !== PersonalSectorId.INDUSTRIAL_ZONE) {
    return { vx: 0, vz: 0, onConveyor: false };
  }
  const dist = Math.hypot(x, z);
  // Central longitudinal conveyor deck (-16 <= x <= 16, -98 <= z <= 98) and mid-ring rotary conveyor track (44 <= r <= 72)
  if (Math.abs(x) <= 16 && Math.abs(z) <= 98) {
    const dirZ = x >= 0 ? 1 : -1;
    return { vx: 0, vz: dirZ * 6.5, onConveyor: true };
  }
  if (dist >= 44 && dist <= 72) {
    // Tangential clockwise factory conveyor belt in mid-ring
    const inv = 1 / Math.max(1, dist);
    const tx = -z * inv;
    const tz = x * inv;
    return { vx: tx * 5.8, vz: tz * 5.8, onConveyor: true };
  }
  return { vx: 0, vz: 0, onConveyor: false };
}

export function isPersonalSectorUnlocked(
  sectorLevel: number,
  unlockedSectorLevel: number
): boolean {
  const safeLevel = Math.max(1, Math.min(TOTAL_PERSONAL_SECTORS, Math.floor(sectorLevel)));
  const safeUnlocked = Math.max(1, Math.min(TOTAL_PERSONAL_SECTORS, Math.floor(unlockedSectorLevel)));
  return safeLevel <= safeUnlocked;
}

export function createDefaultPersonalSectorSaveState(): PersonalSectorSaveState {
  const sectors: Record<PersonalSectorId, PersonalSectorProgressItem> = {
    [PersonalSectorId.ENERGY_CORE]: {
      sectorId: PersonalSectorId.ENERGY_CORE,
      levelNumber: 1,
      completed: false,
      bestScore: 0,
      bestTimeSeconds: null,
      deaths: 0,
      attempts: 0,
      checkpointReached: false,
    },
    [PersonalSectorId.NEON_CITY]: {
      sectorId: PersonalSectorId.NEON_CITY,
      levelNumber: 2,
      completed: false,
      bestScore: 0,
      bestTimeSeconds: null,
      deaths: 0,
      attempts: 0,
      checkpointReached: false,
    },
    [PersonalSectorId.INDUSTRIAL_ZONE]: {
      sectorId: PersonalSectorId.INDUSTRIAL_ZONE,
      levelNumber: 3,
      completed: false,
      bestScore: 0,
      bestTimeSeconds: null,
      deaths: 0,
      attempts: 0,
      checkpointReached: false,
    },
    [PersonalSectorId.LAVA_RISE]: {
      sectorId: PersonalSectorId.LAVA_RISE,
      levelNumber: 4,
      completed: false,
      bestScore: 0,
      bestTimeSeconds: null,
      deaths: 0,
      attempts: 0,
      checkpointReached: false,
    },
  };

  const lavaRiseLevels: Record<LavaRiseLevelId, LavaRiseLevelProgressItem> = {
    1: { levelId: 1, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
    2: { levelId: 2, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
    3: { levelId: 3, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
    4: { levelId: 4, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
    5: { levelId: 5, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
    6: { levelId: 6, completed: false, bestScore: 0, highestHeight: 0, attempts: 0 },
  };

  return {
    unlockedSectorLevel: 1,
    lastSelectedSectorLevel: 1,
    selectedLavaRiseLevel: 1,
    lavaRiseXp: 0,
    lavaRiseLevels,
    sectors,
    achievements: evaluatePersonalSectorAchievements(sectors),
  };
}

export function evaluatePersonalSectorAchievements(
  sectors: Record<PersonalSectorId, PersonalSectorProgressItem>
): PersonalSectorAchievement[] {
  const core = sectors[PersonalSectorId.ENERGY_CORE];
  const city = sectors[PersonalSectorId.NEON_CITY];
  const ind = sectors[PersonalSectorId.INDUSTRIAL_ZONE];
  const lava = sectors[PersonalSectorId.LAVA_RISE];
  const allCompleted = Boolean(
    core?.completed && city?.completed && ind?.completed && lava?.completed
  );
  const anyHighScorer =
    (core?.bestScore ?? 0) >= 2500 ||
    (city?.bestScore ?? 0) >= 2500 ||
    (ind?.bestScore ?? 0) >= 2500 ||
    (lava?.bestScore ?? 0) >= 2500;

  return [
    {
      id: 'CORE_INITIATE',
      title: 'CORE REACTOR SYNC',
      description: 'Complete Level 01: Energy Core Personal Sector.',
      unlocked: Boolean(core?.completed),
      accentColor: '#00E5FF',
    },
    {
      id: 'NEON_RUNNER',
      title: 'SKYLINE PHANTOM',
      description: 'Complete Level 02: Neon City Personal Sector.',
      unlocked: Boolean(city?.completed),
      accentColor: '#D946EF',
    },
    {
      id: 'FOUNDRY_SURVIVOR',
      title: 'IRON FORGE VANGUARD',
      description: 'Complete Level 03: Industrial Zone Personal Sector.',
      unlocked: Boolean(ind?.completed),
      accentColor: '#FF9100',
    },
    {
      id: 'LAVA_ASCENDANT',
      title: 'MAGMA TOWER ASCENDANT',
      description: 'Survive 120 seconds in Level 04: Lava Rise Personal Sector.',
      unlocked: Boolean(lava?.completed),
      accentColor: '#FF5722',
    },
    {
      id: 'OVERDRIVE_SCORER',
      title: 'SECTOR OVERDRIVE',
      description: 'Score 2,500+ points in any single Personal Sector.',
      unlocked: anyHighScorer,
      accentColor: '#38BDF8',
    },
    {
      id: 'SECTOR_MASTER',
      title: 'PERSONAL SECTOR ARCHITECT',
      description: 'Conquer all 4 isolated Personal Sector worlds.',
      unlocked: allCompleted,
      accentColor: '#FACC15',
    },
  ];
}


