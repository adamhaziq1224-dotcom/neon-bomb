import * as THREE from 'three';
import {
  ARENA_RADIUS,
  CENTRAL_CORE_RADIUS,
  OUTER_RING_INNER_RADIUS,
  SIX_CYBERPUNK_SECTORS,
} from './config';
import { QualitySettings, WorldEnvironmentTheme } from './types';

export interface ArenaWorld3D {
  root: THREE.Group;
  keyLight: THREE.DirectionalLight;
  keyTarget: THREE.Object3D;
  barrierMaterial: THREE.MeshBasicMaterial;
  barrierTexture: THREE.CanvasTexture;
  nexusRing: THREE.Mesh;
  landmarkSpinners: THREE.Object3D[];
  setWorldTheme(theme: WorldEnvironmentTheme): void;
  getWorldTheme(): WorldEnvironmentTheme;
  applyQuality(settings: QualitySettings, isSoftwareGl: boolean): void;
  update(time: number, dt: number, playerX: number, playerZ: number, rainIntensity?: number): void;
  dispose(): void;
}

interface FloorTextureSet {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture | null;
}

function disposeFloorTextureSet(set: FloorTextureSet | undefined): void {
  if (!set) return;
  set.colorMap.dispose();
  set.roughnessMap.dispose();
  set.bumpMap?.dispose();
}

/**
 * Generates a crisp, seamless repeating micro-panel armor texture (brushed titanium grain,
 * beveled sub-seams, micro-rivets, and subtle alignment ticks) overlaid flush over the arena
 * at HIGH/ULTRA floor detail so the floor stays razor-sharp right beneath the robot's feet.
 */
function createFloorMicroDetailTexture(
  anisotropy: number,
  repeatCount: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Subtle brushed-alloy micro-grain streaks
  let seed = 4219;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 190; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 32;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright ? 'rgba(226, 232, 240, 0.08)' : 'rgba(2, 6, 23, 0.14)';
    ctx.fillRect(x, y, len, 1.2);
  }

  // 2x2 machined armor sub-plates with crisp dark seam + 1px metallic top-left specular bevel
  const half = size / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const ox = col * half;
      const oy = row * half;

      // Recessed dark panel groove
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.62)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ox + 1.5, oy + 1.5, half - 3, half - 3);

      // Top & left crisp machined specular bevel highlight
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ox + 3, oy + half - 4);
      ctx.lineTo(ox + 3, oy + 3);
      ctx.lineTo(ox + half - 4, oy + 3);
      ctx.stroke();

      // Corner micro-bolts
      ctx.fillStyle = 'rgba(203, 213, 225, 0.34)';
      const boltOffsets = [
        [9, 9],
        [half - 12, 9],
        [9, half - 12],
        [half - 12, half - 12],
      ];
      for (const [bx, by] of boltOffsets) {
        ctx.fillRect(ox + bx, oy + by, 3, 3);
      }

      // Subtle inner technical crosshair & panel vent notches
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox + half * 0.5 - 6, oy + half * 0.5);
      ctx.lineTo(ox + half * 0.5 + 6, oy + half * 0.5);
      ctx.moveTo(ox + half * 0.5, oy + half * 0.5 - 6);
      ctx.lineTo(ox + half * 0.5, oy + half * 0.5 + 6);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatCount, repeatCount);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-craft PBR floor textures (albedo + rain-slick/bevel roughness + optional height bump)
 * covering Central Bomb Core, all 6 distinct Cyberpunk Sectors, and the Outer Arena Ring.
 * Scales texture resolution, micro-detail richness, and bump relief cleanly across FloorDetailQuality tiers.
 */
function createFloorTextures(
  maxAnisotropy: number,
  textureSize: 512 | 1024 | 2048 = 2048,
  roughnessSize: 256 | 512 | 1024 = 1024,
  bumpSize: 0 | 512 | 1024 = 512,
  microDetailLevel: 0 | 1 | 2 | 3 = 2
): FloorTextureSet {
  const size = 2048;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = textureSize;
  colorCanvas.height = textureSize;
  const ctx = colorCanvas.getContext('2d')!;
  if (textureSize !== size) {
    ctx.scale(textureSize / size, textureSize / size);
  }

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.495;
  const coreFrac = CENTRAL_CORE_RADIUS / ARENA_RADIUS;
  const outerFrac = OUTER_RING_INNER_RADIUS / ARENA_RADIUS;
  const coreR = maxR * coreFrac;
  const outerR = maxR * outerFrac;

  // Deep matte obsidian base
  ctx.fillStyle = '#060812';
  ctx.fillRect(0, 0, size, size);

  const clipSector = (startDeg: number, endDeg: number, rIn: number, rOut: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rOut, (startDeg * Math.PI) / 180, (endDeg * Math.PI) / 180);
    ctx.arc(cx, cy, rIn, (endDeg * Math.PI) / 180, (startDeg * Math.PI) / 180, true);
    ctx.closePath();
    ctx.clip();
  };

  // Helper: draw beveled chamfer edges inside a rectangular armor plate (for microDetailLevel >= 1)
  const drawBevelPlate = (
    x: number,
    y: number,
    w: number,
    h: number,
    highlight: string,
    shadow: string
  ) => {
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + h - 1.5);
    ctx.lineTo(x + 1.5, y + 1.5);
    ctx.lineTo(x + w - 1.5, y + 1.5);
    ctx.stroke();

    ctx.strokeStyle = shadow;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + w - 1.5, y + 2);
    ctx.lineTo(x + w - 1.5, y + h - 1.5);
    ctx.lineTo(x + 2, y + h - 1.5);
    ctx.stroke();
  };

  // =========================================================================
  // OUTER ARENA RING (outerR .. maxR) — Armored blast deck + gold chevrons & ticks
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2, true);
  ctx.clip();

  const outerGrad = ctx.createRadialGradient(cx, cy, outerR, cx, cy, maxR);
  outerGrad.addColorStop(0, '#101420');
  outerGrad.addColorStop(0.5, '#191716');
  outerGrad.addColorStop(1, '#0d0f17');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, size, size);

  const ringBlocks = 48;
  for (let i = 0; i < ringBlocks; i++) {
    const a0 = (i / ringBlocks) * Math.PI * 2;
    const a1 = ((i + 1) / ringBlocks) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR - 6, a0 + 0.006, a1 - 0.006);
    ctx.arc(cx, cy, outerR + 6, a1 - 0.006, a0 + 0.006, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(250, 204, 21, 0.11)' : 'rgba(255, 255, 255, 0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (microDetailLevel >= 1) {
      // Inner recessed blast-plate rim & corner bolt studs
      const aMid = (a0 + a1) * 0.5;
      const rInBolt = outerR + 18;
      const rOutBolt = maxR - 18;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(cx + Math.cos(aMid) * rInBolt - 2.5, cy + Math.sin(aMid) * rInBolt - 2.5, 5, 5);
      ctx.fillRect(cx + Math.cos(aMid) * rOutBolt - 2.5, cy + Math.sin(aMid) * rOutBolt - 2.5, 5, 5);
    }
  }

  // Dual-layer gold directional chevrons around Outer Ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rMid = (outerR + maxR) * 0.5;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.84)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - 0.038) * (rMid - 34), cy + Math.sin(a - 0.038) * (rMid - 34));
    ctx.lineTo(cx + Math.cos(a + 0.032) * rMid, cy + Math.sin(a + 0.032) * rMid);
    ctx.lineTo(cx + Math.cos(a - 0.038) * (rMid + 34), cy + Math.sin(a - 0.038) * (rMid + 34));
    ctx.stroke();

    if (microDetailLevel >= 2) {
      // Bright amber inner chevron core & drainage louver strips
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  if (microDetailLevel >= 2) {
    // Precision perimeter degree calibration ticks along outer barrier rim
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 15 === 0;
      ctx.lineWidth = major ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * (maxR - (major ? 28 : 18)), cy + Math.sin(rad) * (maxR - (major ? 28 : 18)));
      ctx.lineTo(cx + Math.cos(rad) * (maxR - 8), cy + Math.sin(rad) * (maxR - 8));
      ctx.stroke();
    }
  }
  ctx.restore();

  // =========================================================================
  // SECTOR 1 — SPIKE DISTRICT (-150° .. -90°): Beveled riveted steel + amber hazard stripes
  // =========================================================================
  ctx.save();
  clipSector(-150, -90, coreR, outerR);
  ctx.fillStyle = '#10141d';
  ctx.fillRect(0, 0, size, size);
  const s1Step = 56;
  for (let y = 0; y < size; y += s1Step) {
    for (let x = 0; x < size; x += s1Step) {
      const alt = ((x + y) / s1Step) % 2 === 0;
      ctx.fillStyle = alt ? '#1a202c' : '#131822';
      ctx.fillRect(x + 3, y + 3, s1Step - 6, s1Step - 6);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, s1Step - 6, s1Step - 6);
      if (microDetailLevel >= 1) {
        drawBevelPlate(
          x + 4,
          y + 4,
          s1Step - 8,
          s1Step - 8,
          'rgba(203, 213, 225, 0.20)',
          'rgba(2, 6, 23, 0.65)'
        );
      }
      ctx.fillStyle = 'rgba(255, 145, 0, 0.56)';
      ctx.fillRect(x + 8, y + 8, 5, 5);
      ctx.fillRect(x + s1Step - 13, y + s1Step - 13, 5, 5);
      if (microDetailLevel >= 2) {
        // Extra corner bolts + subtle spike-pit hydraulic cross seam
        ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
        ctx.fillRect(x + s1Step - 13, y + 8, 4, 4);
        ctx.fillRect(x + 8, y + s1Step - 13, 4, 4);
        if (alt) {
          ctx.strokeStyle = 'rgba(255, 145, 0, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 15, y + 15, s1Step - 30, s1Step - 30);
        }
      }
    }
  }
  // Caution hazard stripe band along outer rim of Spike District
  ctx.save();
  clipSector(-148, -92, outerR - 54, outerR - 14);
  ctx.fillStyle = '#0e0f14';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#FF9100';
  ctx.lineWidth = 18;
  for (let d = -size; d < size * 2; d += 40) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + size, size);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // =========================================================================
  // SECTOR 2 — PHANTOM GRID (-90° .. -30°): Holographic tiles, PCB circuits & glitch traces
  // =========================================================================
  ctx.save();
  clipSector(-90, -30, coreR, outerR);
  const s2Grad = ctx.createRadialGradient(cx, cy, coreR, cx, cy, outerR);
  s2Grad.addColorStop(0, '#160a33');
  s2Grad.addColorStop(0.6, '#0e0724');
  s2Grad.addColorStop(1, '#1c0a38');
  ctx.fillStyle = s2Grad;
  ctx.fillRect(0, 0, size, size);

  const s2Step = 50;
  for (let y = 0; y < size; y += s2Step) {
    for (let x = 0; x < size; x += s2Step) {
      const alt = ((x / s2Step) + (y / s2Step)) % 2 === 0;
      ctx.fillStyle = alt ? 'rgba(217, 70, 239, 0.15)' : 'rgba(139, 92, 246, 0.08)';
      ctx.fillRect(x + 4, y + 4, s2Step - 8, s2Step - 8);
      ctx.strokeStyle = alt ? 'rgba(217, 70, 239, 0.48)' : 'rgba(168, 85, 247, 0.36)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, y + 4, s2Step - 8, s2Step - 8);
      if (microDetailLevel >= 1 && ((x / s2Step + y / s2Step * 3) % 5 === 0)) {
        // Illuminated holographic inner sub-frame + corner node
        ctx.strokeStyle = 'rgba(240, 171, 252, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 11, y + 11, s2Step - 22, s2Step - 22);
        ctx.fillStyle = 'rgba(232, 121, 249, 0.78)';
        ctx.fillRect(x + s2Step * 0.5 - 2.5, y + s2Step * 0.5 - 2.5, 5, 5);
      }
    }
  }
  // Digital glitch scanlines & glowing PCB data conduits
  ctx.fillStyle = 'rgba(232, 121, 249, 0.28)';
  for (let i = 0; i < (microDetailLevel >= 2 ? 72 : 42); i++) {
    const gx = (i * 197) % size;
    const gy = (i * 89) % size;
    ctx.fillRect(gx, gy, 34 + (i % 4) * 18, i % 3 === 0 ? 4 : 2.5);
  }
  if (microDetailLevel >= 2) {
    for (let deg = -82; deg <= -38; deg += 11) {
      const rad = (deg * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.45)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * (coreR + 22), cy + Math.sin(rad) * (coreR + 22));
      ctx.lineTo(cx + Math.cos(rad) * (outerR - 22), cy + Math.sin(rad) * (outerR - 22));
      ctx.stroke();
    }
  }
  ctx.restore();

  // =========================================================================
  // SECTOR 3 — INFERNO DISTRICT (-30° .. 30°): Beveled volcanic basalt + plasma magma fissures
  // =========================================================================
  ctx.save();
  clipSector(-30, 30, coreR, outerR);
  const s3Grad = ctx.createRadialGradient(cx, cy, coreR, cx, cy, outerR);
  s3Grad.addColorStop(0, '#23100d');
  s3Grad.addColorStop(0.55, '#190b09');
  s3Grad.addColorStop(1, '#120808');
  ctx.fillStyle = s3Grad;
  ctx.fillRect(0, 0, size, size);

  const bR = 36;
  const bW = bR * Math.sqrt(3);
  const bH = bR * 1.5;
  for (let row = 0; row < size / bH + 2; row++) {
    for (let col = 0; col < size / bW + 2; col++) {
      const hx = col * bW + (row % 2 === 0 ? 0 : bW * 0.5);
      const hy = row * bH;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ha = (Math.PI / 3) * k;
        const px = hx + Math.cos(ha) * (bR - 2.5);
        const py = hy + Math.sin(ha) * (bR - 2.5);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = (row + col) % 3 === 0 ? '#271310' : '#180d0c';
      ctx.fill();
      const hotSeam = (row + col) % 4 === 0;
      ctx.strokeStyle = hotSeam ? 'rgba(255, 69, 0, 0.78)' : 'rgba(234, 88, 12, 0.28)';
      ctx.lineWidth = hotSeam ? 3.6 : 1.8;
      ctx.stroke();

      if (microDetailLevel >= 2 && hotSeam) {
        // Inner incandescent ember pit dot + basalt fracture rim
        ctx.fillStyle = 'rgba(254, 215, 170, 0.68)';
        ctx.beginPath();
        ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Glowing molten fissure channels radiating across Inferno District
  for (let f = -22; f <= 22; f += 11) {
    const rad = (f * Math.PI) / 180;
    const rMid1 = coreR + (outerR - coreR) * 0.34;
    const rMid2 = coreR + (outerR - coreR) * 0.68;
    ctx.strokeStyle = 'rgba(255, 69, 0, 0.85)';
    ctx.lineWidth = microDetailLevel >= 2 ? 9 : 7;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (coreR + 18), cy + Math.sin(rad) * (coreR + 18));
    ctx.lineTo(cx + Math.cos(rad + 0.04) * rMid1, cy + Math.sin(rad + 0.04) * rMid1);
    ctx.lineTo(cx + Math.cos(rad - 0.03) * rMid2, cy + Math.sin(rad - 0.03) * rMid2);
    ctx.lineTo(cx + Math.cos(rad + 0.015) * (outerR - 18), cy + Math.sin(rad + 0.015) * (outerR - 18));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.restore();

  // =========================================================================
  // SECTOR 4 — LASER DISTRICT (30° .. 90°): Polished glass-blue security deck & optic rails
  // =========================================================================
  ctx.save();
  clipSector(30, 90, coreR, outerR);
  const s4Grad = ctx.createRadialGradient(cx, cy, coreR, cx, cy, outerR);
  s4Grad.addColorStop(0, '#071a33');
  s4Grad.addColorStop(0.55, '#081326');
  s4Grad.addColorStop(1, '#0c203e');
  ctx.fillStyle = s4Grad;
  ctx.fillRect(0, 0, size, size);

  const s4Step = 64;
  for (let y = 0; y < size; y += s4Step) {
    for (let x = 0; x < size; x += s4Step) {
      const alt = ((x / s4Step + y / s4Step) % 2 === 0);
      ctx.fillStyle = alt ? 'rgba(56, 189, 248, 0.13)' : 'rgba(15, 23, 42, 0.48)';
      ctx.fillRect(x + 2, y + 2, s4Step - 4, s4Step - 4);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, s4Step - 4, s4Step - 4);
      if (microDetailLevel >= 1) {
        drawBevelPlate(
          x + 4,
          y + 4,
          s4Step - 8,
          s4Step - 8,
          'rgba(186, 230, 253, 0.24)',
          'rgba(2, 6, 23, 0.55)'
        );
      }
      if (microDetailLevel >= 2 && alt) {
        // Security optic alignment node cross
        ctx.fillStyle = 'rgba(125, 211, 252, 0.52)';
        ctx.fillRect(x + s4Step * 0.5 - 1.5, y + 12, 3, 10);
        ctx.fillRect(x + s4Step * 0.5 - 1.5, y + s4Step - 22, 3, 10);
      }
    }
  }
  // Radial laser security optic guide lines with junction nodes
  for (let d = 38; d <= 82; d += 11) {
    const rad = (d * Math.PI) / 180;
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.62)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (coreR + 12), cy + Math.sin(rad) * (coreR + 12));
    ctx.lineTo(cx + Math.cos(rad) * (outerR - 12), cy + Math.sin(rad) * (outerR - 12));
    ctx.stroke();

    if (microDetailLevel >= 2) {
      for (const frac of [0.28, 0.55, 0.8]) {
        const rr = coreR + (outerR - coreR) * frac;
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(rad) * rr, cy + Math.sin(rad) * rr, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // =========================================================================
  // SECTOR 5 — VOLT DISTRICT (90° .. 150°): Power station deck + glowing bus conduits
  // =========================================================================
  ctx.save();
  clipSector(90, 150, coreR, outerR);
  const s5Grad = ctx.createRadialGradient(cx, cy, coreR, cx, cy, outerR);
  s5Grad.addColorStop(0, '#071e28');
  s5Grad.addColorStop(0.55, '#091724');
  s5Grad.addColorStop(1, '#06232e');
  ctx.fillStyle = s5Grad;
  ctx.fillRect(0, 0, size, size);

  const s5Step = 60;
  for (let y = 0; y < size; y += s5Step) {
    for (let x = 0; x < size; x += s5Step) {
      ctx.fillStyle = '#0e1d2d';
      ctx.fillRect(x + 4, y + 4, s5Step - 8, s5Step - 8);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(x + 4, y + 4, s5Step - 8, s5Step - 8);
      if (microDetailLevel >= 1) {
        drawBevelPlate(
          x + 5,
          y + 5,
          s5Step - 10,
          s5Step - 10,
          'rgba(153, 246, 228, 0.22)',
          'rgba(2, 6, 23, 0.60)'
        );
      }
      if (((x / s5Step) + (y / s5Step)) % 3 === 0) {
        ctx.fillStyle = 'rgba(0, 245, 212, 0.28)';
        ctx.fillRect(x + 15, y + 25, s5Step - 30, 9);
        if (microDetailLevel >= 2) {
          ctx.fillStyle = 'rgba(204, 251, 241, 0.72)';
          ctx.fillRect(x + 19, y + 28, s5Step - 38, 3);
        }
      }
    }
  }
  // Concentric high-voltage power bus arcs
  for (let r = coreR + 72; r < outerR - 26; r += 88) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, (93 * Math.PI) / 180, (147 * Math.PI) / 180);
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.72)';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    if (microDetailLevel >= 2) {
      ctx.strokeStyle = 'rgba(204, 251, 241, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  ctx.restore();

  // =========================================================================
  // SECTOR 6 — IRON DISTRICT (150° .. 210°): Heavy diamond-plate gunmetal & amber rails
  // =========================================================================
  ctx.save();
  clipSector(150, 210, coreR, outerR);
  ctx.fillStyle = '#151820';
  ctx.fillRect(0, 0, size, size);

  const s6Step = 70;
  for (let y = 0; y < size; y += s6Step) {
    for (let x = 0; x < size; x += s6Step) {
      const alt = ((x / s6Step + y / s6Step) % 2 === 0);
      ctx.fillStyle = alt ? '#202430' : '#181b25';
      ctx.fillRect(x + 3, y + 3, s6Step - 6, s6Step - 6);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, s6Step - 6, s6Step - 6);
      if (microDetailLevel >= 1) {
        drawBevelPlate(
          x + 4,
          y + 4,
          s6Step - 8,
          s6Step - 8,
          'rgba(226, 232, 240, 0.22)',
          'rgba(2, 6, 23, 0.70)'
        );
      }
      // Heavy industrial diamond-plate floor tread hatches
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 14);
      ctx.lineTo(x + s6Step - 14, y + s6Step - 14);
      if (microDetailLevel >= 2) {
        ctx.moveTo(x + s6Step - 14, y + 14);
        ctx.lineTo(x + 14, y + s6Step - 14);
      }
      ctx.stroke();
      if (microDetailLevel >= 2) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.fillRect(x + 9, y + 9, 4, 4);
        ctx.fillRect(x + s6Step - 13, y + 9, 4, 4);
        ctx.fillRect(x + 9, y + s6Step - 13, 4, 4);
        ctx.fillRect(x + s6Step - 13, y + s6Step - 13, 4, 4);
      }
    }
  }
  ctx.save();
  clipSector(152, 208, coreR + 14, coreR + 48);
  ctx.fillStyle = '#111216';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 14;
  for (let d = -size; d < size * 2; d += 34) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + size, size);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // =========================================================================
  // SECTOR DESIGNATION DECK STENCILS (microDetailLevel >= 1)
  // =========================================================================
  if (microDetailLevel >= 1) {
    const sectorStencils: Array<{ midDeg: number; code: string; name: string; color: string }> = [
      { midDeg: -120, code: 'S-01', name: 'SPIKE', color: 'rgba(255, 168, 52, 0.62)' },
      { midDeg: -60, code: 'S-02', name: 'PHANTOM', color: 'rgba(232, 121, 249, 0.64)' },
      { midDeg: 0, code: 'S-03', name: 'INFERNO', color: 'rgba(255, 110, 64, 0.66)' },
      { midDeg: 60, code: 'S-04', name: 'LASER', color: 'rgba(103, 232, 249, 0.66)' },
      { midDeg: 120, code: 'S-05', name: 'VOLT', color: 'rgba(45, 212, 191, 0.66)' },
      { midDeg: 180, code: 'S-06', name: 'IRON', color: 'rgba(251, 191, 36, 0.64)' },
    ];
    const rStencil = coreR + (outerR - coreR) * 0.24;
    for (const st of sectorStencils) {
      const rad = (st.midDeg * Math.PI) / 180;
      const sx = cx + Math.cos(rad) * rStencil;
      const sy = cy + Math.sin(rad) * rStencil;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = 'rgba(4, 8, 20, 0.68)';
      ctx.fillRect(-74, -22, 148, 44);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-74, -22, 148, 44);
      ctx.fillStyle = st.color;
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${st.code} ${st.name}`, 0, 1);
      ctx.restore();
    }
  }

  // =========================================================================
  // CENTRAL BOMB CORE (r < coreR) — Layered cyan hexagonal reactor decking
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
  ctx.clip();

  const coreGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, coreR);
  coreGrad.addColorStop(0, '#0e4266');
  coreGrad.addColorStop(0.52, '#082242');
  coreGrad.addColorStop(1, '#06122a');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(cx - coreR, cy - coreR, coreR * 2, coreR * 2);

  const hexR = 30;
  const hexW = hexR * Math.sqrt(3);
  const hexH = hexR * 1.5;
  for (let row = -9; row <= 9; row++) {
    for (let col = -9; col <= 9; col++) {
      const hx = cx + col * hexW + (row % 2 === 0 ? 0 : hexW * 0.5);
      const hy = cy + row * hexH;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ha = (Math.PI / 3) * k - Math.PI / 6;
        const px = hx + Math.cos(ha) * (hexR - 2);
        const py = hy + Math.sin(ha) * (hexR - 2);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = Math.abs(row + col) % 2 === 0 ? 'rgba(0, 229, 255, 0.16)' : 'rgba(56, 189, 248, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      if (microDetailLevel >= 2 && (Math.abs(row * 2 + col) % 3 === 0)) {
        // Inner reactor hex core bevel
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ha = (Math.PI / 3) * k - Math.PI / 6;
          const px = hx + Math.cos(ha) * (hexR - 10);
          const py = hy + Math.sin(ha) * (hexR - 10);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }
  }

  // Concentric holographic reactor reticle & cooling tick ring
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 0.44, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.24)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#67E8F9';
  ctx.stroke();

  if (microDetailLevel >= 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.48)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 10]);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const major = i % 4 === 0;
      ctx.strokeStyle = major ? 'rgba(224, 242, 254, 0.85)' : 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = major ? 3.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (coreR * 0.48), cy + Math.sin(a) * (coreR * 0.48));
      ctx.lineTo(cx + Math.cos(a) * (coreR * (major ? 0.68 : 0.58)), cy + Math.sin(a) * (coreR * (major ? 0.68 : 0.58)));
      ctx.stroke();
    }
  }
  ctx.restore();

  // =========================================================================
  // CONCENTRIC ARENA RINGS & 6 RADIAL SECTOR DIVIDERS
  // =========================================================================
  const rings = [
    { r: coreR, color: 'rgba(0, 229, 255, 0.96)', width: 10 },
    { r: (coreR + outerR) * 0.5, color: 'rgba(148, 163, 184, 0.34)', width: 4.5 },
    { r: outerR, color: 'rgba(250, 204, 21, 0.94)', width: 10 },
    { r: maxR * 0.986, color: 'rgba(0, 229, 255, 0.95)', width: 10 },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.stroke();
  }

  // Distance graduation hash marks along mid-arena ring (microDetailLevel >= 2)
  if (microDetailLevel >= 2) {
    const midRingR = (coreR + outerR) * 0.5;
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      ctx.lineWidth = major ? 2.8 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (midRingR - (major ? 14 : 7)), cy + Math.sin(a) * (midRingR - (major ? 14 : 7)));
      ctx.lineTo(cx + Math.cos(a) * (midRingR + (major ? 14 : 7)), cy + Math.sin(a) * (midRingR + (major ? 14 : 7)));
      ctx.stroke();
    }
  }

  const dividerDegs = [-150, -90, -30, 30, 90, 150];
  for (const deg of dividerDegs) {
    const a = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * coreR, cy + Math.sin(a) * coreR);
    ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.90)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  // =========================================================================
  // PBR ROUGHNESS MAP (Linear — NoColorSpace): Material contrast + beveled seams + wet puddles
  // =========================================================================
  const rSize = 1024;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughnessSize;
  roughCanvas.height = roughnessSize;
  const rctx = roughCanvas.getContext('2d')!;
  if (roughnessSize !== rSize) {
    rctx.scale(roughnessSize / rSize, roughnessSize / rSize);
  }
  const rcx = rSize / 2;
  const rcy = rSize / 2;
  const rMax = rSize * 0.495;

  rctx.fillStyle = '#7c7c7c';
  rctx.fillRect(0, 0, rSize, rSize);

  const sectorRoughness: [number, number, string][] = [
    [-150, -90, '#a2a2a2'], // Spike: rough industrial steel
    [-90, -30, '#424242'],  // Phantom: glossy holographic glass
    [-30, 30, '#aeaeae'],   // Inferno: matte scorched basalt
    [30, 90, '#2e2e2e'],    // Laser: polished security glass deck
    [90, 150, '#585858'],   // Volt: brushed power alloy
    [150, 210, '#9a9a9a'],  // Iron: heavy diamond-plate steel
  ];
  for (const [sDeg, eDeg, fill] of sectorRoughness) {
    rctx.beginPath();
    rctx.moveTo(rcx, rcy);
    rctx.arc(rcx, rcy, rMax * outerFrac, (sDeg * Math.PI) / 180, (eDeg * Math.PI) / 180);
    rctx.closePath();
    rctx.fillStyle = fill;
    rctx.fill();
  }
  rctx.beginPath();
  rctx.arc(rcx, rcy, rMax * coreFrac, 0, Math.PI * 2);
  rctx.fillStyle = '#6c6c6c';
  rctx.fill();

  if (microDetailLevel >= 1) {
    // Matte recessed expansion joints across tiles for crisp specular break-up
    rctx.strokeStyle = 'rgba(215, 215, 215, 0.55)';
    rctx.lineWidth = 1.6;
    const tileStepR = 32;
    for (let g = 0; g <= rSize; g += tileStepR) {
      rctx.beginPath();
      rctx.moveTo(g, 0);
      rctx.lineTo(g, rSize);
      rctx.stroke();
      rctx.beginPath();
      rctx.moveTo(0, g);
      rctx.lineTo(rSize, g);
      rctx.stroke();
    }
    // Glossy polished energy divider rings & radial ribs
    rctx.strokeStyle = '#242424';
    rctx.lineWidth = 6;
    for (const frac of [coreFrac, outerFrac, 0.986]) {
      rctx.beginPath();
      rctx.arc(rcx, rcy, rMax * frac, 0, Math.PI * 2);
      rctx.stroke();
    }
  }

  // Rain-slick glossy puddles scattered naturally across the circular arena for rich IBL reflections
  let pSeed = 9001;
  const pRand = () => {
    pSeed = (pSeed * 48271) % 2147483647;
    return (pSeed - 1) / 2147483646;
  };
  const puddleCount = microDetailLevel >= 2 ? 84 : microDetailLevel >= 1 ? 64 : 36;
  for (let i = 0; i < puddleCount; i++) {
    const a = pRand() * Math.PI * 2;
    const dist = (0.14 + pRand() * 0.8) * rMax;
    const px = rcx + Math.cos(a) * dist;
    const py = rcy + Math.sin(a) * dist;
    const pr = 14 + pRand() * 44;
    const g = rctx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, 'rgba(54, 54, 54, 0.78)');
    g.addColorStop(0.62, 'rgba(84, 84, 84, 0.52)');
    g.addColorStop(1, 'rgba(135, 135, 135, 0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, pr, pr * (0.55 + pRand() * 0.45), pRand() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  // =========================================================================
  // PBR HEIGHT / BUMP MAP (Linear — NoColorSpace, HIGH & ULTRA only)
  // =========================================================================
  let bumpMap: THREE.CanvasTexture | null = null;
  if (bumpSize > 0) {
    const bRef = 1024;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = bumpSize;
    bumpCanvas.height = bumpSize;
    const bctx = bumpCanvas.getContext('2d')!;
    if (bumpSize !== bRef) {
      bctx.scale(bumpSize / bRef, bumpSize / bRef);
    }
    const bcx = bRef / 2;
    const bcy = bRef / 2;
    const bMax = bRef * 0.495;
    const bCoreR = bMax * coreFrac;
    const bOuterR = bMax * outerFrac;

    // Neutral mid-height metal plate surface
    bctx.fillStyle = '#868686';
    bctx.fillRect(0, 0, bRef, bRef);

    // Recessed orthogonal armor plate seams & raised inner bevel rims
    const bTile = 32;
    for (let y = 0; y < bRef; y += bTile) {
      for (let x = 0; x < bRef; x += bTile) {
        bctx.strokeStyle = '#222222';
        bctx.lineWidth = 2.2;
        bctx.strokeRect(x + 1, y + 1, bTile - 2, bTile - 2);

        bctx.strokeStyle = '#bcbcbc';
        bctx.lineWidth = 1.0;
        bctx.strokeRect(x + 3.2, y + 3.2, bTile - 6.4, bTile - 6.4);

        if (microDetailLevel >= 3) {
          // Raised micro-rivet heads at plate corners
          bctx.fillStyle = '#ececec';
          bctx.fillRect(x + 5, y + 5, 2.5, 2.5);
          bctx.fillRect(x + bTile - 7.5, y + bTile - 7.5, 2.5, 2.5);
        }
      }
    }

    // Recessed central core hexagonal grooves
    bctx.save();
    bctx.beginPath();
    bctx.arc(bcx, bcy, bCoreR, 0, Math.PI * 2);
    bctx.clip();
    bctx.fillStyle = '#8c8c8c';
    bctx.fillRect(bcx - bCoreR, bcy - bCoreR, bCoreR * 2, bCoreR * 2);
    const bhR = 15;
    const bhW = bhR * Math.sqrt(3);
    const bhH = bhR * 1.5;
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 2.0;
    for (let row = -9; row <= 9; row++) {
      for (let col = -9; col <= 9; col++) {
        const hx = bcx + col * bhW + (row % 2 === 0 ? 0 : bhW * 0.5);
        const hy = bcy + row * bhH;
        bctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ha = (Math.PI / 3) * k - Math.PI / 6;
          const px = hx + Math.cos(ha) * (bhR - 1);
          const py = hy + Math.sin(ha) * (bhR - 1);
          if (k === 0) bctx.moveTo(px, py);
          else bctx.lineTo(px, py);
        }
        bctx.closePath();
        bctx.stroke();
      }
    }
    bctx.restore();

    // Recessed magma crack trenches in Inferno District (-30..30 deg)
    bctx.save();
    bctx.beginPath();
    bctx.arc(bcx, bcy, bOuterR, (-30 * Math.PI) / 180, (30 * Math.PI) / 180);
    bctx.arc(bcx, bcy, bCoreR, (30 * Math.PI) / 180, (-30 * Math.PI) / 180, true);
    bctx.closePath();
    bctx.clip();
    for (let f = -22; f <= 22; f += 11) {
      const rad = (f * Math.PI) / 180;
      const rMid1 = bCoreR + (bOuterR - bCoreR) * 0.34;
      const rMid2 = bCoreR + (bOuterR - bCoreR) * 0.68;
      bctx.strokeStyle = '#101010';
      bctx.lineWidth = 5;
      bctx.beginPath();
      bctx.moveTo(bcx + Math.cos(rad) * (bCoreR + 9), bcy + Math.sin(rad) * (bCoreR + 9));
      bctx.lineTo(bcx + Math.cos(rad + 0.04) * rMid1, bcy + Math.sin(rad + 0.04) * rMid1);
      bctx.lineTo(bcx + Math.cos(rad - 0.03) * rMid2, bcy + Math.sin(rad - 0.03) * rMid2);
      bctx.lineTo(bcx + Math.cos(rad + 0.015) * (bOuterR - 9), bcy + Math.sin(rad + 0.015) * (bOuterR - 9));
      bctx.stroke();
    }
    bctx.restore();

    // Raised structural ring flanges & radial divider channels
    for (const r of [bCoreR, (bCoreR + bOuterR) * 0.5, bOuterR, bMax * 0.986]) {
      bctx.beginPath();
      bctx.arc(bcx, bcy, r, 0, Math.PI * 2);
      bctx.strokeStyle = '#dfdfdf';
      bctx.lineWidth = 5.5;
      bctx.stroke();
      bctx.strokeStyle = '#1c1c1c';
      bctx.lineWidth = 2.0;
      bctx.stroke();
    }
    for (const deg of dividerDegs) {
      const a = (deg * Math.PI) / 180;
      bctx.beginPath();
      bctx.moveTo(bcx + Math.cos(a) * bCoreR, bcy + Math.sin(a) * bCoreR);
      bctx.lineTo(bcx + Math.cos(a) * bOuterR, bcy + Math.sin(a) * bOuterR);
      bctx.strokeStyle = '#dcdcdc';
      bctx.lineWidth = 7;
      bctx.stroke();
    }

    bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.anisotropy = maxAnisotropy;
    bumpMap.needsUpdate = true;
  }

  return { colorMap, roughnessMap, bumpMap };
}

/**
 * Generates dedicated PBR floor texture sets (albedo + roughness + optional bump) for isolated PERSONAL SECTOR worlds:
 * - ENERGY_CORE: Full-arena dark metallic/black reactor deck with glowing cyan & electric-blue hexagonal grid, concentric power rings, and radial energy conduits.
 * - NEON_CITY: Full-arena cyberpunk city street & rooftop grid with beveled circuit avenues, wet neon reflections, crosswalk bars & glowing conduits.
 * - INDUSTRIAL_ZONE: Full-arena heavy gunmetal diamond-plate steel with riveted factory seams, yellow/amber hazard stripes, conveyor belts, and furnace grates.
 */
function createPersonalSectorFloorTextures(
  theme: Exclude<WorldEnvironmentTheme, 'COLISEUM_ALL'>,
  maxAnisotropy: number,
  textureSize: 512 | 1024 | 2048 = 2048,
  roughnessSize: 256 | 512 | 1024 = 1024,
  bumpSize: 0 | 512 | 1024 = 512,
  microDetailLevel: 0 | 1 | 2 | 3 = 2
): FloorTextureSet {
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

  if (theme === 'ENERGY_CORE') {
    const baseGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, maxR);
    baseGrad.addColorStop(0, '#041b33');
    baseGrad.addColorStop(0.32, '#030d1c');
    baseGrad.addColorStop(0.75, '#020712');
    baseGrad.addColorStop(1, '#041226');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    const hexR = 38;
    const hexW = hexR * Math.sqrt(3);
    const hexH = hexR * 1.5;
    for (let row = -28; row <= 28; row++) {
      for (let col = -28; col <= 28; col++) {
        const hx = cx + col * hexW + (row % 2 === 0 ? 0 : hexW * 0.5);
        const hy = cy + row * hexH;
        const dist = Math.hypot(hx - cx, hy - cy);
        if (dist > maxR + hexR) continue;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k - Math.PI / 6;
          const px = hx + Math.cos(a) * (hexR - 2.5);
          const py = hy + Math.sin(a) * (hexR - 2.5);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const isNode = (Math.abs(row * 3 + col * 5) % 9) === 0;
        ctx.fillStyle = isNode ? 'rgba(0, 229, 255, 0.18)' : 'rgba(6, 20, 40, 0.86)';
        ctx.fill();
        ctx.strokeStyle = isNode ? 'rgba(0, 229, 255, 0.84)' : 'rgba(56, 189, 248, 0.38)';
        ctx.lineWidth = isNode ? 2.6 : 1.5;
        ctx.stroke();
      }
    }

    const ringRadii = [0.14, 0.25, 0.38, 0.52, 0.66, 0.80, 0.93];
    for (let i = 0; i < ringRadii.length; i++) {
      const r = maxR * ringRadii[i];
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(0, 229, 255, 0.86)' : 'rgba(56, 189, 248, 0.62)';
      ctx.lineWidth = i % 2 === 0 ? 4.5 : 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(0, 229, 255, 0.88)' : 'rgba(56, 189, 248, 0.48)';
      ctx.lineWidth = i % 3 === 0 ? 4.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.stroke();
    }
  } else if (theme === 'NEON_CITY') {
    const cityGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, maxR);
    cityGrad.addColorStop(0, '#16082f');
    cityGrad.addColorStop(0.45, '#0c051d');
    cityGrad.addColorStop(0.85, '#070412');
    cityGrad.addColorStop(1, '#180934');
    ctx.fillStyle = cityGrad;
    ctx.fillRect(0, 0, size, size);

    const step = 64;
    for (let x = 0; x <= size; x += step) {
      const isMajor = (x / step) % 3 === 0;
      ctx.strokeStyle = isMajor ? 'rgba(217, 70, 239, 0.74)' : 'rgba(0, 229, 255, 0.34)';
      ctx.lineWidth = isMajor ? 3.8 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      const isMajor = (y / step) % 3 === 0;
      ctx.strokeStyle = isMajor ? 'rgba(0, 229, 255, 0.74)' : 'rgba(168, 85, 247, 0.36)';
      ctx.lineWidth = isMajor ? 3.8 : 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    for (let gx = step; gx < size; gx += step * 2) {
      for (let gy = step; gy < size; gy += step * 2) {
        const dist = Math.hypot(gx - cx, gy - cy);
        if (dist > maxR - 20) continue;
        const isMagenta = ((gx + gy) / step) % 4 === 0;
        ctx.fillStyle = isMagenta ? 'rgba(217, 70, 239, 0.16)' : 'rgba(0, 229, 255, 0.14)';
        ctx.fillRect(gx - 26, gy - 26, 52, 52);
        ctx.strokeStyle = isMagenta ? 'rgba(232, 121, 249, 0.90)' : 'rgba(56, 189, 248, 0.86)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(gx - 26, gy - 26, 52, 52);
        if (microDetailLevel >= 1) {
          // Crosswalk neon bars & street access hatch details
          ctx.fillStyle = isMagenta ? 'rgba(240, 171, 252, 0.45)' : 'rgba(125, 211, 252, 0.45)';
          ctx.fillRect(gx - 16, gy - 4, 32, 8);
          if (microDetailLevel >= 2) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(gx - 20, gy - 20, 40, 40);
          }
        }
      }
    }

    const skywayRadii = [0.22, 0.46, 0.70, 0.90];
    for (let i = 0; i < skywayRadii.length; i++) {
      const r = maxR * skywayRadii[i];
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(217, 70, 239, 0.90)' : 'rgba(0, 229, 255, 0.88)';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      if (microDetailLevel >= 2) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([18, 16]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  } else {
    // INDUSTRIAL_ZONE: Heavy factory gunmetal steel plates, diamond tread, conveyor lanes & hazard markings
    ctx.fillStyle = '#12151c';
    ctx.fillRect(0, 0, size, size);

    const plate = 96;
    for (let x = 0; x < size; x += plate) {
      for (let y = 0; y < size; y += plate) {
        const shade = ((x / plate + y / plate) % 2 === 0) ? '#1a1f29' : '#141821';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 2, y + 2, plate - 4, plate - 4);
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(x + 3, y + 3, plate - 6, plate - 6);

        if (microDetailLevel >= 1) {
          // Top-left steel chamfer highlight + diamond plate cross-treads
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + 5, y + plate - 5);
          ctx.lineTo(x + 5, y + 5);
          ctx.lineTo(x + plate - 5, y + 5);
          ctx.stroke();
        }
        if (microDetailLevel >= 2) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(x + 22, y + 22);
          ctx.lineTo(x + plate - 22, y + plate - 22);
          ctx.moveTo(x + plate - 22, y + 22);
          ctx.lineTo(x + 22, y + plate - 22);
          ctx.stroke();
        }

        // Corner rivets
        ctx.fillStyle = 'rgba(148, 163, 184, 0.62)';
        ctx.fillRect(x + 8, y + 8, 4.5, 4.5);
        ctx.fillRect(x + plate - 12.5, y + 8, 4.5, 4.5);
        ctx.fillRect(x + 8, y + plate - 12.5, 4.5, 4.5);
        ctx.fillRect(x + plate - 12.5, y + plate - 12.5, 4.5, 4.5);
      }
    }

    const convInR = maxR * (44 / ARENA_RADIUS);
    const convOutR = maxR * (72 / ARENA_RADIUS);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, convOutR, 0, Math.PI * 2);
    ctx.arc(cx, cy, convInR, 0, Math.PI * 2, true);
    ctx.clip();
    ctx.fillStyle = '#202631';
    ctx.fillRect(0, 0, size, size);
    const midConvR = (convInR + convOutR) * 0.5;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * midConvR, cy + Math.sin(a) * midConvR);
      ctx.rotate(a + Math.PI / 2);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 145, 0, 0.88)' : 'rgba(250, 204, 21, 0.70)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-22, -12);
      ctx.lineTo(0, 12);
      ctx.lineTo(22, -12);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    for (const r of [convInR, convOutR]) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 7;
      ctx.setLineDash([20, 14]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const halfW = maxR * (16 / ARENA_RADIUS);
    const halfL = maxR * (98 / ARENA_RADIUS);
    ctx.fillStyle = '#27303f';
    ctx.fillRect(cx - halfW, cy - halfL, halfW * 2, halfL * 2);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - halfW - 8, cy - halfL, 8, halfL * 2);
    ctx.fillRect(cx + halfW, cy - halfL, 8, halfL * 2);
    ctx.fillStyle = '#111827';
    for (let y = cy - halfL; y < cy + halfL; y += 28) {
      ctx.fillRect(cx - halfW - 8, y, 8, 12);
      ctx.fillRect(cx + halfW, y + 14, 8, 12);
      ctx.strokeStyle = 'rgba(255, 145, 0, 0.50)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - halfW + 4, y);
      ctx.lineTo(cx + halfW - 4, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 145, 0, 0.88)';
    ctx.lineWidth = 8;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.needsUpdate = true;

  // Companion PBR Roughness map tailored per Personal Sector theme
  const rRef = 1024;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = roughnessSize;
  rCanvas.height = roughnessSize;
  const rctx = rCanvas.getContext('2d')!;
  if (roughnessSize !== rRef) {
    rctx.scale(roughnessSize / rRef, roughnessSize / rRef);
  }
  rctx.fillStyle =
    theme === 'NEON_CITY' ? '#4c4c4c' : theme === 'INDUSTRIAL_ZONE' ? '#9e9e9e' : '#646464';
  rctx.fillRect(0, 0, rRef, rRef);
  const gridStep = theme === 'INDUSTRIAL_ZONE' ? 48 : 32;
  rctx.strokeStyle = theme === 'NEON_CITY' ? '#242424' : '#cccccc';
  rctx.lineWidth = 2;
  for (let g = 0; g <= rRef; g += gridStep) {
    rctx.beginPath();
    rctx.moveTo(g, 0);
    rctx.lineTo(g, rRef);
    rctx.stroke();
    rctx.beginPath();
    rctx.moveTo(0, g);
    rctx.lineTo(rRef, g);
    rctx.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  // Companion Bump map for Personal Sector floors on HIGH/ULTRA
  let bumpMap: THREE.CanvasTexture | null = null;
  if (bumpSize > 0) {
    const bRef = 1024;
    const bCanvas = document.createElement('canvas');
    bCanvas.width = bumpSize;
    bCanvas.height = bumpSize;
    const bctx = bCanvas.getContext('2d')!;
    if (bumpSize !== bRef) {
      bctx.scale(bumpSize / bRef, bumpSize / bRef);
    }
    bctx.fillStyle = '#848484';
    bctx.fillRect(0, 0, bRef, bRef);
    const bStep = theme === 'INDUSTRIAL_ZONE' ? 48 : 32;
    for (let y = 0; y < bRef; y += bStep) {
      for (let x = 0; x < bRef; x += bStep) {
        bctx.strokeStyle = '#202020';
        bctx.lineWidth = 2.4;
        bctx.strokeRect(x + 1, y + 1, bStep - 2, bStep - 2);
        bctx.strokeStyle = '#bdbdbd';
        bctx.lineWidth = 1.0;
        bctx.strokeRect(x + 3.5, y + 3.5, bStep - 7, bStep - 7);
        if (theme === 'INDUSTRIAL_ZONE' && microDetailLevel >= 2) {
          bctx.fillStyle = '#ebebeb';
          bctx.fillRect(x + 5, y + 5, 3, 3);
          bctx.fillRect(x + bStep - 8, y + bStep - 8, 3, 3);
        }
      }
    }
    bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.anisotropy = maxAnisotropy;
    bumpMap.needsUpdate = true;
  }

  return { colorMap, roughnessMap, bumpMap };
}

function createBarrierTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const vGrad = ctx.createLinearGradient(0, h, 0, 0);
  vGrad.addColorStop(0, 'rgba(0, 229, 255, 0.82)');
  vGrad.addColorStop(0.22, 'rgba(56, 189, 248, 0.30)');
  vGrad.addColorStop(0.78, 'rgba(168, 85, 247, 0.18)');
  vGrad.addColorStop(0.94, 'rgba(0, 229, 255, 0.65)');
  vGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  const hexR = 24;
  const hexW = hexR * Math.sqrt(3);
  const hexH = hexR * 1.5;
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.58)';
  ctx.lineWidth = 2;
  for (let row = -1; row < h / hexH + 2; row++) {
    for (let col = -1; col < w / hexW + 2; col++) {
      const x = col * hexW + (row % 2 === 0 ? 0 : hexW * 0.5);
      const y = row * hexH;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = x + Math.cos(a) * hexR;
        const py = y + Math.sin(a) * hexR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(0, h - 10, w, 6);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.65)';
  ctx.fillRect(0, 14, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(32, 1);
  tex.needsUpdate = true;
  return tex;
}

function createSkyscraperTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070a18';
  ctx.fillRect(0, 0, w, h);

  // Structural vertical steel columns
  ctx.fillStyle = '#0f162c';
  for (let x = 0; x < w; x += 32) {
    ctx.fillRect(x, 0, 6, h);
  }
  ctx.fillStyle = '#0c1224';
  for (let y = 0; y < h; y += 64) {
    ctx.fillRect(0, y, w, 5);
  }

  const palette = ['#00E5FF', '#A855F7', '#EC4899', '#FF9100', '#38BDF8'];
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 4; row < 44; row++) {
    const y = row * 11;
    const bandLit = nextRand() > 0.36;
    const bandColor = palette[Math.floor(nextRand() * palette.length)];
    for (let col = 1; col < 15; col++) {
      if (!bandLit && nextRand() > 0.2) continue;
      if (nextRand() < 0.45) continue;
      const x = col * 16 + 3;
      ctx.fillStyle = nextRand() < 0.7 ? bandColor : '#E0F2FE';
      ctx.globalAlpha = 0.4 + nextRand() * 0.52;
      ctx.fillRect(x, y, 8, 4);
    }
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#00E5FF';
  ctx.fillRect(2, 0, 2.5, h);
  ctx.fillStyle = '#EC4899';
  ctx.fillRect(w - 4.5, 0, 2.5, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp procedural holographic sign textures for Sector Entrance Gates
 * and towering Cyberpunk Skyline Billboards.
 */
function createHoloSignTexture(
  topCode: string,
  mainLabel: string,
  primaryColor: string,
  secondaryColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(5, 8, 22, 0.88)';
  ctx.fillRect(0, 0, w, h);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Crisp glowing outer frame with corner brackets
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = primaryColor;
  ctx.fillRect(8, 8, 34, 8);
  ctx.fillRect(w - 42, 8, 34, 8);
  ctx.fillRect(8, h - 16, 34, 8);
  ctx.fillRect(w - 42, h - 16, 34, 8);

  // Top sector code badge
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = secondaryColor;
  ctx.fillText(topCode, w / 2, 48);

  // Main district title
  ctx.font = 'bold 46px sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = primaryColor;
  ctx.shadowBlur = 14;
  ctx.fillText(mainLabel, w / 2, 114);
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a monumental 3D Cyberpunk Sector Entrance Gate Arch with unique district architecture
 * and an overhead procedural Holographic Sector Sign facing the arena interior.
 */
function buildSectorEntranceGate(
  sector: (typeof SIX_CYBERPUNK_SECTORS)[number],
  maxAnisotropy: number,
  disposables: { dispose(): void }[]
): { group: THREE.Group; spinner: THREE.Object3D } {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x161d2e,
    roughness: 0.42,
    metalness: 0.84,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f1c,
    roughness: 0.62,
    metalness: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: sector.hex,
    emissive: sector.hex,
    emissiveIntensity: 2.6,
    roughness: 0.18,
    metalness: 0.12,
    toneMapped: false,
  });
  const secGlowMat = new THREE.MeshStandardMaterial({
    color: sector.secondaryHex,
    emissive: sector.secondaryHex,
    emissiveIntensity: 2.1,
    roughness: 0.2,
    metalness: 0.15,
    toneMapped: false,
  });

  // Heavy beveled twin gate pylons
  const pylonGeo = new THREE.BoxGeometry(4.6, 19.5, 5.2);
  const leftPylon = new THREE.Mesh(pylonGeo, steelMat);
  leftPylon.position.set(-12.5, 9.75, 0);
  const rightPylon = new THREE.Mesh(pylonGeo, steelMat);
  rightPylon.position.set(12.5, 9.75, 0);
  group.add(leftPylon, rightPylon);

  // Diagonal structural armor buttresses flanking each pylon
  const braceGeo = new THREE.BoxGeometry(2.2, 13, 3.4);
  const leftBrace = new THREE.Mesh(braceGeo, darkMat);
  leftBrace.position.set(-16.0, 5.8, -0.8);
  leftBrace.rotation.z = -0.3;
  const rightBrace = new THREE.Mesh(braceGeo, darkMat);
  rightBrace.position.set(16.0, 5.8, -0.8);
  rightBrace.rotation.z = 0.3;
  group.add(leftBrace, rightBrace);

  // Crisp vertical neon conduit inlays
  const stripGeo = new THREE.BoxGeometry(0.62, 16.5, 1.0);
  const leftStrip = new THREE.Mesh(stripGeo, glowMat);
  leftStrip.position.set(-10.0, 9.8, 2.3);
  const rightStrip = new THREE.Mesh(stripGeo, glowMat);
  rightStrip.position.set(10.0, 9.8, 2.3);
  group.add(leftStrip, rightStrip);

  // Overhead structural truss lintel
  const lintelGeo = new THREE.BoxGeometry(31, 3.4, 5.4);
  const lintel = new THREE.Mesh(lintelGeo, darkMat);
  lintel.position.set(0, 19.8, 0);
  group.add(lintel);

  const trimGeo = new THREE.BoxGeometry(26, 0.72, 0.72);
  const lintelTrim = new THREE.Mesh(trimGeo, glowMat);
  lintelTrim.position.set(0, 18.2, 2.8);
  group.add(lintelTrim);

  // Procedural Holographic Sector Sign mounted cleanly in the midground vista facing inward (+Z)
  const signTex = createHoloSignTexture(
    sector.code,
    sector.name,
    sector.color,
    sector.secondaryColor,
    maxAnisotropy
  );
  const signGeo = new THREE.PlaneGeometry(24, 7.2);
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0, 24.6, 1.2);
  group.add(signMesh);

  // District-specific signature 3D silhouette crowning each gate
  const spinner = new THREE.Group();
  spinner.position.set(0, 31.4, 0);
  group.add(spinner);

  if (sector.index === 1) {
    // SPIKE DISTRICT: Hydraulic mechanical piston towers & spiked crown
    const stackGeo = new THREE.CylinderGeometry(1.5, 2.2, 11, 8);
    const sL = new THREE.Mesh(stackGeo, steelMat);
    sL.position.set(-11, 25.5, -1);
    const sR = new THREE.Mesh(stackGeo, steelMat);
    sR.position.set(11, 25.5, -1);
    group.add(sL, sR);
    const gear = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.62, 8, 6), glowMat);
    spinner.add(gear);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(1.8, 5.5, 5), secGlowMat);
    spinner.add(spike);
  } else if (sector.index === 2) {
    // PHANTOM GRID: Floating purple holographic monoliths & wireframe diamond
    const cubeGeo = new THREE.OctahedronGeometry(3.2, 0);
    const wireMat = new THREE.MeshBasicMaterial({
      color: sector.hex,
      wireframe: true,
      toneMapped: false,
    });
    const mono = new THREE.Mesh(cubeGeo, wireMat);
    spinner.add(mono);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.25, 8, 24), secGlowMat);
    ring.rotation.x = Math.PI * 0.35;
    spinner.add(ring);
    disposables.push(cubeGeo, wireMat);
  } else if (sector.index === 3) {
    // INFERNO DISTRICT: Volcanic smelter chimney stacks + molten core reactor
    const chimGeo = new THREE.CylinderGeometry(1.9, 2.8, 13, 8);
    const cL = new THREE.Mesh(chimGeo, darkMat);
    cL.position.set(-12, 26.5, -1);
    const cR = new THREE.Mesh(chimGeo, darkMat);
    cR.position.set(12, 26.5, -1);
    group.add(cL, cR);
    const ventGeo = new THREE.TorusGeometry(2.0, 0.32, 8, 14);
    const vL = new THREE.Mesh(ventGeo, glowMat);
    vL.rotation.x = Math.PI / 2;
    vL.position.set(-12, 33, -1);
    const vR = new THREE.Mesh(ventGeo, glowMat);
    vR.rotation.x = Math.PI / 2;
    vR.position.set(12, 33, -1);
    group.add(vL, vR);
    const magmaOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.8, 0), glowMat);
    spinner.add(magmaOrb);
  } else if (sector.index === 4) {
    // LASER DISTRICT: High-tech glass security fins + laser scanner crystal
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.7,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.55,
    });
    const finGeo = new THREE.BoxGeometry(1.1, 10, 2.4);
    for (let f = -1; f <= 1; f += 2) {
      const fin = new THREE.Mesh(finGeo, glassMat);
      fin.position.set(f * 13.5, 25.0, 0.5);
      group.add(fin);
    }
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), glowMat);
    prism.scale.set(0.75, 1.5, 0.75);
    spinner.add(prism);
    const scannerRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.22, 8, 28), secGlowMat);
    spinner.add(scannerRing);
    disposables.push(glassMat, finGeo);
  } else if (sector.index === 5) {
    // VOLT DISTRICT: Twin blue Tesla coils with capacitor rings
    const coilGeo = new THREE.CylinderGeometry(0.9, 1.4, 12, 8);
    const tL = new THREE.Mesh(coilGeo, steelMat);
    tL.position.set(-12.5, 26.0, 0);
    const tR = new THREE.Mesh(coilGeo, steelMat);
    tR.position.set(12.5, 26.0, 0);
    group.add(tL, tR);
    const capGeo = new THREE.TorusGeometry(2.2, 0.26, 8, 18);
    for (let k = 0; k < 2; k++) {
      const c1 = new THREE.Mesh(capGeo, glowMat);
      c1.rotation.x = Math.PI / 2;
      c1.position.set(-12.5, 25.5 + k * 3.2, 0);
      const c2 = new THREE.Mesh(capGeo, glowMat);
      c2.rotation.x = Math.PI / 2;
      c2.position.set(12.5, 25.5 + k * 3.2, 0);
      group.add(c1, c2);
    }
    const arcOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), glowMat);
    spinner.add(arcOrb);
    disposables.push(coilGeo, capGeo);
  } else {
    // IRON DISTRICT: Heavy mechanical pipe gantry & industrial warning turbine
    const pipeGeo = new THREE.CylinderGeometry(1.1, 1.1, 28, 10);
    pipeGeo.rotateZ(Math.PI / 2);
    const pipe = new THREE.Mesh(pipeGeo, steelMat);
    pipe.position.set(0, 22.0, -1.6);
    group.add(pipe);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.65, 8, 8), glowMat);
    spinner.add(wheel);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3.2, 8), secGlowMat);
    axle.rotation.x = Math.PI / 2;
    spinner.add(axle);
    disposables.push(pipeGeo);
  }

  disposables.push(steelMat, darkMat, glowMat, secGlowMat, pylonGeo, braceGeo, stripGeo, lintelGeo, trimGeo, signTex, signGeo, signMat);
  return { group, spinner };
}

export function createArenaWorld3D(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  hardwareMaxAnisotropy: number,
  initialTextureSize: 512 | 1024 | 2048 = 2048,
  initialMicroDetailLevel: 0 | 1 | 2 | 3 = 2,
  initialBumpSize: 0 | 512 | 1024 = 512
): ArenaWorld3D {
  const root = new THREE.Group();
  scene.add(root);

  const disposables: { dispose(): void }[] = [];
  const landmarkSpinners: THREE.Object3D[] = [];

  // Atmospheric dark cyberpunk night sky & distance fog (modulated dynamically per sector by renderer3d)
  scene.background = new THREE.Color(0x060b1f);
  scene.fog = new THREE.FogExp2(0x060b1f, 0.0022);

  // Balanced 3-point atmospheric lighting: cool blue zenith, dark violet bounce, crisp key light
  const hemiLight = new THREE.HemisphereLight(0x4ea8de, 0x120926, 0.62);
  hemiLight.position.set(0, 145, 0);
  root.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xdbeafe, 1.52);
  keyLight.position.set(40, 78, 48);
  const keyTarget = new THREE.Object3D();
  root.add(keyTarget);
  keyLight.target = keyTarget;

  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 195;
  const d = 56;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.04;
  keyLight.castShadow = !isSoftwareGl;
  root.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc084fc, 0.78);
  rimLight.position.set(-76, 48, -92);
  root.add(rimLight);

  // =========================================================================
  // 1. PBR 6-SECTOR CIRCULAR ARENA FLOOR + CLOSE-UP MICRO-DETAIL LAYER + RIBS
  // =========================================================================
  let floorTexSize: 512 | 1024 | 2048 = initialTextureSize;
  let floorRoughSize: 256 | 512 | 1024 = initialTextureSize >= 2048 ? 1024 : initialTextureSize >= 1024 ? 512 : 256;
  let floorBumpSize: 0 | 512 | 1024 = initialBumpSize;
  let floorMicroLevel: 0 | 1 | 2 | 3 = initialMicroDetailLevel;
  let floorAniso = Math.max(1, Math.min(hardwareMaxAnisotropy, initialMicroDetailLevel >= 3 ? 16 : initialMicroDetailLevel >= 2 ? 8 : initialMicroDetailLevel >= 1 ? 4 : 1));
  let floorBumpScale = initialMicroDetailLevel >= 3 ? 0.36 : initialMicroDetailLevel >= 2 ? 0.24 : 0;

  const initialFloorSet = createFloorTextures(
    floorAniso,
    floorTexSize,
    floorRoughSize,
    floorBumpSize,
    floorMicroLevel
  );

  const floorGeo = new THREE.CircleGeometry(ARENA_RADIUS + 0.8, 120);
  const floorMat = new THREE.MeshStandardMaterial({
    map: initialFloorSet.colorMap,
    roughnessMap: initialFloorSet.roughnessMap,
    bumpMap: initialFloorSet.bumpMap,
    bumpScale: floorBumpScale,
    roughness: 0.9,
    metalness: 0.2,
    envMapIntensity: 0.46,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = !isSoftwareGl;
  root.add(floorMesh);
  disposables.push(floorGeo, floorMat);

  // High-frequency tiled micro-panel armor detail overlay (visible on HIGH & ULTRA floor detail)
  const microDetailTex = createFloorMicroDetailTexture(floorAniso, 36);
  const microDetailGeo = new THREE.CircleGeometry(ARENA_RADIUS + 0.4, 96);
  const microDetailMat = new THREE.MeshBasicMaterial({
    map: microDetailTex,
    transparent: true,
    opacity: floorMicroLevel >= 3 ? 0.36 : 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const microDetailMesh = new THREE.Mesh(microDetailGeo, microDetailMat);
  microDetailMesh.rotation.x = -Math.PI / 2;
  microDetailMesh.position.y = 0.015;
  microDetailMesh.visible = floorMicroLevel >= 2;
  root.add(microDetailMesh);
  disposables.push(microDetailTex, microDetailGeo, microDetailMat);

  // Raised 3D flush metallic radial divider ribs between the 6 sectors (low 0.14u bevel — zero obstruction)
  const ribLen = OUTER_RING_INNER_RADIUS - CENTRAL_CORE_RADIUS;
  const ribMidR = (CENTRAL_CORE_RADIUS + OUTER_RING_INNER_RADIUS) * 0.5;
  const ribGeo = new THREE.BoxGeometry(ribLen, 0.14, 1.15);
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.86,
  });
  const ribInst = new THREE.InstancedMesh(ribGeo, ribMat, 6);
  const ribNeonGeo = new THREE.BoxGeometry(ribLen - 2, 0.17, 0.22);
  const ribNeonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.35, 1.95),
    toneMapped: false,
  });
  const ribNeonInst = new THREE.InstancedMesh(ribNeonGeo, ribNeonMat, 6);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const dividerDegs = [-150, -90, -30, 30, 90, 150];
  for (let i = 0; i < 6; i++) {
    const rad = (dividerDegs[i] * Math.PI) / 180;
    dummy.position.set(Math.cos(rad) * ribMidR, 0.05, Math.sin(rad) * ribMidR);
    dummy.rotation.set(0, -rad, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
    ribNeonInst.setMatrixAt(i, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribNeonInst.instanceMatrix.needsUpdate = true;

  // Dedicated 3D Environment Groups for strict Personal Sector Isolation
  const coliseumOnlyGroup = new THREE.Group();
  const energyCoreSharedGroup = new THREE.Group();
  const energyCoreIsolatedGroup = new THREE.Group();
  const citySkylineGroup = new THREE.Group();
  const neonCityIsolatedGroup = new THREE.Group();
  const industrialIsolatedGroup = new THREE.Group();

  root.add(
    coliseumOnlyGroup,
    energyCoreSharedGroup,
    energyCoreIsolatedGroup,
    citySkylineGroup,
    neonCityIsolatedGroup,
    industrialIsolatedGroup
  );

  energyCoreIsolatedGroup.visible = false;
  neonCityIsolatedGroup.visible = false;
  industrialIsolatedGroup.visible = false;

  coliseumOnlyGroup.add(ribInst, ribNeonInst);
  disposables.push(ribGeo, ribMat, ribNeonGeo, ribNeonMat);

  // Central Bomb Core holographic floor ring + expanding ambient pulse
  const nexusGeo = new THREE.RingGeometry(CENTRAL_CORE_RADIUS - 0.55, CENTRAL_CORE_RADIUS + 0.35, 72);
  const nexusMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.16, 1.32, 1.92),
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const nexusRing = new THREE.Mesh(nexusGeo, nexusMat);
  nexusRing.rotation.x = -Math.PI / 2;
  nexusRing.position.y = 0.05;
  energyCoreSharedGroup.add(nexusRing);
  disposables.push(nexusGeo, nexusMat);

  const pulseGeo = new THREE.RingGeometry(0.86, 1.0, 48);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.45, 2.05),
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const corePulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  corePulseRing.rotation.x = -Math.PI / 2;
  corePulseRing.position.y = 0.06;
  energyCoreSharedGroup.add(corePulseRing);
  disposables.push(pulseGeo, pulseMat);

  // =========================================================================
  // 2. ARMORED CIRCULAR PERIMETER WALL, BUTTRESSES & HDR ENERGY BARRIER
  // =========================================================================
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0f162c,
    roughness: 0.45,
    metalness: 0.78,
  });
  const innerWallGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 0.5, ARENA_RADIUS + 0.5, 5.2, 96, 1, true);
  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0x141e3c,
    roughness: 0.38,
    metalness: 0.82,
    side: THREE.BackSide,
  });
  const innerWall = new THREE.Mesh(innerWallGeo, innerWallMat);
  innerWall.position.y = 2.6;
  root.add(innerWall);

  const wallCapGeo = new THREE.RingGeometry(ARENA_RADIUS + 0.45, ARENA_RADIUS + 7.2, 96);
  const wallCap = new THREE.Mesh(wallCapGeo, wallMat);
  wallCap.rotation.x = -Math.PI / 2;
  wallCap.position.y = 5.22;
  root.add(wallCap);

  const topRailGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.7, 0.44, 10, 108);
  const topRailMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.0,
    roughness: 0.2,
    metalness: 0.1,
    toneMapped: false,
  });
  const topRail = new THREE.Mesh(topRailGeo, topRailMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 5.35;
  root.add(topRail);
  disposables.push(wallMat, innerWallGeo, innerWallMat, wallCapGeo, topRailGeo, topRailMat);

  // 36 Instanced Armored Perimeter Buttress Pillars colored by their Cyberpunk Sector
  const pillarCount = 36;
  const pillarGeo = new THREE.BoxGeometry(3.6, 11.2, 5.8);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x162040,
    roughness: 0.38,
    metalness: 0.82,
  });
  const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);

  const beaconGeo = new THREE.BoxGeometry(1.05, 8.6, 0.85);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, pillarCount);

  for (let i = 0; i < pillarCount; i++) {
    const angle = (i / pillarCount) * Math.PI * 2;
    const r = ARENA_RADIUS + 3.5;
    dummy.position.set(Math.cos(angle) * r, 5.6, Math.sin(angle) * r);
    dummy.rotation.set(0, -angle + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pillarInst.setMatrixAt(i, dummy.matrix);

    const br = ARENA_RADIUS + 0.55;
    dummy.position.set(Math.cos(angle) * br, 6.0, Math.sin(angle) * br);
    dummy.updateMatrix();
    beaconInst.setMatrixAt(i, dummy.matrix);

    let deg = (angle * 180) / Math.PI;
    if (deg > 180) deg -= 360;
    if (deg < -150) deg += 360;
    const sec =
      SIX_CYBERPUNK_SECTORS.find((s) => deg >= s.startDeg && deg < s.endDeg) ??
      SIX_CYBERPUNK_SECTORS[5];
    color.setHex(sec.hex);
    beaconInst.setColorAt(i, color);
  }
  pillarInst.instanceMatrix.needsUpdate = true;
  beaconInst.instanceMatrix.needsUpdate = true;
  if (beaconInst.instanceColor) beaconInst.instanceColor.needsUpdate = true;
  root.add(pillarInst, beaconInst);
  disposables.push(pillarGeo, pillarMat, beaconGeo, beaconMat);

  // Animated HDR Neon Energy Barrier
  const barrierTexture = createBarrierTexture();
  const barrierGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 0.15, ARENA_RADIUS + 0.15, 9.6, 96, 1, true);
  const barrierMaterial = new THREE.MeshBasicMaterial({
    map: barrierTexture,
    color: new THREE.Color(0.14, 1.12, 1.68),
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const barrierMesh = new THREE.Mesh(barrierGeo, barrierMaterial);
  barrierMesh.position.y = 4.8;
  root.add(barrierMesh);
  disposables.push(barrierTexture, barrierGeo, barrierMaterial);

  // =========================================================================
  // 3. SIX MONUMENTAL 3D SECTOR ENTRANCE GATES + OVERHEAD FUTURISTIC SKYBRIDGES
  // =========================================================================
  for (let i = 0; i < SIX_CYBERPUNK_SECTORS.length; i++) {
    const sector = SIX_CYBERPUNK_SECTORS[i];
    const midRad = (sector.midDeg * Math.PI) / 180;
    const { group, spinner } = buildSectorEntranceGate(
      sector,
      Math.max(1, Math.min(8, hardwareMaxAnisotropy)),
      disposables
    );
    const gateR = ARENA_RADIUS + 6.4;
    group.position.set(Math.cos(midRad) * gateR, 0, Math.sin(midRad) * gateR);
    group.lookAt(0, 0, 0);
    coliseumOnlyGroup.add(group);
    landmarkSpinners.push(spinner);
  }

  // 6 Elevated Futuristic Perimeter Skybridges linking adjacent sector towers high overhead (y = 30)
  const bridgeSpan = 2 * (ARENA_RADIUS + 14) * Math.sin(Math.PI / 6);
  const bridgeGeo = new THREE.BoxGeometry(bridgeSpan * 0.72, 2.2, 4.4);
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0x10172a,
    roughness: 0.45,
    metalness: 0.8,
  });
  const bridgeRailGeo = new THREE.BoxGeometry(bridgeSpan * 0.72, 0.35, 0.35);
  const bridgeRailMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.25, 1.85),
    toneMapped: false,
  });
  const bridgeInst = new THREE.InstancedMesh(bridgeGeo, bridgeMat, 6);
  const bridgeRailInst = new THREE.InstancedMesh(bridgeRailGeo, bridgeRailMat, 6);
  for (let i = 0; i < 6; i++) {
    const rad = (dividerDegs[i] * Math.PI) / 180;
    const r = ARENA_RADIUS + 16;
    dummy.position.set(Math.cos(rad) * r, 29.5, Math.sin(rad) * r);
    dummy.rotation.set(0, -rad + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bridgeInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(Math.cos(rad) * (r - 2.3), 29.8, Math.sin(rad) * (r - 2.3));
    dummy.updateMatrix();
    bridgeRailInst.setMatrixAt(i, dummy.matrix);
  }
  bridgeInst.instanceMatrix.needsUpdate = true;
  bridgeRailInst.instanceMatrix.needsUpdate = true;
  coliseumOnlyGroup.add(bridgeInst, bridgeRailInst);
  disposables.push(bridgeGeo, bridgeMat, bridgeRailGeo, bridgeRailMat);

  // =========================================================================
  // 4. CENTRAL BOMB CORE — Suspended Multi-Ring Holographic Reactor (y = 20)
  // =========================================================================
  const centralHoloGroup = new THREE.Group();
  centralHoloGroup.position.set(0, 20.0, 0);
  const holoRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.18, 1.5, 2.15),
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const holoRingOuter = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.2, 8, 44), holoRingMat);
  holoRingOuter.rotation.x = Math.PI * 0.42;
  centralHoloGroup.add(holoRingOuter);

  const holoRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.16, 8, 36),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.25, 0.35, 2.0),
      transparent: true,
      opacity: 0.66,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  holoRingInner.rotation.y = Math.PI * 0.3;
  centralHoloGroup.add(holoRingInner);

  const holoCoreGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.5, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.28, 1.85, 2.3),
      transparent: true,
      opacity: 0.84,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  centralHoloGroup.add(holoCoreGem);
  energyCoreSharedGroup.add(centralHoloGroup);
  landmarkSpinners.push(centralHoloGroup);

  const coreBeamGeo = new THREE.CylinderGeometry(0.6, 3.0, 20.0, 12, 1, true);
  const coreBeamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.12, 1.22, 1.78),
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const coreBeam = new THREE.Mesh(coreBeamGeo, coreBeamMat);
  coreBeam.position.y = 10.0;
  energyCoreSharedGroup.add(coreBeam);
  disposables.push(coreBeamGeo, coreBeamMat);

  // 18 Glowing Energy Pillars ringing the perimeter curb (matched to 6 sector colors)
  const energyPillarCount = 18;
  const ePillarShaftGeo = new THREE.CylinderGeometry(0.55, 0.78, 17, 8);
  const ePillarShaftMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.35, 1.35, 1.35),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const ePillarInst = new THREE.InstancedMesh(ePillarShaftGeo, ePillarShaftMat, energyPillarCount);
  for (let i = 0; i < energyPillarCount; i++) {
    const a = (i / energyPillarCount) * Math.PI * 2 + Math.PI / 18;
    const r = ARENA_RADIUS + 2.1;
    dummy.position.set(Math.cos(a) * r, 8.8, Math.sin(a) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ePillarInst.setMatrixAt(i, dummy.matrix);

    let deg = (a * 180) / Math.PI;
    if (deg > 180) deg -= 360;
    if (deg < -150) deg += 360;
    const sec =
      SIX_CYBERPUNK_SECTORS.find((s) => deg >= s.startDeg && deg < s.endDeg) ??
      SIX_CYBERPUNK_SECTORS[5];
    color.setHex(sec.hex);
    ePillarInst.setColorAt(i, color);
  }
  ePillarInst.instanceMatrix.needsUpdate = true;
  if (ePillarInst.instanceColor) ePillarInst.instanceColor.needsUpdate = true;
  root.add(ePillarInst);
  disposables.push(ePillarShaftGeo, ePillarShaftMat);

  // 4 Selective Sector Atmospheric PointLights (toggled by QualityPreset)
  const envLights: THREE.PointLight[] = [];
  const coreLight = new THREE.PointLight(0x00e5ff, 48, 110, 1.5);
  coreLight.position.set(0, 19, 0);
  root.add(coreLight);
  envLights.push(coreLight);

  const infernoLight = new THREE.PointLight(0xff4500, 44, 130, 1.5);
  infernoLight.position.set(100, 18, 0);
  root.add(infernoLight);
  envLights.push(infernoLight);

  const phantomLight = new THREE.PointLight(0xd946ef, 42, 130, 1.5);
  phantomLight.position.set(50, 18, -88);
  root.add(phantomLight);
  envLights.push(phantomLight);

  const voltLight = new THREE.PointLight(0x00f5d4, 42, 130, 1.5);
  voltLight.position.set(-50, 18, 88);
  root.add(voltLight);
  envLights.push(voltLight);

  for (let i = 0; i < envLights.length; i++) {
    envLights[i].visible = !isSoftwareGl;
  }

  // =========================================================================
  // 5. BACKGROUND LAYER: MULTI-RING CYBERPUNK SKYLINE + HOLOGRAPHIC BILLBOARDS
  // =========================================================================
  const outerDeckGeo = new THREE.RingGeometry(ARENA_RADIUS + 7.0, 580, 64);
  const outerDeckMat = new THREE.MeshStandardMaterial({
    color: 0x050714,
    roughness: 0.92,
    metalness: 0.2,
  });
  const outerDeck = new THREE.Mesh(outerDeckGeo, outerDeckMat);
  outerDeck.rotation.x = -Math.PI / 2;
  outerDeck.position.y = -0.35;
  root.add(outerDeck);
  disposables.push(outerDeckGeo, outerDeckMat);

  const cityTex = createSkyscraperTexture();
  const buildingCount = 84;
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  const buildingMat = new THREE.MeshStandardMaterial({
    map: cityTex,
    emissiveMap: cityTex,
    emissive: new THREE.Color(0xcbd5ff),
    emissiveIntensity: 0.68,
    roughness: 0.52,
    metalness: 0.55,
  });
  const cityInst = new THREE.InstancedMesh(buildingGeo, buildingMat, buildingCount);

  const roofGeo = new THREE.BoxGeometry(1.04, 0.95, 1.04);
  const roofMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, buildingCount);

  const spireGeo = new THREE.CylinderGeometry(0.12, 0.55, 18, 6);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.6,
    roughness: 0.4,
    metalness: 0.8,
  });
  const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, buildingCount);

  const cityPalette = [0x00e5ff, 0xd946ef, 0xff4500, 0x38bdf8, 0x00f5d4, 0xf59e0b];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < buildingCount; i++) {
    const ringLayer = i < 40 ? 0 : 1;
    const baseAngle =
      ringLayer === 0
        ? (i / 40) * Math.PI * 2
        : ((i - 40) / (buildingCount - 40)) * Math.PI * 2 + 0.08;
    const dist =
      ringLayer === 0
        ? ARENA_RADIUS + 28 + rand() * 40
        : ARENA_RADIUS + 78 + rand() * 76;
    const w = 12 + rand() * 17;
    const depth = 12 + rand() * 17;
    const h = ringLayer === 0 ? 44 + rand() * 70 : 72 + rand() * 94;

    const bx = Math.cos(baseAngle) * dist;
    const bz = Math.sin(baseAngle) * dist;

    dummy.position.set(bx, h * 0.5 - 0.5, bz);
    dummy.rotation.set(0, -baseAngle, 0);
    dummy.scale.set(w, h, depth);
    dummy.updateMatrix();
    cityInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bx, h - 0.25, bz);
    dummy.scale.set(w, 1, depth);
    dummy.updateMatrix();
    roofInst.setMatrixAt(i, dummy.matrix);

    // Tall communication spires on every second skyscraper
    if (i % 2 === 0) {
      dummy.position.set(bx, h + 8.5, bz);
      dummy.scale.set(1, 0.7 + rand() * 0.9, 1);
    } else {
      dummy.position.set(0, -100, 0);
      dummy.scale.set(0.01, 0.01, 0.01);
    }
    dummy.updateMatrix();
    spireInst.setMatrixAt(i, dummy.matrix);

    color.setHex(cityPalette[i % cityPalette.length]);
    roofInst.setColorAt(i, color);
  }
  cityInst.instanceMatrix.needsUpdate = true;
  roofInst.instanceMatrix.needsUpdate = true;
  spireInst.instanceMatrix.needsUpdate = true;
  if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
  citySkylineGroup.add(cityInst, roofInst, spireInst);
  disposables.push(cityTex, buildingGeo, buildingMat, roofGeo, roofMat, spireGeo, spireMat);

  // 6 Large Procedural Holographic Skyline Billboards floating against inner skyscrapers
  const billboardDefs = [
    { deg: -120, code: 'NEXUS · 01', label: 'CYBER CORE', c1: '#FF9100', c2: '#FACC15' },
    { deg: -60, code: 'GRID · 02', label: 'PHANTOM OS', c1: '#D946EF', c2: '#E879F9' },
    { deg: 0, code: 'FORGE · 03', label: 'MAGMA TECH', c1: '#FF4500', c2: '#FB923C' },
    { deg: 60, code: 'OPTIC · 04', label: 'AETHER SEC', c1: '#38BDF8', c2: '#67E8F9' },
    { deg: 120, code: 'TESLA · 05', label: 'VOLT CORP', c1: '#00F5D4', c2: '#38BDF8' },
    { deg: 180, code: 'TITAN · 06', label: 'IRON WORKS', c1: '#F59E0B', c2: '#FDE047' },
  ];
  const holoBillboards: THREE.Mesh[] = [];
  const billboardGeo = new THREE.PlaneGeometry(46, 14.5);
  for (let i = 0; i < billboardDefs.length; i++) {
    const bd = billboardDefs[i];
    const tex = createHoloSignTexture(
      bd.code,
      bd.label,
      bd.c1,
      bd.c2,
      Math.max(1, Math.min(8, hardwareMaxAnisotropy))
    );
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(billboardGeo, mat);
    const rad = ((bd.deg + 26) * Math.PI) / 180;
    const dist = ARENA_RADIUS + 34;
    mesh.position.set(Math.cos(rad) * dist, 56 + (i % 2) * 10, Math.sin(rad) * dist);
    mesh.lookAt(0, 48, 0);
    citySkylineGroup.add(mesh);
    holoBillboards.push(mesh);
    disposables.push(tex, mat);
  }
  disposables.push(billboardGeo);

  // Skyline vertical searchlight beams
  const skyBeamCount = 12;
  const skyBeamGeo = new THREE.CylinderGeometry(0.55, 2.2, 200, 8, 1, true);
  const skyBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const skyBeams = new THREE.InstancedMesh(skyBeamGeo, skyBeamMat, skyBeamCount);
  for (let i = 0; i < skyBeamCount; i++) {
    const a = (i / skyBeamCount) * Math.PI * 2 + 0.25;
    const dist = ARENA_RADIUS + 58 + (i % 3) * 20;
    dummy.position.set(Math.cos(a) * dist, 100, Math.sin(a) * dist);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    skyBeams.setMatrixAt(i, dummy.matrix);
    color.setHex(cityPalette[i % cityPalette.length]);
    skyBeams.setColorAt(i, color);
  }
  skyBeams.instanceMatrix.needsUpdate = true;
  if (skyBeams.instanceColor) skyBeams.instanceColor.needsUpdate = true;
  citySkylineGroup.add(skyBeams);
  disposables.push(skyBeamGeo, skyBeamMat);

  // =========================================================================
  // 5B. PERSONAL SECTOR DEDICATED 3D ENVIRONMENTS (STRICT SECTOR ISOLATION)
  // =========================================================================

  // --- LEVEL 01: ENERGY CORE ISOLATED 3D STRUCTURES ---
  // Floating hexagonal energy platforms, perimeter cyan reactor towers & suspended holo rings
  {
    const hexPlatGeo = new THREE.CylinderGeometry(14, 11.5, 3.2, 6);
    const hexPlatMat = new THREE.MeshStandardMaterial({
      color: 0x07162c,
      emissive: 0x004d66,
      emissiveIntensity: 0.5,
      roughness: 0.28,
      metalness: 0.85,
    });
    const hexRimGeo = new THREE.TorusGeometry(13.6, 0.35, 8, 6);
    const hexRimMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 1.75, 2.35),
      toneMapped: false,
    });
    const energyColGeo = new THREE.CylinderGeometry(1.1, 1.4, 85, 8, 1, true);
    const energyColMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.15, 1.4, 2.15),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dist = ARENA_RADIUS + 26 + (i % 2) * 14;
      const platGroup = new THREE.Group();
      platGroup.position.set(Math.cos(a) * dist, 14 + (i % 3) * 6, Math.sin(a) * dist);

      const plat = new THREE.Mesh(hexPlatGeo, hexPlatMat);
      platGroup.add(plat);

      const rim = new THREE.Mesh(hexRimGeo, hexRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.8;
      platGroup.add(rim);

      const col = new THREE.Mesh(energyColGeo, energyColMat);
      col.position.y = 22;
      platGroup.add(col);

      energyCoreIsolatedGroup.add(platGroup);
    }

    // 3 Giant Concentric Holographic Orbital Rings suspended above the Energy Core arena
    const orbitRadii = [58, 96, 134];
    for (let i = 0; i < orbitRadii.length; i++) {
      const orbitGeo = new THREE.TorusGeometry(orbitRadii[i], 0.32, 8, 96);
      const orbitMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.16, 1.5, 2.2),
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const orbitMesh = new THREE.Mesh(orbitGeo, orbitMat);
      orbitMesh.rotation.x = Math.PI / 2;
      orbitMesh.position.y = 24 + i * 5;
      energyCoreIsolatedGroup.add(orbitMesh);
      landmarkSpinners.push(orbitMesh);
      disposables.push(orbitGeo, orbitMat);
    }
    disposables.push(hexPlatGeo, hexPlatMat, hexRimGeo, hexRimMat, energyColGeo, energyColMat);
  }

  // --- LEVEL 02: NEON CITY ISOLATED 3D STRUCTURES ---
  // Cyberpunk neon street archway portals, elevated holographic rooftop platforms & magenta/cyan laser beams
  {
    const archPylonGeo = new THREE.BoxGeometry(2.6, 22, 2.6);
    const archHeaderGeo = new THREE.BoxGeometry(30, 2.4, 2.8);
    const archDarkMat = new THREE.MeshStandardMaterial({
      color: 0x0c0720,
      roughness: 0.35,
      metalness: 0.82,
    });
    const neonMagMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.1, 0.35, 2.25),
      toneMapped: false,
    });
    const neonCyanMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 1.75, 2.3),
      toneMapped: false,
    });
    const neonStripGeo = new THREE.BoxGeometry(29.5, 0.45, 3.0);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = ARENA_RADIUS + 8.5;
      const arch = new THREE.Group();
      arch.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      arch.lookAt(0, 0, 0);

      const pL = new THREE.Mesh(archPylonGeo, archDarkMat);
      pL.position.set(-13.5, 11, 0);
      const pR = new THREE.Mesh(archPylonGeo, archDarkMat);
      pR.position.set(13.5, 11, 0);
      const hdr = new THREE.Mesh(archHeaderGeo, archDarkMat);
      hdr.position.set(0, 22, 0);
      const strip = new THREE.Mesh(neonStripGeo, i % 2 === 0 ? neonMagMat : neonCyanMat);
      strip.position.set(0, 20.6, 0);

      arch.add(pL, pR, hdr, strip);
      neonCityIsolatedGroup.add(arch);
    }

    // 10 Vertical Cyberpunk Magenta & Cyan Sky Laser Beams ringing the rooftop skyline (matching image_21a1aa26.png)
    const laserBeamGeo = new THREE.CylinderGeometry(0.45, 0.9, 180, 8, 1, true);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const r = ARENA_RADIUS + 20 + (i % 2) * 14;
      const beam = new THREE.Mesh(laserBeamGeo, i % 2 === 0 ? neonMagMat : neonCyanMat);
      beam.position.set(Math.cos(a) * r, 90, Math.sin(a) * r);
      neonCityIsolatedGroup.add(beam);
    }
    disposables.push(archPylonGeo, archHeaderGeo, archDarkMat, neonMagMat, neonCyanMat, neonStripGeo, laserBeamGeo);
  }

  // --- LEVEL 03: INDUSTRIAL ZONE ISOLATED 3D STRUCTURES ---
  // Heavy factory pipe gantries, suspended molten smelter cauldrons on steel chains, smokestacks & conveyor arches
  {
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1c212b,
      roughness: 0.45,
      metalness: 0.88,
    });
    const rustMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.55,
      metalness: 0.72,
    });
    const moltenMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.35, 1.05, 0.15),
      toneMapped: false,
    });
    const amberBeaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.35, 0.12),
      toneMapped: false,
    });

    const pipeColGeo = new THREE.CylinderGeometry(2.2, 2.6, 28, 12);
    const crossBeamGeo = new THREE.BoxGeometry(34, 2.6, 2.8);
    const cauldronBodyGeo = new THREE.CylinderGeometry(4.4, 3.1, 6.2, 14);
    const cauldronMoltenGeo = new THREE.CircleGeometry(4.0, 14);
    const chainGeo = new THREE.CylinderGeometry(0.32, 0.32, 14, 6);

    // 6 Perimeter Heavy Factory Pipeline Gantries & Smokestacks
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = ARENA_RADIUS + 10;
      const gantry = new THREE.Group();
      gantry.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      gantry.lookAt(0, 0, 0);

      const cL = new THREE.Mesh(pipeColGeo, ironMat);
      cL.position.set(-14, 14, 0);
      const cR = new THREE.Mesh(pipeColGeo, ironMat);
      cR.position.set(14, 14, 0);
      const beam = new THREE.Mesh(crossBeamGeo, rustMat);
      beam.position.set(0, 26.5, 0);

      gantry.add(cL, cR, beam);
      industrialIsolatedGroup.add(gantry);
    }

    // 8 Suspended Molten Smelter Cauldrons hanging from overhead gantry chains (matching image_24cca231.png)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = ARENA_RADIUS + 20;
      const cauldronGroup = new THREE.Group();
      cauldronGroup.position.set(Math.cos(a) * r, 15 + (i % 2) * 3, Math.sin(a) * r);

      const body = new THREE.Mesh(cauldronBodyGeo, ironMat);
      cauldronGroup.add(body);

      const molten = new THREE.Mesh(cauldronMoltenGeo, moltenMat);
      molten.rotation.x = -Math.PI / 2;
      molten.position.y = 3.15;
      cauldronGroup.add(molten);

      const chain = new THREE.Mesh(chainGeo, rustMat);
      chain.position.y = 10;
      cauldronGroup.add(chain);

      const rimRing = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.25, 8, 16), amberBeaconMat);
      rimRing.rotation.x = Math.PI / 2;
      rimRing.position.y = 2.6;
      cauldronGroup.add(rimRing);

      industrialIsolatedGroup.add(cauldronGroup);
    }

    disposables.push(
      ironMat,
      rustMat,
      moltenMat,
      amberBeaconMat,
      pipeColGeo,
      crossBeamGeo,
      cauldronBodyGeo,
      cauldronMoltenGeo,
      chainGeo
    );
  }

  // =========================================================================
  // 6. ENVIRONMENTAL ATMOSPHERE: CYBERPUNK RAIN, STEAM/SMOKE VENTS & ENERGY MOTES
  // =========================================================================

  // 6A. Local-volume Cyberpunk Rain Streaks (single LineSegments draw call, zero GC per frame)
  const MAX_RAIN = 540;
  const rainPositions = new Float32Array(MAX_RAIN * 2 * 3);
  const rainOffsetsX = new Float32Array(MAX_RAIN);
  const rainOffsetsZ = new Float32Array(MAX_RAIN);
  const rainHeights = new Float32Array(MAX_RAIN);
  const rainSpeeds = new Float32Array(MAX_RAIN);
  const rainSpan = 96;
  const rainCeiling = 34;

  for (let i = 0; i < MAX_RAIN; i++) {
    rainOffsetsX[i] = (rand() - 0.5) * rainSpan;
    rainOffsetsZ[i] = (rand() - 0.5) * rainSpan;
    rainHeights[i] = rand() * rainCeiling;
    rainSpeeds[i] = 36 + rand() * 18;
  }
  const rainGeo = new THREE.BufferGeometry();
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainPosAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainPosAttr);
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  root.add(rainLines);
  disposables.push(rainGeo, rainMat);

  // 6B. Rising Steam & Volcanic Smoke Vents anchored in Spike, Inferno & Iron Districts
  const MAX_STEAM = 76;
  const steamGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const steamInst = new THREE.InstancedMesh(steamGeo, steamMat, MAX_STEAM);
  steamInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  steamInst.frustumCulled = false;

  const ventAnchors: { x: number; z: number; hex: number }[] = [
    // Spike District steam vents
    { x: Math.cos((-138 * Math.PI) / 180) * 124, z: Math.sin((-138 * Math.PI) / 180) * 124, hex: 0x94a3b8 },
    { x: Math.cos((-106 * Math.PI) / 180) * 124, z: Math.sin((-106 * Math.PI) / 180) * 124, hex: 0x94a3b8 },
    // Inferno District volcanic smoke vents
    { x: Math.cos((-18 * Math.PI) / 180) * 120, z: Math.sin((-18 * Math.PI) / 180) * 120, hex: 0xfb923c },
    { x: Math.cos((16 * Math.PI) / 180) * 120, z: Math.sin((16 * Math.PI) / 180) * 120, hex: 0xff5722 },
    { x: Math.cos((0 * Math.PI) / 180) * 86, z: Math.sin((0 * Math.PI) / 180) * 86, hex: 0xea580c },
    // Iron District industrial exhaust vents
    { x: Math.cos((164 * Math.PI) / 180) * 124, z: Math.sin((164 * Math.PI) / 180) * 124, hex: 0x64748b },
    { x: Math.cos((196 * Math.PI) / 180) * 124, z: Math.sin((196 * Math.PI) / 180) * 124, hex: 0x78716c },
  ];
  const steamAnchorIdx = new Uint8Array(MAX_STEAM);
  const steamPhase = new Float32Array(MAX_STEAM);
  const steamDrift = new Float32Array(MAX_STEAM);
  for (let i = 0; i < MAX_STEAM; i++) {
    steamAnchorIdx[i] = i % ventAnchors.length;
    steamPhase[i] = rand();
    steamDrift[i] = (rand() - 0.5) * 3.8;
    color.setHex(ventAnchors[steamAnchorIdx[i]].hex);
    steamInst.setColorAt(i, color);
  }
  if (steamInst.instanceColor) steamInst.instanceColor.needsUpdate = true;
  root.add(steamInst);
  disposables.push(steamGeo, steamMat);

  // 6C. Floating Ambient Cyberpunk Energy Motes drifting gently across the arena
  const MAX_MOTES = 120;
  const moteGeo = new THREE.OctahedronGeometry(0.24, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const moteInst = new THREE.InstancedMesh(moteGeo, moteMat, MAX_MOTES);
  moteInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  moteInst.frustumCulled = false;
  const moteAngle = new Float32Array(MAX_MOTES);
  const moteRadius = new Float32Array(MAX_MOTES);
  const moteBaseY = new Float32Array(MAX_MOTES);
  const moteSpeed = new Float32Array(MAX_MOTES);
  for (let i = 0; i < MAX_MOTES; i++) {
    moteAngle[i] = rand() * Math.PI * 2;
    moteRadius[i] = 12 + Math.sqrt(rand()) * (ARENA_RADIUS - 18);
    moteBaseY[i] = 1.6 + rand() * 14.0;
    moteSpeed[i] = 0.04 + rand() * 0.08;
    color.setHex(cityPalette[i % cityPalette.length]);
    moteInst.setColorAt(i, color);
  }
  if (moteInst.instanceColor) moteInst.instanceColor.needsUpdate = true;
  root.add(moteInst);
  disposables.push(moteGeo, moteMat);

  const staticInstanced = [
    ribInst,
    ribNeonInst,
    pillarInst,
    beaconInst,
    bridgeInst,
    bridgeRailInst,
    ePillarInst,
    cityInst,
    roofInst,
    spireInst,
    skyBeams,
  ];
  for (let i = 0; i < staticInstanced.length; i++) {
    staticInstanced[i].computeBoundingSphere();
    staticInstanced[i].frustumCulled = true;
  }

  let activeEnvLightCount = isSoftwareGl ? 0 : envLights.length;
  let shadowsActive = !isSoftwareGl;
  let currentShadowMapSize = 1024;
  let animateBillboards = true;
  let skylineAllowed = true;
  let envAnimRate = 1.0;
  let envFrameTick = 0;
  let maxRainBudget = isSoftwareGl ? 160 : MAX_RAIN;
  let maxSteamBudget = isSoftwareGl ? 24 : MAX_STEAM;
  let maxMoteBudget = isSoftwareGl ? 36 : MAX_MOTES;
  const barrierProximityThresholdSq = (ARENA_RADIUS - 30) * (ARENA_RADIUS - 30);

  let currentWorldTheme: WorldEnvironmentTheme = 'COLISEUM_ALL';
  const themeFloorCache = new Map<WorldEnvironmentTheme, FloorTextureSet>();
  themeFloorCache.set('COLISEUM_ALL', initialFloorSet);

  const bindFloorTextureSet = (set: FloorTextureSet) => {
    floorMat.map = set.colorMap;
    floorMat.roughnessMap = set.roughnessMap;
    floorMat.bumpMap = set.bumpMap;
    floorMat.bumpScale = set.bumpMap ? floorBumpScale : 0;
    floorMat.needsUpdate = true;
  };

  const getOrCreateFloorSet = (theme: WorldEnvironmentTheme): FloorTextureSet => {
    const existing = themeFloorCache.get(theme);
    if (existing) return existing;
    const created =
      theme === 'COLISEUM_ALL'
        ? createFloorTextures(floorAniso, floorTexSize, floorRoughSize, floorBumpSize, floorMicroLevel)
        : createPersonalSectorFloorTextures(
            theme,
            floorAniso,
            floorTexSize,
            floorRoughSize,
            floorBumpSize,
            floorMicroLevel
          );
    themeFloorCache.set(theme, created);
    return created;
  };

  const applyThemeColorsToPerimeter = (paletteHexes: number[]) => {
    for (let i = 0; i < pillarCount; i++) {
      if (paletteHexes.length === 0) {
        const angle = (i / pillarCount) * Math.PI * 2;
        let deg = (angle * 180) / Math.PI;
        if (deg > 180) deg -= 360;
        if (deg < -150) deg += 360;
        const sec =
          SIX_CYBERPUNK_SECTORS.find((s) => deg >= s.startDeg && deg < s.endDeg) ??
          SIX_CYBERPUNK_SECTORS[5];
        color.setHex(sec.hex);
      } else {
        color.setHex(paletteHexes[i % paletteHexes.length]);
      }
      beaconInst.setColorAt(i, color);
    }
    if (beaconInst.instanceColor) beaconInst.instanceColor.needsUpdate = true;

    for (let i = 0; i < energyPillarCount; i++) {
      if (paletteHexes.length === 0) {
        const a = (i / energyPillarCount) * Math.PI * 2 + Math.PI / 18;
        let deg = (a * 180) / Math.PI;
        if (deg > 180) deg -= 360;
        if (deg < -150) deg += 360;
        const sec =
          SIX_CYBERPUNK_SECTORS.find((s) => deg >= s.startDeg && deg < s.endDeg) ??
          SIX_CYBERPUNK_SECTORS[5];
        color.setHex(sec.hex);
      } else {
        color.setHex(paletteHexes[i % paletteHexes.length]);
      }
      ePillarInst.setColorAt(i, color);
    }
    if (ePillarInst.instanceColor) ePillarInst.instanceColor.needsUpdate = true;
  };

  return {
    root,
    keyLight,
    keyTarget,
    barrierMaterial,
    barrierTexture,
    nexusRing,
    landmarkSpinners,
    getWorldTheme(): WorldEnvironmentTheme {
      return currentWorldTheme;
    },
    setWorldTheme(theme: WorldEnvironmentTheme): void {
      if (currentWorldTheme === theme) return;
      currentWorldTheme = theme;

      const floorSet = getOrCreateFloorSet(theme);
      bindFloorTextureSet(floorSet);

      // Strictly isolate 3D world architecture per Personal Sector
      coliseumOnlyGroup.visible = theme === 'COLISEUM_ALL';
      energyCoreSharedGroup.visible = theme === 'COLISEUM_ALL' || theme === 'ENERGY_CORE';
      energyCoreIsolatedGroup.visible = theme === 'ENERGY_CORE';
      citySkylineGroup.visible =
        skylineAllowed && (theme === 'COLISEUM_ALL' || theme === 'NEON_CITY');
      neonCityIsolatedGroup.visible = theme === 'NEON_CITY';
      industrialIsolatedGroup.visible = theme === 'INDUSTRIAL_ZONE';
      steamInst.visible =
        maxSteamBudget > 0 && (theme === 'COLISEUM_ALL' || theme === 'INDUSTRIAL_ZONE');

      if (theme === 'ENERGY_CORE') {
        topRailMat.color.setHex(0x00e5ff);
        topRailMat.emissive.setHex(0x00e5ff);
        barrierMaterial.color.setRGB(0.14, 1.35, 2.0);
        hemiLight.color.setHex(0x38bdf8);
        hemiLight.groundColor.setHex(0x020c1b);
        rimLight.color.setHex(0x00e5ff);
        coreLight.color.setHex(0x00e5ff);
        infernoLight.color.setHex(0x38bdf8);
        phantomLight.color.setHex(0x00e5ff);
        voltLight.color.setHex(0x38bdf8);
        applyThemeColorsToPerimeter([0x00e5ff, 0x38bdf8]);
      } else if (theme === 'NEON_CITY') {
        topRailMat.color.setHex(0xd946ef);
        topRailMat.emissive.setHex(0xd946ef);
        barrierMaterial.color.setRGB(1.65, 0.35, 1.95);
        hemiLight.color.setHex(0xc084fc);
        hemiLight.groundColor.setHex(0x140628);
        rimLight.color.setHex(0x00e5ff);
        coreLight.color.setHex(0xd946ef);
        infernoLight.color.setHex(0x00e5ff);
        phantomLight.color.setHex(0xa855f7);
        voltLight.color.setHex(0x38bdf8);
        applyThemeColorsToPerimeter([0xd946ef, 0x00e5ff, 0xa855f7, 0x38bdf8]);
      } else if (theme === 'INDUSTRIAL_ZONE') {
        topRailMat.color.setHex(0xff9100);
        topRailMat.emissive.setHex(0xff9100);
        barrierMaterial.color.setRGB(1.9, 0.95, 0.14);
        hemiLight.color.setHex(0xfb923c);
        hemiLight.groundColor.setHex(0x18100c);
        rimLight.color.setHex(0xff4500);
        coreLight.color.setHex(0xff9100);
        infernoLight.color.setHex(0xff4500);
        phantomLight.color.setHex(0xf59e0b);
        voltLight.color.setHex(0xff9100);
        applyThemeColorsToPerimeter([0xff9100, 0xf59e0b, 0xff4500]);
      } else {
        topRailMat.color.setHex(0x00e5ff);
        topRailMat.emissive.setHex(0x00e5ff);
        barrierMaterial.color.setRGB(0.14, 1.12, 1.68);
        hemiLight.color.setHex(0x4ea8de);
        hemiLight.groundColor.setHex(0x120926);
        rimLight.color.setHex(0xc084fc);
        coreLight.color.setHex(0x00e5ff);
        infernoLight.color.setHex(0xff4500);
        phantomLight.color.setHex(0xd946ef);
        voltLight.color.setHex(0x00f5d4);
        applyThemeColorsToPerimeter([]);
      }
    },
    applyQuality(settings: QualitySettings, softGl: boolean): void {
      shadowsActive = settings.shadowsEnabled && !softGl;
      keyLight.castShadow = shadowsActive;
      floorMesh.receiveShadow = shadowsActive;
      const desiredShadowSize = shadowsActive ? Math.max(512, settings.shadowMapSize ?? 1024) : 0;
      if (desiredShadowSize > 0 && desiredShadowSize !== currentShadowMapSize) {
        currentShadowMapSize = desiredShadowSize;
        keyLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
        if (keyLight.shadow.map) {
          keyLight.shadow.map.dispose();
          keyLight.shadow.map = null;
        }
      } else if (!shadowsActive && keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }

      activeEnvLightCount = softGl ? 0 : Math.min(envLights.length, settings.envLightCount);
      for (let i = 0; i < envLights.length; i++) {
        envLights[i].visible = i < activeEnvLightCount;
      }

      envAnimRate = settings.envAnimRate ?? (settings.preset === 'LOW' ? 0.5 : 1.0);
      rimLight.visible = !softGl && envAnimRate > 0.5;
      skylineAllowed = settings.skylineVisible !== false;
      citySkylineGroup.visible =
        skylineAllowed && (currentWorldTheme === 'COLISEUM_ALL' || currentWorldTheme === 'NEON_CITY');

      const isLow = settings.preset === 'LOW' || envAnimRate <= 0.5;
      skyBeams.visible = !isLow;
      animateBillboards = !isLow;
      maxRainBudget = Math.min(MAX_RAIN, settings.rainDropCount);
      maxSteamBudget = Math.min(MAX_STEAM, settings.steamPuffCount);
      maxMoteBudget = Math.min(MAX_MOTES, settings.ambientMoteCount);

      steamInst.visible =
        maxSteamBudget > 0 &&
        (currentWorldTheme === 'COLISEUM_ALL' || currentWorldTheme === 'INDUSTRIAL_ZONE');
      moteInst.visible = maxMoteBudget > 0;

      // Dynamic Floor Map Detail Quality update (rebuilds & cleanly disposes replaced GPU textures ONLY when tier changes)
      const nextTexSize: 512 | 1024 | 2048 = settings.floorTextureSize ?? floorTexSize;
      const nextRoughSize: 256 | 512 | 1024 =
        settings.floorRoughnessSize ??
        (nextTexSize >= 2048 ? 1024 : nextTexSize >= 1024 ? 512 : 256);
      const nextBumpSize: 0 | 512 | 1024 =
        settings.floorBumpEnabled === false ? 0 : settings.floorBumpSize ?? floorBumpSize;
      const nextMicroLevel: 0 | 1 | 2 | 3 = settings.floorMicroDetailLevel ?? floorMicroLevel;
      const nextAniso = Math.max(
        1,
        Math.min(hardwareMaxAnisotropy, settings.floorAnisotropy ?? floorAniso)
      );
      const nextBumpScale = settings.floorBumpEnabled ? settings.floorBumpScale ?? 0.24 : 0;

      const needsFloorRebuild =
        nextTexSize !== floorTexSize ||
        nextRoughSize !== floorRoughSize ||
        nextBumpSize !== floorBumpSize ||
        nextMicroLevel !== floorMicroLevel;

      floorTexSize = nextTexSize;
      floorRoughSize = nextRoughSize;
      floorBumpSize = nextBumpSize;
      floorMicroLevel = nextMicroLevel;
      floorAniso = nextAniso;
      floorBumpScale = nextBumpScale;

      if (needsFloorRebuild) {
        // Dispose all previous cached floor textures cleanly to guarantee zero GPU VRAM leaks
        for (const cachedSet of themeFloorCache.values()) {
          disposeFloorTextureSet(cachedSet);
        }
        themeFloorCache.clear();
        const rebuiltSet = getOrCreateFloorSet(currentWorldTheme);
        bindFloorTextureSet(rebuiltSet);
      } else {
        for (const cachedSet of themeFloorCache.values()) {
          cachedSet.colorMap.anisotropy = floorAniso;
          cachedSet.colorMap.needsUpdate = true;
          cachedSet.roughnessMap.anisotropy = floorAniso;
          cachedSet.roughnessMap.needsUpdate = true;
          if (cachedSet.bumpMap) {
            cachedSet.bumpMap.anisotropy = floorAniso;
            cachedSet.bumpMap.needsUpdate = true;
          }
        }
        floorMat.bumpScale = floorMat.bumpMap ? floorBumpScale : 0;
      }

      microDetailTex.anisotropy = floorAniso;
      microDetailTex.needsUpdate = true;
      microDetailMesh.visible = floorMicroLevel >= 2;
      microDetailMat.opacity = floorMicroLevel >= 3 ? 0.36 : 0.24;
    },
    update(time: number, dt: number, playerX: number, playerZ: number, rainIntensity = 0.5): void {
      envFrameTick = (envFrameTick + 1) & 1023;
      const runEnvAnim =
        envAnimRate >= 0.99 ||
        (envAnimRate >= 0.7 ? envFrameTick % 2 === 0 : envAnimRate >= 0.45 ? envFrameTick % 2 === 0 : envFrameTick % 4 === 0);

      barrierTexture.offset.x = (time * 0.16) % 1;

      const playerDistSq = playerX * playerX + playerZ * playerZ;
      const proximity =
        playerDistSq > barrierProximityThresholdSq
          ? Math.min(1, (Math.sqrt(playerDistSq) - (ARENA_RADIUS - 30)) / 30)
          : 0;
      barrierMaterial.opacity = 0.44 + proximity * 0.36 + Math.sin(time * 4.2) * 0.05;

      // Central Bomb Core pulse & holographic reactor spin
      nexusRing.rotation.z = time * 0.32;
      const pulsePhase = (time * 0.55) % 1;
      const pulseScale = 4 + pulsePhase * (CENTRAL_CORE_RADIUS - 4);
      corePulseRing.scale.setScalar(pulseScale);
      pulseMat.opacity = (1 - pulsePhase) * 0.32;

      if (runEnvAnim) {
        const spinDt = envAnimRate >= 0.99 ? dt : dt * (envAnimRate <= 0.3 ? 4 : 2);
        for (let i = 0; i < landmarkSpinners.length; i++) {
          landmarkSpinners[i].rotation.y += spinDt * (0.85 + i * 0.12);
          landmarkSpinners[i].rotation.x = Math.sin(time * 1.15 + i) * 0.15;
        }

        if (animateBillboards && citySkylineGroup.visible) {
          for (let i = 0; i < holoBillboards.length; i++) {
            holoBillboards[i].position.y = 56 + (i % 2) * 10 + Math.sin(time * 1.4 + i) * 1.1;
          }
        }

        for (let i = 0; i < activeEnvLightCount; i++) {
          envLights[i].intensity = 36 + Math.sin(time * 2.6 + i * 1.9) * 10;
        }
      }

      // Update Cyberpunk Rain streaks around player
      const activeRainCount =
        rainIntensity <= 0.01 || maxRainBudget <= 0
          ? 0
          : Math.min(MAX_RAIN, Math.round(maxRainBudget * rainIntensity));
      if (activeRainCount > 0) {
        rainLines.visible = true;
        rainMat.opacity = 0.24 + rainIntensity * 0.22;
        const streakLen = 1.9 + rainIntensity * 1.1;
        const windTilt = 0.38;
        for (let i = 0; i < activeRainCount; i++) {
          let y = rainHeights[i] - rainSpeeds[i] * dt;
          if (y < 0.1) y += rainCeiling;
          rainHeights[i] = y;
          const rx = playerX + rainOffsetsX[i];
          const rz = playerZ + rainOffsetsZ[i];
          const idx = i * 6;
          rainPositions[idx] = rx;
          rainPositions[idx + 1] = y + streakLen;
          rainPositions[idx + 2] = rz;
          rainPositions[idx + 3] = rx + windTilt;
          rainPositions[idx + 4] = y;
          rainPositions[idx + 5] = rz + windTilt * 0.6;
        }
        rainGeo.setDrawRange(0, activeRainCount * 2);
        rainPosAttr.needsUpdate = true;
      } else {
        rainLines.visible = false;
      }

      // Update rising Steam & Volcanic Smoke plumes
      if (steamInst.visible && maxSteamBudget > 0 && runEnvAnim) {
        const steamDt = envAnimRate >= 0.99 ? dt : dt * 2;
        steamInst.count = maxSteamBudget;
        for (let i = 0; i < maxSteamBudget; i++) {
          steamPhase[i] = (steamPhase[i] + steamDt * 0.24) % 1;
          const p = steamPhase[i];
          const anchor = ventAnchors[steamAnchorIdx[i]];
          const scale = (0.7 + p * 3.1) * Math.sin(p * Math.PI);
          dummy.position.set(
            anchor.x + Math.sin(time * 0.9 + i) * 1.4 + steamDrift[i] * p,
            0.6 + p * 12.5,
            anchor.z + Math.cos(time * 0.8 + i) * 1.4
          );
          dummy.rotation.set(time * 0.4 + i, time * 0.5, 0);
          dummy.scale.setScalar(Math.max(0.05, scale));
          dummy.updateMatrix();
          steamInst.setMatrixAt(i, dummy.matrix);
        }
        steamInst.instanceMatrix.needsUpdate = true;
      }

      // Update drifting Ambient Energy Motes
      if (moteInst.visible && maxMoteBudget > 0 && runEnvAnim) {
        moteInst.count = maxMoteBudget;
        for (let i = 0; i < maxMoteBudget; i++) {
          const a = moteAngle[i] + time * moteSpeed[i];
          const r = moteRadius[i];
          const y = moteBaseY[i] + Math.sin(time * 1.6 + i) * 1.25;
          dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          dummy.rotation.set(time + i, time * 0.8, 0);
          const s = 0.7 + Math.sin(time * 3.0 + i) * 0.35;
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          moteInst.setMatrixAt(i, dummy.matrix);
        }
        moteInst.instanceMatrix.needsUpdate = true;
      }

      if (shadowsActive) {
        keyTarget.position.set(playerX, 0, playerZ);
        keyLight.position.set(playerX + 40, 78, playerZ + 48);
      }
    },
    dispose(): void {
      for (const cachedSet of themeFloorCache.values()) {
        disposeFloorTextureSet(cachedSet);
      }
      themeFloorCache.clear();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      for (const d of disposables) {
        d.dispose();
      }
      scene.remove(root);
    },
  };
}
