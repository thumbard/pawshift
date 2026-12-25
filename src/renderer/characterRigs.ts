import * as THREE from 'three';
import { ACTOR_REGISTRY } from '../cats/registry';
import type { ActorId } from '../types/level';
import type { ActorRuntimeState } from '../types/game';

export interface ArticulatedActorRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailSegments: THREE.Group[];
  limbs: THREE.Object3D[];
  wings?: [THREE.Group, THREE.Group];
  selectionRing: THREE.Mesh;
  bubbleMesh: THREE.Mesh;
  eyes: [THREE.Mesh, THREE.Mesh];
  update: (state: ActorRuntimeState, isActive: boolean, time: number, dt: number) => void;
}

function makeToonMat(color: string, roughness = 0.65, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
  });
}

export function createActorRig(actorId: ActorId): ArticulatedActorRig {
  const profile = ACTOR_REGISTRY[actorId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft contact shadow disk underneath actor
  const shadowGeo = new THREE.CircleGeometry(profile.radius * 1.15, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x16324f,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Glowing active selection halo ring
  const ringGeo = new THREE.RingGeometry(profile.radius * 1.15, profile.radius * 1.48, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(profile.accentColor),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.05;
  root.add(selectionRing);

  // Iridescent rescue bubble (hidden until needed)
  const bubbleGeo = new THREE.SphereGeometry(Math.max(profile.height * 0.72, 0.72), 20, 16);
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xbef0ff,
    emissive: 0x4cc9f0,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.45,
    roughness: 0.1,
    metalness: 0.1,
  });
  const bubbleMesh = new THREE.Mesh(bubbleGeo, bubbleMat);
  bubbleMesh.position.y = profile.height * 0.55;
  bubbleMesh.visible = false;
  root.add(bubbleMesh);

  let headGroup: THREE.Group;
  const tailSegments: THREE.Group[] = [];
  const limbs: THREE.Object3D[] = [];
  let wings: [THREE.Group, THREE.Group] | undefined;
  let eyes: [THREE.Mesh, THREE.Mesh];

  if (actorId === 'explorer') {
    const built = buildExplorerBody(bodyGroup, profile.accentColor);
    headGroup = built.headGroup;
    limbs.push(...built.limbs);
    eyes = built.eyes;
  } else {
    const built = buildCatBody(bodyGroup, actorId);
    headGroup = built.headGroup;
    limbs.push(...built.limbs);
    tailSegments.push(...built.tailSegments);
    wings = built.wings;
    eyes = built.eyes;
  }

  // Enable shadow casting on all child meshes
  bodyGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  let currentYaw = 0;

  const update = (state: ActorRuntimeState, isActive: boolean, time: number, dt: number) => {
    root.position.set(state.x, state.y, state.z);

    // Smooth yaw interpolation
    let deltaYaw = state.facingYaw - currentYaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    currentYaw += deltaYaw * Math.min(1, dt * 14);
    bodyGroup.rotation.y = currentYaw;

    // Selection ring visibility & gentle pulse
    selectionRing.visible = isActive && state.bubbleTimer <= 0;
    if (selectionRing.visible) {
      const pulse = 1 + Math.sin(time * 5.2) * 0.08;
      selectionRing.scale.set(pulse, pulse, 1);
    }

    // Bubble visibility
    bubbleMesh.visible = state.bubbleTimer > 0;
    if (bubbleMesh.visible) {
      const s = 1 + Math.sin(time * 12) * 0.06;
      bubbleMesh.scale.set(s, s, s);
    }

    // Contact shadow shrinks slightly while airborne
    shadow.visible = state.bubbleTimer <= 0 && !state.ventTravel;
    const airScale = state.grounded ? 1 : 0.65;
    shadow.scale.set(airScale, airScale, 1);

    // Blinking eyes every ~3.5s
    const blinkCycle = (time + actorId.length * 0.7) % 3.6;
    const eyeScaleY = blinkCycle > 3.45 ? 0.15 : 1;
    eyes[0].scale.y = eyeScaleY;
    eyes[1].scale.y = eyeScaleY;

    // Reset default pose
    bodyGroup.position.y = 0;
    bodyGroup.rotation.x = 0;
    bodyGroup.rotation.z = 0;
    bodyGroup.scale.set(1, 1, 1);

    // State-driven procedural animations
    switch (state.animState) {
      case 'walk': {
        const strideFreq = actorId === 'pip' ? 14 : actorId === 'bruno' ? 9.5 : 11.5;
        const bob = Math.abs(Math.sin(time * strideFreq)) * 0.09;
        bodyGroup.position.y = bob;
        bodyGroup.rotation.z = Math.sin(time * strideFreq) * 0.05;
        limbs.forEach((limb, idx) => {
          const phase = idx % 2 === 0 ? 0 : Math.PI;
          limb.rotation.x = Math.sin(time * strideFreq + phase) * 0.55;
        });
        headGroup.rotation.x = 0.05 + Math.sin(time * strideFreq * 2) * 0.04;
        break;
      }
      case 'push': {
        bodyGroup.rotation.x = 0.26;
        bodyGroup.position.y = Math.abs(Math.sin(time * 10)) * 0.05;
        limbs.forEach((limb, idx) => {
          limb.rotation.x = Math.sin(time * 10 + idx * Math.PI) * 0.5;
        });
        headGroup.rotation.x = -0.15;
        break;
      }
      case 'jump': {
        bodyGroup.scale.set(0.92, 1.12, 0.92);
        limbs.forEach((limb) => {
          limb.rotation.x = 0.45;
        });
        headGroup.rotation.x = -0.1;
        break;
      }
      case 'glide': {
        bodyGroup.rotation.x = 0.14;
        bodyGroup.position.y = Math.sin(time * 6) * 0.05;
        limbs.forEach((limb) => {
          limb.rotation.x = 0.65;
        });
        break;
      }
      case 'squeeze': {
        // Cute elongated zoom through tunnel
        bodyGroup.scale.set(0.75, 0.72, 1.35);
        bodyGroup.position.y = 0.08;
        break;
      }
      case 'sit': {
        // Cozy parked sitting pose!
        bodyGroup.position.y = -0.04;
        bodyGroup.scale.set(1.04, 0.92, 1.04);
        limbs.forEach((limb) => {
          limb.rotation.x = 0;
        });
        headGroup.rotation.y = Math.sin(time * 1.4 + actorId.length) * 0.16;
        headGroup.rotation.x = Math.sin(time * 2.1) * 0.05;
        break;
      }
      case 'celebrate': {
        bodyGroup.position.y = Math.abs(Math.sin(time * 9)) * 0.35;
        bodyGroup.rotation.y = currentYaw + time * 3.5;
        break;
      }
      case 'bubble': {
        bodyGroup.rotation.z = Math.sin(time * 8) * 0.18;
        break;
      }
      default: {
        // Breathing idle
        const breathe = 1 + Math.sin(time * 3.2) * 0.025;
        bodyGroup.scale.set(1, breathe, 1);
        limbs.forEach((limb) => {
          limb.rotation.x = 0;
        });
        headGroup.rotation.y = Math.sin(time * 1.8) * 0.08;
        headGroup.rotation.x = 0;
        break;
      }
    }

    // Articulated swaying cat tail
    tailSegments.forEach((seg, idx) => {
      const swaySpeed = state.animState === 'walk' ? 8 : 3.2;
      seg.rotation.z = Math.sin(time * swaySpeed - idx * 0.7) * (0.22 + idx * 0.08);
      seg.rotation.x = 0.35 + Math.cos(time * 2.5 + idx * 0.5) * 0.08;
    });

    // Articulated feathered wings for Zephyr
    if (wings) {
      const [leftWing, rightWing] = wings;
      if (state.animState === 'glide') {
        const flap = Math.sin(time * 16) * 0.32;
        leftWing.rotation.z = 0.25 + flap;
        rightWing.rotation.z = -0.25 - flap;
        leftWing.rotation.y = -0.1;
        rightWing.rotation.y = 0.1;
      } else if (state.animState === 'jump') {
        leftWing.rotation.z = 0.6;
        rightWing.rotation.z = -0.6;
      } else {
        // Neatly tucked on back with subtle idle flutter
        const idleFlutter = Math.sin(time * 3) * 0.05;
        leftWing.rotation.z = -0.75 + idleFlutter;
        rightWing.rotation.z = 0.75 - idleFlutter;
        leftWing.rotation.y = -0.45;
        rightWing.rotation.y = 0.45;
      }
    }
  };

  return {
    root,
    bodyGroup,
    headGroup,
    tailSegments,
    limbs,
    wings,
    selectionRing,
    bubbleMesh,
    eyes,
    update,
  };
}

function buildExplorerBody(parent: THREE.Group, accentColor: string) {
  const tunicMat = makeToonMat(accentColor, 0.7);
  const skinMat = makeToonMat('#f7cfb0', 0.65);
  const pantsMat = makeToonMat('#3c4b6e', 0.75);
  const bootMat = makeToonMat('#6b442a', 0.7);
  const scarfMat = makeToonMat('#ff7a59', 0.65);
  const hatMat = makeToonMat('#e9b44c', 0.6);
  const packMat = makeToonMat('#8c583a', 0.7);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.38, 0);
  const legGeo = new THREE.CapsuleGeometry(0.09, 0.22, 6, 10);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.15;
  leftLeg.add(llMesh);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.12, 0.24);
  const lBoot = new THREE.Mesh(bootGeo, bootMat);
  lBoot.position.set(0, -0.32, 0.03);
  leftLeg.add(lBoot);
  parent.add(leftLeg);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.14;
  parent.add(rightLeg);

  // Torso (cozy rounded adventurer tunic)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.29, 0.48, 14), tunicMat);
  torso.position.y = 0.6;
  parent.add(torso);

  // Explorer backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.18), packMat);
  pack.position.set(0, 0.62, -0.24);
  parent.add(pack);

  // Scarf + golden Pawshift charm on chest
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.065, 10, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.84;
  parent.add(scarf);

  const charm = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.08, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffb703,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    })
  );
  charm.position.set(0, 0.76, 0.24);
  parent.add(charm);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 0.76, 0);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 6, 10), tunicMat);
  armMesh.position.y = -0.14;
  leftArm.add(armMesh);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), skinMat);
  hand.position.y = -0.29;
  leftArm.add(hand);
  parent.add(leftArm);

  const rightArm = leftArm.clone();
  rightArm.position.x = 0.29;
  parent.add(rightArm);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.08, 0);
  parent.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 16), skinMat);
  headGroup.add(head);

  // Expressive eyes
  const eyeMat = makeToonMat('#221f35', 0.2);
  const eyeGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.1, 0.02, 0.23);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.1, 0.02, 0.23);
  headGroup.add(leftEye, rightEye);

  // Rosy cheeks
  const cheekMat = makeToonMat('#ff9aa2', 0.8);
  const cheekGeo = new THREE.SphereGeometry(0.04, 8, 8);
  const lCheek = new THREE.Mesh(cheekGeo, cheekMat);
  lCheek.scale.set(1.2, 0.7, 0.5);
  lCheek.position.set(-0.16, -0.05, 0.21);
  const rCheek = lCheek.clone();
  rCheek.position.x = 0.16;
  headGroup.add(lCheek, rCheek);

  // Stylized Adventurer Hat with cat-ear silhouette bumps!
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.39, 0.05, 20), hatMat);
  brim.position.y = 0.18;
  brim.rotation.x = -0.08;
  headGroup.add(brim);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
  crown.position.y = 0.18;
  headGroup.add(crown);

  return {
    headGroup,
    limbs: [leftLeg, rightLeg, leftArm, rightArm],
    eyes: [leftEye, rightEye] as [THREE.Mesh, THREE.Mesh],
  };
}

function buildCatBody(parent: THREE.Group, catId: Exclude<ActorId, 'explorer'>) {
  const profile = ACTOR_REGISTRY[catId];
  const primaryMat = makeToonMat(profile.furPrimary, 0.78);
  const secondaryMat = makeToonMat(profile.furSecondary, 0.78);
  const innerEarMat = makeToonMat('#ffb3c1', 0.75);
  const collarMat = makeToonMat(profile.accentColor, 0.45);
  const eyeMat = makeToonMat(profile.eyeColor, 0.15);
  const noseMat = makeToonMat('#ff85a1', 0.5);

  // Breed-specific body proportions!
  const isTiny = catId === 'pip';
  const isBig = catId === 'bruno';
  const isWinged = catId === 'zephyr';

  const scale = isTiny ? 0.68 : isBig ? 1.24 : 0.94;
  const bodyLen = isBig ? 0.52 : 0.42;
  const bodyRad = isBig ? 0.28 : 0.22;
  const legHeight = 0.22 * scale;

  // Rounded plush body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(bodyRad * scale, bodyLen * scale, 8, 16), primaryMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, legHeight + bodyRad * scale * 0.85, 0);
  parent.add(body);

  // Soft cream belly patch
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(bodyRad * scale * 0.88, 12, 12),
    secondaryMat
  );
  belly.scale.set(0.85, 0.75, 1.35);
  belly.position.set(0, legHeight + bodyRad * scale * 0.65, 0.02);
  parent.add(belly);

  // Bruno's signature fluffy Maine Coon neck ruff!
  if (isBig) {
    const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), secondaryMat);
    ruff.scale.set(1.15, 0.95, 0.85);
    ruff.position.set(0, legHeight + bodyRad * scale * 1.15, bodyLen * scale * 0.52);
    parent.add(ruff);
  }

  // Pip's adorable calico spot patch on back
  if (isTiny) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), makeToonMat('#6b4423', 0.8));
    patch.scale.set(1.1, 0.65, 1.2);
    patch.position.set(0.06, legHeight + bodyRad * scale * 1.45, -0.04);
    parent.add(patch);
  }

  // Collar + tiny golden bell
  const collarY = legHeight + bodyRad * scale * 1.1;
  const collarZ = bodyLen * scale * 0.58;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18 * scale, 0.036 * scale, 8, 16), collarMat);
  collar.position.set(0, collarY, collarZ);
  collar.rotation.x = Math.PI * 0.35;
  parent.add(collar);

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.055 * scale, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.4, roughness: 0.25 })
  );
  bell.position.set(0, collarY - 0.1 * scale, collarZ + 0.14 * scale);
  parent.add(bell);

  // Four articulated paws
  const limbs: THREE.Object3D[] = [];
  const pawPositions: [number, number][] = [
    [-0.14 * scale, bodyLen * scale * 0.5],
    [0.14 * scale, bodyLen * scale * 0.5],
    [-0.14 * scale, -bodyLen * scale * 0.48],
    [0.14 * scale, -bodyLen * scale * 0.48],
  ];
  for (const [px, pz] of pawPositions) {
    const legGroup = new THREE.Group();
    legGroup.position.set(px, legHeight + 0.06 * scale, pz);
    const legMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.065 * scale, legHeight * 0.85, 6, 10),
      primaryMat
    );
    legMesh.position.y = -legHeight * 0.5;
    legGroup.add(legMesh);
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.072 * scale, 8, 8), secondaryMat);
    sock.position.set(0, -legHeight * 0.92, 0.02 * scale);
    legGroup.add(sock);
    parent.add(legGroup);
    limbs.push(legGroup);
  }

  // Head (extra big bobble ratio for Tiny Kitten Pip!)
  const headScale = isTiny ? 1.24 : isBig ? 1.05 : 1.06;
  const headRadius = 0.24 * scale * headScale;
  const headGroup = new THREE.Group();
  headGroup.position.set(0, legHeight + bodyRad * scale * 1.48, bodyLen * scale * 0.68);
  parent.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 18, 16), primaryMat);
  headMesh.scale.set(1.08, 0.95, 1.0);
  headGroup.add(headMesh);

  // Cute muzzle puff
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.45, 12, 10), secondaryMat);
  muzzle.scale.set(1.3, 0.85, 0.85);
  muzzle.position.set(0, -headRadius * 0.22, headRadius * 0.78);
  headGroup.add(muzzle);

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(headRadius * 0.14, 8, 8), noseMat);
  nose.position.set(0, -headRadius * 0.12, headRadius * 1.06);
  headGroup.add(nose);

  // Expressive eyes + white highlight gleam
  const eyeGeo = new THREE.SphereGeometry(headRadius * 0.19, 12, 12);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-headRadius * 0.42, headRadius * 0.08, headRadius * 0.82);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(headRadius * 0.42, headRadius * 0.08, headRadius * 0.82);

  const gleamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const gleamGeo = new THREE.SphereGeometry(headRadius * 0.065, 8, 8);
  const lGleam = new THREE.Mesh(gleamGeo, gleamMat);
  lGleam.position.set(headRadius * 0.05, headRadius * 0.06, headRadius * 0.15);
  leftEye.add(lGleam);
  const rGleam = lGleam.clone();
  rightEye.add(rGleam);
  headGroup.add(leftEye, rightEye);

  // Triangular sculpted ears (with tufts for Bruno!)
  const earGeo = new THREE.ConeGeometry(headRadius * 0.36, headRadius * 0.72, 4);
  const innerEarGeo = new THREE.ConeGeometry(headRadius * 0.21, headRadius * 0.46, 4);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, primaryMat);
    ear.position.set(side * headRadius * 0.58, headRadius * 0.84, 0.02);
    ear.rotation.z = -side * 0.28;
    ear.rotation.y = Math.PI / 4;
    headGroup.add(ear);

    const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
    inner.position.set(side * headRadius * 0.56, headRadius * 0.8, headRadius * 0.12);
    inner.rotation.z = -side * 0.28;
    inner.rotation.y = Math.PI / 4;
    headGroup.add(inner);

    if (isBig) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 5), secondaryMat);
      tuft.position.set(side * headRadius * 0.7, headRadius * 1.24, 0.02);
      tuft.rotation.z = -side * 0.25;
      headGroup.add(tuft);
    }
  }

  // Articulated 2-segment cat tail
  const tailSegments: THREE.Group[] = [];
  const tailBase = new THREE.Group();
  tailBase.position.set(0, legHeight + bodyRad * scale * 1.15, -bodyLen * scale * 0.72);
  const tailRad = isBig ? 0.095 : 0.055 * scale;
  const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(tailRad, 0.24 * scale, 6, 10), primaryMat);
  seg1.position.y = 0.14 * scale;
  tailBase.add(seg1);
  parent.add(tailBase);
  tailSegments.push(tailBase);

  const tailTip = new THREE.Group();
  tailTip.position.y = 0.28 * scale;
  const seg2 = new THREE.Mesh(
    new THREE.CapsuleGeometry(tailRad * 0.9, 0.22 * scale, 6, 10),
    secondaryMat
  );
  seg2.position.y = 0.12 * scale;
  tailTip.add(seg2);
  tailBase.add(tailTip);
  tailSegments.push(tailTip);

  // Feathered Cloud Wings for Zephyr!
  let wings: [THREE.Group, THREE.Group] | undefined;
  if (isWinged) {
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x90e0ef,
      emissiveIntensity: 0.2,
      roughness: 0.45,
    });
    const tipMat = makeToonMat('#72c8ff', 0.45);

    const buildWing = (side: -1 | 1) => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.18, legHeight + bodyRad * scale * 1.45, 0.04);
      for (let f = 0; f < 3; f++) {
        const feather = new THREE.Mesh(
          new THREE.BoxGeometry(0.42 - f * 0.07, 0.05, 0.16 - f * 0.02),
          f === 0 ? tipMat : wingMat
        );
        feather.position.set(side * (0.24 - f * 0.03), 0, -f * 0.11);
        feather.rotation.y = side * f * 0.15;
        wg.add(feather);
      }
      parent.add(wg);
      return wg;
    };

    wings = [buildWing(-1), buildWing(1)];
  }

  return {
    headGroup,
    limbs,
    tailSegments,
    wings,
    eyes: [leftEye, rightEye] as [THREE.Mesh, THREE.Mesh],
  };
}
