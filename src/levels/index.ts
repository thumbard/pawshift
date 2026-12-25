import type { LevelDef } from '../types/level';
import hubJson from './hub.json';
import meadow1Json from './meadow-1.json';
import meadow2Json from './meadow-2.json';
import meadow3Json from './meadow-3.json';

export const HUB_LEVEL: LevelDef = hubJson as LevelDef;

export const PLAYABLE_LEVELS: LevelDef[] = [
  meadow1Json as LevelDef,
  meadow2Json as LevelDef,
  meadow3Json as LevelDef,
];

export const ALL_LEVELS: LevelDef[] = [HUB_LEVEL, ...PLAYABLE_LEVELS];

export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(
  ALL_LEVELS.map((l) => [l.id, l])
);

export function getNextLevelId(currentLevelId: string): string | null {
  const idx = PLAYABLE_LEVELS.findIndex((l) => l.id === currentLevelId);
  if (idx < 0 || idx + 1 >= PLAYABLE_LEVELS.length) return null;
  return PLAYABLE_LEVELS[idx + 1].id;
}
