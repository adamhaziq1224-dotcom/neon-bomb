import {
  computeSpatialAudioParams,
  isValidMusicTrack,
  selectAdaptiveMusicMood,
  SoundEngine,
} from './audio';
import {
  BombSystemState,
  createBombSystem,
  detonateBomb,
  releaseBombEntity,
  resetBombSystem,
  spawnBomb,
  spawnCoreBombCluster,
  updateBombSystem,
} from './bombs';
import {
  CAMERA_DEFAULT_MOUSE_SENSITIVITY,
  CAMERA_DEFAULT_TOUCH_SENSITIVITY,
  CAMERA_DEFAULT_ZOOM,
  clampCameraZoom,
  clampMouseSensitivity,
  clampTouchSensitivity,
  projectInputToCameraXZ,
  sanitizePointerLockDelta,
} from './camera3d';
import { checkExplosionHitsPlayer, circlesOverlap } from './collision';
import {
  ARENA_RADIUS,
  BOMB_SPECS,
  DASH_COOLDOWN,
  DEFAULT_ARENA,
  DODGE_ENGAGEMENT_MARGIN,
  getArenaZone,
  POWERUP_SPECS,
  SURVIVAL_SCORE_PER_SECOND,
} from './config';
import {
  createHazardSystem,
  HazardSystemState,
  resetHazardSystem,
  resetHazardSystemForMode,
  updateHazardSystem,
} from './hazards';
import {
  computePersonalSectorConveyorForce,
  createDefaultPersonalSectorSaveState,
  evaluatePersonalSectorAchievements,
  getLevelDifficulty,
  getLevelDuration,
  getPersonalSectorConfig,
  getPersonalSectorDifficulty,
  getPersonalSectorStage,
  TOTAL_PERSONAL_SECTORS,
} from './levelManager';
import { ParticlePool } from './particles';
import {
  AdaptivePerformanceMonitor,
  clampRenderScale,
  DEFAULT_GRAPHICS_USER_SETTINGS,
  detectBrowserDeviceCapabilities,
  DeviceCapabilityReport,
  EffectiveGraphicsConfig,
  GraphicsUserSettings,
  isValidPerformanceMode,
  legacyPresetToProfile,
  parseGraphicsUserSettings,
  PERFORMANCE_PROFILES,
  PerformanceHudTelemetry,
  PerformanceMode,
  PerformanceProfile,
  resolveEffectiveGraphicsConfig,
} from './performanceManager';
import {
  applyKnockback,
  createPlayer,
  resetPlayerPositionForLevel,
  triggerPlayerDash,
  triggerPlayerJump,
  updatePlayer,
} from './player';
import {
  activatePowerUp,
  clearShieldEffect,
  CollectiblesState,
  createCollectiblesState,
  isPowerUpActive,
  releaseCoinEntity,
  releasePowerUpPickup,
  resetCollectiblesForLevel,
  spawnCoin,
  updateCollectibles,
} from './powerups';
import { ArenaRenderer3D } from './renderer3d';
import {
  applyPlayerDamage,
  calculateCoinScore,
  calculateLevelBonus,
  calculateScoreAward,
  ComboState,
  createComboState,
  isLowHealth,
  registerDodgeCombo,
  resetComboState,
  updateComboState,
} from './scoreHealth';
import {
  buildLaserSurvivalHudTelemetry,
  createLaserSurvivalSystem,
  ENERGY_CORE_ARENA_RADIUS,
  getEnergyCoreRingZone,
  LaserSurvivalSystemState,
  resetLaserSurvivalSystem,
  resolveEnergyCorePedestalCollision,
  updateLaserSurvivalSystem,
} from './laserSurvival';
import {
  awardLavaRiseXp,
  buildLavaRiseHudTelemetry,
  clampLavaRiseLevelId,
  computeDoubleJumpStats,
  createLavaRiseSystem,
  getLavaRiseLevelConfig,
  LAVA_SURVIVAL_DURATION,
  LAVA_TOWER_RADIUS,
  LavaRiseSystemState,
  positionPlayerForLavaRiseSpawn,
  resetLavaRiseSystem,
  stepLavaRiseSystem,
  TOTAL_LAVA_RISE_LEVELS,
  triggerLavaRiseJump,
} from './lavaRise';
import {
  ActivePowerUpHudItem,
  CircularArena,
  GameMode,
  GameOverSummary,
  GameState,
  HazardKind,
  HazardPhase,
  HudSnapshot,
  LavaRiseLevelId,
  LevelSummary,
  MusicMood,
  MusicTrack,
  PersonalSectorId,
  PersonalSectorSaveState,
  PlayerState,
  PowerUpType,
  QualityPreset,
  RadarBlip,
  RadarLaserLine,
  SectorId,
  Vector2,
  WorldEnvironmentTheme,
} from './types';

const BEST_SCORE_STORAGE_KEY = 'neon_bomb_survival_best_score_v1';
const CAMERA_ZOOM_STORAGE_KEY = 'neon_bomb_survival_cam_zoom_v1';
const CAMERA_PREFS_STORAGE_KEY = 'neon_bomb_survival_camera_prefs_v1';
const QUALITY_STORAGE_KEY = 'neon_bomb_survival_quality_v1';
const GRAPHICS_SETTINGS_STORAGE_KEY = 'neon_bomb_survival_graphics_v1';
const RAIN_STORAGE_KEY = 'neon_bomb_survival_rain_v1';
const AUDIO_PREFS_STORAGE_KEY = 'neon_bomb_survival_audio_prefs_v3';
const PROGRESS_STORAGE_KEY = 'neon_bomb_survival_progress_v1';
const PERSONAL_SECTOR_STORAGE_KEY = 'neon_bomb_survival_personal_sector_v1';

// Static color palettes reused across particle bursts (zero per-event array allocations)
const PALETTE_DASH = ['#00F5D4', '#38BDF8', '#A855F7', '#FFFFFF'];
const PALETTE_JUMP = ['#00E5FF', '#67E8F9', '#A855F7'];
const PALETTE_DODGE = ['#00F5D4', '#FACC15', '#FFFFFF'];
const PALETTE_COIN = ['#FEF08A', '#FBBF24', '#F59E0B'];
const PALETTE_SHIELD = ['#00F5D4', '#67E8F9', '#FFFFFF'];
const PALETTE_TOXIC_HIT = ['#39FF14', '#B9FF66'];
const PALETTE_DAMAGE_HIT = ['#FF2E63', '#FF8FA3', '#FFFFFF'];
const PALETTE_LEVEL_CLEAR = ['#00E5FF', '#A855F7', '#FACC15', '#00F5D4'];
const PALETTE_GAME_OVER = ['#FF2E63', '#FF6D00', '#00E5FF', '#FFFFFF'];
const PALETTE_DOUBLE_JUMP = ['#FF9100', '#FACC15', '#FFFFFF'];
const PALETTE_LAVA_DEATH = ['#FF3D00', '#FF9100', '#FACC15', '#FFFFFF'];

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: ArenaRenderer3D;
  private readonly particles = new ParticlePool();
  readonly audio = new SoundEngine();

  private readonly onHudChange: (snapshot: HudSnapshot) => void;
  private readonly arena: CircularArena = { ...DEFAULT_ARENA };

  private state: GameState = GameState.READY;
  private gameMode: GameMode = GameMode.ARENA_SURVIVAL;
  private personalSectorLevel = 1;
  private previewWorldTheme: WorldEnvironmentTheme | null = null;
  private personalSectorSave: PersonalSectorSaveState = createDefaultPersonalSectorSaveState();
  private currentPersonalSectorStageIndex: 1 | 2 | 3 | 4 = 1;
  private currentPersonalSectorCheckpointAwarded = false;

  private level = 1;
  private highestLevel = 1;
  private unlockedLevel = 1;
  private lastPlayedLevel = 1;
  private hasSavedProgress = false;
  private levelDuration = getLevelDuration(1);
  private timeRemaining = getLevelDuration(1);

  private score = 0;
  private scoreFraction = 0;
  private levelStartScore = 0;
  private bestScore = 0;
  private coins = 0;
  private levelCoins = 0;

  private player: PlayerState;
  private bombs: BombSystemState;
  private hazards: HazardSystemState;
  private laserSystem: LaserSurvivalSystemState = createLaserSurvivalSystem();
  private lavaSystem: LavaRiseSystemState = createLavaRiseSystem();
  private collectibles: CollectiblesState;
  private combo: ComboState = createComboState();
  private recentExplosions: number[] = [];

  private levelSummary: LevelSummary | null = null;
  private gameOverSummary: GameOverSummary | null = null;

  private bannerText: string | null = null;
  private bannerColor = '#00E5FF';
  private bannerTimer = 0;

  private disposed = false;
  private pageHidden = false;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private loopScheduled = false;
  private lastTimestamp = 0;
  private lastRenderTimestamp = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private damageFlash = 0;
  private corePulseKick = 0;
  private rainIntensity = 0.5;
  private lastSectorId: SectorId = SectorId.CENTRAL_CORE;
  private hudEmitAccumulator = 0;
  private perfHudAccumulator = 0;

  // Smart Adaptive Graphics & Performance state
  private readonly deviceCapabilities: DeviceCapabilityReport;
  private graphicsSettings: GraphicsUserSettings;
  private activeProfile: PerformanceProfile;
  private dynamicRenderScale: number;
  private effectiveGraphics: EffectiveGraphicsConfig;
  private readonly perfMonitor = new AdaptivePerformanceMonitor();
  private lastPerfEvalMs = 0;
  private lastManualWarningState = false;

  // Input state
  private readonly keysPressed = new Set<string>();
  private joystickVector: Vector2 = { x: 0, y: 0 };

  // Camera orbit & PC Mouse Pointer Lock state
  private activeTouchPointerId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private mouseDragging = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;
  private pointerLocked = false;
  private pointerLockWasUsed = false;
  private pointerLockAcquiredAtMs = 0;
  private programmaticUnlock = false;
  private pendingLockRequest = false;
  private readonly pointerLockSupported: boolean;
  private mouseSensitivity = CAMERA_DEFAULT_MOUSE_SENSITIVITY;
  private touchSensitivity = CAMERA_DEFAULT_TOUCH_SENSITIVITY;
  private invertYAxis = false;
  private cameraSmoothing = true;
  private menuParallaxTargetX = 0;
  private menuParallaxTargetY = 0;
  private menuParallaxX = 0;
  private menuParallaxY = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    onHudChange: (snapshot: HudSnapshot) => void,
    options: { autostart?: boolean } = {}
  ) {
    this.container = container;
    this.onHudChange = onHudChange;
    this.deviceCapabilities = detectBrowserDeviceCapabilities();
    this.graphicsSettings = this.loadGraphicsSettings();
    this.activeProfile =
      this.graphicsSettings.mode === 'AUTO'
        ? this.deviceCapabilities.recommendedProfile
        : this.graphicsSettings.mode;
    this.dynamicRenderScale = PERFORMANCE_PROFILES[this.activeProfile].defaultRenderScale;
    this.effectiveGraphics = resolveEffectiveGraphicsConfig(
      this.graphicsSettings,
      this.activeProfile,
      this.dynamicRenderScale,
      this.deviceCapabilities
    );

    this.renderer = new ArenaRenderer3D(container, this.effectiveGraphics);
    this.pointerLockSupported =
      !this.renderer.isTouchDevice &&
      typeof this.renderer.canvas.requestPointerLock === 'function';
    this.particles.setBudget(
      this.effectiveGraphics.maxParticles,
      this.effectiveGraphics.particleEmitScale,
      this.effectiveGraphics.particleCullDistance
    );

    this.bestScore = this.loadBestScore();
    this.loadProgress();
    this.loadPersonalSectorProgress();
    this.loadAudioPrefs();
    this.rainIntensity = this.loadRainIntensity();
    const initialZoom = this.loadCameraZoom();
    this.renderer.setCameraZoom(initialZoom);
    this.loadCameraPrefs();
    this.renderer.setCameraSmoothing(this.cameraSmoothing);
    this.player = createPlayer(this.arena);
    this.bombs = createBombSystem();
    this.hazards = createHazardSystem();
    this.collectibles = createCollectiblesState();

    this.attachListeners();

    if (options.autostart) {
      this.startRun(false);
    } else {
      this.audio.setGameState(GameState.READY);
      this.audio.setMood(MusicMood.MENU);
      // Spawn a few ambient coins on READY so the live 3D circular arena immediately shimmers
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
      this.syncBodyAttributes();
      this.emitHud();
    }

    const now = performance.now();
    this.lastTimestamp = now;
    this.lastRenderTimestamp = now;
    this.lastPerfEvalMs = now;
    this.perfMonitor.reset(now);
    this.renderFrame(0);
    this.scheduleNextFrame();
  }

  private loadBestScore(): number {
    try {
      const saved = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = saved ? Number.parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(value: number): void {
    try {
      window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(value)));
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadProgress(): void {
    try {
      const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) {
        if (this.bestScore > 0) {
          this.hasSavedProgress = true;
        }
        return;
      }
      const parsed = JSON.parse(raw) as Partial<{
        unlockedLevel: number;
        lastPlayedLevel: number;
        hasSavedProgress: boolean;
      }>;
      if (typeof parsed.unlockedLevel === 'number' && Number.isFinite(parsed.unlockedLevel)) {
        this.unlockedLevel = Math.max(1, Math.min(8, Math.floor(parsed.unlockedLevel)));
      }
      if (typeof parsed.lastPlayedLevel === 'number' && Number.isFinite(parsed.lastPlayedLevel)) {
        this.lastPlayedLevel = Math.max(
          1,
          Math.min(this.unlockedLevel, Math.floor(parsed.lastPlayedLevel))
        );
      } else {
        this.lastPlayedLevel = this.unlockedLevel;
      }
      this.highestLevel = Math.max(this.highestLevel, this.unlockedLevel);
      this.hasSavedProgress =
        Boolean(parsed.hasSavedProgress) || this.unlockedLevel > 1 || this.bestScore > 0;
    } catch {
      // Ignore storage errors
    }
  }

  private saveProgress(): void {
    try {
      window.localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify({
          unlockedLevel: this.unlockedLevel,
          lastPlayedLevel: this.lastPlayedLevel,
          hasSavedProgress: this.hasSavedProgress,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  private loadPersonalSectorProgress(): void {
    try {
      const raw = window.localStorage.getItem(PERSONAL_SECTOR_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersonalSectorSaveState>;
      const base = createDefaultPersonalSectorSaveState();
      if (
        typeof parsed.unlockedSectorLevel === 'number' &&
        Number.isFinite(parsed.unlockedSectorLevel)
      ) {
        base.unlockedSectorLevel = Math.max(
          1,
          Math.min(TOTAL_PERSONAL_SECTORS, Math.floor(parsed.unlockedSectorLevel))
        );
      }
      if (
        typeof parsed.lastSelectedSectorLevel === 'number' &&
        Number.isFinite(parsed.lastSelectedSectorLevel)
      ) {
        base.lastSelectedSectorLevel = Math.max(
          1,
          Math.min(base.unlockedSectorLevel, Math.floor(parsed.lastSelectedSectorLevel))
        );
      }
      if (parsed.sectors && typeof parsed.sectors === 'object') {
        for (const id of [
          PersonalSectorId.ENERGY_CORE,
          PersonalSectorId.NEON_CITY,
          PersonalSectorId.INDUSTRIAL_ZONE,
          PersonalSectorId.LAVA_RISE,
        ]) {
          const item = parsed.sectors[id];
          if (item && typeof item === 'object') {
            base.sectors[id] = {
              ...base.sectors[id],
              completed: Boolean(item.completed),
              bestScore:
                typeof item.bestScore === 'number' && Number.isFinite(item.bestScore)
                  ? Math.max(0, Math.floor(item.bestScore))
                  : 0,
              bestTimeSeconds:
                typeof item.bestTimeSeconds === 'number' && Number.isFinite(item.bestTimeSeconds)
                  ? item.bestTimeSeconds
                  : null,
              deaths:
                typeof item.deaths === 'number' && Number.isFinite(item.deaths)
                  ? Math.max(0, Math.floor(item.deaths))
                  : 0,
              attempts:
                typeof item.attempts === 'number' && Number.isFinite(item.attempts)
                  ? Math.max(0, Math.floor(item.attempts))
                  : 0,
              checkpointReached: Boolean(item.checkpointReached),
            };
          }
        }
      }
      if (
        typeof parsed.lavaRiseXp === 'number' &&
        Number.isFinite(parsed.lavaRiseXp)
      ) {
        base.lavaRiseXp = Math.max(0, Math.floor(parsed.lavaRiseXp));
      }
      if (
        typeof parsed.selectedLavaRiseLevel === 'number' &&
        Number.isFinite(parsed.selectedLavaRiseLevel)
      ) {
        base.selectedLavaRiseLevel = clampLavaRiseLevelId(parsed.selectedLavaRiseLevel);
      }
      if (parsed.lavaRiseLevels && typeof parsed.lavaRiseLevels === 'object') {
        for (const lvl of [1, 2, 3, 4, 5, 6] as const) {
          const item = parsed.lavaRiseLevels[lvl];
          if (item && typeof item === 'object') {
            base.lavaRiseLevels[lvl] = {
              levelId: lvl,
              completed: Boolean(item.completed),
              bestScore:
                typeof item.bestScore === 'number' && Number.isFinite(item.bestScore)
                  ? Math.max(0, Math.floor(item.bestScore))
                  : 0,
              highestHeight:
                typeof item.highestHeight === 'number' && Number.isFinite(item.highestHeight)
                  ? Math.max(0, Math.floor(item.highestHeight))
                  : 0,
              attempts:
                typeof item.attempts === 'number' && Number.isFinite(item.attempts)
                  ? Math.max(0, Math.floor(item.attempts))
                  : 0,
            };
          }
        }
      }
      base.achievements = evaluatePersonalSectorAchievements(base.sectors);
      this.personalSectorSave = base;
      this.personalSectorLevel = base.lastSelectedSectorLevel;
      this.lavaSystem.xp = base.lavaRiseXp;
      this.lavaSystem.doubleJumpLevel = computeDoubleJumpStats(base.lavaRiseXp).level;
    } catch {
      // Ignore storage errors
    }
  }

  private savePersonalSectorProgress(): void {
    try {
      this.personalSectorSave.achievements = evaluatePersonalSectorAchievements(
        this.personalSectorSave.sectors
      );
      window.localStorage.setItem(
        PERSONAL_SECTOR_STORAGE_KEY,
        JSON.stringify(this.personalSectorSave)
      );
    } catch {
      // Ignore storage errors
    }
  }

  private loadCameraZoom(): number {
    try {
      const saved = window.localStorage.getItem(CAMERA_ZOOM_STORAGE_KEY);
      const parsed = saved ? Number.parseFloat(saved) : CAMERA_DEFAULT_ZOOM;
      return Number.isFinite(parsed) ? clampCameraZoom(parsed) : CAMERA_DEFAULT_ZOOM;
    } catch {
      return CAMERA_DEFAULT_ZOOM;
    }
  }

  private saveCameraZoom(zoom: number): void {
    try {
      window.localStorage.setItem(CAMERA_ZOOM_STORAGE_KEY, zoom.toFixed(2));
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadCameraPrefs(): void {
    try {
      const raw = window.localStorage.getItem(CAMERA_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        mouseSensitivity: number;
        touchSensitivity: number;
        invertYAxis: boolean;
        cameraSmoothing: boolean;
      }>;
      if (
        typeof parsed.mouseSensitivity === 'number' &&
        Number.isFinite(parsed.mouseSensitivity)
      ) {
        this.mouseSensitivity = clampMouseSensitivity(parsed.mouseSensitivity);
      }
      if (
        typeof parsed.touchSensitivity === 'number' &&
        Number.isFinite(parsed.touchSensitivity)
      ) {
        this.touchSensitivity = clampTouchSensitivity(parsed.touchSensitivity);
      }
      if (typeof parsed.invertYAxis === 'boolean') {
        this.invertYAxis = parsed.invertYAxis;
      }
      if (typeof parsed.cameraSmoothing === 'boolean') {
        this.cameraSmoothing = parsed.cameraSmoothing;
      }
    } catch {
      // Ignore malformed/restricted storage
    }
  }

  private saveCameraPrefs(): void {
    try {
      window.localStorage.setItem(
        CAMERA_PREFS_STORAGE_KEY,
        JSON.stringify({
          mouseSensitivity: Number(this.mouseSensitivity.toFixed(2)),
          touchSensitivity: Number(this.touchSensitivity.toFixed(2)),
          invertYAxis: this.invertYAxis,
          cameraSmoothing: this.cameraSmoothing,
        })
      );
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadQualityPreset(): QualityPreset | undefined {
    try {
      const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
      if (
        saved === QualityPreset.LOW ||
        saved === QualityPreset.MEDIUM ||
        saved === QualityPreset.HIGH
      ) {
        return saved;
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  private saveQualityPreset(preset: QualityPreset): void {
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, preset);
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadGraphicsSettings(): GraphicsUserSettings {
    try {
      const raw = window.localStorage.getItem(GRAPHICS_SETTINGS_STORAGE_KEY);
      const legacy = this.loadQualityPreset();
      return parseGraphicsUserSettings(raw, legacy);
    } catch {
      return { ...DEFAULT_GRAPHICS_USER_SETTINGS };
    }
  }

  private saveGraphicsSettings(): void {
    try {
      window.localStorage.setItem(
        GRAPHICS_SETTINGS_STORAGE_KEY,
        JSON.stringify(this.graphicsSettings)
      );
      window.localStorage.setItem(QUALITY_STORAGE_KEY, this.effectiveGraphics.preset);
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadRainIntensity(): number {
    try {
      const saved = window.localStorage.getItem(RAIN_STORAGE_KEY);
      if (saved === null) return 0.5;
      const parsed = Number.parseFloat(saved);
      if (!Number.isFinite(parsed)) return 0.5;
      return Math.max(0, Math.min(1, parsed));
    } catch {
      return 0.5;
    }
  }

  private saveRainIntensity(value: number): void {
    try {
      window.localStorage.setItem(RAIN_STORAGE_KEY, value.toFixed(1));
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private loadAudioPrefs(): void {
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        muted: boolean;
        volume: number;
        musicEnabled: boolean;
        sfxEnabled: boolean;
        musicVolume: number;
        sfxVolume: number;
        musicTrack: MusicTrack;
      }>;
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        this.audio.setVolume(parsed.volume);
      }
      if (typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)) {
        this.audio.setMusicVolume(parsed.musicVolume);
      }
      if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) {
        this.audio.setSfxVolume(parsed.sfxVolume);
      }
      if (typeof parsed.musicEnabled === 'boolean') {
        this.audio.setMusicEnabled(parsed.musicEnabled);
      }
      if (typeof parsed.sfxEnabled === 'boolean') {
        this.audio.setSfxEnabled(parsed.sfxEnabled);
      }
      if (typeof parsed.muted === 'boolean') {
        this.audio.setMuted(parsed.muted);
      }
      if (isValidMusicTrack(parsed.musicTrack)) {
        this.audio.setMusicTrack(parsed.musicTrack);
      }
    } catch {
      // Ignore malformed/restricted storage
    }
  }

  private saveAudioPrefs(): void {
    try {
      window.localStorage.setItem(
        AUDIO_PREFS_STORAGE_KEY,
        JSON.stringify({
          muted: this.audio.isMuted(),
          volume: this.audio.getVolume(),
          musicEnabled: this.audio.isMusicEnabled(),
          sfxEnabled: this.audio.isSfxEnabled(),
          musicVolume: this.audio.getMusicVolume(),
          sfxVolume: this.audio.getSfxVolume(),
          musicTrack: this.audio.getMusicTrack(),
        })
      );
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('pagehide', this.onPageHide);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    document.addEventListener('mousemove', this.onDocumentMouseMove);
    window.addEventListener('resize', this.handleResize);

    const canvas = this.renderer.canvas;
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    canvas.addEventListener('pointermove', this.onCanvasPointerMove);
    canvas.addEventListener('pointerup', this.onCanvasPointerUp);
    canvas.addEventListener('pointercancel', this.onCanvasPointerUp);
    canvas.addEventListener('pointerleave', this.onCanvasPointerLeave);
    canvas.addEventListener('wheel', this.onCanvasWheel, { passive: false });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.loopScheduled = false;
    this.exitPointerLock();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeRafId !== null) {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    document.removeEventListener('mousemove', this.onDocumentMouseMove);
    window.removeEventListener('resize', this.handleResize);

    const canvas = this.renderer.canvas;
    canvas.removeEventListener('click', this.onCanvasClick);
    canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    canvas.removeEventListener('pointermove', this.onCanvasPointerMove);
    canvas.removeEventListener('pointerup', this.onCanvasPointerUp);
    canvas.removeEventListener('pointercancel', this.onCanvasPointerUp);
    canvas.removeEventListener('pointerleave', this.onCanvasPointerLeave);
    canvas.removeEventListener('wheel', this.onCanvasWheel);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.renderer.setPointerLockedCursor(false);
    this.renderer.dispose();
    this.audio.dispose();
  }

  private handleResize = (): void => {
    if (this.disposed || this.resizeRafId !== null) return;
    // Coalesce rapid tablet orientation/viewport resize events into a single rAF pass
    this.resizeRafId = requestAnimationFrame(() => {
      this.resizeRafId = null;
      if (this.disposed) return;
      this.renderer.resize();
      this.renderFrame(0);
      this.pausedNeedsRender = false;
    });
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (this.state === GameState.PLAYING) {
      this.audio.unlock();
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === GameState.PLAYING) {
        this.pauseGame();
      } else if (this.state === GameState.PAUSED) {
        this.resumeGame();
      }
      return;
    }

    if (this.state === GameState.PLAYING) {
      if (code === 'Space') {
        this.triggerJump();
        return;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        this.triggerDash();
        return;
      }
    }

    if (code === 'Enter' || code === 'Space') {
      if (this.state === GameState.READY) {
        this.startRun();
        return;
      }
      if (this.state === GameState.LEVEL_COMPLETE) {
        this.continueToNextLevel();
        return;
      }
      if (this.state === GameState.GAME_OVER) {
        this.restartRun();
        return;
      }
    }

    this.keysPressed.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private onWindowPointerMove = (e: PointerEvent): void => {
    if (this.state !== GameState.READY) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.menuParallaxTargetX = (e.clientX / w - 0.5) * 2;
    this.menuParallaxTargetY = (e.clientY / h - 0.5) * 2;
  };

  private onWindowBlur = (): void => {
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.resetPointerOrbitState();
    if (this.pointerLocked) {
      this.exitPointerLock();
    }
  };

  private suspendForBackground(): void {
    this.pageHidden = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.loopScheduled = false;
    }
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.resetPointerOrbitState();
    if (this.pointerLocked) {
      this.exitPointerLock();
    }
    if (this.state === GameState.PLAYING) {
      this.pauseGame();
    }
    this.audio.suspend();
    this.perfMonitor.reset(performance.now());
  }

  private onPageHide = (): void => {
    this.suspendForBackground();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.suspendForBackground();
    } else {
      this.pageHidden = false;
      const now = performance.now();
      this.lastTimestamp = now;
      this.lastRenderTimestamp = now;
      this.lastPerfEvalMs = now;
      this.perfMonitor.reset(now);
      if (this.state === GameState.PLAYING) {
        this.audio.resume();
      }
      this.scheduleNextFrame();
    }
  };

  private resetPointerOrbitState(): void {
    this.activeTouchPointerId = null;
    this.mouseDragging = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
  }

  private onPointerLockChange = (): void => {
    this.pendingLockRequest = false;
    const wasLocked = this.pointerLocked;
    const isLocked =
      typeof document !== 'undefined' && document.pointerLockElement === this.renderer.canvas;
    this.pointerLocked = isLocked;
    this.resetPointerOrbitState();

    if (isLocked) {
      this.pointerLockWasUsed = true;
      this.pointerLockAcquiredAtMs = performance.now();
      this.programmaticUnlock = false;
    }

    this.renderer.setPointerLockedCursor(isLocked && this.state === GameState.PLAYING);

    if (wasLocked && !isLocked) {
      const wasProgrammatic = this.programmaticUnlock;
      this.programmaticUnlock = false;
      this.keysPressed.clear();
      this.joystickVector.x = 0;
      this.joystickVector.y = 0;

      // In browsers, pressing ESC while pointer-locked exits lock without firing keydown.
      // Pause gameplay cleanly when lock is released intentionally during active play.
      const windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
      if (!wasProgrammatic && this.state === GameState.PLAYING && !document.hidden && windowFocused) {
        this.pauseGame();
        return;
      }
    }

    this.syncBodyAttributes();
    this.emitHud();
  };

  private onPointerLockError = (): void => {
    this.pendingLockRequest = false;
    this.programmaticUnlock = false;
    this.pointerLocked =
      typeof document !== 'undefined' && document.pointerLockElement === this.renderer.canvas;
    this.renderer.setPointerLockedCursor(this.pointerLocked && this.state === GameState.PLAYING);
    this.syncBodyAttributes();
    this.emitHud();
  };

  private onDocumentMouseMove = (e: MouseEvent): void => {
    if (this.state !== GameState.PLAYING || !this.pointerLocked) return;
    if (document.pointerLockElement !== this.renderer.canvas) return;

    // Ignore first-60ms Chromium entry warp spike (> 120px) immediately after lock activation
    const justLocked = performance.now() - this.pointerLockAcquiredAtMs < 60;
    const { dx, dy, ignored } = sanitizePointerLockDelta(
      e.movementX,
      e.movementY,
      220,
      justLocked ? 120 : 600
    );
    if (ignored || (dx === 0 && dy === 0)) return;

    this.renderer.rotateCamera(dx, dy, false, this.mouseSensitivity, this.invertYAxis);
  };

  private onCanvasClick = (): void => {
    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();
    if (!this.renderer.isTouchDevice && !this.pointerLocked) {
      this.requestPointerLock();
    }
  };

  private onCanvasPointerDown = (e: PointerEvent): void => {
    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();
    if (e.pointerType === 'mouse') {
      if (!this.pointerLocked) {
        this.mouseDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    } else if (this.activeTouchPointerId === null) {
      // Track dedicated touch finger for camera orbit (independent from virtual joystick finger)
      this.activeTouchPointerId = e.pointerId;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
      try {
        this.renderer.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }
  };

  private onCanvasPointerMove = (e: PointerEvent): void => {
    if (this.state !== GameState.PLAYING) return;

    if (e.pointerType === 'mouse') {
      // Locked relative movement is handled exclusively by onDocumentMouseMove
      if (this.pointerLocked) return;
      if (!this.mouseDragging) return;

      if (this.lastMouseX === null || this.lastMouseY === null) {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        return;
      }
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;

      const { ignored } = sanitizePointerLockDelta(dx, dy, 120);
      if (!ignored && (dx !== 0 || dy !== 0)) {
        this.renderer.rotateCamera(dx, dy, false, this.mouseSensitivity, this.invertYAxis);
      }
      return;
    }

    if (e.pointerId === this.activeTouchPointerId) {
      const dx = e.clientX - this.lastTouchX;
      const dy = e.clientY - this.lastTouchY;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
      if (Math.abs(dx) <= 240 && Math.abs(dy) <= 240 && (dx !== 0 || dy !== 0)) {
        this.renderer.rotateCamera(dx, dy, true, this.touchSensitivity, this.invertYAxis);
      }
    }
  };

  private onCanvasPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.mouseDragging = false;
    } else if (e.pointerId === this.activeTouchPointerId) {
      this.activeTouchPointerId = null;
      try {
        if (this.renderer.canvas.hasPointerCapture(e.pointerId)) {
          this.renderer.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
  };

  private onCanvasPointerLeave = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && !this.pointerLocked) {
      this.mouseDragging = false;
      this.lastMouseX = null;
      this.lastMouseY = null;
    }
  };

  private onCanvasWheel = (e: WheelEvent): void => {
    if (this.state !== GameState.PLAYING && this.state !== GameState.READY) return;
    e.preventDefault();
    const nextZoom = this.renderer.getCameraZoom() + e.deltaY * 0.0007;
    this.setCameraZoom(nextZoom);
  };

  requestPointerLock(): void {
    if (
      this.disposed ||
      this.renderer.isTouchDevice ||
      this.state !== GameState.PLAYING ||
      this.pointerLocked ||
      this.pendingLockRequest
    ) {
      return;
    }
    const canvas = this.renderer.canvas;
    if (typeof canvas.requestPointerLock !== 'function') return;

    if (document.pointerLockElement === canvas) {
      this.pointerLocked = true;
      this.pointerLockWasUsed = true;
      this.renderer.setPointerLockedCursor(true);
      this.syncBodyAttributes();
      this.emitHud();
      return;
    }

    this.blurActiveElement();
    this.audio.unlock();
    this.resetPointerOrbitState();
    this.pendingLockRequest = true;

    try {
      const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then(() => {
            this.pendingLockRequest = false;
          })
          .catch(() => {
            this.pendingLockRequest = false;
            this.onPointerLockError();
          });
      } else {
        this.pendingLockRequest = false;
      }
    } catch {
      this.pendingLockRequest = false;
      this.onPointerLockError();
    }
  }

  exitPointerLock(): void {
    this.pendingLockRequest = false;
    this.renderer.setPointerLockedCursor(false);
    try {
      if (
        typeof document !== 'undefined' &&
        document.pointerLockElement === this.renderer.canvas &&
        typeof document.exitPointerLock === 'function'
      ) {
        this.programmaticUnlock = true;
        document.exitPointerLock();
      } else {
        this.pointerLocked = false;
      }
    } catch {
      this.programmaticUnlock = false;
      this.pointerLocked = false;
    }
  }

  setMouseSensitivity(value: number): void {
    this.mouseSensitivity = clampMouseSensitivity(value);
    this.saveCameraPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setTouchSensitivity(value: number): void {
    this.touchSensitivity = clampTouchSensitivity(value);
    this.saveCameraPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  toggleInvertYAxis(): void {
    this.invertYAxis = !this.invertYAxis;
    this.saveCameraPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  toggleCameraSmoothing(): void {
    this.cameraSmoothing = !this.cameraSmoothing;
    this.renderer.setCameraSmoothing(this.cameraSmoothing);
    this.saveCameraPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  // --- Public Controls API ---

  setJoystickVector(x: number, y: number): void {
    this.joystickVector.x = Math.max(-1, Math.min(1, x));
    this.joystickVector.y = Math.max(-1, Math.min(1, y));
  }

  triggerDash(): boolean {
    if (this.state !== GameState.PLAYING) return false;
    const isLavaRise =
      this.gameMode === GameMode.PERSONAL_SECTOR &&
      getPersonalSectorConfig(this.personalSectorLevel).sectorId === PersonalSectorId.LAVA_RISE;
    if (isLavaRise && (this.lavaSystem.countdownRemaining > 0 || this.lavaSystem.isClimbingLadder)) {
      return false;
    }
    const rawInput = this.getInputVector();
    const worldInput = projectInputToCameraXZ(rawInput, this.renderer.getCameraYaw());
    const triggered = triggerPlayerDash(this.player, worldInput);
    if (!triggered) return false;

    this.audio.playDash();
    this.particles.emitBurst(
      this.player.x - this.player.dashDirX * 0.9,
      this.player.y + 1.15,
      this.player.z - this.player.dashDirZ * 0.9,
      12,
      PALETTE_DASH,
      7,
      18,
      0.32,
      0.62,
      0.3,
      8
    );
    this.syncBodyAttributes();
    this.emitHud();
    return true;
  }

  triggerJump(): boolean {
    if (this.state !== GameState.PLAYING) return false;

    const isLavaRise =
      this.gameMode === GameMode.PERSONAL_SECTOR &&
      getPersonalSectorConfig(this.personalSectorLevel).sectorId === PersonalSectorId.LAVA_RISE;

    if (isLavaRise) {
      const res = triggerLavaRiseJump(this.lavaSystem, this.player);
      if (!res.triggered) return false;

      this.audio.playJump();
      this.particles.emitBurst(
        this.player.x,
        this.player.y + 0.35,
        this.player.z,
        res.isDoubleJump ? 14 : 9,
        res.isDoubleJump ? PALETTE_DOUBLE_JUMP : PALETTE_JUMP,
        res.isDoubleJump ? 6 : 5,
        res.isDoubleJump ? 15 : 12,
        0.28,
        0.54,
        0.28,
        10
      );
      this.syncBodyAttributes();
      this.emitHud();
      return true;
    }

    const triggered = triggerPlayerJump(this.player);
    if (!triggered) return false;

    this.audio.playJump();
    this.particles.emitBurst(
      this.player.x,
      0.35,
      this.player.z,
      9,
      PALETTE_JUMP,
      5,
      12,
      0.26,
      0.5,
      0.26,
      10
    );
    this.syncBodyAttributes();
    this.emitHud();
    return true;
  }

  startRun(fromUserGesture = true, targetLevel = 1): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playUiClick();
    }
    this.blurActiveElement();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;

    this.gameMode = GameMode.ARENA_SURVIVAL;
    this.previewWorldTheme = null;

    const chosenLevel = Math.max(
      1,
      Math.min(Math.max(1, this.unlockedLevel), Math.floor(targetLevel) || 1)
    );
    this.level = chosenLevel;
    this.lastPlayedLevel = chosenLevel;
    this.highestLevel = Math.max(this.highestLevel, chosenLevel);
    this.hasSavedProgress = true;
    this.saveProgress();

    this.score = 0;
    this.scoreFraction = 0;
    this.levelStartScore = 0;
    this.coins = 0;
    this.levelCoins = 0;
    this.levelSummary = null;
    this.gameOverSummary = null;
    resetComboState(this.combo);

    this.player = createPlayer(this.arena);
    this.setupLevel(chosenLevel, false);
    this.renderer.resetCameraOrientation();
    this.resetPointerOrbitState();
    this.pointerLockWasUsed = false;
    this.state = GameState.PLAYING;
    this.audio.setGameState(GameState.PLAYING);
    this.audio.setMood(MusicMood.NORMAL);
    this.audio.startMusic();
    this.showBanner(`LEVEL ${chosenLevel} — SURVIVE THE ARENA!`, '#00E5FF', 1.35);
    this.syncBodyAttributes();
    this.emitHud();
  }

  /**
   * Starts an isolated Personal Sector level (1 = ENERGY CORE, 2 = NEON CITY, 3 = INDUSTRIAL ZONE, 4 = LAVA RISE).
   * When starting LAVA RISE, an optional `lavaRiseLevel` (1..6) selects which randomized vertical parkour level to launch.
   */
  startPersonalSectorLevel(
    sectorLevel: number,
    fromUserGesture = true,
    lavaRiseLevel?: LavaRiseLevelId
  ): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playUiClick();
    }
    this.blurActiveElement();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;

    this.gameMode = GameMode.PERSONAL_SECTOR;
    this.previewWorldTheme = null;

    const chosenSector = Math.max(
      1,
      Math.min(TOTAL_PERSONAL_SECTORS, Math.floor(sectorLevel) || 1)
    );
    const cfg = getPersonalSectorConfig(chosenSector);
    this.personalSectorLevel = cfg.levelNumber;
    this.level = cfg.levelNumber;
    this.currentPersonalSectorStageIndex = 1;
    this.currentPersonalSectorCheckpointAwarded = false;

    if (cfg.sectorId === PersonalSectorId.LAVA_RISE) {
      const chosenLavaLevel = clampLavaRiseLevelId(
        lavaRiseLevel ?? this.personalSectorSave.selectedLavaRiseLevel
      );
      this.personalSectorSave.selectedLavaRiseLevel = chosenLavaLevel;
      this.personalSectorSave.lavaRiseLevels[chosenLavaLevel].attempts += 1;
    }

    this.personalSectorSave.lastSelectedSectorLevel = cfg.levelNumber;
    this.personalSectorSave.sectors[cfg.sectorId].attempts += 1;
    this.savePersonalSectorProgress();

    this.score = 0;
    this.scoreFraction = 0;
    this.levelStartScore = 0;
    this.coins = 0;
    this.levelCoins = 0;
    this.levelSummary = null;
    this.gameOverSummary = null;
    resetComboState(this.combo);

    this.arena.radius =
      cfg.sectorId === PersonalSectorId.LAVA_RISE
        ? LAVA_TOWER_RADIUS
        : cfg.sectorId === PersonalSectorId.ENERGY_CORE
        ? ENERGY_CORE_ARENA_RADIUS
        : ARENA_RADIUS;
    this.player = createPlayer(this.arena);
    this.setupLevel(cfg.levelNumber, false);
    this.renderer.resetCameraOrientation();
    this.resetPointerOrbitState();
    this.pointerLockWasUsed = false;
    this.state = GameState.PLAYING;
    this.audio.setGameState(GameState.PLAYING);
    this.audio.setMood(MusicMood.NORMAL);
    this.audio.startMusic();
    if (cfg.sectorId === PersonalSectorId.ENERGY_CORE) {
      this.showBanner(
        'ENERGY CORE — LASER SURVIVAL · GET READY!',
        cfg.accentColor,
        2.2
      );
    } else if (cfg.sectorId === PersonalSectorId.LAVA_RISE) {
      const lavaCfg = getLavaRiseLevelConfig(this.lavaSystem.lavaLevelId);
      this.showBanner(
        `LAVA RISE LVL 0${lavaCfg.id} · ${lavaCfg.name} — SURVIVE 120 SECONDS!`,
        lavaCfg.accentColor,
        2.4
      );
    } else {
      this.showBanner(
        `LEVEL 0${cfg.levelNumber} · ${cfg.sectorName} — STAGE 1/4: STARTING AREA`,
        cfg.accentColor,
        1.6
      );
    }
    this.syncBodyAttributes();
    this.emitHud();
  }

  /**
   * Switches the live 3D background preview to an isolated Personal Sector world while in the menu,
   * or restores the multi-sector Coliseum when sectorLevel is null.
   */
  previewPersonalSector(
    sectorLevel: number | null,
    lavaRiseLevel?: LavaRiseLevelId
  ): void {
    if (this.state !== GameState.READY) return;
    if (sectorLevel === null) {
      this.previewWorldTheme = null;
      this.arena.radius = ARENA_RADIUS;
      this.player.y = 0;
      this.player.groundY = 0;
      this.player.isClimbingLadder = false;
      resetHazardSystemForMode(this.hazards, GameMode.ARENA_SURVIVAL, null);
    } else {
      const cfg = getPersonalSectorConfig(sectorLevel);
      this.personalSectorLevel = cfg.levelNumber;
      this.previewWorldTheme = cfg.worldTheme;
      if (cfg.sectorId === PersonalSectorId.ENERGY_CORE) {
        this.arena.radius = ENERGY_CORE_ARENA_RADIUS;
        this.hazards.hazards.length = 0;
        this.player.x = 0;
        this.player.y = 0;
        this.player.z = 82;
        this.player.groundY = 0;
        this.player.isClimbingLadder = false;
        resetLaserSurvivalSystem(this.laserSystem, 0, 86, false);
        for (let i = 0; i < this.laserSystem.beams.length; i++) {
          this.laserSystem.beams[i].phase = 'ACTIVE';
        }
      } else if (cfg.sectorId === PersonalSectorId.LAVA_RISE) {
        const chosenLavaLevel = clampLavaRiseLevelId(
          lavaRiseLevel ?? this.personalSectorSave.selectedLavaRiseLevel
        );
        this.personalSectorSave.selectedLavaRiseLevel = chosenLavaLevel;
        this.arena.radius = LAVA_TOWER_RADIUS;
        this.hazards.hazards.length = 0;
        resetBombSystem(this.bombs);
        resetLavaRiseSystem(
          this.lavaSystem,
          false,
          chosenLavaLevel,
          undefined,
          this.personalSectorSave.lavaRiseXp
        );
        positionPlayerForLavaRiseSpawn(this.player);
        resetCollectiblesForLevel(this.collectibles, false);
        this.seedLavaRiseCollectibles();
      } else {
        this.arena.radius = ARENA_RADIUS;
        this.player.y = 0;
        this.player.groundY = 0;
        this.player.isClimbingLadder = false;
        resetHazardSystemForMode(this.hazards, GameMode.PERSONAL_SECTOR, cfg.sectorId);
      }
    }
    this.renderFrame(0);
    this.syncBodyAttributes();
    this.emitHud();
  }

  continueSavedRun(): void {
    const resumeLvl = Math.max(1, Math.min(this.unlockedLevel, this.lastPlayedLevel || this.unlockedLevel));
    this.startRun(true, resumeLvl);
  }

  restartRun(): void {
    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      const cfg = getPersonalSectorConfig(this.personalSectorLevel);
      this.startPersonalSectorLevel(
        this.personalSectorLevel,
        true,
        cfg.sectorId === PersonalSectorId.LAVA_RISE
          ? this.personalSectorSave.selectedLavaRiseLevel
          : undefined
      );
    } else {
      this.startRun(true, this.level);
    }
  }

  returnToMenu(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.blurActiveElement();
    this.exitPointerLock();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.resetPointerOrbitState();
    this.pointerLockWasUsed = false;

    this.state = GameState.READY;
    this.levelSummary = null;
    this.gameOverSummary = null;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.trauma = 0;
    this.damageFlash = 0;
    this.corePulseKick = 0;

    resetBombSystem(this.bombs);
    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      const cfg = getPersonalSectorConfig(this.personalSectorLevel);
      this.previewWorldTheme = cfg.worldTheme;
      if (cfg.sectorId === PersonalSectorId.ENERGY_CORE) {
        this.arena.radius = ENERGY_CORE_ARENA_RADIUS;
        this.hazards.hazards.length = 0;
        resetLaserSurvivalSystem(this.laserSystem, 0, 86, false);
        for (let i = 0; i < this.laserSystem.beams.length; i++) {
          this.laserSystem.beams[i].phase = 'ACTIVE';
        }
      } else if (cfg.sectorId === PersonalSectorId.LAVA_RISE) {
        this.arena.radius = LAVA_TOWER_RADIUS;
        this.hazards.hazards.length = 0;
        resetLavaRiseSystem(
          this.lavaSystem,
          false,
          this.personalSectorSave.selectedLavaRiseLevel,
          undefined,
          this.personalSectorSave.lavaRiseXp
        );
      } else {
        this.arena.radius = ARENA_RADIUS;
        resetHazardSystemForMode(this.hazards, GameMode.PERSONAL_SECTOR, cfg.sectorId);
      }
    } else {
      this.previewWorldTheme = null;
      this.arena.radius = ARENA_RADIUS;
      resetHazardSystem(this.hazards);
    }
    resetCollectiblesForLevel(this.collectibles, false);
    this.particles.clear();

    this.player = createPlayer(this.arena);
    if (this.previewWorldTheme === 'ENERGY_CORE') {
      this.player.x = 0;
      this.player.z = 82;
    }
    if (this.previewWorldTheme === 'LAVA_RISE') {
      positionPlayerForLavaRiseSpawn(this.player);
      this.seedLavaRiseCollectibles();
    } else {
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
    }

    this.audio.setGameState(GameState.READY);
    this.audio.setMood(MusicMood.MENU);
    this.syncBodyAttributes();
    this.emitHud();
  }

  playUiHover(): void {
    this.audio.playUiHover();
  }

  playUiClick(): void {
    this.audio.unlock();
    this.audio.playUiClick();
  }

  continueToNextLevel(): void {
    if (this.state !== GameState.LEVEL_COMPLETE) return;
    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      const cfg = getPersonalSectorConfig(this.personalSectorLevel);
      if (cfg.sectorId === PersonalSectorId.LAVA_RISE) {
        const nextLava = clampLavaRiseLevelId(
          Math.min(TOTAL_LAVA_RISE_LEVELS, this.lavaSystem.lavaLevelId + 1)
        );
        this.startPersonalSectorLevel(this.personalSectorLevel, true, nextLava);
        return;
      }
      const nextSector = Math.min(TOTAL_PERSONAL_SECTORS, this.personalSectorLevel + 1);
      this.startPersonalSectorLevel(nextSector, true);
      return;
    }

    this.audio.unlock();
    this.blurActiveElement();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;

    const nextLevel = this.level + 1;
    this.level = nextLevel;
    this.highestLevel = Math.max(this.highestLevel, nextLevel);
    this.unlockedLevel = Math.min(8, Math.max(this.unlockedLevel, nextLevel));
    this.lastPlayedLevel = Math.min(this.unlockedLevel, nextLevel);
    this.hasSavedProgress = true;
    this.saveProgress();
    this.levelSummary = null;

    this.setupLevel(nextLevel, true);
    this.state = GameState.PLAYING;
    this.audio.setGameState(GameState.PLAYING);
    this.audio.setMood(MusicMood.NORMAL);
    this.showBanner(`LEVEL ${nextLevel} — INCOMING!`, '#A855F7', 1.35);
    this.syncBodyAttributes();
    this.emitHud();
  }

  pauseGame(): void {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.PAUSED;
    this.exitPointerLock();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.resetPointerOrbitState();
    this.audio.setGameState(GameState.PAUSED);
    this.audio.setMood(MusicMood.MENU);
    this.syncBodyAttributes();
    this.emitHud();
  }

  resumeGame(): void {
    if (this.state !== GameState.PAUSED) return;
    this.audio.unlock();
    this.blurActiveElement();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.resetPointerOrbitState();
    this.state = GameState.PLAYING;
    this.lastTimestamp = performance.now();
    this.audio.setGameState(GameState.PLAYING);
    this.audio.setMood(MusicMood.NORMAL);
    this.audio.resumeMusic();
    this.syncBodyAttributes();
    this.emitHud();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setVolume(volume: number): void {
    this.audio.unlock();
    this.audio.setVolume(volume);
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  toggleMusic(): void {
    this.audio.unlock();
    this.audio.toggleMusic();
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  toggleSfx(): void {
    this.audio.unlock();
    this.audio.toggleSfx();
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setMusicVolume(volume: number): void {
    this.audio.unlock();
    this.audio.setMusicVolume(volume);
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setSfxVolume(volume: number): void {
    this.audio.unlock();
    this.audio.setSfxVolume(volume);
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setMusicTrack(track: MusicTrack): void {
    this.audio.unlock();
    this.audio.setMusicTrack(track);
    this.saveAudioPrefs();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setCameraZoom(zoom: number): void {
    const applied = this.renderer.setCameraZoom(zoom);
    this.saveCameraZoom(applied);
    if (this.state === GameState.PAUSED) {
      this.renderFrame(0);
      this.pausedNeedsRender = false;
    } else {
      this.pausedNeedsRender = true;
    }
    this.syncBodyAttributes();
    this.emitHud();
  }

  private applyResolvedGraphicsConfig(renderIfPaused = true): void {
    this.effectiveGraphics = resolveEffectiveGraphicsConfig(
      this.graphicsSettings,
      this.activeProfile,
      this.dynamicRenderScale,
      this.deviceCapabilities
    );
    this.renderer.applyGraphicsConfig(this.effectiveGraphics);
    this.particles.setBudget(
      this.effectiveGraphics.maxParticles,
      this.effectiveGraphics.particleEmitScale,
      this.effectiveGraphics.particleCullDistance
    );
    if (this.state === GameState.PAUSED) {
      if (renderIfPaused) {
        this.renderFrame(0);
        this.pausedNeedsRender = false;
      } else {
        this.pausedNeedsRender = true;
      }
    } else {
      this.pausedNeedsRender = true;
    }
  }

  setQuality(preset: QualityPreset): void {
    const profile = legacyPresetToProfile(preset);
    this.graphicsSettings = {
      ...this.graphicsSettings,
      mode: profile,
      renderScaleOverride: 'AUTO',
      shadowsOverride: 'AUTO',
      effectsOverride: 'AUTO',
      particlesOverride: 'AUTO',
      floorDetailOverride: 'AUTO',
    };
    this.activeProfile = profile;
    this.dynamicRenderScale = PERFORMANCE_PROFILES[profile].defaultRenderScale;
    this.perfMonitor.reset(performance.now());
    this.lastManualWarningState = false;
    this.applyResolvedGraphicsConfig(true);
    this.saveGraphicsSettings();
    this.saveQualityPreset(preset);
    this.syncBodyAttributes();
    this.emitHud();
  }

  setGraphicsMode(mode: PerformanceMode): void {
    if (!isValidPerformanceMode(mode)) return;
    this.updateGraphicsSettings({ mode });
  }

  updateGraphicsSettings(patch: Partial<GraphicsUserSettings>): void {
    const next: GraphicsUserSettings = { ...this.graphicsSettings };
    let modeChanged = false;

    if (patch.mode !== undefined && isValidPerformanceMode(patch.mode)) {
      modeChanged = patch.mode !== next.mode;
      next.mode = patch.mode;
    }
    if (patch.renderScaleOverride !== undefined) {
      next.renderScaleOverride =
        patch.renderScaleOverride === 'AUTO'
          ? 'AUTO'
          : clampRenderScale(patch.renderScaleOverride);
    }
    if (patch.shadowsOverride !== undefined) {
      next.shadowsOverride = patch.shadowsOverride;
    }
    if (patch.effectsOverride !== undefined) {
      next.effectsOverride = patch.effectsOverride;
    }
    if (patch.particlesOverride !== undefined) {
      next.particlesOverride = patch.particlesOverride;
    }
    if (patch.floorDetailOverride !== undefined) {
      next.floorDetailOverride = patch.floorDetailOverride;
    }
    if (patch.fpsTarget !== undefined) {
      next.fpsTarget = patch.fpsTarget;
    }
    if (typeof patch.showPerformanceMonitor === 'boolean') {
      next.showPerformanceMonitor = patch.showPerformanceMonitor;
    }

    this.graphicsSettings = next;
    if (modeChanged) {
      this.activeProfile =
        next.mode === 'AUTO' ? this.deviceCapabilities.recommendedProfile : next.mode;
      this.dynamicRenderScale = PERFORMANCE_PROFILES[this.activeProfile].defaultRenderScale;
    } else if (next.mode !== 'AUTO') {
      this.activeProfile = next.mode;
    }

    const now = performance.now();
    this.lastPerfEvalMs = now;
    this.perfMonitor.reset(now);
    this.lastManualWarningState = false;

    this.applyResolvedGraphicsConfig(true);
    this.saveGraphicsSettings();
    this.syncBodyAttributes();
    this.emitHud();
  }

  togglePerformanceMonitor(): void {
    this.graphicsSettings = {
      ...this.graphicsSettings,
      showPerformanceMonitor: !this.graphicsSettings.showPerformanceMonitor,
    };
    this.saveGraphicsSettings();
    this.syncBodyAttributes();
    this.emitHud();
  }

  resetGraphicsDefaults(): void {
    this.graphicsSettings = { ...DEFAULT_GRAPHICS_USER_SETTINGS };
    this.activeProfile = this.deviceCapabilities.recommendedProfile;
    this.dynamicRenderScale = PERFORMANCE_PROFILES[this.activeProfile].defaultRenderScale;
    const now = performance.now();
    this.lastPerfEvalMs = now;
    this.perfMonitor.reset(now);
    this.lastManualWarningState = false;
    this.applyResolvedGraphicsConfig(true);
    this.saveGraphicsSettings();
    this.syncBodyAttributes();
    this.emitHud();
  }

  setRainIntensity(value: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.5));
    this.rainIntensity = clamped;
    this.saveRainIntensity(clamped);
    if (this.state === GameState.PAUSED) {
      this.renderFrame(0);
      this.pausedNeedsRender = false;
    } else {
      this.pausedNeedsRender = true;
    }
    this.syncBodyAttributes();
    this.emitHud();
  }

  private seedLavaRiseCollectibles(): void {
    // Place elevated neon coins & 2X JUMP OVERDRIVE orbs directly on ascending tower platforms.
    // STRICT RULE: Speed abilities (PowerUpType.SPEED) are completely removed in Lava Rise!
    const plats = this.lavaSystem.platforms;
    let coinCount = 0;
    let pickupCount = 0;
    for (let i = 1; i < plats.length; i++) {
      const p = plats[i];
      if (p.kind === 'MOVING' || p.kind === 'TEMPORARY') continue;
      if (p.kind === 'REST' && pickupCount < 4) {
        this.collectibles.pickups.push({
          id: this.collectibles.nextId++,
          type: PowerUpType.DOUBLE_SCORE, // Acts as 2X JUMP OVERDRIVE orb in Lava Rise
          x: p.baseX,
          y: p.baseY,
          z: p.baseZ,
          radius: 1.7,
          age: 0,
          maxAge: 999,
          bobPhase: pickupCount * 1.1,
        });
        pickupCount++;
      } else if (i % 3 === 0 && coinCount < 22) {
        this.collectibles.coins.push({
          id: this.collectibles.nextId++,
          x: p.baseX,
          y: p.baseY,
          z: p.baseZ,
          radius: 1.35,
          value: 1,
          age: 0,
          maxAge: 999,
          spinPhase: coinCount * 0.7,
          magnetized: false,
        });
        coinCount++;
      }
    }
  }

  private setupLevel(levelNum: number, preservePlayerStats: boolean): void {
    const isPersonal = this.gameMode === GameMode.PERSONAL_SECTOR;
    const personalCfg = isPersonal ? getPersonalSectorConfig(this.personalSectorLevel) : null;
    const isEnergyCoreLaser =
      isPersonal && personalCfg?.sectorId === PersonalSectorId.ENERGY_CORE;
    const isLavaRise =
      isPersonal && personalCfg?.sectorId === PersonalSectorId.LAVA_RISE;

    this.arena.radius = isLavaRise
      ? LAVA_TOWER_RADIUS
      : isEnergyCoreLaser
      ? ENERGY_CORE_ARENA_RADIUS
      : ARENA_RADIUS;
    this.levelDuration = personalCfg ? personalCfg.durationSeconds : getLevelDuration(levelNum);
    this.timeRemaining = this.levelDuration;
    this.levelStartScore = this.score;
    this.levelCoins = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.damageFlash = 0;
    this.corePulseKick = 0;

    resetBombSystem(this.bombs);
    if (isEnergyCoreLaser || isLavaRise) {
      // Energy Core (Laser Survival) and Lava Rise (Vertical Tower) use standalone custom systems
      this.hazards.hazards.length = 0;
      this.hazards.activeWarningCount = 0;
    } else {
      resetHazardSystemForMode(
        this.hazards,
        this.gameMode,
        personalCfg ? personalCfg.sectorId : null
      );
    }
    resetCollectiblesForLevel(this.collectibles, false);
    this.recentExplosions.length = 0;
    this.particles.clear();

    if (preservePlayerStats) {
      resetPlayerPositionForLevel(this.player, this.arena);
      this.player.shieldActive = false;
    }

    if (isLavaRise) {
      positionPlayerForLavaRiseSpawn(this.player);
      resetLavaRiseSystem(
        this.lavaSystem,
        true,
        this.personalSectorSave.selectedLavaRiseLevel,
        undefined,
        this.personalSectorSave.lavaRiseXp
      );
      this.seedLavaRiseCollectibles();
      this.lastSectorId = getArenaZone(this.player.x, this.player.z).id;
      return;
    }

    this.player.groundY = 0;
    this.player.isClimbingLadder = false;
    this.player.doubleJumpReady = false;

    if (isEnergyCoreLaser) {
      // Spawn player on the Outer Ring facing the Central Energy Core Reactor
      this.player.x = 0;
      this.player.z = 86;
      this.player.y = 0;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.yaw = 0;
      this.player.facingX = 0;
      this.player.facingZ = -1;
      resetLaserSurvivalSystem(this.laserSystem, this.player.x, this.player.z, true);
    }

    this.lastSectorId = getArenaZone(this.player.x, this.player.z).id;

    // Seed 8 initial neon coins across the circular arena
    for (let i = 0; i < 8; i++) {
      spawnCoin(this.collectibles, this.arena, this.player.x, this.player.z);
    }

    if (!isEnergyCoreLaser) {
      // Seed immediate opening bombs across the arena in classic & non-laser modes
      const openingDiff = isPersonal
        ? getPersonalSectorDifficulty(this.personalSectorLevel, 0)
        : getLevelDifficulty(levelNum, 0);
      spawnBomb(this.bombs, this.arena, openingDiff, this.player.x, this.player.z, undefined, Math.random, 'near');
      spawnBomb(this.bombs, this.arena, openingDiff, this.player.x, this.player.z, undefined, Math.random, 'arena');
      spawnBomb(this.bombs, this.arena, openingDiff, this.player.x, this.player.z, undefined, Math.random, 'arena');
      spawnBomb(this.bombs, this.arena, openingDiff, this.player.x, this.player.z, undefined, Math.random, 'arena');
      spawnBomb(this.bombs, this.arena, openingDiff, this.player.x, this.player.z, undefined, Math.random, 'arena');
    }
  }

  private blurActiveElement(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      active.blur();
    }
  }

  private showBanner(text: string, color: string, duration = 1.6): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  private getInputVector(): Vector2 {
    let kx = 0;
    let ky = 0;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) kx -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) kx += 1;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) ky -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) ky += 1;

    if (kx !== 0 || ky !== 0) {
      return { x: kx, y: ky };
    }
    return this.joystickVector;
  }

  // --- Central Frame Loop (with Software WebGL pacing) ---

  private pausedNeedsRender = true;

  private scheduleNextFrame(): void {
    if (this.disposed || this.loopScheduled || this.pageHidden) return;
    this.loopScheduled = true;
    if (this.renderer.isSoftwareGl) {
      this.renderer.afterDraw(() => this.loop(performance.now()));
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  private loop = (timestamp: number): void => {
    this.loopScheduled = false;
    if (this.disposed || this.pageHidden) return;

    // Optional FPS target frame pacing on real GPU devices (keeps 30/45 FPS smooth and cool on tablets)
    if (
      !this.renderer.isSoftwareGl &&
      this.state !== GameState.PAUSED &&
      this.effectiveGraphics.targetFps < 60
    ) {
      const minIntervalMs = 1000 / this.effectiveGraphics.targetFps - 1.5;
      if (timestamp - this.lastRenderTimestamp < minIntervalMs) {
        this.scheduleNextFrame();
        return;
      }
    }

    const frameElapsedMs = Math.max(0, timestamp - this.lastRenderTimestamp);
    this.lastRenderTimestamp = timestamp;
    const rawDt = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    if (this.state === GameState.PAUSED) {
      if (this.pausedNeedsRender) {
        this.renderFrame(0);
        this.syncBodyAttributes();
        this.pausedNeedsRender = false;
      }
      this.scheduleNextFrame();
      return;
    }

    this.pausedNeedsRender = true;
    this.elapsedTime += dt;

    if (frameElapsedMs > 0) {
      this.perfMonitor.recordFrame(frameElapsedMs);
    }

    // Evaluate real-time adaptive performance every ~500ms during active gameplay on hardware WebGL
    const evalElapsedMs = timestamp - this.lastPerfEvalMs;
    if (evalElapsedMs >= 500) {
      this.lastPerfEvalMs = timestamp;
      if (this.state === GameState.PLAYING && !this.renderer.isSoftwareGl) {
        const decision = this.perfMonitor.evaluate({
          nowMs: timestamp,
          elapsedEvalMs: evalElapsedMs,
          isAutoMode: this.graphicsSettings.mode === 'AUTO',
          currentProfile: this.activeProfile,
          maxAutoProfile: this.deviceCapabilities.recommendedProfile,
          currentRenderScale: this.effectiveGraphics.renderScale,
          targetFps: this.effectiveGraphics.targetFps,
          allowRenderScaleAdjust: this.graphicsSettings.renderScaleOverride === 'AUTO',
        });
        if (decision.changed) {
          this.activeProfile = decision.nextProfile;
          this.dynamicRenderScale = decision.nextRenderScale;
          this.applyResolvedGraphicsConfig(false);
          this.syncBodyAttributes();
          this.emitHud();
        } else if (decision.manualPerformanceWarning !== this.lastManualWarningState) {
          this.lastManualWarningState = decision.manualPerformanceWarning;
          this.emitHud();
        }
      }
    }

    if (this.state === GameState.READY) {
      // Smoothly damp menu pointer parallax & gentle idling robot animation on the live 3D circular arena
      const pLerp = 1 - Math.exp(-6.5 * dt);
      this.menuParallaxX += (this.menuParallaxTargetX - this.menuParallaxX) * pLerp;
      this.menuParallaxY += (this.menuParallaxTargetY - this.menuParallaxY) * pLerp;

      this.player.idleTime += dt;
      this.player.blinkTimer -= dt;
      if (this.player.isBlinking && this.player.blinkTimer <= 0) {
        this.player.isBlinking = false;
        this.player.blinkTimer = 2.6;
      } else if (!this.player.isBlinking && this.player.blinkTimer <= 0) {
        this.player.isBlinking = true;
        this.player.blinkTimer = 0.13;
      }
      for (let i = 0; i < this.collectibles.coins.length; i++) {
        this.collectibles.coins[i].spinPhase += dt * 3.5;
      }
      if (this.resolveActiveWorldTheme() === 'ENERGY_CORE') {
        for (let i = 0; i < this.laserSystem.beams.length; i++) {
          const b = this.laserSystem.beams[i];
          b.angle += b.angularSpeed * dt * 0.65;
          const cos = Math.cos(b.angle);
          const sin = Math.sin(b.angle);
          b.x1 = b.pivotX + cos * b.radialStart;
          b.z1 = b.pivotZ + sin * b.radialStart;
          b.x2 = b.pivotX + cos * (b.radialStart + b.length);
          b.z2 = b.pivotZ + sin * (b.radialStart + b.length);
        }
      }
      this.particles.update(dt);
    } else if (this.state === GameState.PLAYING) {
      this.stepGameplay(dt);
    } else if (this.state === GameState.LEVEL_COMPLETE || this.state === GameState.GAME_OVER) {
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
      this.particles.update(dt);
    }

    this.renderFrame(dt);
    if (this.graphicsSettings.showPerformanceMonitor) {
      this.perfHudAccumulator += dt;
      if (this.perfHudAccumulator >= 0.5) {
        this.perfHudAccumulator = 0;
        this.emitHud();
      }
    }
    if (this.state === GameState.READY) {
      this.syncBodyAttributes();
    }
    this.scheduleNextFrame();
  };

  private stepGameplay(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 2.1);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.corePulseKick = Math.max(0, this.corePulseKick - dt * 3.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.emitHud();
      }
    }

    this.particles.setCullOrigin(this.player.x, this.player.z);
    this.particles.update(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const isPersonal = this.gameMode === GameMode.PERSONAL_SECTOR;
    const personalCfg = isPersonal ? getPersonalSectorConfig(this.personalSectorLevel) : null;
    const isEnergyCoreLaser =
      isPersonal && personalCfg?.sectorId === PersonalSectorId.ENERGY_CORE;
    const isLavaRise =
      isPersonal && personalCfg?.sectorId === PersonalSectorId.LAVA_RISE;

    // 1. Countdown Timer (begins after the 3-2-1 pre-round countdown in Energy Core & Lava Rise)
    const countdownFrozen =
      (isEnergyCoreLaser && this.laserSystem.countdownRemaining > 0) ||
      (isLavaRise && this.lavaSystem.countdownRemaining > 0);
    if (!countdownFrozen) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        if (isLavaRise) {
          this.lavaSystem.victoryTriggered = true;
        }
        this.triggerLevelComplete();
        return;
      }
    }

    const elapsedProgress = 1 - this.timeRemaining / Math.max(1, this.levelDuration);
    const difficulty = isPersonal
      ? getPersonalSectorDifficulty(this.personalSectorLevel, elapsedProgress)
      : getLevelDifficulty(this.level, elapsedProgress);

    const speedBoostActive = isPowerUpActive(this.collectibles, PowerUpType.SPEED);
    const slowMotionActive = isPowerUpActive(this.collectibles, PowerUpType.SLOW_MOTION);
    const freezeActive = isPowerUpActive(this.collectibles, PowerUpType.FREEZE);
    const doubleScoreActive = isPowerUpActive(this.collectibles, PowerUpType.DOUBLE_SCORE);

    // 2. Dodge Combo decay + Survival score tick (scaled by Combo & Double Score)
    updateComboState(this.combo, dt);
    if (!countdownFrozen) {
      const survivalGain = calculateScoreAward(
        SURVIVAL_SCORE_PER_SECOND * dt,
        isLavaRise ? false : doubleScoreActive,
        this.combo.multiplier
      );
      this.scoreFraction += survivalGain;
      if (this.scoreFraction >= 1) {
        const whole = Math.floor(this.scoreFraction);
        this.score += whole;
        this.scoreFraction -= whole;
      }
    }

    // 3. Camera-Relative Player Movement (Dedicated Vertical Tower Parkour for Lava Rise vs Circular Arena)
    const rawInput = this.getInputVector();
    const worldInput = projectInputToCameraXZ(rawInput, this.renderer.getCameraYaw());

    if (isLavaRise && personalCfg) {
      const lavaEvents = stepLavaRiseSystem(
        this.lavaSystem,
        this.player,
        worldInput,
        rawInput,
        dt,
        {
          doubleJumpOverdriveActive: doubleScoreActive,
        }
      );

      if (lavaEvents.xpGained > 0) {
        this.personalSectorSave.lavaRiseXp = this.lavaSystem.xp;
      }

      if (lavaEvents.doubleJumpLeveledUp !== null) {
        const stats = computeDoubleJumpStats(this.lavaSystem.xp);
        this.personalSectorSave.lavaRiseXp = this.lavaSystem.xp;
        this.savePersonalSectorProgress();
        this.audio.playPowerUp(PowerUpType.DOUBLE_SCORE);
        this.showBanner(
          `2X JUMP UPGRADED · LV.${stats.level} ${stats.title} (${Math.round(stats.velocityMultiplier * 100)}%)!`,
          stats.accentColor,
          2.0
        );
        this.emitHud();
      }

      if (lavaEvents.countdownTicked !== null) {
        this.audio.playUiClick();
        if (lavaEvents.countdownTicked === 0) {
          this.showBanner(
            `CLIMB! LVL 0${this.lavaSystem.lavaLevelId} · ${this.lavaSystem.lavaLevelName}`,
            getLavaRiseLevelConfig(this.lavaSystem.lavaLevelId).accentColor,
            1.65
          );
        }
        this.syncBodyAttributes();
        this.emitHud();
      }

      if (lavaEvents.zoneChanged) {
        this.showBanner(
          lavaEvents.zoneChanged.name,
          lavaEvents.zoneChanged.accentColor,
          1.65
        );
        this.emitHud();
      }

      if (lavaEvents.checkpointReachedNow) {
        this.currentPersonalSectorCheckpointAwarded = true;
        this.score += 250;
        this.personalSectorSave.sectors[personalCfg.sectorId].checkpointReached = true;
        this.savePersonalSectorProgress();
        this.showBanner('50% TOWER CHECKPOINT! +250 PTS', '#FACC15', 1.85);
        this.emitHud();
      }

      if (lavaEvents.grabbedLadder || lavaEvents.toppedOutLadder) {
        this.audio.playUiClick();
      }

      if (lavaEvents.temporaryTriggered) {
        this.audio.playHazardWarning(0, 0.35);
      }

      if (lavaEvents.eliminated) {
        this.player.hp = 0;
        this.particles.emitBurst(
          this.player.x,
          this.player.y + 0.6,
          this.player.z,
          26,
          PALETTE_LAVA_DEATH,
          10,
          24,
          0.48,
          0.9,
          0.65,
          14
        );
        this.triggerGameOver();
        return;
      }
    } else {
      updatePlayer(this.player, worldInput, dt, this.arena, speedBoostActive);
    }

    if (isLavaRise) {
      // Lava Rise handles vertical zones & checkpoints inside stepLavaRiseSystem above
    } else if (isEnergyCoreLaser) {
      // Smoothly slide around the central Energy Core reactor pedestal socket (r = 8.2)
      resolveEnergyCorePedestalCollision(this.player);
    } else if (isPersonal && personalCfg) {
      // Industrial Zone Conveyor Belt drift force when grounded
      if (this.player.isGrounded && personalCfg.sectorId === PersonalSectorId.INDUSTRIAL_ZONE) {
        const conv = computePersonalSectorConveyorForce(
          personalCfg.sectorId,
          this.player.x,
          this.player.z
        );
        if (conv.onConveyor) {
          this.player.x += conv.vx * dt;
          this.player.z += conv.vz * dt;
          const dist = Math.hypot(this.player.x, this.player.z);
          const maxR = Math.max(0.1, this.arena.radius - this.player.radius);
          if (dist > maxR) {
            const s = maxR / dist;
            this.player.x *= s;
            this.player.z *= s;
          }
        }
      }

      // Personal Sector 4-Stage & Checkpoint Progression
      const stageStatus = getPersonalSectorStage(elapsedProgress);
      if (stageStatus.stageIndex !== this.currentPersonalSectorStageIndex) {
        this.currentPersonalSectorStageIndex = stageStatus.stageIndex;
        if (stageStatus.stageIndex === 3 && !this.currentPersonalSectorCheckpointAwarded) {
          this.currentPersonalSectorCheckpointAwarded = true;
          this.score += 250;
          this.personalSectorSave.sectors[personalCfg.sectorId].checkpointReached = true;
          this.savePersonalSectorProgress();
          this.showBanner('CHECKPOINT REACHED! +250 PTS · MAIN CHALLENGE', '#00F5D4', 1.8);
        } else {
          this.showBanner(stageStatus.stageLabel, personalCfg.accentColor, 1.4);
        }
      }
    } else {
      const currentZone = getArenaZone(this.player.x, this.player.z);
      if (currentZone.id !== this.lastSectorId) {
        this.lastSectorId = currentZone.id;
        if (!this.bannerText) {
          this.showBanner(currentZone.name, currentZone.color, 0.95);
        }
      }
    }

    if (this.player.dashTimer > 0) {
      // Vivid neon energy trail streaming behind the dashing robot
      for (let t = 0; t < 3; t++) {
        this.particles.emit(
          this.player.x - this.player.dashDirX * (0.7 + t * 0.45) + (Math.random() - 0.5) * 0.7,
          this.player.y + 0.8 + Math.random() * 0.9,
          this.player.z - this.player.dashDirZ * (0.7 + t * 0.45) + (Math.random() - 0.5) * 0.7,
          -this.player.dashDirX * (8 + Math.random() * 8) + (Math.random() - 0.5) * 3,
          0.6 + Math.random() * 1.4,
          -this.player.dashDirZ * (8 + Math.random() * 8) + (Math.random() - 0.5) * 3,
          0.55 + Math.random() * 0.25,
          t === 0 ? '#00F5D4' : t === 1 ? '#38BDF8' : '#C084FC',
          0.26,
          0.9,
          3
        );
      }
    } else if (this.player.thrusterPower > 0.3 && Math.random() < (speedBoostActive ? 0.78 : 0.36)) {
      this.particles.emit(
        this.player.x - this.player.facingX * 0.9 + (Math.random() - 0.5) * 0.5,
        this.player.y + 1.0 + Math.random() * 0.3,
        this.player.z - this.player.facingZ * 0.9 + (Math.random() - 0.5) * 0.5,
        -this.player.vx * 0.25 + (Math.random() - 0.5) * 3,
        1.2 + Math.random() * 1.5,
        -this.player.vz * 0.25 + (Math.random() - 0.5) * 3,
        speedBoostActive ? 0.65 : 0.45,
        speedBoostActive ? '#38BDF8' : '#00E5FF',
        0.28,
        0.92,
        4
      );
    }

    const camYaw = this.renderer.getCameraYaw();

    // 4. Mode-Specific Hazard Simulation: Lava Rise (no bombs/lasers) vs Dedicated Laser Survival vs Bombs + Sector Hazards
    if (isLavaRise) {
      // Rising lava & parkour hazards are handled inside stepLavaRiseSystem
    } else if (isEnergyCoreLaser && personalCfg) {
      const laserEvents = updateLaserSurvivalSystem(
        this.laserSystem,
        dt,
        this.player,
        this.levelDuration,
        { slowMotionActive, freezeActive }
      );

      if (laserEvents.countdownTicked !== null) {
        this.audio.playUiClick();
        if (laserEvents.countdownTicked === 0) {
          this.showBanner('LASER SURVIVAL ACTIVE — DODGE & JUMP THE BEAMS!', '#00E5FF', 1.45);
        }
        this.emitHud();
      }

      if (laserEvents.phaseChanged) {
        const p = laserEvents.phaseChanged;
        if (p.phaseIndex === 4 && !this.currentPersonalSectorCheckpointAwarded) {
          this.currentPersonalSectorCheckpointAwarded = true;
          this.score += 250;
          this.personalSectorSave.sectors[personalCfg.sectorId].checkpointReached = true;
          this.savePersonalSectorProgress();
          this.showBanner(
            `CHECKPOINT REACHED! +250 PTS · ${p.phaseName}`,
            '#00F5D4',
            1.8
          );
        } else {
          this.showBanner(`${p.phaseName} · DANGER: ${p.dangerLevel}`, p.dangerColor, 1.55);
        }
        this.emitHud();
      }

      for (let i = 0; i < laserEvents.warningStarted.length; i++) {
        const b = laserEvents.warningStarted[i];
        const sp = computeSpatialAudioParams(b.x1, b.z1, this.player.x, this.player.z, camYaw, 105);
        this.audio.playHazardWarning(sp.pan, Math.max(0.22, sp.gain));
      }

      for (let i = 0; i < laserEvents.activated.length; i++) {
        const b = laserEvents.activated[i];
        const sp = computeSpatialAudioParams(b.x1, b.z1, this.player.x, this.player.z, camYaw, 115);
        this.audio.playHazardActivate(true, sp.pan, Math.max(0.25, sp.gain));
        this.corePulseKick = 0.52;
        this.trauma = Math.min(1, this.trauma + 0.14);
      }

      for (let i = 0; i < laserEvents.hits.length; i++) {
        const hit = laserEvents.hits[i];
        this.particles.emitBurst(
          hit.hitX,
          this.player.y + 1.0,
          hit.hitZ,
          16,
          [hit.beam.color, '#FFFFFF', '#FF2E63'],
          9,
          22,
          0.35,
          0.68,
          0.4,
          14
        );
        this.handlePlayerHit(hit.damage, hit.hitX, hit.hitZ, false);
        if (this.state !== GameState.PLAYING) return;
        this.showBanner(hit.label, hit.beam.color, 1.0);
      }
    } else {
      // Classic Bombs, Explosions & Sector Hazards
      const bombEvents = updateBombSystem(
        this.bombs,
        dt,
        this.arena,
        difficulty,
        this.player.x,
        this.player.z,
        {
          slowMotionActive,
          freezeActive,
          anchorVx: this.player.vx,
          anchorVz: this.player.vz,
        }
      );

      for (const spawnedBomb of bombEvents.spawned) {
        const sp = computeSpatialAudioParams(
          spawnedBomb.x,
          spawnedBomb.z,
          this.player.x,
          this.player.z,
          camYaw,
          92
        );
        if (sp.gain > 0.08) {
          this.audio.playBombFall(spawnedBomb.type, sp.pan, sp.gain);
        }
      }

      for (const { bomb: tickingBomb, urgency } of bombEvents.ticked) {
        const sp = computeSpatialAudioParams(
          tickingBomb.x,
          tickingBomb.z,
          this.player.x,
          this.player.z,
          camYaw,
          64
        );
        if (sp.gain > 0.1) {
          this.audio.playBombTick(urgency, sp.pan, sp.gain);
        }
      }

      for (const { bomb, explosion } of bombEvents.detonated) {
        this.onExplosionCreated(bomb.type, explosion.x, explosion.z);
      }

      // 4b. Reusable 5-Sector Environmental Hazards & Central Core Bomb Clusters
      const hazardEvents = updateHazardSystem(
        this.hazards,
        dt,
        this.player,
        this.level,
        elapsedProgress,
        { slowMotionActive, freezeActive }
      );

      if (hazardEvents.triggerCoreBombCluster) {
        const cluster = spawnCoreBombCluster(this.bombs, this.arena, difficulty);
        if (cluster.length > 0 && Math.hypot(this.player.x, this.player.z) < 48) {
          this.showBanner('CORE SALVO INCOMING!', '#00E5FF', 1.15);
        }
      }

      for (let i = 0; i < hazardEvents.warningStarted.length; i++) {
        const h = hazardEvents.warningStarted[i];
        const sp = computeSpatialAudioParams(h.x, h.z, this.player.x, this.player.z, camYaw, 84);
        if (sp.gain > 0.14) {
          this.audio.playHazardWarning(sp.pan, sp.gain);
        }
      }

      for (let i = 0; i < hazardEvents.activated.length; i++) {
        const h = hazardEvents.activated[i];
        const sp = computeSpatialAudioParams(h.x, h.z, this.player.x, this.player.z, camYaw, 96);
        if (sp.gain > 0.12) {
          const isEnergy =
            h.kind === HazardKind.CORE_SHOCKWAVE ||
            h.kind === HazardKind.OUTER_ENERGY_BARRIER ||
            h.kind === HazardKind.LASER_SCAN_BEAM ||
            h.kind === HazardKind.VOLT_ARC_COIL;
          this.audio.playHazardActivate(isEnergy, sp.pan, sp.gain);
        }
        if (
          h.kind === HazardKind.CORE_SHOCKWAVE &&
          Math.hypot(this.player.x, this.player.z) < 62
        ) {
          this.corePulseKick = 0.85;
          this.trauma = Math.min(1, this.trauma + 0.16);
        }
      }

      for (let i = 0; i < hazardEvents.hits.length; i++) {
        const hit = hazardEvents.hits[i];
        this.handlePlayerHit(hit.damage, hit.sourceX, hit.sourceZ, hit.isDot);
        if (this.state !== GameState.PLAYING) return;
        if (hit.label) {
          this.showBanner(hit.label, hit.hazard.color, 0.95);
        }
      }
    }

    // 5. Direct 3D Bomb-to-Player Collisions (true vertical bounds with player.y — no jump immunity!)
    const robotHeight = 3.1;
    const robotBottom = this.player.y;
    const robotTop = this.player.y + robotHeight;
    for (let i = this.bombs.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs.bombs[i];
      if (bomb.y - bomb.radius > robotTop || bomb.y + bomb.radius < robotBottom) continue;
      if (
        circlesOverlap(
          bomb.x,
          bomb.z,
          bomb.radius * 0.92,
          this.player.x,
          this.player.z,
          this.player.radius * 0.9
        )
      ) {
        const explosion = detonateBomb(this.bombs, bomb);
        this.bombs.bombs.splice(i, 1);
        releaseBombEntity(this.bombs, bomb);
        this.onExplosionCreated(bomb.type, explosion.x, explosion.z);
        // Prevent double damage from same-frame blast radius & never award a dodge combo
        explosion.hasDamagedPlayer = true;
        explosion.dodgeEvaluated = true;
        this.handlePlayerHit(bomb.damage, bomb.x, bomb.z, false);
        if (this.state !== GameState.PLAYING) return;
      }
    }

    // 6. Explosion Radius Detection (single hit per explosion; ground-footprint XZ check so jumping gives NO immunity)
    for (let i = 0; i < this.bombs.explosions.length; i++) {
      const exp = this.bombs.explosions[i];
      if (checkExplosionHitsPlayer(exp, this.player.x, this.player.z, this.player.radius)) {
        exp.hasDamagedPlayer = true;
        exp.dodgeEvaluated = true;
        this.handlePlayerHit(exp.damage, exp.x, exp.z, false);
        if (this.state !== GameState.PLAYING) return;
      }
    }

    // 6b. Evaluate Consecutive Successful Dodges once an explosion finishes its active hazard window
    for (let i = 0; i < this.bombs.explosions.length; i++) {
      const exp = this.bombs.explosions[i];
      if (exp.dodgeEvaluated || exp.hasDamagedPlayer) continue;
      if (exp.age >= exp.activeDamageDuration) {
        exp.dodgeEvaluated = true;
        const dist = Math.hypot(exp.x - this.player.x, exp.z - this.player.z);
        if (dist <= exp.maxRadius + DODGE_ENGAGEMENT_MARGIN) {
          const dodge = registerDodgeCombo(this.combo, doubleScoreActive);
          this.score += dodge.awardedPoints;
          this.audio.playComboDodge(dodge.newCount);
          if (dodge.tierUp) {
            this.showBanner(
              `DODGE COMBO x${dodge.multiplier.toFixed(1)}! +${dodge.awardedPoints}`,
              dodge.multiplier >= 3 ? '#FACC15' : '#00F5D4',
              1.15
            );
          }
          this.particles.emitBurst(
            this.player.x,
            this.player.y + 1.8,
            this.player.z,
            6,
            PALETTE_DODGE,
            4,
            11,
            0.25,
            0.46,
            0.26,
            8
          );
          this.syncBodyAttributes();
          this.emitHud();
        }
      }
    }

    // 7. Toxic Area Damage Over Time (toxic fumes rise well above jump arc — no jump immunity)
    for (let i = 0; i < this.bombs.toxicZones.length; i++) {
      const zone = this.bombs.toxicZones[i];
      if (
        zone.tickCooldown <= 0 &&
        circlesOverlap(zone.x, zone.z, zone.radius * 0.9, this.player.x, this.player.z, this.player.radius)
      ) {
        zone.tickCooldown = zone.tickInterval;
        this.handlePlayerHit(zone.damagePerTick, zone.x, zone.z, true);
        if (this.state !== GameState.PLAYING) return;
      }
    }

    // 8. Coins & Power-Up Pickups
    if (isLavaRise) {
      // Tick active power-up durations & coin/pickup animations without spawning ground-plane arena items
      for (const [type, effect] of this.collectibles.activeEffects.entries()) {
        effect.remaining -= dt;
        if (effect.remaining <= 0) {
          this.collectibles.activeEffects.delete(type);
          if (type === PowerUpType.SHIELD) {
            this.player.shieldActive = false;
          }
        }
      }
      for (let i = 0; i < this.collectibles.coins.length; i++) {
        this.collectibles.coins[i].spinPhase += dt * 4.2;
      }
      for (let i = 0; i < this.collectibles.pickups.length; i++) {
        this.collectibles.pickups[i].bobPhase += dt * 3.4;
      }
    } else {
      updateCollectibles(this.collectibles, this.player, dt, this.arena);
    }

    for (let i = this.collectibles.coins.length - 1; i >= 0; i--) {
      const coin = this.collectibles.coins[i];
      if (Math.abs((coin.y ?? 0) - this.player.y) > 3.8) continue;
      if (
        circlesOverlap(
          coin.x,
          coin.z,
          coin.radius + 0.65,
          this.player.x,
          this.player.z,
          this.player.radius
        )
      ) {
        const cx = coin.x;
        const cy = (coin.y ?? 0) + 1.4;
        const cz = coin.z;
        const val = coin.value;
        this.collectibles.coins.splice(i, 1);
        releaseCoinEntity(this.collectibles, coin);
        this.coins += val;
        this.levelCoins += val;
        const pts = calculateCoinScore(
          isLavaRise ? false : doubleScoreActive,
          this.combo.multiplier
        );
        this.score += pts;
        if (isLavaRise) {
          const xpRes = awardLavaRiseXp(this.lavaSystem, 10);
          this.personalSectorSave.lavaRiseXp = this.lavaSystem.xp;
          if (xpRes.leveledUpTo !== null) {
            this.showBanner(
              `DOUBLE JUMP LV.${xpRes.stats.level} (${xpRes.stats.title}) UNLOCKED!`,
              '#FACC15',
              1.6
            );
          }
        }
        this.audio.playCoin();
        this.particles.emitBurst(
          cx,
          cy,
          cz,
          9,
          PALETTE_COIN,
          6,
          14,
          0.34,
          0.62,
          0.36,
          14
        );
        this.emitHud();
      }
    }

    for (let i = this.collectibles.pickups.length - 1; i >= 0; i--) {
      const pickup = this.collectibles.pickups[i];
      if (Math.abs((pickup.y ?? 0) - this.player.y) > 4.2) continue;
      if (
        circlesOverlap(
          pickup.x,
          pickup.z,
          pickup.radius + 0.6,
          this.player.x,
          this.player.z,
          this.player.radius
        )
      ) {
        const px = pickup.x;
        const py = (pickup.y ?? 0) + 1.8;
        const pz = pickup.z;
        const pType = pickup.type;
        this.collectibles.pickups.splice(i, 1);
        releasePowerUpPickup(this.collectibles, pickup);
        // Strictly block SPEED ability activation in Lava Rise
        if (isLavaRise && pType === PowerUpType.SPEED) {
          continue;
        }
        const result = activatePowerUp(this.collectibles, this.player, pType);
        const spec = POWERUP_SPECS[pType];
        const pts = calculateScoreAward(
          result.bonusPoints,
          isLavaRise ? false : doubleScoreActive,
          this.combo.multiplier
        );
        this.score += Math.round(pts);
        this.audio.playPowerUp(pType);
        this.particles.emitBurst(
          px,
          py,
          pz,
          16,
          [spec.color, spec.secondaryColor, '#FFFFFF'],
          8,
          20,
          0.42,
          0.8,
          0.44,
          12
        );
        const bannerLabel =
          isLavaRise && pType === PowerUpType.DOUBLE_SCORE
            ? '2X DOUBLE JUMP OVERDRIVE!'
            : result.label;
        this.showBanner(bannerLabel, spec.color, 1.35);
        this.emitHud();
      }
    }

    // 9. Update Adaptive Background Music Mood smoothly based on live combat intensity
    const cutoff = this.elapsedTime - 1.45;
    while (this.recentExplosions.length > 0 && this.recentExplosions[0] < cutoff) {
      this.recentExplosions.shift();
    }
    let nearbyWarningBombs = 0;
    for (let i = 0; i < this.bombs.bombs.length; i++) {
      const b = this.bombs.bombs[i];
      const d = Math.hypot(b.x - this.player.x, b.z - this.player.z);
      if (d < 46 && b.y < b.spawnHeight * 0.62) {
        nearbyWarningBombs++;
      }
    }
    const lavaCloseDanger =
      isLavaRise &&
      this.lavaSystem.countdownRemaining <= 0 &&
      this.player.y - this.lavaSystem.lavaHeight <= 11;
    const nextMood = selectAdaptiveMusicMood({
      gameState: this.state,
      level: this.level,
      timeRemaining: this.timeRemaining,
      levelDuration: this.levelDuration,
      nearbyWarningBombs,
      activeHazardWarnings: this.hazards.activeWarningCount,
      recentExplosionCount: this.recentExplosions.length,
      activeExplosions: this.bombs.explosions.length,
      lowHealth: isLowHealth(this.player.hp) || lavaCloseDanger,
    });
    this.audio.setMood(nextMood);

    // 10. Throttled HUD + Radar updates (~6.6 Hz continuous tick to keep React lightweight on tablets)
    const hudInterval = 0.15;
    this.hudEmitAccumulator += dt;
    if (this.hudEmitAccumulator >= hudInterval) {
      this.hudEmitAccumulator = 0;
      this.syncBodyAttributes();
      this.emitHud();
    }
  }

  private onExplosionCreated(type: keyof typeof BOMB_SPECS, x: number, z: number): void {
    const spec = BOMB_SPECS[type];
    this.recentExplosions.push(this.elapsedTime);
    // Count recent blasts within 0.72s for satisfying Chain Explosion harmonic synthesis
    let chainCount = 0;
    for (let i = this.recentExplosions.length - 1; i >= 0; i--) {
      if (this.elapsedTime - this.recentExplosions[i] <= 0.72) {
        chainCount++;
      } else {
        break;
      }
    }

    const sp = computeSpatialAudioParams(
      x,
      z,
      this.player.x,
      this.player.z,
      this.renderer.getCameraYaw(),
      184
    );

    if (sp.gain > 0.05) {
      this.audio.playExplosion(type, {
        pan: sp.pan,
        gain: sp.gain,
        echoSend: sp.echoSend,
        chainCount,
      });
    }
    this.trauma = Math.min(1, this.trauma + spec.shakeTrauma * 0.65 * Math.max(0.14, sp.gain));
    this.renderer.flashExplosionLight(
      x,
      z,
      spec.primaryColor,
      type === 'MEGA' ? 95 : type === 'HEAVY' ? 75 : 55
    );

    const count = type === 'MEGA' ? 28 : type === 'HEAVY' ? 22 : 14;
    this.particles.emitBurst(
      x,
      0.8,
      z,
      count,
      [spec.primaryColor, spec.secondaryColor, '#FFF7ED'],
      8,
      type === 'MEGA' ? 32 : 22,
      0.45,
      type === 'MEGA' ? 1.1 : 0.8,
      0.56,
      20
    );
  }

  private handlePlayerHit(
    damage: number,
    sourceX: number,
    sourceZ: number,
    isToxicDot: boolean
  ): void {
    const outcome = applyPlayerDamage(this.player, damage, { isToxicDot });

    if (outcome.type === 'IGNORED_INVULN') return;

    if (outcome.type === 'BLOCKED_SHIELD') {
      clearShieldEffect(this.collectibles, this.player);
      this.renderer.triggerShieldRipple();
      this.audio.playShieldBlock();
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.hitstopTimer = 0.02;
      this.particles.emitBurst(
        this.player.x,
        1.6,
        this.player.z,
        15,
        PALETTE_SHIELD,
        10,
        22,
        0.38,
        0.72,
        0.44,
        12
      );
      this.showBanner('SHIELD BLOCKED!', '#00F5D4', 1.05);
      this.emitHud();
      return;
    }

    if (outcome.type === 'DAMAGED') {
      resetComboState(this.combo);
      this.audio.playDamage();
      this.damageFlash = isToxicDot ? 0.42 : 0.85;
      this.trauma = Math.min(1, this.trauma + (isToxicDot ? 0.25 : 0.55));
      if (!isToxicDot) {
        this.hitstopTimer = 0.024;
        applyKnockback(this.player, sourceX, sourceZ, 26);
      }
      this.particles.emitBurst(
        this.player.x,
        1.5,
        this.player.z,
        isToxicDot ? 7 : 14,
        isToxicDot ? PALETTE_TOXIC_HIT : PALETTE_DAMAGE_HIT,
        8,
        20,
        0.36,
        0.7,
        0.42,
        16
      );
      this.syncBodyAttributes();
      this.emitHud();
      return;
    }

    if (outcome.type === 'LETHAL') {
      resetComboState(this.combo);
      this.triggerGameOver();
    }
  }

  private triggerLevelComplete(): void {
    this.state = GameState.LEVEL_COMPLETE;
    this.exitPointerLock();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.audio.setGameState(GameState.LEVEL_COMPLETE);
    this.audio.setMood(MusicMood.VICTORY);
    this.audio.playLevelComplete();

    const survivalBonus = calculateLevelBonus(this.level, this.player.hp);
    this.score += survivalBonus;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }

    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      const cfg = getPersonalSectorConfig(this.personalSectorLevel);
      const sectorProg = this.personalSectorSave.sectors[cfg.sectorId];
      sectorProg.completed = true;
      sectorProg.checkpointReached = true;
      sectorProg.bestScore = Math.max(sectorProg.bestScore, Math.round(this.score));
      sectorProg.bestTimeSeconds =
        sectorProg.bestTimeSeconds === null
          ? cfg.durationSeconds
          : Math.min(sectorProg.bestTimeSeconds, cfg.durationSeconds);

      const isLavaRise = cfg.sectorId === PersonalSectorId.LAVA_RISE;
      let lavaXpBonus = 0;
      if (isLavaRise) {
        const clearXp = 100 + this.lavaSystem.lavaLevelId * 25;
        const xpRes = awardLavaRiseXp(this.lavaSystem, clearXp);
        lavaXpBonus = xpRes.xpGained;
        this.personalSectorSave.lavaRiseXp = this.lavaSystem.xp;
        const lvlProg = this.personalSectorSave.lavaRiseLevels[this.lavaSystem.lavaLevelId];
        lvlProg.completed = true;
        lvlProg.bestScore = Math.max(lvlProg.bestScore, Math.round(this.score));
        lvlProg.highestHeight = Math.max(
          lvlProg.highestHeight,
          Math.round(this.lavaSystem.highestHeightReached)
        );
      }

      this.personalSectorSave.unlockedSectorLevel = Math.min(
        TOTAL_PERSONAL_SECTORS,
        Math.max(this.personalSectorSave.unlockedSectorLevel, cfg.levelNumber + 1)
      );
      this.personalSectorSave.lastSelectedSectorLevel = this.personalSectorSave.unlockedSectorLevel;
      this.savePersonalSectorProgress();

      const djStats = isLavaRise ? computeDoubleJumpStats(this.lavaSystem.xp) : null;

      this.levelSummary = {
        levelCleared: cfg.levelNumber,
        levelScore: Math.round(this.score - this.levelStartScore),
        totalScore: Math.round(this.score),
        levelCoins: this.levelCoins,
        totalCoins: this.coins,
        remainingHp: this.player.hp,
        survivalBonus,
        gameMode: GameMode.PERSONAL_SECTOR,
        personalSectorId: cfg.sectorId,
        sectorTitle: cfg.sectorName,
        completionTimeSeconds: cfg.durationSeconds,
        bestSectorScore: sectorProg.bestScore,
        hasNextSectorLevel: cfg.levelNumber < TOTAL_PERSONAL_SECTORS,
        highestHeightReached: isLavaRise
          ? Math.round(this.lavaSystem.highestHeightReached)
          : undefined,
        survivalTimeSeconds: isLavaRise ? LAVA_SURVIVAL_DURATION : cfg.durationSeconds,
        lavaLevelId: isLavaRise ? this.lavaSystem.lavaLevelId : undefined,
        lavaLevelName: isLavaRise ? this.lavaSystem.lavaLevelName : undefined,
        hasNextLavaLevel: isLavaRise
          ? this.lavaSystem.lavaLevelId < TOTAL_LAVA_RISE_LEVELS
          : undefined,
        xpEarned: isLavaRise ? this.lavaSystem.runXpEarned + (lavaXpBonus > 0 ? 0 : 0) : undefined,
        doubleJumpLevel: djStats ? djStats.level : undefined,
        doubleJumpTitle: djStats ? djStats.title : undefined,
      };
    } else {
      this.unlockedLevel = Math.min(8, Math.max(this.unlockedLevel, this.level + 1));
      this.lastPlayedLevel = this.unlockedLevel;
      this.hasSavedProgress = true;
      this.saveProgress();

      this.levelSummary = {
        levelCleared: this.level,
        levelScore: this.score - this.levelStartScore,
        totalScore: this.score,
        levelCoins: this.levelCoins,
        totalCoins: this.coins,
        remainingHp: this.player.hp,
        survivalBonus,
        gameMode: GameMode.ARENA_SURVIVAL,
        personalSectorId: null,
      };
    }

    this.particles.emitBurst(
      this.player.x,
      this.player.y + 2.2,
      this.player.z,
      24,
      PALETTE_LEVEL_CLEAR,
      10,
      26,
      0.48,
      0.9,
      0.66,
      14
    );

    this.syncBodyAttributes();
    this.emitHud();
  }

  private triggerGameOver(): void {
    this.state = GameState.GAME_OVER;
    this.exitPointerLock();
    this.keysPressed.clear();
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    this.audio.setGameState(GameState.GAME_OVER);
    this.audio.setMood(MusicMood.DEFEAT);
    this.audio.playGameOver();

    this.damageFlash = 1.0;
    this.trauma = 0.9;

    const isNewBest = this.score > this.bestScore;
    if (isNewBest) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }

    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      const cfg = getPersonalSectorConfig(this.personalSectorLevel);
      const sectorProg = this.personalSectorSave.sectors[cfg.sectorId];
      sectorProg.deaths += 1;
      sectorProg.bestScore = Math.max(sectorProg.bestScore, Math.round(this.score));
      this.savePersonalSectorProgress();

      const isLavaRise = cfg.sectorId === PersonalSectorId.LAVA_RISE;
      if (isLavaRise) {
        this.personalSectorSave.lavaRiseXp = this.lavaSystem.xp;
        const lvlProg = this.personalSectorSave.lavaRiseLevels[this.lavaSystem.lavaLevelId];
        lvlProg.bestScore = Math.max(lvlProg.bestScore, Math.round(this.score));
        lvlProg.highestHeight = Math.max(
          lvlProg.highestHeight,
          Math.round(this.lavaSystem.highestHeightReached)
        );
        this.savePersonalSectorProgress();
      }
      const djStats = isLavaRise ? computeDoubleJumpStats(this.lavaSystem.xp) : null;
      const elapsedProgress = 1 - this.timeRemaining / Math.max(1, this.levelDuration);
      const stageStatus = getPersonalSectorStage(elapsedProgress);

      this.gameOverSummary = {
        finalScore: Math.round(this.score),
        bestScore: Math.round(this.bestScore),
        highestLevel: cfg.levelNumber,
        totalCoins: this.coins,
        isNewBest,
        gameMode: GameMode.PERSONAL_SECTOR,
        personalSectorId: cfg.sectorId,
        sectorTitle: cfg.sectorName,
        stageReached: isLavaRise
          ? `LVL 0${this.lavaSystem.lavaLevelId} ${this.lavaSystem.lavaLevelName} · PEAK ${Math.round(this.lavaSystem.highestHeightReached)}M`
          : stageStatus.stageLabel,
        deathsInSector: sectorProg.deaths,
        highestHeightReached: isLavaRise
          ? Math.round(this.lavaSystem.highestHeightReached)
          : undefined,
        survivalTimeSeconds: isLavaRise
          ? Math.round(this.lavaSystem.elapsedActiveTime)
          : undefined,
        eliminationReason: isLavaRise
          ? this.lavaSystem.eliminationReason ?? 'LAVA'
          : undefined,
        lavaLevelId: isLavaRise ? this.lavaSystem.lavaLevelId : undefined,
        lavaLevelName: isLavaRise ? this.lavaSystem.lavaLevelName : undefined,
        xpEarned: isLavaRise ? this.lavaSystem.runXpEarned : undefined,
        doubleJumpLevel: djStats ? djStats.level : undefined,
        doubleJumpTitle: djStats ? djStats.title : undefined,
      };
    } else {
      this.gameOverSummary = {
        finalScore: this.score,
        bestScore: this.bestScore,
        highestLevel: this.highestLevel,
        totalCoins: this.coins,
        isNewBest,
        gameMode: GameMode.ARENA_SURVIVAL,
        personalSectorId: null,
      };
    }

    this.particles.emitBurst(
      this.player.x,
      this.player.y + 2.0,
      this.player.z,
      28,
      PALETTE_GAME_OVER,
      12,
      28,
      0.52,
      0.95,
      0.72,
      15
    );

    this.syncBodyAttributes();
    this.emitHud();
  }

  private resolveActiveWorldTheme(): WorldEnvironmentTheme {
    if (this.state === GameState.READY && this.previewWorldTheme) {
      return this.previewWorldTheme;
    }
    if (this.gameMode === GameMode.PERSONAL_SECTOR) {
      return getPersonalSectorConfig(this.personalSectorLevel).worldTheme;
    }
    return 'COLISEUM_ALL';
  }

  private renderFrame(dt: number): void {
    this.renderer.render({
      time: this.elapsedTime,
      dt,
      gameState: this.state,
      worldTheme: this.resolveActiveWorldTheme(),
      player: this.player,
      bombs: this.bombs.bombs,
      explosions: this.bombs.explosions,
      toxicZones: this.bombs.toxicZones,
      hazards: this.hazards.hazards,
      laserSystem: this.laserSystem,
      lavaSystem: this.lavaSystem,
      coins: this.collectibles.coins,
      pickups: this.collectibles.pickups,
      particles: this.particles,
      trauma: this.trauma,
      damageFlash: this.damageFlash,
      slowMotionActive: isPowerUpActive(this.collectibles, PowerUpType.SLOW_MOTION),
      freezeActive: isPowerUpActive(this.collectibles, PowerUpType.FREEZE),
      speedBoostActive:
        this.resolveActiveWorldTheme() === 'LAVA_RISE'
          ? false
          : isPowerUpActive(this.collectibles, PowerUpType.SPEED),
      magnetActive: isPowerUpActive(this.collectibles, PowerUpType.MAGNET),
      doubleScoreActive: isPowerUpActive(this.collectibles, PowerUpType.DOUBLE_SCORE),
      rainIntensity: this.rainIntensity,
      corePulseKick: this.corePulseKick,
      menuParallaxX: this.menuParallaxX,
      menuParallaxY: this.menuParallaxY,
    });
  }

  private syncBodyAttributes(): void {
    const stateSlug =
      this.state === GameState.READY
        ? 'ready'
        : this.state === GameState.PLAYING
        ? 'playing'
        : this.state === GameState.PAUSED
        ? 'paused'
        : this.state === GameState.LEVEL_COMPLETE
        ? 'level-complete'
        : 'gameover';

    const isPersonal = this.gameMode === GameMode.PERSONAL_SECTOR;
    const personalCfg = isPersonal ? getPersonalSectorConfig(this.personalSectorLevel) : null;
    const isEnergyCore = Boolean(isPersonal && personalCfg?.sectorId === PersonalSectorId.ENERGY_CORE);
    const isLavaRise = Boolean(isPersonal && personalCfg?.sectorId === PersonalSectorId.LAVA_RISE);
    const energyRing = isEnergyCore ? getEnergyCoreRingZone(this.player.x, this.player.z) : null;
    const zone = getArenaZone(this.player.x, this.player.z);
    const activeTheme = this.resolveActiveWorldTheme();

    document.body.dataset.state = stateSlug;
    document.body.dataset.gameMode = this.gameMode;
    document.body.dataset.worldTheme = activeTheme;
    document.body.dataset.personalSector = personalCfg ? personalCfg.sectorId : 'NONE';
    document.body.dataset.energyCoreArena = String(this.renderer.isEnergyCoreArenaVisible());
    document.body.dataset.lavaRiseArena = String(this.renderer.isLavaRiseArenaVisible());
    document.body.dataset.classicWorldVisible = String(this.renderer.isClassicWorldVisible());
    document.body.dataset.arenaRadius = String(this.arena.radius);
    document.body.dataset.level = String(this.level);
    document.body.dataset.hp = String(Math.round(this.player.hp));
    document.body.dataset.score = String(Math.round(this.score));
    document.body.dataset.coins = String(this.coins);
    document.body.dataset.zone = isLavaRise
      ? `ZONE ${this.lavaSystem.currentZoneIndex}`
      : energyRing
      ? energyRing.zone
      : personalCfg
      ? personalCfg.sectorName
      : zone.name;
    document.body.dataset.posX = this.player.x.toFixed(1);
    document.body.dataset.posY = this.player.y.toFixed(1);
    document.body.dataset.posZ = this.player.z.toFixed(1);
    document.body.dataset.lavaHeight = this.lavaSystem.lavaHeight.toFixed(1);
    document.body.dataset.highestHeight = this.lavaSystem.highestHeightReached.toFixed(1);
    document.body.dataset.climbingLadder = String(this.lavaSystem.isClimbingLadder);
    document.body.dataset.doubleJumpReady = String(this.lavaSystem.airJumpsRemaining > 0);
    document.body.dataset.lavaLevel = String(this.lavaSystem.lavaLevelId);
    document.body.dataset.lavaLevelName = this.lavaSystem.lavaLevelName;
    document.body.dataset.lavaSeed = String(this.lavaSystem.layoutSeed);
    document.body.dataset.lavaXp = String(this.lavaSystem.xp);
    document.body.dataset.doubleJumpLevel = String(this.lavaSystem.doubleJumpLevel);
    document.body.dataset.camYaw = this.renderer.getCameraYaw().toFixed(2);
    document.body.dataset.camPitch = this.renderer.getCameraPitch().toFixed(2);
    document.body.dataset.camDist = this.renderer
      .getCameraDistanceToPlayer(this.player.x, this.player.z)
      .toFixed(1);
    document.body.dataset.camHeight = this.renderer.getCameraHeight().toFixed(1);
    document.body.dataset.camZoom = this.renderer.getCameraZoom().toFixed(2);
    document.body.dataset.pointerLocked = String(this.pointerLocked);
    document.body.dataset.mouseSensitivity = this.mouseSensitivity.toFixed(2);
    document.body.dataset.touchSensitivity = this.touchSensitivity.toFixed(2);
    document.body.dataset.invertY = String(this.invertYAxis);
    document.body.dataset.cameraSmoothing = String(this.cameraSmoothing);
    document.body.dataset.bombs = String(this.bombs.bombs.length);
    document.body.dataset.explosions = String(this.bombs.explosions.length);
    document.body.dataset.stamina = String(Math.round(this.player.stamina));
    document.body.dataset.combo = String(this.combo.count);
    document.body.dataset.comboMult = this.combo.multiplier.toFixed(1);
    document.body.dataset.airborne = this.player.isGrounded ? 'false' : 'true';
    document.body.dataset.dashing = this.player.dashTimer > 0 ? 'true' : 'false';
    let activeHazards = 0;
    for (let i = 0; i < this.hazards.hazards.length; i++) {
      if (this.hazards.hazards[i].phase === HazardPhase.ACTIVE) {
        activeHazards++;
      }
    }
    let activeLasers = 0;
    for (let i = 0; i < this.laserSystem.beams.length; i++) {
      if (this.laserSystem.beams[i].phase === 'ACTIVE') {
        activeLasers++;
      }
    }
    document.body.dataset.quality = this.renderer.getQuality();
    document.body.dataset.qualityMode = this.graphicsSettings.mode;
    document.body.dataset.qualityProfile = this.effectiveGraphics.profile;
    document.body.dataset.floorDetail = this.effectiveGraphics.floorDetailQuality;
    document.body.dataset.renderScale = String(Math.round(this.effectiveGraphics.renderScale * 100));
    document.body.dataset.deviceClass = this.deviceCapabilities.category;
    document.body.dataset.fpsTarget = String(this.effectiveGraphics.targetFps);
    document.body.dataset.perfMonitor = String(this.graphicsSettings.showPerformanceMonitor);
    document.body.dataset.poolBombs = String(this.renderer.getPooledBombCount());
    document.body.dataset.culled = String(this.renderer.getCulledCount());
    document.body.dataset.hazardsActive = String(activeHazards);
    document.body.dataset.hazardsTotal = String(this.hazards.hazards.length);
    document.body.dataset.lasersActive = String(activeLasers);
    document.body.dataset.lasersTotal = String(this.laserSystem.beams.length);
    document.body.dataset.musicMood = this.audio.getMood();
    document.body.dataset.musicTrack = this.audio.getMusicTrack();
    document.body.dataset.musicStatus = this.audio.getMusicStatus();
    document.body.dataset.musicEnabled = String(this.audio.isMusicEnabled() && !this.audio.isMuted());
    document.body.dataset.musicVolume = String(Math.round(this.audio.getMusicVolume() * 100));
    document.body.dataset.bgmPlaying = String(this.audio.isBgmElementPlaying());
    document.body.dataset.bgmLoop = String(this.audio.isBgmLooping());
    document.body.dataset.bgmTime = this.audio.getBgmCurrentTime().toFixed(2);
    document.body.dataset.rain = this.rainIntensity.toFixed(1);
    document.body.dataset.unlockedLevel = String(this.unlockedLevel);
    document.body.dataset.lastPlayedLevel = String(this.lastPlayedLevel);
    document.body.dataset.hasSavedProgress = String(this.hasSavedProgress);
    document.body.dataset.unlockedSectorLevel = String(this.personalSectorSave.unlockedSectorLevel);
  }

  private buildRadarLaserLines(): RadarLaserLine[] {
    const lines: RadarLaserLine[] = [];
    for (let i = 0; i < this.laserSystem.beams.length; i++) {
      const b = this.laserSystem.beams[i];
      if (b.phase === 'WARNING' || b.phase === 'ACTIVE') {
        lines.push({
          x1: b.x1,
          z1: b.z1,
          x2: b.x2,
          z2: b.z2,
          phase: b.phase,
          color: b.color,
        });
      }
    }
    return lines;
  }

  private buildRadarBlips(): RadarBlip[] {
    const blips: RadarBlip[] = [];
    const isLavaRise =
      this.gameMode === GameMode.PERSONAL_SECTOR &&
      getPersonalSectorConfig(this.personalSectorLevel).sectorId === PersonalSectorId.LAVA_RISE;

    if (isLavaRise) {
      // Show nearby tower platforms & climbable ladders within +/- 14u vertical band
      for (let i = 0; i < this.lavaSystem.platforms.length; i++) {
        const p = this.lavaSystem.platforms[i];
        if (p.tempState === 'GONE') continue;
        if (p.y < this.player.y - 6 || p.y > this.player.y + 16) continue;
        blips.push({
          x: p.x,
          z: p.z,
          kind: 'platform',
          color:
            p.kind === 'REST'
              ? '#00F5D4'
              : p.kind === 'MOVING'
              ? '#38BDF8'
              : p.kind === 'TEMPORARY'
              ? '#FF3D00'
              : '#FDBA74',
          size: p.radius,
        });
      }
      for (let i = 0; i < this.lavaSystem.ladders.length; i++) {
        const l = this.lavaSystem.ladders[i];
        if (this.player.y < l.bottomY - 6 || this.player.y > l.topY + 6) continue;
        blips.push({
          x: l.x,
          z: l.z,
          kind: 'ladder',
          color: '#FACC15',
          size: 2.8,
        });
      }
      for (let i = 0; i < this.collectibles.pickups.length; i++) {
        const p = this.collectibles.pickups[i];
        if (Math.abs((p.y ?? 0) - this.player.y) > 14) continue;
        blips.push({ x: p.x, z: p.z, kind: 'powerup', color: POWERUP_SPECS[p.type].color });
      }
      for (let i = 0; i < this.collectibles.coins.length; i++) {
        const c = this.collectibles.coins[i];
        if (Math.abs((c.y ?? 0) - this.player.y) > 12) continue;
        blips.push({ x: c.x, z: c.z, kind: 'coin', color: '#FACC15' });
      }
      return blips;
    }

    for (let i = 0; i < this.hazards.hazards.length; i++) {
      const h = this.hazards.hazards[i];
      if (
        h.phase === HazardPhase.WARNING ||
        h.phase === HazardPhase.ACTIVATION ||
        h.phase === HazardPhase.ACTIVE
      ) {
        blips.push({
          x: h.x,
          z: h.z,
          kind: 'hazard',
          color: h.phase === HazardPhase.ACTIVE ? h.color : h.secondaryColor,
          size: h.kind === HazardKind.CORE_SHOCKWAVE ? h.radius : Math.max(h.radius, h.width * 0.5),
        });
      }
    }
    for (let i = 0; i < this.bombs.toxicZones.length; i++) {
      const z = this.bombs.toxicZones[i];
      blips.push({ x: z.x, z: z.z, kind: 'toxic', color: '#39FF14', size: z.radius });
    }
    for (let i = 0; i < this.bombs.explosions.length; i++) {
      const e = this.bombs.explosions[i];
      blips.push({
        x: e.x,
        z: e.z,
        kind: 'explosion',
        color: e.primaryColor,
        size: e.currentRadius,
      });
    }
    for (let i = 0; i < this.bombs.bombs.length; i++) {
      const b = this.bombs.bombs[i];
      blips.push({
        x: b.x,
        z: b.z,
        kind: 'bomb',
        color: BOMB_SPECS[b.type].primaryColor,
        size: b.radius,
      });
    }
    for (let i = 0; i < this.collectibles.pickups.length; i++) {
      const p = this.collectibles.pickups[i];
      blips.push({ x: p.x, z: p.z, kind: 'powerup', color: POWERUP_SPECS[p.type].color });
    }
    for (let i = 0; i < this.collectibles.coins.length; i++) {
      const c = this.collectibles.coins[i];
      blips.push({ x: c.x, z: c.z, kind: 'coin', color: '#FACC15' });
    }
    return blips;
  }

  private emitHud(): void {
    const activePowerUps: ActivePowerUpHudItem[] = [];
    for (const effect of this.collectibles.activeEffects.values()) {
      if (effect.remaining > 0) {
        activePowerUps.push({
          type: effect.type,
          remaining: effect.remaining,
          duration: effect.duration,
        });
      }
    }

    const isPersonal = this.gameMode === GameMode.PERSONAL_SECTOR;
    const personalCfg = isPersonal ? getPersonalSectorConfig(this.personalSectorLevel) : null;
    const isEnergyCore = Boolean(isPersonal && personalCfg?.sectorId === PersonalSectorId.ENERGY_CORE);
    const isLavaRise = Boolean(isPersonal && personalCfg?.sectorId === PersonalSectorId.LAVA_RISE);
    const elapsedProgress = 1 - this.timeRemaining / Math.max(1, this.levelDuration);
    const personalStage = isPersonal ? getPersonalSectorStage(elapsedProgress) : null;
    const zone = getArenaZone(this.player.x, this.player.z);
    const energyCoreRing = isEnergyCore
      ? getEnergyCoreRingZone(this.player.x, this.player.z)
      : null;
    const laserTelemetry = isEnergyCore
      ? buildLaserSurvivalHudTelemetry(
          this.laserSystem,
          this.player.x,
          this.player.z,
          this.levelDuration
        )
      : null;
    const lavaTelemetry = isLavaRise
      ? buildLavaRiseHudTelemetry(
          this.lavaSystem,
          this.player,
          this.timeRemaining,
          this.levelDuration
        )
      : null;

    this.onHudChange({
      state: this.state,
      gameMode: this.gameMode,
      personalSectorId: personalCfg ? personalCfg.sectorId : null,
      personalSectorTitle: personalCfg ? personalCfg.sectorName : null,
      personalSectorStage: lavaTelemetry
        ? lavaTelemetry.currentZoneName
        : laserTelemetry
        ? laserTelemetry.phaseName
        : personalStage
        ? personalStage.stageLabel
        : null,
      personalSectorCheckpointReached: isLavaRise
        ? this.lavaSystem.checkpointReached
        : personalStage
        ? personalStage.checkpointReached
        : false,
      personalSectorProgress: {
        ...this.personalSectorSave,
        lavaRiseLevels: {
          1: { ...this.personalSectorSave.lavaRiseLevels[1] },
          2: { ...this.personalSectorSave.lavaRiseLevels[2] },
          3: { ...this.personalSectorSave.lavaRiseLevels[3] },
          4: { ...this.personalSectorSave.lavaRiseLevels[4] },
          5: { ...this.personalSectorSave.lavaRiseLevels[5] },
          6: { ...this.personalSectorSave.lavaRiseLevels[6] },
        },
        sectors: {
          [PersonalSectorId.ENERGY_CORE]: {
            ...this.personalSectorSave.sectors[PersonalSectorId.ENERGY_CORE],
          },
          [PersonalSectorId.NEON_CITY]: {
            ...this.personalSectorSave.sectors[PersonalSectorId.NEON_CITY],
          },
          [PersonalSectorId.INDUSTRIAL_ZONE]: {
            ...this.personalSectorSave.sectors[PersonalSectorId.INDUSTRIAL_ZONE],
          },
          [PersonalSectorId.LAVA_RISE]: {
            ...this.personalSectorSave.sectors[PersonalSectorId.LAVA_RISE],
          },
        },
        achievements: [...this.personalSectorSave.achievements],
      },
      laserTelemetry,
      lavaTelemetry,
      level: this.level,
      timeRemaining: this.timeRemaining,
      levelDuration: this.levelDuration,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      lowHealth: isLowHealth(this.player.hp),
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      dashCooldown: this.player.dashCooldown,
      dashMaxCooldown: DASH_COOLDOWN,
      isDashing: this.player.dashTimer > 0,
      isGrounded: this.player.isGrounded,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      coins: this.coins,
      comboCount: this.combo.count,
      comboMultiplier: this.combo.multiplier,
      comboTimer: this.combo.timer,
      comboMaxTimer: this.combo.maxTimer,
      doubleScoreActive: isPowerUpActive(this.collectibles, PowerUpType.DOUBLE_SCORE),
      shieldActive: this.player.shieldActive,
      freezeActive: isPowerUpActive(this.collectibles, PowerUpType.FREEZE),
      slowMotionActive: isPowerUpActive(this.collectibles, PowerUpType.SLOW_MOTION),
      activePowerUps,
      muted: this.audio.isMuted(),
      volume: this.audio.getVolume(),
      musicEnabled: this.audio.isMusicEnabled(),
      sfxEnabled: this.audio.isSfxEnabled(),
      musicVolume: this.audio.getMusicVolume(),
      sfxVolume: this.audio.getSfxVolume(),
      musicMood: this.audio.getMood(),
      musicTrack: this.audio.getMusicTrack(),
      musicStatus: this.audio.getMusicStatus(),
      cameraZoom: this.renderer.getCameraZoom(),
      pointerLocked: this.pointerLocked,
      pointerLockSupported: this.pointerLockSupported,
      pointerLockWasUsed: this.pointerLockWasUsed,
      isTouchDevice: this.renderer.isTouchDevice,
      mouseSensitivity: this.mouseSensitivity,
      touchSensitivity: this.touchSensitivity,
      invertYAxis: this.invertYAxis,
      cameraSmoothing: this.cameraSmoothing,
      quality: this.renderer.getQuality(),
      graphicsSettings: { ...this.graphicsSettings },
      performanceTelemetry: this.buildPerformanceTelemetry(),
      rainIntensity: this.rainIntensity,
      unlockedLevel: this.unlockedLevel,
      lastPlayedLevel: this.lastPlayedLevel,
      hasSavedProgress: this.hasSavedProgress,
      levelSummary: this.levelSummary,
      gameOverSummary: this.gameOverSummary,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      radar: {
        arenaRadius: this.arena.radius,
        playerX: this.player.x,
        playerZ: this.player.z,
        playerYaw: this.player.yaw,
        cameraYaw: this.renderer.getCameraYaw(),
        zoneName: lavaTelemetry
          ? lavaTelemetry.currentZoneName
          : energyCoreRing
          ? energyCoreRing.zone
          : personalCfg
          ? personalCfg.sectorName
          : zone.name,
        zoneColor: lavaTelemetry
          ? lavaTelemetry.dangerColor
          : energyCoreRing
          ? energyCoreRing.color
          : personalCfg
          ? personalCfg.accentColor
          : zone.color,
        gameMode: this.gameMode,
        personalSectorId: personalCfg ? personalCfg.sectorId : null,
        blips: this.buildRadarBlips(),
        laserBeams: isEnergyCore ? this.buildRadarLaserLines() : undefined,
      },
    });
  }

  private buildPerformanceTelemetry(): PerformanceHudTelemetry {
    const metrics = this.perfMonitor.getMetrics(this.effectiveGraphics.targetFps);
    return {
      fps: metrics.fps,
      averageFps: metrics.averageFps,
      frameTimeMs: metrics.frameTimeMs,
      stabilityPct: metrics.stabilityPct,
      activeProfile: this.effectiveGraphics.profile,
      mode: this.graphicsSettings.mode,
      renderScale: this.effectiveGraphics.renderScale,
      targetFps: this.effectiveGraphics.targetFps,
      shadowsQuality: this.effectiveGraphics.shadowQuality,
      effectsQuality: this.effectiveGraphics.effectsQuality,
      particleQuality: this.effectiveGraphics.particleQuality,
      floorDetailQuality: this.effectiveGraphics.floorDetailQuality,
      deviceCategory: this.deviceCapabilities.category,
      deviceLabel: this.deviceCapabilities.categoryLabel,
      isAutoAdapting: this.graphicsSettings.mode === 'AUTO',
      manualPerformanceWarning: this.perfMonitor.isManualWarningActive(),
      lastAdaptationReason: this.perfMonitor.getLastAdaptationReason(),
    };
  }
}
