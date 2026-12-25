import type { AbilityTag, ActorId, CatId, Vec3 } from './level';

export interface ActorProfile {
  id: ActorId;
  name: string;
  title: string;
  breed: string;
  abilityName: string;
  abilityHint: string;
  accentColor: string;
  furPrimary: string;
  furSecondary: string;
  eyeColor: string;
  moveSpeed: number;
  jumpSpeed: number;
  radius: number;
  height: number;
  weight: number;
  abilities: AbilityTag[];
  /** True for future biome cats already wired into the registry */
  comingSoonBiome?: string;
}

export type ActorAnimState =
  | 'idle'
  | 'sit'
  | 'walk'
  | 'jump'
  | 'glide'
  | 'push'
  | 'squeeze'
  | 'swim'
  | 'bubble'
  | 'celebrate';

export interface ActorRuntimeState {
  id: ActorId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  grounded: boolean;
  gliding: boolean;
  inUpdraft: boolean;
  pushing: boolean;
  animState: ActorAnimState;
  lastSafePos: Vec3;
  bubbleTimer: number;
  bubbleStartPos: Vec3;
  ventTravel: {
    ventId: string;
    from: Vec3;
    to: Vec3;
    progress: number;
  } | null;
}

export interface CrateRuntimeState {
  id: string;
  x: number;
  y: number;
  z: number;
  size: number;
  heavy: boolean;
}

export interface SaveData {
  version: number;
  unlockedCats: CatId[];
  completedLevels: string[];
  collectedTreatsByLevel: Record<string, string[]>;
  muted: boolean;
  musicEnabled: boolean;
}

export interface ContextualPrompt {
  kind: 'vent' | 'switch' | 'portal' | 'goal' | 'glide' | 'push' | 'none';
  label: string;
  targetId?: string;
  position?: Vec3;
}

export type SimEvent =
  | { type: 'switch_actor'; actorId: ActorId }
  | { type: 'jump'; actorId: ActorId }
  | { type: 'vent_enter'; actorId: ActorId; ventId: string }
  | { type: 'signal_changed'; signalId: string; active: boolean; focusPos?: Vec3 }
  | { type: 'treat_collected'; treatId: string; count: number; total: number; position: Vec3 }
  | { type: 'cat_rescued'; catId: CatId; greeting: string; position: Vec3 }
  | { type: 'bubble_rescue'; actorId: ActorId; position: Vec3 }
  | { type: 'call_party'; position: Vec3 }
  | { type: 'level_complete'; levelId: string; treatsCollected: number; treatsTotal: number }
  | { type: 'portal_enter'; targetLevelId: string }
  | { type: 'toast'; message: string };
