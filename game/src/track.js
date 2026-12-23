// track.js — the PASAR MALAM GP circuit: a wide dusk loop through an Indonesian
// night market. Warung stalls set back from the asphalt, string lights, a
// ferris wheel inside the loop, the JALAN PINTAS shortcut alley between stalls,
// and a big FINISH gantry over the start straight. All geometry is procedural
// and placement uses a fixed seed so every load (and screenshot) is identical.

import * as THREE from 'three';

export const TRACK_WIDTH = 15;
const SAMPLE_COUNT = 720;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function standard(color, roughness = 0.8, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

let softDotTexture = null;
function glowTexture() {
  if (softDotTexture) return softDotTexture;
  softDotTexture = canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  return softDotTexture;
}

function contactShadow(width, depth, opacity) {
  const mat = new THREE.MeshBasicMaterial({
    map: glowTexture(), color: 0x140d08, transparent: true, opacity,
    depthWrite: false,
  });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.075;
  blob.renderOrder = 2;
  return blob;
}

function haloPoints(positions, size, opacity, color = 0xffc98a) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    map: glowTexture(), color, size, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.renderOrder = 5;
  return points;
}

// ---------------------------------------------------------------- textures
function asphaltTexture() {
  const rng = mulberry32(7101);
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#665f58'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const g = 92 + Math.floor(rng() * 52);
      c.fillStyle = `rgb(${g},${g - 3},${g - 7})`;
      c.fillRect(rng() * w, rng() * h, 2, 2);
    }
    for (let i = 0; i < 26; i++) { // worn patches and faint cracks
      c.fillStyle = 'rgba(52,46,42,0.13)';
      c.beginPath();
      c.ellipse(rng() * w, rng() * h, 14 + rng() * 34, 6 + rng() * 14, rng() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#e8e2d2'; // edge lines
    c.fillRect(7, 0, 7, h); c.fillRect(w - 14, 0, 7, h);
    c.fillStyle = '#eec25e'; // centre dash (half of each repeat)
    c.fillRect(w / 2 - 4, 8, 8, h / 2 - 16);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function curbTexture() {
  const tex = canvasTexture(64, 128, (c, w, h) => {
    c.fillStyle = '#c65a40'; c.fillRect(0, 0, w, h / 2);
    c.fillStyle = '#f4ead2'; c.fillRect(0, h / 2, w, h / 2);
    c.fillStyle = 'rgba(60,40,26,0.18)';
    for (let i = 0; i < 130; i++) c.fillRect(Math.random() * w, Math.random() * h, 3, 3);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function groundTexture() {
  const rng = mulberry32(3311);
  const tex = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#85985a'; c.fillRect(0, 0, w, h);
    const tones = ['#8fa360', '#7c9152', '#9a925c', '#74904e', '#a89a68'];
    for (let i = 0; i < 900; i++) {
      c.fillStyle = tones[Math.floor(rng() * tones.length)];
      c.beginPath();
      c.ellipse(rng() * w, rng() * h, 8 + rng() * 42, 5 + rng() * 22, rng() * 3, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 7000; i++) {
      const g = 105 + Math.floor(rng() * 65);
      c.fillStyle = `rgba(${g - 18},${g + 12},${g - 38},0.7)`;
      c.fillRect(rng() * w, rng() * h, 2, 3);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  return tex;
}

function woodTexture() {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#ac7f4c'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 36) {
      c.fillStyle = y % 72 === 0 ? '#b88954' : '#9c7142';
      c.fillRect(0, y, w, 34);
      c.fillStyle = 'rgba(52,34,16,0.55)';
      c.fillRect(0, y + 34, w, 2);
      for (let i = 0; i < 22; i++) {
        c.strokeStyle = 'rgba(90,60,30,0.35)';
        c.beginPath();
        const yy = y + 4 + Math.random() * 28;
        c.moveTo(0, yy); c.bezierCurveTo(w * 0.3, yy + 3, w * 0.6, yy - 3, w, yy + 2);
        c.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function stripedCanopyTexture(colorA, colorB) {
  const tex = canvasTexture(256, 128, (c, w, h) => {
    for (let x = 0; x < w; x += 32) {
      c.fillStyle = (x / 32) % 2 === 0 ? colorA : colorB;
      c.fillRect(x, 0, 32, h);
    }
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,220,170,0.20)');
    grad.addColorStop(1, 'rgba(60,30,14,0.20)');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function signTexture(text, bg, fg, sub) {
  return canvasTexture(512, 160, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = fg;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    let fontSize = sub ? 74 : 88;
    c.font = `900 ${fontSize}px Arial, sans-serif`;
    while (c.measureText(text).width > w - 56 && fontSize > 30) {
      fontSize -= 6;
      c.font = `900 ${fontSize}px Arial, sans-serif`;
    }
    c.fillText(text, w / 2, sub ? h / 2 - 22 : h / 2 + 2);
    if (sub) {
      c.font = '700 40px Arial, sans-serif';
      c.fillText(sub, w / 2, h / 2 + 48);
    }
  });
}

function checkerTexture() {
  const tex = canvasTexture(256, 64, (c, w, h) => {
    const s = 32;
    for (let y = 0; y < h / s; y++)
      for (let x = 0; x < w / s; x++) {
        c.fillStyle = (x + y) % 2 === 0 ? '#f4efe2' : '#201d1a';
        c.fillRect(x * s, y * s, s, s);
      }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function finishBannerTexture() {
  return canvasTexture(1024, 160, (c, w, h) => {
    // Deep navy-red field so the gold lettering pops at judge size.
    const grad = c.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#4a1020');
    grad.addColorStop(0.5, '#7e1a12');
    grad.addColorStop(1, '#1c2440');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    const s = 26;
    for (let x = 0; x < w / s; x++) {
      c.fillStyle = x % 2 === 0 ? '#f4efe2' : '#201d1a';
      c.fillRect(x * s, 0, s, s);
      c.fillStyle = x % 2 === 0 ? '#201d1a' : '#f4efe2';
      c.fillRect(x * s, h - s, s, s);
    }
    c.fillStyle = '#ffd98a';
    c.shadowColor = 'rgba(0,0,0,0.65)';
    c.shadowBlur = 8;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 92px Arial, sans-serif';
    c.fillText('★ FINISH ★', w / 2, h / 2 + 4);
  });
}

// JALAN PINTAS board: painted wooden planks, gold letters, glowing chevrons.
function shortcutSignTexture() {
  return canvasTexture(768, 192, (c, w, h) => {
    for (let y = 0; y < h; y += 48) {
      c.fillStyle = y % 96 === 0 ? '#6b4a2a' : '#5d3f22';
      c.fillRect(0, y, w, 46);
      c.fillStyle = 'rgba(30,18,8,0.8)';
      c.fillRect(0, y + 46, w, 2);
      c.strokeStyle = 'rgba(140,100,58,0.5)';
      c.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        const yy = y + 8 + i * 6;
        c.moveTo(0, yy);
        c.bezierCurveTo(w * 0.3, yy + 3, w * 0.6, yy - 3, w, yy + 2);
        c.stroke();
      }
    }
    c.strokeStyle = '#ffd98a';
    c.lineWidth = 8;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#ffd98a';
    c.shadowColor = 'rgba(255,160,60,0.9)';
    c.shadowBlur = 14;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 84px Arial, sans-serif';
    c.fillText('JALAN PINTAS', w / 2 - 40, h / 2 - 26);
    c.font = '900 44px Arial, sans-serif';
    c.fillStyle = '#fff3d6';
    c.fillText('SHORTCUT', w / 2 - 40, h / 2 + 52);
    // Three glowing chevrons pointing the way in.
    c.strokeStyle = '#ffe9a8';
    c.lineWidth = 17;
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const x = w - 150 + i * 44;
      c.beginPath();
      c.moveTo(x, h / 2 - 52);
      c.lineTo(x + 34, h / 2);
      c.lineTo(x, h / 2 + 52);
      c.stroke();
    }
  });
}

// One glowing chevron painted on the alley asphalt.
function chevronTexture() {
  return canvasTexture(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#ffe9a8';
    c.shadowColor = 'rgba(255,170,60,0.95)';
    c.shadowBlur = 12;
    c.lineWidth = 20;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(24, 96);
    c.lineTo(64, 34);
    c.lineTo(104, 96);
    c.stroke();
  });
}

// Animated dressing registered while a track is built, driven from
// updateTrackAnimation: warung smoke, sky fireworks, lighthouse beam.
const animatedSmoke = [];
const animatedFireworks = [];
let lighthouseBeam = null;

// ---------------------------------------------------------------- sky & light
function buildSkyAndLights(scene, variant = 'pasar') {
  const dermaga = variant === 'dermaga';
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(620, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        sunDir: { value: new THREE.Vector3(-0.83, 0.22, -0.51).normalize() },
      },
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
        float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -0.08, 1.0);
          vec3 horizon = ${dermaga ? 'vec3(1.08, 0.72, 0.50)' : 'vec3(1.10, 0.76, 0.46)'};
          vec3 ember   = ${dermaga ? 'vec3(1.0, 0.64, 0.56)' : 'vec3(1.04, 0.66, 0.48)'};
          vec3 mauve   = ${dermaga ? 'vec3(0.58, 0.58, 0.78)' : 'vec3(0.70, 0.56, 0.72)'};
          vec3 zenith  = ${dermaga ? 'vec3(0.22, 0.44, 0.70)' : 'vec3(0.28, 0.42, 0.72)'};
          vec3 col = mix(horizon, ember, smoothstep(0.0, 0.10, h));
          col = mix(col, mauve, smoothstep(0.07, 0.30, h));
          col = mix(col, zenith, smoothstep(0.24, 0.68, h));
          float sun = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.58, 0.26) * pow(sun, 320.0) * 1.35;
          col += vec3(1.0, 0.62, 0.32) * pow(sun, 24.0) * 0.42;
          col += vec3(0.98, 0.55, 0.34) * pow(sun, 4.0) * 0.16;
          col += vec3(0.45, 0.30, 0.42) * pow(max(dot(dir, normalize(vec3(0.62, 0.10, 0.38))), 0.0), 3.0) * 0.18;
          vec2 cell = floor(dir.xz / max(0.08, 1.0 - dir.y) * 42.0);
          float star = step(0.992, hash21(cell)) * smoothstep(0.34, 0.72, h);
          col += vec3(0.85, 0.90, 1.0) * star * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
  scene.add(sky);
  // V4: fog pushed far back and lightened so distant stalls, boats and
  // rival karts stay readable instead of dissolving into brown haze.
  scene.fog = new THREE.Fog(dermaga ? 0xe2ac94 : 0xeaa87e, 165, 640);

  const hemi = new THREE.HemisphereLight(0xc4d6ff, 0xb08256, 1.5);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0xffe2c4, 0.32));
  const sun = new THREE.DirectionalLight(0xffb066, 3.55);
  sun.position.set(-150, 78, -92);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -56; sun.shadow.camera.right = 56;
  sun.shadow.camera.top = 56; sun.shadow.camera.bottom = -56;
  sun.shadow.camera.near = 30; sun.shadow.camera.far = 380;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  scene.add(sun.target);
  const rim = new THREE.DirectionalLight(0xffd2b0, 1.45);
  rim.position.set(130, 42, 96);
  scene.add(rim);
  scene.add(rim.target);
  const skyFill = new THREE.DirectionalLight(0xa8c2ec, 0.85);
  skyFill.position.set(40, 90, 120);
  scene.add(skyFill);
  return { sun };
}

// ---------------------------------------------------------------- geometry helpers
function ribbonGeometry(samples, inner, outer, y, vScale) {
  const n = samples.length;
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    if (i > 0) {
      const p = samples[(i - 1) % n];
      dist += Math.hypot(s.x - p.x, s.z - p.z);
    }
    pos.push(s.x + s.nx * inner, y, s.z + s.nz * inner);
    pos.push(s.x + s.nx * outer, y, s.z + s.nz * outer);
    uv.push(0, dist / vScale, 1, dist / vScale);
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- warung stall
const STALL_DEFS = [
  { name: 'SATE', a: '#a63d2a', b: '#f2e3c2' },
  { name: 'ES TEH', a: '#3f6b4f', b: '#f2e3c2' },
  { name: 'JAGUNG', a: '#c98a2d', b: '#f7ecd2' },
  { name: 'MARTABAK', a: '#4a6b8a', b: '#f2e3c2' },
  { name: 'KOPI', a: '#6b4632', b: '#ead9b8' },
  { name: 'BAKSO', a: '#8a4a6b', b: '#f2e3c2' },
  { name: 'NASI GORENG', a: '#b25a30', b: '#f7ecd2' },
  { name: 'GORENGAN', a: '#7a7a3a', b: '#f2e3c2' },
];
const FRUIT_COLORS = [0xd8542e, 0xe8a13a, 0x9ab54a, 0xc1271b, 0xf2c14e, 0x7a4a8a];

function buildWarung(def, rng, shared) {
  const stall = new THREE.Group();
  const W = 5.4, D = 3.6;
  // Counter and back shelf in wood.
  stall.add(box(W, 1.05, 1.1, shared.wood, 0, 0.53, D / 2 - 0.55));
  stall.add(box(W, 0.14, 1.3, shared.woodDark, 0, 1.12, D / 2 - 0.55));
  stall.add(box(W * 0.92, 1.7, 0.5, shared.wood, 0, 0.85, -D / 2 + 0.3));
  stall.add(box(W * 0.92, 0.1, 0.7, shared.woodDark, 0, 1.78, -D / 2 + 0.3));
  // Four poles and a striped sloping canopy with a front valance.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    stall.add(cylinder(0.06, 0.06, 3.1, shared.pole, sx * (W / 2 - 0.15), 1.55, sz * (D / 2 - 0.15), 8));
  }
  const canopyMat = new THREE.MeshStandardMaterial({
    map: stripedCanopyTexture(def.a, def.b), roughness: 0.85, side: THREE.DoubleSide,
  });
  const canopy = box(W + 0.9, 0.09, D + 1.1, canopyMat, 0, 3.18, 0.1);
  canopy.rotation.x = 0.16;
  stall.add(canopy);
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.9, 0.52), canopyMat);
  valance.position.set(0, 2.86, D / 2 + 0.62);
  valance.castShadow = true;
  stall.add(valance);
  stall.add(contactShadow(W + 3.4, D + 3.6, 0.34));
  const interiorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.5, 2.15),
    new THREE.MeshBasicMaterial({
      map: glowTexture(), color: 0xffa050, transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  interiorGlow.position.set(0, 1.62, D / 2 - 0.62);
  interiorGlow.renderOrder = 4;
  stall.add(interiorGlow);
  const lightStrip = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.7, 0.07, 0.07),
    new THREE.MeshStandardMaterial({
      color: 0xffd98a, emissive: 0xffb36b, emissiveIntensity: 3.2, roughness: 0.4,
    }));
  lightStrip.position.set(0, 2.72, D / 2 + 0.34);
  stall.add(lightStrip);
  // Painted sign board under the valance.
  const stallSignTex = signTexture(def.name, '#f7ecd2', '#7e2a16');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 1.18),
    new THREE.MeshStandardMaterial({
      map: stallSignTex, roughness: 0.7,
      emissive: 0xffffff, emissiveMap: stallSignTex, emissiveIntensity: 0.55,
    }));
  sign.position.set(0, 2.28, D / 2 + 0.42);
  stall.add(sign);
  const signBack = box(4.0, 1.26, 0.07, shared.woodDark, 0, 2.28, D / 2 + 0.37);
  stall.add(signBack);
  // Goods on the counter: fruit piles, jars, a steamer pot.
  for (let i = 0; i < 4; i++) {
    const gx = -W / 2 + 0.8 + i * 1.25;
    stall.add(box(0.95, 0.22, 0.8, shared.crate, gx, 1.3, D / 2 - 0.55));
    const color = FRUIT_COLORS[Math.floor(rng() * FRUIT_COLORS.length)];
    for (let j = 0; j < 7; j++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), standard(color, 0.55));
      fruit.position.set(gx + (rng() - 0.5) * 0.6, 1.48 + (j > 4 ? 0.17 : 0), D / 2 - 0.55 + (rng() - 0.5) * 0.42);
      fruit.castShadow = true;
      stall.add(fruit);
    }
  }
  const pot = cylinder(0.34, 0.3, 0.42, standard(0xb9b2a4, 0.3, 0.8), W / 2 - 0.55, 1.4, D / 2 - 0.55, 16);
  stall.add(pot);
  // Crates and stools out front.
  for (let i = 0; i < 3; i++) {
    stall.add(box(0.72, 0.72, 0.72, shared.crate,
      -W / 2 + 0.5 + rng() * (W - 1), 0.36, D / 2 + 0.75 + rng() * 0.5));
  }
  for (let i = 0; i < 3; i++) {
    stall.add(cylinder(0.3, 0.34, 0.5, standard(FRUIT_COLORS[Math.floor(rng() * 6)], 0.7),
      -1.6 + i * 1.6, 0.25, D / 2 + 1.55, 12));
  }
  // Warm hanging lanterns under the canopy front edge.
  const lanternColors = [0xffb36b, 0xff8a6b, 0xffd98a];
  for (let i = 0; i < 3; i++) {
    const lx = -W / 2 + 0.7 + i * (W / 2 - 0.35);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
      new THREE.MeshStandardMaterial({
        color: lanternColors[i], emissive: lanternColors[i], emissiveIntensity: 1.9,
        roughness: 0.5,
      }));
    bulb.scale.y = 1.18;
    bulb.position.set(lx, 2.62, D / 2 + 0.45);
    stall.add(bulb);
    stall.add(cylinder(0.015, 0.015, 0.3, shared.pole, lx, 2.88, D / 2 + 0.45, 5));
  }
  // Warm light pool spilling from under the canopy onto the ground.
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 2.6, D + 3.4),
    new THREE.MeshBasicMaterial({
      map: glowTexture(), color: 0xff9a4d, transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.09, 0.7);
  pool.renderOrder = 3;
  stall.add(pool);
  // Colourful bunting triangles strung across the stall front.
  const buntingColors = [0xc1271b, 0xf2c14e, 0x2e8b57, 0x1f6fb2, 0xd6538c, 0xe8a13a];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const bx = -W / 2 + t * W;
    const by = 3.02 - Math.sin(t * Math.PI) * 0.34;
    const tri = new THREE.Mesh(
      new THREE.ConeGeometry(0.21, 0.44, 3),
      standard(buntingColors[i % buntingColors.length], 0.85));
    tri.rotation.x = Math.PI;
    tri.rotation.y = Math.PI / 2;
    tri.scale.set(1, 1, 0.18);
    tri.position.set(bx, by - 0.2, D / 2 + 0.68);
    stall.add(tri);
  }
  // Thin cooking smoke drifting up from the grill stalls.
  if (['SATE', 'NASI GORENG', 'IKAN BAKAR', 'SATE LILIT'].includes(def.name)) {
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.34 + i * 0.1, 12, 9),
        new THREE.MeshStandardMaterial({
          color: 0xd8c8bc, roughness: 1, transparent: true, opacity: 0.20,
          depthWrite: false,
        }));
      puff.position.set(1.1, 3.5 + i * 0.55, -0.4);
      puff.scale.y = 0.75;
      puff.renderOrder = 6;
      stall.add(puff);
      animatedSmoke.push({ puff, phase: rng() * 6.28, baseY: 3.5, rise: i / 5 });
    }
  }
  return stall;
}

// ---------------------------------------------------------------- ferris wheel
function buildFerrisWheel(shared) {
  const group = new THREE.Group();
  const R = 16.5, hubY = 19;
  const steel = standard(0xb05a44, 0.5, 0.55);
  const steelLight = standard(0xd8cfbc, 0.45, 0.5);
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const leg = cylinder(0.32, 0.42, hubY + 2, steel, sx * 5.5, (hubY + 2) / 2 - 0.5, sz * 2.4, 10);
      leg.rotation.z = sx * 0.30;
      group.add(leg);
    }
    const cross = cylinder(0.14, 0.14, 13.5, steel, 0, 6.5, sz * 2.4, 8);
    cross.rotation.z = Math.PI / 2;
    group.add(cross);
  }
  const wheel = new THREE.Group();
  wheel.position.y = hubY;
  for (const sz of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 10, 64), steelLight);
    rim.position.z = sz * 1.5;
    rim.castShadow = true;
    wheel.add(rim);
    const rimInner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.13, 8, 48), steel);
    rimInner.position.z = sz * 1.5;
    wheel.add(rimInner);
  }
  const cabins = [];
  const cabinColors = [0xe02318, 0xffa726, 0x1e88e5, 0x2fbf71, 0xff5da2, 0xffd23f];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const px = Math.cos(ang) * R, py = Math.sin(ang) * R;
    for (const sz of [-1, 1]) {
      const spoke = cylinder(0.09, 0.09, R, steel, px / 2, py / 2, sz * 1.5, 6);
      spoke.rotation.z = ang - Math.PI / 2;
      wheel.add(spoke);
    }
    const axle = cylinder(0.11, 0.11, 3.6, steel, px, py, 0, 8);
    axle.rotation.x = Math.PI / 2;
    wheel.add(axle);
    const cabin = new THREE.Group();
    cabin.position.set(px, py, 0);
    const color = cabinColors[i % cabinColors.length];
    const bodyC = box(2.3, 1.7, 2.5, standard(color, 0.5), 0, -1.85, 0);
    cabin.add(bodyC);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.95, 4), standard(0xf2e3c2, 0.7));
    roof.position.y = -0.55;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 1.12);
    roof.castShadow = true;
    cabin.add(roof);
    const windowBand = box(2.36, 0.62, 2.56, new THREE.MeshStandardMaterial({
      color: 0xffe0a8, emissive: 0xffb36b, emissiveIntensity: 1.5, roughness: 0.3,
    }), 0, -1.55, 0);
    cabin.add(windowBand);
    // LED strip under every gondola roof, warm colour per cabin.
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 0.09, 2.65),
      new THREE.MeshBasicMaterial({ color: [0xffd98a, 0xff9a5c, 0x7ec8f0, 0xff8ab0, 0x9ad86a, 0xfff3d6][i % 6] }));
    ledStrip.position.y = -1.02;
    cabin.add(ledStrip);
    const hanger = cylinder(0.07, 0.07, 1.1, steel, 0, -0.5, 0, 6);
    cabin.add(hanger);
    wheel.add(cabin);
    cabins.push(cabin);
  }
  // LED bulbs around both rims and the inner ring: warm gold led by coral,
  // teal and pink accents so the wheel reads as a lit fairground ride.
  const bulbGeo = new THREE.SphereGeometry(0.23, 8, 6);
  const ledPalette = [0xffd98a, 0xff9a5c, 0xfff3d6, 0xff8ab0, 0x7ec8f0, 0xffd98a, 0x9ad86a]
    .map((c) => new THREE.Color(c));
  const ledSpots = [];
  for (let i = 0; i < 72; i++) {
    const ang = (i / 72) * Math.PI * 2;
    ledSpots.push([Math.cos(ang) * R, Math.sin(ang) * R, i % 2 === 0 ? 1.85 : -1.85]);
  }
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2 + 0.06;
    ledSpots.push([Math.cos(ang) * R * 0.62, Math.sin(ang) * R * 0.62, i % 2 === 0 ? 1.8 : -1.8]);
  }
  const bulbs = new THREE.InstancedMesh(
    bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), ledSpots.length);
  const m = new THREE.Matrix4();
  const rimGlowSpots = [];
  ledSpots.forEach(([bx, by, bz], i) => {
    m.setPosition(bx, by, bz);
    bulbs.setMatrixAt(i, m);
    bulbs.setColorAt(i, ledPalette[i % ledPalette.length]);
    rimGlowSpots.push(bx, by, bz);
  });
  wheel.add(bulbs);
  wheel.add(haloPoints(rimGlowSpots, 1.45, 0.24, 0xffc98a));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.4, 20), steel);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const hubSign = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 36),
    new THREE.MeshStandardMaterial({
      map: signTexture('PASAR', '#7e2417', '#ffd98a', 'MALAM'), roughness: 0.6,
    }));
  hubSign.position.z = 2.35;
  wheel.add(hubSign);
  const hubSignBack = hubSign.clone();
  hubSignBack.rotation.y = Math.PI;
  hubSignBack.position.z = -2.35;
  wheel.add(hubSignBack);
  group.add(wheel);
  // Ticket booth at the base.
  const booth = box(3.4, 2.6, 2.6, shared.wood, 7.5, 1.3, 5.5);
  group.add(booth);
  const boothRoof = box(4.0, 0.16, 3.2, standard(0xa63d2a, 0.8), 7.5, 2.85, 5.5);
  boothRoof.rotation.z = 0.08;
  group.add(boothRoof);
  return { group, wheel, cabins };
}

const DERMAGA_STALL_DEFS = [
  { name: 'IKAN BAKAR', a: '#1f6b7a', b: '#f2e3c2' },
  { name: 'ES KELAPA', a: '#2e8b57', b: '#f7ecd2' },
  { name: 'SATE LILIT', a: '#c98a2d', b: '#f2e3c2' },
  { name: 'KOPI SENJA', a: '#6b4632', b: '#ead9b8' },
  { name: 'JAGUNG BAKAR', a: '#b25a30', b: '#f7ecd2' },
  { name: 'ES TEH', a: '#3f6b4f', b: '#f2e3c2' },
  { name: 'MARTABAK', a: '#4a6b8a', b: '#f2e3c2' },
  { name: 'GORENGAN', a: '#7a7a3a', b: '#f2e3c2' },
];

// Dermaga Senja landmark: a striped lighthouse with a rotating warm beam,
// standing where the ferris wheel stands on the Pasar Malam track.
function buildLighthouse(shared) {
  const group = new THREE.Group();
  const stripeA = standard(0xf2e3c2, 0.8);
  const stripeB = standard(0xb23a2a, 0.8);
  for (let i = 0; i < 6; i++) {
    const rBottom = 4.6 - i * 0.42;
    const rTop = 4.6 - (i + 1) * 0.42;
    group.add(cylinder(rTop, rBottom, 4.4, i % 2 ? stripeB : stripeA, 0, 2.2 + i * 4.4, 0, 20));
  }
  group.add(cylinder(3.4, 3.4, 0.5, standard(0x4a423c, 0.6, 0.4), 0, 26.7, 0, 20));
  const lampRoom = cylinder(1.9, 1.9, 2.6, new THREE.MeshStandardMaterial({
    color: 0xffe0a8, emissive: 0xffb36b, emissiveIntensity: 2.6, roughness: 0.3,
  }), 0, 28.2, 0, 14);
  group.add(lampRoom);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.4, 14), standard(0x7e2417, 0.8));
  roof.position.y = 30.7;
  roof.castShadow = true;
  group.add(roof);
  // Rotating beam: two translucent cones sweeping the harbour.
  const beamGroup = new THREE.Group();
  beamGroup.position.y = 28.2;
  for (const dir of [1, -1]) {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 52, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd98a, transparent: true, opacity: 0.045,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
    beam.rotation.z = dir * Math.PI / 2;
    beam.position.x = dir * 26;
    beamGroup.add(beam);
  }
  group.add(beamGroup);
  lighthouseBeam = beamGroup;
  // Keeper's hut + crates at the base.
  group.add(box(4.2, 2.7, 3.4, shared.wood, 6.4, 1.35, 3.4));
  const hutRoof = box(4.9, 0.16, 4.0, standard(0x1f6b7a, 0.85), 6.4, 2.9, 3.4);
  hutRoof.rotation.z = 0.07;
  group.add(hutRoof);
  return { group, wheel: null, cabins: [] };
}

// A moored fishing boat: painted hull, mast, lantern string, warm cabin.
function buildBoat(rng, hullColor) {
  const boat = new THREE.Group();
  const hull = roundedBoatHull(hullColor);
  boat.add(hull);
  boat.add(box(3.6, 0.28, 1.7, standard(0x8a6238, 0.9), 0, 0.95, 0));
  boat.add(box(1.5, 1.1, 1.4, standard(0xf2e3c2, 0.85), -0.9, 1.55, 0));
  const cabinWin = box(1.54, 0.45, 1.44, new THREE.MeshStandardMaterial({
    color: 0xffe0a8, emissive: 0xffb36b, emissiveIntensity: 1.8, roughness: 0.4,
  }), -0.9, 1.72, 0);
  boat.add(cabinWin);
  const mast = cylinder(0.07, 0.09, 6.4, standard(0x5f4023, 0.9), 0.7, 4.0, 0, 8);
  boat.add(mast);
  const sail = new THREE.Mesh(
    new THREE.ConeGeometry(1.7, 4.6, 3),
    standard(0xf7ecd2, 0.9));
  sail.scale.set(1, 1, 0.12);
  sail.position.set(0.15, 4.1, 0);
  sail.rotation.z = 0.18;
  boat.add(sail);
  const lanternColors = [0xffd98a, 0xff9a5c, 0xff8ab0, 0x7ec8f0];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8),
      new THREE.MeshBasicMaterial({ color: lanternColors[i % 4] }));
    bulb.position.set(0.7 - t * 3.4, 7.0 - Math.sin(t * Math.PI) * 0.7 - t * 1.6, 0);
    boat.add(bulb);
  }
  boat.rotation.y = rng() * Math.PI * 2;
  return boat;
}

function roundedBoatHull(color) {
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 20, 14),
    standard(color, 0.6));
  hull.scale.set(5.6, 1.5, 2.1);
  hull.position.y = 0.35;
  hull.castShadow = true;
  return hull;
}

// ---------------------------------------------------------------- main build
export function createPasarMalamTrack(scene, variant = 'pasar') {
  const dermaga = variant === 'dermaga';
  animatedSmoke.length = 0;
  animatedFireworks.length = 0;
  lighthouseBeam = null;
  const rng = mulberry32(dermaga ? 20261224 : 20261222);
  const { sun } = buildSkyAndLights(scene, variant);
  const colliders = [];

  // Circuit centreline: start straight on the south side heading east.
  // Pasar Malam loops past the ferris wheel; Dermaga Senja is a tighter
  // harbour loop with a sharper east hairpin and a longer north run.
  const controlPoints = (dermaga
    ? [
      [10, 70], [52, 64], [86, 40], [94, 2], [70, -34], [30, -54],
      [-12, -38], [-48, -58], [-84, -34], [-90, 4], [-70, 40], [-36, 60], [-12, 68],
    ]
    : [
      [10, 70], [48, 66], [80, 48], [90, 12], [72, -28], [38, -48],
      [0, -40], [-38, -56], [-76, -38], [-90, 2], [-72, 38], [-38, 60], [-12, 68],
    ]).map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.5);
  const samples = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    samples.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, nx: -t.z, nz: t.x });
  }
  const startIndex = 0;
  const half = TRACK_WIDTH / 2;

  // Shortcut alley: chord cutting the west bend.
  const shortcut = { ax: -88, az: 6, bx: -48, bz: 54 };
  shortcut.dx = shortcut.bx - shortcut.ax;
  shortcut.dz = shortcut.bz - shortcut.az;
  shortcut.len = Math.hypot(shortcut.dx, shortcut.dz);
  shortcut.ux = shortcut.dx / shortcut.len;
  shortcut.uz = shortcut.dz / shortcut.len;
  shortcut.nx = -shortcut.uz;
  shortcut.nz = shortcut.ux;
  shortcut.width = 6.6;

  const distToTrack = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 4) {
      const s = samples[i];
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const distToShortcut = (x, z) => {
    const t = Math.max(0, Math.min(1,
      ((x - shortcut.ax) * shortcut.dx + (z - shortcut.az) * shortcut.dz) / (shortcut.len ** 2)));
    const px = shortcut.ax + shortcut.dx * t;
    const pz = shortcut.az + shortcut.dz * t;
    return Math.hypot(x - px, z - pz);
  };

  // Ground: warm grass/dirt disc fading into the dusk fog. On Dermaga
  // Senja the land is a sandy harbour island ringed by teal dusk water.
  if (dermaga) {
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(620, 48),
      new THREE.MeshStandardMaterial({
        color: 0x2a7d94, roughness: 0.28, metalness: 0.25,
        emissive: 0x175263, emissiveIntensity: 0.55,
      }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.22;
    scene.add(water);
    // Sunset glitter path on the water toward the sun.
    const glitter = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 340),
      new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0xff9a5c, transparent: true, opacity: 0.30,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    glitter.rotation.x = -Math.PI / 2;
    glitter.rotation.z = 0.9;
    glitter.position.set(-150, -0.16, -95);
    glitter.renderOrder = 1;
    scene.add(glitter);
  }
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(dermaga ? 215 : 560, 48),
    new THREE.MeshStandardMaterial({
      map: groundTexture(),
      color: dermaga ? 0xffe6bd : 0xffffff, roughness: 1,
    }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  scene.add(ground);
  // Packed-dirt market plaza inside the loop (wooden dock deck on Dermaga).
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(58, 40),
    dermaga
      ? new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xd8b384, roughness: 0.95 })
      : standard(0xab8256, 1));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(6, -0.03, 6);
  plaza.scale.set(1.25, 0.95, 1);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Track ribbons: dirt shoulder, softer red-cream curbs, asphalt.
  const shoulder = new THREE.Mesh(
    ribbonGeometry(samples, -half - 3.4, half + 3.4, 0.0, 12),
    standard(dermaga ? 0xb08c5e : 0x96754e, 1));
  shoulder.receiveShadow = true;
  scene.add(shoulder);
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.7 });
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(
      ribbonGeometry(samples, side * half, side * (half + 1.25), 0.018, 3.2), curbMat);
    curb.receiveShadow = true;
    scene.add(curb);
  }
  const asphalt = new THREE.Mesh(
    ribbonGeometry(samples, -half, half, 0.045, 10),
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.52, metalness: 0.08 }));
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  // Shortcut alley surface + edge planks.
  const alley = new THREE.Group();
  const alleySurf = new THREE.Mesh(
    new THREE.PlaneGeometry(shortcut.width, shortcut.len + 10),
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.5, metalness: 0.08, color: 0xcfc4b2 }));
  alleySurf.material.map.repeat.set(1, 6);
  alleySurf.rotation.x = -Math.PI / 2;
  alleySurf.position.set((shortcut.ax + shortcut.bx) / 2, 0.05, (shortcut.az + shortcut.bz) / 2);
  alleySurf.rotation.z = Math.atan2(shortcut.ux, shortcut.uz) + Math.PI;
  alleySurf.receiveShadow = true;
  alley.add(alleySurf);
  // Glowing chevrons painted down the alley floor, pointing the fast way.
  const chevTex = chevronTexture();
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + i * 0.13;
    const chev = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: chevTex, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    chev.rotation.x = -Math.PI / 2;
    chev.rotation.z = Math.atan2(shortcut.ux, shortcut.uz) + Math.PI;
    chev.position.set(
      shortcut.ax + shortcut.dx * t, 0.09,
      shortcut.az + shortcut.dz * t);
    chev.renderOrder = 3;
    alley.add(chev);
  }
  scene.add(alley);

  const shared = {
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 }),
    woodDark: standard(0x7d5834, 0.9),
    pole: standard(0x8a653e, 0.85),
    crate: new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xf0d2a4, roughness: 0.95 }),
    lantern: new THREE.MeshStandardMaterial({
      color: 0xffc06a, emissive: 0xff9a3c, emissiveIntensity: 2.6, roughness: 0.4,
    }),
  };

  // ---- start/finish: checker line + FINISH gantry -----------------------
  const s0 = samples[startIndex];
  const startAngle = Math.atan2(s0.tx, s0.tz);
  const checker = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_WIDTH, 2.6),
    new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.45 }));
  checker.material.map.repeat.set(3, 1);
  checker.rotation.x = -Math.PI / 2;
  checker.rotation.z = startAngle + Math.PI / 2;
  checker.position.set(s0.x, 0.07, s0.z);
  checker.receiveShadow = true;
  scene.add(checker);

  const gantry = new THREE.Group();
  gantry.position.set(s0.x, 0, s0.z);
  gantry.rotation.y = startAngle;
  const trussMat = standard(0x4a423c, 0.5, 0.6);
  for (const side of [-1, 1]) {
    const tx = side * (half + 2.4);
    for (const dz of [-0.8, 0.8]) {
      gantry.add(box(0.5, 9.2, 0.5, trussMat, tx, 4.6, dz));
    }
    for (let i = 0; i < 5; i++) {
      gantry.add(box(0.34, 0.34, 2.1, trussMat, tx, 1.1 + i * 1.9, 0));
    }
    gantry.add(box(2.4, 0.7, 2.6, standard(0x8a7a68, 0.9), tx, 0.35, 0));
    colliders.push({
      x: s0.x + s0.nx * tx, z: s0.z + s0.nz * tx, r: 1.6,
    });
  }
  gantry.add(box((half + 2.4) * 2, 0.45, 0.45, trussMat, 0, 9.3, -0.8));
  gantry.add(box((half + 2.4) * 2, 0.45, 0.45, trussMat, 0, 9.3, 0.8));
  const bannerTex = finishBannerTexture();
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex, roughness: 0.6,
    emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: 0.52,
  });
  for (const flip of [0, Math.PI]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 3.05), bannerMat);
    banner.position.set(0, 7.55, flip === 0 ? -0.85 : 0.85);
    banner.rotation.y = flip === 0 ? Math.PI : 0;
    banner.castShadow = true;
    gantry.add(banner);
  }
  const gantrySignTex = signTexture(
    dermaga ? 'DERMAGA SENJA' : 'PASAR MALAM GP', '#57120c', '#ffd98a');
  const gantrySign = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 1.7),
    new THREE.MeshStandardMaterial({
      map: gantrySignTex, roughness: 0.65,
      emissive: 0xffffff, emissiveMap: gantrySignTex, emissiveIntensity: 0.4,
    }));
  gantrySign.position.set(0, 5.02, -0.85);
  gantrySign.rotation.y = Math.PI;
  gantry.add(gantrySign);
  const gantrySignBack = gantrySign.clone();
  gantrySignBack.rotation.y = 0;
  gantrySignBack.position.z = 0.85;
  gantry.add(gantrySignBack);
  // Checkered flags on the gantry corners.
  const flagTex = checkerTexture();
  for (const side of [-1, 1]) {
    const pole = cylinder(0.05, 0.05, 2.6, trussMat, side * (half + 2.4), 10.6, 0, 6);
    gantry.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05),
      new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(side * (half + 2.4) + 0.88, 11.35, 0);
    gantry.add(flag);
  }
  scene.add(gantry);

  // ---- warung stalls around the circuit ---------------------------------
  const stallSpots = [];
  const tryPlaceStall = (x, z, faceAngle) => {
    if (distToTrack(x, z) < 11.6) return false;
    if (distToShortcut(x, z) < 9.5) return false;
    if (Math.hypot(x - 30, z - 6) < 26) return false; // ferris clearing
    for (const s of stallSpots) if (Math.hypot(s.x - x, s.z - z) < 9.0) return false;
    stallSpots.push({ x, z });
    const defs = dermaga ? DERMAGA_STALL_DEFS : STALL_DEFS;
    const def = defs[Math.floor(rng() * defs.length)];
    const stall = buildWarung(def, rng, shared);
    stall.position.set(x, 0, z);
    stall.rotation.y = faceAngle;
    scene.add(stall);
    colliders.push({ x, z, r: 3.6 });
    return true;
  };
  for (let i = 8; i < SAMPLE_COUNT; i += 17) {
    const s = samples[i];
    const side = Math.floor(i / 17) % 2 === 0 ? 1 : -1;
    for (const trySide of [side, -side]) {
      const offset = 13.6 + rng() * 3.2;
      const x = s.x + s.nx * trySide * offset;
      const z = s.z + s.nz * trySide * offset;
      const face = Math.atan2(s.x - x, s.z - z);
      if (tryPlaceStall(x, z, face)) break;
    }
  }
  // Extra stalls framing the start straight (set well back from the grid).
  for (const [x, z, face] of [
    [-26, 88, Math.PI], [2, 90, Math.PI], [30, 88, Math.PI],
    [56, 86, Math.PI], [76, 74, Math.PI + 0.5], [-48, 84, Math.PI],
    [-24, 46, 0], [4, 44, 0], [34, 45, 0], [-44, 48, 0.3], [58, 48, -0.3],
  ]) tryPlaceStall(x, z, face);

  // ---- shortcut alley dressing: stalls, crates, JALAN PINTAS arches -----
  const alleyDefs = dermaga ? DERMAGA_STALL_DEFS : STALL_DEFS;
  const alleyStallDefs = [alleyDefs[0], alleyDefs[3], alleyDefs[4], alleyDefs[1], alleyDefs[2], alleyDefs[5]];
  for (let i = 0; i < 6; i++) {
    const t = 0.12 + i * 0.16;
    const side = i % 2 === 0 ? 1 : -1;
    const cx = shortcut.ax + shortcut.dx * t + shortcut.nx * side * 7.6;
    const cz = shortcut.az + shortcut.dz * t + shortcut.nz * side * 7.6;
    const stall = buildWarung(alleyStallDefs[i], rng, shared);
    stall.position.set(cx, 0, cz);
    stall.rotation.y = Math.atan2(-shortcut.nx * side, -shortcut.nz * side);
    scene.add(stall);
    // Only collide where the stall is clear of the main circuit: the west
    // bend passes close behind the alley stalls, and a collider there would
    // intrude onto the racing line and wedge karts.
    if (distToTrack(cx, cz) > 11) colliders.push({ x: cx, z: cz, r: 3.2 });
    stallSpots.push({ x: cx, z: cz });
  }
  // Obstacle crates inside the alley: the risk that pays for the shortcut.
  const crateSpots = [[0.30, 1.6], [0.52, -1.7], [0.74, 1.5]];
  for (const [t, off] of crateSpots) {
    const cx = shortcut.ax + shortcut.dx * t + shortcut.nx * off;
    const cz = shortcut.az + shortcut.dz * t + shortcut.nz * off;
    const stack = new THREE.Group();
    stack.add(contactShadow(3.1, 3.1, 0.34));
    stack.add(box(1.5, 1.5, 1.5, shared.crate, 0, 0.75, 0));
    const top = box(1.15, 1.15, 1.15, shared.crate, 0.12, 2.05, -0.08);
    top.rotation.y = 0.4;
    stack.add(top);
    stack.position.set(cx, 0, cz);
    stack.rotation.y = rng() * 0.8;
    scene.add(stack);
    colliders.push({ x: cx, z: cz, r: 1.25 });
  }
  const shortcutSignTex = shortcutSignTexture();
  const shortcutSignMat = new THREE.MeshStandardMaterial({
    map: shortcutSignTex, roughness: 0.6,
    emissive: 0xffffff, emissiveMap: shortcutSignTex, emissiveIntensity: 0.42,
  });
  for (const t of [0.045, 0.46]) {
    const ax = shortcut.ax + shortcut.dx * t;
    const az = shortcut.az + shortcut.dz * t;
    const arch = new THREE.Group();
    arch.position.set(ax, 0, az);
    arch.rotation.y = Math.atan2(shortcut.ux, shortcut.uz);
    for (const side of [-1, 1]) {
      // Thin arch poles: no collider (see string-light poles).
      arch.add(cylinder(0.11, 0.13, 5.6, shared.pole, side * (shortcut.width / 2 + 0.7), 2.8, 0, 8));
    }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9), shortcutSignMat);
    board.position.y = 4.9;
    board.rotation.y = Math.PI; // face karts entering the alley
    board.castShadow = true;
    arch.add(board);
    const boardBack = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9), shortcutSignMat);
    boardBack.position.y = 4.9;
    boardBack.position.z = 0.09;
    arch.add(boardBack);
    arch.add(box(7.8, 0.18, 0.18, shared.pole, 0, 5.95, 0));
    for (let i = 0; i < 5; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), shared.lantern);
      bulb.position.set(-3 + i * 1.5, 5.72, 0);
      arch.add(bulb);
    }
    scene.add(arch);
  }

  // ---- landmark inside the loop: ferris wheel / lighthouse --------------
  const ferris = dermaga ? buildLighthouse(shared) : buildFerrisWheel(shared);
  ferris.group.position.set(30, 0, 6);
  ferris.group.rotation.y = 0.32;
  scene.add(ferris.group);
  colliders.push({ x: 30, z: 6, r: 9 });

  // ---- string lights + bunting ------------------------------------------
  const bulbPositions = [];
  const bulbColors = [];
  const wirePoints = [];
  const warmBulbs = [0xffd98a, 0xffb36b, 0xfff3d6, 0xff9a5c].map((c) => new THREE.Color(c));
  const lanternSpots = [];
  const buntingSpots = [];
  const addLightSpan = (a, b, sag, style = 'bulbs') => {
    // True catenary-ish sag: bulbs sit ON the black cable, hanging just a
    // socket below it, never floating free in the sky.
    const steps = 20;
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      if (prev) wirePoints.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
      if (i === 0 || i === steps) continue;
      if (style === 'lanterns' && i % 3 === 1) {
        lanternSpots.push([p.x, p.y - 0.42, p.z]);
      } else if (style === 'bunting' && i % 2 === 0) {
        buntingSpots.push([p.x, p.y - 0.3, p.z, Math.atan2(b.x - a.x, b.z - a.z)]);
      } else if (style === 'bulbs') {
        bulbPositions.push(p.x, p.y - 0.13, p.z);
        bulbColors.push(warmBulbs[Math.floor(rng() * warmBulbs.length)]);
      }
    }
  };
  // Spans across the start straight, alternating bulbs / lanterns / bunting.
  for (let i = 0; i < 11; i++) {
    const idx = (SAMPLE_COUNT - 105 + i * 20) % SAMPLE_COUNT;
    const s = samples[idx];
    const a = new THREE.Vector3(s.x + s.nx * (half + 5), 7.4, s.z + s.nz * (half + 5));
    const b = new THREE.Vector3(s.x - s.nx * (half + 5), 7.4, s.z - s.nz * (half + 5));
    addLightSpan(a, b, 1.5, i % 3 === 2 ? 'lanterns' : i % 3 === 1 ? 'bunting' : 'bulbs');
    for (const p of [a, b]) {
      // Thin poles get no collider: wedging on one in the runoff is worse
      // than clipping through it.
      const pole = cylinder(0.09, 0.12, 7.4, shared.pole, p.x, 3.7, p.z, 8);
      scene.add(pole);
    }
  }
  // More lantern/bunting spans across the rest of the circuit so the sky
  // over the track is never empty.
  for (let i = 0; i < 15; i++) {
    const idx = 60 + i * 44;
    const s = samples[idx % SAMPLE_COUNT];
    if (distToShortcut(s.x, s.z) < 16) continue;
    const a = new THREE.Vector3(s.x + s.nx * (half + 4.6), 7.1, s.z + s.nz * (half + 4.6));
    const b = new THREE.Vector3(s.x - s.nx * (half + 4.6), 7.1, s.z - s.nz * (half + 4.6));
    addLightSpan(a, b, 1.4, i % 2 ? 'lanterns' : 'bunting');
    for (const p of [a, b]) {
      scene.add(cylinder(0.09, 0.12, 7.1, shared.pole, p.x, 3.55, p.z, 8));
    }
  }
  // Spans across the shortcut alley.
  for (const [t, style] of [[0.16,'lanterns'],[0.32,'bunting'],[0.48,'bulbs'],[0.64,'lanterns'],[0.80,'bunting'],[0.92,'bulbs']]) {
    const cx = shortcut.ax + shortcut.dx * t;
    const cz = shortcut.az + shortcut.dz * t;
    addLightSpan(
      new THREE.Vector3(cx + shortcut.nx * 6.4, 6.4, cz + shortcut.nz * 6.4),
      new THREE.Vector3(cx - shortcut.nx * 6.4, 6.4, cz - shortcut.nz * 6.4), 1.1, style);
  }
  // Spans around the market plaza.
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2;
    const a2 = ((i + 1) / 8) * Math.PI * 2;
    addLightSpan(
      new THREE.Vector3(6 + Math.cos(a1) * 34, 8.2, 6 + Math.sin(a1) * 26),
      new THREE.Vector3(6 + Math.cos(a2) * 34, 8.2, 6 + Math.sin(a2) * 26), 2.0);
  }
  const bulbCount = bulbPositions.length / 3;
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.135, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbCount);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < bulbCount; i++) {
    m4.setPosition(bulbPositions[i * 3], bulbPositions[i * 3 + 1], bulbPositions[i * 3 + 2]);
    bulbs.setMatrixAt(i, m4);
    bulbs.setColorAt(i, bulbColors[i]);
  }
  scene.add(bulbs);
  scene.add(haloPoints(bulbPositions, 0.55, 0.16));
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
  scene.add(new THREE.LineSegments(wireGeo,
    new THREE.LineBasicMaterial({ color: 0x140d08, transparent: true, opacity: 0.92 })));
  // Paper lanterns hanging across the track on their cables.
  const paperColors = [0xffb36b, 0xff8a6b, 0xffd98a, 0xff8ab0, 0x9ad8c8];
  const lanternMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.28, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    Math.max(1, lanternSpots.length));
  const lanternGlow = [];
  lanternSpots.forEach(([x, y, z], i) => {
    m4.makeScale(1, 1.22, 1);
    m4.setPosition(x, y, z);
    lanternMesh.setMatrixAt(i, m4);
    lanternMesh.setColorAt(i, new THREE.Color(paperColors[i % paperColors.length]));
    lanternGlow.push(x, y, z);
  });
  scene.add(lanternMesh);
  scene.add(haloPoints(lanternGlow, 1.35, 0.18));
  // Bunting triangles on their cables.
  const buntColors = [0xe02318, 0xffd23f, 0x2fbf71, 0x1e88e5, 0xff5da2, 0xff8a2a];
  const buntMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.44, 0.92, 3),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }),
    Math.max(1, buntingSpots.length));
  const buntQuat = new THREE.Quaternion();
  const buntEuler = new THREE.Euler();
  buntingSpots.forEach(([x, y, z, ang], i) => {
    buntEuler.set(Math.PI, ang + Math.PI / 2, 0);
    buntQuat.setFromEuler(buntEuler);
    m4.compose(new THREE.Vector3(x, y, z), buntQuat, new THREE.Vector3(1, 1, 0.16));
    buntMesh.setMatrixAt(i, m4);
    buntMesh.setColorAt(i, new THREE.Color(buntColors[i % buntColors.length]));
  });
  scene.add(buntMesh);

  // Warm point lights: start straight + shortcut mouth (perf-bounded).
  const addWarmLight = (x, y, z, intensity = 90, dist = 42) => {
    const light = new THREE.PointLight(0xffa050, intensity, dist, 1.9);
    light.position.set(x, y, z);
    scene.add(light);
  };
  addWarmLight(s0.x, 8, s0.z, 130, 52);
  addWarmLight(-18, 8, 66, 100, 46);
  addWarmLight(shortcut.ax + shortcut.dx * 0.25, 7, shortcut.az + shortcut.dz * 0.25, 80, 38);
  addWarmLight(shortcut.ax + shortcut.dx * 0.7, 7, shortcut.az + shortcut.dz * 0.7, 80, 38);
  addWarmLight(30, 10, 16, 110, 55);

  // Wet-asphalt light streaks: stretched additive glints under the string
  // lights and warung lamps, plus warm light pools spilling from each stall.
  const streakGroup = new THREE.Group();
  const addStreak = (x, z, heading, width, length, color, opacity) => {
    const mat = new THREE.MeshBasicMaterial({
      map: glowTexture(), color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
    streak.rotation.x = -Math.PI / 2;
    streak.rotation.z = heading;
    streak.position.set(x, 0.065, z);
    streak.renderOrder = 3;
    streakGroup.add(streak);
  };
  for (let i = 6; i < SAMPLE_COUNT; i += 22) {
    const s = samples[i];
    const lateral = (rng() - 0.5) * 9;
    const warm = rng() > 0.28;
    addStreak(
      s.x + s.nx * lateral, s.z + s.nz * lateral,
      Math.atan2(s.tx, s.tz),
      0.9 + rng() * 1.1, 8 + rng() * 8,
      warm ? 0xff8f42 : 0x8fb4e0,
      warm ? 0.1 + rng() * 0.08 : 0.06 + rng() * 0.04);
  }
  for (let i = 0; i < 9; i++) {
    const t = 0.06 + i * 0.11;
    const lateral = (rng() - 0.5) * 3.6;
    addStreak(
      shortcut.ax + shortcut.dx * t + shortcut.nx * lateral,
      shortcut.az + shortcut.dz * t + shortcut.nz * lateral,
      Math.atan2(shortcut.ux, shortcut.uz),
      0.8 + rng() * 0.9, 7 + rng() * 6, 0xffa050, 0.16 + rng() * 0.1);
  }
  for (const spot of stallSpots) {
    addStreak(spot.x, spot.z, rng() * Math.PI, 10.5, 8.5, 0xff8f42, 0.08);
  }
  scene.add(streakGroup);

  // ---- lamp posts, tire stacks ------------------------------------------
  const lampGlowSpots = [];
  for (let i = 24; i < SAMPLE_COUNT; i += 40) {
    const s = samples[i];
    const side = Math.floor(i / 40) % 2 === 0 ? 1 : -1;
    const x = s.x + s.nx * side * (half + 3.2);
    const z = s.z + s.nz * side * (half + 3.2);
    if (distToShortcut(x, z) < 6) continue;
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    lamp.rotation.y = Math.atan2(-s.nx * side, -s.nz * side);
    lamp.add(cylinder(0.09, 0.13, 6.4, standard(0x3f4a44, 0.6, 0.4), 0, 3.2, 0, 8));
    const arm = cylinder(0.06, 0.06, 2.2, standard(0x3f4a44, 0.6, 0.4), 0, 6.35, 1.0, 6);
    arm.rotation.x = Math.PI / 2 - 0.12;
    lamp.add(arm);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), shared.lantern);
    head.position.set(0, 6.25, 2.05);
    lamp.add(head);
    scene.add(lamp);
    const lampAngle = lamp.rotation.y;
    lampGlowSpots.push(
      x + Math.sin(lampAngle) * 2.05, 6.25, z + Math.cos(lampAngle) * 2.05);
  }
  scene.add(haloPoints(lampGlowSpots, 2.1, 0.34));
  const tireMats = [standard(0xd84a34, 0.9), standard(0xfff6e2, 0.9)];
  for (let i = 0; i < SAMPLE_COUNT; i += 34) {
    const s = samples[i];
    const ahead = samples[(i + 26) % SAMPLE_COUNT];
    const turn = s.tx * ahead.tz - s.tz * ahead.tx;
    if (Math.abs(turn) < 0.16) continue;
    const side = turn > 0 ? -1 : 1;
    const x = s.x + s.nx * side * (half + 2.6);
    const z = s.z + s.nz * side * (half + 2.6);
    if (distToShortcut(x, z) < 6) continue;
    for (let k = 0; k < 3; k++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.24, 10, 20), tireMats[k % 2]);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(x, 0.26 + k * 0.47, z);
      tire.castShadow = true;
      scene.add(tire);
    }
    colliders.push({ x, z, r: 0.95 });
  }

  // ---- crowd behind bamboo barriers, fences, carts, bushes --------------
  // Low bamboo fence runs along the outside of the start straight and a
  // few corners; visitor silhouettes stand behind it watching the race.
  const bambooMat = standard(0xd2b276, 0.9);
  const fencePostGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.05, 7);
  const fencePosts = [];
  const crowdSpots = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 7) {
    const s = samples[i];
    const onStartStraight = i > SAMPLE_COUNT - 130 || i < 70;
    if (!onStartStraight && i % 21 !== 0) continue;
    for (const side of onStartStraight ? [-1, 1] : [i % 42 === 0 ? 1 : -1]) {
      const fx = s.x + s.nx * side * (half + 3.1);
      const fz = s.z + s.nz * side * (half + 3.1);
      if (distToShortcut(fx, fz) < 5.5) continue;
      fencePosts.push([fx, fz]);
      if ((onStartStraight ? i % 7 === 0 : i % 21 === 0) && rng() > 0.12) {
        crowdSpots.push({
          x: s.x + s.nx * side * (half + 4.6) + (rng() - 0.5) * 2,
          z: s.z + s.nz * side * (half + 4.6) + (rng() - 0.5) * 2,
          face: Math.atan2(-s.nx * side, -s.nz * side),
        });
      }
    }
  }
  const fenceMesh = new THREE.InstancedMesh(fencePostGeo, bambooMat, Math.max(1, fencePosts.length));
  fencePosts.forEach(([x, z], i) => {
    m4.identity();
    m4.setPosition(x, 0.52, z);
    fenceMesh.setMatrixAt(i, m4);
  });
  fenceMesh.castShadow = true;
  scene.add(fenceMesh);
  // Two horizontal bamboo rails following the fence line (start straight).
  for (const side of [-1, 1]) {
    for (const railY of [0.55, 0.95]) {
      const railPts = [];
      for (let i = SAMPLE_COUNT - 126; i < SAMPLE_COUNT + 66; i += 6) {
        const s = samples[((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
        railPts.push(new THREE.Vector3(
          s.x + s.nx * side * (half + 3.1), railY, s.z + s.nz * side * (half + 3.1)));
      }
      const railGeo = new THREE.BufferGeometry().setFromPoints(railPts);
      scene.add(new THREE.Line(railGeo,
        new THREE.LineBasicMaterial({ color: 0x9a7c48, transparent: true, opacity: 0.95 })));
    }
  }
  const crowdColors = [0xe02318, 0x1e88e5, 0xffa726, 0x2fbf71, 0xff5da2, 0xfff3d6, 0x7c5cff, 0x14c8b8];
  const skinTones = [0xc98a5e, 0xa87048, 0xe0aa7a];
  for (const spot of crowdSpots) {
    const person = new THREE.Group();
    const h = 1.55 + rng() * 0.35;
    const shirt = crowdColors[Math.floor(rng() * crowdColors.length)];
    const pants = crowdColors[Math.floor(rng() * crowdColors.length)];
    for (const lx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, h * 0.34, 5, 8),
        standard(pants, 0.9));
      leg.position.set(lx, h * 0.26, 0);
      person.add(leg);
    }
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, h * 0.34, 6, 10),
      standard(shirt, 0.9));
    body.position.y = h * 0.68;
    body.castShadow = true;
    person.add(body);
    for (const ax of [-0.30, 0.30]) {
      if (ax > 0 && rng() > 0.45) continue; // waving arm added below
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, h * 0.3, 5, 8),
        standard(shirt, 0.9));
      arm.position.set(ax, h * 0.66, 0);
      arm.rotation.z = ax > 0 ? -0.35 : 0.35;
      person.add(arm);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10),
      standard(skinTones[Math.floor(rng() * skinTones.length)], 0.8));
    head.position.y = h + 0.04;
    person.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      standard(crowdColors[Math.floor(rng() * crowdColors.length)], 0.85));
    cap.position.y = h + 0.12;
    person.add(cap);
    if (rng() > 0.45) { // one waving arm
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.42, 5, 8),
        standard(shirt, 0.9));
      arm.position.set(0.34, h * 0.86, 0);
      arm.rotation.z = -2.4 + rng() * 0.5;
      person.add(arm);
    }
    person.position.set(spot.x, 0, spot.z);
    person.rotation.y = spot.face + (rng() - 0.5) * 0.4;
    scene.add(person);
  }
  // Gerobak food carts + crate/barrel clusters filling empty ground.
  for (let i = 0; i < 17; i++) {
    const idx = 34 + i * 42;
    const s = samples[idx % SAMPLE_COUNT];
    const side = i % 2 ? 1 : -1;
    const gx = s.x + s.nx * side * (half + 7.5 + rng() * 3);
    const gz = s.z + s.nz * side * (half + 7.5 + rng() * 3);
    if (distToShortcut(gx, gz) < 8 || Math.hypot(gx - 30, gz - 6) < 20) continue;
    const cart = new THREE.Group();
    cart.add(box(2.4, 1.0, 1.3, shared.wood, 0, 1.05, 0));
    cart.add(box(2.6, 0.1, 1.5, shared.woodDark, 0, 1.6, 0));
    for (const wx of [-0.85, 0.85]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 18),
        standard(0x4a3420, 0.9));
      wheel.position.set(wx, 0.42, 0.72);
      cart.add(wheel);
    }
    for (const px of [-1.05, 1.05]) {
      cart.add(cylinder(0.045, 0.045, 1.5, shared.pole, px, 2.3, 0, 6));
    }
    const cartCanopy = box(2.9, 0.08, 1.9,
      new THREE.MeshStandardMaterial({
        map: stripedCanopyTexture('#a63d2a', '#f2e3c2'), roughness: 0.85,
      }), 0, 3.08, 0);
    cartCanopy.rotation.z = 0.06;
    cart.add(cartCanopy);
    const cartLamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), shared.lantern);
    cartLamp.scale.y = 1.2;
    cartLamp.position.set(0, 2.62, 0.55);
    cart.add(cartLamp);
    for (let j = 0; j < 4; j++) {
      const jar = cylinder(0.17, 0.15, 0.42,
        standard(FRUIT_COLORS[j % FRUIT_COLORS.length], 0.5), -0.8 + j * 0.53, 1.86, 0, 10);
      cart.add(jar);
    }
    cart.add(contactShadow(4.4, 3.6, 0.34));
    cart.position.set(gx, 0, gz);
    cart.rotation.y = Math.atan2(s.x - gx, s.z - gz);
    scene.add(cart);
    colliders.push({ x: gx, z: gz, r: 1.7 });
  }
  // Bushes and grass tufts scattered off the racing surface.
  const bushMats = [0x64964e, 0x74a856, 0x54824a].map((c) => standard(c, 0.95));
  let bushesPlaced = 0;
  for (let attempt = 0; attempt < 420 && bushesPlaced < 115; attempt++) {
    const x = (rng() - 0.5) * 300;
    const z = (rng() - 0.5) * 280 + 4;
    if (distToTrack(x, z) < 12.5 || distToShortcut(x, z) < 8) continue;
    const bush = new THREE.Group();
    const blobs = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < blobs; i++) {
      const r = 0.55 + rng() * 0.75;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9),
        bushMats[Math.floor(rng() * bushMats.length)]);
      blob.position.set((rng() - 0.5) * 1.1, r * 0.62, (rng() - 0.5) * 1.1);
      blob.scale.y = 0.72;
      blob.castShadow = true;
      bush.add(blob);
    }
    bush.position.set(x, 0, z);
    scene.add(bush);
    bushesPlaced++;
  }

  // ---- trees, houses, mountains, clouds ---------------------------------
  const trunkMat = standard(0x7d5c3e, 0.95);
  const leafMats = [0x74a254, 0x84b25c, 0x679856, 0x92b864].map((c) => standard(c, 0.95));
  let treesPlaced = 0;
  for (let attempt = 0; attempt < 640 && treesPlaced < 74; attempt++) {
    const x = (rng() - 0.5) * 330;
    const z = (rng() - 0.5) * 300 + 4;
    if (distToTrack(x, z) < 15 || distToShortcut(x, z) < 11) continue;
    if (Math.hypot(x - 30, z - 6) < 25) continue;
    const tree = new THREE.Group();
    const kind = rng();
    if (kind < 0.38) {
      // Palm: leaning segmented trunk, drooping frond crown, coconuts.
      const lean = (rng() - 0.5) * 0.35;
      let px = 0, py = 0;
      for (let seg = 0; seg < 5; seg++) {
        const segMesh = cylinder(0.17 - seg * 0.018, 0.21 - seg * 0.018, 1.5, trunkMat,
          px, py + 0.75, 0, 8);
        segMesh.rotation.z = lean;
        tree.add(segMesh);
        px += Math.sin(lean) * 1.5;
        py += Math.cos(lean) * 1.45;
      }
      const frondMat = leafMats[Math.floor(rng() * leafMats.length)];
      for (let i = 0; i < 11; i++) {
        const ang = (i / 11) * Math.PI * 2 + rng() * 0.3;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.58, 3.3, 6), frondMat);
        frond.scale.set(1, 1, 0.22);
        frond.position.set(px + Math.cos(ang) * 1.4, py + 0.62, Math.sin(ang) * 1.4);
        frond.rotation.z = Math.cos(ang) * 1.95;
        frond.rotation.x = -Math.sin(ang) * 1.95;
        frond.castShadow = true;
        tree.add(frond);
      }
      for (let i = 0; i < 3; i++) {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), standard(0x7a5a30, 0.9));
        nut.position.set(px + (rng() - 0.5) * 0.6, py - 0.15, (rng() - 0.5) * 0.6);
        tree.add(nut);
      }
    } else if (kind < 0.68) {
      // Banyan: thick trunk, wide layered canopy, hanging aerial roots.
      const h = 3.2 + rng() * 1.6;
      tree.add(cylinder(0.42, 0.62, h, trunkMat, 0, h / 2, 0, 10));
      for (let layer = 0; layer < 3; layer++) {
        const r = 3.1 - layer * 0.75 + rng() * 0.5;
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 11),
          leafMats[Math.floor(rng() * leafMats.length)]);
        canopy.position.set((rng() - 0.5) * 1.2, h + 0.8 + layer * 0.85, (rng() - 0.5) * 1.2);
        canopy.scale.y = 0.42;
        canopy.castShadow = true;
        tree.add(canopy);
      }
      for (let i = 0; i < 6; i++) {
        const ang = rng() * Math.PI * 2;
        const root = cylinder(0.035, 0.05, h * 0.8, trunkMat,
          Math.cos(ang) * (1.6 + rng()), h * 0.55, Math.sin(ang) * (1.6 + rng()), 5);
        tree.add(root);
      }
    } else {
      // Layered tropical tree: offset flattened canopy tiers, varied greens.
      const h = 3.4 + rng() * 2.4;
      tree.add(cylinder(0.2, 0.36, h, trunkMat, 0, h / 2, 0, 8));
      const tiers = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < tiers; i++) {
        const r = 2.3 - i * 0.42 + rng() * 0.5;
        const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 15, 11),
          leafMats[Math.floor(rng() * leafMats.length)]);
        blob.position.set((rng() - 0.5) * 1.7, h + 0.5 + i * 0.95, (rng() - 0.5) * 1.7);
        blob.scale.y = 0.58;
        blob.castShadow = true;
        tree.add(blob);
      }
    }
    tree.position.set(x, 0, z);
    tree.rotation.y = rng() * Math.PI * 2;
    const treeScale = 0.9 + rng() * 0.45;
    tree.scale.setScalar(treeScale);
    scene.add(tree);
    if (distToTrack(x, z) < 22) colliders.push({ x, z, r: 0.8 });
    treesPlaced++;
  }
  const houseWalls = [0xe8d8b8, 0xdcc4a0, 0xcfe0d8, 0xe8c8b0, 0xd8d0e0];
  const houseRoofs = [0xa63d2a, 0x8a4a30, 0x6b5a48, 0xb25a30];
  let housesPlaced = 0;
  for (let attempt = 0; attempt < 300 && housesPlaced < (dermaga ? 0 : 20); attempt++) {
    const ang = rng() * Math.PI * 2;
    const rad = 138 + rng() * 70;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad * 0.88 + 4;
    if (distToTrack(x, z) < 34) continue;
    const house = new THREE.Group();
    const w = 9 + rng() * 7, d = 8 + rng() * 5, h = 5 + rng() * 3.5;
    const walls = box(w, h, d, standard(houseWalls[Math.floor(rng() * houseWalls.length)], 0.95), 0, h / 2, 0);
    walls.castShadow = false;
    house.add(walls);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.4 + rng() * 1.6, 4),
      standard(houseRoofs[Math.floor(rng() * houseRoofs.length)], 0.9));
    roof.position.y = h + 1.8;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    house.add(roof);
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xffd98a, emissive: 0xffa050, emissiveIntensity: 2.0,
    });
    for (let i = 0; i < 4; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), winMat);
      win.position.set(-w / 2 + 1.8 + i * (w - 3.6) / 3, h * 0.55, d / 2 + 0.03);
      house.add(win);
    }
    house.position.set(x, 0, z);
    house.rotation.y = Math.atan2(-x, -z) + (rng() - 0.5) * 0.5;
    scene.add(house);
    housesPlaced++;
  }
  // Dermaga Senja: moored boats with lantern strings on the water, plus
  // wooden pier decks reaching out from the shore.
  if (dermaga) {
    const hullColors = [0x1f6b7a, 0xb23a2a, 0xe8a13a, 0x2e8b57, 0x1f6fb2, 0xd6538c];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + rng() * 0.3;
      const rad = 150 + rng() * 85;
      const boat = buildBoat(rng, hullColors[i % hullColors.length]);
      boat.position.set(Math.cos(ang) * rad, -0.1, Math.sin(ang) * rad * 0.9 + 4);
      const boatScale = 1.5 + rng() * 1.1;
      boat.scale.setScalar(boatScale);
      scene.add(boat);
    }
    // Hero boats close to the east bend so the harbour reads in frame.
    for (const [bx, bz, bs] of [[148, -28, 2.3], [162, 38, 2.6], [138, -78, 2.0], [-150, 60, 2.2]]) {
      const boat = buildBoat(rng, hullColors[Math.floor(rng() * hullColors.length)]);
      boat.position.set(bx, -0.1, bz);
      boat.scale.setScalar(bs);
      scene.add(boat);
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const pier = new THREE.Group();
      const deck = box(4.2, 0.35, 26, shared.wood, 0, 0.55, 0);
      pier.add(deck);
      for (let p = 0; p < 7; p++) {
        for (const px of [-1.8, 1.8]) {
          pier.add(cylinder(0.16, 0.16, 1.6, shared.pole, px, 0, -11 + p * 3.7, 7));
        }
      }
      const pierLamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), shared.lantern);
      pierLamp.position.set(0, 3.4, -12);
      pier.add(pierLamp);
      pier.add(cylinder(0.08, 0.1, 3.4, shared.pole, 0, 1.7, -12, 7));
      pier.position.set(Math.cos(ang) * 128, 0, Math.sin(ang) * 118 + 4);
      pier.rotation.y = -ang + Math.PI / 2;
      scene.add(pier);
    }
  }
  // Rounded green mountains on the horizon.
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + rng() * 0.3;
    const rad = 400 + rng() * 130;
    const h = 40 + rng() * 44;
    const mountain = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      standard(i % 2 ? 0x6d8a80 : 0x5f7f84, 1));
    mountain.scale.set(95 + rng() * 70, h, 80 + rng() * 50);
    mountain.position.set(Math.cos(ang) * rad, -h * 0.32, Math.sin(ang) * rad);
    scene.add(mountain);
  }
  // Flat layered dusk clouds.
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xe4bcc4, roughness: 1, emissive: 0xb45a48, emissiveIntensity: 0.18,
    transparent: true, opacity: 0.30,
  });
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(rng() * 4);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(6 + rng() * 8, 14, 10), cloudMat);
      puff.position.set(j * 6 - puffs * 3 + rng() * 3, rng() * 2.0, (rng() - 0.5) * 6);
      puff.scale.y = 0.22;
      cloud.add(puff);
    }
    const ang = rng() * Math.PI * 2;
    const rad = 210 + rng() * 190;
    cloud.position.set(Math.cos(ang) * rad, 78 + rng() * 46, Math.sin(ang) * rad);
    clouds.add(cloud);
  }
  scene.add(clouds);

  // ---- fireworks over the dusk sky ---------------------------------------
  const fireworkPalettes = [
    [0xffd98a, 0xff9a5c, 0xfff3d6],
    [0xff8ab0, 0xd6538c, 0xffe0ec],
    [0x7ec8f0, 0x9ad8c8, 0xfff3d6],
    [0xf2c14e, 0xc1271b, 0xffd98a],
  ];
  const fireworkCentres = [
    [-55, 58, -105], [70, 66, -85], [5, 76, -140], [-115, 54, 25], [125, 60, 45], [45, 52, 130],
    [-30, 68, -70], [95, 58, -30],
  ];
  fireworkCentres.forEach(([cx, cy, cz], burstIndex) => {
    const count = 165;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = fireworkPalettes[burstIndex % fireworkPalettes.length]
      .map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const r = 11 + rng() * 8;
      positions[i * 3] = cx + Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = cy + Math.cos(phi) * r * 0.82;
      positions[i * 3 + 2] = cz + Math.sin(phi) * Math.sin(theta) * r;
      const col = palette[i % palette.length];
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.7, vertexColors: true, transparent: true, opacity: 0.95,
      map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false,
      sizeAttenuation: true,
    }));
    points.renderOrder = 4;
    scene.add(points);
    animatedFireworks.push({ points, phase: burstIndex * 1.7 });
  });

  // ---- item box spots ----------------------------------------------------
  // Rows sit well into the lap, never in front of the start grid.
  const itemBoxSpots = [];
  for (const frac of [0.16, 0.32, 0.48, 0.64, 0.80]) {
    const idx = Math.floor(frac * SAMPLE_COUNT);
    const s = samples[idx];
    for (const off of [-4.2, 0, 4.2]) {
      itemBoxSpots.push({ x: s.x + s.nx * off, z: s.z + s.nz * off });
    }
  }
  for (const t of [0.36, 0.62]) {
    itemBoxSpots.push({
      x: shortcut.ax + shortcut.dx * t,
      z: shortcut.az + shortcut.dz * t,
    });
  }

  let ferrisAngle = 0.6;
  function updateTrackAnimation(time, dt) {
    ferrisAngle += dt * 0.11;
    if (ferris.wheel) {
      ferris.wheel.rotation.z = ferrisAngle;
      for (const cabin of ferris.cabins) cabin.rotation.z = -ferrisAngle;
    }
    if (lighthouseBeam) lighthouseBeam.rotation.y = time * 0.35;
    clouds.position.x = Math.sin(time * 0.008) * 14;
    shared.lantern.emissiveIntensity = 2.55 + Math.sin(time * 7.3) * 0.22;
    // Cooking smoke rises, expands and fades in a slow loop.
    for (const smoke of animatedSmoke) {
      const cycle = (time * 0.14 + smoke.rise + smoke.phase * 0.05) % 1;
      smoke.puff.position.y = smoke.baseY + cycle * 2.6;
      smoke.puff.position.x = 1.1 + cycle * 0.9;
      const s = 0.8 + cycle * 1.5;
      smoke.puff.scale.set(s, s * 0.72, s);
      smoke.puff.material.opacity = 0.20 * (1 - cycle);
    }
    // Fireworks twinkle in staggered bursts.
    for (const burst of animatedFireworks) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 1.6 + burst.phase);
      burst.points.material.opacity = 0.35 + pulse * 0.6;
      burst.points.material.size = 1.35 + pulse * 0.65;
    }
  }

  // Shadow camera follows the action so shadows stay crisp everywhere.
  function followSunShadow(x, z) {
    sun.position.set(x - 150, 78, z - 92);
    sun.target.position.set(x, 0, z);
  }

  return {
    variant,
    samples, sampleCount: SAMPLE_COUNT, startIndex, trackWidth: TRACK_WIDTH,
    shortcut, colliders, itemBoxSpots, distToTrack, distToShortcut,
    updateTrackAnimation, followSunShadow,
  };
}

// Nearest centreline sample, searched in a window around the kart's last
// index so the shortcut chord still advances progress along the bend it cuts.
export function nearestSampleIndex(samples, x, z, hint) {
  const n = samples.length;
  let best = hint, bestDist = Infinity;
  for (let k = -26; k <= 70; k++) {
    const i = ((hint + k) % n + n) % n;
    const s = samples[i];
    const d = (s.x - x) ** 2 + (s.z - z) ** 2;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

export function samplePose(samples, index, lateralOffset = 0) {
  const n = samples.length;
  const s = samples[((index % n) + n) % n];
  return {
    x: s.x + s.nx * lateralOffset,
    z: s.z + s.nz * lateralOffset,
    heading: Math.atan2(s.tx, s.tz),
    tx: s.tx, tz: s.tz, nx: s.nx, nz: s.nz,
  };
}
