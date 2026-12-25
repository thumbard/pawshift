import { ACTOR_REGISTRY } from '../cats/registry';
import type { LevelDef } from '../types/level';

export interface ValidationIssue {
  levelId: string;
  severity: 'error' | 'warning';
  message: string;
}

export function validateLevel(level: LevelDef, knownLevelIds?: Set<string>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const pushError = (message: string) =>
    issues.push({ levelId: level.id, severity: 'error', message });

  if (!level.id.trim()) pushError('Level id must be non-empty.');
  if (!level.name.trim()) pushError('Level name must be non-empty.');
  if (level.platforms.length === 0) pushError('Level must define at least one platform.');

  const platformIds = new Set<string>();
  for (const p of level.platforms) {
    if (platformIds.has(p.id)) pushError(`Duplicate platform id: ${p.id}`);
    platformIds.add(p.id);
    if (p.size[0] <= 0 || p.size[1] <= 0 || p.thickness <= 0) {
      pushError(`Platform ${p.id} must have positive size and thickness.`);
    }
  }

  // Validate starter actors
  if (!level.starterActors.includes('explorer')) {
    pushError('Level starterActors must include "explorer".');
  }
  for (const actorId of level.starterActors) {
    if (!ACTOR_REGISTRY[actorId]) {
      pushError(`Unknown starter actor id: ${actorId}`);
    }
  }

  // Check spawn point rests above at least one non-wall solid platform
  const [sx, sy, sz] = level.spawnPoint;
  const hasSpawnFloor = level.platforms.some((p) => {
    if (p.isWall || p.isWater || p.requiresSignal) return false;
    const hw = p.size[0] / 2;
    const hd = p.size[1] / 2;
    return (
      sx >= p.position[0] - hw &&
      sx <= p.position[0] + hw &&
      sz >= p.position[2] - hd &&
      sz <= p.position[2] + hd &&
      Math.abs(sy - p.position[1]) <= 1.0
    );
  });
  if (!hasSpawnFloor) {
    pushError(`Spawn point [${sx}, ${sy}, ${sz}] does not land on an initial solid platform.`);
  }

  // Collect all produced signals
  const producedSignals = new Set<string>();
  for (const plate of level.plates ?? []) producedSignals.add(plate.signalId);
  for (const sw of level.switches ?? []) producedSignals.add(sw.signalId);
  for (const gate of level.signalGates ?? []) producedSignals.add(gate.outputSignal);

  // Verify consumed signals exist
  const checkSignal = (sig: string | undefined, owner: string) => {
    if (sig && !producedSignals.has(sig)) {
      pushError(`${owner} references unknown signal "${sig}".`);
    }
  };

  for (const p of level.platforms) checkSignal(p.requiresSignal, `Platform ${p.id}`);
  for (const v of level.vents ?? []) checkSignal(v.requiresSignal, `Vent ${v.id}`);
  for (const u of level.updrafts ?? []) checkSignal(u.requiresSignal, `Updraft ${u.id}`);
  for (const gate of level.signalGates ?? []) {
    for (const req of gate.requireAll) {
      checkSignal(req, `SignalGate ${gate.outputSignal}`);
    }
  }
  if (level.goal) checkSignal(level.goal.requiresSignal, 'Goal');

  // Unique treat ids
  const treatIds = new Set<string>();
  for (const t of level.treats ?? []) {
    if (treatIds.has(t.id)) pushError(`Duplicate treat id: ${t.id}`);
    treatIds.add(t.id);
  }

  // Non-hub levels must have a goal
  if (!level.isHub && !level.goal) {
    pushError('Non-hub puzzle level must define a Star Bell goal.');
  }

  // Validate portal targets if catalog provided
  if (knownLevelIds) {
    for (const portal of level.portals ?? []) {
      if (portal.targetLevelId && !knownLevelIds.has(portal.targetLevelId)) {
        pushError(`Portal ${portal.id} targets unknown level "${portal.targetLevelId}".`);
      }
      if (
        portal.requiredCompletedLevelId &&
        !knownLevelIds.has(portal.requiredCompletedLevelId)
      ) {
        pushError(
          `Portal ${portal.id} requires unknown level "${portal.requiredCompletedLevelId}".`
        );
      }
    }
  }

  // Validate hints
  for (const hint of level.hints ?? []) {
    if (!ACTOR_REGISTRY[hint.recommendedActor]) {
      pushError(`Hint ${hint.id} references unknown actor "${hint.recommendedActor}".`);
    }
    checkSignal(hint.completeWhenSignal, `Hint ${hint.id}`);
  }

  return issues;
}
