import type { CatId } from '../types/level';
import type { SaveData } from '../types/game';

const STORAGE_KEY = 'pawshift_save_v1';

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    unlockedCats: ['pip'],
    completedLevels: [],
    collectedTreatsByLevel: {},
    muted: false,
    musicEnabled: true,
  };
}

export function loadSave(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    const unlockedSet = new Set<CatId>(['pip', ...(parsed.unlockedCats ?? [])]);
    return {
      version: 1,
      unlockedCats: Array.from(unlockedSet),
      completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
      collectedTreatsByLevel:
        parsed.collectedTreatsByLevel && typeof parsed.collectedTreatsByLevel === 'object'
          ? parsed.collectedTreatsByLevel
          : {},
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : defaults.musicEnabled,
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function resetSave(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}

export function getTotalTreatsCollected(save: SaveData): number {
  return Object.values(save.collectedTreatsByLevel).reduce((sum, arr) => sum + arr.length, 0);
}
