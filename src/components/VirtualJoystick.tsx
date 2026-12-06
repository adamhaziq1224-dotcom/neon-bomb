import React, { memo, useCallback, useEffect, useRef } from 'react';

interface VirtualJoystickProps {
  visible: boolean;
  onVectorChange: (x: number, y: number) => void;
}

const MAX_TRAVEL = 36;
const DEADZONE = 0.08;

export const VirtualJoystick = memo(function VirtualJoystick({
  visible,
  onVectorChange,
}: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef({ cx: 0, cy: 0 });

  const setVisualState = useCallback((active: boolean, ox: number, oy: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;
    }
    if (baseRef.current) {
      baseRef.current.style.opacity = active ? '0.96' : '0.68';
    }
  }, []);

  const releaseStick = useCallback(() => {
    pointerIdRef.current = null;
    setVisualState(false, 0, 0);
    onVectorChange(0, 0);
  }, [onVectorChange, setVisualState]);

  useEffect(() => {
    if (!visible) {
      releaseStick();
    }
  }, [visible, releaseStick]);

  useEffect(() => {
    window.addEventListener('blur', releaseStick);
    return () => window.removeEventListener('blur', releaseStick);
  }, [releaseStick]);

  const updateFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const dx = clientX - centerRef.current.cx;
      const dy = clientY - centerRef.current.cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(MAX_TRAVEL, dist);
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : 0;

      const ox = nx * clampedDist;
      const oy = ny * clampedDist;
      setVisualState(true, ox, oy);

      const mag = clampedDist / MAX_TRAVEL;
      if (mag < DEADZONE) {
        onVectorChange(0, 0);
      } else {
        onVectorChange(nx * mag, ny * mag);
      }
    },
    [onVectorChange, setVisualState]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = baseRef.current;
    if (el) {
      // Cache bounding rect once per gesture (avoids layout reflow on every pointermove!)
      const rect = el.getBoundingClientRect();
      centerRef.current.cx = rect.left + rect.width * 0.5;
      centerRef.current.cy = rect.top + rect.height * 0.5;
    }
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable on this browser/WebView
    }
    updateFromPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    releaseStick();
  };

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 md:bottom-6 md:left-6 z-20 pointer-events-auto touch-none hud-contain"
      data-testid="virtual-joystick"
    >
      <div
        ref={baseRef}
        role="application"
        aria-label="Virtual movement joystick"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-[92px] h-[92px] sm:w-[110px] sm:h-[110px] md:w-[118px] md:h-[118px] rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing"
        style={{
          opacity: 0.68,
          background:
            'radial-gradient(circle, rgba(14, 26, 68, 0.55) 0%, rgba(9, 16, 44, 0.72) 70%, rgba(0, 229, 255, 0.14) 100%)',
          border: '2px solid rgba(56, 189, 248, 0.58)',
        }}
      >
        {/* Subtle cardinal direction chevrons matching reference concept art */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <path d="M44 16 L50 10 L56 16" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.65" />
          <path d="M44 84 L50 90 L56 84" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.65" />
          <path d="M16 44 L10 50 L16 56" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.65" />
          <path d="M84 44 L90 50 L84 56" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.65" />
        </svg>

        {/* Draggable neon thumbstick knob (GPU transform via ref — zero React re-renders!) */}
        <div
          ref={knobRef}
          className="w-11 h-11 md:w-12 md:h-12 rounded-full pointer-events-none will-change-transform"
          style={{
            transform: 'translate3d(0px, 0px, 0)',
            background:
              'radial-gradient(circle at 35% 35%, #7DD3FC 0%, #0EA5E9 55%, #1D4ED8 100%)',
            border: '2px solid rgba(224, 242, 254, 0.85)',
          }}
        />
      </div>
    </div>
  );
});
