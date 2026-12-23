// hud.js — DOM heads-up display for PASAR MALAM GP: lap counter, race position,
// the live rival tower (nearest kart ahead / player / nearest kart behind
// with real time gaps), race clock + best lap, item slot, speedometer and
// the minimap with kart dots.

const el = (id) => document.getElementById(id);

const ITEM_FACE = {
  turbo:  { icon: '🌶️', name: 'CABAI TURBO' },
  shield: { icon: '☂️', name: 'PAYUNG SHIELD' },
  oil:    { icon: '🛢️', name: 'MINYAK' },
  rocket: { icon: '🧨', name: 'PETASAN ROKET' },
  magnet: { icon: '🧲', name: 'KETUPAT MAGNET' },
  smoke:  { icon: '💨', name: 'SAMBAL ASAP' },
};

export function formatRaceTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export class RaceHud {
  constructor(trackSamples, shortcut = null) {
    this.root = el('hud');
    this.lap = el('hud-lap');
    this.pos = el('hud-pos');
    this.topLeft = el('hud-top-left');
    this.rivalsBox = el('hud-rivals');
    this.rivalRows = {
      ahead: el('hud-rival-ahead'),
      me: el('hud-rival-me'),
      behind: el('hud-rival-behind'),
    };
    this.modeChip = el('hud-mode');
    this.time = el('hud-time');
    this.best = el('hud-best');
    this.itemBox = el('hud-item');
    this.itemIcon = el('hud-item-icon');
    this.itemName = el('hud-item-name');
    this.speed = el('hud-speed-value');
    this.speedo = el('hud-speedo');
    this.speedoCtx = this.speedo.getContext('2d');
    this.needleKmh = 0;      // smoothed needle position (spring-damped)
    this.needleVel = 0;
    this.center = el('hud-center');
    this.wrongWay = el('hud-wrongway');
    this.toast = el('hud-toast');
    this.toastTimer = 0;
    this.minimap = el('hud-minimap').getContext('2d');
    // Pre-project the track outline into minimap space once.
    const xs = trackSamples.map((p) => p.x);
    const zs = trackSamples.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const w = 168, h = 124, pad = 12;
    const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
    const ox = (w - (maxX - minX) * scale) / 2;
    const oz = (h - (maxZ - minZ) * scale) / 2;
    this.mapPoint = (x, z) => [ox + (x - minX) * scale, oz + (z - minZ) * scale];
    this.mapOutline = trackSamples.filter((_, i) => i % 6 === 0)
      .map((p) => this.mapPoint(p.x, p.z));
    // The JALAN PINTAS chord, drawn dashed gold on the minimap.
    this.mapShortcut = shortcut
      ? [this.mapPoint(shortcut.ax, shortcut.az), this.mapPoint(shortcut.bx, shortcut.bz)]
      : null;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  setCenterText(text) { this.center.textContent = text; }

  showToast(text, seconds = 2.2) {
    this.toast.textContent = text;
    this.toast.classList.remove('hidden');
    this.toastTimer = seconds;
  }

  // One tower row: position + name on the left, signed gap on the right.
  // The kart ahead shows a negative gap (the deficit to close), the kart
  // behind a positive one (the cushion in hand); the dot carries the
  // rival kart's body colour so the row matches the kart on track.
  fillRivalRow(row, info, sign) {
    const dot = row.querySelector('.hud-rival-dot');
    const name = row.querySelector('.hud-rival-name');
    const gap = row.querySelector('.hud-rival-gap');
    if (!info) {
      dot.style.background = 'rgba(255,247,234,0.25)';
      name.textContent = sign < 0 ? '— MEMIMPIN' : '— PALING BELAKANG';
      gap.textContent = '—';
      return;
    }
    dot.style.background = info.color;
    name.textContent = `${info.position}. ${info.name}`;
    gap.textContent = `${sign < 0 ? '−' : '+'}${info.gapSeconds.toFixed(2)}s`;
  }

  updateRivals(state) {
    // Time Trial has no rivals on track, so the tower folds away and the
    // panel shrinks back to lap + mode.
    const show = state.mode !== 'tt' && !!state.rivals;
    this.rivalsBox.classList.toggle('hidden', !show);
    if (!show) return;
    this.fillRivalRow(this.rivalRows.ahead, state.rivals.ahead, -1);
    const me = this.rivalRows.me;
    me.querySelector('.hud-rival-dot').style.background = state.rivals.me.color;
    me.querySelector('.hud-rival-name').textContent =
      `${state.rivals.me.position}. ${state.rivals.me.name}`;
    me.querySelector('.hud-rival-gap').textContent =
      `POS ${state.rivals.me.position}/8`;
    this.fillRivalRow(this.rivalRows.behind, state.rivals.behind, 1);
  }

  update(state, dt) {
    this.topLeft.classList.toggle('battle', state.mode === 'battle');
    if (state.mode === 'battle') {
      this.lap.textContent = `BALON ${state.balloons}/3`;
      this.pos.textContent = `SKOR ${state.score}/6`;
      this.time.textContent = formatRaceTime(Math.max(0, state.timeLeft ?? 0));
      this.best.textContent = 'PECAHKAN BALON RIVAL!';
    } else if (state.mode === 'tt') {
      this.lap.textContent = `LAP ${Math.min(state.lap, 3)}/3`;
      this.pos.textContent = state.ghostActive ? '👻 GHOST' : 'TIME TRIAL';
      this.time.textContent = formatRaceTime(state.raceTime);
      this.best.textContent = `BEST ${formatRaceTime(state.bestLap)}`;
    } else {
      this.lap.textContent = `LAP ${Math.min(state.lap, 3)}/3`;
      this.pos.textContent = `POS ${state.position}/8`;
      this.time.textContent = formatRaceTime(state.raceTime);
      this.best.textContent = `BEST ${formatRaceTime(state.bestLap)}`;
    }
    this.updateRivals(state);
    if (this.modeChip && state.modeLabel) {
      const label = `${state.modeLabel} · ${state.trackLabel} · ${state.kartLabel}`;
      if (this.modeChip.textContent !== label) this.modeChip.textContent = label;
    }
    const kmh = Math.abs(state.speedKmh);
    this.speed.textContent = String(Math.round(kmh));
    this.drawSpeedometer(kmh, dt);
    const face = state.heldItem ? ITEM_FACE[state.heldItem] : null;
    this.itemIcon.textContent = face ? face.icon : '?';
    this.itemName.textContent = face ? face.name : 'ITEM';
    this.itemBox.classList.toggle('ready', !!face);
    this.wrongWay.classList.toggle('hidden', !state.wrongWay);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.classList.add('hidden');
    }
    this.drawMinimap(state.kartDots);
  }

  // Real instrument dial: chrome bezel, charcoal face, 0-180 km/h ticks
  // with a red zone past 130, and a spring-damped needle that sweeps with
  // the kart's actual speed (boost overshoot and braking dip included).
  drawSpeedometer(kmh, dt) {
    // Spring runs on real elapsed time (sub-stepped), so the needle
    // tracks the kart even when the frame rate dips.
    const now = performance.now();
    const elapsed = Math.min((now - (this.needleClock ?? now)) / 1000, 0.3);
    this.needleClock = now;
    const steps = Math.max(1, Math.ceil(elapsed / (1 / 240)));
    const step = elapsed / steps;
    for (let i = 0; i < steps; i++) {
      const accel = (kmh - this.needleKmh) * 110 - this.needleVel * 15;
      this.needleVel += accel * step;
      this.needleKmh = Math.max(0, this.needleKmh + this.needleVel * step);
    }
    void dt;
    this.speedo.dataset.kmh = this.needleKmh.toFixed(1);
    this.speedo.dataset.targetKmh = kmh.toFixed(1);

    const c = this.speedoCtx;
    const S = 352, cx = S / 2, cy = S / 2, R = 168;
    c.clearRect(0, 0, S, S);
    // Chrome bezel with a machined inner lip.
    const bezel = c.createLinearGradient(0, 0, S, S);
    bezel.addColorStop(0, '#f2f4f6'); bezel.addColorStop(0.35, '#9aa2a9');
    bezel.addColorStop(0.55, '#e6eaed'); bezel.addColorStop(0.8, '#7c858d');
    bezel.addColorStop(1, '#c9d0d6');
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2);
    c.fillStyle = bezel; c.fill();
    c.beginPath(); c.arc(cx, cy, R - 13, 0, Math.PI * 2);
    c.fillStyle = '#3a3f44'; c.fill();
    // Charcoal face, lit from above like a real cluster.
    const face = c.createRadialGradient(cx, cy - 60, 30, cx, cy, R - 18);
    face.addColorStop(0, '#2c3034'); face.addColorStop(0.7, '#191c1f');
    face.addColorStop(1, '#101214');
    c.beginPath(); c.arc(cx, cy, R - 19, 0, Math.PI * 2);
    c.fillStyle = face; c.fill();

    const maxKmh = 180;
    const angleFor = (v) => Math.PI * 0.75 + (Math.min(v, maxKmh) / maxKmh) * Math.PI * 1.5;
    // Red zone arc past 130.
    c.beginPath();
    c.arc(cx, cy, R - 42, angleFor(130), angleFor(180));
    c.strokeStyle = '#d92c1e'; c.lineWidth = 13; c.stroke();
    // Ticks: minor every 10, major + numerals every 20.
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let v = 0; v <= maxKmh; v += 10) {
      const a = angleFor(v);
      const major = v % 20 === 0;
      const r1 = R - 52, r0 = r1 - (major ? 24 : 13);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      c.strokeStyle = v >= 130 ? '#ff6a55' : '#e8ecf0';
      c.lineWidth = major ? 6 : 3.5;
      c.stroke();
      if (major) {
        c.fillStyle = v >= 140 ? '#ff8a75' : '#f2f5f7';
        c.font = '800 27px Arial, sans-serif';
        c.fillText(String(v), cx + Math.cos(a) * (R - 94), cy + Math.sin(a) * (R - 94));
      }
    }
    c.fillStyle = '#aeb6bd';
    c.font = '700 21px Arial, sans-serif';
    c.fillText('km/h', cx, cy + 48);

    // Needle with counterweight tail and centre hub.
    const na = angleFor(this.needleKmh);
    c.save();
    c.translate(cx, cy); c.rotate(na);
    c.beginPath();
    c.moveTo(-34, -7); c.lineTo(R - 62, -3.2); c.lineTo(R - 48, 0);
    c.lineTo(R - 62, 3.2); c.lineTo(-34, 7); c.closePath();
    c.fillStyle = '#ff5a26';
    c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowBlur = 7; c.shadowOffsetY = 4;
    c.fill();
    c.restore();
    const hub = c.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, 24);
    hub.addColorStop(0, '#e8ecf0'); hub.addColorStop(0.6, '#8b949c');
    hub.addColorStop(1, '#565e66');
    c.beginPath(); c.arc(cx, cy, 22, 0, Math.PI * 2);
    c.fillStyle = hub; c.fill();
    c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2);
    c.fillStyle = '#24282c'; c.fill();
    // Glass glint across the upper-left of the dial.
    c.beginPath();
    c.ellipse(cx - 58, cy - 92, 104, 44, -0.6, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.07)'; c.fill();
  }

  drawMinimap(kartDots) {
    const c = this.minimap;
    c.clearRect(0, 0, 168, 124);
    c.beginPath();
    this.mapOutline.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,243,214,0.92)';
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = 'rgba(90,58,38,0.95)';
    c.lineWidth = 4;
    c.stroke();
    if (this.mapShortcut) {
      c.beginPath();
      c.moveTo(this.mapShortcut[0][0], this.mapShortcut[0][1]);
      c.lineTo(this.mapShortcut[1][0], this.mapShortcut[1][1]);
      c.setLineDash([4, 3]);
      c.strokeStyle = '#ffd98a';
      c.lineWidth = 2.4;
      c.stroke();
      c.setLineDash([]);
    }
    for (const dot of kartDots) {
      const [x, y] = this.mapPoint(dot.x, dot.z);
      c.beginPath();
      c.arc(x, y, dot.me ? 5 : 3.6, 0, Math.PI * 2);
      c.fillStyle = dot.color;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = '#fff7ea';
      c.stroke();
    }
  }
}

export function showMenu(visible) {
  el('menu').classList.toggle('hidden', !visible);
}

export function showPause(visible) {
  el('pause').classList.toggle('hidden', !visible);
}

export function showResults(visible, title, rows, bestLap) {
  el('results').classList.toggle('hidden', !visible);
  if (!visible) return;
  el('results-title').textContent = title;
  const list = el('results-list');
  list.innerHTML = '';
  for (const row of rows) {
    const li = document.createElement('li');
    li.textContent = `${row.name} — ${row.detail}`;
    if (row.me) li.className = 'me';
    list.appendChild(li);
  }
  el('results-best').textContent = bestLap != null
    ? `Best lap kamu: ${formatRaceTime(bestLap)}` : '';
}
