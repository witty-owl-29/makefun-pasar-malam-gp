// items.js — the 4 pasar malam items and the floating item boxes that grant
// them: 🌶 Cabai Turbo (boost + exhaust flames), ☂ Payung Shield (protective
// umbrella bubble), 🛢 Minyak (oil slick that spins rivals), 🧨 Petasan Roket
// (firework rocket that homes to the kart ahead and spins it).

import * as THREE from 'three';

export const ITEM_TYPES = ['turbo', 'shield', 'oil', 'rocket'];

export const ITEM_LABELS = {
  turbo: 'CABAI TURBO',
  shield: 'PAYUNG SHIELD',
  oil: 'MINYAK',
  rocket: 'PETASAN ROKET',
};

function itemBoxTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#ffb36b');
  grad.addColorStop(1, '#d8542e');
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#fff3d6';
  c.lineWidth = 9;
  c.strokeRect(7, 7, 114, 114);
  c.fillStyle = '#fff7ea';
  c.font = '900 84px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('?', 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Floating, spinning item boxes laid across the track and inside the shortcut.
export class ItemBoxes {
  constructor(scene, spots) {
    this.boxes = spots.map((spot, i) => {
      const group = new THREE.Group();
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 1.05, 1.05),
        new THREE.MeshStandardMaterial({
          map: itemBoxTexture(), roughness: 0.35,
          emissive: 0xd8641e, emissiveIntensity: 0.34,
        }));
      cube.castShadow = true;
      group.add(cube);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.06, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.8 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.95;
      group.add(halo);
      group.position.set(spot.x, 1.25, spot.z);
      scene.add(group);
      return { group, cube, x: spot.x, z: spot.z, phase: i * 0.7, respawnTimer: 0 };
    });
  }

  update(time, dt) {
    for (const box of this.boxes) {
      if (box.respawnTimer > 0) {
        box.respawnTimer -= dt;
        box.group.visible = box.respawnTimer <= 0;
        continue;
      }
      box.group.visible = true;
      box.cube.rotation.y = time * 2.4 + box.phase;
      box.cube.rotation.x = Math.sin(time * 1.7 + box.phase) * 0.28;
      box.group.position.y = 1.25 + Math.sin(time * 2.6 + box.phase) * 0.22;
    }
  }

  // Returns true when a kart at (x,z) collects a live box.
  tryPickup(x, z) {
    for (const box of this.boxes) {
      if (box.respawnTimer > 0) continue;
      if (Math.hypot(box.x - x, box.z - z) < 2.1) {
        box.respawnTimer = 6;
        box.group.visible = false;
        return true;
      }
    }
    return false;
  }

  reset() {
    for (const box of this.boxes) {
      box.respawnTimer = 0;
      box.group.visible = true;
    }
  }
}

// Weighted draw: leaders get defence, trailers get the rocket and turbo.
export function rollItem(position, rng = Math.random) {
  const table = position <= 2
    ? [['oil', 0.38], ['shield', 0.34], ['turbo', 0.20], ['rocket', 0.08]]
    : position >= 6
      ? [['turbo', 0.38], ['rocket', 0.34], ['shield', 0.16], ['oil', 0.12]]
      : [['turbo', 0.30], ['rocket', 0.26], ['shield', 0.24], ['oil', 0.20]];
  let roll = rng();
  for (const [item, weight] of table) {
    if (roll < weight) return item;
    roll -= weight;
  }
  return 'turbo';
}

// Oil slicks dropped behind karts; driving through one spins you out
// (unless your payung shield is up). Slicks fade after 14 seconds.
export class OilSlicks {
  constructor(scene) {
    this.scene = scene;
    this.slicks = [];
    this.material = new THREE.MeshStandardMaterial({
      color: 0x1a1410, roughness: 0.15, metalness: 0.35,
      transparent: true, opacity: 0.92,
    });
  }

  drop(x, z, ownerId) {
    const group = new THREE.Group();
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.55, 24), this.material);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(1, 1.45, 1);
    group.add(puddle);
    const sheen = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({ color: 0x6a8ab2, transparent: true, opacity: 0.35 }));
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.set(0.35, 0.012, 0.4);
    group.add(sheen);
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.62, 14),
      new THREE.MeshStandardMaterial({ color: 0x8a4a2a, roughness: 0.55, metalness: 0.4 }));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(1.15, 0.34, -0.7);
    drum.castShadow = true;
    group.add(drum);
    group.position.set(x, 0.09, z);
    this.scene.add(group);
    this.slicks.push({ group, x, z, ownerId, age: 0, grace: 1.2 });
  }

  update(dt) {
    for (let i = this.slicks.length - 1; i >= 0; i--) {
      const slick = this.slicks[i];
      slick.age += dt;
      if (slick.grace > 0) slick.grace -= dt;
      if (slick.age > 14) {
        this.scene.remove(slick.group);
        this.slicks.splice(i, 1);
      }
    }
  }

  // Kart id that just hit a slick, or -1. The dropper is safe during grace.
  hitTest(kartId, x, z) {
    for (const slick of this.slicks) {
      if (slick.ownerId === kartId && slick.grace > 0) continue;
      if (Math.hypot(slick.x - x, slick.z - z) < 1.7) return true;
    }
    return false;
  }

  clear() {
    for (const slick of this.slicks) this.scene.remove(slick.group);
    this.slicks = [];
  }
}

// Firework rockets: launched forward, steer toward the nearest kart ahead,
// burst into sparks on impact and spin the victim (shield blocks it).
export class PetasanRockets {
  constructor(scene) {
    this.scene = scene;
    this.rockets = [];
    this.bursts = [];
  }

  launch(x, z, heading, ownerId) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 1.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xc1271b, roughness: 0.4 }));
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    group.add(body);
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.5, 14),
      new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.4 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.75;
    group.add(nose);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.42, 0.4),
        new THREE.MeshStandardMaterial({ color: 0xe8a13a, roughness: 0.5 }));
      const ang = (i / 4) * Math.PI * 2;
      fin.position.set(Math.cos(ang) * 0.24, Math.sin(ang) * 0.24, -0.45);
      fin.rotation.z = ang;
      group.add(fin);
    }
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.95, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffa030, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -0.95;
    group.add(flame);
    const glow = new THREE.PointLight(0xff8a3c, 26, 13, 1.8);
    group.add(glow);
    group.position.set(x, 0.9, z);
    group.rotation.y = heading;
    group.scale.setScalar(1.55);
    this.scene.add(group);
    this.rockets.push({
      group, flame, ownerId, age: 0,
      vx: Math.sin(heading) * 34, vz: Math.cos(heading) * 34,
    });
  }

  // karts: [{id,x,z,alive}] — onHit(victimId) fires on impact.
  update(dt, karts, onHit) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rocket = this.rockets[i];
      rocket.age += dt;
      const pos = rocket.group.position;
      // Steer toward the nearest other kart within 70 m ahead-ish.
      let target = null, best = 70;
      for (const kart of karts) {
        if (kart.id === rocket.ownerId) continue;
        const d = Math.hypot(kart.x - pos.x, kart.z - pos.z);
        if (d < best) { best = d; target = kart; }
      }
      if (target && rocket.age > 0.15) {
        const want = Math.atan2(target.x - pos.x, target.z - pos.z);
        const current = Math.atan2(rocket.vx, rocket.vz);
        let diff = want - current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = Math.max(-2.4 * dt, Math.min(2.4 * dt, diff));
        const speed = Math.hypot(rocket.vx, rocket.vz);
        const next = current + turn;
        rocket.vx = Math.sin(next) * speed;
        rocket.vz = Math.cos(next) * speed;
      }
      pos.x += rocket.vx * dt;
      pos.z += rocket.vz * dt;
      pos.y = 0.85 + Math.sin(rocket.age * 22) * 0.05;
      rocket.group.rotation.y = Math.atan2(rocket.vx, rocket.vz);
      rocket.flame.scale.set(1, 0.85 + Math.random() * 0.5, 1);
      let dead = rocket.age > 4.5;
      if (target && best < 2.0) {
        onHit(target.id);
        this.burst(pos.x, pos.y, pos.z);
        dead = true;
      }
      if (dead) {
        this.scene.remove(rocket.group);
        this.rockets.splice(i, 1);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      burst.age += dt;
      const posAttr = burst.points.geometry.getAttribute('position');
      for (let j = 0; j < burst.velocities.length; j++) {
        const v = burst.velocities[j];
        posAttr.setXYZ(j,
          posAttr.getX(j) + v.x * dt,
          posAttr.getY(j) + v.y * dt,
          posAttr.getZ(j) + v.z * dt);
        v.y -= 7 * dt;
      }
      posAttr.needsUpdate = true;
      burst.points.material.opacity = Math.max(0, 1 - burst.age / 0.8);
      if (burst.age > 0.8) {
        this.scene.remove(burst.points);
        this.bursts.splice(i, 1);
      }
    }
  }

  burst(x, y, z) {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    const colors = new Float32Array(count * 3);
    const palette = [[1, 0.55, 0.2], [1, 0.85, 0.3], [0.95, 0.25, 0.15], [1, 0.95, 0.8]];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4 + Math.random() * 8;
      velocities.push({
        x: Math.sin(phi) * Math.cos(theta) * speed,
        y: Math.cos(phi) * speed + 2.5,
        z: Math.sin(phi) * Math.sin(theta) * speed,
      });
      const col = palette[i % palette.length];
      colors[i * 3] = col[0]; colors[i * 3 + 1] = col[1]; colors[i * 3 + 2] = col[2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.32, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.scene.add(points);
    this.bursts.push({ points, velocities, age: 0 });
  }

  clear() {
    for (const rocket of this.rockets) this.scene.remove(rocket.group);
    for (const burst of this.bursts) this.scene.remove(burst.points);
    this.rockets = [];
    this.bursts = [];
  }
}
