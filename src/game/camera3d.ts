import { ARENA_RADIUS } from './config';
import { GameState, Vector2 } from './types';

export const CAMERA_DEFAULT_DISTANCE = 11; // Base distance (scaled by adjustable zoom)
export const CAMERA_DEFAULT_HEIGHT = 8.2; // Base height (scaled by adjustable zoom)
export const CAMERA_DEFAULT_ZOOM = 1.28; // Zoomed out slightly (~14.1u dist, ~10.0u height) for wider arena visibility
export const CAMERA_MIN_ZOOM = 0.75;
export const CAMERA_MAX_ZOOM = 1.85;
export const CAMERA_MIN_HEIGHT = 6.2;
export const CAMERA_MAX_HEIGHT = 11.2;
export const CAMERA_MIN_PITCH = -0.36;
export const CAMERA_MAX_PITCH = 0.52;
export const CAMERA_DEFAULT_PITCH = 0;
export const CAMERA_DEFAULT_MOUSE_SENSITIVITY = 1.0;
export const CAMERA_MIN_MOUSE_SENSITIVITY = 0.25;
export const CAMERA_MAX_MOUSE_SENSITIVITY = 2.5;
export const CAMERA_DEFAULT_TOUCH_SENSITIVITY = 1.0;
export const CAMERA_MIN_TOUCH_SENSITIVITY = 0.25;
export const CAMERA_MAX_TOUCH_SENSITIVITY = 3.0;
export const CAMERA_LOOK_Y = 2.15;
export const CAMERA_WALL_MARGIN = 2.4; // Strictly inside 100-unit circular wall & neon energy barrier
export const CAMERA_MAX_SHAKE = 0.45; // Subtle tactile shake, never excessive

export function clampCameraZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return CAMERA_DEFAULT_ZOOM;
  return Math.max(CAMERA_MIN_ZOOM, Math.min(CAMERA_MAX_ZOOM, zoom));
}

export function clampMouseSensitivity(value: number): number {
  if (!Number.isFinite(value)) return CAMERA_DEFAULT_MOUSE_SENSITIVITY;
  return Math.max(
    CAMERA_MIN_MOUSE_SENSITIVITY,
    Math.min(CAMERA_MAX_MOUSE_SENSITIVITY, value)
  );
}

export function clampTouchSensitivity(value: number): number {
  if (!Number.isFinite(value)) return CAMERA_DEFAULT_TOUCH_SENSITIVITY;
  return Math.max(
    CAMERA_MIN_TOUCH_SENSITIVITY,
    Math.min(CAMERA_MAX_TOUCH_SENSITIVITY, value)
  );
}

/**
 * Guards against Chromium/Firefox pointer-lock cursor-warp glitches (> maxWarp px)
 * while clamping fast flicks cleanly so rapid turns never stall or drop input.
 */
export function sanitizePointerLockDelta(
  deltaX: number,
  deltaY: number,
  maxDelta = 220,
  warpThreshold = 600
): { dx: number; dy: number; ignored: boolean } {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) {
    return { dx: 0, dy: 0, ignored: true };
  }
  if (Math.abs(deltaX) > warpThreshold || Math.abs(deltaY) > warpThreshold) {
    return { dx: 0, dy: 0, ignored: true };
  }
  return {
    dx: Math.max(-maxDelta, Math.min(maxDelta, deltaX)),
    dy: Math.max(-maxDelta, Math.min(maxDelta, deltaY)),
    ignored: false,
  };
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FollowCameraState {
  targetYaw: number;
  currentYaw: number;
  targetHeight: number;
  currentHeight: number;
  targetPitch: number;
  currentPitch: number;
  smoothingEnabled: boolean;
  targetZoom: number;
  currentZoom: number;
  distance: number;
  position: Vec3;
  lookAt: Vec3;
  lookAheadX: number;
  lookAheadZ: number;
  fov: number;
  initialized: boolean;
}

export function createFollowCameraState(
  initialPlayerX = 0,
  initialPlayerZ = 10,
  initialZoom = CAMERA_DEFAULT_ZOOM
): FollowCameraState {
  const zoom = clampCameraZoom(initialZoom);
  const startDist = CAMERA_DEFAULT_DISTANCE * zoom;
  const startHeight = CAMERA_DEFAULT_HEIGHT * (0.35 + 0.65 * zoom);
  return {
    targetYaw: 0,
    currentYaw: 0,
    targetHeight: CAMERA_DEFAULT_HEIGHT,
    currentHeight: CAMERA_DEFAULT_HEIGHT,
    targetPitch: CAMERA_DEFAULT_PITCH,
    currentPitch: CAMERA_DEFAULT_PITCH,
    smoothingEnabled: true,
    targetZoom: zoom,
    currentZoom: zoom,
    distance: startDist,
    position: {
      x: initialPlayerX,
      y: startHeight,
      z: initialPlayerZ + startDist,
    },
    lookAt: {
      x: initialPlayerX,
      y: CAMERA_LOOK_Y,
      z: initialPlayerZ - 1.5,
    },
    lookAheadX: 0,
    lookAheadZ: 0,
    fov: 56,
    initialized: false,
  };
}

export function setFollowCameraZoom(cam: FollowCameraState, zoom: number): number {
  const clamped = clampCameraZoom(zoom);
  cam.targetZoom = clamped;
  return clamped;
}

export interface RotateFollowCameraOptions {
  sensitivityMultiplier?: number;
  invertY?: boolean;
  sensitivityPitch?: number;
}

/**
 * Applies smooth user camera orbit input (relative mouse movement while pointer-locked on PC,
 * or touch drag on mobile). Horizontal delta rotates yaw continuously with zero angle clamp;
 * vertical delta adjusts clamped height + look pitch so the camera never flips upside down.
 */
export function rotateFollowCamera(
  cam: FollowCameraState,
  deltaX: number,
  deltaY: number,
  sensitivityYaw = 0.0052,
  sensitivityHeight = 0.014,
  options?: RotateFollowCameraOptions
): void {
  const rawMult = options?.sensitivityMultiplier ?? CAMERA_DEFAULT_MOUSE_SENSITIVITY;
  const mult = Number.isFinite(rawMult)
    ? Math.max(
        Math.min(CAMERA_MIN_MOUSE_SENSITIVITY, CAMERA_MIN_TOUCH_SENSITIVITY),
        Math.min(Math.max(CAMERA_MAX_MOUSE_SENSITIVITY, CAMERA_MAX_TOUCH_SENSITIVITY), rawMult)
      )
    : CAMERA_DEFAULT_MOUSE_SENSITIVITY;
  const ySign = options?.invertY ? -1 : 1;
  const effectiveDx = deltaX * mult;
  const effectiveDy = deltaY * mult * ySign;

  cam.targetYaw -= effectiveDx * sensitivityYaw;
  cam.targetHeight = Math.max(
    CAMERA_MIN_HEIGHT,
    Math.min(CAMERA_MAX_HEIGHT, cam.targetHeight + effectiveDy * sensitivityHeight)
  );
  const pitchSens = options?.sensitivityPitch ?? 0.0028;
  cam.targetPitch = Math.max(
    CAMERA_MIN_PITCH,
    Math.min(CAMERA_MAX_PITCH, cam.targetPitch - effectiveDy * pitchSens)
  );
}

/**
 * Transforms 2D screen-space movement input (WASD / Arrow Keys / Virtual Joystick)
 * into world-space XZ direction relative to the active third-person camera yaw,
 * ensuring forward always moves into the camera's view without world-direction confusion.
 */
export function projectInputToCameraXZ(input: Vector2, cameraYaw: number): Vector2 {
  if (input.x === 0 && input.y === 0) {
    return { x: 0, y: 0 };
  }
  const cos = Math.cos(cameraYaw);
  const sin = Math.sin(cameraYaw);
  return {
    x: input.x * cos + input.y * sin,
    y: -input.x * sin + input.y * cos,
  };
}

/**
 * Resolves circular arena wall collisions along the camera view ray from the player.
 * Pulls the camera smoothly inward along the exact ray toward the player if the desired
 * camera position would clip into or beyond the circular perimeter wall / energy barrier.
 */
export function clampCameraInsideCircularArena(
  playerX: number,
  playerZ: number,
  offsetX: number,
  offsetZ: number,
  desiredHeight: number,
  arenaRadius = ARENA_RADIUS
): { x: number; y: number; z: number; clipped: boolean; pullFactor: number } {
  const maxR = Math.max(4, arenaRadius - CAMERA_WALL_MARGIN);
  const rawX = playerX + offsetX;
  const rawZ = playerZ + offsetZ;
  const rawDistSq = rawX * rawX + rawZ * rawZ;

  if (rawDistSq <= maxR * maxR) {
    return {
      x: rawX,
      y: desiredHeight,
      z: rawZ,
      clipped: false,
      pullFactor: 1,
    };
  }

  // Exact ray-circle intersection: |P + t * O|^2 = maxR^2
  const a = offsetX * offsetX + offsetZ * offsetZ;
  if (a < 1e-6) {
    const pDist = Math.hypot(playerX, playerZ) || 1;
    const scale = Math.min(1, maxR / pDist);
    return {
      x: playerX * scale,
      y: desiredHeight,
      z: playerZ * scale,
      clipped: true,
      pullFactor: 0.25,
    };
  }

  const b = 2 * (playerX * offsetX + playerZ * offsetZ);
  const c = playerX * playerX + playerZ * playerZ - maxR * maxR;
  const disc = Math.max(0, b * b - 4 * a * c);
  const tRaw = (-b + Math.sqrt(disc)) / (2 * a);
  const t = Math.max(0.26, Math.min(1, tRaw));

  // Gently lift camera height as it pulls closer to the player near the wall so view stays clear
  const liftedY = desiredHeight + (1 - t) * 2.1;
  return {
    x: playerX + offsetX * t,
    y: liftedY,
    z: playerZ + offsetZ * t,
    clipped: true,
    pullFactor: t,
  };
}

export interface FollowCameraUpdateInput {
  dt: number;
  time: number;
  gameState: GameState;
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  aspect: number;
  speedBoostActive: boolean;
  isDashing?: boolean;
  corePulseIntensity?: number;
  menuParallaxX?: number;
  menuParallaxY?: number;
  trauma: number;
  arenaRadius?: number;
  minCameraY?: number;
}

export interface FollowCameraFrameResult {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  currentYaw: number;
}

/**
 * Advances the smooth third-person follow camera using exponential interpolation (lerp).
 * Never snaps or teleports on player movement, clamps safely inside arena structures,
 * and applies subtle bounded shake.
 */
export function stepFollowCamera(
  cam: FollowCameraState,
  input: FollowCameraUpdateInput,
  rng: () => number = Math.random
): FollowCameraFrameResult {
  const {
    dt,
    time,
    gameState,
    playerX,
    playerY = 0,
    playerZ,
    playerVx,
    playerVz,
    aspect,
    speedBoostActive,
    isDashing = false,
    corePulseIntensity = 0,
    menuParallaxX = 0,
    menuParallaxY = 0,
    trauma,
    arenaRadius = ARENA_RADIUS,
    minCameraY = 2.5,
  } = input;

  // Smoothly interpolate zoom level in all states (including instant preview when adjusting in Pause)
  const zoomLerp = dt > 0 ? 1 - Math.exp(-12.0 * dt) : 1;
  cam.currentZoom += (cam.targetZoom - cam.currentZoom) * zoomLerp;

  const isPortrait = aspect < 0.92;
  const dashSpringOffset =
    gameState === GameState.PLAYING && isDashing ? 1.25 * cam.currentZoom : 0;
  const corePulseOffset =
    gameState === GameState.PLAYING ? corePulseIntensity * 0.68 : 0;
  const baseDistance =
    (isPortrait ? 12.2 : CAMERA_DEFAULT_DISTANCE) * cam.currentZoom +
    dashSpringOffset +
    corePulseOffset;
  const heightZoomScale = 0.35 + 0.65 * cam.currentZoom;
  const baseHeightOffset = isPortrait ? 1.2 : 0;

  let desiredPosX: number;
  let desiredPosY: number;
  let desiredPosZ: number;
  let desiredLookX: number;
  let desiredLookY: number;
  let desiredLookZ: number;

  if (gameState === GameState.READY) {
    // Gentle panoramic orbit + subtle mouse parallax showcasing the Central Energy Core, Neon City & 3D Robot
    const parallaxYaw = Math.max(-1, Math.min(1, menuParallaxX)) * 0.16;
    const parallaxPitch = Math.max(-1, Math.min(1, menuParallaxY)) * 0.45;
    const showcaseYaw = Math.sin(time * 0.28) * 0.55 + parallaxYaw;
    cam.targetYaw = showcaseYaw;
    cam.currentYaw = showcaseYaw;
    const dist = 12.6 * cam.currentZoom;
    const clamped = clampCameraInsideCircularArena(
      playerX,
      playerZ,
      Math.sin(showcaseYaw) * dist,
      Math.cos(showcaseYaw) * dist,
      playerY + (7.6 + Math.sin(time * 0.45) * 0.35 + parallaxPitch) * heightZoomScale,
      arenaRadius
    );
    desiredPosX = clamped.x;
    desiredPosY = clamped.y;
    desiredPosZ = clamped.z;

    const fwdX = -Math.sin(showcaseYaw);
    const fwdZ = -Math.cos(showcaseYaw);
    desiredLookX = playerX + fwdX * 8;
    desiredLookY = playerY + 3.2 - parallaxPitch * 0.35;
    desiredLookZ = playerZ + fwdZ * 8;
  } else {
    // Interpolate orbit yaw, pitch & camera height (or snap directly when Camera Smoothing is OFF)
    const yawLerp = !cam.smoothingEnabled || dt <= 0 ? 1 : 1 - Math.exp(-19.0 * dt);
    cam.currentYaw += (cam.targetYaw - cam.currentYaw) * yawLerp;

    const heightLerp = !cam.smoothingEnabled || dt <= 0 ? 1 : 1 - Math.exp(-15.5 * dt);
    cam.currentHeight += (cam.targetHeight - cam.currentHeight) * heightLerp;

    const pitchLerp = !cam.smoothingEnabled || dt <= 0 ? 1 : 1 - Math.exp(-18.0 * dt);
    cam.currentPitch += (cam.targetPitch - cam.currentPitch) * pitchLerp;

    cam.distance += (baseDistance - cam.distance) * (dt > 0 ? 1 - Math.exp(-12.5 * dt) : 1);

    // Gentle velocity look-ahead keeps upcoming bombs & hazards readable at higher speeds
    const laLerp = dt > 0 ? 1 - Math.exp(-6.8 * dt) : 1;
    cam.lookAheadX += (playerVx * 0.14 - cam.lookAheadX) * laLerp;
    cam.lookAheadZ += (playerVz * 0.14 - cam.lookAheadZ) * laLerp;

    const offsetX = Math.sin(cam.currentYaw) * cam.distance;
    const offsetZ = Math.cos(cam.currentYaw) * cam.distance;

    const clamped = clampCameraInsideCircularArena(
      playerX,
      playerZ,
      offsetX,
      offsetZ,
      playerY + cam.currentHeight * heightZoomScale + baseHeightOffset,
      arenaRadius
    );

    desiredPosX = clamped.x;
    desiredPosY = clamped.y;
    desiredPosZ = clamped.z;

    // Slight forward bias along camera look direction keeps robot well-framed in lower-center
    const fwdX = -Math.sin(cam.currentYaw);
    const fwdZ = -Math.cos(cam.currentYaw);
    desiredLookX = playerX + fwdX * (2.2 * cam.currentZoom) + cam.lookAheadX;
    desiredLookY = Math.max(
      playerY + 0.25,
      playerY + CAMERA_LOOK_Y + Math.sin(cam.currentPitch) * 6.2
    );
    desiredLookZ = playerZ + fwdZ * (2.2 * cam.currentZoom) + cam.lookAheadZ;
  }

  if (!cam.initialized) {
    cam.position.x = desiredPosX;
    cam.position.y = desiredPosY;
    cam.position.z = desiredPosZ;
    cam.lookAt.x = desiredLookX;
    cam.lookAt.y = desiredLookY;
    cam.lookAt.z = desiredLookZ;
    cam.initialized = true;
  } else {
    const posLerp = dt > 0 ? 1 - Math.exp(-10.8 * dt) : 1;
    const lookLerp = dt > 0 ? 1 - Math.exp(-13.8 * dt) : 1;
    cam.position.x += (desiredPosX - cam.position.x) * posLerp;
    cam.position.y += (desiredPosY - cam.position.y) * posLerp;
    cam.position.z += (desiredPosZ - cam.position.z) * posLerp;

    cam.lookAt.x += (desiredLookX - cam.lookAt.x) * lookLerp;
    cam.lookAt.y += (desiredLookY - cam.lookAt.y) * lookLerp;
    cam.lookAt.z += (desiredLookZ - cam.lookAt.z) * lookLerp;

    // Guarantee interpolated camera position never drifts past wall margin either
    const curRad = Math.hypot(cam.position.x, cam.position.z);
    const maxR = Math.max(4, arenaRadius - CAMERA_WALL_MARGIN);
    if (curRad > maxR) {
      const pull = maxR / curRad;
      cam.position.x *= pull;
      cam.position.z *= pull;
    }
  }

  // Subtle dynamic FOV kick during Speed Boost, Dash, and Central Bomb Core shockwave pulse
  const targetFov =
    gameState === GameState.PLAYING
      ? 56 + (speedBoostActive ? 5 : 0) + (isDashing ? 4 : 0) + corePulseIntensity * 2.2
      : 56;
  const fovLerp = dt > 0 ? 1 - Math.exp(-(isDashing ? 10.5 : 6.8) * dt) : 1;
  cam.fov += (targetFov - cam.fov) * fovLerp;

  // Subtle, non-excessive impact camera shake + core pulse vertical micro-kick
  const clampedTrauma = Math.max(0, Math.min(1, trauma));
  const shakeAmt = clampedTrauma * clampedTrauma * CAMERA_MAX_SHAKE;
  const pulseY =
    corePulseIntensity > 0.01 ? Math.sin(time * 30) * corePulseIntensity * 0.14 : 0;
  const sx = shakeAmt > 0.006 ? (rng() - 0.5) * 2 * shakeAmt : 0;
  const sy = (shakeAmt > 0.006 ? (rng() - 0.5) * 1.2 * shakeAmt : 0) + pulseY;
  const sz = shakeAmt > 0.006 ? (rng() - 0.5) * 2 * shakeAmt : 0;

  return {
    position: {
      x: cam.position.x + sx,
      y: Math.max(minCameraY, cam.position.y + sy),
      z: cam.position.z + sz,
    },
    lookAt: {
      x: cam.lookAt.x + sx * 0.25,
      y: cam.lookAt.y,
      z: cam.lookAt.z + sz * 0.25,
    },
    fov: cam.fov,
    currentYaw: cam.currentYaw,
  };
}
