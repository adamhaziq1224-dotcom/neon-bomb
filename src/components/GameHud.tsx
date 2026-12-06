import React, { memo, useEffect, useState } from 'react';
import { BGM_TRACK_LIST, getMusicTrackConfig } from '../game/audio';
import {
  CAMERA_DEFAULT_MOUSE_SENSITIVITY,
  CAMERA_DEFAULT_TOUCH_SENSITIVITY,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_MAX_MOUSE_SENSITIVITY,
  CAMERA_MAX_TOUCH_SENSITIVITY,
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_MOUSE_SENSITIVITY,
  CAMERA_MIN_TOUCH_SENSITIVITY,
  CAMERA_MIN_ZOOM,
} from '../game/camera3d';
import { DASH_STAMINA_COST, POWERUP_ORDER, POWERUP_SPECS } from '../game/config';
import { GraphicsUserSettings, PerformanceMode } from '../game/performanceManager';
import {
  GameMode,
  GameState,
  HudSnapshot,
  MusicTrack,
  PersonalSectorId,
  PowerUpType,
  QualityPreset,
} from '../game/types';
import { ArenaRadar } from './ArenaRadar';
import { CoinIcon, HeartIcon, PauseIcon, PowerUpIcon, VolumeIcon } from './Icons';
import { PerformanceMonitorPanel } from './PerformanceMonitorPanel';
import { PointerLockOverlay } from './PointerLockOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onRequestPointerLock: () => void;
  onToggleMute: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onMusicVolumeChange: (vol: number) => void;
  onSfxVolumeChange: (vol: number) => void;
  onMusicTrackChange: (track: MusicTrack) => void;
  onZoomChange: (zoom: number) => void;
  onMouseSensitivityChange: (sensitivity: number) => void;
  onTouchSensitivityChange: (sensitivity: number) => void;
  onQualityChange: (preset: QualityPreset) => void;
  onUpdateGraphicsSettings: (patch: Partial<GraphicsUserSettings>) => void;
  onTogglePerformanceMonitor: () => void;
  onRainChange: (intensity: number) => void;
  onDash: () => void;
  onJump: () => void;
}

function formatTimer(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const GameHud = memo(function GameHud({
  hud,
  onPause,
  onRequestPointerLock,
  onToggleMute,
  onVolumeChange,
  onToggleMusic,
  onToggleSfx,
  onMusicVolumeChange,
  onSfxVolumeChange,
  onMusicTrackChange,
  onZoomChange,
  onMouseSensitivityChange,
  onTouchSensitivityChange,
  onQualityChange: _onQualityChange,
  onUpdateGraphicsSettings,
  onTogglePerformanceMonitor,
  onRainChange,
  onDash,
  onJump,
}: GameHudProps) {
  const [showVolumePopover, setShowVolumePopover] = useState(false);
  const [trailHp, setTrailHp] = useState(hud.hp);

  // Delayed trailing damage ghost bar for tactile arcade health feedback (snappier 180ms settle)
  useEffect(() => {
    if (hud.hp >= trailHp) {
      setTrailHp(hud.hp);
      return;
    }
    const timer = window.setTimeout(() => {
      setTrailHp(hud.hp);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [hud.hp, trailHp]);

  // Close volume popover when not playing
  useEffect(() => {
    if (hud.state !== GameState.PLAYING) {
      setShowVolumePopover(false);
    }
  }, [hud.state]);

  const isPlayingOrPaused =
    hud.state === GameState.PLAYING || hud.state === GameState.PAUSED;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const trailPct = Math.max(hpPct, Math.min(100, (trailHp / Math.max(1, hud.maxHp)) * 100));
  const staminaPct = Math.max(
    0,
    Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100)
  );
  const canDash = hud.stamina >= DASH_STAMINA_COST && hud.dashCooldown <= 0.01 && !hud.isDashing;
  const dashCooldownPct =
    hud.dashMaxCooldown > 0
      ? Math.max(0, Math.min(100, (hud.dashCooldown / hud.dashMaxCooldown) * 100))
      : 0;
  const comboTimerPct =
    hud.comboMaxTimer > 0
      ? Math.max(0, Math.min(100, (hud.comboTimer / hud.comboMaxTimer) * 100))
      : 0;

  const activeMap = new Map(hud.activePowerUps.map((item) => [item.type, item]));
  const isLavaRise = hud.personalSectorId === PersonalSectorId.LAVA_RISE;
  const lavaTel = hud.lavaTelemetry;
  const showDoubleScoreBadge = hud.doubleScoreActive && !isLavaRise;
  const visiblePowerUps = isLavaRise
    ? POWERUP_ORDER.filter((type) => type !== PowerUpType.SPEED)
    : POWERUP_ORDER;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none hud-contain">
      {/* Low-health pulsing peripheral warning vignette (GPU radial-gradient, zero blur box-shadow cost!) */}
      {hud.state === GameState.PLAYING && hud.lowHealth && (
        <div
          className="fixed inset-0 pointer-events-none animate-low-hp will-change-[opacity]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(255, 30, 86, 0) 56%, rgba(255, 30, 86, 0.56) 100%)',
          }}
          aria-hidden="true"
        />
      )}

      {/* TOP HUD BAR: 3 compact world-matched perimeter clusters */}
      {isPlayingOrPaused && (
        <div className="w-full px-1.5 sm:px-3 lg:px-5 pt-2 sm:pt-3 flex items-start justify-between gap-1 sm:gap-2">
          {/* TOP LEFT: HP Bar + Numerical HP + Compact Circular Arena Radar */}
          <div className="flex flex-col gap-1.5 min-w-[84px] sm:min-w-[146px] lg:min-w-[204px]">
            <div
              className="chamfer-panel px-1.5 sm:px-3.5 py-1 sm:py-2 flex items-center gap-1 sm:gap-2.5"
              style={{
                background: 'rgba(8, 13, 36, 0.9)',
                border: hud.lowHealth
                  ? '1.5px solid rgba(255, 46, 99, 0.92)'
                  : '1.5px solid rgba(0, 229, 255, 0.65)',
                boxShadow: hud.lowHealth
                  ? '0 0 16px rgba(255, 46, 99, 0.4)'
                  : '0 0 14px rgba(0, 229, 255, 0.2)',
              }}
            >
              <HeartIcon
                className={`w-4 h-4 sm:w-6 sm:h-6 shrink-0 ${
                  hud.lowHealth ? 'animate-pulse' : ''
                }`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-1 leading-none mb-1">
                  <span className="font-arcade text-[9px] sm:text-xs font-bold tracking-wider text-rose-400">
                    HP
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className={`font-mono-num text-xs sm:text-lg font-extrabold leading-none ${
                        hud.lowHealth ? 'text-rose-400' : 'text-white'
                      }`}
                      data-testid="hud-hp"
                    >
                      {hud.hp}
                    </span>
                  </div>
                </div>
                {/* Health Bar with trailing ghost damage fill */}
                <div className="relative h-1.5 sm:h-2.5 w-full rounded-sm overflow-hidden bg-slate-900/95 border border-cyan-500/30">
                  <div
                    className="absolute inset-y-0 left-0 bg-rose-300/75 transition-[width] duration-200"
                    style={{ width: `${trailPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 transition-[width] duration-75"
                    style={{
                      width: `${hpPct}%`,
                      background: hud.lowHealth
                        ? 'linear-gradient(90deg, #E11D48 0%, #FB7185 100%)'
                        : hud.shieldActive
                        ? 'linear-gradient(90deg, #00F5D4 0%, #38BDF8 100%)'
                        : 'linear-gradient(90deg, #FF2E63 0%, #FF6B6B 55%, #00E5FF 100%)',
                    }}
                  />
                </div>
              </div>
            </div>
            {/* Stamina Bar (Powers Dash) */}
            <div
              className="chamfer-panel px-1.5 sm:px-3 py-1 sm:py-1.5"
              style={{
                background: 'rgba(8, 13, 36, 0.88)',
                border: hud.isDashing
                  ? '1.5px solid rgba(0, 245, 212, 0.95)'
                  : hud.stamina >= DASH_STAMINA_COST
                  ? '1.2px solid rgba(56, 189, 248, 0.55)'
                  : '1.2px solid rgba(251, 191, 36, 0.55)',
              }}
              data-testid="hud-stamina"
            >
              <div className="flex items-baseline justify-between gap-1 leading-none mb-1">
                <span className="font-arcade text-[8px] sm:text-[10px] font-bold tracking-wider text-cyan-300">
                  STAMINA
                </span>
                <span
                  className={`font-mono-num text-[10px] sm:text-xs font-extrabold leading-none ${
                    hud.stamina >= DASH_STAMINA_COST ? 'text-cyan-200' : 'text-amber-300'
                  }`}
                  data-testid="hud-stamina-value"
                >
                  {hud.stamina}
                </span>
              </div>
              <div className="relative h-1.5 sm:h-2 w-full rounded-sm overflow-hidden bg-slate-900/95 border border-cyan-500/25">
                <div
                  className="absolute inset-y-0 left-0 transition-[width] duration-75"
                  style={{
                    width: `${staminaPct}%`,
                    background:
                      hud.stamina >= DASH_STAMINA_COST
                        ? 'linear-gradient(90deg, #00F5D4 0%, #38BDF8 55%, #A855F7 100%)'
                        : 'linear-gradient(90deg, #F59E0B 0%, #FACC15 100%)',
                  }}
                />
                {/* Dash cost threshold marker (35%) */}
                <div
                  className="absolute inset-y-0 w-[1.5px] bg-white/55 pointer-events-none"
                  style={{ left: `${(DASH_STAMINA_COST / Math.max(1, hud.maxStamina)) * 100}%` }}
                  aria-hidden="true"
                />
              </div>
            </div>

            {hud.lowHealth && (
              <div className="px-2 text-[10px] sm:text-xs font-arcade font-bold tracking-widest text-rose-400">
                LOW HEALTH WARNING
              </div>
            )}
            <ArenaRadar radar={hud.radar} />

            {/* Compact Vertical Tower & Rising Lava Elevation Gauge (Lava Rise exclusive) */}
            {lavaTel?.active && (
              <div
                className="chamfer-panel px-2 py-2 w-[108px] sm:w-[122px] flex items-stretch gap-2"
                data-testid="hud-lava-gauge"
                style={{
                  background: 'rgba(14, 9, 20, 0.92)',
                  border: `1.5px solid ${lavaTel.dangerColor}`,
                  boxShadow: `0 0 14px ${lavaTel.dangerColor}33`,
                }}
              >
                {/* Vertical Tower Shaft Thermometer Bar */}
                <div className="relative w-4 h-24 sm:h-28 shrink-0 rounded-sm overflow-hidden bg-slate-950 border border-orange-500/45">
                  {/* 4 Horizontal Zone Tick Dividers */}
                  {[20, 40, 60, 80].map((pct) => (
                    <div
                      key={pct}
                      className="absolute inset-x-0 h-px bg-slate-700/50 pointer-events-none"
                      style={{ bottom: `${pct}%` }}
                    />
                  ))}
                  {/* Rising Molten Lava Fill (min 6% glow so magma floor is always visible) */}
                  <div
                    className="absolute inset-x-0 bottom-0 transition-[height] duration-150"
                    style={{
                      height: `${Math.max(
                        6,
                        Math.min(
                          100,
                          ((lavaTel.lavaHeight - lavaTel.startHeight) /
                            Math.max(1, lavaTel.finalTowerHeight - lavaTel.startHeight)) *
                            100
                        )
                      )}%`,
                      background:
                        'linear-gradient(180deg, #FACC15 0%, #FF5722 34%, #B91C1C 100%)',
                    }}
                  />
                  {/* Peak Height Gold Marker */}
                  <div
                    className="absolute inset-x-0 h-[1.5px] bg-amber-300/90 pointer-events-none"
                    style={{
                      bottom: `${Math.max(
                        4,
                        Math.min(
                          97,
                          ((lavaTel.highestHeightReached - lavaTel.startHeight) /
                            Math.max(1, lavaTel.finalTowerHeight - lavaTel.startHeight)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                  {/* Live Player Elevation Marker */}
                  <div
                    className="absolute inset-x-0 h-[5px] rounded-sm bg-cyan-300 transition-[bottom] duration-100"
                    style={{
                      bottom: `${Math.max(4, Math.min(94, lavaTel.heightProgressPct))}%`,
                      boxShadow: '0 0 8px #00F5D4',
                    }}
                  />
                </div>

                {/* Live Vertical Telemetry Readout */}
                <div className="flex-1 flex flex-col justify-between min-w-0 font-mono-num">
                  <div className="flex items-center justify-between border-b border-orange-500/25 pb-0.5">
                    <span className="font-arcade text-[8px] font-bold text-orange-300">TOWER</span>
                    <span className="text-[9px] font-bold text-amber-300">
                      {Math.round(lavaTel.finalTowerHeight)}m
                    </span>
                  </div>
                  <div>
                    <div className="font-arcade text-[7px] text-slate-400 tracking-wider">ALTITUDE</div>
                    <div
                      className="text-xs font-extrabold text-cyan-300 leading-tight"
                      data-testid="hud-lava-height"
                    >
                      {Math.round(lavaTel.currentHeight)}m
                    </div>
                  </div>
                  <div>
                    <div className="font-arcade text-[7px] text-slate-400 tracking-wider">LAVA GAP</div>
                    <div
                      className="text-xs font-extrabold leading-tight"
                      style={{ color: lavaTel.dangerColor }}
                      data-testid="hud-lava-gap"
                    >
                      +{Math.round(lavaTel.distanceToLava)}m
                    </div>
                  </div>
                  <div className="pt-0.5 border-t border-amber-400/25">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="font-arcade text-[7px] font-bold text-amber-300"
                        data-testid="hud-double-jump-level"
                      >
                        2X LV.{lavaTel.doubleJumpLevel}
                      </span>
                      <span
                        className="text-[7.5px] font-bold text-cyan-200"
                        data-testid="hud-lava-xp"
                      >
                        {lavaTel.xp}XP
                      </span>
                    </div>
                    <div className="mt-0.5 h-1 w-full rounded-sm overflow-hidden bg-slate-950 border border-amber-400/35">
                      <div
                        className="h-full transition-[width] duration-150"
                        style={{
                          width: `${lavaTel.doubleJumpXpProgressPct}%`,
                          background: 'linear-gradient(90deg, #FF9100 0%, #FACC15 100%)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* TOP CENTER: Level + Countdown Plaque (+ Personal Sector Stage / Energy Core Laser Survival Telemetry) */}
          <div
            className="chamfer-plaque px-2.5 sm:px-4 lg:px-7 pt-1 pb-1.5 sm:pt-2 sm:pb-2.5 flex flex-col items-center shrink-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(16, 20, 56, 0.96) 0%, rgba(9, 13, 38, 0.92) 100%)',
              borderBottom:
                hud.gameMode === GameMode.PERSONAL_SECTOR
                  ? `2px solid ${hud.radar.zoneColor}`
                  : '2px solid rgba(168, 85, 247, 0.85)',
              boxShadow: '0 6px 24px rgba(124, 58, 237, 0.34)',
            }}
          >
            <div className="flex items-center gap-1 text-[9px] sm:text-xs font-arcade font-bold tracking-[0.14em] sm:tracking-[0.18em] text-cyan-300 leading-none">
              <span aria-hidden="true">▸</span>
              <span data-testid="hud-level">
                {lavaTel?.active
                  ? `LAVA LVL 0${lavaTel.lavaLevelId} · ${lavaTel.lavaLevelName}`
                  : hud.gameMode === GameMode.PERSONAL_SECTOR && hud.personalSectorTitle
                  ? `LVL 0${hud.level} · ${hud.personalSectorTitle}`
                  : `LEVEL ${hud.level}`}
              </span>
              <span aria-hidden="true">◂</span>
            </div>
            <div
              className={`font-mono-num text-lg sm:text-3xl font-extrabold tracking-wider leading-tight mt-0.5 ${
                hud.timeRemaining <= 10 ? 'text-amber-300' : 'text-white'
              }`}
              data-testid="hud-timer"
            >
              {formatTimer(hud.timeRemaining)}
            </div>

            {/* Lava Rise Vertical Survival Progress Bar + Height, Lava Gap & Danger Telemetry */}
            {lavaTel?.active ? (
              <div className="mt-1 w-full min-w-[172px] sm:min-w-[216px] lg:min-w-[268px] flex flex-col items-center gap-1">
                {/* Survival Progress Bar (0% - 100% over 120s) */}
                <div
                  className="relative h-1.5 w-full rounded-sm overflow-hidden bg-slate-950/95 border border-orange-400/45"
                  data-testid="hud-lava-progress"
                >
                  <div
                    className="absolute inset-y-0 left-0 transition-[width] duration-150"
                    style={{
                      width: `${lavaTel.survivalProgressPct}%`,
                      background:
                        'linear-gradient(90deg, #FF5722 0%, #FACC15 58%, #00F5D4 100%)',
                    }}
                  />
                </div>

                {/* Zone + Altitude + Lava Danger Badge */}
                <div className="w-full flex items-center justify-between gap-2 font-arcade text-[8px] sm:text-[10px] font-bold tracking-wider">
                  <span
                    className="text-orange-200 truncate"
                    data-testid="hud-sector-stage"
                  >
                    {lavaTel.currentZoneName}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      data-testid="hud-lava-danger"
                      className={`px-1 py-0.2 rounded-sm border text-[8px] sm:text-[9px] ${
                        lavaTel.dangerLevel === 'CRITICAL'
                          ? 'bg-rose-500/30 border-rose-400/90 text-rose-200 animate-pulse'
                          : lavaTel.dangerLevel === 'HOT'
                          ? 'bg-orange-500/25 border-orange-400/85 text-orange-200'
                          : lavaTel.dangerLevel === 'WARM'
                          ? 'bg-amber-500/25 border-amber-400/80 text-amber-200'
                          : 'bg-emerald-500/20 border-emerald-400/75 text-emerald-200'
                      }`}
                    >
                      LAVA: {lavaTel.dangerLevel}
                    </span>
                    <span
                      data-testid="hud-lava-peak"
                      className="px-1 py-0.2 rounded-sm bg-slate-900/90 border border-amber-400/45 text-amber-300 font-mono-num text-[8px] sm:text-[9px]"
                    >
                      PEAK {Math.round(lavaTel.highestHeightReached)}M
                    </span>
                    {hud.personalSectorCheckpointReached && (
                      <span className="px-1 py-0.2 rounded-sm bg-emerald-500/25 border border-emerald-400/70 text-[8px] text-emerald-300">
                        ✓ CP
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : hud.laserTelemetry?.active ? (
              <div className="mt-1 w-full min-w-[164px] sm:min-w-[204px] lg:min-w-[244px] flex flex-col items-center gap-1">
                {/* Survival Progress Bar (0% - 100%) */}
                <div
                  className="relative h-1.5 w-full rounded-sm overflow-hidden bg-slate-950/95 border border-cyan-400/35"
                  data-testid="hud-laser-progress"
                >
                  <div
                    className="absolute inset-y-0 left-0 transition-[width] duration-150"
                    style={{
                      width: `${hud.laserTelemetry.survivalProgressPct}%`,
                      background:
                        'linear-gradient(90deg, #00E5FF 0%, #38BDF8 50%, #F43F5E 100%)',
                    }}
                  />
                </div>

                {/* Phase + Danger Level + Active Laser Count */}
                <div className="w-full flex items-center justify-between gap-2 font-arcade text-[8px] sm:text-[10px] font-bold tracking-wider">
                  <span
                    className="text-cyan-200 truncate"
                    data-testid="hud-sector-stage"
                  >
                    {hud.laserTelemetry.phaseName}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      data-testid="hud-laser-danger"
                      className={`px-1 py-0.2 rounded-sm border text-[8px] sm:text-[9px] ${
                        hud.laserTelemetry.dangerLevel === 'APEX' ||
                        hud.laserTelemetry.dangerLevel === 'SEVERE'
                          ? 'bg-rose-500/25 border-rose-400/80 text-rose-300'
                          : hud.laserTelemetry.dangerLevel === 'HIGH' ||
                            hud.laserTelemetry.dangerLevel === 'ELEVATED'
                          ? 'bg-amber-500/25 border-amber-400/80 text-amber-300'
                          : 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                      }`}
                    >
                      DANGER: {hud.laserTelemetry.dangerLevel}
                    </span>
                    <span
                      data-testid="hud-laser-count"
                      className="px-1 py-0.2 rounded-sm bg-slate-900/90 border border-cyan-400/45 text-cyan-300 font-mono-num text-[8px] sm:text-[9px]"
                    >
                      LASERS: {hud.laserTelemetry.activeLaserCount}
                    </span>
                    {hud.personalSectorCheckpointReached && (
                      <span className="px-1 py-0.2 rounded-sm bg-emerald-500/25 border border-emerald-400/70 text-[8px] text-emerald-300">
                        ✓ CP
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              hud.gameMode === GameMode.PERSONAL_SECTOR &&
              hud.personalSectorStage && (
                <div
                  className="mt-0.5 font-arcade text-[8px] sm:text-[10px] font-bold tracking-wider flex items-center gap-1.5"
                  style={{ color: hud.radar.zoneColor }}
                  data-testid="hud-sector-stage"
                >
                  <span>{hud.personalSectorStage}</span>
                  {hud.personalSectorCheckpointReached && (
                    <span className="px-1 py-0.2 rounded-sm bg-emerald-500/25 border border-emerald-400/70 text-[8px] text-emerald-300">
                      ✓ CP
                    </span>
                  )}
                </div>
              )
            )}
          </div>

          {/* TOP RIGHT: Score + Coins + Audio + Pause + Active Dodge Combo Badge */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2">
            <div
              className="chamfer-panel px-1.5 sm:px-2.5 lg:px-4 py-1 sm:py-2 flex items-center gap-1.5 sm:gap-2.5 lg:gap-4"
              style={{
                background: 'rgba(8, 13, 36, 0.9)',
                border: showDoubleScoreBadge
                  ? '1.5px solid rgba(250, 204, 21, 0.9)'
                  : '1.5px solid rgba(56, 189, 248, 0.6)',
                boxShadow: showDoubleScoreBadge
                  ? '0 0 18px rgba(250, 204, 21, 0.35)'
                  : '0 0 14px rgba(56, 189, 248, 0.18)',
              }}
            >
              <div className="flex flex-col items-end leading-none">
                <div className="flex items-center gap-1">
                  {showDoubleScoreBadge && (
                    <span className="font-arcade text-[9px] sm:text-[10px] font-bold text-amber-300">
                      2X
                    </span>
                  )}
                  <span className="font-arcade text-[8px] sm:text-xs font-bold tracking-wider text-cyan-300">
                    SCORE
                  </span>
                </div>
                <span
                  className={`font-mono-num text-xs sm:text-xl font-extrabold mt-0.5 ${
                    showDoubleScoreBadge ? 'text-amber-300' : 'text-white'
                  }`}
                  data-testid="hud-score"
                >
                  {hud.score.toLocaleString()}
                </span>
              </div>

              <div className="h-5 sm:h-6 w-px bg-cyan-500/25" aria-hidden="true" />

              <div className="flex items-center gap-1">
                <CoinIcon className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                <span
                  className="font-mono-num text-xs sm:text-lg font-extrabold text-amber-300"
                  data-testid="hud-coins"
                >
                  {hud.coins}
                </span>
              </div>
            </div>

            {/* Volume & Mute Utility Control */}
            <div className="relative pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-audio-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowVolumePopover((prev) => !prev);
                }}
                aria-label={hud.muted ? 'Unmute audio and volume settings' : 'Audio volume settings'}
                className="oct-btn relative w-8 h-8 sm:w-11 sm:h-11 flex items-center justify-center text-cyan-300 hover:text-white transition-transform active:scale-95 cursor-pointer"
                style={{
                  background: 'rgba(12, 19, 52, 0.94)',
                  boxShadow:
                    hud.musicStatus === 'PLAYING'
                      ? 'inset 0 0 0 1.5px rgba(0, 245, 212, 0.85)'
                      : 'inset 0 0 0 1.5px rgba(0, 229, 255, 0.65)',
                }}
              >
                <VolumeIcon muted={hud.muted || hud.volume === 0} className="w-4 h-4 sm:w-5 sm:h-5" />
                <span
                  aria-hidden="true"
                  className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                    hud.musicStatus === 'PLAYING'
                      ? 'bg-emerald-400 animate-pulse'
                      : hud.musicStatus === 'PAUSED'
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                />
              </button>

              {showVolumePopover && (
                <div
                  className="absolute right-0 mt-2 z-50 w-64 p-2.5 chamfer-panel pointer-events-auto max-h-[calc(100dvh-250px)] overflow-y-auto"
                  data-testid="hud-audio-popover"
                  style={{
                    background: 'rgba(8, 13, 38, 0.97)',
                    border: '1.5px solid rgba(0, 229, 255, 0.6)',
                    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.6)',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-arcade text-xs font-bold tracking-wider text-cyan-200">
                      AUDIO DECK
                    </span>
                    <button
                      type="button"
                      data-testid="hud-mute-toggle"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleMute();
                      }}
                      className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                    >
                      {hud.muted ? 'Unmute All' : 'Mute All'}
                    </button>
                  </div>

                  {/* Cyberpunk Now-Playing & Music Status Indicator */}
                  <div className="mb-2.5 px-2 py-1.5 rounded-sm bg-slate-950/90 border border-cyan-500/30 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-arcade text-[8px] tracking-widest text-cyan-400/80 leading-none">
                        SOUNDTRACK · LOOP
                      </div>
                      <div
                        className="font-arcade text-[10px] font-bold tracking-wider text-amber-300 truncate mt-0.5"
                        data-testid="hud-music-track-title"
                      >
                        {getMusicTrackConfig(hud.musicTrack).label}
                      </div>
                    </div>
                    <div
                      data-testid="hud-music-status"
                      className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border shrink-0 flex items-center gap-1 ${
                        hud.musicStatus === 'PLAYING'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                          : hud.musicStatus === 'PAUSED'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-400/70'
                          : 'bg-rose-500/20 text-rose-300 border-rose-400/60'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          hud.musicStatus === 'PLAYING'
                            ? 'bg-emerald-400 animate-pulse'
                            : hud.musicStatus === 'PAUSED'
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                        }`}
                      />
                      <span>{hud.musicStatus}</span>
                    </div>
                  </div>

                  {/* Soundtrack Selector */}
                  <div className="mb-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10px] font-bold tracking-wider text-amber-300">
                        TRACK SELECT
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {BGM_TRACK_LIST.map((opt) => {
                        const selected = hud.musicTrack === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`hud-track-${opt.id.toLowerCase()}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onMusicTrackChange(opt.id);
                            }}
                            className={`py-1 px-1 font-arcade text-[8.5px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                              selected
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-900/90 text-slate-300 border-purple-500/30 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Music Toggle + Volume */}
                  <div className="mb-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10px] font-bold tracking-wider text-purple-300">
                        MUSIC
                      </span>
                      <button
                        type="button"
                        data-testid="hud-music-toggle"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleMusic();
                        }}
                        className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border cursor-pointer ${
                          hud.musicEnabled && !hud.muted
                            ? 'bg-purple-500/30 text-purple-200 border-purple-400/70'
                            : 'bg-slate-900/90 text-slate-400 border-slate-600/50'
                        }`}
                      >
                        {hud.musicEnabled && !hud.muted ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="sr-only">Music volume</span>
                      <input
                        type="range"
                        aria-label="Music volume"
                        data-testid="hud-music-volume"
                        min={0}
                        max={100}
                        value={hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}
                        onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                        className="neon-slider w-full"
                      />
                      <span
                        data-testid="hud-music-value"
                        className="font-mono-num text-[11px] text-slate-300 w-8 text-right"
                      >
                        {hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}%
                      </span>
                    </label>
                  </div>

                  {/* SFX Toggle + Volume */}
                  <div className="mb-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10px] font-bold tracking-wider text-cyan-300">
                        SFX
                      </span>
                      <button
                        type="button"
                        data-testid="hud-sfx-toggle"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleSfx();
                        }}
                        className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border cursor-pointer ${
                          hud.sfxEnabled && !hud.muted
                            ? 'bg-cyan-500/30 text-cyan-200 border-cyan-400/70'
                            : 'bg-slate-900/90 text-slate-400 border-slate-600/50'
                        }`}
                      >
                        {hud.sfxEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="sr-only">SFX volume</span>
                      <input
                        type="range"
                        aria-label="SFX volume"
                        data-testid="hud-sfx-volume"
                        min={0}
                        max={100}
                        value={hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}
                        onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
                        className="neon-slider w-full"
                      />
                      <span className="font-mono-num text-[11px] text-slate-300 w-8 text-right">
                        {hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}%
                      </span>
                    </label>
                  </div>

                  {/* Master Volume */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
                        MASTER
                      </span>
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="sr-only">Master volume</span>
                      <input
                        type="range"
                        aria-label="Master volume"
                        min={0}
                        max={100}
                        value={hud.muted ? 0 : Math.round(hud.volume * 100)}
                        onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                        className="neon-slider w-full"
                      />
                      <span className="font-mono-num text-[11px] text-slate-300 w-8 text-right">
                        {hud.muted ? 0 : Math.round(hud.volume * 100)}%
                      </span>
                    </label>
                  </div>

                  <div className="my-2 h-px bg-cyan-500/20" />

                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-arcade text-xs font-bold tracking-wider text-cyan-200">
                      CAMERA ZOOM
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onZoomChange(CAMERA_DEFAULT_ZOOM);
                      }}
                      className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <label className="flex items-center gap-2">
                    <span className="sr-only">Camera zoom</span>
                    <input
                      type="range"
                      aria-label="Quick camera zoom"
                      min={Math.round(CAMERA_MIN_ZOOM * 100)}
                      max={Math.round(CAMERA_MAX_ZOOM * 100)}
                      value={Math.round(hud.cameraZoom * 100)}
                      onChange={(e) => onZoomChange(Number(e.target.value) / 100)}
                      className="neon-slider w-full"
                    />
                    <span className="font-mono-num text-xs text-slate-300 w-9 text-right">
                      {Math.round(hud.cameraZoom * 100)}%
                    </span>
                  </label>

                  {/* Quick Camera Sensitivity (Touch Drag on mobile/tablet, Mouse on desktop) */}
                  <div className="mt-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10.5px] font-bold tracking-wider text-cyan-200">
                        {hud.isTouchDevice ? 'TOUCH CAMERA SENS' : 'CAMERA SENSITIVITY'}
                      </span>
                      <button
                        type="button"
                        data-testid="hud-camera-sensitivity-reset"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (hud.isTouchDevice) {
                            onTouchSensitivityChange(CAMERA_DEFAULT_TOUCH_SENSITIVITY);
                          } else {
                            onMouseSensitivityChange(CAMERA_DEFAULT_MOUSE_SENSITIVITY);
                          }
                        }}
                        className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <label className="flex items-center gap-2">
                      <span className="sr-only">Camera sensitivity</span>
                      <input
                        type="range"
                        aria-label="Quick camera sensitivity"
                        data-testid="hud-camera-sensitivity-slider"
                        min={Math.round(
                          (hud.isTouchDevice
                            ? CAMERA_MIN_TOUCH_SENSITIVITY
                            : CAMERA_MIN_MOUSE_SENSITIVITY) * 100
                        )}
                        max={Math.round(
                          (hud.isTouchDevice
                            ? CAMERA_MAX_TOUCH_SENSITIVITY
                            : CAMERA_MAX_MOUSE_SENSITIVITY) * 100
                        )}
                        step={5}
                        value={Math.round(
                          (hud.isTouchDevice ? hud.touchSensitivity : hud.mouseSensitivity) * 100
                        )}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) / 100;
                          if (hud.isTouchDevice) {
                            onTouchSensitivityChange(nextVal);
                          } else {
                            onMouseSensitivityChange(nextVal);
                          }
                        }}
                        className="neon-slider w-full"
                      />
                      <span
                        className="font-mono-num text-xs text-cyan-300 w-10 text-right"
                        data-testid="hud-camera-sensitivity-value"
                      >
                        {Math.round(
                          (hud.isTouchDevice ? hud.touchSensitivity : hud.mouseSensitivity) * 100
                        )}
                        %
                      </span>
                    </label>
                  </div>

                  <div className="my-2 h-px bg-cyan-500/20" />

                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-xs font-bold tracking-wider text-cyan-200">
                      GRAPHICS
                    </span>
                    <span className="font-mono-num text-[10px] text-cyan-300">
                      {hud.graphicsSettings.mode === 'AUTO'
                        ? `AUTO · ${hud.performanceTelemetry.activeProfile}`
                        : hud.performanceTelemetry.activeProfile}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'AUTO' as PerformanceMode, label: 'AUTO' },
                        { id: 'ULTRA' as PerformanceMode, label: 'ULT' },
                        { id: 'HIGH' as PerformanceMode, label: 'HIGH' },
                        { id: 'BALANCED' as PerformanceMode, label: 'BAL' },
                        { id: 'PERFORMANCE' as PerformanceMode, label: 'PERF' },
                        { id: 'EXTREME' as PerformanceMode, label: 'EXT' },
                      ] as const
                    ).map((opt) => {
                      const selected = hud.graphicsSettings.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`hud-mode-${opt.id.toLowerCase()}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onUpdateGraphicsSettings({ mode: opt.id });
                          }}
                          className={`py-1 font-arcade text-[9.5px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                            selected
                              ? opt.id === 'AUTO'
                                ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                                : 'bg-cyan-400 text-slate-950 border-cyan-300'
                              : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    data-testid="hud-perf-monitor-toggle"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTogglePerformanceMonitor();
                    }}
                    className={`mt-1.5 w-full py-1 font-arcade text-[9.5px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                      hud.graphicsSettings.showPerformanceMonitor
                        ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/75'
                        : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                    }`}
                  >
                    PERF MONITOR: {hud.graphicsSettings.showPerformanceMonitor ? 'ON' : 'OFF'}
                  </button>

                  <div className="my-2 h-px bg-cyan-500/20" />

                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-xs font-bold tracking-wider text-cyan-200">
                      RAIN
                    </span>
                    <span className="font-mono-num text-[10px] text-sky-300">
                      {hud.rainIntensity <= 0.05
                        ? 'OFF'
                        : hud.rainIntensity >= 0.85
                        ? 'HEAVY'
                        : 'LIGHT'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { value: 0, label: 'OFF', testId: 'hud-rain-off' },
                        { value: 0.5, label: 'LIGHT', testId: 'hud-rain-light' },
                        { value: 1, label: 'HEAVY', testId: 'hud-rain-heavy' },
                      ] as const
                    ).map((opt) => {
                      const selected = Math.abs(hud.rainIntensity - opt.value) < 0.2;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          data-testid={opt.testId}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onRainChange(opt.value);
                          }}
                          className={`py-1 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pause Button */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause game"
              className="oct-btn pointer-events-auto w-8 h-8 sm:w-11 sm:h-11 flex items-center justify-center text-cyan-200 hover:text-white transition-transform active:scale-95 cursor-pointer"
              style={{
                background:
                  'linear-gradient(180deg, rgba(24, 34, 86, 0.96) 0%, rgba(12, 18, 52, 0.96) 100%)',
                boxShadow: 'inset 0 0 0 1.8px rgba(168, 85, 247, 0.85)',
              }}
            >
              <PauseIcon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </button>
            </div>

            {/* Consecutive Dodge Combo Multiplier Badge */}
            {hud.comboCount > 0 && (
              <div
                className="chamfer-panel px-2.5 sm:px-3.5 py-1 sm:py-1.5 flex flex-col items-end min-w-[116px] sm:min-w-[152px]"
                style={{
                  background: 'rgba(12, 16, 46, 0.92)',
                  border:
                    hud.comboMultiplier >= 3
                      ? '1.5px solid rgba(250, 204, 21, 0.95)'
                      : '1.5px solid rgba(0, 245, 212, 0.85)',
                  boxShadow:
                    hud.comboMultiplier >= 3
                      ? '0 0 18px rgba(250, 204, 21, 0.36)'
                      : '0 0 16px rgba(0, 245, 212, 0.28)',
                }}
                data-testid="hud-combo"
              >
                <div className="flex items-baseline justify-between w-full gap-2 leading-none">
                  <span
                    className={`font-arcade text-xs sm:text-sm font-extrabold tracking-wider ${
                      hud.comboMultiplier >= 3 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    x{hud.comboMultiplier.toFixed(1)} COMBO
                  </span>
                  <span className="font-mono-num text-[10px] sm:text-xs font-bold text-cyan-200">
                    {hud.comboCount} {hud.comboCount === 1 ? 'DODGE' : 'DODGES'}
                  </span>
                </div>
                <div className="relative h-1 w-full rounded-sm overflow-hidden bg-slate-900/95 mt-1">
                  <div
                    className="absolute inset-y-0 left-0 transition-all duration-100"
                    style={{
                      width: `${comboTimerPct}%`,
                      background:
                        hud.comboMultiplier >= 3
                          ? 'linear-gradient(90deg, #F59E0B 0%, #FACC15 100%)'
                          : 'linear-gradient(90deg, #00F5D4 0%, #38BDF8 100%)',
                    }}
                  />
                </div>
              </div>
            )}
            {/* Optional Real-Time Performance Monitor Panel (hidden by default) */}
            <PerformanceMonitorPanel
              telemetry={hud.performanceTelemetry}
              visible={hud.graphicsSettings.showPerformanceMonitor}
            />
          </div>
        </div>
      )}

      {/* Pre-Round 3 - 2 - 1 Holographic Laser Survival Countdown Overlay */}
      {hud.state === GameState.PLAYING &&
        hud.laserTelemetry?.active &&
        hud.laserTelemetry.countdownRemaining > 0 && (
          <div
            className="fixed inset-0 flex items-center justify-center pointer-events-none z-20"
            data-testid="laser-countdown-overlay"
          >
            <div
              className="chamfer-panel -translate-y-12 sm:-translate-y-16 px-7 py-4 sm:px-11 sm:py-6 flex flex-col items-center text-center"
              style={{
                background:
                  'linear-gradient(180deg, rgba(6, 12, 34, 0.92) 0%, rgba(10, 20, 52, 0.92) 100%)',
                border: '2px solid rgba(0, 245, 212, 0.85)',
                boxShadow:
                  '0 0 38px rgba(0, 229, 255, 0.45), inset 0 0 24px rgba(0, 245, 212, 0.18)',
              }}
            >
              <div className="font-arcade text-[10px] sm:text-xs font-bold tracking-[0.26em] text-cyan-300 uppercase">
                ENERGY CORE · CONTAINMENT LOCK
              </div>
              <div
                className="font-mono-num text-5xl sm:text-7xl font-black tracking-wider text-white my-1"
                style={{
                  textShadow: '0 0 24px rgba(0, 245, 212, 0.92)',
                }}
                data-testid="laser-countdown-digit"
              >
                {Math.max(1, Math.ceil(hud.laserTelemetry.countdownRemaining))}
              </div>
              <div className="font-arcade text-[9px] sm:text-xs font-bold tracking-[0.18em] text-rose-400">
                AVOID &amp; JUMP OVER LASER BEAMS
              </div>
            </div>
          </div>
        )}

      {/* Pre-Round 3 - 2 - 1 - CLIMB! Volcanic Countdown Overlay for Lava Rise */}
      {hud.state === GameState.PLAYING &&
        lavaTel?.active &&
        (lavaTel.countdownRemaining > 0 || lavaTel.climbBannerActive) && (
          <div
            className="fixed inset-x-0 top-[148px] sm:top-[158px] flex justify-center pointer-events-none z-20"
            data-testid="lava-countdown-overlay"
          >
            <div
              className="chamfer-panel px-7 py-3 sm:px-11 sm:py-4 flex flex-col items-center text-center"
              style={{
                background:
                  'linear-gradient(180deg, rgba(24, 10, 8, 0.94) 0%, rgba(14, 7, 16, 0.94) 100%)',
                border:
                  lavaTel.countdownRemaining > 0
                    ? '2px solid rgba(255, 87, 34, 0.92)'
                    : '2px solid rgba(250, 204, 21, 0.95)',
                boxShadow:
                  '0 0 42px rgba(255, 87, 34, 0.48), inset 0 0 24px rgba(250, 204, 21, 0.16)',
              }}
            >
              <div className="font-arcade text-[10px] sm:text-xs font-bold tracking-[0.26em] text-orange-300 uppercase">
                LAVA RISE · LVL 0{lavaTel.lavaLevelId} {lavaTel.lavaLevelName}
              </div>
              <div
                className={`font-mono-num font-black tracking-wider my-1 ${
                  lavaTel.countdownRemaining > 0
                    ? 'text-5xl sm:text-7xl text-white'
                    : 'text-4xl sm:text-6xl text-amber-300'
                }`}
                style={{
                  textShadow: '0 0 26px rgba(255, 110, 34, 0.95)',
                }}
                data-testid="lava-countdown-digit"
              >
                {lavaTel.countdownRemaining > 0
                  ? Math.max(1, Math.ceil(lavaTel.countdownRemaining))
                  : 'CLIMB!'}
              </div>
              <div className="font-arcade text-[9px] sm:text-xs font-bold tracking-[0.18em] text-amber-300">
                {lavaTel.countdownRemaining > 0
                  ? `SURVIVE 120S · LADDERS & 2X JUMP LV.${lavaTel.doubleJumpLevel} READY`
                  : `${lavaTel.lavaLevelSubtitle.toUpperCase()} — KEEP CLIMBING!`}
              </div>
            </div>
          </div>
        )}

      {/* Subtle Contextual Ladder Climb Cue */}
      {hud.state === GameState.PLAYING &&
        lavaTel?.active &&
        (lavaTel.isClimbingLadder || lavaTel.nearLadder) && (
          <div
            className="fixed bottom-24 sm:bottom-28 left-1/2 -translate-x-1/2 pointer-events-none z-20"
            data-testid="hud-ladder-prompt"
          >
            <div
              className="chamfer-panel px-3.5 py-1.5 font-arcade text-[10px] sm:text-xs font-bold tracking-[0.14em] text-amber-200 whitespace-nowrap"
              style={{
                background: 'rgba(18, 11, 8, 0.92)',
                border: '1.5px solid rgba(250, 204, 21, 0.85)',
                boxShadow: '0 0 18px rgba(255, 145, 0, 0.35)',
              }}
            >
              {lavaTel.isClimbingLadder
                ? 'CLIMBING LADDER · W / ↑ UP · SPACE TO JUMP OFF'
                : 'LADDER DETECTED · PRESS W / ↑ TO CLIMB'}
            </div>
          </div>
        )}

      {/* Ephemeral Power-Up / Wave Announcement Banner (below top center plaque) */}
      {hud.state === GameState.PLAYING && hud.bannerText && (
        <div className="fixed top-[88px] sm:top-[116px] left-1/2 -translate-x-1/2 pointer-events-none max-w-[60vw] sm:max-w-none text-center">
          <div
            className="font-arcade text-[10px] sm:text-sm font-bold tracking-[0.1em] sm:tracking-[0.18em] px-2 sm:px-4 py-0.5 sm:py-1 leading-tight sm:whitespace-nowrap"
            style={{
              color: hud.bannerColor,
              textShadow: '0 2px 10px rgba(0, 0, 0, 0.95)',
            }}
          >
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* PC Mouse Pointer-Lock Capture Prompt (hidden on touch devices and once locked) */}
      <PointerLockOverlay
        gameState={hud.state}
        pointerLocked={hud.pointerLocked}
        pointerLockSupported={hud.pointerLockSupported}
        isTouchDevice={hud.isTouchDevice}
        onCaptureMouse={onRequestPointerLock}
      />

      {/* BOTTOM RIGHT: Tactile Dash & Jump Controls + Hexagonal Power-Up Status Dock */}
      {isPlayingOrPaused && (
        <div
          className="fixed bottom-3 right-2.5 sm:bottom-5 sm:right-5 flex flex-col items-end gap-2 pointer-events-none"
          aria-label="Action controls and active power-ups"
          data-testid="powerup-dock"
        >
          {/* Interactive Dash & Jump Action Buttons (Desktop click + Mobile touch) */}
          {hud.state === GameState.PLAYING && (
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDash();
                }}
                onClick={(e) => {
                  e.currentTarget.blur();
                }}
                aria-label="Dash"
                data-testid="btn-dash"
                className="chamfer-panel relative overflow-hidden px-3 py-2 sm:px-4 sm:py-2 flex flex-col items-center justify-center min-w-[68px] sm:min-w-[82px] transition-transform active:scale-95 cursor-pointer select-none touch-none"
                style={{
                  background: hud.isDashing
                    ? 'rgba(0, 245, 212, 0.28)'
                    : canDash
                    ? 'rgba(10, 20, 54, 0.92)'
                    : 'rgba(10, 14, 34, 0.78)',
                  border: hud.isDashing
                    ? '1.5px solid #00F5D4'
                    : canDash
                    ? '1.5px solid rgba(0, 245, 212, 0.85)'
                    : '1.5px solid rgba(100, 116, 139, 0.5)',
                  boxShadow: canDash || hud.isDashing ? '0 0 14px rgba(0, 245, 212, 0.28)' : 'none',
                  opacity: canDash || hud.isDashing ? 1 : 0.72,
                }}
              >
                {dashCooldownPct > 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-cyan-400/20 pointer-events-none"
                    style={{ height: `${dashCooldownPct}%` }}
                  />
                )}
                <span className="font-arcade text-[10px] sm:text-xs font-extrabold tracking-wider text-cyan-200 relative z-10">
                  DASH
                </span>
                <span className="font-mono-num text-[8px] sm:text-[9px] font-bold text-cyan-400/85 relative z-10">
                  {hud.dashCooldown > 0.05 ? `${hud.dashCooldown.toFixed(1)}s` : 'SHIFT'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onJump();
                }}
                onClick={(e) => {
                  e.currentTarget.blur();
                }}
                aria-label="Jump"
                data-testid="btn-jump"
                className="chamfer-panel px-3 py-2 sm:px-4 sm:py-2 flex flex-col items-center justify-center min-w-[68px] sm:min-w-[82px] transition-transform active:scale-95 cursor-pointer select-none touch-none"
                style={{
                  background:
                    isLavaRise && !hud.isGrounded && lavaTel?.doubleJumpAvailable
                      ? 'rgba(255, 110, 34, 0.32)'
                      : !hud.isGrounded
                      ? 'rgba(168, 85, 247, 0.3)'
                      : 'rgba(14, 16, 52, 0.92)',
                  border:
                    isLavaRise && !hud.isGrounded && lavaTel?.doubleJumpAvailable
                      ? '1.5px solid #FACC15'
                      : !hud.isGrounded
                      ? '1.5px solid #C084FC'
                      : '1.5px solid rgba(168, 85, 247, 0.85)',
                  boxShadow:
                    isLavaRise && !hud.isGrounded && lavaTel?.doubleJumpAvailable
                      ? '0 0 16px rgba(250, 204, 21, 0.38)'
                      : '0 0 14px rgba(168, 85, 247, 0.26)',
                }}
              >
                <span className="font-arcade text-[10px] sm:text-xs font-extrabold tracking-wider text-purple-200">
                  {isLavaRise && !hud.isGrounded && lavaTel?.doubleJumpAvailable
                    ? '2X JUMP'
                    : 'JUMP'}
                </span>
                <span className="font-mono-num text-[8px] sm:text-[9px] font-bold text-purple-300/85">
                  {lavaTel?.isClimbingLadder
                    ? 'OFF'
                    : hud.isGrounded
                    ? 'SPACE'
                    : isLavaRise && lavaTel?.doubleJumpAvailable
                    ? '2X AIR'
                    : 'AIR'}
                </span>
              </button>
            </div>
          )}
          <div
            className="chamfer-panel px-1.5 py-1.5 sm:px-3 sm:py-2 flex items-center gap-0.5 sm:gap-2"
            style={{
              background: 'rgba(7, 11, 32, 0.86)',
              border: '1.5px solid rgba(56, 189, 248, 0.42)',
              boxShadow: '0 0 18px rgba(14, 165, 233, 0.2)',
            }}
          >
            {visiblePowerUps.map((type) => {
              const spec = POWERUP_SPECS[type];
              const active = activeMap.get(type);
              const isLavaDoubleJumpSlot = isLavaRise && type === PowerUpType.DOUBLE_SCORE;
              const doubleJumpReady = Boolean(lavaTel?.doubleJumpAvailable);
              const isActive = isLavaDoubleJumpSlot
                ? doubleJumpReady || Boolean(active)
                : Boolean(active);
              const pct = active
                ? Math.max(0, Math.min(100, (active.remaining / active.duration) * 100))
                : isLavaDoubleJumpSlot && doubleJumpReady
                ? Math.max(25, lavaTel?.doubleJumpXpProgressPct ?? 100)
                : 0;
              const slotColor = isLavaDoubleJumpSlot ? '#FF9100' : spec.color;
              const slotSecondaryColor = isLavaDoubleJumpSlot ? '#FACC15' : spec.secondaryColor;
              const slotTitle = isLavaDoubleJumpSlot
                ? `Double Jump LV.${lavaTel?.doubleJumpLevel ?? 1} (${lavaTel?.doubleJumpTitle ?? 'INITIATE'} · ${lavaTel?.doubleJumpPowerPct ?? 94}% Power · Lava Rise Exclusive)`
                : spec.name;
              const slotLabel = isLavaDoubleJumpSlot
                ? active
                  ? `${active.remaining.toFixed(1)}s`
                  : doubleJumpReady
                  ? `2X LV.${lavaTel?.doubleJumpLevel ?? 1}`
                  : 'AIR'
                : active
                ? `${active.remaining.toFixed(1)}s`
                : spec.shortLabel;

              return (
                <div
                  key={type}
                  className="flex flex-col items-center w-[38px] sm:w-12"
                  title={slotTitle}
                  data-testid={
                    isLavaDoubleJumpSlot
                      ? 'dock-double-jump'
                      : `dock-powerup-${type.toLowerCase()}`
                  }
                >
                  <div
                    className="hex-slot relative w-7 h-8 sm:w-10 sm:h-11 flex items-center justify-center transition-transform duration-150"
                    style={{
                      background: isActive
                        ? 'rgba(15, 23, 62, 0.96)'
                        : 'rgba(11, 16, 40, 0.72)',
                      boxShadow: isActive
                        ? `inset 0 0 0 2px ${slotColor}`
                        : 'inset 0 0 0 1.2px rgba(71, 85, 105, 0.45)',
                      transform: isActive ? 'scale(1.06)' : 'scale(1)',
                      color: isActive ? slotColor : 'rgba(148, 163, 184, 0.35)',
                    }}
                  >
                    {/* Bottom-up duration gauge fill */}
                    {isActive && (
                      <div
                        className="absolute inset-x-0 bottom-0 opacity-25 pointer-events-none"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: slotColor,
                        }}
                      />
                    )}
                    {isLavaDoubleJumpSlot ? (
                      <svg
                        viewBox="0 0 24 24"
                        className="w-4 h-4 sm:w-5 sm:h-5 relative z-10"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M6 17l6-6 6 6" />
                        <path d="M6 11l6-6 6 6" />
                      </svg>
                    ) : (
                      <PowerUpIcon type={type} className="w-3.5 h-3.5 sm:w-5 sm:h-5 relative z-10" />
                    )}
                  </div>
                  <span
                    className="font-mono-num text-[7.5px] sm:text-[9px] font-bold mt-0.5 leading-none whitespace-nowrap"
                    style={{
                      color: isActive ? slotSecondaryColor : 'rgba(148, 163, 184, 0.42)',
                    }}
                  >
                    {slotLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
