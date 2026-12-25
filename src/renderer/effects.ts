import * as THREE from 'three';
import type { Vec3 } from '../types/level';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class EffectsManager {
  readonly group = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly particleGeo = new THREE.OctahedronGeometry(0.11, 0);

  // Tier 3 glowing paw-print hint trail
  private readonly hintTrailGroup = new THREE.Group();
  private readonly hintPaws: THREE.Mesh[] = [];
  private readonly hintBeacon: THREE.Mesh;

  constructor() {
    this.group.add(this.hintTrailGroup);

    // Build reusable glowing beacon ring for Tier 1/2/3 hint targets
    const beaconGeo = new THREE.CylinderGeometry(0.55, 0.72, 2.8, 18, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hintBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.hintBeacon.visible = false;
    this.group.add(this.hintBeacon);

    // Pre-allocate 14 glowing paw dots for Tier-3 trail
    const pawGeo = new THREE.CircleGeometry(0.24, 14);
    for (let i = 0; i < 14; i++) {
      const pawMat = new THREE.MeshBasicMaterial({
        color: 0xfff380,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(pawGeo, pawMat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.hintTrailGroup.add(m);
      this.hintPaws.push(m);
    }
  }

  burst(pos: Vec3, colorHex: number, count = 14, speed = 3.8): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat.clone());
      mesh.position.set(pos[0], pos[1] + 0.5, pos[2]);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 3.4,
        vz: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  }

  updateHintVisuals(
    tier: 0 | 1 | 2 | 3,
    fromPos: Vec3 | null,
    targetPos: Vec3 | null,
    time: number
  ): void {
    if (tier === 0 || !targetPos) {
      this.hintBeacon.visible = false;
      for (const p of this.hintPaws) p.visible = false;
      return;
    }

    // Show glowing golden beacon on target for all active hint tiers
    this.hintBeacon.visible = true;
    this.hintBeacon.position.set(targetPos[0], targetPos[1] + 1.4, targetPos[2]);
    const pulse = 1 + Math.sin(time * 5) * 0.12;
    this.hintBeacon.scale.set(pulse, 1, pulse);

    // Tier 3: Show animated stepping paw-print trail from recommended actor to target!
    const showTrail = tier === 3 && fromPos !== null;
    for (let i = 0; i < this.hintPaws.length; i++) {
      const paw = this.hintPaws[i];
      if (!showTrail || !fromPos) {
        paw.visible = false;
        continue;
      }
      paw.visible = true;
      const frac = ((i / this.hintPaws.length) + (time * 0.38) % 1) % 1;
      const x = fromPos[0] + (targetPos[0] - fromPos[0]) * frac;
      const y = fromPos[1] + (targetPos[1] - fromPos[1]) * frac + 0.16 + Math.sin(frac * Math.PI) * 0.4;
      const z = fromPos[2] + (targetPos[2] - fromPos[2]) * frac;
      paw.position.set(x, y, z);
      const s = 0.75 + Math.sin(frac * Math.PI) * 0.5;
      paw.scale.set(s, s, 1);
      (paw.material as THREE.MeshBasicMaterial).opacity = Math.sin(frac * Math.PI) * 0.92;
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 6 * dt;
      const frac = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(frac);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
    }
  }
}
