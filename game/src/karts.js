// karts.js — the 8 racers of PASAR MALAM GP. Every kart is built from rounded,
// glossy bodywork with a helmeted driver whose suited arms reach the steering
// wheel (joints covered by the suit, never broken-looking), spinning wheels
// with hubs, a rear spoiler, exhausts and a race number plate.

import * as THREE from 'three';

export const RACER_DEFS = [
  { name: 'KAMU',   body: 0xc1271b, suit: 0x8f1d14, helmet: 0xf5f0e6, number: 1 },
  { name: 'BIMO',   body: 0x1f6fb2, suit: 0x174a75, helmet: 0xffd23f, number: 2 },
  { name: 'SARI',   body: 0xe8a13a, suit: 0x9a6420, helmet: 0xc1271b, number: 3 },
  { name: 'DEDI',   body: 0x2e8b57, suit: 0x1d5c3a, helmet: 0xf5f0e6, number: 4 },
  { name: 'RINA',   body: 0xd6538c, suit: 0x8f3460, helmet: 0x2b2b3a, number: 5 },
  { name: 'AGUS',   body: 0x6a4fb2, suit: 0x45327a, helmet: 0xffd23f, number: 6 },
  { name: 'TITO',   body: 0x2aa8a0, suit: 0x1b6e68, helmet: 0xe8a13a, number: 7 },
  { name: 'LALA',   body: 0xf0ead8, suit: 0xb8a888, helmet: 0x1f6fb2, number: 8 },
];

function standard(color, roughness = 0.55, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function roundedBox(w, h, d, color, roughness = 0.4) {
  // A squashed, subdivided sphere reads as moulded fibreglass bodywork.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), standard(color, roughness * 0.68, 0.18));
  mesh.scale.set(w, h, d);
  mesh.castShadow = true;
  return mesh;
}

function limbBetween(from, to, radius, color) {
  // A capsule stretched shoulder->glove / hip->boot so limbs join naturally.
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, Math.max(0.01, len - radius * 1.4), 6, 12),
    standard(color, 0.75));
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function numberPlateTexture(number, bodyColor) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff7ea';
  c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
  c.lineWidth = 7;
  c.strokeStyle = `#${bodyColor.toString(16).padStart(6, '0')}`;
  c.stroke();
  c.fillStyle = '#2b1d16';
  c.font = '900 72px Arial, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(number), 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildWheel(radius, width, hubColor) {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 28),
    standard(0x1c1c20, 0.92));
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.03, 20),
    standard(hubColor, 0.35, 0.55));
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.05, radius * 0.3, radius * 0.85),
      standard(0xd8d2c4, 0.35, 0.6));
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    wheel.add(spoke);
  }
  return wheel;
}

function buildDriver(def) {
  const driver = new THREE.Group();
  const skin = 0xc98a5e;
  // Torso in the racing suit, leaning slightly into the wheel.
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.42, 8, 16), standard(def.suit, 0.8));
  torso.position.set(0, 0.78, -0.18);
  torso.rotation.x = 0.22;
  torso.castShadow = true;
  driver.add(torso);
  // Suit chest panel in body colour.
  const chest = roundedBox(0.5, 0.62, 0.24, def.body, 0.7);
  chest.position.set(0, 0.82, 0.02);
  chest.rotation.x = 0.22;
  driver.add(chest);
  // Helmet: glossy shell, dark visor, body-colour stripe, chin bar.
  const helmet = new THREE.Group();
  helmet.position.set(0, 1.32, -0.08);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.30, 28, 22),
    standard(def.helmet, 0.22, 0.15));
  shell.scale.set(0.95, 1.02, 1.05);
  shell.castShadow = true;
  helmet.add(shell);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.295, 24, 16, -0.75, 1.5, 1.05, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.12, metalness: 0.4 }));
  visor.scale.set(0.97, 1.0, 1.06);
  helmet.add(visor);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.305, 24, 16, Math.PI / 2 - 0.24, 0.48, 0, Math.PI * 0.62),
    standard(def.body, 0.3, 0.1));
  stripe.scale.set(0.96, 1.03, 1.06);
  helmet.add(stripe);
  const chin = roundedBox(0.42, 0.2, 0.3, def.helmet, 0.3);
  chin.position.set(0, -0.17, 0.16);
  helmet.add(chin);
  driver.add(helmet);
  // Arms: suited capsules shoulder -> glove on the wheel rim, elbows bent out.
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * 0.30, 1.02, -0.10);
    const elbow = new THREE.Vector3(side * 0.47, 0.78, 0.14);
    const glove = new THREE.Vector3(side * 0.24, 0.84, 0.42);
    driver.add(limbBetween(shoulder, elbow, 0.115, def.suit));
    driver.add(limbBetween(elbow, glove, 0.10, def.suit));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), standard(0x2b2b30, 0.7));
    hand.position.copy(glove);
    hand.castShadow = true;
    driver.add(hand);
    // Legs stretched forward to the pedals, boots at the nose.
    const hip = new THREE.Vector3(side * 0.17, 0.52, -0.05);
    const knee = new THREE.Vector3(side * 0.24, 0.46, 0.42);
    const boot = new THREE.Vector3(side * 0.20, 0.34, 0.78);
    driver.add(limbBetween(hip, knee, 0.14, def.suit));
    driver.add(limbBetween(knee, boot, 0.115, def.suit));
    const shoe = roundedBox(0.2, 0.14, 0.34, 0x2b2b30, 0.6);
    shoe.position.copy(boot).add(new THREE.Vector3(0, -0.02, 0.08));
    driver.add(shoe);
  }
  void skin;
  return driver;
}

// Builds one complete kart. Forward is +Z. Returns the group plus the moving
// parts main.js animates: wheels, steering wheel, driver, turbo flames, shield.
let kartGlowTexture = null;
function softGlowTexture() {
  if (kartGlowTexture) return kartGlowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  kartGlowTexture = new THREE.CanvasTexture(canvas);
  kartGlowTexture.colorSpace = THREE.SRGBColorSpace;
  return kartGlowTexture;
}

export function buildKart(def) {
  const kart = new THREE.Group();
  const bodyMat = standard(def.body, 0.2, 0.18);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(2.9, 4.3),
    new THREE.MeshBasicMaterial({
      map: softGlowTexture(), color: 0x120b06, transparent: true, opacity: 0.5,
      depthWrite: false,
    }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.08, -0.05);
  contact.renderOrder = 2;
  kart.add(contact);
  const headPool = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 7.5),
    new THREE.MeshBasicMaterial({
      map: softGlowTexture(), color: 0xffc98a, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  headPool.rotation.x = -Math.PI / 2;
  headPool.position.set(0, 0.07, 4.6);
  headPool.renderOrder = 3;
  kart.add(headPool);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6, emissive: 0xffd98a, emissiveIntensity: 3.4, roughness: 0.3,
  });
  for (const side of [-1, 1]) {
    const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), lampMat);
    headlamp.scale.set(1, 0.82, 0.55);
    headlamp.position.set(side * 0.4, 0.52, 1.48);
    kart.add(headlamp);
  }
  const tailStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.11, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0xff3b2e, emissive: 0xd81f14, emissiveIntensity: 2.8, roughness: 0.35,
    }));
  tailStrip.position.set(0, 0.72, -1.36);
  kart.add(tailStrip);
  const darkMat = standard(0x232328, 0.7, 0.2);

  // Floor pan and moulded nose.
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 2.5), darkMat);
  floor.position.y = 0.24;
  floor.castShadow = true;
  kart.add(floor);
  const nose = roundedBox(1.05, 0.5, 1.5, def.body, 0.3);
  nose.position.set(0, 0.42, 0.78);
  kart.add(nose);
  const noseStripe = roundedBox(0.34, 0.16, 1.34, 0xfff7ea, 0.35);
  noseStripe.position.set(0, 0.62, 0.8);
  kart.add(noseStripe);
  // Side pods.
  for (const side of [-1, 1]) {
    const pod = roundedBox(0.42, 0.46, 1.5, def.body, 0.34);
    pod.position.set(side * 0.62, 0.42, -0.12);
    kart.add(pod);
    const podStripe = roundedBox(0.1, 0.2, 1.2, 0xfff7ea, 0.4);
    podStripe.position.set(side * 0.82, 0.5, -0.12);
    kart.add(podStripe);
  }
  // Seat with high back and headrest behind the driver.
  const seat = roundedBox(0.86, 0.24, 0.9, 0x2b2b30, 0.8);
  seat.position.set(0, 0.42, -0.42);
  kart.add(seat);
  const seatBack = roundedBox(0.88, 1.0, 0.26, 0x2b2b30, 0.8);
  seatBack.position.set(0, 0.86, -0.78);
  seatBack.rotation.x = -0.16;
  kart.add(seatBack);
  const headrest = roundedBox(0.56, 0.34, 0.2, def.body, 0.5);
  headrest.position.set(0, 1.3, -0.86);
  headrest.rotation.x = -0.16;
  kart.add(headrest);
  // Rear engine block, exhausts and spoiler.
  const engine = roundedBox(0.92, 0.52, 0.62, 0x3a3a42, 0.5);
  engine.position.set(0, 0.55, -1.02);
  kart.add(engine);
  const exhaustTips = [];
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.42, 14),
      standard(0xb9b2a4, 0.3, 0.8));
    pipe.rotation.x = Math.PI / 2 - 0.18;
    pipe.position.set(side * 0.26, 0.52, -1.42);
    pipe.castShadow = true;
    kart.add(pipe);
    exhaustTips.push(new THREE.Vector3(side * 0.26, 0.56, -1.64));
  }
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.55, 0.16), darkMat);
    strut.position.set(side * 0.42, 0.98, -1.18);
    strut.rotation.x = 0.18;
    kart.add(strut);
  }
  const wing = roundedBox(1.5, 0.1, 0.44, def.body, 0.32);
  wing.position.set(0, 1.28, -1.26);
  wing.rotation.x = 0.22;
  kart.add(wing);
  const wingStripe = roundedBox(1.52, 0.05, 0.16, 0xfff7ea, 0.4);
  wingStripe.position.set(0, 1.33, -1.3);
  wingStripe.rotation.x = 0.22;
  kart.add(wingStripe);
  // Steering column + wheel in front of the driver.
  const column = limbBetween(new THREE.Vector3(0, 0.5, 0.62), new THREE.Vector3(0, 0.82, 0.4), 0.045, 0x3a3a42);
  kart.add(column);
  const steering = new THREE.Group();
  steering.position.set(0, 0.86, 0.38);
  steering.rotation.x = -0.5;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 12, 28), darkMat);
  rim.castShadow = true;
  steering.add(rim);
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.05), darkMat);
  steering.add(spokeH);
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16), bodyMat);
  hubCap.rotation.x = Math.PI / 2;
  steering.add(hubCap);
  kart.add(steering);
  // Number plates: nose + both side pods.
  const plateTex = numberPlateTexture(def.number, def.body);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5, transparent: true });
  const nosePlate = new THREE.Mesh(new THREE.CircleGeometry(0.27, 28), plateMat);
  nosePlate.position.set(0, 0.52, 1.52);
  nosePlate.rotation.x = -0.28;
  kart.add(nosePlate);
  for (const side of [-1, 1]) {
    const sidePlate = new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), plateMat);
    sidePlate.position.set(side * 0.845, 0.48, -0.12);
    sidePlate.rotation.y = side * Math.PI / 2;
    kart.add(sidePlate);
  }
  // Wheels: smaller front, wider rear; front pair steers.
  const wheels = [];
  const wheelDefs = [
    { x: -0.72, z: 0.92, r: 0.31, w: 0.26, steer: true },
    { x: 0.72, z: 0.92, r: 0.31, w: 0.26, steer: true },
    { x: -0.78, z: -0.92, r: 0.38, w: 0.36, steer: false },
    { x: 0.78, z: -0.92, r: 0.38, w: 0.36, steer: false },
  ];
  for (const wd of wheelDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(wd.x, wd.r, wd.z);
    const wheel = buildWheel(wd.r, wd.w, def.body);
    pivot.add(wheel);
    kart.add(pivot);
    wheels.push({ pivot, wheel, radius: wd.r, steer: wd.steer });
  }
  // Driver.
  const driver = buildDriver(def);
  kart.add(driver);
  // Turbo flames: two additive cones at the exhaust tips, scaled by boost.
  const flames = exhaustTips.map((tip) => {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 1.15, 14),
      new THREE.MeshBasicMaterial({
        color: 0xff7a26, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    flame.rotation.x = -Math.PI / 2;
    flame.position.copy(tip).add(new THREE.Vector3(0, 0.02, -0.5));
    flame.visible = false;
    kart.add(flame);
    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.8, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffd23f, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    core.rotation.x = -Math.PI / 2;
    core.position.copy(tip).add(new THREE.Vector3(0, 0.02, -0.34));
    core.visible = false;
    kart.add(core);
    return [flame, core];
  }).flat();
  // Payung shield bubble: translucent dome + umbrella ribs, hidden until used.
  const shield = new THREE.Group();
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 28, 20),
    new THREE.MeshBasicMaterial({
      color: 0x9fd8e8, transparent: true, opacity: 0.11,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  bubble.position.y = 0.85;
  bubble.scale.set(1, 0.82, 1.25);
  shield.add(bubble);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.14, 0.46, 10, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xe8a13a, roughness: 0.6, side: THREE.DoubleSide,
      transparent: true, opacity: 0.92,
    }));
  canopy.position.y = 2.58;
  canopy.castShadow = true;
  shield.add(canopy);
  const canopyTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), standard(0xc1271b, 0.4));
  canopyTip.position.y = 2.88;
  shield.add(canopyTip);
  shield.visible = false;
  kart.add(shield);

  return { group: kart, wheels, steering, driver, flames, shield };
}
