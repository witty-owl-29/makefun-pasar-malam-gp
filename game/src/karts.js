// karts.js — the 8 racers of PASAR MALAM GP. Every kart is built from rounded,
// glossy bodywork with a helmeted driver whose suited arms reach the steering
// wheel (joints covered by the suit, never broken-looking), spinning wheels
// with hubs, a rear spoiler, exhausts and a race number plate.

import * as THREE from 'three';

// The 4 garage karts the player can pick. Stats are 0..1 and really change
// the physics in main.js: speed -> top speed, accel -> launch, handling ->
// steering rate and grip. Each also has its own body colour and silhouette.
export const KART_TYPES = [
  { id: 'petir', name: 'MERAH PETIR', body: 0xe02318, suit: 0xb81f14, helmet: 0xf5f0e6,
    speed: 0.55, accel: 0.55, handling: 0.55, shape: 'balanced',
    blurb: 'Seimbang di semua tikungan' },
  { id: 'samudra', name: 'BIRU SAMUDRA', body: 0x1e88e5, suit: 0x1565c0, helmet: 0xffd23f,
    speed: 0.92, accel: 0.34, handling: 0.42, shape: 'sleek',
    blurb: 'Paling kencang di trek lurus' },
  { id: 'sate', name: 'KUNING SATE', body: 0xffa726, suit: 0xd97c06, helmet: 0xc1271b,
    speed: 0.36, accel: 0.94, handling: 0.58, shape: 'chunky',
    blurb: 'Melejit keluar tikungan' },
  { id: 'bambu', name: 'HIJAU BAMBU', body: 0x2fbf71, suit: 0x1e8a4c, helmet: 0xf5f0e6,
    speed: 0.48, accel: 0.5, handling: 0.95, shape: 'nimble',
    blurb: 'Belok paling tajam, drift enak' },
];

export const RACER_DEFS = [
  { name: 'KAMU',   body: 0xe02318, suit: 0xb81f14, helmet: 0xf5f0e6, number: 1 },
  { name: 'BIMO',   body: 0x1e88e5, suit: 0x1565c0, helmet: 0xffd23f, number: 2 },
  { name: 'SARI',   body: 0xffa726, suit: 0xd97c06, helmet: 0xc1271b, number: 3 },
  { name: 'DEDI',   body: 0x2fbf71, suit: 0x1e8a4c, helmet: 0xf5f0e6, number: 4 },
  { name: 'RINA',   body: 0xff5da2, suit: 0xd6337a, helmet: 0xffffff, number: 5 },
  { name: 'AGUS',   body: 0x7c5cff, suit: 0x5a3fd6, helmet: 0xffd23f, number: 6 },
  { name: 'TITO',   body: 0x14c8b8, suit: 0x0a8a80, helmet: 0xe8a13a, number: 7 },
  { name: 'LALA',   body: 0xffffff, suit: 0x3556c8, helmet: 0xe02318, number: 8 },
];

function standard(color, roughness = 0.55, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function roundedBox(w, h, d, color, roughness = 0.4) {
  // A squashed, subdivided sphere reads as moulded fibreglass bodywork.
  // A whisper of self-colour emissive keeps liveries readable in shade.
  const mat = standard(color, roughness * 0.68, 0.18);
  mat.emissive = new THREE.Color(color);
  mat.emissiveIntensity = 0.20;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), mat);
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
    standard(0x2e2e34, 0.92));
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.60, radius * 0.60, width + 0.03, 20),
    standard(hubColor, 0.35, 0.55));
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.05, radius * 0.3, radius * 0.85),
      standard(0xffffff, 0.3, 0.6));
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    wheel.add(spoke);
  }
  for (const face of [-1, 1]) {
    const whitewall = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.78, radius * 0.09, 8, 28),
      standard(0xfff6e2, 0.6));
    whitewall.rotation.y = Math.PI / 2;
    whitewall.position.x = face * (width / 2 + 0.012);
    wheel.add(whitewall);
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
  const shellMat = standard(def.helmet, 0.22, 0.15);
  shellMat.emissive = new THREE.Color(def.helmet);
  shellMat.emissiveIntensity = 0.28;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 22), shellMat);
  shell.scale.set(0.95, 1.02, 1.05);
  shell.castShadow = true;
  helmet.add(shell);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.295, 24, 16, -0.75, 1.5, 1.05, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.08, metalness: 0.55 }));
  visor.scale.set(0.97, 1.0, 1.06);
  helmet.add(visor);
  // A warm dusk reflection streak across the visor glass.
  const visorGlint = new THREE.Mesh(
    new THREE.SphereGeometry(0.30, 20, 12, -0.28, 0.34, 1.12, 0.34),
    new THREE.MeshBasicMaterial({
      color: 0xffc98a, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  visorGlint.scale.set(0.98, 1.0, 1.07);
  helmet.add(visorGlint);
  const visorGlint2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.30, 20, 12, 0.22, 0.16, 1.2, 0.22),
    new THREE.MeshBasicMaterial({
      color: 0xbfe0ff, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  visorGlint2.scale.set(0.98, 1.0, 1.07);
  helmet.add(visorGlint2);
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
  const shape = def.shape || 'balanced';
  // Contact-shadow AO: one soft blob under the whole kart, strongest at the
  // tyres, so the kart sits on the asphalt instead of floating over it.
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 4.5),
    new THREE.MeshBasicMaterial({
      map: softGlowTexture(), color: 0x1a0f08, transparent: true, opacity: 0.44,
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

  // Floor pan and moulded nose. Silhouette differs per garage kart type:
  // sleek = long low nose, chunky = wide tall nose + fat pods, nimble =
  // short nose + tall wing, balanced = the classic shape.
  const noseLen = shape === 'sleek' ? 1.95 : shape === 'nimble' ? 1.18 : 1.5;
  const noseWid = shape === 'chunky' ? 1.28 : shape === 'sleek' ? 0.9 : 1.05;
  const noseHgt = shape === 'chunky' ? 0.62 : shape === 'sleek' ? 0.4 : 0.5;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 2.5), darkMat);
  floor.position.y = 0.24;
  floor.castShadow = true;
  kart.add(floor);
  const nose = roundedBox(noseWid, noseHgt, noseLen, def.body, 0.3);
  nose.position.set(0, 0.42, 0.78);
  kart.add(nose);
  const noseStripe = roundedBox(0.34, 0.16, noseLen * 0.9, 0xfff7ea, 0.35);
  noseStripe.position.set(0, 0.62, 0.8);
  kart.add(noseStripe);
  // Side pods.
  for (const side of [-1, 1]) {
    const pod = roundedBox(shape === 'chunky' ? 0.54 : 0.42, 0.46, 1.5, def.body, 0.34);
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
  const wingY = shape === 'nimble' ? 1.48 : shape === 'sleek' ? 1.14 : 1.28;
  const wingW = shape === 'chunky' ? 1.72 : shape === 'nimble' ? 1.62 : 1.5;
  const wing = roundedBox(wingW, 0.1, 0.44, def.body, 0.32);
  wing.position.set(0, wingY, -1.26);
  wing.rotation.x = 0.22;
  kart.add(wing);
  const wingStripe = roundedBox(wingW + 0.02, 0.05, 0.16, 0xfff7ea, 0.4);
  wingStripe.position.set(0, wingY + 0.05, -1.3);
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
  const rearPlate = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), plateMat);
  rearPlate.position.set(0, 1.02, -0.94);
  rearPlate.rotation.y = Math.PI;
  rearPlate.rotation.x = 0.16;
  kart.add(rearPlate);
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
    // Dark AO patch right under each tyre contact patch.
    const tyreAo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.25),
      new THREE.MeshBasicMaterial({
        map: softGlowTexture(), color: 0x090503, transparent: true, opacity: 0.66,
        depthWrite: false,
      }));
    tyreAo.rotation.x = -Math.PI / 2;
    tyreAo.position.set(wd.x, 0.085, wd.z);
    tyreAo.renderOrder = 2;
    kart.add(tyreAo);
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
    // Hot exhaust glow halo at the pipe mouth while boosting.
    const exhaustGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffa030, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    exhaustGlow.position.copy(tip).add(new THREE.Vector3(0, 0.02, -0.12));
    exhaustGlow.visible = false;
    kart.add(exhaustGlow);
    return [flame, core, exhaustGlow];
  }).flat();
  // Payung shield: a whisper-thin transparent dome with a glowing gold
  // rim at its base and a small payung canopy on top. The kart underneath
  // stays sharp and fully readable.
  const shield = new THREE.Group();
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshBasicMaterial({
      color: 0xa8dcf0, transparent: true, opacity: 0.07,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  bubble.position.y = 0.55;
  bubble.scale.set(1, 0.95, 1.22);
  bubble.renderOrder = 8;
  shield.add(bubble);
  const rimGlow = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.026, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffd98a, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  rimGlow.rotation.x = Math.PI / 2;
  rimGlow.position.y = 0.72;
  rimGlow.scale.set(1, 1.22, 1);
  shield.add(rimGlow);
  const rimGlowBlue = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.02, 8, 48),
    new THREE.MeshBasicMaterial({
      color: 0x7ec8f0, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  rimGlowBlue.rotation.x = Math.PI / 2;
  rimGlowBlue.position.y = 0.86;
  rimGlowBlue.scale.set(1, 1.22, 1);
  shield.add(rimGlowBlue);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.92, 0.38, 10, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xe8a13a, roughness: 0.6, side: THREE.DoubleSide,
      transparent: true, opacity: 0.72,
      emissive: 0x8a4a10, emissiveIntensity: 0.35,
    }));
  canopy.position.y = 2.42;
  shield.add(canopy);
  const canopyTip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), standard(0xc1271b, 0.4));
  canopyTip.position.y = 2.68;
  shield.add(canopyTip);
  shield.visible = false;
  kart.add(shield);

  kart.scale.setScalar(1.16);
  return { group: kart, wheels, steering, driver, flames, shield };
}

// Battle Balon balloons: three glossy balloons on strings above the kart.
// main.js pops them one by one when the kart is hit.
export function buildBalloons(bodyColor) {
  const group = new THREE.Group();
  const colors = [bodyColor, 0xf2c14e, 0xfff3d6];
  const balloons = [];
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    const bx = (i - 1) * 0.52;
    const by = 2.38 + (i === 1 ? 0.34 : 0);
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 20, 16),
      new THREE.MeshStandardMaterial({
        color: colors[i], roughness: 0.22, metalness: 0.05,
        emissive: colors[i], emissiveIntensity: 0.28,
      }));
    balloon.scale.set(0.92, 1.12, 0.92);
    balloon.position.set(bx, by, -0.55);
    balloon.castShadow = true;
    holder.add(balloon);
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.5 }));
    knot.rotation.x = Math.PI;
    knot.position.set(bx, by - 0.42, -0.55);
    holder.add(knot);
    const stringGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(bx, by - 0.48, -0.55),
      new THREE.Vector3(bx * 0.35, 1.25, -0.8),
    ]);
    holder.add(new THREE.Line(stringGeo,
      new THREE.LineBasicMaterial({ color: 0x3a2a1c, transparent: true, opacity: 0.85 })));
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    glint.position.set(bx - 0.13, by + 0.16, -0.55 + 0.24);
    holder.add(glint);
    group.add(holder);
    balloons.push(holder);
  }
  group.visible = false;
  return { group, balloons };
}
