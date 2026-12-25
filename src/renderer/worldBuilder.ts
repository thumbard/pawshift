import * as THREE from 'three';
import type { GameSimulation } from '../engine/simulation';
import type { LevelDef, PropDef, Vec3 } from '../types/level';
import { createActorRig, type ArticulatedActorRig } from './characterRigs';
import {
  getCrateTexture,
  getGrassTexture,
  getMagicBridgeTexture,
  getStoneTexture,
  getWaterTexture,
  getWoodTexture,
} from './textures';

export interface WorldVisuals {
  root: THREE.Group;
  update: (sim: GameSimulation, time: number, dt: number) => void;
}

export function buildWorldVisuals(level: LevelDef, sim: GameSimulation): WorldVisuals {
  const root = new THREE.Group();

  const platformMeshes = new Map<string, { group: THREE.Group; baseMat?: THREE.MeshStandardMaterial }>();
  const crateMeshes = new Map<string, THREE.Group>();
  const plateMeshes = new Map<string, { pad: THREE.Mesh; ringMat: THREE.MeshStandardMaterial; baseY: number }>();
  const switchMeshes = new Map<string, { group: THREE.Group; spinner?: THREE.Object3D; glowMat: THREE.MeshStandardMaterial }>();
  const updraftMeshes = new Map<string, { group: THREE.Group; rings: THREE.Mesh[] }>();
  const treatMeshes = new Map<string, THREE.Group>();
  const rescueRigs = new Map<string, { rig: ArticulatedActorRig; halo: THREE.Mesh; pos: Vec3 }>();
  const animatedProps: Array<(time: number, dt: number) => void> = [];
  let goalGroup: { group: THREE.Group; bell: THREE.Object3D; lockRing: THREE.Mesh } | null = null;

  // 1. Drifting fluffy sky clouds below and around the floating islands
  const cloudGroup = buildSkyClouds();
  root.add(cloudGroup);
  animatedProps.push((t) => {
    cloudGroup.children.forEach((c, idx) => {
      c.position.x += Math.sin(t * 0.1 + idx) * 0.004;
      c.position.y += Math.sin(t * 0.6 + idx * 1.3) * 0.002;
    });
  });

  // 2. Platforms, floating islands, bridges, gates & water
  const grassTex = getGrassTexture();
  const stoneTex = getStoneTexture();
  const woodTex = getWoodTexture();
  const waterTex = getWaterTexture();
  const bridgeTex = getMagicBridgeTexture();

  for (const p of level.platforms) {
    const g = new THREE.Group();
    const [w, d] = p.size;
    const h = p.thickness;

    let topMat: THREE.MeshStandardMaterial;
    if (p.style === 'grass') {
      const tex = grassTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
      topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
    } else if (p.style === 'stone' || p.style === 'gate') {
      const tex = stoneTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 3), Math.max(1, d / 3));
      topMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: p.style === 'gate' ? 0x9aa8bf : 0xffffff,
        roughness: 0.72,
      });
    } else if (p.style === 'wood') {
      const tex = woodTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 3), Math.max(1, d / 3));
      topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
    } else if (p.style === 'bridge') {
      const tex = bridgeTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 3), Math.max(1, d / 3));
      topMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffa726,
        emissiveIntensity: 0.28,
        roughness: 0.4,
        transparent: true,
        opacity: 0.96,
      });
    } else if (p.style === 'water') {
      const tex = waterTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
      topMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0x56cfe1,
        emissive: 0x0077b6,
        emissiveIntensity: 0.12,
        transparent: true,
        opacity: 0.84,
        roughness: 0.2,
      });
      animatedProps.push((t) => {
        tex.offset.x = (t * 0.08) % 1;
        tex.offset.y = Math.sin(t * 0.5) * 0.04;
      });
    } else if (p.style === 'cloud') {
      topMat = new THREE.MeshStandardMaterial({
        color: 0xf4f9ff,
        emissive: 0xd0e8ff,
        emissiveIntensity: 0.15,
        roughness: 0.9,
      });
    } else {
      topMat = new THREE.MeshStandardMaterial({ color: 0xf2d194, roughness: 0.8 });
    }

    if (p.style === 'grass' && !p.isWall) {
      // Stylized layered floating sky-island: lush grass cap + warm cliff dirt body + tapered rocky underbelly
      const capH = Math.min(0.42, h * 0.3);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, capH, d + 0.12), topMat);
      cap.position.y = -capH / 2;
      cap.receiveShadow = true;
      cap.castShadow = true;
      g.add(cap);

      const dirtH = Math.max(0.2, h - capH);
      const dirtMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.88 });
      const dirt = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, dirtH, d - 0.14), dirtMat);
      dirt.position.y = -capH - dirtH / 2;
      dirt.receiveShadow = true;
      dirt.castShadow = true;
      g.add(dirt);

      // Tapered floating island rock keel underneath
      if (w >= 3 && d >= 3) {
        const keelRad = Math.min(w, d) * 0.44;
        const keelH = Math.min(3.4, Math.max(1.4, Math.min(w, d) * 0.35));
        const keel = new THREE.Mesh(
          new THREE.ConeGeometry(keelRad, keelH, 7),
          new THREE.MeshStandardMaterial({ color: 0x856649, roughness: 0.92, flatShading: true })
        );
        keel.rotation.x = Math.PI;
        keel.position.y = -h - keelH * 0.45;
        g.add(keel);
      }
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), topMat);
      box.position.y = -h / 2;
      box.receiveShadow = true;
      box.castShadow = !p.isWater;
      g.add(box);

      // Decorative trim on gates
      if (p.style === 'gate') {
        const barMat = new THREE.MeshStandardMaterial({ color: 0xe9b44c, metalness: 0.35, roughness: 0.4 });
        const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.22, d + 0.1), barMat);
        trim.position.y = -0.15;
        g.add(trim);
      }
    }

    g.position.set(p.position[0], p.position[1], p.position[2]);
    root.add(g);
    platformMeshes.set(p.id, { group: g, baseMat: topMat });
  }

  // 3. Vents (Tiny Kitten Pip tunnels!)
  for (const vent of level.vents ?? []) {
    const ventGroup = new THREE.Group();
    const pipeMat = new THREE.MeshStandardMaterial({
      color: vent.style === 'log' ? 0x8b5a2b : 0x8d99ae,
      roughness: 0.8,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xff9642,
      emissive: 0xff7b29,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x221b18 });

    // Build adorable glowing arched opening at both ends
    for (const endPos of [vent.entryA, vent.entryB]) {
      const mouth = new THREE.Group();
      mouth.position.set(endPos[0], endPos[1], endPos[2]);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 10, 18, Math.PI), pipeMat);
      arch.position.y = 0.06;
      mouth.add(arch);
      const glowRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 18, Math.PI), rimMat);
      glowRim.position.set(0, 0.06, 0.08);
      mouth.add(glowRim);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16, 0, Math.PI), darkMat);
      hole.position.set(0, 0.06, -0.02);
      mouth.add(hole);
      // Orient mouth facing toward the other end
      const other = endPos === vent.entryA ? vent.entryB : vent.entryA;
      mouth.lookAt(other[0], endPos[1], other[2]);
      ventGroup.add(mouth);
    }

    // Visual connecting log/pipe along the span
    const a = new THREE.Vector3(...vent.entryA).add(new THREE.Vector3(0, 0.35, 0));
    const b = new THREE.Vector3(...vent.entryB).add(new THREE.Vector3(0, 0.35, 0));
    const dist = a.distanceTo(b);
    if (dist > 0.5) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, dist, 12), pipeMat);
      tube.position.copy(a).lerp(b, 0.5);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      tube.castShadow = true;
      tube.receiveShadow = true;
      ventGroup.add(tube);
    }

    root.add(ventGroup);
  }

  // 4. Pushable Crates (Bruno)
  const crateTex = getCrateTexture();
  for (const c of level.crates ?? []) {
    const size = c.size ?? 1.28;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      map: crateTex,
      color: c.heavy ? 0xd9dee6 : 0xe0b589,
      roughness: 0.72,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
    mesh.position.y = size / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    g.position.set(c.position[0], c.position[1], c.position[2]);
    root.add(g);
    crateMeshes.set(c.id, g);
  }

  // 5. Pressure Plates
  for (const plate of level.plates ?? []) {
    const rad = plate.radius ?? 1.05;
    const g = new THREE.Group();
    g.position.set(plate.position[0], plate.position[1], plate.position[2]);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 1.12, rad * 1.18, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.75 })
    );
    base.position.y = 0.05;
    g.add(base);

    const ringMat = new THREE.MeshStandardMaterial({
      color: plate.requiresHeavy ? 0xc67c4e : 0xffb703,
      emissive: plate.requiresHeavy ? 0x8d4a25 : 0xd97706,
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad * 0.96, 0.16, 16), ringMat);
    pad.position.y = 0.14;
    pad.receiveShadow = true;
    g.add(pad);

    root.add(g);
    plateMeshes.set(plate.id, { pad, ringMat, baseY: 0.14 });
  }

  // 6. Switches (Paw Buttons, Brass Cranks, Wind Chimes)
  for (const sw of level.switches ?? []) {
    const g = new THREE.Group();
    g.position.set(sw.position[0], sw.position[1], sw.position[2]);
    const glowMat = new THREE.MeshStandardMaterial({
      color: sw.kind === 'wind-chime' ? 0x64d2ff : sw.kind === 'crank' ? 0xffc857 : 0xff9642,
      emissive: sw.kind === 'wind-chime' ? 0x38bdf8 : 0xf59e0b,
      emissiveIntensity: 0.4,
      roughness: 0.35,
    });
    let spinner: THREE.Object3D | undefined;

    if (sw.kind === 'paw-button') {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.56, 0.38, 12),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.75 })
      );
      ped.position.y = 0.19;
      g.add(ped);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.18, 14), glowMat);
      btn.position.y = 0.42;
      g.add(btn);
      spinner = btn;
    } else if (sw.kind === 'crank') {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.22, 1.05, 10),
        new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.8 })
      );
      post.position.y = 0.52;
      g.add(post);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 16), glowMat);
      wheel.position.set(0, 0.92, 0.2);
      g.add(wheel);
      spinner = wheel;
    } else {
      // Wind Chime for Zephyr!
      const archPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.11, 1.9, 8),
        new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.75 })
      );
      archPost.position.set(-0.4, 0.95, 0);
      g.add(archPost);
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.1, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.75 })
      );
      arm.position.set(0, 1.85, 0);
      g.add(arm);
      const chime = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat);
      chime.position.set(0.25, 1.32, 0);
      g.add(chime);
      spinner = chime;
    }

    root.add(g);
    switchMeshes.set(sw.id, { group: g, spinner, glowMat });
  }

  // 7. Updraft Columns (Zephyr)
  for (const up of level.updrafts ?? []) {
    const g = new THREE.Group();
    g.position.set(up.position[0], up.position[1], up.position[2]);

    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(up.radius, up.radius * 0.88, up.height, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x9ce3ff,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    col.position.y = up.height / 2;
    g.add(col);

    // Base stone vent ring
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(up.radius * 0.92, 0.14, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0xe0f4ff, emissive: 0x56c2ff, emissiveIntensity: 0.3 })
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.08;
    g.add(baseRing);

    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(up.radius * 0.78, 0.05, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 })
      );
      r.rotation.x = Math.PI / 2;
      r.position.y = (i / 4) * up.height;
      g.add(r);
      rings.push(r);
    }

    root.add(g);
    updraftMeshes.set(up.id, { group: g, rings });
  }

  // 8. Golden Treats (3 collectibles per level)
  for (const treat of level.treats ?? []) {
    const g = new THREE.Group();
    g.position.set(treat.position[0], treat.position[1] + 0.75, treat.position[2]);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffa62b,
      emissiveIntensity: 0.45,
      metalness: 0.35,
      roughness: 0.25,
    });
    // Cute golden fish-treat shape!
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), goldMat);
    body.scale.set(1.3, 0.85, 0.55);
    g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 4), goldMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.36;
    g.add(tail);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfff59d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    g.add(halo);

    root.add(g);
    treatMeshes.set(treat.id, g);
  }

  // 9. Rescueable Cats waiting in-level
  for (const rescue of level.rescueCats ?? []) {
    if (sim.actors.has(rescue.catId)) continue;
    const rig = createActorRig(rescue.catId);
    rig.root.position.set(rescue.position[0], rescue.position[1], rescue.position[2]);
    rig.selectionRing.visible = false;
    root.add(rig.root);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(rescue.position[0], rescue.position[1] + 0.12, rescue.position[2]);
    root.add(halo);

    rescueRigs.set(rescue.catId, { rig, halo, pos: rescue.position });
  }

  // 10. Hub Portals
  for (const portal of level.portals ?? []) {
    const unlocked = sim.isPortalUnlocked(portal);
    const pGroup = buildPortalArch(portal.position, portal.color, portal.label, portal.subtitle, unlocked);
    root.add(pGroup.group);
    animatedProps.push((t) => {
      pGroup.curtain.scale.x = 0.96 + Math.sin(t * 2.8) * 0.04;
      pGroup.gem.rotation.y = t * 1.4;
      pGroup.gem.position.y = 3.55 + Math.sin(t * 2.4) * 0.1;
    });
  }

  // 11. Star Bell Goal
  if (level.goal) {
    const g = new THREE.Group();
    g.position.set(level.goal.position[0], level.goal.position[1], level.goal.position[2]);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xffa62b,
      emissiveIntensity: 0.45,
      metalness: 0.45,
      roughness: 0.25,
    });

    const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.8, 12), pillarMat);
    leftPillar.position.set(-1.1, 1.4, 0);
    leftPillar.castShadow = true;
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 1.1;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.34, 0.42), goldMat);
    beam.position.set(0, 2.85, 0);
    g.add(leftPillar, rightPillar, beam);

    // Hanging Star Bell!
    const bellPivot = new THREE.Group();
    bellPivot.position.set(0, 2.65, 0);
    const bellCup = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.95, 16), goldMat);
    bellCup.position.y = -0.65;
    bellCup.castShadow = true;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), goldMat);
    clapper.position.y = -1.16;
    bellPivot.add(bellCup, clapper);
    g.add(bellPivot);

    // Glowing floor rune ring
    const lockRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.42, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    lockRing.rotation.x = -Math.PI / 2;
    lockRing.position.y = 0.06;
    g.add(lockRing);

    root.add(g);
    goalGroup = { group: g, bell: bellPivot, lockRing };
  }

  // 12. Decorative Props (trees, lighthouse, windmills, waterfalls, flowers, cat house!)
  for (const prop of level.props ?? []) {
    const built = buildProp(prop);
    root.add(built.group);
    if (built.animate) animatedProps.push(built.animate);
  }

  const update = (currentSim: GameSimulation, time: number, dt: number) => {
    // Update dynamic platforms & magic bridges
    for (const [id, pState] of currentSim.platforms) {
      const vis = platformMeshes.get(id);
      if (!vis) continue;
      vis.group.position.set(pState.x, pState.y, pState.z);
      if (pState.def.requiresSignal && !pState.def.moveOffset) {
        const s = pState.def.invertedSignal ? 1 - pState.progress : pState.progress;
        vis.group.visible = s > 0.02;
        vis.group.scale.set(Math.max(0.05, s), Math.max(0.05, s), Math.max(0.05, s));
      }
    }

    // Update crates
    for (const [id, crate] of currentSim.crates) {
      const m = crateMeshes.get(id);
      if (m) m.position.set(crate.x, crate.y, crate.z);
    }

    // Update pressure plates
    for (const [id, vis] of plateMeshes) {
      const pressed = Boolean(currentSim.platePressed.get(id));
      const targetY = pressed ? vis.baseY - 0.09 : vis.baseY;
      vis.pad.position.y += (targetY - vis.pad.position.y) * Math.min(1, dt * 12);
      vis.ringMat.color.setHex(pressed ? 0x4ade80 : 0xd98a52);
      vis.ringMat.emissive.setHex(pressed ? 0x16a34a : 0x8d4a25);
      vis.ringMat.emissiveIntensity = pressed ? 0.6 : 0.2;
    }

    // Update switches
    for (const [id, vis] of switchMeshes) {
      const activated = Boolean(currentSim.switchActivated.get(id));
      vis.glowMat.color.setHex(activated ? 0x4ade80 : 0xffb703);
      vis.glowMat.emissive.setHex(activated ? 0x16a34a : 0xf59e0b);
      if (vis.spinner) {
        if (activated) {
          vis.spinner.rotation.y += dt * 1.2;
        } else {
          vis.spinner.rotation.z = Math.sin(time * 3) * 0.14;
        }
      }
    }

    // Update updrafts
    for (const up of level.updrafts ?? []) {
      const vis = updraftMeshes.get(up.id);
      if (!vis) continue;
      const active = !up.requiresSignal || Boolean(currentSim.signals.get(up.requiresSignal));
      vis.group.visible = active;
      if (active) {
        vis.rings.forEach((ring, idx) => {
          const y = ((time * 3.4 + (idx / vis.rings.length) * up.height) % up.height);
          ring.position.y = y;
          const s = 0.85 + Math.sin((y / up.height) * Math.PI) * 0.25;
          ring.scale.set(s, s, 1);
        });
      }
    }

    // Update Golden Treats
    for (const [id, m] of treatMeshes) {
      const collected = currentSim.collectedTreats.has(id);
      m.visible = !collected;
      if (!collected) {
        m.rotation.y = time * 2.2;
        const base = level.treats?.find((t) => t.id === id)?.position[1] ?? 0;
        m.position.y = base + 0.78 + Math.sin(time * 3.2 + id.length) * 0.18;
      }
    }

    // Update waiting Rescueable Cats (hide once rescued!)
    for (const [catId, entry] of rescueRigs) {
      const rescued = currentSim.actors.has(catId as never);
      entry.rig.root.visible = !rescued;
      entry.halo.visible = !rescued;
      if (!rescued) {
        entry.rig.bodyGroup.position.y = Math.abs(Math.sin(time * 3.4)) * 0.12;
        entry.rig.bodyGroup.rotation.y = Math.sin(time * 1.4) * 0.5;
        entry.halo.scale.setScalar(1 + Math.sin(time * 4) * 0.08);
      }
    }

    // Update Star Bell Goal
    if (goalGroup) {
      const unlocked =
        !level.goal?.requiresSignal || Boolean(currentSim.signals.get(level.goal.requiresSignal));
      goalGroup.bell.rotation.z = Math.sin(time * (currentSim.levelCompleted ? 8 : 2.2)) * (currentSim.levelCompleted ? 0.35 : 0.1);
      (goalGroup.lockRing.material as THREE.MeshBasicMaterial).color.setHex(
        unlocked ? 0xffe066 : 0x94a3b8
      );
      goalGroup.lockRing.scale.setScalar(unlocked ? 1 + Math.sin(time * 4) * 0.06 : 0.9);
    }

    for (const fn of animatedProps) fn(time, dt);
  };

  return { root, update };
}

function buildSkyClouds(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    flatShading: true,
  });
  const coords: [number, number, number, number][] = [
    [-26, -6, -18, 2.4],
    [28, -8, -12, 2.8],
    [-18, -10, 22, 2.2],
    [22, -7, 24, 2.6],
    [0, -12, -32, 3.2],
    [-34, 4, 4, 1.8],
    [35, 6, -4, 2.0],
    [12, 11, -34, 2.5],
  ];
  for (const [cx, cy, cz, scale] of coords) {
    const c = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), cloudMat);
    const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), cloudMat);
    p2.position.set(1.2, -0.2, 0.2);
    const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), cloudMat);
    p3.position.set(-1.15, -0.25, -0.15);
    c.add(p1, p2, p3);
    c.scale.set(scale * 1.2, scale * 0.65, scale);
    c.position.set(cx, cy, cz);
    group.add(c);
  }
  return group;
}

function buildPortalArch(
  pos: Vec3,
  color: string,
  label: string,
  subtitle: string | undefined,
  unlocked: boolean
) {
  const group = new THREE.Group();
  group.position.set(pos[0], pos[1], pos[2]);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.72 });
  const pillarGeo = new THREE.CylinderGeometry(0.28, 0.34, 2.9, 10);
  const lp = new THREE.Mesh(pillarGeo, stoneMat);
  lp.position.set(-1.15, 1.45, 0);
  lp.castShadow = true;
  const rp = lp.clone();
  rp.position.x = 1.15;
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.26, 10, 20, Math.PI), stoneMat);
  archTop.position.set(0, 2.4, 0);
  archTop.castShadow = true;
  group.add(lp, rp, archTop);

  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 2.75),
    new THREE.MeshBasicMaterial({
      color: unlocked ? new THREE.Color(color) : 0x7c8a9e,
      transparent: true,
      opacity: unlocked ? 0.52 : 0.28,
      side: THREE.DoubleSide,
    })
  );
  curtain.position.set(0, 1.55, 0);
  group.add(curtain);

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: unlocked ? new THREE.Color(color) : 0x94a3b8,
      emissive: unlocked ? new THREE.Color(color) : 0x334155,
      emissiveIntensity: unlocked ? 0.55 : 0.1,
      roughness: 0.25,
    })
  );
  gem.position.set(0, 3.55, 0);
  group.add(gem);

  // Floating sign label sprite
  const sprite = makeLabelSprite(unlocked ? label : `🔒 ${label}`, subtitle ?? '');
  sprite.position.set(0, 3.95, 0);
  group.add(sprite);

  return { group, curtain, gem };
}

function makeLabelSprite(title: string, subtitle: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(25, 39, 68, 0.82)';
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 116, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 130, 0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, subtitle ? 68 : 84);

    if (subtitle) {
      ctx.fillStyle = '#ffe58f';
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, 256, 106);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.0, 1.12, 1);
  return sprite;
}

function buildProp(prop: PropDef): { group: THREE.Group; animate?: (time: number, dt: number) => void } {
  const g = new THREE.Group();
  const s = prop.scale ?? 1;
  g.position.set(prop.position[0], prop.position[1], prop.position[2]);
  g.rotation.y = prop.rotationY ?? 0;
  g.scale.setScalar(s);

  let animate: ((time: number, dt: number) => void) | undefined;

  switch (prop.kind) {
    case 'tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.28, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.85 })
      );
      trunk.position.y = 0.72;
      trunk.castShadow = true;
      const leafMat = new THREE.MeshStandardMaterial({
        color: prop.color ? new THREE.Color(prop.color) : 0x52b755,
        roughness: 0.8,
        flatShading: true,
      });
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafMat);
      crown1.position.y = 1.95;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), leafMat);
      crown2.position.set(0.42, 2.35, 0.22);
      g.add(trunk, crown1, crown2);
      break;
    }
    case 'pine': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.22, 1.0, 8),
        new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.85 })
      );
      trunk.position.y = 0.5;
      const mat = new THREE.MeshStandardMaterial({ color: 0x3b9a63, roughness: 0.8, flatShading: true });
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 7), mat);
      c1.position.y = 1.45;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.2, 7), mat);
      c2.position.y = 2.25;
      c2.castShadow = true;
      g.add(trunk, c1, c2);
      break;
    }
    case 'bush': {
      const mat = new THREE.MeshStandardMaterial({ color: 0x60bd57, roughness: 0.85, flatShading: true });
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), mat);
      b1.position.y = 0.36;
      const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), mat);
      b2.position.set(0.36, 0.28, 0.14);
      g.add(b1, b2);
      break;
    }
    case 'flower-patch': {
      const colors = [0xff85a1, 0xffe066, 0xffffff, 0x90e0ef];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const r = 0.25 + (i % 2) * 0.28;
        const flower = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 })
        );
        flower.position.set(Math.cos(angle) * r, 0.12, Math.sin(angle) * r);
        g.add(flower);
      }
      break;
    }
    case 'rock': {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.6, 0),
        new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.85, flatShading: true })
      );
      rock.scale.set(1.25, 0.72, 1.0);
      rock.position.y = 0.32;
      rock.castShadow = true;
      g.add(rock);
      break;
    }
    case 'lantern': {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.1, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c4742, roughness: 0.8 })
      );
      post.position.y = 0.72;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfff3b0,
          emissive: 0xffb703,
          emissiveIntensity: 0.85,
        })
      );
      bulb.position.y = 1.52;
      g.add(post, bulb);
      break;
    }
    case 'lighthouse': {
      // Cozy Sanctuary Cat-Lighthouse!
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.6 });
      const redMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.55 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5 });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 2.0, 14), whiteMat);
      base.position.y = 1.0;
      base.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.1, 1.5, 14), redMat);
      stripe.position.y = 2.75;
      stripe.castShadow = true;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 1.4, 14), whiteMat);
      upper.position.y = 4.2;
      upper.castShadow = true;

      const lanternRoom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.95, 12),
        new THREE.MeshStandardMaterial({
          color: 0xfff3b0,
          emissive: 0xffc300,
          emissiveIntensity: 0.9,
        })
      );
      lanternRoom.position.y = 5.35;

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.15, 12), roofMat);
      roof.position.y = 6.35;
      // Cute cat ears on the lighthouse roof!
      const earGeo = new THREE.ConeGeometry(0.22, 0.45, 4);
      const lEar = new THREE.Mesh(earGeo, roofMat);
      lEar.position.set(-0.42, 6.28, 0);
      lEar.rotation.z = 0.25;
      const rEar = new THREE.Mesh(earGeo, roofMat);
      rEar.position.set(0.42, 6.28, 0);
      rEar.rotation.z = -0.25;

      // Rotating warm beacon beam
      const beamPivot = new THREE.Group();
      beamPivot.position.y = 5.35;
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 6.5, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfff3b0,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.rotation.z = -Math.PI / 2;
      beam.position.x = 3.4;
      beamPivot.add(beam);
      animate = (_t, dt) => {
        beamPivot.rotation.y += dt * 0.7;
      };

      g.add(base, stripe, upper, lanternRoom, roof, lEar, rEar, beamPivot);
      break;
    }
    case 'cat-house': {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0xe6a15c, roughness: 0.75 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xff7b7b, roughness: 0.65 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 1.4), woodMat);
      box.position.y = 0.58;
      box.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.9, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.58;
      roof.castShadow = true;
      const door = new THREE.Mesh(
        new THREE.CircleGeometry(0.36, 14),
        new THREE.MeshBasicMaterial({ color: 0x2c2137 })
      );
      door.position.set(0, 0.44, 0.71);
      g.add(box, roof, door);
      break;
    }
    case 'windmill': {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.85, 3.2, 10),
        new THREE.MeshStandardMaterial({ color: 0xf6efe6, roughness: 0.75 })
      );
      tower.position.y = 1.6;
      tower.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 0.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x56c2ff, roughness: 0.6 })
      );
      cap.position.y = 3.55;
      const blades = new THREE.Group();
      blades.position.set(0, 2.75, 0.65);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffe074, roughness: 0.55 });
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.65, 0.08), bladeMat);
        b.position.y = 0.85;
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        arm.add(b);
        blades.add(arm);
      }
      animate = (_t, dt) => {
        blades.rotation.z -= dt * 1.45;
      };
      g.add(tower, cap, blades);
      break;
    }
    case 'waterfall': {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7ae2ff,
        transparent: true,
        opacity: 0.72,
      });
      const stream = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.5, 0.25), mat);
      stream.position.y = -4.75;
      g.add(stream);
      animate = (t) => {
        mat.opacity = 0.62 + Math.sin(t * 6) * 0.12;
      };
      break;
    }
    default: {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.2, 0.16),
        new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.8 })
      );
      post.position.y = 0.6;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.45, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.75 })
      );
      board.position.y = 1.05;
      g.add(post, board);
    }
  }

  return { group: g, animate };
}
