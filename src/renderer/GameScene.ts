import * as THREE from 'three';
import { GameSimulation, type SimInput } from '../engine/simulation';
import type { ActorId, Vec3 } from '../types/level';
import type { SimEvent } from '../types/game';
import { createActorRig, type ArticulatedActorRig } from './characterRigs';
import { EffectsManager } from './effects';
import { buildWorldVisuals, type WorldVisuals } from './worldBuilder';

export interface InputSnapshot {
  /** Joystick screen-space X (-1..1, right positive) */
  joyX: number;
  /** Joystick screen-space Y (-1..1, down positive) */
  joyY: number;
  jumpHeld: boolean;
}

export class GameScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;

  private sim: GameSimulation;
  private worldVisuals: WorldVisuals | null = null;
  private actorRigs = new Map<ActorId, ArticulatedActorRig>();
  private effects = new EffectsManager();

  private rafId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  // 3/4 Orbitable Diorama Camera state
  private cameraYaw = 0.55;
  private cameraPitch = 0.64;
  private cameraDistance = 15.5;
  private currentLookAt = new THREE.Vector3();
  private temporaryFocusPos: THREE.Vector3 | null = null;
  private temporaryFocusTimer = 0;

  // Input buffers
  private inputState: InputSnapshot = { joyX: 0, joyY: 0, jumpHeld: false };
  private queuedJump = false;
  private queuedAction = false;
  private keysDown = new Set<string>();

  // Orbit pointer tracking
  private orbitPointerId: number | null = null;
  private lastOrbitX = 0;
  private lastOrbitY = 0;

  private onEvents?: (events: SimEvent[]) => void;
  private onHudSync?: () => void;
  private hudSyncAccumulator = 0;

  constructor(
    container: HTMLElement,
    initialSim: GameSimulation,
    callbacks: { onEvents?: (events: SimEvent[]) => void; onHudSync?: () => void }
  ) {
    this.container = container;
    this.sim = initialSim;
    this.onEvents = callbacks.onEvents;
    this.onHudSync = callbacks.onHudSync;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7ccbf7);
    this.scene.fog = new THREE.Fog(0x9bd9fa, 34, 88);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 160);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Warm sunlit sky lighting
    const hemi = new THREE.HemisphereLight(0xdaf3ff, 0x77b255, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.55);
    this.sunLight.position.set(16, 28, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.scene.add(this.effects.group);

    this.loadSimulation(initialSim);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  }

  loadSimulation(newSim: GameSimulation): void {
    // Clean up previous world & rigs
    if (this.worldVisuals) {
      this.scene.remove(this.worldVisuals.root);
      this.worldVisuals = null;
    }
    for (const rig of this.actorRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.actorRigs.clear();

    this.sim = newSim;
    this.cameraYaw = newSim.level.cameraYaw ?? 0.55;
    this.cameraDistance = newSim.level.isHub ? 17.4 : 15.5;
    this.temporaryFocusPos = null;
    this.temporaryFocusTimer = 0;

    // Build new world
    this.worldVisuals = buildWorldVisuals(newSim.level, newSim);
    this.scene.add(this.worldVisuals.root);

    // Spawn rigs for currently unlocked actors
    this.syncActorRigs();

    const active = newSim.getActiveActor();
    this.currentLookAt.set(active.x, active.y + 0.9, active.z);
    this.updateCameraTransform(1);
  }

  private syncActorRigs(): void {
    for (const actorId of this.sim.actors.keys()) {
      if (!this.actorRigs.has(actorId)) {
        const rig = createActorRig(actorId);
        this.actorRigs.set(actorId, rig);
        this.scene.add(rig.root);
      }
    }
  }

  setJoystick(x: number, y: number): void {
    this.inputState.joyX = x;
    this.inputState.joyY = y;
  }

  setJumpHeld(held: boolean): void {
    if (held && !this.inputState.jumpHeld) {
      this.queuedJump = true;
    }
    this.inputState.jumpHeld = held;
  }

  triggerJump(): void {
    this.queuedJump = true;
  }

  triggerAction(): void {
    this.queuedAction = true;
  }

  focusTemporarily(pos: Vec3, duration = 1.65): void {
    this.temporaryFocusPos = new THREE.Vector3(pos[0], pos[1] + 0.8, pos[2]);
    this.temporaryFocusTimer = duration;
  }

  resetCameraYaw(): void {
    this.cameraYaw = this.sim.level.cameraYaw ?? 0.55;
    this.cameraPitch = 0.64;
  }

  getSimulation(): GameSimulation {
    return this.sim;
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keysDown.has(e.code)) {
      if (e.code === 'Space') this.queuedJump = true;
      if (e.code === 'KeyE' || e.code === 'Enter') this.queuedAction = true;
      if (e.code === 'Tab') {
        e.preventDefault();
        this.sim.cycleActor(1);
      }
      if (e.code === 'Digit1') this.sim.switchActor('explorer');
      if (e.code === 'Digit2') this.sim.switchActor('pip');
      if (e.code === 'Digit3') this.sim.switchActor('bruno');
      if (e.code === 'Digit4') this.sim.switchActor('zephyr');
      if (e.code === 'KeyC') this.sim.callParty();
    }
    this.keysDown.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.orbitPointerId !== null) return;
    this.orbitPointerId = e.pointerId;
    this.lastOrbitX = e.clientX;
    this.lastOrbitY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.orbitPointerId) return;
    const dx = e.clientX - this.lastOrbitX;
    const dy = e.clientY - this.lastOrbitY;
    this.lastOrbitX = e.clientX;
    this.lastOrbitY = e.clientY;
    this.cameraYaw -= dx * 0.0075;
    this.cameraPitch = Math.max(0.36, Math.min(1.08, this.cameraPitch + dy * 0.0045));
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.orbitPointerId) {
      this.orbitPointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    this.cameraDistance = Math.max(10, Math.min(23, this.cameraDistance + e.deltaY * 0.01));
  };

  private buildSimInput(): SimInput {
    // Combine virtual joystick + keyboard WASD/Arrows
    let sx = this.inputState.joyX;
    let sy = this.inputState.joyY;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) sx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) sx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) sy -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) sy += 1;

    // Camera-relative orbit keyboard rotation (Q/R)
    if (this.keysDown.has('KeyQ')) this.cameraYaw += 0.035;
    if (this.keysDown.has('KeyR')) this.cameraYaw -= 0.035;

    // Convert screen-space (sx, sy) to world-space (moveX, moveZ) using cameraYaw
    const forwardX = -Math.sin(this.cameraYaw);
    const forwardZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const moveX = rightX * sx + forwardX * -sy;
    const moveZ = rightZ * sx + forwardZ * -sy;

    const input: SimInput = {
      moveX,
      moveZ,
      jumpPressed: this.queuedJump,
      jumpHeld: this.inputState.jumpHeld || this.keysDown.has('Space'),
      actionPressed: this.queuedAction,
    };
    this.queuedJump = false;
    this.queuedAction = false;
    return input;
  }

  private animate = (timestamp: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    // Step simulation
    const simInput = this.buildSimInput();
    this.sim.step(dt, simInput);

    // Ensure any newly rescued cat gets a 3D rig immediately
    this.syncActorRigs();

    // Process simulation events for VFX + camera focus + React HUD/Audio
    const events = this.sim.drainEvents();
    if (events.length > 0) {
      for (const ev of events) {
        if (ev.type === 'treat_collected') {
          this.effects.burst(ev.position, 0xffe066, 18, 4.4);
        } else if (ev.type === 'switch_actor') {
          const a = this.sim.getActiveActor();
          this.effects.burst([a.x, a.y, a.z], 0x72d6ff, 12, 3.0);
        } else if (ev.type === 'call_party') {
          this.effects.burst(ev.position, 0xfff380, 16, 4.0);
        } else if (ev.type === 'cat_rescued') {
          this.effects.burst(ev.position, 0xff9f43, 24, 5.2);
        } else if (ev.type === 'signal_changed' && ev.active && ev.focusPos) {
          this.effects.burst(ev.focusPos, 0x4ade80, 14, 3.5);
          this.focusTemporarily(ev.focusPos, 1.35);
        } else if (ev.type === 'level_complete' && this.sim.level.goal) {
          this.effects.burst(this.sim.level.goal.position, 0xffe066, 36, 6.2);
        }
      }
      this.onEvents?.(events);
    }

    // Update world & articulated character rigs
    const elapsed = this.sim.elapsedTime;
    this.worldVisuals?.update(this.sim, elapsed, dt);

    for (const [id, actorState] of this.sim.actors) {
      const rig = this.actorRigs.get(id);
      if (rig) {
        rig.update(actorState, id === this.sim.activeActorId, elapsed, dt);
      }
    }

    // Update 3-tier hint visuals
    const activeHint = this.sim.getActiveHintStep();
    if (this.sim.hintTier > 0 && activeHint) {
      const hintActor = this.sim.actors.get(activeHint.recommendedActor) ?? this.sim.getActiveActor();
      this.effects.updateHintVisuals(
        this.sim.hintTier,
        [hintActor.x, hintActor.y, hintActor.z],
        this.sim.hintTier === 3 ? activeHint.tier3Target : activeHint.tier1Focus,
        elapsed
      );
    } else {
      this.effects.updateHintVisuals(0, null, null, elapsed);
    }
    this.effects.update(dt);

    // Update camera
    this.updateCameraTransform(dt);

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Throttle HUD state sync (~15Hz) so React stays super light
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.065 || events.length > 0) {
      this.hudSyncAccumulator = 0;
      this.onHudSync?.();
    }
  };

  private updateCameraTransform(dt: number): void {
    const active = this.sim.getActiveActor();
    let targetX = active.x;
    let targetY = active.y + 0.85;
    let targetZ = active.z;

    if (this.temporaryFocusTimer > 0 && this.temporaryFocusPos) {
      this.temporaryFocusTimer = Math.max(0, this.temporaryFocusTimer - dt);
      targetX = this.temporaryFocusPos.x;
      targetY = this.temporaryFocusPos.y;
      targetZ = this.temporaryFocusPos.z;
    }

    const lerpAmt = Math.min(1, dt * 6.5);
    this.currentLookAt.x += (targetX - this.currentLookAt.x) * lerpAmt;
    this.currentLookAt.y += (targetY - this.currentLookAt.y) * lerpAmt;
    this.currentLookAt.z += (targetZ - this.currentLookAt.z) * lerpAmt;

    const horizDist = Math.cos(this.cameraPitch) * this.cameraDistance;
    const vertDist = Math.sin(this.cameraPitch) * this.cameraDistance;

    this.camera.position.set(
      this.currentLookAt.x + Math.sin(this.cameraYaw) * horizDist,
      this.currentLookAt.y + vertDist,
      this.currentLookAt.z + Math.cos(this.cameraYaw) * horizDist
    );
    this.camera.lookAt(this.currentLookAt);

    // Keep shadow frustum centered near camera focus
    this.sunLight.position.set(
      this.currentLookAt.x + 14,
      this.currentLookAt.y + 26,
      this.currentLookAt.z + 12
    );
    this.sunLight.target.position.copy(this.currentLookAt);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
