import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  CAMERA_DEFAULT_ZOOM,
  createFollowCameraState,
  FollowCameraState,
  rotateFollowCamera,
  setFollowCameraZoom,
  stepFollowCamera,
} from './camera3d';
import { getArenaZone } from './config';
import {
  computeSafeRenderPixelRatio,
  DEFAULT_GRAPHICS_USER_SETTINGS,
  detectBrowserDeviceCapabilities,
  DeviceCapabilityReport,
  EffectiveGraphicsConfig,
  legacyPresetToProfile,
  PERFORMANCE_PROFILES,
  resolveEffectiveGraphicsConfig,
} from './performanceManager';
import {
  BombVisual3D,
  CoinVisual3D,
  createBombVisual,
  createCoinVisual,
  createExplosionVisual,
  createPowerUpVisual,
  createRobotRig,
  createToxicZoneVisual,
  ExplosionVisual3D,
  PowerUpVisual3D,
  RobotRig3D,
  ToxicZoneVisual3D,
} from './models3d';
import { MAX_PARTICLES_3D, ParticlePool } from './particles';
import { EnergyCoreLaserArena3D } from './energyCoreArena3d';
import { HazardVisualManager3D } from './hazardVisuals3d';
import { ENERGY_CORE_ARENA_RADIUS, LaserSurvivalSystemState } from './laserSurvival';
import { LAVA_START_HEIGHT, LAVA_TOWER_RADIUS, LavaRiseSystemState } from './lavaRise';
import { LavaRiseArena3D } from './lavaRiseArena3d';
import {
  BombEntity,
  BombType,
  CoinEntity,
  ExplosionEntity,
  GameState,
  PlayerState,
  PowerUpPickup,
  PowerUpType,
  QualityPreset,
  QualitySettings,
  SectorHazardEntity,
  ToxicZoneEntity,
  WorldEnvironmentTheme,
} from './types';
import { ArenaWorld3D, createArenaWorld3D } from './world3d';

export interface SceneRenderState3D {
  time: number;
  dt: number;
  gameState: GameState;
  worldTheme?: WorldEnvironmentTheme;
  player: PlayerState;
  bombs: BombEntity[];
  explosions: ExplosionEntity[];
  toxicZones: ToxicZoneEntity[];
  hazards: SectorHazardEntity[];
  laserSystem?: LaserSurvivalSystemState | null;
  lavaSystem?: LavaRiseSystemState | null;
  coins: CoinEntity[];
  pickups: PowerUpPickup[];
  particles: ParticlePool;
  trauma: number;
  damageFlash: number;
  slowMotionActive: boolean;
  freezeActive: boolean;
  speedBoostActive: boolean;
  magnetActive: boolean;
  doubleScoreActive: boolean;
  rainIntensity: number;
  corePulseKick?: number;
  menuParallaxX?: number;
  menuParallaxY?: number;
}

const ALL_BOMB_TYPES: BombType[] = [
  BombType.STANDARD,
  BombType.FAST,
  BombType.HEAVY,
  BombType.TOXIC,
  BombType.MEGA,
];

const ALL_POWERUP_TYPES: PowerUpType[] = [
  PowerUpType.SHIELD,
  PowerUpType.SPEED,
  PowerUpType.SLOW_MOTION,
  PowerUpType.MAGNET,
  PowerUpType.DOUBLE_SCORE,
  PowerUpType.FREEZE,
];

export class ArenaRenderer3D {
  readonly isSoftwareGl: boolean;
  readonly isTouchDevice: boolean;
  readonly deviceCapabilities: DeviceCapabilityReport;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;

  private readonly container: HTMLElement;
  private readonly hardwareMaxAnisotropy: number;
  private readonly maxAnisotropy: number;
  private readonly world: ArenaWorld3D;
  // Lazily initialized on first entry to save 50-80MB VRAM at startup on tablets & mobile
  private energyCoreArena: EnergyCoreLaserArena3D | null = null;
  private lavaRiseArena: LavaRiseArena3D | null = null;
  private readonly hazardVisuals: HazardVisualManager3D;
  private readonly robot: RobotRig3D;
  private readonly envRT: THREE.WebGLRenderTarget;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private pendingAfterDrawTimer: number | null = null;

  // Device-adaptive rendering quality state
  private qualityPreset: QualityPreset;
  private qualitySettings: EffectiveGraphicsConfig;
  private lastEffectivePixelRatio = 1;

  // Active entity visual maps + zero-churn reusable 3D object pools
  private readonly bombMeshes = new Map<number, BombVisual3D>();
  private readonly bombPools: Record<BombType, BombVisual3D[]> = {
    [BombType.STANDARD]: [],
    [BombType.FAST]: [],
    [BombType.HEAVY]: [],
    [BombType.TOXIC]: [],
    [BombType.MEGA]: [],
  };
  private readonly explosionMeshes = new Map<number, ExplosionVisual3D>();
  private readonly explosionPool: ExplosionVisual3D[] = [];
  private readonly toxicMeshes = new Map<number, ToxicZoneVisual3D>();
  private readonly toxicPool: ToxicZoneVisual3D[] = [];
  private readonly coinMeshes = new Map<number, CoinVisual3D>();
  private readonly coinPool: CoinVisual3D[] = [];
  private readonly pickupMeshes = new Map<number, PowerUpVisual3D>();
  private readonly pickupPools: Record<PowerUpType, PowerUpVisual3D[]> = {
    [PowerUpType.SHIELD]: [],
    [PowerUpType.SPEED]: [],
    [PowerUpType.SLOW_MOTION]: [],
    [PowerUpType.MAGNET]: [],
    [PowerUpType.DOUBLE_SCORE]: [],
    [PowerUpType.FREEZE]: [],
  };

  // Single instanced mesh for all 3D particles (zero per-frame allocations)
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly scratchMat4 = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchColor = new THREE.Color();

  // Explicit zero-allocation Frustum Culling state
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly cullSphere = new THREE.Sphere();
  private readonly aliveIdSet = new Set<number>();
  private lastCulledCount = 0;

  // Smooth third-person orbital follow camera state
  private readonly followCam: FollowCameraState = createFollowCameraState(0, 10);
  private contextLost = false;
  private disposed = false;

  // Dynamic sector atmospheric fog modulation + pooled explosion flash PointLight
  private readonly currentFogColor = new THREE.Color(0x06091e);
  private readonly targetZoneFogColor = new THREE.Color(0x06091e);
  private currentFogDensity = 0.0029;
  private readonly slowFogColor = new THREE.Color(0x160a33);
  private readonly freezeFogColor = new THREE.Color(0x062038);
  private readonly damageFogColor = new THREE.Color(0x3a0819);
  private readonly explosionLight: THREE.PointLight;
  private explosionLightTimer = 0;
  private readonly explosionLightDuration = 0.36;
  private explosionLightMaxIntensity = 0;

  constructor(container: HTMLElement, initialConfig?: EffectiveGraphicsConfig) {
    this.container = container;
    this.deviceCapabilities = detectBrowserDeviceCapabilities();
    this.isSoftwareGl = this.deviceCapabilities.isSoftwareGl;
    this.isTouchDevice = this.deviceCapabilities.isTouchDevice;

    const fallbackConfig = resolveEffectiveGraphicsConfig(
      DEFAULT_GRAPHICS_USER_SETTINGS,
      this.deviceCapabilities.recommendedProfile,
      PERFORMANCE_PROFILES[this.deviceCapabilities.recommendedProfile].defaultRenderScale,
      this.deviceCapabilities
    );
    this.qualitySettings = initialConfig ?? fallbackConfig;
    this.qualityPreset = this.qualitySettings.preset;

    const enableAntialias =
      !this.isSoftwareGl &&
      !this.isTouchDevice &&
      (this.qualitySettings.profile === 'ULTRA' || this.qualitySettings.profile === 'HIGH');

    this.renderer = new THREE.WebGLRenderer({
      antialias: enableAntialias,
      powerPreference: this.isTouchDevice ? 'default' : 'high-performance',
      alpha: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.qualitySettings.shadowsEnabled && !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.canvas = this.renderer.domElement;
    this.canvas.dataset.testid = 'game-canvas';
    this.canvas.className = 'block w-full h-full touch-none';
    container.innerHTML = '';
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();

    // Studio environment IBL reflections calibrated for rich dark cyberpunk contrast
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.qualitySettings.reflectionsEnabled ? 0.24 : 0;
    roomEnv.dispose();
    pmrem.dispose();

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(360, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(
      54,
      width / height,
      0.5,
      this.qualitySettings.drawDistance || 740
    );

    this.hardwareMaxAnisotropy = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    this.maxAnisotropy = Math.min(
      this.isTouchDevice ? 4 : 8,
      this.hardwareMaxAnisotropy
    );
    const initialFloorTexSize =
      this.qualitySettings.floorTextureSize ?? this.deviceCapabilities.recommendedTextureSize;
    const initialFloorMicroLevel = this.qualitySettings.floorMicroDetailLevel ?? 2;
    const initialFloorBumpSize = this.qualitySettings.floorBumpSize ?? 512;
    this.world = createArenaWorld3D(
      this.scene,
      this.isSoftwareGl,
      this.hardwareMaxAnisotropy,
      initialFloorTexSize,
      initialFloorMicroLevel,
      initialFloorBumpSize
    );
    this.hazardVisuals = new HazardVisualManager3D(this.scene);
    this.robot = createRobotRig(this.qualitySettings.shadowsEnabled && !this.isSoftwareGl);
    this.scene.add(this.robot.root);

    // Pooled dynamic explosion flash PointLight
    this.explosionLight = new THREE.PointLight(0xff7733, 0, 56, 1.45);
    this.explosionLight.position.set(0, 4.8, 0);
    this.explosionLight.visible = false;
    this.scene.add(this.explosionLight);

    // 3D Particle InstancedMesh (HDR additive sparks for intense Bloom streaks)
    const pGeo = new THREE.OctahedronGeometry(0.42, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.6, 1.6, 1.6),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES_3D);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    // Pre-warm 3D bomb, explosion & coin pools so gameplay never stalls compiling shaders mid-wave
    this.prewarmPools();
    // Apply initial adaptive graphics config (lazily allocates Bloom composer ONLY when bloomEnabled is true)
    this.applyGraphicsConfig(this.qualitySettings);

    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private ensureEnergyCoreArena(): EnergyCoreLaserArena3D {
    if (!this.energyCoreArena) {
      this.energyCoreArena = new EnergyCoreLaserArena3D(
        this.scene,
        this.isSoftwareGl,
        this.hardwareMaxAnisotropy,
        this.qualitySettings.floorTextureSize ?? this.deviceCapabilities.recommendedTextureSize,
        this.qualitySettings.floorMicroDetailLevel ?? 2,
        this.qualitySettings.floorBumpSize ?? 512
      );
      this.energyCoreArena.applyQuality(this.qualitySettings, this.isSoftwareGl);
    }
    return this.energyCoreArena;
  }

  private ensureLavaRiseArena(): LavaRiseArena3D {
    if (!this.lavaRiseArena) {
      this.lavaRiseArena = new LavaRiseArena3D(
        this.scene,
        this.isSoftwareGl,
        this.hardwareMaxAnisotropy,
        this.qualitySettings.floorTextureSize ?? this.deviceCapabilities.recommendedTextureSize,
        this.qualitySettings.floorMicroDetailLevel ?? 2,
        this.qualitySettings.floorBumpSize ?? 512
      );
      this.lavaRiseArena.applyQuality(this.qualitySettings, this.isSoftwareGl);
    }
    return this.lavaRiseArena;
  }

  private ensureComposer(width: number, height: number): void {
    if (this.composer) return;
    // Zero MSAA on tablets/mobile & 2x max on desktop to prevent iOS/Android FBO VRAM crashes
    const hdrTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: this.isSoftwareGl || this.isTouchDevice ? 0 : 2,
    });
    this.composer = new EffectComposer(this.renderer, hdrTarget);
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomScale = this.isTouchDevice ? 0.5 : 1.0;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(64, Math.floor(width * bloomScale)), Math.max(64, Math.floor(height * bloomScale))),
      this.qualitySettings.bloomStrength || 0.48,
      0.44,
      1.08
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  private disposeComposer(): void {
    if (!this.composer) return;
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.composer.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.outputPass = null;
  }

  private prewarmPools(): void {
    const castShadow = this.qualitySettings.shadowsEnabled && !this.isSoftwareGl;
    const warmBombCounts: Record<BombType, number> = {
      [BombType.STANDARD]: 4,
      [BombType.FAST]: 3,
      [BombType.HEAVY]: 2,
      [BombType.TOXIC]: 2,
      [BombType.MEGA]: 1,
    };
    for (const type of ALL_BOMB_TYPES) {
      const count = warmBombCounts[type];
      for (let i = 0; i < count; i++) {
        const vis = createBombVisual(type, castShadow);
        vis.root.visible = false;
        this.scene.add(vis.root);
        this.bombPools[type].push(vis);
      }
    }
    for (let i = 0; i < 6; i++) {
      const expVis = createExplosionVisual();
      expVis.root.visible = false;
      this.scene.add(expVis.root);
      this.explosionPool.push(expVis);
    }
    for (let i = 0; i < 6; i++) {
      const coinVis = createCoinVisual();
      coinVis.root.visible = false;
      this.scene.add(coinVis.root);
      this.coinPool.push(coinVis);
    }
  }

  applyGraphicsConfig(config: EffectiveGraphicsConfig): EffectiveGraphicsConfig {
    this.qualitySettings = config;
    this.qualityPreset = config.preset;

    const shadowsOn = config.shadowsEnabled && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.scene.environmentIntensity = config.reflectionsEnabled && !this.isSoftwareGl ? 0.24 : 0;

    if (Math.abs(this.camera.far - config.drawDistance) > 1) {
      this.camera.far = config.drawDistance;
      this.camera.updateProjectionMatrix();
    }

    this.world.applyQuality(config, this.isSoftwareGl);
    this.energyCoreArena?.applyQuality(config, this.isSoftwareGl);
    this.lavaRiseArena?.applyQuality(config, this.isSoftwareGl);
    this.robot.setCastShadow(shadowsOn);

    for (const vis of this.bombMeshes.values()) {
      vis.setCastShadow(shadowsOn);
    }
    for (const type of ALL_BOMB_TYPES) {
      const pool = this.bombPools[type];
      for (let i = 0; i < pool.length; i++) {
        pool[i].setCastShadow(shadowsOn);
      }
    }

    if (config.bloomEnabled && !this.isSoftwareGl) {
      const width = Math.max(320, Math.floor(this.container.clientWidth || window.innerWidth));
      const height = Math.max(360, Math.floor(this.container.clientHeight || window.innerHeight));
      this.ensureComposer(width, height);
      if (this.bloomPass) {
        this.bloomPass.strength = config.bloomStrength;
      }
    } else {
      // Free HDR FBO memory immediately when bloom is disabled (prevents tablet VRAM pressure)
      this.disposeComposer();
    }

    if (!config.explosionLightEnabled || this.isSoftwareGl) {
      this.explosionLight.visible = false;
      this.explosionLight.intensity = 0;
      this.explosionLightTimer = 0;
    }

    this.resize();
    return this.qualitySettings;
  }

  applyQualityPreset(preset: QualityPreset): QualitySettings {
    const profile = legacyPresetToProfile(preset);
    const resolved = resolveEffectiveGraphicsConfig(
      { ...DEFAULT_GRAPHICS_USER_SETTINGS, mode: profile },
      profile,
      PERFORMANCE_PROFILES[profile].defaultRenderScale,
      this.deviceCapabilities
    );
    return this.applyGraphicsConfig(resolved);
  }

  flashExplosionLight(x: number, z: number, color: string, intensity = 65): void {
    if (this.disposed || this.isSoftwareGl || !this.qualitySettings.explosionLightEnabled) return;
    this.explosionLight.color.set(color);
    this.explosionLight.position.set(x, 4.8, z);
    this.explosionLight.intensity = intensity;
    this.explosionLight.visible = true;
    this.explosionLightMaxIntensity = intensity;
    this.explosionLightTimer = this.explosionLightDuration;
  }

  triggerShieldRipple(): void {
    if (this.disposed) return;
    this.robot.triggerShieldRipple();
  }

  getQuality(): QualityPreset {
    return this.qualityPreset;
  }

  getQualitySettings(): EffectiveGraphicsConfig {
    return this.qualitySettings;
  }

  getEffectivePixelRatio(): number {
    return this.lastEffectivePixelRatio;
  }

  getCulledCount(): number {
    return this.lastCulledCount;
  }

  getPooledBombCount(): number {
    let total = 0;
    for (const type of ALL_BOMB_TYPES) {
      total += this.bombPools[type].length;
    }
    return total;
  }

  isEnergyCoreArenaVisible(): boolean {
    return Boolean(this.energyCoreArena?.root.visible);
  }

  isLavaRiseArenaVisible(): boolean {
    return Boolean(this.lavaRiseArena?.root.visible);
  }

  isClassicWorldVisible(): boolean {
    return this.world.root.visible;
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.resize();
  };

  resize(): void {
    if (this.disposed) return;
    const width = Math.max(320, Math.floor(this.container.clientWidth || window.innerWidth));
    const height = Math.max(360, Math.floor(this.container.clientHeight || window.innerHeight));
    const pr = computeSafeRenderPixelRatio({
      cssWidth: width,
      cssHeight: height,
      devicePixelRatio: window.devicePixelRatio || 1,
      maxPixelRatio: this.qualitySettings.maxPixelRatio,
      renderScale: this.qualitySettings.renderScale,
      maxRenderPixels: this.qualitySettings.maxRenderPixels,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.lastEffectivePixelRatio = pr;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height, false);
    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
      const bloomScale = this.isTouchDevice || this.qualitySettings.profile === 'BALANCED' ? 0.5 : 1.0;
      this.bloomPass.setSize(
        Math.max(64, Math.floor(width * bloomScale)),
        Math.max(64, Math.floor(height * bloomScale))
      );
    }
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  /**
   * Paces the software WebGL render loop cleanly so Chromium's main thread stays responsive
   * to input and browser automation screenshots on CPU-rendered environments.
   */
  afterDraw(cb: () => void): void {
    if (this.disposed) return;
    if (this.pendingAfterDrawTimer !== null) {
      window.clearTimeout(this.pendingAfterDrawTimer);
      this.pendingAfterDrawTimer = null;
    }
    if (!this.isSoftwareGl) {
      requestAnimationFrame(cb);
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.pendingAfterDrawTimer = window.setTimeout(() => {
        this.pendingAfterDrawTimer = null;
        cb();
      }, 60);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.pendingAfterDrawTimer = window.setTimeout(() => {
        this.pendingAfterDrawTimer = null;
        cb();
      }, 60);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.clientWaitSync(sync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) {
        this.pendingAfterDrawTimer = window.setTimeout(poll, 16);
      } else {
        gl.deleteSync(sync);
        this.pendingAfterDrawTimer = window.setTimeout(() => {
          this.pendingAfterDrawTimer = null;
          cb();
        }, 60);
      }
    };
    this.pendingAfterDrawTimer = window.setTimeout(poll, 0);
  }

  render(state: SceneRenderState3D): void {
    if (this.disposed || this.contextLost) return;

    const { time, dt, player } = state;
    const activeTheme: WorldEnvironmentTheme = state.worldTheme || 'COLISEUM_ALL';
    const isEnergyCoreArena = activeTheme === 'ENERGY_CORE';
    const isLavaRiseArena = activeTheme === 'LAVA_RISE';
    const isStandalonePersonalArena = isEnergyCoreArena || isLavaRiseArena;

    try {
      // Strictly separate standalone Personal Sector arenas (lazily initialized on first entry)
      this.world.root.visible = !isStandalonePersonalArena;
      this.hazardVisuals.root.visible = !isStandalonePersonalArena;
      if (isEnergyCoreArena) {
        this.ensureEnergyCoreArena().root.visible = true;
      } else if (this.energyCoreArena) {
        this.energyCoreArena.root.visible = false;
      }
      if (isLavaRiseArena) {
        this.ensureLavaRiseArena().root.visible = true;
      } else if (this.lavaRiseArena) {
        this.lavaRiseArena.root.visible = false;
      }

      if (!isStandalonePersonalArena) {
        this.world.setWorldTheme(activeTheme);
      }

      // 1. Smoothly adapt atmospheric fog per cyberpunk sector / isolated Personal Sector + status effects
      if (this.scene.fog instanceof THREE.FogExp2) {
        let targetFogHex = 0x060b1f;
        let targetFogDens = 0.0022;
        if (isEnergyCoreArena) {
          targetFogHex = 0x030816;
          targetFogDens = 0.0018;
        } else if (isLavaRiseArena) {
          const distToLava = state.lavaSystem
            ? Math.max(0, player.y - state.lavaSystem.lavaHeight)
            : 25;
          targetFogHex = distToLava < 12 ? 0x2c0c06 : 0x1a0a08;
          targetFogDens = distToLava < 12 ? 0.0036 : 0.0025;
        } else if (activeTheme === 'NEON_CITY') {
          targetFogHex = 0x0d0624;
          targetFogDens = 0.0021;
        } else if (activeTheme === 'INDUSTRIAL_ZONE') {
          targetFogHex = 0x130d09;
          targetFogDens = 0.0023;
        } else {
          const zone = getArenaZone(player.x, player.z);
          targetFogHex = zone.fogColor;
          targetFogDens = zone.fogDensity;
        }

        this.targetZoneFogColor.set(targetFogHex);
        const fogLerp = dt > 0 ? 1 - Math.exp(-2.8 * dt) : 1;
        this.currentFogColor.lerp(this.targetZoneFogColor, fogLerp);
        this.currentFogDensity += (targetFogDens - this.currentFogDensity) * fogLerp;

        this.scratchColor.copy(this.currentFogColor);
        if (state.freezeActive) {
          this.scratchColor.lerp(this.freezeFogColor, 0.55);
        } else if (state.slowMotionActive) {
          this.scratchColor.lerp(this.slowFogColor, 0.45);
        }
        if (state.damageFlash > 0.02) {
          this.scratchColor.lerp(this.damageFogColor, Math.min(0.65, state.damageFlash * 0.65));
        }
        this.scene.fog.color.copy(this.scratchColor);
        this.scene.fog.density = this.currentFogDensity;
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.copy(this.scratchColor);
        }
      }

      // 1b. Decay pooled dynamic explosion PointLight
      if (this.explosionLightTimer > 0) {
        this.explosionLightTimer = Math.max(0, this.explosionLightTimer - dt);
        const lightRatio = this.explosionLightTimer / this.explosionLightDuration;
        this.explosionLight.intensity = this.explosionLightMaxIntensity * lightRatio * lightRatio;
        if (this.explosionLightTimer <= 0) {
          this.explosionLight.visible = false;
        }
      }

      // 2. Update smooth third-person follow camera FIRST so explicit frustum culling matches this exact frame
      this.updateCamera(state);
      this.camera.updateMatrixWorld();
      this.projScreenMatrix.multiplyMatrices(
        this.camera.projectionMatrix,
        this.camera.matrixWorldInverse
      );
      this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
      this.lastCulledCount = 0;

      // 3. Update active 3D environment (Energy Core Laser Arena, Lava Rise Tower, OR Classic/Sector world)
      if (isEnergyCoreArena && this.energyCoreArena) {
        this.energyCoreArena.update(time, dt, player.x, player.z, state.laserSystem);
      } else if (isLavaRiseArena && this.lavaRiseArena) {
        this.lavaRiseArena.update(time, dt, player.x, player.y, player.z, state.lavaSystem);
      } else {
        this.world.update(time, dt, player.x, player.z, state.rainIntensity);
      }

      // 4. Update upgraded metallic 3D Neon Robot rig & power-up auras
      this.robot.update(player, time, {
        speedBoostActive: state.speedBoostActive,
        magnetActive: state.magnetActive,
        doubleScoreActive: state.doubleScoreActive,
        slowMotionActive: state.slowMotionActive,
        freezeActive: state.freezeActive,
        isGameOver: state.gameState === GameState.GAME_OVER,
      });

      // 5. Synchronize pooled dynamic 3D entities & sector hazards with explicit camera Frustum Culling
      if (!isStandalonePersonalArena) {
        this.hazardVisuals.sync(state.hazards, time, this.isSphereVisibleBound);
      }
      this.syncBombs(state.bombs, state.freezeActive, time);
      this.syncExplosions(state.explosions);
      this.syncToxicZones(state.toxicZones, time);
      this.syncCoins(state.coins);
      this.syncPickups(state.pickups, time);
      this.syncParticles(state.particles);

      // 6. Render via selective HDR Bloom composer on MED/HIGH, or direct lightweight pass on LOW
      if (this.qualitySettings.bloomEnabled && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch {
      // Guard against transient mobile WebGL context interruptions without crashing the main loop
    }
  }

  private isSphereVisibleBound = (x: number, y: number, z: number, radius: number): boolean => {
    this.cullSphere.center.set(x, y, z);
    this.cullSphere.radius = radius;
    return this.frustum.intersectsSphere(this.cullSphere);
  };

  private isSphereVisible(x: number, y: number, z: number, radius: number): boolean {
    return this.isSphereVisibleBound(x, y, z, radius);
  }

  rotateCamera(
    deltaX: number,
    deltaY: number,
    isTouch = false,
    sensitivityMultiplier = 1.0,
    invertY = false
  ): void {
    const yawSens = isTouch ? 0.0068 : 0.0046;
    const heightSens = isTouch ? 0.018 : 0.014;
    rotateFollowCamera(this.followCam, deltaX, deltaY, yawSens, heightSens, {
      sensitivityMultiplier,
      invertY,
    });
  }

  setCameraSmoothing(enabled: boolean): void {
    this.followCam.smoothingEnabled = Boolean(enabled);
  }

  setPointerLockedCursor(locked: boolean): void {
    const cursor = locked ? 'none' : '';
    this.canvas.style.cursor = cursor;
    this.container.style.cursor = cursor;
  }

  setCameraZoom(zoom: number): number {
    return setFollowCameraZoom(this.followCam, zoom);
  }

  getCameraZoom(): number {
    return this.followCam.targetZoom || CAMERA_DEFAULT_ZOOM;
  }

  resetCameraOrientation(): void {
    this.followCam.targetYaw = 0;
    this.followCam.currentYaw = 0;
    this.followCam.targetPitch = 0;
    this.followCam.currentPitch = 0;
    this.followCam.initialized = false;
  }

  getCameraYaw(): number {
    return this.followCam.currentYaw;
  }

  getCameraPitch(): number {
    return this.followCam.currentPitch;
  }

  getCameraDistanceToPlayer(playerX: number, playerZ: number): number {
    return Math.hypot(
      this.followCam.position.x - playerX,
      this.followCam.position.z - playerZ
    );
  }

  getCameraHeight(): number {
    return this.followCam.position.y;
  }

  private updateCamera(state: SceneRenderState3D): void {
    const { dt, time, player, gameState, trauma, speedBoostActive } = state;
    const isLavaRise = state.worldTheme === 'LAVA_RISE';
    const isEnergyCore = state.worldTheme === 'ENERGY_CORE';

    const frame = stepFollowCamera(this.followCam, {
      dt,
      time,
      gameState,
      playerX: player.x,
      playerY: isLavaRise ? player.y : 0,
      playerZ: player.z,
      playerVx: player.vx,
      playerVz: player.vz,
      aspect: this.camera.aspect,
      speedBoostActive,
      isDashing: player.dashTimer > 0,
      corePulseIntensity: state.corePulseKick ?? 0,
      menuParallaxX: state.menuParallaxX ?? 0,
      menuParallaxY: state.menuParallaxY ?? 0,
      trauma,
      arenaRadius: isLavaRise
        ? LAVA_TOWER_RADIUS
        : isEnergyCore
        ? ENERGY_CORE_ARENA_RADIUS
        : undefined,
      minCameraY: isLavaRise
        ? (state.lavaSystem?.lavaHeight ?? LAVA_START_HEIGHT) + 3.2
        : 2.5,
    });

    if (Math.abs(this.camera.fov - frame.fov) > 0.04) {
      this.camera.fov = frame.fov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(frame.position.x, frame.position.y, frame.position.z);
    this.camera.lookAt(frame.lookAt.x, frame.lookAt.y, frame.lookAt.z);
  }

  private acquireBombVisual(type: BombType): BombVisual3D {
    const pool = this.bombPools[type];
    const reused = pool.pop();
    if (reused) return reused;
    const created = createBombVisual(
      type,
      this.qualitySettings.shadowsEnabled && !this.isSoftwareGl
    );
    this.scene.add(created.root);
    return created;
  }

  private syncBombs(bombs: BombEntity[], freezeActive: boolean, time: number): void {
    this.aliveIdSet.clear();

    for (let i = 0; i < bombs.length; i++) {
      const b = bombs[i];
      this.aliveIdSet.add(b.id);
      let vis = this.bombMeshes.get(b.id);
      if (!vis) {
        vis = this.acquireBombVisual(b.type);
        this.bombMeshes.set(b.id, vis);
      }

      // Frustum cull bombs far outside the camera view (generous bounding sphere covers floor ring + airborne body)
      const cullRadius = Math.max(b.blastRadius + 3, b.y * 0.55 + b.radius + 4);
      if (!this.isSphereVisible(b.x, b.y * 0.45, b.z, cullRadius)) {
        vis.root.visible = false;
        this.lastCulledCount++;
        continue;
      }

      vis.root.visible = true;
      vis.root.position.set(b.x, 0, b.z);
      vis.telegraphGroup.scale.setScalar(b.blastRadius);
      vis.bodyGroup.position.y = b.y;
      vis.bodyGroup.rotation.y = b.rotation;
      vis.bodyGroup.rotation.x = Math.sin(b.pulsePhase * 0.4) * 0.16;

      // Height-based floor warning circle urgency (outer perimeter + expanding impact-timing ring)
      const dropProgress = Math.max(0, Math.min(1, 1 - b.y / Math.max(1, b.spawnHeight)));
      const ringMat = vis.telegraphRing.material as THREE.MeshBasicMaterial;
      const impactMat = vis.telegraphImpactRing.material as THREE.MeshBasicMaterial;
      const fillMat = vis.telegraphFill.material as THREE.MeshBasicMaterial;
      const urgencyPulse = 0.85 + Math.sin(time * 16 + b.id) * 0.15;
      ringMat.opacity = (0.4 + dropProgress * 0.58) * urgencyPulse;
      impactMat.opacity = 0.28 + dropProgress * 0.68;
      fillMat.opacity = 0.08 + dropProgress * 0.24;
      const fillScale = 0.16 + dropProgress * 0.84;
      vis.telegraphFill.scale.setScalar(fillScale);
      vis.telegraphImpactRing.scale.setScalar(fillScale);
      vis.telegraphRing.rotation.z = time * 1.6;
      vis.telegraphImpactRing.rotation.z = -time * 2.4;

      // Vertical sky drop beam from floor up to bomb
      const beamHeight = Math.max(0.5, b.y);
      vis.dropBeam.scale.set(1, beamHeight, 1);
      vis.dropBeam.position.y = beamHeight * 0.5;
      (vis.dropBeam.material as THREE.MeshBasicMaterial).opacity = 0.16 + dropProgress * 0.22;

      // Cryo Freeze crystalline shell
      vis.freezeCage.visible = freezeActive;
      if (freezeActive) {
        vis.freezeCage.rotation.y = -time * 1.4;
      }
    }

    // Recycle completed bomb visuals into object pool (zero GPU dispose/recreate stalls!)
    for (const [id, vis] of this.bombMeshes.entries()) {
      if (!this.aliveIdSet.has(id)) {
        vis.root.visible = false;
        this.bombMeshes.delete(id);
        this.bombPools[vis.type].push(vis);
      }
    }
  }

  private syncExplosions(explosions: ExplosionEntity[]): void {
    this.aliveIdSet.clear();

    for (let i = 0; i < explosions.length; i++) {
      const exp = explosions[i];
      this.aliveIdSet.add(exp.id);
      let vis = this.explosionMeshes.get(exp.id);
      if (!vis) {
        vis = this.explosionPool.pop() ?? createExplosionVisual(exp.primaryColor, exp.secondaryColor);
        if (!vis.root.parent) {
          this.scene.add(vis.root);
        }
        vis.configure(exp.primaryColor, exp.secondaryColor);
        this.explosionMeshes.set(exp.id, vis);
      }

      if (!this.isSphereVisible(exp.x, exp.maxRadius * 0.3, exp.z, exp.maxRadius + 4)) {
        vis.root.visible = false;
        this.lastCulledCount++;
        continue;
      }

      vis.root.visible = true;
      const progress = Math.max(0, Math.min(1, exp.age / Math.max(0.01, exp.duration)));
      const fade = 1 - progress;

      vis.root.position.set(exp.x, 0, exp.z);

      const flashFade = Math.max(0, 1 - progress * 2.2);
      const flashR = Math.max(0.35, exp.currentRadius * 0.42 * (1 - progress * 0.4));
      vis.flashMesh.scale.setScalar(flashR);
      vis.flashMesh.visible = flashFade > 0.02;
      vis.flashMat.opacity = flashFade * 0.95;

      const fireballR = exp.currentRadius * (0.62 * (1 - progress * 0.3));
      vis.coreMesh.scale.set(fireballR, fireballR * (0.78 + progress * 0.25), fireballR);
      vis.coreMesh.rotation.y = exp.age * 3.8;
      vis.coreMat.opacity = fade * 0.88;

      vis.shockRing.scale.setScalar(Math.max(0.5, exp.currentRadius));
      vis.ringMat.opacity = fade * 0.95;

      const waveR = Math.max(0.5, exp.currentRadius * (0.72 + progress * 0.45));
      vis.waveTorus.scale.setScalar(waveR);
      vis.waveTorus.position.y = 0.65 + progress * exp.maxRadius * 0.42;
      vis.waveTorus.rotation.z = exp.age * 2.5;
      vis.waveMat.opacity = fade * fade * 0.85;

      vis.groundFlash.scale.setScalar(Math.max(0.5, exp.currentRadius * 0.96));
      vis.groundMat.opacity = fade * fade * 0.42;

      // Stage 5-6: Billowing dark smoke plume rising & dissipating after fireball peak
      const smokeActive = progress > 0.12;
      vis.smokeGroup.visible = smokeActive;
      if (smokeActive) {
        const smokeP = (progress - 0.12) / 0.88;
        const smokeScale = Math.max(0.45, exp.maxRadius * (0.28 + smokeP * 0.68));
        vis.smokeGroup.position.y = 0.65 + smokeP * exp.maxRadius * 0.46;
        vis.smokeGroup.scale.set(smokeScale, smokeScale * (0.82 + smokeP * 0.35), smokeScale);
        vis.smokeGroup.rotation.y = exp.age * 0.95;
        vis.smokeMat.opacity = Math.sin(smokeP * Math.PI) * 0.46 * (1 - smokeP * 0.32);
      }
    }

    for (const [id, vis] of this.explosionMeshes.entries()) {
      if (!this.aliveIdSet.has(id)) {
        vis.root.visible = false;
        this.explosionMeshes.delete(id);
        this.explosionPool.push(vis);
      }
    }
  }

  private syncToxicZones(zones: ToxicZoneEntity[], time: number): void {
    this.aliveIdSet.clear();

    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      this.aliveIdSet.add(z.id);
      let vis = this.toxicMeshes.get(z.id);
      if (!vis) {
        vis = this.toxicPool.pop() ?? createToxicZoneVisual();
        if (!vis.root.parent) {
          this.scene.add(vis.root);
        }
        this.toxicMeshes.set(z.id, vis);
      }

      if (!this.isSphereVisible(z.x, 0.5, z.z, z.radius + 2.5)) {
        vis.root.visible = false;
        this.lastCulledCount++;
        continue;
      }

      vis.root.visible = true;
      vis.root.position.set(z.x, 0, z.z);
      const fadeOut = z.age > z.duration - 1.0 ? Math.max(0, (z.duration - z.age) / 1.0) : 1;
      const pulse = 1 + Math.sin(time * 5.2 + z.id) * 0.04;
      vis.poolMesh.scale.setScalar(z.radius * pulse);
      vis.rimMesh.scale.setScalar(z.radius);
      vis.poolMat.opacity = 0.3 * fadeOut;
      vis.rimMat.opacity = 0.78 * fadeOut;
      vis.rimMesh.rotation.z = time * 0.9;
    }

    for (const [id, vis] of this.toxicMeshes.entries()) {
      if (!this.aliveIdSet.has(id)) {
        vis.root.visible = false;
        this.toxicMeshes.delete(id);
        this.toxicPool.push(vis);
      }
    }
  }

  private syncCoins(coins: CoinEntity[]): void {
    this.aliveIdSet.clear();

    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      this.aliveIdSet.add(c.id);
      let vis = this.coinMeshes.get(c.id);
      if (!vis) {
        vis = this.coinPool.pop() ?? createCoinVisual();
        if (!vis.root.parent) {
          this.scene.add(vis.root);
        }
        this.coinMeshes.set(c.id, vis);
      }

      const baseY = c.y ?? 0;
      if (!this.isSphereVisible(c.x, baseY + 1.35, c.z, 2.8)) {
        vis.root.visible = false;
        this.lastCulledCount++;
        continue;
      }

      vis.root.visible = true;
      vis.root.position.set(c.x, baseY, c.z);
      vis.coinGroup.position.y = 1.35 + Math.sin(c.spinPhase * 0.7) * 0.25;
      vis.coinGroup.rotation.y = c.spinPhase;
    }

    for (const [id, vis] of this.coinMeshes.entries()) {
      if (!this.aliveIdSet.has(id)) {
        vis.root.visible = false;
        this.coinMeshes.delete(id);
        this.coinPool.push(vis);
      }
    }
  }

  private syncPickups(pickups: PowerUpPickup[], time: number): void {
    this.aliveIdSet.clear();

    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      this.aliveIdSet.add(p.id);
      let vis = this.pickupMeshes.get(p.id);
      if (!vis) {
        const pool = this.pickupPools[p.type];
        vis = pool.pop() ?? createPowerUpVisual(p.type);
        if (!vis.root.parent) {
          this.scene.add(vis.root);
        }
        this.pickupMeshes.set(p.id, vis);
      }

      const baseY = p.y ?? 0;
      if (!this.isSphereVisible(p.x, baseY + 1.85, p.z, 3.6)) {
        vis.root.visible = false;
        this.lastCulledCount++;
        continue;
      }

      vis.root.visible = true;
      vis.root.position.set(p.x, baseY, p.z);
      vis.orbGroup.position.y = 1.85 + Math.sin(p.bobPhase) * 0.35;
      vis.orbGroup.rotation.y = time * 1.8;
      vis.orbGroup.rotation.x = Math.sin(p.bobPhase * 0.6) * 0.22;
      const haloScale = 1 + Math.sin(time * 4.5 + p.id) * 0.1;
      vis.halo.scale.setScalar(haloScale);
    }

    for (const [id, vis] of this.pickupMeshes.entries()) {
      if (!this.aliveIdSet.has(id)) {
        vis.root.visible = false;
        this.pickupMeshes.delete(id);
        this.pickupPools[vis.type].push(vis);
      }
    }
  }

  private syncParticles(pool: ParticlePool): void {
    const list = pool.particles;
    const limit = Math.min(pool.maxActive, this.qualitySettings.maxParticles);
    let activeCount = 0;

    for (let i = 0; i < limit; i++) {
      const p = list[i];
      if (!p.active) continue;

      // Frustum cull off-screen particles so GPU doesn't shade sparks behind the camera
      if (!this.isSphereVisible(p.x, p.y, p.z, p.size + 1.2)) {
        continue;
      }

      const life = Math.max(0, 1 - p.age / Math.max(0.01, p.duration));
      const scale = Math.max(0.05, p.size * life);

      this.scratchPos.set(p.x, p.y, p.z);
      this.scratchScale.setScalar(scale);
      this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.particleMesh.setMatrixAt(activeCount, this.scratchMat4);

      this.scratchColor.set(p.color);
      this.particleMesh.setColorAt(activeCount, this.scratchColor);
      activeCount++;
    }

    this.particleMesh.count = activeCount;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.pendingAfterDrawTimer !== null) {
      window.clearTimeout(this.pendingAfterDrawTimer);
      this.pendingAfterDrawTimer = null;
    }

    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const vis of this.bombMeshes.values()) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.bombMeshes.clear();
    for (const type of ALL_BOMB_TYPES) {
      for (const vis of this.bombPools[type]) {
        this.scene.remove(vis.root);
        vis.dispose();
      }
      this.bombPools[type].length = 0;
    }

    for (const vis of this.explosionMeshes.values()) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.explosionMeshes.clear();
    for (const vis of this.explosionPool) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.explosionPool.length = 0;

    for (const vis of this.toxicMeshes.values()) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.toxicMeshes.clear();
    for (const vis of this.toxicPool) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.toxicPool.length = 0;

    for (const vis of this.coinMeshes.values()) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.coinMeshes.clear();
    for (const vis of this.coinPool) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.coinPool.length = 0;

    for (const vis of this.pickupMeshes.values()) {
      this.scene.remove(vis.root);
      vis.dispose();
    }
    this.pickupMeshes.clear();
    for (const type of ALL_POWERUP_TYPES) {
      for (const vis of this.pickupPools[type]) {
        this.scene.remove(vis.root);
        vis.dispose();
      }
      this.pickupPools[type].length = 0;
    }

    this.scene.remove(this.particleMesh);
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();

    this.scene.remove(this.explosionLight);
    this.scene.remove(this.robot.root);
    this.robot.dispose();
    this.hazardVisuals.dispose();
    this.energyCoreArena?.dispose();
    this.energyCoreArena = null;
    this.lavaRiseArena?.dispose();
    this.lavaRiseArena = null;
    this.world.dispose();

    this.disposeComposer();

    this.envRT.dispose();
    this.renderer.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
