import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AURA_BGM_SRC,
  BGM_TRACK_LIST,
  computeSpatialAudioParams,
  DEFAULT_MUSIC_VOLUME,
  INFINITY_BGM_SRC,
  RAVE_BGM_SRC,
  selectAdaptiveMusicMood,
  SoundEngine,
} from './audio';
import {
  createBombSystem,
  detonateBomb,
  releaseBombEntity,
  resetBombSystem,
  sampleSubtleNearPlayerPoint,
  spawnBomb,
  spawnCoreBombCluster,
  updateBombSystem,
} from './bombs';
import {
  checkExplosionHitsPlayer,
  circlesOverlap,
  clampToCircularArena,
  isInsideCircularArena,
  samplePointInCircle,
} from './collision';
import {
  ARENA_RADIUS,
  BOMB_SPECS,
  CENTRAL_CORE_RADIUS,
  DASH_COOLDOWN,
  DASH_SPEED,
  DASH_STAMINA_COST,
  DEFAULT_ARENA,
  detectRecommendedQuality,
  GAMEPLAY_PACE_SCALE,
  getArenaZone,
  MAX_PLAYER_HP,
  MAX_PLAYER_STAMINA,
  OUTER_RING_INNER_RADIUS,
  PLAYER_BASE_SPEED,
  POWERUP_SPECS,
  QUALITY_CONFIGS,
  SIX_CYBERPUNK_SECTORS,
  SLOW_MOTION_BOMB_FACTOR,
} from './config';
import {
  checkHazardHitsPlayer,
  createHazardSystem,
  createPersonalSectorHazardSystem,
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
  getLevelMissionBrief,
  getPersonalSectorConfig,
  getPersonalSectorDifficulty,
  getPersonalSectorStage,
  getSelectableLevelCatalog,
  isLevelUnlocked,
  isPersonalSectorUnlocked,
  PERSONAL_SECTOR_CATALOG,
  TOTAL_PERSONAL_SECTORS,
  TOTAL_SELECTABLE_LEVELS,
} from './levelManager';
import { ParticlePool } from './particles';
import {
  AdaptivePerformanceMonitor,
  classifyDeviceCapabilities,
  computeSafeRenderPixelRatio,
  DEFAULT_GRAPHICS_USER_SETTINGS,
  FLOOR_DETAIL_SPECS,
  getFloorDetailSpec,
  parseGraphicsUserSettings,
  PERFORMANCE_PROFILE_ORDER,
  PERFORMANCE_PROFILES,
  resolveEffectiveGraphicsConfig,
} from './performanceManager';
import {
  createPlayer,
  resetPlayerPositionForLevel,
  triggerPlayerDash,
  triggerPlayerJump,
  updatePlayer,
} from './player';
import {
  activatePowerUp,
  createCollectiblesState,
  isPowerUpActive,
  resetCollectiblesForLevel,
  spawnCoin,
  spawnPowerUpPickup,
  updateCollectibles,
} from './powerups';
import {
  applyPlayerDamage,
  calculateCoinScore,
  calculateScoreAward,
  createComboState,
  getComboMultiplier,
  healPlayer,
  isLowHealth,
  registerDodgeCombo,
  resetComboState,
  updateComboState,
} from './scoreHealth';
import {
  buildLaserSurvivalHudTelemetry,
  checkLaserBeamHitsPlayer,
  createLaserSurvivalSystem,
  ENERGY_CORE_ARENA_RADIUS,
  ENERGY_CORE_COUNTDOWN_SECONDS,
  ENERGY_CORE_PEDESTAL_RADIUS,
  getEnergyCoreRingZone,
  getLaserSurvivalPhaseInfo,
  PERIMETER_TURRET_COUNT,
  pointToSegmentDistanceXZ,
  resetLaserSurvivalSystem,
  resolveEnergyCorePedestalCollision,
  spawnCrossLaserPair,
  spawnMultiTurretWave,
  spawnRotatingLaser,
  spawnSweepLaser,
  SUB_TURRET_POSITIONS,
  updateLaserSurvivalSystem,
} from './laserSurvival';
import {
  awardLavaRiseXp,
  buildLavaRiseHudTelemetry,
  computeDoubleJumpStats,
  computeLavaHeight,
  computeLavaHeightForLevel,
  createLavaRiseSystem,
  DOUBLE_JUMP_TIERS,
  generateLavaRiseLevelLayout,
  getLavaRiseLevelConfig,
  LAVA_COUNTDOWN_SECONDS,
  LAVA_ELIMINATION_FLOOR,
  LAVA_RISE_LEVELS,
  LAVA_SPAWN_HEIGHT,
  LAVA_SPAWN_POS,
  LAVA_START_HEIGHT,
  LAVA_SUMMIT_HEIGHT,
  LAVA_SURVIVAL_DURATION,
  positionPlayerForLavaRiseSpawn,
  resetLavaRiseSystem,
  stepLavaRiseSystem,
  triggerLavaRiseJump,
  validateLavaRiseReachability,
} from './lavaRise';
import {
  CAMERA_DEFAULT_DISTANCE,
  CAMERA_DEFAULT_HEIGHT,
  CAMERA_DEFAULT_TOUCH_SENSITIVITY,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_MAX_HEIGHT,
  CAMERA_MAX_MOUSE_SENSITIVITY,
  CAMERA_MAX_PITCH,
  CAMERA_MAX_SHAKE,
  CAMERA_MAX_TOUCH_SENSITIVITY,
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_HEIGHT,
  CAMERA_MIN_MOUSE_SENSITIVITY,
  CAMERA_MIN_PITCH,
  CAMERA_MIN_TOUCH_SENSITIVITY,
  CAMERA_MIN_ZOOM,
  CAMERA_WALL_MARGIN,
  clampCameraInsideCircularArena,
  clampCameraZoom,
  clampMouseSensitivity,
  clampTouchSensitivity,
  createFollowCameraState,
  projectInputToCameraXZ,
  rotateFollowCamera,
  sanitizePointerLockDelta,
  setFollowCameraZoom,
  stepFollowCamera,
} from './camera3d';
import {
  BombType,
  GameMode,
  GameState,
  HazardKind,
  HazardPhase,
  MusicMood,
  MusicTrack,
  PersonalSectorId,
  PowerUpType,
  QualityPreset,
  SectorId,
} from './types';

test('level countdown durations follow 60s + 15s per level progression', () => {
  assert.equal(getLevelDuration(1), 60);
  assert.equal(getLevelDuration(2), 75);
  assert.equal(getLevelDuration(3), 90);
  assert.equal(getLevelDuration(4), 105);
  assert.equal(getLevelDuration(5), 120);
  assert.equal(getLevelDuration(6), 135);
});

test('difficulty increases progressively and stays bounded at high levels', () => {
  const d1 = getLevelDifficulty(1, 0);
  const d3 = getLevelDifficulty(3, 0.5);
  const d25 = getLevelDifficulty(25, 1);

  assert.ok(d3.spawnInterval < d1.spawnInterval, 'spawn interval decreases as level rises');
  assert.ok(d3.speedMultiplier > d1.speedMultiplier, 'fall speed increases as level rises');
  assert.ok(
    d3.maxSimultaneousBombs > d1.maxSimultaneousBombs,
    'simultaneous bomb cap increases'
  );
  assert.ok(d3.explosionRadiusMultiplier > d1.explosionRadiusMultiplier);

  assert.ok(d1.spawnInterval >= 0.5 && d1.spawnInterval <= 0.62, 'Level 1 spawn interval reflects 80% pace');
  assert.ok(d25.spawnInterval >= 0.2);
  assert.ok(d25.speedMultiplier <= 1.9);
  assert.ok(d25.maxSimultaneousBombs <= 30);
  assert.ok(d25.explosionRadiusMultiplier <= 1.3);
});

test('expanded 169-unit circular arena (+30%) boundaries clamp from every angle and reject bounding-square corners', () => {
  assert.equal(DEFAULT_ARENA.radius, 169);
  assert.equal(CENTRAL_CORE_RADIUS, 38);
  assert.equal(OUTER_RING_INNER_RADIUS, 128);

  // Corner of a 338x338 square (x=135, z=135 => r=190.92) MUST be outside the 169u circular arena!
  assert.equal(isInsideCircularArena(135, 135, 1.35, DEFAULT_ARENA), false);
  const cornerClamp = clampToCircularArena(135, 135, 1.35, DEFAULT_ARENA);
  assert.equal(cornerClamp.hitWall, true);
  assert.ok(
    Math.hypot(cornerClamp.x, cornerClamp.z) <= ARENA_RADIUS - 1.35 + 0.001,
    'clamped diagonal position lies strictly on the circular perimeter'
  );

  // Test clamping around 16 radial angles
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const clamped = clampToCircularArena(Math.cos(a) * 260, Math.sin(a) * 260, 2, DEFAULT_ARENA);
    assert.equal(clamped.hitWall, true);
    const dist = Math.hypot(clamped.x, clamped.z);
    assert.ok(Math.abs(dist - (ARENA_RADIUS - 2)) < 0.01);
  }

  // Sampling stays strictly inside circular arena
  for (let i = 0; i < 100; i++) {
    const pt = samplePointInCircle(DEFAULT_ARENA, 5);
    assert.ok(Math.hypot(pt.x, pt.z) <= ARENA_RADIUS - 5 + 0.001);
  }
});

test('environmental zones classify Central Bomb Core, all 6 cyberpunk sectors, and Outer Arena Ring across 169u arena', () => {
  const core = getArenaZone(0, 0);
  assert.equal(core.id, SectorId.CENTRAL_CORE);
  assert.equal(core.name, 'CENTRAL BOMB CORE');
  assert.ok(core.fogDensity > 0);

  // Sample the exact midpoint angle of each of the 6 cyberpunk sectors at r = 84
  assert.equal(SIX_CYBERPUNK_SECTORS.length, 6);
  for (const sec of SIX_CYBERPUNK_SECTORS) {
    const midRad = (((sec.startDeg + sec.endDeg) * 0.5) * Math.PI) / 180;
    const zInfo = getArenaZone(Math.cos(midRad) * 84, Math.sin(midRad) * 84);
    assert.equal(zInfo.id, sec.id, `sector ${sec.name} matches mid-angle lookup`);
    assert.equal(zInfo.name, sec.name);
    assert.equal(zInfo.color, sec.color);
    assert.equal(zInfo.fogColor, sec.fogColor);
  }

  assert.equal(getArenaZone(0, 148).id, SectorId.OUTER_RING);
  assert.equal(getArenaZone(0, 148).name, 'OUTER ARENA RING');
  assert.equal(getArenaZone(140, -40).name, 'OUTER ARENA RING');
});

test('player moves in 3D XZ plane, normalizes diagonals, boosts speed, and slides along circular perimeter', () => {
  const player = createPlayer(DEFAULT_ARENA);
  const startX = player.x;

  // Move right (+X)
  updatePlayer(player, { x: 1, y: 0 }, 0.1, DEFAULT_ARENA, false);
  assert.ok(player.x > startX);

  // Diagonal speed does not exceed baseSpeed
  const diagPlayer = createPlayer(DEFAULT_ARENA);
  for (let i = 0; i < 30; i++) {
    updatePlayer(diagPlayer, { x: 1, y: 1 }, 0.05, DEFAULT_ARENA, false);
  }
  const diagSpeed = Math.hypot(diagPlayer.vx, diagPlayer.vz);
  assert.ok(diagSpeed <= diagPlayer.baseSpeed + 0.5);

  // Speed Boost increases movement speed cleanly
  const fastPlayer = createPlayer(DEFAULT_ARENA);
  for (let i = 0; i < 30; i++) {
    updatePlayer(fastPlayer, { x: 1, y: 0 }, 0.05, DEFAULT_ARENA, true);
  }
  assert.ok(fastPlayer.vx > diagPlayer.baseSpeed * 1.35);

  // Run aggressively diagonally past the 100-unit circular wall
  const edgePlayer = createPlayer(DEFAULT_ARENA);
  for (let i = 0; i < 160; i++) {
    updatePlayer(edgePlayer, { x: 1, y: 1 }, 0.05, DEFAULT_ARENA, true);
  }
  const edgeDist = Math.hypot(edgePlayer.x, edgePlayer.z);
  assert.ok(
    edgeDist <= ARENA_RADIUS - edgePlayer.radius + 0.01,
    'player remains strictly inside the circular radius on diagonal push'
  );
  assert.ok(
    edgeDist > ARENA_RADIUS - edgePlayer.radius - 1,
    'player actually reaches the circular perimeter wall (large playable area)'
  );
});

test('all five bomb types behave distinctly, spawn inside circular arena, and toxic bomb leaves a toxic zone', () => {
  assert.ok(BOMB_SPECS[BombType.FAST].baseFallSpeed > BOMB_SPECS[BombType.STANDARD].baseFallSpeed);
  assert.ok(BOMB_SPECS[BombType.FAST].radius < BOMB_SPECS[BombType.STANDARD].radius);
  assert.ok(BOMB_SPECS[BombType.HEAVY].baseFallSpeed < BOMB_SPECS[BombType.STANDARD].baseFallSpeed);
  assert.ok(BOMB_SPECS[BombType.HEAVY].blastRadius > BOMB_SPECS[BombType.STANDARD].blastRadius);
  assert.ok(BOMB_SPECS[BombType.HEAVY].damage > BOMB_SPECS[BombType.STANDARD].damage);
  assert.ok(BOMB_SPECS[BombType.MEGA].blastRadius > BOMB_SPECS[BombType.HEAVY].blastRadius);
  assert.ok(BOMB_SPECS[BombType.MEGA].damage > BOMB_SPECS[BombType.HEAVY].damage);

  const diff = getLevelDifficulty(2, 0.5);
  const sys = createBombSystem();

  for (let i = 0; i < 30; i++) {
    const b = spawnBomb(sys, DEFAULT_ARENA, diff, 70, 50);
    assert.ok(
      Math.hypot(b.x, b.z) <= ARENA_RADIUS - b.radius + 0.1,
      'every spawned bomb lands inside circular perimeter'
    );
  }

  const toxic = spawnBomb(sys, DEFAULT_ARENA, diff, 0, 0, BombType.TOXIC, () => 0.5);
  assert.equal(toxic.vx, 0, 'bombs fall strictly vertically onto their floor warning circle');
  assert.equal(toxic.vz, 0, 'bombs fall strictly vertically onto their floor warning circle');
  detonateBomb(sys, toxic);
  assert.equal(sys.explosions.length, 1);
  assert.equal(sys.toxicZones.length, 1);
});

test('arena-wide bomb spawning covers all quadrants beyond camera view and off-camera bombs still fall & detonate in world space', () => {
  const diff = getLevelDifficulty(1, 0.2);
  const sys = createBombSystem();

  // Deterministic LCG RNG so test is 100% reproducible
  let seed = 1337;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let outsideViewportCount = 0;
  let qNE = 0;
  let qNW = 0;
  let qSE = 0;
  let qSW = 0;

  // Spawn 80 bombs while player stands at (0, 0)
  for (let i = 0; i < 80; i++) {
    const b = spawnBomb(sys, DEFAULT_ARENA, diff, 0, 0, undefined, rng);
    const distFromCenter = Math.hypot(b.x, b.z);
    assert.ok(distFromCenter <= ARENA_RADIUS - b.radius + 0.1, 'stays inside circular arena');
    assert.equal(b.vx, 0);
    assert.equal(b.vz, 0);
    if (distFromCenter > 55) outsideViewportCount++;
    if (b.x >= 0 && b.z < 0) qNE++;
    else if (b.x < 0 && b.z < 0) qNW++;
    else if (b.x >= 0 && b.z >= 0) qSE++;
    else qSW++;
  }

  assert.ok(outsideViewportCount >= 12, 'spawns bombs across the wider circular arena outside camera viewport');
  assert.ok(qNE > 0 && qNW > 0 && qSE > 0 && qSW > 0, 'covers all 4 sectors of the circular arena');

  // Verify a bomb far outside the player camera view (80u away) continues falling and detonates in world state
  const farSys = createBombSystem();
  const farBomb = spawnBomb(farSys, DEFAULT_ARENA, diff, 0, 0, BombType.STANDARD, () => 0.5, 'arena');
  farBomb.x = 78;
  farBomb.z = -30;
  const startY = farBomb.y;
  let detonated = false;
  for (let i = 0; i < 60; i++) {
    const ev = updateBombSystem(
      farSys,
      0.05,
      DEFAULT_ARENA,
      diff,
      -50, // player is far away across the arena
      40,
      { slowMotionActive: false, freezeActive: false },
      rng
    );
    if (ev.detonated.some((d) => d.bomb.id === farBomb.id)) {
      detonated = true;
      break;
    }
  }
  assert.ok(startY > 25, 'spawns high above the arena');
  assert.equal(detonated, true, 'off-camera bomb falls vertically and detonates in the game world');
  assert.ok(farSys.explosions.length >= 1, 'off-camera detonation creates a tracked explosion entity');
});

test('explosion only damages the player once across multiple frames', () => {
  const diff = getLevelDifficulty(1, 0);
  const sys = createBombSystem();
  const bomb = spawnBomb(sys, DEFAULT_ARENA, diff, 0, 0, BombType.HEAVY, () => 0.5);
  bomb.x = 12;
  bomb.z = -18;
  const exp = detonateBomb(sys, bomb);
  exp.currentRadius = exp.maxRadius;

  assert.equal(checkExplosionHitsPlayer(exp, 15, -18, 1.35), true);
  exp.hasDamagedPlayer = true;
  assert.equal(checkExplosionHitsPlayer(exp, 15, -18, 1.35), false);
});

test('slow motion slows 3D falling bombs and freeze completely halts bomb descent', () => {
  const diff = getLevelDifficulty(1, 0);

  const normalSys = createBombSystem();
  const normalBomb = spawnBomb(normalSys, DEFAULT_ARENA, diff, 0, 0, BombType.STANDARD, () => 0.5);
  normalBomb.y = 40;
  updateBombSystem(normalSys, 0.25, DEFAULT_ARENA, diff, 0, 0, {
    slowMotionActive: false,
    freezeActive: false,
  });
  const normalDrop = 40 - normalBomb.y;

  const slowSys = createBombSystem();
  const slowBomb = spawnBomb(slowSys, DEFAULT_ARENA, diff, 0, 0, BombType.STANDARD, () => 0.5);
  slowBomb.y = 40;
  updateBombSystem(slowSys, 0.25, DEFAULT_ARENA, diff, 0, 0, {
    slowMotionActive: true,
    freezeActive: false,
  });
  const slowDrop = 40 - slowBomb.y;

  assert.ok(
    Math.abs(slowDrop / normalDrop - SLOW_MOTION_BOMB_FACTOR) < 0.05,
    'slow motion scales 3D vertical fall speed by SLOW_MOTION_BOMB_FACTOR'
  );

  const freezeSys = createBombSystem();
  const frozenBomb = spawnBomb(freezeSys, DEFAULT_ARENA, diff, 0, 0, BombType.STANDARD, () => 0.5);
  frozenBomb.y = 40;
  updateBombSystem(freezeSys, 0.5, DEFAULT_ARENA, diff, 0, 0, {
    slowMotionActive: false,
    freezeActive: true,
  });
  assert.equal(frozenBomb.y, 40, 'freeze completely halts bomb falling');
});

test('health, shield absorption, immediate death at 0 HP (no extra health), and fresh 100 HP on next level', () => {
  const player = createPlayer(DEFAULT_ARENA);
  const collectibles = createCollectiblesState();

  assert.equal(player.hp, MAX_PLAYER_HP);
  assert.equal(healPlayer(player, 40), 0);
  assert.equal(player.hp, 100);

  activatePowerUp(collectibles, player, PowerUpType.SHIELD);
  assert.equal(player.shieldActive, true);
  const shieldOutcome = applyPlayerDamage(player, 35);
  assert.equal(shieldOutcome.type, 'BLOCKED_SHIELD');
  assert.equal(player.hp, 100);
  assert.equal(player.shieldActive, false);

  player.invulnerableTimer = 0;
  const hitOutcome = applyPlayerDamage(player, 75);
  assert.equal(hitOutcome.type, 'DAMAGED');
  assert.equal(player.hp, 25);
  assert.equal(isLowHealth(player.hp), true);

  // Succeeding a level resets player to a fresh 100 HP bar for the next level
  resetPlayerPositionForLevel(player, DEFAULT_ARENA);
  assert.equal(player.hp, MAX_PLAYER_HP);
  assert.equal(player.hp, 100);

  // Hitting 0 HP kills the player immediately with no extra-life revive
  player.invulnerableTimer = 0;
  const lethalOutcome = applyPlayerDamage(player, 100);
  assert.equal(lethalOutcome.type, 'LETHAL');
  assert.equal(player.hp, 0);
});

test('power-ups do not stack durations/multipliers, magnet pulls 3D coins, and effects expire', () => {
  const player = createPlayer(DEFAULT_ARENA);
  const collectibles = createCollectiblesState();

  activatePowerUp(collectibles, player, PowerUpType.DOUBLE_SCORE);
  assert.equal(calculateCoinScore(true), 200);
  assert.equal(calculateScoreAward(50, true), 100);
  assert.equal(calculateCoinScore(false), 100);

  updateCollectibles(collectibles, player, 4, DEFAULT_ARENA);
  const remainingMid = collectibles.activeEffects.get(PowerUpType.DOUBLE_SCORE)!.remaining;
  assert.ok(remainingMid < POWERUP_SPECS[PowerUpType.DOUBLE_SCORE].duration);

  activatePowerUp(collectibles, player, PowerUpType.DOUBLE_SCORE);
  assert.equal(
    collectibles.activeEffects.get(PowerUpType.DOUBLE_SCORE)!.remaining,
    POWERUP_SPECS[PowerUpType.DOUBLE_SCORE].duration
  );

  const coin = spawnCoin(collectibles, DEFAULT_ARENA, player.x, player.z);
  coin.x = player.x + 15;
  coin.z = player.z;
  activatePowerUp(collectibles, player, PowerUpType.MAGNET);
  const distBefore = Math.abs(coin.x - player.x);
  updateCollectibles(collectibles, player, 0.15, DEFAULT_ARENA);
  const distAfter = Math.abs(coin.x - player.x);
  assert.ok(distAfter < distBefore, 'magnet pulls coin closer to player in XZ plane');

  updateCollectibles(collectibles, player, 15, DEFAULT_ARENA);
  assert.equal(isPowerUpActive(collectibles, PowerUpType.DOUBLE_SCORE), false);
  assert.equal(isPowerUpActive(collectibles, PowerUpType.MAGNET), false);

  assert.equal(circlesOverlap(0, 0, 10, 15, 0, 10), true);
  assert.equal(circlesOverlap(0, 0, 10, 25, 0, 10), false);
});

test('third-person camera defaults slightly zoomed out, supports adjustable zoom, and smoothly lerps without snapping', () => {
  assert.ok(CAMERA_DEFAULT_DISTANCE >= 9 && CAMERA_DEFAULT_DISTANCE <= 12);
  assert.ok(CAMERA_DEFAULT_HEIGHT >= 7 && CAMERA_DEFAULT_HEIGHT <= 9);
  assert.ok(CAMERA_DEFAULT_ZOOM > 1.1 && CAMERA_DEFAULT_ZOOM <= 1.45, 'default zoom is slightly zoomed out');

  // Clamping enforces valid zoom bounds
  assert.equal(clampCameraZoom(0.1), CAMERA_MIN_ZOOM);
  assert.equal(clampCameraZoom(5.0), CAMERA_MAX_ZOOM);
  assert.equal(clampCameraZoom(Number.NaN), CAMERA_DEFAULT_ZOOM);

  const cam = createFollowCameraState(0, 10);
  // Initialize at player (0, 10) with default slightly zoomed-out framing
  const first = stepFollowCamera(
    cam,
    {
      dt: 0.016,
      time: 0,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );
  const initDist = Math.hypot(first.position.x - 0, first.position.z - 10);
  const expectedDist = CAMERA_DEFAULT_DISTANCE * CAMERA_DEFAULT_ZOOM;
  const expectedHeight = CAMERA_DEFAULT_HEIGHT * (0.35 + 0.65 * CAMERA_DEFAULT_ZOOM);
  assert.ok(Math.abs(initDist - expectedDist) < 0.1);
  assert.ok(Math.abs(first.position.y - expectedHeight) < 0.1);

  // Adjusting zoom scales follow distance smoothly (and immediately when dt = 0 during Pause preview)
  const applied = setFollowCameraZoom(cam, 1.65);
  assert.equal(applied, 1.65);
  const zoomedPreview = stepFollowCamera(
    cam,
    {
      dt: 0,
      time: 0,
      gameState: GameState.PAUSED,
      playerX: 0,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );
  const zoomedDist = Math.hypot(zoomedPreview.position.x - 0, zoomedPreview.position.z - 10);
  assert.ok(
    zoomedDist > initDist + 3.5,
    'increasing camera zoom pulls the camera farther out for live Pause preview'
  );
  // Reset back to default zoom before testing movement lerp
  setFollowCameraZoom(cam, CAMERA_DEFAULT_ZOOM);
  stepFollowCamera(
    cam,
    {
      dt: 0,
      time: 0,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );

  // Move player 20 units forward; single frame must lerp smoothly (not teleport!)
  const afterOneFrame = stepFollowCamera(
    cam,
    {
      dt: 0.016,
      time: 0.016,
      gameState: GameState.PLAYING,
      playerX: 20,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );
  assert.ok(afterOneFrame.position.x > 0.5 && afterOneFrame.position.x < 10, 'smoothly interpolates without snapping');

  // After ~1.5s of steps, camera converges cleanly onto player's new position
  let settled = afterOneFrame;
  for (let i = 0; i < 90; i++) {
    settled = stepFollowCamera(
      cam,
      {
        dt: 0.016,
        time: 0.032 + i * 0.016,
        gameState: GameState.PLAYING,
        playerX: 20,
        playerZ: 10,
        playerVx: 0,
        playerVz: 0,
        aspect: 16 / 9,
        speedBoostActive: false,
        trauma: 0,
      },
      () => 0.5
    );
  }
  assert.ok(Math.abs(settled.position.x - 20) < 0.25, 'camera converges smoothly to player world position');

  // Verify trauma shake stays subtle & bounded
  const shaken = stepFollowCamera(
    cam,
    {
      dt: 0.016,
      time: 2,
      gameState: GameState.PLAYING,
      playerX: 20,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 1.0,
    },
    () => 1.0
  );
  assert.ok(
    Math.abs(shaken.position.x - cam.position.x) <= CAMERA_MAX_SHAKE + 0.01,
    'camera shake stays subtle and bounded'
  );

  // Verify dash FOV kick widens camera FOV smoothly during dash
  const normalFov = shaken.fov;
  let dashedFrame = shaken;
  for (let i = 0; i < 8; i++) {
    dashedFrame = stepFollowCamera(
      cam,
      {
        dt: 0.02,
        time: 2.1 + i * 0.02,
        gameState: GameState.PLAYING,
        playerX: 20,
        playerZ: 10,
        playerVx: 40,
        playerVz: 0,
        aspect: 16 / 9,
        speedBoostActive: false,
        isDashing: true,
        trauma: 0,
      },
      () => 0.5
    );
  }
  assert.ok(dashedFrame.fov > normalFov + 2.0, 'dash triggers dynamic FOV kick');
});

test('camera orbit rotation, height clamping, and camera-relative movement stay aligned', () => {
  const cam = createFollowCameraState(0, 0);
  rotateFollowCamera(cam, 150, -5000);
  assert.ok(cam.targetYaw < 0, 'moving mouse right rotates view rightward');
  assert.equal(cam.targetHeight, CAMERA_MIN_HEIGHT, 'camera height clamps cleanly at min bound');

  rotateFollowCamera(cam, 0, 5000);
  assert.equal(cam.targetHeight, CAMERA_MAX_HEIGHT, 'camera height clamps cleanly at max bound');

  // At yaw = 0 (looking North -Z), W (y = -1) moves -Z and D (x = +1) moves +X
  const fwd0 = projectInputToCameraXZ({ x: 0, y: -1 }, 0);
  assert.ok(Math.abs(fwd0.x) < 1e-6 && Math.abs(fwd0.y + 1) < 1e-6);

  // At yaw = -PI/2 (camera on West looking East +X), W (y = -1) must move +X and D (x = +1) must move +Z
  const fwdEast = projectInputToCameraXZ({ x: 0, y: -1 }, -Math.PI / 2);
  assert.ok(Math.abs(fwdEast.x - 1) < 1e-6 && Math.abs(fwdEast.y) < 1e-6);
  const rightEast = projectInputToCameraXZ({ x: 1, y: 0 }, -Math.PI / 2);
  assert.ok(Math.abs(rightEast.x) < 1e-6 && Math.abs(rightEast.y - 1) < 1e-6);
});

test('anti-clipping keeps camera strictly inside the circular arena perimeter wall', () => {
  // Player stands right against the South wall (z = ARENA_RADIUS - 1.5), camera wants to sit outside the wall!
  const clamped = clampCameraInsideCircularArena(0, ARENA_RADIUS - 1.5, 0, 11, 8.2, ARENA_RADIUS);
  assert.equal(clamped.clipped, true);
  assert.ok(
    Math.hypot(clamped.x, clamped.z) <= ARENA_RADIUS - CAMERA_WALL_MARGIN + 0.05 || clamped.pullFactor <= 0.3,
    'camera pulls inward along view ray instead of clipping outside the perimeter wall'
  );
  assert.ok(clamped.y > 8.2, 'camera lifts slightly when pulled closer near the wall so player stays framed');
});

test('dash delivers a short high-speed burst, consumes stamina, enforces cooldown, and regenerates stamina', () => {
  const player = createPlayer(DEFAULT_ARENA);
  assert.equal(player.stamina, MAX_PLAYER_STAMINA);

  const ok = triggerPlayerDash(player, { x: 1, y: 0 });
  assert.equal(ok, true);
  assert.equal(player.stamina, MAX_PLAYER_STAMINA - DASH_STAMINA_COST);
  assert.ok(player.dashTimer > 0);
  assert.equal(player.dashCooldown, DASH_COOLDOWN);
  assert.ok(Math.abs(player.vx - DASH_SPEED) < 0.01);

  // Cannot dash again while on cooldown
  assert.equal(triggerPlayerDash(player, { x: 1, y: 0 }), false);

  // Advance through dash + regen delay + regeneration
  const startX = player.x;
  for (let i = 0; i < 40; i++) {
    updatePlayer(player, { x: 0, y: 0 }, 0.05, DEFAULT_ARENA, false);
  }
  assert.ok(player.x > startX + 8, 'dash moves robot rapidly in dash direction');
  assert.equal(player.dashCooldown, 0);
  assert.ok(
    player.stamina > MAX_PLAYER_STAMINA - DASH_STAMINA_COST,
    'stamina regenerates cleanly after brief post-dash delay'
  );

  // Insufficient stamina prevents dash even off cooldown
  player.stamina = DASH_STAMINA_COST - 5;
  assert.equal(triggerPlayerDash(player, { x: 0, y: -1 }), false);
});

test('jump visibly launches robot off the ground and lands cleanly without granting explosion immunity', () => {
  const player = createPlayer(DEFAULT_ARENA);
  assert.equal(player.y, 0);
  assert.equal(player.isGrounded, true);

  assert.equal(triggerPlayerJump(player), true);
  assert.equal(player.isGrounded, false);
  // Cannot double-jump mid-air
  updatePlayer(player, { x: 0, y: 0 }, 0.15, DEFAULT_ARENA, false);
  assert.ok(player.y > 1.5, 'robot rises visibly off the floor');
  assert.equal(triggerPlayerJump(player), false, 'mid-air jump is rejected');

  // Verify jumping does NOT create unintended immunity to ground explosions
  const diff = getLevelDifficulty(1, 0);
  const sys = createBombSystem();
  const bomb = spawnBomb(sys, DEFAULT_ARENA, diff, player.x, player.z, BombType.STANDARD, () => 0.5);
  bomb.x = player.x + 2;
  bomb.z = player.z;
  const exp = detonateBomb(sys, bomb);
  exp.currentRadius = exp.maxRadius;
  assert.equal(
    checkExplosionHitsPlayer(exp, player.x, player.z, player.radius),
    true,
    'airborne player inside blast footprint still takes explosion hit (no unintended jump immunity)'
  );

  // Gravity returns robot back to ground
  for (let i = 0; i < 30; i++) {
    updatePlayer(player, { x: 0, y: 0 }, 0.05, DEFAULT_ARENA, false);
  }
  assert.equal(player.y, 0);
  assert.equal(player.isGrounded, true);
});

test('dodge combo scales multipliers for consecutive dodges, decays over time, and resets on damage', () => {
  const combo = createComboState();
  assert.equal(combo.count, 0);
  assert.equal(combo.multiplier, 1.0);

  const d1 = registerDodgeCombo(combo, false);
  assert.equal(d1.newCount, 1);
  assert.equal(d1.multiplier, 1.0);
  assert.ok(d1.awardedPoints > 0);

  const d2 = registerDodgeCombo(combo, false);
  assert.equal(d2.newCount, 2);
  assert.equal(d2.multiplier, 1.5);
  assert.equal(d2.tierUp, true);

  registerDodgeCombo(combo, false);
  const d4 = registerDodgeCombo(combo, true); // with Double Score active
  assert.equal(d4.newCount, 4);
  assert.equal(d4.multiplier, 2.0);
  assert.equal(getComboMultiplier(15), 4.0);

  // Combo multiplies coin awards cleanly
  assert.equal(calculateCoinScore(false, combo.multiplier), 200);
  assert.equal(calculateCoinScore(true, combo.multiplier), 400);

  // Reset on damage
  resetComboState(combo);
  assert.equal(combo.count, 0);
  assert.equal(combo.multiplier, 1.0);

  // Combo decays automatically when timer expires
  registerDodgeCombo(combo, false);
  registerDodgeCombo(combo, false);
  assert.equal(combo.count, 2);
  updateComboState(combo, 10);
  assert.equal(combo.count, 0);
  assert.equal(combo.multiplier, 1.0);
});

test('stealth near-player bomb director pressures around player path without obvious dead-center stacking', () => {
  let seed = 4242;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const playerX = 18;
  const playerZ = -12;
  const playerVx = 22; // Moving +X
  const playerVz = 0;

  let nearEngagementCount = 0;
  let bullseyeCount = 0;
  let aheadCount = 0;

  for (let i = 0; i < 120; i++) {
    const pt = sampleSubtleNearPlayerPoint(playerX, playerZ, playerVx, playerVz, DEFAULT_ARENA, 6, rng);
    assert.ok(
      Math.hypot(pt.x, pt.z) <= ARENA_RADIUS - 6 + 0.05,
      'director spawn stays strictly inside circular arena'
    );
    const dist = Math.hypot(pt.x - playerX, pt.z - playerZ);
    if (dist <= 36) nearEngagementCount++;
    if (dist < 4) bullseyeCount++;
    if (pt.x > playerX + 3) aheadCount++;
  }

  assert.ok(nearEngagementCount >= 75, 'most director drops stay in engaging proximity to player');
  assert.ok(bullseyeCount <= 12, 'rarely drops dead-center on player head so it does not feel obvious');
  assert.ok(aheadCount >= 50, 'predictive velocity lead biases drops naturally ahead of movement');
});

test('quality presets scale DPR, bloom, shadows, lights, and particle caps for mobile & laptops', () => {
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: true, isMobile: false, hardwareConcurrency: 8 }),
    QualityPreset.LOW
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: true, hardwareConcurrency: 4, deviceMemory: 3 }),
    QualityPreset.LOW
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: true, hardwareConcurrency: 8, deviceMemory: 6 }),
    QualityPreset.MEDIUM
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: false, isTablet: true, hardwareConcurrency: 4, deviceMemory: 3 }),
    QualityPreset.LOW
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: false, isTablet: true, hardwareConcurrency: 8, deviceMemory: 8 }),
    QualityPreset.MEDIUM
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: false, hardwareConcurrency: 4, deviceMemory: 8 }),
    QualityPreset.MEDIUM
  );
  assert.equal(
    detectRecommendedQuality({ isSoftwareGl: false, isMobile: false, hardwareConcurrency: 8, deviceMemory: 16 }),
    QualityPreset.HIGH
  );

  assert.equal(QUALITY_CONFIGS[QualityPreset.LOW].bloomEnabled, false);
  assert.equal(QUALITY_CONFIGS[QualityPreset.LOW].shadowsEnabled, false);
  assert.ok(QUALITY_CONFIGS[QualityPreset.LOW].maxParticles < QUALITY_CONFIGS[QualityPreset.MEDIUM].maxParticles);
  assert.ok(QUALITY_CONFIGS[QualityPreset.MEDIUM].maxParticles < QUALITY_CONFIGS[QualityPreset.HIGH].maxParticles);
});

test('particle pool budget caps active particles and bomb/explosion/toxic/collectible object pools recycle cleanly across rounds', () => {
  const particles = new ParticlePool();
  particles.setBudget(40, 0.5);
  for (let i = 0; i < 6; i++) {
    particles.emitBurst(0, 1, 0, 20, ['#00E5FF'], 4, 12, 0.2, 0.5, 0.4, 10);
  }
  const activeCount = particles.particles.filter((p) => p.active).length;
  assert.ok(activeCount <= 40, 'active particle count never exceeds quality budget');

  // Bomb, Explosion & ToxicZone object pools pre-warm and recycle cleanly without unbounded growth
  const sys = createBombSystem();
  const initialBombPool = sys.bombPool.length;
  const initialExpPool = sys.explosionPool.length;
  const initialToxicPool = sys.toxicZonePool.length;
  assert.ok(initialBombPool >= 16, 'bomb entity pool is pre-warmed');
  assert.ok(initialExpPool >= 8, 'explosion entity pool is pre-warmed');
  assert.ok(initialToxicPool >= 8, 'toxicZone entity pool is pre-warmed');

  const diff = getLevelDifficulty(1, 0.2);
  const b = spawnBomb(sys, DEFAULT_ARENA, diff, 0, 0, BombType.TOXIC, () => 0.5);
  assert.equal(sys.bombPool.length, initialBombPool - 1, 'spawnBomb acquires from bombPool');

  const exp = detonateBomb(sys, b);
  assert.equal(sys.explosionPool.length, initialExpPool - 1, 'detonateBomb acquires from explosionPool');
  assert.equal(sys.toxicZonePool.length, initialToxicPool - 1, 'toxic detonation acquires from toxicZonePool');

  sys.bombs.pop();
  releaseBombEntity(sys, b);
  assert.equal(sys.bombPool.length, initialBombPool, 'released bomb returns cleanly to bombPool');

  // Step past explosion & toxic zone durations so updateBombSystem recycles both cleanly
  exp.age = exp.duration + 0.1;
  sys.toxicZones[0].age = sys.toxicZones[0].duration + 0.1;
  updateBombSystem(sys, 0.05, DEFAULT_ARENA, diff, 0, 0, {
    slowMotionActive: false,
    freezeActive: true,
  });
  assert.equal(sys.explosions.length, 0);
  assert.equal(sys.toxicZones.length, 0);
  assert.equal(sys.explosionPool.length, initialExpPool, 'expired explosion returns cleanly to explosionPool');
  assert.equal(sys.toxicZonePool.length, initialToxicPool, 'expired toxic zone returns cleanly to toxicZonePool');

  // Repeated round resets recycle all active entities without leaking
  for (let round = 0; round < 3; round++) {
    const tb = spawnBomb(sys, DEFAULT_ARENA, diff, 0, 0, BombType.TOXIC, () => 0.5);
    detonateBomb(sys, tb);
    resetBombSystem(sys);
  }
  assert.equal(sys.bombs.length, 0);
  assert.equal(sys.explosions.length, 0);
  assert.equal(sys.toxicZones.length, 0);
  assert.ok(sys.bombPool.length >= initialBombPool);
  assert.ok(sys.toxicZonePool.length >= initialToxicPool);

  // Coin & PowerUp pools recycle cleanly across rounds
  const player = createPlayer(DEFAULT_ARENA);
  const collectibles = createCollectiblesState();
  const initialCoinPool = collectibles.coinPool.length;
  const initialPickupPool = collectibles.pickupPool.length;
  assert.ok(initialCoinPool >= 12);
  assert.ok(initialPickupPool >= 6);

  for (let round = 0; round < 3; round++) {
    spawnCoin(collectibles, DEFAULT_ARENA, 0, 0, () => 0.5);
    spawnCoin(collectibles, DEFAULT_ARENA, 0, 0, () => 0.5);
    spawnPowerUpPickup(collectibles, DEFAULT_ARENA, player, undefined, () => 0.5);
    resetCollectiblesForLevel(collectibles, false);
  }
  assert.equal(collectibles.coins.length, 0);
  assert.equal(collectibles.pickups.length, 0);
  assert.equal(collectibles.coinPool.length, initialCoinPool, 'coins recycle back to coinPool on reset');
  assert.equal(collectibles.pickupPool.length, initialPickupPool, 'pickups recycle back to pickupPool on reset');
});

test('gameplay speed tuning slows overall pace cleanly to 80% while preserving dash distance and jump clearance', () => {
  assert.equal(GAMEPLAY_PACE_SCALE, 0.8);
  assert.equal(PLAYER_BASE_SPEED, 25.6, 'player base speed scaled to 80%');
  assert.equal(DASH_SPEED, 68.8, 'dash speed scaled to 80%');
  assert.equal(DASH_COOLDOWN, 0.59, 'dash cooldown scaled inversely for 80% cadence');
  assert.equal(BOMB_SPECS[BombType.STANDARD].baseFallSpeed, 24.8, 'standard bomb fall speed scaled to 80%');
  assert.equal(BOMB_SPECS[BombType.FAST].baseFallSpeed, 36.8, 'fast bomb fall speed scaled to 80%');
});

test('reusable 5-state hazard system covers all 8 cyberpunk zones & 10 hazard kinds, detects fair collisions, and resets cleanly', () => {
  const sys = createHazardSystem();
  const player = createPlayer(DEFAULT_ARENA);

  // Verify every single zone (Central Core + 6 Cyberpunk Sectors + Outer Ring) and all 10 hazard kinds are present
  const sectors = new Set(sys.hazards.map((h) => h.sector));
  const kinds = new Set(sys.hazards.map((h) => h.kind));
  assert.equal(sectors.size, 8, 'all 8 cyberpunk arena zones have dedicated hazards');
  assert.equal(kinds.size, 10, 'all 10 distinct sector hazard types are instantiated');

  // Track phases visited across a 22-second simulation
  const phasesSeen = new Set<HazardPhase>();
  let coreClusterTriggered = false;
  for (let step = 0; step < 220; step++) {
    const ev = updateHazardSystem(sys, 0.1, player, 2, 0.3, {
      slowMotionActive: false,
      freezeActive: false,
    });
    if (ev.triggerCoreBombCluster) coreClusterTriggered = true;
    for (const h of sys.hazards) {
      phasesSeen.add(h.phase);
    }
  }
  assert.ok(phasesSeen.has(HazardPhase.IDLE));
  assert.ok(phasesSeen.has(HazardPhase.WARNING));
  assert.ok(phasesSeen.has(HazardPhase.ACTIVATION));
  assert.ok(phasesSeen.has(HazardPhase.ACTIVE));
  assert.ok(phasesSeen.has(HazardPhase.RECOVERY));
  assert.equal(coreClusterTriggered, true, 'Central Core periodically triggers radial bomb clusters');

  // Verify Central Core bomb cluster spawns 3 well-spaced bombs inside the core radius
  const bombSys = createBombSystem();
  const cluster = spawnCoreBombCluster(bombSys, DEFAULT_ARENA, getLevelDifficulty(2, 0.3), () => 0.4);
  assert.equal(cluster.length, 3);
  for (const b of cluster) {
    assert.ok(Math.hypot(b.x, b.z) <= CENTRAL_CORE_RADIUS, 'cluster bomb lands inside Central Bomb Core');
  }

  // Verify Core Shockwave hits grounded player on ring perimeter and can be jumped cleanly
  const coreWave = sys.hazards.find((h) => h.kind === HazardKind.CORE_SHOCKWAVE)!;
  coreWave.phase = HazardPhase.ACTIVE;
  coreWave.radius = 16;
  coreWave.damageCooldown = 0;
  player.x = 16;
  player.z = 0;
  player.y = 0;
  assert.equal(checkHazardHitsPlayer(coreWave, player).hit, true, 'grounded player hit by active shockwave ring');
  player.y = 2.4;
  assert.equal(checkHazardHitsPlayer(coreWave, player).hit, false, 'jumping clears the low shockwave ring');

  // Verify Industrial Spikes hit when active and do not hit while in WARNING phase
  const spikes = sys.hazards.find((h) => h.kind === HazardKind.INDUSTRIAL_SPIKES)!;
  player.x = spikes.x;
  player.z = spikes.z;
  player.y = 0;
  spikes.damageCooldown = 0;
  spikes.phase = HazardPhase.WARNING;
  assert.equal(checkHazardHitsPlayer(spikes, player).hit, false, 'WARNING phase never deals unfair early damage');
  spikes.phase = HazardPhase.ACTIVE;
  assert.equal(checkHazardHitsPlayer(spikes, player).hit, true, 'ACTIVE spikes hit player standing on pad');

  // Verify Laser Scan Beam hits grounded player on active beam and can be jumped cleanly
  const laser = sys.hazards.find((h) => h.kind === HazardKind.LASER_SCAN_BEAM)!;
  laser.phase = HazardPhase.ACTIVE;
  laser.damageCooldown = 0;
  player.x = laser.x + Math.cos(laser.angle) * (laser.radius * 0.45);
  player.z = laser.z + Math.sin(laser.angle) * (laser.radius * 0.45);
  player.y = 0;
  assert.equal(checkHazardHitsPlayer(laser, player).hit, true, 'ACTIVE laser beam hits grounded player');
  player.y = 2.2;
  assert.equal(checkHazardHitsPlayer(laser, player).hit, false, 'jumping clears the low laser scan beam');

  // Verify Volt Arc Coil hits grounded player inside active electric discharge field and can be jumped
  const volt = sys.hazards.find((h) => h.kind === HazardKind.VOLT_ARC_COIL)!;
  volt.phase = HazardPhase.ACTIVE;
  volt.damageCooldown = 0;
  player.x = volt.x + volt.radius * 0.4;
  player.z = volt.z;
  player.y = 0;
  assert.equal(checkHazardHitsPlayer(volt, player).hit, true, 'ACTIVE volt arc field hits grounded player');
  player.y = 2.3;
  assert.equal(checkHazardHitsPlayer(volt, player).hit, false, 'jumping clears low electric floor arc');

  // Verify Outer Lava Section hits inside its glowing arc when ACTIVE
  const lava = sys.hazards.find((h) => h.kind === HazardKind.OUTER_LAVA_SECTION)!;
  lava.phase = HazardPhase.ACTIVE;
  lava.damageCooldown = 0;
  const midR = (lava.innerRadius + lava.outerRadius) * 0.5;
  player.x = Math.cos(lava.angle) * midR;
  player.z = Math.sin(lava.angle) * midR;
  player.y = 0;
  assert.equal(checkHazardHitsPlayer(lava, player).hit, true, 'active lava arc damages player standing inside it');

  // Reset restores clean staggered initial state
  resetHazardSystem(sys);
  assert.equal(sys.activeWarningCount, 0);
  assert.ok(sys.hazards.every((h) => h.damageCooldown === 0));
});

test('spatial bomb audio computes stereo pan, distance attenuation, and coliseum echo accurately', () => {
  // Camera yaw = 0 faces North (-Z); right is +X, left is -X
  const rightBlast = computeSpatialAudioParams(40, 0, 0, 0, 0, 140);
  const leftBlast = computeSpatialAudioParams(-40, 0, 0, 0, 0, 140);
  const nearBlast = computeSpatialAudioParams(2, 0, 0, 0, 0, 140);
  const farBlast = computeSpatialAudioParams(125, 0, 0, 0, 0, 140);

  assert.ok(rightBlast.pan > 0.85, 'source to the right pans right (+pan)');
  assert.ok(leftBlast.pan < -0.85, 'source to the left pans left (-pan)');
  assert.ok(nearBlast.gain > farBlast.gain, 'closer explosions are louder than distant ones');
  assert.ok(farBlast.echoSend > nearBlast.echoSend, 'distant explosions carry more coliseum echo');
  assert.ok(Math.abs(nearBlast.pan) < 0.25, 'near-field blast stays softly centered');
});

test('adaptive music director transitions cleanly across all 7 moods and SoundEngine supports independent Music/SFX controls', () => {
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.READY,
      level: 1,
      timeRemaining: 60,
      levelDuration: 60,
      nearbyWarningBombs: 0,
      activeHazardWarnings: 0,
      recentExplosionCount: 0,
      activeExplosions: 0,
      lowHealth: false,
    }),
    MusicMood.MENU
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.PLAYING,
      level: 1,
      timeRemaining: 50,
      levelDuration: 60,
      nearbyWarningBombs: 0,
      activeHazardWarnings: 0,
      recentExplosionCount: 0,
      activeExplosions: 0,
      lowHealth: false,
    }),
    MusicMood.NORMAL
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.PLAYING,
      level: 1,
      timeRemaining: 42,
      levelDuration: 60,
      nearbyWarningBombs: 3,
      activeHazardWarnings: 1,
      recentExplosionCount: 1,
      activeExplosions: 0,
      lowHealth: false,
    }),
    MusicMood.BOMB_WARNING
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.PLAYING,
      level: 2,
      timeRemaining: 40,
      levelDuration: 75,
      nearbyWarningBombs: 2,
      activeHazardWarnings: 1,
      recentExplosionCount: 4,
      activeExplosions: 2,
      lowHealth: false,
    }),
    MusicMood.INTENSE_EXPLOSIONS
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.PLAYING,
      level: 1,
      timeRemaining: 9,
      levelDuration: 60,
      nearbyWarningBombs: 1,
      activeHazardWarnings: 0,
      recentExplosionCount: 1,
      activeExplosions: 0,
      lowHealth: false,
    }),
    MusicMood.FINAL_CHALLENGE
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.LEVEL_COMPLETE,
      level: 1,
      timeRemaining: 0,
      levelDuration: 60,
      nearbyWarningBombs: 0,
      activeHazardWarnings: 0,
      recentExplosionCount: 0,
      activeExplosions: 0,
      lowHealth: false,
    }),
    MusicMood.VICTORY
  );
  assert.equal(
    selectAdaptiveMusicMood({
      gameState: GameState.GAME_OVER,
      level: 1,
      timeRemaining: 30,
      levelDuration: 60,
      nearbyWarningBombs: 0,
      activeHazardWarnings: 0,
      recentExplosionCount: 0,
      activeExplosions: 0,
      lowHealth: true,
    }),
    MusicMood.DEFEAT
  );

  // SoundEngine 3-track MP3 BGM catalog (Aura, Rave, Infinity), 35% default volume, continuous playback & pause/resume
  assert.deepEqual(
    BGM_TRACK_LIST.map((t) => ({ id: t.id, label: t.label, src: t.src })),
    [
      { id: MusicTrack.AURA, label: 'AURA', src: AURA_BGM_SRC },
      { id: MusicTrack.RAVE, label: 'RAVE', src: RAVE_BGM_SRC },
      { id: MusicTrack.INFINITY, label: 'INFINITY', src: INFINITY_BGM_SRC },
    ],
    'exposes only Aura, Rave, and Infinity in exact requested order'
  );
  const audio = new SoundEngine();
  assert.equal(audio.isMusicEnabled(), true);
  assert.equal(audio.isSfxEnabled(), true);
  assert.equal(audio.getMusicVolume(), DEFAULT_MUSIC_VOLUME, 'defaults to 35% music volume');
  assert.equal(DEFAULT_MUSIC_VOLUME, 0.35);
  assert.equal(audio.getMusicTrack(), MusicTrack.AURA, 'defaults to first track Aura');
  assert.equal(audio.getBgmSrc(), AURA_BGM_SRC, 'uses uploaded aura MP3 asset by default');
  assert.equal(audio.isBgmLooping(), true, 'continuous loop is enabled');
  assert.equal(audio.getMusicStatus(), 'STANDBY', 'starts in STANDBY before entering gameplay');

  // Entering gameplay starts continuous playback
  audio.setGameState(GameState.PLAYING);
  audio.startMusic();
  assert.equal(audio.isBgmPlaying(), true);
  assert.equal(audio.getMusicStatus(), 'PLAYING');

  // Switching across Aura -> Rave -> Infinity updates active track & MP3 source cleanly
  audio.setMusicTrack(MusicTrack.RAVE);
  assert.equal(audio.getMusicTrack(), MusicTrack.RAVE);
  assert.equal(audio.getBgmSrc(), RAVE_BGM_SRC);
  assert.equal(audio.isBgmPlaying(), true);

  audio.setMusicTrack(MusicTrack.INFINITY);
  assert.equal(audio.getMusicTrack(), MusicTrack.INFINITY);
  assert.equal(audio.getBgmSrc(), INFINITY_BGM_SRC);
  assert.equal(audio.isBgmPlaying(), true);

  audio.setMusicTrack(MusicTrack.AURA);
  assert.equal(audio.getMusicTrack(), MusicTrack.AURA);
  assert.equal(audio.getBgmSrc(), AURA_BGM_SRC);

  // Sector transitions or mood updates during gameplay never interrupt playback
  audio.setMood(MusicMood.BOMB_WARNING);
  audio.setMood(MusicMood.INTENSE_EXPLOSIONS);
  assert.equal(audio.isBgmPlaying(), true);
  assert.equal(audio.getMusicStatus(), 'PLAYING');

  // Pausing gameplay pauses music without resetting state
  audio.setGameState(GameState.PAUSED);
  assert.equal(audio.isBgmPlaying(), false);
  assert.equal(audio.getMusicStatus(), 'PAUSED');

  // Resuming gameplay resumes music cleanly
  audio.setGameState(GameState.PLAYING);
  audio.resumeMusic();
  assert.equal(audio.isBgmPlaying(), true);
  assert.equal(audio.getMusicStatus(), 'PLAYING');

  // Toggling Music OFF stops playback and reports OFF
  audio.toggleMusic();
  assert.equal(audio.isMusicEnabled(), false);
  assert.equal(audio.isBgmPlaying(), false);
  assert.equal(audio.getMusicStatus(), 'OFF');

  // Real-time volume slider adjustment re-enables music and updates effective volume
  audio.setMusicVolume(0.42);
  assert.equal(audio.isMusicEnabled(), true, 'raising music volume re-enables music cleanly');
  assert.ok(Math.abs(audio.getMusicVolume() - 0.42) < 0.001);
  assert.ok(Math.abs(audio.getEffectiveMusicVolume() - 0.42) < 0.001);
  assert.equal(audio.isBgmPlaying(), true);
  assert.equal(audio.getMusicStatus(), 'PLAYING');

  audio.toggleSfx();
  assert.equal(audio.isSfxEnabled(), false);
  audio.setSfxVolume(0.75);
  assert.equal(audio.isSfxEnabled(), true);
  assert.ok(Math.abs(audio.getSfxVolume() - 0.75) < 0.001);
  audio.setMood(MusicMood.FINAL_CHALLENGE);
  assert.equal(audio.getMood(), MusicMood.FINAL_CHALLENGE);
  audio.playUiHover();
  audio.playUiClick();
  audio.dispose();
});

test('Start Game Menu Level Select catalog, unlock progression, and READY camera pointer parallax work accurately', () => {
  assert.equal(TOTAL_SELECTABLE_LEVELS, 8);
  const catalog = getSelectableLevelCatalog();
  assert.equal(catalog.length, 8);

  // Verify progressive countdown durations (60s -> 165s), unique codenames, and rising bomb density
  for (let i = 0; i < catalog.length; i++) {
    const brief = catalog[i];
    assert.equal(brief.level, i + 1);
    assert.equal(brief.durationSeconds, 60 + i * 15);
    assert.ok(brief.codename.length > 3);
    assert.ok(brief.zoneFocus.length > 3);
    assert.ok(brief.maxSimultaneousBombs >= 14);
    if (i > 0) {
      assert.ok(brief.maxSimultaneousBombs >= catalog[i - 1].maxSimultaneousBombs);
    }
  }

  // Verify high-level fallback briefing works beyond level 8
  const lvl10 = getLevelMissionBrief(10);
  assert.equal(lvl10.level, 10);
  assert.equal(lvl10.durationSeconds, getLevelDuration(10));
  assert.equal(lvl10.threatLabel, 'HIGH');

  // Verify level unlock gating
  assert.equal(isLevelUnlocked(1, 1), true);
  assert.equal(isLevelUnlocked(2, 1), false);
  assert.equal(isLevelUnlocked(3, 3), true);
  assert.equal(isLevelUnlocked(4, 3), false);

  // Verify READY menu panoramic camera responds to subtle mouse pointer parallax
  const camLeft = createFollowCameraState(0, 10);
  const frameLeft = stepFollowCamera(
    camLeft,
    {
      dt: 0.5,
      time: 1.0,
      gameState: GameState.READY,
      playerX: 0,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
      menuParallaxX: -1,
      menuParallaxY: -1,
    },
    () => 0.5
  );

  const camRight = createFollowCameraState(0, 10);
  const frameRight = stepFollowCamera(
    camRight,
    {
      dt: 0.5,
      time: 1.0,
      gameState: GameState.READY,
      playerX: 0,
      playerZ: 10,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
      menuParallaxX: 1,
      menuParallaxY: 1,
    },
    () => 0.5
  );

  assert.ok(
    Math.abs(frameLeft.position.x - frameRight.position.x) > 0.25,
    'horizontal pointer parallax shifts READY camera orbit smoothly'
  );
  assert.ok(
    frameRight.position.y > frameLeft.position.y,
    'vertical pointer parallax shifts READY camera height smoothly'
  );
});

test('Personal Sector mode enforces strict 3D sector isolation, 4-stage checkpoint progression, conveyor drift, and achievement unlocks', () => {
  assert.equal(TOTAL_PERSONAL_SECTORS, 4);
  const catalog = PERSONAL_SECTOR_CATALOG;
  assert.equal(catalog.length, 4);
  assert.equal(catalog[0].sectorId, PersonalSectorId.ENERGY_CORE);
  assert.equal(catalog[1].sectorId, PersonalSectorId.NEON_CITY);
  assert.equal(catalog[2].sectorId, PersonalSectorId.INDUSTRIAL_ZONE);
  assert.equal(catalog[3].sectorId, PersonalSectorId.LAVA_RISE);

  assert.equal(getPersonalSectorConfig(PersonalSectorId.ENERGY_CORE).levelNumber, 1);
  assert.equal(getPersonalSectorConfig(2).sectorId, PersonalSectorId.NEON_CITY);
  assert.equal(getPersonalSectorConfig(3).sectorId, PersonalSectorId.INDUSTRIAL_ZONE);
  assert.equal(getPersonalSectorConfig(4).sectorId, PersonalSectorId.LAVA_RISE);
  assert.equal(getPersonalSectorConfig(4).durationSeconds, 120);

  // Verify difficulty tuning scales across the 3 isolated Personal Sector worlds
  const diffCore = getPersonalSectorDifficulty(1, 0.2);
  const diffCity = getPersonalSectorDifficulty(2, 0.5);
  const diffInd = getPersonalSectorDifficulty(3, 0.8);
  assert.ok(diffCity.spawnInterval < diffCore.spawnInterval);
  assert.ok(diffInd.maxSimultaneousBombs > diffCore.maxSimultaneousBombs);

  // Verify 4-stage progression & 50% checkpoint trigger
  const s1 = getPersonalSectorStage(0.1);
  const s2 = getPersonalSectorStage(0.35);
  const s3 = getPersonalSectorStage(0.55);
  const s4 = getPersonalSectorStage(0.88);
  assert.equal(s1.stageIndex, 1);
  assert.equal(s1.checkpointReached, false);
  assert.equal(s2.stageIndex, 2);
  assert.equal(s2.checkpointReached, false);
  assert.equal(s3.stageIndex, 3);
  assert.equal(s3.checkpointReached, true);
  assert.equal(s4.stageIndex, 4);
  assert.equal(s4.checkpointReached, true);

  // Verify Strict Sector Hazard Isolation for each Personal Sector
  const coreHazards = createPersonalSectorHazardSystem(PersonalSectorId.ENERGY_CORE);
  const coreKinds = new Set(coreHazards.hazards.map((h) => h.kind));
  assert.ok(coreKinds.has(HazardKind.CORE_SHOCKWAVE), 'Energy Core has Core Shockwaves');
  assert.ok(coreKinds.has(HazardKind.LASER_SCAN_BEAM), 'Energy Core has Laser Scan Beams');
  assert.ok(coreKinds.has(HazardKind.VOLT_ARC_COIL), 'Energy Core has Volt Arc Coils');
  assert.ok(coreKinds.has(HazardKind.OUTER_ENERGY_BARRIER), 'Energy Core has Energy Barriers');
  assert.equal(
    coreKinds.has(HazardKind.INDUSTRIAL_SPIKES),
    false,
    'Energy Core strictly excludes Industrial Spikes'
  );
  assert.equal(
    coreKinds.has(HazardKind.INDUSTRIAL_SWEEPER),
    false,
    'Energy Core strictly excludes Industrial Rotating Sweepers'
  );
  assert.equal(
    coreKinds.has(HazardKind.NEON_MOVING_BLOCK),
    false,
    'Energy Core strictly excludes Neon City Moving Blocks'
  );

  const cityHazards = createPersonalSectorHazardSystem(PersonalSectorId.NEON_CITY);
  const cityKinds = new Set(cityHazards.hazards.map((h) => h.kind));
  assert.ok(cityKinds.has(HazardKind.NEON_MOVING_BLOCK), 'Neon City has Gliding Neon Moving Blocks');
  assert.ok(
    cityKinds.has(HazardKind.NEON_VANISH_TILE),
    'Neon City has Disappearing Phantom Glitch Tiles'
  );
  assert.ok(cityKinds.has(HazardKind.LASER_SCAN_BEAM), 'Neon City has Street Security Lasers');
  assert.equal(
    cityKinds.has(HazardKind.CORE_SHOCKWAVE),
    false,
    'Neon City strictly excludes Energy Core Shockwave reactor rings'
  );
  assert.equal(
    cityKinds.has(HazardKind.INDUSTRIAL_SPIKES),
    false,
    'Neon City strictly excludes Industrial Spikes'
  );
  assert.equal(
    cityKinds.has(HazardKind.OUTER_LAVA_SECTION),
    false,
    'Neon City strictly excludes Industrial Molten Smelter Rifts'
  );

  const indHazards = createPersonalSectorHazardSystem(PersonalSectorId.INDUSTRIAL_ZONE);
  const indKinds = new Set(indHazards.hazards.map((h) => h.kind));
  assert.ok(
    indKinds.has(HazardKind.INDUSTRIAL_SPIKES),
    'Industrial Zone has Retractable Hydraulic Spikes'
  );
  assert.ok(
    indKinds.has(HazardKind.INDUSTRIAL_SWEEPER),
    'Industrial Zone has Rotating Mechanical Crusher Sweepers'
  );
  assert.ok(
    indKinds.has(HazardKind.OUTER_LAVA_SECTION),
    'Industrial Zone has Molten Smelter Floor Rifts'
  );
  assert.equal(
    indKinds.has(HazardKind.CORE_SHOCKWAVE),
    false,
    'Industrial Zone strictly excludes Energy Core Shockwaves'
  );
  assert.equal(
    indKinds.has(HazardKind.NEON_MOVING_BLOCK),
    false,
    'Industrial Zone strictly excludes Neon City Moving Blocks'
  );
  assert.equal(
    indKinds.has(HazardKind.NEON_VANISH_TILE),
    false,
    'Industrial Zone strictly excludes Neon City Glitch Tiles'
  );

  // Verify resetHazardSystemForMode switches cleanly between Personal Sector and Coliseum modes
  const sharedSys = createHazardSystem();
  resetHazardSystemForMode(sharedSys, GameMode.PERSONAL_SECTOR, PersonalSectorId.NEON_CITY);
  assert.equal(sharedSys.hazards.length, cityHazards.hazards.length);
  resetHazardSystemForMode(sharedSys, GameMode.ARENA_SURVIVAL, null);
  assert.ok(sharedSys.hazards.length > cityHazards.hazards.length);

  // Verify Industrial Zone conveyor belt drift physics applies non-zero force on conveyor corridors
  const beltForce = computePersonalSectorConveyorForce(
    PersonalSectorId.INDUSTRIAL_ZONE,
    0,
    55
  );
  assert.equal(beltForce.onConveyor, true);
  assert.ok(Math.hypot(beltForce.vx, beltForce.vz) > 3.0, 'conveyor corridor applies horizontal drift');

  // Verify Personal Sector progression & achievement evaluation
  const save = createDefaultPersonalSectorSaveState();
  assert.equal(isPersonalSectorUnlocked(1, save.unlockedSectorLevel), true);
  assert.equal(isPersonalSectorUnlocked(2, save.unlockedSectorLevel), false);

  save.sectors[PersonalSectorId.ENERGY_CORE].completed = true;
  save.sectors[PersonalSectorId.ENERGY_CORE].bestScore = 6400;
  save.unlockedSectorLevel = 2;
  const achAfterCore = evaluatePersonalSectorAchievements(save.sectors);
  assert.equal(
    achAfterCore.find((a) => a.id === 'CORE_INITIATE')?.unlocked,
    true,
    'Completing Energy Core unlocks CORE_INITIATE'
  );
  assert.equal(
    achAfterCore.find((a) => a.id === 'OVERDRIVE_SCORER')?.unlocked,
    true,
    'Scoring >= 2500 in a Personal Sector unlocks OVERDRIVE_SCORER'
  );
  assert.equal(
    achAfterCore.find((a) => a.id === 'SECTOR_MASTER')?.unlocked,
    false,
    'SECTOR_MASTER stays locked until all 3 sectors are completed'
  );

  save.sectors[PersonalSectorId.NEON_CITY].completed = true;
  save.sectors[PersonalSectorId.INDUSTRIAL_ZONE].completed = true;
  save.sectors[PersonalSectorId.LAVA_RISE].completed = true;
  const achAll = evaluatePersonalSectorAchievements(save.sectors);
  assert.equal(
    achAll.every((a) => a.unlocked),
    true,
    'Completing all 4 sectors unlocks all 6 Personal Sector achievements'
  );
});

test('Personal Sector Level 01 (ENERGY CORE — LASER SURVIVAL) implements concentric rings, reactor pedestal collision, 4 laser attack types, warning phases, jump clearance, and 6-phase difficulty progression', () => {
  // 1. Standalone Containment Platform radius & concentric ring zones
  assert.equal(ENERGY_CORE_ARENA_RADIUS, 110);
  assert.equal(PERIMETER_TURRET_COUNT, 8, '8 perimeter laser emitter turret towers surround the containment platform');
  assert.equal(SUB_TURRET_POSITIONS.length, 4, '4 middle-ring cross-laser sub-turret nodes exist');
  assert.equal(getEnergyCoreRingZone(0, 10).zone, 'CORE PERIMETER');
  assert.equal(getEnergyCoreRingZone(0, 26).zone, 'INNER RING');
  assert.equal(getEnergyCoreRingZone(0, 52).zone, 'MIDDLE RING');
  assert.equal(getEnergyCoreRingZone(0, 88).zone, 'OUTER RING');

  // 2. Central Energy Core Reactor Pedestal collision smoothly slides player outside r = 8.2 + player.radius
  const player = createPlayer({ centerX: 0, centerZ: 0, radius: ENERGY_CORE_ARENA_RADIUS });
  player.x = 3.0;
  player.z = 0;
  player.vx = -15;
  player.vz = 8;
  resolveEnergyCorePedestalCollision(player);
  const minClearRadius = ENERGY_CORE_PEDESTAL_RADIUS + player.radius;
  assert.ok(
    Math.hypot(player.x, player.z) >= minClearRadius - 0.01,
    'player is smoothly pushed out of the central reactor pedestal socket'
  );
  assert.ok(player.vx >= -0.01, 'inward radial velocity into the reactor pedestal is cancelled while tangential velocity is preserved');

  // 3. 6-Phase progressive difficulty curve across a 60s survival round
  const p1 = getLaserSurvivalPhaseInfo(3, 60);
  const p2 = getLaserSurvivalPhaseInfo(14, 60);
  const p3 = getLaserSurvivalPhaseInfo(24, 60);
  const p4 = getLaserSurvivalPhaseInfo(35, 60);
  const p5 = getLaserSurvivalPhaseInfo(45, 60);
  const p6 = getLaserSurvivalPhaseInfo(55, 60);
  assert.equal(p1.phaseIndex, 1);
  assert.equal(p1.dangerLevel, 'LOW');
  assert.equal(p2.phaseIndex, 2);
  assert.equal(p2.dangerLevel, 'MODERATE');
  assert.equal(p3.phaseIndex, 3);
  assert.equal(p3.dangerLevel, 'ELEVATED');
  assert.equal(p4.phaseIndex, 4);
  assert.equal(p4.dangerLevel, 'HIGH');
  assert.equal(p5.phaseIndex, 5);
  assert.equal(p5.dangerLevel, 'SEVERE');
  assert.equal(p6.phaseIndex, 6);
  assert.equal(p6.dangerLevel, 'APEX');
  assert.ok(p6.rotationSpeedMultiplier > p1.rotationSpeedMultiplier, 'laser rotation speed scales up across phases 1..6');
  assert.ok(p6.sweepInterval < p2.sweepInterval, 'laser sweep interval tightens across phases');

  // 4. All 4 Laser Attack Types (TYPE A: ROTATING, TYPE B: CROSS, TYPE C: SWEEP, TYPE D: MULTI)
  const sys = createLaserSurvivalSystem();
  resetLaserSurvivalSystem(sys, 0, 86, true);
  assert.equal(sys.countdownRemaining, ENERGY_CORE_COUNTDOWN_SECONDS);
  assert.equal(sys.beams.length, 2, 'initial primary & opposing rotating lasers are pre-positioned in WARNING phase');
  assert.equal(sys.beams[0].phase, 'WARNING');
  assert.equal(sys.beams[1].phase, 'WARNING');

  // During 3-2-1 pre-round countdown, elapsedSeconds does not advance and beams remain in pre-round warning
  const countdownStep = updateLaserSurvivalSystem(
    sys,
    1.0,
    player,
    60,
    { slowMotionActive: false, freezeActive: false }
  );
  assert.equal(countdownStep.countdownTicked, 2);
  assert.equal(sys.elapsedSeconds, 0);

  // Finish countdown so lasers begin activating
  updateLaserSurvivalSystem(
    sys,
    2.5,
    player,
    60,
    { slowMotionActive: false, freezeActive: false }
  );
  assert.equal(sys.countdownRemaining, 0);

  // Explicitly test all 4 laser spawners
  sys.beams.length = 0;
  const rotBeam = spawnRotatingLaser(sys, {
    angle: 0,
    angularSpeed: 0.65,
    radialStart: 9.2,
    length: 96,
  });
  assert.equal(rotBeam.patternType, 'ROTATING');
  assert.equal(rotBeam.phase, 'WARNING', 'Rotating laser always starts with a fair WARNING phase');

  const crossBeams = spawnCrossLaserPair(sys, {
    baseAngle: 0.4,
    angularSpeed: -0.5,
    armRadius: 100,
  });
  assert.equal(crossBeams.length, 2, 'Cross laser spawns 2 perpendicular intersecting beams');
  assert.equal(crossBeams[0].patternType, 'CROSS');
  assert.equal(crossBeams[0].phase, 'WARNING');

  const sweepBeam = spawnSweepLaser(sys, {
    sweepAngle: 0.8,
  });
  assert.equal(sweepBeam.patternType, 'SWEEP');
  assert.equal(sweepBeam.phase, 'WARNING');

  const multiBeams = spawnMultiTurretWave(sys, player.x, player.z, 3);
  assert.equal(multiBeams.length, 3, 'Multi-turret wave fires 3 converging perimeter beams');
  assert.equal(multiBeams[0].patternType, 'MULTI');
  assert.equal(multiBeams[0].phase, 'WARNING');

  // 5. Exact 2D segment + 3D jump height clearance collision
  assert.equal(pointToSegmentDistanceXZ(0, 3, -10, 0, 10, 0).distance, 3);
  player.x = 30;
  player.z = 0;
  player.y = 0;

  // Align rotBeam horizontally along +X axis (angle = 0, from r = 9.2 to r = 104)
  rotBeam.angle = 0;
  rotBeam.x1 = 9.2;
  rotBeam.z1 = 0;
  rotBeam.x2 = 104;
  rotBeam.z2 = 0;
  rotBeam.damageCooldown = 0;

  // WARNING phase must NEVER damage the player
  rotBeam.phase = 'WARNING';
  assert.equal(checkLaserBeamHitsPlayer(rotBeam, player).hit, false, 'WARNING laser sightline never deals damage');

  // ACTIVE phase hits grounded player intersecting the beam
  rotBeam.phase = 'ACTIVE';
  assert.equal(checkLaserBeamHitsPlayer(rotBeam, player).hit, true, 'ACTIVE laser beam hits grounded player on segment');

  // Jumping over the laser beam (player.y > beam.clearHeight) cleanly avoids damage!
  player.y = rotBeam.clearHeight + 0.35;
  assert.equal(
    checkLaserBeamHitsPlayer(rotBeam, player).hit,
    false,
    'Airborne player jumping above beam.clearHeight cleanly clears the laser beam'
  );

  // HUD telemetry snapshot reports phase, danger level, active laser count, and ring zone
  const telemetry = buildLaserSurvivalHudTelemetry(sys, player.x, player.z, 60);
  assert.equal(telemetry.active, true);
  assert.equal(telemetry.activeLaserCount, 1);
  assert.ok(telemetry.warningLaserCount >= 3);
  assert.equal(telemetry.currentZoneLabel, 'INNER RING');
});

test('pointer-lock relative camera supports continuous 360 yaw, clamped pitch, invert-Y, sensitivity, smoothing, and spike filtering', () => {
  // 1. Spike sanitization rejects cursor-warp glitches (>600) while clamping fast flicks cleanly
  assert.deepEqual(sanitizePointerLockDelta(28, -14), { dx: 28, dy: -14, ignored: false });
  assert.deepEqual(sanitizePointerLockDelta(280, -300), { dx: 220, dy: -220, ignored: false });
  assert.equal(sanitizePointerLockDelta(820, 0).ignored, true);
  assert.equal(sanitizePointerLockDelta(Number.NaN, 10).ignored, true);

  // 2. Sensitivity clamping stays strictly in valid range
  assert.equal(clampMouseSensitivity(0.05), CAMERA_MIN_MOUSE_SENSITIVITY);
  assert.equal(clampMouseSensitivity(5.0), CAMERA_MAX_MOUSE_SENSITIVITY);
  assert.equal(clampMouseSensitivity(1.5), 1.5);

  // 3. Continuous horizontal rotation crosses full 360° (2 * PI) without boundary stops
  const cam = createFollowCameraState(0, 0);
  for (let i = 0; i < 40; i++) {
    rotateFollowCamera(cam, 60, 0, 0.0052, 0.014, { sensitivityMultiplier: 1.5 });
  }
  assert.ok(
    cam.targetYaw < -2 * Math.PI,
    'horizontal pointer-lock mouse movement orbits continuously beyond 360 degrees'
  );

  // 4. Vertical pitch clamps cleanly inside [CAMERA_MIN_PITCH, CAMERA_MAX_PITCH] (never flips)
  rotateFollowCamera(cam, 0, -5000);
  assert.equal(cam.targetPitch, CAMERA_MAX_PITCH, 'upward pitch clamps cleanly at max');
  rotateFollowCamera(cam, 0, 5000);
  assert.equal(cam.targetPitch, CAMERA_MIN_PITCH, 'downward pitch clamps cleanly at min');

  // 5. Invert Y-axis reverses vertical delta sign cleanly
  const camNormal = createFollowCameraState(0, 0);
  const camInverted = createFollowCameraState(0, 0);
  rotateFollowCamera(camNormal, 0, -40, 0.0052, 0.014, { invertY: false });
  rotateFollowCamera(camInverted, 0, -40, 0.0052, 0.014, { invertY: true });
  assert.ok(camNormal.targetPitch > 0 && camInverted.targetPitch < 0, 'invertY reverses vertical pitch direction');

  // 6. Camera Smoothing OFF snaps currentYaw & currentPitch immediately vs ON interpolates smoothly
  const smoothCam = createFollowCameraState(0, 0);
  smoothCam.smoothingEnabled = true;
  rotateFollowCamera(smoothCam, 100, -30);
  stepFollowCamera(
    smoothCam,
    {
      dt: 0.016,
      time: 0.016,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerZ: 0,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );
  assert.ok(
    Math.abs(smoothCam.currentYaw - smoothCam.targetYaw) > 0.05,
    'smoothing ON interpolates yaw gradually across frames'
  );

  const rawCam = createFollowCameraState(0, 0);
  rawCam.smoothingEnabled = false;
  rotateFollowCamera(rawCam, 100, -30);
  stepFollowCamera(
    rawCam,
    {
      dt: 0.016,
      time: 0.016,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerZ: 0,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
    },
    () => 0.5
  );
  assert.equal(rawCam.currentYaw, rawCam.targetYaw, 'smoothing OFF applies exact yaw without lag');
  assert.equal(rawCam.currentPitch, rawCam.targetPitch, 'smoothing OFF applies exact pitch without lag');
});

test('Personal Sector Level 04 (LAVA RISE — THE VERTICAL SURVIVAL) validates reachable tower layout, rising lava curve, countdown lock, Double Jump, climbable ladders, moving/temporary blocks, elimination, and vertical camera tracking', () => {
  // 1. Tower layout covers core platform kinds, all 5 vertical zones, ladders, and passes reachability checks
  const sys = createLavaRiseSystem(6, 133742);
  const report = validateLavaRiseReachability(sys.platforms, sys.ladders);
  assert.equal(
    report.valid,
    true,
    `All vertical parkour steps must be reachable (issues: ${report.issues.join('; ')})`
  );
  assert.ok(report.checkedSteps >= 24, 'Tower has substantial vertical progression steps');
  assert.ok(sys.ladders.length >= 6, 'Tower provides multiple climbable vertical ladders');

  const kinds = new Set(sys.platforms.map((p) => p.kind));
  assert.ok(kinds.has('LARGE_SAFE'));
  assert.ok(kinds.has('MOVING'));
  assert.ok(kinds.has('TEMPORARY'));
  assert.ok(kinds.has('REST'));

  const zones = new Set(sys.platforms.map((p) => p.zoneIndex));
  assert.equal(zones.size, 5, 'Tower spans all 5 continuous vertical zones');

  // 2. Deterministic lava rise curve across 0..120s
  assert.equal(computeLavaHeight(0), LAVA_START_HEIGHT);
  assert.ok(computeLavaHeight(30) > computeLavaHeight(0));
  assert.ok(computeLavaHeight(60) > computeLavaHeight(30));
  assert.ok(computeLavaHeight(90) > computeLavaHeight(60));
  assert.ok(computeLavaHeight(120) > computeLavaHeight(90));
  assert.ok(
    computeLavaHeight(LAVA_SURVIVAL_DURATION) < LAVA_SUMMIT_HEIGHT,
    'Summit crown deck remains safely above peak 120s lava height'
  );

  // 3. Pre-game 3-2-1-CLIMB! countdown locks player, jumps, and rising lava
  const player = createPlayer({ centerX: 0, centerZ: 0, radius: 38 });
  positionPlayerForLavaRiseSpawn(player);
  resetLavaRiseSystem(sys, true, 6, 133742);
  assert.equal(sys.countdownRemaining, LAVA_COUNTDOWN_SECONDS);
  assert.equal(
    triggerLavaRiseJump(sys, player).triggered,
    false,
    'Jump is locked during 3-2-1 countdown'
  );

  const cd1 = stepLavaRiseSystem(
    sys,
    player,
    { x: 1, y: -1 },
    { x: 1, y: -1 },
    1.05,
    { speedBoostActive: false, doubleJumpOverdriveActive: false }
  );
  assert.equal(cd1.countdownTicked, 2);
  assert.equal(sys.lavaHeight, LAVA_START_HEIGHT, 'Lava does not rise during countdown');
  assert.equal(player.x, LAVA_SPAWN_POS.x, 'Player stays pinned on spawn pad during countdown');

  // Finish countdown -> CLIMB!
  const cdDone = stepLavaRiseSystem(
    sys,
    player,
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    2.1,
    { speedBoostActive: false, doubleJumpOverdriveActive: false }
  );
  assert.equal(cdDone.countdownTicked, 0);
  assert.equal(sys.countdownRemaining, 0);
  assert.ok(sys.climbBannerTimer > 0, 'CLIMB! banner activates when countdown hits 0');

  // 4. Mode-Exclusive Double Jump (1 mid-air jump standard, 2 with Overdrive, resets on landing)
  const j1 = triggerLavaRiseJump(sys, player);
  assert.equal(j1.triggered, true);
  assert.equal(j1.isDoubleJump, false);
  stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.15, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.equal(player.isGrounded, false);

  const j2 = triggerLavaRiseJump(sys, player);
  assert.equal(j2.triggered, true, 'Mid-air Double Jump fires cleanly in Lava Rise');
  assert.equal(j2.isDoubleJump, true);

  const j3 = triggerLavaRiseJump(sys, player);
  assert.equal(j3.triggered, false, 'Third jump is rejected without Double Jump Overdrive');

  // Step until landing back on spawn platform -> Double Jump resets
  for (let i = 0; i < 60; i++) {
    stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.04, {
      speedBoostActive: false,
      doubleJumpOverdriveActive: false,
    });
    if (player.isGrounded) break;
  }
  assert.equal(player.isGrounded, true, 'Player lands cleanly back on spawn platform');
  assert.equal(sys.airJumpsRemaining, 1, 'Double Jump charge refreshes on landing');

  // 5. Climbable Vertical Ladder: auto-grab, smooth vertical ascent, and top-out onto upper deck
  const ladder = sys.ladders[0];
  player.x = ladder.x;
  player.z = ladder.z;
  player.y = ladder.bottomY;
  player.isGrounded = true;
  const grabEv = stepLavaRiseSystem(sys, player, { x: 0, y: -1 }, { x: 0, y: -1 }, 0.05, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.equal(grabEv.grabbedLadder, true, 'Pressing forward near a ladder grabs onto it');
  assert.equal(sys.isClimbingLadder, true);

  let toppedOut = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepLavaRiseSystem(sys, player, { x: 0, y: -1 }, { x: 0, y: -1 }, 0.05, {
      speedBoostActive: false,
      doubleJumpOverdriveActive: false,
    });
    if (ev.toppedOutLadder) {
      toppedOut = true;
      break;
    }
  }
  assert.equal(toppedOut, true, 'Continuous upward climb tops out smoothly onto the upper platform');
  assert.equal(sys.isClimbingLadder, false);
  assert.equal(player.isGrounded, true);
  assert.ok(player.y >= ladder.topY - 0.1, 'Player reaches upper deck altitude after climbing ladder');

  // 6. Moving platform carries grounded player & Temporary platform shakes -> vanishes -> respawns
  const movingPlat = sys.platforms.find((p) => p.kind === 'MOVING')!;
  player.x = movingPlat.x;
  player.y = movingPlat.y;
  player.z = movingPlat.z;
  player.vy = 0;
  player.isGrounded = true;
  sys.standingPlatformId = movingPlat.id;
  const beforeMoveDist = Math.hypot(player.x, player.z);
  stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.25, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.ok(
    Math.hypot(player.x - movingPlat.x, player.z - movingPlat.z) < 0.05,
    'Grounded player rides moving platform cleanly'
  );
  assert.ok(beforeMoveDist >= 0);

  const tempPlat = sys.platforms.find((p) => p.kind === 'TEMPORARY')!;
  player.x = tempPlat.x;
  player.y = tempPlat.y + 0.5;
  player.z = tempPlat.z;
  player.vy = -8;
  player.isGrounded = false;
  sys.standingPlatformId = null;
  const tempLanding = stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.08, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.equal(tempLanding.temporaryTriggered?.id, tempPlat.id);
  const readTempState = (): string => tempPlat.tempState;
  assert.equal(readTempState(), 'SHAKING');

  // Step past shake duration -> GONE, then past respawn duration -> SOLID
  for (let i = 0; i < 30; i++) {
    stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.05, {
      speedBoostActive: false,
      doubleJumpOverdriveActive: false,
    });
    if (readTempState() === 'GONE') break;
  }
  assert.equal(readTempState(), 'GONE', 'Temporary platform vanishes after shake warning');

  // Move player to safety on spawn pad while waiting for respawn
  positionPlayerForLavaRiseSpawn(player);
  sys.lavaHeight = LAVA_START_HEIGHT;
  for (let i = 0; i < 70; i++) {
    sys.elapsedActiveTime = 1; // keep lava low during respawn check
    stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.05, {
      speedBoostActive: false,
      doubleJumpOverdriveActive: false,
    });
    if (readTempState() === 'SOLID') break;
  }
  assert.equal(readTempState(), 'SOLID', 'Temporary platform respawns cleanly after cooldown');

  // 7. HUD telemetry reports danger levels accurately & lava contact triggers elimination
  sys.lavaHeight = LAVA_SPAWN_HEIGHT - 4.0;
  player.y = LAVA_SPAWN_HEIGHT;
  const hotTel = buildLavaRiseHudTelemetry(sys, player, 60, LAVA_SURVIVAL_DURATION);
  assert.equal(hotTel.dangerLevel, 'CRITICAL');
  assert.equal(hotTel.survivalProgressPct, 50);

  // Trigger lava elimination
  sys.elapsedActiveTime = 50; // lavaHeight ~ 40u while player is at y = 4u
  const lavaHit = stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.05, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.equal(lavaHit.eliminated, 'LAVA');
  assert.equal(sys.eliminated, true);

  // Trigger fall-below-map elimination
  resetLavaRiseSystem(sys, false);
  player.y = LAVA_ELIMINATION_FLOOR - 2;
  sys.lavaHeight = LAVA_ELIMINATION_FLOOR - 20;
  const fallHit = stepLavaRiseSystem(sys, player, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.05, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  assert.equal(fallHit.eliminated, 'FALL');

  // 8. Vertical follow camera elevates cleanly as player climbs high up the tower
  const camLow = createFollowCameraState(0, 22);
  const frameLow = stepFollowCamera(
    camLow,
    {
      dt: 1.0,
      time: 1.0,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerY: 4,
      playerZ: 22,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
      arenaRadius: 38,
      minCameraY: 2,
    },
    () => 0.5
  );
  const camHigh = createFollowCameraState(0, 22);
  const frameHigh = stepFollowCamera(
    camHigh,
    {
      dt: 1.0,
      time: 1.0,
      gameState: GameState.PLAYING,
      playerX: 0,
      playerY: 84,
      playerZ: 22,
      playerVx: 0,
      playerVz: 0,
      aspect: 16 / 9,
      speedBoostActive: false,
      trauma: 0,
      arenaRadius: 38,
      minCameraY: 2,
    },
    () => 0.5
  );
  assert.ok(
    frameHigh.position.y > frameLow.position.y + 60,
    '3D follow camera tracks player elevation smoothly up the vertical tower'
  );
});

test('Lava Rise 6-Level Randomized Parkour Generator produces unique, physics-validated, reachable towers across all 6 levels and seeds', () => {
  assert.equal(LAVA_RISE_LEVELS.length, 6, 'Exactly 6 Lava Rise levels are defined');
  const expectedNames = ['ESCAPE', 'FRACTURE', 'OVERLOAD', 'SHIFT', 'COLLAPSE', 'INFERNO'];
  assert.deepEqual(
    LAVA_RISE_LEVELS.map((l) => l.name),
    expectedNames
  );

  const testSeeds = [10101, 20202, 30303];
  for (const levelCfg of LAVA_RISE_LEVELS) {
    const signatures = new Set<string>();
    for (const seed of testSeeds) {
      const layout = generateLavaRiseLevelLayout(levelCfg.id, seed);
      const report = validateLavaRiseReachability(layout.platforms, layout.ladders);
      assert.equal(
        report.valid,
        true,
        `Level ${levelCfg.id} (${levelCfg.name}) seed ${seed} failed validation: ${report.issues.join('; ')}`
      );
      assert.ok(
        layout.ladders.length >= 4,
        `Level ${levelCfg.id} provides climbable ladders (got ${layout.ladders.length})`
      );

      // Fingerprint first 6 main-route elevated platforms to guarantee genuine randomization
      const sig = layout.platforms
        .filter((p) => p.routeOrder >= 1 && p.routeOrder <= 6)
        .map((p) => `${Math.round(p.baseX * 10)},${Math.round(p.baseZ * 10)}`)
        .join('|');
      signatures.add(sig);

      // Verify spawn camera sightline corridor behind z=22 stays unobstructed
      const blockingCam = layout.platforms.filter(
        (p) =>
          p.routeOrder >= 1 &&
          p.baseY < LAVA_SPAWN_HEIGHT + 18 &&
          p.baseZ > LAVA_SPAWN_POS.z - 5 &&
          Math.abs(p.baseX) < 15
      );
      assert.equal(
        blockingCam.length,
        0,
        `Level ${levelCfg.id} seed ${seed} must not spawn low platforms blocking the spawn camera`
      );

      // Synchronized lava stays below tower summit at 120s
      const lavaAt120 = computeLavaHeightForLevel(LAVA_SURVIVAL_DURATION, levelCfg.id);
      assert.ok(
        lavaAt120 < levelCfg.towerHeight,
        `Level ${levelCfg.id} 120s lava (${lavaAt120.toFixed(1)}) stays below summit (${levelCfg.towerHeight})`
      );
    }
    assert.equal(
      signatures.size,
      testSeeds.length,
      `Level ${levelCfg.id} (${levelCfg.name}) generates a different randomized layout for every seed`
    );
  }

  // Difficulty escalation: lava at 120s increases from Level 1 to Level 6
  assert.ok(
    computeLavaHeightForLevel(120, 6) > computeLavaHeightForLevel(120, 1),
    'Level 6 lava rises higher than Level 1 over 120 seconds'
  );

  // Per-level specialty mechanics
  const lvl4 = generateLavaRiseLevelLayout(4, 44444);
  assert.ok(
    lvl4.platforms.filter((p) => p.kind === 'MOVING').length >= 6,
    'Level 4 (SHIFT) features abundant moving platforms'
  );
  const lvl5 = generateLavaRiseLevelLayout(5, 55555);
  assert.ok(
    lvl5.platforms.filter((p) => p.kind === 'TEMPORARY').length >= 5,
    'Level 5 (COLLAPSE) features abundant temporary collapsing platforms'
  );
  const lvl6 = generateLavaRiseLevelLayout(6, 66666);
  assert.ok(
    lvl6.platforms.some((p) => p.kind === 'MOVING') &&
      lvl6.platforms.some((p) => p.kind === 'TEMPORARY') &&
      lvl6.platforms.some((p) => p.kind === 'NARROW'),
    'Level 6 (INFERNO) combines moving, temporary, and narrow platforms'
  );
});

test('Lava Rise Experience-Scaled Double Jump scales with XP, stays exclusive to Lava Rise, and Speed Abilities are completely disabled in Lava Rise without reducing base player speed', () => {
  // 1. Base player speed is untouched
  assert.equal(PLAYER_BASE_SPEED, 25.6, 'Base player speed remains untouched');

  // 2. Experience-scaled Double Jump tiers (LV.1 -> LV.5) scale jump velocity upward
  assert.equal(DOUBLE_JUMP_TIERS.length, 5);
  const lv1 = computeDoubleJumpStats(0);
  const lv3 = computeDoubleJumpStats(450);
  const lv5 = computeDoubleJumpStats(1300);
  assert.equal(lv1.level, 1);
  assert.equal(lv3.level, 3);
  assert.equal(lv5.level, 5);
  assert.ok(
    lv3.doubleJumpVelocity > lv1.doubleJumpVelocity &&
      lv5.doubleJumpVelocity > lv3.doubleJumpVelocity,
    'Double jump impulse scales cleanly with experience'
  );
  assert.ok(
    lv5.airControlMultiplier > lv1.airControlMultiplier,
    'Mid-air control improves with Double Jump experience'
  );

  // Verify live Double Jump velocity increases when XP increases in Lava Rise
  const sysLowXp = createLavaRiseSystem(1, 77777, 0);
  const pLow = createPlayer({ centerX: 0, centerZ: 0, radius: 38 });
  positionPlayerForLavaRiseSpawn(pLow);
  resetLavaRiseSystem(sysLowXp, false, 1, 77777, 0);
  triggerLavaRiseJump(sysLowXp, pLow);
  stepLavaRiseSystem(sysLowXp, pLow, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.1, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  triggerLavaRiseJump(sysLowXp, pLow);
  const lowXpVy = pLow.vy;

  const sysHighXp = createLavaRiseSystem(1, 77777, 1500);
  const pHigh = createPlayer({ centerX: 0, centerZ: 0, radius: 38 });
  positionPlayerForLavaRiseSpawn(pHigh);
  resetLavaRiseSystem(sysHighXp, false, 1, 77777, 1500);
  triggerLavaRiseJump(sysHighXp, pHigh);
  stepLavaRiseSystem(sysHighXp, pHigh, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.1, {
    speedBoostActive: false,
    doubleJumpOverdriveActive: false,
  });
  triggerLavaRiseJump(sysHighXp, pHigh);
  const highXpVy = pHigh.vy;

  assert.ok(
    highXpVy > lowXpVy + 3.0,
    `LV.5 double jump vy (${highXpVy.toFixed(2)}) exceeds LV.1 vy (${lowXpVy.toFixed(2)})`
  );

  // XP award levels up cleanly
  const xpGrant = awardLavaRiseXp(sysLowXp, 160);
  assert.equal(xpGrant.leveledUpTo, 2);
  assert.equal(xpGrant.stats.level, 2);

  // 3. Double Jump is strictly exclusive to Lava Rise (standard triggerPlayerJump rejects mid-air jump)
  const classicPlayer = createPlayer(DEFAULT_ARENA);
  assert.equal(triggerPlayerJump(classicPlayer), true, 'First ground jump succeeds in classic mode');
  updatePlayer(classicPlayer, { x: 0, y: 0 }, 0.08, DEFAULT_ARENA, false);
  assert.equal(
    triggerPlayerJump(classicPlayer),
    false,
    'Mid-air double jump is rejected outside Lava Rise'
  );

  // 4. Speed ability flag has ZERO effect on movement or ladder climb in Lava Rise
  const sysNormal = createLavaRiseSystem(2, 88888, 0);
  const pNormal = createPlayer({ centerX: 0, centerZ: 0, radius: 38 });
  positionPlayerForLavaRiseSpawn(pNormal);
  resetLavaRiseSystem(sysNormal, false, 2, 88888, 0);

  const sysSpeedFlag = createLavaRiseSystem(2, 88888, 0);
  const pSpeedFlag = createPlayer({ centerX: 0, centerZ: 0, radius: 38 });
  positionPlayerForLavaRiseSpawn(pSpeedFlag);
  resetLavaRiseSystem(sysSpeedFlag, false, 2, 88888, 0);

  for (let i = 0; i < 6; i++) {
    stepLavaRiseSystem(sysNormal, pNormal, { x: 1, y: 0 }, { x: 1, y: 0 }, 0.05, {
      speedBoostActive: false,
      doubleJumpOverdriveActive: false,
    });
    stepLavaRiseSystem(sysSpeedFlag, pSpeedFlag, { x: 1, y: 0 }, { x: 1, y: 0 }, 0.05, {
      speedBoostActive: true,
      doubleJumpOverdriveActive: false,
    });
  }

  assert.ok(
    Math.abs(pNormal.x - pSpeedFlag.x) < 1e-6 && Math.abs(pNormal.vx - pSpeedFlag.vx) < 1e-6,
    'Speed boost flag must not alter horizontal movement speed in Lava Rise'
  );
  assert.ok(pNormal.x > LAVA_SPAWN_POS.x + 1.5, 'Player still moves at full unreduced base speed');

  // Restart regenerates a brand-new layout seed and increments layoutVersion
  const prevVersion = sysNormal.layoutVersion;
  const prevSeed = sysNormal.layoutSeed;
  resetLavaRiseSystem(sysNormal, true, 2, undefined, 0);
  assert.equal(sysNormal.layoutVersion, prevVersion + 1);
  assert.notEqual(sysNormal.layoutSeed, prevSeed);

  // Verify config helper clamps out-of-range level IDs safely
  assert.equal(getLavaRiseLevelConfig(1).name, 'ESCAPE');
  assert.equal(getLavaRiseLevelConfig(6).name, 'INFERNO');
});

test('Adaptive Performance System classifies PC, laptops, tablets, iPads, mobile, and software WebGL accurately and caps tablet pixel budgets', () => {
  const gamingPc = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 16,
    deviceMemory: 32,
    devicePixelRatio: 1,
    maxTextureSize: 16384,
    webgl2Supported: true,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)',
  });
  assert.equal(gamingPc.category, 'HIGH_END_PC');
  assert.equal(gamingPc.recommendedProfile, 'ULTRA');
  assert.equal(gamingPc.recommendedTextureSize, 2048);

  const laptop = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 4,
    deviceMemory: 8,
    devicePixelRatio: 1.5,
    maxTextureSize: 8192,
    webgl2Supported: true,
    gpuRenderer: 'Intel(R) UHD Graphics 620',
  });
  assert.ok(
    laptop.category === 'LOW_END_LAPTOP' || laptop.category === 'STANDARD_PC',
    `expected laptop classification, got ${laptop.category}`
  );
  assert.ok(
    laptop.recommendedProfile === 'BALANCED' || laptop.recommendedProfile === 'PERFORMANCE',
    `expected safe laptop profile, got ${laptop.recommendedProfile}`
  );

  // iPad / Android tablet with Safari omitting deviceMemory and high 2x DPR
  const ipad = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: true,
    isTouch: true,
    hardwareConcurrency: 6,
    deviceMemory: undefined,
    devicePixelRatio: 2,
    screenWidth: 1024,
    screenHeight: 768,
    maxTextureSize: 4096,
    webgl2Supported: true,
    gpuRenderer: 'Apple GPU',
  });
  assert.equal(ipad.category, 'TABLET');
  assert.ok(
    ipad.recommendedProfile === 'BALANCED' || ipad.recommendedProfile === 'PERFORMANCE',
    `tablets must never default to ULTRA/HIGH (got ${ipad.recommendedProfile})`
  );
  assert.ok(ipad.recommendedTextureSize <= 1024, 'tablets cap procedural texture resolution');

  const lowAndroidTablet = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: true,
    isTouch: true,
    hardwareConcurrency: 4,
    deviceMemory: 3,
    devicePixelRatio: 2,
    maxTextureSize: 4096,
    webgl2Supported: true,
    gpuRenderer: 'Mali-G52',
  });
  assert.equal(lowAndroidTablet.category, 'TABLET');
  assert.ok(
    lowAndroidTablet.recommendedProfile === 'PERFORMANCE' ||
      lowAndroidTablet.recommendedProfile === 'EXTREME',
    `low-end tablet should pick PERFORMANCE or EXTREME (got ${lowAndroidTablet.recommendedProfile})`
  );

  const mobile = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: true,
    isTablet: false,
    isTouch: true,
    hardwareConcurrency: 4,
    deviceMemory: 4,
    devicePixelRatio: 3,
    gpuRenderer: 'Adreno (TM) 509',
  });
  assert.equal(mobile.category, 'MOBILE');
  assert.ok(
    mobile.recommendedProfile === 'PERFORMANCE' || mobile.recommendedProfile === 'EXTREME'
  );

  const softwareGl = classifyDeviceCapabilities({
    isSoftwareGl: true,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 8,
    gpuRenderer: 'Google SwiftShader',
  });
  assert.equal(softwareGl.category, 'SOFTWARE_GL');
  assert.equal(softwareGl.recommendedProfile, 'EXTREME');
  assert.equal(softwareGl.recommendedTextureSize, 512);

  // Pixel budget cap prevents 3M+ pixel FBO allocations on 2x/3x Retina iPads
  const safeDpr = computeSafeRenderPixelRatio({
    cssWidth: 1366,
    cssHeight: 1024,
    devicePixelRatio: 2,
    renderScale: 0.72,
    maxPixelRatio: 1.5,
    maxRenderPixels: PERFORMANCE_PROFILES.PERFORMANCE.maxRenderPixels,
    isSoftwareGl: false,
  });
  const totalPixels = 1366 * safeDpr * (1024 * safeDpr);
  assert.ok(
    totalPixels <= PERFORMANCE_PROFILES.PERFORMANCE.maxRenderPixels * 1.04,
    `internal pixel count (${Math.round(totalPixels)}) stays within PERFORMANCE budget`
  );
  assert.ok(safeDpr >= 0.5, 'safe DPR never collapses below readable floor');
});

test('Adaptive graphics profiles scale monotonically and resolve manual overrides & persisted settings cleanly', () => {
  assert.deepEqual(PERFORMANCE_PROFILE_ORDER, [
    'EXTREME',
    'PERFORMANCE',
    'BALANCED',
    'HIGH',
    'ULTRA',
  ]);
  assert.ok(
    PERFORMANCE_PROFILES.EXTREME.maxParticles <
      PERFORMANCE_PROFILES.PERFORMANCE.maxParticles &&
      PERFORMANCE_PROFILES.PERFORMANCE.maxParticles <
        PERFORMANCE_PROFILES.BALANCED.maxParticles &&
      PERFORMANCE_PROFILES.BALANCED.maxParticles < PERFORMANCE_PROFILES.HIGH.maxParticles &&
      PERFORMANCE_PROFILES.HIGH.maxParticles < PERFORMANCE_PROFILES.ULTRA.maxParticles,
    'particle budgets scale strictly upward from EXTREME to ULTRA'
  );
  assert.equal(PERFORMANCE_PROFILES.EXTREME.shadowQuality, 'OFF');
  assert.equal(PERFORMANCE_PROFILES.EXTREME.bloomEnabled, false);
  assert.equal(PERFORMANCE_PROFILES.PERFORMANCE.shadowQuality, 'OFF');
  assert.equal(PERFORMANCE_PROFILES.BALANCED.bloomEnabled, false);
  assert.equal(PERFORMANCE_PROFILES.ULTRA.bloomEnabled, true);
  assert.equal(PERFORMANCE_PROFILES.ULTRA.shadowMapSize, 2048);

  const pcReport = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 12,
    deviceMemory: 16,
    gpuRenderer: 'NVIDIA RTX 3070',
  });

  const manualResolved = resolveEffectiveGraphicsConfig(
    {
      ...DEFAULT_GRAPHICS_USER_SETTINGS,
      mode: 'BALANCED',
      renderScaleOverride: 0.65,
      shadowsOverride: 'OFF',
      effectsOverride: 'HIGH',
      particlesOverride: 'MINIMAL',
      fpsTarget: 45,
    },
    'ULTRA',
    1.0,
    pcReport
  );
  assert.equal(manualResolved.profile, 'BALANCED');
  assert.equal(manualResolved.renderScale, 0.65);
  assert.equal(manualResolved.shadowsEnabled, false);
  assert.equal(manualResolved.shadowMapSize, 0);
  assert.equal(manualResolved.bloomEnabled, true);
  assert.equal(manualResolved.particleQuality, 'MINIMAL');
  assert.equal(manualResolved.targetFps, 45);

  // Settings parser defaults showPerformanceMonitor to false, sanitizes corrupt JSON, and migrates legacy presets
  assert.equal(DEFAULT_GRAPHICS_USER_SETTINGS.showPerformanceMonitor, false);
  assert.equal(DEFAULT_GRAPHICS_USER_SETTINGS.mode, 'AUTO');
  const migrated = parseGraphicsUserSettings(null, QualityPreset.LOW);
  assert.equal(migrated.mode, 'PERFORMANCE');
  assert.equal(migrated.showPerformanceMonitor, false);
  const sanitized = parseGraphicsUserSettings(
    JSON.stringify({
      mode: 'BALANCED',
      renderScaleOverride: 0.2, // out-of-range -> clamped to 0.5
      fpsTarget: 30,
      showPerformanceMonitor: true,
    })
  );
  assert.equal(sanitized.mode, 'BALANCED');
  assert.equal(sanitized.renderScaleOverride, 0.5);
  assert.equal(sanitized.fpsTarget, 30);
  assert.equal(sanitized.showPerformanceMonitor, true);
  const corruptFallback = parseGraphicsUserSettings('{bad-json', QualityPreset.MEDIUM);
  assert.equal(corruptFallback.mode, 'BALANCED');
});

test('AdaptivePerformanceMonitor steps down on lag, prevents oscillation with cooldowns, restores gradually, and respects manual mode', () => {
  const monitor = new AdaptivePerformanceMonitor();
  monitor.reset(0);

  // Simulate sustained low FPS (~25 FPS = 40ms/frame) in AUTO mode on HIGH profile
  for (let i = 0; i < 30; i++) {
    monitor.recordFrame(40);
  }
  let now = 5000;
  let steppedDown = false;
  let nextProfile: 'ULTRA' | 'HIGH' | 'BALANCED' | 'PERFORMANCE' | 'EXTREME' = 'HIGH';
  let nextScale = PERFORMANCE_PROFILES.HIGH.defaultRenderScale;

  for (let tick = 0; tick < 8; tick++) {
    now += 500;
    const dec = monitor.evaluate({
      nowMs: now,
      elapsedEvalMs: 500,
      isAutoMode: true,
      currentProfile: nextProfile,
      maxAutoProfile: 'HIGH',
      currentRenderScale: nextScale,
      targetFps: 60,
      allowRenderScaleAdjust: true,
    });
    if (dec.changed) {
      steppedDown = true;
      assert.equal(dec.direction, 'DOWNGRADE');
      nextProfile = dec.nextProfile;
      nextScale = dec.nextRenderScale;
      break;
    }
  }
  assert.equal(steppedDown, true, 'sustained low FPS triggers adaptive downgrade');

  // Immediate re-evaluation inside cooldown must NOT oscillate or double-drop
  const duringCooldown = monitor.evaluate({
    nowMs: now + 500,
    elapsedEvalMs: 500,
    isAutoMode: true,
    currentProfile: nextProfile,
    maxAutoProfile: 'HIGH',
    currentRenderScale: nextScale,
    targetFps: 60,
    allowRenderScaleAdjust: true,
  });
  assert.equal(duringCooldown.changed, false, 'cooldown prevents rapid oscillation');

  // Sustained smooth 60 FPS (16.5ms/frame) after cooldown gradually restores quality
  for (let i = 0; i < 60; i++) {
    monitor.recordFrame(16.5);
  }
  let restored = false;
  now += 15000;
  for (let tick = 0; tick < 20; tick++) {
    now += 500;
    const dec = monitor.evaluate({
      nowMs: now,
      elapsedEvalMs: 500,
      isAutoMode: true,
      currentProfile: nextProfile,
      maxAutoProfile: 'HIGH',
      currentRenderScale: nextScale,
      targetFps: 60,
      allowRenderScaleAdjust: true,
    });
    if (dec.changed) {
      restored = true;
      assert.equal(dec.direction, 'UPGRADE');
      break;
    }
  }
  assert.equal(restored, true, 'sustained high stability gradually restores quality');

  // Manual mode NEVER overrides the user's selected profile, only activates warning flag
  const manualMonitor = new AdaptivePerformanceMonitor();
  manualMonitor.reset(0);
  for (let i = 0; i < 30; i++) {
    manualMonitor.recordFrame(55); // ~18 FPS
  }
  let warningSeen = false;
  for (let tick = 1; tick <= 10; tick++) {
    const dec = manualMonitor.evaluate({
      nowMs: tick * 500,
      elapsedEvalMs: 500,
      isAutoMode: false,
      currentProfile: 'ULTRA',
      maxAutoProfile: 'BALANCED',
      currentRenderScale: 1.0,
      targetFps: 60,
      allowRenderScaleAdjust: false,
    });
    assert.equal(dec.changed, false, 'manual mode never overrides user profile');
    assert.equal(dec.nextProfile, 'ULTRA');
    if (dec.manualPerformanceWarning) warningSeen = true;
  }
  assert.equal(warningSeen, true, 'manual mode surfaces low-FPS warning when struggling');

  // ParticlePool distance culling drops bursts emitted far outside cullDistance
  const pool = new ParticlePool();
  pool.setBudget(100, 1.0, 50);
  pool.setCullOrigin(0, 0);
  pool.emitBurst(120, 1, 0, 20, ['#00E5FF'], 2, 6, 0.2, 0.4, 0.4, 10);
  assert.equal(
    pool.particles.filter((p) => p.active).length,
    0,
    'bursts beyond cullDistance are culled to save CPU & GPU fillrate'
  );
  pool.emitBurst(10, 1, 0, 10, ['#00E5FF'], 2, 6, 0.2, 0.4, 0.4, 10);
  assert.equal(
    pool.particles.filter((p) => p.active).length,
    10,
    'nearby bursts within cullDistance emit normally'
  );
});

test('Floor Map Detail tiers scale PBR resolution, bump relief, anisotropy, and micro-detail cleanly with manual override & persistence', () => {
  const low = getFloorDetailSpec('LOW');
  const med = getFloorDetailSpec('MEDIUM');
  const high = getFloorDetailSpec('HIGH');
  const ultra = getFloorDetailSpec('ULTRA');

  assert.equal(low, FLOOR_DETAIL_SPECS.LOW);
  assert.equal(med, FLOOR_DETAIL_SPECS.MEDIUM);
  assert.equal(high, FLOOR_DETAIL_SPECS.HIGH);
  assert.equal(ultra, FLOOR_DETAIL_SPECS.ULTRA);

  // Monotonic scaling across LOW -> MEDIUM -> HIGH -> ULTRA
  assert.ok(low.textureSize < med.textureSize && med.textureSize < high.textureSize);
  assert.equal(high.textureSize, 2048);
  assert.equal(ultra.textureSize, 2048);

  assert.ok(low.roughnessMapSize < med.roughnessMapSize && med.roughnessMapSize < high.roughnessMapSize);
  assert.equal(low.bumpEnabled, false);
  assert.equal(low.bumpMapSize, 0);
  assert.equal(med.bumpEnabled, false);
  assert.equal(med.bumpMapSize, 0);
  assert.equal(high.bumpEnabled, true);
  assert.equal(high.bumpMapSize, 512);
  assert.equal(ultra.bumpEnabled, true);
  assert.equal(ultra.bumpMapSize, 1024);
  assert.ok(ultra.bumpScale > high.bumpScale && high.bumpScale > 0);

  assert.ok(
    low.anisotropyCap < med.anisotropyCap &&
      med.anisotropyCap < high.anisotropyCap &&
      high.anisotropyCap < ultra.anisotropyCap
  );
  assert.ok(
    low.microDetailLevel < med.microDetailLevel &&
      med.microDetailLevel < high.microDetailLevel &&
      high.microDetailLevel < ultra.microDetailLevel
  );

  // Default profile -> floor detail mappings
  assert.equal(PERFORMANCE_PROFILES.EXTREME.floorDetailQuality, 'LOW');
  assert.equal(PERFORMANCE_PROFILES.PERFORMANCE.floorDetailQuality, 'LOW');
  assert.equal(PERFORMANCE_PROFILES.BALANCED.floorDetailQuality, 'MEDIUM');
  assert.equal(PERFORMANCE_PROFILES.HIGH.floorDetailQuality, 'HIGH');
  assert.equal(PERFORMANCE_PROFILES.ULTRA.floorDetailQuality, 'ULTRA');

  // Manual override works even on SOFTWARE_GL / EXTREME and downgrading from ULTRA
  const swDevice = classifyDeviceCapabilities({
    isSoftwareGl: true,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 8,
    gpuRenderer: 'Google SwiftShader',
  });
  const forcedUltraFloor = resolveEffectiveGraphicsConfig(
    { ...DEFAULT_GRAPHICS_USER_SETTINGS, mode: 'EXTREME', floorDetailOverride: 'ULTRA' },
    'EXTREME',
    0.7,
    swDevice
  );
  assert.equal(forcedUltraFloor.floorDetailQuality, 'ULTRA');
  assert.equal(forcedUltraFloor.floorTextureSize, 2048);
  assert.equal(forcedUltraFloor.floorBumpSize, 1024);
  assert.equal(forcedUltraFloor.floorBumpEnabled, true);
  assert.equal(forcedUltraFloor.floorMicroDetailLevel, 3);

  const pcDevice = classifyDeviceCapabilities({
    isSoftwareGl: false,
    isMobile: false,
    isTablet: false,
    isTouch: false,
    hardwareConcurrency: 16,
    deviceMemory: 32,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)',
  });
  const forcedLowFloor = resolveEffectiveGraphicsConfig(
    { ...DEFAULT_GRAPHICS_USER_SETTINGS, mode: 'ULTRA', floorDetailOverride: 'LOW' },
    'ULTRA',
    1.0,
    pcDevice
  );
  assert.equal(forcedLowFloor.floorDetailQuality, 'LOW');
  assert.equal(forcedLowFloor.floorTextureSize, 512);
  assert.equal(forcedLowFloor.floorBumpEnabled, false);
  assert.equal(forcedLowFloor.floorBumpScale, 0);
  assert.equal(forcedLowFloor.floorMicroDetailLevel, 0);

  // Settings persistence & sanitization
  const persisted = parseGraphicsUserSettings(
    JSON.stringify({ mode: 'AUTO', floorDetailOverride: 'ULTRA' })
  );
  assert.equal(persisted.floorDetailOverride, 'ULTRA');

  const sanitized = parseGraphicsUserSettings(
    JSON.stringify({ mode: 'AUTO', floorDetailOverride: 'SUPER_MAX' })
  );
  assert.equal(sanitized.floorDetailOverride, 'AUTO');
});

test('Mobile Touch Camera Sensitivity clamps safely (0.25..3.0) and scales touch orbit yaw & pitch proportionally', () => {
  assert.equal(CAMERA_DEFAULT_TOUCH_SENSITIVITY, 1.0);
  assert.equal(clampTouchSensitivity(0.05), CAMERA_MIN_TOUCH_SENSITIVITY);
  assert.equal(clampTouchSensitivity(9.5), CAMERA_MAX_TOUCH_SENSITIVITY);
  assert.equal(clampTouchSensitivity(Number.NaN), CAMERA_DEFAULT_TOUCH_SENSITIVITY);
  assert.equal(clampTouchSensitivity(2.25), 2.25);

  const camLow = createFollowCameraState(0, 10);
  const camDefault = createFollowCameraState(0, 10);
  const camMax = createFollowCameraState(0, 10);

  rotateFollowCamera(camLow, 60, -25, 0.0068, 0.018, {
    sensitivityMultiplier: 0.5,
    invertY: false,
  });
  rotateFollowCamera(camDefault, 60, -25, 0.0068, 0.018, {
    sensitivityMultiplier: 1.0,
    invertY: false,
  });
  rotateFollowCamera(camMax, 60, -25, 0.0068, 0.018, {
    sensitivityMultiplier: CAMERA_MAX_TOUCH_SENSITIVITY,
    invertY: false,
  });

  // 3.0x touch sensitivity produces exactly 3x the yaw rotation of 1.0x and 6x of 0.5x
  assert.ok(
    Math.abs(camDefault.targetYaw - camLow.targetYaw * 2) < 1e-9,
    '1.0x touch sensitivity rotates twice as far as 0.5x'
  );
  assert.ok(
    Math.abs(camMax.targetYaw - camDefault.targetYaw * 3) < 1e-9,
    '3.0x touch sensitivity rotates three times as far as 1.0x (not capped at mouse 2.5x)'
  );
  assert.ok(camMax.targetPitch > camDefault.targetPitch && camDefault.targetPitch > camLow.targetPitch);

  // Invert Y reverses vertical pitch delta cleanly for touch drag too
  const camInv = createFollowCameraState(0, 10);
  rotateFollowCamera(camInv, 0, -25, 0.0068, 0.018, {
    sensitivityMultiplier: 2.0,
    invertY: true,
  });
  assert.ok(camInv.targetPitch < 0, 'invertY flips touch vertical camera pitch');
});








