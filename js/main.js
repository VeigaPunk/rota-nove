/* Inicialização: entrada, telas e ligação entre jogo, som e interface. */
import { store, ensureMissions } from './store.js';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { setLang, t, lang } from './i18n.js';
import { CHARACTERS, getCharacter } from './characters.js';

const canvas = document.getElementById('scene');
const sound = new Sound();
sound.on = !!store.state.sound;

let game = null;

/* ---------- interface ---------- */
const ui = new UI({
  play: () => startRun(),
  pause: () => pauseGame(),
  resume: () => resumeGame(),
  restart: () => startRun(),
  quit: () => toMenu(),
  shopOpen: previewId => {
    game.setShopMode(true);
    game.previewCharacter(getCharacter(previewId || store.state.character));
  },
  shopClosed: () => {
    game.setShopMode(false);
    game.previewCharacter(getCharacter(store.state.character));
    ui.refresh();
  },
  previewChar: id => {
    game.previewCharacter(getCharacter(id));
  },
  setLang: code => {
    store.state.lang = code;
    store.save();
    ui.applyLang(code);
  },
  toggleSound: () => {
    store.state.sound = !store.state.sound;
    sound.setOn(store.state.sound);
    store.save();
    ui.refresh();
  },
  buyChar: id => {
    const def = CHARACTERS.find(c => c.id === id);
    if (!def || store.state.owned.includes(id) || store.state.coins < def.price) return false;
    store.state.coins -= def.price;
    store.state.owned.push(id);
    store.state.character = id;
    store.save();
    game.setCharacter(def);
    sound.power();
    ui.refresh();
    return true;
  },
  selectChar: id => {
    const def = getCharacter(id);
    if (!store.state.owned.includes(def.id)) return;
    store.state.character = def.id;
    store.save();
    game.setCharacter(def);
    sound.click();
    ui.refresh();
  }
});

/* ---------- jogo ---------- */
game = new Game(canvas, store, sound, {
  hud: hs => ui.hud(hs),
  over: result => {
    ui.showOver(result);
    ui.setScreen('over');
    ui.refresh();
  },
  toast: (key, vars) => {
    if (key === 'powerGot') {
      const name = t('power' + vars.charAt(0).toUpperCase() + vars.slice(1));
      ui.toast(t('powerGot', { name }));
    } else {
      ui.toast(t(key));
    }
  },
  missionDone: m => ui.missionDone(m),
  fx: (type, a, b) => {
    switch (type) {
      case 'flash': ui.flash(a); break;
      case 'speedLines': ui.setSpeedLines(a); break;
      case 'nearMiss':
        ui.popup(t('nearMissBonus', { n: a }), 'near', 'near');
        break;
      case 'comboPopup':
        ui.popup(t('comboUp', { n: a }), 'combo', 'combo');
        break;
      case 'liveBest':
        ui.popup(t('newBest'), 'power', 'best');
        break;
      case 'powerPopup': {
        const name = t('power' + a.charAt(0).toUpperCase() + a.slice(1));
        ui.popup(name, 'power', 'pw_' + a);
        break;
      }
      case 'toastPower': {
        const name = t('power' + a.charAt(0).toUpperCase() + a.slice(1));
        ui.toastKey('powerGot', { name });
        break;
      }
      case 'toastKey': ui.toastKey(a); break;
    }
  }
});

/* ---------- estado ---------- */
const device = (navigator.language || 'pt').toLowerCase();
const startLang = store.state.lang || (device.startsWith('pt') ? 'pt' : device.startsWith('en') ? 'en' : 'pt');
setLang(startLang);
ui.refresh();
game.setCharacter(getCharacter(store.state.character));
ensureMissions();
ui.setScreen('start');

function startRun() {
  sound.init();
  sound.resume();
  game.startRun();
  ui.el.popups.textContent = '';
  ui.setScreen('run');
  if (store.state.runs < 2) ui.showHint();
}

function pauseGame() {
  if (game.state !== 'run') return;
  game.pause();
  ui.showPause(Math.round(game.score), Math.round(game.distance), store.state.coins);
  ui.setScreen('pause');
}

function resumeGame() {
  if (game.state !== 'pause') return;
  game.resume();
  ui.setScreen('run');
}

function toMenu() {
  game.toMenu();
  sound.setIntensity(0.3);
  if (store.state.sound) sound.startMusic();
  ui.el.popups.textContent = '';
  ui.setScreen('start');
}

/* ---------- entrada: toque ---------- */
let pointerId = null, startX = 0, startY = 0, fired = false;

function dispatchSwipe(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) game.inputLane(dx > 0 ? 1 : -1);
  else if (dy < 0) game.inputJump();
  else game.inputSlide();
}

canvas.addEventListener('pointerdown', e => {
  sound.resume();
  if (pointerId !== null) return;
  pointerId = e.pointerId;
  startX = e.clientX;
  startY = e.clientY;
  fired = false;
});

canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== pointerId || fired) return;
  const dx = e.clientX - startX, dy = e.clientY - startY;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 20) return; // ~3 mm flick: fast and intentional
  fired = true;
  pointerId = null; // release the gesture immediately for crisp follow-up swipes
  dispatchSwipe(dx, dy);
});

const release = e => {
  if (e.pointerId !== pointerId) return;
  if (!fired) {
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 20) dispatchSwipe(dx, dy);
  }
  pointerId = null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', () => { pointerId = null; });

/* ---------- entrada: teclado ---------- */
window.addEventListener('keydown', e => {
  const k = e.key;
  if (game.state === 'run') {
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { game.inputLane(-1); e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { game.inputLane(1); e.preventDefault(); }
    else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') { game.inputJump(); e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { game.inputSlide(); e.preventDefault(); }
    else if (k === 'Escape' || k === 'p' || k === 'P') pauseGame();
  } else if (!ui.screens.shop.hidden && k === 'Escape') {
    ui.closeShop();
    e.preventDefault();
  } else if (game.state === 'menu' && !ui.screens.start.hidden && (k === 'Enter' || k === ' ') &&
             (document.activeElement === document.body || document.activeElement === canvas)) {
    startRun();
    e.preventDefault();
  } else if (game.state === 'pause' && (k === 'Escape' || k === 'p' || k === 'P')) {
    resumeGame();
    e.preventDefault();
  } else if (game.state === 'pause' && (k === 'r' || k === 'R')) {
    startRun();
    e.preventDefault();
  } else if (game.state === 'over' && !ui.screens.over.hidden && (k === 'Enter' || k === ' ') &&
             (document.activeElement === document.body || document.activeElement === canvas)) {
    startRun();
    e.preventDefault();
  }
});

/* ---------- ciclo de vida ---------- */
window.addEventListener('resize', () => game.resize());
window.addEventListener('orientationchange', () => setTimeout(() => game.resize(), 220));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'run') pauseGame();
});

const unlock = () => {
  sound.init();
  sound.resume();
  if (game.state === 'menu') {
    sound.setIntensity(0.32);
    sound.startMusic();
  }
};
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });

const err = document.getElementById('boot-error');
if (err) err.hidden = true;
window.__ROTA_READY = true;

export { game, ui, startRun, pauseGame, resumeGame, toMenu };
