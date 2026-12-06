import * as THREE from 'three';
import { BOMB_SPECS, POWERUP_SPECS } from './config';
import { BombType, PlayerState, PowerUpType } from './types';

// --- Shared Procedural Textures ---

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedMagmaTex: THREE.CanvasTexture | null = null;
let cachedToxicTex: THREE.CanvasTexture | null = null;
let cachedDoubleBadgeTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.74)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  cachedContactShadowTex = new THREE.CanvasTexture(canvas);
  cachedContactShadowTex.needsUpdate = true;
  return cachedContactShadowTex;
}

function getMagmaTexture(): THREE.CanvasTexture {
  if (cachedMagmaTex) return cachedMagmaTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#191421';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#FF5722';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const cracks = [
    [
      [20, 40],
      [75, 85],
      [120, 62],
      [180, 128],
      [240, 96],
    ],
    [
      [45, 200],
      [98, 155],
      [152, 185],
      [215, 220],
    ],
    [
      [120, 62],
      [115, 130],
      [98, 155],
    ],
  ];
  for (const path of cracks) {
    ctx.beginPath();
    path.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = '#FF5722';
    ctx.lineWidth = 7;
  }

  cachedMagmaTex = new THREE.CanvasTexture(canvas);
  cachedMagmaTex.colorSpace = THREE.SRGBColorSpace;
  cachedMagmaTex.needsUpdate = true;
  return cachedMagmaTex;
}

function getToxicTexture(): THREE.CanvasTexture {
  if (cachedToxicTex) return cachedToxicTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1f14';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#39FF14';
  ctx.fillRect(0, 114, 256, 28);
  ctx.fillStyle = '#0c1f14';
  for (let x = -32; x < 288; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 114);
    ctx.lineTo(x + 18, 114);
    ctx.lineTo(x + 8, 142);
    ctx.lineTo(x - 10, 142);
    ctx.closePath();
    ctx.fill();
  }

  cachedToxicTex = new THREE.CanvasTexture(canvas);
  cachedToxicTex.colorSpace = THREE.SRGBColorSpace;
  cachedToxicTex.needsUpdate = true;
  return cachedToxicTex;
}

function getDoubleBadgeTexture(): THREE.CanvasTexture {
  if (cachedDoubleBadgeTex) return cachedDoubleBadgeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 14, 4, 0.72)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#FACC15';
  ctx.stroke();

  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FEF08A';
  ctx.fillText('2X', 64, 67);

  cachedDoubleBadgeTex = new THREE.CanvasTexture(canvas);
  cachedDoubleBadgeTex.colorSpace = THREE.SRGBColorSpace;
  cachedDoubleBadgeTex.needsUpdate = true;
  return cachedDoubleBadgeTex;
}

export function createContactShadowDisc(radius: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

// --- 1. HIGH-DETAIL CYBERPUNK ARMORED NEON ROBOT HERO ---

export interface RobotRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  eyeMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  shieldMesh: THREE.Group;
  speedRing: THREE.Mesh;
  magnetRing: THREE.Mesh;
  doubleRing: THREE.Mesh;
  setCastShadow(enabled: boolean): void;
  triggerShieldRipple(): void;
  update(
    player: PlayerState,
    time: number,
    flags: {
      speedBoostActive: boolean;
      magnetActive: boolean;
      doubleScoreActive: boolean;
      slowMotionActive?: boolean;
      freezeActive?: boolean;
      isGameOver?: boolean;
    }
  ): void;
  dispose(): void;
}

export function createRobotRig(castShadow: boolean): RobotRig3D {
  const root = new THREE.Group();

  const shadow = createContactShadowDisc(1.72);
  root.add(shadow);

  // Crisp ground-collision footprint ring visible while airborne
  const footprintMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.2, 1.5, 2.0),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const groundFootprintRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.38, 28), footprintMat);
  groundFootprintRing.rotation.x = -Math.PI / 2;
  groundFootprintRing.position.y = 0.04;
  root.add(groundFootprintRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // High-contrast PBR cyberpunk armor palette (metallic cobalt plates vs dark matte carbon joints)
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.22,
    metalness: 0.84,
    emissive: 0x0a1c54,
    emissiveIntensity: 0.34,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.76,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x0c1120,
    roughness: 0.78,
    metalness: 0.28,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x040714,
    roughness: 0.08,
    metalness: 0.94,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x00f5d4,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.75,
    roughness: 0.16,
    metalness: 0.12,
    toneMapped: false,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.0,
    roughness: 0.12,
    metalness: 0.1,
    toneMapped: false,
  });

  // Articulated Armored Legs with knee guards & glowing neon energy veins
  const makeLeg = (xOff: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOff, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.36, 10), jointMat);
    thigh.position.y = -0.15;
    legGroup.add(thigh);

    const kneeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.36), trimMat);
    kneeGuard.position.set(0, -0.34, 0.12);
    legGroup.add(kneeGuard);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.56, 12), armorMat);
    shin.position.y = -0.45;
    shin.castShadow = castShadow;
    legGroup.add(shin);

    // Neon energy vein along outer shin
    const shinVein = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.1), coreMat);
    shinVein.position.set(xOff > 0 ? 0.25 : -0.25, -0.45, 0.05);
    legGroup.add(shinVein);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.78), trimMat);
    boot.position.set(0, -0.73, 0.14);
    boot.castShadow = castShadow;
    legGroup.add(boot);

    const soleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.72), coreMat);
    soleGlow.position.set(0, -0.85, 0.14);
    legGroup.add(soleGlow);

    return legGroup;
  };

  const leftLeg = makeLeg(-0.42);
  const rightLeg = makeLeg(0.42);
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis / armored waist belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.34, 14), jointMat);
  pelvis.position.y = 0.98;
  bodyPivot.add(pelvis);

  const beltVein = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 20), coreMat);
  beltVein.rotation.x = Math.PI / 2;
  beltVein.position.y = 1.06;
  bodyPivot.add(beltVein);

  // Layered Torso Chassis + Beveled Chest Breastplate
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.56, 1.06, 16), armorMat);
  torso.position.y = 1.58;
  torso.castShadow = castShadow;
  bodyPivot.add(torso);

  const breastplate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 0.46), trimMat);
  breastplate.position.set(0, 1.72, 0.42);
  breastplate.castShadow = castShadow;
  bodyPivot.add(breastplate);

  // Hexagonal Chest Reactor Core
  const chestFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 6), jointMat);
  chestFrame.rotation.x = Math.PI / 2;
  chestFrame.position.set(0, 1.7, 0.65);
  bodyPivot.add(chestFrame);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 6), coreMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 1.7, 0.67);
  bodyPivot.add(chestCore);

  // Dorsal spine energy conduit & twin rear angled thruster pods (primary back-facing silhouette!)
  const jetpackBody = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 0.46), jointMat);
  jetpackBody.position.set(0, 1.66, -0.66);
  jetpackBody.castShadow = castShadow;
  bodyPivot.add(jetpackBody);

  const spineVein = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.12), coreMat);
  spineVein.position.set(0, 1.68, -0.9);
  bodyPivot.add(spineVein);

  // Twin side winglet stabilizers on jetpack
  const wingGeo = new THREE.BoxGeometry(0.1, 0.62, 0.34);
  const wingL = new THREE.Mesh(wingGeo, trimMat);
  wingL.position.set(-0.58, 1.84, -0.78);
  wingL.rotation.z = 0.28;
  const wingR = new THREE.Mesh(wingGeo, trimMat);
  wingR.position.set(0.58, 1.84, -0.78);
  wingR.rotation.z = -0.28;
  bodyPivot.add(wingL, wingR);

  const nozzleGeo = new THREE.CylinderGeometry(0.18, 0.25, 0.36, 10);
  const leftNozzle = new THREE.Mesh(nozzleGeo, trimMat);
  leftNozzle.position.set(-0.32, 1.24, -0.8);
  leftNozzle.rotation.x = -0.25;
  const rightNozzle = new THREE.Mesh(nozzleGeo, trimMat);
  rightNozzle.position.set(0.32, 1.24, -0.8);
  rightNozzle.rotation.x = -0.25;
  bodyPivot.add(leftNozzle, rightNozzle);

  const flameGeo = new THREE.ConeGeometry(0.22, 1.05, 10);
  flameGeo.translate(0, -0.5, 0);
  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.15, 1.45, 2.05),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.32, 1.12, -0.84);
  leftFlame.rotation.x = -0.3;
  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.32, 1.12, -0.84);
  rightFlame.rotation.x = -0.3;
  bodyPivot.add(leftFlame, rightFlame);

  // Articulated Arms with Angular Armored Shoulder Pauldrons & Glowing Forearm Veins
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.9, 1.94, 0);

    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.56), trimMat);
    pauldron.position.set(side * 0.08, 0.08, 0);
    pauldron.rotation.z = -side * 0.22;
    pauldron.castShadow = castShadow;
    armGroup.add(pauldron);

    const pauldronStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.58), coreMat);
    pauldronStripe.position.set(side * 0.08, 0.14, 0);
    pauldronStripe.rotation.z = -side * 0.22;
    armGroup.add(pauldronStripe);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.7, 10), armorMat);
    forearm.position.y = -0.4;
    forearm.castShadow = castShadow;
    armGroup.add(forearm);

    const armVein = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.12), coreMat);
    armVein.position.set(side * 0.2, -0.4, 0);
    armGroup.add(armVein);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.34), jointMat);
    gauntlet.position.y = -0.78;
    armGroup.add(gauntlet);

    const palmGlow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), coreMat);
    palmGlow.position.y = -0.86;
    armGroup.add(palmGlow);

    return armGroup;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Futuristic Sleek Armored Helmet + Expressive Visor Optics
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.58, 0);
  bodyPivot.add(headGroup);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.76, 20, 16), trimMat);
  helmet.scale.set(1.06, 0.94, 1.0);
  helmet.castShadow = castShadow;
  headGroup.add(helmet);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 1.32), armorMat);
  crest.position.set(0, 0.56, -0.02);
  headGroup.add(crest);

  const crestVein = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.36), coreMat);
  crestVein.position.set(0, 0.72, -0.02);
  headGroup.add(crestVein);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.67, 18, 14), visorMat);
  visor.scale.set(0.96, 0.64, 0.58);
  visor.position.set(0, -0.02, 0.42);
  headGroup.add(visor);

  const eyeGeo = new THREE.SphereGeometry(0.15, 12, 10);
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.scale.set(0.95, 1.15, 0.55);
  eyeLeft.position.set(-0.24, 0.02, 0.79);
  const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
  eyeRight.scale.set(0.95, 1.15, 0.55);
  eyeRight.position.set(0.24, 0.02, 0.79);
  headGroup.add(eyeLeft, eyeRight);

  // Glowing side comms ear-pods + dual sleek dorsal antennae
  const earGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.18, 12);
  earGeo.rotateZ(Math.PI / 2);
  const earL = new THREE.Mesh(earGeo, coreMat);
  earL.position.set(-0.82, 0, 0);
  const earR = new THREE.Mesh(earGeo, coreMat);
  earR.position.set(0.82, 0, 0);
  headGroup.add(earL, earR);

  const stemGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.48, 8);
  const stemL = new THREE.Mesh(stemGeo, jointMat);
  stemL.position.set(-0.24, 0.84, -0.14);
  stemL.rotation.z = 0.22;
  stemL.rotation.x = -0.18;
  const stemR = new THREE.Mesh(stemGeo, jointMat);
  stemR.position.set(0.24, 0.84, -0.14);
  stemR.rotation.z = -0.22;
  stemR.rotation.x = -0.18;
  headGroup.add(stemL, stemR);

  const orbGeo = new THREE.SphereGeometry(0.1, 10, 8);
  const orbL = new THREE.Mesh(orbGeo, coreMat);
  orbL.position.set(-0.3, 1.08, -0.2);
  const orbR = new THREE.Mesh(orbGeo, coreMat);
  orbR.position.set(0.3, 1.08, -0.2);
  headGroup.add(orbL, orbR);

  // =========================================================================
  // UPGRADED 3D POWER-UP AURAS (ALL 6 ACTIVE EFFECTS)
  // =========================================================================

  // 1. Energy Shield: Translucent inner geodesic dome + outer glowing lattice + block impact ripple
  const shieldMesh = new THREE.Group();
  shieldMesh.position.y = 1.65;
  shieldMesh.visible = false;
  const shieldCoreMat = new THREE.MeshBasicMaterial({
    color: 0x00f5d4,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldInner = new THREE.Mesh(new THREE.IcosahedronGeometry(2.08, 2), shieldCoreMat);
  shieldMesh.add(shieldInner);

  const shieldWireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.2, 1.75, 1.55),
    transparent: true,
    opacity: 0.36,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const shieldWire = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), shieldWireMat);
  shieldMesh.add(shieldWire);
  root.add(shieldMesh);

  // Shield impact block ripple sphere (briefly flares outward even after shield breaks)
  const rippleMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.35, 2.2, 2.0),
    transparent: true,
    opacity: 0,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const shieldRippleMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 2), rippleMat);
  shieldRippleMesh.position.y = 1.65;
  shieldRippleMesh.visible = false;
  root.add(shieldRippleMesh);
  let shieldRippleTimer = 0;

  // 2. Speed Boost: Vortex floor ring + twin trailing electric blue motion-streak ribbons
  const speedRing = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 2.15, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.25, 1.45, 2.2),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  speedRing.rotation.x = -Math.PI / 2;
  speedRing.position.y = 0.08;
  speedRing.visible = false;
  root.add(speedRing);

  const speedStreakMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.25, 1.5, 2.3),
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const speedRibbonGroup = new THREE.Group();
  const ribbonGeo = new THREE.PlaneGeometry(0.28, 3.2);
  ribbonGeo.rotateX(Math.PI / 2);
  const ribL = new THREE.Mesh(ribbonGeo, speedStreakMat);
  ribL.position.set(-0.95, 1.3, -2.0);
  const ribR = new THREE.Mesh(ribbonGeo, speedStreakMat);
  ribR.position.set(0.95, 1.3, -2.0);
  speedRibbonGroup.add(ribL, ribR);
  speedRibbonGroup.visible = false;
  bodyPivot.add(speedRibbonGroup);

  // 3. Coin Magnet: Dual staggered expanding magnetic pulse waves
  const magnetMat1 = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9, 0.35, 0.65),
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const magnetRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.08, 8, 36), magnetMat1);
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.position.y = 1.1;
  magnetRing.visible = false;
  root.add(magnetRing);

  const magnetMat2 = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.7, 0.45, 0.85),
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const magnetRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.06, 8, 32), magnetMat2);
  magnetRing2.rotation.x = Math.PI / 2;
  magnetRing2.position.y = 1.1;
  magnetRing2.visible = false;
  root.add(magnetRing2);

  // 4. Double Score: Twin rotating gold rings + floating golden 2X holographic emblem
  const doubleRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.075, 8, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 1.55, 0.15),
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  doubleRing.rotation.x = Math.PI / 2;
  doubleRing.position.y = 2.95;
  doubleRing.visible = false;
  root.add(doubleRing);

  const doubleBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: getDoubleBadgeTexture(),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    })
  );
  doubleBadge.position.set(0, 4.15, 0);
  doubleBadge.visible = false;
  root.add(doubleBadge);

  // 5. Slow Motion: Orbiting purple chrono ring + 4 distortion motes
  const slowGroup = new THREE.Group();
  slowGroup.position.y = 1.55;
  slowGroup.visible = false;
  const chronoRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.06, 8, 36),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.35, 0.35, 2.2),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  chronoRing.rotation.x = Math.PI * 0.42;
  slowGroup.add(chronoRing);
  const chronoOrbGeo = new THREE.OctahedronGeometry(0.18, 0);
  const chronoOrbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 0.7, 2.3),
    toneMapped: false,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const orb = new THREE.Mesh(chronoOrbGeo, chronoOrbMat);
    orb.position.set(Math.cos(a) * 2.35, 0.25 * (i % 2 === 0 ? 1 : -1), Math.sin(a) * 2.35);
    slowGroup.add(orb);
  }
  root.add(slowGroup);

  // 6. Cryo Freeze: Orbiting crystalline ice shards aura
  const freezeAuraGroup = new THREE.Group();
  freezeAuraGroup.position.y = 1.65;
  freezeAuraGroup.visible = false;
  const shardGeo = new THREE.OctahedronGeometry(0.32, 0);
  const shardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.55, 1.9, 2.3),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.scale.set(0.6, 1.45, 0.6);
    shard.position.set(Math.cos(a) * 2.1, (i % 2 === 0 ? 0.45 : -0.35), Math.sin(a) * 2.1);
    freezeAuraGroup.add(shard);
  }
  root.add(freezeAuraGroup);

  // HDR Dash energy wake cone
  const dashWakeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.25, 1.65, 2.4),
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const dashWakeMesh = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.0, 12, 1, true), dashWakeMat);
  dashWakeMesh.rotation.x = -Math.PI / 2;
  dashWakeMesh.position.set(0, 1.48, -1.4);
  dashWakeMesh.visible = false;
  bodyPivot.add(dashWakeMesh);

  const shadowCasters: THREE.Mesh[] = [];
  bodyPivot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.castShadow) {
      shadowCasters.push(obj);
    }
  });

  // Smooth turning bank-roll and death collapse animation state
  let prevYaw = Math.PI;
  let bankRoll = 0;
  let deathCollapse = 0;
  let prevTime = 0;

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftFlame,
    rightFlame,
    eyeLeft,
    eyeRight,
    eyeMat,
    armorMat,
    coreMat,
    shieldMesh,
    speedRing,
    magnetRing,
    doubleRing,
    setCastShadow(enabled: boolean) {
      for (let i = 0; i < shadowCasters.length; i++) {
        shadowCasters[i].castShadow = enabled;
      }
    },
    triggerShieldRipple() {
      shieldRippleTimer = 0.42;
    },
    update(player, time, flags) {
      const dt = Math.max(0.001, Math.min(0.05, time - prevTime));
      prevTime = time;

      const groundY = player.groundY ?? 0;
      const heightAboveGround = Math.max(0, player.y - groundY);
      root.position.set(player.x, groundY, player.z);

      const isDead = Boolean(flags.isGameOver || player.hp <= 0);
      if (isDead) {
        deathCollapse = Math.min(1, deathCollapse + dt * 2.8);
      } else {
        deathCollapse = 0;
      }

      // Invulnerability blink (never hide when dead)
      const invulnHide =
        !isDead &&
        player.invulnerableTimer > 0 &&
        Math.floor(time * 20) % 2 === 0 &&
        player.hitFlashTimer <= 0;
      bodyPivot.visible = !invulnHide;

      const isClimbing = Boolean(player.isClimbingLadder) && !isDead;
      const isAirborne = !isClimbing && (!player.isGrounded || heightAboveGround > 0.05);
      const isDashing = player.dashTimer > 0 && !isDead;

      // Grounded contact shadow stays pinned on supporting platform/floor and shrinks with jump height
      const heightFactor = Math.min(1, heightAboveGround / 4.2);
      const shadowScale = Math.max(0.45, 1 - heightFactor * 0.48);
      shadow.scale.setScalar(shadowScale);
      (shadow.material as THREE.MeshBasicMaterial).opacity = isClimbing
        ? 0.25
        : 0.78 * (1 - heightFactor * 0.55);

      groundFootprintRing.visible = isAirborne && !isDead;
      if (groundFootprintRing.visible) {
        footprintMat.opacity = 0.25 + heightFactor * 0.55;
        groundFootprintRing.rotation.z = time * 2.4;
      }

      // Compute smooth angular velocity for agile turn banking roll
      let yawDelta = player.yaw - prevYaw;
      if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      prevYaw = player.yaw;
      const speedNorm = Math.min(1, Math.hypot(player.vx, player.vz) / Math.max(1, player.baseSpeed));
      const targetBank = isDead ? 0 : Math.max(-0.24, Math.min(0.24, -yawDelta * 5.2 * (0.35 + speedNorm)));
      bankRoll += (targetBank - bankRoll) * Math.min(1, dt * 14);

      bodyPivot.rotation.y = player.yaw;
      const jumpTilt = isAirborne ? Math.max(-0.26, Math.min(0.24, -player.vy * 0.015)) : 0;
      const basePitch = isClimbing ? 0.14 : isDashing ? 0.46 : speedNorm * 0.24 + jumpTilt;
      bodyPivot.rotation.x = isDead ? deathCollapse * 1.38 : basePitch;

      const dmgTilt = player.damageAnimTimer > 0 && !isDead ? Math.sin(time * 48) * 0.26 : 0;
      bodyPivot.rotation.z = isDead ? deathCollapse * 0.28 : dmgTilt + bankRoll;
      bodyPivot.scale.set(player.scaleX, player.scaleY, player.scaleX);

      // Vertical position: collapse smoothly toward floor on death, else stride bob or jump arc above groundY
      const strideSin = Math.sin(player.moveCycle);
      const idleBob = Math.sin(player.idleTime * 3.4) * 0.08;
      const groundBob = speedNorm > 0.08 ? Math.abs(strideSin) * 0.14 : Math.max(0, idleBob);
      bodyPivot.position.y = isDead
        ? Math.max(0.25, (1 - deathCollapse) * 0.6)
        : heightAboveGround + (isAirborne || isClimbing ? 0 : groundBob);

      // Limb animations
      if (isDead) {
        leftLeg.rotation.x = -0.35 * deathCollapse;
        rightLeg.rotation.x = 0.25 * deathCollapse;
        leftArm.rotation.x = -1.1 * deathCollapse;
        rightArm.rotation.x = -0.85 * deathCollapse;
      } else if (isClimbing) {
        const climbSin = Math.sin(player.moveCycle * 1.4);
        leftArm.rotation.x = -2.2 + climbSin * 0.55;
        rightArm.rotation.x = -2.2 - climbSin * 0.55;
        leftLeg.rotation.x = -climbSin * 0.55;
        rightLeg.rotation.x = climbSin * 0.55;
      } else if (isAirborne) {
        leftLeg.rotation.x = 0.44;
        rightLeg.rotation.x = -0.28;
        leftArm.rotation.x = -0.68;
        rightArm.rotation.x = -0.68;
      } else if (isDashing) {
        leftLeg.rotation.x = -0.58;
        rightLeg.rotation.x = -0.38;
        leftArm.rotation.x = -0.8;
        rightArm.rotation.x = -0.8;
      } else {
        leftLeg.rotation.x = strideSin * 0.74 * speedNorm;
        rightLeg.rotation.x = -strideSin * 0.74 * speedNorm;
        leftArm.rotation.x = -strideSin * 0.66 * speedNorm - 0.12;
        rightArm.rotation.x = strideSin * 0.66 * speedNorm - 0.12;
      }
      headGroup.rotation.y = isDead ? 0.25 * deathCollapse : Math.sin(player.idleTime * 1.4) * 0.09 * (1 - speedNorm);

      // Dash wake & speed ribbons
      dashWakeMesh.visible = isDashing;
      if (isDashing) {
        dashWakeMesh.rotation.z = time * 18;
        dashWakeMat.opacity = 0.42 + (player.dashTimer / 0.18) * 0.35;
      }

      speedRibbonGroup.visible = !isDead && (flags.speedBoostActive || isDashing);
      if (speedRibbonGroup.visible) {
        speedStreakMat.opacity = isDashing ? 0.78 : 0.42 + Math.sin(time * 22) * 0.15;
        speedRibbonGroup.scale.z = 0.8 + speedNorm * 0.55;
      }

      // Thruster flames dim out on death
      if (isDead) {
        leftFlame.visible = false;
        rightFlame.visible = false;
      } else {
        leftFlame.visible = true;
        rightFlame.visible = true;
        const flameBoost = isDashing ? 2.2 : isAirborne ? 1.45 : flags.speedBoostActive ? 1.55 : 0.95;
        const flameScale = 0.28 + player.thrusterPower * flameBoost + Math.sin(time * 38) * 0.14;
        leftFlame.scale.set(1, flameScale, 1);
        rightFlame.scale.set(1, flameScale, 1);
      }

      // Expressive optics & armor emissive feedback
      const blinkScaleY = isDead ? 0.14 : player.isBlinking ? 0.15 : 1.15;
      eyeLeft.scale.y = blinkScaleY;
      eyeRight.scale.y = blinkScaleY;

      if (isDead) {
        armorMat.emissive.setHex(0x450a0a);
        armorMat.emissiveIntensity = 0.2;
        eyeMat.emissive.setHex(0xef4444);
        eyeMat.emissiveIntensity = 0.45;
        coreMat.emissiveIntensity = 0.35;
      } else if (player.hitFlashTimer > 0) {
        armorMat.emissive.setHex(0xff2e63);
        armorMat.emissiveIntensity = 1.6;
        eyeMat.emissive.setHex(0xff2e63);
        eyeMat.emissiveIntensity = 2.0;
        coreMat.emissiveIntensity = 1.75;
      } else if (player.damageAnimTimer > 0) {
        armorMat.emissive.setHex(0x991b1b);
        armorMat.emissiveIntensity = 0.75;
        eyeMat.emissive.setHex(0xfb7185);
        eyeMat.emissiveIntensity = 1.8;
        coreMat.emissiveIntensity = 1.5;
      } else if (isDashing) {
        armorMat.emissive.setHex(0x00e5ff);
        armorMat.emissiveIntensity = 1.15;
        eyeMat.emissive.setHex(0x67e8f9);
        eyeMat.emissiveIntensity = 2.2;
        coreMat.emissiveIntensity = 2.1;
      } else {
        armorMat.emissive.setHex(flags.speedBoostActive ? 0x0284c7 : 0x0a1c54);
        armorMat.emissiveIntensity = flags.speedBoostActive ? 0.75 : 0.34;
        eyeMat.emissive.setHex(flags.doubleScoreActive ? 0xfacc15 : 0x00e5ff);
        eyeMat.emissiveIntensity = 2.0;
        coreMat.emissiveIntensity = 1.75;
      }

      // Shield Aura + Impact Ripple
      shieldMesh.visible = !isDead && player.shieldActive;
      shieldMesh.position.y = 1.65 + player.y;
      if (shieldMesh.visible) {
        shieldWire.rotation.y = time * 0.95;
        shieldWire.rotation.x = time * 0.5;
        const pulse = 1 + Math.sin(time * 5.5) * 0.04;
        shieldMesh.scale.setScalar(pulse);
      }

      if (shieldRippleTimer > 0) {
        shieldRippleTimer = Math.max(0, shieldRippleTimer - dt);
        const rp = 1 - shieldRippleTimer / 0.42;
        shieldRippleMesh.visible = true;
        shieldRippleMesh.position.y = 1.65 + player.y;
        shieldRippleMesh.scale.setScalar(1 + rp * 1.45);
        shieldRippleMesh.rotation.y = time * 4;
        rippleMat.opacity = (1 - rp) * 0.95;
      } else {
        shieldRippleMesh.visible = false;
      }

      // Speed Ring
      speedRing.visible = !isDead && flags.speedBoostActive;
      if (speedRing.visible) {
        const s = 1 + Math.sin(time * 12) * 0.12;
        speedRing.scale.setScalar(s);
        speedRing.rotation.z = time * 4.5;
      }

      // Magnet Dual Expanding Rings
      magnetRing.visible = !isDead && flags.magnetActive;
      magnetRing2.visible = !isDead && flags.magnetActive;
      if (magnetRing.visible) {
        const p1 = (time * 1.6) % 1;
        const p2 = (time * 1.6 + 0.5) % 1;
        magnetRing.position.y = 1.15 + player.y;
        magnetRing.scale.setScalar(0.75 + p1 * 1.15);
        magnetMat1.opacity = (1 - p1) * 0.85;

        magnetRing2.position.y = 1.15 + player.y;
        magnetRing2.scale.setScalar(0.75 + p2 * 1.15);
        magnetMat2.opacity = (1 - p2) * 0.78;
      }

      // Double Score Rings + Floating 2X Hologram
      doubleRing.visible = !isDead && flags.doubleScoreActive;
      doubleBadge.visible = !isDead && flags.doubleScoreActive;
      if (doubleRing.visible) {
        doubleRing.position.y = 2.95 + player.y;
        doubleRing.rotation.z = time * 2.5;
        doubleBadge.position.y = 4.15 + player.y + Math.sin(time * 4.2) * 0.18;
        doubleBadge.rotation.y = time * 1.8;
      }

      // Slow Motion Chrono Aura
      slowGroup.visible = !isDead && Boolean(flags.slowMotionActive);
      if (slowGroup.visible) {
        slowGroup.position.y = 1.55 + player.y;
        slowGroup.rotation.y = -time * 1.3;
        chronoRing.rotation.z = time * 1.6;
      }

      // Cryo Freeze Ice Shards Aura
      freezeAuraGroup.visible = !isDead && Boolean(flags.freezeActive);
      if (freezeAuraGroup.visible) {
        freezeAuraGroup.position.y = 1.65 + player.y;
        freezeAuraGroup.rotation.y = time * 1.8;
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}

// --- 2. COMPOSITE 3D BOMBS + TELEGRAPH IMPACT RING + FREEZE CAGE ---

export interface BombVisual3D {
  type: BombType;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  telegraphGroup: THREE.Group;
  telegraphRing: THREE.Mesh;
  telegraphImpactRing: THREE.Mesh;
  telegraphFill: THREE.Mesh;
  dropBeam: THREE.Mesh;
  freezeCage: THREE.Mesh;
  setCastShadow(enabled: boolean): void;
  dispose(): void;
}

export function createBombVisual(type: BombType, castShadow: boolean): BombVisual3D {
  const spec = BOMB_SPECS[type];
  const radius = spec.radius;
  const primaryHex = new THREE.Color(spec.primaryColor).getHex();
  const secondaryHex = new THREE.Color(spec.secondaryColor).getHex();

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(1.16);
  root.add(bodyGroup);

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1a2033,
    roughness: 0.3,
    metalness: 0.84,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 3.4,
    roughness: 0.18,
    metalness: 0.12,
    toneMapped: false,
  });
  const secGlowMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: 2.8,
    roughness: 0.22,
    metalness: 0.12,
    toneMapped: false,
  });

  if (type === BombType.STANDARD) {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), metalMat);
    sphere.castShadow = castShadow;
    bodyGroup.add(sphere);

    const band = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.98, radius * 0.14, 8, 24), glowMat);
    band.rotation.x = Math.PI / 2;
    bodyGroup.add(band);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.36, radius * 0.44, radius * 0.35, 12), metalMat);
    cap.position.y = radius * 0.98;
    bodyGroup.add(cap);

    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.34, 0), secGlowMat);
    spark.position.y = radius * 1.38;
    bodyGroup.add(spark);
  } else if (type === BombType.FAST) {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.85, radius * 2.1, 14), metalMat);
    nose.rotation.x = Math.PI;
    nose.castShadow = castShadow;
    bodyGroup.add(nose);

    const noseTip = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.45, radius * 0.7, 12), glowMat);
    noseTip.rotation.x = Math.PI;
    noseTip.position.y = -radius * 0.9;
    bodyGroup.add(noseTip);

    const finGeo = new THREE.BoxGeometry(radius * 0.16, radius * 0.95, radius * 0.85);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, secGlowMat);
      const a = (i / 4) * Math.PI * 2;
      fin.position.set(Math.cos(a) * radius * 0.65, radius * 0.72, Math.sin(a) * radius * 0.65);
      fin.rotation.y = -a;
      bodyGroup.add(fin);
    }
  } else if (type === BombType.HEAVY) {
    const magmaMat = new THREE.MeshStandardMaterial({
      map: getMagmaTexture(),
      emissiveMap: getMagmaTexture(),
      emissive: new THREE.Color(0xff6d00),
      emissiveIntensity: 1.5,
      roughness: 0.55,
      metalness: 0.45,
    });
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 2), magmaMat);
    sphere.castShadow = castShadow;
    bodyGroup.add(sphere);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.03, radius * 0.16, 8, 16), metalMat);
    collar.rotation.x = Math.PI / 2;
    bodyGroup.add(collar);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.62, radius * 0.35, 8), metalMat);
    topCap.position.y = radius * 0.95;
    bodyGroup.add(topCap);

    const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.35, 10, 8), secGlowMat);
    core.position.y = radius * 1.25;
    bodyGroup.add(core);
  } else if (type === BombType.TOXIC) {
    const toxicMat = new THREE.MeshStandardMaterial({
      map: getToxicTexture(),
      emissiveMap: getToxicTexture(),
      emissive: new THREE.Color(0x39ff14),
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.25,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius * 0.82, radius * 1.75, 16), toxicMat);
    body.castShadow = castShadow;
    bodyGroup.add(body);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.68, radius * 0.9, radius * 0.35, 12), metalMat);
    topCap.position.y = radius * 0.95;
    bodyGroup.add(topCap);

    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius * 0.68, radius * 0.35, 12), metalMat);
    botCap.position.y = -radius * 0.95;
    bodyGroup.add(botCap);

    const acidHalo = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, radius * 0.11, 8, 22), glowMat);
    acidHalo.rotation.x = Math.PI / 2;
    bodyGroup.add(acidHalo);
  } else {
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.88, 0), metalMat);
    core.castShadow = castShadow;
    bodyGroup.add(core);

    const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.62, 14, 12), glowMat);
    bodyGroup.add(innerGlow);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.15, radius * 0.12, 8, 28), glowMat);
    ring1.rotation.x = Math.PI / 3;
    bodyGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.15, radius * 0.12, 8, 28), secGlowMat);
    ring2.rotation.y = Math.PI / 3;
    bodyGroup.add(ring2);

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.45, 0), secGlowMat);
    crown.position.y = radius * 1.3;
    bodyGroup.add(crown);
  }

  const freezeCage = new THREE.Mesh(
    new THREE.OctahedronGeometry(radius * 1.48, 0),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.48,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  freezeCage.visible = false;
  bodyGroup.add(freezeCage);

  const beamColor = new THREE.Color(primaryHex).multiplyScalar(1.75);
  const dropBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.14, radius * 0.45, 1, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  root.add(dropBeam);

  const telegraphGroup = new THREE.Group();
  root.add(telegraphGroup);

  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(0.89, 1.0, 36),
    new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.055;
  telegraphGroup.add(telegraphRing);

  const telegraphImpactRing = new THREE.Mesh(
    new THREE.RingGeometry(0.84, 0.93, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(secondaryHex).multiplyScalar(1.85),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  telegraphImpactRing.rotation.x = -Math.PI / 2;
  telegraphImpactRing.position.y = 0.065;
  telegraphGroup.add(telegraphImpactRing);

  const telegraphFill = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 28),
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  telegraphFill.rotation.x = -Math.PI / 2;
  telegraphFill.position.y = 0.035;
  telegraphGroup.add(telegraphFill);

  const shadowCasters: THREE.Mesh[] = [];
  bodyGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== freezeCage) {
      shadowCasters.push(obj);
    }
  });
  for (let i = 0; i < shadowCasters.length; i++) {
    shadowCasters[i].castShadow = castShadow && i === 0;
  }

  return {
    type,
    root,
    bodyGroup,
    telegraphGroup,
    telegraphRing,
    telegraphImpactRing,
    telegraphFill,
    dropBeam,
    freezeCage,
    setCastShadow(enabled: boolean) {
      if (shadowCasters.length > 0) {
        shadowCasters[0].castShadow = enabled;
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}

// --- 3. 6-STAGE 3D EXPLOSION (FLASH -> FIREBALL -> SHOCKWAVE -> TORUS -> BILLOWING SMOKE -> FADE) ---

export interface ExplosionVisual3D {
  root: THREE.Group;
  flashMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  shockRing: THREE.Mesh;
  waveTorus: THREE.Mesh;
  groundFlash: THREE.Mesh;
  smokeGroup: THREE.Group;
  flashMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  waveMat: THREE.MeshBasicMaterial;
  groundMat: THREE.MeshBasicMaterial;
  smokeMat: THREE.MeshBasicMaterial;
  configure(primaryColor: string, secondaryColor: string): void;
  dispose(): void;
}

export function createExplosionVisual(primaryColor = '#FF5722', secondaryColor = '#FFB300'): ExplosionVisual3D {
  const root = new THREE.Group();

  // Stage 1: White-hot plasma impact flash
  const flashMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 2.35, 2.15),
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), flashMat);
  flashMesh.position.y = 0.9;
  root.add(flashMesh);

  // Stage 2: Volumetric glowing fireball dome
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(secondaryColor).multiplyScalar(2.15),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), coreMat);
  coreMesh.position.y = 0.7;
  root.add(coreMesh);

  // Stage 3: Ground blast-radius shockwave ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(primaryColor).multiplyScalar(1.9),
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 36), ringMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.085;
  root.add(shockRing);

  // Stage 4: Rising 3D tilted energy shock torus
  const waveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(primaryColor).multiplyScalar(1.75),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const waveTorus = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 8, 24), waveMat);
  waveTorus.rotation.x = Math.PI * 0.42;
  waveTorus.position.y = 0.8;
  root.add(waveTorus);

  // Ground scorch/flash glow disc
  const groundMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(primaryColor).multiplyScalar(1.35),
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const groundFlash = new THREE.Mesh(new THREE.CircleGeometry(1, 28), groundMat);
  groundFlash.rotation.x = -Math.PI / 2;
  groundFlash.position.y = 0.05;
  root.add(groundFlash);

  // Stage 5-6: Expanding & rising dark billowing smoke cloud cluster
  const smokeGroup = new THREE.Group();
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x1a1e2e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const puffGeo = new THREE.IcosahedronGeometry(0.45, 1);
  const puffOffsets = [
    [0, 0.5, 0],
    [0.36, 0.28, 0.24],
    [-0.34, 0.32, -0.22],
  ];
  for (let i = 0; i < puffOffsets.length; i++) {
    const puff = new THREE.Mesh(puffGeo, smokeMat);
    puff.position.set(puffOffsets[i][0], puffOffsets[i][1], puffOffsets[i][2]);
    smokeGroup.add(puff);
  }
  root.add(smokeGroup);

  return {
    root,
    flashMesh,
    coreMesh,
    shockRing,
    waveTorus,
    groundFlash,
    smokeGroup,
    flashMat,
    coreMat,
    ringMat,
    waveMat,
    groundMat,
    smokeMat,
    configure(pColor: string, sColor: string) {
      coreMat.color.set(sColor).multiplyScalar(2.15);
      ringMat.color.set(pColor).multiplyScalar(1.9);
      waveMat.color.set(pColor).multiplyScalar(1.75);
      groundMat.color.set(pColor).multiplyScalar(1.35);
      smokeMat.color.set(0x1a1e2e).lerp(new THREE.Color(pColor), 0.16);
    },
    dispose() {
      flashMesh.geometry.dispose();
      flashMat.dispose();
      coreMesh.geometry.dispose();
      coreMat.dispose();
      shockRing.geometry.dispose();
      ringMat.dispose();
      waveTorus.geometry.dispose();
      waveMat.dispose();
      groundFlash.geometry.dispose();
      groundMat.dispose();
      puffGeo.dispose();
      smokeMat.dispose();
    },
  };
}

export interface ToxicZoneVisual3D {
  root: THREE.Group;
  poolMesh: THREE.Mesh;
  rimMesh: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
  rimMat: THREE.MeshBasicMaterial;
  dispose(): void;
}

export function createToxicZoneVisual(): ToxicZoneVisual3D {
  const root = new THREE.Group();
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0x39ff14,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolMesh = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), poolMat);
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.y = 0.045;
  root.add(poolMesh);

  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.65, 1.85, 0.22),
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const rimMesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 32), rimMat);
  rimMesh.rotation.x = -Math.PI / 2;
  rimMesh.position.y = 0.06;
  root.add(rimMesh);

  return {
    root,
    poolMesh,
    rimMesh,
    poolMat,
    rimMat,
    dispose() {
      poolMesh.geometry.dispose();
      poolMat.dispose();
      rimMesh.geometry.dispose();
      rimMat.dispose();
    },
  };
}

export interface CoinVisual3D {
  root: THREE.Group;
  coinGroup: THREE.Group;
  dispose(): void;
}

export function createCoinVisual(): CoinVisual3D {
  const root = new THREE.Group();

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.08, 22),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 1.05, 0.14),
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.04;
  root.add(halo);

  const coinGroup = new THREE.Group();
  coinGroup.position.y = 1.4;
  root.add(coinGroup);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.25,
    roughness: 0.24,
    metalness: 0.76,
    toneMapped: false,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfacc15,
    emissiveIntensity: 1.7,
    roughness: 0.18,
    metalness: 0.82,
    toneMapped: false,
  });

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.22, 20), goldMat);
  disc.rotation.x = Math.PI / 2;
  coinGroup.add(disc);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.1, 8, 22), rimMat);
  coinGroup.add(rim);

  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), rimMat);
  emblem.scale.set(1, 1, 0.45);
  coinGroup.add(emblem);

  return {
    root,
    coinGroup,
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}

export interface PowerUpVisual3D {
  type: PowerUpType;
  root: THREE.Group;
  orbGroup: THREE.Group;
  halo: THREE.Mesh;
  dispose(): void;
}

export function createPowerUpVisual(type: PowerUpType): PowerUpVisual3D {
  const spec = POWERUP_SPECS[type];
  const primaryHex = new THREE.Color(spec.color).getHex();
  const secondaryHex = new THREE.Color(spec.secondaryColor).getHex();

  const root = new THREE.Group();

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.75, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(primaryHex).multiplyScalar(1.38),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;
  root.add(halo);

  const orbGroup = new THREE.Group();
  orbGroup.position.y = 1.85;
  root.add(orbGroup);

  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.22, 1),
    new THREE.MeshStandardMaterial({
      color: primaryHex,
      emissive: primaryHex,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
      metalness: 0.2,
    })
  );
  orbGroup.add(shell);

  const gimbal = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.08, 8, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(secondaryHex).multiplyScalar(1.55),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  orbGroup.add(gimbal);

  const coreMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: primaryHex,
    emissiveIntensity: 2.15,
    roughness: 0.18,
    metalness: 0.18,
    toneMapped: false,
  });

  let glyph: THREE.Mesh;
  if (type === PowerUpType.SHIELD) {
    glyph = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 0), coreMat);
    glyph.scale.set(1, 1.15, 0.55);
  } else if (type === PowerUpType.SPEED) {
    glyph = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 4), coreMat);
    glyph.rotation.z = -0.35;
  } else if (type === PowerUpType.SLOW_MOTION) {
    glyph = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.16, 8, 20), coreMat);
  } else if (type === PowerUpType.MAGNET) {
    glyph = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.18, 8, 16, Math.PI * 1.25), coreMat);
  } else if (type === PowerUpType.DOUBLE_SCORE) {
    glyph = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), coreMat);
  } else {
    glyph = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), coreMat);
    glyph.scale.set(0.72, 1.32, 0.72);
  }
  orbGroup.add(glyph);

  return {
    type,
    root,
    orbGroup,
    halo,
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}
