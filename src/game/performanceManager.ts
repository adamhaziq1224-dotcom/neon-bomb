import { QualityPreset, QualitySettings } from './types';

export type PerformanceProfile = 'ULTRA' | 'HIGH' | 'BALANCED' | 'PERFORMANCE' | 'EXTREME';
export type PerformanceMode = 'AUTO' | PerformanceProfile;

export type ShadowQuality = 'OFF' | 'LOW' | 'MEDIUM' | 'HIGH';
export type EffectsQuality = 'OFF' | 'LOW' | 'MEDIUM' | 'HIGH';
export type ParticleQuality = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
export type FloorDetailQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
export type FpsTargetOption = 'AUTO' | 30 | 45 | 60;

export interface FloorDetailSpec {
  quality: FloorDetailQuality;
  label: string;
  textureSize: 512 | 1024 | 2048;
  roughnessMapSize: 256 | 512 | 1024;
  bumpMapSize: 0 | 512 | 1024;
  anisotropyCap: 1 | 4 | 8 | 16;
  bumpEnabled: boolean;
  bumpScale: number;
  microDetailLevel: 0 | 1 | 2 | 3;
}

export const FLOOR_DETAIL_SPECS: Record<FloorDetailQuality, FloorDetailSpec> = {
  LOW: {
    quality: 'LOW',
    label: 'LOW',
    textureSize: 512,
    roughnessMapSize: 256,
    bumpMapSize: 0,
    anisotropyCap: 1,
    bumpEnabled: false,
    bumpScale: 0,
    microDetailLevel: 0,
  },
  MEDIUM: {
    quality: 'MEDIUM',
    label: 'MEDIUM',
    textureSize: 1024,
    roughnessMapSize: 512,
    bumpMapSize: 0,
    anisotropyCap: 4,
    bumpEnabled: false,
    bumpScale: 0,
    microDetailLevel: 1,
  },
  HIGH: {
    quality: 'HIGH',
    label: 'HIGH',
    textureSize: 2048,
    roughnessMapSize: 1024,
    bumpMapSize: 512,
    anisotropyCap: 8,
    bumpEnabled: true,
    bumpScale: 0.24,
    microDetailLevel: 2,
  },
  ULTRA: {
    quality: 'ULTRA',
    label: 'ULTRA',
    textureSize: 2048,
    roughnessMapSize: 1024,
    bumpMapSize: 1024,
    anisotropyCap: 16,
    bumpEnabled: true,
    bumpScale: 0.36,
    microDetailLevel: 3,
  },
};

export function getFloorDetailSpec(quality: FloorDetailQuality): FloorDetailSpec {
  return FLOOR_DETAIL_SPECS[quality];
}

export function isValidFloorDetailQuality(v: unknown): v is FloorDetailQuality {
  return v === 'LOW' || v === 'MEDIUM' || v === 'HIGH' || v === 'ULTRA';
}

export type DeviceCategory =
  | 'HIGH_END_PC'
  | 'STANDARD_PC'
  | 'LOW_END_LAPTOP'
  | 'TABLET'
  | 'MOBILE'
  | 'SOFTWARE_GL';

export const PERFORMANCE_PROFILE_ORDER: readonly PerformanceProfile[] = [
  'EXTREME',
  'PERFORMANCE',
  'BALANCED',
  'HIGH',
  'ULTRA',
] as const;

export interface PerformanceProfileSpec {
  profile: PerformanceProfile;
  label: string;
  shortLabel: string;
  description: string;
  legacyPreset: QualityPreset;
  defaultRenderScale: number;
  minRenderScale: number;
  maxRenderScale: number;
  maxPixelRatio: number;
  maxRenderPixels: number; // Hard cap on internal width*height pixels to prevent tablet/iPad OOM
  textureResolutionScale: number; // 1.0 (2048), 0.5 (1024), 0.25 (512)
  floorDetailQuality: FloorDetailQuality;
  shadowQuality: ShadowQuality;
  shadowMapSize: number; // 0, 512, 1024, 2048
  effectsQuality: EffectsQuality;
  bloomEnabled: boolean;
  bloomStrength: number;
  particleQuality: ParticleQuality;
  maxParticles: number;
  particleEmitScale: number;
  particleCullDistance: number;
  envLightCount: number;
  rainDropCount: number;
  steamPuffCount: number;
  ambientMoteCount: number;
  explosionLightEnabled: boolean;
  drawDistance: number;
  reflectionsEnabled: boolean;
  skylineVisible: boolean;
  envAnimRate: number; // 1.0 = every frame, 0.5 = half cadence, 0.25 = minimal
  lavaBubblesEnabled: boolean;
  lavaEmberScale: number;
  lavaSmokeScale: number;
  lavaVerticalCullRange: number;
  defaultFpsTarget: 30 | 45 | 60;
}

export const PERFORMANCE_PROFILES: Record<PerformanceProfile, PerformanceProfileSpec> = {
  ULTRA: {
    profile: 'ULTRA',
    label: 'ULTRA',
    shortLabel: 'ULTRA',
    description: 'Full native resolution, crisp shadows, full bloom, lighting & particles.',
    legacyPreset: QualityPreset.HIGH,
    defaultRenderScale: 1.0,
    minRenderScale: 0.9,
    maxRenderScale: 1.0,
    maxPixelRatio: 2.0,
    maxRenderPixels: 3_686_400, // Up to ~2560x1440
    textureResolutionScale: 1.0,
    floorDetailQuality: 'ULTRA',
    shadowQuality: 'HIGH',
    shadowMapSize: 2048,
    effectsQuality: 'HIGH',
    bloomEnabled: true,
    bloomStrength: 0.54,
    particleQuality: 'HIGH',
    maxParticles: 260,
    particleEmitScale: 1.0,
    particleCullDistance: 175,
    envLightCount: 4,
    rainDropCount: 540,
    steamPuffCount: 76,
    ambientMoteCount: 120,
    explosionLightEnabled: true,
    drawDistance: 740,
    reflectionsEnabled: true,
    skylineVisible: true,
    envAnimRate: 1.0,
    lavaBubblesEnabled: true,
    lavaEmberScale: 1.0,
    lavaSmokeScale: 1.0,
    lavaVerticalCullRange: 260,
    defaultFpsTarget: 60,
  },
  HIGH: {
    profile: 'HIGH',
    label: 'HIGH',
    shortLabel: 'HIGH',
    description: 'High visual fidelity with optimized shadows, bloom & 60 FPS pacing.',
    legacyPreset: QualityPreset.HIGH,
    defaultRenderScale: 0.95,
    minRenderScale: 0.85,
    maxRenderScale: 1.0,
    maxPixelRatio: 1.75,
    maxRenderPixels: 2_304_000, // ~1920x1200 cap
    textureResolutionScale: 1.0,
    floorDetailQuality: 'HIGH',
    shadowQuality: 'MEDIUM',
    shadowMapSize: 1024,
    effectsQuality: 'MEDIUM',
    bloomEnabled: true,
    bloomStrength: 0.45,
    particleQuality: 'HIGH',
    maxParticles: 200,
    particleEmitScale: 0.85,
    particleCullDistance: 150,
    envLightCount: 3,
    rainDropCount: 400,
    steamPuffCount: 56,
    ambientMoteCount: 88,
    explosionLightEnabled: true,
    drawDistance: 640,
    reflectionsEnabled: true,
    skylineVisible: true,
    envAnimRate: 1.0,
    lavaBubblesEnabled: true,
    lavaEmberScale: 0.85,
    lavaSmokeScale: 0.8,
    lavaVerticalCullRange: 180,
    defaultFpsTarget: 60,
  },
  BALANCED: {
    profile: 'BALANCED',
    label: 'BALANCED',
    shortLabel: 'BAL',
    description: 'Smooth performance for laptops & modern tablets with scaled resolution.',
    legacyPreset: QualityPreset.MEDIUM,
    defaultRenderScale: 0.82,
    minRenderScale: 0.72,
    maxRenderScale: 0.9,
    maxPixelRatio: 1.35,
    maxRenderPixels: 1_228_800, // ~1280x960 cap (prevents iPad/tablet 3M+ pixel FBO blowup)
    textureResolutionScale: 0.5,
    floorDetailQuality: 'MEDIUM',
    shadowQuality: 'LOW',
    shadowMapSize: 512,
    effectsQuality: 'LOW',
    bloomEnabled: false, // HDR HalfFloat bloom disabled by default on Balanced to prevent tablet OOM
    bloomStrength: 0.34,
    particleQuality: 'MEDIUM',
    maxParticles: 130,
    particleEmitScale: 0.65,
    particleCullDistance: 120,
    envLightCount: 2,
    rainDropCount: 240,
    steamPuffCount: 32,
    ambientMoteCount: 52,
    explosionLightEnabled: true,
    drawDistance: 500,
    reflectionsEnabled: true,
    skylineVisible: true,
    envAnimRate: 0.75,
    lavaBubblesEnabled: true,
    lavaEmberScale: 0.55,
    lavaSmokeScale: 0.5,
    lavaVerticalCullRange: 96,
    defaultFpsTarget: 60,
  },
  PERFORMANCE: {
    profile: 'PERFORMANCE',
    label: 'PERFORMANCE',
    shortLabel: 'PERF',
    description: 'Low-end laptop & tablet optimization: no shadows or bloom, steady 30-45 FPS.',
    legacyPreset: QualityPreset.LOW,
    defaultRenderScale: 0.68,
    minRenderScale: 0.58,
    maxRenderScale: 0.76,
    maxPixelRatio: 1.1,
    maxRenderPixels: 786_432, // ~1024x768 cap
    textureResolutionScale: 0.5,
    floorDetailQuality: 'LOW',
    shadowQuality: 'OFF',
    shadowMapSize: 0,
    effectsQuality: 'OFF',
    bloomEnabled: false,
    bloomStrength: 0,
    particleQuality: 'LOW',
    maxParticles: 76,
    particleEmitScale: 0.48,
    particleCullDistance: 92,
    envLightCount: 0,
    rainDropCount: 110,
    steamPuffCount: 14,
    ambientMoteCount: 24,
    explosionLightEnabled: false,
    drawDistance: 370,
    reflectionsEnabled: false,
    skylineVisible: true,
    envAnimRate: 0.5,
    lavaBubblesEnabled: false,
    lavaEmberScale: 0.32,
    lavaSmokeScale: 0.25,
    lavaVerticalCullRange: 72,
    defaultFpsTarget: 30,
  },
  EXTREME: {
    profile: 'EXTREME',
    label: 'EXTREME PERF',
    shortLabel: 'EXTREME',
    description: 'Crash-prevention & max stability mode for constrained tablets & mobile.',
    legacyPreset: QualityPreset.LOW,
    defaultRenderScale: 0.56,
    minRenderScale: 0.5,
    maxRenderScale: 0.65,
    maxPixelRatio: 1.0,
    maxRenderPixels: 518_400, // ~960x540 cap
    textureResolutionScale: 0.25,
    floorDetailQuality: 'LOW',
    shadowQuality: 'OFF',
    shadowMapSize: 0,
    effectsQuality: 'OFF',
    bloomEnabled: false,
    bloomStrength: 0,
    particleQuality: 'MINIMAL',
    maxParticles: 36,
    particleEmitScale: 0.3,
    particleCullDistance: 68,
    envLightCount: 0,
    rainDropCount: 0,
    steamPuffCount: 0,
    ambientMoteCount: 0,
    explosionLightEnabled: false,
    drawDistance: 280,
    reflectionsEnabled: false,
    skylineVisible: false,
    envAnimRate: 0.25,
    lavaBubblesEnabled: false,
    lavaEmberScale: 0.16,
    lavaSmokeScale: 0,
    lavaVerticalCullRange: 54,
    defaultFpsTarget: 30,
  },
};

export interface GraphicsUserSettings {
  mode: PerformanceMode;
  renderScaleOverride: number | 'AUTO'; // 0.50 .. 1.00 or 'AUTO'
  shadowsOverride: ShadowQuality | 'AUTO';
  effectsOverride: EffectsQuality | 'AUTO';
  particlesOverride: ParticleQuality | 'AUTO';
  floorDetailOverride: FloorDetailQuality | 'AUTO';
  fpsTarget: FpsTargetOption;
  showPerformanceMonitor: boolean;
}

export const DEFAULT_GRAPHICS_USER_SETTINGS: GraphicsUserSettings = {
  mode: 'AUTO',
  renderScaleOverride: 'AUTO',
  shadowsOverride: 'AUTO',
  effectsOverride: 'AUTO',
  particlesOverride: 'AUTO',
  floorDetailOverride: 'AUTO',
  fpsTarget: 'AUTO',
  showPerformanceMonitor: false,
};

export interface DeviceCapabilitiesInput {
  isSoftwareGl: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isTouch: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  devicePixelRatio?: number;
  screenWidth?: number;
  screenHeight?: number;
  maxTextureSize?: number;
  webgl2Supported?: boolean;
  gpuRenderer?: string;
  reducedMotion?: boolean;
  saveData?: boolean;
}

export interface DeviceCapabilityReport {
  category: DeviceCategory;
  categoryLabel: string;
  score: number; // 0..100
  recommendedProfile: PerformanceProfile;
  recommendedFpsTarget: 30 | 45 | 60;
  recommendedTextureSize: 512 | 1024 | 2048;
  isSoftwareGl: boolean;
  isTouchDevice: boolean;
  isTablet: boolean;
  isMobile: boolean;
  gpuSummary: string;
  memoryGb: number | null;
  cpuCores: number | null;
}

export interface EffectiveGraphicsConfig extends QualitySettings {
  profile: PerformanceProfile;
  mode: PerformanceMode;
  renderScale: number;
  maxRenderPixels: number;
  textureResolutionScale: number;
  floorDetailQuality: FloorDetailQuality;
  floorTextureSize: 512 | 1024 | 2048;
  floorRoughnessSize: 256 | 512 | 1024;
  floorBumpSize: 0 | 512 | 1024;
  floorAnisotropy: number;
  floorBumpEnabled: boolean;
  floorBumpScale: number;
  floorMicroDetailLevel: 0 | 1 | 2 | 3;
  shadowQuality: ShadowQuality;
  shadowMapSize: number;
  effectsQuality: EffectsQuality;
  particleQuality: ParticleQuality;
  particleCullDistance: number;
  drawDistance: number;
  reflectionsEnabled: boolean;
  skylineVisible: boolean;
  envAnimRate: number;
  lavaBubblesEnabled: boolean;
  lavaEmberScale: number;
  lavaSmokeScale: number;
  lavaVerticalCullRange: number;
  targetFps: 30 | 45 | 60;
}

export interface PerformanceHudTelemetry {
  fps: number;
  averageFps: number;
  frameTimeMs: number;
  stabilityPct: number;
  activeProfile: PerformanceProfile;
  mode: PerformanceMode;
  renderScale: number;
  targetFps: 30 | 45 | 60;
  shadowsQuality: ShadowQuality;
  effectsQuality: EffectsQuality;
  particleQuality: ParticleQuality;
  floorDetailQuality: FloorDetailQuality;
  deviceCategory: DeviceCategory;
  deviceLabel: string;
  isAutoAdapting: boolean;
  manualPerformanceWarning: boolean;
  lastAdaptationReason: string | null;
}

export function legacyPresetToProfile(preset: QualityPreset): PerformanceProfile {
  if (preset === QualityPreset.LOW) return 'PERFORMANCE';
  if (preset === QualityPreset.MEDIUM) return 'BALANCED';
  return 'HIGH';
}

export function profileToLegacyPreset(profile: PerformanceProfile): QualityPreset {
  return PERFORMANCE_PROFILES[profile].legacyPreset;
}

export function getProfileIndex(profile: PerformanceProfile): number {
  return PERFORMANCE_PROFILE_ORDER.indexOf(profile);
}

export function stepProfileDown(profile: PerformanceProfile): PerformanceProfile {
  const idx = getProfileIndex(profile);
  return idx > 0 ? PERFORMANCE_PROFILE_ORDER[idx - 1] : 'EXTREME';
}

export function stepProfileUp(
  profile: PerformanceProfile,
  maxAllowedProfile: PerformanceProfile = 'ULTRA'
): PerformanceProfile {
  const idx = getProfileIndex(profile);
  const maxIdx = getProfileIndex(maxAllowedProfile);
  if (idx < maxIdx) {
    return PERFORMANCE_PROFILE_ORDER[idx + 1];
  }
  return profile;
}

function scoreGpuRenderer(renderer: string): { delta: number; label: string; isDiscreteHigh: boolean } {
  const r = renderer.trim();
  if (!r) return { delta: 0, label: 'Standard GPU', isDiscreteHigh: false };

  if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(r)) {
    return { delta: -60, label: 'Software Renderer', isDiscreteHigh: false };
  }
  if (/RTX\s?(30|40|50)|RX\s?(6[789]|7[789]|90)|Apple M[234]\s?(Pro|Max|Ultra)|Radeon Pro/i.test(r)) {
    return { delta: 24, label: 'High-End GPU', isDiscreteHigh: true };
  }
  if (/RTX|GTX\s?(10[678]|16|20)|RX\s?(5[67]|6[56]|76)|Apple M[1234]|Arc A|Radeon Graphics/i.test(r)) {
    return { delta: 14, label: 'Mid-High GPU', isDiscreteHigh: false };
  }
  if (/Apple GPU|Adreno \(TM\) [678]|Mali-G7[789]|Mali-G[89]|Immortalis/i.test(r)) {
    return { delta: -4, label: 'Mobile/Tablet GPU', isDiscreteHigh: false };
  }
  if (/Mali-G[3456]|Mali-T|Adreno \(TM\) [345]|PowerVR|Intel\(R\) (HD|UHD|Iris)|Intel UHD/i.test(r)) {
    return { delta: -16, label: 'Integrated/Mobile GPU', isDiscreteHigh: false };
  }
  return { delta: 0, label: 'Hardware GPU', isDiscreteHigh: false };
}

/**
 * Pure, deterministic multi-signal device capability scorer.
 * Works cleanly even when browser privacy settings omit deviceMemory or GPU strings.
 */
export function classifyDeviceCapabilities(input: DeviceCapabilitiesInput): DeviceCapabilityReport {
  const cores =
    typeof input.hardwareConcurrency === 'number' && Number.isFinite(input.hardwareConcurrency)
      ? Math.max(1, Math.floor(input.hardwareConcurrency))
      : null;
  const mem =
    typeof input.deviceMemory === 'number' && Number.isFinite(input.deviceMemory)
      ? Math.max(0.5, input.deviceMemory)
      : null;
  const dpr =
    typeof input.devicePixelRatio === 'number' && Number.isFinite(input.devicePixelRatio)
      ? Math.max(1, input.devicePixelRatio)
      : 1;
  const maxTex =
    typeof input.maxTextureSize === 'number' && Number.isFinite(input.maxTextureSize)
      ? input.maxTextureSize
      : 4096;
  const webgl2 = input.webgl2Supported !== false;
  const gpuInfo = scoreGpuRenderer(input.gpuRenderer || '');

  if (input.isSoftwareGl) {
    return {
      category: 'SOFTWARE_GL',
      categoryLabel: 'Software WebGL',
      score: 12,
      recommendedProfile: 'EXTREME',
      recommendedFpsTarget: 30,
      recommendedTextureSize: 512,
      isSoftwareGl: true,
      isTouchDevice: input.isTouch,
      isTablet: input.isTablet,
      isMobile: input.isMobile,
      gpuSummary: gpuInfo.label,
      memoryGb: mem,
      cpuCores: cores,
    };
  }

  let score = 58;

  // CPU cores signal
  if (cores !== null) {
    if (cores >= 12) score += 16;
    else if (cores >= 8) score += 10;
    else if (cores >= 6) score += 4;
    else if (cores <= 2) score -= 22;
    else if (cores <= 4) score -= 12;
  }

  // RAM signal (when exposed by browser)
  if (mem !== null) {
    if (mem >= 16) score += 16;
    else if (mem >= 8) score += 8;
    else if (mem <= 2) score -= 28;
    else if (mem <= 4) score -= 16;
  } else if (input.isTablet || input.isMobile) {
    // Safari/iPadOS hides navigator.deviceMemory; apply a modest conservative bias without over-penalizing modern iPads
    score -= 5;
  }

  // WebGL & texture limits
  if (!webgl2) score -= 18;
  if (maxTex < 4096) score -= 18;
  else if (maxTex >= 16384 && !input.isMobile && !input.isTablet) score += 6;

  // GPU tier signal
  score += gpuInfo.delta;

  // Device form-factor thermal & bandwidth budget
  if (input.isMobile) {
    score -= 20;
  } else if (input.isTablet) {
    score -= 14;
  }

  // High-DPI large screens on touch devices multiply fill-rate stress dramatically
  const screenPixels = (input.screenWidth || 1280) * (input.screenHeight || 720) * dpr * dpr;
  if ((input.isTablet || input.isMobile) && screenPixels > 3_500_000) {
    score -= 4;
  }

  if (input.reducedMotion) score -= 6;
  if (input.saveData) score -= 12;

  score = Math.max(0, Math.min(100, Math.round(score)));

  let category: DeviceCategory;
  let categoryLabel: string;
  if (input.isMobile) {
    category = 'MOBILE';
    categoryLabel = 'Mobile Device';
  } else if (input.isTablet) {
    category = 'TABLET';
    categoryLabel = 'Tablet / iPad';
  } else if (score >= 80 && (gpuInfo.isDiscreteHigh || (cores ?? 0) >= 8)) {
    category = 'HIGH_END_PC';
    categoryLabel = 'Gaming PC';
  } else if (score >= 54) {
    category = 'STANDARD_PC';
    categoryLabel = 'Desktop / Laptop';
  } else {
    category = 'LOW_END_LAPTOP';
    categoryLabel = 'Low-Power Laptop';
  }

  // Select conservative, crash-safe starting profile per hardware class
  let recommendedProfile: PerformanceProfile;
  if (category === 'MOBILE') {
    recommendedProfile = score >= 46 ? 'PERFORMANCE' : 'EXTREME';
  } else if (category === 'TABLET') {
    // Tablets default to BALANCED on strong chips (M-series / Snapdragon 8 / high cores),
    // PERFORMANCE on standard/older tablets, EXTREME on constrained RAM tablets.
    if (score >= 56) recommendedProfile = 'BALANCED';
    else if (score >= 30) recommendedProfile = 'PERFORMANCE';
    else recommendedProfile = 'EXTREME';
  } else if (category === 'HIGH_END_PC') {
    recommendedProfile = score >= 88 ? 'ULTRA' : 'HIGH';
  } else if (category === 'STANDARD_PC') {
    recommendedProfile = score >= 68 ? 'HIGH' : 'BALANCED';
  } else {
    recommendedProfile = score >= 36 ? 'PERFORMANCE' : 'EXTREME';
  }

  const recommendedFpsTarget: 30 | 45 | 60 =
    category === 'MOBILE' || recommendedProfile === 'EXTREME'
      ? 30
      : recommendedProfile === 'PERFORMANCE'
      ? category === 'TABLET'
        ? 30
        : 45
      : 60;

  const recommendedTextureSize: 512 | 1024 | 2048 =
    recommendedProfile === 'ULTRA' || recommendedProfile === 'HIGH'
      ? 2048
      : recommendedProfile === 'BALANCED'
      ? 1024
      : 512;

  return {
    category,
    categoryLabel,
    score,
    recommendedProfile,
    recommendedFpsTarget,
    recommendedTextureSize,
    isSoftwareGl: false,
    isTouchDevice: input.isTouch,
    isTablet: input.isTablet,
    isMobile: input.isMobile,
    gpuSummary: gpuInfo.label,
    memoryGb: mem,
    cpuCores: cores,
  };
}

/**
 * Probes browser hardware & WebGL capabilities safely with full fallbacks.
 */
export function detectBrowserDeviceCapabilities(
  glContext?: WebGLRenderingContext | WebGL2RenderingContext | null
): DeviceCapabilityReport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return classifyDeviceCapabilities({
      isSoftwareGl: false,
      isMobile: false,
      isTablet: false,
      isTouch: false,
      hardwareConcurrency: 8,
      deviceMemory: 8,
    });
  }

  const ua = navigator.userAgent || '';
  const maxTouch = navigator.maxTouchPoints || 0;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouch > 1);
  const isAndroidTablet = /Android/i.test(ua) && !/Mobile/i.test(ua);
  const isMobile = /iPhone|iPod|Android.*Mobile|Mobile/i.test(ua) || window.innerWidth <= 640;
  const isTablet =
    isIPad ||
    isAndroidTablet ||
    (!isMobile && (coarsePointer || maxTouch > 1) && window.innerWidth <= 1366);
  const isTouch = isMobile || isTablet || coarsePointer || maxTouch > 1;

  let isSoftwareGl = false;
  let maxTextureSize = 4096;
  let webgl2Supported = true;
  let gpuRenderer = '';

  try {
    let gl = glContext ?? null;
    if (!gl && typeof document !== 'undefined') {
      const probe = document.createElement('canvas');
      gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as
        | WebGLRenderingContext
        | WebGL2RenderingContext
        | null;
      webgl2Supported = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    } else if (gl) {
      webgl2Supported = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    }

    if (!gl) {
      isSoftwareGl = true;
      webgl2Supported = false;
    } else {
      const texParam = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if (typeof texParam === 'number' && Number.isFinite(texParam)) {
        maxTextureSize = texParam;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
        if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(gpuRenderer)) {
          isSoftwareGl = true;
        }
      }
    }
  } catch {
    isSoftwareGl = true;
  }

  const navAny = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return classifyDeviceCapabilities({
    isSoftwareGl,
    isMobile,
    isTablet,
    isTouch,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navAny.deviceMemory,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: window.screen?.width || window.innerWidth,
    screenHeight: window.screen?.height || window.innerHeight,
    maxTextureSize,
    webgl2Supported,
    gpuRenderer,
    reducedMotion,
    saveData: Boolean(navAny.connection?.saveData),
  });
}

export function clampRenderScale(value: number): number {
  if (!Number.isFinite(value)) return 1.0;
  return Math.max(0.5, Math.min(1.0, Math.round(value * 100) / 100));
}

/**
 * Resolves the active profile + user overrides + dynamic render scale into a concrete
 * EffectiveGraphicsConfig consumed by Three.js renderer, worlds, and particle pool.
 */
export function resolveEffectiveGraphicsConfig(
  userSettings: GraphicsUserSettings,
  activeProfile: PerformanceProfile,
  dynamicRenderScale: number,
  deviceReport: DeviceCapabilityReport
): EffectiveGraphicsConfig {
  const effectiveProfile: PerformanceProfile =
    userSettings.mode === 'AUTO' ? activeProfile : userSettings.mode;
  const spec = PERFORMANCE_PROFILES[effectiveProfile];

  const renderScale =
    userSettings.renderScaleOverride === 'AUTO'
      ? clampRenderScale(
          userSettings.mode === 'AUTO'
            ? Math.max(spec.minRenderScale, Math.min(spec.maxRenderScale, dynamicRenderScale))
            : spec.defaultRenderScale
        )
      : clampRenderScale(userSettings.renderScaleOverride);

  const shadowQuality: ShadowQuality = deviceReport.isSoftwareGl
    ? 'OFF'
    : userSettings.shadowsOverride === 'AUTO'
    ? spec.shadowQuality
    : userSettings.shadowsOverride;

  const shadowMapSize =
    shadowQuality === 'HIGH'
      ? 2048
      : shadowQuality === 'MEDIUM'
      ? 1024
      : shadowQuality === 'LOW'
      ? 512
      : 0;
  const shadowsEnabled = shadowQuality !== 'OFF' && !deviceReport.isSoftwareGl;

  const effectsQuality: EffectsQuality = deviceReport.isSoftwareGl
    ? 'OFF'
    : userSettings.effectsOverride === 'AUTO'
    ? spec.effectsQuality
    : userSettings.effectsOverride;

  // Bloom only on HIGH/MEDIUM effects (or explicit user override) and never on software WebGL
  const bloomEnabled =
    !deviceReport.isSoftwareGl &&
    (userSettings.effectsOverride === 'AUTO'
      ? spec.bloomEnabled
      : effectsQuality === 'HIGH' || effectsQuality === 'MEDIUM');

  const bloomStrength =
    effectsQuality === 'HIGH'
      ? 0.54
      : effectsQuality === 'MEDIUM'
      ? 0.42
      : effectsQuality === 'LOW'
      ? 0.28
      : 0;

  const particleQuality: ParticleQuality =
    userSettings.particlesOverride === 'AUTO' ? spec.particleQuality : userSettings.particlesOverride;

  const particleMap: Record<ParticleQuality, { max: number; scale: number; cull: number }> = {
    HIGH: { max: 250, scale: 1.0, cull: 165 },
    MEDIUM: { max: 140, scale: 0.7, cull: 125 },
    LOW: { max: 76, scale: 0.48, cull: 92 },
    MINIMAL: { max: 36, scale: 0.3, cull: 68 },
  };
  const pCfg =
    userSettings.particlesOverride === 'AUTO'
      ? { max: spec.maxParticles, scale: spec.particleEmitScale, cull: spec.particleCullDistance }
      : particleMap[particleQuality];

  const envLightCount =
    deviceReport.isSoftwareGl || effectsQuality === 'OFF'
      ? 0
      : effectsQuality === 'LOW'
      ? Math.min(1, spec.envLightCount)
      : spec.envLightCount;

  const explosionLightEnabled =
    !deviceReport.isSoftwareGl &&
    effectsQuality !== 'OFF' &&
    effectsQuality !== 'LOW' &&
    spec.explosionLightEnabled;

  const floorDetailQuality: FloorDetailQuality =
    userSettings.floorDetailOverride === 'AUTO'
      ? spec.floorDetailQuality
      : userSettings.floorDetailOverride;
  const floorSpec = getFloorDetailSpec(floorDetailQuality);

  const targetFps: 30 | 45 | 60 =
    userSettings.fpsTarget === 'AUTO'
      ? deviceReport.isTouchDevice && effectiveProfile === 'BALANCED'
        ? 45
        : spec.defaultFpsTarget
      : userSettings.fpsTarget;

  return {
    preset: spec.legacyPreset,
    profile: effectiveProfile,
    mode: userSettings.mode,
    label: spec.label,
    renderScale,
    maxPixelRatio: deviceReport.isTouchDevice
      ? Math.min(1.5, spec.maxPixelRatio)
      : spec.maxPixelRatio,
    maxRenderPixels: spec.maxRenderPixels,
    textureResolutionScale: spec.textureResolutionScale,
    floorDetailQuality: floorSpec.quality,
    floorTextureSize: floorSpec.textureSize,
    floorRoughnessSize: floorSpec.roughnessMapSize,
    floorBumpSize: floorSpec.bumpMapSize,
    floorAnisotropy: floorSpec.anisotropyCap,
    floorBumpEnabled: floorSpec.bumpEnabled,
    floorBumpScale: floorSpec.bumpScale,
    floorMicroDetailLevel: floorSpec.microDetailLevel,
    shadowQuality,
    shadowMapSize,
    shadowsEnabled,
    effectsQuality,
    bloomEnabled,
    bloomStrength,
    particleQuality,
    maxParticles: pCfg.max,
    particleEmitScale: pCfg.scale,
    particleCullDistance: pCfg.cull,
    envLightCount,
    rainDropCount:
      effectsQuality === 'OFF' ? 0 : Math.round(spec.rainDropCount * (effectsQuality === 'LOW' ? 0.55 : 1)),
    steamPuffCount: effectsQuality === 'OFF' ? 0 : spec.steamPuffCount,
    ambientMoteCount: effectsQuality === 'OFF' ? 0 : spec.ambientMoteCount,
    explosionLightEnabled,
    drawDistance: spec.drawDistance,
    reflectionsEnabled: !deviceReport.isSoftwareGl && effectsQuality !== 'OFF' && spec.reflectionsEnabled,
    skylineVisible: spec.skylineVisible,
    envAnimRate: spec.envAnimRate,
    lavaBubblesEnabled: effectsQuality !== 'OFF' && spec.lavaBubblesEnabled,
    lavaEmberScale: particleQuality === 'MINIMAL' ? 0.15 : spec.lavaEmberScale,
    lavaSmokeScale: effectsQuality === 'OFF' ? 0 : spec.lavaSmokeScale,
    lavaVerticalCullRange: spec.lavaVerticalCullRange,
    targetFps,
  };
}

/**
 * Computes safe internal renderer pixel ratio combining devicePixelRatio, profile cap,
 * dynamic render scale, and an absolute pixel budget (critical for high-DPI iPads & Android tablets).
 */
export function computeSafeRenderPixelRatio(params: {
  cssWidth: number;
  cssHeight: number;
  devicePixelRatio: number;
  maxPixelRatio: number;
  renderScale: number;
  maxRenderPixels: number;
  isSoftwareGl: boolean;
}): number {
  if (params.isSoftwareGl) {
    return clampRenderScale(params.renderScale);
  }
  const w = Math.max(320, Number.isFinite(params.cssWidth) ? params.cssWidth : 1280);
  const h = Math.max(240, Number.isFinite(params.cssHeight) ? params.cssHeight : 720);
  const baseDpr = Math.min(Math.max(1, params.devicePixelRatio || 1), params.maxPixelRatio);
  let effectivePr = baseDpr * clampRenderScale(params.renderScale);

  const projectedPixels = w * effectivePr * (h * effectivePr);
  if (params.maxRenderPixels > 0 && projectedPixels > params.maxRenderPixels) {
    const scaleFactor = Math.sqrt(params.maxRenderPixels / projectedPixels);
    effectivePr *= scaleFactor;
  }

  // Never drop below 0.50 pixel ratio so UI/arena stays crisp & readable
  return Math.max(0.5, Math.min(params.maxPixelRatio, Math.round(effectivePr * 100) / 100));
}

export interface AdaptationDecision {
  changed: boolean;
  direction: 'NONE' | 'DOWNGRADE' | 'UPGRADE';
  nextProfile: PerformanceProfile;
  nextRenderScale: number;
  reason: string | null;
  manualPerformanceWarning: boolean;
}

const SAMPLE_WINDOW_SIZE = 60;
const DOWNGRADE_COOLDOWN_MS = 4500;
const UPGRADE_COOLDOWN_MS = 14000;
const SEVERE_LAG_COOLDOWN_MS = 2200;
const MIN_SAMPLES_FOR_EVAL = 28;

/**
 * Lightweight, zero-allocation rolling performance monitor & hysteresis adaptive controller.
 * Smoothly steps down quality under sustained FPS drops/spikes and gradually restores only
 * after sustained high stability — preventing visual oscillation or stutter loops.
 */
export class AdaptivePerformanceMonitor {
  private readonly frameTimes = new Float32Array(SAMPLE_WINDOW_SIZE);
  private sampleIndex = 0;
  private sampleCount = 0;
  private lastSampledFrameMs = 16.67;

  private lowFpsAccumMs = 0;
  private severeLagAccumMs = 0;
  private highStabilityAccumMs = 0;
  private lastAdaptationAtMs = -999999;
  private lastAdaptationReason: string | null = null;
  private manualWarningActive = false;

  reset(nowMs = 0): void {
    this.sampleIndex = 0;
    this.sampleCount = 0;
    this.lastSampledFrameMs = 16.67;
    this.lowFpsAccumMs = 0;
    this.severeLagAccumMs = 0;
    this.highStabilityAccumMs = 0;
    this.lastAdaptationAtMs = nowMs;
  }

  recordFrame(frameTimeMs: number): void {
    if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) return;
    // Clamp extreme tab-switch outliers (> 350ms) so resuming never falsely triggers EXTREME
    const clamped = Math.max(2, Math.min(350, frameTimeMs));
    this.lastSampledFrameMs = clamped;
    this.frameTimes[this.sampleIndex] = clamped;
    this.sampleIndex = (this.sampleIndex + 1) % SAMPLE_WINDOW_SIZE;
    if (this.sampleCount < SAMPLE_WINDOW_SIZE) {
      this.sampleCount++;
    }
  }

  getMetrics(targetFps: 30 | 45 | 60 = 60): {
    fps: number;
    averageFps: number;
    frameTimeMs: number;
    spikeRatio: number;
    stabilityPct: number;
    sampleCount: number;
  } {
    if (this.sampleCount === 0) {
      return {
        fps: targetFps,
        averageFps: targetFps,
        frameTimeMs: Number((1000 / targetFps).toFixed(1)),
        spikeRatio: 0,
        stabilityPct: 100,
        sampleCount: 0,
      };
    }

    const spikeThresholdMs = Math.max(42, (1000 / targetFps) * 1.65);
    let sum = 0;
    let spikes = 0;
    for (let i = 0; i < this.sampleCount; i++) {
      const ft = this.frameTimes[i];
      sum += ft;
      if (ft >= spikeThresholdMs) {
        spikes++;
      }
    }

    const avgMs = sum / this.sampleCount;
    const avgFps = Math.min(120, Math.round(1000 / Math.max(1, avgMs)));
    const curFps = Math.min(120, Math.round(1000 / Math.max(1, this.lastSampledFrameMs)));
    const spikeRatio = spikes / this.sampleCount;
    const fpsRatio = Math.min(1, avgFps / Math.max(1, targetFps));
    const stabilityPct = Math.max(
      0,
      Math.min(100, Math.round(fpsRatio * 100 - spikeRatio * 45))
    );

    return {
      fps: curFps,
      averageFps: avgFps,
      frameTimeMs: Number(avgMs.toFixed(1)),
      spikeRatio,
      stabilityPct,
      sampleCount: this.sampleCount,
    };
  }

  getLastAdaptationReason(): string | null {
    return this.lastAdaptationReason;
  }

  isManualWarningActive(): boolean {
    return this.manualWarningActive;
  }

  /**
   * Evaluates whether adaptive quality should step down, step up, or raise a manual warning.
   * Should be called periodically (e.g. every ~500ms) during active gameplay.
   */
  evaluate(params: {
    nowMs: number;
    elapsedEvalMs: number;
    isAutoMode: boolean;
    currentProfile: PerformanceProfile;
    maxAutoProfile: PerformanceProfile;
    currentRenderScale: number;
    targetFps: 30 | 45 | 60;
    allowRenderScaleAdjust: boolean;
  }): AdaptationDecision {
    const metrics = this.getMetrics(params.targetFps);
    const noChange = (warning: boolean): AdaptationDecision => ({
      changed: false,
      direction: 'NONE',
      nextProfile: params.currentProfile,
      nextRenderScale: params.currentRenderScale,
      reason: null,
      manualPerformanceWarning: warning,
    });

    if (metrics.sampleCount < MIN_SAMPLES_FOR_EVAL) {
      return noChange(this.manualWarningActive);
    }

    const target = params.targetFps;
    const severeThresholdFps = Math.max(16, Math.round(target * 0.48));
    const lowThresholdFps = Math.max(22, Math.round(target * 0.78));
    const recoverThresholdFps = Math.round(target * 0.94);

    const isSevereLag = metrics.averageFps <= severeThresholdFps || metrics.spikeRatio >= 0.35;
    const isLowPerf = metrics.averageFps < lowThresholdFps || metrics.spikeRatio >= 0.18;
    const isHighlyStable = metrics.averageFps >= recoverThresholdFps && metrics.spikeRatio <= 0.04;

    if (isSevereLag) {
      this.severeLagAccumMs += params.elapsedEvalMs;
      this.lowFpsAccumMs += params.elapsedEvalMs;
      this.highStabilityAccumMs = 0;
    } else if (isLowPerf) {
      this.lowFpsAccumMs += params.elapsedEvalMs;
      this.severeLagAccumMs = Math.max(0, this.severeLagAccumMs - params.elapsedEvalMs * 0.5);
      this.highStabilityAccumMs = 0;
    } else if (isHighlyStable) {
      this.highStabilityAccumMs += params.elapsedEvalMs;
      this.lowFpsAccumMs = 0;
      this.severeLagAccumMs = 0;
    } else {
      // Hysteresis deadband: neither struggling nor overwhelmingly idle -> hold steady!
      this.lowFpsAccumMs = Math.max(0, this.lowFpsAccumMs - params.elapsedEvalMs * 0.5);
      this.severeLagAccumMs = Math.max(0, this.severeLagAccumMs - params.elapsedEvalMs);
      this.highStabilityAccumMs = Math.max(0, this.highStabilityAccumMs - params.elapsedEvalMs * 0.5);
    }

    // Manual override mode: NEVER change player's chosen profile, only flag warning if struggling
    if (!params.isAutoMode) {
      if (this.lowFpsAccumMs >= 3500) {
        this.manualWarningActive = true;
      } else if (this.highStabilityAccumMs >= 4000) {
        this.manualWarningActive = false;
      }
      return noChange(this.manualWarningActive);
    }

    this.manualWarningActive = false;
    const sinceLastMs = params.nowMs - this.lastAdaptationAtMs;
    const spec = PERFORMANCE_PROFILES[params.currentProfile];

    // 1. Emergency fast downgrade under severe lag/freezing -> jump straight toward PERFORMANCE / EXTREME
    if (this.severeLagAccumMs >= 2000 && sinceLastMs >= SEVERE_LAG_COOLDOWN_MS) {
      if (params.currentProfile !== 'EXTREME') {
        const nextProfile: PerformanceProfile =
          params.currentProfile === 'PERFORMANCE' || metrics.averageFps <= 16
            ? 'EXTREME'
            : 'PERFORMANCE';
        const nextSpec = PERFORMANCE_PROFILES[nextProfile];
        this.lastAdaptationAtMs = params.nowMs;
        this.lowFpsAccumMs = 0;
        this.severeLagAccumMs = 0;
        this.highStabilityAccumMs = 0;
        this.lastAdaptationReason = `Severe lag (${metrics.averageFps} FPS) → ${nextSpec.label}`;
        return {
          changed: true,
          direction: 'DOWNGRADE',
          nextProfile,
          nextRenderScale: nextSpec.defaultRenderScale,
          reason: this.lastAdaptationReason,
          manualPerformanceWarning: false,
        };
      }
      if (params.allowRenderScaleAdjust && params.currentRenderScale > 0.5) {
        const nextScale = clampRenderScale(Math.max(0.5, params.currentRenderScale - 0.08));
        if (nextScale < params.currentRenderScale) {
          this.lastAdaptationAtMs = params.nowMs;
          this.severeLagAccumMs = 0;
          this.lowFpsAccumMs = 0;
          this.lastAdaptationReason = `Severe lag (${metrics.averageFps} FPS) → Scale ${Math.round(nextScale * 100)}%`;
          return {
            changed: true,
            direction: 'DOWNGRADE',
            nextProfile: params.currentProfile,
            nextRenderScale: nextScale,
            reason: this.lastAdaptationReason,
            manualPerformanceWarning: false,
          };
        }
      }
    }

    // 2. Smooth gradual downgrade under sustained low FPS (render scale first, then profile tier)
    if (this.lowFpsAccumMs >= 2500 && sinceLastMs >= DOWNGRADE_COOLDOWN_MS) {
      if (
        params.allowRenderScaleAdjust &&
        params.currentRenderScale > spec.minRenderScale + 0.02
      ) {
        const nextScale = clampRenderScale(
          Math.max(spec.minRenderScale, params.currentRenderScale - 0.08)
        );
        this.lastAdaptationAtMs = params.nowMs;
        this.lowFpsAccumMs = 0;
        this.highStabilityAccumMs = 0;
        this.lastAdaptationReason = `Adaptive scale ${Math.round(nextScale * 100)}% (${metrics.averageFps} FPS)`;
        return {
          changed: true,
          direction: 'DOWNGRADE',
          nextProfile: params.currentProfile,
          nextRenderScale: nextScale,
          reason: this.lastAdaptationReason,
          manualPerformanceWarning: false,
        };
      }

      const lowerProfile = stepProfileDown(params.currentProfile);
      if (lowerProfile !== params.currentProfile) {
        const nextSpec = PERFORMANCE_PROFILES[lowerProfile];
        this.lastAdaptationAtMs = params.nowMs;
        this.lowFpsAccumMs = 0;
        this.highStabilityAccumMs = 0;
        this.lastAdaptationReason = `Adaptive step-down → ${nextSpec.label} (${metrics.averageFps} FPS)`;
        return {
          changed: true,
          direction: 'DOWNGRADE',
          nextProfile: lowerProfile,
          nextRenderScale: nextSpec.defaultRenderScale,
          reason: this.lastAdaptationReason,
          manualPerformanceWarning: false,
        };
      }
    }

    // 3. Gradual quality restoration ONLY after sustained high stability & generous cooldown
    if (this.highStabilityAccumMs >= 8000 && sinceLastMs >= UPGRADE_COOLDOWN_MS) {
      if (
        params.allowRenderScaleAdjust &&
        params.currentRenderScale < spec.defaultRenderScale - 0.02
      ) {
        const nextScale = clampRenderScale(
          Math.min(spec.defaultRenderScale, params.currentRenderScale + 0.06)
        );
        this.lastAdaptationAtMs = params.nowMs;
        this.highStabilityAccumMs = 0;
        this.lastAdaptationReason = `Restored render scale ${Math.round(nextScale * 100)}%`;
        return {
          changed: true,
          direction: 'UPGRADE',
          nextProfile: params.currentProfile,
          nextRenderScale: nextScale,
          reason: this.lastAdaptationReason,
          manualPerformanceWarning: false,
        };
      }

      const higherProfile = stepProfileUp(params.currentProfile, params.maxAutoProfile);
      if (higherProfile !== params.currentProfile) {
        const nextSpec = PERFORMANCE_PROFILES[higherProfile];
        this.lastAdaptationAtMs = params.nowMs;
        this.highStabilityAccumMs = 0;
        this.lastAdaptationReason = `Restored profile → ${nextSpec.label}`;
        return {
          changed: true,
          direction: 'UPGRADE',
          nextProfile: higherProfile,
          nextRenderScale: nextSpec.defaultRenderScale,
          reason: this.lastAdaptationReason,
          manualPerformanceWarning: false,
        };
      }
    }

    return noChange(false);
  }
}

export function isValidPerformanceProfile(v: unknown): v is PerformanceProfile {
  return (
    v === 'ULTRA' ||
    v === 'HIGH' ||
    v === 'BALANCED' ||
    v === 'PERFORMANCE' ||
    v === 'EXTREME'
  );
}

export function isValidPerformanceMode(v: unknown): v is PerformanceMode {
  return v === 'AUTO' || isValidPerformanceProfile(v);
}

/**
 * Safely parses & sanitizes persisted GraphicsUserSettings (with legacy preset fallback).
 */
export function parseGraphicsUserSettings(
  rawJson: string | null,
  legacyPreset?: QualityPreset | null
): GraphicsUserSettings {
  const base: GraphicsUserSettings = { ...DEFAULT_GRAPHICS_USER_SETTINGS };

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Partial<GraphicsUserSettings>;
      if (isValidPerformanceMode(parsed.mode)) {
        base.mode = parsed.mode;
      }
      if (
        parsed.renderScaleOverride === 'AUTO' ||
        (typeof parsed.renderScaleOverride === 'number' &&
          Number.isFinite(parsed.renderScaleOverride))
      ) {
        base.renderScaleOverride =
          parsed.renderScaleOverride === 'AUTO'
            ? 'AUTO'
            : clampRenderScale(parsed.renderScaleOverride);
      }
      if (
        parsed.shadowsOverride === 'AUTO' ||
        parsed.shadowsOverride === 'OFF' ||
        parsed.shadowsOverride === 'LOW' ||
        parsed.shadowsOverride === 'MEDIUM' ||
        parsed.shadowsOverride === 'HIGH'
      ) {
        base.shadowsOverride = parsed.shadowsOverride;
      }
      if (
        parsed.effectsOverride === 'AUTO' ||
        parsed.effectsOverride === 'OFF' ||
        parsed.effectsOverride === 'LOW' ||
        parsed.effectsOverride === 'MEDIUM' ||
        parsed.effectsOverride === 'HIGH'
      ) {
        base.effectsOverride = parsed.effectsOverride;
      }
      if (
        parsed.particlesOverride === 'AUTO' ||
        parsed.particlesOverride === 'MINIMAL' ||
        parsed.particlesOverride === 'LOW' ||
        parsed.particlesOverride === 'MEDIUM' ||
        parsed.particlesOverride === 'HIGH'
      ) {
        base.particlesOverride = parsed.particlesOverride;
      }
      if (
        parsed.floorDetailOverride === 'AUTO' ||
        isValidFloorDetailQuality(parsed.floorDetailOverride)
      ) {
        base.floorDetailOverride = parsed.floorDetailOverride;
      }
      if (
        parsed.fpsTarget === 'AUTO' ||
        parsed.fpsTarget === 30 ||
        parsed.fpsTarget === 45 ||
        parsed.fpsTarget === 60
      ) {
        base.fpsTarget = parsed.fpsTarget;
      }
      if (typeof parsed.showPerformanceMonitor === 'boolean') {
        base.showPerformanceMonitor = parsed.showPerformanceMonitor;
      }
      return base;
    } catch {
      // Fall through to legacy migration
    }
  }

  if (
    legacyPreset === QualityPreset.LOW ||
    legacyPreset === QualityPreset.MEDIUM ||
    legacyPreset === QualityPreset.HIGH
  ) {
    base.mode = legacyPresetToProfile(legacyPreset);
  }
  return base;
}
