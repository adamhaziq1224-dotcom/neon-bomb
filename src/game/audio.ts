import { BombType, GameState, MusicMood, MusicStatus, MusicTrack, PowerUpType } from './types';

export const AURA_BGM_SRC = '/assets/aistudio/aura_05909d77.mp3';
export const RAVE_BGM_SRC =
  '/assets/aistudio/Dxrk_____-_RAVE__Official_Audio___PTZgxW_3LIQ__47620455.mp3';
export const INFINITY_BGM_SRC =
  '/assets/aistudio/infinity-castle-theme-but-the-best-part-is-looped_6dca2d5d.mp3';

export interface MusicTrackConfig {
  id: MusicTrack;
  label: string;
  src: string;
}

export const BGM_TRACK_LIST: readonly MusicTrackConfig[] = [
  { id: MusicTrack.AURA, label: 'AURA', src: AURA_BGM_SRC },
  { id: MusicTrack.RAVE, label: 'RAVE', src: RAVE_BGM_SRC },
  { id: MusicTrack.INFINITY, label: 'INFINITY', src: INFINITY_BGM_SRC },
] as const;

export const BGM_TRACK_MAP: Record<MusicTrack, MusicTrackConfig> = {
  [MusicTrack.AURA]: BGM_TRACK_LIST[0],
  [MusicTrack.RAVE]: BGM_TRACK_LIST[1],
  [MusicTrack.INFINITY]: BGM_TRACK_LIST[2],
};

export function getMusicTrackConfig(track: MusicTrack): MusicTrackConfig {
  return BGM_TRACK_MAP[track] ?? BGM_TRACK_MAP[MusicTrack.AURA];
}

export function isValidMusicTrack(value: unknown): value is MusicTrack {
  return (
    value === MusicTrack.AURA ||
    value === MusicTrack.RAVE ||
    value === MusicTrack.INFINITY
  );
}

export const DEFAULT_MUSIC_VOLUME = 0.35; // 35% default background music volume (within 30-40% target)
export const DEFAULT_MASTER_VOLUME = 1.0;

export interface SpatialAudioParams {
  distance: number;
  gain: number;
  pan: number;
  echoSend: number;
}

export interface AdaptiveMoodInput {
  gameState: GameState;
  level: number;
  timeRemaining: number;
  levelDuration: number;
  nearbyWarningBombs: number;
  activeHazardWarnings: number;
  recentExplosionCount: number;
  activeExplosions: number;
  lowHealth: boolean;
}

export interface ExplosionAudioOptions {
  pan?: number;
  gain?: number;
  echoSend?: number;
  chainCount?: number;
  isEnergyShockwave?: boolean;
}

/**
 * Pure spatial audio calculator: maps 3D arena source coordinates relative to player & camera yaw
 * into distance attenuation (gain), stereo pan (-1..1), and environmental coliseum echo send.
 */
export function computeSpatialAudioParams(
  sourceX: number,
  sourceZ: number,
  listenerX: number,
  listenerZ: number,
  cameraYaw: number,
  maxDistance = 184
): SpatialAudioParams {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const distance = Math.hypot(dx, dz);

  const clampedMax = Math.max(1, maxDistance);
  const norm = Math.min(1, distance / clampedMax);
  // Smooth acoustic rolloff: full impact up close, audible distant rumble across 338u arena
  const gain = Math.max(0, Math.pow(1 - norm, 1.45));

  // Camera right vector on XZ plane (camera sits at +sin(yaw), +cos(yaw) looking toward origin)
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);
  let pan = 0;
  if (distance > 1.5) {
    const rawDot = (dx * rightX + dz * rightZ) / distance;
    // Soft near-field ramp so impacts within ~10u blend naturally instead of hard-snapping L/R
    const nearBlend = Math.min(1, distance / 14);
    pan = Math.max(-1, Math.min(1, rawDot * nearBlend));
  }

  // Distant coliseum blasts carry proportionally more cavern echo
  const echoSend = Math.max(0.14, Math.min(0.62, 0.18 + norm * 0.44));

  return { distance, gain, pan, echoSend };
}

/**
 * Pure adaptive music director: maps live arena state into one of the 7 interactive MusicMoods.
 */
export function selectAdaptiveMusicMood(input: AdaptiveMoodInput): MusicMood {
  if (input.gameState === GameState.READY || input.gameState === GameState.PAUSED) {
    return MusicMood.MENU;
  }
  if (input.gameState === GameState.LEVEL_COMPLETE) {
    return MusicMood.VICTORY;
  }
  if (input.gameState === GameState.GAME_OVER) {
    return MusicMood.DEFEAT;
  }

  const elapsedProgress =
    1 - input.timeRemaining / Math.max(1, input.levelDuration);

  if (
    input.timeRemaining <= 12 ||
    (input.level >= 4 && elapsedProgress >= 0.65)
  ) {
    return MusicMood.FINAL_CHALLENGE;
  }

  if (input.recentExplosionCount >= 3 || input.activeExplosions >= 2) {
    return MusicMood.INTENSE_EXPLOSIONS;
  }

  if (
    input.nearbyWarningBombs >= 2 ||
    input.activeHazardWarnings >= 2 ||
    input.lowHealth
  ) {
    return MusicMood.BOMB_WARNING;
  }

  return MusicMood.NORMAL;
}

/**
 * Spatial Web Audio API SFX engine + multi-track looping MP3 background music controller
 * supporting Aura, Rave, and Infinity tracks with independent Music/SFX controls,
 * shared environmental echo bus, stereo spatial panning, and tablet-safe voice capping.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private echoInput: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWetGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = DEFAULT_MASTER_VOLUME;
  private musicEnabled = true;
  private sfxEnabled = true;
  private musicVolume = DEFAULT_MUSIC_VOLUME;
  private sfxVolume = 0.85;
  private mood: MusicMood = MusicMood.MENU;
  private musicTrack: MusicTrack = MusicTrack.AURA;
  private gameState: GameState = GameState.READY;
  private isPausedByGame = false;
  private isTabSuspended = false;

  // Persistent single HTMLAudioElement for the active MP3 background song (Aura / Rave / Infinity)
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmLoadedSrc: string = AURA_BGM_SRC;
  private bgmFadeTimer: ReturnType<typeof setInterval> | null = null;
  private bgmCurrentGain = 0;
  private bgmActiveLogical = false;
  private pendingAutoplayUnlock = false;

  private musicRunning = false;

  private lastFallSoundTime = 0;
  private lastTickSoundTime = 0;
  private lastExplosionSoundTime = 0;
  private lastHazardSoundTime = 0;
  private activeSfxVoices = 0;
  private readonly maxConcurrentSfx = 16;

  private ensureContext(fromUserGesture = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
      .userActivation;
    if (!this.ctx && !fromUserGesture && activation && !activation.hasBeenActive) {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Shared lightweight environmental coliseum echo bus (zero per-explosion delay nodes)
        this.echoInput = this.ctx.createGain();
        this.echoDelay = this.ctx.createDelay(0.45);
        this.echoDelay.delayTime.value = 0.145;
        this.echoFilter = this.ctx.createBiquadFilter();
        this.echoFilter.type = 'lowpass';
        this.echoFilter.frequency.value = 1350;
        this.echoFeedback = this.ctx.createGain();
        this.echoFeedback.gain.value = 0.3;
        this.echoWetGain = this.ctx.createGain();
        this.echoWetGain.gain.value = 0.38;

        this.echoInput.connect(this.echoDelay);
        this.echoDelay.connect(this.echoFilter);
        this.echoFilter.connect(this.echoFeedback);
        this.echoFeedback.connect(this.echoDelay);
        this.echoFilter.connect(this.echoWetGain);
        this.echoWetGain.connect(this.sfxGain);

        this.applyVolume();

        // Pre-build white noise buffer for explosion impacts & percussive hats
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.75);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private readonly onBgmEnded = (): void => {
    // Fallback seamless loop guard in case browser fires 'ended' despite loop = true
    if (this.bgmAudio && this.shouldPlayBgmFile()) {
      this.bgmAudio.currentTime = 0;
      this.bgmAudio.play().catch(() => {});
    }
  };

  private readonly onBgmError = (): void => {
    // Gracefully handle any transient media decode/playback error without crashing gameplay
    this.pendingAutoplayUnlock = false;
  };

  private ensureBgmAudio(): HTMLAudioElement | null {
    const desiredSrc = this.getBgmSrc();
    if (this.bgmAudio) {
      if (this.bgmLoadedSrc !== desiredSrc) {
        this.clearBgmFadeTimer();
        try {
          this.bgmAudio.pause();
          this.bgmAudio.src = desiredSrc;
          this.bgmAudio.currentTime = 0;
          this.bgmAudio.load();
        } catch {
          // Ignore media reload errors in non-DOM test environments
        }
        this.bgmLoadedSrc = desiredSrc;
        this.bgmCurrentGain = 0;
        this.bgmAudio.volume = 0;
      }
      return this.bgmAudio;
    }
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    try {
      const audio = new Audio(desiredSrc);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.addEventListener('ended', this.onBgmEnded);
      audio.addEventListener('error', this.onBgmError);
      this.bgmAudio = audio;
      this.bgmLoadedSrc = desiredSrc;
      return audio;
    } catch {
      return null;
    }
  }

  private clearBgmFadeTimer(): void {
    if (this.bgmFadeTimer !== null) {
      clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
  }

  private isMusicAudibleSetting(): boolean {
    return !this.muted && this.musicEnabled && this.musicVolume > 0.001 && this.volume > 0.001;
  }

  private isInGameplaySession(): boolean {
    return (
      this.gameState === GameState.PLAYING ||
      this.gameState === GameState.LEVEL_COMPLETE ||
      this.gameState === GameState.GAME_OVER
    );
  }

  private shouldPlayBgmFile(): boolean {
    return (
      isValidMusicTrack(this.musicTrack) &&
      this.isMusicAudibleSetting() &&
      this.isInGameplaySession() &&
      !this.isPausedByGame &&
      !this.isTabSuspended
    );
  }

  private computeTargetBgmVolume(): number {
    if (!this.isMusicAudibleSetting()) return 0;
    const stateScale =
      this.gameState === GameState.LEVEL_COMPLETE
        ? 0.85
        : this.gameState === GameState.GAME_OVER
        ? 0.65
        : 1.0;
    return Math.max(0, Math.min(1, this.musicVolume * this.volume * stateScale));
  }

  private fadeBgmTo(targetVol: number, durationMs = 120, onComplete?: () => void): void {
    this.clearBgmFadeTimer();
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    const audio = this.bgmAudio;

    if (!audio || durationMs <= 0 || typeof window === 'undefined') {
      this.bgmCurrentGain = clampedTarget;
      if (audio) {
        audio.volume = clampedTarget;
      }
      onComplete?.();
      return;
    }

    const startVol = audio.volume;
    const diff = clampedTarget - startVol;
    if (Math.abs(diff) < 0.005) {
      this.bgmCurrentGain = clampedTarget;
      audio.volume = clampedTarget;
      onComplete?.();
      return;
    }

    const stepMs = 20;
    const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
    let currentStep = 0;

    this.bgmFadeTimer = setInterval(() => {
      currentStep++;
      const t = Math.min(1, currentStep / totalSteps);
      const nextVol = Math.max(0, Math.min(1, startVol + diff * t));
      this.bgmCurrentGain = nextVol;
      if (this.bgmAudio) {
        this.bgmAudio.volume = nextVol;
      }
      if (currentStep >= totalSteps) {
        this.clearBgmFadeTimer();
        this.bgmCurrentGain = clampedTarget;
        if (this.bgmAudio) {
          this.bgmAudio.volume = clampedTarget;
        }
        onComplete?.();
      }
    }, stepMs);
  }

  private syncBgmPlayback(fadeDurationMs = 120): void {
    const shouldPlay = this.shouldPlayBgmFile();
    this.bgmActiveLogical = shouldPlay;

    const audio = this.ensureBgmAudio();
    if (!audio) return;

    if (!audio.loop) {
      audio.loop = true;
    }

    if (shouldPlay) {
      const targetVol = this.computeTargetBgmVolume();
      if (audio.paused) {
        audio.volume = Math.max(0, Math.min(1, this.bgmCurrentGain));
        try {
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                this.pendingAutoplayUnlock = false;
                this.fadeBgmTo(targetVol, fadeDurationMs);
              })
              .catch(() => {
                // Browser blocked autoplay before user interaction; will unlock on next gesture
                this.pendingAutoplayUnlock = true;
              });
          } else {
            this.fadeBgmTo(targetVol, fadeDurationMs);
          }
        } catch {
          this.pendingAutoplayUnlock = true;
        }
      } else {
        // Already playing — never restart or reset currentTime! Smoothly adjust volume only.
        this.fadeBgmTo(targetVol, fadeDurationMs);
      }
    } else {
      this.pendingAutoplayUnlock = false;
      if (!audio.paused) {
        this.fadeBgmTo(0, Math.min(75, fadeDurationMs), () => {
          if (!this.shouldPlayBgmFile() && this.bgmAudio && !this.bgmAudio.paused) {
            this.bgmAudio.pause();
          }
        });
      } else {
        this.clearBgmFadeTimer();
        this.bgmCurrentGain = 0;
        audio.volume = 0;
      }
    }
  }

  unlock(): void {
    const ctx = this.ensureContext(true);
    if (ctx && this.musicEnabled && !this.musicRunning && this.isInGameplaySession()) {
      this.startMusic();
      return;
    }
    if (this.pendingAutoplayUnlock || this.shouldPlayBgmFile()) {
      this.syncBgmPlayback(120);
    }
  }

  // --- Master, Music & SFX Controls ---

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
    this.syncBgmPlayback(75);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this.applyVolume();
    this.syncBgmPlayback(50);
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.applyVolume();
    if (enabled && this.isInGameplaySession() && !this.musicRunning) {
      this.startMusic();
      return;
    }
    this.syncBgmPlayback(90);
  }

  toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.applyVolume();
  }

  toggleSfx(): boolean {
    this.setSfxEnabled(!this.sfxEnabled);
    return this.sfxEnabled;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicVolume > 0 && !this.musicEnabled) {
      this.musicEnabled = true;
    }
    this.applyVolume();
    this.syncBgmPlayback(50);
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxVolume > 0 && !this.sfxEnabled) {
      this.sfxEnabled = true;
    }
    this.applyVolume();
  }

  getMood(): MusicMood {
    return this.mood;
  }

  getMusicTrack(): MusicTrack {
    return this.musicTrack;
  }

  setMusicTrack(track: MusicTrack): void {
    if (!isValidMusicTrack(track) || this.musicTrack === track) return;
    this.musicTrack = track;
    this.bgmLoadedSrc = getMusicTrackConfig(track).src;
    if (this.bgmAudio) {
      this.clearBgmFadeTimer();
      try {
        this.bgmAudio.pause();
        this.bgmAudio.src = this.bgmLoadedSrc;
        this.bgmAudio.currentTime = 0;
        this.bgmAudio.load();
      } catch {
        // Ignore media swap errors
      }
      this.bgmCurrentGain = 0;
      this.bgmAudio.volume = 0;
    }
    this.applyVolume();
    this.syncBgmPlayback(130);
  }

  setGameState(state: GameState): void {
    const prev = this.gameState;
    this.gameState = state;
    if (state === GameState.PAUSED) {
      this.pauseMusic();
    } else if (state === GameState.READY) {
      this.isPausedByGame = false;
      this.syncBgmPlayback(120);
    } else {
      const wasPaused = this.isPausedByGame || prev === GameState.PAUSED;
      this.isPausedByGame = false;
      this.musicRunning = true;
      this.syncBgmPlayback(wasPaused ? 140 : 120);
    }
  }

  pauseMusic(): void {
    this.isPausedByGame = true;
    this.syncBgmPlayback(70);
  }

  resumeMusic(): void {
    this.isPausedByGame = false;
    if (this.gameState === GameState.PAUSED || this.gameState === GameState.READY) {
      this.gameState = GameState.PLAYING;
    }
    this.musicRunning = true;
    this.syncBgmPlayback(140);
  }

  getMusicStatus(): MusicStatus {
    if (!this.isMusicAudibleSetting()) {
      return 'OFF';
    }
    if (this.isPausedByGame || this.gameState === GameState.PAUSED) {
      return 'PAUSED';
    }
    if (this.gameState === GameState.READY) {
      return 'STANDBY';
    }
    return 'PLAYING';
  }

  getBgmSrc(): string {
    return getMusicTrackConfig(this.musicTrack).src;
  }

  isBgmLooping(): boolean {
    return this.bgmAudio ? this.bgmAudio.loop : true;
  }

  isBgmPlaying(): boolean {
    return this.bgmActiveLogical;
  }

  isBgmElementPlaying(): boolean {
    if (this.bgmAudio) {
      return !this.bgmAudio.paused && this.bgmActiveLogical;
    }
    return this.bgmActiveLogical;
  }

  getBgmCurrentTime(): number {
    return this.bgmAudio ? this.bgmAudio.currentTime : 0;
  }

  getEffectiveMusicVolume(): number {
    return this.bgmActiveLogical ? this.computeTargetBgmVolume() : 0;
  }

  setMood(nextMood: MusicMood): void {
    if (this.mood === nextMood) return;
    this.mood = nextMood;
  }

  private applyVolume(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      const masterTarget = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.025);
    }
    if (this.sfxGain) {
      const sfxTarget = this.sfxEnabled ? this.sfxVolume * 0.92 : 0;
      this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
    }
  }

  private canPlaySfx(): boolean {
    return !this.muted && this.sfxEnabled && this.sfxVolume > 0.001 && this.volume > 0.001;
  }

  suspend(): void {
    this.isTabSuspended = true;
    this.syncBgmPlayback(50);
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    this.isTabSuspended = false;
    this.syncBgmPlayback(120);
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private trackVoice(
    source: AudioScheduledSourceNode,
    nodesToDisconnect: AudioNode[],
    countTowardsSfxCap = false
  ): void {
    if (countTowardsSfxCap) {
      this.activeSfxVoices++;
    }
    source.onended = () => {
      if (countTowardsSfxCap) {
        this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      }
      for (let i = 0; i < nodesToDisconnect.length; i++) {
        try {
          nodesToDisconnect[i].disconnect();
        } catch {
          // Already disconnected
        }
      }
      source.onended = null;
    };
  }

  private createSpatialOut(
    ctx: AudioContext,
    pan: number,
    echoSend = 0
  ): { input: AudioNode; nodes: AudioNode[] } {
    const nodes: AudioNode[] = [];
    if (!this.sfxGain) {
      return { input: ctx.destination, nodes };
    }
    let outputNode: AudioNode = this.sfxGain;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(this.sfxGain);
      nodes.push(panner);
      outputNode = panner;
    }

    if (echoSend > 0.02 && this.echoInput) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = Math.min(0.65, echoSend);
      sendGain.connect(this.echoInput);
      nodes.push(sendGain);

      // Route through a tiny split gain so both dry (panned) and wet echo receive the signal
      const split = ctx.createGain();
      split.gain.value = 1;
      split.connect(outputNode);
      split.connect(sendGain);
      nodes.push(split);
      return { input: split, nodes };
    }

    return { input: outputNode, nodes };
  }

  // --- Background Music Playback Control (Aura / Rave / Infinity MP3 Tracks Only) ---

  startMusic(): void {
    this.isPausedByGame = false;
    if (this.gameState === GameState.READY || this.gameState === GameState.PAUSED) {
      this.gameState = GameState.PLAYING;
    }
    this.musicRunning = true;
    this.syncBgmPlayback(160);
    this.ensureContext();
    this.applyVolume();
  }

  stopMusic(resetTime = false): void {
    this.musicRunning = false;
    this.isPausedByGame = false;
    this.bgmActiveLogical = false;
    this.clearBgmFadeTimer();
    if (this.bgmAudio) {
      this.bgmAudio.volume = 0;
      if (!this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      if (resetTime) {
        this.bgmAudio.currentTime = 0;
      }
    }
    this.bgmCurrentGain = 0;
  }

  // --- Phase 5: Spatial Bomb & Explosion SFX ---

  playBombFall(type: BombType, pan = 0, spatialGain = 1): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.activeSfxVoices >= this.maxConcurrentSfx) return;
    const now = ctx.currentTime;
    if (now - this.lastFallSoundTime < 0.22 || spatialGain <= 0.05) return;
    this.lastFallSoundTime = now;

    const out = this.createSpatialOut(ctx, pan, 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startFreq =
      type === BombType.FAST ? 1040 : type === BombType.MEGA ? 340 : 660;
    const endFreq =
      type === BombType.FAST ? 440 : type === BombType.MEGA ? 145 : 270;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.16);

    gain.gain.setValueAtTime(0.048 * spatialGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(out.input);
    this.trackVoice(osc, [osc, gain, ...out.nodes], true);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Escalating bomb ticking countdown beep right before impact (spatialized & rate-limited).
   */
  playBombTick(urgency: number, pan = 0, spatialGain = 1): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.activeSfxVoices >= this.maxConcurrentSfx) return;
    const now = ctx.currentTime;
    if (now - this.lastTickSoundTime < 0.085 || spatialGain <= 0.08) return;
    this.lastTickSoundTime = now;

    const out = this.createSpatialOut(ctx, pan, 0.12);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = 760 + Math.max(0, Math.min(1, urgency)) * 680;
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.045);

    gain.gain.setValueAtTime(0.068 * spatialGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(out.input);
    this.trackVoice(osc, [osc, gain, ...out.nodes], true);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Distinct spatial explosion sound synthesis:
   * - Normal explosion (STANDARD / FAST)
   * - Heavy explosion (HEAVY)
   * - Energy explosion (TOXIC / MEGA / Core shockwave)
   * - Chain explosion harmonics when multiple bombs detonate in rapid succession
   * - Environmental coliseum echo + stereo panning & distance attenuation
   */
  playExplosion(type: BombType, opts: ExplosionAudioOptions = {}): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.activeSfxVoices >= this.maxConcurrentSfx) return;
    const now = ctx.currentTime;

    const spatialGain = Math.max(0, Math.min(1, opts.gain ?? 1));
    if (spatialGain < 0.05) return;

    const pan = opts.pan ?? 0;
    const echoSend = opts.echoSend ?? 0.3;
    const chainCount = opts.chainCount ?? 1;

    // Rate-limit very tight bursts slightly less strictly for MEGA / chain peaks
    const minGap = type === BombType.MEGA || chainCount >= 3 ? 0.032 : 0.055;
    if (now - this.lastExplosionSoundTime < minGap) return;
    this.lastExplosionSoundTime = now;

    const isEnergy =
      opts.isEnergyShockwave || type === BombType.TOXIC || type === BombType.MEGA;
    const isHeavy = type === BombType.HEAVY || type === BombType.MEGA;
    const weight =
      type === BombType.MEGA
        ? 1.4
        : type === BombType.HEAVY
        ? 1.22
        : type === BombType.FAST
        ? 0.78
        : 0.96;

    const out = this.createSpatialOut(ctx, pan, echoSend);

    // 1. Primary Impact Noise Blast (crunchy shockfront)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type === BombType.TOXIC ? 'bandpass' : 'lowpass';
      filter.Q.value = type === BombType.TOXIC ? 2.4 : isHeavy ? 1.5 : 0.9;
      const startCut = type === BombType.TOXIC ? 1350 : isHeavy ? 740 : 1120;
      filter.frequency.setValueAtTime(startCut, now);
      filter.frequency.exponentialRampToValueAtTime(125, now + 0.34 * weight);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32 * Math.min(1.25, weight) * spatialGain, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.37 * weight);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out.input);
      this.trackVoice(noise, [noise, filter, nGain], true);
      noise.start(now);
      noise.stop(now + 0.39 * weight);
    }

    // 2. Impact Sub-Bass Punch (extra low & long for Heavy / Mega)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = isHeavy ? 'sawtooth' : 'triangle';
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(isHeavy ? 260 : 420, now);

    subOsc.frequency.setValueAtTime(isHeavy ? 102 : 138, now);
    subOsc.frequency.exponentialRampToValueAtTime(isHeavy ? 24 : 32, now + 0.28 * weight);
    subGain.gain.setValueAtTime(0.38 * Math.min(1.3, weight) * spatialGain, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32 * weight);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(out.input);
    this.trackVoice(subOsc, [subOsc, subFilter, subGain, ...out.nodes], true);
    subOsc.start(now);
    subOsc.stop(now + 0.34 * weight);

    // 3. Energy Plasma Discharge Layer (for Toxic / Mega / Core Energy Shockwave)
    if (isEnergy && this.activeSfxVoices < this.maxConcurrentSfx) {
      const energyOsc = ctx.createOscillator();
      const energyGain = ctx.createGain();
      energyOsc.type = 'sawtooth';
      energyOsc.frequency.setValueAtTime(type === BombType.MEGA ? 540 : 880, now);
      energyOsc.frequency.exponentialRampToValueAtTime(110, now + 0.26);
      energyGain.gain.setValueAtTime(0.16 * spatialGain, now);
      energyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      energyOsc.connect(energyGain);
      energyGain.connect(out.input);
      this.trackVoice(energyOsc, [energyOsc, energyGain], true);
      energyOsc.start(now);
      energyOsc.stop(now + 0.29);
    }

    // 4. Chain Explosion Escalation Sting (when >= 2 bombs detonate within rapid window)
    if (chainCount >= 2 && this.activeSfxVoices < this.maxConcurrentSfx) {
      const chainStep = Math.min(5, chainCount - 1);
      const chainOsc = ctx.createOscillator();
      const chainGain = ctx.createGain();
      chainOsc.type = 'triangle';
      const baseHz = 290 * Math.pow(1.16, chainStep);
      chainOsc.frequency.setValueAtTime(baseHz, now + 0.02);
      chainOsc.frequency.exponentialRampToValueAtTime(baseHz * 1.45, now + 0.14);
      chainGain.gain.setValueAtTime(0.14 * spatialGain, now + 0.02);
      chainGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chainOsc.connect(chainGain);
      chainGain.connect(out.input);
      this.trackVoice(chainOsc, [chainOsc, chainGain], true);
      chainOsc.start(now + 0.02);
      chainOsc.stop(now + 0.19);
    }
  }

  playHazardWarning(pan = 0, spatialGain = 0.7): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.activeSfxVoices >= this.maxConcurrentSfx) return;
    const now = ctx.currentTime;
    if (now - this.lastHazardSoundTime < 0.28 || spatialGain <= 0.1) return;
    this.lastHazardSoundTime = now;

    const out = this.createSpatialOut(ctx, pan, 0.2);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(640, now + 0.065);
    gain.gain.setValueAtTime(0.09 * spatialGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out.input);
    this.trackVoice(osc, [osc, gain, ...out.nodes], true);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playHazardActivate(isEnergy: boolean, pan = 0, spatialGain = 0.85): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.activeSfxVoices >= this.maxConcurrentSfx) return;
    const now = ctx.currentTime;
    if (now - this.lastHazardSoundTime < 0.15 || spatialGain <= 0.08) return;
    this.lastHazardSoundTime = now;

    const out = this.createSpatialOut(ctx, pan, 0.28);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isEnergy ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(isEnergy ? 620 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(isEnergy ? 115 : 64, now + 0.22);
    gain.gain.setValueAtTime(0.15 * spatialGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(out.input);
    this.trackVoice(osc, [osc, gain, ...out.nodes], true);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playCoin(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(988 * jitter, now);
    osc.frequency.setValueAtTime(1318.5 * jitter, now + 0.055);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain], true);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playPowerUp(type: PowerUpType): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const notes =
      type === PowerUpType.FREEZE
        ? [880, 1174.66, 1567.98]
        : [440, 554.37, 659.25, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === PowerUpType.FREEZE ? 'sine' : 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playShieldBlock(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playDamage(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.2);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  playLevelComplete(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      this.trackVoice(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  playGameOver(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [392, 349.23, 311.13, 220];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;

      const t = now + i * 0.13;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      this.trackVoice(osc, [osc, filter, gain]);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  playDash(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.15);

    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.15);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, filter, gain]);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playJump(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(245, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.13);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playComboDodge(comboCount: number): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const step = Math.min(12, Math.max(0, comboCount - 1));
    const baseFreq = 523.25 * Math.pow(1.06, step);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.1);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playUiHover(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.038);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.046);
  }

  playUiClick(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const gain = ctx.createGain();
    oscA.type = 'triangle';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(640, now);
    oscA.frequency.exponentialRampToValueAtTime(1280, now + 0.068);
    oscB.frequency.setValueAtTime(1280, now);
    oscB.frequency.exponentialRampToValueAtTime(1920, now + 0.068);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(this.sfxGain);
    this.trackVoice(oscA, [oscA, oscB, gain]);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.08);
    oscB.stop(now + 0.08);
  }

  dispose(): void {
    this.stopMusic(true);
    if (this.bgmAudio) {
      this.bgmAudio.removeEventListener('ended', this.onBgmEnded);
      this.bgmAudio.removeEventListener('error', this.onBgmError);
      try {
        this.bgmAudio.pause();
        this.bgmAudio.src = '';
      } catch {
        // Ignore media teardown errors
      }
      this.bgmAudio = null;
    }
    try {
      this.echoInput?.disconnect();
      this.echoDelay?.disconnect();
      this.echoFilter?.disconnect();
      this.echoFeedback?.disconnect();
      this.echoWetGain?.disconnect();
      this.sfxGain?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore disconnect errors on shutdown
    }
    this.echoInput = null;
    this.echoDelay = null;
    this.echoFilter = null;
    this.echoFeedback = null;
    this.echoWetGain = null;
    this.sfxGain = null;
    this.masterGain = null;
    this.noiseBuffer = null;

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
