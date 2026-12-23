// main.js — PASAR MALAM GP V5 race director: 2 tracks (Pasar Malam +
// Dermaga Senja), 3 modes (Grand Prix / Time Trial ghost / Battle Balon),
// 4 garage karts whose stats change the physics, 8 racers, 6 items,
// 1 shortcut. Owns input, arcade kart physics, drift boost, lap /
// checkpoint / wrong-way logic, positions, cameras, menu -> countdown ->
// race -> results flow, and the deterministic ?scene= poses used for the
// entry screenshots (rendered by this same game code, never pasted images).

import * as THREE from 'three';
import { createPasarMalamTrack, nearestSampleIndex, samplePose } from './track.js';
import { RACER_DEFS, KART_TYPES, buildKart, buildBalloons } from './karts.js';
import {
  ItemBoxes, OilSlicks, PetasanRockets, SmokeClouds, buildKetupatMagnet,
  rollItem, ITEM_LABELS,
} from './items.js';
import { RaceHud, showMenu, showPause, showResults, formatRaceTime } from './hud.js';
import * as sfx from './audio.js';

const TOTAL_LAPS = 3;
const PLAYER_TOP_SPEED = 36;      // m/s, about 130 km/h on the HUD
const BOOST_TOP_SPEED = 47;
const BATTLE_TARGET = 6;
const BATTLE_SECONDS = 150;

// ------------------------------------------------------------ selection
const params = new URLSearchParams(window.location.search);
const sceneParam = params.get('scene');
const SCENE_DEFAULTS = {
  cover: { track: 'pasar', mode: 'gp' },
  shortcut: { track: 'pasar', mode: 'gp' },
  dermaga: { track: 'dermaga', mode: 'battle' },
  finish: { track: 'pasar', mode: 'gp' },
};
const sceneDefaults = SCENE_DEFAULTS[sceneParam] || {};
const selection = {
  track: ['pasar', 'dermaga'].includes(params.get('track'))
    ? params.get('track') : (sceneDefaults.track || 'pasar'),
  mode: ['gp', 'tt', 'battle'].includes(params.get('mode'))
    ? params.get('mode') : (sceneDefaults.mode || 'gp'),
  kart: KART_TYPES.some((k) => k.id === params.get('kart'))
    ? params.get('kart') : 'petir',
};
const playerKartType = KART_TYPES.find((k) => k.id === selection.kart);
const TRACK_LABELS = { pasar: 'PASAR MALAM', dermaga: 'DERMAGA SENJA' };
const MODE_LABELS = { gp: '🏁 GRAND PRIX', tt: '👻 TIME TRIAL', battle: '🎈 BATTLE BALON' };

function navigateSelection(next) {
  const merged = { ...selection, ...next };
  const query = new URLSearchParams(merged);
  window.location.href = `${window.location.pathname}?${query.toString()}`;
}

// ------------------------------------------------------------ renderer
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// V4: brighter golden-hour grade — the dusk stays warm but the whole
// frame lifts so karts, stalls and signs read at thumbnail size.
renderer.toneMappingExposure = 1.34;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1400);
camera.position.set(-34, 14, 96);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const track = createPasarMalamTrack(scene, selection.track);
const itemBoxes = new ItemBoxes(scene, track.itemBoxSpots);
const oilSlicks = new OilSlicks(scene);
const rockets = new PetasanRockets(scene);
const smokeClouds = new SmokeClouds(scene);
const hud = new RaceHud(track.samples, track.shortcut);

// ------------------------------------------------------------ karts
function makeKartState(def, id) {
  // The player drives the garage kart they picked: its colour, silhouette
  // and stats replace the default red kart.
  const effectiveDef = id === 0
    ? { ...def, body: playerKartType.body, suit: playerKartType.suit,
        helmet: playerKartType.helmet, shape: playerKartType.shape }
    : def;
  const built = buildKart(effectiveDef);
  scene.add(built.group);
  const balloonRig = buildBalloons(effectiveDef.body);
  built.group.add(balloonRig.group);
  const magnetMesh = buildKetupatMagnet();
  magnetMesh.position.y = 1.7;
  built.group.add(magnetMesh);
  return {
    id, def: effectiveDef, name: def.name, isPlayer: id === 0,
    group: built.group, wheels: built.wheels, steering: built.steering,
    driver: built.driver, flames: built.flames, shieldMesh: built.shield,
    balloonRig, magnetMesh,
    x: 0, z: 0, heading: 0, vx: 0, vz: 0, steerVisual: 0,
    sampleIndex: 0, totalProgress: 0, lap: 1, lapStartProgress: 0,
    checkpointsPassed: 0, respawnIndex: 0, position: id + 1,
    heldItem: null, boostTimer: 0, shieldTimer: 0, spinTimer: 0,
    magnetTimer: 0, inSmoke: false, smokePopCooldown: 0, balloons: 3,
    drifting: false, driftCharge: 0, offroad: false,
    aiSkill: 0.86 + (id % 7) * 0.022, aiLane: (id % 3 - 1) * 3.1,
    aiUseTimer: 0, finished: false, finishTime: null,
    wrongWayTimer: 0, wrongWay: false,
  };
}
const karts = RACER_DEFS.map((def, id) => makeKartState(def, id));
const player = karts[0];

// Time Trial ghost: a translucent copy of the player's kart replaying the
// best recorded lap.
const ghostBuilt = buildKart({ ...player.def, body: 0x9fd8e8, suit: 0x5a8ab0, helmet: 0xd8f0ff });
ghostBuilt.group.traverse((node) => {
  if (node.isMesh) {
    node.material = node.material.clone();
    node.material.transparent = true;
    node.material.opacity = 0.34;
    node.material.depthWrite = false;
    node.castShadow = false;
  }
});
ghostBuilt.group.visible = false;
scene.add(ghostBuilt.group);
const ghost = {
  recording: [], bestRecording: null, lapStartTime: 0, recordTick: 0,
};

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

function refreshBalloons(kart) {
  kart.balloonRig.group.visible = selection.mode === 'battle';
  kart.balloonRig.balloons.forEach((holder, i) => {
    holder.visible = i < kart.balloons;
  });
}

function resetRace() {
  oilSlicks.clear();
  rockets.clear();
  smokeClouds.clear();
  itemBoxes.reset();
  ghost.recording = [];
  ghost.bestRecording = null;
  ghost.lapStartTime = 0;
  ghostBuilt.group.visible = false;
  document.getElementById('smoke-haze').classList.add('hidden');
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
    kart.magnetTimer = 0; kart.inSmoke = false; kart.smokePopCooldown = 0;
    kart.balloons = 3;
    kart.drifting = false; kart.driftCharge = 0;
    kart.finished = false; kart.finishTime = null;
    kart.wrongWay = false; kart.wrongWayTimer = 0;
    kart.shieldMesh.visible = false;
    kart.magnetMesh.visible = false;
    kart.group.visible = selection.mode !== 'tt' || kart.isPlayer;
    refreshBalloons(kart);
    kart.flames.forEach((f) => { f.visible = false; });
  });
  race.raceTime = 0;
  race.lapStartTime = 0;
  race.bestLap = null;
  race.lastLapTime = null;
  race.battleScore = 0;
  race.battleTimeLeft = BATTLE_SECONDS;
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
  battleScore: 0,
  battleTimeLeft: BATTLE_SECONDS,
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

// Menu selectors: track / mode / garage kart. Picking one reloads the game
// with that selection so the track, HUD and physics all match the choice.
function wireMenuSelectors() {
  document.querySelectorAll('#menu-tracks .pick').forEach((button) => {
    button.classList.toggle('selected', button.dataset.track === selection.track);
    button.addEventListener('click', () => navigateSelection({ track: button.dataset.track }));
  });
  document.querySelectorAll('#menu-modes .pick').forEach((button) => {
    button.classList.toggle('selected', button.dataset.mode === selection.mode);
    button.addEventListener('click', () => navigateSelection({ mode: button.dataset.mode }));
  });
  const garage = document.getElementById('menu-karts');
  for (const kartType of KART_TYPES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'kart-card' + (kartType.id === selection.kart ? ' selected' : '');
    card.dataset.kart = kartType.id;
    const swatch = `#${kartType.body.toString(16).padStart(6, '0')}`;
    const statRow = (label, value) =>
      `<div class="stat-row"><span class="stat-name">${label}</span>` +
      `<span class="stat-bar"><span class="stat-fill" style="display:block;width:${Math.round(value * 100)}%"></span></span></div>`;
    card.innerHTML =
      `<span class="kart-name"><span class="kart-swatch" style="background:${swatch}"></span>${kartType.name}</span>` +
      `<div class="kart-blurb">${kartType.blurb}</div>` +
      statRow('SPEED', kartType.speed) +
      statRow('ACCEL', kartType.accel) +
      statRow('HANDLING', kartType.handling);
    card.addEventListener('click', () => navigateSelection({ kart: kartType.id }));
    garage.appendChild(card);
  }
}
wireMenuSelectors();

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
function popBalloon(kart, attackerId, cause) {
  if (selection.mode !== 'battle' || attackerId < 0 || attackerId === kart.id) return;
  kart.balloons = Math.max(0, kart.balloons - 1);
  if (attackerId === 0) {
    race.battleScore++;
    hud.showToast(`🎈 BALON ${kart.name} PECAH! SKOR ${race.battleScore}/${BATTLE_TARGET}`, 2.0);
  } else if (kart.isPlayer) {
    hud.showToast(`🎈 BALONMU PECAH! SISA ${kart.balloons}`, 2.0);
  }
  if (kart.balloons <= 0) {
    kart.balloons = 3;
    kart.spinTimer = Math.max(kart.spinTimer, 2.2);
    if (kart.isPlayer) hud.showToast('🎈 BALON HABIS — ISI ULANG, HATI-HATI!', 2.2);
  }
  refreshBalloons(kart);
  void cause;
}

function spinKartOut(kart, cause, attackerId = -1) {
  if (kart.shieldTimer > 0) {
    if (kart.isPlayer) hud.showToast('☂ SHIELD MENAHAN SERANGAN!', 1.8);
    return false;
  }
  if (kart.spinTimer > 0) return false;
  kart.spinTimer = 1.7;
  kart.vx *= 0.22;
  kart.vz *= 0.22;
  kart.boostTimer = 0;
  popBalloon(kart, attackerId, cause);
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
  } else if (item === 'magnet') {
    kart.magnetTimer = 8;
    if (kart.isPlayer) { hud.showToast('🧲 KETUPAT MAGNET — ITEM BOX KETARIK!', 1.8); sfx.playItemPickup(); }
  } else if (item === 'smoke') {
    smokeClouds.drop(kart.x - fx * 3.4, kart.z - fz * 3.4, kart.id);
    if (kart.isPlayer) { hud.showToast('💨 SAMBAL ASAP — RIVAL DI BELAKANG KENA!', 1.8); sfx.playOilDrop(); }
  }
  return true;
}

const ITEM_ICONS = {
  turbo: '🌶', shield: '☂', oil: '🛢', rocket: '🧨', magnet: '🧲', smoke: '💨',
};
function giveItem(kart, item) {
  kart.heldItem = item;
  if (kart.isPlayer) {
    hud.showToast(`${ITEM_ICONS[item]} ${ITEM_LABELS[item]} — SPACE!`, 2.0);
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
      const isBest = race.bestLap == null || lapTime < race.bestLap;
      if (isBest) race.bestLap = lapTime;
      race.lapStartTime = race.raceTime;
      if (selection.mode === 'tt') {
        // The lap just driven becomes the ghost to beat next lap.
        if (ghost.recording.length > 40) {
          ghost.bestRecording = ghost.recording;
          ghost.lapStartTime = race.raceTime;
        }
        ghost.recording = [];
      }
      if (selection.mode !== 'battle') {
        if (kart.lap === TOTAL_LAPS) {
          hud.showToast('🏁 LAP TERAKHIR!', 2.4);
          sfx.playLapChime();
        } else if (kart.lap <= TOTAL_LAPS) {
          hud.showToast(`LAP ${kart.lap}/${TOTAL_LAPS} — ${formatRaceTime(lapTime)}`, 2.4);
          sfx.playLapChime();
        }
      }
    }
    if (kart.lap > TOTAL_LAPS && selection.mode !== 'battle') {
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

// Centreline length in metres, summed from the real track samples, so a
// progress difference (in samples) converts to a true track distance.
const TRACK_LENGTH_M = (() => {
  let total = 0;
  const s = track.samples;
  for (let i = 0; i < s.length; i++) {
    const a = s[i];
    const b = s[(i + 1) % s.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
})();
const METRES_PER_SAMPLE = TRACK_LENGTH_M / track.sampleCount;

// Live rival tower data for the HUD: the nearest kart ahead of the player
// and the nearest kart behind, with the time gap between them. The gap is
// the centreline distance between the two karts (progress difference in
// samples x metres per sample) divided by the trailing kart's current
// speed — how long the kart behind needs, at its present pace, to reach
// the point the kart ahead occupies now. The speed is floored so the gap
// stays finite on the grid and after a spin-out.
function rivalTower() {
  const sorted = updatePositions();
  const mine = sorted.indexOf(player);
  // Sub-sample refinement: project the kart onto its nearest centreline
  // sample's tangent so the gap moves smoothly between samples instead
  // of stepping in whole-sample jumps (and never reads a false 0.00s
  // for two karts side by side on the grid).
  const preciseProgress = (kart) => {
    const s = track.samples[kart.sampleIndex];
    const along = (kart.x - s.x) * s.tx + (kart.z - s.z) * s.tz;
    const frac = Math.max(-0.6, Math.min(0.6, along / METRES_PER_SAMPLE));
    return kart.totalProgress + frac;
  };
  const myProgress = preciseProgress(player);
  const describe = (kart, trailing) => {
    if (!kart) return null;
    const gapSamples = Math.abs(preciseProgress(kart) - myProgress);
    const gapMetres = gapSamples * METRES_PER_SAMPLE;
    const pace = Math.max(Math.hypot(trailing.vx, trailing.vz), 6);
    return {
      position: kart.position,
      name: kart.name,
      number: kart.def.number,
      color: `#${kart.def.body.toString(16).padStart(6, '0')}`,
      gapSamples,
      gapMetres,
      gapSeconds: gapMetres / pace,
      pace,
    };
  };
  return {
    ahead: describe(sorted[mine - 1], player),
    me: {
      position: player.position,
      name: player.name,
      number: player.def.number,
      color: `#${player.def.body.toString(16).padStart(6, '0')}`,
    },
    behind: describe(sorted[mine + 1], sorted[mine + 1]),
  };
}

function finishRace() {
  race.phase = 'finished';
  document.getElementById('smoke-haze').classList.add('hidden');
  let title;
  let rows;
  if (selection.mode === 'tt') {
    title = '👻 TIME TRIAL SELESAI!';
    rows = [
      { name: `1. KAMU (${playerKartType.name})`, me: true, detail: formatRaceTime(race.raceTime) },
      { name: 'Best lap', me: false, detail: formatRaceTime(race.bestLap) },
      { name: 'Track', me: false, detail: TRACK_LABELS[selection.track] },
    ];
  } else if (selection.mode === 'battle') {
    title = race.battleScore >= BATTLE_TARGET
      ? '🎈 JUARA BATTLE BALON!'
      : `🎈 BATTLE SELESAI — SKOR ${race.battleScore}/${BATTLE_TARGET}`;
    rows = [...karts]
      .sort((a, b) => b.balloons - a.balloons)
      .map((kart, i) => ({
        name: `${i + 1}. ${kart.name}`,
        me: kart.isPlayer,
        detail: `🎈 ${kart.balloons}/3${kart.isPlayer ? ` · skor ${race.battleScore}` : ''}`,
      }));
  } else {
    const sorted = updatePositions();
    rows = sorted.map((kart) => ({
      name: `${kart.position}. ${kart.name}`,
      me: kart.isPlayer,
      detail: kart.finished
        ? formatRaceTime(kart.finishTime)
        : `masih LAP ${Math.min(kart.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`,
    }));
    title = player.position === 1 ? '🏆 JUARA PASAR MALAM!' : `FINISH — POSISI ${player.position}/8`;
  }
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

  // Garage stats really drive the physics: handling = steering rate.
  const stats = playerKartType;
  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.heading += dt * 8.5 * Math.max(0.25, kart.spinTimer / 1.7);
  } else {
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 13) *
      (1 - Math.min(0.42, Math.abs(forwardSpeed) / 130));
    const steerRate = (1.38 + stats.handling * 0.62) * (kart.drifting ? 1.5 : 1);
    const smokeWobble = kart.inSmoke ? Math.sin(race.time * 9) * 0.55 : 0;
    kart.heading += (steer * steerRate + smokeWobble) * speedFactor * dt *
      (forwardSpeed < -0.5 ? -1 : 1);
  }

  const nfx = Math.sin(kart.heading), nfz = Math.cos(kart.heading);
  const boosting = kart.boostTimer > 0;
  if (kart.boostTimer > 0) kart.boostTimer -= dt;
  if (kart.shieldTimer > 0) kart.shieldTimer -= dt;

  // Offroad: beyond the curbs and outside the shortcut corridor.
  const inShortcut = track.distToShortcut(kart.x, kart.z) < track.shortcut.width / 2 + 1.1;
  kart.offroad = (kart.trackDist ?? 0) > track.trackWidth / 2 + 1.6 && !inShortcut;

  // Speed stat = top speed, accel stat = launch out of corners.
  let maxSpeed = boosting ? BOOST_TOP_SPEED : 32.5 + stats.speed * 7;
  if (kart.offroad && !boosting) maxSpeed = Math.min(maxSpeed, 17);
  if (kart.inSmoke && !boosting) maxSpeed = Math.min(maxSpeed, 19);
  if (input.gas && kart.spinTimer <= 0) {
    const accel = boosting ? 34 : 19 + stats.accel * 11;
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
  const grip = kart.drifting ? 1.7 : 6.8 + stats.handling * 3.2;
  const latKeep = Math.exp(-grip * dt);
  latX *= latKeep; latZ *= latKeep;
  let newForward = fSpeed;
  const drag = kart.offroad ? 0.55 : 0.16;
  newForward *= Math.exp(-drag * dt);
  if (newForward > maxSpeed) newForward += (maxSpeed - newForward) * Math.min(1, dt * 3.2);
  newForward = Math.min(newForward, maxSpeed + 2.5);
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
  if (kart.inSmoke) targetSpeed = Math.min(targetSpeed, 15);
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
  const active = selection.mode === 'tt' ? [player] : karts;
  // Static colliders (stalls, crates, poles, gantry, ferris).
  for (const kart of active) {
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
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i], b = active[j];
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
  const active = selection.mode === 'tt' ? [player] : karts;
  const input = readInput();
  if (race.phase === 'racing') stepPlayerKart(player, input, dt);
  else stepAiKart(player, dt); // victory cruise after finishing
  if (selection.mode !== 'tt') {
    for (const kart of karts) if (!kart.isPlayer) stepAiKart(kart, dt);
  }
  resolveCollisions();

  // Sambal Asap coverage: slow + wobble, battle balloon pop, player haze.
  for (const kart of active) {
    if (kart.magnetTimer > 0) kart.magnetTimer -= dt;
    if (kart.smokePopCooldown > 0) kart.smokePopCooldown -= dt;
    const smokeOwner = smokeClouds.coveringOwner(kart.id, kart.x, kart.z);
    kart.inSmoke = smokeOwner >= 0;
    if (kart.inSmoke && kart.smokePopCooldown <= 0 && kart.shieldTimer <= 0) {
      popBalloon(kart, smokeOwner, 'smoke');
      kart.smokePopCooldown = 3;
    }
  }
  document.getElementById('smoke-haze')
    .classList.toggle('hidden', !(player.inSmoke && race.phase === 'racing'));

  for (const kart of active) {
    updateKartProgress(kart, dt);
    if (!kart.heldItem) {
      const radius = kart.magnetTimer > 0 ? 16 : 2.1;
      if (itemBoxes.tryPickup(kart.x, kart.z, radius)) {
        if (kart.magnetTimer > 0) kart.magnetTimer = 0;
        giveItem(kart, rollItem(kart.position));
      }
    }
    const oilOwner = oilSlicks.hitOwner(kart.id, kart.x, kart.z);
    if (oilOwner >= 0) spinKartOut(kart, 'oil', oilOwner);
  }
  oilSlicks.update(dt);
  smokeClouds.update(dt, race.time);
  rockets.update(dt, active.map((k) => ({ id: k.id, x: k.x, z: k.z })), (victimId, ownerId) => {
    spinKartOut(karts[victimId], 'rocket', ownerId);
    if (victimId !== 0) hud.showToast(`🧨 ${karts[victimId].name} KENA PETASAN!`, 1.8);
  });
  itemBoxes.update(race.time, dt);
  track.updateTrackAnimation(race.time, dt);
  updatePositions();

  // Time Trial ghost: record this lap, replay the best one.
  if (selection.mode === 'tt' && race.phase === 'racing') {
    ghost.recordTick++;
    if (ghost.recordTick % 3 === 0) {
      ghost.recording.push({ x: player.x, z: player.z, heading: player.heading });
    }
    if (ghost.bestRecording && ghost.bestRecording.length > 1) {
      const t = (race.raceTime - ghost.lapStartTime) / 0.05;
      const i = Math.min(ghost.bestRecording.length - 2, Math.max(0, Math.floor(t)));
      const frac = Math.min(1, Math.max(0, t - i));
      const a = ghost.bestRecording[i];
      const b = ghost.bestRecording[i + 1];
      ghostBuilt.group.visible = t < ghost.bestRecording.length;
      ghostBuilt.group.position.set(
        a.x + (b.x - a.x) * frac, 0, a.z + (b.z - a.z) * frac);
      let dh = b.heading - a.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      ghostBuilt.group.rotation.y = a.heading + dh * frac;
    }
  }

  // Battle Balon clock + win check.
  if (selection.mode === 'battle' && race.phase === 'racing') {
    race.battleTimeLeft -= dt;
    if (race.battleScore >= BATTLE_TARGET || race.battleTimeLeft <= 0) {
      race.battleTimeLeft = Math.max(0, race.battleTimeLeft);
      finishRace();
    }
  }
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
    // Ketupat magnet orbits the kart while active.
    kart.magnetMesh.visible = kart.magnetTimer > 0;
    if (kart.magnetTimer > 0) {
      const ang = race.time * 3.4 + kart.id;
      kart.magnetMesh.scale.setScalar(0.52);
      kart.magnetMesh.position.set(Math.cos(ang) * 1.12, 1.55 + Math.sin(race.time * 5) * 0.12, Math.sin(ang) * 1.12);
      kart.magnetMesh.rotation.y = race.time * 4.2;
    }
    // Battle balloons bob and sway above the kart.
    if (kart.balloonRig.group.visible) {
      kart.balloonRig.group.position.y = Math.sin(race.time * 3.1 + kart.id * 1.4) * 0.09;
      kart.balloonRig.group.rotation.z = Math.sin(race.time * 2.3 + kart.id) * 0.07 - kart.steerVisual * 0.12;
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
    const back = race.phase === 'countdown' ? 11.0 : 8.7;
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
  const labels = {
    mode: selection.mode,
    modeLabel: MODE_LABELS[selection.mode],
    trackLabel: TRACK_LABELS[selection.track],
    kartLabel: playerKartType.name,
  };
  if (race.sceneHud) {
    hud.update({ ...labels, ...race.sceneHud, rivals: rivalTower(), kartDots: dots }, dt);
    return;
  }
  hud.update({
    ...labels,
    lap: Math.min(player.lap, TOTAL_LAPS),
    position: player.position,
    raceTime: race.raceTime,
    bestLap: race.bestLap,
    heldItem: player.heldItem,
    speedKmh,
    wrongWay: player.wrongWay,
    balloons: player.balloons,
    score: race.battleScore,
    timeLeft: race.battleTimeLeft,
    ghostActive: !!ghost.bestRecording,
    rivals: rivalTower(),
    kartDots: dots,
  }, dt);
  sfx.updateEngineSound(Math.min(1, speedKmh / 150), race.phase === 'racing');
}

// ------------------------------------------------------------ screenshot scenes
// Deterministic poses rendered by the real game:
// ?scene=cover|shortcut|dermaga|finish
// Every staged kart also gets the totalProgress its pose implies (lap
// offset + sample index) and a racing velocity, so the position and the
// rival-tower gaps in the screenshot are computed by the same code that
// runs in a live race — never typed-in numbers.
function stageProgress(kart, progress, speed) {
  kart.totalProgress = progress;
  kart.lapStartProgress = progress - kart.sampleIndex;
  const s = track.samples[kart.sampleIndex];
  kart.vx = s.tx * speed;
  kart.vz = s.tz * speed;
}

function setupScene(name) {
  resetRace();
  race.phase = 'scene';
  showMenu(false);
  showResults(false);
  hud.show();
  hud.setCenterText('');
  const sc = track.shortcut;
  race.time = name === 'dermaga' ? 17.0 : 12.5; // settled phase; beam swept off-frame

  if (name === 'cover') {
    // HERO: a live race, not the grid. The whole 8-kart pack is tight on
    // the start straight at speed, player boosting in the foreground,
    // FINISH gantry + lit ferris wheel + glowing warung ahead, lantern
    // spans overhead, wet streaks on the asphalt, no item box in the way.
    const pose = samplePose(track.samples, 668, -1.1);
    placeKart(player, pose.x, pose.z, pose.heading, 668);
    player.boostTimer = 2.4;
    player.magnetTimer = 6;
    player.heldItem = 'magnet';
    stageProgress(player, track.sampleCount + 668, 30);
    // Five rivals packed ahead on the start straight, two still behind
    // the camera: the player really is 6th of 8 in this pose, hunting
    // the pack down with a kart close ahead and behind for the tower.
    const pack = [
      [690, 3.4], [686, -4.4], [682, 4.8], [678, -3.2],
      [674, 0.8], [654, 4.5], [648, -4.5],
    ];
    karts.slice(1).forEach((kart, i) => {
      const p = samplePose(track.samples, pack[i][0], pack[i][1]);
      placeKart(kart, p.x, p.z, p.heading, pack[i][0]);
      stageProgress(kart, track.sampleCount + pack[i][0], 29);
    });
    karts[1].shieldTimer = 8;
    karts[2].boostTimer = 2.4;
    karts[5].boostTimer = 2.4;
    updatePositions();
    race.sceneHud = {
      lap: 2, position: player.position, raceTime: 38.4, bestLap: 24.12,
      heldItem: 'magnet', speedKmh: 108, wrongWay: false,
    };
    sceneCamera = {
      pos: new THREE.Vector3(
        pose.x - pose.tx * 8.2 + pose.nx * 3.6, 3.3,
        pose.z - pose.tz * 8.2 + pose.nz * 3.6),
      look: new THREE.Vector3(
        pose.x + pose.tx * 20 - pose.nx * 3.0, 2.6,
        pose.z + pose.tz * 20 - pose.nz * 3.0),
      fov: 58,
    };
  } else if (name === 'shortcut') {
    const t = 0.215;
    const px = sc.ax + sc.dx * t - sc.nx * 1.3, pz = sc.az + sc.dz * t - sc.nz * 1.3;
    const heading = Math.atan2(sc.ux, sc.uz);
    placeKart(player, px, pz, heading, 560);
    player.boostTimer = 2.4;
    player.heldItem = 'smoke';
    player.vx = sc.ux * 30; player.vz = sc.uz * 30;
    // Sambal Asap bank hanging over the alley ahead-left, dropped by a rival.
    smokeClouds.drop(
      sc.ax + sc.dx * 0.55 - sc.nx * 2.6, sc.az + sc.dz * 0.55 - sc.nz * 2.6, 1);
    // Rival ahead in the alley, others spread on the circuit.
    const rival = karts[1];
    placeKart(rival, sc.ax + sc.dx * 0.38 - sc.nx * 1.8, sc.az + sc.dz * 0.38 - sc.nz * 1.8, heading, 600);
    rival.shieldTimer = 8;
    const alleyRival = karts[2];
    placeKart(alleyRival, sc.ax + sc.dx * 0.68 + sc.nx * 1.8, sc.az + sc.dz * 0.68 + sc.nz * 1.8, heading, 620);
    alleyRival.boostTimer = 2.4;
    const poses = [[640, 2], [632, -2], [524, 3], [470, -3], [380, 2]];
    karts.slice(3).forEach((kart, i) => {
      const pose = samplePose(track.samples, poses[i][0], poses[i][1]);
      placeKart(kart, pose.x, pose.z, pose.heading, poses[i][0]);
      stageProgress(kart, track.sampleCount + poses[i][0], 28);
    });
    // The alley is a chord across the west bend: progress along it maps
    // to the samples it skips, so the two alley rivals sit ahead of the
    // player and the nearest kart behind is still on the main circuit.
    player.totalProgress = track.sampleCount + 560;
    rival.totalProgress = track.sampleCount + 596;
    rival.vx = sc.ux * 28; rival.vz = sc.uz * 28;
    alleyRival.totalProgress = track.sampleCount + 624;
    alleyRival.vx = sc.ux * 29; alleyRival.vz = sc.uz * 29;
    updatePositions();
    race.sceneHud = {
      lap: 2, position: player.position, raceTime: 41.2, bestLap: 24.86,
      heldItem: 'smoke', speedKmh: 118, wrongWay: false,
    };
    sceneCamera = {
      pos: new THREE.Vector3(px - sc.ux * 6.9 + sc.nx * 2.0, 2.85, pz - sc.uz * 6.9 + sc.nz * 2.0),
      look: new THREE.Vector3(px + sc.ux * 20, 2.5, pz + sc.uz * 20),
      fov: 58,
    };
  } else if (name === 'dermaga') {
    // Track 2 + Battle Balon proof: the pack fights on Dermaga Senja's
    // east bend, balloons over every kart, harbour water and lantern
    // boats beyond the kerb, lighthouse beam sweeping behind.
    const pose = samplePose(track.samples, 182, -1.0);
    placeKart(player, pose.x, pose.z, pose.heading, 182);
    player.heldItem = 'rocket';
    stageProgress(player, 182, 26);
    // Four balloon karts ahead on the east bend, three behind the
    // camera: 5th of 8, rocket away at the pack.
    const pack = [
      [196, 2.8], [192, -4.2], [189, 4.4], [186, -1.5],
      [168, 3.0], [162, -3.0], [156, 4.0],
    ];
    karts.slice(1).forEach((kart, i) => {
      const p = samplePose(track.samples, pack[i][0], pack[i][1]);
      placeKart(kart, p.x, p.z, p.heading, pack[i][0]);
      stageProgress(kart, pack[i][0], 25);
    });
    karts[1].balloons = 2;
    karts[3].balloons = 1;
    karts[2].shieldTimer = 8;
    karts.forEach((kart) => refreshBalloons(kart));
    const rocketPose = samplePose(track.samples, 188, 1.2);
    rockets.launch(rocketPose.x, rocketPose.z, rocketPose.heading, 0);
    race.battleScore = 2;
    updatePositions();
    race.sceneHud = {
      lap: 1, position: player.position, raceTime: 54, bestLap: null,
      heldItem: 'rocket', speedKmh: 94, wrongWay: false,
      balloons: 3, score: 2, timeLeft: 96,
    };
    sceneCamera = {
      pos: new THREE.Vector3(
        pose.x - pose.tx * 8.4 + pose.nx * 3.8, 3.4,
        pose.z - pose.tz * 8.4 + pose.nz * 3.8),
      look: new THREE.Vector3(pose.x + pose.tx * 20, 2.6, pose.z + pose.tz * 20),
      fov: 58,
    };
  } else if (name === 'finish') {
    const pose = samplePose(track.samples, 3, -1.2);
    placeKart(player, pose.x, pose.z, pose.heading, 3);
    player.boostTimer = 2.4;
    stageProgress(player, track.sampleCount * 2 + 3, 33);
    const rivals = [[-12, 2.8], [-20, -3.2], [-30, 1.4], [-42, -1.8], [-54, 3.0], [240, -2], [420, 3]];
    karts.slice(1).forEach((kart, i) => {
      const p = samplePose(track.samples, rivals[i][0], rivals[i][1]);
      placeKart(kart, p.x, p.z, p.heading, rivals[i][0]);
      // The two distant karts are a lap down; the five chasers behind the
      // gantry are on the leader's lap, so the tower reads MEMIMPIN with
      // a real cushion to the kart in 2nd.
      const lapBase = rivals[i][0] < 0 ? track.sampleCount * 2 : track.sampleCount;
      stageProgress(kart, lapBase + rivals[i][0], 30);
    });
    updatePositions();
    race.sceneHud = {
      lap: 3, position: player.position, raceTime: 74.1, bestLap: 23.42,
      heldItem: null, speedKmh: 121, wrongWay: false,
    };
    // Close to the leader as they cross under the gantry.
    sceneCamera = {
      pos: new THREE.Vector3(pose.x + pose.tx * 12.2 + pose.nx * 6.0, 4.0, pose.z + pose.tz * 12.2 + pose.nz * 6.0),
      look: new THREE.Vector3(pose.x - pose.tx * 6.5, 2.2, pose.z - pose.tz * 6.5),
      fov: 56,
    };
  }
  syncKartMeshes(0);
  updateCamera(1);
  refreshHud(0);
}

// ------------------------------------------------------------ boot + loop
resetRace();
if (sceneParam && ['cover', 'shortcut', 'dermaga', 'finish'].includes(sceneParam)) {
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
    // Screenshot poses are deterministic stills: animation time stays at
    // the settled phase setupScene chose, however long the frame takes
    // to render (the speedometer needle still sweeps in real time).
    const sdt = 1 / 60;
    itemBoxes.update(race.time, sdt);
    smokeClouds.update(0, race.time);
    track.updateTrackAnimation(race.time, sdt);
    syncKartMeshes(sdt);
    updateCamera(sdt);
    refreshHud(sdt);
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
      selection: { ...selection },
      kartType: {
        id: playerKartType.id, name: playerKartType.name,
        speed: playerKartType.speed, accel: playerKartType.accel,
        handling: playerKartType.handling,
        topSpeed: 32.5 + playerKartType.speed * 7,
      },
      battleScore: race.battleScore,
      battleTimeLeft: race.battleTimeLeft,
      trackLengthM: TRACK_LENGTH_M,
      metresPerSample: METRES_PER_SAMPLE,
      rivals: rivalTower(),
      ghostActive: !!ghost.bestRecording,
      ghostVisible: ghostBuilt.group.visible,
      player: {
        x: player.x, z: player.z, heading: player.heading,
        speed: Math.hypot(player.vx, player.vz),
        lap: player.lap, position: player.position,
        sampleIndex: player.sampleIndex, totalProgress: player.totalProgress,
        heldItem: player.heldItem, boostTimer: player.boostTimer,
        shieldTimer: player.shieldTimer, spinTimer: player.spinTimer,
        magnetTimer: player.magnetTimer, inSmoke: player.inSmoke,
        balloons: player.balloons,
        wrongWay: player.wrongWay, offroad: player.offroad,
        finished: player.finished,
      },
      karts: karts.map((k) => ({
        name: k.name, lap: k.lap, position: k.position,
        speed: Math.hypot(k.vx, k.vz),
        sampleIndex: k.sampleIndex, totalProgress: k.totalProgress,
        spinTimer: k.spinTimer, shieldTimer: k.shieldTimer,
        heldItem: k.heldItem, finished: k.finished,
        balloons: k.balloons, inSmoke: k.inSmoke, visible: k.group.visible,
      })),
      oilSlicks: oilSlicks.slicks.length,
      rockets: rockets.rockets.length,
      smokeClouds: smokeClouds.clouds.length,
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
