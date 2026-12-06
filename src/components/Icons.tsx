import React from 'react';
import { PowerUpType } from '../game/types';

export function NeonBombTitleLogo({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 136"
      className={className}
      role="img"
      aria-label="Neon Bomb Survival"
    >
      <defs>
        <linearGradient id="nbs-cyan-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="48%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient id="nbs-hot-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FF9100" />
          <stop offset="55%" stopColor="#FF2E63" />
          <stop offset="100%" stopColor="#D946EF" />
        </linearGradient>
        <linearGradient id="nbs-rail-pulse" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.2" />
          <stop offset="50%" stopColor="#00F5D4" stopOpacity="1" />
          <stop offset="100%" stopColor="#D946EF" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Top decorative neon rail with animated energy nodes */}
      <path
        d="M44 18 L184 18 L196 10 L364 10 L376 18 L516 18"
        fill="none"
        stroke="url(#nbs-rail-pulse)"
        strokeWidth="2.5"
      />
      <circle cx="44" cy="18" r="3.5" fill="#00E5FF" className="animate-title-node" />
      <circle cx="196" cy="10" r="2.5" fill="#00F5D4" />
      <circle cx="364" cy="10" r="2.5" fill="#A855F7" />
      <circle cx="516" cy="18" r="3.5" fill="#EC4899" className="animate-title-node" />

      {/* Outer holographic corner brackets */}
      <path
        d="M26 34 L14 34 L14 74 L26 74"
        fill="none"
        stroke="#00E5FF"
        strokeWidth="2"
        strokeOpacity="0.65"
      />
      <path
        d="M534 34 L546 34 L546 74 L534 74"
        fill="none"
        stroke="#D946EF"
        strokeWidth="2"
        strokeOpacity="0.65"
      />

      {/* Main Title: NEON BOMB */}
      <text
        x="280"
        y="71"
        textAnchor="middle"
        fontFamily="'Chakra Petch', system-ui, sans-serif"
        fontWeight="700"
        fontSize="58"
        letterSpacing="6"
        fill="url(#nbs-cyan-grad)"
        stroke="#04081A"
        strokeWidth="8"
        paintOrder="stroke fill"
      >
        NEON BOMB
      </text>

      {/* Sub-title plaque: SURVIVAL */}
      <path
        d="M142 84 L418 84 L402 120 L158 120 Z"
        fill="rgba(8, 13, 40, 0.94)"
        stroke="url(#nbs-hot-grad)"
        strokeWidth="2.2"
      />
      <path
        d="M110 102 L144 102 M416 102 L450 102"
        stroke="#00E5FF"
        strokeWidth="1.8"
        strokeOpacity="0.7"
      />
      <text
        x="280"
        y="108"
        textAnchor="middle"
        fontFamily="'Chakra Petch', system-ui, sans-serif"
        fontWeight="700"
        fontSize="24"
        letterSpacing="10"
        fill="url(#nbs-hot-grad)"
      >
        SURVIVAL
      </text>
    </svg>
  );
}

export function HeartIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 21.2l-1.45-1.32C5.4 15.16 2 12.08 2 8.28 2 5.2 4.42 2.8 7.5 2.8c1.74 0 3.41.81 4.5 2.09C13.09 3.61 14.76 2.8 16.5 2.8 19.58 2.8 22 5.2 22 8.28c0 3.8-3.4 6.88-8.55 11.6L12 21.2z"
        fill="#FF2E63"
        stroke="#090D24"
        strokeWidth="1.8"
      />
      <path
        d="M7.5 5.4c-1.4 0-2.5 1.1-2.5 2.5"
        fill="none"
        stroke="#FFC2D1"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#F59E0B" stroke="#090D24" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="7" fill="#FBBF24" stroke="#FEF08A" strokeWidth="1.5" />
      <path
        d="M12 7.5v9M9.5 10.2c0-1 1-1.7 2.5-1.7s2.5.7 2.5 1.7c0 1.8-5 1.6-5 3.6 0 1 1 1.7 2.5 1.7s2.5-.7 2.5-1.7"
        fill="none"
        stroke="#92400E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PauseIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="6" y="4" width="4.5" height="16" rx="1.4" fill="currentColor" />
      <rect x="13.5" y="4" width="4.5" height="16" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function VolumeIcon({
  muted,
  className = 'w-5 h-5',
}: {
  muted: boolean;
  className?: string;
}) {
  if (muted) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M11 5L6 9H2v6h4l5 4V5z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M22 9l-6 6M16 9l6 6"
          stroke="#FF2E63"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M11 5L6 9H2v6h4l5 4V5z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 8.5a5 5 0 010 7M18.8 5.5a9 9 0 010 13"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PowerUpIcon({
  type,
  className = 'w-5 h-5',
}: {
  type: PowerUpType;
  className?: string;
}) {
  switch (type) {
    case PowerUpType.SHIELD:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2.5L4.5 6v5.2c0 4.8 3.2 9.1 7.5 10.3 4.3-1.2 7.5-5.5 7.5-10.3V6L12 2.5z"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 6.5v11" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.8" />
        </svg>
      );
    case PowerUpType.SPEED:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M13.5 2L5 13h6l-1.5 9L19 11h-6l.5-9z"
            fill="currentColor"
            stroke="#060A1E"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case PowerUpType.SLOW_MOTION:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" strokeWidth="2.1" />
          <path
            d="M9 2.5h6M12 9v4l2.8 1.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case PowerUpType.MAGNET:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M6 5v7a6 6 0 0012 0V5"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="butt"
          />
          <rect x="4" y="3.5" width="4" height="3.2" rx="0.6" fill="#E2E8F0" />
          <rect x="16" y="3.5" width="4" height="3.2" rx="0.6" fill="#E2E8F0" />
        </svg>
      );
    case PowerUpType.DOUBLE_SCORE:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="16.5"
            textAnchor="middle"
            fontFamily="'Chakra Petch', sans-serif"
            fontWeight="700"
            fontSize="14.5"
            fill="currentColor"
          >
            x2
          </text>
        </svg>
      );
    case PowerUpType.FREEZE:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.4" fill="#FFFFFF" />
        </svg>
      );
  }
}
