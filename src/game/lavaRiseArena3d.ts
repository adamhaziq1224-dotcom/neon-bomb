import * as THREE from 'three';
import {
  getLavaRiseLevelConfig,
  LAVA_START_HEIGHT,
  LAVA_SUMMIT_HEIGHT,
  LAVA_TOWER_RADIUS,
  LavaLadderEntity,
  LavaPlatformEntity,
  LavaRiseSystemState,
} from './lavaRise';
import { QualitySettings } from './types';

/**
 * Generates a scalable incandescent orange-gold circuit-board molten magma texture
 * with volcanic basalt crust islands, dual-glow plasma bus traces, and fine incandescent fractures.
 */
function createMagmaSurfaceTexture(
  anisotropy: number,
  textureSize: 512 | 1024 = 1024,
  microDetailLevel: 0 | 1 | 2 | 3 = 2
): THREE.CanvasTexture {
  const base = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (textureSize !== base) {
      ctx.scale(textureSize / base, textureSize / base);
    }

    // 1. Deep incandescent orange-red magma base
    const grad = ctx.createRadialGradient(
      base / 2,
      base / 2,
      36,
      base / 2,
      base / 2,
      base * 0.62
    );
    grad.addColorStop(0, '#FFF7C2');
    grad.addColorStop(0.22, '#FFA800');
    grad.addColorStop(0.54, '#FF4D00');
    grad.addColorStop(0.84, '#B91C0C');
    grad.addColorStop(1, '#4C0A06');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, base, base);

    // 2. Dark obsidian volcanic heat-sink crust plates underneath the circuit veins
    const grid = 128;
    for (let y = 0; y < base; y += grid) {
      for (let x = 0; x < base; x += grid) {
        const alt = ((x / grid) + (y / grid)) % 2 === 0;
        if (alt) {
          ctx.fillStyle = 'rgba(56, 12, 5, 0.56)';
          ctx.fillRect(x + 10, y + 10, grid - 20, grid - 20);
          if (microDetailLevel >= 1) {
            ctx.strokeStyle = 'rgba(255, 138, 0, 0.45)';
            ctx.lineWidth = 3;
            ctx.strokeRect(x + 12, y + 12, grid - 24, grid - 24);
          }
          if (microDetailLevel >= 2) {
            // Subtle dark volcanic sub-plate cooling vents
            ctx.fillStyle = 'rgba(28, 6, 4, 0.5)';
            ctx.fillRect(x + 26, y + 26, grid - 52, grid - 52);
          }
        } else if (microDetailLevel >= 2) {
          ctx.fillStyle = 'rgba(92, 18, 6, 0.28)';
          ctx.fillRect(x + 18, y + 18, grid - 36, grid - 36);
        }
      }
    }

    // 3. Crisp glowing golden-yellow circuit-board magma traces (orthogonal + 45 deg legs)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const traceCount = microDetailLevel >= 2 ? 56 : 38;
    for (let i = 0; i < traceCount; i++) {
      const startX = ((i * 79 + 16) % (base / 32)) * 32;
      const startY = ((i * 113 + 32) % (base / 32)) * 32;
      const seg1 = 64 + (i % 4) * 44;
      const seg2 = 44 + ((i * 3) % 4) * 36;
      const dir = i % 2 === 0 ? 1 : -1;

      const x1 = startX + seg1 * dir;
      const x2 = x1 + seg2 * dir;
      const y2 = startY + seg2;
      const y3 = y2 + 56;

      // Outer orange-amber plasma bloom stroke
      if (microDetailLevel >= 1) {
        ctx.strokeStyle = 'rgba(255, 120, 0, 0.55)';
        ctx.lineWidth = i % 4 === 0 ? 14 : 9;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(x1, startY);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2, y3);
        ctx.stroke();
      }

      // Bright incandescent yellow-white core circuit line
      ctx.strokeStyle = i % 3 === 0 ? '#FEF08A' : '#FACC15';
      ctx.lineWidth = i % 4 === 0 ? 7 : 4.5;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(x1, startY);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y3);
      ctx.stroke();

      // Glowing circuit node vias at start & end
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(startX, startY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x2, y3, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Fine jagged magma fracture veins & incandescent micro-cracks at HIGH / ULTRA
    if (microDetailLevel >= 2) {
      let seed = 4417;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      const crackCount = microDetailLevel >= 3 ? 64 : 36;
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.62)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < crackCount; i++) {
        let px = rand() * base;
        let py = rand() * base;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 0; s < 5; s++) {
          px += (rand() - 0.5) * 68;
          py += (rand() - 0.5) * 68;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    // 5. Molten core glow halos
    for (let i = 0; i < 18; i++) {
      const cx = (i * 257 + 72) % base;
      const cy = (i * 373 + 56) % base;
      const r = 34 + (i % 3) * 18;
      const nodeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      nodeGrad.addColorStop(0, 'rgba(255, 251, 200, 0.85)');
      nodeGrad.addColorStop(0.5, 'rgba(255, 165, 0, 0.35)');
      nodeGrad.addColorStop(1, 'rgba(255, 69, 0, 0)');
      ctx.fillStyle = nodeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a linear bump height map for the Lava Rise magma surface:
 * raised volcanic obsidian crust plates separated by recessed molten circuit trenches.
 */
function createMagmaBumpTexture(
  anisotropy: number,
  bumpSize: 0 | 512 | 1024
): THREE.CanvasTexture | null {
  if (bumpSize <= 0) return null;
  const base = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = bumpSize;
  canvas.height = bumpSize;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (bumpSize !== base) {
      ctx.scale(bumpSize / base, bumpSize / base);
    }

    // Mid-low molten fluid level
    ctx.fillStyle = '#505050';
    ctx.fillRect(0, 0, base, base);

    // Raised cooled obsidian crust islands
    const grid = 128;
    for (let y = 0; y < base; y += grid) {
      for (let x = 0; x < base; x += grid) {
        const alt = ((x / grid) + (y / grid)) % 2 === 0;
        if (alt) {
          ctx.fillStyle = '#cfcfcf';
          ctx.fillRect(x + 12, y + 12, grid - 24, grid - 24);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 16, y + 16, grid - 32, grid - 32);
        } else {
          ctx.fillStyle = '#8a8a8a';
          ctx.fillRect(x + 22, y + 22, grid - 44, grid - 44);
        }
      }
    }

    // Deep recessed incandescent circuit trenches
    ctx.strokeStyle = '#141414';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 48; i++) {
      const startX = ((i * 79 + 16) % (base / 32)) * 32;
      const startY = ((i * 113 + 32) % (base / 32)) * 32;
      const seg1 = 64 + (i % 4) * 44;
      const seg2 = 44 + ((i * 3) % 4) * 36;
      const dir = i % 2 === 0 ? 1 : -1;
      const x1 = startX + seg1 * dir;
      const x2 = x1 + seg2 * dir;
      const y2 = startY + seg2;
      ctx.lineWidth = i % 4 === 0 ? 12 : 8;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(x1, startY);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y2 + 56);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createCheckeredSlabTexture(
  anisotropy: number,
  slabSize: 256 | 512 = 512,
  microDetailLevel: 0 | 1 | 2 | 3 = 2
): THREE.CanvasTexture {
  const base = 512;
  const canvas = document.createElement('canvas');
  canvas.width = slabSize;
  canvas.height = slabSize;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (slabSize !== base) {
      ctx.scale(slabSize / base, slabSize / base);
    }

    // High-contrast futuristic titanium-white / dark-slate tech panel grid
    const cells = 4;
    const step = base / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const x = c * step;
        const y = r * step;
        const light = (r + c) % 2 === 0;
        ctx.fillStyle = light ? '#E2E8F0' : '#263146';
        ctx.fillRect(x, y, step, step);

        // Brushed alloy grain on MEDIUM+
        if (microDetailLevel >= 1) {
          ctx.fillStyle = light ? 'rgba(15, 23, 42, 0.045)' : 'rgba(226, 232, 240, 0.04)';
          for (let gy = 4; gy < step; gy += 6) {
            ctx.fillRect(x + 4, y + gy, step - 8, 2);
          }
        }

        // Crisp dark chamfer border
        ctx.strokeStyle = light ? '#94A3B8' : '#0F172A';
        ctx.lineWidth = 5;
        ctx.strokeRect(x + 2.5, y + 2.5, step - 5, step - 5);

        // Specular top-left bevel & bottom-right shadow
        if (microDetailLevel >= 1) {
          ctx.strokeStyle = light ? 'rgba(255, 255, 255, 0.65)' : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + 7, y + step - 7);
          ctx.lineTo(x + 7, y + 7);
          ctx.lineTo(x + step - 7, y + 7);
          ctx.stroke();

          ctx.strokeStyle = light ? 'rgba(51, 65, 85, 0.35)' : 'rgba(2, 6, 23, 0.65)';
          ctx.beginPath();
          ctx.moveTo(x + step - 7, y + 7);
          ctx.lineTo(x + step - 7, y + step - 7);
          ctx.lineTo(x + 7, y + step - 7);
          ctx.stroke();
        }

        // Micro tech indicator strip
        ctx.fillStyle = light ? '#0F172A' : '#38BDF8';
        ctx.fillRect(x + 14, y + 14, 24, 6);

        // Recessed corner rivets at HIGH / ULTRA
        if (microDetailLevel >= 2) {
          const inset = 13;
          const pts = [
            [x + step - inset, y + inset],
            [x + inset, y + step - inset],
            [x + step - inset, y + step - inset],
          ];
          for (const [bx, by] of pts) {
            ctx.fillStyle = light ? '#64748B' : '#0B1120';
            ctx.beginPath();
            ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Anti-slip diagonal micro-tread bars at ULTRA
        if (microDetailLevel >= 3) {
          ctx.fillStyle = light ? 'rgba(51, 65, 85, 0.16)' : 'rgba(148, 163, 184, 0.12)';
          for (let t = 0; t < 3; t++) {
            ctx.fillRect(x + 28, y + 52 + t * 14, step - 56, 5);
          }
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createShaftWallTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#252B3B';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect((w / 8) * i, 0, w / 8, h);
    }

    ctx.strokeStyle = '#121622';
    ctx.lineWidth = 4;
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle futuristic vertical conduit strips
    ctx.fillStyle = 'rgba(255, 140, 36, 0.36)';
    for (let y = 28; y < h; y += 128) {
      for (let x = 22; x < w; x += 128) {
        ctx.fillRect(x, y, 42, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 14);
  tex.anisotropy = anisotropy;
  return tex;
}

interface PlatformVisualRecord {
  id: number;
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshBasicMaterial;
  baseColorHex: number;
  checkered: boolean;
}

interface BubbleRecord {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  speed: number;
  phase: number;
  maxScale: number;
}

/**
 * Standalone 3D Volcanic Vertical Parkour Tower & Circuit-Lava Arena for
 * Personal Sector Level 04: LAVA RISE — 6 Randomized Vertical Survival Levels.
 * Completely independent from both the Classic Coliseum and Energy Core Laser Arena.
 */
export class LavaRiseArena3D {
  readonly root: THREE.Group = new THREE.Group();

  // Persistent static arena resources
  private readonly staticGeometries: THREE.BufferGeometry[] = [];
  private readonly staticMaterials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  // Dynamic per-layout resources disposed cleanly on every seed/level rebuild
  private readonly dynamicGeometries: THREE.BufferGeometry[] = [];
  private readonly dynamicMaterials: THREE.Material[] = [];

  private readonly platformVisuals = new Map<number, PlatformVisualRecord>();
  private readonly platformsRoot = new THREE.Group();
  private readonly laddersRoot = new THREE.Group();
  private readonly lavaGroup = new THREE.Group();
  private readonly hardwareMaxAnisotropy: number;
  private magmaTexture: THREE.CanvasTexture;
  private magmaBumpTexture: THREE.CanvasTexture | null;
  private readonly lavaDiscMat: THREE.MeshStandardMaterial;
  private readonly lavaGlowBand: THREE.Mesh;
  private readonly lavaGlowBandMat: THREE.MeshBasicMaterial;
  private readonly wallRingMat: THREE.MeshBasicMaterial;
  private readonly lavaLight: THREE.PointLight | null;
  private readonly bubbles: BubbleRecord[] = [];
  private readonly summitBeaconRing: THREE.Mesh;

  // Instanced rising volcanic embers & heat smoke plumes (zero per-frame allocations)
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly emberCount = 56;
  private readonly emberSeeds: Array<{
    angle: number;
    radius: number;
    speed: number;
    offset: number;
    scale: number;
  }> = [];
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeCount = 20;
  private readonly smokeSeeds: Array<{
    angle: number;
    radius: number;
    speed: number;
    offset: number;
    scale: number;
  }> = [];

  private readonly scratchMat4 = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();

  private builtLayoutVersion = -1;
  private builtLevelId = -1;
  private currentTowerHeight = LAVA_SUMMIT_HEIGHT;
  private checkerTexture: THREE.CanvasTexture;
  private currentMagmaTexSize: 512 | 1024;
  private currentMagmaBumpSize: 0 | 512 | 1024;
  private currentSlabTexSize: 256 | 512;
  private currentFloorMicroLevel: 0 | 1 | 2 | 3;

  // Adaptive quality & vertical culling budgets
  private bubblesEnabled = true;
  private activeEmberCount = 56;
  private activeSmokeCount = 20;
  private verticalCullRange = 260;
  private envAnimRate = 1.0;
  private envFrameTick = 0;
  private readonly sharedBodyMats = new Map<string, THREE.MeshStandardMaterial>();
  private readonly sharedTrimMats = new Map<string, THREE.MeshBasicMaterial>();
  private sharedUnderMat: THREE.MeshStandardMaterial | null = null;
  private sharedCrossMat: THREE.MeshBasicMaterial | null = null;
  private readonly sharedPadMats = new Map<string, THREE.MeshStandardMaterial>();

  constructor(
    scene: THREE.Scene,
    isSoftwareGl: boolean,
    hardwareMaxAnisotropy: number,
    initialTextureSize: 512 | 1024 | 2048 = 1024,
    initialMicroDetailLevel: 0 | 1 | 2 | 3 = 2,
    initialBumpSize: 0 | 512 | 1024 = 512
  ) {
    this.root.name = 'LavaRiseVerticalArena';
    this.root.visible = false;
    this.hardwareMaxAnisotropy = Math.max(1, hardwareMaxAnisotropy);
    this.currentMagmaTexSize = initialTextureSize <= 512 ? 512 : 1024;
    this.currentMagmaBumpSize = initialBumpSize;
    this.currentSlabTexSize = initialTextureSize <= 512 ? 256 : 512;
    this.currentFloorMicroLevel = initialMicroDetailLevel;

    const aniso = Math.min(this.hardwareMaxAnisotropy, isSoftwareGl ? 1 : 8);
    this.magmaTexture = createMagmaSurfaceTexture(
      aniso,
      this.currentMagmaTexSize,
      this.currentFloorMicroLevel
    );
    this.magmaBumpTexture = createMagmaBumpTexture(aniso, this.currentMagmaBumpSize);
    this.checkerTexture = createCheckeredSlabTexture(
      aniso,
      this.currentSlabTexSize,
      this.currentFloorMicroLevel
    );
    const shaftWallTex = createShaftWallTexture(aniso);
    this.textures.push(shaftWallTex);

    // 1. Lighting dedicated to the volcanic tower (bright crisp zenith + warm magma bounce)
    const zenithLight = new THREE.DirectionalLight(0xd8f0ff, 1.45);
    zenithLight.position.set(18, 220, 22);
    this.root.add(zenithLight);

    const hemi = new THREE.HemisphereLight(0xaad0f5, 0xff5a1f, 1.0);
    this.root.add(hemi);

    if (!isSoftwareGl) {
      this.lavaLight = new THREE.PointLight(0xff5500, 125, 76, 1.2);
      this.lavaLight.position.set(0, LAVA_START_HEIGHT + 5, 0);
      this.root.add(this.lavaLight);
    } else {
      this.lavaLight = null;
    }

    // 2. Faceted 16-sided Volcanic Tower Shaft Enclosure (y = -30 .. +230 to support all 6 tower heights)
    const shaftHeight = 260;
    const shaftGeo = new THREE.CylinderGeometry(
      LAVA_TOWER_RADIUS + 0.9,
      LAVA_TOWER_RADIUS + 0.9,
      shaftHeight,
      16,
      1,
      true
    );
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shaftWallTex,
      roughness: 0.74,
      metalness: 0.22,
      side: THREE.BackSide,
    });
    this.staticGeometries.push(shaftGeo);
    this.staticMaterials.push(shaftMat);
    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
    shaftMesh.position.y = 98;
    this.root.add(shaftMesh);

    // 16 Instanced Towering Monolithic Basalt/Tech Spires lining the perimeter (echoes reference monoliths)
    const spireGeo = new THREE.BoxGeometry(3.4, shaftHeight, 3.6);
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x374151,
      roughness: 0.56,
      metalness: 0.24,
    });
    this.staticGeometries.push(spireGeo);
    this.staticMaterials.push(spireMat);
    const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, 16);
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const widthScale = i % 2 === 0 ? 1.15 : 0.85;
      pos.set(
        Math.cos(a) * (LAVA_TOWER_RADIUS + 0.4),
        98,
        Math.sin(a) * (LAVA_TOWER_RADIUS + 0.4)
      );
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + (i % 3 - 1) * 0.08);
      scl.set(widthScale, 1, 1);
      mat4.compose(pos, q, scl);
      spireInst.setMatrixAt(i, mat4);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    this.root.add(spireInst);

    // Altitude Landmark Hazard Rings along the tower walls every 24u (tint adapts per Level 1..6)
    const ringGeo = new THREE.TorusGeometry(LAVA_TOWER_RADIUS - 0.35, 0.32, 6, 32);
    this.staticGeometries.push(ringGeo);
    const zoneRingHeights = [0, 24, 48, 72, 96, 120, 144, 168, 192];
    this.wallRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 0.52, 0.14),
      toneMapped: false,
    });
    const ringMatGold = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.5, 1.18, 0.24),
      toneMapped: false,
    });
    this.staticMaterials.push(this.wallRingMat, ringMatGold);

    for (let i = 0; i < zoneRingHeights.length; i++) {
      const h = zoneRingHeights[i];
      const isMajor = i % 2 === 1;
      const ring = new THREE.Mesh(ringGeo, isMajor ? ringMatGold : this.wallRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h;
      this.root.add(ring);
    }

    // 3. Summit Victory Crown Beacon Ring floating above the active level's summit deck
    const crownGeo = new THREE.TorusGeometry(11.5, 0.44, 10, 40);
    const crownMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 1.9, 1.65),
      toneMapped: false,
    });
    this.staticGeometries.push(crownGeo);
    this.staticMaterials.push(crownMat);
    this.summitBeaconRing = new THREE.Mesh(crownGeo, crownMat);
    this.summitBeaconRing.rotation.x = Math.PI / 2;
    this.summitBeaconRing.position.set(0, LAVA_SUMMIT_HEIGHT + 7.5, 0);
    this.root.add(this.summitBeaconRing);

    // 4. Rising Circuit-Board Molten Lava Assembly
    const lavaDiscGeo = new THREE.CircleGeometry(LAVA_TOWER_RADIUS + 0.6, 32);
    this.lavaDiscMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.magmaTexture,
      emissive: new THREE.Color(0xff5a14),
      emissiveMap: this.magmaTexture,
      emissiveIntensity: 1.45,
      bumpMap: this.magmaBumpTexture,
      bumpScale: this.magmaBumpTexture ? (this.currentFloorMicroLevel >= 3 ? 0.34 : 0.22) : 0,
      roughness: 0.34,
      metalness: 0.08,
    });
    this.staticGeometries.push(lavaDiscGeo);
    this.staticMaterials.push(this.lavaDiscMat);
    const lavaDisc = new THREE.Mesh(lavaDiscGeo, this.lavaDiscMat);
    lavaDisc.rotation.x = -Math.PI / 2;
    this.lavaGroup.add(lavaDisc);

    // Warm molten lower-wall reflection band rising with the lava
    const glowBandGeo = new THREE.CylinderGeometry(
      LAVA_TOWER_RADIUS - 0.15,
      LAVA_TOWER_RADIUS - 0.15,
      22,
      16,
      1,
      true
    );
    this.lavaGlowBandMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.15, 0.5, 0.14),
      transparent: true,
      opacity: 0.42,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.staticGeometries.push(glowBandGeo);
    this.staticMaterials.push(this.lavaGlowBandMat);
    this.lavaGlowBand = new THREE.Mesh(glowBandGeo, this.lavaGlowBandMat);
    this.lavaGlowBand.position.y = 11;
    this.lavaGroup.add(this.lavaGlowBand);

    // Bubbling lava blisters on the molten surface
    const bubbleGeo = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.9, 0.92, 0.2),
      toneMapped: false,
    });
    this.staticGeometries.push(bubbleGeo);
    this.staticMaterials.push(bubbleMat);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(bubbleGeo, bubbleMat);
      const angle = (i / 12) * Math.PI * 2 + (i % 3) * 0.35;
      const radius = 5 + ((i * 7) % 26);
      this.lavaGroup.add(m);
      this.bubbles.push({
        mesh: m,
        angle,
        radius,
        speed: 0.8 + (i % 4) * 0.32,
        phase: i * 1.17,
        maxScale: 1.3 + (i % 3) * 0.75,
      });
    }

    this.lavaGroup.position.y = LAVA_START_HEIGHT;
    this.root.add(this.lavaGroup);

    // 5. Rising Incandescent Heat Embers (InstancedMesh)
    const emberGeo = new THREE.OctahedronGeometry(0.28, 0);
    const emberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 0.95, 0.25),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.staticGeometries.push(emberGeo);
    this.staticMaterials.push(emberMat);
    this.emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, this.emberCount);
    this.emberMesh.frustumCulled = false;
    for (let i = 0; i < this.emberCount; i++) {
      this.emberSeeds.push({
        angle: (i * 2.39996) % (Math.PI * 2),
        radius: 4 + ((i * 11) % 30),
        speed: 4.5 + (i % 6) * 1.4,
        offset: (i * 5.7) % 38,
        scale: 0.55 + (i % 4) * 0.28,
      });
    }
    this.root.add(this.emberMesh);

    // 6. Rising Volcanic Smoke Plumes (InstancedMesh)
    const smokeGeo = new THREE.DodecahedronGeometry(1.8, 0);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0x3b1a12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.staticGeometries.push(smokeGeo);
    this.staticMaterials.push(smokeMat);
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.smokeCount);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeSeeds.push({
        angle: (i * 1.85) % (Math.PI * 2),
        radius: 6 + ((i * 9) % 27),
        speed: 2.2 + (i % 4) * 0.6,
        offset: (i * 4.3) % 26,
        scale: 0.9 + (i % 3) * 0.55,
      });
    }
    this.root.add(this.smokeMesh);

    this.root.add(this.platformsRoot);
    this.root.add(this.laddersRoot);
    scene.add(this.root);
  }

  private disposeDynamicResources(): void {
    this.platformsRoot.clear();
    this.laddersRoot.clear();
    this.platformVisuals.clear();
    this.sharedBodyMats.clear();
    this.sharedTrimMats.clear();
    this.sharedPadMats.clear();
    this.sharedUnderMat = null;
    this.sharedCrossMat = null;
    for (let i = 0; i < this.dynamicGeometries.length; i++) {
      this.dynamicGeometries[i].dispose();
    }
    for (let i = 0; i < this.dynamicMaterials.length; i++) {
      this.dynamicMaterials[i].dispose();
    }
    this.dynamicGeometries.length = 0;
    this.dynamicMaterials.length = 0;
  }

  private applyLevelVisualTheme(state: LavaRiseSystemState): void {
    const cfg = getLavaRiseLevelConfig(state.lavaLevelId);
    this.lavaDiscMat.emissive.setHex(cfg.lavaTintHex);
    this.wallRingMat.color.setHex(cfg.wallRingColorHex).multiplyScalar(1.35);
    this.lavaGlowBandMat.color.setHex(cfg.lavaTintHex).multiplyScalar(1.1);
    if (this.lavaLight) {
      this.lavaLight.color.setHex(cfg.lavaTintHex);
    }
    this.currentTowerHeight = state.finalTowerHeight;
    this.builtLevelId = state.lavaLevelId;
  }

  private buildDynamicGeometryFromState(state: LavaRiseSystemState): void {
    this.disposeDynamicResources();
    this.applyLevelVisualTheme(state);

    for (let i = 0; i < state.platforms.length; i++) {
      const p = state.platforms[i];
      const rec = this.createPlatformVisual(p);
      this.platformVisuals.set(p.id, rec);
      this.platformsRoot.add(rec.group);
    }

    for (let i = 0; i < state.ladders.length; i++) {
      const ladderGroup = this.createLadderVisual(state.ladders[i]);
      this.laddersRoot.add(ladderGroup);
    }

    this.builtLayoutVersion = state.layoutVersion;
  }

  private createPlatformVisual(p: LavaPlatformEntity): PlatformVisualRecord {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);
    group.rotation.y = p.yaw;

    const baseColorHex = new THREE.Color(p.color).getHex();
    const accentColor = new THREE.Color(p.accentColor);
    const isTemp = p.kind === 'TEMPORARY';
    const effectiveBodyHex = p.shape === 'DISC' && p.hasHazardCross ? 0xe86c2c : baseColorHex;
    const bodyRoughness =
      p.shape === 'DISC' && p.hasHazardCross
        ? 0.52
        : p.kind === 'REST' || p.kind === 'LARGE_SAFE'
        ? 0.38
        : 0.56;

    // Share materials across identical non-temporary platforms to cut ~220 materials down to ~14!
    let bodyMat: THREE.MeshStandardMaterial;
    let trimMat: THREE.MeshBasicMaterial;
    let underMat: THREE.MeshStandardMaterial;

    if (isTemp) {
      bodyMat = new THREE.MeshStandardMaterial({
        color: p.checkered ? 0xffffff : effectiveBodyHex,
        map: p.checkered ? this.checkerTexture : null,
        roughness: bodyRoughness,
        metalness: 0.24,
        transparent: true,
        opacity: 1,
      });
      trimMat = new THREE.MeshBasicMaterial({
        color: accentColor.clone().multiplyScalar(1.4),
        transparent: true,
        opacity: 0.96,
        toneMapped: false,
      });
      underMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.72,
        metalness: 0.24,
        transparent: true,
        opacity: 1,
      });
      this.dynamicMaterials.push(bodyMat, trimMat, underMat);
    } else {
      const bodyKey = `${p.checkered ? 'chk' : effectiveBodyHex}_${bodyRoughness}`;
      let cachedBody = this.sharedBodyMats.get(bodyKey);
      if (!cachedBody) {
        cachedBody = new THREE.MeshStandardMaterial({
          color: p.checkered ? 0xffffff : effectiveBodyHex,
          map: p.checkered ? this.checkerTexture : null,
          roughness: bodyRoughness,
          metalness: 0.24,
        });
        this.sharedBodyMats.set(bodyKey, cachedBody);
        this.dynamicMaterials.push(cachedBody);
      }
      bodyMat = cachedBody;

      const trimKey = p.accentColor;
      let cachedTrim = this.sharedTrimMats.get(trimKey);
      if (!cachedTrim) {
        cachedTrim = new THREE.MeshBasicMaterial({
          color: accentColor.clone().multiplyScalar(1.4),
          toneMapped: false,
        });
        this.sharedTrimMats.set(trimKey, cachedTrim);
        this.dynamicMaterials.push(cachedTrim);
      }
      trimMat = cachedTrim;

      if (!this.sharedUnderMat) {
        this.sharedUnderMat = new THREE.MeshStandardMaterial({
          color: 0x111827,
          roughness: 0.72,
          metalness: 0.24,
        });
        this.dynamicMaterials.push(this.sharedUnderMat);
      }
      underMat = this.sharedUnderMat;
    }

    if (p.shape === 'DISC') {
      const topGeo = new THREE.CylinderGeometry(p.radius, p.radius * 0.96, p.height * 0.65, 20);
      const underGeo = new THREE.CylinderGeometry(p.radius * 0.88, p.radius * 0.52, p.height * 0.7, 14);
      const rimGeo = new THREE.TorusGeometry(p.radius + 0.06, 0.15, 6, 22);
      this.dynamicGeometries.push(topGeo, underGeo, rimGeo);

      const topMesh = new THREE.Mesh(topGeo, bodyMat);
      topMesh.position.y = -p.height * 0.32;
      group.add(topMesh);

      const underMesh = new THREE.Mesh(underGeo, underMat);
      underMesh.position.y = -p.height * 0.95;
      group.add(underMesh);

      const rimMesh = new THREE.Mesh(rimGeo, trimMat);
      rimMesh.rotation.x = Math.PI / 2;
      rimMesh.position.y = -0.06;
      group.add(rimMesh);

      if (p.hasHazardCross) {
        const barLen = p.radius * 1.56;
        const barGeo = new THREE.BoxGeometry(barLen, 0.14, 0.7);
        this.dynamicGeometries.push(barGeo);
        if (!this.sharedCrossMat) {
          this.sharedCrossMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(1.55, 1.08, 0.24),
            toneMapped: false,
          });
          this.dynamicMaterials.push(this.sharedCrossMat);
        }

        const barA = new THREE.Mesh(barGeo, this.sharedCrossMat);
        barA.position.y = 0.05;
        barA.rotation.y = Math.PI / 4;
        group.add(barA);

        const barB = new THREE.Mesh(barGeo, this.sharedCrossMat);
        barB.position.y = 0.05;
        barB.rotation.y = -Math.PI / 4;
        group.add(barB);
      }
    } else {
      // Composite Beveled Sci-Fi Tech Slab (Primary deck + tapered underside + glowing perimeter rails)
      const topGeo = new THREE.BoxGeometry(p.width, p.height * 0.62, p.depth);
      const underGeo = new THREE.BoxGeometry(p.width * 0.84, p.height * 0.58, p.depth * 0.84);
      const railFrontGeo = new THREE.BoxGeometry(p.width + 0.16, 0.18, 0.18);
      const railSideGeo = new THREE.BoxGeometry(0.18, 0.18, p.depth + 0.16);
      this.dynamicGeometries.push(topGeo, underGeo, railFrontGeo, railSideGeo);

      const topMesh = new THREE.Mesh(topGeo, bodyMat);
      topMesh.position.y = -p.height * 0.31;
      group.add(topMesh);

      const underMesh = new THREE.Mesh(underGeo, underMat);
      underMesh.position.y = -p.height * 0.88;
      group.add(underMesh);

      const frontRail = new THREE.Mesh(railFrontGeo, trimMat);
      frontRail.position.set(0, -0.08, p.depth * 0.5);
      const backRail = new THREE.Mesh(railFrontGeo, trimMat);
      backRail.position.set(0, -0.08, -p.depth * 0.5);
      const leftRail = new THREE.Mesh(railSideGeo, trimMat);
      leftRail.position.set(-p.width * 0.5, -0.08, 0);
      const rightRail = new THREE.Mesh(railSideGeo, trimMat);
      rightRail.position.set(p.width * 0.5, -0.08, 0);
      group.add(frontRail, backRail, leftRail, rightRail);

      // Sleek high-contrast crimson/cyan center deck inlay on REST, LARGE_SAFE & MOVING slabs
      if (p.kind === 'REST' || p.kind === 'LARGE_SAFE' || p.kind === 'MOVING') {
        const padGeo = new THREE.BoxGeometry(p.width * 0.44, 0.12, p.depth * 0.44);
        this.dynamicGeometries.push(padGeo);
        let padMat = this.sharedPadMats.get(p.kind);
        if (!padMat) {
          padMat = new THREE.MeshStandardMaterial({
            color: p.kind === 'MOVING' ? 0x0ea5e9 : p.kind === 'REST' ? 0x00f5d4 : 0xe11d48,
            emissive: p.kind === 'MOVING' ? 0x0284c7 : p.kind === 'REST' ? 0x0d9488 : 0x9f1239,
            emissiveIntensity: 0.55,
            roughness: 0.35,
            metalness: 0.25,
          });
          this.sharedPadMats.set(p.kind, padMat);
          this.dynamicMaterials.push(padMat);
        }
        const padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.position.y = 0.03;
        group.add(padMesh);
      }

      // Narrow bridge guide stripe
      if (p.kind === 'NARROW') {
        const stripeGeo = new THREE.BoxGeometry(0.45, 0.1, p.depth * 0.86);
        this.dynamicGeometries.push(stripeGeo);
        const stripe = new THREE.Mesh(stripeGeo, trimMat);
        stripe.position.y = 0.04;
        group.add(stripe);
      }

      // Corner beacons on REST & LARGE_SAFE platforms for clear forward route visibility
      if (p.kind === 'REST' || p.kind === 'LARGE_SAFE') {
        const beaconGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.9, 8);
        this.dynamicGeometries.push(beaconGeo);
        const corners = [
          [-p.width * 0.44, -p.depth * 0.44],
          [p.width * 0.44, -p.depth * 0.44],
          [-p.width * 0.44, p.depth * 0.44],
          [p.width * 0.44, p.depth * 0.44],
        ];
        for (let c = 0; c < corners.length; c++) {
          const post = new THREE.Mesh(beaconGeo, trimMat);
          post.position.set(corners[c][0], 0.45, corners[c][1]);
          group.add(post);
        }
      }
    }

    return {
      id: p.id,
      group,
      bodyMat,
      trimMat,
      baseColorHex,
      checkered: Boolean(p.checkered),
    };
  }

  private createLadderVisual(ladder: LavaLadderEntity): THREE.Group {
    const group = new THREE.Group();
    const height = Math.max(2.0, ladder.topY - ladder.bottomY + 0.5);
    const midY = ladder.bottomY + height * 0.5 - 0.1;

    group.position.set(ladder.x, midY, ladder.z);
    group.rotation.y = Math.atan2(ladder.facingX, ladder.facingZ);

    // High-visibility glowing amber-orange futuristic truss ladder
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xea751d,
      emissive: 0x9a3412,
      emissiveIntensity: 0.85,
      roughness: 0.4,
      metalness: 0.28,
    });
    const rungMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.8, 0.98, 0.28),
      toneMapped: false,
    });
    const backplateMat = new THREE.MeshStandardMaterial({
      color: 0x1f1410,
      roughness: 0.72,
      metalness: 0.22,
    });
    this.dynamicMaterials.push(railMat, rungMat, backplateMat);

    const railGeo = new THREE.BoxGeometry(0.28, height, 0.38);
    const rungGeo = new THREE.CylinderGeometry(0.12, 0.12, ladder.width - 0.28, 8);
    const backGeo = new THREE.BoxGeometry(ladder.width - 0.24, height, 0.14);
    this.dynamicGeometries.push(railGeo, rungGeo, backGeo);

    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(-ladder.width * 0.46, 0, 0);
    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(ladder.width * 0.46, 0, 0);
    const backPanel = new THREE.Mesh(backGeo, backplateMat);
    backPanel.position.set(0, 0, -0.18);
    group.add(leftRail, rightRail, backPanel);

    const rungCount = Math.max(4, Math.floor(height / 1.02));
    for (let r = 0; r < rungCount; r++) {
      const t = (r + 0.5) / rungCount;
      const y = -height * 0.5 + t * height;
      const rung = new THREE.Mesh(rungGeo, rungMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, y, 0.14);
      group.add(rung);
    }

    return group;
  }

  applyQuality(settings: QualitySettings, isSoftwareGl: boolean): void {
    this.bubblesEnabled = settings.lavaBubblesEnabled !== false && !isSoftwareGl;
    const emberScale = settings.lavaEmberScale ?? (settings.preset === 'LOW' ? 0.35 : 1.0);
    const smokeScale = settings.lavaSmokeScale ?? (settings.preset === 'LOW' ? 0.25 : 1.0);
    this.activeEmberCount = Math.max(0, Math.min(this.emberCount, Math.round(this.emberCount * emberScale)));
    this.activeSmokeCount = Math.max(0, Math.min(this.smokeCount, Math.round(this.smokeCount * smokeScale)));
    this.verticalCullRange = settings.lavaVerticalCullRange ?? 260;
    this.envAnimRate = settings.envAnimRate ?? (settings.preset === 'LOW' ? 0.5 : 1.0);

    this.emberMesh.visible = this.activeEmberCount > 0;
    this.emberMesh.count = this.activeEmberCount;
    this.smokeMesh.visible = this.activeSmokeCount > 0;
    this.smokeMesh.count = this.activeSmokeCount;
    if (!this.bubblesEnabled) {
      for (let i = 0; i < this.bubbles.length; i++) {
        this.bubbles[i].mesh.visible = false;
      }
    }
    if (this.lavaLight) {
      this.lavaLight.visible = !isSoftwareGl && settings.envLightCount > 0;
    }

    // Dynamically rebuild magma floor & checkered parkour slab textures when floor detail tier changes
    const targetFloorTex = settings.floorTextureSize ?? 1024;
    const targetMagmaSize: 512 | 1024 = targetFloorTex <= 512 ? 512 : 1024;
    const targetSlabSize: 256 | 512 = targetFloorTex <= 512 ? 256 : 512;
    const targetBumpSize: 0 | 512 | 1024 = settings.floorBumpSize ?? 0;
    const targetMicroLevel: 0 | 1 | 2 | 3 = settings.floorMicroDetailLevel ?? this.currentFloorMicroLevel;
    const targetAniso = Math.min(
      this.hardwareMaxAnisotropy,
      isSoftwareGl ? 1 : settings.floorAnisotropy ?? 8
    );

    if (
      targetMagmaSize !== this.currentMagmaTexSize ||
      targetBumpSize !== this.currentMagmaBumpSize ||
      targetMicroLevel !== this.currentFloorMicroLevel
    ) {
      const prevOffsetX = this.magmaTexture.offset.x;
      const prevOffsetY = this.magmaTexture.offset.y;

      const nextMagma = createMagmaSurfaceTexture(targetAniso, targetMagmaSize, targetMicroLevel);
      nextMagma.offset.set(prevOffsetX, prevOffsetY);
      this.magmaTexture.dispose();
      this.magmaTexture = nextMagma;

      const nextBump = createMagmaBumpTexture(targetAniso, targetBumpSize);
      if (nextBump) {
        nextBump.offset.set(prevOffsetX, prevOffsetY);
      }
      if (this.magmaBumpTexture) {
        this.magmaBumpTexture.dispose();
      }
      this.magmaBumpTexture = nextBump;

      this.currentMagmaTexSize = targetMagmaSize;
      this.currentMagmaBumpSize = targetBumpSize;

      this.lavaDiscMat.map = this.magmaTexture;
      this.lavaDiscMat.emissiveMap = this.magmaTexture;
      this.lavaDiscMat.bumpMap = this.magmaBumpTexture;
    }

    if (
      targetSlabSize !== this.currentSlabTexSize ||
      targetMicroLevel !== this.currentFloorMicroLevel
    ) {
      const nextChecker = createCheckeredSlabTexture(targetAniso, targetSlabSize, targetMicroLevel);
      this.checkerTexture.dispose();
      this.checkerTexture = nextChecker;
      this.currentSlabTexSize = targetSlabSize;

      for (const [key, mat] of this.sharedBodyMats.entries()) {
        if (key.startsWith('chk_')) {
          mat.map = this.checkerTexture;
          mat.needsUpdate = true;
        }
      }
      for (const rec of this.platformVisuals.values()) {
        if (rec.checkered) {
          rec.bodyMat.map = this.checkerTexture;
          rec.bodyMat.needsUpdate = true;
        }
      }
    }

    this.currentFloorMicroLevel = targetMicroLevel;
    this.magmaTexture.anisotropy = targetAniso;
    this.magmaTexture.needsUpdate = true;
    if (this.magmaBumpTexture) {
      this.magmaBumpTexture.anisotropy = targetAniso;
      this.magmaBumpTexture.needsUpdate = true;
    }
    this.checkerTexture.anisotropy = targetAniso;
    this.checkerTexture.needsUpdate = true;

    const bumpEnabled = Boolean(settings.floorBumpEnabled && this.magmaBumpTexture);
    this.lavaDiscMat.bumpScale = bumpEnabled ? (settings.floorBumpScale ?? 0.24) : 0;
    this.lavaDiscMat.needsUpdate = true;
  }

  update(
    time: number,
    _dt: number,
    _playerX: number,
    playerY: number,
    _playerZ: number,
    lavaSystem?: LavaRiseSystemState | null
  ): void {
    if (!this.root.visible) return;

    if (
      lavaSystem &&
      (lavaSystem.layoutVersion !== this.builtLayoutVersion ||
        lavaSystem.lavaLevelId !== this.builtLevelId)
    ) {
      this.buildDynamicGeometryFromState(lavaSystem);
    }

    this.envFrameTick = (this.envFrameTick + 1) & 1023;
    const runEnvAnim =
      this.envAnimRate >= 0.99 ||
      (this.envAnimRate >= 0.45 ? this.envFrameTick % 2 === 0 : this.envFrameTick % 4 === 0);

    const lavaY = lavaSystem ? lavaSystem.lavaHeight : LAVA_START_HEIGHT;

    // 1. Animate rising circuit-magma plane, scrolling UV, bubbling domes & lava point light
    this.lavaGroup.position.y = lavaY;
    this.magmaTexture.offset.set(time * 0.028, time * 0.022);
    if (this.magmaBumpTexture) {
      this.magmaBumpTexture.offset.copy(this.magmaTexture.offset);
    }
    this.lavaDiscMat.emissiveIntensity = 1.35 + Math.sin(time * 3.1) * 0.22;
    if (this.lavaLight && this.lavaLight.visible) {
      this.lavaLight.position.set(0, lavaY + 5.2, 0);
      this.lavaLight.intensity = 120 + Math.sin(time * 4.2) * 20;
    }

    if (this.bubblesEnabled && runEnvAnim) {
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        const cycle = (time * b.speed + b.phase) % 2.4;
        const s = cycle < 1.6 ? Math.sin((cycle / 1.6) * Math.PI) * b.maxScale : 0.01;
        b.mesh.position.set(Math.cos(b.angle) * b.radius, 0.02, Math.sin(b.angle) * b.radius);
        b.mesh.scale.set(s, s * 0.72, s);
        b.mesh.visible = s > 0.05;
      }
    }

    // 2. Update Summit Victory Crown Beacon rotation at active level's tower height
    this.summitBeaconRing.rotation.z = time * 0.8;
    this.summitBeaconRing.position.y = this.currentTowerHeight + 7.5 + Math.sin(time * 2.2) * 0.7;

    // 3. Animate rising volcanic embers & smoke plumes above lava surface (zero GC)
    if (this.activeEmberCount > 0 && runEnvAnim) {
      this.emberMesh.count = this.activeEmberCount;
      for (let i = 0; i < this.activeEmberCount; i++) {
        const seed = this.emberSeeds[i];
        const h = (time * seed.speed + seed.offset) % 40;
        const swirl = seed.angle + time * 0.35 + h * 0.04;
        this.scratchPos.set(
          Math.cos(swirl) * seed.radius,
          lavaY + 0.5 + h,
          Math.sin(swirl) * seed.radius
        );
        const fade = Math.sin((h / 40) * Math.PI);
        const sc = Math.max(0.01, seed.scale * fade);
        this.scratchScale.setScalar(sc);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.emberMesh.setMatrixAt(i, this.scratchMat4);
      }
      this.emberMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.activeSmokeCount > 0 && runEnvAnim) {
      this.smokeMesh.count = this.activeSmokeCount;
      for (let i = 0; i < this.activeSmokeCount; i++) {
        const seed = this.smokeSeeds[i];
        const h = (time * seed.speed + seed.offset) % 26;
        const swirl = seed.angle - time * 0.18;
        this.scratchPos.set(
          Math.cos(swirl) * seed.radius,
          lavaY + 1.2 + h,
          Math.sin(swirl) * seed.radius
        );
        const fade = Math.sin((h / 26) * Math.PI);
        const sc = Math.max(0.01, seed.scale * (0.65 + (h / 26) * 0.8) * fade);
        this.scratchScale.set(sc, sc * 0.72, sc);
        this.scratchMat4.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.smokeMesh.setMatrixAt(i, this.scratchMat4);
      }
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Sync moving & temporary platform transforms, fracture shake feedback & vertical view culling
    if (lavaSystem) {
      const cullRange = this.verticalCullRange;
      for (let i = 0; i < lavaSystem.platforms.length; i++) {
        const p = lavaSystem.platforms[i];
        const rec = this.platformVisuals.get(p.id);
        if (!rec) continue;

        // Visual-only vertical culling for distant platforms (never alters physics!)
        const inVerticalView = Math.abs(p.y - playerY) <= cullRange;
        if (!inVerticalView) {
          rec.group.visible = false;
          continue;
        }

        if (p.kind === 'TEMPORARY') {
          if (p.tempState === 'GONE') {
            rec.group.visible = false;
            continue;
          }
          rec.group.visible = true;
          if (p.tempState === 'SHAKING') {
            const shake = 0.22;
            const jitterX = Math.sin(time * 58 + p.id) * shake;
            const jitterZ = Math.cos(time * 52 + p.id) * shake;
            rec.group.position.set(p.x + jitterX, p.y, p.z + jitterZ);
            const flash = Math.floor(time * 18) % 2 === 0;
            rec.bodyMat.opacity = flash ? 0.95 : 0.42;
            rec.trimMat.opacity = flash ? 1 : 0.35;
          } else {
            rec.group.position.set(p.x, p.y, p.z);
            rec.bodyMat.opacity = 1;
            rec.trimMat.opacity = 0.96;
          }
        } else {
          rec.group.visible = true;
          rec.group.position.set(p.x, p.y, p.z);
        }
      }
    }
  }

  dispose(): void {
    this.disposeDynamicResources();
    this.magmaTexture.dispose();
    if (this.magmaBumpTexture) {
      this.magmaBumpTexture.dispose();
      this.magmaBumpTexture = null;
    }
    this.checkerTexture.dispose();
    for (let i = 0; i < this.staticGeometries.length; i++) {
      this.staticGeometries[i].dispose();
    }
    for (let i = 0; i < this.staticMaterials.length; i++) {
      this.staticMaterials[i].dispose();
    }
    for (let i = 0; i < this.textures.length; i++) {
      this.textures[i].dispose();
    }
    this.staticGeometries.length = 0;
    this.staticMaterials.length = 0;
    this.textures.length = 0;
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }
}
