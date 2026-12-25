import React, { useRef, useState } from 'react';
import { ACTOR_REGISTRY } from '../cats/registry';
import type { ActorId, CatId, HintStepDef } from '../types/level';
import type { ContextualPrompt } from '../types/game';
import { ActorPortrait, TreatIcon, YarnBallIcon } from './CatIcons';

export interface HudProps {
  levelId: string;
  levelName: string;
  levelSubtitle: string;
  isHub: boolean;
  unlockedActors: ActorId[];
  activeActorId: ActorId;
  treatsCollected: number;
  treatsTotal: number;
  prompt: ContextualPrompt;
  hintTier: 0 | 1 | 2 | 3;
  activeHint: HintStepDef | null;
  toast: string | null;
  muted: boolean;
  musicEnabled: boolean;
  rescuedCatBanner: { catId: CatId; greeting: string } | null;
  levelCompleteModal: { treatsCollected: number; treatsTotal: number; hasNextLevel: boolean } | null;
  onJoystickChange: (x: number, y: number) => void;
  onJumpHold: (held: boolean) => void;
  onAction: () => void;
  onSwitchActor: (id: ActorId) => void;
  onCallParty: () => void;
  onHintPress: () => void;
  onDismissHint: () => void;
  onReturnHub: () => void;
  onRestartLevel: () => void;
  onNextLevel: () => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onDismissRescue: () => void;
}

export const Hud: React.FC<HudProps> = ({
  levelName,
  levelSubtitle,
  isHub,
  unlockedActors,
  activeActorId,
  treatsCollected,
  treatsTotal,
  prompt,
  hintTier,
  activeHint,
  toast,
  muted,
  musicEnabled,
  rescuedCatBanner,
  levelCompleteModal,
  onJoystickChange,
  onJumpHold,
  onAction,
  onSwitchActor,
  onCallParty,
  onHintPress,
  onDismissHint,
  onReturnHub,
  onRestartLevel,
  onNextLevel,
  onResetCamera,
  onToggleMute,
  onToggleMusic,
  onDismissRescue,
}) => {
  // Floating virtual joystick state
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyVisual, setJoyVisual] = useState<{
    active: boolean;
    ox: number;
    oy: number;
    dx: number;
    dy: number;
  }>({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });

  const MAX_RADIUS = 52;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    joyOrigin.current = { x: e.clientX, y: e.clientY };
    setJoyVisual({ active: true, ox, oy, dx: 0, dy: 0 });
    onJoystickChange(0, 0);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    const rawX = e.clientX - joyOrigin.current.x;
    const rawY = e.clientY - joyOrigin.current.y;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, MAX_RADIUS);
    const nx = dist > 4 ? (rawX / dist) * (clamped / MAX_RADIUS) : 0;
    const ny = dist > 4 ? (rawY / dist) * (clamped / MAX_RADIUS) : 0;
    setJoyVisual((prev) => ({
      ...prev,
      dx: nx * MAX_RADIUS,
      dy: ny * MAX_RADIUS,
    }));
    onJoystickChange(nx, ny);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyVisual({ active: false, ox: 0, oy: 0, dx: 0, dy: 0 });
    onJoystickChange(0, 0);
  };

  const activeProfile = ACTOR_REGISTRY[activeActorId];
  const isGlider = activeActorId === 'zephyr';
  const actionHighlight = prompt.kind !== 'none' && prompt.kind !== 'glide';

  return (
    <div className="ps-hud-layer">
      {/* Top Bar */}
      <header className="ps-top-bar">
        <div className="ps-top-left">
          {!isHub && (
            <button
              type="button"
              className="ps-pill-btn"
              onClick={onReturnHub}
              title="Return to Sanctuary Hub"
            >
              🏠 Hub
            </button>
          )}
          <div className="ps-level-pill">
            <span className="ps-level-name">{levelName}</span>
            <span className="ps-level-sub">{levelSubtitle}</span>
          </div>
          {!isHub && treatsTotal > 0 && (
            <div className="ps-treats-pill" aria-label={`Golden Treats ${treatsCollected} of ${treatsTotal}`}>
              {Array.from({ length: treatsTotal }).map((_, i) => (
                <TreatIcon key={i} filled={i < treatsCollected} size={22} />
              ))}
            </div>
          )}
        </div>

        <div className="ps-top-right">
          {activeHint && (
            <button
              type="button"
              className={`ps-hint-btn ${hintTier > 0 ? 'is-active' : ''}`}
              onClick={onHintPress}
              title="Tap for a progressive hint"
            >
              <YarnBallIcon size={22} />
              <span>Hint{hintTier > 0 ? ` ${hintTier}/3` : ''}</span>
            </button>
          )}
          {!isHub && (
            <button type="button" className="ps-icon-btn" onClick={onRestartLevel} title="Restart Level">
              ↺
            </button>
          )}
          <button type="button" className="ps-icon-btn" onClick={onResetCamera} title="Center Camera" aria-label="Center Camera">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </button>
          <button
            type="button"
            className="ps-icon-btn"
            onClick={onToggleMusic}
            title={musicEnabled ? 'Mute Music' : 'Enable Music'}
            aria-label={musicEnabled ? 'Mute Music' : 'Enable Music'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
              {!musicEnabled && <line x1="2" y1="2" x2="22" y2="22" stroke="#ff85a1" strokeWidth="2.6" />}
            </svg>
          </button>
          <button
            type="button"
            className="ps-icon-btn"
            onClick={onToggleMute}
            title={muted ? 'Unmute All' : 'Mute All'}
            aria-label={muted ? 'Unmute All' : 'Mute All'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {muted ? (
                <path d="M23 9l-6 6M17 9l6 6" stroke="#ff85a1" strokeWidth="2.4" />
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
              )}
            </svg>
          </button>
        </div>
      </header>

      {/* Hint speech banner (Tier 2 & Tier 3) */}
      {hintTier >= 1 && activeHint && (
        <div className="ps-hint-banner" role="status">
          <div className="ps-hint-banner-head">
            <YarnBallIcon size={20} />
            <strong>
              {hintTier === 1
                ? `Hint 1/3 · Try ${ACTOR_REGISTRY[activeHint.recommendedActor].name}!`
                : hintTier === 2
                  ? 'Hint 2/3 · Paw Tip'
                  : 'Hint 3/3 · Follow the Glowing Paws!'}
            </strong>
            <button type="button" className="ps-mini-close" onClick={onDismissHint}>
              ✕
            </button>
          </div>
          {hintTier >= 2 ? (
            <p className="ps-hint-text">{activeHint.tier2Tip}</p>
          ) : (
            <p className="ps-hint-text">
              Look toward the golden light beam! Tap Hint again for a detailed tip.
            </p>
          )}
        </div>
      )}

      {/* Friendly Toast Feedback */}
      {toast && (
        <div className="ps-toast" role="status">
          {toast}
        </div>
      )}

      {/* Floating Left Virtual Joystick Zone */}
      <div
        className="ps-joy-zone"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
      >
        <div
          className={`ps-joy-base ${joyVisual.active ? 'is-active' : ''}`}
          style={
            joyVisual.active
              ? { left: `${joyVisual.ox}px`, top: `${joyVisual.oy}px` }
              : { left: '84px', bottom: '84px' }
          }
        >
          <div
            className="ps-joy-knob"
            style={{ transform: `translate(${joyVisual.dx}px, ${joyVisual.dy}px)` }}
          />
        </div>
      </div>

      {/* Bottom-Center Cat Switcher Bar */}
      <nav className="ps-cat-bar" aria-label="Switch Character or Cat">
        {unlockedActors.map((id) => {
          const prof = ACTOR_REGISTRY[id];
          const isCurrent = id === activeActorId;
          const isHinted = hintTier > 0 && activeHint?.recommendedActor === id && !isCurrent;
          return (
            <button
              key={id}
              type="button"
              className={`ps-cat-slot ${isCurrent ? 'is-current' : ''} ${isHinted ? 'is-hinted' : ''}`}
              style={{ '--accent': prof.accentColor } as React.CSSProperties}
              onClick={() => onSwitchActor(id)}
            >
              <ActorPortrait actorId={id} size={42} />
              <span className="ps-cat-name">{prof.name}</span>
            </button>
          );
        })}
        <div className="ps-ability-caption">{activeProfile.abilityName}</div>
      </nav>

      {/* Bottom-Right Touch Action Cluster */}
      <div className="ps-action-cluster">
        {unlockedActors.length > 1 && (
          <button
            type="button"
            className="ps-btn-call"
            onClick={onCallParty}
            title="Call your cats to your location"
          >
            <span className="ps-btn-emoji">🔔</span>
            <span>Call Team</span>
          </button>
        )}

        <button
          type="button"
          className={`ps-btn-action ${actionHighlight ? 'is-ready' : ''}`}
          onClick={onAction}
        >
          <span className="ps-btn-emoji">🐾</span>
          <span>{actionHighlight ? prompt.label : 'Action'}</span>
        </button>

        <button
          type="button"
          className="ps-btn-jump"
          onPointerDown={(e) => {
            e.stopPropagation();
            onJumpHold(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onJumpHold(false);
          }}
          onPointerLeave={() => onJumpHold(false)}
          onPointerCancel={() => onJumpHold(false)}
        >
          <span className="ps-btn-emoji">{isGlider ? '🪽' : '⬆️'}</span>
          <span>{isGlider ? 'Jump / Glide' : 'Jump'}</span>
        </button>
      </div>

      {/* Cat Rescue Celebration Card */}
      {rescuedCatBanner && (
        <div className="ps-modal-backdrop" role="dialog" aria-label="New Cat Joined">
          <div className="ps-modal-card">
            <div className="ps-modal-eyebrow">New Friend Joined Your Team!</div>
            <div className="ps-rescue-portrait">
              <ActorPortrait actorId={rescuedCatBanner.catId} size={86} />
            </div>
            <h2>
              {ACTOR_REGISTRY[rescuedCatBanner.catId].name} —{' '}
              {ACTOR_REGISTRY[rescuedCatBanner.catId].title}
            </h2>
            <p className="ps-modal-copy">&ldquo;{rescuedCatBanner.greeting}&rdquo;</p>
            <div className="ps-ability-chip">
              ✨ {ACTOR_REGISTRY[rescuedCatBanner.catId].abilityName}
            </div>
            <button type="button" className="ps-btn-primary" onClick={onDismissRescue}>
              Awesome! Let&apos;s Go!
            </button>
          </div>
        </div>
      )}

      {/* Level Complete Star Bell Modal */}
      {levelCompleteModal && (
        <div className="ps-modal-backdrop" role="dialog" aria-label="Island Restored">
          <div className="ps-modal-card">
            <div className="ps-modal-eyebrow">✨ Star Bell Restored! ✨</div>
            <h2>{levelName} Complete!</h2>
            <div className="ps-complete-treats">
              {Array.from({ length: levelCompleteModal.treatsTotal }).map((_, i) => (
                <TreatIcon key={i} filled={i < levelCompleteModal.treatsCollected} size={42} />
              ))}
            </div>
            <p className="ps-modal-copy">
              Golden Treats Collected: {levelCompleteModal.treatsCollected} /{' '}
              {levelCompleteModal.treatsTotal}
            </p>
            <div className="ps-modal-actions">
              {levelCompleteModal.hasNextLevel ? (
                <button type="button" className="ps-btn-primary" onClick={onNextLevel}>
                  Next Island ➜
                </button>
              ) : (
                <button type="button" className="ps-btn-primary" onClick={onReturnHub}>
                  Celebrate at Sanctuary Hub!
                </button>
              )}
              <button type="button" className="ps-btn-secondary" onClick={onReturnHub}>
                Back to Sanctuary
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
