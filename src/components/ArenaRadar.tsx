import React, { memo, useEffect, useRef } from 'react';
import { SIX_CYBERPUNK_SECTORS } from '../game/config';
import { GameMode, PersonalSectorId, RadarSnapshot } from '../game/types';

interface ArenaRadarProps {
  radar: RadarSnapshot;
}

const LOGICAL_SIZE = 96;
const CX = LOGICAL_SIZE / 2;
const CY = LOGICAL_SIZE / 2;
const RADIUS = 41;

// Pre-render the static circular arena or Personal Sector radar backdrop ONCE per theme & DPR
const cachedBackdropMap = new Map<string, HTMLCanvasElement>();

function getStaticRadarBackdrop(
  dpr: number,
  gameMode: GameMode,
  personalSectorId: PersonalSectorId | null
): HTMLCanvasElement {
  const key = `${dpr}:${gameMode}:${personalSectorId ?? 'ALL'}`;
  const existing = cachedBackdropMap.get(key);
  if (existing) return existing;

  const off = document.createElement('canvas');
  off.width = Math.round(LOGICAL_SIZE * dpr);
  off.height = Math.round(LOGICAL_SIZE * dpr);
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.scale(dpr, dpr);

  // Arena floor backdrop
  ctx.beginPath();
  ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
  ctx.fillStyle =
    personalSectorId === PersonalSectorId.LAVA_RISE
      ? 'rgba(26, 11, 8, 0.95)'
      : personalSectorId === PersonalSectorId.INDUSTRIAL_ZONE
      ? 'rgba(18, 12, 10, 0.94)'
      : personalSectorId === PersonalSectorId.NEON_CITY
      ? 'rgba(11, 7, 28, 0.94)'
      : 'rgba(6, 11, 30, 0.94)';
  ctx.fill();

  const inner = RADIUS * 0.22;
  const outer = RADIUS * 0.76;

  if (gameMode === GameMode.PERSONAL_SECTOR && personalSectorId) {
    // Dedicated Single-Sector Radar Visual Theme (Strict Sector Isolation)
    if (personalSectorId === PersonalSectorId.ENERGY_CORE) {
      // Dedicated Energy Core Containment Platform Radar:
      // Outer Ring (r = 110 -> RADIUS), Middle Ring (r = 70 -> 0.64), Crimson Inner Danger Ring (r = 37 -> 0.34), Central Core (r = 14 -> 0.13)
      const rMiddle = RADIUS * 0.64;
      const rInnerCrimson = RADIUS * 0.34;
      const rCore = RADIUS * 0.13;

      // Subtle warm crimson inner danger tint
      ctx.beginPath();
      ctx.arc(CX, CY, rMiddle, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
      ctx.fill();

      // Middle ring cyan trench divider
      ctx.beginPath();
      ctx.arc(CX, CY, rMiddle, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Inner Ring glowing crimson danger border (matches reference image)
      ctx.beginPath();
      ctx.arc(CX, CY, rInnerCrimson, 0, Math.PI * 2);
      ctx.strokeStyle = '#FF2E63';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 8 Perimeter Laser Emitter Turret nodes around rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const tx = CX + Math.cos(a) * (RADIUS - 2.2);
        const ty = CY + Math.sin(a) * (RADIUS - 2.2);
        ctx.beginPath();
        ctx.arc(tx, ty, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#00F5D4';
        ctx.fill();
      }

      // Outer Octagonal/Circular containment rim
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Central Energy Core Reactor glow
      ctx.beginPath();
      ctx.arc(CX, CY, rCore, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 245, 212, 0.45)';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    } else if (personalSectorId === PersonalSectorId.NEON_CITY) {
      // Orthogonal magenta/cyan rooftop circuit grid inside circular clip
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
      ctx.lineWidth = 0.8;
      for (let g = -32; g <= 32; g += 11) {
        ctx.beginPath();
        ctx.moveTo(CX + g, CY - RADIUS);
        ctx.lineTo(CX + g, CY + RADIUS);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(CX - RADIUS, CY + g);
        ctx.lineTo(CX + RADIUS, CY + g);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(CX, CY, outer, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(217, 70, 239, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = '#D946EF';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    } else if (personalSectorId === PersonalSectorId.INDUSTRIAL_ZONE) {
      // Industrial conveyor tracks & amber smelter core
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.fillRect(CX - 5, CY - RADIUS, 10, RADIUS * 2);
      ctx.fillRect(CX - RADIUS, CY - 5, RADIUS * 2, 10);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS * 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 145, 0, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = '#FF9100';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    } else if (personalSectorId === PersonalSectorId.LAVA_RISE) {
      // Volcanic vertical tower shaft concentric climb rings + summit crown beacon
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS * 0.62, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 145, 0, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = '#FF5722';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  } else {
    // Classic Multi-Sector Coliseum Radar (6 Cyberpunk Sector pie slices)
    for (let i = 0; i < SIX_CYBERPUNK_SECTORS.length; i++) {
      const sec = SIX_CYBERPUNK_SECTORS[i];
      const startRad = (sec.startDeg * Math.PI) / 180;
      const endRad = (sec.endDeg * Math.PI) / 180;

      ctx.beginPath();
      ctx.arc(CX, CY, outer, startRad, endRad);
      ctx.arc(CX, CY, inner, endRad, startRad, true);
      ctx.closePath();
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = sec.color;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(CX, CY, outer, startRad + 0.03, endRad - 0.03);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = sec.color;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < SIX_CYBERPUNK_SECTORS.length; i++) {
      const rad = (SIX_CYBERPUNK_SECTORS[i].startDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      ctx.beginPath();
      ctx.moveTo(CX + cos * inner, CY + sin * inner);
      ctx.lineTo(CX + cos * outer, CY + sin * outer);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(CX, CY, inner, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.82)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.arc(CX, CY, outer, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(CX, CY, RADIUS, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  cachedBackdropMap.set(key, off);
  return off;
}

/**
 * Compact circular corner radar rendered on a pre-baked Canvas 2D layer
 * (zero per-frame SVG DOM reconciliation or sector trigonometry recalculation).
 */
export const ArenaRadar = memo(function ArenaRadar({ radar }: ArenaRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const pixelSize = Math.round(LOGICAL_SIZE * dpr);
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const backdrop = getStaticRadarBackdrop(
      dpr,
      radar.gameMode ?? GameMode.ARENA_SURVIVAL,
      radar.personalSectorId ?? null
    );
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelSize, pixelSize);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = RADIUS / Math.max(1, radar.arenaRadius);
    const px = CX + radar.playerX * scale;
    const py = CY + radar.playerZ * scale;

    // Camera forward view cone
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-radar.cameraYaw);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-8, -16);
    ctx.arc(0, 0, 18, -Math.PI / 2 - 0.46, -Math.PI / 2 + 0.46);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 229, 255, 0.2)';
    ctx.fill();
    ctx.restore();

    // Live Laser Beams (Energy Core — Laser Survival mode)
    if (radar.laserBeams && radar.laserBeams.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, RADIUS - 1, 0, Math.PI * 2);
      ctx.clip();

      for (let i = 0; i < radar.laserBeams.length; i++) {
        const lb = radar.laserBeams[i];
        const x1 = CX + lb.x1 * scale;
        const y1 = CY + lb.z1 * scale;
        const x2 = CX + lb.x2 * scale;
        const y2 = CY + lb.z2 * scale;

        if (lb.phase === 'WARNING') {
          ctx.save();
          ctx.setLineDash([2.5, 2.5]);
          ctx.globalAlpha = 0.72;
          ctx.strokeStyle = lb.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.restore();
        } else {
          // Outer neon laser glow
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = lb.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // White hot laser core
          ctx.globalAlpha = 0.98;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Live entity blips across the circular arena
    const blips = radar.blips;
    for (let i = 0; i < blips.length; i++) {
      const b = blips[i];
      const bx = CX + b.x * scale;
      const by = CY + b.z * scale;

      if (b.kind === 'hazard') {
        const hr = Math.max(2.6, Math.min(7.5, (b.size ?? 6) * scale));
        ctx.globalAlpha = 0.78;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(bx, by, hr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = b.color;
        ctx.fill();
      } else if (b.kind === 'toxic') {
        const tr = Math.max(2.6, (b.size ?? 7.5) * scale);
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(bx, by, tr, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'explosion') {
        const er = Math.max(2.8, (b.size ?? 8) * scale);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, er, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.kind === 'bomb') {
        const br = b.size && b.size >= 2.2 ? 3.1 : b.size && b.size >= 1.8 ? 2.6 : 2.1;
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        if (br >= 2.6) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      } else if (b.kind === 'powerup') {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.translate(bx, by);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = b.color;
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      } else if (b.kind === 'platform') {
        const pr = Math.max(2.6, Math.min(8.5, (b.size ?? 4) * scale));
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(bx, by, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      } else if (b.kind === 'ladder') {
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.color;
        ctx.fillRect(bx - 2.3, by - 2.3, 4.6, 4.6);
        ctx.strokeStyle = '#7C2D12';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(bx - 2.3, by - 2.3, 4.6, 4.6);
      } else {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(bx, by, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Player robot heading arrow
    const headingRad = Math.PI - Math.atan2(Math.sin(radar.playerYaw), Math.cos(radar.playerYaw));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(headingRad);
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.lineTo(3.4, 3.8);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-3.4, 3.8);
    ctx.closePath();
    ctx.fillStyle = '#00F5D4';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }, [radar]);

  return (
    <div
      className="flex flex-col items-start gap-1 select-none pointer-events-none hud-contain"
      data-testid="arena-radar"
      aria-label={`Arena Radar — ${radar.zoneName}`}
    >
      <div
        className="rounded-full p-1"
        style={{
          background: 'rgba(6, 10, 28, 0.88)',
          border: '1.5px solid rgba(0, 229, 255, 0.55)',
        }}
      >
        <canvas
          ref={canvasRef}
          width={LOGICAL_SIZE}
          height={LOGICAL_SIZE}
          className="w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] md:w-[94px] md:h-[94px] block"
        />
      </div>

      {/* Active Environmental Zone Name */}
      <div
        className="px-2 py-0.5 rounded-sm font-arcade text-[9px] sm:text-[10px] font-bold tracking-wider leading-tight"
        style={{
          background: 'rgba(6, 10, 28, 0.85)',
          borderLeft: `2px solid ${radar.zoneColor}`,
          color: radar.zoneColor,
        }}
        data-testid="hud-zone"
      >
        {radar.zoneName}
      </div>
    </div>
  );
});
