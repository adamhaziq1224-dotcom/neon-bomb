import { CircularArena, ExplosionEntity } from './types';

export function distanceSq2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

export function circlesOverlap(
  ax: number,
  az: number,
  ar: number,
  bx: number,
  bz: number,
  br: number
): boolean {
  const sum = ar + br;
  return distanceSq2D(ax, az, bx, bz) <= sum * sum;
}

export function isInsideCircularArena(
  x: number,
  z: number,
  entityRadius: number,
  arena: CircularArena
): boolean {
  const maxDist = Math.max(0, arena.radius - entityRadius);
  return distanceSq2D(x, z, arena.centerX, arena.centerZ) <= maxDist * maxDist;
}

/**
 * True circular arena boundary clamping.
 * Keeps every entity strictly inside `radius - entityRadius` around the arena center,
 * and returns whether boundary contact occurred along with the inward normal.
 */
export function clampToCircularArena(
  x: number,
  z: number,
  entityRadius: number,
  arena: CircularArena
): { x: number; z: number; hitWall: boolean; nx: number; nz: number } {
  const dx = x - arena.centerX;
  const dz = z - arena.centerZ;
  const maxDist = Math.max(0.1, arena.radius - entityRadius);
  const distSq = dx * dx + dz * dz;

  if (distSq <= maxDist * maxDist) {
    return { x, z, hitWall: false, nx: 0, nz: 0 };
  }

  const dist = Math.sqrt(distSq) || 1;
  const nx = dx / dist;
  const nz = dz / dist;
  return {
    x: arena.centerX + nx * maxDist,
    z: arena.centerZ + nz * maxDist,
    hitWall: true,
    nx,
    nz,
  };
}

/**
 * Uniformly samples a point inside a circular arena (with margin).
 */
export function samplePointInCircle(
  arena: CircularArena,
  margin: number,
  rng: () => number = Math.random
): { x: number; z: number } {
  const maxR = Math.max(1, arena.radius - margin);
  const r = Math.sqrt(rng()) * maxR;
  const angle = rng() * Math.PI * 2;
  return {
    x: arena.centerX + Math.cos(angle) * r,
    z: arena.centerZ + Math.sin(angle) * r,
  };
}

/**
 * Samples a point inside a ring around an anchor (e.g., player), clamped inside the circular arena.
 */
export function samplePointNearAnchorInCircle(
  anchorX: number,
  anchorZ: number,
  minDist: number,
  maxDist: number,
  arena: CircularArena,
  margin: number,
  rng: () => number = Math.random
): { x: number; z: number } {
  const angle = rng() * Math.PI * 2;
  const dist = minDist + rng() * Math.max(0, maxDist - minDist);
  const rawX = anchorX + Math.cos(angle) * dist;
  const rawZ = anchorZ + Math.sin(angle) * dist;
  const clamped = clampToCircularArena(rawX, rawZ, margin, arena);
  return { x: clamped.x, z: clamped.z };
}

/**
 * Checks if a 3D ground explosion can damage the player.
 * Prevents one explosion from damaging the player across multiple frames.
 */
export function checkExplosionHitsPlayer(
  explosion: ExplosionEntity,
  playerX: number,
  playerZ: number,
  playerRadius: number
): boolean {
  if (explosion.hasDamagedPlayer) return false;
  if (explosion.age > explosion.activeDamageDuration) return false;
  const effectiveRadius = explosion.currentRadius * 0.92;
  return circlesOverlap(explosion.x, explosion.z, effectiveRadius, playerX, playerZ, playerRadius);
}
