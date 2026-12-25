import React from 'react';
import { ActorPortrait } from './CatIcons';

interface TitleOverlayProps {
  hasProgress: boolean;
  totalTreats: number;
  completedCount: number;
  onStart: () => void;
  onReset: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasProgress,
  totalTreats,
  completedCount,
  onStart,
  onReset,
}) => {
  return (
    <div className="ps-title-backdrop" role="dialog" aria-label="Pawshift Title Screen">
      <div className="ps-title-card">
        <div className="ps-title-badge">Sky-Isle Cat Adventure · v0.1</div>
        <h1 className="ps-title-heading">PAWSHIFT</h1>
        <p className="ps-title-tagline">
          Team up with your magical cats, shift control anytime, and restore the Star Bells across
          the floating islands!
        </p>

        <div className="ps-title-roster" aria-hidden="true">
          <ActorPortrait actorId="explorer" size={50} />
          <ActorPortrait actorId="pip" size={50} />
          <ActorPortrait actorId="bruno" size={50} />
          <ActorPortrait actorId="zephyr" size={50} />
        </div>

        {hasProgress && (
          <div className="ps-title-stats">
            <span>Islands Restored: {completedCount}/3</span>
            <span>·</span>
            <span>Golden Treats: {totalTreats}/9</span>
          </div>
        )}

        <div className="ps-title-actions">
          <button type="button" className="ps-btn-primary" onClick={onStart}>
            {hasProgress ? 'Continue Adventure' : 'Start Adventure'}
          </button>
          {hasProgress && (
            <button type="button" className="ps-btn-ghost" onClick={onReset}>
              Start Fresh Save
            </button>
          )}
        </div>

        <p className="ps-title-controls-note">
          Touch: Drag left to move · Swipe sky to orbit · Tap cats to switch
          <br />
          Keyboard: WASD / Arrows · Space Jump · E Action · 1–4 Switch · C Call Team
        </p>
      </div>
    </div>
  );
};
