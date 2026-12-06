import {
  ARENA_RADIUS,
  CENTRAL_CORE_RADIUS,
  GAMEPLAY_PACE_SCALE,
  OUTER_RING_INNER_RADIUS,
} from './config';
import {
  GameMode,
  HazardKind,
  HazardPhase,
  PersonalSectorId,
  PlayerState,
  SectorHazardEntity,
  SectorId,
} from './types';

export interface HazardSystemState {
  hazards: SectorHazardEntity[];
  coreClusterTimer: number;
  activeWarningCount: number;
}

export interface HazardHitEvent {
  hazard: SectorHazardEntity;
  damage: number;
  sourceX: number;
  sourceZ: number;
  isDot: boolean;
  label: string;
}

export interface HazardUpdateEvents {
  hits: HazardHitEvent[];
  activated: SectorHazardEntity[];
  warningStarted: SectorHazardEntity[];
  triggerCoreBombCluster: boolean;
}

function makeHazard(partial: Partial<SectorHazardEntity> & {
  id: number;
  kind: HazardKind;
  sector: SectorId;
  color: string;
  secondaryColor: string;
}): SectorHazardEntity {
  return {
    phase: HazardPhase.IDLE,
    phaseTimer: 0,
    idleDuration: 4.0,
    warningDuration: 1.35,
    activationDuration: 0.28,
    activeDuration: 2.6,
    recoveryDuration: 0.75,
    phaseProgress: 0,
    x: 0,
    z: 0,
    baseX: 0,
    baseZ: 0,
    width: 10,
    depth: 10,
    radius: 6,
    innerRadius: 0,
    outerRadius: 0,
    angle: 0,
    arcSpan: 0.5,
    angularSpeed: 0,
    moveDirX: 0,
    moveDirZ: 0,
    moveRange: 0,
    movePhase: 0,
    damage: 14,
    damageCooldown: 0,
    ...partial,
  };
}

function polar(r: number, deg: number): { x: number; z: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.cos(rad) * r, z: Math.sin(rad) * r };
}

/**
 * Builds the complete reusable 8-zone hazard layout scaled cleanly to ARENA_RADIUS (169u):
 * - Central Bomb Core (r < 38)
 * - 6 Distinct 60-degree Cyberpunk Sectors (Spike, Phantom, Inferno, Laser, Volt, Iron)
 * - Outer Arena Ring (128 <= r <= 169)
 * Every sector has distinct, staggered hazards that never create unfair unavoidable damage.
 */
export function createHazardSystem(): HazardSystemState {
  const hazards: SectorHazardEntity[] = [];
  let nextId = 1;

  // =========================================================================
  // 0. CENTRAL BOMB CORE (r < 38) — Periodic Expanding Cyan Energy Shockwave
  // =========================================================================
  hazards.push(
    makeHazard({
      id: nextId++,
      kind: HazardKind.CORE_SHOCKWAVE,
      sector: SectorId.CENTRAL_CORE,
      x: 0,
      z: 0,
      baseX: 0,
      baseZ: 0,
      innerRadius: 2.5,
      outerRadius: CENTRAL_CORE_RADIUS + 4,
      radius: 2.5,
      idleDuration: 4.6,
      warningDuration: 1.25,
      activationDuration: 0.2,
      activeDuration: 1.65,
      recoveryDuration: 0.6,
      phaseTimer: 2.2,
      damage: 16,
      color: '#00E5FF',
      secondaryColor: '#67E8F9',
    })
  );

  // =========================================================================
  // SECTOR 1 — SPIKE DISTRICT (-150° .. -90°, r: 38..128)
  // Retractable Hydraulic Spike Pads with Amber/Red Warning Lights
  // =========================================================================
  const spikePads = [
    { r: 64, deg: -134, stagger: 0.9 },
    { r: 92, deg: -116, stagger: 2.5 },
    { r: 108, deg: -102, stagger: 3.9 },
  ];
  for (let i = 0; i < spikePads.length; i++) {
    const sp = spikePads[i];
    const p = polar(sp.r, sp.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.INDUSTRIAL_SPIKES,
        sector: SectorId.SPIKE_DISTRICT,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        radius: 8.4,
        width: 14,
        depth: 14,
        idleDuration: 3.4,
        warningDuration: 1.2,
        activationDuration: 0.22,
        activeDuration: 2.3,
        recoveryDuration: 0.65,
        phaseTimer: sp.stagger,
        damage: 18,
        color: '#FF9100',
        secondaryColor: '#FACC15',
      })
    );
  }

  // =========================================================================
  // SECTOR 2 — PHANTOM GRID (-90° .. -30°, r: 38..128)
  // Floating Holographic Moving Blocks + Disappearing Glitch Floor Tiles
  // =========================================================================
  const phantomBlockLanes = [
    { r: 74, deg: -68, dirDeg: 22, range: 22, startOffset: 0.8 },
    { r: 102, deg: -50, dirDeg: 40, range: 22, startOffset: 2.7 },
  ];
  for (let i = 0; i < phantomBlockLanes.length; i++) {
    const lane = phantomBlockLanes[i];
    const p = polar(lane.r, lane.deg);
    const dirRad = (lane.dirDeg * Math.PI) / 180;
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.NEON_MOVING_BLOCK,
        sector: SectorId.PHANTOM_GRID,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        width: 9.2,
        depth: 5.4,
        angle: -dirRad,
        moveDirX: Math.cos(dirRad),
        moveDirZ: Math.sin(dirRad),
        moveRange: lane.range,
        movePhase: i * Math.PI,
        idleDuration: 2.4,
        warningDuration: 1.1,
        activationDuration: 0.25,
        activeDuration: 4.8,
        recoveryDuration: 0.75,
        phaseTimer: lane.startOffset,
        damage: 15,
        color: '#D946EF',
        secondaryColor: '#A855F7',
      })
    );
  }

  const phantomVanishSpots = [
    { r: 58, deg: -48, stagger: 1.4 },
    { r: 94, deg: -78, stagger: 3.2 },
  ];
  for (let i = 0; i < phantomVanishSpots.length; i++) {
    const spot = phantomVanishSpots[i];
    const p = polar(spot.r, spot.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.NEON_VANISH_TILE,
        sector: SectorId.PHANTOM_GRID,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        width: 11.8,
        depth: 11.8,
        angle: (spot.deg * Math.PI) / 180,
        idleDuration: 3.8,
        warningDuration: 1.35,
        activationDuration: 0.26,
        activeDuration: 2.4,
        recoveryDuration: 0.7,
        phaseTimer: spot.stagger,
        damage: 14,
        color: '#D946EF',
        secondaryColor: '#C084FC',
      })
    );
  }

  // =========================================================================
  // SECTOR 3 — INFERNO DISTRICT (-30° .. 30°, r: 38..128)
  // Volcanic Cracking Magma Crust Plates revealing Molten Lava Rifts
  // =========================================================================
  const infernoRifts = [
    { r: 64, deg: -12, stagger: 1.0 },
    { r: 88, deg: 14, stagger: 2.8 },
    { r: 108, deg: -4, stagger: 4.1 },
  ];
  for (let i = 0; i < infernoRifts.length; i++) {
    const rift = infernoRifts[i];
    const p = polar(rift.r, rift.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.CRYSTAL_CRACK_TILE,
        sector: SectorId.INFERNO_DISTRICT,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        radius: 8.4,
        angle: (rift.deg * Math.PI) / 180,
        idleDuration: 3.5,
        warningDuration: 1.35,
        activationDuration: 0.28,
        activeDuration: 2.6,
        recoveryDuration: 0.85,
        phaseTimer: rift.stagger,
        damage: 16,
        color: '#FF4500',
        secondaryColor: '#FACC15',
      })
    );
  }

  // =========================================================================
  // SECTOR 4 — LASER DISTRICT (30° .. 90°, r: 38..128)
  // High-Tech Security Emitters sweeping Blue Laser Scanning Beams
  // =========================================================================
  const laserTurrets = [
    { r: 70, deg: 52, beamLen: 24, speed: 1.15, stagger: 1.2 },
    { r: 102, deg: 72, beamLen: 22, speed: -1.28, stagger: 3.1 },
  ];
  for (let i = 0; i < laserTurrets.length; i++) {
    const lt = laserTurrets[i];
    const p = polar(lt.r, lt.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.LASER_SCAN_BEAM,
        sector: SectorId.LASER_DISTRICT,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        radius: lt.beamLen,
        width: 1.8,
        angle: (lt.deg * Math.PI) / 180 + i * 1.1,
        angularSpeed: lt.speed,
        idleDuration: 2.6,
        warningDuration: 1.25,
        activationDuration: 0.24,
        activeDuration: 4.2,
        recoveryDuration: 0.7,
        phaseTimer: lt.stagger,
        damage: 16,
        color: '#38BDF8',
        secondaryColor: '#67E8F9',
      })
    );
  }

  // =========================================================================
  // SECTOR 5 — VOLT DISTRICT (90° .. 150°, r: 38..128)
  // Tesla Power Coils discharging Pulsing High-Voltage Arc Fields
  // =========================================================================
  const voltCoils = [
    { r: 64, deg: 112, radius: 10.5, stagger: 0.7 },
    { r: 92, deg: 134, radius: 11.2, stagger: 2.3 },
    { r: 106, deg: 104, radius: 10.5, stagger: 3.8 },
  ];
  for (let i = 0; i < voltCoils.length; i++) {
    const vc = voltCoils[i];
    const p = polar(vc.r, vc.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.VOLT_ARC_COIL,
        sector: SectorId.VOLT_DISTRICT,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        radius: vc.radius,
        innerRadius: 2.0,
        outerRadius: vc.radius,
        idleDuration: 3.4,
        warningDuration: 1.3,
        activationDuration: 0.22,
        activeDuration: 2.4,
        recoveryDuration: 0.75,
        phaseTimer: vc.stagger,
        damage: 17,
        color: '#00F5D4',
        secondaryColor: '#38BDF8',
      })
    );
  }

  // =========================================================================
  // SECTOR 6 — IRON DISTRICT (150° .. 210°, r: 38..128)
  // Heavy Mechanical Piston Sweeper Crushers with Amber Warning Beacons
  // =========================================================================
  const ironCrushers = [
    { r: 74, deg: 168, armLen: 21.0, speed: 1.22, stagger: 1.6 },
    { r: 104, deg: 192, armLen: 19.5, speed: -1.35, stagger: 3.4 },
  ];
  for (let i = 0; i < ironCrushers.length; i++) {
    const sw = ironCrushers[i];
    const p = polar(sw.r, sw.deg);
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.INDUSTRIAL_SWEEPER,
        sector: SectorId.IRON_DISTRICT,
        x: p.x,
        z: p.z,
        baseX: p.x,
        baseZ: p.z,
        radius: sw.armLen,
        width: 2.8,
        angle: i * 1.4,
        angularSpeed: sw.speed,
        idleDuration: 2.5,
        warningDuration: 1.25,
        activationDuration: 0.3,
        activeDuration: 4.5,
        recoveryDuration: 0.8,
        phaseTimer: sw.stagger,
        damage: 17,
        color: '#F59E0B',
        secondaryColor: '#FF9100',
      })
    );
  }

  // =========================================================================
  // 7. OUTER ARENA RING (128 <= r <= 169)
  //    1. Lava Floor Sections (3 alternating arcs — always leaving >= 65% safe floor!)
  //    2. Rotating Energy Barriers sweeping the outer track
  // =========================================================================
  const lavaArcs = [
    { centerDeg: -90, spanDeg: 38, stagger: 1.5 },
    { centerDeg: 30, spanDeg: 38, stagger: 4.2 },
    { centerDeg: 150, spanDeg: 38, stagger: 6.8 },
  ];
  for (let i = 0; i < lavaArcs.length; i++) {
    const la = lavaArcs[i];
    const centerRad = (la.centerDeg * Math.PI) / 180;
    const midR = (OUTER_RING_INNER_RADIUS + ARENA_RADIUS - 2) * 0.5;
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.OUTER_LAVA_SECTION,
        sector: SectorId.OUTER_RING,
        x: Math.cos(centerRad) * midR,
        z: Math.sin(centerRad) * midR,
        baseX: 0,
        baseZ: 0,
        innerRadius: OUTER_RING_INNER_RADIUS + 1.5,
        outerRadius: ARENA_RADIUS - 1.5,
        angle: centerRad,
        arcSpan: (la.spanDeg * Math.PI) / 180,
        idleDuration: 4.5,
        warningDuration: 1.45,
        activationDuration: 0.3,
        activeDuration: 3.2,
        recoveryDuration: 0.9,
        phaseTimer: la.stagger,
        damage: 11,
        color: '#FF4500',
        secondaryColor: '#FACC15',
      })
    );
  }

  for (let i = 0; i < 2; i++) {
    const startAngle = i * Math.PI;
    const midR = (OUTER_RING_INNER_RADIUS + ARENA_RADIUS - 2) * 0.5;
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.OUTER_ENERGY_BARRIER,
        sector: SectorId.OUTER_RING,
        x: Math.cos(startAngle) * midR,
        z: Math.sin(startAngle) * midR,
        baseX: 0,
        baseZ: 0,
        innerRadius: OUTER_RING_INNER_RADIUS + 2,
        outerRadius: ARENA_RADIUS - 2,
        width: 2.2,
        angle: startAngle,
        angularSpeed: 0.42,
        idleDuration: 2.6,
        warningDuration: 1.3,
        activationDuration: 0.25,
        activeDuration: 4.8,
        recoveryDuration: 0.85,
        phaseTimer: i * 1.6,
        damage: 16,
        color: '#FACC15',
        secondaryColor: '#FF5722',
      })
    );
  }

  return {
    hazards,
    coreClusterTimer: 5.5,
    activeWarningCount: 0,
  };
}

/**
 * Builds an isolated, single-sector hazard layout for PERSONAL SECTOR mode.
 * Each Personal Sector has its own dedicated hazard IDs (101+, 201+, 301+) and
 * strictly excludes hazards belonging to other sectors.
 */
export function createPersonalSectorHazardSystem(
  sectorId: PersonalSectorId
): HazardSystemState {
  const hazards: SectorHazardEntity[] = [];

  if (sectorId === PersonalSectorId.ENERGY_CORE) {
    let nextId = 101;
    // 1. Inner & Mid Reactor Core Shockwaves
    hazards.push(
      makeHazard({
        id: nextId++,
        kind: HazardKind.CORE_SHOCKWAVE,
        sector: SectorId.CENTRAL_CORE,
        x: 0,
        z: 0,
        baseX: 0,
        baseZ: 0,
        innerRadius: 2.5,
        outerRadius: 56,
        radius: 2.5,
        idleDuration: 4.2,
        warningDuration: 1.25,
        activationDuration: 0.2,
        activeDuration: 1.75,
        recoveryDuration: 0.6,
        phaseTimer: 1.8,
        damage: 16,
        color: '#00E5FF',
        secondaryColor: '#67E8F9',
      }),
      makeHazard({
        id: nextId++,
        kind: HazardKind.CORE_SHOCKWAVE,
        sector: SectorId.CENTRAL_CORE,
        x: 0,
        z: 0,
        baseX: 0,
        baseZ: 0,
        innerRadius: 42,
        outerRadius: 112,
        radius: 42,
        idleDuration: 5.2,
        warningDuration: 1.35,
        activationDuration: 0.22,
        activeDuration: 2.0,
        recoveryDuration: 0.7,
        phaseTimer: 3.9,
        damage: 16,
        color: '#38BDF8',
        secondaryColor: '#00E5FF',
      })
    );

    // 2. 4 Symmetrical Energy Core Laser Emitters (Cardinal axes)
    const coreLasers = [
      { r: 66, deg: 0, beamLen: 26, speed: 1.15, stagger: 0.9 },
      { r: 66, deg: 90, beamLen: 26, speed: -1.15, stagger: 2.1 },
      { r: 66, deg: 180, beamLen: 26, speed: 1.15, stagger: 3.3 },
      { r: 66, deg: 270, beamLen: 26, speed: -1.15, stagger: 4.5 },
    ];
    for (let i = 0; i < coreLasers.length; i++) {
      const lt = coreLasers[i];
      const p = polar(lt.r, lt.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.LASER_SCAN_BEAM,
          sector: SectorId.CENTRAL_CORE,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: lt.beamLen,
          width: 1.9,
          angle: (lt.deg * Math.PI) / 180,
          angularSpeed: lt.speed,
          idleDuration: 2.7,
          warningDuration: 1.25,
          activationDuration: 0.24,
          activeDuration: 4.0,
          recoveryDuration: 0.7,
          phaseTimer: lt.stagger,
          damage: 16,
          color: '#00E5FF',
          secondaryColor: '#38BDF8',
        })
      );
    }

    // 3. 4 Diagonal Energy Core Volt Pylons
    const coreCoils = [
      { r: 94, deg: 45, radius: 11.5, stagger: 1.1 },
      { r: 94, deg: 135, radius: 11.5, stagger: 2.4 },
      { r: 94, deg: 225, radius: 11.5, stagger: 3.7 },
      { r: 94, deg: 315, radius: 11.5, stagger: 4.9 },
    ];
    for (let i = 0; i < coreCoils.length; i++) {
      const vc = coreCoils[i];
      const p = polar(vc.r, vc.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.VOLT_ARC_COIL,
          sector: SectorId.CENTRAL_CORE,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: vc.radius,
          innerRadius: 2.2,
          outerRadius: vc.radius,
          idleDuration: 3.3,
          warningDuration: 1.3,
          activationDuration: 0.22,
          activeDuration: 2.5,
          recoveryDuration: 0.75,
          phaseTimer: vc.stagger,
          damage: 17,
          color: '#00E5FF',
          secondaryColor: '#38BDF8',
        })
      );
    }

    // 4. 2 Rotating Outer Energy Ring Barriers
    for (let i = 0; i < 2; i++) {
      const startAngle = i * Math.PI;
      const midR = (OUTER_RING_INNER_RADIUS + ARENA_RADIUS - 2) * 0.5;
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.OUTER_ENERGY_BARRIER,
          sector: SectorId.CENTRAL_CORE,
          x: Math.cos(startAngle) * midR,
          z: Math.sin(startAngle) * midR,
          baseX: 0,
          baseZ: 0,
          innerRadius: OUTER_RING_INNER_RADIUS + 2,
          outerRadius: ARENA_RADIUS - 2,
          width: 2.2,
          angle: startAngle,
          angularSpeed: 0.45,
          idleDuration: 2.5,
          warningDuration: 1.3,
          activationDuration: 0.25,
          activeDuration: 4.8,
          recoveryDuration: 0.85,
          phaseTimer: i * 1.7,
          damage: 16,
          color: '#00E5FF',
          secondaryColor: '#38BDF8',
        })
      );
    }
  } else if (sectorId === PersonalSectorId.NEON_CITY) {
    let nextId = 201;
    // 1. 6 Gliding Holographic Neon City Traffic / Rooftop Blocks across urban avenues
    const cityBlockLanes = [
      { r: 46, deg: -90, dirDeg: 0, range: 24, startOffset: 0.6 },
      { r: 46, deg: 90, dirDeg: 180, range: 24, startOffset: 2.1 },
      { r: 78, deg: -30, dirDeg: 60, range: 26, startOffset: 1.2 },
      { r: 78, deg: 150, dirDeg: -120, range: 26, startOffset: 2.9 },
      { r: 108, deg: 30, dirDeg: 120, range: 28, startOffset: 1.7 },
      { r: 108, deg: -150, dirDeg: -60, range: 28, startOffset: 3.4 },
    ];
    for (let i = 0; i < cityBlockLanes.length; i++) {
      const lane = cityBlockLanes[i];
      const p = polar(lane.r, lane.deg);
      const dirRad = (lane.dirDeg * Math.PI) / 180;
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.NEON_MOVING_BLOCK,
          sector: SectorId.PHANTOM_GRID,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          width: 10.4,
          depth: 5.8,
          angle: -dirRad,
          moveDirX: Math.cos(dirRad),
          moveDirZ: Math.sin(dirRad),
          moveRange: lane.range,
          movePhase: i * (Math.PI / 3),
          idleDuration: 2.2,
          warningDuration: 1.1,
          activationDuration: 0.25,
          activeDuration: 5.0,
          recoveryDuration: 0.75,
          phaseTimer: lane.startOffset,
          damage: 15,
          color: '#D946EF',
          secondaryColor: '#00E5FF',
        })
      );
    }

    // 2. 6 Disappearing Holographic Glitch Rooftop Tiles
    const cityVanishTiles = [
      { r: 34, deg: 0, stagger: 0.9 },
      { r: 34, deg: 180, stagger: 2.5 },
      { r: 64, deg: 60, stagger: 1.5 },
      { r: 64, deg: -120, stagger: 3.1 },
      { r: 96, deg: -60, stagger: 2.0 },
      { r: 96, deg: 120, stagger: 3.8 },
    ];
    for (let i = 0; i < cityVanishTiles.length; i++) {
      const spot = cityVanishTiles[i];
      const p = polar(spot.r, spot.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.NEON_VANISH_TILE,
          sector: SectorId.PHANTOM_GRID,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          width: 13.0,
          depth: 13.0,
          angle: (spot.deg * Math.PI) / 180,
          idleDuration: 3.5,
          warningDuration: 1.3,
          activationDuration: 0.26,
          activeDuration: 2.5,
          recoveryDuration: 0.7,
          phaseTimer: spot.stagger,
          damage: 14,
          color: '#D946EF',
          secondaryColor: '#A855F7',
        })
      );
    }

    // 3. 3 Urban Security Laser Scanners
    const cityLasers = [
      { r: 84, deg: 0, beamLen: 24, speed: 1.25, stagger: 1.1 },
      { r: 84, deg: 120, beamLen: 24, speed: -1.25, stagger: 2.6 },
      { r: 84, deg: 240, beamLen: 24, speed: 1.25, stagger: 4.0 },
    ];
    for (let i = 0; i < cityLasers.length; i++) {
      const lt = cityLasers[i];
      const p = polar(lt.r, lt.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.LASER_SCAN_BEAM,
          sector: SectorId.PHANTOM_GRID,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: lt.beamLen,
          width: 1.8,
          angle: (lt.deg * Math.PI) / 180,
          angularSpeed: lt.speed,
          idleDuration: 2.6,
          warningDuration: 1.2,
          activationDuration: 0.24,
          activeDuration: 4.2,
          recoveryDuration: 0.7,
          phaseTimer: lt.stagger,
          damage: 16,
          color: '#00E5FF',
          secondaryColor: '#D946EF',
        })
      );
    }
  } else {
    // LEVEL 03 — INDUSTRIAL ZONE
    let nextId = 301;
    // 1. 5 Retractable Hydraulic Factory Spike Pads
    const factorySpikes = [
      { r: 36, deg: -90, stagger: 0.8 },
      { r: 62, deg: -30, stagger: 1.8 },
      { r: 62, deg: 150, stagger: 2.8 },
      { r: 96, deg: 45, stagger: 3.6 },
      { r: 96, deg: -135, stagger: 4.5 },
    ];
    for (let i = 0; i < factorySpikes.length; i++) {
      const sp = factorySpikes[i];
      const p = polar(sp.r, sp.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.INDUSTRIAL_SPIKES,
          sector: SectorId.IRON_DISTRICT,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: 9.0,
          width: 15,
          depth: 15,
          idleDuration: 3.2,
          warningDuration: 1.2,
          activationDuration: 0.22,
          activeDuration: 2.4,
          recoveryDuration: 0.65,
          phaseTimer: sp.stagger,
          damage: 18,
          color: '#FF9100',
          secondaryColor: '#FACC15',
        })
      );
    }

    // 2. 4 Heavy Mechanical Crusher Sweepers along the conveyor lanes
    const factoryCrushers = [
      { r: 48, deg: 0, armLen: 22.0, speed: 1.32, stagger: 1.0 },
      { r: 48, deg: 180, armLen: 22.0, speed: -1.32, stagger: 2.4 },
      { r: 88, deg: 90, armLen: 23.0, speed: 1.25, stagger: 1.7 },
      { r: 88, deg: -90, armLen: 23.0, speed: -1.25, stagger: 3.3 },
    ];
    for (let i = 0; i < factoryCrushers.length; i++) {
      const sw = factoryCrushers[i];
      const p = polar(sw.r, sw.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.INDUSTRIAL_SWEEPER,
          sector: SectorId.IRON_DISTRICT,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: sw.armLen,
          width: 3.0,
          angle: i * 1.2,
          angularSpeed: sw.speed,
          idleDuration: 2.4,
          warningDuration: 1.25,
          activationDuration: 0.28,
          activeDuration: 4.6,
          recoveryDuration: 0.75,
          phaseTimer: sw.stagger,
          damage: 17,
          color: '#F59E0B',
          secondaryColor: '#FF9100',
        })
      );
    }

    // 3. 4 Molten Smelter Floor Rifts
    const smelterRifts = [
      { r: 72, deg: 35, stagger: 1.2 },
      { r: 72, deg: -145, stagger: 2.7 },
      { r: 108, deg: -45, stagger: 3.5 },
      { r: 108, deg: 135, stagger: 4.4 },
    ];
    for (let i = 0; i < smelterRifts.length; i++) {
      const rift = smelterRifts[i];
      const p = polar(rift.r, rift.deg);
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.CRYSTAL_CRACK_TILE,
          sector: SectorId.IRON_DISTRICT,
          x: p.x,
          z: p.z,
          baseX: p.x,
          baseZ: p.z,
          radius: 8.8,
          angle: (rift.deg * Math.PI) / 180,
          idleDuration: 3.4,
          warningDuration: 1.3,
          activationDuration: 0.28,
          activeDuration: 2.7,
          recoveryDuration: 0.8,
          phaseTimer: rift.stagger,
          damage: 16,
          color: '#FF4500',
          secondaryColor: '#FF9100',
        })
      );
    }

    // 4. 3 Outer Foundry Molten Slag Sections
    const slagArcs = [
      { centerDeg: -90, spanDeg: 40, stagger: 1.4 },
      { centerDeg: 30, spanDeg: 40, stagger: 3.8 },
      { centerDeg: 150, spanDeg: 40, stagger: 6.2 },
    ];
    for (let i = 0; i < slagArcs.length; i++) {
      const la = slagArcs[i];
      const centerRad = (la.centerDeg * Math.PI) / 180;
      const midR = (OUTER_RING_INNER_RADIUS + ARENA_RADIUS - 2) * 0.5;
      hazards.push(
        makeHazard({
          id: nextId++,
          kind: HazardKind.OUTER_LAVA_SECTION,
          sector: SectorId.IRON_DISTRICT,
          x: Math.cos(centerRad) * midR,
          z: Math.sin(centerRad) * midR,
          baseX: 0,
          baseZ: 0,
          innerRadius: OUTER_RING_INNER_RADIUS + 1.5,
          outerRadius: ARENA_RADIUS - 1.5,
          angle: centerRad,
          arcSpan: (la.spanDeg * Math.PI) / 180,
          idleDuration: 4.3,
          warningDuration: 1.4,
          activationDuration: 0.3,
          activeDuration: 3.3,
          recoveryDuration: 0.9,
          phaseTimer: la.stagger,
          damage: 12,
          color: '#FF4500',
          secondaryColor: '#FACC15',
        })
      );
    }
  }

  return {
    hazards,
    coreClusterTimer: 5.2,
    activeWarningCount: 0,
  };
}

export function resetHazardSystem(sys: HazardSystemState): void {
  const fresh = createHazardSystem();
  sys.hazards.length = 0;
  for (let i = 0; i < fresh.hazards.length; i++) {
    sys.hazards.push(fresh.hazards[i]);
  }
  sys.coreClusterTimer = 5.2;
  sys.activeWarningCount = 0;
}

export function resetHazardSystemForMode(
  sys: HazardSystemState,
  gameMode: GameMode,
  personalSectorId: PersonalSectorId | null
): void {
  const fresh =
    gameMode === GameMode.PERSONAL_SECTOR && personalSectorId
      ? createPersonalSectorHazardSystem(personalSectorId)
      : createHazardSystem();
  sys.hazards.length = 0;
  for (let i = 0; i < fresh.hazards.length; i++) {
    sys.hazards.push(fresh.hazards[i]);
  }
  sys.coreClusterTimer = 5.2;
  sys.activeWarningCount = 0;
}

function getPhaseDuration(h: SectorHazardEntity, paceScale: number): number {
  switch (h.phase) {
    case HazardPhase.IDLE:
      return Math.max(1.25, h.idleDuration / paceScale);
    case HazardPhase.WARNING:
      return Math.max(0.82, h.warningDuration / (1 + (paceScale - 1) * 0.45));
    case HazardPhase.ACTIVATION:
      return Math.max(0.16, h.activationDuration / paceScale);
    case HazardPhase.ACTIVE:
      return h.activeDuration;
    case HazardPhase.RECOVERY:
      return Math.max(0.4, h.recoveryDuration / paceScale);
  }
}

function nextPhaseOf(phase: HazardPhase): HazardPhase {
  switch (phase) {
    case HazardPhase.IDLE:
      return HazardPhase.WARNING;
    case HazardPhase.WARNING:
      return HazardPhase.ACTIVATION;
    case HazardPhase.ACTIVATION:
      return HazardPhase.ACTIVE;
    case HazardPhase.ACTIVE:
      return HazardPhase.RECOVERY;
    case HazardPhase.RECOVERY:
      return HazardPhase.IDLE;
  }
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Checks whether a single hazard in its ACTIVE state accurately collides with the player.
 * Accounts for airborne jump clearance on low barriers, shockwaves, lasers, arcs, and floor gaps.
 */
export function checkHazardHitsPlayer(
  h: SectorHazardEntity,
  player: PlayerState
): { hit: boolean; sourceX: number; sourceZ: number; isDot: boolean; label: string } {
  if (h.phase !== HazardPhase.ACTIVE || h.damageCooldown > 0) {
    return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
  }

  const px = player.x;
  const pz = player.z;
  const py = player.y;
  const pr = player.radius;

  switch (h.kind) {
    case HazardKind.CORE_SHOCKWAVE: {
      if (py > 1.35) {
        return { hit: false, sourceX: 0, sourceZ: 0, isDot: false, label: '' };
      }
      const dist = Math.hypot(px, pz);
      const bandHalfWidth = 2.1 + pr;
      if (Math.abs(dist - h.radius) <= bandHalfWidth) {
        return { hit: true, sourceX: 0, sourceZ: 0, isDot: false, label: 'CORE SHOCKWAVE!' };
      }
      return { hit: false, sourceX: 0, sourceZ: 0, isDot: false, label: '' };
    }

    case HazardKind.NEON_MOVING_BLOCK: {
      if (py > 2.85) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const dx = px - h.x;
      const dz = pz - h.z;
      const cos = Math.cos(-h.angle);
      const sin = Math.sin(-h.angle);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = h.width * 0.5 + pr * 0.85;
      const hd = h.depth * 0.5 + pr * 0.85;
      if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
        return { hit: true, sourceX: h.x, sourceZ: h.z, isDot: false, label: 'PHANTOM BLOCK!' };
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.NEON_VANISH_TILE: {
      if (py > 0.55) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const dx = px - h.x;
      const dz = pz - h.z;
      const cos = Math.cos(-h.angle);
      const sin = Math.sin(-h.angle);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= h.width * 0.45 && Math.abs(lz) <= h.depth * 0.45) {
        return { hit: true, sourceX: h.x, sourceZ: h.z, isDot: false, label: 'PHANTOM VOID!' };
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.INDUSTRIAL_SPIKES: {
      if (py > 2.15) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const distSq = (px - h.x) * (px - h.x) + (pz - h.z) * (pz - h.z);
      const hitR = h.radius + pr * 0.7;
      if (distSq <= hitR * hitR) {
        return { hit: true, sourceX: h.x, sourceZ: h.z, isDot: false, label: 'SPIKE TRAP!' };
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.INDUSTRIAL_SWEEPER: {
      if (py > 1.65) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const dx = px - h.x;
      const dz = pz - h.z;
      const dirX = Math.cos(h.angle);
      const dirZ = Math.sin(h.angle);
      const proj = dx * dirX + dz * dirZ;
      if (Math.abs(proj) <= h.radius + pr) {
        const perp = Math.abs(-dx * dirZ + dz * dirX);
        if (perp <= h.width * 0.5 + pr * 0.85) {
          return {
            hit: true,
            sourceX: h.x + dirX * proj,
            sourceZ: h.z + dirZ * proj,
            isDot: false,
            label: 'IRON CRUSHER!',
          };
        }
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.CRYSTAL_CRACK_TILE: {
      if (py > 0.55) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const distSq = (px - h.x) * (px - h.x) + (pz - h.z) * (pz - h.z);
      const hitR = h.radius * 0.86;
      if (distSq <= hitR * hitR) {
        return { hit: true, sourceX: h.x, sourceZ: h.z, isDot: false, label: 'MAGMA RIFT!' };
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.LASER_SCAN_BEAM: {
      // Sweeping blue security laser beam (~1.55u high) — jumpable or dash-avoidable!
      if (py > 1.75) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const dx = px - h.x;
      const dz = pz - h.z;
      const dirX = Math.cos(h.angle);
      const dirZ = Math.sin(h.angle);
      const proj = dx * dirX + dz * dirZ;
      // Twin opposing security laser beams extending [-radius, +radius]
      if (Math.abs(proj) <= h.radius + pr) {
        const perp = Math.abs(-dx * dirZ + dz * dirX);
        if (perp <= h.width * 0.5 + pr * 0.8) {
          return {
            hit: true,
            sourceX: h.x + dirX * proj,
            sourceZ: h.z + dirZ * proj,
            isDot: false,
            label: 'LASER SCANNER!',
          };
        }
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.VOLT_ARC_COIL: {
      // High-voltage Tesla discharge field around coil pylon (jumpable at py > 1.85)
      if (py > 1.85) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const distSq = (px - h.x) * (px - h.x) + (pz - h.z) * (pz - h.z);
      const hitR = h.radius + pr * 0.65;
      if (distSq <= hitR * hitR) {
        return { hit: true, sourceX: h.x, sourceZ: h.z, isDot: false, label: 'VOLT DISCHARGE!' };
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }

    case HazardKind.OUTER_LAVA_SECTION: {
      if (py > 0.75) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: true, label: '' };
      }
      const r = Math.hypot(px, pz);
      if (r >= h.innerRadius && r <= h.outerRadius) {
        const pAngle = Math.atan2(pz, px);
        const diff = Math.abs(normalizeAngleDiff(pAngle, h.angle));
        if (diff <= h.arcSpan * 0.5) {
          return { hit: true, sourceX: px * 0.88, sourceZ: pz * 0.88, isDot: true, label: 'LAVA FLOOR!' };
        }
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: true, label: '' };
    }

    case HazardKind.OUTER_ENERGY_BARRIER: {
      if (py > 1.85) {
        return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
      }
      const r = Math.hypot(px, pz);
      if (r >= h.innerRadius - pr && r <= h.outerRadius + pr) {
        const dirX = Math.cos(h.angle);
        const dirZ = Math.sin(h.angle);
        const proj = px * dirX + pz * dirZ;
        if (proj >= h.innerRadius - pr && proj <= h.outerRadius + pr) {
          const perp = Math.abs(-px * dirZ + pz * dirX);
          if (perp <= h.width * 0.5 + pr * 0.85) {
            return {
              hit: true,
              sourceX: dirX * proj,
              sourceZ: dirZ * proj,
              isDot: false,
              label: 'ENERGY BARRIER!',
            };
          }
        }
      }
      return { hit: false, sourceX: h.x, sourceZ: h.z, isDot: false, label: '' };
    }
  }
}

/**
 * Advances all 8-zone sector hazard state machines cleanly with delta-time,
 * progressive level pacing, and fair non-overlapping coordination.
 */
export function updateHazardSystem(
  sys: HazardSystemState,
  dt: number,
  player: PlayerState,
  level: number,
  elapsedProgress: number,
  options: { slowMotionActive: boolean; freezeActive: boolean }
): HazardUpdateEvents {
  const events: HazardUpdateEvents = {
    hits: [],
    activated: [],
    warningStarted: [],
    triggerCoreBombCluster: false,
  };

  const timeScale = options.freezeActive ? 0.12 : options.slowMotionActive ? 0.45 : 1.0;
  const effDt = dt * timeScale * GAMEPLAY_PACE_SCALE;
  const paceScale = Math.min(1.48, 1 + (Math.max(1, level) - 1) * 0.09 + elapsedProgress * 0.18);

  if (!options.freezeActive) {
    sys.coreClusterTimer -= effDt * paceScale;
    if (sys.coreClusterTimer <= 0) {
      events.triggerCoreBombCluster = true;
      sys.coreClusterTimer = Math.max(5.8, 10.5 - (level - 1) * 0.75);
    }
  }

  let warningCount = 0;

  for (let i = 0; i < sys.hazards.length; i++) {
    const h = sys.hazards[i];
    if (h.damageCooldown > 0) {
      h.damageCooldown = Math.max(0, h.damageCooldown - dt);
    }

    const duration = getPhaseDuration(h, paceScale);
    h.phaseTimer += effDt;
    if (h.phaseTimer >= duration) {
      h.phaseTimer -= duration;
      h.phase = nextPhaseOf(h.phase);
      if (h.phase === HazardPhase.WARNING) {
        events.warningStarted.push(h);
      } else if (h.phase === HazardPhase.ACTIVE) {
        events.activated.push(h);
      }
    }

    const activeDur = getPhaseDuration(h, paceScale);
    h.phaseProgress = Math.max(0, Math.min(1, h.phaseTimer / Math.max(0.01, activeDur)));

    if (h.phase === HazardPhase.WARNING || h.phase === HazardPhase.ACTIVATION) {
      warningCount++;
    }

    // Update dynamic motion per hazard kind
    if (h.kind === HazardKind.CORE_SHOCKWAVE) {
      if (h.phase === HazardPhase.ACTIVE) {
        h.radius = h.innerRadius + (h.outerRadius - h.innerRadius) * h.phaseProgress;
      } else {
        h.radius = h.innerRadius;
      }
    } else if (h.kind === HazardKind.NEON_MOVING_BLOCK) {
      const speedMult =
        h.phase === HazardPhase.ACTIVE ? 1.55 * paceScale : h.phase === HazardPhase.WARNING ? 0.25 : 0;
      if (speedMult > 0) {
        h.movePhase += effDt * speedMult;
      }
      const offset = Math.sin(h.movePhase) * h.moveRange;
      h.x = h.baseX + h.moveDirX * offset;
      h.z = h.baseZ + h.moveDirZ * offset;
    } else if (
      h.kind === HazardKind.INDUSTRIAL_SWEEPER ||
      h.kind === HazardKind.LASER_SCAN_BEAM
    ) {
      const spinMult =
        h.phase === HazardPhase.ACTIVE
          ? 1.0 * paceScale
          : h.phase === HazardPhase.ACTIVATION
          ? 0.55
          : h.phase === HazardPhase.WARNING
          ? 0.16
          : h.phase === HazardPhase.RECOVERY
          ? 0.2
          : 0;
      h.angle += h.angularSpeed * spinMult * effDt;
    } else if (h.kind === HazardKind.OUTER_ENERGY_BARRIER) {
      const spinMult =
        h.phase === HazardPhase.ACTIVE
          ? 1.0 * paceScale
          : h.phase === HazardPhase.WARNING || h.phase === HazardPhase.ACTIVATION
          ? 0.2
          : 0.08;
      h.angle += h.angularSpeed * spinMult * effDt;
      const midR = (h.innerRadius + h.outerRadius) * 0.5;
      h.x = Math.cos(h.angle) * midR;
      h.z = Math.sin(h.angle) * midR;
    }

    if (h.phase === HazardPhase.ACTIVE) {
      const check = checkHazardHitsPlayer(h, player);
      if (check.hit) {
        h.damageCooldown = check.isDot ? 0.55 : 0.72;
        events.hits.push({
          hazard: h,
          damage: h.damage,
          sourceX: check.sourceX,
          sourceZ: check.sourceZ,
          isDot: check.isDot,
          label: check.label,
        });
      }
    }
  }

  sys.activeWarningCount = warningCount;
  return events;
}
