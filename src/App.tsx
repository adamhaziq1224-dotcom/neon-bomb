import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { VirtualJoystick } from './components/VirtualJoystick';
import { DEFAULT_MASTER_VOLUME, DEFAULT_MUSIC_VOLUME } from './game/audio';
import {
  CAMERA_DEFAULT_MOUSE_SENSITIVITY,
  CAMERA_DEFAULT_TOUCH_SENSITIVITY,
  CAMERA_DEFAULT_ZOOM,
} from './game/camera3d';
import {
  ARENA_RADIUS,
  COMBO_DECAY_DURATION,
  DASH_COOLDOWN,
  MAX_PLAYER_HP,
  MAX_PLAYER_STAMINA,
} from './game/config';
import { GameEngine } from './game/engine';
import {
  createDefaultPersonalSectorSaveState,
  getLevelDuration,
} from './game/levelManager';
import {
  DEFAULT_GRAPHICS_USER_SETTINGS,
  GraphicsUserSettings,
  PerformanceHudTelemetry,
} from './game/performanceManager';
import {
  GameMode,
  GameState,
  HudSnapshot,
  LavaRiseLevelId,
  MusicMood,
  MusicTrack,
  QualityPreset,
} from './game/types';
import { StartMenuSubView } from './components/StartGameMenu';

const INITIAL_HUD: HudSnapshot = {
  state: GameState.READY,
  gameMode: GameMode.ARENA_SURVIVAL,
  personalSectorId: null,
  personalSectorTitle: null,
  personalSectorStage: null,
  personalSectorCheckpointReached: false,
  personalSectorProgress: createDefaultPersonalSectorSaveState(),
  level: 1,
  unlockedLevel: 1,
  lastPlayedLevel: 1,
  hasSavedProgress: false,
  timeRemaining: getLevelDuration(1),
  levelDuration: getLevelDuration(1),
  hp: MAX_PLAYER_HP,
  maxHp: MAX_PLAYER_HP,
  lowHealth: false,
  stamina: MAX_PLAYER_STAMINA,
  maxStamina: MAX_PLAYER_STAMINA,
  dashCooldown: 0,
  dashMaxCooldown: DASH_COOLDOWN,
  isDashing: false,
  isGrounded: true,
  score: 0,
  bestScore: 0,
  coins: 0,
  comboCount: 0,
  comboMultiplier: 1.0,
  comboTimer: 0,
  comboMaxTimer: COMBO_DECAY_DURATION,
  doubleScoreActive: false,
  shieldActive: false,
  freezeActive: false,
  slowMotionActive: false,
  activePowerUps: [],
  muted: false,
  volume: DEFAULT_MASTER_VOLUME,
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: DEFAULT_MUSIC_VOLUME,
  sfxVolume: 0.85,
  musicMood: MusicMood.MENU,
  musicTrack: MusicTrack.AURA,
  musicStatus: 'STANDBY',
  cameraZoom: CAMERA_DEFAULT_ZOOM,
  pointerLocked: false,
  pointerLockSupported: true,
  pointerLockWasUsed: false,
  isTouchDevice: false,
  mouseSensitivity: CAMERA_DEFAULT_MOUSE_SENSITIVITY,
  touchSensitivity: CAMERA_DEFAULT_TOUCH_SENSITIVITY,
  invertYAxis: false,
  cameraSmoothing: true,
  quality: QualityPreset.HIGH,
  graphicsSettings: { ...DEFAULT_GRAPHICS_USER_SETTINGS },
  performanceTelemetry: {
    fps: 60,
    averageFps: 60,
    frameTimeMs: 16.7,
    stabilityPct: 100,
    activeProfile: 'HIGH',
    mode: 'AUTO',
    renderScale: 0.95,
    targetFps: 60,
    shadowsQuality: 'MEDIUM',
    effectsQuality: 'MEDIUM',
    particleQuality: 'HIGH',
    floorDetailQuality: 'HIGH',
    deviceCategory: 'STANDARD_PC',
    deviceLabel: 'Standard PC',
    isAutoAdapting: true,
    manualPerformanceWarning: false,
    lastAdaptationReason: null,
  } as PerformanceHudTelemetry,
  rainIntensity: 0.5,
  levelSummary: null,
  gameOverSummary: null,
  bannerText: null,
  bannerColor: '#00E5FF',
  radar: {
    arenaRadius: ARENA_RADIUS,
    playerX: 0,
    playerZ: 10,
    playerYaw: Math.PI,
    cameraYaw: 0,
    zoneName: 'CENTRAL BOMB CORE',
    zoneColor: '#00E5FF',
    gameMode: GameMode.ARENA_SURVIVAL,
    personalSectorId: null,
    blips: [],
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [requestedMenuView, setRequestedMenuView] = useState<StartMenuSubView>('MAIN');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new GameEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      { autostart }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartLevel = useCallback((level: number) => {
    engineRef.current?.startRun(true, level);
  }, []);

  const handleStartPersonalSector = useCallback(
    (sectorLevel: number, lavaRiseLevel?: LavaRiseLevelId) => {
      engineRef.current?.startPersonalSectorLevel(sectorLevel, true, lavaRiseLevel);
    },
    []
  );

  const handlePreviewPersonalSector = useCallback(
    (sectorLevel: number | null, lavaRiseLevel?: LavaRiseLevelId) => {
      engineRef.current?.previewPersonalSector(sectorLevel, lavaRiseLevel);
    },
    []
  );

  const handleContinueSaved = useCallback(() => {
    engineRef.current?.continueSavedRun();
  }, []);

  const handleReturnToMenu = useCallback(() => {
    setRequestedMenuView('MAIN');
    engineRef.current?.returnToMenu();
  }, []);

  const handleReturnToLevelSelect = useCallback(() => {
    const mode = engineRef.current ? hud.gameMode : GameMode.ARENA_SURVIVAL;
    setRequestedMenuView(
      mode === GameMode.PERSONAL_SECTOR ? 'PERSONAL_SECTOR_SELECT' : 'LEVEL_SELECT'
    );
    engineRef.current?.returnToMenu();
  }, [hud.gameMode]);

  const handleUiHover = useCallback(() => {
    engineRef.current?.playUiHover();
  }, []);

  const handleUiClick = useCallback(() => {
    engineRef.current?.playUiClick();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleContinue = useCallback(() => {
    engineRef.current?.continueToNextLevel();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartRun();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleVolumeChange = useCallback((vol: number) => {
    engineRef.current?.setVolume(vol);
  }, []);

  const handleToggleMusic = useCallback(() => {
    engineRef.current?.toggleMusic();
  }, []);

  const handleToggleSfx = useCallback(() => {
    engineRef.current?.toggleSfx();
  }, []);

  const handleMusicVolumeChange = useCallback((vol: number) => {
    engineRef.current?.setMusicVolume(vol);
  }, []);

  const handleSfxVolumeChange = useCallback((vol: number) => {
    engineRef.current?.setSfxVolume(vol);
  }, []);

  const handleMusicTrackChange = useCallback((track: MusicTrack) => {
    engineRef.current?.setMusicTrack(track);
  }, []);

  const handleZoomChange = useCallback((zoom: number) => {
    engineRef.current?.setCameraZoom(zoom);
  }, []);

  const handleRequestPointerLock = useCallback(() => {
    engineRef.current?.requestPointerLock();
  }, []);

  const handleMouseSensitivityChange = useCallback((sensitivity: number) => {
    engineRef.current?.setMouseSensitivity(sensitivity);
  }, []);

  const handleTouchSensitivityChange = useCallback((sensitivity: number) => {
    engineRef.current?.setTouchSensitivity(sensitivity);
  }, []);

  const handleToggleInvertY = useCallback(() => {
    engineRef.current?.toggleInvertYAxis();
  }, []);

  const handleToggleCameraSmoothing = useCallback(() => {
    engineRef.current?.toggleCameraSmoothing();
  }, []);

  const handleQualityChange = useCallback((preset: QualityPreset) => {
    engineRef.current?.setQuality(preset);
  }, []);

  const handleUpdateGraphicsSettings = useCallback((patch: Partial<GraphicsUserSettings>) => {
    engineRef.current?.updateGraphicsSettings(patch);
  }, []);

  const handleResetGraphicsDefaults = useCallback(() => {
    engineRef.current?.resetGraphicsDefaults();
  }, []);

  const handleTogglePerformanceMonitor = useCallback(() => {
    engineRef.current?.togglePerformanceMonitor();
  }, []);

  const handleRainChange = useCallback((intensity: number) => {
    engineRef.current?.setRainIntensity(intensity);
  }, []);

  const handleJoystickVector = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickVector(x, y);
  }, []);

  const handleDash = useCallback(() => {
    engineRef.current?.triggerDash();
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050816]">
      {/* Isolated WebGL mount container so React HUD state updates never tear down the Three.js scene */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* World-matched NEON CHAOS HUD */}
      <GameHud
        hud={hud}
        onPause={handlePause}
        onRequestPointerLock={handleRequestPointerLock}
        onToggleMute={handleToggleMute}
        onVolumeChange={handleVolumeChange}
        onToggleMusic={handleToggleMusic}
        onToggleSfx={handleToggleSfx}
        onMusicVolumeChange={handleMusicVolumeChange}
        onSfxVolumeChange={handleSfxVolumeChange}
        onMusicTrackChange={handleMusicTrackChange}
        onZoomChange={handleZoomChange}
        onMouseSensitivityChange={handleMouseSensitivityChange}
        onTouchSensitivityChange={handleTouchSensitivityChange}
        onQualityChange={handleQualityChange}
        onUpdateGraphicsSettings={handleUpdateGraphicsSettings}
        onTogglePerformanceMonitor={handleTogglePerformanceMonitor}
        onRainChange={handleRainChange}
        onDash={handleDash}
        onJump={handleJump}
      />

      {/* Responsive bottom-left Virtual Joystick (touch & pointer drag) */}
      <VirtualJoystick
        visible={hud.state === GameState.PLAYING}
        onVectorChange={handleJoystickVector}
      />

      {/* READY, PAUSED, LEVEL COMPLETE & GAME OVER overlays */}
      <GameModals
        hud={hud}
        initialMenuView={requestedMenuView}
        onStartLevel={handleStartLevel}
        onStartPersonalSector={handleStartPersonalSector}
        onPreviewPersonalSector={handlePreviewPersonalSector}
        onContinueSaved={handleContinueSaved}
        onReturnToMenu={handleReturnToMenu}
        onReturnToLevelSelect={handleReturnToLevelSelect}
        onUiHover={handleUiHover}
        onUiClick={handleUiClick}
        onResume={handleResume}
        onContinue={handleContinue}
        onRestart={handleRestart}
        onToggleMute={handleToggleMute}
        onVolumeChange={handleVolumeChange}
        onToggleMusic={handleToggleMusic}
        onToggleSfx={handleToggleSfx}
        onMusicVolumeChange={handleMusicVolumeChange}
        onSfxVolumeChange={handleSfxVolumeChange}
        onMusicTrackChange={handleMusicTrackChange}
        onZoomChange={handleZoomChange}
        onMouseSensitivityChange={handleMouseSensitivityChange}
        onTouchSensitivityChange={handleTouchSensitivityChange}
        onToggleInvertY={handleToggleInvertY}
        onToggleCameraSmoothing={handleToggleCameraSmoothing}
        onQualityChange={handleQualityChange}
        onUpdateGraphicsSettings={handleUpdateGraphicsSettings}
        onResetGraphicsDefaults={handleResetGraphicsDefaults}
        onRainChange={handleRainChange}
      />
    </main>
  );
}
