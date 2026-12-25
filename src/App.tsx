import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { soundEngine } from './audio/soundEngine';
import { GameSimulation } from './engine/simulation';
import {
  getTotalTreatsCollected,
  loadSave,
  persistSave,
  resetSave,
} from './engine/saveStore';
import { getNextLevelId, HUB_LEVEL, LEVEL_BY_ID } from './levels';
import { GameScene } from './renderer/GameScene';
import type { ActorId, CatId, HintStepDef } from './types/level';
import type { ContextualPrompt, SaveData, SimEvent } from './types/game';
import { Hud } from './ui/Hud';
import { TitleOverlay } from './ui/TitleOverlay';

function gentleHaptic(style: ImpactStyle = ImpactStyle.Light): void {
  Haptics.impact({ style }).catch(() => {
    // Web browser without Capacitor native bridge — safe no-op
  });
}

interface HudSnapshot {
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
}

function readHudSnapshot(sim: GameSimulation): HudSnapshot {
  return {
    levelId: sim.level.id,
    levelName: sim.level.name,
    levelSubtitle: sim.level.subtitle,
    isHub: Boolean(sim.level.isHub),
    unlockedActors: [...sim.unlockedActors],
    activeActorId: sim.activeActorId,
    treatsCollected: sim.collectedTreats.size,
    treatsTotal: sim.level.treats?.length ?? 0,
    prompt: sim.getContextualPrompt(),
    hintTier: sim.hintTier,
    activeHint: sim.getActiveHintStep(),
  };
}

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GameScene | null>(null);
  const saveRef = useRef<SaveData>(loadSave());
  const toastTimerRef = useRef<number | null>(null);

  const [saveState, setSaveState] = useState<SaveData>(saveRef.current);
  const [showTitle, setShowTitle] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [rescuedBanner, setRescuedBanner] = useState<{ catId: CatId; greeting: string } | null>(
    null
  );
  const [completeModal, setCompleteModal] = useState<{
    treatsCollected: number;
    treatsTotal: number;
    hasNextLevel: boolean;
  } | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initialSim = new GameSimulation(
      HUB_LEVEL,
      saveRef.current.unlockedCats,
      [],
      saveRef.current.completedLevels
    );
    return readHudSnapshot(initialSim);
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    const next = updater(saveRef.current);
    saveRef.current = next;
    persistSave(next);
    setSaveState(next);
  }, []);

  const loadLevelById = useCallback(
    (levelId: string) => {
      const def = LEVEL_BY_ID[levelId] ?? HUB_LEVEL;
      const savedTreats = saveRef.current.collectedTreatsByLevel[def.id] ?? [];
      const nextSim = new GameSimulation(
        def,
        saveRef.current.unlockedCats,
        savedTreats,
        saveRef.current.completedLevels
      );
      setCompleteModal(null);
      setRescuedBanner(null);
      sceneRef.current?.loadSimulation(nextSim);
      setHud(readHudSnapshot(nextSim));
    },
    []
  );

  const handleEvents = useCallback(
    (events: SimEvent[]) => {
      const currentSim = sceneRef.current?.getSimulation();
      for (const ev of events) {
        switch (ev.type) {
          case 'switch_actor':
            soundEngine.playActorSwitch(ev.actorId);
            gentleHaptic(ImpactStyle.Light);
            break;
          case 'jump':
            soundEngine.playJump();
            break;
          case 'vent_enter':
            soundEngine.playVent();
            gentleHaptic(ImpactStyle.Light);
            break;
          case 'signal_changed':
            soundEngine.playSignal(ev.active);
            if (ev.active) gentleHaptic(ImpactStyle.Medium);
            break;
          case 'call_party':
            soundEngine.playCallParty();
            gentleHaptic(ImpactStyle.Light);
            break;
          case 'bubble_rescue':
            soundEngine.playBubbleRescue();
            showToast('Floating safely back to the ledge!');
            break;
          case 'treat_collected':
            soundEngine.playTreat();
            gentleHaptic(ImpactStyle.Medium);
            showToast(`Golden Treat ${ev.count}/${ev.total}!`);
            if (currentSim) {
              const lvlId = currentSim.level.id;
              updateSave((prev) => {
                const existing = new Set(prev.collectedTreatsByLevel[lvlId] ?? []);
                existing.add(ev.treatId);
                return {
                  ...prev,
                  collectedTreatsByLevel: {
                    ...prev.collectedTreatsByLevel,
                    [lvlId]: Array.from(existing),
                  },
                };
              });
            }
            break;
          case 'cat_rescued':
            soundEngine.playFanfare();
            gentleHaptic(ImpactStyle.Heavy);
            setRescuedBanner({ catId: ev.catId, greeting: ev.greeting });
            updateSave((prev) => {
              const unlocked = new Set(prev.unlockedCats);
              unlocked.add(ev.catId);
              return { ...prev, unlockedCats: Array.from(unlocked) };
            });
            break;
          case 'level_complete':
            soundEngine.playFanfare();
            gentleHaptic(ImpactStyle.Heavy);
            updateSave((prev) => {
              const completed = new Set(prev.completedLevels);
              completed.add(ev.levelId);
              return { ...prev, completedLevels: Array.from(completed) };
            });
            setCompleteModal({
              treatsCollected: ev.treatsCollected,
              treatsTotal: ev.treatsTotal,
              hasNextLevel: getNextLevelId(ev.levelId) !== null,
            });
            break;
          case 'portal_enter':
            soundEngine.playCallParty();
            loadLevelById(ev.targetLevelId);
            break;
          case 'toast':
            showToast(ev.message);
            break;
        }
      }
    },
    [loadLevelById, showToast, updateSave]
  );

  useEffect(() => {
    soundEngine.setSettings(saveRef.current.muted, saveRef.current.musicEnabled);
    const host = canvasHostRef.current;
    if (!host) return;

    const initialSim = new GameSimulation(
      HUB_LEVEL,
      saveRef.current.unlockedCats,
      [],
      saveRef.current.completedLevels
    );

    const gameScene = new GameScene(host, initialSim, {
      onEvents: handleEvents,
      onHudSync: () => {
        const s = gameScene.getSimulation();
        setHud(readHudSnapshot(s));
      },
    });
    sceneRef.current = gameScene;
    setHud(readHudSnapshot(initialSim));

    return () => {
      gameScene.dispose();
      sceneRef.current = null;
    };
  }, [handleEvents]);

  const handleStartFromTitle = () => {
    soundEngine.unlock();
    soundEngine.playCallParty();
    setShowTitle(false);
  };

  const handleResetSave = () => {
    const fresh = resetSave();
    saveRef.current = fresh;
    setSaveState(fresh);
    loadLevelById('hub');
    showToast('Started a fresh adventure!');
  };

  const handleHintPress = () => {
    const sim = sceneRef.current?.getSimulation();
    if (!sim) return;
    soundEngine.unlock();
    const { step, tier } = sim.requestNextHint();
    if (step && tier > 0) {
      soundEngine.playSignal(true);
      sceneRef.current?.focusTemporarily(step.tier1Focus, 1.8);
    }
    setHud(readHudSnapshot(sim));
  };

  const handleToggleMute = () => {
    updateSave((prev) => {
      const muted = !prev.muted;
      soundEngine.setSettings(muted, prev.musicEnabled);
      return { ...prev, muted };
    });
  };

  const handleToggleMusic = () => {
    updateSave((prev) => {
      const musicEnabled = !prev.musicEnabled;
      soundEngine.setSettings(prev.muted, musicEnabled);
      return { ...prev, musicEnabled };
    });
  };

  const hasProgress =
    saveState.completedLevels.length > 0 || getTotalTreatsCollected(saveState) > 0;

  return (
    <div className="ps-app-shell">
      <div className="ps-canvas-host" ref={canvasHostRef} />

      {showTitle ? (
        <TitleOverlay
          hasProgress={hasProgress}
          totalTreats={getTotalTreatsCollected(saveState)}
          completedCount={saveState.completedLevels.length}
          onStart={handleStartFromTitle}
          onReset={handleResetSave}
        />
      ) : (
        <Hud
          levelId={hud.levelId}
          levelName={hud.levelName}
          levelSubtitle={hud.levelSubtitle}
          isHub={hud.isHub}
          unlockedActors={hud.unlockedActors}
          activeActorId={hud.activeActorId}
          treatsCollected={hud.treatsCollected}
          treatsTotal={hud.treatsTotal}
          prompt={hud.prompt}
          hintTier={hud.hintTier}
          activeHint={hud.activeHint}
          toast={toast}
          muted={saveState.muted}
          musicEnabled={saveState.musicEnabled}
          rescuedCatBanner={rescuedBanner}
          levelCompleteModal={completeModal}
          onJoystickChange={(x, y) => sceneRef.current?.setJoystick(x, y)}
          onJumpHold={(held) => sceneRef.current?.setJumpHeld(held)}
          onAction={() => {
            soundEngine.unlock();
            sceneRef.current?.triggerAction();
          }}
          onSwitchActor={(id) => {
            soundEngine.unlock();
            sceneRef.current?.getSimulation().switchActor(id);
          }}
          onCallParty={() => {
            soundEngine.unlock();
            sceneRef.current?.getSimulation().callParty();
          }}
          onHintPress={handleHintPress}
          onDismissHint={() => {
            const sim = sceneRef.current?.getSimulation();
            if (sim) {
              sim.clearHint();
              setHud(readHudSnapshot(sim));
            }
          }}
          onReturnHub={() => loadLevelById('hub')}
          onRestartLevel={() => loadLevelById(hud.levelId)}
          onNextLevel={() => {
            const next = getNextLevelId(hud.levelId);
            loadLevelById(next ?? 'hub');
          }}
          onResetCamera={() => sceneRef.current?.resetCameraYaw()}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onDismissRescue={() => setRescuedBanner(null)}
        />
      )}
    </div>
  );
};

export default App;
