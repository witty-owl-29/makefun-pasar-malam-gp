// items.js — the 6 pasar malam items and the floating lantern item boxes
// that grant them: 🌶 Cabai Turbo (boost + exhaust flames), ☂ Payung Shield
// (thin umbrella dome), 🛢 Minyak (oil slick that spins rivals), 🧨 Petasan
// Roket (homing firework), 🧲 Ketupat Magnet (pulls the next item box to
// you from far away), 💨 Sambal Asap (a chilli-smoke cloud dropped behind
// that slows and wobbles any rival who drives through it).

import * as THREE from 'three';

export const ITEM_TYPES = ['turbo', 'shield', 'oil', 'rocket', 'magnet', 'smoke'];

export const ITEM_LABELS = {
  turbo: 'CABAI TURBO',
  shield: 'PAYUNG SHIELD',
  oil: 'MINYAK',
  rocket: 'PETASAN ROKET',
  magnet: 'KETUPAT MAGNET',
  smoke: 'SAMBAL ASAP',
};

let softTexture = null;
function softGlowTexture() {
  if (softTexture) return softTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  softTexture = new THREE.CanvasTexture(canvas);
  softTexture.colorSpace = THREE.SRGBColorSpace;
  return softTexture;
}

function itemBoxTexture() {
  // Warm translucent lantern paper: amber gradient, thin gold frame, one
  // bold cream question mark. No hard white ring anywhere near the box.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(64, 58, 6, 64, 64, 88);
  grad.addColorStop(0, '#ffd98a');
  grad.addColorStop(0.55, '#f59a3c');
  grad.addColorStop(1, '#c95a1e');
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = 'rgba(122,58,14,0.85)';
  c.lineWidth = 5;
  c.strokeRect(4, 4, 120, 120);
  c.fillStyle = '#fff7ea';
  c.shadowColor = 'rgba(122,40,8,0.8)';
  c.shadowBlur = 6;
  c.font = '900 80px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('?', 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Floating lantern crates laid across the track and inside the shortcut.
// Each is a semi-transparent warm crate around a bright core, with only a
// soft amber pool of light on the asphalt beneath it.
export class ItemBoxes {
  constructor(scene, spots) {
    const faceTex = itemBoxTexture();
    this.boxes = spots.map((spot, i) => {
      const group = new THREE.Group();
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.08, 1.08, 1.08),
        new THREE.MeshStandardMaterial({
          map: faceTex, roughness: 0.4, transparent: true, opacity: 0.94,
          emissive: 0xd96a1e, emissiveMap: faceTex, emissiveIntensity: 0.85,
          depthWrite: false,
        }));
      crate.renderOrder = 6;
      group.add(crate);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34),
        new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
      group.add(core);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.16, 1.16, 1.16)),
        new THREE.LineBasicMaterial({ color: 0x8a4a16, transparent: true, opacity: 0.9 }));
      group.add(edges);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x7e3a12, roughness: 0.6, emissive: 0x5e2408, emissiveIntensity: 0.5,
      });
      for (const sy of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), capMat);
        cap.position.y = sy * 0.54;
        group.add(cap);
      }
      group.position.set(spot.x, 1.2, spot.z);
      scene.add(group);
      // Soft amber glow pool painted on the asphalt, never a hard ring.
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 3.4),
        new THREE.MeshBasicMaterial({
          map: softGlowTexture(), color: 0xff9a3c, transparent: true, opacity: 0.34,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(spot.x, 0.085, spot.z);
      pool.renderOrder = 3;
      scene.add(pool);
      return { group, crate, core, pool, x: spot.x, z: spot.z, phase: i * 0.7, respawnTimer: 0 };
    });
  }

  update(time, dt) {
    for (const box of this.boxes) {
      if (box.respawnTimer > 0) {
        box.respawnTimer -= dt;
        const live = box.respawnTimer <= 0;
        box.group.visible = live;
        box.pool.visible = live;
        continue;
      }
      box.group.visible = true;
      box.pool.visible = true;
      box.crate.rotation.y = time * 2.2 + box.phase;
      box.core.rotation.y = -time * 3.1 + box.phase;
      const bob = Math.sin(time * 2.6 + box.phase);
      box.group.position.y = 1.2 + bob * 0.18;
      box.pool.material.opacity = 0.30 + bob * 0.07;
      const poolScale = 1 - bob * 0.08;
      box.pool.scale.set(poolScale, poolScale, 1);
    }
  }

  // Returns true when a kart at (x,z) collects a live box.
  tryPickup(x, z, radius = 2.1) {
    let nearest = null;
    let nearestDist = radius;
    for (const box of this.boxes) {
      if (box.respawnTimer > 0) continue;
      const d = Math.hypot(box.x - x, box.z - z);
      if (d < nearestDist) { nearestDist = d; nearest = box; }
    }
    if (!nearest) return false;
    nearest.respawnTimer = 6;
    nearest.group.visible = false;
    nearest.pool.visible = false;
    return true;
  }

  reset() {
    for (const box of this.boxes) {
      box.respawnTimer = 0;
      box.group.visible = true;
      box.pool.visible = true;
    }
  }
}

// Weighted draw: leaders get defence, trailers get the rocket and turbo.
export function rollItem(position, rng = Math.random) {
  const table = position <= 2
    ? [['oil', 0.30], ['shield', 0.28], ['smoke', 0.18], ['turbo', 0.14], ['magnet', 0.06], ['rocket', 0.04]]
    : position >= 6
      ? [['turbo', 0.30], ['rocket', 0.26], ['magnet', 0.18], ['shield', 0.12], ['smoke', 0.08], ['oil', 0.06]]
      : [['turbo', 0.24], ['rocket', 0.20], ['shield', 0.18], ['magnet', 0.14], ['smoke', 0.12], ['oil', 0.12]];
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
    return this.hitOwner(kartId, x, z) >= 0;
  }

  // Owner id of the slick under (x,z), or -1 (battle balloon attribution).
  hitOwner(kartId, x, z) {
    for (const slick of this.slicks) {
      if (slick.ownerId === kartId && slick.grace > 0) continue;
      if (Math.hypot(slick.x - x, slick.z - z) < 1.7) return slick.ownerId;
    }
    return -1;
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
        onHit(target.id, rocket.ownerId);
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

// Sambal Asap clouds: a billowing red-grey chilli smoke bank dropped behind
// the user. Rivals inside it are slowed and their steering wobbles; the
// player also gets a red haze overlay from main.js while inside one.
export class SmokeClouds {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
  }

  drop(x, z, ownerId) {
    const group = new THREE.Group();
    const puffs = [];
    for (let i = 0; i < 16; i++) {
      const warm = i % 3 === 0;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.68 + (i % 4) * 0.26, 14, 10),
        new THREE.MeshStandardMaterial({
          color: warm ? 0xb2543a : 0x8a7a72, roughness: 1,
          transparent: true, opacity: 0.27,
          emissive: warm ? 0x7e2a12 : 0x2e2622, emissiveIntensity: 0.55,
          depthWrite: false,
        }));
      const ang = (i / 16) * Math.PI * 2;
      const rad = 0.6 + (i % 5) * 0.55;
      puff.position.set(Math.cos(ang) * rad, 0.75 + (i % 4) * 0.42, Math.sin(ang) * rad);
      puff.scale.y = 0.72;
      puff.renderOrder = 7;
      group.add(puff);
      puffs.push(puff);
    }
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 7.5),
      new THREE.MeshBasicMaterial({
        map: softGlowTexture(), color: 0xd8542e, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.1;
    glow.renderOrder = 3;
    group.add(glow);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.clouds.push({ group, puffs, x, z, ownerId, age: 0, grace: 1.4 });
  }

  update(dt, time) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const cloud = this.clouds[i];
      cloud.age += dt;
      if (cloud.grace > 0) cloud.grace -= dt;
      const fade = cloud.age > 6.5 ? Math.max(0, 1 - (cloud.age - 6.5) / 1.5) : 1;
      cloud.group.scale.setScalar(1 + Math.min(0.35, cloud.age * 0.07));
      cloud.puffs.forEach((puff, j) => {
        puff.position.y += Math.sin(time * 2.1 + j * 1.3) * dt * 0.35;
        puff.material.opacity = 0.27 * fade;
        puff.rotation.y += dt * (0.4 + (j % 3) * 0.2);
      });
      if (cloud.age > 8) {
        this.scene.remove(cloud.group);
        this.clouds.splice(i, 1);
      }
    }
  }

  // Owner id of a cloud covering (x,z), or -1. The dropper is safe in grace.
  coveringOwner(kartId, x, z) {
    for (const cloud of this.clouds) {
      if (cloud.ownerId === kartId && cloud.grace > 0) continue;
      if (cloud.ownerId === kartId) continue;
      if (Math.hypot(cloud.x - x, cloud.z - z) < 3.6) return cloud.ownerId;
    }
    return -1;
  }

  clear() {
    for (const cloud of this.clouds) this.scene.remove(cloud.group);
    this.clouds = [];
  }
}

// A woven ketupat diamond that orbits the kart while Ketupat Magnet is
// active, with a soft green pull-ring on the asphalt.
export function buildKetupatMagnet() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42),
    new THREE.MeshStandardMaterial({
      color: 0x5d9a3a, roughness: 0.55,
      emissive: 0x2e6b1e, emissiveIntensity: 0.85, flatShading: true,
    }));
  body.scale.set(1, 1.25, 1);
  group.add(body);
  const weave = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.44)),
    new THREE.LineBasicMaterial({ color: 0xd8e8a8 }));
  weave.scale.copy(body.scale);
  group.add(weave);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 1.78, 40),
    new THREE.MeshBasicMaterial({
      color: 0x9ad86a, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.55;
  ring.renderOrder = 4;
  group.add(ring);
  group.visible = false;
  return group;
}
