/* Interface: screens, HUD, missions, courier shop preview and live bilingual updates. */
import { t, setLang, lang } from './i18n.js';
import { CHARACTERS, getCharacter, avatarSVG } from './characters.js';
import { store, ensureMissions, missionText } from './store.js';

const POWER_KEYS = ['magnet', 'shield', 'double', 'jetpack'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const locale = () => (lang() === 'pt' ? 'pt-BR' : 'en-US');

function svgIcon(id, cls = '') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (cls) svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', '#' + id);
  svg.appendChild(use);
  return svg;
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    const $ = id => document.getElementById(id);
    this.screens = {
      start: $('screen-start'), hud: $('hud'), pause: $('screen-pause'), over: $('screen-over'), shop: $('screen-shop')
    };
    this.el = {
      score: $('hud-score'), coins: $('hud-coins'), dist: $('hud-dist'), city: $('hud-city'),
      routeCode: $('route-code'), routeProgress: $('route-progress'), cityBanner: $('city-banner'),
      cityBannerTitle: $('city-banner-title'), cityBannerSub: $('city-banner-sub'),
      combo: $('combo'), comboX: $('combo-x'), comboFill: $('combo-fill'), powers: $('powers'), hint: $('hint'),
      startBest: $('start-best'), startCoins: $('start-coins'), missionList: $('mission-list'),
      pauseScore: $('pause-score'), pauseDist: $('pause-dist'), pauseWallet: $('pause-wallet'),
      pauseMissions: $('pause-missions'), overWallet: $('over-wallet'),
      overScore: $('over-score'), overBest: $('over-best'), overCoins: $('over-coins'),
      overDist: $('over-dist'), overBadge: $('over-badge'),
      charList: $('char-list'), shopCoins: $('shop-coins'),
      toast: $('toast'), soundBtn: $('btn-sound'),
      flash: $('fx-flash'), speedLines: $('speed-lines'), popups: $('popups')
    };

    this._score = -1; this._coins = -1; this._dist = -1; this._city = ''; this._leg = -1; this._legCode = '';
    this._comboOn = false; this._comboMult = 0; this._comboBar = -1;
    this._speedPct = -1;
    this.toastTimer = null; this.bannerTimer = null;
    this._toastInfo = null; this._bannerCity = null;
    this._popupTimes = {};
    this._speedLines = false;
    this.previewId = store.state.character;

    $('btn-play').addEventListener('click', () => this.h.play());
    $('btn-pause').addEventListener('click', () => this.h.pause());
    $('btn-resume').addEventListener('click', () => this.h.resume());
    $('btn-restart').addEventListener('click', () => this.h.restart());
    $('btn-quit').addEventListener('click', () => this.h.quit());
    $('btn-retry').addEventListener('click', () => this.h.play());
    $('btn-menu').addEventListener('click', () => this.h.quit());
    $('btn-shop').addEventListener('click', () => this.openShop());
    $('btn-shop-close').addEventListener('click', () => this.closeShop());
    this.el.soundBtn.addEventListener('click', () => this.h.toggleSound());

    document.querySelectorAll('.lang__btn').forEach(btn => {
      btn.addEventListener('click', () => this.h.setLang(btn.dataset.lang));
    });

    this.pills = {};
    for (const k of POWER_KEYS) {
      const el = document.createElement('div');
      el.className = 'pill pill--' + k;
      el.hidden = true;
      const copy = document.createElement('span');
      copy.className = 'pill__copy';
      const name = document.createElement('span');
      name.className = 'pill__name';
      const bar = document.createElement('span');
      bar.className = 'pill__bar';
      const fill = document.createElement('i');
      bar.appendChild(fill);
      copy.append(name, bar);
      el.append(svgIcon('i-' + k, 'pill__icon'), copy);
      this.el.powers.appendChild(el);
      this.pills[k] = { el, name, fill, on: false };
    }

    ensureMissions();
    this.renderMissions();
    this.renderShop();
    this.refresh();
  }

  show(name) {
    // HUD is a layer: visible on run, pause and game over; hidden on start and shop.
    const hudOn = name === 'run' || name === 'pause' || name === 'over';
    this.screens.start.hidden = name !== 'start';
    this.screens.hud.hidden = !hudOn;
    this.screens.pause.hidden = name !== 'pause';
    this.screens.over.hidden = name !== 'over';
    this.screens.shop.hidden = name !== 'shop';
    if (name !== 'run') {
      this.hideCityBanner();
      this.setSpeedLines(0);
      this.el.popups.textContent = '';
      this._popupTimes = {};
    }
    if (name === 'run') {
      this._score = -1; this._coins = -1; this._dist = -1; this._city = ''; this._legCode = '';
      this._legKind = '';
    }
  }

  setScreen(state) {
    if (state === 'run') this.show('run');
    else if (state === 'pause') this.show('pause');
    else if (state === 'over') this.show('over');
    else if (state === 'shop') this.show('shop');
    else { this.show('start'); this.refresh(); }
  }

  refresh() {
    this.el.startBest.textContent = store.state.best.toLocaleString(locale());
    this.el.startCoins.textContent = store.state.coins.toLocaleString(locale());
    this.el.shopCoins.textContent = store.state.coins.toLocaleString(locale());
    this.el.soundBtn.setAttribute('aria-pressed', store.state.sound ? 'true' : 'false');
    document.querySelectorAll('.lang__btn').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.lang === lang() ? 'true' : 'false');
    });
    for (const k of POWER_KEYS) this.pills[k].name.textContent = t('power' + cap(k));
    this._renderedLang = '';
    if (this._legKind) this.el.city.textContent = t(this._legKind);

    // Re-translate visible dynamic messages immediately when language changes.
    if (this._toastInfo && this.el.toast.classList.contains('is-on')) {
      this.el.toast.textContent = this._toastText(this._toastInfo);
    }
    if (this._bannerCity && !this.el.cityBanner.hidden) {
      this._setBannerText(this._bannerCity);
    }

    this.renderMissions();
    this.renderShop();
  }

  /* ---------- missions ---------- */
  renderMissions() {
    const fill = list => {
      if (!list) return;
      list.textContent = '';
      store.state.missions.forEach((m, idx) => {
        const li = document.createElement('li');
        li.className = 'mission';
        const num = document.createElement('span');
        num.className = 'mission__num';
        num.textContent = '0' + (idx + 1);
        const label = document.createElement('span');
        label.className = 'mission__text';
        label.textContent = missionText(m, t);
        const textWrap = document.createElement('span');
        textWrap.className = 'mission__label';
        textWrap.append(num, label);
        const reward = document.createElement('span');
        reward.className = 'mission__reward';
        reward.append(svgIcon('i-coin'), document.createTextNode('+' + m.reward));
        const bar = document.createElement('span');
        bar.className = 'mission__bar';
        const f = document.createElement('i');
        f.style.width = Math.min(100, (m.progress / m.target) * 100) + '%';
        bar.appendChild(f);
        li.append(textWrap, reward, bar);
        list.appendChild(li);
      });
    };
    fill(this.el.missionList);
    fill(this.el.pauseMissions);
  }

  missionDone(m) {
    this.renderMissions();
    this._showToastInfo({ mission: m });
  }

  _toastText(info) {
    if (info.raw) return info.raw;
    if (info.mission) {
      const m = info.mission;
      return t('missionDone', { name: missionText(m, t) }) + ' +' + m.reward;
    }
    return t(info.key, info.vars);
  }

  _showToastInfo(info) {
    this._toastInfo = info;
    const el = this.el.toast;
    el.textContent = this._toastText(info);
    el.classList.add('is-on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('is-on'), 2300);
  }

  /* ---------- shop ---------- */
  openShop() {
    this.previewId = store.state.character;
    this.renderShop();
    this.setScreen('shop');
    this.h.shopOpen(this.previewId);
  }

  closeShop() {
    this.previewId = store.state.character;
    this.setScreen('start');
    this.h.shopClosed();
  }

  previewChar(id) {
    this.previewId = id;
    this.h.previewChar(id);
    this.renderShop();
  }

  renderShop() {
    const list = this.el.charList;
    const panel = list.closest ? list.closest('.panel') : null;
    const prevScroll = panel ? panel.scrollTop : 0;
    list.textContent = '';
    for (const def of CHARACTERS) {
      const owned = store.state.owned.includes(def.id);
      const active = store.state.character === def.id;
      const previewing = this.previewId === def.id;
      const li = document.createElement('li');
      li.className = 'char' + (active ? ' char--active' : '') + (previewing ? ' char--preview' : '');
      li.addEventListener('click', e => {
        if (btn.contains(e.target)) return;
        this.previewChar(def.id);
      });

      const fig = document.createElement('div');
      fig.className = 'char__fig';
      fig.innerHTML = avatarSVG(def);
      fig.setAttribute('aria-hidden', 'true');

      const info = document.createElement('div');
      info.className = 'char__info';
      const name = document.createElement('div');
      name.className = 'char__name';
      name.textContent = def.name;
      if (previewing) {
        const tag = document.createElement('small');
        tag.textContent = t('previewTag');
        name.appendChild(tag);
      }
      const perk = document.createElement('div');
      perk.className = 'char__perk';
      perk.textContent = t('char_' + def.id);
      info.append(name, perk);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (owned ? 'btn--ghost' : 'btn--primary');
      if (active) {
        btn.textContent = t('selected');
        btn.disabled = true;
      } else if (owned) {
        btn.textContent = t('select');
        btn.addEventListener('click', () => {
          this.previewId = def.id;
          this.h.selectChar(def.id);
          this.renderShop();
          this.refresh();
        });
      } else {
        btn.append(svgIcon('i-coin'), document.createTextNode(String(def.price)));
        btn.setAttribute('aria-label', t('buy') + ' ' + def.name + ' · ' + def.price);
        const can = store.state.coins >= def.price;
        btn.className = 'btn ' + (can ? 'btn--primary' : 'btn--ghost');
        btn.addEventListener('click', () => {
          const ok = this.h.buyChar(def.id);
          if (ok) this.previewId = def.id;
          else this.toastKey('needMoreCoins', { n: Math.max(1, def.price - store.state.coins) });
          this.renderShop();
          this.refresh();
          return;
        });
      }
      if (active || owned) btn.setAttribute('aria-label', def.name + ': ' + btn.textContent);
      li.append(fig, info, btn);
      list.appendChild(li);
    }
    if (panel) panel.scrollTop = prevScroll;
  }

  /* ---------- HUD ---------- */
  hud(hs) {
    if (this._renderedLang !== lang()) {
      this._renderedLang = lang();
      if (this._legKind) this.el.city.textContent = t(this._legKind);
    }
    if (hs.score !== this._score) { this._score = hs.score; this.el.score.textContent = hs.score.toLocaleString(locale()); }
    if (hs.coins !== this._coins) { this._coins = hs.coins; this.el.coins.textContent = hs.coins.toLocaleString(locale()); }
    if (hs.dist !== this._dist) {
      this._dist = hs.dist;
      this.el.dist.textContent = hs.dist + ' m';
      const leg = ((hs.dist % 1800) + 1800) % 1800;
      const pct = Math.round((leg < 900 ? leg : leg - 900) / 9); // 0..100 per leg, monotonic
      if (pct !== this._leg) { this._leg = pct; this.el.routeProgress.style.width = pct + '%'; }
      const legKind = leg < 900 ? 'toNy' : 'toRio';
      const code = hs.city === 'ny' ? 'NYC' : 'RIO';
      if (code !== this._legCode) { this._legCode = code; this.el.routeCode.textContent = code; }
      if (legKind !== this._legKind) { this._legKind = legKind; this.el.city.textContent = t(legKind); }
    }

    const comboOn = hs.comboMult > 1;
    if (comboOn !== this._comboOn) { this._comboOn = comboOn; this.el.combo.hidden = !comboOn; }
    if (comboOn && hs.comboMult !== this._comboMult) { this._comboMult = hs.comboMult; this.el.comboX.textContent = '×' + hs.comboMult; }
    if (comboOn) {
      const barK = Math.round(Math.max(0, Math.min(1, hs.comboTime ?? 1)) * 50);
      if (barK !== this._comboBar) { this._comboBar = barK; this.el.comboFill.style.transform = 'scaleX(' + (barK / 50) + ')'; }
    }

    for (const k of POWER_KEYS) {
      const v = hs.power[k], p = this.pills[k];
      const on = v > 0.002;
      if (on !== p.on) { p.on = on; p.el.hidden = !on; }
      if (on) p.fill.style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%';
    }

    if (hs.city !== this._city) {
      const previous = this._city;
      this._city = hs.city;
      if (previous) this.showCityBanner(hs.city);
    }
  }

  _setBannerText(city) {
    this.el.cityBannerTitle.textContent = t(city === 'ny' ? 'cityNy' : 'cityRio');
    this.el.cityBannerSub.textContent = t(city === 'ny' ? 'citySubNy' : 'citySubRio');
  }

  showCityBanner(city) {
    this._bannerCity = city;
    const el = this.el.cityBanner;
    this._setBannerText(city);
    el.hidden = false;
    el.classList.remove('is-in');
    void el.offsetWidth;
    el.classList.add('is-in');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => { el.hidden = true; this._bannerCity = null; }, 2800);
  }

  hideCityBanner() {
    clearTimeout(this.bannerTimer);
    this.el.cityBanner.hidden = true;
    this._bannerCity = null;
  }

  showHint() {
    const hint = this.el.hint;
    hint.hidden = false;
    hint.style.animation = 'none';
    void hint.offsetWidth;
    hint.style.animation = '';
  }

  showPause(score, dist, wallet) {
    this.el.pauseScore.textContent = score.toLocaleString(locale());
    this.el.pauseDist.textContent = dist.toLocaleString(locale()) + ' m';
    if (wallet !== undefined) this.el.pauseWallet.textContent = wallet.toLocaleString(locale());
    this.renderMissions();
  }

  showOver(result) {
    this.el.overScore.textContent = result.score.toLocaleString(locale());
    this.el.overBest.textContent = result.best.toLocaleString(locale());
    this.el.overCoins.textContent = result.coins.toLocaleString(locale());
    this.el.overDist.textContent = result.distance.toLocaleString(locale()) + ' m';
    if (this.el.overWallet) this.el.overWallet.textContent = (result.wallet ?? store.state.coins).toLocaleString(locale());
    this.el.overBadge.hidden = !result.isBest;
  }

  setSpeedLines(amount) {
    const clamped = Math.max(0, Math.min(0.85, amount));
    // Quantize to 5% steps so we don't restyle a full-screen layer 30 times a second.
    const q = Math.round(clamped * 20) / 20;
    if (q !== this._speedPct) { this._speedPct = q; this.el.speedLines.style.opacity = String(q); }
    this._speedLines = q > 0;
  }

  flash(color) {
    const el = this.el.flash;
    el.style.setProperty('--flash-col', color);
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
  }

  popup(text, kind = '', key = '') {
    if (!text) return;
    const now = performance.now();
    if (key && this._popupTimes[key] && now - this._popupTimes[key] < 420) return;
    if (key) this._popupTimes[key] = now;
    const box = this.el.popups;
    while (box.children.length >= 2) box.removeChild(box.firstChild);
    const div = document.createElement('div');
    div.className = 'popup' + (kind ? ' popup--' + kind : '');
    div.textContent = text;
    box.appendChild(div);
    setTimeout(() => { if (div.parentNode === box) box.removeChild(div); }, 1080);
  }

  toast(text) {
    this._showToastInfo({ raw: text });
  }

  toastKey(key, vars) {
    this._showToastInfo({ key, vars });
  }

  applyLang(code) {
    setLang(code);
    this.refresh();
  }
}

export { getCharacter };
