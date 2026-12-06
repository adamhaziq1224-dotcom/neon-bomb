import { clampToCircularArena } from './collision';
import {
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  DASH_STAMINA_COST,
  JUMP_GRAVITY,
  JUMP_VELOCITY,
  MAX_PLAYER_HP,
  MAX_PLAYER_STAMINA,
  PLAYER_BASE_SPEED,
  PLAYER_RADIUS,
  SPEED_BOOST_MULTIPLIER,
  STAMINA_REGEN_DELAY,
  STAMINA_REGEN_RATE,
} from './config';
import { CircularArena, PlayerState, Vector2 } from './types';

export function createPlayer(arena: CircularArena): PlayerState {
  return {
    x: arena.centerX,
    y: 0,
    z: arena.centerZ + 10, // Slightly south of Central Energy Core facing north
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI, // Facing -Z (north)
    radius: PLAYER_RADIUS,
    baseSpeed: PLAYER_BASE_SPEED,
    hp: MAX_PLAYER_HP,
    maxHp: MAX_PLAYER_HP,
    stamina: MAX_PLAYER_STAMINA,
    maxStamina: MAX_PLAYER_STAMINA,
    staminaRegenDelay: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirZ: -1,
    isGrounded: true,
    invulnerableTimer: 0,
    hitFlashTimer: 0,
    damageAnimTimer: 0,
    facingX: 0,
    facingZ: -1,
    moveCycle: 0,
    idleTime: 0,
    blinkTimer: 2.6,
    isBlinking: false,
    scaleX: 1,
    scaleY: 1,
    thrusterPower: 0,
    shieldActive: false,
  };
}

export function resetPlayerPositionForLevel(player: PlayerState, arena: CircularArena): void {
  player.x = arena.centerX;
  player.y = 0;
  player.z = arena.centerZ + 10;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  player.yaw = Math.PI;
  player.facingX = 0;
  player.facingZ = -1;
  // Succeeding a level always starts the next level with a fresh 100 HP bar
  player.hp = MAX_PLAYER_HP;
  player.maxHp = MAX_PLAYER_HP;
  player.stamina = MAX_PLAYER_STAMINA;
  player.staminaRegenDelay = 0;
  player.dashTimer = 0;
  player.dashCooldown = 0;
  player.isGrounded = true;
  player.invulnerableTimer = 0.85;
  player.hitFlashTimer = 0;
  player.damageAnimTimer = 0;
  player.scaleX = 1;
  player.scaleY = 1;
  player.thrusterPower = 0;
}

/**
 * Triggers a short, high-speed energy dash burst if off cooldown and stamina is sufficient.
 * Uses the active movement direction if present, otherwise dashes in the robot's facing direction.
 */
export function triggerPlayerDash(player: PlayerState, worldInput?: Vector2): boolean {
  if (player.dashCooldown > 0 || player.dashTimer > 0) {
    return false;
  }
  if (player.stamina < DASH_STAMINA_COST) {
    return false;
  }

  let dx = worldInput ? worldInput.x : 0;
  let dz = worldInput ? worldInput.y : 0;
  const inputMag = Math.hypot(dx, dz);
  if (inputMag > 0.1) {
    dx /= inputMag;
    dz /= inputMag;
  } else {
    const faceMag = Math.hypot(player.facingX, player.facingZ) || 1;
    dx = player.facingX / faceMag;
    dz = player.facingZ / faceMag;
  }

  player.stamina = Math.max(0, player.stamina - DASH_STAMINA_COST);
  player.staminaRegenDelay = STAMINA_REGEN_DELAY;
  player.dashTimer = DASH_DURATION;
  player.dashCooldown = DASH_COOLDOWN;
  player.dashDirX = dx;
  player.dashDirZ = dz;
  player.vx = dx * DASH_SPEED;
  player.vz = dz * DASH_SPEED;
  player.facingX = dx;
  player.facingZ = dz;
  player.yaw = Math.atan2(dx, dz);
  player.scaleX = 0.84;
  player.scaleY = 1.18;
  player.thrusterPower = 1;
  return true;
}

/**
 * Triggers a visual & physical vertical jump when grounded.
 * Does NOT grant damage immunity to explosions or bombs.
 */
export function triggerPlayerJump(player: PlayerState): boolean {
  if (!player.isGrounded && player.y > 0.05) {
    return false;
  }
  player.vy = JUMP_VELOCITY;
  player.isGrounded = false;
  player.scaleX = 0.86;
  player.scaleY = 1.22;
  return true;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Updates 3D robot movement on the XZ circular arena plane, vertical jump kinematics,
 * dash burst velocity, and stamina regeneration.
 */
export function updatePlayer(
  player: PlayerState,
  inputVec: Vector2,
  dt: number,
  arena: CircularArena,
  speedBoostActive: boolean
): void {
  // 1. Dash cooldown & stamina regeneration
  if (player.dashCooldown > 0) {
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  }
  if (player.staminaRegenDelay > 0) {
    player.staminaRegenDelay = Math.max(0, player.staminaRegenDelay - dt);
  } else if (player.dashTimer <= 0 && player.stamina < player.maxStamina) {
    player.stamina = Math.min(player.maxStamina, player.stamina + STAMINA_REGEN_RATE * dt);
  }

  let ix = inputVec.x;
  let iz = inputVec.y;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) {
    ix /= mag;
    iz /= mag;
  }

  const maxSpeed = player.baseSpeed * (speedBoostActive ? SPEED_BOOST_MULTIPLIER : 1);

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    const dashMult = speedBoostActive ? 1.15 : 1;
    player.vx = player.dashDirX * DASH_SPEED * dashMult;
    player.vz = player.dashDirZ * DASH_SPEED * dashMult;
  } else {
    const targetVx = ix * maxSpeed;
    const targetVz = iz * maxSpeed;

    // Smooth, responsive ground control and nimble air steering (80% pace)
    const accelRate = !player.isGrounded ? 15 : mag > 0.05 ? 23 : 19;
    const blend = 1 - Math.exp(-accelRate * dt);
    player.vx += (targetVx - player.vx) * blend;
    player.vz += (targetVz - player.vz) * blend;

    if (Math.abs(player.vx) < 0.15 && Math.abs(ix) < 0.01) player.vx = 0;
    if (Math.abs(player.vz) < 0.15 && Math.abs(iz) < 0.01) player.vz = 0;
  }

  player.x += player.vx * dt;
  player.z += player.vz * dt;

  // 2. Vertical Jump Physics (visual airborne arc, grounded collision clearly tracked)
  if (!player.isGrounded || player.y > 0 || player.vy !== 0) {
    player.vy -= JUMP_GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      if (!player.isGrounded) {
        player.isGrounded = true;
        // Crisp landing squash feedback
        player.scaleX = 1.18;
        player.scaleY = 0.84;
      }
    }
  }

  // 3. Enforce true circular collision boundary & smooth tangential sliding along the neon barrier
  const clamped = clampToCircularArena(player.x, player.z, player.radius, arena);
  player.x = clamped.x;
  player.z = clamped.z;
  if (clamped.hitWall) {
    const outwardDot = player.vx * clamped.nx + player.vz * clamped.nz;
    if (outwardDot > 0) {
      player.vx -= outwardDot * clamped.nx;
      player.vz -= outwardDot * clamped.nz;
    }
  }

  const speed = Math.hypot(player.vx, player.vz);
  const speedNorm = Math.min(1, speed / maxSpeed);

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

  player.idleTime += dt;
  const desiredThruster = player.dashTimer > 0 ? 1.5 : !player.isGrounded ? 1.0 : speedNorm;
  player.thrusterPower += (desiredThruster - player.thrusterPower) * (1 - Math.exp(-15 * dt));

  const targetScaleX = player.dashTimer > 0 ? 0.86 : 1 - speedNorm * 0.05;
  const targetScaleY = player.dashTimer > 0 ? 1.14 : 1 + speedNorm * 0.05;
  const squashBlend = 1 - Math.exp(-15 * dt);
  player.scaleX += (targetScaleX - player.scaleX) * squashBlend;
  player.scaleY += (targetScaleY - player.scaleY) * squashBlend;

  // Cute eye blinking
  player.blinkTimer -= dt;
  if (player.isBlinking && player.blinkTimer <= 0) {
    player.isBlinking = false;
    player.blinkTimer = 2.4 + Math.random() * 2.5;
  } else if (!player.isBlinking && player.blinkTimer <= 0) {
    player.isBlinking = true;
    player.blinkTimer = 0.13;
  }

  if (player.invulnerableTimer > 0) {
    player.invulnerableTimer = Math.max(0, player.invulnerableTimer - dt);
  }
  if (player.hitFlashTimer > 0) {
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  }
  if (player.damageAnimTimer > 0) {
    player.damageAnimTimer = Math.max(0, player.damageAnimTimer - dt);
  }
}

export function applyKnockback(
  player: PlayerState,
  sourceX: number,
  sourceZ: number,
  strength: number
): void {
  const dx = player.x - sourceX;
  const dz = player.z - sourceZ;
  const dist = Math.hypot(dx, dz) || 1;
  player.vx = (dx / dist) * strength;
  player.vz = (dz / dist) * strength;
  player.dashTimer = 0;
  player.scaleX = 1.24;
  player.scaleY = 0.78;
}
