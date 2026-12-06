import React, { memo } from 'react';
import { PerformanceHudTelemetry } from '../game/performanceManager';

interface PerformanceMonitorPanelProps {
  telemetry: PerformanceHudTelemetry;
  visible: boolean;
}

export const PerformanceMonitorPanel = memo(function PerformanceMonitorPanel({
  telemetry,
  visible,
}: PerformanceMonitorPanelProps) {
  if (!visible) return null;

  const fpsHealthy = telemetry.averageFps >= Math.round(telemetry.targetFps * 0.85);
  const fpsWarn =
    !fpsHealthy && telemetry.averageFps >= Math.round(telemetry.targetFps * 0.6);
  const fpsColor = fpsHealthy
    ? '#00F5D4'
    : fpsWarn
    ? '#FACC15'
    : '#FF2E63';

  return (
    <div
      className="chamfer-panel px-2 sm:px-2.5 py-1.5 min-w-[144px] lg:min-w-[184px] pointer-events-none select-none"
      data-testid="perf-monitor-panel"
      style={{
        background: 'rgba(7, 12, 34, 0.92)',
        border: `1.5px solid ${
          telemetry.manualPerformanceWarning
            ? 'rgba(255, 46, 99, 0.85)'
            : 'rgba(0, 229, 255, 0.55)'
        }`,
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.48)',
      }}
    >
      {/* Header Row: Live FPS + Frame Time */}
      <div className="flex items-baseline justify-between gap-2 border-b border-cyan-500/20 pb-1">
        <div className="flex items-baseline gap-1.5">
          <span
            className="font-mono-num text-sm sm:text-base font-extrabold leading-none"
            style={{ color: fpsColor }}
            data-testid="perf-monitor-fps"
          >
            {telemetry.averageFps}
          </span>
          <span className="font-arcade text-[8px] font-bold tracking-wider text-slate-400">
            FPS / {telemetry.targetFps}
          </span>
        </div>
        <span
          className="font-mono-num text-[10px] font-bold text-cyan-200"
          data-testid="perf-monitor-frametime"
        >
          {telemetry.frameTimeMs.toFixed(1)}ms
        </span>
      </div>

      {/* Active Profile + Mode + Scale */}
      <div className="mt-1 space-y-0.5 font-mono-num text-[9.5px] sm:text-[10px] leading-tight">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">PROFILE</span>
          <span
            className="font-arcade text-[9px] font-bold tracking-wider text-white flex items-center gap-1"
            data-testid="perf-monitor-profile"
          >
            <span>{telemetry.activeProfile}</span>
            {telemetry.isAutoAdapting && (
              <span className="px-1 py-0.2 rounded-sm bg-emerald-500/20 border border-emerald-400/65 text-emerald-300 text-[7.5px]">
                AUTO
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">SCALE</span>
          <span className="text-cyan-300 font-bold" data-testid="perf-monitor-scale">
            {Math.round(telemetry.renderScale * 100)}%
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">SHD / FX</span>
          <span className="text-slate-200 font-bold">
            {telemetry.shadowsQuality} · {telemetry.effectsQuality}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">FLOOR</span>
          <span className="text-emerald-300 font-bold" data-testid="perf-monitor-floor">
            {telemetry.floorDetailQuality}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">PARTICLES</span>
          <span className="text-purple-200 font-bold">{telemetry.particleQuality}</span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-cyan-500/15">
          <span className="text-slate-400">DEVICE</span>
          <span className="text-amber-300 font-bold truncate max-w-[104px]">
            {telemetry.deviceLabel}
          </span>
        </div>

        {telemetry.lastAdaptationReason && telemetry.isAutoAdapting && (
          <div className="pt-0.5 text-[8.5px] text-emerald-300 truncate">
            {telemetry.lastAdaptationReason}
          </div>
        )}
      </div>
    </div>
  );
});
