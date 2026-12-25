import React from 'react';
import type { ActorId } from '../types/level';

export const ActorPortrait: React.FC<{ actorId: ActorId; size?: number }> = ({
  actorId,
  size = 44,
}) => {
  if (actorId === 'explorer') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill="#d8efff" />
        {/* Hat */}
        <ellipse cx="32" cy="22" rx="22" ry="6" fill="#e9b44c" stroke="#5a3b18" strokeWidth="2.5" />
        <path d="M16 21 Q32 4 48 21 Z" fill="#f4c55b" stroke="#5a3b18" strokeWidth="2.5" />
        {/* Face */}
        <circle cx="32" cy="36" r="14" fill="#f7cfb0" stroke="#5a3b18" strokeWidth="2.5" />
        <circle cx="26.5" cy="35" r="2.4" fill="#231f35" />
        <circle cx="37.5" cy="35" r="2.4" fill="#231f35" />
        <path d="M28 41 Q32 45 36 41" fill="none" stroke="#5a3b18" strokeWidth="2.2" strokeLinecap="round" />
        {/* Scarf */}
        <path d="M20 48 Q32 54 44 48" fill="none" stroke="#ff7a59" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  }

  if (actorId === 'pip') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill="#fff0db" />
        <polygon points="15,30 18,12 29,23" fill="#ffab5e" stroke="#613615" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="49,30 46,12 35,23" fill="#ffab5e" stroke="#613615" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="18,26 20,17 26,23" fill="#ffb8c6" />
        <polygon points="46,26 44,17 38,23" fill="#ffb8c6" />
        <ellipse cx="32" cy="36" rx="16" ry="14" fill="#ffab5e" stroke="#613615" strokeWidth="2.5" />
        <ellipse cx="32" cy="41" rx="9" ry="6" fill="#fff6e8" />
        <circle cx="25" cy="34" r="3" fill="#1e5c45" />
        <circle cx="39" cy="34" r="3" fill="#1e5c45" />
        <circle cx="24" cy="33" r="1" fill="#ffffff" />
        <circle cx="38" cy="33" r="1" fill="#ffffff" />
        <polygon points="30,38 34,38 32,40.5" fill="#ff7b93" />
      </svg>
    );
  }

  if (actorId === 'bruno') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="34" r="24" fill="#f3e5d8" />
        {/* Fluffy Maine Coon mane */}
        <circle cx="32" cy="43" r="18" fill="#ead2b5" stroke="#52311b" strokeWidth="2.5" />
        <polygon points="13,29 17,9 29,22" fill="#8c5a3c" stroke="#52311b" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="51,29 47,9 35,22" fill="#8c5a3c" stroke="#52311b" strokeWidth="2.5" strokeLinejoin="round" />
        <ellipse cx="32" cy="35" rx="17" ry="14" fill="#8c5a3c" stroke="#52311b" strokeWidth="2.5" />
        <ellipse cx="32" cy="40" rx="9" ry="6" fill="#ead2b5" />
        <circle cx="25" cy="33" r="2.8" fill="#f4b942" />
        <circle cx="39" cy="33" r="2.8" fill="#f4b942" />
        <circle cx="25" cy="33" r="1.4" fill="#231c1a" />
        <circle cx="39" cy="33" r="1.4" fill="#231c1a" />
        <polygon points="29.5,38 34.5,38 32,41" fill="#d9758b" />
      </svg>
    );
  }

  // Zephyr (Winged Sky Cat)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="34" r="24" fill="#e0f4ff" />
      {/* Mini wings */}
      <path d="M12 38 Q4 26 16 26 Z" fill="#ffffff" stroke="#2c7bb6" strokeWidth="2" />
      <path d="M52 38 Q60 26 48 26 Z" fill="#ffffff" stroke="#2c7bb6" strokeWidth="2" />
      <polygon points="16,30 19,13 29,24" fill="#7cc7ff" stroke="#214f75" strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="48,30 45,13 35,24" fill="#7cc7ff" stroke="#214f75" strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="32" cy="36" rx="15.5" ry="13.5" fill="#f4faff" stroke="#214f75" strokeWidth="2.5" />
      <circle cx="25.5" cy="34.5" r="2.9" fill="#1d75d8" />
      <circle cx="38.5" cy="34.5" r="2.9" fill="#1d75d8" />
      <circle cx="24.5" cy="33.5" r="1" fill="#ffffff" />
      <circle cx="37.5" cy="33.5" r="1" fill="#ffffff" />
      <polygon points="30,38.5 34,38.5 32,41" fill="#ff8fa3" />
    </svg>
  );
};

export const TreatIcon: React.FC<{ filled?: boolean; size?: number }> = ({
  filled = true,
  size = 22,
}) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <path
      d="M11 16 C11 10 19 8 25 16 C19 24 11 22 11 16 Z M11 16 L5 11 L6.5 16 L5 21 Z"
      fill={filled ? '#ffd166' : 'rgba(255,255,255,0.28)'}
      stroke={filled ? '#8c5319' : 'rgba(255,255,255,0.5)'}
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

export const YarnBallIcon: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="15" cy="16" r="10.5" fill="#ff85a1" stroke="#6b2139" strokeWidth="2" />
    <path
      d="M8 12 Q16 14 23 10 M7 17 Q16 20 24 16 M10 23 Q17 20 22 23 M24 22 Q29 24 28 28"
      fill="none"
      stroke="#fff0f3"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
