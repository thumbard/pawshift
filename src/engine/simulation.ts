import { ACTOR_REGISTRY, hasAbility } from '../cats/registry';
import type {
  ActorId,
  CatId,
  HintStepDef,
  LevelDef,
  PlatformDef,
  Vec3,
} from '../types/level';
import type {
  ActorRuntimeState,
  ContextualPrompt,
  CrateRuntimeState,
  SimEvent,
} from '../types/game';

export interface SimInput {
  /** Normalized world-space X movement (-1..1) */
  moveX: number;
  /** Normalized world-space Z movement (-1..1) */
  moveZ: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  actionPressed: boolean;
}

export interface PlatformRuntimeState {
  def: PlatformDef;
  progress: number;
  active: boolean;
  /** Current world top-surface center */
  x: number;
  y: number;
  z: number;
  solid: boolean;
}

const GRAVITY = -22.5;
const GLIDE_MAX_FALL = -1.9;
const UPDRAFT_RISE_SPEED = 6.8;
const COYOTE_DURATION = 0.14;
const BUBBLE_DURATION = 0.8;
const VENT_DURATION = 0.58;

export class GameSimulation {
  readonly level: LevelDef;
  readonly actors = new Map<ActorId, ActorRuntimeState>();
  readonly unlockedActors: ActorId[] = [];
  activeActorId: ActorId = 'explorer';

  readonly platforms = new Map<string, PlatformRuntimeState>();
  readonly crates = new Map<string, CrateRuntimeState>();
  readonly platePressed = new Map<string, boolean>();
  readonly plateLatched = new Map<string, boolean>();
  readonly switchActivated = new Map<string, boolean>();
  readonly signals = new Map<string, boolean>();

  readonly collectedTreats = new Set<string>();
  readonly rescuedCats = new Set<CatId>();
  readonly completedLevels: Set<string>;

  levelCompleted = false;
  elapsedTime = 0;

  hintTier: 0 | 1 | 2 | 3 = 0;
  private lastHintStepId: string | null = null;
  private coyoteTimers = new Map<ActorId, number>();
  private toastCooldowns = new Map<string, number>();
  private pendingEvents: SimEvent[] = [];

  constructor(
    level: LevelDef,
    globalUnlockedCats: CatId[] = ['pip'],
    alreadyCollectedTreats: string[] = [],
    completedLevels: string[] = []
  ) {
    this.level = level;
    this.completedLevels = new Set(completedLevels);

    // Pre-populate already collected treats
    for (const id of alreadyCollectedTreats) {
      this.collectedTreats.add(id);
    }

    // Build platforms runtime
    for (const p of level.platforms) {
      this.platforms.set(p.id, {
        def: p,
        progress: 0,
        active: false,
        x: p.position[0],
        y: p.position[1],
        z: p.position[2],
        solid: !p.requiresSignal || Boolean(p.invertedSignal) || Boolean(p.moveOffset),
      });
    }

    // Build crates
    for (const c of level.crates ?? []) {
      this.crates.set(c.id, {
        id: c.id,
        x: c.position[0],
        y: c.position[1],
        z: c.position[2],
        size: c.size ?? 1.28,
        heavy: c.heavy,
      });
    }

    // Init plates & switches
    for (const plate of level.plates ?? []) {
      this.platePressed.set(plate.id, false);
      this.plateLatched.set(plate.id, false);
    }
    for (const sw of level.switches ?? []) {
      this.switchActivated.set(sw.id, false);
    }

    // Determine initial available actors in this level
    const available = new Set<ActorId>(level.starterActors);
    if (level.isHub) {
      for (const cat of globalUnlockedCats) {
        available.add(cat);
      }
    } else {
      // Also allow globally unlocked cats that aren't scheduled to be rescued in this level
      const rescueInThisLevel = new Set((level.rescueCats ?? []).map((r) => r.catId));
      for (const cat of globalUnlockedCats) {
        if (!rescueInThisLevel.has(cat)) {
          available.add(cat);
        }
      }
    }

    // Spawn actors in a clean cluster around spawnPoint
    const ordered: ActorId[] = ['explorer', 'pip', 'bruno', 'zephyr', 'marina'];
    let spawnIndex = 0;
    for (const id of ordered) {
      if (!available.has(id)) continue;
      const offset = this.getFormationOffset(spawnIndex);
      const sx = level.spawnPoint[0] + offset[0];
      const sy = level.spawnPoint[1];
      const sz = level.spawnPoint[2] + offset[1];
      this.unlockedActors.push(id);
      this.actors.set(id, this.createActorState(id, [sx, sy, sz]));
      spawnIndex++;
    }

    // Mark cats already rescued if they were already unlocked before entering (only in hub)
    if (level.isHub) {
      for (const cat of globalUnlockedCats) {
        this.rescuedCats.add(cat);
      }
    }

    this.activeActorId = this.unlockedActors[0] ?? 'explorer';
    this.updateSignalsAndPlatforms(0, true);
  }

  private getFormationOffset(index: number): [number, number] {
    if (index === 0) return [0, 0];
    const angle = ((index - 1) * Math.PI * 0.65) + Math.PI * 0.75;
    const dist = 1.25;
    return [Math.cos(angle) * dist, Math.sin(angle) * dist];
  }

  private createActorState(id: ActorId, pos: Vec3): ActorRuntimeState {
    return {
      id,
      x: pos[0],
      y: pos[1],
      z: pos[2],
      vx: 0,
      vy: 0,
      vz: 0,
      facingYaw: 0,
      grounded: true,
      gliding: false,
      inUpdraft: false,
      pushing: false,
      animState: id === this.activeActorId ? 'idle' : 'sit',
      lastSafePos: [...pos],
      bubbleTimer: 0,
      bubbleStartPos: [...pos],
      ventTravel: null,
    };
  }

  drainEvents(): SimEvent[] {
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  private emit(ev: SimEvent): void {
    this.pendingEvents.push(ev);
  }

  private emitToastOnce(key: string, message: string, cooldown = 2.6): void {
    const until = this.toastCooldowns.get(key) ?? 0;
    if (this.elapsedTime >= until) {
      this.toastCooldowns.set(key, this.elapsedTime + cooldown);
      this.emit({ type: 'toast', message });
    }
  }

  switchActor(actorId: ActorId): boolean {
    if (!this.actors.has(actorId) || this.activeActorId === actorId) return false;
    const prev = this.actors.get(this.activeActorId);
    if (prev && prev.ventTravel) return false; // Wait until Pip finishes squeezing
    if (prev) {
      prev.vx = 0;
      prev.vz = 0;
      prev.pushing = false;
      prev.gliding = false;
      if (prev.grounded) prev.animState = 'sit';
    }
    this.activeActorId = actorId;
    const next = this.actors.get(actorId);
    if (next && next.grounded) {
      next.animState = 'idle';
    }
    this.emit({ type: 'switch_actor', actorId });
    return true;
  }

  cycleActor(direction: 1 | -1 = 1): ActorId {
    if (this.unlockedActors.length <= 1) return this.activeActorId;
    const idx = this.unlockedActors.indexOf(this.activeActorId);
    const nextIdx = (idx + direction + this.unlockedActors.length) % this.unlockedActors.length;
    const nextId = this.unlockedActors[nextIdx];
    this.switchActor(nextId);
    return nextId;
  }

  callParty(): void {
    const leader = this.actors.get(this.activeActorId);
    if (!leader || leader.bubbleTimer > 0 || !leader.grounded) {
      this.emitToastOnce('call-air', 'Stand on solid ground to call your team!');
      return;
    }

    let slot = 1;
    for (const actor of this.actors.values()) {
      if (actor.id === leader.id) continue;
      if (actor.ventTravel) continue;
      const offset = this.getFormationOffset(slot++);
      const candidateX = leader.x + offset[0];
      const candidateZ = leader.z + offset[1];
      const floor = this.findSupportingFloor(candidateX, leader.y + 0.5, candidateZ, 0.25);
      if (floor && !floor.def.isWater && Math.abs(floor.y - leader.y) <= 0.7) {
        actor.x = candidateX;
        actor.y = floor.y;
        actor.z = candidateZ;
      } else {
        actor.x = leader.x;
        actor.y = leader.y;
        actor.z = leader.z;
      }
      actor.vx = 0;
      actor.vy = 0;
      actor.vz = 0;
      actor.grounded = true;
      actor.bubbleTimer = 0;
      actor.lastSafePos = [actor.x, actor.y, actor.z];
      actor.animState = 'sit';
    }

    this.emit({ type: 'call_party', position: [leader.x, leader.y, leader.z] });
    this.emitToastOnce('call-ok', 'Team regrouped!', 1.4);
  }

  getActiveActor(): ActorRuntimeState {
    return this.actors.get(this.activeActorId)!;
  }

  getActiveHintStep(): HintStepDef | null {
    const hints = this.level.hints ?? [];
    for (const step of hints) {
      const sigDone = step.completeWhenSignal ? Boolean(this.signals.get(step.completeWhenSignal)) : false;
      const catDone = step.completeWhenCatUnlocked
        ? this.actors.has(step.completeWhenCatUnlocked)
        : false;
      if (!sigDone && !catDone) {
        return step;
      }
    }
    return null;
  }

  requestNextHint(): { step: HintStepDef | null; tier: 0 | 1 | 2 | 3 } {
    const step = this.getActiveHintStep();
    if (!step) {
      this.hintTier = 0;
      return { step: null, tier: 0 };
    }
    if (this.lastHintStepId !== step.id) {
      this.lastHintStepId = step.id;
      this.hintTier = 1;
    } else {
      this.hintTier = (Math.min(3, this.hintTier + 1) as 1 | 2 | 3);
    }
    return { step, tier: this.hintTier };
  }

  clearHint(): void {
    this.hintTier = 0;
  }

  getContextualPrompt(): ContextualPrompt {
    const actor = this.getActiveActor();
    if (!actor || actor.bubbleTimer > 0 || actor.ventTravel) {
      return { kind: 'none', label: '' };
    }

    // 1. Check Goal Star Bell
    if (this.level.goal && !this.levelCompleted) {
      const unlocked =
        !this.level.goal.requiresSignal || Boolean(this.signals.get(this.level.goal.requiresSignal));
      if (unlocked && this.dist3(actor, this.level.goal.position) <= 2.15) {
        return {
          kind: 'goal',
          label: actor.id === 'explorer' ? 'Ring Star Bell!' : 'Bring Milo Here',
          position: this.level.goal.position,
        };
      }
    }

    // 2. Check Hub Portals
    for (const portal of this.level.portals ?? []) {
      if (this.dist3(actor, portal.position) <= 2.2) {
        const unlocked = this.isPortalUnlocked(portal);
        return {
          kind: 'portal',
          label: unlocked ? `Enter ${portal.label}` : portal.lockedReason ?? 'Locked',
          targetId: portal.id,
          position: portal.position,
        };
      }
    }

    // 3. Check Vents
    for (const vent of this.level.vents ?? []) {
      if (vent.requiresSignal && !this.signals.get(vent.requiresSignal)) continue;
      if (
        this.dist3(actor, vent.entryA) <= 1.75 ||
        this.dist3(actor, vent.entryB) <= 1.75
      ) {
        return {
          kind: 'vent',
          label: hasAbility(actor.id, 'squeeze') ? 'Squeeze Vent' : 'Need Pip!',
          targetId: vent.id,
          position:
            this.dist3(actor, vent.entryA) <= this.dist3(actor, vent.entryB)
              ? vent.entryA
              : vent.entryB,
        };
      }
    }

    // 4. Check Switches / Cranks / Wind Chimes
    for (const sw of this.level.switches ?? []) {
      if (this.switchActivated.get(sw.id)) continue;
      if (this.dist3(actor, sw.position) <= 1.95) {
        const canUse = !sw.requiredAbility || hasAbility(actor.id, sw.requiredAbility);
        const defaultLabel =
          sw.kind === 'crank'
            ? 'Turn Crank'
            : sw.kind === 'wind-chime'
              ? 'Ring Chime'
              : 'Press Button';
        return {
          kind: 'switch',
          label: canUse ? (sw.label ?? defaultLabel) : 'Need Milo!',
          targetId: sw.id,
          position: sw.position,
        };
      }
    }

    // 5. Updraft / Glide hint for Zephyr
    if (hasAbility(actor.id, 'glide') && (!actor.grounded || actor.inUpdraft)) {
      return { kind: 'glide', label: 'Hold to Glide' };
    }

    return { kind: 'none', label: '' };
  }

  isPortalUnlocked(portal: { requiredCompletedLevelId?: string; targetLevelId?: string }): boolean {
    if (!portal.targetLevelId) return false;
    if (!portal.requiredCompletedLevelId) return true;
    return this.completedLevels.has(portal.requiredCompletedLevelId);
  }

  step(dt: number, input: SimInput): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsedTime += clampedDt;

    // Step 1: Update active actor and parked actors
    for (const actor of this.actors.values()) {
      const isActive = actor.id === this.activeActorId;
      this.stepActor(actor, isActive ? input : null, clampedDt);
    }

    // Step 2: Check automatic pickups, rescues, proximity switches, and hub parade
    this.checkPickupsAndTriggers();

    // Step 3: Evaluate plates, signal gates, and smooth platform motion
    this.updateSignalsAndPlatforms(clampedDt, false);

    // Step 4: Reset hint tier automatically if current hint step was solved
    const activeHint = this.getActiveHintStep();
    if (this.lastHintStepId && (!activeHint || activeHint.id !== this.lastHintStepId)) {
      this.hintTier = 0;
      this.lastHintStepId = activeHint?.id ?? null;
    }
  }

  private stepActor(actor: ActorRuntimeState, input: SimInput | null, dt: number): void {
    const profile = ACTOR_REGISTRY[actor.id];

    // Bubble rescue animation
    if (actor.bubbleTimer > 0) {
      actor.bubbleTimer = Math.max(0, actor.bubbleTimer - dt);
      const t = 1 - actor.bubbleTimer / BUBBLE_DURATION;
      const ease = t * t * (3 - 2 * t);
      actor.x = actor.bubbleStartPos[0] + (actor.lastSafePos[0] - actor.bubbleStartPos[0]) * ease;
      actor.z = actor.bubbleStartPos[2] + (actor.lastSafePos[2] - actor.bubbleStartPos[2]) * ease;
      const arc = Math.sin(t * Math.PI) * 1.8;
      actor.y =
        actor.bubbleStartPos[1] + (actor.lastSafePos[1] + 0.15 - actor.bubbleStartPos[1]) * ease + arc;
      actor.animState = 'bubble';
      if (actor.bubbleTimer <= 0) {
        actor.x = actor.lastSafePos[0];
        actor.y = actor.lastSafePos[1];
        actor.z = actor.lastSafePos[2];
        actor.vx = 0;
        actor.vy = 0;
        actor.vz = 0;
        actor.grounded = true;
        actor.animState = actor.id === this.activeActorId ? 'idle' : 'sit';
      }
      return;
    }

    // Vent squeeze animation (Pip)
    if (actor.ventTravel) {
      actor.ventTravel.progress += dt / VENT_DURATION;
      const t = Math.min(1, actor.ventTravel.progress);
      const ease = t * t * (3 - 2 * t);
      actor.x =
        actor.ventTravel.from[0] + (actor.ventTravel.to[0] - actor.ventTravel.from[0]) * ease;
      actor.y =
        actor.ventTravel.from[1] +
        (actor.ventTravel.to[1] - actor.ventTravel.from[1]) * ease +
        Math.sin(t * Math.PI) * 0.2;
      actor.z =
        actor.ventTravel.from[2] + (actor.ventTravel.to[2] - actor.ventTravel.from[2]) * ease;
      actor.animState = 'squeeze';
      if (t >= 1) {
        actor.x = actor.ventTravel.to[0];
        actor.y = actor.ventTravel.to[1];
        actor.z = actor.ventTravel.to[2];
        actor.lastSafePos = [actor.x, actor.y, actor.z];
        actor.grounded = true;
        actor.ventTravel = null;
        actor.animState = 'idle';
      }
      return;
    }

    // Handle Hub auto-follow parade for inactive cats
    let moveX = input?.moveX ?? 0;
    let moveZ = input?.moveZ ?? 0;
    if (!input && this.level.isHub) {
      const leader = this.actors.get(this.activeActorId);
      if (leader) {
        const dx = leader.x - actor.x;
        const dz = leader.z - actor.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 3.1) {
          moveX = (dx / dist) * 0.72;
          moveZ = (dz / dist) * 0.72;
        }
      }
    }

    // Clamp movement vector length to 1
    const moveMag = Math.hypot(moveX, moveZ);
    if (moveMag > 1) {
      moveX /= moveMag;
      moveZ /= moveMag;
    }

    // Handle Action press for active actor
    if (input?.actionPressed) {
      this.handleAction(actor);
      if (actor.ventTravel) return;
    }

    // Horizontal velocity
    const speed = profile.moveSpeed;
    actor.vx = moveX * speed;
    actor.vz = moveZ * speed;
    if (moveMag > 0.08) {
      actor.facingYaw = Math.atan2(moveX, moveZ);
    }

    // Coyote timer
    const prevCoyote = this.coyoteTimers.get(actor.id) ?? 0;
    const coyote = actor.grounded ? COYOTE_DURATION : Math.max(0, prevCoyote - dt);
    this.coyoteTimers.set(actor.id, coyote);

    // Jump
    if (input?.jumpPressed && coyote > 0) {
      actor.vy = profile.jumpSpeed;
      actor.grounded = false;
      this.coyoteTimers.set(actor.id, 0);
      this.emit({ type: 'jump', actorId: actor.id });
    }

    // Check Updrafts (for Zephyr)
    actor.inUpdraft = false;
    let updraftTopY = -Infinity;
    if (hasAbility(actor.id, 'glide')) {
      for (const up of this.level.updrafts ?? []) {
        if (up.requiresSignal && !this.signals.get(up.requiresSignal)) continue;
        const horizDist = Math.hypot(actor.x - up.position[0], actor.z - up.position[2]);
        if (
          horizDist <= up.radius + profile.radius * 0.4 &&
          actor.y >= up.position[1] - 0.5 &&
          actor.y <= up.position[1] + up.height + 0.8
        ) {
          actor.inUpdraft = true;
          updraftTopY = Math.max(updraftTopY, up.position[1] + up.height);
        }
      }
    }

    // Gravity & Gliding
    actor.gliding = false;
    if (actor.inUpdraft && (input?.jumpHeld || !actor.grounded)) {
      actor.gliding = true;
      actor.grounded = false;
      if (actor.y < updraftTopY) {
        actor.vy = Math.min(UPDRAFT_RISE_SPEED, actor.vy + 26 * dt);
      } else {
        actor.vy = Math.max(-0.5, actor.vy - 4 * dt);
      }
    } else if (!actor.grounded && hasAbility(actor.id, 'glide') && input?.jumpHeld && actor.vy < 0) {
      actor.gliding = true;
      actor.vy = Math.max(GLIDE_MAX_FALL, actor.vy + GRAVITY * 0.35 * dt);
    } else {
      actor.vy += GRAVITY * dt;
    }

    // Move horizontally & resolve walls + crates
    const prevY = actor.y;
    actor.pushing = false;
    const nextX = actor.x + actor.vx * dt;
    const nextZ = actor.z + actor.vz * dt;

    const resolvedXZ = this.resolveHorizontalCollisions(actor, nextX, nextZ, dt);
    actor.x = resolvedXZ[0];
    actor.z = resolvedXZ[1];

    // Vertical movement & floor resolution
    actor.y += actor.vy * dt;
    const floor = this.findSupportingFloor(actor.x, prevY + 0.52, actor.z, profile.radius * 0.65);

    if (floor && actor.y <= floor.y && actor.vy <= 0.1) {
      if (floor.def.isWater && !hasAbility(actor.id, 'swim')) {
        this.triggerBubbleRescue(
          actor,
          'Splash! Only a swimming cat can cross deep water.'
        );
        return;
      }
      actor.y = floor.y;
      actor.vy = 0;
      actor.grounded = true;
      actor.gliding = false;
      // Record safe point when standing comfortably on a solid non-water platform
      if (!floor.def.isWater) {
        const margin = 0.4;
        const hw = Math.max(0.1, floor.def.size[0] / 2 - margin);
        const hd = Math.max(0.1, floor.def.size[1] / 2 - margin);
        if (
          Math.abs(actor.x - floor.x) <= hw &&
          Math.abs(actor.z - floor.z) <= hd
        ) {
          actor.lastSafePos = [actor.x, floor.y, actor.z];
        }
      }
    } else {
      actor.grounded = false;
    }

    // Check fall boundary -> gentle zero-fail bubble rescue!
    if (actor.y < this.level.fallY) {
      this.triggerBubbleRescue(actor);
      return;
    }

    // Set animation state
    if (this.levelCompleted) {
      actor.animState = 'celebrate';
    } else if (actor.gliding) {
      actor.animState = 'glide';
    } else if (!actor.grounded) {
      actor.animState = 'jump';
    } else if (actor.pushing) {
      actor.animState = 'push';
    } else if (moveMag > 0.08) {
      actor.animState = 'walk';
    } else {
      actor.animState = actor.id === this.activeActorId ? 'idle' : 'sit';
    }
  }

  private triggerBubbleRescue(actor: ActorRuntimeState, customToast?: string): void {
    actor.bubbleTimer = BUBBLE_DURATION;
    actor.bubbleStartPos = [actor.x, actor.y, actor.z];
    actor.vx = 0;
    actor.vy = 0;
    actor.vz = 0;
    actor.gliding = false;
    actor.animState = 'bubble';
    this.emit({ type: 'bubble_rescue', actorId: actor.id, position: [actor.x, actor.y, actor.z] });
    if (customToast) {
      this.emitToastOnce('water-rescue', customToast);
    }
  }

  private resolveHorizontalCollisions(
    actor: ActorRuntimeState,
    targetX: number,
    targetZ: number,
    dt: number
  ): [number, number] {
    const profile = ACTOR_REGISTRY[actor.id];
    let x = targetX;
    let z = targetZ;

    // 1. Solid walls & elevated blocks blocking actor torso
    for (const p of this.platforms.values()) {
      if (!p.solid) continue;
      const topY = p.y;
      const botY = p.y - p.def.thickness;
      const isBlockingHeight = p.def.isWall
        ? actor.y < topY - 0.15 && actor.y + profile.height > botY + 0.1
        : actor.y + 0.45 < topY && actor.y + profile.height > botY + 0.1;
      if (!isBlockingHeight) continue;

      const hw = p.def.size[0] / 2 + profile.radius;
      const hd = p.def.size[1] / 2 + profile.radius;
      const dx = x - p.x;
      const dz = z - p.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (penX < penZ) {
          x += dx >= 0 ? penX : -penX;
        } else {
          z += dz >= 0 ? penZ : -penZ;
        }
      }
    }

    // 2. Pushable crates
    for (const crate of this.crates.values()) {
      const half = crate.size / 2;
      const crateTop = crate.y + crate.size;
      if (actor.y >= crateTop - 0.25 || actor.y + profile.height <= crate.y + 0.1) continue;

      const combined = half + profile.radius;
      const dx = x - crate.x;
      const dz = z - crate.z;
      if (Math.abs(dx) < combined && Math.abs(dz) < combined) {
        const penX = combined - Math.abs(dx);
        const penZ = combined - Math.abs(dz);
        const pushAxisX = penX < penZ;

        const canPush = !crate.heavy || hasAbility(actor.id, 'push');
        if (canPush && actor.id === this.activeActorId && actor.grounded) {
          const pushSpeed = 3.2;
          const pushDirX = pushAxisX ? (dx < 0 ? 1 : -1) : 0;
          const pushDirZ = pushAxisX ? 0 : dz < 0 ? 1 : -1;
          const desiredCrateX = crate.x + pushDirX * pushSpeed * dt;
          const desiredCrateZ = crate.z + pushDirZ * pushSpeed * dt;

          if (this.canCrateMoveTo(crate, desiredCrateX, desiredCrateZ)) {
            crate.x = desiredCrateX;
            crate.z = desiredCrateZ;
            actor.pushing = true;
            // Gentle magnetic snap onto heavy pressure plates for kid-friendly feel
            this.trySnapCrateToPlate(crate);
          }
        } else if (crate.heavy && actor.id === this.activeActorId) {
          this.emitToastOnce(
            'crate-heavy',
            'Too heavy! Bruno the Maine Coon can push stone crates.'
          );
        }

        // Re-resolve actor outside crate bounds
        const ndx = x - crate.x;
        const ndz = z - crate.z;
        if (Math.abs(ndx) < combined && Math.abs(ndz) < combined) {
          const nPenX = combined - Math.abs(ndx);
          const nPenZ = combined - Math.abs(ndz);
          if (nPenX < nPenZ) {
            x += ndx >= 0 ? nPenX : -nPenX;
          } else {
            z += ndz >= 0 ? nPenZ : -nPenZ;
          }
        }
      }
    }

    return [x, z];
  }

  private canCrateMoveTo(crate: CrateRuntimeState, nx: number, nz: number): boolean {
    const half = crate.size / 2;
    // Must stay supported by solid non-water platform at all 4 corners (inset slightly)
    const inset = half * 0.65;
    const corners: [number, number][] = [
      [nx - inset, nz - inset],
      [nx + inset, nz - inset],
      [nx - inset, nz + inset],
      [nx + inset, nz + inset],
    ];
    for (const [cx, cz] of corners) {
      const floor = this.findSupportingFloor(cx, crate.y + 0.4, cz, 0.05);
      if (!floor || floor.def.isWater || Math.abs(floor.y - crate.y) > 0.3) {
        return false;
      }
    }

    // Must not collide with walls or elevated steps
    for (const p of this.platforms.values()) {
      if (!p.solid) continue;
      const topY = p.y;
      const botY = p.y - p.def.thickness;
      const blocks = p.def.isWall
        ? crate.y < topY - 0.1 && crate.y + crate.size > botY + 0.1
        : crate.y + 0.35 < topY && crate.y + crate.size > botY + 0.1;
      if (!blocks) continue;
      const hw = p.def.size[0] / 2 + half;
      const hd = p.def.size[1] / 2 + half;
      if (Math.abs(nx - p.x) < hw && Math.abs(nz - p.z) < hd) {
        return false;
      }
    }

    // Must not overlap other crates
    for (const other of this.crates.values()) {
      if (other.id === crate.id) continue;
      const combined = half + other.size / 2;
      if (Math.abs(nx - other.x) < combined && Math.abs(nz - other.z) < combined) {
        return false;
      }
    }

    return true;
  }

  private trySnapCrateToPlate(crate: CrateRuntimeState): void {
    for (const plate of this.level.plates ?? []) {
      if (Math.abs(crate.y - plate.position[1]) > 0.35) continue;
      const dist = Math.hypot(crate.x - plate.position[0], crate.z - plate.position[2]);
      if (dist < 0.32 && dist > 0.02) {
        crate.x += (plate.position[0] - crate.x) * 0.25;
        crate.z += (plate.position[2] - crate.z) * 0.25;
      }
    }
  }

  private findSupportingFloor(
    x: number,
    maxY: number,
    z: number,
    footRadius: number
  ): PlatformRuntimeState | null {
    let best: PlatformRuntimeState | null = null;
    for (const p of this.platforms.values()) {
      if (!p.solid || p.def.isWall) continue;
      if (p.y > maxY) continue;
      const hw = p.def.size[0] / 2 + footRadius;
      const hd = p.def.size[1] / 2 + footRadius;
      if (Math.abs(x - p.x) <= hw && Math.abs(z - p.z) <= hd) {
        if (!best || p.y > best.y) {
          best = p;
        }
      }
    }

    // Also allow standing on top of crates!
    for (const crate of this.crates.values()) {
      const topY = crate.y + crate.size;
      if (topY > maxY) continue;
      const half = crate.size / 2 + footRadius * 0.6;
      if (Math.abs(x - crate.x) <= half && Math.abs(z - crate.z) <= half) {
        if (!best || topY > best.y) {
          best = {
            def: {
              id: `crate-top-${crate.id}`,
              position: [crate.x, topY, crate.z],
              size: [crate.size, crate.size],
              thickness: crate.size,
              style: 'stone',
            },
            progress: 1,
            active: true,
            x: crate.x,
            y: topY,
            z: crate.z,
            solid: true,
          };
        }
      }
    }

    return best;
  }

  private handleAction(actor: ActorRuntimeState): void {
    // 1. Star Bell goal
    if (this.level.goal && !this.levelCompleted) {
      const unlocked =
        !this.level.goal.requiresSignal || Boolean(this.signals.get(this.level.goal.requiresSignal));
      if (unlocked && this.dist3(actor, this.level.goal.position) <= 2.2) {
        if (actor.id === 'explorer') {
          this.completeLevel();
        } else {
          this.emitToastOnce('goal-explorer', 'Bring Milo over to ring the Star Bell!');
        }
        return;
      }
    }

    // 2. Portals (Hub)
    for (const portal of this.level.portals ?? []) {
      if (this.dist3(actor, portal.position) <= 2.25) {
        if (this.isPortalUnlocked(portal) && portal.targetLevelId) {
          this.emit({ type: 'portal_enter', targetLevelId: portal.targetLevelId });
        } else {
          this.emitToastOnce(
            `portal-${portal.id}`,
            portal.lockedReason ?? 'Complete earlier islands to unlock this portal!'
          );
        }
        return;
      }
    }

    // 3. Vents (Tiny Kitten Pip)
    for (const vent of this.level.vents ?? []) {
      if (vent.requiresSignal && !this.signals.get(vent.requiresSignal)) continue;
      const distA = this.dist3(actor, vent.entryA);
      const distB = this.dist3(actor, vent.entryB);
      if (distA <= 1.85 || distB <= 1.85) {
        if (!hasAbility(actor.id, 'squeeze')) {
          this.emitToastOnce(
            'vent-pip',
            'Too tight! Switch to Pip the Tiny Kitten to squeeze through.'
          );
          return;
        }
        const from = distA <= distB ? vent.entryA : vent.entryB;
        const to = distA <= distB ? vent.entryB : vent.entryA;
        actor.ventTravel = { ventId: vent.id, from: [...from], to: [...to], progress: 0 };
        actor.vx = 0;
        actor.vy = 0;
        actor.vz = 0;
        this.emit({ type: 'vent_enter', actorId: actor.id, ventId: vent.id });
        return;
      }
    }

    // 4. Switches / Cranks / Wind Chimes
    for (const sw of this.level.switches ?? []) {
      if (this.switchActivated.get(sw.id)) continue;
      if (this.dist3(actor, sw.position) <= 2.05) {
        if (sw.requiredAbility && !hasAbility(actor.id, sw.requiredAbility)) {
          this.emitToastOnce(
            `sw-${sw.id}`,
            sw.requiredAbility === 'crank'
              ? 'Milo needs to turn this brass crank!'
              : 'Try a cat with the right ability here!'
          );
          return;
        }
        this.activateSwitch(sw.id, sw.signalId, sw.position);
        return;
      }
    }
  }

  private activateSwitch(switchId: string, signalId: string, pos: Vec3): void {
    if (this.switchActivated.get(switchId)) return;
    this.switchActivated.set(switchId, true);
    this.signals.set(signalId, true);
    this.emit({
      type: 'signal_changed',
      signalId,
      active: true,
      focusPos: this.findFocusPosForSignal(signalId) ?? pos,
    });
  }

  private checkPickupsAndTriggers(): void {
    // Golden Treats (any unlocked actor can collect!)
    for (const treat of this.level.treats ?? []) {
      if (this.collectedTreats.has(treat.id)) continue;
      for (const actor of this.actors.values()) {
        if (this.dist3(actor, treat.position) <= 1.25) {
          this.collectedTreats.add(treat.id);
          this.emit({
            type: 'treat_collected',
            treatId: treat.id,
            count: this.collectedTreats.size,
            total: this.level.treats?.length ?? 0,
            position: treat.position,
          });
          break;
        }
      }
    }

    // Rescueable Cats (walk up with any actor to befriend!)
    for (const rescue of this.level.rescueCats ?? []) {
      if (this.rescuedCats.has(rescue.catId) || this.actors.has(rescue.catId)) continue;
      for (const actor of this.actors.values()) {
        if (this.dist3(actor, rescue.position) <= 2.15) {
          this.rescuedCats.add(rescue.catId);
          this.unlockedActors.push(rescue.catId);
          this.actors.set(rescue.catId, this.createActorState(rescue.catId, rescue.position));
          this.emit({
            type: 'cat_rescued',
            catId: rescue.catId,
            greeting: rescue.greeting,
            position: rescue.position,
          });
          break;
        }
      }
    }

    // Auto-trigger paw-buttons and wind-chimes on direct touch too (extra forgiving for kids!)
    for (const sw of this.level.switches ?? []) {
      if (this.switchActivated.get(sw.id)) continue;
      if (sw.kind === 'crank') continue; // Cranks use explicit Action button
      for (const actor of this.actors.values()) {
        if (sw.requiredAbility && !hasAbility(actor.id, sw.requiredAbility)) continue;
        if (this.dist3(actor, sw.position) <= 1.25) {
          this.activateSwitch(sw.id, sw.signalId, sw.position);
          break;
        }
      }
    }

    // Auto-ring Star Bell if Milo walks right into it
    if (this.level.goal && !this.levelCompleted) {
      const unlocked =
        !this.level.goal.requiresSignal || Boolean(this.signals.get(this.level.goal.requiresSignal));
      const explorer = this.actors.get('explorer');
      if (unlocked && explorer && this.dist3(explorer, this.level.goal.position) <= 1.25) {
        this.completeLevel();
      }
    }
  }

  private completeLevel(): void {
    if (this.levelCompleted) return;
    this.levelCompleted = true;
    this.completedLevels.add(this.level.id);
    for (const actor of this.actors.values()) {
      actor.animState = 'celebrate';
      actor.vx = 0;
      actor.vz = 0;
    }
    this.emit({
      type: 'level_complete',
      levelId: this.level.id,
      treatsCollected: this.collectedTreats.size,
      treatsTotal: this.level.treats?.length ?? 0,
    });
  }

  private updateSignalsAndPlatforms(dt: number, instant: boolean): void {
    // 1. Evaluate pressure plates
    for (const plate of this.level.plates ?? []) {
      const radius = plate.radius ?? 1.05;
      let pressed = Boolean(this.plateLatched.get(plate.id));

      if (!pressed) {
        // Check crates
        for (const crate of this.crates.values()) {
          if (Math.abs(crate.y - plate.position[1]) > 0.5) continue;
          const dist = Math.hypot(crate.x - plate.position[0], crate.z - plate.position[2]);
          if (dist <= radius + crate.size * 0.25) {
            pressed = true;
            break;
          }
        }
      }

      if (!pressed) {
        // Check actors
        for (const actor of this.actors.values()) {
          if (!actor.grounded || actor.bubbleTimer > 0 || actor.ventTravel) continue;
          if (Math.abs(actor.y - plate.position[1]) > 0.5) continue;
          if (plate.requiresHeavy && !hasAbility(actor.id, 'heavy')) continue;
          const dist = Math.hypot(actor.x - plate.position[0], actor.z - plate.position[2]);
          if (dist <= radius + ACTOR_REGISTRY[actor.id].radius * 0.45) {
            pressed = true;
            break;
          }
        }
      }

      if (pressed && plate.latch) {
        this.plateLatched.set(plate.id, true);
      }

      const prev = this.platePressed.get(plate.id) ?? false;
      this.platePressed.set(plate.id, pressed);

      // Update signal if driven by plates (OR across plates sharing same signalId)
      if (pressed !== prev && !instant) {
        this.recomputeSignalFromSources(plate.signalId, plate.position);
      } else if (instant) {
        this.recomputeSignalFromSources(plate.signalId, plate.position, true);
      }
    }

    // 2. Evaluate switches & compound AND gates
    for (const sw of this.level.switches ?? []) {
      if (this.switchActivated.get(sw.id)) {
        this.signals.set(sw.signalId, true);
      }
    }

    for (const gate of this.level.signalGates ?? []) {
      const nextVal = gate.requireAll.every((req) => Boolean(this.signals.get(req)));
      const prevVal = Boolean(this.signals.get(gate.outputSignal));
      if (nextVal !== prevVal) {
        this.signals.set(gate.outputSignal, nextVal);
        if (!instant) {
          this.emit({
            type: 'signal_changed',
            signalId: gate.outputSignal,
            active: nextVal,
            focusPos: this.findFocusPosForSignal(gate.outputSignal),
          });
        }
      }
    }

    // 3. Smoothly update dynamic platforms/bridges/gates
    for (const p of this.platforms.values()) {
      const sigActive = p.def.requiresSignal ? Boolean(this.signals.get(p.def.requiresSignal)) : false;
      p.active = sigActive;
      const targetProgress = sigActive ? 1 : 0;
      if (instant) {
        p.progress = targetProgress;
      } else {
        const speed = 2.6;
        if (p.progress < targetProgress) {
          p.progress = Math.min(targetProgress, p.progress + speed * dt);
        } else if (p.progress > targetProgress) {
          p.progress = Math.max(targetProgress, p.progress - speed * dt);
        }
      }

      if (p.def.moveOffset) {
        const prevY = p.y;
        p.x = p.def.position[0] + p.def.moveOffset[0] * p.progress;
        p.y = p.def.position[1] + p.def.moveOffset[1] * p.progress;
        p.z = p.def.position[2] + p.def.moveOffset[2] * p.progress;
        p.solid = true;
        // Carry grounded actors riding moving platforms vertically
        const dy = p.y - prevY;
        if (Math.abs(dy) > 0.0001 && !p.def.isWall) {
          for (const actor of this.actors.values()) {
            if (!actor.grounded) continue;
            const hw = p.def.size[0] / 2 + 0.2;
            const hd = p.def.size[1] / 2 + 0.2;
            if (
              Math.abs(actor.x - p.x) <= hw &&
              Math.abs(actor.z - p.z) <= hd &&
              Math.abs(actor.y - prevY) <= 0.35
            ) {
              actor.y += dy;
            }
          }
        }
      } else if (p.def.requiresSignal) {
        p.solid = p.def.invertedSignal ? p.progress < 0.5 : p.progress >= 0.45;
      } else {
        p.solid = true;
      }
    }
  }

  private recomputeSignalFromSources(signalId: string, fallbackPos: Vec3, silent = false): void {
    let active = false;
    for (const plate of this.level.plates ?? []) {
      if (plate.signalId === signalId && this.platePressed.get(plate.id)) {
        active = true;
        break;
      }
    }
    if (!active) {
      for (const sw of this.level.switches ?? []) {
        if (sw.signalId === signalId && this.switchActivated.get(sw.id)) {
          active = true;
          break;
        }
      }
    }
    const prev = Boolean(this.signals.get(signalId));
    if (active !== prev) {
      this.signals.set(signalId, active);
      if (!silent) {
        this.emit({
          type: 'signal_changed',
          signalId,
          active,
          focusPos: this.findFocusPosForSignal(signalId) ?? fallbackPos,
        });
      }
    }
  }

  private findFocusPosForSignal(signalId: string): Vec3 | undefined {
    for (const p of this.level.platforms) {
      if (p.requiresSignal === signalId) return p.position;
    }
    for (const up of this.level.updrafts ?? []) {
      if (up.requiresSignal === signalId) return up.position;
    }
    if (this.level.goal?.requiresSignal === signalId) {
      return this.level.goal.position;
    }
    return undefined;
  }

  private dist3(actor: ActorRuntimeState, pos: Vec3): number {
    return Math.hypot(actor.x - pos[0], (actor.y - pos[1]) * 0.7, actor.z - pos[2]);
  }
}
