import React, { memo, useRef, useState } from 'react';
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
import { TOTAL_PERSONAL_SECTORS } from '../game/levelManager';
import { GraphicsUserSettings } from '../game/performanceManager';
import {
  GameMode,
  GameState,
  HudSnapshot,
  LavaRiseLevelId,
  MusicTrack,
  PersonalSectorId,
  QualityPreset,
} from '../game/types';
import { GraphicsSettingsSection } from './GraphicsSettingsSection';
import { CoinIcon, HeartIcon, VolumeIcon } from './Icons';
import { StartGameMenu, StartMenuSubView } from './StartGameMenu';

interface GameModalsProps {
  hud: HudSnapshot;
  initialMenuView?: StartMenuSubView;
  onStartLevel: (level: number) => void;
  onStartPersonalSector: (sectorLevel: number, lavaRiseLevel?: LavaRiseLevelId) => void;
  onPreviewPersonalSector: (sectorLevel: number | null, lavaRiseLevel?: LavaRiseLevelId) => void;
  onContinueSaved: () => void;
  onReturnToMenu: () => void;
  onReturnToLevelSelect: () => void;
  onUiHover: () => void;
  onUiClick: () => void;
  onResume: () => void;
  onContinue: () => void;
  onRestart: () => void;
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
  onToggleInvertY: () => void;
  onToggleCameraSmoothing: () => void;
  onQualityChange: (preset: QualityPreset) => void;
  onUpdateGraphicsSettings: (patch: Partial<GraphicsUserSettings>) => void;
  onResetGraphicsDefaults: () => void;
  onRainChange: (intensity: number) => void;
}

export const GameModals = memo(function GameModals({
  hud,
  initialMenuView,
  onStartLevel,
  onStartPersonalSector,
  onPreviewPersonalSector,
  onContinueSaved,
  onReturnToMenu,
  onReturnToLevelSelect,
  onUiHover,
  onUiClick,
  onResume,
  onContinue,
  onRestart,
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
  onToggleInvertY,
  onToggleCameraSmoothing,
  onQualityChange,
  onUpdateGraphicsSettings,
  onResetGraphicsDefaults,
  onRainChange,
}: GameModalsProps) {
  const lastActionRef = useRef(0);
  const [pauseTab, setPauseTab] = useState<'GRAPHICS' | 'AUDIO'>('GRAPHICS');
  const runGuarded = (fn: () => void) => {
    const now = performance.now();
    if (now - lastActionRef.current < 220) return;
    lastActionRef.current = now;
    fn();
  };

  if (hud.state === GameState.PLAYING) {
    return null;
  }

  // READY STATE: Immersive 3D Cyberpunk Start Game Menu & Level Select Screen
  if (hud.state === GameState.READY) {
    return (
      <StartGameMenu
        hud={hud}
        initialMenuView={initialMenuView}
        onStartLevel={(level) => runGuarded(() => onStartLevel(level))}
        onStartPersonalSector={(sectorLevel, lavaRiseLevel) =>
          runGuarded(() => onStartPersonalSector(sectorLevel, lavaRiseLevel))
        }
        onPreviewPersonalSector={onPreviewPersonalSector}
        onContinueSaved={() => runGuarded(onContinueSaved)}
        onUiHover={onUiHover}
        onUiClick={onUiClick}
        onToggleMute={onToggleMute}
        onVolumeChange={onVolumeChange}
        onToggleMusic={onToggleMusic}
        onToggleSfx={onToggleSfx}
        onMusicVolumeChange={onMusicVolumeChange}
        onSfxVolumeChange={onSfxVolumeChange}
        onMusicTrackChange={onMusicTrackChange}
        onZoomChange={onZoomChange}
        onMouseSensitivityChange={onMouseSensitivityChange}
        onTouchSensitivityChange={onTouchSensitivityChange}
        onToggleInvertY={onToggleInvertY}
        onToggleCameraSmoothing={onToggleCameraSmoothing}
        onQualityChange={onQualityChange}
        onUpdateGraphicsSettings={onUpdateGraphicsSettings}
        onResetGraphicsDefaults={onResetGraphicsDefaults}
        onRainChange={onRainChange}
      />
    );
  }

  // PAUSED MODAL
  if (hud.state === GameState.PAUSED) {
    const isPersonal = hud.gameMode === GameMode.PERSONAL_SECTOR;
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
        style={{ backgroundColor: 'rgba(4, 7, 22, 0.72)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
      >
        <div
          className="chamfer-panel w-full max-w-md max-h-[92vh] flex flex-col p-4 sm:p-5 text-center"
          style={{
            background: 'rgba(9, 14, 42, 0.96)',
            border: '2px solid rgba(0, 229, 255, 0.72)',
            boxShadow: '0 0 36px rgba(0, 229, 255, 0.28)',
          }}
        >
          <div className="shrink-0">
            <div className="font-arcade text-xs font-bold tracking-[0.22em] text-cyan-400">
              {hud.lavaTelemetry?.active
                ? `LAVA RISE · LVL 0${hud.lavaTelemetry.lavaLevelId} (${hud.lavaTelemetry.lavaLevelName})`
                : isPersonal
                ? `PERSONAL SECTOR · LVL 0${hud.level} (${hud.personalSectorTitle})`
                : `LEVEL ${hud.level}`}
            </div>
            <h2
              id="pause-title"
              className="font-arcade text-2xl sm:text-3xl font-bold tracking-wider text-white mt-0.5"
            >
              PAUSED
            </h2>

            {/* Compact Pause Settings Tab Switcher (keeps RESUME + actions always visible above the fold) */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="pause-tab-graphics"
                onClick={() => setPauseTab('GRAPHICS')}
                className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                  pauseTab === 'GRAPHICS'
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                    : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
                }`}
              >
                GRAPHICS &amp; PERF
              </button>
              <button
                type="button"
                data-testid="pause-tab-audio"
                onClick={() => setPauseTab('AUDIO')}
                className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                  pauseTab === 'AUDIO'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
                }`}
              >
                AUDIO &amp; CAMERA
              </button>
            </div>
          </div>

          {/* Scrollable Tabbed Pause Settings Deck (action buttons stay pinned below!) */}
          <div className="mt-2.5 p-3 rounded-md bg-slate-950/75 border border-cyan-500/25 space-y-2.5 flex-1 min-h-0 overflow-y-auto">
            {pauseTab === 'AUDIO' && (
            <>
            {/* Soundtrack Theme Selector + Music Status Indicator */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-arcade text-xs font-bold tracking-wider text-amber-300">
                  SOUNDTRACK
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className="font-mono-num text-[10px] text-amber-200/90"
                    data-testid="pause-track-value"
                  >
                    {getMusicTrackConfig(hud.musicTrack).label}
                  </span>
                  <span
                    data-testid="pause-music-status"
                    className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border ${
                      hud.musicStatus === 'PLAYING'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                        : hud.musicStatus === 'PAUSED'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/70'
                        : 'bg-rose-500/20 text-rose-300 border-rose-400/60'
                    }`}
                  >
                    {hud.musicStatus}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {BGM_TRACK_LIST.map((opt) => {
                  const selected = hud.musicTrack === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pause-track-${opt.id.toLowerCase()}`}
                      onClick={() => onMusicTrackChange(opt.id)}
                      className={`py-1.5 px-1.5 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer truncate ${
                        selected
                          ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                          : 'bg-slate-900/90 text-slate-300 border-purple-500/35 hover:text-white hover:border-amber-400/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Music Toggle + Volume */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-arcade text-xs font-bold tracking-wider text-purple-300">
                  MUSIC
                </span>
                <button
                  type="button"
                  data-testid="pause-music-toggle"
                  onClick={onToggleMusic}
                  className={`px-2 py-0.5 rounded-sm font-arcade text-[10px] font-bold tracking-wider border cursor-pointer ${
                    hud.musicEnabled && !hud.muted
                      ? 'bg-purple-500/30 text-purple-200 border-purple-400/75'
                      : 'bg-slate-900 text-slate-400 border-slate-600/60'
                  }`}
                >
                  {hud.musicEnabled && !hud.muted ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  aria-label="Pause music volume"
                  data-testid="pause-music-volume"
                  min={0}
                  max={100}
                  value={hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}
                  onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                  className="neon-slider w-full"
                />
                <span
                  className="font-mono-num text-xs text-purple-200 w-10 text-right"
                  data-testid="pause-music-value"
                >
                  {hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}%
                </span>
              </div>
            </div>

            {/* SFX Toggle + Volume */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-arcade text-xs font-bold tracking-wider text-cyan-300">
                  SOUND FX
                </span>
                <button
                  type="button"
                  data-testid="pause-sfx-toggle"
                  onClick={onToggleSfx}
                  className={`px-2 py-0.5 rounded-sm font-arcade text-[10px] font-bold tracking-wider border cursor-pointer ${
                    hud.sfxEnabled && !hud.muted
                      ? 'bg-cyan-500/30 text-cyan-200 border-cyan-400/75'
                      : 'bg-slate-900 text-slate-400 border-slate-600/60'
                  }`}
                >
                  {hud.sfxEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  aria-label="Pause SFX volume"
                  data-testid="pause-sfx-volume"
                  min={0}
                  max={100}
                  value={hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}
                  onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
                  className="neon-slider w-full"
                />
                <span
                  className="font-mono-num text-xs text-cyan-200 w-10 text-right"
                  data-testid="pause-sfx-value"
                >
                  {hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}%
                </span>
              </div>
            </div>

            {/* Master Volume + Mute */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                  MASTER VOLUME
                </span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                >
                  {hud.muted ? 'Unmute' : 'Mute'}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <VolumeIcon muted={hud.muted || hud.volume === 0} className="w-4 h-4 text-cyan-300 shrink-0" />
                <input
                  type="range"
                  aria-label="Master audio volume"
                  min={0}
                  max={100}
                  value={hud.muted ? 0 : Math.round(hud.volume * 100)}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  className="neon-slider w-full"
                />
                <span className="font-mono-num text-xs text-slate-200 w-10 text-right">
                  {hud.muted ? 0 : Math.round(hud.volume * 100)}%
                </span>
              </div>
            </div>

            <div className="h-px bg-cyan-500/20" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                  CAMERA ZOOM
                </span>
                <button
                  type="button"
                  onClick={() => onZoomChange(CAMERA_DEFAULT_ZOOM)}
                  className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-arcade text-[10px] text-slate-400 shrink-0">NEAR</span>
                <input
                  type="range"
                  aria-label="Camera zoom distance"
                  data-testid="pause-zoom-slider"
                  min={Math.round(CAMERA_MIN_ZOOM * 100)}
                  max={Math.round(CAMERA_MAX_ZOOM * 100)}
                  value={Math.round(hud.cameraZoom * 100)}
                  onChange={(e) => onZoomChange(Number(e.target.value) / 100)}
                  className="neon-slider w-full"
                />
                <span className="font-mono-num text-xs text-cyan-300 w-10 text-right" data-testid="pause-zoom-value">
                  {Math.round(hud.cameraZoom * 100)}%
                </span>
              </div>
            </div>

            {/* PC Mouse Camera & Pointer Lock Settings */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                  MOUSE SENSITIVITY
                </span>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="pause-pointer-lock-status"
                    className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border ${
                      hud.isTouchDevice
                        ? 'bg-slate-900 text-slate-400 border-slate-600/60'
                        : hud.pointerLocked
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                        : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/60'
                    }`}
                  >
                    {hud.isTouchDevice
                      ? 'TOUCH'
                      : hud.pointerLocked
                      ? 'LOCKED'
                      : 'UNLOCKED'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onMouseSensitivityChange(CAMERA_DEFAULT_MOUSE_SENSITIVITY)}
                    className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  aria-label="Pause mouse sensitivity"
                  data-testid="pause-sensitivity-slider"
                  min={Math.round(CAMERA_MIN_MOUSE_SENSITIVITY * 100)}
                  max={Math.round(CAMERA_MAX_MOUSE_SENSITIVITY * 100)}
                  value={Math.round(hud.mouseSensitivity * 100)}
                  onChange={(e) => onMouseSensitivityChange(Number(e.target.value) / 100)}
                  className="neon-slider w-full"
                />
                <span
                  className="font-mono-num text-xs text-cyan-300 w-10 text-right"
                  data-testid="pause-sensitivity-value"
                >
                  {Math.round(hud.mouseSensitivity * 100)}%
                </span>
              </div>

              {/* Mobile / Touch Camera Drag Sensitivity */}
              <div className="mt-2.5 pt-2 border-t border-cyan-500/15">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                      TOUCH CAMERA SENSITIVITY
                    </span>
                    {hud.isTouchDevice && (
                      <span className="px-1.5 py-0.5 rounded-sm font-arcade text-[8.5px] font-bold tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/70">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="pause-touch-sensitivity-reset"
                    onClick={() => onTouchSensitivityChange(CAMERA_DEFAULT_TOUCH_SENSITIVITY)}
                    className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    aria-label="Pause touch camera sensitivity"
                    data-testid="pause-touch-sensitivity-slider"
                    min={Math.round(CAMERA_MIN_TOUCH_SENSITIVITY * 100)}
                    max={Math.round(CAMERA_MAX_TOUCH_SENSITIVITY * 100)}
                    step={5}
                    value={Math.round(hud.touchSensitivity * 100)}
                    onChange={(e) => onTouchSensitivityChange(Number(e.target.value) / 100)}
                    className="neon-slider w-full"
                  />
                  <span
                    className="font-mono-num text-xs text-emerald-300 w-10 text-right"
                    data-testid="pause-touch-sensitivity-value"
                  >
                    {Math.round(hud.touchSensitivity * 100)}%
                  </span>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="pause-invert-y-toggle"
                  onClick={onToggleInvertY}
                  className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                    hud.invertYAxis
                      ? 'bg-purple-500/35 text-purple-100 border-purple-400/80'
                      : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                  }`}
                >
                  INVERT Y: {hud.invertYAxis ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  data-testid="pause-cam-smooth-toggle"
                  onClick={onToggleCameraSmoothing}
                  className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                    hud.cameraSmoothing
                      ? 'bg-cyan-500/30 text-cyan-100 border-cyan-400/80'
                      : 'bg-slate-900/90 text-slate-300 border-cyan-500/30 hover:text-white'
                  }`}
                >
                  SMOOTH: {hud.cameraSmoothing ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            </>
            )}

            {pauseTab === 'GRAPHICS' && (
            <>
            <GraphicsSettingsSection
              settings={hud.graphicsSettings}
              telemetry={hud.performanceTelemetry}
              compact
              testIdPrefix="pause"
              onUpdate={onUpdateGraphicsSettings}
              onResetDefaults={onResetGraphicsDefaults}
              onUiHover={onUiHover}
            />

            <div className="h-px bg-cyan-500/20" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                  CYBERPUNK RAIN
                </span>
                <span
                  className="font-mono-num text-[11px] text-sky-300"
                  data-testid="pause-rain-value"
                >
                  {hud.rainIntensity <= 0.05
                    ? 'OFF'
                    : hud.rainIntensity >= 0.85
                    ? 'HEAVY'
                    : 'LIGHT'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 0, label: 'OFF', testId: 'pause-rain-off' },
                    { value: 0.5, label: 'LIGHT', testId: 'pause-rain-light' },
                    { value: 1, label: 'HEAVY', testId: 'pause-rain-heavy' },
                  ] as const
                ).map((opt) => {
                  const selected = Math.abs(hud.rainIntensity - opt.value) < 0.2;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      data-testid={opt.testId}
                      onClick={() => onRainChange(opt.value)}
                      className={`py-1.5 font-arcade text-xs font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-sky-400 text-slate-950 border-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.4)]'
                          : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white hover:border-sky-400/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            </>
            )}
          </div>

          <div className="mt-3 pt-2 border-t border-cyan-500/20 flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => runGuarded(onResume)}
              className="chamfer-panel w-full py-2.5 font-arcade text-sm sm:text-base font-bold tracking-[0.14em] text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-transform active:scale-95 cursor-pointer"
            >
              RESUME
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="btn-restart-level"
                onClick={() => runGuarded(onRestart)}
                className="chamfer-panel w-full py-2 font-arcade text-[11px] font-bold tracking-[0.12em] text-cyan-200 bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/40 transition-transform active:scale-95 cursor-pointer"
              >
                {isPersonal ? 'RESTART LEVEL' : 'RESTART RUN'}
              </button>
              <button
                type="button"
                data-testid="btn-return-sector-select"
                onClick={() => runGuarded(onReturnToLevelSelect)}
                className="chamfer-panel w-full py-2 font-arcade text-[11px] font-bold tracking-[0.12em] text-fuchsia-200 bg-slate-950/90 hover:bg-slate-900 border border-fuchsia-500/45 transition-transform active:scale-95 cursor-pointer"
              >
                LEVEL SELECT
              </button>
            </div>
            <button
              type="button"
              data-testid="btn-return-menu"
              onClick={() => runGuarded(onReturnToMenu)}
              className="chamfer-panel w-full py-1.5 font-arcade text-[11px] font-bold tracking-[0.14em] text-slate-300 bg-slate-950/90 hover:bg-slate-900 border border-slate-700 transition-transform active:scale-95 cursor-pointer"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  // LEVEL COMPLETE MODAL
  if (hud.state === GameState.LEVEL_COMPLETE && hud.levelSummary) {
    const s = hud.levelSummary;
    const isPersonal = s.gameMode === GameMode.PERSONAL_SECTOR;
    const isLavaRise = s.personalSectorId === PersonalSectorId.LAVA_RISE;
    const hasNextLavaLevel = Boolean(isLavaRise && s.hasNextLavaLevel);
    const hasNextPersonalSector =
      hasNextLavaLevel || (isPersonal && !isLavaRise && s.levelCleared < TOTAL_PERSONAL_SECTORS);
    const lavaLevelNum = s.lavaLevelId ?? 1;
    const lavaLevelLabel = s.lavaLevelName ?? 'ESCAPE';

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
        style={{ backgroundColor: 'rgba(4, 7, 22, 0.74)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="level-complete-title"
      >
        <div
          className="chamfer-panel w-full max-w-md p-6 sm:p-8 text-center"
          style={{
            background: isLavaRise ? 'rgba(20, 11, 14, 0.97)' : 'rgba(10, 14, 44, 0.97)',
            border: isLavaRise
              ? '2px solid rgba(250, 204, 21, 0.9)'
              : '2px solid rgba(0, 245, 212, 0.85)',
            boxShadow: isLavaRise
              ? '0 0 42px rgba(255, 87, 34, 0.36)'
              : '0 0 42px rgba(0, 245, 212, 0.3)',
          }}
        >
          <div
            className={`font-arcade text-xs font-bold tracking-[0.24em] ${
              isLavaRise ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {isLavaRise
              ? `LAVA RISE · LVL 0${lavaLevelNum} ${lavaLevelLabel}`
              : isPersonal
              ? `PERSONAL SECTOR CLEARED · ${s.sectorTitle}`
              : 'SECTOR SURVIVED'}
          </div>
          <h2
            id="level-complete-title"
            className="font-arcade text-3xl sm:text-4xl font-bold tracking-wider text-white mt-1"
          >
            {isLavaRise
              ? 'YOU SURVIVED!'
              : isPersonal
              ? `${s.sectorTitle} COMPLETE`
              : `LEVEL ${s.levelCleared} COMPLETE`}
          </h2>
          {isLavaRise ? (
            <div className="mt-1.5 font-mono-num text-xs text-orange-200">
              LEVEL 0{lavaLevelNum} ({lavaLevelLabel}) CLEARED · SURVIVED{' '}
              {s.survivalTimeSeconds ?? 120}s · +{s.xpEarned ?? 0} XP (2X JUMP LV.
              {s.doubleJumpLevel ?? 1} {s.doubleJumpTitle ?? 'INITIATE'})
            </div>
          ) : (
            isPersonal &&
            s.completionTimeSeconds !== undefined && (
              <div className="mt-1 font-mono-num text-xs text-cyan-200">
                Survival Time: <strong>{s.completionTimeSeconds}s</strong>
                {s.bestSectorScore !== undefined
                  ? ` · Best: ${s.bestSectorScore.toLocaleString()}`
                  : ''}
              </div>
            )
          )}

          {isLavaRise ? (
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-slate-950/80 border border-orange-500/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-orange-300">
                  SURVIVAL TIME
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1"
                  data-testid="victory-survival-time"
                >
                  {s.survivalTimeSeconds ?? 120}s
                </div>
                <div className="font-mono-num text-[10px] text-emerald-300 mt-0.5">
                  02:00 complete
                </div>
              </div>

              <div className="p-3 bg-slate-950/80 border border-amber-400/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-amber-300">
                  PEAK HEIGHT
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-amber-300 mt-1"
                  data-testid="victory-peak-height"
                >
                  {s.highestHeightReached ?? 0}m
                </div>
                <div className="font-mono-num text-[10px] text-cyan-300 mt-0.5">
                  2X LV.{s.doubleJumpLevel ?? 1} · +{s.xpEarned ?? 0}XP
                </div>
              </div>

              <div className="p-3 bg-slate-950/80 border border-cyan-500/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-cyan-300">SCORE</div>
                <div className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1">
                  {s.totalScore.toLocaleString()}
                </div>
                <div className="font-mono-num text-[10px] text-emerald-300 mt-0.5">
                  +{s.survivalBonus} bonus
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-slate-950/75 border border-cyan-500/25 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-cyan-300">SCORE</div>
                <div className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1">
                  {s.totalScore.toLocaleString()}
                </div>
                <div className="font-mono-num text-[11px] text-emerald-300 mt-0.5">
                  +{s.survivalBonus} bonus
                </div>
              </div>

              <div className="p-3 bg-slate-950/75 border border-amber-400/25 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-amber-300">COINS</div>
                <div className="flex items-center justify-center gap-1 mt-1">
                  <CoinIcon className="w-4 h-4" />
                  <span className="font-mono-num text-lg sm:text-xl font-extrabold text-amber-300">
                    {s.totalCoins}
                  </span>
                </div>
                <div className="font-mono-num text-[11px] text-slate-300 mt-0.5">
                  +{s.levelCoins} this lvl
                </div>
              </div>

              <div className="p-3 bg-slate-950/75 border border-rose-400/25 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-rose-300">HP LEFT</div>
                <div className="flex items-center justify-center gap-1 mt-1">
                  <HeartIcon className="w-4 h-4" />
                  <span className="font-mono-num text-lg sm:text-xl font-extrabold text-white">
                    {s.remainingHp}
                  </span>
                </div>
                <div className="font-mono-num text-[11px] text-emerald-300 mt-0.5">Next: 100 HP</div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            {(!isPersonal || hasNextPersonalSector) && (
              <button
                type="button"
                data-testid="btn-next-level"
                data-start="true"
                onClick={() => runGuarded(onContinue)}
                className="chamfer-panel w-full py-3.5 font-arcade text-base sm:text-lg font-bold tracking-[0.14em] text-slate-950 bg-emerald-400 hover:bg-emerald-300 transition-transform active:scale-95 cursor-pointer"
              >
                {hasNextLavaLevel
                  ? `NEXT LAVA LEVEL (LVL 0${lavaLevelNum + 1}) ▸`
                  : isPersonal
                  ? `NEXT LEVEL (SECTOR 0${s.levelCleared + 1}) ▸`
                  : `CONTINUE TO LEVEL ${s.levelCleared + 1}`}
              </button>
            )}

            <button
              type="button"
              data-testid="btn-restart-level"
              onClick={() => runGuarded(onRestart)}
              className="chamfer-panel w-full py-2.5 font-arcade text-xs sm:text-sm font-bold tracking-[0.14em] text-cyan-200 bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer"
            >
              RESTART LEVEL
            </button>

            <button
              type="button"
              data-testid="btn-return-sector-select"
              onClick={() => runGuarded(onReturnToLevelSelect)}
              className="chamfer-panel w-full py-2.5 font-arcade text-xs font-bold tracking-[0.14em] text-fuchsia-200 bg-slate-950/90 hover:bg-slate-900 border border-fuchsia-500/45 transition-transform active:scale-95 cursor-pointer"
            >
              RETURN TO LEVEL SELECT
            </button>

            <button
              type="button"
              data-testid="btn-return-menu"
              onClick={() => runGuarded(onReturnToMenu)}
              className="chamfer-panel w-full py-2 font-arcade text-xs font-bold tracking-[0.14em] text-slate-300 bg-slate-950/90 hover:bg-slate-900 border border-slate-700 transition-transform active:scale-95 cursor-pointer"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  // GAME OVER MODAL
  if (hud.state === GameState.GAME_OVER && hud.gameOverSummary) {
    const g = hud.gameOverSummary;
    const isPersonal = g.gameMode === GameMode.PERSONAL_SECTOR;
    const isLavaRise = g.personalSectorId === PersonalSectorId.LAVA_RISE;

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
        style={{ backgroundColor: 'rgba(10, 4, 18, 0.78)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-title"
      >
        <div
          className="chamfer-panel w-full max-w-md p-6 sm:p-8 text-center"
          style={{
            background: isLavaRise ? 'rgba(24, 9, 10, 0.97)' : 'rgba(14, 9, 34, 0.97)',
            border: isLavaRise
              ? '2px solid rgba(255, 87, 34, 0.92)'
              : '2px solid rgba(255, 46, 99, 0.85)',
          }}
        >
          <div
            className={`font-arcade text-xs font-bold tracking-[0.24em] ${
              isLavaRise ? 'text-orange-400' : 'text-rose-400'
            }`}
          >
            {isLavaRise
              ? `LAVA RISE · LVL 0${g.lavaLevelId ?? 1} ${g.lavaLevelName ?? 'ESCAPE'}`
              : g.isNewBest
              ? 'NEW HIGH SCORE'
              : isPersonal && g.sectorTitle
              ? `PERSONAL SECTOR · ${g.sectorTitle}`
              : 'SIGNAL LOST'}
          </div>
          <h2
            id="gameover-title"
            className="font-arcade text-3xl sm:text-4xl font-bold tracking-wider text-white mt-1"
          >
            {isLavaRise ? 'ELIMINATED' : 'GAME OVER'}
          </h2>
          {isLavaRise ? (
            <div className="mt-1.5 font-arcade text-xs sm:text-sm font-bold tracking-wider text-orange-300">
              THE LAVA CAUGHT YOU · +{g.xpEarned ?? 0} XP EARNED (2X JUMP LV.{g.doubleJumpLevel ?? 1})
            </div>
          ) : (
            isPersonal &&
            g.stageReached && (
              <div className="mt-1 font-mono-num text-xs text-cyan-200">{g.stageReached}</div>
            )
          )}

          {isLavaRise ? (
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-slate-950/80 border border-orange-500/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-orange-300">
                  SURVIVAL TIME
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1"
                  data-testid="gameover-survival-time"
                >
                  {g.survivalTimeSeconds ?? 0}s
                </div>
                <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">of 120s</div>
              </div>

              <div className="p-3 bg-slate-950/80 border border-amber-400/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-amber-300">
                  PEAK HEIGHT
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-amber-300 mt-1"
                  data-testid="gameover-peak-height"
                >
                  {g.highestHeightReached ?? 0}m
                </div>
                <div className="font-mono-num text-[10px] text-cyan-300 mt-0.5">
                  2X LV.{g.doubleJumpLevel ?? 1} · {g.doubleJumpTitle ?? 'INITIATE'}
                </div>
              </div>

              <div className="p-3 bg-slate-950/80 border border-rose-500/35 rounded">
                <div className="font-arcade text-[9px] tracking-widest text-rose-300">SCORE</div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1"
                  data-testid="gameover-score"
                >
                  {g.finalScore.toLocaleString()}
                </div>
                <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
                  Best {g.bestScore.toLocaleString()}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-slate-950/75 border border-rose-500/30 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-rose-300">
                  FINAL SCORE
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-white mt-1"
                  data-testid="gameover-score"
                >
                  {g.finalScore.toLocaleString()}
                </div>
                <div className="font-mono-num text-[11px] text-slate-400 mt-0.5">
                  Best {g.bestScore.toLocaleString()}
                </div>
              </div>

              <div className="p-3 bg-slate-950/75 border border-purple-500/30 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-purple-300">
                  {isPersonal ? 'SECTOR LVL' : 'HIGHEST LVL'}
                </div>
                <div
                  className="font-mono-num text-lg sm:text-xl font-extrabold text-purple-200 mt-1"
                  data-testid="gameover-level"
                >
                  0{g.highestLevel}
                </div>
                <div className="font-mono-num text-[11px] text-slate-400 mt-0.5">
                  {isPersonal ? g.sectorTitle : 'reached'}
                </div>
              </div>

              <div className="p-3 bg-slate-950/75 border border-amber-400/30 rounded">
                <div className="font-arcade text-[10px] tracking-widest text-amber-300">COINS</div>
                <div className="flex items-center justify-center gap-1 mt-1">
                  <CoinIcon className="w-4 h-4" />
                  <span
                    className="font-mono-num text-lg sm:text-xl font-extrabold text-amber-300"
                    data-testid="gameover-coins"
                  >
                    {g.totalCoins}
                  </span>
                </div>
                <div className="font-mono-num text-[11px] text-slate-400 mt-0.5">collected</div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              data-testid="btn-restart-level"
              data-start="true"
              onClick={() => runGuarded(onRestart)}
              className="chamfer-panel w-full py-3.5 font-arcade text-base sm:text-lg font-bold tracking-[0.14em] text-white bg-rose-600 hover:bg-rose-500 transition-transform active:scale-95 cursor-pointer"
            >
              {isPersonal ? 'RESTART LEVEL' : 'PLAY AGAIN'}
            </button>
            <button
              type="button"
              data-testid="btn-return-sector-select"
              onClick={() => runGuarded(onReturnToLevelSelect)}
              className="chamfer-panel w-full py-2.5 font-arcade text-xs font-bold tracking-[0.14em] text-fuchsia-200 bg-slate-950/90 hover:bg-slate-900 border border-fuchsia-500/45 transition-transform active:scale-95 cursor-pointer"
            >
              RETURN TO LEVEL SELECT
            </button>
            <button
              type="button"
              data-testid="btn-return-menu"
              onClick={() => runGuarded(onReturnToMenu)}
              className="chamfer-panel w-full py-2 font-arcade text-xs font-bold tracking-[0.14em] text-cyan-200 bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/40 transition-transform active:scale-95 cursor-pointer"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
});
