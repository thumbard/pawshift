import { describe, expect, it } from 'vitest';
import { GameSimulation, type SimInput } from '../src/engine/simulation';
import { HUB_LEVEL, LEVEL_BY_ID } from '../src/levels';

const IDLE: SimInput = {
  moveX: 0,
  moveZ: 0,
  jumpPressed: false,
  jumpHeld: false,
  actionPressed: false,
};

function runFrames(sim: GameSimulation, count: number, input: Partial<SimInput> = {}) {
  for (let i = 0; i < count; i++) {
    sim.step(1 / 60, {
      ...IDLE,
      ...input,
      jumpPressed: i === 0 ? Boolean(input.jumpPressed) : false,
      actionPressed: i === 0 ? Boolean(input.actionPressed) : false,
    });
  }
}

describe('Core simulation mechanics', () => {
  it('parks previous character in place when switching to a cat', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);
    runFrames(sim, 20, { moveX: 1 });
    const miloPos = { x: sim.getActiveActor().x, z: sim.getActiveActor().z };
    expect(sim.switchActor('pip')).toBe(true);
    runFrames(sim, 25, { moveZ: -1 });
    const miloAfter = sim.actors.get('explorer')!;
    expect(miloAfter.x).toBeCloseTo(miloPos.x, 2);
    expect(miloAfter.z).toBeCloseTo(miloPos.z, 2);
    expect(miloAfter.animState).toBe('sit');
  });

  it('gently bubble-rescues an actor who falls off an island without failing', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);
    const startSafe = [...sim.getActiveActor().lastSafePos];
    // Walk straight off the south edge of the start island
    runFrames(sim, 160, { moveZ: 1 });
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'bubble_rescue')).toBe(true);
    // Finish bubble ride
    runFrames(sim, 80, IDLE);
    const actor = sim.getActiveActor();
    expect(actor.y).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(actor.x - startSafe[0], actor.z - startSafe[2])).toBeLessThan(4.5);
  });

  it('bubble-rescues non-swimmers who step into Sanctuary pond water', () => {
    const sim = new GameSimulation(HUB_LEVEL, ['pip']);
    // Move directly onto pond at [-2.6, 0.02, 6.4]
    const actor = sim.getActiveActor();
    actor.x = -2.6;
    actor.z = 6.4;
    actor.y = 0.2;
    actor.vy = -1;
    runFrames(sim, 15, IDLE);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'bubble_rescue')).toBe(true);
  });

  it('only allows Pip to squeeze through vents, not Milo', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);
    // Put Milo next to vent-1 entryA [-3.4, 0, 4.2]
    const milo = sim.actors.get('explorer')!;
    milo.x = -3.4;
    milo.z = 4.2;
    runFrames(sim, 2, { actionPressed: true });
    expect(milo.ventTravel).toBeNull();

    // Switch to Pip at vent-1 entryA
    sim.switchActor('pip');
    const pip = sim.actors.get('pip')!;
    pip.x = -3.4;
    pip.z = 4.2;
    runFrames(sim, 2, { actionPressed: true });
    expect(pip.ventTravel).not.toBeNull();
    // Finish traveling through vent
    runFrames(sim, 45, IDLE);
    expect(pip.ventTravel).toBeNull();
    expect(Math.hypot(pip.x - -7.4, pip.z - -0.5)).toBeLessThan(0.25);
  });

  it('only allows Bruno to push heavy stone crates and trigger heavy plates', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-2'], ['pip', 'bruno']);
    // Rescued Bruno isn't spawned until approached in meadow-2 unless unlocked directly
    // Walk Milo up to Bruno at [0, 0, -1.6] to rescue him
    const milo = sim.actors.get('explorer')!;
    milo.x = 0;
    milo.z = -1.6;
    runFrames(sim, 3, IDLE);
    expect(sim.actors.has('bruno')).toBe(true);

    const crate = sim.crates.get('crate-1')!;
    const startZ = crate.z;

    // Milo tries pushing crate north (-Z) -> shouldn't move
    milo.x = crate.x;
    milo.z = crate.z + 1.05;
    runFrames(sim, 25, { moveZ: -1 });
    expect(crate.z).toBeCloseTo(startZ, 2);

    // Bruno pushes crate north (-Z) -> moves smoothly!
    sim.switchActor('bruno');
    const bruno = sim.actors.get('bruno')!;
    bruno.x = crate.x;
    bruno.z = crate.z + 1.15;
    runFrames(sim, 40, { moveZ: -1 });
    expect(crate.z).toBeLessThan(startZ - 0.8);

    // Pip standing on heavy plate 2 does NOT activate sig-heavy-hold
    sim.switchActor('pip');
    const pip = sim.actors.get('pip')!;
    pip.x = 3.2;
    pip.z = -8.2;
    runFrames(sim, 5, IDLE);
    expect(sim.signals.get('sig-heavy-hold')).toBeFalsy();

    // Bruno standing on heavy plate 2 DOES activate sig-heavy-hold
    sim.switchActor('bruno');
    bruno.x = 3.2;
    bruno.z = -8.2;
    runFrames(sim, 5, IDLE);
    expect(sim.signals.get('sig-heavy-hold')).toBe(true);
  });

  it('cycles progressive 3-tier hints and resets once the step is solved', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);
    const r1 = sim.requestNextHint();
    expect(r1.tier).toBe(1);
    expect(r1.step?.id).toBe('m1-hint-1');

    const r2 = sim.requestNextHint();
    expect(r2.tier).toBe(2);

    const r3 = sim.requestNextHint();
    expect(r3.tier).toBe(3);

    // Solve step 1 (Pip activates sw-bridge-1 at [-9.2, 0, -2.4])
    sim.switchActor('pip');
    const pip = sim.actors.get('pip')!;
    pip.x = -9.2;
    pip.z = -2.4;
    runFrames(sim, 4, IDLE);
    expect(sim.signals.get('sig-bridge-1')).toBe(true);
    expect(sim.hintTier).toBe(0);
    expect(sim.getActiveHintStep()?.id).toBe('m1-hint-2');
  });

  it('regroups party members safely when Call Party is used', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);
    const milo = sim.actors.get('explorer')!;
    milo.x = 0;
    milo.z = -5;
    const pip = sim.actors.get('pip')!;
    pip.x = -9.5;
    pip.z = -2.5;
    runFrames(sim, 2, IDLE);
    sim.callParty();
    expect(Math.hypot(pip.x - milo.x, pip.z - milo.z)).toBeLessThan(2.5);
  });
});
