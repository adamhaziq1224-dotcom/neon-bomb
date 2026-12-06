export interface Particle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  age: number;
  duration: number;
  drag: number;
  gravity: number;
}

export const MAX_PARTICLES_3D = 260;

export class ParticlePool {
  readonly particles: Particle3D[];
  private cursor = 0;
  maxActive = MAX_PARTICLES_3D;
  emitScale = 1.0;
  private cullCenterX = 0;
  private cullCenterZ = 0;
  private maxCullDistSq = 180 * 180;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES_3D }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.35,
      color: '#ffffff',
      age: 0,
      duration: 0.45,
      drag: 0.94,
      gravity: 16,
    }));
  }

  setBudget(maxActive: number, emitScale = 1.0, cullDistance = 175): void {
    this.maxActive = Math.max(16, Math.min(MAX_PARTICLES_3D, Math.floor(maxActive)));
    this.emitScale = Math.max(0.2, Math.min(1.0, emitScale));
    const safeDist = Math.max(40, cullDistance);
    this.maxCullDistSq = safeDist * safeDist;
    if (this.cursor >= this.maxActive) {
      this.cursor = 0;
    }
    for (let i = this.maxActive; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
  }

  setCullOrigin(x: number, z: number): void {
    this.cullCenterX = x;
    this.cullCenterZ = z;
  }

  clear(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    this.cursor = 0;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    color: string,
    duration: number,
    drag = 0.94,
    gravity = 16
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxActive;

    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.color = color;
    p.age = 0;
    p.duration = duration;
    p.drag = drag;
    p.gravity = gravity;
  }

  emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colors: string[],
    minSpeed: number,
    maxSpeed: number,
    minSize: number,
    maxSize: number,
    duration = 0.52,
    gravity = 18
  ): void {
    const dx = x - this.cullCenterX;
    const dz = z - this.cullCenterZ;
    if (dx * dx + dz * dz > this.maxCullDistSq) {
      return;
    }
    const scaledCount = Math.max(2, Math.round(count * this.emitScale));
    for (let i = 0; i < scaledCount; i++) {
      const azimuth = (Math.PI * 2 * i) / scaledCount + (Math.random() - 0.5) * 0.5;
      const elev = 0.25 + Math.random() * 0.95;
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const horiz = Math.cos(elev) * speed;
      const size = minSize + Math.random() * (maxSize - minSize);
      const color = colors[i % colors.length];
      this.emit(
        x,
        y,
        z,
        Math.cos(azimuth) * horiz,
        Math.sin(elev) * speed * 1.1,
        Math.sin(azimuth) * horiz,
        size,
        color,
        duration * (0.75 + Math.random() * 0.45),
        0.93,
        gravity
      );
    }
  }

  update(dt: number): void {
    const frameFactor = dt * 60;
    const limit = this.maxActive;
    let lastDrag = -1;
    let lastDamp = 1;
    for (let i = 0; i < limit; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.duration) {
        p.active = false;
        continue;
      }
      if (p.drag !== lastDrag) {
        lastDrag = p.drag;
        lastDamp = Math.pow(p.drag, frameFactor);
      }
      p.vx *= lastDamp;
      p.vy = p.vy * lastDamp - p.gravity * dt;
      p.vz *= lastDamp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.15) {
        p.y = 0.15;
        p.vy = Math.abs(p.vy) * 0.35;
      }
    }
  }
}
