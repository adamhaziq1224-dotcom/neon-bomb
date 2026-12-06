import React, { memo } from 'react';
import { GameState } from '../game/types';

interface PointerLockOverlayProps {
  gameState: GameState;
  pointerLocked: boolean;
  pointerLockSupported: boolean;
  isTouchDevice: boolean;
  onCaptureMouse: () => void;
}

/**
 * Minimal neon HUD prompt displayed during active desktop gameplay
 * whenever Pointer Lock is not currently engaged.
 */
export const PointerLockOverlay = memo(function PointerLockOverlay({
  gameState,
  pointerLocked,
  pointerLockSupported,
  isTouchDevice,
  onCaptureMouse,
}: PointerLockOverlayProps) {
  const visible =
    gameState === GameState.PLAYING &&
    !isTouchDevice &&
    pointerLockSupported &&
    !pointerLocked;

  if (!visible) return null;

  return (
    <div className="fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 pointer-events-none hud-contain">
      <button
        type="button"
        tabIndex={-1}
        data-testid="pointer-lock-overlay"
        aria-label="Click to capture mouse for 3D camera control"
        onClick={(e) => {
          e.currentTarget.blur();
          onCaptureMouse();
        }}
        className="pointer-events-auto chamfer-panel px-4 py-2 sm:px-5 sm:py-2.5 flex flex-col items-center text-center transition-transform hover:scale-[1.02] active:scale-95 cursor-pointer select-none"
        style={{
          background: 'rgba(8, 13, 38, 0.9)',
          border: '1.5px solid rgba(0, 229, 255, 0.85)',
          boxShadow: '0 0 22px rgba(0, 229, 255, 0.28)',
        }}
      >
        <span className="font-arcade text-xs sm:text-sm font-bold tracking-[0.16em] text-cyan-200 flex items-center gap-2 whitespace-nowrap">
          <svg
            viewBox="0 0 20 20"
            className="w-4 h-4 text-cyan-400 shrink-0"
            aria-hidden="true"
          >
            <circle
              cx="10"
              cy="10"
              r="7.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeOpacity="0.85"
            />
            <path
              d="M10 1.8v2.6M10 15.6v2.6M1.8 10h2.6M15.6 10h2.6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="10" cy="10" r="1.8" fill="#00F5D4" className="animate-pulse" />
          </svg>
          <span>CLICK TO CAPTURE MOUSE</span>
        </span>
        <span className="font-mono-num text-[10px] tracking-wider text-slate-300 mt-0.5 whitespace-nowrap">
          3D CAMERA LOCK · ESC TO UNLOCK
        </span>
      </button>
    </div>
  );
});
