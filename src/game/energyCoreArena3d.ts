import * as THREE from 'three';
import {
  ENERGY_CORE_ARENA_RADIUS,
  ENERGY_CORE_INNER_RING_MIN,
  ENERGY_CORE_MIDDLE_RING_MIN,
  ENERGY_CORE_OUTER_RING_MIN,
  ENERGY_CORE_PEDESTAL_RADIUS,
  LaserSurvivalSystemState,
  PERIMETER_TURRET_COUNT,
  PERIMETER_TURRET_RADIUS,
  SUB_TURRET_POSITIONS,
} from './laserSurvival';
import { LaserBeamEntity, QualitySettings } from './types';

const MAX_LASER_VISUALS = 16;

interface LaserBeamVisualSlot {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  sheathMesh: THREE.Mesh;
  sheathMat: THREE.MeshBasicMaterial;
  floorStripMesh: THREE.Mesh;
  floorStripMat: THREE.MeshBasicMaterial;
  muzzleOrb: THREE.Mesh;
  muzzleMat: THREE.MeshBasicMaterial;
  endOrb: THREE.Mesh;
  endMat: THREE.MeshBasicMaterial;
}

interface TurretRig {
  root: THREE.Group;
  head: THREE.Group;
  coreOrbMat: THREE.MeshBasicMaterial;
  haloRing: THREE.Mesh;
}

interface EnergyCoreFloorTextures {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture | null;
}

function disposeEnergyCoreFloorTextures(set: EnergyCoreFloorTextures | null): void {
  if (!set) return;
  set.colorMap.dispose();
  set.roughnessMap.dispose();
  if (set.bumpMap) {
    set.bumpMap.dispose();
  }
}

/**
 * Generates a crisp seamless close-up titanium armor micro-plate texture tiled across
 * the Energy Core platform at HIGH / ULTRA floor detail tiers.
 */
function createEnergyCoreMicroDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Fine horizontal brushed titanium grain
  for (let y = 0; y < size; y += 2) {
    const shade = (y * 19) % 23;
    ctx.fillStyle = shade > 11 ? 'rgba(186, 230, 253, 0.055)' : 'rgba(2, 6, 23, 0.07)';
    ctx.fillRect(0, y, size, 1);
  }

  // 2x2 machined containment sub-plates with chamfer bevels & corner rivets
  const step = size / 2;
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const x = gx * step;
      const y = gy * step;

      ctx.strokeStyle = 'rgba(2, 6, 23, 0.56)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 2, y + 2, step - 4, step - 4);

      // Specular top-left bevel
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + step - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + step - 4, y + 4);
      ctx.stroke();

      // Corner micro-bolts
      const inset = 11;
      const corners = [
        [x + inset, y + inset],
        [x + step - inset, y + inset],
        [x + inset, y + step - inset],
        [x + step - inset, y + step - inset],
      ];
      for (const [bx, by] of corners) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.beginPath();
        ctx.arc(bx - 0.6, by - 0.6, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle center telemetry notch
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + step * 0.5 - 7, y + step * 0.5);
      ctx.lineTo(x + step * 0.5 + 7, y + step * 0.5);
      ctx.moveTo(x + step * 0.5, y + step * 0.5 - 7);
      ctx.lineTo(x + step * 0.5, y + step * 0.5 + 7);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates multi-tier PBR textures (albedo, roughness, bump) for the standalone Energy Core Containment Platform:
 * - Outer Ring (72..110): Dark metallic alloy panels with beveled seams, telemetry ticks, turret stencils & cyan trim
 * - Middle Ring (38..70): Segmented tech-grid deck tiles with glowing cyan/amber conduits & PCB traces
 * - Inner Ring (14..36): Dark spiral-engraved containment deck inside a crimson-red hazard danger ring
 * - Core Perimeter (0..14): Reactor socket moat & glowing cyan energy channels
 */
function createEnergyCorePlatformTextures(
  maxAnisotropy: number,
  textureSize: 512 | 1024 | 2048 = 2048,
  roughnessSize: 256 | 512 | 1024 = 512,
  bumpSize: 0 | 512 | 1024 = 512,
  microDetailLevel: 0 | 1 | 2 | 3 = 2
): EnergyCoreFloorTextures {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d')!;
  if (textureSize !== size) {
    ctx.scale(textureSize / size, textureSize / size);
  }

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.495;
  const pxPerUnit = maxR / ENERGY_CORE_ARENA_RADIUS;

  const rOuterMin = ENERGY_CORE_OUTER_RING_MIN * pxPerUnit;
  const rMidMax = (ENERGY_CORE_OUTER_RING_MIN - 1.8) * pxPerUnit;
  const rMidMin = ENERGY_CORE_MIDDLE_RING_MIN * pxPerUnit;
  const rInnerMax = (ENERGY_CORE_MIDDLE_RING_MIN - 1.6) * pxPerUnit;
  const rInnerMin = ENERGY_CORE_INNER_RING_MIN * pxPerUnit;

  // Deep obsidian void backdrop
  ctx.fillStyle = '#040711';
  ctx.fillRect(0, 0, size, size);

  // =========================================================================
  // 1. OUTER RING (r = 72..110) — Futuristic metallic containment rim deck
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.arc(cx, cy, rOuterMin, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.clip();

  const outerGrad = ctx.createRadialGradient(cx, cy, rOuterMin, cx, cy, maxR);
  outerGrad.addColorStop(0, '#101829');
  outerGrad.addColorStop(0.55, '#162038');
  outerGrad.addColorStop(0.92, '#0d1424');
  outerGrad.addColorStop(1, '#070c18');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, size, size);

  // 32 radial armor plate segments with cyan circuit inlays
  const outerSegments = 32;
  for (let i = 0; i < outerSegments; i++) {
    const a0 = (i / outerSegments) * Math.PI * 2;
    const a1 = ((i + 1) / outerSegments) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR - 12, a0 + 0.008, a1 - 0.008);
    ctx.arc(cx, cy, rOuterMin + 10, a1 - 0.008, a0 + 0.008, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 41, 69, 0.55)' : 'rgba(15, 23, 42, 0.65)';
    ctx.fill();
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(0, 229, 255, 0.55)' : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = i % 4 === 0 ? 3.5 : 2.0;
    ctx.stroke();

    // Outer plate beveled inner highlight + micro-rivets at MEDIUM+ detail
    if (microDetailLevel >= 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR - 18, a0 + 0.015, a1 - 0.015);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, rOuterMin + 17, a0 + 0.015, a1 - 0.015);
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.58)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Diamond telemetry glyph in each outer plate
    const aMid = (a0 + a1) * 0.5;
    const rGlyph = (rOuterMin + maxR) * 0.5;
    const gx = cx + Math.cos(aMid) * rGlyph;
    const gy = cy + Math.sin(aMid) * rGlyph;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(aMid + Math.PI / 4);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-9, -9, 18, 18);
    if (microDetailLevel >= 2) {
      ctx.fillStyle = i % 4 === 0 ? 'rgba(0, 229, 255, 0.72)' : 'rgba(56, 189, 248, 0.32)';
      ctx.fillRect(-3.5, -3.5, 7, 7);
    }
    ctx.restore();

    // Turret bay stencils every 4th outer plate (8 bays total)
    if (microDetailLevel >= 1 && i % 4 === 0) {
      const bayIndex = Math.floor(i / 4) + 1;
      const rLabel = maxR - 54;
      const lx = cx + Math.cos(aMid) * rLabel;
      const ly = cy + Math.sin(aMid) * rLabel;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(aMid + Math.PI / 2);
      ctx.font = '700 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(125, 211, 252, 0.56)';
      ctx.fillText(`BAY-0${bayIndex}`, 0, 0);
      ctx.restore();
    }
  }

  // Degree calibration ticks along the outer perimeter
  if (microDetailLevel >= 2) {
    for (let t = 0; t < 128; t++) {
      const a = (t / 128) * Math.PI * 2;
      const isMajor = t % 8 === 0;
      const r0 = maxR - (isMajor ? 28 : 18);
      const r1 = maxR - 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = isMajor ? 'rgba(0, 229, 255, 0.55)' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = isMajor ? 2.5 : 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Glowing cyan trench channel between Outer Ring and Middle Ring (r = 70.2..72)
  ctx.beginPath();
  ctx.arc(cx, cy, rOuterMin, 0, Math.PI * 2);
  ctx.arc(cx, cy, rMidMax, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.fillStyle = '#00E5FF';
  ctx.fill();
  if (microDetailLevel >= 1) {
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuterMin, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rMidMax, 0, Math.PI * 2);
    ctx.stroke();
  }

  // =========================================================================
  // 2. MIDDLE RING (r = 38..70.2) — Segmented Metallic Tech-Grid & Hex Conduits
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rMidMax, 0, Math.PI * 2);
  ctx.arc(cx, cy, rMidMin, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.clip();

  const midGrad = ctx.createRadialGradient(cx, cy, rMidMin, cx, cy, rMidMax);
  midGrad.addColorStop(0, '#141b2d');
  midGrad.addColorStop(0.5, '#192236');
  midGrad.addColorStop(1, '#101726');
  ctx.fillStyle = midGrad;
  ctx.fillRect(0, 0, size, size);

  // Orthogonal dark metallic tile grid with beveled armor seams & subtle PCB sub-traces
  const tileStep = 64;
  for (let y = 0; y < size; y += tileStep) {
    for (let x = 0; x < size; x += tileStep) {
      const ix = x / tileStep;
      const iy = y / tileStep;
      const alt = (ix + iy) % 2 === 0;
      ctx.fillStyle = alt ? '#1a243b' : '#131b2c';
      ctx.fillRect(x + 3, y + 3, tileStep - 6, tileStep - 6);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, tileStep - 6, tileStep - 6);

      // Machined bevel highlight & shadow on MEDIUM+ detail
      if (microDetailLevel >= 1) {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 5, y + tileStep - 5);
        ctx.lineTo(x + 5, y + 5);
        ctx.lineTo(x + tileStep - 5, y + 5);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(2, 6, 23, 0.52)';
        ctx.beginPath();
        ctx.moveTo(x + tileStep - 5, y + 5);
        ctx.lineTo(x + tileStep - 5, y + tileStep - 5);
        ctx.lineTo(x + 5, y + tileStep - 5);
        ctx.stroke();
      }

      // Corner micro-rivets
      ctx.fillStyle = 'rgba(0, 229, 255, 0.45)';
      ctx.fillRect(x + 7, y + 7, 4, 4);
      ctx.fillRect(x + tileStep - 11, y + tileStep - 11, 4, 4);

      if (microDetailLevel >= 2 && (ix * 7 + iy * 11) % 3 === 0) {
        // Fine PCB conduit trace inside selected deck plates
        ctx.strokeStyle = (ix + iy) % 4 === 0 ? 'rgba(0, 229, 255, 0.34)' : 'rgba(255, 158, 27, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 12, y + tileStep * 0.5);
        ctx.lineTo(x + tileStep * 0.45, y + tileStep * 0.5);
        ctx.lineTo(x + tileStep * 0.6, y + tileStep * 0.35);
        ctx.lineTo(x + tileStep - 12, y + tileStep * 0.35);
        ctx.stroke();
      }
      if (microDetailLevel >= 3) {
        // Recessed ventilation louver slots on alternating plates
        ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
        ctx.fillRect(x + 16, y + tileStep - 13, tileStep - 32, 3);
      }
    }
  }

  // Dual concentric glowing circuit tracks
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.54)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, (rMidMin + rMidMax) * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  if (microDetailLevel >= 1) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rMidMin + (rMidMax - rMidMin) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rMidMin + (rMidMax - rMidMin) * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rMidMin, cy + Math.sin(a) * rMidMin);
    ctx.lineTo(cx + Math.cos(a) * rMidMax, cy + Math.sin(a) * rMidMax);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(0, 229, 255, 0.55)' : 'rgba(255, 145, 0, 0.38)';
    ctx.lineWidth = i % 2 === 0 ? 3.5 : 2.0;
    ctx.stroke();
  }
  ctx.restore();

  // Glowing crimson/magenta-red danger border ring between Middle Ring and Inner Ring
  ctx.beginPath();
  ctx.arc(cx, cy, rMidMin, 0, Math.PI * 2);
  ctx.arc(cx, cy, rInnerMax, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.fillStyle = '#FF2E63';
  ctx.fill();

  // Industrial hazard chevrons along the crimson danger border at MEDIUM+
  if (microDetailLevel >= 1) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rMidMin - 1, 0, Math.PI * 2);
    ctx.arc(cx, cy, rInnerMax + 1, 0, Math.PI * 2, true);
    ctx.closePath();
    ctx.clip();
    const chevrons = 48;
    ctx.strokeStyle = 'rgba(15, 6, 18, 0.55)';
    ctx.lineWidth = 5;
    for (let i = 0; i < chevrons; i++) {
      const a = (i / chevrons) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (rInnerMax - 4), cy + Math.sin(a) * (rInnerMax - 4));
      ctx.lineTo(cx + Math.cos(a + 0.04) * (rMidMin + 4), cy + Math.sin(a + 0.04) * (rMidMin + 4));
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // 3. INNER RING (r = 14..36.4) — High-Danger Swirled Containment Ring
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rInnerMax, 0, Math.PI * 2);
  ctx.arc(cx, cy, rInnerMin, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.clip();

  const innerGrad = ctx.createRadialGradient(cx, cy, rInnerMin, cx, cy, rInnerMax);
  innerGrad.addColorStop(0, '#121324');
  innerGrad.addColorStop(0.7, '#1c162d');
  innerGrad.addColorStop(1, '#2a1428');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(0, 0, size, size);

  // Spiral turbine blades engraving inside the inner ring with recessed dark bevel & glowing plasma trim
  const bladeCount = 12;
  for (let i = 0; i < bladeCount; i++) {
    const baseA = (i / bladeCount) * Math.PI * 2;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) {
      const t = s / 24;
      const r = rInnerMin + t * (rInnerMax - rInnerMin);
      const a = baseA + t * 0.65;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (microDetailLevel >= 1) {
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.lineWidth = 11;
      ctx.stroke();
    }
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(0, 229, 255, 0.48)' : 'rgba(255, 46, 99, 0.54)';
    ctx.lineWidth = 5.5;
    ctx.stroke();
  }

  // Concentric calibration rings inside the turbine bay
  if (microDetailLevel >= 2) {
    ctx.strokeStyle = 'rgba(255, 46, 99, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, (rInnerMin + rInnerMax) * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // =========================================================================
  // 4. CENTRAL ENERGY CORE SOCKET (r = 0..14)
  // =========================================================================
  const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rInnerMin);
  coreGrad.addColorStop(0, '#E0F2FE');
  coreGrad.addColorStop(0.45, '#00E5FF');
  coreGrad.addColorStop(0.85, '#0284C7');
  coreGrad.addColorStop(1, '#08142c');
  ctx.beginPath();
  ctx.arc(cx, cy, rInnerMin, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  if (microDetailLevel >= 1) {
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, rInnerMin * 0.65, 0, Math.PI * 2);
    ctx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = Math.max(1, maxAnisotropy);
  colorMap.needsUpdate = true;

  // =========================================================================
  // 5. LINEAR ROUGHNESS MAP (calibrated metallic plates vs matte seams vs glossy channels)
  // =========================================================================
  const rCanvas = document.createElement('canvas');
  rCanvas.width = roughnessSize;
  rCanvas.height = roughnessSize;
  const rCtx = rCanvas.getContext('2d')!;
  const rScale = roughnessSize / size;
  rCtx.scale(rScale, rScale);

  rCtx.fillStyle = '#aeb8c6';
  rCtx.fillRect(0, 0, size, size);

  // Glossy energy channels & core socket (low roughness = dark value)
  rCtx.strokeStyle = '#38404d';
  rCtx.lineWidth = 18;
  rCtx.beginPath();
  rCtx.arc(cx, cy, (rOuterMin + rMidMax) * 0.5, 0, Math.PI * 2);
  rCtx.stroke();
  rCtx.beginPath();
  rCtx.arc(cx, cy, (rMidMin + rInnerMax) * 0.5, 0, Math.PI * 2);
  rCtx.stroke();

  // Middle-ring alternating metallic plate roughness + matte panel seams
  rCtx.save();
  rCtx.beginPath();
  rCtx.arc(cx, cy, rMidMax, 0, Math.PI * 2);
  rCtx.arc(cx, cy, rMidMin, 0, Math.PI * 2, true);
  rCtx.closePath();
  rCtx.clip();
  for (let y = 0; y < size; y += tileStep) {
    for (let x = 0; x < size; x += tileStep) {
      const alt = ((x / tileStep) + (y / tileStep)) % 2 === 0;
      rCtx.fillStyle = alt ? '#8894a6' : '#a4b0c2';
      rCtx.fillRect(x + 4, y + 4, tileStep - 8, tileStep - 8);
      rCtx.strokeStyle = '#dce2ec';
      rCtx.lineWidth = 3;
      rCtx.strokeRect(x + 2, y + 2, tileStep - 4, tileStep - 4);
    }
  }
  rCtx.restore();

  // Outer-ring radial armor plate contrast
  rCtx.strokeStyle = '#d4dce8';
  rCtx.lineWidth = 4;
  for (let i = 0; i < outerSegments; i++) {
    const a = (i / outerSegments) * Math.PI * 2;
    rCtx.beginPath();
    rCtx.moveTo(cx + Math.cos(a) * rOuterMin, cy + Math.sin(a) * rOuterMin);
    rCtx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    rCtx.stroke();
  }

  // Polished central reactor moat
  rCtx.fillStyle = '#343c48';
  rCtx.beginPath();
  rCtx.arc(cx, cy, rInnerMin, 0, Math.PI * 2);
  rCtx.fill();

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = Math.max(1, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  // =========================================================================
  // 6. LINEAR BUMP HEIGHT MAP (HIGH / ULTRA tiers only)
  // =========================================================================
  let bumpMap: THREE.CanvasTexture | null = null;
  if (bumpSize > 0) {
    const bCanvas = document.createElement('canvas');
    bCanvas.width = bumpSize;
    bCanvas.height = bumpSize;
    const bCtx = bCanvas.getContext('2d')!;
    const bScale = bumpSize / size;
    bCtx.scale(bScale, bScale);

    // Mid-gray neutral deck elevation
    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);

    // Outer ring raised armor plates & recessed radial joints
    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 6;
    for (let i = 0; i < outerSegments; i++) {
      const a0 = (i / outerSegments) * Math.PI * 2;
      const a1 = ((i + 1) / outerSegments) * Math.PI * 2;
      bCtx.beginPath();
      bCtx.arc(cx, cy, maxR - 12, a0 + 0.008, a1 - 0.008);
      bCtx.arc(cx, cy, rOuterMin + 10, a1 - 0.008, a0 + 0.008, true);
      bCtx.closePath();
      bCtx.fillStyle = i % 2 === 0 ? '#a4a4a4' : '#949494';
      bCtx.fill();
      bCtx.stroke();
    }

    // Middle ring beveled armor tiles & recessed grid channels
    bCtx.save();
    bCtx.beginPath();
    bCtx.arc(cx, cy, rMidMax, 0, Math.PI * 2);
    bCtx.arc(cx, cy, rMidMin, 0, Math.PI * 2, true);
    bCtx.closePath();
    bCtx.clip();
    for (let y = 0; y < size; y += tileStep) {
      for (let x = 0; x < size; x += tileStep) {
        bCtx.fillStyle = '#a2a2a2';
        bCtx.fillRect(x + 5, y + 5, tileStep - 10, tileStep - 10);
        bCtx.strokeStyle = '#242424';
        bCtx.lineWidth = 5;
        bCtx.strokeRect(x + 2, y + 2, tileStep - 4, tileStep - 4);
        // Raised rivets
        bCtx.fillStyle = '#e0e0e0';
        bCtx.fillRect(x + 7, y + 7, 4, 4);
        bCtx.fillRect(x + tileStep - 11, y + tileStep - 11, 4, 4);
      }
    }
    bCtx.restore();

    // Recessed glowing ring channels (deep trenches)
    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 14;
    bCtx.beginPath();
    bCtx.arc(cx, cy, (rOuterMin + rMidMax) * 0.5, 0, Math.PI * 2);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.arc(cx, cy, (rMidMin + rInnerMax) * 0.5, 0, Math.PI * 2);
    bCtx.stroke();

    // Raised metallic flange lips bordering channels
    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.arc(cx, cy, rOuterMin + 3, 0, Math.PI * 2);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.arc(cx, cy, rMidMin + 3, 0, Math.PI * 2);
    bCtx.stroke();

    // Inner ring spiral turbine relief grooves
    bCtx.strokeStyle = '#222222';
    bCtx.lineWidth = 10;
    for (let i = 0; i < bladeCount; i++) {
      const baseA = (i / bladeCount) * Math.PI * 2;
      bCtx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const r = rInnerMin + t * (rInnerMax - rInnerMin);
        const a = baseA + t * 0.65;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (s === 0) bCtx.moveTo(px, py);
        else bCtx.lineTo(px, py);
      }
      bCtx.stroke();
    }

    bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.anisotropy = Math.max(1, maxAnisotropy);
    bumpMap.needsUpdate = true;
  }

  return { colorMap, roughnessMap, bumpMap };
}

/**
 * Generates the deep cyberpunk circuit-canyon abyss texture far below the suspended platform
 * (inspired by the glowing red/orange/cyan recessed circuit abyss in image_17e60ec0.png).
 */
function createAbyssCircuitVoidTexture(
  textureSize: 256 | 512 | 1024 = 1024
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d')!;
  if (textureSize !== size) {
    ctx.scale(textureSize / size, textureSize / size);
  }

  ctx.fillStyle = '#02040a';
  ctx.fillRect(0, 0, size, size);

  // Subtle circuit blocks & glowing red/orange/cyan motherboard traces in the deep void
  let seed = 9001;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const r = nextRand();
      if (r < 0.34) continue;
      const isCyan = r > 0.84;
      ctx.strokeStyle = isCyan
        ? 'rgba(0, 229, 255, 0.35)'
        : r > 0.6
        ? 'rgba(255, 69, 0, 0.44)'
        : 'rgba(225, 29, 72, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 4);
      if (nextRand() > 0.5) {
        ctx.lineTo(x + step - 4, y + 4);
        ctx.lineTo(x + step - 4, y + step - 4);
      } else {
        ctx.lineTo(x + 4, y + step - 4);
        ctx.lineTo(x + step - 4, y + step - 4);
      }
      ctx.stroke();

      if (nextRand() > 0.72) {
        ctx.fillStyle = isCyan ? '#00E5FF' : '#FF4500';
        ctx.fillRect(x + step * 0.5 - 2, y + step * 0.5 - 2, 4, 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds one of the 8 Perimeter Laser Emitter Turret Towers mounted around the Outer Ring rim
 * (composite 8-part 3D Group inspired directly by image_df76e9f6.png).
 */
function buildPerimeterLaserTurret(
   pedestalMat: THREE.Material,
  trimMat: THREE.Material,
  finMat: THREE.Material,
  disposables: { dispose(): void }[]
): TurretRig {
  const root = new THREE.Group();

  // 1. Armored hexagonal/cylindrical turret base socket
  const baseGeo = new THREE.CylinderGeometry(3.4, 4.2, 2.2, 8);
  const baseMesh = new THREE.Mesh(baseGeo, pedestalMat);
  baseMesh.position.y = 1.1;
  root.add(baseMesh);

  const collarGeo = new THREE.CylinderGeometry(2.7, 3.1, 1.2, 8);
  const collarMesh = new THREE.Mesh(collarGeo, trimMat);
  collarMesh.position.y = 2.6;
  root.add(collarMesh);

  // 2. Rotating Turret Head with glowing green/cyan plasma condenser & twin winged fins
  const head = new THREE.Group();
  head.position.y = 4.2;
  root.add(head);

  const coreOrbGeo = new THREE.SphereGeometry(1.45, 16, 12);
  const coreOrbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.2, 1.8, 1.55),
    toneMapped: false,
  });
  const coreOrb = new THREE.Mesh(coreOrbGeo, coreOrbMat);
  head.add(coreOrb);

  // Twin angled emitter fins (silhouette from image_df76e9f6.png)
  const finGeo = new THREE.BoxGeometry(0.65, 3.8, 2.2);
  const leftFin = new THREE.Mesh(finGeo, finMat);
  leftFin.position.set(-1.75, 0.9, 0);
  leftFin.rotation.z = 0.28;
  const rightFin = new THREE.Mesh(finGeo, finMat);
  rightFin.position.set(1.75, 0.9, 0);
  rightFin.rotation.z = -0.28;
  head.add(leftFin, rightFin);

  // Forward laser barrel lens
  const barrelGeo = new THREE.CylinderGeometry(0.45, 0.65, 2.4, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeo, trimMat);
  barrelMesh.position.set(0, 0.1, 1.6);
  head.add(barrelMesh);

  // 3. Floating Orbital Energy Ring around turret
  const haloGeo = new THREE.TorusGeometry(3.1, 0.11, 8, 32);
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.15, 1.55, 1.95),
    toneMapped: false,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.rotation.x = Math.PI / 2 + 0.22;
  haloRing.position.y = 3.8;
  root.add(haloRing);

  disposables.push(baseGeo, collarGeo, coreOrbGeo, coreOrbMat, finGeo, barrelGeo, haloGeo, haloMat);

  return { root, head, coreOrbMat, haloRing };
}

/**
 * Builds one of the 4 Middle-Ring Cross-Laser Sub-Turret Nodes (matching image_17e60ec0.png).
 */
function buildSubTurretNode(
  bodyMat: THREE.Material,
  goldTrimMat: THREE.Material,
  disposables: { dispose(): void }[]
): THREE.Group {
  const group = new THREE.Group();

  // X-shaped 4-way armored emitter housing
  const crossArmGeo = new THREE.BoxGeometry(5.6, 0.72, 1.65);
  const armA = new THREE.Mesh(crossArmGeo, bodyMat);
  armA.position.y = 0.36;
  armA.rotation.y = Math.PI * 0.25;
  const armB = new THREE.Mesh(crossArmGeo, bodyMat);
  armB.position.y = 0.36;
  armB.rotation.y = -Math.PI * 0.25;
  group.add(armA, armB);

  const trimGeo = new THREE.CylinderGeometry(1.75, 2.05, 0.92, 8);
  const trimMesh = new THREE.Mesh(trimGeo, goldTrimMat);
  trimMesh.position.y = 0.55;
  group.add(trimMesh);

  const domeGeo = new THREE.SphereGeometry(1.15, 14, 10);
  const domeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.16, 1.5, 2.0),
    toneMapped: false,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.y = 1.15;
  group.add(dome);

  disposables.push(crossArmGeo, trimGeo, domeGeo, domeMat);
  return group;
}

export class EnergyCoreLaserArena3D {
  readonly root: THREE.Group;

  private readonly disposables: { dispose(): void }[] = [];
  private readonly hardwareMaxAnisotropy: number;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly keyTarget: THREE.Object3D;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly corePointLight: THREE.PointLight;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private floorTextures: EnergyCoreFloorTextures;
  private readonly microDetailTex: THREE.CanvasTexture;
  private readonly microDetailMat: THREE.MeshBasicMaterial;
  private readonly microDetailMesh: THREE.Mesh;
  private currentFloorTexSize: 512 | 1024 | 2048;
  private currentFloorRoughSize: 256 | 512 | 1024;
  private currentFloorBumpSize: 0 | 512 | 1024;
  private currentFloorMicroLevel: 0 | 1 | 2 | 3;
  private currentShadowMapSize = 1024;
  private envAnimRate = 1.0;
  private envFrameTick = 0;

  // Animated Central Energy Core Reactor components
  private readonly coreSphere: THREE.Mesh;
  private readonly gimbalRings: THREE.Mesh[] = [];
  private readonly stabilizerPods: THREE.Group;
  private readonly innerDangerTorus: THREE.Mesh;
  private readonly middleChannelTorus: THREE.Mesh;
  private readonly underVoidRings: THREE.Mesh[] = [];

  // 8 Perimeter Laser Emitter Turrets & 4 Middle-Ring Sub-Turrets
  private readonly perimeterTurrets: TurretRig[] = [];
  private readonly subTurrets: THREE.Group[] = [];

  // Pre-allocated pool of 16 3D Volumetric Laser Beam visuals
  private readonly laserSlots: LaserBeamVisualSlot[] = [];
  private readonly scratchColor = new THREE.Color();
  private shadowsActive = false;

  constructor(
    scene: THREE.Scene,
    isSoftwareGl: boolean,
    hardwareMaxAnisotropy: number,
    initialTextureSize: 512 | 1024 | 2048 = 2048,
    initialMicroDetailLevel: 0 | 1 | 2 | 3 = 2,
    initialBumpSize: 0 | 512 | 1024 = 512
  ) {
    this.hardwareMaxAnisotropy = Math.max(1, hardwareMaxAnisotropy);
    this.currentFloorTexSize = initialTextureSize;
    this.currentFloorRoughSize = initialTextureSize >= 2048 ? 1024 : initialTextureSize >= 1024 ? 512 : 256;
    this.currentFloorBumpSize = initialBumpSize;
    this.currentFloorMicroLevel = initialMicroDetailLevel;
    const textureSize = initialTextureSize;

    this.root = new THREE.Group();
    this.root.name = 'EnergyCoreLaserArena3D';
    this.root.visible = false; // Enabled exclusively when WorldEnvironmentTheme === 'ENERGY_CORE'
    scene.add(this.root);

    // =========================================================================
    // 1. DEDICATED LIGHTING FOR ENERGY CORE CONTAINMENT PLATFORM
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x050816, 1.25);
    hemiLight.position.set(0, 90, 0);
    this.root.add(hemiLight);

    this.keyTarget = new THREE.Object3D();
    this.root.add(this.keyTarget);

    this.keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.2);
    this.keyLight.position.set(36, 74, 42);
    this.keyLight.target = this.keyTarget;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 210;
    const d = 64;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.castShadow = !isSoftwareGl;
    this.shadowsActive = !isSoftwareGl;
    this.root.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x00e5ff, 0.95);
    this.rimLight.position.set(-68, 42, -74);
    this.root.add(this.rimLight);

    this.corePointLight = new THREE.PointLight(0x00e5ff, isSoftwareGl ? 0 : 52, 95, 1.35);
    this.corePointLight.position.set(0, 9.5, 0);
    this.corePointLight.visible = !isSoftwareGl;
    this.root.add(this.corePointLight);

    // =========================================================================
    // 2. DEEP CYBER-VOID CIRCUIT ABYSS & SUSPENDED UNDERSIDE ARCHITECTURE
    // =========================================================================
    const abyssSize: 256 | 512 | 1024 =
      textureSize >= 2048 ? 1024 : textureSize >= 1024 ? 512 : 256;
    const abyssTex = createAbyssCircuitVoidTexture(abyssSize);
    this.disposables.push(abyssTex);

    const abyssGeo = new THREE.CircleGeometry(360, 64);
    const abyssMat = new THREE.MeshBasicMaterial({
      map: abyssTex,
      color: 0xffffff,
    });
    const abyssMesh = new THREE.Mesh(abyssGeo, abyssMat);
    abyssMesh.rotation.x = -Math.PI / 2;
    abyssMesh.position.y = -26;
    this.root.add(abyssMesh);
    this.disposables.push(abyssGeo, abyssMat);

    // Underside structural containment hull & glowing void rings so platform clearly floats in space
    const underHullGeo = new THREE.CylinderGeometry(
      ENERGY_CORE_ARENA_RADIUS - 1,
      ENERGY_CORE_ARENA_RADIUS - 18,
      5.5,
      48,
      1,
      true
    );
    const underHullMat = new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      roughness: 0.5,
      metalness: 0.78,
      side: THREE.DoubleSide,
    });
    const underHull = new THREE.Mesh(underHullGeo, underHullMat);
    underHull.position.y = -2.8;
    this.root.add(underHull);
    this.disposables.push(underHullGeo, underHullMat);

    for (let i = 0; i < 2; i++) {
      const vrGeo = new THREE.TorusGeometry(ENERGY_CORE_ARENA_RADIUS - 8 - i * 24, 0.45, 8, 64);
      const vrMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? new THREE.Color(0.15, 1.35, 1.95) : new THREE.Color(1.75, 0.25, 0.45),
        toneMapped: false,
      });
      const vrMesh = new THREE.Mesh(vrGeo, vrMat);
      vrMesh.rotation.x = Math.PI / 2;
      vrMesh.position.y = -5.6 - i * 5.2;
      this.root.add(vrMesh);
      this.underVoidRings.push(vrMesh);
      this.disposables.push(vrGeo, vrMat);
    }

    // =========================================================================
    // 3. NEW MULTI-RING CONTAINMENT PLATFORM (r = 0..110)
    // =========================================================================
    const initialAniso = Math.min(this.hardwareMaxAnisotropy, isSoftwareGl ? 1 : 8);
    this.floorTextures = createEnergyCorePlatformTextures(
      initialAniso,
      this.currentFloorTexSize,
      this.currentFloorRoughSize,
      this.currentFloorBumpSize,
      this.currentFloorMicroLevel
    );

    const floorGeo = new THREE.CircleGeometry(ENERGY_CORE_ARENA_RADIUS, 96);
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTextures.colorMap,
      roughnessMap: this.floorTextures.roughnessMap,
      bumpMap: this.floorTextures.bumpMap,
      bumpScale: this.floorTextures.bumpMap ? (this.currentFloorMicroLevel >= 3 ? 0.34 : 0.22) : 0,
      roughness: 0.86,
      metalness: 0.24,
      envMapIntensity: 0.48,
    });
    const floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = !isSoftwareGl;
    this.root.add(floorMesh);
    this.disposables.push(floorGeo, this.floorMat);

    // Close-up tiled titanium micro-plate detail overlay (active at HIGH / ULTRA floor detail)
    this.microDetailTex = createEnergyCoreMicroDetailTexture(initialAniso);
    const microGeo = new THREE.CircleGeometry(ENERGY_CORE_ARENA_RADIUS - 0.35, 96);
    this.microDetailMat = new THREE.MeshBasicMaterial({
      map: this.microDetailTex,
      transparent: true,
      opacity: this.currentFloorMicroLevel >= 3 ? 0.34 : 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.microDetailMesh = new THREE.Mesh(microGeo, this.microDetailMat);
    this.microDetailMesh.rotation.x = -Math.PI / 2;
    this.microDetailMesh.position.y = 0.015;
    this.microDetailMesh.visible = this.currentFloorMicroLevel >= 2;
    this.root.add(this.microDetailMesh);
    this.disposables.push(this.microDetailTex, microGeo, this.microDetailMat);

    // 3a. Outer Ring Perimeter Curb & Glowing Cyan Containment Rim (r = 110)
    const outerRimArmorGeo = new THREE.TorusGeometry(ENERGY_CORE_ARENA_RADIUS + 0.4, 1.05, 10, 64);
    const outerRimArmorMat = new THREE.MeshStandardMaterial({
      color: 0x131d36,
      roughness: 0.35,
      metalness: 0.82,
    });
    const outerRimArmor = new THREE.Mesh(outerRimArmorGeo, outerRimArmorMat);
    outerRimArmor.rotation.x = Math.PI / 2;
    outerRimArmor.position.y = 0.45;
    this.root.add(outerRimArmor);

    const outerNeonGeo = new THREE.TorusGeometry(ENERGY_CORE_ARENA_RADIUS - 0.15, 0.32, 8, 80);
    const outerNeonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.18, 1.55, 2.1),
      toneMapped: false,
    });
    const outerNeon = new THREE.Mesh(outerNeonGeo, outerNeonMat);
    outerNeon.rotation.x = Math.PI / 2;
    outerNeon.position.y = 1.08;
    this.root.add(outerNeon);
    this.disposables.push(outerRimArmorGeo, outerRimArmorMat, outerNeonGeo, outerNeonMat);

    // 3b. Glowing Cyan Energy Channel Ring between Outer Ring & Middle Ring (r = 71.2)
    const midChannelGeo = new THREE.TorusGeometry(ENERGY_CORE_OUTER_RING_MIN - 0.8, 0.28, 8, 80);
    const midChannelMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.15, 1.55, 2.05),
      toneMapped: false,
    });
    this.middleChannelTorus = new THREE.Mesh(midChannelGeo, midChannelMat);
    this.middleChannelTorus.rotation.x = Math.PI / 2;
    this.middleChannelTorus.position.y = 0.05;
    this.root.add(this.middleChannelTorus);
    this.disposables.push(midChannelGeo, midChannelMat);

    // 3c. Iconic Glowing Crimson-Red Inner Danger Ring Border (r = 37.2, matching image_df76e9f6.png)
    const innerDangerGeo = new THREE.TorusGeometry(ENERGY_CORE_MIDDLE_RING_MIN - 0.8, 0.34, 10, 72);
    const innerDangerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.1, 0.22, 0.48),
      toneMapped: false,
    });
    this.innerDangerTorus = new THREE.Mesh(innerDangerGeo, innerDangerMat);
    this.innerDangerTorus.rotation.x = Math.PI / 2;
    this.innerDangerTorus.position.y = 0.06;
    this.root.add(this.innerDangerTorus);
    this.disposables.push(innerDangerGeo, innerDangerMat);

    // 3d. Core Perimeter Cyan Ring (r = 14)
    const coreRingGeo = new THREE.TorusGeometry(ENERGY_CORE_INNER_RING_MIN, 0.24, 8, 56);
    const coreRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 1.75, 2.15),
      toneMapped: false,
    });
    const coreRing = new THREE.Mesh(coreRingGeo, coreRingMat);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.y = 0.07;
    this.root.add(coreRing);
    this.disposables.push(coreRingGeo, coreRingMat);

    // =========================================================================
    // 4. CENTRAL ENERGY CORE REACTOR (Suspended Holographic Sphere & Gyroscope Rings)
    // =========================================================================
    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x16223d,
      roughness: 0.32,
      metalness: 0.84,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00a8cc,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.4,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x243456,
      roughness: 0.28,
      metalness: 0.78,
    });
    this.disposables.push(socketMat, trimMat, finMat);

    // Reactor pedestal socket (r = 8.2, low beveled base)
    const pedestalGeo = new THREE.CylinderGeometry(
      ENERGY_CORE_PEDESTAL_RADIUS - 0.9,
      ENERGY_CORE_PEDESTAL_RADIUS,
      1.6,
      16
    );
    const pedestalMesh = new THREE.Mesh(pedestalGeo, socketMat);
    pedestalMesh.position.y = 0.8;
    this.root.add(pedestalMesh);

    const pedestalCapGeo = new THREE.CylinderGeometry(
      ENERGY_CORE_PEDESTAL_RADIUS - 2.2,
      ENERGY_CORE_PEDESTAL_RADIUS - 1.2,
      0.7,
      16
    );
    const pedestalCap = new THREE.Mesh(pedestalCapGeo, trimMat);
    pedestalCap.position.y = 1.95;
    this.root.add(pedestalCap);
    this.disposables.push(pedestalGeo, pedestalCapGeo);

    // Suspended Plasma Energy Core Sphere (y = 8.2)
    const coreSphereGeo = new THREE.SphereGeometry(3.5, 24, 18);
    const coreSphereMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 1.75, 2.25),
      toneMapped: false,
    });
    this.coreSphere = new THREE.Mesh(coreSphereGeo, coreSphereMat);
    this.coreSphere.position.y = 8.2;
    this.root.add(this.coreSphere);
    this.disposables.push(coreSphereGeo, coreSphereMat);

    // 3 Counter-Rotating Gyroscope Holographic Rings around the Central Core
    const ringRadii = [5.0, 6.6, 8.2];
    for (let i = 0; i < ringRadii.length; i++) {
      const gGeo = new THREE.TorusGeometry(ringRadii[i], 0.18, 10, 48);
      const gMat = new THREE.MeshBasicMaterial({
        color:
          i === 1
            ? new THREE.Color(0.2, 1.95, 1.65)
            : new THREE.Color(0.18, 1.55, 2.2),
        toneMapped: false,
      });
      const gMesh = new THREE.Mesh(gGeo, gMat);
      gMesh.position.y = 8.2;
      this.root.add(gMesh);
      this.gimbalRings.push(gMesh);
      this.disposables.push(gGeo, gMat);
    }

    // Vertical Energy Conduit Beam rising from Central Reactor into the sky
    const beamColGeo = new THREE.CylinderGeometry(1.1, 1.85, 58, 16, 1, true);
    const beamColMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.16, 1.45, 2.05),
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const beamCol = new THREE.Mesh(beamColGeo, beamColMat);
    beamCol.position.y = 30;
    this.root.add(beamCol);
    this.disposables.push(beamColGeo, beamColMat);

    // 6 Floating Mechanical Stabilizer Pods orbiting the Central Reactor
    this.stabilizerPods = new THREE.Group();
    this.stabilizerPods.position.y = 5.5;
    this.root.add(this.stabilizerPods);
    const podGeo = new THREE.OctahedronGeometry(0.95, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pod = new THREE.Mesh(podGeo, trimMat);
      pod.position.set(Math.cos(a) * 9.8, 0, Math.sin(a) * 9.8);
      this.stabilizerPods.add(pod);
    }
    this.disposables.push(podGeo);

    // =========================================================================
    // 5. 8 PERIMETER LASER EMITTER TURRETS & 4 MIDDLE-RING CROSS TURRET NODES
    // =========================================================================
    for (let i = 0; i < PERIMETER_TURRET_COUNT; i++) {
      const angle = (i / PERIMETER_TURRET_COUNT) * Math.PI * 2;
      const tx = Math.cos(angle) * PERIMETER_TURRET_RADIUS;
      const tz = Math.sin(angle) * PERIMETER_TURRET_RADIUS;
      const turret = buildPerimeterLaserTurret(socketMat, trimMat, finMat, this.disposables);
      turret.root.position.set(tx, 0, tz);
      // Aim turret inward toward the Central Energy Core
      turret.root.rotation.y = Math.atan2(-tx, -tz);
      this.root.add(turret.root);
      this.perimeterTurrets.push(turret);
    }

    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.7,
    });
    this.disposables.push(goldTrimMat);

    for (let i = 0; i < SUB_TURRET_POSITIONS.length; i++) {
      const pos = SUB_TURRET_POSITIONS[i];
      const subNode = buildSubTurretNode(socketMat, goldTrimMat, this.disposables);
      subNode.position.set(pos.x, 0, pos.z);
      this.root.add(subNode);
      this.subTurrets.push(subNode);
    }

    // =========================================================================
    // 6. PRE-ALLOCATED 3D VOLUMETRIC LASER BEAM VISUAL POOL (MAX_LASER_VISUALS)
    // =========================================================================
    // Unit-length cylinder along Z axis (0..1) so scaling Z by beam length stretches cleanly from (x1,z1) to (x2,z2)
    const unitCoreGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 10, 1, false);
    unitCoreGeo.rotateX(Math.PI / 2);
    unitCoreGeo.translate(0, 0, 0.5);

    const unitSheathGeo = new THREE.CylinderGeometry(0.66, 0.66, 1, 12, 1, false);
    unitSheathGeo.rotateX(Math.PI / 2);
    unitSheathGeo.translate(0, 0, 0.5);

    const unitFloorStripGeo = new THREE.PlaneGeometry(1.5, 1);
    unitFloorStripGeo.rotateX(-Math.PI / 2);
    unitFloorStripGeo.translate(0, 0, 0.5);

    const orbGeo = new THREE.SphereGeometry(0.95, 12, 10);
    this.disposables.push(unitCoreGeo, unitSheathGeo, unitFloorStripGeo, orbGeo);

    for (let i = 0; i < MAX_LASER_VISUALS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const coreMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.8, 2.2, 2.5),
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      });
      const coreMesh = new THREE.Mesh(unitCoreGeo, coreMat);

      const sheathMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.18, 1.55, 2.2),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const sheathMesh = new THREE.Mesh(unitSheathGeo, sheathMat);

      const floorStripMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.18, 1.55, 2.2),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const floorStripMesh = new THREE.Mesh(unitFloorStripGeo, floorStripMat);

      const muzzleMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.4, 2.0, 2.4),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const muzzleOrb = new THREE.Mesh(orbGeo, muzzleMat);

      const endMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.4, 2.0, 2.4),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const endOrb = new THREE.Mesh(orbGeo, endMat);

      group.add(coreMesh, sheathMesh, floorStripMesh, muzzleOrb, endOrb);
      this.root.add(group);
      this.disposables.push(coreMat, sheathMat, floorStripMat, muzzleMat, endMat);

      this.laserSlots.push({
        group,
        coreMesh,
        coreMat,
        sheathMesh,
        sheathMat,
        floorStripMesh,
        floorStripMat,
        muzzleOrb,
        muzzleMat,
        endOrb,
        endMat,
      });
    }
  }

  applyQuality(settings: QualitySettings, isSoftwareGl: boolean): void {
    this.shadowsActive = settings.shadowsEnabled && !isSoftwareGl;
    this.keyLight.castShadow = this.shadowsActive;
    const desiredShadowSize = this.shadowsActive ? Math.max(512, settings.shadowMapSize ?? 1024) : 0;
    if (desiredShadowSize > 0 && desiredShadowSize !== this.currentShadowMapSize) {
      this.currentShadowMapSize = desiredShadowSize;
      this.keyLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    } else if (!this.shadowsActive && this.keyLight.shadow.map) {
      this.keyLight.shadow.map.dispose();
      this.keyLight.shadow.map = null;
    }
    this.envAnimRate = settings.envAnimRate ?? (settings.preset === 'LOW' ? 0.5 : 1.0);
    this.rimLight.visible = !isSoftwareGl && this.envAnimRate > 0.5;
    this.corePointLight.visible = !isSoftwareGl && settings.envLightCount > 0;

    // Dynamically rebuild / tune Energy Core PBR floor textures when floor detail tier changes
    const targetTexSize = settings.floorTextureSize ?? this.currentFloorTexSize;
    const targetRoughSize = settings.floorRoughnessSize ?? this.currentFloorRoughSize;
    const targetBumpSize = settings.floorBumpSize ?? 0;
    const targetMicroLevel = settings.floorMicroDetailLevel ?? this.currentFloorMicroLevel;
    const targetAniso = Math.min(
      this.hardwareMaxAnisotropy,
      isSoftwareGl ? 1 : settings.floorAnisotropy ?? 8
    );

    if (
      targetTexSize !== this.currentFloorTexSize ||
      targetRoughSize !== this.currentFloorRoughSize ||
      targetBumpSize !== this.currentFloorBumpSize ||
      targetMicroLevel !== this.currentFloorMicroLevel
    ) {
      const nextTextures = createEnergyCorePlatformTextures(
        targetAniso,
        targetTexSize,
        targetRoughSize,
        targetBumpSize,
        targetMicroLevel
      );
      disposeEnergyCoreFloorTextures(this.floorTextures);
      this.floorTextures = nextTextures;
      this.currentFloorTexSize = targetTexSize;
      this.currentFloorRoughSize = targetRoughSize;
      this.currentFloorBumpSize = targetBumpSize;
      this.currentFloorMicroLevel = targetMicroLevel;
      this.floorMat.map = nextTextures.colorMap;
      this.floorMat.roughnessMap = nextTextures.roughnessMap;
      this.floorMat.bumpMap = nextTextures.bumpMap;
    }

    this.floorTextures.colorMap.anisotropy = targetAniso;
    this.floorTextures.colorMap.needsUpdate = true;
    this.floorTextures.roughnessMap.anisotropy = targetAniso;
    this.floorTextures.roughnessMap.needsUpdate = true;
    if (this.floorTextures.bumpMap) {
      this.floorTextures.bumpMap.anisotropy = targetAniso;
      this.floorTextures.bumpMap.needsUpdate = true;
    }
    this.microDetailTex.anisotropy = targetAniso;
    this.microDetailTex.needsUpdate = true;

    const bumpEnabled = Boolean(settings.floorBumpEnabled && this.floorTextures.bumpMap);
    this.floorMat.bumpScale = bumpEnabled ? (settings.floorBumpScale ?? 0.24) : 0;
    this.floorMat.needsUpdate = true;

    this.microDetailMesh.visible = targetMicroLevel >= 2;
    this.microDetailMat.opacity = targetMicroLevel >= 3 ? 0.34 : 0.22;
  }

  update(
    time: number,
    dt: number,
    playerX: number,
    playerZ: number,
    laserSystem?: LaserSurvivalSystemState | null
  ): void {
    if (!this.root.visible) return;

    this.envFrameTick = (this.envFrameTick + 1) & 1023;
    const runEnvAnim =
      this.envAnimRate >= 0.99 ||
      (this.envAnimRate >= 0.45 ? this.envFrameTick % 2 === 0 : this.envFrameTick % 4 === 0);

    // 1. Animate Central Energy Core Sphere & Gyroscope Rings
    if (runEnvAnim) {
      const corePulse = 1 + Math.sin(time * 3.8) * 0.08;
      this.coreSphere.scale.setScalar(corePulse);
      this.coreSphere.position.y = 8.2 + Math.sin(time * 2.1) * 0.35;

      for (let i = 0; i < this.gimbalRings.length; i++) {
        const ring = this.gimbalRings[i];
        ring.position.y = this.coreSphere.position.y;
        ring.rotation.x = time * (0.9 + i * 0.35) * (i % 2 === 0 ? 1 : -1);
        ring.rotation.y = time * (0.65 + i * 0.25);
      }

      this.stabilizerPods.rotation.y = time * 0.65;
      this.stabilizerPods.position.y = 5.5 + Math.sin(time * 2.4) * 0.28;

      for (let i = 0; i < this.underVoidRings.length; i++) {
        this.underVoidRings[i].rotation.z = time * (i === 0 ? 0.18 : -0.14);
      }

      // 2. Animate 8 Perimeter Laser Emitter Turrets & 4 Sub-Turret Nodes
      for (let i = 0; i < this.perimeterTurrets.length; i++) {
        const t = this.perimeterTurrets[i];
        t.haloRing.rotation.z = time * 1.6 + i;
        t.head.position.y = 4.2 + Math.sin(time * 3.0 + i) * 0.16;
      }
      for (let i = 0; i < this.subTurrets.length; i++) {
        this.subTurrets[i].rotation.y = time * 0.75 * (i % 2 === 0 ? 1 : -1);
      }
    }

    if (this.shadowsActive) {
      this.keyTarget.position.set(playerX, 0, playerZ);
      this.keyLight.position.set(playerX + 34, 72, playerZ + 40);
    }

    // 3. Synchronize 3D Volumetric Laser Beams & Warning Trajectories
    const beams: LaserBeamEntity[] = laserSystem ? laserSystem.beams : [];
    const activeCount = Math.min(beams.length, MAX_LASER_VISUALS);

    for (let i = 0; i < MAX_LASER_VISUALS; i++) {
      const slot = this.laserSlots[i];
      if (i >= activeCount) {
        slot.group.visible = false;
        continue;
      }

      const b = beams[i];
      const dx = b.x2 - b.x1;
      const dz = b.z2 - b.z1;
      const len = Math.max(0.5, Math.hypot(dx, dz));
      const yaw = Math.atan2(dx, dz);

      slot.group.visible = true;
      slot.group.position.set(b.x1, 0, b.z1);
      slot.group.rotation.set(0, yaw, 0);

      this.scratchColor.set(b.color);

      if (b.phase === 'WARNING') {
        // Pulsing thin warning sightline + floor warning track before activation
        const warnProgress = Math.max(0, Math.min(1, b.timer / Math.max(0.1, b.warningDuration)));
        const pulse = 0.55 + 0.45 * Math.sin(time * (14 + warnProgress * 18) + b.id);

        slot.coreMesh.position.set(0, b.beamHeight, 0);
        slot.coreMesh.scale.set(0.32, 0.32, len);
        slot.coreMat.color.copy(this.scratchColor).multiplyScalar(1.5);
        slot.coreMat.opacity = (0.35 + warnProgress * 0.45) * pulse;

        slot.sheathMesh.position.set(0, b.beamHeight, 0);
        slot.sheathMesh.scale.set(0.45, 0.45, len);
        slot.sheathMat.color.copy(this.scratchColor);
        slot.sheathMat.opacity = 0.16 * pulse;

        slot.floorStripMesh.position.set(0, 0.04, 0);
        slot.floorStripMesh.scale.set(0.75 + warnProgress * 0.45, 1, len);
        slot.floorStripMat.color.copy(this.scratchColor).multiplyScalar(1.3);
        slot.floorStripMat.opacity = (0.28 + warnProgress * 0.42) * pulse;

        const orbScale = 0.65 + warnProgress * 0.55;
        slot.muzzleOrb.position.set(0, b.beamHeight, 0);
        slot.muzzleOrb.scale.setScalar(orbScale);
        slot.muzzleMat.color.copy(this.scratchColor).multiplyScalar(1.8);
        slot.muzzleMat.opacity = 0.75 * pulse;

        slot.endOrb.position.set(0, b.beamHeight, len);
        slot.endOrb.scale.setScalar(orbScale * 0.85);
        slot.endMat.color.copy(this.scratchColor).multiplyScalar(1.6);
        slot.endMat.opacity = 0.65 * pulse;
      } else if (b.phase === 'ACTIVE') {
        // Full high-intensity volumetric plasma laser beam + bright white-cyan inner core
        const shimmer = 0.92 + 0.08 * Math.sin(time * 28 + b.id * 1.7);

        slot.coreMesh.position.set(0, b.beamHeight, 0);
        slot.coreMesh.scale.set(1.0, 1.0, len);
        slot.coreMat.color.setRGB(1.9, 2.35, 2.6);
        slot.coreMat.opacity = 0.96;

        slot.sheathMesh.position.set(0, b.beamHeight, 0);
        slot.sheathMesh.scale.set(1.15 * shimmer, 1.15 * shimmer, len);
        slot.sheathMat.color.copy(this.scratchColor).multiplyScalar(1.85);
        slot.sheathMat.opacity = 0.66 * shimmer;

        slot.floorStripMesh.position.set(0, 0.04, 0);
        slot.floorStripMesh.scale.set(1.35, 1, len);
        slot.floorStripMat.color.copy(this.scratchColor).multiplyScalar(1.6);
        slot.floorStripMat.opacity = 0.48 * shimmer;

        slot.muzzleOrb.position.set(0, b.beamHeight, 0);
        slot.muzzleOrb.scale.setScalar(1.35 * shimmer);
        slot.muzzleMat.color.copy(this.scratchColor).multiplyScalar(2.2);
        slot.muzzleMat.opacity = 0.92;

        slot.endOrb.position.set(0, b.beamHeight, len);
        slot.endOrb.scale.setScalar(1.2 * shimmer);
        slot.endMat.color.copy(this.scratchColor).multiplyScalar(2.0);
        slot.endMat.opacity = 0.88;
      } else {
        // FADING phase
        const fade = Math.max(0, 1 - b.timer / Math.max(0.05, b.fadeDuration));
        slot.coreMesh.position.set(0, b.beamHeight, 0);
        slot.coreMesh.scale.set(fade, fade, len);
        slot.coreMat.opacity = 0.7 * fade;

        slot.sheathMesh.position.set(0, b.beamHeight, 0);
        slot.sheathMesh.scale.set(fade, fade, len);
        slot.sheathMat.opacity = 0.4 * fade;

        slot.floorStripMesh.position.set(0, 0.04, 0);
        slot.floorStripMesh.scale.set(fade, 1, len);
        slot.floorStripMat.opacity = 0.3 * fade;

        slot.muzzleOrb.scale.setScalar(fade);
        slot.muzzleMat.opacity = 0.6 * fade;
        slot.endOrb.scale.setScalar(fade);
        slot.endMat.opacity = 0.6 * fade;
      }
    }
  }

  dispose(): void {
    disposeEnergyCoreFloorTextures(this.floorTextures);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }
}
