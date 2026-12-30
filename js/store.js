/* Save game em localStorage. */
const KEY = 'rota-nove.save.v2';

export const MISSION_TYPES = ['coins', 'distance', 'power', 'combo', 'train', 'slide'];

const BASE = {
  best: 0,
  coins: 0,
  character: 'kiko',
  owned: ['kiko'],
  lang: null,
  sound: true,
  runs: 0,
  missions: []
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...BASE, owned: ['kiko'], missions: [] };
    const data = JSON.parse(raw);
    const best = Math.max(0, Math.floor(Number(data.best) || 0));
    const coins = Math.max(0, Math.floor(Number(data.coins) || 0));
    return {
      ...BASE,
      ...data,
      best,
      coins,
      runs: Math.max(0, Math.floor(Number(data.runs) || 0)),
      sound: data.sound !== false,
      owned: Array.isArray(data.owned) && data.owned.length ? data.owned.filter(x => typeof x === 'string') : ['kiko'],
      missions: Array.isArray(data.missions) ? data.missions : []
    };
  } catch (e) {
    return { ...BASE, owned: ['kiko'], missions: [] };
  }
}

export const store = {
  state: read(),

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch (e) { /* private mode: keep in memory */ }
  },

  addCoins(n) {
    this.state.coins = Math.max(0, this.state.coins + n);
    this.save();
  },

  setBest(score) {
    if (score > this.state.best) {
      this.state.best = Math.round(score);
      this.save();
      return true;
    }
    return false;
  },

  /* Atomic run settlement: bank unbanked coins and record once, persist once. */
  settleRun(coinsToAdd, currentScore) {
    const c = Math.max(0, Math.round(coinsToAdd || 0));
    if (c > 0) this.state.coins = Math.max(0, Math.round(this.state.coins + c));
    const sc = Math.max(0, Math.round(currentScore || 0));
    if (sc > this.state.best) this.state.best = sc;
    this.save();
  }
};

/* ---------- missões ---------- */
export function missionText(m, t) {
  return t('mission' + m.type.charAt(0).toUpperCase() + m.type.slice(1), { n: m.target });
}

export function makeMission(exclude) {
  const pool = MISSION_TYPES.filter(x => !exclude || !exclude.includes(x));
  const type = pool[Math.floor(Math.random() * pool.length)];
  const runs = store.state.runs;
  let target, reward;
  switch (type) {
    case 'coins': target = 60 + Math.floor(Math.random() * 5) * 30; reward = 30 + target / 6; break;
    case 'distance': target = 400 + Math.floor(Math.random() * 4) * 200; reward = 40 + target / 8; break;
    case 'power': target = 3 + Math.floor(Math.random() * 4); reward = 45; break;
    case 'combo': target = 3 + Math.floor(Math.random() * 3); reward = 40; break;
    case 'train': target = 3 + Math.floor(Math.random() * 5); reward = 50; break;
    default: target = 5 + Math.floor(Math.random() * 6); reward = 45; break;
  }
  if (runs > 6) reward = Math.round(reward * 1.3);
  return { type, target, progress: 0, reward: Math.round(reward), done: false };
}

export function ensureMissions() {
  const list = store.state.missions;
  const used = [];
  while (list.length < 3) list.push(makeMission(used));
  for (const m of list) used.push(m.type);
  // missões repetidas: troca as duplicadas
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    if (seen.has(list[i].type)) {
      list[i] = makeMission([...seen]);
    }
    seen.add(list[i].type);
  }
  store.save();
  return list;
}

/* avança uma missão; devolve lista de concluídas agora */
export function advanceMission(type, amount, mode) {
  const done = [];
  for (const m of store.state.missions) {
    if (m.done || m.type !== type) continue;
    if (mode === 'max') m.progress = Math.max(m.progress, amount);
    else m.progress += amount;
    if (m.progress >= m.target) {
      m.done = true;
      store.state.coins += m.reward;
      done.push(m);
      const others = store.state.missions.filter(x => x.type !== m.type).map(x => x.type);
      const idx = store.state.missions.indexOf(m);
      store.state.missions[idx] = makeMission(others);
    }
  }
  if (done.length) store.save();
  return done;
}
