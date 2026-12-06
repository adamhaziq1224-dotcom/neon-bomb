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
import {
  BOMB_SPECS,
  POWERUP_ORDER,
  POWERUP_SPECS,
  SIX_CYBERPUNK_SECTORS,
} from '../game/config';
import {
  clampLavaRiseLevelId,
  computeDoubleJumpStats,
  getLavaRiseLevelConfig,
  LAVA_RISE_LEVELS,
} from '../game/lavaRiseLevels';
import {
  getSelectableLevelCatalog,
  isLevelUnlocked,
  isPersonalSectorUnlocked,
  LevelMissionBrief,
  PERSONAL_SECTOR_CATALOG,
  PersonalSectorConfig,
  TOTAL_PERSONAL_SECTORS,
} from '../game/levelManager';
import { GraphicsUserSettings } from '../game/performanceManager';
import {
  BombType,
  HudSnapshot,
  LavaRiseLevelId,
  MusicTrack,
  PersonalSectorId,
  QualityPreset,
} from '../game/types';
import { GraphicsSettingsSection } from './GraphicsSettingsSection';
import { CoinIcon, NeonBombTitleLogo, PowerUpIcon, VolumeIcon } from './Icons';

export type StartMenuSubView =
  | 'MAIN'
  | 'MODE_SELECT'
  | 'PERSONAL_SECTOR_SELECT'
  | 'LEVEL_SELECT'
  | 'SETTINGS'
  | 'HOW_TO_PLAY'
  | 'CREDITS';

interface StartGameMenuProps {
  hud: HudSnapshot;
  initialMenuView?: StartMenuSubView;
  onStartLevel: (level: number) => void;
  onStartPersonalSector: (sectorLevel: number, lavaRiseLevel?: LavaRiseLevelId) => void;
  onPreviewPersonalSector: (sectorLevel: number | null, lavaRiseLevel?: LavaRiseLevelId) => void;
  onContinueSaved: () => void;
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
  onUiHover: () => void;
  onUiClick: () => void;
}

const LEVEL_CATALOG: readonly LevelMissionBrief[] = getSelectableLevelCatalog();
const PERSONAL_SECTOR_LIST: readonly PersonalSectorConfig[] = PERSONAL_SECTOR_CATALOG;
const BOMB_LIST: readonly BombType[] = [
  BombType.STANDARD,
  BombType.FAST,
  BombType.HEAVY,
  BombType.TOXIC,
  BombType.MEGA,
];

export const StartGameMenu = memo(function StartGameMenu({
  hud,
  initialMenuView = 'MAIN',
  onStartLevel,
  onStartPersonalSector,
  onPreviewPersonalSector,
  onContinueSaved,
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
  onUiHover,
  onUiClick,
}: StartGameMenuProps) {
  const [menuView, setMenuView] = useState<StartMenuSubView>(initialMenuView);
  const [selectedLevel, setSelectedLevel] = useState<number>(() =>
    Math.max(1, Math.min(8, hud.lastPlayedLevel || hud.unlockedLevel || 1))
  );
  const [selectedSectorLevel, setSelectedSectorLevel] = useState<number>(() =>
    Math.max(
      1,
      Math.min(
        TOTAL_PERSONAL_SECTORS,
        hud.personalSectorProgress?.lastSelectedSectorLevel ||
          hud.personalSectorProgress?.unlockedSectorLevel ||
          1
      )
    )
  );
  const [selectedLavaLevel, setSelectedLavaLevel] = useState<LavaRiseLevelId>(() =>
    clampLavaRiseLevelId(hud.personalSectorProgress?.selectedLavaRiseLevel ?? 1)
  );

  // Sync menuView if parent requests a specific view (e.g. RETURN TO LEVEL SELECT)
  useEffect(() => {
    setMenuView(initialMenuView);
  }, [initialMenuView]);

  // Keep selected Coliseum level in sync when unlocked progress updates
  useEffect(() => {
    const target = Math.max(1, Math.min(hud.unlockedLevel, hud.lastPlayedLevel || hud.unlockedLevel));
    setSelectedLevel(target);
  }, [hud.unlockedLevel, hud.lastPlayedLevel]);

  // Keep selected Lava Rise level synced with saved progress
  useEffect(() => {
    if (hud.personalSectorProgress?.selectedLavaRiseLevel) {
      setSelectedLavaLevel(
        clampLavaRiseLevelId(hud.personalSectorProgress.selectedLavaRiseLevel)
      );
    }
  }, [hud.personalSectorProgress?.selectedLavaRiseLevel]);

  // Trigger live 3D isolated sector background preview whenever PERSONAL_SECTOR_SELECT is active
  useEffect(() => {
    if (menuView === 'PERSONAL_SECTOR_SELECT') {
      onPreviewPersonalSector(
        selectedSectorLevel,
        selectedSectorLevel === 4 ? selectedLavaLevel : undefined
      );
    } else {
      onPreviewPersonalSector(null);
    }
  }, [menuView, selectedSectorLevel, selectedLavaLevel, onPreviewPersonalSector]);

  // Escape key returns from sub-views to Main Menu
  useEffect(() => {
    if (menuView === 'MAIN') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onUiClick();
        setMenuView('MAIN');
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [menuView, onUiClick]);

  const hasSavedProgress =
    hud.hasSavedProgress || hud.unlockedLevel > 1 || hud.bestScore > 0;
  const resumeLevel = Math.max(
    1,
    Math.min(hud.unlockedLevel, hud.lastPlayedLevel || hud.unlockedLevel)
  );
  const activeBrief =
    LEVEL_CATALOG.find((item) => item.level === selectedLevel) ?? LEVEL_CATALOG[0];
  const activeSectorConfig =
    PERSONAL_SECTOR_LIST.find((item) => item.levelNumber === selectedSectorLevel) ??
    PERSONAL_SECTOR_LIST[0];
  const activeSectorStats = hud.personalSectorProgress?.sectors?.[activeSectorConfig.sectorId] ?? {
    sectorId: activeSectorConfig.sectorId,
    levelNumber: activeSectorConfig.levelNumber,
    completed: false,
    bestScore: 0,
    bestTimeSeconds: null,
    deaths: 0,
    attempts: 0,
    checkpointReached: false,
  };
  const unlockedSectorLevel = hud.personalSectorProgress?.unlockedSectorLevel ?? 1;
  const isSelectedSectorUnlocked = isPersonalSectorUnlocked(
    activeSectorConfig.levelNumber,
    unlockedSectorLevel
  );
  const achievements = hud.personalSectorProgress?.achievements ?? [];
  const unlockedAchievementCount = achievements.filter((a) => a.unlocked).length;
  const isLavaSectorSelected = activeSectorConfig.sectorId === PersonalSectorId.LAVA_RISE;
  const activeLavaLevelConfig = getLavaRiseLevelConfig(selectedLavaLevel);
  const lavaRiseXp = hud.personalSectorProgress?.lavaRiseXp ?? 0;
  const lavaDoubleJumpStats = computeDoubleJumpStats(lavaRiseXp);
  const lavaLevelsProgress = hud.personalSectorProgress?.lavaRiseLevels;

  const switchView = (next: StartMenuSubView) => {
    onUiClick();
    setMenuView(next);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between px-4 py-3 sm:px-8 sm:py-5 pointer-events-auto select-none"
      data-testid="start-game-menu"
      data-menu-view={menuView}
      style={{
        background:
          menuView === 'MAIN'
            ? 'radial-gradient(circle at 64% 48%, rgba(5, 8, 22, 0.08) 0%, rgba(5, 8, 22, 0.56) 62%, rgba(4, 7, 20, 0.86) 100%)'
            : menuView === 'PERSONAL_SECTOR_SELECT'
            ? 'radial-gradient(circle at 75% 42%, rgba(5, 8, 22, 0.14) 0%, rgba(5, 9, 26, 0.64) 55%, rgba(4, 7, 20, 0.92) 100%)'
            : 'radial-gradient(circle at 50% 48%, rgba(6, 10, 28, 0.68) 0%, rgba(4, 7, 20, 0.92) 100%)',
      }}
    >
      {/* TOP BAR: Compact World Telemetry & Quick Audio Controls */}
      <div className="w-full flex items-center justify-between gap-3">
        {/* Left: Player progression & arena/sector telemetry */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm text-cyan-100/90 font-medium drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
          <span className="font-arcade font-bold tracking-wider text-cyan-300">
            {menuView === 'PERSONAL_SECTOR_SELECT'
              ? `PERSONAL SECTOR · ${activeSectorConfig.sectorName}`
              : '338U CYBER COLISEUM'}
          </span>
          <span className="text-cyan-400/50" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-num">
            Sectors <strong className="text-cyan-300">{unlockedSectorLevel}</strong>/{TOTAL_PERSONAL_SECTORS}
          </span>
          <span className="text-cyan-400/50" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-num">
            Coliseum <strong className="text-white">{hud.unlockedLevel}</strong>/8
          </span>
          {hud.bestScore > 0 && (
            <>
              <span className="text-cyan-400/50" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num" data-testid="menu-best-score">
                High Score{' '}
                <strong className="text-amber-300">{hud.bestScore.toLocaleString()}</strong>
              </span>
            </>
          )}
        </div>

        {/* Right: Quick BGM & Mute controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="chamfer-panel flex items-center overflow-hidden"
            style={{
              background: 'rgba(9, 15, 42, 0.92)',
              border:
                hud.musicEnabled && !hud.muted
                  ? '1.5px solid rgba(0, 245, 212, 0.8)'
                  : '1.5px solid rgba(100, 116, 139, 0.6)',
            }}
          >
            <button
              type="button"
              data-testid="ready-music-toggle"
              onMouseEnter={onUiHover}
              onClick={onToggleMusic}
              className="px-3 py-2 flex items-center gap-2 font-arcade text-[10px] sm:text-xs font-bold tracking-wider transition-colors hover:bg-cyan-500/10 cursor-pointer whitespace-nowrap"
            >
              <span className="text-cyan-200">
                BGM: {getMusicTrackConfig(hud.musicTrack).label}
              </span>
              <span
                className={
                  hud.musicEnabled && !hud.muted ? 'text-emerald-300' : 'text-rose-300'
                }
              >
                {hud.musicEnabled && !hud.muted ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              data-testid="ready-music-next"
              aria-label="Switch background song"
              title="Switch background song (Aura / Rave / Infinity)"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                const idx = BGM_TRACK_LIST.findIndex((t) => t.id === hud.musicTrack);
                const next = BGM_TRACK_LIST[(idx + 1) % BGM_TRACK_LIST.length];
                onMusicTrackChange(next.id);
              }}
              className="px-2.5 py-2 border-l border-cyan-500/35 font-arcade text-[10px] sm:text-xs font-bold text-amber-300 hover:text-amber-200 hover:bg-amber-400/15 transition-colors cursor-pointer"
            >
              ▸
            </button>
          </div>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="oct-btn w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-cyan-300 hover:text-white transition-transform active:scale-95 cursor-pointer"
            style={{
              background: 'rgba(10, 16, 44, 0.92)',
              boxShadow: 'inset 0 0 0 1.6px rgba(0, 229, 255, 0.65)',
            }}
          >
            <VolumeIcon muted={hud.muted} className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* CENTER STAGE: Main Title Screen or Active Sub-View */}
      {menuView === 'MAIN' && (
        <div className="flex-1 flex flex-col lg:flex-row items-center lg:items-center justify-center lg:justify-between max-w-6xl w-full mx-auto gap-6 py-2 animate-menu-panel">
          {/* Left / Center Primary Title & Holographic Command Deck */}
          <div className="w-full max-w-md flex flex-col items-center lg:items-start text-center lg:text-left">
            <NeonBombTitleLogo className="w-[300px] sm:w-[430px] h-auto animate-title-glow" />

            <p className="mt-2 text-xs sm:text-sm text-slate-200/90 max-w-md leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              Enter isolated 3D cyberpunk worlds in <strong className="text-cyan-300">Personal Sector</strong> mode or survive the 8-zone <strong className="text-purple-300">Arena Coliseum</strong>. Outrun falling warheads, chain high-speed dodges, and outlast the countdown.
            </p>

            {/* Holographic Main Menu Command Stack */}
            <nav
              aria-label="Main Game Menu"
              className="mt-4 w-full flex flex-col gap-2.5"
            >
              {/* 1. PLAY GAME — Opens Game Mode Selection (Personal Sector vs Arena Survival) */}
              <button
                type="button"
                data-testid="menu-btn-play"
                onMouseEnter={onUiHover}
                onClick={() => switchView('MODE_SELECT')}
                className="chamfer-panel group relative w-full px-6 py-3.5 sm:py-4 flex items-center justify-between font-arcade text-base sm:text-lg font-extrabold tracking-[0.14em] text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-all duration-150 hover:translate-x-1 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                style={{
                  boxShadow:
                    '0 0 26px rgba(0, 229, 255, 0.45), inset 0 0 0 1.5px rgba(255, 255, 255, 0.5)',
                }}
              >
                <span className="flex items-center gap-3">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5 fill-slate-950 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  >
                    <path d="M7 5v14l12-7z" />
                  </svg>
                  <span>PLAY GAME</span>
                </span>
                <span className="font-mono-num text-xs font-bold tracking-wider text-slate-900/85">
                  SELECT MODE ▸
                </span>
              </button>

              {/* 2. PERSONAL SECTOR — Direct quick-access button to the new Personal Sector Level Select */}
              <button
                type="button"
                data-testid="menu-btn-personal-sector"
                onMouseEnter={onUiHover}
                onClick={() => switchView('PERSONAL_SECTOR_SELECT')}
                className="chamfer-panel group w-full px-5 py-3 flex items-center justify-between font-arcade text-sm sm:text-base font-bold tracking-[0.12em] text-fuchsia-200 hover:text-white transition-all duration-150 hover:translate-x-1 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(28, 12, 56, 0.94) 0%, rgba(12, 22, 54, 0.94) 100%)',
                  border: '1.5px solid rgba(217, 70, 239, 0.85)',
                  boxShadow: '0 0 20px rgba(217, 70, 239, 0.25)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="px-1.5 py-0.5 rounded-sm bg-fuchsia-500/30 border border-fuchsia-400/70 text-[10px] font-arcade text-fuchsia-200">
                    NEW MODE
                  </span>
                  <span>PERSONAL SECTOR</span>
                </span>
                <span className="font-mono-num text-xs text-cyan-300">
                  {TOTAL_PERSONAL_SECTORS} WORLDS ▸
                </span>
              </button>

              {/* 3. CONTINUE — Appears conditionally if saved progress exists */}
              {hasSavedProgress && (
                <button
                  type="button"
                  data-testid="menu-btn-continue"
                  data-start="true"
                  onMouseEnter={onUiHover}
                  onClick={onContinueSaved}
                  className="chamfer-panel group w-full px-5 py-2.5 flex items-center justify-between font-arcade text-xs sm:text-sm font-bold tracking-[0.12em] text-emerald-200 hover:text-white transition-all duration-150 hover:translate-x-1 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(6, 38, 46, 0.94) 0%, rgba(10, 22, 48, 0.92) 100%)',
                    border: '1.5px solid rgba(0, 245, 212, 0.82)',
                    boxShadow: '0 0 18px rgba(0, 245, 212, 0.24)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <svg
                      viewBox="0 0 24 24"
                      className="w-4 h-4 text-emerald-300 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13 5l7 7-7 7M5 5l7 7-7 7"
                      />
                    </svg>
                    <span>CONTINUE COLISEUM</span>
                  </span>
                  <span className="font-mono-num text-xs text-emerald-300">
                    LEVEL {resumeLevel} ▸
                  </span>
                </button>
              )}

              {/* 4. SETTINGS */}
              <button
                type="button"
                data-testid="menu-btn-settings"
                onMouseEnter={onUiHover}
                onClick={() => switchView('SETTINGS')}
                className="chamfer-panel group w-full px-5 py-2.5 flex items-center justify-between font-arcade text-xs sm:text-sm font-bold tracking-[0.14em] text-cyan-100 hover:text-white transition-all duration-150 hover:translate-x-1 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                style={{
                  background: 'rgba(9, 15, 42, 0.9)',
                  border: '1.5px solid rgba(56, 189, 248, 0.55)',
                  boxShadow: '0 0 14px rgba(56, 189, 248, 0.14)',
                }}
              >
                <span>SETTINGS</span>
                <span className="font-mono-num text-[11px] text-cyan-300/80 group-hover:text-cyan-200">
                  AUDIO · GRAPHICS ▸
                </span>
              </button>

              {/* 5. HOW TO PLAY & 6. CREDITS */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="menu-btn-howto"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('HOW_TO_PLAY')}
                  className="chamfer-panel group px-4 py-2.5 flex items-center justify-between font-arcade text-xs sm:text-sm font-bold tracking-[0.12em] text-purple-200 hover:text-white transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                  style={{
                    background: 'rgba(12, 14, 44, 0.9)',
                    border: '1.5px solid rgba(168, 85, 247, 0.6)',
                    boxShadow: '0 0 14px rgba(168, 85, 247, 0.16)',
                  }}
                >
                  <span>HOW TO PLAY</span>
                  <span className="text-purple-300 group-hover:translate-x-0.5 transition-transform">
                    ▸
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="menu-btn-credits"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('CREDITS')}
                  className="chamfer-panel group px-4 py-2.5 flex items-center justify-between font-arcade text-xs sm:text-sm font-bold tracking-[0.12em] text-amber-200 hover:text-white transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer whitespace-nowrap"
                  style={{
                    background: 'rgba(12, 14, 44, 0.9)',
                    border: '1.5px solid rgba(245, 158, 11, 0.55)',
                    boxShadow: '0 0 14px rgba(245, 158, 11, 0.14)',
                  }}
                >
                  <span>CREDITS</span>
                  <span className="text-amber-300 group-hover:translate-x-0.5 transition-transform">
                    ▸
                  </span>
                </button>
              </div>
            </nav>
          </div>

          {/* Right Side: Live 3D Arena Viewport Window + Compact Mode Briefing Plaque */}
          <div className="hidden lg:flex flex-col items-end justify-end self-end mb-4 max-w-xs gap-3">
            <div
              className="chamfer-panel p-4 text-right"
              style={{
                background: 'rgba(8, 13, 38, 0.86)',
                border: '1.5px solid rgba(217, 70, 239, 0.55)',
                boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
              }}
            >
              <div className="font-arcade text-[11px] font-bold tracking-[0.18em] text-fuchsia-300">
                PERSONAL SECTOR MODE
              </div>
              <div className="mt-1 font-arcade text-base font-bold text-white">
                1 LEVEL = 1 SECTOR WORLD
              </div>
              <p className="mt-1 text-xs text-slate-300/90 leading-relaxed">
                Experience isolated 3D environments for <strong className="text-cyan-300">Energy Core</strong>,{' '}
                <strong className="text-fuchsia-300">Neon City</strong>,{' '}
                <strong className="text-amber-300">Industrial Zone</strong>, and{' '}
                <strong className="text-orange-400">Lava Rise</strong> with dedicated hazards &amp; checkpoints.
              </p>
              <div className="mt-2 font-mono-num text-[11px] text-emerald-300">
                Achievements: {unlockedAchievementCount}/{achievements.length || 6} Unlocked
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 0: GAME MODE SELECTION SCREEN (MAIN MENU -> GAME MODE SELECTION) */}
      {menuView === 'MODE_SELECT' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-2 overflow-y-auto animate-menu-panel"
          data-testid="menu-mode-select-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-4xl p-5 sm:p-7 my-auto"
            style={{
              background: 'rgba(8, 13, 38, 0.95)',
              border: '2px solid rgba(0, 229, 255, 0.75)',
              boxShadow: '0 0 44px rgba(0, 229, 255, 0.25)',
            }}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-cyan-500/25">
              <div>
                <div className="font-arcade text-xs font-bold tracking-[0.2em] text-cyan-300">
                  DEPLOYMENT ARCHITECTURE
                </div>
                <h2 className="font-arcade text-2xl sm:text-3xl font-extrabold tracking-wider text-white">
                  SELECT GAME MODE
                </h2>
              </div>

              <button
                type="button"
                data-testid="menu-back-btn"
                onMouseEnter={onUiHover}
                onClick={() => switchView('MAIN')}
                className="chamfer-panel px-4 py-2 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              >
                ◂ BACK TO MENU
              </button>
            </div>

            {/* Two Primary Game Mode Cards */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* MODE 1: PERSONAL SECTOR */}
              <div
                data-testid="mode-card-personal-sector"
                onMouseEnter={onUiHover}
                onClick={() => switchView('PERSONAL_SECTOR_SELECT')}
                className="chamfer-panel group p-5 flex flex-col justify-between text-left transition-all duration-150 hover:-translate-y-1 cursor-pointer"
                style={{
                  background:
                    'linear-gradient(160deg, rgba(19, 14, 52, 0.96) 0%, rgba(9, 18, 48, 0.96) 100%)',
                  border: '2px solid rgba(217, 70, 239, 0.85)',
                  boxShadow: '0 0 28px rgba(217, 70, 239, 0.25)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-sm bg-fuchsia-500/25 border border-fuchsia-400/70 font-arcade text-[10px] font-bold tracking-widest text-fuchsia-200">
                      DEDICATED 3D WORLDS
                    </span>
                    <span className="font-mono-num text-xs font-bold text-cyan-300">
                      {TOTAL_PERSONAL_SECTORS} SECTOR LEVELS
                    </span>
                  </div>

                  <h3 className="mt-2.5 font-arcade text-xl sm:text-2xl font-extrabold tracking-wider text-white group-hover:text-fuchsia-200 transition-colors">
                    PERSONAL SECTOR
                  </h3>

                  <p className="mt-1.5 text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                    <strong>One level = one isolated sector world.</strong> Each level transforms the entire 3D arena, floor architecture, lighting, fog, and obstacle system into a standalone cyberpunk environment.
                  </p>

                  {/* Mini 3-sector node strip */}
                  <div className="mt-4 space-y-2">
                    {PERSONAL_SECTOR_LIST.map((sec) => {
                      const st = hud.personalSectorProgress?.sectors?.[sec.sectorId];
                      return (
                        <div
                          key={sec.sectorId}
                          className="px-3 py-2 rounded bg-slate-950/85 border border-slate-800 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: sec.accentColor }}
                            />
                            <span className="font-arcade font-bold text-white">
                              LVL 0{sec.levelNumber} · {sec.sectorName}
                            </span>
                          </div>
                          <span
                            className="font-mono-num text-[11px] font-bold"
                            style={{
                              color: st?.completed
                                ? '#00F5D4'
                                : sec.levelNumber <= unlockedSectorLevel
                                ? sec.accentColor
                                : '#94A3B8',
                            }}
                          >
                            {st?.completed
                              ? 'COMPLETED'
                              : sec.levelNumber <= unlockedSectorLevel
                              ? 'UNLOCKED'
                              : 'LOCKED'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-fuchsia-500/30 flex items-center justify-between">
                  <span className="font-mono-num text-xs text-fuchsia-200">
                    4-Stage Progression &amp; Checkpoints
                  </span>
                  <span className="chamfer-panel px-4 py-2 font-arcade text-xs font-extrabold tracking-wider text-slate-950 bg-fuchsia-400 group-hover:bg-fuchsia-300">
                    SELECT SECTOR ▸
                  </span>
                </div>
              </div>

              {/* MODE 2: ARENA SURVIVAL (CLASSIC MULTI-SECTOR COLISEUM) */}
              <div
                data-testid="mode-card-arena-survival"
                onMouseEnter={onUiHover}
                onClick={() => switchView('LEVEL_SELECT')}
                className="chamfer-panel group p-5 flex flex-col justify-between text-left transition-all duration-150 hover:-translate-y-1 cursor-pointer"
                style={{
                  background:
                    'linear-gradient(160deg, rgba(10, 20, 52, 0.96) 0%, rgba(8, 13, 38, 0.96) 100%)',
                  border: '2px solid rgba(0, 229, 255, 0.78)',
                  boxShadow: '0 0 24px rgba(0, 229, 255, 0.2)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-sm bg-cyan-500/20 border border-cyan-400/60 font-arcade text-[10px] font-bold tracking-widest text-cyan-200">
                      CLASSIC COLISEUM
                    </span>
                    <span className="font-mono-num text-xs font-bold text-cyan-300">
                      8 LEVELS
                    </span>
                  </div>

                  <h3 className="mt-2.5 font-arcade text-xl sm:text-2xl font-extrabold tracking-wider text-white group-hover:text-cyan-200 transition-colors">
                    ARENA SURVIVAL
                  </h3>

                  <p className="mt-1.5 text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                    Survive the full 338-unit multi-sector Cyber Coliseum where all 8 radial hazard zones operate simultaneously under escalating warhead bombardments.
                  </p>

                  <div className="mt-4 p-3 rounded bg-slate-950/85 border border-cyan-500/25 space-y-1.5 text-xs text-slate-300">
                    <div className="flex items-center justify-between">
                      <span>Unlocked Coliseum Level:</span>
                      <strong className="font-mono-num text-cyan-300">
                        Level {hud.unlockedLevel} / 8
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>All-Time High Score:</span>
                      <strong className="font-mono-num text-amber-300">
                        {hud.bestScore.toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Active Sectors per Run:</span>
                      <strong className="font-mono-num text-emerald-300">
                        All 8 Coliseum Districts
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-cyan-500/25 flex items-center justify-between">
                  <span className="font-mono-num text-xs text-cyan-200">
                    60s – 165s Escalating Countdowns
                  </span>
                  <span className="chamfer-panel px-4 py-2 font-arcade text-xs font-extrabold tracking-wider text-slate-950 bg-cyan-400 group-hover:bg-cyan-300">
                    LEVEL SELECT ▸
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 1A: PERSONAL SECTOR LEVEL SELECT & SECTOR PREVIEW SCREEN */}
      {menuView === 'PERSONAL_SECTOR_SELECT' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-1.5 overflow-y-auto animate-menu-panel"
          data-testid="menu-personal-sector-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-6xl p-3 sm:p-4 my-auto max-h-[calc(100vh-116px)] overflow-y-auto"
            style={{
              background: 'rgba(7, 11, 32, 0.94)',
              border: `2px solid ${activeSectorConfig.accentColor}`,
              boxShadow: `0 0 42px ${activeSectorConfig.accentColor}38`,
            }}
          >
            {/* Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-cyan-500/25">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="font-arcade text-[11px] font-bold tracking-[0.2em]"
                    style={{ color: activeSectorConfig.accentColor }}
                  >
                    GAME MODE · PERSONAL SECTOR
                  </span>
                  <span className="px-2 py-0.5 rounded-sm bg-emerald-500/20 border border-emerald-400/60 font-mono-num text-[9px] font-bold text-emerald-300">
                    LIVE 3D SECTOR WORLD PREVIEW ACTIVE
                  </span>
                </div>
                <h2 className="font-arcade text-lg sm:text-xl font-extrabold tracking-wider text-white">
                  LEVEL SELECT — PERSONAL SECTOR
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="personal-sector-mode-btn"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('MODE_SELECT')}
                  className="chamfer-panel px-3 py-1.5 font-arcade text-xs font-bold tracking-wider text-purple-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-purple-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  GAME MODES
                </button>
                <button
                  type="button"
                  data-testid="personal-sector-back-btn"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('MAIN')}
                  className="chamfer-panel px-3 py-1.5 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  ◂ BACK TO MENU
                </button>
              </div>
            </div>

            {/* Connected Cyberpunk Progression Map: [01 ENERGY CORE] ─── [02 NEON CITY] ─── [03 INDUSTRIAL ZONE] ─── [04 LAVA RISE] */}
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 relative">
              {PERSONAL_SECTOR_LIST.map((sec) => {
                const st = hud.personalSectorProgress?.sectors?.[sec.sectorId];
                const unlocked = isPersonalSectorUnlocked(sec.levelNumber, unlockedSectorLevel);
                const isSelected = selectedSectorLevel === sec.levelNumber;
                const isCompleted = Boolean(st?.completed);

                return (
                  <button
                    key={sec.sectorId}
                    type="button"
                    data-testid={`personal-sector-card-${sec.levelNumber}`}
                    onMouseEnter={onUiHover}
                    onClick={() => {
                      onUiClick();
                      setSelectedSectorLevel(sec.levelNumber);
                    }}
                    className="chamfer-panel px-2.5 py-2 text-left transition-all duration-150 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between"
                    style={{
                      background: isSelected
                        ? 'rgba(15, 24, 62, 0.96)'
                        : 'rgba(9, 14, 38, 0.88)',
                      border: isSelected
                        ? `2px solid ${sec.accentColor}`
                        : unlocked
                        ? '1.5px solid rgba(56, 189, 248, 0.42)'
                        : '1.5px solid rgba(100, 116, 139, 0.45)',
                      boxShadow: isSelected ? `0 0 22px ${sec.accentColor}44` : 'none',
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="font-arcade text-[11px] font-extrabold tracking-widest"
                          style={{ color: sec.accentColor }}
                        >
                          LEVEL 0{sec.levelNumber}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-sm font-arcade text-[8px] font-bold tracking-wider border ${
                            isCompleted
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                              : unlocked
                              ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                              : 'bg-amber-500/15 text-amber-300 border-amber-400/50'
                          }`}
                        >
                          {isCompleted ? 'COMPLETED' : unlocked ? 'UNLOCKED' : 'DIRECT DEPLOY'}
                        </span>
                      </div>

                      <div className="mt-1 font-arcade text-sm font-extrabold text-white flex items-baseline justify-between gap-1.5 leading-tight">
                        <span className="truncate">{sec.sectorName.split(' — ')[0]}</span>
                        <span className="font-mono-num text-[11px] text-slate-300 shrink-0">
                          {sec.durationSeconds}s
                        </span>
                      </div>

                      <div
                        className="mt-0.5 text-[10px] font-semibold truncate"
                        style={{ color: sec.secondaryColor }}
                      >
                        {sec.subtitle}
                      </div>
                    </div>

                    <div className="mt-2 pt-1.5 border-t border-slate-800/90 flex items-center justify-between text-[10px] font-mono-num text-slate-300">
                      <span>
                        <strong style={{ color: sec.accentColor }}>{sec.difficulty}</strong>
                      </span>
                      <span>
                        Best:{' '}
                        <strong className="text-amber-300">
                          {(st?.bestScore ?? 0).toLocaleString()}
                        </strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Sector Preview Panel (Visual Preview Image + Environment & Mechanics + Stats & Launch CTA) */}
            <div
              className="mt-2.5 p-3 rounded bg-slate-950/85 border grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch"
              style={{ borderColor: `${activeSectorConfig.accentColor}66` }}
              data-testid="personal-sector-preview-panel"
            >
              {/* Left 5 Cols: Sector Reference Visual Card + Theme Swatches */}
              <div className="lg:col-span-5 flex flex-col justify-between rounded overflow-hidden border border-slate-800 bg-slate-900/90">
                <div className="relative flex-1 min-h-[164px] sm:min-h-[196px] w-full overflow-hidden bg-slate-950">
                  <img
                    src={activeSectorConfig.previewImageUrl}
                    alt={`${activeSectorConfig.sectorName} visual preview`}
                    className="w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(5,8,22,0.12) 0%, rgba(5,8,22,0.38) 60%, rgba(5,8,22,0.92) 100%)',
                    }}
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 rounded-sm font-arcade text-[10px] font-extrabold tracking-widest text-slate-950"
                      style={{ backgroundColor: activeSectorConfig.accentColor }}
                    >
                      LEVEL 0{activeSectorConfig.levelNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-sm bg-slate-950/90 border border-white/20 font-arcade text-[10px] font-bold text-white">
                      {activeSectorConfig.difficulty}
                    </span>
                  </div>
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between">
                    <div>
                      <div className="font-arcade text-base font-extrabold text-white drop-shadow leading-tight">
                        {activeSectorConfig.sectorName}
                      </div>
                      <div
                        className="font-arcade text-[10px] font-bold tracking-wider"
                        style={{ color: activeSectorConfig.secondaryColor }}
                      >
                        {activeSectorConfig.subtitle}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Color Palette & Strict Isolation Tag */}
                <div className="px-2.5 py-2 flex flex-col gap-1 text-[10px] bg-slate-950/90">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-arcade text-[9px] text-slate-400">PALETTE:</span>
                    {activeSectorConfig.paletteLabels.map((label: string) => (
                      <span
                        key={label}
                        className="px-1.5 py-0.5 rounded-sm bg-slate-900 border border-slate-700 text-[9px] font-mono-num text-cyan-200"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                  <div className="text-[9px] text-emerald-300 font-mono-num truncate">
                    ISOLATED 3D WORLD · Excludes: {activeSectorConfig.excludedEnvironments.join(' · ')}
                  </div>
                </div>
              </div>

              {/* Right 7 Cols: Sector Briefing, Environment & Obstacles, Telemetry & ENTER LEVEL */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-2 text-left">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="font-arcade text-sm font-extrabold tracking-wider text-white">
                      SECTOR BRIEFING —{' '}
                      <span style={{ color: activeSectorConfig.accentColor }}>
                        {activeSectorConfig.sectorName}
                      </span>
                    </div>
                    <div className="font-mono-num text-[11px] text-cyan-200">
                      Target: <strong>{activeSectorConfig.durationSeconds}s</strong> ·{' '}
                      {isLavaSectorSelected
                        ? `6 Randomized Towers · Ladders + 2X Jump LV.${lavaDoubleJumpStats.level}`
                        : '4 Stages'}
                    </div>
                  </div>

                  {isLavaSectorSelected ? (
                    <div className="mt-1.5 space-y-2" data-testid="lava-level-selector">
                      {/* 6 Randomized Lava Rise Vertical Parkour Levels Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {LAVA_RISE_LEVELS.map((lvl) => {
                          const prog = lavaLevelsProgress?.[lvl.id];
                          const selected = selectedLavaLevel === lvl.id;
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              data-testid={`lava-level-card-${lvl.id}`}
                              onMouseEnter={onUiHover}
                              onClick={() => {
                                onUiClick();
                                setSelectedLavaLevel(lvl.id);
                              }}
                              className="chamfer-panel px-2 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 cursor-pointer"
                              style={{
                                background: selected
                                  ? 'rgba(34, 18, 12, 0.96)'
                                  : 'rgba(13, 14, 30, 0.88)',
                                border: selected
                                  ? `1.8px solid ${lvl.accentColor}`
                                  : '1.2px solid rgba(148, 163, 184, 0.35)',
                                boxShadow: selected ? `0 0 16px ${lvl.accentColor}44` : 'none',
                              }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="font-arcade text-[10px] font-extrabold tracking-wider"
                                  style={{ color: lvl.accentColor }}
                                >
                                  0{lvl.id} · {lvl.name}
                                </span>
                                {prog?.completed ? (
                                  <span className="px-1 py-0.2 rounded-sm bg-emerald-500/20 border border-emerald-400/70 font-arcade text-[7.5px] font-bold text-emerald-300">
                                    DONE
                                  </span>
                                ) : (
                                  <span className="font-mono-num text-[8px] text-slate-400">
                                    {lvl.towerHeight}m
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[9px] text-slate-300 truncate">
                                {lvl.subtitle}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between font-mono-num text-[8.5px] text-slate-400">
                                <span>{lvl.difficultyLabel}</span>
                                <span className="text-amber-300">
                                  {prog?.highestHeight ? `Peak ${prog.highestHeight}m` : 'Random Seed'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Lava Level Detail + Experience-Scaled Double Jump Bar */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div
                          className="sm:col-span-7 p-2 rounded bg-slate-900/90 border"
                          style={{ borderColor: `${activeLavaLevelConfig.accentColor}55` }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="font-arcade text-[10px] font-extrabold tracking-wider"
                              style={{ color: activeLavaLevelConfig.accentColor }}
                            >
                              LVL 0{activeLavaLevelConfig.id} · {activeLavaLevelConfig.name}
                            </span>
                            <span className="font-mono-num text-[9px] text-orange-200">
                              {activeLavaLevelConfig.towerHeight}m Tower · No Speed Boosts
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-200 leading-snug">
                            {activeLavaLevelConfig.description}
                          </p>
                        </div>

                        <div
                          className="sm:col-span-5 p-2 rounded bg-slate-900/90 border border-amber-400/40 flex flex-col justify-between"
                          data-testid="menu-double-jump-xp"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-arcade text-[9px] font-extrabold text-amber-300">
                              2X JUMP LV.{lavaDoubleJumpStats.level}/5
                            </span>
                            <span className="font-mono-num text-[9px] font-bold text-cyan-200">
                              {lavaDoubleJumpStats.title}
                            </span>
                          </div>
                          <div className="my-1 h-1.5 w-full rounded-sm overflow-hidden bg-slate-950 border border-amber-400/35">
                            <div
                              className="h-full transition-[width] duration-200"
                              style={{
                                width: `${lavaDoubleJumpStats.xpProgressPct}%`,
                                background:
                                  'linear-gradient(90deg, #FF9100 0%, #FACC15 60%, #00F5D4 100%)',
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between font-mono-num text-[8.5px] text-slate-300">
                            <span>{lavaRiseXp} XP</span>
                            <span className="text-emerald-300">
                              Power {Math.round(lavaDoubleJumpStats.velocityMultiplier * 100)}% · Ladders ON
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="mt-1 text-[11px] text-slate-200/90 leading-snug">
                        {activeSectorConfig.challengeDescription}
                      </p>

                      {/* Two-column features: 3D Environment vs Sector Gameplay Mechanics */}
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-2 rounded bg-slate-900/85 border border-cyan-500/20">
                          <div
                            className="font-arcade text-[9px] font-bold tracking-wider mb-1"
                            style={{ color: activeSectorConfig.accentColor }}
                          >
                            DEDICATED 3D ENVIRONMENT
                          </div>
                          <ul className="space-y-0.5 text-[10px] text-slate-200 leading-snug">
                            {activeSectorConfig.environmentFeatures.map((feat: string) => (
                              <li key={feat} className="flex items-start gap-1.5">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0 mt-1"
                                  style={{ backgroundColor: activeSectorConfig.accentColor }}
                                />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-2 rounded bg-slate-900/85 border border-purple-500/20">
                          <div
                            className="font-arcade text-[9px] font-bold tracking-wider mb-1"
                            style={{ color: activeSectorConfig.secondaryColor }}
                          >
                            SECTOR HAZARDS &amp; MECHANICS
                          </div>
                          <ul className="space-y-0.5 text-[10px] text-slate-200 leading-snug">
                            {activeSectorConfig.gameplayMechanics.map((mech: string) => (
                              <li key={mech} className="flex items-start gap-1.5">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0 mt-1"
                                  style={{ backgroundColor: activeSectorConfig.secondaryColor }}
                                />
                                <span>{mech}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Sector Stats Strip + Achievements + ENTER LEVEL CTA */}
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="px-2 py-1.5 rounded bg-slate-900/90 border border-slate-800">
                      <div className="font-arcade text-[8px] text-slate-400">STATUS</div>
                      <div
                        className="font-mono-num text-[11px] font-bold mt-0.5"
                        style={{
                          color: activeSectorStats.completed
                            ? '#00F5D4'
                            : isSelectedSectorUnlocked
                            ? activeSectorConfig.accentColor
                            : '#F59E0B',
                        }}
                        data-testid="personal-sector-status"
                      >
                        {activeSectorStats.completed
                          ? 'COMPLETED'
                          : isSelectedSectorUnlocked
                          ? 'UNLOCKED'
                          : 'DIRECT DEPLOY'}
                      </div>
                    </div>

                    <div className="px-2 py-1.5 rounded bg-slate-900/90 border border-slate-800">
                      <div className="font-arcade text-[8px] text-slate-400">BEST SCORE</div>
                      <div
                        className="font-mono-num text-[11px] font-bold text-amber-300 mt-0.5"
                        data-testid="personal-sector-best-score"
                      >
                        {activeSectorStats.bestScore.toLocaleString()}
                      </div>
                    </div>

                    <div className="px-2 py-1.5 rounded bg-slate-900/90 border border-slate-800">
                      <div className="font-arcade text-[8px] text-slate-400">BEST TIME</div>
                      <div className="font-mono-num text-[11px] font-bold text-cyan-200 mt-0.5">
                        {activeSectorStats.bestTimeSeconds !== null && activeSectorStats.bestTimeSeconds > 0
                          ? `${activeSectorStats.bestTimeSeconds}s`
                          : '--'}
                      </div>
                    </div>

                    <div className="px-2 py-1.5 rounded bg-slate-900/90 border border-slate-800">
                      <div className="font-arcade text-[8px] text-slate-400">CHECKPOINT</div>
                      <div className="font-mono-num text-[11px] font-bold text-emerald-300 mt-0.5">
                        {activeSectorStats.checkpointReached ? 'REACHED' : '50% MARK'}
                      </div>
                    </div>
                  </div>

                  {/* Enter Level CTA Footer */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {achievements.map((ach) => (
                        <span
                          key={ach.id}
                          title={`${ach.title}: ${ach.description}`}
                          className={`px-1.5 py-0.5 rounded-sm font-arcade text-[8px] font-bold tracking-wider border whitespace-nowrap ${
                            ach.unlocked
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                              : 'bg-slate-900/80 text-slate-500 border-slate-800'
                          }`}
                        >
                          ★ {ach.title}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      data-testid="personal-sector-enter-btn"
                      data-start="true"
                      onMouseEnter={onUiHover}
                      onClick={() =>
                        onStartPersonalSector(
                          activeSectorConfig.levelNumber,
                          isLavaSectorSelected ? selectedLavaLevel : undefined
                        )
                      }
                      className="chamfer-panel px-5 py-2.5 font-arcade text-xs sm:text-sm font-extrabold tracking-[0.14em] text-slate-950 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: isLavaSectorSelected
                          ? activeLavaLevelConfig.accentColor
                          : activeSectorConfig.accentColor,
                        boxShadow: `0 0 24px ${
                          isLavaSectorSelected
                            ? activeLavaLevelConfig.accentColor
                            : activeSectorConfig.accentColor
                        }77`,
                      }}
                    >
                      {isLavaSectorSelected
                        ? `ENTER LVL 0${activeLavaLevelConfig.id} · ${activeLavaLevelConfig.name} ▸`
                        : `ENTER ${activeSectorConfig.sectorName.split(' — ')[0]} ▸`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 1B: CLASSIC COLISEUM LEVEL SELECT SCREEN */}
      {menuView === 'LEVEL_SELECT' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-2 overflow-y-auto animate-menu-panel"
          data-testid="menu-level-select-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-4xl p-4 sm:p-6 my-auto"
            style={{
              background: 'rgba(8, 13, 38, 0.95)',
              border: '2px solid rgba(0, 229, 255, 0.72)',
              boxShadow: '0 0 42px rgba(0, 229, 255, 0.25)',
            }}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cyan-500/25">
              <div>
                <div className="font-arcade text-xs font-bold tracking-[0.2em] text-cyan-300">
                  ARENA SURVIVAL · MULTI-SECTOR COLISEUM
                </div>
                <h2 className="font-arcade text-2xl sm:text-3xl font-extrabold tracking-wider text-white">
                  SELECT LEVEL
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('PERSONAL_SECTOR_SELECT')}
                  className="chamfer-panel px-3.5 py-2 font-arcade text-xs font-bold tracking-wider text-fuchsia-200 hover:text-white bg-fuchsia-950/80 hover:bg-fuchsia-900/80 border border-fuchsia-400/60 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  PERSONAL SECTOR ▸
                </button>
                <button
                  type="button"
                  data-testid="menu-back-btn"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('MAIN')}
                  className="chamfer-panel px-4 py-2 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  ◂ BACK TO MENU
                </button>
              </div>
            </div>

            {/* 8-Level Responsive Grid */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {LEVEL_CATALOG.map((item) => {
                const unlocked = isLevelUnlocked(item.level, hud.unlockedLevel);
                const isSelected = selectedLevel === item.level;

                return (
                  <button
                    key={item.level}
                    type="button"
                    disabled={!unlocked}
                    data-testid={`level-card-${item.level}`}
                    onMouseEnter={() => {
                      if (unlocked) onUiHover();
                    }}
                    onClick={() => {
                      if (!unlocked) return;
                      onUiClick();
                      setSelectedLevel(item.level);
                    }}
                    className={`chamfer-panel p-3 text-left transition-all duration-150 flex flex-col justify-between ${
                      unlocked
                        ? 'cursor-pointer hover:-translate-y-0.5'
                        : 'opacity-50 cursor-not-allowed'
                    }`}
                    style={{
                      background: isSelected
                        ? 'rgba(14, 28, 68, 0.96)'
                        : unlocked
                        ? 'rgba(10, 16, 44, 0.88)'
                        : 'rgba(7, 10, 26, 0.75)',
                      border: isSelected
                        ? `2px solid ${item.accentColor}`
                        : unlocked
                        ? '1.5px solid rgba(56, 189, 248, 0.38)'
                        : '1.5px solid rgba(71, 85, 105, 0.35)',
                      boxShadow: isSelected
                        ? `0 0 18px ${item.accentColor}44`
                        : 'none',
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="font-arcade text-xs font-extrabold tracking-widest"
                          style={{ color: unlocked ? item.accentColor : '#64748B' }}
                        >
                          LEVEL 0{item.level}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-slate-300">
                          {unlocked ? `${item.durationSeconds}s` : 'LOCKED'}
                        </span>
                      </div>

                      <div className="mt-1 font-arcade text-sm font-bold text-white truncate">
                        {item.codename}
                      </div>

                      <div className="mt-1 text-[11px] text-slate-300/85 truncate">
                        {item.zoneFocus}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-800/90 flex items-center justify-between text-[10px] font-mono-num text-slate-300">
                      <span>Threat: {item.threatLabel}</span>
                      <span>{item.maxSimultaneousBombs} Bombs</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Level Mission Briefing Footer & Primary Launch Button */}
            <div className="mt-4 pt-3.5 border-t border-cyan-500/25 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-arcade font-bold tracking-wider">
                  <span style={{ color: activeBrief.accentColor }}>
                    LEVEL 0{activeBrief.level} · {activeBrief.codename}
                  </span>
                  <span className="text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-num text-cyan-200">
                    {activeBrief.durationSeconds}s Survival
                  </span>
                  <span className="text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-num text-amber-300">
                    Speed x{activeBrief.speedMultiplier}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  {activeBrief.description}
                </p>
              </div>

              <button
                type="button"
                data-testid="level-select-launch"
                data-start="true"
                onMouseEnter={onUiHover}
                onClick={() => onStartLevel(selectedLevel)}
                className="chamfer-panel px-7 py-3.5 font-arcade text-sm sm:text-base font-extrabold tracking-[0.14em] text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  boxShadow: '0 0 22px rgba(0, 229, 255, 0.45)',
                }}
              >
                DEPLOY LEVEL {selectedLevel} ▸
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: SETTINGS SCREEN */}
      {menuView === 'SETTINGS' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-2 overflow-y-auto animate-menu-panel"
          data-testid="menu-settings-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-4xl p-3.5 sm:p-5 my-auto max-h-[calc(100vh-88px)] overflow-y-auto"
            style={{
              background: 'rgba(8, 13, 38, 0.96)',
              border: '2px solid rgba(0, 229, 255, 0.72)',
              boxShadow: '0 0 38px rgba(0, 229, 255, 0.25)',
            }}
          >
            <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-cyan-500/25">
              <div>
                <div className="font-arcade text-[10px] font-bold tracking-[0.2em] text-cyan-300">
                  SYSTEM CONFIGURATION
                </div>
                <h2 className="font-arcade text-xl sm:text-2xl font-extrabold tracking-wider text-white">
                  SETTINGS
                </h2>
              </div>

              <button
                type="button"
                data-testid="menu-back-btn"
                onMouseEnter={onUiHover}
                onClick={() => switchView('MAIN')}
                className="chamfer-panel px-4 py-1.5 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              >
                ◂ BACK TO MENU
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Left Column: Audio & Camera Controls */}
              <div className="space-y-2.5">
                <div className="font-arcade text-xs font-bold tracking-widest text-cyan-300 border-b border-cyan-500/20 pb-1">
                  AUDIO &amp; CAMERA CONTROLS
                </div>

                {/* Soundtrack selector */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-arcade text-xs font-bold tracking-wider text-amber-300">
                      SOUNDTRACK
                    </span>
                    <span
                      className="font-mono-num text-[11px] text-amber-200"
                      data-testid="settings-music-status"
                    >
                      {getMusicTrackConfig(hud.musicTrack).label} · {hud.musicStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {BGM_TRACK_LIST.map((opt) => {
                      const selected = hud.musicTrack === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-track-${opt.id.toLowerCase()}`}
                          onMouseEnter={onUiHover}
                          onClick={() => onMusicTrackChange(opt.id)}
                          className={`py-1.5 px-2 font-arcade text-xs font-bold tracking-wider rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                            selected
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900/90 text-slate-300 border-purple-500/35 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Music Volume */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-xs font-bold tracking-wider text-purple-300">
                      MUSIC VOLUME
                    </span>
                    <button
                      type="button"
                      data-testid="settings-music-toggle"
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
                      aria-label="Menu music volume"
                      data-testid="settings-music-volume"
                      min={0}
                      max={100}
                      value={hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}
                      onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                      className="neon-slider w-full"
                    />
                    <span className="font-mono-num text-xs text-purple-200 w-10 text-right">
                      {hud.muted || !hud.musicEnabled ? 0 : Math.round(hud.musicVolume * 100)}%
                    </span>
                  </div>
                </div>

                {/* SFX Volume */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-xs font-bold tracking-wider text-cyan-300">
                      SOUND FX VOLUME
                    </span>
                    <button
                      type="button"
                      data-testid="settings-sfx-toggle"
                      onClick={onToggleSfx}
                      className={`px-2 py-0.5 rounded-sm font-arcade text-[10px] font-bold tracking-wider border cursor-pointer ${
                        hud.sfxEnabled && !hud.muted
                          ? 'bg-cyan-500/30 text-cyan-200 border-cyan-400/75'
                          : 'bg-slate-900 text-slate-400 border-slate-600/60'
                      }`}
                    >
                      {hud.sfxEnabled && !hud.muted ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      aria-label="Menu SFX volume"
                      data-testid="settings-sfx-volume"
                      min={0}
                      max={100}
                      value={hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}
                      onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
                      className="neon-slider w-full"
                    />
                    <span className="font-mono-num text-xs text-cyan-200 w-10 text-right">
                      {hud.muted || !hud.sfxEnabled ? 0 : Math.round(hud.sfxVolume * 100)}%
                    </span>
                  </div>
                </div>

                {/* Master Volume */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-xs font-bold tracking-wider text-slate-300">
                      MASTER VOLUME
                    </span>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className="text-xs font-semibold text-cyan-300 hover:text-white cursor-pointer"
                    >
                      {hud.muted ? 'Unmute All' : 'Mute All'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      aria-label="Menu master volume"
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
                {/* Camera Field Zoom */}
                <div className="pt-2 border-t border-cyan-500/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
                      CAMERA FIELD ZOOM
                    </span>
                    <button
                      type="button"
                      onClick={() => onZoomChange(CAMERA_DEFAULT_ZOOM)}
                      className="text-[11px] font-semibold text-cyan-300 hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      aria-label="Menu camera zoom"
                      data-testid="settings-zoom-slider"
                      min={Math.round(CAMERA_MIN_ZOOM * 100)}
                      max={Math.round(CAMERA_MAX_ZOOM * 100)}
                      value={Math.round(hud.cameraZoom * 100)}
                      onChange={(e) => onZoomChange(Number(e.target.value) / 100)}
                      className="neon-slider w-full"
                    />
                    <span className="font-mono-num text-xs text-cyan-300 w-10 text-right">
                      {Math.round(hud.cameraZoom * 100)}%
                    </span>
                  </div>
                </div>

                {/* PC Mouse Lock & Camera Controls */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
                      MOUSE SENSITIVITY
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        data-testid="settings-pointer-lock-status"
                        className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border ${
                          hud.isTouchDevice
                            ? 'bg-slate-900 text-slate-400 border-slate-600/60'
                            : hud.pointerLockSupported
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/60'
                            : 'bg-slate-900 text-slate-400 border-slate-600/60'
                        }`}
                      >
                        {hud.isTouchDevice
                          ? 'TOUCH'
                          : hud.pointerLocked
                          ? 'LOCKED'
                          : hud.pointerLockSupported
                          ? 'MOUSE LOCK READY'
                          : 'DRAG ORBIT'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onMouseSensitivityChange(CAMERA_DEFAULT_MOUSE_SENSITIVITY)}
                        className="text-[11px] font-semibold text-cyan-300 hover:text-white cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      aria-label="Menu mouse sensitivity"
                      data-testid="settings-sensitivity-slider"
                      min={Math.round(CAMERA_MIN_MOUSE_SENSITIVITY * 100)}
                      max={Math.round(CAMERA_MAX_MOUSE_SENSITIVITY * 100)}
                      value={Math.round(hud.mouseSensitivity * 100)}
                      onChange={(e) => onMouseSensitivityChange(Number(e.target.value) / 100)}
                      className="neon-slider w-full"
                    />
                    <span
                      className="font-mono-num text-xs text-cyan-300 w-10 text-right"
                      data-testid="settings-sensitivity-value"
                    >
                      {Math.round(hud.mouseSensitivity * 100)}%
                    </span>
                  </div>

                  {/* Mobile / Tablet Touch Camera Sensitivity */}
                  <div className="mt-2.5 pt-2 border-t border-cyan-500/15">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
                        TOUCH CAMERA SENSITIVITY
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded-sm font-arcade text-[9px] font-bold tracking-wider border ${
                            hud.isTouchDevice
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/70'
                              : 'bg-slate-900 text-slate-400 border-slate-600/60'
                          }`}
                        >
                          {hud.isTouchDevice ? 'MOBILE ACTIVE' : 'TOUCH DRAG'}
                        </span>
                        <button
                          type="button"
                          data-testid="settings-touch-sensitivity-reset"
                          onClick={() =>
                            onTouchSensitivityChange(CAMERA_DEFAULT_TOUCH_SENSITIVITY)
                          }
                          className="text-[11px] font-semibold text-cyan-300 hover:text-white cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        aria-label="Menu touch camera sensitivity"
                        data-testid="settings-touch-sensitivity-slider"
                        min={Math.round(CAMERA_MIN_TOUCH_SENSITIVITY * 100)}
                        max={Math.round(CAMERA_MAX_TOUCH_SENSITIVITY * 100)}
                        step={5}
                        value={Math.round(hud.touchSensitivity * 100)}
                        onChange={(e) => onTouchSensitivityChange(Number(e.target.value) / 100)}
                        className="neon-slider w-full"
                      />
                      <span
                        className="font-mono-num text-xs text-emerald-300 w-10 text-right"
                        data-testid="settings-touch-sensitivity-value"
                      >
                        {Math.round(hud.touchSensitivity * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="settings-invert-y-toggle"
                      onMouseEnter={onUiHover}
                      onClick={onToggleInvertY}
                      className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                        hud.invertYAxis
                          ? 'bg-purple-500/35 text-purple-100 border-purple-400/80'
                          : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
                      }`}
                    >
                      INVERT Y: {hud.invertYAxis ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      data-testid="settings-cam-smooth-toggle"
                      onMouseEnter={onUiHover}
                      onClick={onToggleCameraSmoothing}
                      className={`py-1.5 px-2 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                        hud.cameraSmoothing
                          ? 'bg-cyan-500/30 text-cyan-100 border-cyan-400/80'
                          : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
                      }`}
                    >
                      SMOOTH: {hud.cameraSmoothing ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Smart Adaptive Graphics, Performance & Weather */}
              <div className="space-y-2.5">
                <div className="font-arcade text-xs font-bold tracking-widest text-cyan-300 border-b border-cyan-500/20 pb-1">
                  ADAPTIVE GRAPHICS &amp; WEATHER
                </div>

                {/* Smart Adaptive Graphics & Performance Controls */}
                <GraphicsSettingsSection
                  settings={hud.graphicsSettings}
                  telemetry={hud.performanceTelemetry}
                  compact
                  testIdPrefix="settings"
                  onUpdate={onUpdateGraphicsSettings}
                  onResetDefaults={onResetGraphicsDefaults}
                  onUiHover={onUiHover}
                />

                {/* Cyberpunk Rain */}
                <div className="pt-2 border-t border-cyan-500/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-arcade text-[10px] font-bold tracking-wider text-slate-300">
                      CYBERPUNK RAIN
                    </span>
                    <span className="font-mono-num text-[10px] text-sky-300">
                      {hud.rainIntensity <= 0.05
                        ? 'OFF'
                        : hud.rainIntensity >= 0.85
                        ? 'HEAVY'
                        : 'LIGHT'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { value: 0, label: 'OFF', testId: 'settings-rain-off' },
                        { value: 0.5, label: 'LIGHT', testId: 'settings-rain-light' },
                        { value: 1, label: 'HEAVY', testId: 'settings-rain-heavy' },
                      ] as const
                    ).map((opt) => {
                      const selected = Math.abs(hud.rainIntensity - opt.value) < 0.2;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          data-testid={opt.testId}
                          onMouseEnter={onUiHover}
                          onClick={() => onRainChange(opt.value)}
                          className={`py-1 font-arcade text-[10px] font-bold tracking-wider rounded-sm border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900/90 text-slate-300 border-cyan-500/35 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: HOW TO PLAY SCREEN */}
      {menuView === 'HOW_TO_PLAY' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-2 overflow-y-auto animate-menu-panel"
          data-testid="menu-howto-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-4xl p-5 sm:p-6 my-auto"
            style={{
              background: 'rgba(8, 13, 38, 0.96)',
              border: '2px solid rgba(168, 85, 247, 0.75)',
              boxShadow: '0 0 38px rgba(168, 85, 247, 0.25)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-purple-500/30">
              <div>
                <div className="font-arcade text-xs font-bold tracking-[0.2em] text-purple-300">
                  OPERATOR TACTICAL BRIEFING
                </div>
                <h2 className="font-arcade text-2xl sm:text-3xl font-extrabold tracking-wider text-white">
                  HOW TO PLAY
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('PERSONAL_SECTOR_SELECT')}
                  className="chamfer-panel px-4 py-2 font-arcade text-xs font-bold tracking-wider text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  PERSONAL SECTOR ▸
                </button>
                <button
                  type="button"
                  data-testid="menu-back-btn"
                  onMouseEnter={onUiHover}
                  onClick={() => switchView('MAIN')}
                  className="chamfer-panel px-4 py-2 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  ◂ BACK TO MENU
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              {/* Column 1: Controls & Mobility */}
              <div className="p-3.5 rounded bg-slate-950/80 border border-cyan-500/25 space-y-2.5">
                <h3 className="font-arcade text-sm font-bold tracking-wider text-cyan-300">
                  01. CONTROLS &amp; MOBILITY
                </h3>
                <ul className="space-y-2 text-xs text-slate-200 leading-relaxed">
                  <li>
                    <strong className="text-white">Move:</strong> Use{' '}
                    <span className="font-mono-num text-cyan-300">WASD / Arrow Keys</span> or the
                    bottom-left <span className="text-cyan-300">Virtual Joystick</span> on touch
                    screens.
                  </li>
                  <li>
                    <strong className="text-white">Energy Dash:</strong> Press{' '}
                    <span className="font-mono-num text-emerald-300">SHIFT / E</span> (or tap{' '}
                    <span className="text-emerald-300">DASH</span>) for a high-speed burst. Consumes
                    35 Stamina, which regenerates over time.
                  </li>
                  <li>
                    <strong className="text-white">Jump:</strong> Press{' '}
                    <span className="font-mono-num text-purple-300">SPACE</span> (or tap{' '}
                    <span className="text-purple-300">JUMP</span>) to leap over low shockwave rings
                    and laser scan beams. Jumping does not grant bomb blast immunity.
                  </li>
                  <li>
                    <strong className="text-white">3D Camera Orbit:</strong> On PC, click inside the
                    arena to lock your mouse pointer for continuous 360° camera rotation (press{' '}
                    <span className="font-mono-num text-cyan-300">ESC</span> to unlock &amp; pause).
                    On touch screens, drag anywhere outside the joystick. Use scroll wheel to zoom.
                  </li>
                </ul>
              </div>

              {/* Column 2: Bombs, Combos & Arena Sectors */}
              <div className="p-3.5 rounded bg-slate-950/80 border border-rose-500/25 space-y-2.5">
                <h3 className="font-arcade text-sm font-bold tracking-wider text-rose-300">
                  02. BOMBS &amp; DODGE COMBOS
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Watch the pulsing neon target rings on the floor. Evading detonations near the
                  blast perimeter builds your <strong className="text-emerald-300">Dodge Combo</strong>{' '}
                  multiplier up to <span className="font-mono-num text-amber-300">x4.0</span>.
                </p>
                <div className="space-y-1.5 pt-1">
                  {BOMB_LIST.map((bType) => {
                    const spec = BOMB_SPECS[bType];
                    return (
                      <div
                        key={bType}
                        className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-1"
                      >
                        <span className="font-semibold" style={{ color: spec.primaryColor }}>
                          {spec.label}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-300">
                          {spec.damage} DMG · {spec.blastRadius}u Radius
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column 3: Power-Ups & Personal Sector Worlds */}
              <div className="p-3.5 rounded bg-slate-950/80 border border-amber-400/25 space-y-2.5">
                <h3 className="font-arcade text-sm font-bold tracking-wider text-amber-300">
                  03. POWER-UPS &amp; WORLDS
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {POWERUP_ORDER.map((pType) => {
                    const spec = POWERUP_SPECS[pType];
                    return (
                      <div
                        key={pType}
                        className="flex items-center gap-1.5 p-1.5 rounded bg-slate-900/90 border border-slate-800"
                      >
                        <span style={{ color: spec.color }}>
                          <PowerUpIcon type={pType} className="w-4 h-4 shrink-0" />
                        </span>
                        <div className="min-w-0">
                          <div
                            className="font-arcade text-[10px] font-bold truncate"
                            style={{ color: spec.color }}
                          >
                            {spec.name}
                          </div>
                          <div className="font-mono-num text-[9px] text-slate-400">
                            {spec.duration}s Duration
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-1 text-[11px] text-slate-300 leading-relaxed">
                  <strong className="text-fuchsia-300">Personal Sector Worlds:</strong> Level 01
                  Energy Core · Level 02 Neon City · Level 03 Industrial Zone.
                </div>
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  <strong className="text-cyan-300">Coliseum Districts:</strong>{' '}
                  {SIX_CYBERPUNK_SECTORS.map((s) => s.name).join(' · ')}.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 4: CREDITS SCREEN */}
      {menuView === 'CREDITS' && (
        <div
          className="flex-1 flex items-center justify-center w-full py-2 overflow-y-auto animate-menu-panel"
          data-testid="menu-credits-screen"
        >
          <div
            className="chamfer-panel holo-grid-overlay w-full max-w-2xl p-5 sm:p-7 my-auto"
            style={{
              background: 'rgba(8, 13, 38, 0.96)',
              border: '2px solid rgba(245, 158, 11, 0.75)',
              boxShadow: '0 0 38px rgba(245, 158, 11, 0.22)',
            }}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-amber-400/25">
              <div>
                <div className="font-arcade text-xs font-bold tracking-[0.2em] text-amber-300">
                  DEVELOPMENT &amp; PRODUCTION
                </div>
                <h2 className="font-arcade text-2xl sm:text-3xl font-extrabold tracking-wider text-white">
                  CREDITS
                </h2>
              </div>

              <button
                type="button"
                data-testid="menu-back-btn"
                onMouseEnter={onUiHover}
                onClick={() => switchView('MAIN')}
                className="chamfer-panel px-4 py-2 font-arcade text-xs font-bold tracking-wider text-cyan-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/45 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              >
                ◂ BACK TO MENU
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
              <div className="p-3.5 rounded bg-slate-950/80 border border-cyan-500/25">
                <div className="font-arcade text-xs font-bold tracking-wider text-cyan-300">
                  GAME DIRECTION &amp; MECHANICS
                </div>
                <div className="mt-1 font-semibold text-sm text-white">
                  Neon Bomb Survival — 3D Arcade Edition
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  Personal Sector Isolated Worlds (Energy Core, Neon City, Industrial Zone) &amp;
                  338-unit Circular Cyberpunk Coliseum.
                </p>
              </div>

              <div className="p-3.5 rounded bg-slate-950/80 border border-purple-500/25">
                <div className="font-arcade text-xs font-bold tracking-wider text-purple-300">
                  3D ENVIRONMENT &amp; TECHNICAL ART
                </div>
                <div className="mt-1 font-semibold text-sm text-white">
                  Three.js Real-Time WebGL Engine
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  Composite 3D Robot Rig, Dynamic Sector Architecture Switching, Volumetric Light
                  Columns &amp; Zero-GC Pooled Particle System.
                </p>
              </div>

              <div className="p-3.5 rounded bg-slate-950/80 border border-amber-400/25">
                <div className="font-arcade text-xs font-bold tracking-wider text-amber-300">
                  SOUNDTRACK &amp; SPATIAL AUDIO
                </div>
                <div className="mt-1 font-semibold text-sm text-white">
                  Featured BGM: Aura · Rave · Infinity (Loop)
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  Continuous Looping Soundtrack Integration paired with Web Audio API 3D Stereo
                  Spatial Bomb &amp; Coliseum Echo Synthesis.
                </p>
              </div>

              <div className="p-3.5 rounded bg-slate-950/80 border border-emerald-400/25">
                <div className="font-arcade text-xs font-bold tracking-wider text-emerald-300">
                  HOLOGRAPHIC UI &amp; CONTROLS
                </div>
                <div className="mt-1 font-semibold text-sm text-white">
                  Cyberpunk Command Interface
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  Custom SVG Neon Typography, Real-Time 360° Arena Radar &amp; Responsive Desktop,
                  Laptop &amp; Tablet Touch Controls.
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CoinIcon className="w-4 h-4" />
                <span>Built for 60 FPS Cross-Device Browser Performance</span>
              </span>
              <span className="font-arcade text-cyan-300 font-bold">NEON BOMB SURVIVAL</span>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM BAR: Single Flat Borderless Control-Hint Line in Bottom Safe Margin */}
      <div className="w-full text-xs sm:text-sm text-cyan-200/85 tracking-wide text-center font-medium drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
        WASD / Arrows Move · Shift Dash · Space Jump · Click Arena to Lock Mouse · ESC Pause · M Mute
      </div>
    </div>
  );
});
