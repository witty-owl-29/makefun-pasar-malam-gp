// hud.js — DOM heads-up display for PASAR MALAM GP: lap counter, race position,
// race clock + best lap, item slot, speedometer and the minimap with kart dots.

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
    this.modeChip = el('hud-mode');
    this.time = el('hud-time');
    this.best = el('hud-best');
    this.itemBox = el('hud-item');
    this.itemIcon = el('hud-item-icon');
    this.itemName = el('hud-item-name');
    this.speed = el('hud-speed-value');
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

  update(state, dt) {
    if (state.mode === 'battle') {
      this.lap.textContent = `🎈 BALON ${state.balloons}/3`;
      this.pos.textContent = `SKOR ${state.score}/6`;
      this.time.textContent = formatRaceTime(Math.max(0, state.timeLeft ?? 0));
      this.best.textContent = 'PECAHKAN BALON RIVAL!';
    } else if (state.mode === 'tt') {
      this.lap.textContent = `LAP ${Math.min(state.lap, 3)}/3`;
      this.pos.textContent = state.ghostActive ? '👻 LAWAN GHOST' : 'TIME TRIAL';
      this.time.textContent = formatRaceTime(state.raceTime);
      this.best.textContent = `BEST ${formatRaceTime(state.bestLap)}`;
    } else {
      this.lap.textContent = `LAP ${Math.min(state.lap, 3)}/3`;
      this.pos.textContent = `POS ${state.position}/8`;
      this.time.textContent = formatRaceTime(state.raceTime);
      this.best.textContent = `BEST ${formatRaceTime(state.bestLap)}`;
    }
    if (this.modeChip && state.modeLabel) {
      const label = `${state.modeLabel} · ${state.trackLabel} · ${state.kartLabel}`;
      if (this.modeChip.textContent !== label) this.modeChip.textContent = label;
    }
    this.speed.textContent = String(Math.round(Math.abs(state.speedKmh)));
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
