import * as THREE from 'three';
import {
  HazardKind,
  HazardPhase,
  SectorHazardEntity,
} from './types';

function createMagmaCrackTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Hexagonal dark basalt volcanic crust plate
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = cx + Math.cos(a) * 116;
    const py = cy + Math.sin(a) * 116;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118);
  grad.addColorStop(0, 'rgba(255, 145, 0, 0.55)');
  grad.addColorStop(0.5, 'rgba(220, 38, 38, 0.45)');
  grad.addColorStop(1, 'rgba(28, 12, 10, 0.88)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Sharp incandescent volcanic magma fissures
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 4.5;
  const branches = [0.22, 1.18, 2.25, 3.35, 4.4, 5.42];
  for (let i = 0; i < branches.length; i++) {
    const a = branches[i];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const midR = 54;
    const mx = cx + Math.cos(a + 0.14) * midR;
    const my = cy + Math.sin(a + 0.14) * midR;
    ctx.lineTo(mx, my);
    ctx.lineTo(cx + Math.cos(a - 0.08) * 110, cy + Math.sin(a - 0.08) * 110);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(a + 0.65) * 38, my + Math.sin(a + 0.65) * 38);
    ctx.stroke();
  }

  ctx.strokeStyle = '#FF4500';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = cx + Math.cos(a) * 114;
    const py = cy + Math.sin(a) * 114;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLavaTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#360803';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 24; i++) {
    const x = (i * 67) % w;
    const y = (i * 113) % h;
    const r = 18 + (i % 4) * 12;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
    g.addColorStop(0.42, 'rgba(255, 86, 0, 0.88)');
    g.addColorStop(1, 'rgba(153, 27, 27, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(254, 215, 102, 0.9)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 26);
    ctx.bezierCurveTo(80, i * 26 + 18, 170, i * 26 - 16, w, i * 26 + 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

interface HazardVisualNode {
  id: number;
  kind: HazardKind;
  root: THREE.Group;
  primaryMesh?: THREE.Object3D;
  secondaryMesh?: THREE.Object3D;
  warningMesh?: THREE.Object3D;
  pitMesh?: THREE.Object3D;
  beaconMat?: THREE.MeshBasicMaterial;
  beamMat?: THREE.MeshBasicMaterial;
  plateMat?: THREE.MeshStandardMaterial;
  warningMat?: THREE.MeshBasicMaterial;
  lavaMat?: THREE.MeshBasicMaterial;
  cullRadius: number;
}

export class HazardVisualManager3D {
  readonly root = new THREE.Group();
  private readonly nodes = new Map<number, HazardVisualNode>();
  private readonly disposables: { dispose(): void }[] = [];
  private readonly crackTexture: THREE.CanvasTexture;
  private readonly lavaTexture: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
    this.crackTexture = createMagmaCrackTexture();
    this.lavaTexture = createLavaTexture();
    this.disposables.push(this.crackTexture, this.lavaTexture);
  }

  private buildNode(h: SectorHazardEntity): HazardVisualNode {
    const group = new THREE.Group();
    this.root.add(group);

    switch (h.kind) {
      case HazardKind.CORE_SHOCKWAVE: {
        const waveGeo = new THREE.TorusGeometry(1, 0.08, 10, 56);
        const waveMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.2, 1.55, 2.2),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const wave = new THREE.Mesh(waveGeo, waveMat);
        wave.rotation.x = Math.PI / 2;
        wave.position.y = 0.72;
        group.add(wave);

        const warnGeo = new THREE.RingGeometry(h.innerRadius, h.outerRadius, 56);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.15, 1.3, 1.9),
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const warnRing = new THREE.Mesh(warnGeo, warnMat);
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.y = 0.09;
        group.add(warnRing);

        this.disposables.push(waveGeo, waveMat, warnGeo, warnMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: wave,
          warningMesh: warnRing,
          beamMat: waveMat,
          warningMat: warnMat,
          cullRadius: h.outerRadius + 4,
        };
      }

      case HazardKind.NEON_MOVING_BLOCK: {
        // Phantom Grid Sector 2: Purple/magenta holographic floating digital glide platform
        const trackLen = h.moveRange * 2 + h.width;
        const trackGeo = new THREE.PlaneGeometry(trackLen, h.depth + 1.4);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.45, 0.25, 2.0),
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const trackMesh = new THREE.Mesh(trackGeo, warnMat);
        trackMesh.rotation.x = -Math.PI / 2;
        trackMesh.rotation.z = h.angle;
        trackMesh.position.set(h.baseX, 0.08, h.baseZ);
        group.add(trackMesh);

        const blockGroup = new THREE.Group();
        const hullGeo = new THREE.BoxGeometry(h.width, 2.6, h.depth);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x1a0d38,
          emissive: 0xa855f7,
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.72,
          transparent: true,
          opacity: 0.88,
        });
        const hull = new THREE.Mesh(hullGeo, plateMat);
        hull.position.y = 1.45;
        blockGroup.add(hull);

        const railGeo = new THREE.BoxGeometry(h.width + 0.22, 0.34, h.depth + 0.22);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.85, 0.25, 1.95),
          toneMapped: false,
        });
        const topRail = new THREE.Mesh(railGeo, beamMat);
        topRail.position.y = 2.74;
        blockGroup.add(topRail);

        const stripeGeo = new THREE.BoxGeometry(h.width * 0.8, 0.36, h.depth + 0.24);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.75, 0.35, 2.15),
          toneMapped: false,
        });
        const midStripe = new THREE.Mesh(stripeGeo, beaconMat);
        midStripe.position.y = 1.42;
        blockGroup.add(midStripe);

        blockGroup.rotation.y = h.angle;
        group.add(blockGroup);

        this.disposables.push(trackGeo, warnMat, hullGeo, plateMat, railGeo, beamMat, stripeGeo, beaconMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: blockGroup,
          warningMesh: trackMesh,
          plateMat,
          beamMat,
          beaconMat,
          warningMat: warnMat,
          cullRadius: h.moveRange + h.width + 6,
        };
      }

      case HazardKind.NEON_VANISH_TILE: {
        // Phantom Grid Sector 2: Purple holographic glitching/disappearing deck tile
        group.position.set(h.baseX, 0, h.baseZ);
        group.rotation.y = -h.angle;

        const pitGeo = new THREE.PlaneGeometry(h.width * 0.92, h.depth * 0.92);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.65, 0.14, 1.85),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const pit = new THREE.Mesh(pitGeo, beamMat);
        pit.rotation.x = -Math.PI / 2;
        pit.position.y = 0.06;
        group.add(pit);

        const plateGeo = new THREE.BoxGeometry(h.width, 0.42, h.depth);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x241046,
          emissive: 0xc026d3,
          emissiveIntensity: 0.48,
          roughness: 0.18,
          metalness: 0.45,
          transparent: true,
          opacity: 0.84,
        });
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.position.y = 0.16;
        group.add(plate);

        const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(h.width + 0.1, 0.14, h.depth + 0.1));
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.5, 0.3, 2.2),
          transparent: true,
          opacity: 0.68,
          toneMapped: false,
        });
        const border = new THREE.LineSegments(borderGeo, warnMat);
        border.position.y = 0.38;
        group.add(border);

        this.disposables.push(pitGeo, beamMat, plateGeo, plateMat, borderGeo, warnMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: plate,
          pitMesh: pit,
          warningMesh: border,
          plateMat,
          beamMat,
          warningMat: warnMat,
          cullRadius: Math.max(h.width, h.depth) + 4,
        };
      }

      case HazardKind.INDUSTRIAL_SPIKES: {
        // Spike District Sector 1: Dark industrial steel grate + hydraulic retractable spikes
        group.position.set(h.baseX, 0, h.baseZ);

        const baseGeo = new THREE.CylinderGeometry(h.radius, h.radius + 0.55, 0.34, 16);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x1a1e28,
          emissive: 0x451a03,
          emissiveIntensity: 0.32,
          roughness: 0.56,
          metalness: 0.86,
        });
        const base = new THREE.Mesh(baseGeo, plateMat);
        base.position.y = 0.17;
        group.add(base);

        const warnGeo = new THREE.RingGeometry(h.radius - 0.55, h.radius + 0.35, 24);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.05, 0.9, 0.08),
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const warnRing = new THREE.Mesh(warnGeo, warnMat);
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.y = 0.36;
        group.add(warnRing);

        const beaconGeo = new THREE.SphereGeometry(0.45, 8, 6);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.1, 0.65, 0.05),
          toneMapped: false,
        });
        for (let b = 0; b < 4; b++) {
          const a = (b / 4) * Math.PI * 2 + Math.PI / 4;
          const bulb = new THREE.Mesh(beaconGeo, beaconMat);
          bulb.position.set(Math.cos(a) * (h.radius - 0.6), 0.56, Math.sin(a) * (h.radius - 0.6));
          group.add(bulb);
        }

        const spikeCluster = new THREE.Group();
        const spikeGeo = new THREE.ConeGeometry(0.76, 2.85, 5);
        const spikeMat = new THREE.MeshStandardMaterial({
          color: 0xd1d5db,
          emissive: 0xff5722,
          emissiveIntensity: 0.62,
          roughness: 0.24,
          metalness: 0.92,
        });
        const spikeCoords = [
          [0, 0],
          [3.2, 0], [-3.2, 0], [0, 3.2], [0, -3.2],
          [2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5],
        ];
        for (let s = 0; s < spikeCoords.length; s++) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(spikeCoords[s][0], 1.3, spikeCoords[s][1]);
          spikeCluster.add(sp);
        }
        spikeCluster.position.y = -2.7;
        group.add(spikeCluster);

        this.disposables.push(baseGeo, plateMat, warnGeo, warnMat, beaconGeo, beaconMat, spikeGeo, spikeMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: spikeCluster,
          warningMesh: warnRing,
          plateMat,
          warningMat: warnMat,
          beaconMat,
          cullRadius: h.radius + 4,
        };
      }

      case HazardKind.INDUSTRIAL_SWEEPER: {
        // Iron District Sector 6: Heavy Mechanical Crusher / Piston Sweeper
        group.position.set(h.baseX, 0, h.baseZ);

        const hubGeo = new THREE.CylinderGeometry(2.2, 2.9, 3.0, 12);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x222630,
          roughness: 0.44,
          metalness: 0.88,
        });
        const hub = new THREE.Mesh(hubGeo, plateMat);
        hub.position.y = 1.5;
        group.add(hub);

        const beaconGeo = new THREE.CylinderGeometry(0.82, 0.82, 0.72, 10);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.15, 0.88, 0.08),
          toneMapped: false,
        });
        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.y = 3.35;
        group.add(beacon);

        const armGroup = new THREE.Group();
        const beamGeo = new THREE.BoxGeometry(h.radius * 2, 1.25, h.width * 0.9);
        const armMat = new THREE.MeshStandardMaterial({
          color: 0x2e3340,
          emissive: 0xd97706,
          emissiveIntensity: 0.55,
          roughness: 0.36,
          metalness: 0.86,
        });
        const beam = new THREE.Mesh(beamGeo, armMat);
        beam.position.y = 1.2;
        armGroup.add(beam);

        // Heavy end crusher bumper blocks at both arm tips
        const tipGeo = new THREE.BoxGeometry(2.2, 1.8, h.width + 0.7);
        const tipL = new THREE.Mesh(tipGeo, plateMat);
        tipL.position.set(-h.radius + 1.1, 1.25, 0);
        const tipR = new THREE.Mesh(tipGeo, plateMat);
        tipR.position.set(h.radius - 1.1, 1.25, 0);
        armGroup.add(tipL, tipR);

        const edgeGeo = new THREE.BoxGeometry(h.radius * 2 + 0.3, 0.34, h.width + 0.25);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.1, 0.82, 0.08),
          toneMapped: false,
        });
        const edge = new THREE.Mesh(edgeGeo, beamMat);
        edge.position.y = 1.25;
        armGroup.add(edge);
        group.add(armGroup);

        const warnGeo = new THREE.RingGeometry(h.radius - 0.5, h.radius + 0.3, 40);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.0, 0.78, 0.1),
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const warnRing = new THREE.Mesh(warnGeo, warnMat);
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.y = 0.08;
        group.add(warnRing);

        this.disposables.push(
          hubGeo, plateMat, beaconGeo, beaconMat, beamGeo, armMat, tipGeo, edgeGeo, beamMat, warnGeo, warnMat
        );
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: armGroup,
          warningMesh: warnRing,
          plateMat,
          beamMat,
          beaconMat,
          warningMat: warnMat,
          cullRadius: h.radius + 4,
        };
      }

      case HazardKind.CRYSTAL_CRACK_TILE: {
        // Inferno District Sector 3: Cracking Dark Basalt Crust revealing Molten Lava Rift
        group.position.set(h.baseX, 0, h.baseZ);

        const pitGeo = new THREE.CircleGeometry(h.radius * 0.92, 6);
        const beamMat = new THREE.MeshBasicMaterial({
          map: this.lavaTexture,
          color: new THREE.Color(2.2, 0.72, 0.16),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const pit = new THREE.Mesh(pitGeo, beamMat);
        pit.rotation.x = -Math.PI / 2;
        pit.position.y = 0.07;
        group.add(pit);

        const tileGeo = new THREE.CylinderGeometry(h.radius, h.radius * 0.95, 0.42, 6);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x261715,
          emissive: 0x9a3412,
          emissiveIntensity: 0.45,
          roughness: 0.76,
          metalness: 0.35,
          transparent: true,
          opacity: 0.96,
        });
        const tile = new THREE.Mesh(tileGeo, plateMat);
        tile.position.y = 0.18;
        group.add(tile);

        const crackGeo = new THREE.PlaneGeometry(h.radius * 2.05, h.radius * 2.05);
        const warnMat = new THREE.MeshBasicMaterial({
          map: this.crackTexture,
          color: new THREE.Color(2.1, 0.85, 0.2),
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const crackPlane = new THREE.Mesh(crackGeo, warnMat);
        crackPlane.rotation.x = -Math.PI / 2;
        crackPlane.position.y = 0.42;
        group.add(crackPlane);

        this.disposables.push(pitGeo, beamMat, tileGeo, plateMat, crackGeo, warnMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: tile,
          pitMesh: pit,
          warningMesh: crackPlane,
          plateMat,
          beamMat,
          warningMat: warnMat,
          cullRadius: h.radius + 4,
        };
      }

      case HazardKind.LASER_SCAN_BEAM: {
        // Laser District Sector 4: High-tech security emitter + twin sweeping blue laser beams
        group.position.set(h.baseX, 0, h.baseZ);

        // Security glass/steel pedestal
        const hubGeo = new THREE.CylinderGeometry(1.5, 2.2, 2.6, 8);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x0f1d36,
          emissive: 0x0284c7,
          emissiveIntensity: 0.4,
          roughness: 0.2,
          metalness: 0.85,
        });
        const hub = new THREE.Mesh(hubGeo, plateMat);
        hub.position.y = 1.3;
        group.add(hub);

        const beaconGeo = new THREE.OctahedronGeometry(0.85, 0);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.25, 1.65, 2.3),
          toneMapped: false,
        });
        const lens = new THREE.Mesh(beaconGeo, beaconMat);
        lens.position.y = 2.9;
        group.add(lens);

        // Rotating twin laser emitter assembly
        const beamGroup = new THREE.Group();
        const beamGeo = new THREE.CylinderGeometry(0.22, 0.22, h.radius * 2, 8);
        beamGeo.rotateZ(Math.PI / 2);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.22, 1.55, 2.4),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const laserCore = new THREE.Mesh(beamGeo, beamMat);
        laserCore.position.y = 1.35;
        beamGroup.add(laserCore);

        // Floor warning sightline strip beneath beam
        const sightGeo = new THREE.PlaneGeometry(h.radius * 2, 1.2);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.18, 1.35, 2.2),
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const sight = new THREE.Mesh(sightGeo, warnMat);
        sight.rotation.x = -Math.PI / 2;
        sight.position.y = 0.09;
        beamGroup.add(sight);

        group.add(beamGroup);

        // Outer scan perimeter guide ring
        const perimGeo = new THREE.RingGeometry(h.radius - 0.35, h.radius + 0.2, 40);
        const perimMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.15, 1.0, 1.8),
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const perim = new THREE.Mesh(perimGeo, perimMat);
        perim.rotation.x = -Math.PI / 2;
        perim.position.y = 0.07;
        group.add(perim);

        this.disposables.push(
          hubGeo, plateMat, beaconGeo, beaconMat, beamGeo, beamMat, sightGeo, warnMat, perimGeo, perimMat
        );
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: beamGroup,
          secondaryMesh: laserCore,
          warningMesh: sight,
          plateMat,
          beamMat,
          beaconMat,
          warningMat: warnMat,
          cullRadius: h.radius + 4,
        };
      }

      case HazardKind.VOLT_ARC_COIL: {
        // Volt District Sector 5: Blue/cyan Tesla energy coil + discharging electric arc field
        group.position.set(h.baseX, 0, h.baseZ);

        const baseGeo = new THREE.CylinderGeometry(1.6, 2.3, 1.2, 10);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x132238,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.4,
          roughness: 0.32,
          metalness: 0.88,
        });
        const base = new THREE.Mesh(baseGeo, plateMat);
        base.position.y = 0.6;
        group.add(base);

        // Stacked Tesla insulator rings
        const spireGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.4, 10);
        const spire = new THREE.Mesh(spireGeo, plateMat);
        spire.position.y = 3.0;
        group.add(spire);

        const ringGeo = new THREE.TorusGeometry(1.15, 0.14, 8, 20);
        for (let r = 0; r < 3; r++) {
          const coilRing = new THREE.Mesh(ringGeo, plateMat);
          coilRing.rotation.x = Math.PI / 2;
          coilRing.position.y = 2.2 + r * 0.95;
          group.add(coilRing);
        }

        const beaconGeo = new THREE.IcosahedronGeometry(0.95, 1);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.2, 1.9, 2.15),
          toneMapped: false,
        });
        const topOrb = new THREE.Mesh(beaconGeo, beaconMat);
        topOrb.position.y = 5.45;
        group.add(topOrb);

        // Active high-voltage floor discharge dome + jagged electric ring
        const arcGroup = new THREE.Group();
        const arcRingGeo = new THREE.TorusGeometry(h.radius * 0.94, 0.24, 8, 24);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.22, 1.85, 2.35),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const arcRing = new THREE.Mesh(arcRingGeo, beamMat);
        arcRing.rotation.x = Math.PI / 2;
        arcRing.position.y = 1.05;
        arcGroup.add(arcRing);

        const discGeo = new THREE.CircleGeometry(h.radius, 28);
        const discMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.14, 1.25, 1.75),
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const arcDisc = new THREE.Mesh(discGeo, discMat);
        arcDisc.rotation.x = -Math.PI / 2;
        arcDisc.position.y = 0.08;
        arcGroup.add(arcDisc);
        arcGroup.visible = false;
        group.add(arcGroup);

        // Warning ground conduit ring
        const warnGeo = new THREE.RingGeometry(h.radius - 0.55, h.radius + 0.25, 32);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.16, 1.65, 2.15),
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const warnRing = new THREE.Mesh(warnGeo, warnMat);
        warnRing.rotation.x = -Math.PI / 2;
        warnRing.position.y = 0.1;
        group.add(warnRing);

        this.disposables.push(
          baseGeo, plateMat, spireGeo, ringGeo, beaconGeo, beaconMat, arcRingGeo, beamMat, discGeo, discMat, warnGeo, warnMat
        );
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: arcGroup,
          secondaryMesh: topOrb,
          warningMesh: warnRing,
          plateMat,
          beamMat,
          beaconMat,
          warningMat: warnMat,
          cullRadius: h.radius + 4,
        };
      }

      case HazardKind.OUTER_LAVA_SECTION: {
        const geo = new THREE.RingGeometry(
          h.innerRadius,
          h.outerRadius,
          20,
          1,
          -h.arcSpan * 0.5,
          h.arcSpan
        );
        const lavaMat = new THREE.MeshBasicMaterial({
          map: this.lavaTexture,
          color: new THREE.Color(2.0, 0.85, 0.28),
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(geo, lavaMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = -h.angle;
        mesh.position.y = 0.11;
        group.add(mesh);

        this.disposables.push(geo, lavaMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: mesh,
          lavaMat,
          cullRadius: h.outerRadius + 4,
        };
      }

      case HazardKind.OUTER_ENERGY_BARRIER: {
        const span = h.outerRadius - h.innerRadius;
        const midR = (h.innerRadius + h.outerRadius) * 0.5;

        const gateGroup = new THREE.Group();

        const pylonGeo = new THREE.CylinderGeometry(0.95, 1.25, 3.2, 8);
        const plateMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0xfacc15,
          emissiveIntensity: 0.65,
          roughness: 0.3,
          metalness: 0.85,
        });
        const innerPylon = new THREE.Mesh(pylonGeo, plateMat);
        innerPylon.position.set(h.innerRadius, 1.6, 0);
        gateGroup.add(innerPylon);

        const outerPylon = new THREE.Mesh(pylonGeo, plateMat);
        outerPylon.position.set(h.outerRadius, 1.6, 0);
        gateGroup.add(outerPylon);

        const beamGeo = new THREE.BoxGeometry(span, 1.7, 0.55);
        const beamMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.05, 1.25, 0.15),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(midR, 1.25, 0);
        gateGroup.add(beam);

        const warnGeo = new THREE.PlaneGeometry(span, 1.6);
        const warnMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.1, 0.9, 0.12),
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const warnLine = new THREE.Mesh(warnGeo, warnMat);
        warnLine.rotation.x = -Math.PI / 2;
        warnLine.position.set(midR, 0.12, 0);
        gateGroup.add(warnLine);

        group.add(gateGroup);
        this.disposables.push(pylonGeo, plateMat, beamGeo, beamMat, warnGeo, warnMat);
        return {
          id: h.id,
          kind: h.kind,
          root: group,
          primaryMesh: gateGroup,
          secondaryMesh: beam,
          warningMesh: warnLine,
          plateMat,
          beamMat,
          warningMat: warnMat,
          cullRadius: h.outerRadius + 4,
        };
      }
    }
  }

  sync(
    hazards: SectorHazardEntity[],
    time: number,
    isVisible: (x: number, y: number, z: number, radius: number) => boolean
  ): void {
    this.lavaTexture.offset.x = (time * 0.08) % 1;
    this.lavaTexture.offset.y = (time * 0.05) % 1;

    for (const node of this.nodes.values()) {
      node.root.visible = false;
    }

    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      let node = this.nodes.get(h.id);
      if (!node) {
        node = this.buildNode(h);
        this.nodes.set(h.id, node);
      }

      const cx =
        h.kind === HazardKind.OUTER_LAVA_SECTION || h.kind === HazardKind.OUTER_ENERGY_BARRIER
          ? h.x
          : h.baseX;
      const cz =
        h.kind === HazardKind.OUTER_LAVA_SECTION || h.kind === HazardKind.OUTER_ENERGY_BARRIER
          ? h.z
          : h.baseZ;
      const cullR =
        h.kind === HazardKind.OUTER_LAVA_SECTION || h.kind === HazardKind.OUTER_ENERGY_BARRIER
          ? 44
          : node.cullRadius;

      if (!isVisible(cx, 1.5, cz, cullR)) {
        node.root.visible = false;
        continue;
      }
      node.root.visible = true;

      const blink = 0.55 + Math.sin(time * 18 + h.id) * 0.45;
      const isWarn = h.phase === HazardPhase.WARNING;
      const isAct = h.phase === HazardPhase.ACTIVATION;
      const isActive = h.phase === HazardPhase.ACTIVE;
      const isRec = h.phase === HazardPhase.RECOVERY;

      switch (h.kind) {
        case HazardKind.CORE_SHOCKWAVE: {
          if (node.primaryMesh && node.beamMat) {
            node.primaryMesh.visible = isActive || isAct;
            const r = isActive ? Math.max(2, h.radius) : h.innerRadius;
            node.primaryMesh.scale.set(r, r, 1.2);
            node.beamMat.opacity = isActive ? Math.max(0.15, (1 - h.phaseProgress * 0.72) * 0.95) : 0.65;
          }
          if (node.warningMesh && node.warningMat) {
            node.warningMesh.visible = isWarn || isAct;
            node.warningMat.opacity = isWarn ? 0.14 + blink * 0.24 : 0.35;
          }
          break;
        }

        case HazardKind.NEON_MOVING_BLOCK: {
          if (node.primaryMesh) {
            node.primaryMesh.position.set(h.x, 0, h.z);
            const lift = isActive ? 1 : isAct ? h.phaseProgress : isRec ? 1 - h.phaseProgress : 0.18;
            node.primaryMesh.scale.set(1, Math.max(0.15, lift), 1);
          }
          if (node.warningMat) {
            node.warningMat.opacity = isWarn ? 0.28 + blink * 0.42 : isActive ? 0.35 : 0.14;
          }
          if (node.beamMat) {
            node.beamMat.color.setRGB(
              isWarn ? 2.15 * blink : 1.85,
              isWarn ? 0.45 * blink : 0.25,
              isWarn ? 2.2 : 1.95
            );
          }
          break;
        }

        case HazardKind.NEON_VANISH_TILE: {
          if (node.primaryMesh && node.plateMat) {
            if (isActive) {
              node.primaryMesh.visible = false;
            } else {
              node.primaryMesh.visible = true;
              const glitch = isWarn ? Math.sin(time * 42 + h.id) * 0.09 : 0;
              const dropY = isAct ? -h.phaseProgress * 1.6 : isRec ? -(1 - h.phaseProgress) * 1.2 : 0;
              node.primaryMesh.position.y = 0.16 + dropY + glitch;
              node.plateMat.opacity = isAct
                ? 1 - h.phaseProgress * 0.8
                : isRec
                ? 0.2 + h.phaseProgress * 0.65
                : isWarn
                ? 0.45 + blink * 0.45
                : 0.84;
              node.plateMat.emissive.setHex(isWarn || isAct ? 0xd946ef : 0x9333ea);
              node.plateMat.emissiveIntensity = isWarn ? 1.0 + blink * 0.85 : 0.48;
            }
          }
          if (node.pitMesh && node.beamMat) {
            node.pitMesh.visible = isAct || isActive || isRec;
            node.beamMat.opacity = isActive
              ? 0.72 + Math.sin(time * 14) * 0.15
              : isAct
              ? h.phaseProgress * 0.6
              : 0.25 * (1 - h.phaseProgress);
          }
          if (node.warningMat) {
            node.warningMat.opacity = isWarn ? 0.45 + blink * 0.55 : isActive ? 0.9 : 0.32;
          }
          break;
        }

        case HazardKind.INDUSTRIAL_SPIKES: {
          if (node.primaryMesh) {
            const extend = isActive
              ? 0.05
              : isAct
              ? -2.7 + h.phaseProgress * 2.75
              : isRec
              ? -h.phaseProgress * 2.7
              : -2.7;
            node.primaryMesh.position.y = extend;
            node.primaryMesh.visible = extend > -2.65;
          }
          if (node.warningMat) {
            node.warningMat.opacity = isWarn ? 0.35 + blink * 0.6 : isActive ? 0.85 : 0.2;
          }
          if (node.beaconMat) {
            if (isWarn || isAct) {
              node.beaconMat.color.setRGB(2.2 * blink, 0.35, 0.05);
            } else if (isActive) {
              node.beaconMat.color.setRGB(2.3, 0.15, 0.05);
            } else {
              node.beaconMat.color.setRGB(0.7, 0.4, 0.05);
            }
          }
          break;
        }

        case HazardKind.INDUSTRIAL_SWEEPER: {
          if (node.primaryMesh) {
            node.primaryMesh.rotation.y = -h.angle;
            const armY = isActive
              ? 0
              : isAct
              ? -(1 - h.phaseProgress) * 1.15
              : isRec
              ? -h.phaseProgress * 1.15
              : -1.15;
            node.primaryMesh.position.y = armY;
          }
          if (node.warningMat) {
            node.warningMat.opacity = isWarn ? 0.3 + blink * 0.55 : isActive ? 0.52 : 0.15;
          }
          if (node.beaconMat) {
            node.beaconMat.color.setRGB(
              isWarn ? 2.2 * blink : isActive ? 2.3 : 0.9,
              isActive ? 0.25 : 0.78 * (isWarn ? blink : 0.6),
              0.08
            );
          }
          break;
        }

        case HazardKind.CRYSTAL_CRACK_TILE: {
          if (node.primaryMesh && node.plateMat) {
            if (isActive) {
              node.primaryMesh.visible = false;
            } else {
              node.primaryMesh.visible = true;
              const shake = isWarn ? Math.sin(time * 42 + h.id) * 0.1 : 0;
              const fallY = isAct ? -h.phaseProgress * 2.0 : isRec ? -(1 - h.phaseProgress) * 1.4 : 0;
              node.primaryMesh.position.set(shake, 0.18 + fallY, -shake * 0.5);
              node.plateMat.opacity = isAct
                ? 1 - h.phaseProgress * 0.85
                : isRec
                ? 0.25 + h.phaseProgress * 0.7
                : 0.96;
              node.plateMat.emissive.setHex(isWarn ? 0xff4500 : 0x9a3412);
              node.plateMat.emissiveIntensity = isWarn ? 0.95 + blink * 0.95 : 0.42;
            }
          }
          if (node.warningMesh && node.warningMat) {
            node.warningMesh.visible = !isActive;
            node.warningMat.opacity = isWarn ? 0.58 + blink * 0.42 : isAct ? 1 - h.phaseProgress : 0.24;
          }
          if (node.pitMesh && node.beamMat) {
            node.pitMesh.visible = isAct || isActive || isRec;
            node.beamMat.opacity = isActive
              ? 0.92
              : isAct
              ? h.phaseProgress * 0.78
              : 0.35 * (1 - h.phaseProgress);
          }
          break;
        }

        case HazardKind.LASER_SCAN_BEAM: {
          if (node.primaryMesh) {
            node.primaryMesh.rotation.y = -h.angle;
          }
          if (node.secondaryMesh && node.beamMat) {
            node.secondaryMesh.visible = isAct || isActive || isRec;
            const thick = isActive ? 1.0 + Math.sin(time * 24) * 0.14 : isAct ? h.phaseProgress : 1 - h.phaseProgress;
            node.secondaryMesh.scale.set(1, Math.max(0.1, thick), Math.max(0.1, thick));
            node.beamMat.opacity = isActive ? 0.88 : 0.5;
          }
          if (node.warningMesh && node.warningMat) {
            node.warningMesh.visible = isWarn || isAct || isActive;
            node.warningMat.opacity = isWarn ? 0.25 + blink * 0.58 : isActive ? 0.42 : 0.16;
          }
          if (node.beaconMat) {
            node.beaconMat.color.setRGB(
              isActive ? 0.35 : 0.2,
              isWarn ? 1.8 * blink : isActive ? 1.85 : 0.9,
              isWarn ? 2.4 * blink : isActive ? 2.5 : 1.4
            );
          }
          break;
        }

        case HazardKind.VOLT_ARC_COIL: {
          if (node.primaryMesh && node.beamMat) {
            node.primaryMesh.visible = isAct || isActive || isRec;
            const pulseS = isActive
              ? 0.96 + Math.sin(time * 28 + h.id) * 0.06
              : isAct
              ? 0.4 + h.phaseProgress * 0.6
              : 1 - h.phaseProgress * 0.5;
            node.primaryMesh.scale.set(pulseS, 1, pulseS);
            node.primaryMesh.rotation.y = time * 4.2 * (h.id % 2 === 0 ? 1 : -1);
            node.beamMat.opacity = isActive ? 0.85 : isAct ? 0.65 : 0.35 * (1 - h.phaseProgress);
          }
          if (node.secondaryMesh) {
            const orbScale = isActive ? 1.25 + Math.sin(time * 32) * 0.18 : isWarn ? 1.05 + blink * 0.2 : 0.9;
            node.secondaryMesh.scale.setScalar(orbScale);
            node.secondaryMesh.rotation.y = time * 2.5;
          }
          if (node.warningMat) {
            node.warningMat.opacity = isWarn ? 0.32 + blink * 0.62 : isActive ? 0.82 : 0.18;
          }
          if (node.beaconMat) {
            node.beaconMat.color.setRGB(
              isActive ? 0.4 : 0.18,
              isWarn ? 1.9 * blink : isActive ? 2.1 : 1.0,
              isWarn ? 2.3 * blink : isActive ? 2.4 : 1.35
            );
          }
          break;
        }

        case HazardKind.OUTER_LAVA_SECTION: {
          if (node.lavaMat) {
            if (isActive) {
              node.lavaMat.opacity = 0.84 + Math.sin(time * 9 + h.id) * 0.1;
              node.lavaMat.color.setRGB(2.2, 0.72, 0.15);
            } else if (isAct) {
              node.lavaMat.opacity = 0.35 + h.phaseProgress * 0.5;
              node.lavaMat.color.setRGB(2.1, 0.85, 0.2);
            } else if (isWarn) {
              node.lavaMat.opacity = 0.22 + blink * 0.35;
              node.lavaMat.color.setRGB(2.0, 1.15, 0.22);
            } else if (isRec) {
              node.lavaMat.opacity = 0.55 * (1 - h.phaseProgress) + 0.08;
              node.lavaMat.color.setRGB(1.2, 0.32, 0.08);
            } else {
              node.lavaMat.opacity = 0.07;
              node.lavaMat.color.setRGB(0.8, 0.45, 0.15);
            }
          }
          break;
        }

        case HazardKind.OUTER_ENERGY_BARRIER: {
          if (node.primaryMesh) {
            node.primaryMesh.rotation.y = -h.angle;
          }
          if (node.secondaryMesh && node.beamMat) {
            node.secondaryMesh.visible = isAct || isActive || isRec;
            const scaleY = isActive ? 1 : isAct ? h.phaseProgress : 1 - h.phaseProgress;
            node.secondaryMesh.scale.set(1, Math.max(0.08, scaleY), 1);
            node.beamMat.opacity = isActive ? 0.78 + Math.sin(time * 16) * 0.14 : 0.45;
          }
          if (node.warningMesh && node.warningMat) {
            node.warningMesh.visible = isWarn || isAct || isActive;
            node.warningMat.opacity = isWarn ? 0.28 + blink * 0.55 : isActive ? 0.42 : 0.15;
          }
          break;
        }
      }
    }
  }

  dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    for (const d of this.disposables) {
      d.dispose();
    }
    this.nodes.clear();
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }
}
