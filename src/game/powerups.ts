import {
  distanceSq2D,
  samplePointInCircle,
  samplePointNearAnchorInCircle,
} from './collision';
import {
  MAGNET_PULL_RADIUS,
  MAGNET_PULL_SPEED,
  POWERUP_ORDER,
  POWERUP_SPECS,
} from './config';
import {
  ActivePowerUp,
  CircularArena,
  CoinEntity,
  PlayerState,
  PowerUpPickup,
  PowerUpType,
} from './types';

export interface CollectiblesState {
  nextId: number;
  coins: CoinEntity[];
  pickups: PowerUpPickup[];
  coinPool: CoinEntity[];
  pickupPool: PowerUpPickup[];
  activeEffects: Map<PowerUpType, ActivePowerUp>;
  coinSpawnTimer: number;
  powerUpSpawnTimer: number;
}

const MAX_POOLED_COINS = 24;
const MAX_POOLED_PICKUPS = 12;

function createEmptyCoin(): CoinEntity {
  return {
    id: 0,
    x: 0,
    z: 0,
    radius: 1.25,
    value: 1,
    age: 0,
    maxAge: 18,
    spinPhase: 0,
    magnetized: false,
  };
}

function createEmptyPickup(): PowerUpPickup {
  return {
    id: 0,
    type: PowerUpType.SHIELD,
    x: 0,
    z: 0,
    radius: 1.65,
    age: 0,
    maxAge: 16,
    bobPhase: 0,
  };
}

export function releaseCoinEntity(state: CollectiblesState, coin: CoinEntity): void {
  coin.y = undefined;
  if (state.coinPool.length < MAX_POOLED_COINS) {
    state.coinPool.push(coin);
  }
}

export function releasePowerUpPickup(state: CollectiblesState, pickup: PowerUpPickup): void {
  pickup.y = undefined;
  if (state.pickupPool.length < MAX_POOLED_PICKUPS) {
    state.pickupPool.push(pickup);
  }
}

export function createCollectiblesState(): CollectiblesState {
  return {
    nextId: 1,
    coins: [],
    pickups: [],
    coinPool: Array.from({ length: 16 }, createEmptyCoin),
    pickupPool: Array.from({ length: 6 }, createEmptyPickup),
    activeEffects: new Map(),
    coinSpawnTimer: 0.75,
    powerUpSpawnTimer: 3.4,
  };
}

export function resetCollectiblesForLevel(state: CollectiblesState, preserveEffects = false): void {
  for (let i = 0; i < state.coins.length; i++) {
    releaseCoinEntity(state, state.coins[i]);
  }
  for (let i = 0; i < state.pickups.length; i++) {
    releasePowerUpPickup(state, state.pickups[i]);
  }
  state.coins.length = 0;
  state.pickups.length = 0;
  if (!preserveEffects) {
    state.activeEffects.clear();
  }
  state.coinSpawnTimer = 0.7;
  state.powerUpSpawnTimer = 3.4;
}

export function isPowerUpActive(state: CollectiblesState, type: PowerUpType): boolean {
  const active = state.activeEffects.get(type);
  return !!active && active.remaining > 0;
}

let cachedTotalPowerUpWeight = 0;
for (let i = 0; i < POWERUP_ORDER.length; i++) {
  cachedTotalPowerUpWeight += POWERUP_SPECS[POWERUP_ORDER[i]].spawnWeight;
}

export function pickWeightedPowerUp(
  _player: PlayerState,
  rng: () => number = Math.random
): PowerUpType {
  let roll = rng() * cachedTotalPowerUpWeight;
  for (let i = 0; i < POWERUP_ORDER.length; i++) {
    const type = POWERUP_ORDER[i];
    roll -= POWERUP_SPECS[type].spawnWeight;
    if (roll <= 0) return type;
  }
  return PowerUpType.SHIELD;
}

export function spawnCoin(
  state: CollectiblesState,
  arena: CircularArena,
  anchorX = 0,
  anchorZ = 0,
  rng: () => number = Math.random
): CoinEntity {
  const pos =
    rng() < 0.78
      ? samplePointNearAnchorInCircle(anchorX, anchorZ, 10, 48, arena, 6, rng)
      : samplePointInCircle(arena, 8, rng);

  const coin = state.coinPool.pop() ?? createEmptyCoin();
  coin.id = state.nextId++;
  coin.x = pos.x;
  coin.z = pos.z;
  coin.radius = 1.25;
  coin.value = 1;
  coin.age = 0;
  coin.maxAge = 18;
  coin.spinPhase = rng() * Math.PI * 2;
  coin.magnetized = false;

  state.coins.push(coin);
  return coin;
}

export function spawnPowerUpPickup(
  state: CollectiblesState,
  arena: CircularArena,
  player: PlayerState,
  forcedType?: PowerUpType,
  rng: () => number = Math.random
): PowerUpPickup {
  const type = forcedType ?? pickWeightedPowerUp(player, rng);
  const pos = samplePointNearAnchorInCircle(player.x, player.z, 12, 46, arena, 7, rng);

  const pickup = state.pickupPool.pop() ?? createEmptyPickup();
  pickup.id = state.nextId++;
  pickup.type = type;
  pickup.x = pos.x;
  pickup.z = pos.z;
  pickup.radius = 1.65;
  pickup.age = 0;
  pickup.maxAge = 16;
  pickup.bobPhase = rng() * Math.PI * 2;

  state.pickups.push(pickup);
  return pickup;
}

export interface PowerUpActivationResult {
  type: PowerUpType;
  label: string;
  bonusPoints: number;
  healedHp: number;
}

export function activatePowerUp(
  state: CollectiblesState,
  player: PlayerState,
  type: PowerUpType
): PowerUpActivationResult {
  const spec = POWERUP_SPECS[type];

  if (type === PowerUpType.SHIELD) {
    player.shieldActive = true;
  }

  const existing = state.activeEffects.get(type);
  if (existing) {
    existing.remaining = spec.duration;
    existing.duration = spec.duration;
  } else {
    state.activeEffects.set(type, {
      type,
      remaining: spec.duration,
      duration: spec.duration,
    });
  }

  return {
    type,
    label: `${spec.name.toUpperCase()}!`,
    bonusPoints: 50,
    healedHp: 0,
  };
}

export function clearShieldEffect(state: CollectiblesState, player: PlayerState): void {
  player.shieldActive = false;
  state.activeEffects.delete(PowerUpType.SHIELD);
}

export function updateCollectibles(
  state: CollectiblesState,
  player: PlayerState,
  dt: number,
  arena: CircularArena,
  rng: () => number = Math.random
): void {
  for (const [type, effect] of state.activeEffects.entries()) {
    effect.remaining -= dt;
    if (type === PowerUpType.SHIELD && !player.shieldActive) {
      state.activeEffects.delete(type);
      continue;
    }
    if (effect.remaining <= 0) {
      state.activeEffects.delete(type);
      if (type === PowerUpType.SHIELD) {
        player.shieldActive = false;
      }
    }
  }

  // Keep plenty of shimmering neon coins scattered across the expanded 338u arena (cap 18)
  state.coinSpawnTimer -= dt;
  if (state.coinSpawnTimer <= 0 && state.coins.length < 18) {
    spawnCoin(state, arena, player.x, player.z, rng);
    state.coinSpawnTimer = 1.2 + rng() * 0.8;
  }

  // Spawn power-ups periodically (cap 4 active pickups across the expanded arena)
  state.powerUpSpawnTimer -= dt;
  if (state.powerUpSpawnTimer <= 0 && state.pickups.length < 4) {
    spawnPowerUpPickup(state, arena, player, undefined, rng);
    state.powerUpSpawnTimer = 5.0 + rng() * 2.4;
  }

  const magnetActive = isPowerUpActive(state, PowerUpType.MAGNET);
  const magnetRadiusSq = MAGNET_PULL_RADIUS * MAGNET_PULL_RADIUS;

  for (let i = state.coins.length - 1; i >= 0; i--) {
    const coin = state.coins[i];
    coin.age += dt;
    coin.spinPhase += dt * 4.6;

    if (magnetActive) {
      const dSq = distanceSq2D(coin.x, coin.z, player.x, player.z);
      if (dSq <= magnetRadiusSq) {
        coin.magnetized = true;
        const dist = Math.sqrt(dSq) || 1;
        const pull = MAGNET_PULL_SPEED * (1.25 - 0.3 * (dist / MAGNET_PULL_RADIUS));
        coin.x += ((player.x - coin.x) / dist) * pull * dt;
        coin.z += ((player.z - coin.z) / dist) * pull * dt;
      } else {
        coin.magnetized = false;
      }
    } else {
      coin.magnetized = false;
    }

    if (coin.age >= coin.maxAge) {
      state.coins.splice(i, 1);
      releaseCoinEntity(state, coin);
    }
  }

  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const p = state.pickups[i];
    p.age += dt;
    p.bobPhase += dt * 3.8;
    if (p.age >= p.maxAge) {
      state.pickups.splice(i, 1);
      releasePowerUpPickup(state, p);
    }
  }
}
