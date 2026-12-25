import { describe, expect, it } from 'vitest';
import { GameSimulation } from '../src/engine/simulation';
import { LEVEL_BY_ID } from '../src/levels';

/**
 * Helper that steers the active actor continuously toward a 2D target (tx, tz)
 * using real simulation ticks, optionally holding Jump (for Zephyr gliding/updrafts).
 */
function steerTo(
  sim: GameSimulation,
  tx: number,
  tz: number,
  opts: { maxSteps?: number; tolerance?: number; jumpHeld?: boolean; jumpFirst?: boolean } = {}
): void {
  const maxSteps = opts.maxSteps ?? 420;
  const tol = opts.tolerance ?? 0.35;
  for (let i = 0; i < maxSteps; i++) {
    const a = sim.getActiveActor();
    const dx = tx - a.x;
    const dz = tz - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol && !opts.jumpHeld) break;
    const mx = dist > 0.05 ? dx / dist : 0;
    const mz = dist > 0.05 ? dz / dist : 0;
    sim.step(1 / 60, {
      moveX: mx,
      moveZ: mz,
      jumpPressed: i === 0 && Boolean(opts.jumpFirst),
      jumpHeld: Boolean(opts.jumpHeld),
      actionPressed: false,
    });
    if (dist <= tol) break;
  }
}

function pressAction(sim: GameSimulation, waitSteps = 45): void {
  sim.step(1 / 60, {
    moveX: 0,
    moveZ: 0,
    jumpPressed: false,
    jumpHeld: false,
    actionPressed: true,
  });
  for (let i = 0; i < waitSteps; i++) {
    sim.step(1 / 60, {
      moveX: 0,
      moveZ: 0,
      jumpPressed: false,
      jumpHeld: false,
      actionPressed: false,
    });
  }
}

describe('Automated end-to-end level playthroughs', () => {
  it('completes Level 1 (Meadow Gate) with all 3 Golden Treats', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-1'], ['pip']);

    // 1. Pip squeezes through vent-1 to pip-isle, grabs Treat 1, presses Paw Button
    expect(sim.switchActor('pip')).toBe(true);
    steerTo(sim, -3.4, 4.2);
    pressAction(sim, 50); // squeeze vent-1 -> arrives at [-7.4, 0, -0.5]
    steerTo(sim, -11.0, -4.2); // Treat 1
    steerTo(sim, -9.2, -2.4); // Paw Button -> sig-bridge-1
    pressAction(sim, 30);
    expect(sim.signals.get('sig-bridge-1')).toBe(true);

    // 2. Milo crosses Bridge 1, grabs Treat 2, turns Brass Crank
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, 3.0);
    steerTo(sim, 0, -2.5);
    steerTo(sim, -3.4, -2.3); // Treat 2
    steerTo(sim, -2.8, -6.6); // Crank
    pressAction(sim, 10);
    expect(sim.signals.get('sig-crank')).toBe(true);

    // 3. Call Pip over to mid island, Pip squeezes through vent-2, grabs Treat 3, parks on plate-east
    sim.callParty();
    expect(sim.switchActor('pip')).toBe(true);
    steerTo(sim, 3.6, -4.6);
    pressAction(sim, 50); // squeeze vent-2 -> arrives at [7.5, 0, -4.6]
    steerTo(sim, 11.0, -6.8); // Treat 3
    steerTo(sim, 9.8, -5.0); // Park on plate-east
    pressAction(sim, 35);
    expect(sim.signals.get('sig-final')).toBe(true);

    // 4. Switch to Milo (Pip stays parked!), cross Bridge 2, ring Star Bell!
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, -8.5);
    steerTo(sim, 0, -17.2);
    pressAction(sim, 5);

    expect(sim.levelCompleted).toBe(true);
    expect(sim.collectedTreats.size).toBe(3);
  });

  it('completes Level 2 (Heavy Paws), rescues Bruno, and collects all 3 Golden Treats', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-2'], ['pip']);

    // 1. Milo crosses wooden bridge, rescues Bruno, grabs Treat 1
    steerTo(sim, 0, -1.6);
    expect(sim.actors.has('bruno')).toBe(true);
    steerTo(sim, 5.4, -0.4); // Treat 1

    // 2. Bruno pushes crate-1 north onto plate-heavy-1 at [-3.5, 0, -8.2]
    expect(sim.switchActor('bruno')).toBe(true);
    steerTo(sim, -3.5, -2.5);
    // Push straight north until sig-crate-plate activates
    for (let i = 0; i < 240; i++) {
      if (sim.signals.get('sig-crate-plate')) break;
      sim.step(1 / 60, {
        moveX: 0,
        moveZ: -1,
        jumpPressed: false,
        jumpHeld: false,
        actionPressed: false,
      });
    }
    expect(sim.signals.get('sig-crate-plate')).toBe(true);
    pressAction(sim, 35); // allow bridge-pip to materialize

    // 3. Call Pip to court, Pip crosses bridge-pip, grabs Treat 2, squeezes stone pipe, hits vault button + Treat 3
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, -5.0);
    sim.callParty();
    expect(sim.switchActor('pip')).toBe(true);
    steerTo(sim, 13.5, -5.0);
    steerTo(sim, 14.6, -3.2); // Treat 2
    steerTo(sim, 13.5, -7.2); // vent-secret entryA
    pressAction(sim, 50); // arrives at chamber [13.5, 0, -12.2]
    steerTo(sim, 13.5, -15.0); // Vault button -> sig-chamber
    steerTo(sim, 15.2, -16.0); // Treat 3
    expect(sim.signals.get('sig-chamber')).toBe(true);

    // 4. Bruno parks on heavy plate 2 at [3.2, 0, -8.2]
    expect(sim.switchActor('bruno')).toBe(true);
    steerTo(sim, 0, -5.5);
    steerTo(sim, 3.2, -8.2);
    pressAction(sim, 35);
    expect(sim.signals.get('sig-goal-bridge')).toBe(true);

    // 5. Milo crosses bridge-goal and rings the Star Bell!
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, -9.5);
    steerTo(sim, 0, -18.5);
    pressAction(sim, 5);

    expect(sim.levelCompleted).toBe(true);
    expect(sim.collectedTreats.size).toBe(3);
  });

  it('completes Level 3 (Breeze Spire), rescues Zephyr, and collects all 3 Golden Treats', () => {
    const sim = new GameSimulation(LEVEL_BY_ID['meadow-3'], ['pip', 'bruno']);

    // 1. Milo rescues Zephyr at [0, 0, 6.2]
    steerTo(sim, 0, 6.2);
    expect(sim.actors.has('zephyr')).toBe(true);

    // 2. Zephyr rides updraft-1 at [-4.2, 0, 5.2], glides onto perch-west [-8.0, 3.2, -0.5]
    expect(sim.switchActor('zephyr')).toBe(true);
    steerTo(sim, -4.2, 5.2);
    // Rise inside updraft-1 until above y = 4.2
    for (let i = 0; i < 90; i++) {
      if (sim.getActiveActor().y >= 4.2) break;
      sim.step(1 / 60, {
        moveX: 0,
        moveZ: 0,
        jumpPressed: i === 0,
        jumpHeld: true,
        actionPressed: false,
      });
    }
    expect(sim.getActiveActor().y).toBeGreaterThanOrEqual(4.0);
    // Glide NW onto perch-west!
    steerTo(sim, -7.4, -0.5, { jumpHeld: true, maxSteps: 180 });
    pressAction(sim, 15);
    expect(sim.getActiveActor().y).toBeGreaterThanOrEqual(3.0);
    steerTo(sim, -9.6, -2.0); // Treat 1
    steerTo(sim, -7.4, -0.5); // Wind Chime 1 -> sig-bridge-mid
    pressAction(sim, 35);
    expect(sim.signals.get('sig-bridge-mid')).toBe(true);

    // 3. Milo crosses to plaza & calls team so Bruno & Pip join on plaza
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, 4.0);
    steerTo(sim, 0, -4.0);
    sim.callParty();

    // 4. Bruno pushes crate-wind north onto plate-updraft at [2.2, 0, -8.2]
    expect(sim.switchActor('bruno')).toBe(true);
    steerTo(sim, 2.2, -2.4);
    for (let i = 0; i < 240; i++) {
      if (sim.signals.get('sig-updraft-2')) break;
      sim.step(1 / 60, {
        moveX: 0,
        moveZ: -1,
        jumpPressed: false,
        jumpHeld: false,
        actionPressed: false,
      });
    }
    expect(sim.signals.get('sig-updraft-2')).toBe(true);

    // 5. Zephyr rides updraft-2 at [4.8, 0, -5.5] up to perch-east [9.8, 3.4, -7.2]
    expect(sim.switchActor('zephyr')).toBe(true);
    steerTo(sim, 4.8, -5.5);
    for (let i = 0; i < 95; i++) {
      if (sim.getActiveActor().y >= 4.4) break;
      sim.step(1 / 60, {
        moveX: 0,
        moveZ: 0,
        jumpPressed: i === 0,
        jumpHeld: true,
        actionPressed: false,
      });
    }
    steerTo(sim, 9.4, -7.0, { jumpHeld: true, maxSteps: 180 });
    pressAction(sim, 15);
    steerTo(sim, 11.4, -8.8); // Treat 2
    steerTo(sim, 9.4, -7.0); // Wind Chime 2 -> sig-chime-2
    expect(sim.signals.get('sig-chime-2')).toBe(true);

    // 6. Pip squeezes through vent-west, grabs Treat 3, presses secret button
    expect(sim.switchActor('pip')).toBe(true);
    steerTo(sim, -5.2, -5.8);
    pressAction(sim, 50); // arrives at [-8.6, 0, -10.2]
    steerTo(sim, -10.5, -11.6); // Secret button -> sig-pip-final
    steerTo(sim, -12.0, -13.0); // Treat 3
    pressAction(sim, 35);
    expect(sim.signals.get('sig-finale')).toBe(true);

    // 7. Milo crosses Grand Bridge to summit and rings Star Bell!
    expect(sim.switchActor('explorer')).toBe(true);
    steerTo(sim, 0, -9.5);
    steerTo(sim, 0, -19.2);
    pressAction(sim, 5);

    expect(sim.levelCompleted).toBe(true);
    expect(sim.collectedTreats.size).toBe(3);
  });
});
