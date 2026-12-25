# Pawshift Architecture & Extensibility Guide

Pawshift is architected so new **levels**, **biomes**, **cat breeds**, and **puzzle mechanics** can be added cleanly without rewriting core engine code.

## Layer Separation

1. **Data-Driven Levels (`src/levels/*.json`)**
   - Every island, bridge, vent, crate, pressure plate, switch, updraft, collectible treat, rescue cat, portal, prop, and 3-tier hint step is declarative JSON validated by `src/engine/levelValidator.ts` in CI.
   - To add a new level: create `src/levels/<biome>-<n>.json`, register it in `src/levels/index.ts`, and link a portal from `src/levels/hub.json`.

2. **Extensible Cat Registry (`src/cats/registry.ts`)**
   - Each character/cat defines movement stats, physical weight, radius, fur colors, and semantic `abilities` (`squeeze`, `heavy`, `push`, `glide`, `swim`, `crank`).
   - Adding a new breed (e.g. activating **Marina** for Biome 2 *Coral Lagoon*) only requires registering its profile, adding its breed touches in `src/renderer/characterRigs.ts`, and adding its SVG portrait in `src/ui/CatIcons.tsx`.

3. **Pure-TypeScript Headless Simulation (`src/engine/simulation.ts`)**
   - Zero Three.js or DOM dependencies—every mechanic runs deterministically in Vitest, allowing automated end-to-end playthrough tests (`tests/playthrough.test.ts`) that prove every puzzle level is solvable!

4. **Procedural 3D Renderer + Optional `.glb` Slot (`src/renderer/`)**
   - Procedural sculpted meshes, painted canvas textures, and spring/state-driven animations guarantee a cohesive visual style with zero asset bottlenecks.
   - `AssetRegistry.registerGlbOverride(key, url)` lets custom `.glb` models drop in anytime without altering gameplay code.
