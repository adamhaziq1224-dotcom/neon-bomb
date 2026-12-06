import type {
  FloorDetailQuality,
  GraphicsUserSettings,
  PerformanceHudTelemetry,
} from './performanceManager';

export enum GameState {
  READY = 'READY',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  LEVEL_COMPLETE = 'LEVEL_COMPLETE',
  GAME_OVER = 'GAME_OVER',
}

export enum BombType {
  STANDARD = 'STANDARD',
  FAST = 'FAST',
  HEAVY = 'HEAVY',
  TOXIC = 'TOXIC',
  MEGA = 'MEGA',
}

export enum PowerUpType {
  SHIELD = 'SHIELD',
  SPEED = 'SPEED',
  SLOW_MOTION = 'SLOW_MOTION',
  MAGNET = 'MAGNET',
  DOUBLE_SCORE = 'DOUBLE_SCORE',
  FREEZE = 'FREEZE',
}

export enum QualityPreset {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export enum SectorId {
  CENTRAL_CORE = 'CENTRAL_CORE',
  SPIKE_DISTRICT = 'SPIKE_DISTRICT',
  PHANTOM_GRID = 'PHANTOM_GRID',
  INFERNO_DISTRICT = 'INFERNO_DISTRICT',
  LASER_DISTRICT = 'LASER_DISTRICT',
  VOLT_DISTRICT = 'VOLT_DISTRICT',
  IRON_DISTRICT = 'IRON_DISTRICT',
  OUTER_RING = 'OUTER_RING',
}

export enum HazardPhase {
  IDLE = 'IDLE',
  WARNING = 'WARNING',
  ACTIVATION = 'ACTIVATION',
  ACTIVE = 'ACTIVE',
  RECOVERY = 'RECOVERY',
}

export enum HazardKind {
  CORE_SHOCKWAVE = 'CORE_SHOCKWAVE',
  NEON_MOVING_BLOCK = 'NEON_MOVING_BLOCK',
  NEON_VANISH_TILE = 'NEON_VANISH_TILE',
  INDUSTRIAL_SPIKES = 'INDUSTRIAL_SPIKES',
  INDUSTRIAL_SWEEPER = 'INDUSTRIAL_SWEEPER',
  CRYSTAL_CRACK_TILE = 'CRYSTAL_CRACK_TILE',
  LASER_SCAN_BEAM = 'LASER_SCAN_BEAM',
  VOLT_ARC_COIL = 'VOLT_ARC_COIL',
  OUTER_LAVA_SECTION = 'OUTER_LAVA_SECTION',
  OUTER_ENERGY_BARRIER = 'OUTER_ENERGY_BARRIER',
}

export enum MusicMood {
  MENU = 'MENU',
  NORMAL = 'NORMAL',
  BOMB_WARNING = 'BOMB_WARNING',
  INTENSE_EXPLOSIONS = 'INTENSE_EXPLOSIONS',
  FINAL_CHALLENGE = 'FINAL_CHALLENGE',
  VICTORY = 'VICTORY',
  DEFEAT = 'DEFEAT',
}

export enum MusicTrack {
  AURA = 'AURA',
  RAVE = 'RAVE',
  INFINITY = 'INFINITY',
}

export type MusicStatus = 'PLAYING' | 'PAUSED' | 'OFF' | 'STANDBY';

export enum GameMode {
  ARENA_SURVIVAL = 'ARENA_SURVIVAL',
  PERSONAL_SECTOR = 'PERSONAL_SECTOR',
}

export enum PersonalSectorId {
  ENERGY_CORE = 'ENERGY_CORE',
  NEON_CITY = 'NEON_CITY',
  INDUSTRIAL_ZONE = 'INDUSTRIAL_ZONE',
  LAVA_RISE = 'LAVA_RISE',
}

export type WorldEnvironmentTheme =
  | 'COLISEUM_ALL'
  | 'ENERGY_CORE'
  | 'NEON_CITY'
  | 'INDUSTRIAL_ZONE'
  | 'LAVA_RISE';

export interface PersonalSectorProgressItem {
  sectorId: PersonalSectorId;
  levelNumber: number;
  completed: boolean;
  bestScore: number;
  bestTimeSeconds: number | null;
  deaths: number;
  attempts: number;
  checkpointReached: boolean;
}

export interface PersonalSectorAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  accentColor: string;
}

export type LavaRiseLevelId = 1 | 2 | 3 | 4 | 5 | 6;

export interface LavaRiseLevelProgressItem {
  levelId: LavaRiseLevelId;
  completed: boolean;
  bestScore: number;
  highestHeight: number;
  attempts: number;
}

export interface PersonalSectorSaveState {
  unlockedSectorLevel: number;
  lastSelectedSectorLevel: number;
  selectedLavaRiseLevel: LavaRiseLevelId;
  lavaRiseXp: number;
  lavaRiseLevels: Record<LavaRiseLevelId, LavaRiseLevelProgressItem>;
  sectors: Record<PersonalSectorId, PersonalSectorProgressItem>;
  achievements: PersonalSectorAchievement[];
}

export interface SectorHazardEntity {
  id: number;
  kind: HazardKind;
  sector: SectorId;
  phase: HazardPhase;
  phaseTimer: number;
  idleDuration: number;
  warningDuration: number;
  activationDuration: number;
  activeDuration: number;
  recoveryDuration: number;
  phaseProgress: number; // 0..1 within current phase
  // Spatial anchor / shape parameters (reused cleanly across hazard kinds)
  x: number;
  z: number;
  baseX: number;
  baseZ: number;
  width: number;
  depth: number;
  radius: number;
  innerRadius: number;
  outerRadius: number;
  angle: number;
  arcSpan: number;
  angularSpeed: number;
  moveDirX: number;
  moveDirZ: number;
  moveRange: number;
  movePhase: number;
  damage: number;
  damageCooldown: number;
  color: string;
  secondaryColor: string;
}

export interface QualitySettings {
  preset: QualityPreset;
  label: string;
  maxPixelRatio: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  shadowsEnabled: boolean;
  maxParticles: number;
  particleEmitScale: number;
  envLightCount: number;
  rainDropCount: number;
  steamPuffCount: number;
  ambientMoteCount: number;
  explosionLightEnabled: boolean;
  // Extended adaptive graphics parameters (populated by EffectiveGraphicsConfig)
  shadowMapSize?: number;
  drawDistance?: number;
  reflectionsEnabled?: boolean;
  skylineVisible?: boolean;
  envAnimRate?: number;
  lavaBubblesEnabled?: boolean;
  lavaEmberScale?: number;
  lavaSmokeScale?: number;
  lavaVerticalCullRange?: number;
  particleCullDistance?: number;
  renderScale?: number;
  maxRenderPixels?: number;
  floorDetailQuality?: FloorDetailQuality;
  floorTextureSize?: 512 | 1024 | 2048;
  floorRoughnessSize?: 256 | 512 | 1024;
  floorBumpSize?: 0 | 512 | 1024;
  floorAnisotropy?: number;
  floorBumpEnabled?: boolean;
  floorBumpScale?: number;
  floorMicroDetailLevel?: 0 | 1 | 2 | 3;
}

export interface CircularArena {
  radius: number;
  centerX: number;
  centerZ: number;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  radius: number;
  baseSpeed: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  isGrounded: boolean;
  invulnerableTimer: number;
  hitFlashTimer: number;
  damageAnimTimer: number;
  facingX: number;
  facingZ: number;
  moveCycle: number;
  idleTime: number;
  blinkTimer: number;
  isBlinking: boolean;
  scaleX: number;
  scaleY: number;
  thrusterPower: number;
  shieldActive: boolean;
  groundY?: number;
  isClimbingLadder?: boolean;
  doubleJumpReady?: boolean;
}

export interface BombEntity {
  id: number;
  type: BombType;
  x: number;
  y: number;
  z: number;
  spawnHeight: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  blastRadius: number;
  damage: number;
  rotation: number;
  spinSpeed: number;
  pulsePhase: number;
  spawnTime: number;
  tickTimer: number;
  detonated: boolean;
}

export interface ExplosionEntity {
  id: number;
  bombType: BombType;
  x: number;
  z: number;
  maxRadius: number;
  currentRadius: number;
  damage: number;
  age: number;
  duration: number;
  activeDamageDuration: number;
  hasDamagedPlayer: boolean;
  dodgeEvaluated?: boolean;
  primaryColor: string;
  secondaryColor: string;
}

export interface ToxicZoneEntity {
  id: number;
  x: number;
  z: number;
  radius: number;
  age: number;
  duration: number;
  tickInterval: number;
  tickCooldown: number;
  damagePerTick: number;
}

export interface CoinEntity {
  id: number;
  x: number;
  y?: number;
  z: number;
  radius: number;
  value: number;
  age: number;
  maxAge: number;
  spinPhase: number;
  magnetized: boolean;
}

export interface PowerUpPickup {
  id: number;
  type: PowerUpType;
  x: number;
  y?: number;
  z: number;
  radius: number;
  age: number;
  maxAge: number;
  bobPhase: number;
}

export interface ActivePowerUp {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface LevelDifficulty {
  level: number;
  durationSeconds: number;
  spawnInterval: number;
  speedMultiplier: number;
  maxSimultaneousBombs: number;
  explosionRadiusMultiplier: number;
  burstChance: number;
  bombWeights: Record<BombType, number>;
}

export interface ActivePowerUpHudItem {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export type LaserPatternType = 'ROTATING' | 'CROSS' | 'SWEEP' | 'MULTI';

export type LaserBeamPhase = 'WARNING' | 'ACTIVE' | 'FADING';

export type LaserDangerLevel = 'LOW' | 'MODERATE' | 'ELEVATED' | 'HIGH' | 'SEVERE' | 'APEX';

export type EnergyCoreRingZone =
  | 'OUTER RING'
  | 'MIDDLE RING'
  | 'INNER RING'
  | 'CORE PERIMETER';

export interface LaserBeamEntity {
  id: number;
  patternType: LaserPatternType;
  phase: LaserBeamPhase;
  // World-space endpoints of the laser beam in XZ
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  // Pivot / rotation parameters (used by ROTATING, CROSS, and MULTI)
  pivotX: number;
  pivotZ: number;
  angle: number;
  angularSpeed: number;
  length: number;
  radialStart: number;
  // Linear sweep parameters (used by SWEEP)
  sweepAngle: number;
  sweepStartOffset: number;
  sweepEndOffset: number;
  sweepCurrentOffset: number;
  // Vertical & collision parameters
  beamHeight: number;
  clearHeight: number;
  beamRadius: number;
  // Phase timing
  timer: number;
  warningDuration: number;
  activeDuration: number;
  fadeDuration: number;
  // Combat & visual styling
  damage: number;
  damageCooldown: number;
  color: string;
  secondaryColor: string;
  turretIndex: number; // 0..7 for perimeter turrets, 8..11 for middle-ring cross turrets, -1 for central reactor
}

export interface LaserSurvivalHudTelemetry {
  active: boolean;
  countdownRemaining: number;
  phaseIndex: 1 | 2 | 3 | 4 | 5 | 6;
  phaseName: string;
  dangerLevel: LaserDangerLevel;
  dangerColor: string;
  activeLaserCount: number;
  warningLaserCount: number;
  survivalProgressPct: number;
  currentZoneLabel: EnergyCoreRingZone;
}

export type LavaDangerLevel = 'SAFE' | 'WARM' | 'HOT' | 'CRITICAL';

export interface LavaRiseHudTelemetry {
  active: boolean;
  lavaLevelId: LavaRiseLevelId;
  lavaLevelName: string;
  lavaLevelSubtitle: string;
  layoutSeed: number;
  countdownRemaining: number;
  climbBannerActive: boolean;
  elapsedActiveTime: number;
  lavaHeight: number;
  startHeight: number;
  currentHeight: number;
  highestHeightReached: number;
  finalTowerHeight: number;
  heightProgressPct: number;
  survivalProgressPct: number;
  distanceToLava: number;
  dangerLevel: LavaDangerLevel;
  dangerColor: string;
  currentZoneIndex: 1 | 2 | 3 | 4 | 5;
  currentZoneName: string;
  isClimbingLadder: boolean;
  nearLadder: boolean;
  doubleJumpAvailable: boolean;
  doubleJumpBoostRemaining: number;
  airJumpsRemaining: number;
  maxAirJumps: number;
  xp: number;
  doubleJumpLevel: number;
  doubleJumpMaxLevel: number;
  doubleJumpTitle: string;
  doubleJumpXpProgressPct: number;
  doubleJumpPowerPct: number;
  statusLabel: 'COUNTDOWN' | 'CLIMBING' | 'SURVIVING' | 'DANGER' | 'VICTORY' | 'ELIMINATED';
}

export interface RadarLaserLine {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  phase: LaserBeamPhase;
  color: string;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'bomb' | 'explosion' | 'toxic' | 'coin' | 'powerup' | 'hazard' | 'platform' | 'ladder';
  color: string;
  size?: number;
}

export interface RadarSnapshot {
  arenaRadius: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  zoneName: string;
  zoneColor: string;
  gameMode: GameMode;
  personalSectorId: PersonalSectorId | null;
  blips: RadarBlip[];
  laserBeams?: RadarLaserLine[];
}

export interface LevelSummary {
  levelCleared: number;
  levelScore: number;
  totalScore: number;
  levelCoins: number;
  totalCoins: number;
  remainingHp: number;
  survivalBonus: number;
  gameMode?: GameMode;
  personalSectorId?: PersonalSectorId | null;
  sectorTitle?: string;
  completionTimeSeconds?: number;
  bestSectorScore?: number;
  hasNextSectorLevel?: boolean;
  highestHeightReached?: number;
  survivalTimeSeconds?: number;
  lavaLevelId?: LavaRiseLevelId;
  lavaLevelName?: string;
  hasNextLavaLevel?: boolean;
  xpEarned?: number;
  doubleJumpLevel?: number;
  doubleJumpTitle?: string;
}

export interface GameOverSummary {
  finalScore: number;
  bestScore: number;
  highestLevel: number;
  totalCoins: number;
  isNewBest: boolean;
  gameMode?: GameMode;
  personalSectorId?: PersonalSectorId | null;
  sectorTitle?: string;
  stageReached?: string;
  deathsInSector?: number;
  highestHeightReached?: number;
  survivalTimeSeconds?: number;
  eliminationReason?: 'LAVA' | 'FALL' | null;
  lavaLevelId?: LavaRiseLevelId;
  lavaLevelName?: string;
  xpEarned?: number;
  doubleJumpLevel?: number;
  doubleJumpTitle?: string;
}

export interface HudSnapshot {
  state: GameState;
  gameMode: GameMode;
  personalSectorId: PersonalSectorId | null;
  personalSectorTitle: string | null;
  personalSectorStage: string | null;
  personalSectorCheckpointReached: boolean;
  personalSectorProgress: PersonalSectorSaveState;
  laserTelemetry?: LaserSurvivalHudTelemetry | null;
  lavaTelemetry?: LavaRiseHudTelemetry | null;
  level: number;
  timeRemaining: number;
  levelDuration: number;
  hp: number;
  maxHp: number;
  lowHealth: boolean;
  stamina: number;
  maxStamina: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  isDashing: boolean;
  isGrounded: boolean;
  score: number;
  bestScore: number;
  coins: number;
  comboCount: number;
  comboMultiplier: number;
  comboTimer: number;
  comboMaxTimer: number;
  doubleScoreActive: boolean;
  shieldActive: boolean;
  freezeActive: boolean;
  slowMotionActive: boolean;
  activePowerUps: ActivePowerUpHudItem[];
  muted: boolean;
  volume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  musicMood: MusicMood;
  musicTrack: MusicTrack;
  musicStatus: MusicStatus;
  cameraZoom: number;
  pointerLocked: boolean;
  pointerLockSupported: boolean;
  pointerLockWasUsed: boolean;
  isTouchDevice: boolean;
  mouseSensitivity: number;
  touchSensitivity: number;
  invertYAxis: boolean;
  cameraSmoothing: boolean;
  quality: QualityPreset;
  graphicsSettings: GraphicsUserSettings;
  performanceTelemetry: PerformanceHudTelemetry;
  rainIntensity: number; // 0 = off, 0.5 = light, 1 = heavy
  unlockedLevel: number;
  lastPlayedLevel: number;
  hasSavedProgress: boolean;
  levelSummary: LevelSummary | null;
  gameOverSummary: GameOverSummary | null;
  bannerText: string | null;
  bannerColor: string;
  radar: RadarSnapshot;
}
