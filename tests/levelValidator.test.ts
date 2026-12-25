import { describe, expect, it } from 'vitest';
import { validateLevel } from '../src/engine/levelValidator';
import { ALL_LEVELS, HUB_LEVEL, PLAYABLE_LEVELS } from '../src/levels';

describe('Level data integrity', () => {
  const knownIds = new Set(ALL_LEVELS.map((l) => l.id));

  for (const level of ALL_LEVELS) {
    it(`validates ${level.id} with zero errors`, () => {
      const issues = validateLevel(level, knownIds);
      const errors = issues.filter((i) => i.severity === 'error');
      expect(errors).toEqual([]);
    });
  }

  it('hub links to all playable v0.1 levels', () => {
    const portalTargets = new Set(
      (HUB_LEVEL.portals ?? []).map((p) => p.targetLevelId).filter(Boolean)
    );
    for (const lvl of PLAYABLE_LEVELS) {
      expect(portalTargets.has(lvl.id)).toBe(true);
    }
  });

  it('every playable level has 3 Golden Treats, a Star Bell goal, and progressive hints', () => {
    for (const lvl of PLAYABLE_LEVELS) {
      expect(lvl.treats?.length).toBe(3);
      expect(lvl.goal).toBeDefined();
      expect((lvl.hints?.length ?? 0)).toBeGreaterThanOrEqual(3);
    }
  });
});
