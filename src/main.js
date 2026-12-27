import { CARS, GUNS, GADGETS, RACE_TRACKS } from './game/data.js';
import { WastelandEngine } from './game/engine.js';
import { sfx } from './game/audio.js';

const SAVE_KEY = 'wasteland_racing_save_v1';

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    credits: 1500,
    ownedCars: [CARS[0].id],
    ownedGuns: [GUNS[0].id],
    ownedGadgets: [GADGETS[0].id],
    carId: CARS[0].id,
    gunId: GUNS[0].id,
    gadgetId: GADGETS[0].id
  };
}

const state = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {}
  updateCreditLabels();
}

const el = (id) => document.getElementById(id);
const container = el('game-container');
const menuOverlay = el('menu-overlay');
const garageOverlay = el('garage-overlay');
const finishOverlay = el('finish-overlay');
const hud = el('hud');
const toastEl = el('toast');
const minimap = el('minimap');
const mmCtx = minimap.getContext('2d');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function updateCreditLabels() {
  const txt = state.credits.toLocaleString();
  el('menu-credits').textContent = txt;
  el('garage-credits').textContent = txt;
  el('hud-credits').textContent = txt;
}

const engine = new WastelandEngine(container, {
  onCreditGain(amount, reason) {
    state.credits += amount;
    persist();
    showToast(`+${amount} CR — ${reason}`);
  },
  onRaceFinish(pos, reward, trackName) {
    state.credits += reward;
    persist();
    el('finish-title').textContent = `FINISHED #${pos} — ${trackName}`;
    el('finish-desc').textContent = `Earned +${reward} Credits! Ready for the next challenge?`;
    finishOverlay.classList.remove('hidden');
    engine.paused = true;
  },
  onHUDUpdate(data) {
    if (data.mode === 'menu') return;
    el('speed-val').textContent = data.speed;
    el('hp-text').textContent = data.hp;
    el('hp-fill').style.width = `${Math.max(0, Math.min(100, (data.hp / data.maxHp) * 100))}%`;
    el('nitro-text').textContent = data.nitro;
    el('nitro-fill').style.width = `${Math.max(0, Math.min(100, (data.nitro / data.maxNitro) * 100))}%`;

    const modeInfo = el('hud-mode-info');
    if (data.mode === 'race') {
      modeInfo.textContent = `LAP ${Math.min(data.lap, data.totalLaps)}/${data.totalLaps} • POS #${data.racePos}`;
      el('capture-bar').classList.add('hidden');
    } else {
      modeInfo.textContent = `BASES ${data.conquered}/${data.totalBases} • ALLIES ${data.allies}`;
      if (data.activeBase) {
        el('capture-bar').classList.remove('hidden');
        el('capture-label').textContent = `Conquering ${data.activeBase.name}: ${data.activeBase.pct}%`;
        el('capture-fill').style.width = `${data.activeBase.pct}%`;
      } else {
        el('capture-bar').classList.add('hidden');
      }
    }

    const gadgetBtn = el('mc-gadget');
    if (gadgetBtn) {
      gadgetBtn.textContent = data.gadgetCd > 0 ? `${data.gadgetCd}s` : 'SKILL';
    }

    drawMinimap(data);
  }
});

engine.applyLoadout(state.carId, state.gunId, state.gadgetId);
updateCreditLabels();

function drawMinimap(data) {
  const w = minimap.width;
  const h = minimap.height;
  mmCtx.clearRect(0, 0, w, h);
  const scale = 0.13;
  const cx = w / 2;
  const cy = h / 2;

  // Bases
  for (const b of data.bases) {
    const x = cx + (b.x - data.playerPos.x) * scale;
    const y = cy + (b.z - data.playerPos.z) * scale;
    mmCtx.fillStyle = b.conquered ? '#22ff88' : '#ff4422';
    mmCtx.beginPath();
    mmCtx.arc(x, y, 4.5, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // Enemies
  mmCtx.fillStyle = '#ffaa22';
  for (const e of data.enemies) {
    const x = cx + (e.x - data.playerPos.x) * scale;
    const y = cy + (e.z - data.playerPos.z) * scale;
    mmCtx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }

  // Player arrow
  mmCtx.save();
  mmCtx.translate(cx, cy);
  mmCtx.rotate(-data.playerPos.yaw);
  mmCtx.fillStyle = '#ffffff';
  mmCtx.beginPath();
  mmCtx.moveTo(0, -6);
  mmCtx.lineTo(4, 5);
  mmCtx.lineTo(-4, 5);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.restore();
}

// Track Selector
const trackSelector = el('track-selector');
RACE_TRACKS.forEach((t, idx) => {
  const card = document.createElement('div');
  card.className = 'track-card';
  card.innerHTML = `<strong>${t.name}</strong><span>Lvl ${t.difficulty} • ${t.laps} Laps • ${t.reward} CR</span>`;
  card.onclick = () => {
    sfx.init();
    sfx.click();
    menuOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    engine.paused = false;
    engine.startRace(idx);
  };
  trackSelector.appendChild(card);
});

// Menu buttons
el('btn-openworld').onclick = () => {
  sfx.init();
  sfx.click();
  menuOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  engine.paused = false;
  engine.startOpenWorld();
};

el('btn-race-menu').onclick = () => {
  sfx.init();
  sfx.click();
  trackSelector.classList.toggle('hidden');
};

el('btn-garage').onclick = () => {
  sfx.init();
  sfx.click();
  openGarage('cars');
};

el('btn-hud-garage').onclick = () => {
  engine.paused = true;
  openGarage('cars');
};

el('btn-hud-menu').onclick = () => {
  engine.mode = 'menu';
  hud.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
};

el('btn-close-garage').onclick = () => {
  sfx.click();
  garageOverlay.classList.add('hidden');
  engine.paused = false;
};

el('btn-finish-next').onclick = () => {
  finishOverlay.classList.add('hidden');
  const nextIdx = (engine.activeTrackIndex + 1) % RACE_TRACKS.length;
  engine.paused = false;
  engine.startRace(nextIdx);
};

el('btn-finish-menu').onclick = () => {
  finishOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  engine.mode = 'menu';
  engine.paused = false;
};

// Garage Logic
let currentTab = 'cars';
document.querySelectorAll('.tab').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentTab = btn.dataset.tab;
    renderGarage();
  };
});

function openGarage(tab = 'cars') {
  currentTab = tab;
  garageOverlay.classList.remove('hidden');
  renderGarage();
}

function renderGarage() {
  const grid = el('garage-grid');
  grid.innerHTML = '';

  const list = currentTab === 'cars' ? CARS : currentTab === 'guns' ? GUNS : GADGETS;
  const owned = currentTab === 'cars' ? state.ownedCars : currentTab === 'guns' ? state.ownedGuns : state.ownedGadgets;
  const equippedId = currentTab === 'cars' ? state.carId : currentTab === 'guns' ? state.gunId : state.gadgetId;

  list.forEach((item) => {
    const isOwned = owned.includes(item.id);
    const isEquipped = equippedId === item.id;
    const card = document.createElement('div');
    card.className = `item-card ${isEquipped ? 'equipped' : ''}`;

    const hex = '#' + (item.color || 0xffaa33).toString(16).padStart(6, '0');
    let details = '';
    if (currentTab === 'cars') details = `${item.role} • SPD ${item.speed} • HP ${item.maxHp}`;
    else if (currentTab === 'guns') details = `DMG ${item.damage} • ${item.desc}`;
    else details = `CD ${item.cooldown}s • ${item.desc}`;

    card.innerHTML = `
      <div class="swatch" style="background:${hex}"></div>
      <h3>${item.name}</h3>
      <p>${details}</p>
      <button class="btn small ${isEquipped ? 'secondary' : isOwned ? 'primary' : 'accent'}">
        ${isEquipped ? 'Equipped' : isOwned ? 'Equip' : `Buy ${item.price.toLocaleString()} CR`}
      </button>
    `;

    card.querySelector('button').onclick = () => {
      sfx.init();
      if (isEquipped) return;
      if (isOwned) {
        if (currentTab === 'cars') state.carId = item.id;
        else if (currentTab === 'guns') state.gunId = item.id;
        else state.gadgetId = item.id;
        sfx.click();
      } else if (state.credits >= item.price) {
        state.credits -= item.price;
        owned.push(item.id);
        if (currentTab === 'cars') state.carId = item.id;
        else if (currentTab === 'guns') state.gunId = item.id;
        else state.gadgetId = item.id;
        sfx.capture();
        showToast(`Unlocked ${item.name}!`);
      } else {
        showToast('Not enough Credits!');
        return;
      }
      persist();
      engine.applyLoadout(state.carId, state.gunId, state.gadgetId);
      renderGarage();
    };
    grid.appendChild(card);
  });
}

// Keyboard Controls
const keys = new Set();
function syncKeys() {
  engine.input.forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  engine.input.turn = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  engine.input.nitro = keys.has('ShiftLeft') || keys.has('ShiftRight');
  engine.input.fire = keys.has('Space');
}
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyE') engine.input.gadget = true;
  if (e.code === 'Space') e.preventDefault();
  syncKeys();
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  syncKeys();
});

// Mobile Touch Controls
function bindHold(id, onDown, onUp) {
  const btn = el(id);
  if (!btn) return;
  const start = (e) => { e.preventDefault(); sfx.init(); onDown(); };
  const end = (e) => { e.preventDefault(); onUp(); };
  btn.addEventListener('touchstart', start, { passive: false });
  btn.addEventListener('touchend', end, { passive: false });
  btn.addEventListener('touchcancel', end, { passive: false });
  btn.addEventListener('mousedown', start);
  btn.addEventListener('mouseup', end);
  btn.addEventListener('mouseleave', end);
}

bindHold('mc-left', () => (engine.input.turn = -1), () => (engine.input.turn = 0));
bindHold('mc-right', () => (engine.input.turn = 1), () => (engine.input.turn = 0));
bindHold('mc-gas', () => (engine.input.forward = 1), () => (engine.input.forward = 0));
bindHold('mc-fire', () => (engine.input.fire = true), () => (engine.input.fire = false));
bindHold('mc-nitro', () => (engine.input.nitro = true), () => (engine.input.nitro = false));
el('mc-gadget')?.addEventListener('click', () => {
  sfx.init();
  engine.input.gadget = true;
});
