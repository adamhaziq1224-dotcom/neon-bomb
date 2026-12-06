import React, { memo } from 'react';
import {
  EffectsQuality,
  FloorDetailQuality,
  FpsTargetOption,
  GraphicsUserSettings,
  ParticleQuality,
  PERFORMANCE_PROFILES,
  PerformanceHudTelemetry,
  PerformanceMode,
  ShadowQuality,
} from '../game/performanceManager';

interface GraphicsSettingsSectionProps {
  settings: GraphicsUserSettings;
  telemetry: PerformanceHudTelemetry;
  compact?: boolean;
  testIdPrefix: 'settings' | 'pause';
  onUpdate: (patch: Partial<GraphicsUserSettings>) => void;
  onResetDefaults: () => void;
  onUiHover?: () => void;
}

const MODE_OPTIONS: ReadonlyArray<{ id: PerformanceMode; label: string; shortLabel: string }> = [
  { id: 'AUTO', label: 'AUTO', shortLabel: 'AUTO' },
  { id: 'ULTRA', label: 'ULTRA', shortLabel: 'ULT' },
  { id: 'HIGH', label: 'HIGH', shortLabel: 'HIGH' },
  { id: 'BALANCED', label: 'BALANCED', shortLabel: 'BAL' },
  { id: 'PERFORMANCE', label: 'PERF', shortLabel: 'PERF' },
  { id: 'EXTREME', label: 'EXTREME', shortLabel: 'EXT' },
];

const SHADOW_OPTIONS: ReadonlyArray<{ id: ShadowQuality | 'AUTO'; label: string }> = [
  { id: 'AUTO', label: 'AUTO' },
  { id: 'OFF', label: 'OFF' },
  { id: 'LOW', label: 'LOW' },
  { id: 'MEDIUM', label: 'MED' },
  { id: 'HIGH', label: 'HIGH' },
];

const EFFECTS_OPTIONS: ReadonlyArray<{ id: EffectsQuality | 'AUTO'; label: string }> = [
  { id: 'AUTO', label: 'AUTO' },
  { id: 'OFF', label: 'OFF' },
  { id: 'LOW', label: 'LOW' },
  { id: 'MEDIUM', label: 'MED' },
  { id: 'HIGH', label: 'HIGH' },
];

const PARTICLE_OPTIONS: ReadonlyArray<{ id: ParticleQuality | 'AUTO'; label: string }> = [
  { id: 'AUTO', label: 'AUTO' },
  { id: 'MINIMAL', label: 'MIN' },
  { id: 'LOW', label: 'LOW' },
  { id: 'MEDIUM', label: 'MED' },
  { id: 'HIGH', label: 'HIGH' },
];

const FLOOR_DETAIL_OPTIONS: ReadonlyArray<{ id: FloorDetailQuality | 'AUTO'; label: string }> = [
  { id: 'AUTO', label: 'AUTO' },
  { id: 'LOW', label: 'LOW' },
  { id: 'MEDIUM', label: 'MED' },
  { id: 'HIGH', label: 'HIGH' },
  { id: 'ULTRA', label: 'ULTRA' },
];

const FPS_OPTIONS: ReadonlyArray<{ id: FpsTargetOption; label: string }> = [
  { id: 'AUTO', label: 'AUTO' },
  { id: 30, label: '30' },
  { id: 45, label: '45' },
  { id: 60, label: '60' },
];

export const GraphicsSettingsSection = memo(function GraphicsSettingsSection({
  settings,
  telemetry,
  compact = false,
  testIdPrefix,
  onUpdate,
  onResetDefaults,
  onUiHover,
}: GraphicsSettingsSectionProps) {
  const activeProfileSpec = PERFORMANCE_PROFILES[telemetry.activeProfile];
  const scalePct = Math.round(telemetry.renderScale * 100);
  const isScaleAuto = settings.renderScaleOverride === 'AUTO';

  return (
    <div className={compact ? 'space-y-2 text-left' : 'space-y-2.5 text-left'}>
      {/* Device & Active Profile Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-arcade text-xs font-bold tracking-wider text-slate-200">
            GRAPHICS MODE
          </span>
          <span
            className="px-1.5 py-0.5 rounded-sm bg-slate-900 border border-cyan-500/40 font-mono-num text-[9px] font-bold text-amber-300 truncate"
            data-testid={`${testIdPrefix}-device-label`}
          >
            {telemetry.deviceLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="font-mono-num text-[10px] font-bold text-cyan-300"
            data-testid={`${testIdPrefix}-quality-value`}
          >
            {settings.mode === 'AUTO'
              ? `AUTO · ${telemetry.activeProfile}`
              : telemetry.activeProfile}
          </span>
          <button
            type="button"
            data-testid={`${testIdPrefix}-graphics-reset`}
            onMouseEnter={onUiHover}
            onClick={onResetDefaults}
            className="text-[11px] font-semibold text-cyan-300 hover:text-white cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* 6 Profile Mode Selector: AUTO + 5 Profiles */}
      <div className="grid grid-cols-3 gap-1.5">
        {MODE_OPTIONS.map((opt) => {
          const selected = settings.mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`${testIdPrefix}-mode-${opt.id.toLowerCase()}`}
              onMouseEnter={onUiHover}
              onClick={() => onUpdate({ mode: opt.id })}
              className={`py-1.5 px-1 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                selected
                  ? opt.id === 'AUTO'
                    ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                    : 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-[0_0_10px_rgba(0,229,255,0.35)]'
                  : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white hover:border-cyan-400/75'
              }`}
            >
              {compact ? opt.shortLabel : opt.label}
            </button>
          );
        })}
      </div>

      {/* Active Profile Brief */}
      <div className="px-2 py-1.5 rounded-sm bg-slate-950/85 border border-cyan-500/20 text-[10px] text-slate-300 leading-snug">
        <span className="font-arcade text-cyan-300 font-bold">
          {activeProfileSpec.label}:
        </span>{' '}
        {activeProfileSpec.description}
      </div>

      {/* Non-intrusive warning banner when manual profile struggles on current hardware */}
      {telemetry.manualPerformanceWarning && settings.mode !== 'AUTO' && (
        <div
          className="px-2.5 py-2 rounded-sm bg-rose-950/85 border border-rose-400/75 flex items-center justify-between gap-2"
          data-testid={`${testIdPrefix}-perf-warning`}
        >
          <span className="text-[10px] text-rose-100 leading-snug">
            Low FPS detected ({telemetry.averageFps} FPS) on <strong>{settings.mode}</strong>. Switch to AUTO or lower quality for smoother play.
          </span>
          <button
            type="button"
            onClick={() => onUpdate({ mode: 'AUTO' })}
            className="px-2 py-1 rounded-sm bg-emerald-400 text-slate-950 font-arcade text-[9px] font-extrabold tracking-wider shrink-0 cursor-pointer"
          >
            AUTO
          </button>
        </div>
      )}

      {/* Render Resolution Scale (50% - 100% or AUTO) */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
            RENDER SCALE
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid={`${testIdPrefix}-renderscale-auto`}
              onMouseEnter={onUiHover}
              onClick={() => onUpdate({ renderScaleOverride: 'AUTO' })}
              className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold border cursor-pointer ${
                isScaleAuto
                  ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/75'
                  : 'bg-slate-900 text-slate-400 border-slate-600/60 hover:text-white'
              }`}
            >
              AUTO
            </button>
            <span
              className="font-mono-num text-[11px] font-bold text-cyan-300 w-9 text-right"
              data-testid={`${testIdPrefix}-renderscale-value`}
            >
              {scalePct}%
            </span>
          </div>
        </div>
        <input
          type="range"
          aria-label="Render resolution scale"
          data-testid={`${testIdPrefix}-renderscale-slider`}
          min={50}
          max={100}
          step={5}
          value={scalePct}
          onChange={(e) => onUpdate({ renderScaleOverride: Number(e.target.value) / 100 })}
          className="neon-slider w-full"
        />
      </div>

      {/* Shadows */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
            SHADOWS
          </span>
          <span className="font-mono-num text-[10px] text-cyan-300">
            {settings.shadowsOverride === 'AUTO'
              ? `AUTO (${telemetry.shadowsQuality})`
              : telemetry.shadowsQuality}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {SHADOW_OPTIONS.map((opt) => {
            const selected = settings.shadowsOverride === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-shadows-${opt.id.toLowerCase()}`}
                onMouseEnter={onUiHover}
                onClick={() => onUpdate({ shadowsOverride: opt.id })}
                className={`py-1 font-arcade text-[9px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                    : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Effects & Bloom */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
            EFFECTS &amp; BLOOM
          </span>
          <span className="font-mono-num text-[10px] text-purple-300">
            {settings.effectsOverride === 'AUTO'
              ? `AUTO (${telemetry.effectsQuality})`
              : telemetry.effectsQuality}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {EFFECTS_OPTIONS.map((opt) => {
            const selected = settings.effectsOverride === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-effects-${opt.id.toLowerCase()}`}
                onMouseEnter={onUiHover}
                onClick={() => onUpdate({ effectsOverride: opt.id })}
                className={`py-1 font-arcade text-[9px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-purple-400 text-slate-950 border-purple-300'
                    : 'bg-slate-900/90 text-slate-300 border-purple-500/30 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floor Map Detail */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
            FLOOR MAP DETAIL
          </span>
          <span
            className="font-mono-num text-[10px] text-emerald-300"
            data-testid={`${testIdPrefix}-floor-value`}
          >
            {settings.floorDetailOverride === 'AUTO'
              ? `AUTO (${telemetry.floorDetailQuality})`
              : telemetry.floorDetailQuality}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {FLOOR_DETAIL_OPTIONS.map((opt) => {
            const selected = settings.floorDetailOverride === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-floor-${opt.id.toLowerCase()}`}
                onMouseEnter={onUiHover}
                onClick={() => onUpdate({ floorDetailOverride: opt.id })}
                className={`py-1 font-arcade text-[9px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                    : 'bg-slate-900/90 text-slate-300 border-emerald-500/30 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Particles */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
            PARTICLES
          </span>
          <span className="font-mono-num text-[10px] text-amber-300">
            {settings.particlesOverride === 'AUTO'
              ? `AUTO (${telemetry.particleQuality})`
              : telemetry.particleQuality}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {PARTICLE_OPTIONS.map((opt) => {
            const selected = settings.particlesOverride === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-particles-${opt.id.toLowerCase()}`}
                onMouseEnter={onUiHover}
                onClick={() => onUpdate({ particlesOverride: opt.id })}
                className={`py-1 font-arcade text-[9px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900/90 text-slate-300 border-amber-500/30 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* FPS Target & Performance Monitor Toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
              FPS TARGET
            </span>
            <span className="font-mono-num text-[10px] text-emerald-300">
              {telemetry.targetFps} FPS
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {FPS_OPTIONS.map((opt) => {
              const selected = settings.fpsTarget === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  type="button"
                  data-testid={`${testIdPrefix}-fps-${String(opt.id).toLowerCase()}`}
                  onMouseEnter={onUiHover}
                  onClick={() => onUpdate({ fpsTarget: opt.id })}
                  className={`py-1 font-arcade text-[9px] font-bold tracking-wide rounded-sm border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                      : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
              PERF MONITOR
            </span>
            <span className="font-mono-num text-[10px] text-slate-400">HUD</span>
          </div>
          <button
            type="button"
            data-testid={`${testIdPrefix}-perf-monitor-toggle`}
            onMouseEnter={onUiHover}
            onClick={() =>
              onUpdate({ showPerformanceMonitor: !settings.showPerformanceMonitor })
            }
            className={`w-full py-1 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
              settings.showPerformanceMonitor
                ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/85'
                : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
            }`}
          >
            {settings.showPerformanceMonitor ? 'OVERLAY: ON' : 'OVERLAY: OFF'}
          </button>
        </div>
      </div>
    </div>
  );
});
