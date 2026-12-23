// main.js — PASAR MALAM GP race director: 8 karts (you + 7 AI), 3 laps,
// 4 items, 1 shortcut. Owns input, arcade kart physics, drift boost, lap /
// checkpoint / wrong-way logic, positions, cameras, menu -> countdown ->
// race -> results flow, and the deterministic ?scene= poses used for the
// entry screenshots (rendered by this same game code, never pasted images).

import * as THREE from 'three';
import { createPasarMalamTrack, nearestSampleIndex, samplePose } from './track.js';
import { RACER_DEFS, buildKart } from './karts.js';
import { ItemBoxes, OilSlicks, PetasanRockets, rollItem, ITEM_LABELS } from './items.js';
import { RaceHud, showMenu, showPause, showResults, formatRaceTime } from './hud.js';
import * as sfx from './audio.js';

const TOTAL_LAPS = 3;
const PLAYER_TOP_SPEED = 36;      // m/s, about 130 km/h on the HUD
const BOOST_TOP_SPEED = 47;

// ------------------------------------------------------------ renderer
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1400);
camera.position.set(-34, 14, 96);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const track = createPasarMalamTrack(scene);
const itemBoxes = new ItemBoxes(scene, track.itemBoxSpots);
const oilSlicks = new OilSlicks(scene);
const rockets = new PetasanRockets(scene);
const hud = new RaceHud(track.samples);

// ------------------------------------------------------------ karts
function makeKartState(def, id) {
  const built = buildKart(def);
  scene.add(built.group);
  return {
    id, def, name: def.name, isPlayer: id === 0,
    group: built.group, wheels: built.wheels, steering: built.steering,
    driver: built.driver, flames: built.flames, shieldMesh: built.shield,
    x: 0, z: 0, heading: 0, vx: 0, vz: 0, steerVisual: 0,
    sampleIndex: 0, totalProgress: 0, lap: 1, lapStartProgress: 0,
    checkpointsPassed: 0, respawnIndex: 0, position: id + 1,
    heldItem: null, boostTimer: 0, shieldTimer: 0, spinTimer: 0,
    drifting: false, driftCharge: 0, offroad: false,
    aiSkill: 0.86 + (id % 7) * 0.022, aiLane: (id % 3 - 1) * 3.1,
    aiUseTimer: 0, finished: false, finishTime: null,
    wrongWayTimer: 0, wrongWay: false,
  };
}
const karts = RACER_DEFS.map((def, id) => makeKartState(def, id));
const player = karts[0];

// Grid: pole position front-left, player starts last (8th) and fights up.
function gridSlot(slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -3.6 : 3.6;
  const index = track.startIndex - 16 - row * 14;
  return { index, lateral: side };
}

function placeKart(kart, x, z, heading, sampleHint) {
  kart.x = x; kart.z = z; kart.heading = heading;
  kart.vx = 0; kart.vz = 0;
  const near = nearestSampleIndex(track.samples, x, z, sampleHint ?? kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.group.position.set(x, 0, z);
  kart.group.rotation.set(0, heading, 0);
}

function resetRace() {
  oilSlicks.clear();
  rockets.clear();
  itemBoxes.reset();
  // AI take slots 0..6 in shuffled-but-fixed order; player is slot 7.
  const slotOrder = [7, 3, 1, 5, 0, 6, 2, 4];
  karts.forEach((kart, i) => {
    const slot = gridSlot(slotOrder[i]);
    const pose = samplePose(track.samples, slot.index, slot.lateral);
    placeKart(kart, pose.x, pose.z, pose.heading, slot.index);
    kart.sampleIndex = ((slot.index % track.sampleCount) + track.sampleCount) % track.sampleCount;
    kart.totalProgress = slot.index;
    kart.lapStartProgress = slot.index;
    kart.lap = 1;
    kart.checkpointsPassed = 0;
    kart.respawnIndex = kart.sampleIndex;
    kart.heldItem = null;
    kart.boostTimer = 0; kart.shieldTimer = 0; kart.spinTimer = 0;
    kart.drifting = false; kart.driftCharge = 0;
    kart.finished = false; kart.finishTime = null;
    kart.wrongWay = false; kart.wrongWayTimer = 0;
    kart.shieldMesh.visible = false;
    kart.flames.forEach((f) => { f.visible = false; });
  });
  race.raceTime = 0;
  race.lapStartTime = 0;
  race.bestLap = null;
  race.lastLapTime = null;
  updatePositions();
}

// ------------------------------------------------------------ race state
const race = {
  phase: 'menu', // menu | countdown | racing | paused | finished | scene
  countdown: 0,
  countdownShown: 4,
  raceTime: 0,
  lapStartTime: 0,
  bestLap: null,
  lastLapTime: null,
  sceneHud: null,
  time: 0,
};

const keys = new Set();
let inputOverride = null;
window.addEventListener('keydown', (event) => {
  const code = event.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
  if (event.repeat) return;
  keys.add(code);
  sfx.initAudioOnFirstGesture();
  if (code === 'Enter') {
    if (race.phase === 'menu' || race.phase === 'finished') startCountdown();
  }
  if (code === 'KeyP') togglePause();
  if (code === 'KeyM') {
    const muted = sfx.toggleMute();
    hud.showToast(muted ? 'SUARA MATI (M)' : 'SUARA NYALA (M)', 1.4);
  }
  if (code === 'KeyR' && race.phase === 'racing') respawnKart(player, true);
  if (code === 'Space' && race.phase === 'racing') useHeldItem(player);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
document.getElementById('menu-start').addEventListener('click', () => {
  sfx.initAudioOnFirstGesture();
  startCountdown();
});
document.getElementById('results-restart').addEventListener('click', () => {
  sfx.initAudioOnFirstGesture();
  startCountdown();
});

function readInput() {
  if (inputOverride) return inputOverride;
  return {
    gas: keys.has('KeyW') || keys.has('ArrowUp'),
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function startCountdown() {
  resetRace();
  race.phase = 'countdown';
  race.countdown = 3.4;
  race.countdownShown = 4;
  race.sceneHud = null;
  showMenu(false);
  showResults(false);
  showPause(false);
  hud.show();
  hud.setCenterText('SIAP…');
}

function togglePause() {
  if (race.phase === 'racing') {
    race.phase = 'paused';
    showPause(true);
  } else if (race.phase === 'paused') {
    race.phase = 'racing';
    showPause(false);
  }
}

function respawnKart(kart, announce = false) {
  const pose = samplePose(track.samples, kart.respawnIndex, 0);
  placeKart(kart, pose.x, pose.z, pose.heading, kart.respawnIndex);
  kart.spinTimer = 0;
  kart.boostTimer = 0;
  if (announce) hud.showToast('RESPAWN KE CHECKPOINT', 1.6);
}

// ------------------------------------------------------------ items in play
function spinKartOut(kart, cause) {
  if (kart.shieldTimer > 0) {
    if (kart.isPlayer) hud.showToast('☂ SHIELD MENAHAN SERANGAN!', 1.8);
    return false;
  }
  if (kart.spinTimer > 0) return false;
  kart.spinTimer = 1.7;
  kart.vx *= 0.22;
  kart.vz *= 0.22;
  kart.boostTimer = 0;
  if (kart.isPlayer) {
    hud.showToast(cause === 'oil' ? '🛢 KENA MINYAK — BERPUTAR!' : '🧨 KENA PETASAN — BERPUTAR!', 2.0);
    sfx.playSpinHit();
  }
  return true;
}

function useHeldItem(kart) {
  const item = kart.heldItem;
  if (!item || kart.spinTimer > 0) return false;
  kart.heldItem = null;
  const fx = Math.sin(kart.heading), fz = Math.cos(kart.heading);
  if (item === 'turbo') {
    kart.boostTimer = Math.max(kart.boostTimer, 2.4);
    if (kart.isPlayer) { hud.showToast('🌶 CABAI TURBO!', 1.6); sfx.playTurboBoost(); }
  } else if (item === 'shield') {
    kart.shieldTimer = 8;
    if (kart.isPlayer) { hud.showToast('☂ PAYUNG SHIELD AKTIF!', 1.8); sfx.playShieldUp(); }
  } else if (item === 'oil') {
    oilSlicks.drop(kart.x - fx * 3.2, kart.z - fz * 3.2, kart.id);
    if (kart.isPlayer) { hud.showToast('🛢 MINYAK DITUMPAHKAN!', 1.6); sfx.playOilDrop(); }
  } else if (item === 'rocket') {
    rockets.launch(kart.x + fx * 2.6, kart.z + fz * 2.6, kart.heading, kart.id);
    if (kart.isPlayer) { hud.showToast('🧨 PETASAN ROKET MELUNCUR!', 1.6); sfx.playRocketLaunch(); }
  }
  return true;
}

function giveItem(kart, item) {
  kart.heldItem = item;
  if (kart.isPlayer) {
    hud.showToast(`${item === 'turbo' ? '🌶' : item === 'shield' ? '☂' : item === 'oil' ? '🛢' : '🧨'} ${ITEM_LABELS[item]} — SPACE!`, 2.0);
    sfx.playItemPickup();
  } else {
    kart.aiUseTimer = 1.2 + Math.random() * 3.2;
  }
}

// ------------------------------------------------------------ progress & laps
function updateKartProgress(kart, dt) {
  const near = nearestSampleIndex(track.samples, kart.x, kart.z, kart.sampleIndex);
  const n = track.sampleCount;
  let delta = near.index - kart.sampleIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  delta = Math.max(-42, Math.min(42, delta));
  kart.totalProgress += delta;
  kart.sampleIndex = near.index;
  kart.trackDist = near.dist;

  // Checkpoints: eight sectors; passing one arms respawn + lap validation.
  const sector = Math.floor(near.index / (n / 8));
  if (sector !== kart.lastSector) {
    if (kart.lastSector !== undefined) {
      const expected = (kart.lastSector + 1) % 8;
      if (sector === expected) {
        kart.checkpointsPassed++;
        kart.respawnIndex = near.index;
      }
    }
    kart.lastSector = sector;
  }

  // Lap completion: progress since lap start covers (almost) the full loop.
  if (!kart.finished && kart.totalProgress - kart.lapStartProgress >= n - 24) {
    kart.lapStartProgress += n;
    kart.lap++;
    kart.checkpointsPassed = 0;
    if (kart.isPlayer) {
      const lapTime = race.raceTime - race.lapStartTime;
      race.lastLapTime = lapTime;
      if (race.bestLap == null || lapTime < race.bestLap) race.bestLap = lapTime;
      race.lapStartTime = race.raceTime;
      if (kart.lap === TOTAL_LAPS) {
        hud.showToast('🏁 LAP TERAKHIR!', 2.4);
        sfx.playLapChime();
      } else if (kart.lap <= TOTAL_LAPS) {
        hud.showToast(`LAP ${kart.lap}/${TOTAL_LAPS} — ${formatRaceTime(lapTime)}`, 2.4);
        sfx.playLapChime();
      }
    }
    if (kart.lap > TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = race.raceTime;
      if (kart.isPlayer) finishRace();
    }
  }

  // Wrong way: moving against the centreline tangent at speed.
  const s = track.samples[near.index];
  const speed = Math.hypot(kart.vx, kart.vz);
  const along = speed > 0.1 ? (kart.vx * s.tx + kart.vz * s.tz) / speed : 0;
  if (kart.isPlayer && race.phase === 'racing') {
    if (along < -0.35 && speed > 6) kart.wrongWayTimer += dt;
    else kart.wrongWayTimer = Math.max(0, kart.wrongWayTimer - dt * 2);
    kart.wrongWay = kart.wrongWayTimer > 0.7;
  }
}

function updatePositions() {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  return sorted;
}

function finishRace() {
  race.phase = 'finished';
  const sorted = updatePositions();
  const rows = sorted.map((kart) => ({
    name: `${kart.position}. ${kart.name}`,
    me: kart.isPlayer,
    detail: kart.finished
      ? formatRaceTime(kart.finishTime)
      : `masih LAP ${Math.min(kart.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`,
  }));
  const title = player.position === 1 ? '🏆 JUARA PASAR MALAM!' : `FINISH — POSISI ${player.position}/8`;
  showResults(true, title, rows, race.bestLap);
  hud.setCenterText('');
  sfx.playFinishFanfare();
}

// ------------------------------------------------------------ physics
function stepPlayerKart(kart, input, dt) {
  const fx = Math.sin(kart.heading), fz = Math.cos(kart.heading);
  const forwardSpeed = kart.vx * fx + kart.vz * fz;
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  kart.steerVisual += (steer - kart.steerVisual) * Math.min(1, dt * 10);

  const wantDrift = input.drift && steer !== 0 && forwardSpeed > 15 && kart.spinTimer <= 0;
  if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftCharge = 0; }
  if (kart.drifting) {
    if (wantDrift) kart.driftCharge += dt;
    else {
      kart.drifting = false;
      if (kart.driftCharge > 0.65) {
        kart.boostTimer = Math.max(kart.boostTimer, Math.min(1.9, 0.7 + kart.driftCharge * 0.55));
        hud.showToast('🔥 DRIFT BOOST!', 1.4);
        sfx.playTurboBoost();
      }
      kart.driftCharge = 0;
    }
  }

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.heading += dt * 8.5 * Math.max(0.25, kart.spinTimer / 1.7);
  } else {
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 13) *
      (1 - Math.min(0.42, Math.abs(forwardSpeed) / 130));
    const steerRate = 1.72 * (kart.drifting ? 1.5 : 1);
    kart.heading += steer * steerRate * speedFactor * dt * (forwardSpeed < -0.5 ? -1 : 1);
  }

  const nfx = Math.sin(kart.heading), nfz = Math.cos(kart.heading);
  const boosting = kart.boostTimer > 0;
  if (kart.boostTimer > 0) kart.boostTimer -= dt;
  if (kart.shieldTimer > 0) kart.shieldTimer -= dt;

  // Offroad: beyond the curbs and outside the shortcut corridor.
  const inShortcut = track.distToShortcut(kart.x, kart.z) < track.shortcut.width / 2 + 1.1;
  kart.offroad = (kart.trackDist ?? 0) > track.trackWidth / 2 + 1.6 && !inShortcut;

  let maxSpeed = boosting ? BOOST_TOP_SPEED : PLAYER_TOP_SPEED;
  if (kart.offroad && !boosting) maxSpeed = 17;
  if (input.gas && kart.spinTimer <= 0) {
    const accel = boosting ? 34 : 25;
    kart.vx += nfx * accel * dt;
    kart.vz += nfz * accel * dt;
  }
  if (input.brake && kart.spinTimer <= 0) {
    if (forwardSpeed > 1) {
      kart.vx -= nfx * 34 * dt;
      kart.vz -= nfz * 34 * dt;
    } else {
      kart.vx -= nfx * 13 * dt;
      kart.vz -= nfz * 13 * dt;
    }
  }
  // Split velocity: lateral grip kills sideways slide (less while drifting).
  const fSpeed = kart.vx * nfx + kart.vz * nfz;
  let latX = kart.vx - nfx * fSpeed;
  let latZ = kart.vz - nfz * fSpeed;
  const grip = kart.drifting ? 1.7 : 8.5;
  const latKeep = Math.exp(-grip * dt);
  latX *= latKeep; latZ *= latKeep;
  let newForward = fSpeed;
  const drag = kart.offroad ? 0.55 : 0.16;
  newForward *= Math.exp(-drag * dt);
  if (newForward > maxSpeed) newForward += (maxSpeed - newForward) * Math.min(1, dt * 2.2);
  if (newForward < -11) newForward = -11;
  kart.vx = nfx * newForward + latX;
  kart.vz = nfz * newForward + latZ;
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;
}

function stepAiKart(kart, dt) {
  if (kart.boostTimer > 0) kart.boostTimer -= dt;
  if (kart.shieldTimer > 0) kart.shieldTimer -= dt;
  const speed = Math.hypot(kart.vx, kart.vz);
  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.heading += dt * 8.5 * Math.max(0.25, kart.spinTimer / 1.7);
    kart.vx *= Math.exp(-1.6 * dt);
    kart.vz *= Math.exp(-1.6 * dt);
    kart.x += kart.vx * dt;
    kart.z += kart.vz * dt;
    return;
  }
  // Racing line: aim at a point ahead, lane wandering gently per driver.
  const lookahead = Math.floor(16 + speed * 0.85);
  const lane = kart.aiLane + Math.sin(race.time * 0.35 + kart.id * 1.7) * 1.5;
  const target = samplePose(track.samples, kart.sampleIndex + lookahead, lane);
  const want = Math.atan2(target.x - kart.x, target.z - kart.z);
  let diff = want - kart.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  kart.steerVisual += (Math.max(-1, Math.min(1, diff * 2)) - kart.steerVisual) * Math.min(1, dt * 8);
  kart.heading += Math.max(-1.55 * dt, Math.min(1.55 * dt, diff * 2.6 * dt * 2.2));

  // Corner speed from tangent change ahead; mild rubber-banding to the player.
  const here = track.samples[kart.sampleIndex];
  const ahead = track.samples[(kart.sampleIndex + 46) % track.sampleCount];
  const bend = Math.abs(here.tx * ahead.tz - here.tz * ahead.tx);
  let targetSpeed = PLAYER_TOP_SPEED * kart.aiSkill * (1 - Math.min(0.52, bend * 0.85));
  const gap = player.totalProgress - kart.totalProgress;
  targetSpeed *= 1 + Math.max(-0.05, Math.min(0.09, gap / 2600));
  if (kart.boostTimer > 0) targetSpeed = BOOST_TOP_SPEED * 0.96;
  if (kart.finished) targetSpeed = Math.min(targetSpeed, 20);

  const fx = Math.sin(kart.heading), fz = Math.cos(kart.heading);
  const fSpeed = kart.vx * fx + kart.vz * fz;
  const accel = fSpeed < targetSpeed ? 21 : -26;
  kart.vx += fx * accel * dt;
  kart.vz += fz * accel * dt;
  // Lateral grip toward heading.
  const nf = kart.vx * fx + kart.vz * fz;
  const latKeep = Math.exp(-7 * dt);
  kart.vx = fx * nf + (kart.vx - fx * nf) * latKeep;
  kart.vz = fz * nf + (kart.vz - fz * nf) * latKeep;
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;

  // AI item use.
  if (kart.heldItem) {
    kart.aiUseTimer -= dt;
    if (kart.aiUseTimer <= 0) useHeldItem(kart);
  }
}

function resolveCollisions() {
  // Static colliders (stalls, crates, poles, gantry, ferris).
  for (const kart of karts) {
    for (const c of track.colliders) {
      const dx = kart.x - c.x, dz = kart.z - c.z;
      const d2 = dx * dx + dz * dz;
      const min = c.r + 1.05;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        kart.x = c.x + (dx / d) * min;
        kart.z = c.z + (dz / d) * min;
        const push = (kart.vx * dx + kart.vz * dz) / d;
        if (push < 0) {
          kart.vx -= (dx / d) * push * 1.25;
          kart.vz -= (dz / d) * push * 1.25;
          kart.vx *= 0.72; kart.vz *= 0.72;
        }
      }
    }
  }
  // Kart vs kart: soft bodywork shove.
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 4.4 && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const overlap = (2.1 - d) / 2;
        const ux = dx / d, uz = dz / d;
        a.x -= ux * overlap; a.z -= uz * overlap;
        b.x += ux * overlap; b.z += uz * overlap;
        const rel = (b.vx - a.vx) * ux + (b.vz - a.vz) * uz;
        if (rel < 0) {
          a.vx += ux * rel * 0.30; a.vz += uz * rel * 0.30;
          b.vx -= ux * rel * 0.30; b.vz -= uz * rel * 0.30;
        }
        // (Positional separation above already unglues a rear-end.)
      }
    }
  }
}

// ------------------------------------------------------------ simulation step
function stepSimulation(dt) {
  race.time += dt;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.4);
    if (shown !== race.countdownShown && shown >= 0) {
      race.countdownShown = shown;
      hud.setCenterText(shown > 0 ? String(shown) : 'GO!');
      sfx.playCountdownBeep(shown === 0);
      if (shown === 0) {
        race.phase = 'racing';
        race.raceTime = 0;
        race.lapStartTime = 0;
        setTimeout(() => { if (race.phase === 'racing') hud.setCenterText(''); }, 750);
      }
    }
    // Revving on the grid: wheels still, drivers leaning.
    syncKartMeshes(dt);
    itemBoxes.update(race.time, dt);
    track.updateTrackAnimation(race.time, dt);
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') {
    itemBoxes.update(race.time, dt);
    track.updateTrackAnimation(race.time, dt);
    syncKartMeshes(dt);
    return;
  }

  if (race.phase === 'racing') race.raceTime += dt;
  const input = readInput();
  if (race.phase === 'racing') stepPlayerKart(player, input, dt);
  else stepAiKart(player, dt); // victory cruise after finishing
  for (const kart of karts) if (!kart.isPlayer) stepAiKart(kart, dt);
  resolveCollisions();

  for (const kart of karts) {
    updateKartProgress(kart, dt);
    if (!kart.heldItem && itemBoxes.tryPickup(kart.x, kart.z)) {
      giveItem(kart, rollItem(kart.position));
    }
    if (oilSlicks.hitTest(kart.id, kart.x, kart.z)) spinKartOut(kart, 'oil');
  }
  oilSlicks.update(dt);
  rockets.update(dt, karts.map((k) => ({ id: k.id, x: k.x, z: k.z })), (victimId) => {
    spinKartOut(karts[victimId], 'rocket');
    if (victimId !== 0) hud.showToast(`🧨 ${karts[victimId].name} KENA PETASAN!`, 1.8);
  });
  itemBoxes.update(race.time, dt);
  track.updateTrackAnimation(race.time, dt);
  updatePositions();
  syncKartMeshes(dt);
}

function syncKartMeshes(dt) {
  for (const kart of karts) {
    const speed = Math.hypot(kart.vx, kart.vz);
    const fx = Math.sin(kart.heading), fz = Math.cos(kart.heading);
    const fSpeed = kart.vx * fx + kart.vz * fz;
    kart.group.position.set(kart.x, kart.offroad && speed > 8 ? Math.abs(Math.sin(race.time * 26)) * 0.05 : 0, kart.z);
    kart.group.rotation.y = kart.heading;
    kart.group.rotation.z = -kart.steerVisual * Math.min(0.09, speed * 0.0035) +
      (kart.drifting ? -kart.steerVisual * 0.06 : 0);
    kart.group.rotation.x = kart.boostTimer > 0 ? -0.035 : 0;
    for (const wheel of kart.wheels) {
      wheel.wheel.rotation.x += (fSpeed / wheel.radius) * dt;
      if (wheel.steer) wheel.pivot.rotation.y = kart.steerVisual * 0.42;
    }
    kart.steering.rotation.z = -kart.steerVisual * 0.85;
    kart.driver.rotation.z = -kart.steerVisual * 0.10;
    kart.driver.position.y = Math.sin(race.time * 9 + kart.id * 2.1) * 0.012;
    const boosting = kart.boostTimer > 0;
    kart.flames.forEach((flame, i) => {
      flame.visible = boosting;
      if (boosting) {
        const flicker = 0.85 + Math.sin(race.time * 41 + i * 2.4) * 0.28;
        flame.scale.set(flicker, flicker * (0.9 + Math.random() * 0.35), flicker);
      }
    });
    kart.shieldMesh.visible = kart.shieldTimer > 0;
    if (kart.shieldTimer > 0) {
      const pulse = 1 + Math.sin(race.time * 5.2) * 0.035;
      kart.shieldMesh.scale.set(pulse, pulse, pulse);
      kart.shieldMesh.rotation.y = race.time * 0.7;
    }
  }
}

// ------------------------------------------------------------ cameras
const camPos = new THREE.Vector3(-34, 14, 96);
const camLook = new THREE.Vector3(0, 2, 66);
let sceneCamera = null; // {pos, look} fixed pose for ?scene= screenshots

function updateCamera(dt) {
  let wantPos, wantLook, wantFov = 62;
  if (sceneCamera) {
    wantPos = sceneCamera.pos;
    wantLook = sceneCamera.look;
    wantFov = sceneCamera.fov ?? 58;
    camera.position.copy(wantPos);
    camera.lookAt(wantLook);
  } else if (race.phase === 'menu') {
    const t = race.time * 0.07;
    wantPos = new THREE.Vector3(Math.sin(t) * 40 - 4, 13 + Math.sin(race.time * 0.16) * 2.5, 66 + Math.cos(t) * 34);
    wantLook = new THREE.Vector3(6, 2.5, 62);
    camPos.lerp(wantPos, Math.min(1, dt * 1.6));
    camLook.lerp(wantLook, Math.min(1, dt * 2.2));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  } else {
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    const back = race.phase === 'countdown' ? 11.8 : 9.6;
    const side = race.phase === 'countdown' ? 5.2 : 0;
    wantPos = new THREE.Vector3(
      player.x - fx * back - fz * side,
      4.15,
      player.z - fz * back + fx * side);
    wantLook = new THREE.Vector3(player.x + fx * 10, 1.5, player.z + fz * 10);
    const posLerp = race.phase === 'countdown' ? dt * 1.8 : dt * 4.6;
    camPos.lerp(wantPos, Math.min(1, posLerp));
    camLook.lerp(wantLook, Math.min(1, dt * 6));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    if (player.boostTimer > 0) wantFov = 70;
  }
  if (Math.abs(camera.fov - wantFov) > 0.05) {
    camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }
  track.followSunShadow(player.x, player.z);
}

// ------------------------------------------------------------ HUD refresh
function refreshHud(dt) {
  const speedKmh = Math.hypot(player.vx, player.vz) * 3.6;
  const dots = karts.map((kart) => ({
    x: kart.x, z: kart.z, me: kart.isPlayer,
    color: `#${kart.def.body.toString(16).padStart(6, '0')}`,
  }));
  if (race.sceneHud) {
    hud.update({ ...race.sceneHud, kartDots: dots }, dt);
    return;
  }
  hud.update({
    lap: Math.min(player.lap, TOTAL_LAPS),
    position: player.position,
    raceTime: race.raceTime,
    bestLap: race.bestLap,
    heldItem: player.heldItem,
    speedKmh,
    wrongWay: player.wrongWay,
    kartDots: dots,
  }, dt);
  sfx.updateEngineSound(Math.min(1, speedKmh / 150), race.phase === 'racing');
}

// ------------------------------------------------------------ screenshot scenes
// Deterministic poses rendered by the real game: ?scene=cover|shortcut|items|finish
function setupScene(name) {
  resetRace();
  race.phase = 'scene';
  showMenu(false);
  showResults(false);
  hud.show();
  hud.setCenterText('');
  const sc = track.shortcut;

  if (name === 'cover') {
    // Player red kart biggest in the foreground, full 8-kart grid, FINISH
    // gantry ahead, warung + string lights both sides, ferris wheel left.
    race.sceneHud = {
      lap: 1, position: 8, raceTime: 0, bestLap: null,
      heldItem: null, speedKmh: 0, wrongWay: false,
    };
    const px = player.x, pz = player.z;
    sceneCamera = {
      pos: new THREE.Vector3(px - 7.7, 3.35, pz + 4.3),
      look: new THREE.Vector3(px + 25, 2.5, pz - 5.2),
      fov: 58,
    };
  } else if (name === 'shortcut') {
    const t = 0.215;
    const px = sc.ax + sc.dx * t - sc.nx * 1.3, pz = sc.az + sc.dz * t - sc.nz * 1.3;
    const heading = Math.atan2(sc.ux, sc.uz);
    placeKart(player, px, pz, heading, 560);
    player.boostTimer = 2.4;
    player.heldItem = 'turbo';
    player.vx = sc.ux * 30; player.vz = sc.uz * 30;
    // Rival ahead in the alley, others spread on the circuit.
    const rival = karts[1];
    placeKart(rival, sc.ax + sc.dx * 0.56 - sc.nx * 1.2, sc.az + sc.dz * 0.56 - sc.nz * 1.2, heading, 600);
    const poses = [[300, -3], [380, 3], [150, 2], [470, -2], [80, -3], [640, 2]];
    karts.slice(2).forEach((kart, i) => {
      const pose = samplePose(track.samples, poses[i][0], poses[i][1]);
      placeKart(kart, pose.x, pose.z, pose.heading, poses[i][0]);
    });
    race.sceneHud = {
      lap: 2, position: 5, raceTime: 41.2, bestLap: 24.86,
      heldItem: 'turbo', speedKmh: 118, wrongWay: false,
    };
    sceneCamera = {
      pos: new THREE.Vector3(px - sc.ux * 7.7 + sc.nx * 2.3, 3.0, pz - sc.uz * 7.7 + sc.nz * 2.3),
      look: new THREE.Vector3(px + sc.ux * 24, 2.6, pz + sc.uz * 24),
      fov: 58,
    };
  } else if (name === 'items') {
    // Start straight heading east: FINISH gantry + ferris wheel ahead,
    // item-box row in front, oil slick behind, rocket chasing the leader.
    const pose = samplePose(track.samples, 654, -0.8);
    placeKart(player, pose.x, pose.z, pose.heading, 654);
    player.shieldTimer = 8;
    player.heldItem = 'shield';
    player.vx = pose.tx * 24; player.vz = pose.tz * 24;
    const ahead = samplePose(track.samples, 679, 2.2);
    placeKart(karts[1], ahead.x, ahead.z, ahead.heading, 679);
    const beside = samplePose(track.samples, 674, -4.4);
    placeKart(karts[2], beside.x, beside.z, beside.heading, 674);
    const behind = samplePose(track.samples, 632, 3.4);
    placeKart(karts[3], behind.x, behind.z, behind.heading, 626);
    const rest = [[150, 2], [210, -3], [60, 3], [420, -2]];
    karts.slice(4).forEach((kart, i) => {
      const p = samplePose(track.samples, rest[i][0], rest[i][1]);
      placeKart(kart, p.x, p.z, p.heading, rest[i][0]);
    });
    // Oil slick behind-left of the player, petasan rocket mid-flight.
    const oilPose = samplePose(track.samples, 661, -1.7);
    oilSlicks.drop(oilPose.x, oilPose.z, 3);
    const rocketPose = samplePose(track.samples, 671, 1.1);
    rockets.launch(rocketPose.x, rocketPose.z, rocketPose.heading, 0);
    race.sceneHud = {
      lap: 2, position: 3, raceTime: 44.7, bestLap: 23.86,
      heldItem: 'shield', speedKmh: 96, wrongWay: false,
    };
    sceneCamera = {
      pos: new THREE.Vector3(pose.x - pose.tx * 7.6 + pose.nx * 3.9, 3.1, pose.z - pose.tz * 7.6 + pose.nz * 3.9),
      look: new THREE.Vector3(pose.x + pose.tx * 25, 2.3, pose.z + pose.tz * 25),
      fov: 58,
    };
  } else if (name === 'finish') {
    const pose = samplePose(track.samples, 3, -1.2);
    placeKart(player, pose.x, pose.z, pose.heading, 3);
    player.vx = pose.tx * 33; player.vz = pose.tz * 33;
    const rivals = [[-20, 2.8], [-34, -3.2], [-48, 1.4], [-64, -1.8], [120, 2], [240, -2], [420, 3]];
    karts.slice(1).forEach((kart, i) => {
      const p = samplePose(track.samples, rivals[i][0], rivals[i][1]);
      placeKart(kart, p.x, p.z, p.heading, rivals[i][0]);
    });
    race.sceneHud = {
      lap: 3, position: 1, raceTime: 74.1, bestLap: 23.42,
      heldItem: null, speedKmh: 121, wrongWay: false,
    };
    sceneCamera = {
      pos: new THREE.Vector3(pose.x + pose.tx * 13.8 + pose.nx * 8.1, 4.15, pose.z + pose.tz * 13.8 + pose.nz * 8.1),
      look: new THREE.Vector3(pose.x - pose.tx * 7.5, 2.0, pose.z - pose.tz * 7.5),
      fov: 56,
    };
  }
  syncKartMeshes(0);
  updateCamera(1);
  refreshHud(0);
}

// ------------------------------------------------------------ boot + loop
const sceneParam = new URLSearchParams(window.location.search).get('scene');
resetRace();
if (sceneParam && ['cover', 'shortcut', 'items', 'finish'].includes(sceneParam)) {
  setupScene(sceneParam);
} else {
  race.phase = 'menu';
  showMenu(true);
  hud.hide();
}

let lastNow = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (race.phase === 'paused') {
    renderer.render(scene, camera);
    return;
  }
  if (race.phase === 'scene') {
    race.time += dt;
    itemBoxes.update(race.time, dt);
    track.updateTrackAnimation(race.time, dt);
    syncKartMeshes(dt);
    updateCamera(dt);
    refreshHud(dt);
    renderer.render(scene, camera);
    return;
  }
  // Fixed-ish substeps keep physics stable at any refresh rate.
  const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
  const sub = dt / steps;
  for (let i = 0; i < steps; i++) stepSimulation(sub);
  updateCamera(dt);
  if (race.phase !== 'menu') refreshHud(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------ playtest hook
// Used by headless verification: drive the real simulation synchronously.
window.__pasarMalam = {
  get state() {
    return {
      phase: race.phase,
      raceTime: race.raceTime,
      bestLap: race.bestLap,
      player: {
        x: player.x, z: player.z, heading: player.heading,
        speed: Math.hypot(player.vx, player.vz),
        lap: player.lap, position: player.position,
        sampleIndex: player.sampleIndex, totalProgress: player.totalProgress,
        heldItem: player.heldItem, boostTimer: player.boostTimer,
        shieldTimer: player.shieldTimer, spinTimer: player.spinTimer,
        wrongWay: player.wrongWay, offroad: player.offroad,
        finished: player.finished,
      },
      karts: karts.map((k) => ({
        name: k.name, lap: k.lap, position: k.position,
        sampleIndex: k.sampleIndex, totalProgress: k.totalProgress,
        spinTimer: k.spinTimer, shieldTimer: k.shieldTimer,
        heldItem: k.heldItem, finished: k.finished,
      })),
      oilSlicks: oilSlicks.slicks.length,
      rockets: rockets.rockets.length,
      resultsVisible: !document.getElementById('results').classList.contains('hidden'),
    };
  },
  startRace() { startCountdown(); },
  // Advance the simulation with a held input, e.g. {gas:true,left:true}.
  fastForward(seconds, input = {}) {
    inputOverride = { gas: false, brake: false, left: false, right: false, drift: false, ...input };
    const step = 1 / 60;
    for (let t = 0; t < seconds; t += step) stepSimulation(step);
    inputOverride = null;
    syncKartMeshes(0);
    refreshHud(0);
    return this.state;
  },
  // Drive the player kart with a simple racing-line autopilot through the
  // real physics (used to verify a full lap / full race headlessly).
  autoDrive(seconds) {
    const step = 1 / 60;
    for (let t = 0; t < seconds; t += step) {
      const target = samplePose(track.samples, player.sampleIndex + 20, 0);
      const want = Math.atan2(target.x - player.x, target.z - player.z);
      let diff = want - player.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const speed = Math.hypot(player.vx, player.vz);
      inputOverride = {
        gas: true,
        brake: Math.abs(diff) > 0.55 && speed > 23,
        left: diff > 0.05,
        right: diff < -0.05,
        drift: Math.abs(diff) > 0.42 && speed > 20,
      };
      stepSimulation(step);
      if (race.phase === 'finished') break;
    }
    inputOverride = null;
    syncKartMeshes(0);
    refreshHud(0);
    return this.state;
  },
  giveItem(item) { giveItem(player, item); },
  useItem() { return useHeldItem(player); },
  respawn() { respawnKart(player); },
  teleportToSample(index, lateral = 0, speed = 0) {
    const pose = samplePose(track.samples, index, lateral);
    player.spinTimer = 0;
    placeKart(player, pose.x, pose.z, pose.heading, index);
    player.sampleIndex = ((index % track.sampleCount) + track.sampleCount) % track.sampleCount;
    player.vx = pose.tx * speed;
    player.vz = pose.tz * speed;
    player.lastSector = Math.floor(player.sampleIndex / (track.sampleCount / 8));
  },
  teleportToShortcut(t, speed = 0) {
    const sc = track.shortcut;
    const x = sc.ax + sc.dx * t, z = sc.az + sc.dz * t;
    const heading = Math.atan2(sc.ux, sc.uz);
    placeKart(player, x, z, heading, 560);
    player.vx = sc.ux * speed;
    player.vz = sc.uz * speed;
  },
  setPlayerLap(lap) {
    player.lap = lap;
    player.lapStartProgress = player.totalProgress - (track.sampleCount - 60);
  },
  turnPlayerAround() {
    player.heading += Math.PI;
    player.vx = Math.sin(player.heading) * 18;
    player.vz = Math.cos(player.heading) * 18;
  },
  spinPlayer() { return spinKartOut(player, 'rocket'); },
};
