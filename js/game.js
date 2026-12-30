/* Core loop, substep physics, near-miss scoring, reactive camera, FX and powers. */
import * as THREE from 'three';
import { World, themeMix } from './world.js';
import { Player, LANE_X } from './player.js';
import { PROP_MAT, GLOW_MAT, COIN_GEO, COIN_MAT, obstacleGeo, powerGeo, warmupQueue } from './props.js';
import { Particles } from './particles.js';
import { Level, speedAt } from './level.js';
import { collide, makeBox } from './collide.js';
import { advanceMission } from './store.js';

const MAX_COINS = 280;
export const POWER_TIME = { magnet: 9, shield: 14, double: 11, jetpack: 7 };
const POWER_COLOR = { magnet: 0xff5b3d, shield: 0x37e0d0, double: 0xff4da6, jetpack: 0xffb830 };
const SUBSTEP = 1 / 120;

export class Game {
  constructor(canvas, store, sound, on) {
    this.canvas = canvas;
    this.store = store;
    this.sound = sound;
    this.on = on || { hud() {}, over() {}, toast() {}, missionDone() {}, fx() {} };
    if (!this.on.fx) this.on.fx = () => {};

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.35, 460);
    this.camera.position.set(0, 4.3, 6.7);

    this.world = new World(this.scene);
    this.particles = new Particles(this.scene);
    this.player = new Player(this.scene);
    this.level = new Level(this);

    this.coinMesh = new THREE.InstancedMesh(COIN_GEO, COIN_MAT, MAX_COINS);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    this.coinMesh.castShadow = false;
    this.scene.add(this.coinMesh);

    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.32, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x35f2dc, transparent: true, opacity: 0.28, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.045, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0xff5a3d, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.shieldBubble.visible = this.magnetRing.visible = false;
    this.scene.add(this.shieldBubble, this.magnetRing);

    // Speed ribbon trail behind the courier during high flow / power-ups.
    this.trailMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.07, 0.04, 1),
      new THREE.MeshBasicMaterial({ color: 0x52f3ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
      18
    );
    this.trailMesh.frustumCulled = false;
    this.trailMesh.count = 0;
    this.scene.add(this.trailMesh);
    this.trailPts = [];

    this.obstacles = [];
    this.powers = [];
    this.coins = [];

    this.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.state = 'menu';
    this.time = 0;
    this.last = 0;
    this.accum = 0;

    this._initRunFields();

    this.hudState = {
      score: 0, coins: 0, dist: 0, combo: 0, comboMult: 1, comboTime: 0, city: 'rio',
      power: { magnet: 0, shield: 0, double: 0, jetpack: 0 }
    };

    // Zero-stutter prep: precompile every shader variant and pre-build geometry off the run path.
    this._warmTasks = warmupQueue();
    this.shopMode = false;
    this._pauseDirty = true;
    this._precompileShaders();

    this._camLook = new THREE.Vector3(0, 1.3, -10);
    this.loop = this.loop.bind(this);
    this.resize();
    this.world.resetCursor(this.player.z);
    this.raf = requestAnimationFrame(this.loop);
  }

  _precompileShaders() {
    try {
      const warmMeshes = [
        new THREE.Mesh(obstacleGeo('train', 'ny', 14), PROP_MAT),
        new THREE.Mesh(powerGeo('shield'), GLOW_MAT)
      ];
      warmMeshes[0].castShadow = true;
      warmMeshes[0].receiveShadow = true;
      warmMeshes.forEach(m => this.scene.add(m));
      this.coinMesh.count = 1;
      this.trailMesh.count = 1;
      this.shieldBubble.visible = true;
      this.magnetRing.visible = true;
      this.shieldBubble.position.set(0, -60, -10);
      this.magnetRing.position.set(0, -61, -10);
      this.renderer.compile(this.scene, this.camera);
      warmMeshes.forEach(m => this.scene.remove(m));
      this.coinMesh.count = 0;
      this.trailMesh.count = 0;
      this.shieldBubble.visible = false;
      this.magnetRing.visible = false;
    } catch (e) { /* rendering will compile on demand if compile() is unavailable */ }
  }

  _prewarmTick(budgetMs = 6) {
    if (!this._warmTasks || !this._warmTasks.length) return;
    const t0 = performance.now();
    while (this._warmTasks.length && performance.now() - t0 < budgetMs) {
      this._warmTasks.shift()();
    }
  }

  _flushWarmup() {
    if (!this._warmTasks) return;
    while (this._warmTasks.length) this._warmTasks.shift()();
  }

  _initRunFields() {
    this.distance = 0; this.score = 0; this.speed = 14.5;
    this.runCoins = 0; this.coinFrac = 0; this.coinPickups = 0;
    this.combo = 0; this.comboMult = 1; this.comboTimer = 0;
    this.nearChain = 0; this.nearTimer = 0; this.nearMisses = 0;
    this.invuln = 0; this.shakeAmt = 0; this.fovKick = 0;
    this.laneImpulse = 0; this.dipImpulse = 0; this.zoomPunch = 0;
    this.hitStop = 0; this.slowMo = 0;
    this.dustT = 0; this.slideFxT = 0; this.skyT = 0;
    this.missionDist = 0; this.hudT = 0; this._saveClock = 0;
    this.bankedCoins = 0;
    this.runStartBest = this.store.state.best;
    this.beatBestShown = false;
    this.power = { magnet: 0, shield: 0, double: 0, jetpack: 0 };
    this.perk = { magnet: 1, shield: 1, coin: 1 };
    if (this.trailPts) this.trailPts.length = 0;
    if (this.trailMesh) this.trailMesh.count = 0;
    if (this.hudState) {
      const hs = this.hudState;
      hs.score = 0; hs.coins = 0; hs.dist = 0; hs.combo = 0; hs.comboMult = 1; hs.city = 'rio';
      hs.power.magnet = 0; hs.power.shield = 0; hs.power.double = 0; hs.power.jetpack = 0;
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this._pauseDirty = true;
  }

  /* Bank earned coins and best score. In-run ticks update memory only; saves happen at safe points. */
  _settle(persist) {
    const unbanked = Math.max(0, (this.runCoins || 0) - (this.bankedCoins || 0));
    if (persist) this.store.settleRun(unbanked, Math.round(this.score || 0));
    else {
      if (unbanked > 0) this.store.state.coins = Math.max(0, this.store.state.coins + unbanked);
      if (Math.round(this.score) > this.store.state.best) this.store.state.best = Math.round(this.score);
    }
    this.bankedCoins = this.runCoins;
  }

  setCharacter(def) {
    this.charDef = def;
    this.player.setCharacter(def);
    this.perk = {
      magnet: def.perk === 'magnet' ? 1.5 : 1,
      shield: def.perk === 'shield' ? 1.5 : 1,
      coin: def.perk === 'coin' ? 1.2 : 1
    };
  }

  clearRun() {
    for (const ob of this.obstacles) this.scene.remove(ob.mesh);
    this.obstacles.length = 0;
    for (const p of this.powers) this.scene.remove(p.mesh);
    this.powers.length = 0;
    this.coins.length = 0;
    this.coinMesh.count = 0;
    this.particles.clear();
    if (this.trailPts) this.trailPts.length = 0;
    if (this.trailMesh) this.trailMesh.count = 0;
  }

  startRun() {
    // Restarting from pause/menu settles the previous run's unbanked coins & record first.
    if (this.state === 'run' || this.state === 'pause') this._settle(true);
    this._pendingOver = null;
    this._flushWarmup();
    this.clearRun();
    this.player.reset();
    this._initRunFields();
    this.accum = 0;
    this.level.reset();
    this.world.resetCursor(this.player.z);
    this.sound.setPaused(false);
    this.sound.setTheme('rio', true);
    this.state = 'run';
    this.sound.setIntensity(0.42);
    this.sound.startMusic();
    this.pushHud();
    this.hudT = 0;
  }

  pause() {
    if (this.state !== 'run') return;
    this._settle(true);
    this.state = 'pause';
    this._pauseDirty = true;
    this.sound.setPaused(true);
    this.sound.setIntensity(0.2);
  }

  resume() {
    if (this.state !== 'pause') return;
    this.state = 'run';
    this.last = performance.now();
    this.accum = 0;
    this.sound.setPaused(false);
    this.sound.setIntensity(0.5 + (this.speed - 14.5) * 0.025);
  }

  toMenu() {
    if (this.state === 'run' || this.state === 'pause') this._settle(true);
    this._pendingOver = null;
    this.shopMode = false;
    this.clearRun();
    this.player.reset();
    this._initRunFields();
    this.shieldBubble.visible = this.magnetRing.visible = false;
    this.world.resetCursor(this.player.z);
    this.sound.setPaused(false);
    this.sound.setTheme('rio', true);
    this.state = 'menu';
    this.sound.setIntensity(0.3);
  }

  setShopMode(on) {
    this.shopMode = !!on;
    if (this.shopMode) this.world.resetCursor(this.player.z);
  }

  previewCharacter(def) {
    this.setCharacter(def);
    this.player.reset();
  }

  gameOver(obstacle = null, immediate = false) {
    if (this.state === 'over') return;
    this.state = 'over';
    const p = this.player;
    p.dead = true;
    p.vy = 7.5;
    p.sliding = false; p.jetting = false;
    this.shakeAmt = 2.2;
    this.fovKick = -9;
    this.slowMo = 0.65;
    this.hitStop = 0.065;
    this.sound.crash();
    this.sound.stopMusic();
    this.particles.burst(p.x, p.y + 1, p.z, 38, 0xff5a2b, 10, 0.85, -20);
    this.particles.burst(p.x, p.y + 1, p.z, 24, 0xffd23f, 12, 0.65, -14);
    this.particles.burst(p.x, p.y + 1, p.z + 0.3, 18, 0xfff3de, 8, 0.7, -8);
    this.particles.ring(p.x, p.y + 0.9, p.z, 0xff5a2b, 7.5, 0.55);
    this.particles.ring(p.x, p.y + 0.9, p.z, 0xffd23f, 5, 0.4);
    this.fx('flash', 'rgba(255, 65, 30, .85)');
    if (obstacle) obstacle.hitFlash = 1;
    const finalScore = Math.round(this.score);
    const isBest = finalScore > this.runStartBest && finalScore > 0;
    this.store.state.runs++;
    this._settle(true); // adds only not-yet-banked coins and persists the record
    this.sound.setPaused(false);
    // Let the crash moment land on screen briefly before the modal covers it.
    const showResult = () => {
      if (this.state !== 'over') return;
      this.on.over({
        score: finalScore,
        coins: this.runCoins,
        distance: Math.round(this.distance),
        best: this.store.state.best,
        wallet: this.store.state.coins,
        isBest
      });
    };
    if (immediate) showResult();
    else this._pendingOver = { showResult, at: this.time + 0.85 };
  }

  /* ---------- input: immediate response ---------- */
  inputJump() {
    if (this.state !== 'run') return false;
    return this.player.jump();
  }

  inputSlide() {
    if (this.state !== 'run') return false;
    const p = this.player;
    const wasGrounded = p.grounded;
    const ok = p.slide();
    if (ok && wasGrounded) {
      // Late slide (right before a gantry) counts as a close shave.
      for (const ob of this.obstacles) {
        if (ob.dead || ob.kind !== 'beam') continue;
        const d = (p.z - 0.34) - (ob.z + ob.hd);
        if (d > -0.7 && d < this.speed * 0.26) ob._lateSlide = true;
      }
    }
    return ok;
  }

  inputLane(dir) {
    if (this.state !== 'run') return false;
    const p = this.player;
    const fromLane = p.lane, fromX = p.x;
    if (p.moveLane(dir)) {
      // Last-moment lane dodge out of an obstacle's path earns a close call.
      for (const ob of this.obstacles) {
        if (ob.dead || ob.kind === 'ramp' || ob.kind === 'beam') continue;
        if (Math.abs(ob.x - LANE_X[fromLane]) > 1.0) continue;
        const d = (p.z - 0.34) - (ob.z + ob.hd);
        if (d > -0.6 && d < this.speed * 0.52 && Math.abs(fromX - ob.x) < 1.4) ob._dodgedLate = true;
      }
      this.laneImpulse = dir * 0.55;
      this.sound.lane();
      this.particles.spray(p.x, p.y + 0.12, p.z + 0.2, 7, 0xdff8ff, -dir * 0.7, 0.4, 0.8, 4.5, 0.45, 0.3, -8);
      return true;
    }
    return false;
  }

  _handlePlayerEvents(e) {
    const p = this.player;
    if (e.jump) {
      this.sound.jump();
      this.dipImpulse = 0.35;
      this.particles.ring(p.x, p.y + 0.06, p.z, 0xffe3a8, 2.2, 0.32);
      this.particles.spray(p.x, p.y + 0.08, p.z + 0.3, 12, 0xffe3a8, 0, 0.25, 1, 6, 0.8, 0.34, -16);
    }
    if (e.land) {
      this.sound.land(e.impact / 20);
      const k = Math.min(1, e.impact / 22);
      this.dipImpulse = -0.5 * k;
      this.shakeAmt = Math.max(this.shakeAmt, 0.28 * k);
      this.particles.ring(p.x, p.y + 0.05, p.z, 0xffe3a8, 2.8 + k * 2, 0.32);
      this.particles.spray(p.x, p.y + 0.08, p.z, 14, 0xf7ece0, 0, 0.18, 0, 6, 1.2, 0.36, -18);
    }
    if (e.slide) {
      this.sound.slide();
      this.dipImpulse = -0.45;
      this.particles.spray(p.x, p.y + 0.15, p.z + 0.35, 12, 0xffd27d, 0, 0.3, 1.2, 5, 0.9, 0.36, -14);
    }
    if (e.fastFall) {
      this.sound.fastFall();
      this.dipImpulse = -0.3;
    }
  }

  fx(type, a, b, c) { this.on.fx(type, a, b, c); }

  /* ---------- world construction ---------- */
  themeAt(distance) { return themeMix(distance) > 0.5 ? 'ny' : 'rio'; }

  addObstacle(kind, lane, zFront, len, theme) {
    const ob = makeBox(kind, LANE_X[lane], zFront, len || 1);
    const variant = kind === 'train' || kind === 'ramp' ? (len || 1) : 0;
    const mesh = new THREE.Mesh(obstacleGeo(kind, theme, variant), PROP_MAT);
    mesh.position.set(LANE_X[lane], 0, ob.z);
    mesh.castShadow = kind !== 'beam';
    mesh.receiveShadow = true;
    ob.lane = lane;
    this.scene.add(mesh);
    ob.mesh = mesh;
    this.obstacles.push(ob);
    return ob;
  }

  addCoin(x, y, z) {
    if (this.coins.length >= MAX_COINS) return;
    this.coins.push({ x, y, z });
  }

  addCoinLine(lane, zFront, n, y = 1.05, step = 2.2) {
    const x = LANE_X[lane];
    for (let i = 0; i < n; i++) this.addCoin(x, y, zFront - i * step);
  }

  addCoinArc(lane, zFront, n, span, peak, baseY = 1.0) {
    const x = LANE_X[lane];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.addCoin(x, baseY + Math.sin(Math.PI * t) * peak, zFront - t * span);
    }
  }

  addPower(kind, lane, z) {
    const mesh = new THREE.Mesh(powerGeo(kind), GLOW_MAT);
    mesh.position.set(LANE_X[lane], 1.3, z);
    this.scene.add(mesh);
    this.powers.push({ kind, x: LANE_X[lane], y: 1.3, z, mesh, spin: Math.random() * 6 });
  }

  /* ---------- main loop ---------- */
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.last) this.last = now;
    let rawDt = (now - this.last) / 1000;
    this.last = now;
    if (rawDt > 0.06) rawDt = 0.06;
    if (rawDt <= 0) return;

    this.time += rawDt;

    // Paused: freeze simulation AND skip GPU work except one repaint on entry/resize.
    if (this.state === 'pause') {
      if (this._pauseDirty) {
        this._pauseDirty = false;
        this.world.update(0, this.camera, this.player.z, this.distance, false);
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    if (this.state === 'menu') this._prewarmTick(6);

    // Pending game-over screen reveal (crash settles before modal appears).
    if (this._pendingOver && this.time >= this._pendingOver.at) {
      const p = this._pendingOver;
      this._pendingOver = null;
      p.showResult();
    }

    if (this.state === 'run') {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - rawDt);
      } else {
        this.accum += rawDt;
        let guard = 0;
        while (this.accum >= SUBSTEP && guard++ < 12 && this.state === 'run') {
          this.stepPhysics(SUBSTEP);
          this.accum -= SUBSTEP;
        }
        if (this.state === 'run') {
          this.stepWorld(rawDt);
          this.particles.update(rawDt, this.player.z + 5);
        }
      }
      this.hudT += rawDt;
      if (this.hudT >= 1 / 30 && this.state === 'run') { this.hudT = 0; this.pushHud(); }
    } else if (this.state === 'menu') {
      this.player.animate(rawDt, 0);
      if (this.player.rig) this.player.rig.root.rotation.y = Math.PI + Math.sin(this.time * 0.55) * 0.16;
      this.particles.update(rawDt, this.player.z + 4);
    } else if (this.state === 'over') {
      const dt = this.slowMo > 0 ? rawDt * 0.32 : rawDt;
      this.slowMo = Math.max(0, this.slowMo - rawDt);
      const p = this.player;
      p.vy -= 58 * dt;
      p.y = Math.max(0, p.y + p.vy * dt);
      p.animate(dt, 0);
      this.updateAuras(dt);
      this.particles.update(dt, p.z + 5);
      this.world.update(dt, this.camera, p.z, this.distance, true);
    }

    if (this.state !== 'over') this.world.update(rawDt, this.camera, this.player.z, this.distance, true);
    this.updateCamera(rawDt);
    this.drawCoins();
    this.drawPowers(rawDt);
    this.renderer.render(this.scene, this.camera);
  }

  stepPhysics(dt) {
    if (this.state !== 'run') return;
    const p = this.player;

    // Speed builds with distance and kicks higher during jetpack.
    const targetSpeed = speedAt(this.distance) + (this.power.jetpack > 0 ? 6.5 : 0);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);
    const sp = this.speed;
    const dz = sp * dt;
    p.z -= dz;
    this.distance += dz;

    this.missionDist += dz;
    if (this.missionDist >= 30) {
      const step30 = Math.floor(this.missionDist / 30) * 30;
      this.missionDist -= step30;
      this.notify(advanceMission('distance', step30));
    }

    this.score += dz * (this.power.double > 0 ? 2 : 1) * (1 + (this.comboMult - 1) * 0.15);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.combo = 0; this.comboMult = 1; }
    }
    if (this.nearTimer > 0) {
      this.nearTimer -= dt;
      if (this.nearTimer <= 0) this.nearChain = 0;
    }
    if (this.invuln > 0) this.invuln -= dt;

    for (const k in this.power) {
      if (this.power[k] > 0) {
        this.power[k] = Math.max(0, this.power[k] - dt);
        if (this.power[k] === 0) this.sound.powerEnd(k);
      }
    }
    p.jetting = this.power.jetpack > 0;

    // Integrate first, then collide with the world in the same tiny substep.
    p.integrate(dt);
    const probe = collide(p, this.obstacles, sp, dt);
    if (probe.pushX) {
      p.x += probe.pushX;
      if (probe.pushLane !== null && probe.pushLane !== undefined) p.lane = probe.pushLane;
      p.vx *= 0.25;
    }
    p.resolveSupport(probe.support, dt);
    const events = p.consumeEvents();
    if (events.jump || events.land || events.slide || events.fastFall) this._handlePlayerEvents(events);

    if (probe.hit && this.invuln <= 0) {
      this.takeHit(probe.hit);
      if (this.state !== 'run') return;
    }

    if (this.invuln <= 0) for (const nm of probe.near) this.awardNearMiss(nm);
    if (probe.slidePass) {
      this.score += 15;
      this.notify(advanceMission('slide', 1));
    }
    // Train mission: count real train roofs once per train — never crates or repeated bounces.
    if (p.grounded && probe.platform && probe.platform.kind === 'train' && !probe.platform._trainCounted) {
      probe.platform._trainCounted = true;
      this.notify(advanceMission('train', 1));
    }

    this._saveClock += dt;
    if (this._saveClock >= 5) { this._saveClock = 0; this._settle(true); }

    this.updateCoins(dt);
  }

  stepWorld(dt) {
    const p = this.player;
    const sp = this.speed;

    // Ground dust / slide sparks.
    this.slideFxT -= dt;
    if (p.sliding && p.grounded && !p.jetting && this.slideFxT <= 0) {
      this.slideFxT = 0.045;
      this.particles.spray(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.08, p.z + 0.35, 3, 0xffd25c, 0, 0.7, 1.4, 5.5, 0.6, 0.25, -22);
      this.particles.spray(p.x, p.y + 0.06, p.z + 0.4, 2, 0xf7e2c4, 0, 0.5, 1, 2.5, 1, 0.3, -8);
    } else if (p.grounded && !p.jetting) {
      this.dustT -= dt;
      if (this.dustT <= 0) {
        this.dustT = 0.065;
        this.particles.spray(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.06, p.z + 0.35, 2, 0xffd9a0, 0, 0.5, 1, 2.2, 0.8, 0.28, -8);
      }
    }

    // Jetpack exhaust + sky coins.
    if (p.jetting) {
      this.particles.spray(p.x, p.y + 0.55, p.z + 0.55, 3, 0xff9e2c, 0, -0.8, 1.2, 6, 0.4, 0.32, -2);
      this.particles.spray(p.x, p.y + 0.55, p.z + 0.55, 1, 0x5ef4ff, 0, -0.6, 1.2, 4, 0.25, 0.2, 0);
      this.skyT -= dt;
      if (this.skyT <= 0) {
        this.skyT = 0.24;
        const lx = LANE_X[p.lane];
        for (let i = 0; i < 3; i++) this.addCoin(lx, 6.2, p.z - 24 - i * 2.5);
      }
    }

    this.cleanObstacles();
    this.level.update();
    p.animate(dt, sp, p.lastSupport || 0);
    this.updateAuras(dt);
    this.recordTrail(dt);

    // Music reacts to speed and jetpack.
    const mix = 0.38 + Math.min(0.58, (this.speed - 14.5) / 34) + (this.power.jetpack > 0 ? 0.15 : 0);
    this.sound.setIntensity(Math.min(1, mix));
    this.sound.setTheme(themeMix(this.distance) > 0.5 ? 'ny' : 'rio');

    // Live best-score crossing celebration (record itself is banked by _settle).
    if (!this.beatBestShown && this.runStartBest > 0 && Math.round(this.score) > this.runStartBest) {
      this.beatBestShown = true;
      if (Math.round(this.score) > this.store.state.best) this.store.state.best = Math.round(this.score);
      this.sound.newBest();
      this.fx('flash', 'rgba(255, 202, 46, .45)');
      this.fx('liveBest');
    }
  }

  recordTrail(dt) {
    const p = this.player;
    const active = p.jetting || this.power.magnet > 0 || this.power.double > 0 || this.speed > 28 || p.sliding;
    this._trailClock = (this._trailClock || 0) + dt;
    if (active && this._trailClock > 0.025) {
      this._trailClock = 0;
      this.trailPts.push({ x: p.x, y: p.y + (p.sliding ? 0.35 : 0.95), z: p.z + 0.35, life: 0.32, max: 0.32 });
    }
    for (let i = this.trailPts.length - 1; i >= 0; i--) {
      this.trailPts[i].life -= dt;
      this.trailPts[i].z += this.speed * dt * 0.75;
      if (this.trailPts[i].life <= 0) this.trailPts.splice(i, 1);
    }
  }

  pushHud() {
    const hs = this.hudState;
    hs.score = Math.round(this.score);
    hs.coins = this.runCoins;
    hs.dist = Math.round(this.distance);
    hs.combo = this.comboMult > 1 ? this.comboMult : 0;
    hs.comboMult = this.comboMult;
    hs.comboTime = this.comboMult > 1 ? Math.max(0, Math.min(1, this.comboTimer / 2.6)) : 0;
    hs.city = themeMix(this.distance) > 0.5 ? 'ny' : 'rio';
    hs.power.magnet = this.power.magnet / (POWER_TIME.magnet * this.perk.magnet);
    hs.power.shield = this.power.shield / (POWER_TIME.shield * this.perk.shield);
    hs.power.double = this.power.double / POWER_TIME.double;
    hs.power.jetpack = this.power.jetpack / POWER_TIME.jetpack;
    this.on.hud(hs);
    const fxRate = (this.speed - 24) / 18 + (this.power.jetpack > 0 ? 0.35 : 0);
    this.fx('speedLines', fxRate);
  }

  probe(dt) { return collide(this.player, this.obstacles, this.speed, dt); }

  takeHit(ob) {
    if (this.invuln > 0 || this.state !== 'run') return;
    if (this.power.shield > 0) {
      this.power.shield = 0;
      this.invuln = 1.4;
      this.shakeAmt = 1.25;
      this.fovKick = 8;
      this.hitStop = 0.045;
      this.combo = 0; this.comboMult = 1;
      ob.nearDone = true; ob._shieldSaved = true;
      if (ob.kind === 'beam') {
        this.player.y = Math.max(this.player.y, 0);
        this.player.slide();
      } else if (ob.kind === 'barrier' || ob.kind === 'crate') {
        // Shatter small obstacles; big trains stay solid and are passed under 1.4 s invulnerability.
        ob.dead = true;
        ob.mesh.visible = false;
        this.particles.burst(ob.x, 1.0, ob.z, 20, 0xffb347, 8, 0.6, -18);
      }
      this.sound.shieldBreak();
      this.particles.burst(this.player.x, this.player.y + 1, this.player.z - 0.6, 34, 0x37e0d0, 10, 0.65, -12);
      this.particles.burst(this.player.x, this.player.y + 1, this.player.z - 0.6, 20, 0xffffff, 13, 0.5, -8);
      this.particles.ring(this.player.x, this.player.y + 1, this.player.z, 0x37e0d0, 6.5, 0.45);
      this.fx('flash', 'rgba(46, 232, 212, .7)');
      this.fx('toastKey', 'shieldSave');
      return;
    }

    // Without a shield: side-shallow hits were already softened by push-out; a real frontal hit ends the run.
    this.gameOver(ob);
  }

  awardNearMiss(nm) {
    this.nearChain = Math.min(10, this.nearChain + 1);
    this.nearTimer = 4;
    this.nearMisses++;
    const pts = (40 + Math.min(4, this.nearChain - 1) * 20) * (this.power.double > 0 ? 2 : 1);
    this.score += pts;
    this.comboTimer = Math.max(this.comboTimer, 2.4);
    this.sound.nearMiss(this.nearChain);
    this.fovKick = Math.max(this.fovKick, 2.2);
    this.shakeAmt = Math.max(this.shakeAmt, 0.12);
    this.particles.spray(nm.x, nm.y, nm.z + 0.5, 10, 0x52f3ff, 0, 0.6, 1.5, 7, 0.8, 0.34, -8);
    if (this.nearChain >= 3) this.particles.ring(this.player.x, this.player.y + 0.6, this.player.z, 0x1fd6c3, 3.5, 0.3);
    this.fx('nearMiss', pts, this.nearChain);
  }

  collect(c) {
    const prevMult = this.comboMult;
    this.combo++;
    this.comboTimer = 2.6;
    this.comboMult = 1 + Math.min(4, Math.floor(this.combo / 8));
    this.score += 10 * this.comboMult * (this.power.double > 0 ? 2 : 1);
    this.coinPickups++;
    this.coinFrac += this.perk.coin;
    const whole = Math.floor(this.coinFrac);
    this.coinFrac -= whole;
    this.runCoins += whole;
    this.sound.coin(this.combo);
    this.particles.burst(c.x, c.y, c.z, 6, 0xffca2e, 6, 0.36, -12);
    if (this.comboMult > prevMult) {
      this.sound.comboUp(this.comboMult);
      this.particles.ring(this.player.x, this.player.y + 1, this.player.z, 0xff4796, 5, 0.4);
      this.fx('comboPopup', this.comboMult);
    }
    const done = advanceMission('coins', 1);
    advanceMission('combo', this.comboMult, 'max');
    this.notify(done);
  }

  notify(done) {
    for (const m of done) {
      this.sound.mission();
      this.on.missionDone(m);
    }
  }

  updateCoins(dt) {
    const p = this.player;
    const sp = this.speed;
    const magnet = this.power.magnet > 0;
    const centerY = p.y + p.height() * 0.5;
    const coins = this.coins;
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];

      if (magnet) {
        const dx = p.x - c.x, dy = centerY - c.y, dz = p.z - c.z;
        if (dz > -2 && dz < 15) {
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < 15) {
            const pull = (4 + (1 - d / 15) * 20) * dt;
            c.x += dx * pull; c.y += dy * pull; c.z += dz * pull * 0.85;
          }
        }
      }

      // Swept Z window handles 35 m/s movement without tunnelling.
      if (Math.abs(c.x - p.x) < 1.08 && Math.abs(c.y - centerY) < 1.4 &&
          c.z <= p.z + 1.05 && c.z >= p.z - 1.5 - sp * dt) {
        this.collect(c);
        coins.splice(i, 1);
        continue;
      }
      if (c.z > p.z + 16) coins.splice(i, 1);
    }

    const powers = this.powers;
    for (let i = powers.length - 1; i >= 0; i--) {
      const pw = powers[i];
      if (Math.abs(pw.x - p.x) < 1.2 && Math.abs(pw.y - centerY) < 1.7 &&
          pw.z <= p.z + 1.1 && pw.z >= p.z - 1.5 - sp * dt) {
        this.activate(pw);
        this.scene.remove(pw.mesh);
        powers.splice(i, 1);
        continue;
      }
      if (pw.z > p.z + 16) { this.scene.remove(pw.mesh); powers.splice(i, 1); }
    }
  }

  activate(pw) {
    const kind = pw.kind;
    const mul = kind === 'magnet' ? this.perk.magnet : kind === 'shield' ? this.perk.shield : 1;
    this.power[kind] = POWER_TIME[kind] * mul;
    this.sound.power(kind);
    this.fovKick = Math.max(this.fovKick, 8);
    this.shakeAmt = Math.max(this.shakeAmt, 0.3);
    const col = POWER_COLOR[kind];
    this.particles.burst(pw.x, pw.y, pw.z, 26, col, 9, 0.6, -10);
    this.particles.burst(this.player.x, this.player.y + 1, this.player.z, 16, 0xffffff, 7, 0.4, -6);
    this.particles.ring(this.player.x, this.player.y + 1, this.player.z, col, 6, 0.45);
    if (kind === 'shield') this.fx('flash', 'rgba(46, 232, 212, .45)');
    else if (kind === 'magnet') this.fx('flash', 'rgba(255, 91, 61, .4)');
    else if (kind === 'double') this.fx('flash', 'rgba(255, 77, 166, .45)');
    this.fx('powerPopup', kind);
    const done = advanceMission('power', 1);
    this.fx('toastPower', kind);
    this.notify(done);
  }

  cleanObstacles() {
    const obs = this.obstacles;
    const limit = this.player.z + 16;
    for (let i = obs.length - 1; i >= 0; i--) {
      const ob = obs[i];
      if (ob.dead || ob.z - ob.hd > limit) {
        if (ob.mesh && ob.mesh.parent) this.scene.remove(ob.mesh);
        obs.splice(i, 1);
      }
    }
  }

  drawCoins() {
    const m = this.coinMesh;
    const arr = m.instanceMatrix.array;
    const n = Math.min(this.coins.length, MAX_COINS);
    const spin = this.time * 5.5;
    for (let i = 0; i < n; i++) {
      const c = this.coins[i];
      const a = spin + i * 0.45;
      const s = Math.sin(a), co = Math.cos(a), tilt = 0.16;
      const o = i * 16;
      arr[o] = co; arr[o + 1] = s * tilt; arr[o + 2] = -s; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = tilt; arr[o + 7] = 0;
      arr[o + 8] = s; arr[o + 9] = -co * tilt; arr[o + 10] = co; arr[o + 11] = 0;
      arr[o + 12] = c.x; arr[o + 13] = c.y + Math.sin(this.time * 4.2 + i * 0.37) * 0.07; arr[o + 14] = c.z; arr[o + 15] = 1;
    }
    m.count = n;
    if (n > 0) m.instanceMatrix.needsUpdate = true;
  }

  drawPowers(dt) {
    for (const pw of this.powers) {
      pw.spin += dt * 2.6;
      pw.mesh.rotation.y = pw.spin;
      pw.mesh.position.y = pw.y + Math.sin(this.time * 3.4 + pw.x) * 0.18;
      pw.mesh.scale.setScalar(1 + Math.sin(this.time * 6 + pw.x) * 0.09);
    }

    // Speed ribbons.
    const tm = this.trailMesh;
    if (!tm) return;
    const arr = tm.instanceMatrix.array;
    let k = 0;
    for (let i = 0; i < this.trailPts.length && k < 18; i++) {
      const tp = this.trailPts[i];
      const len = Math.max(0.3, tp.life / tp.max * 1.8);
      const o = k * 16;
      arr[o] = 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = len; arr[o + 11] = 0;
      arr[o + 12] = tp.x; arr[o + 13] = tp.y; arr[o + 14] = tp.z + len * 0.5; arr[o + 15] = 1;
      k++;
    }
    tm.count = k;
    if (k > 0) tm.instanceMatrix.needsUpdate = true;
  }

  updateAuras(dt) {
    const p = this.player;
    const run = this.state === 'run' || this.state === 'over';
    this.shieldBubble.visible = this.power.shield > 0 && run;
    if (this.shieldBubble.visible) {
      this.shieldBubble.position.set(p.x, p.y + 0.95, p.z);
      this.shieldBubble.rotation.y += dt * 1.4;
      const low = this.power.shield < 3 ? (Math.sin(this.time * 18) > 0 ? 1 : 0.5) : 1;
      this.shieldBubble.material.opacity = 0.22 * low + 0.06;
      this.shieldBubble.scale.setScalar(1 + Math.sin(this.time * 6) * 0.04);
    }
    this.magnetRing.visible = this.power.magnet > 0 && run;
    if (this.magnetRing.visible) {
      this.magnetRing.position.set(p.x, p.y + 0.1, p.z);
      const s = 1.1 + Math.sin(this.time * 8) * 0.3;
      this.magnetRing.scale.set(s, s, 1);
    }
  }

  updateCamera(dt) {
    const cam = this.camera, p = this.player;
    const kdt = Math.min(dt, 0.05);
    if (this.state === 'menu') {
      const k = 1 - Math.exp(-5 * kdt);
      if (this.shopMode) {
        // Frame the courier in the open top band above the shop sheet (head ~8%, feet ~31%).
        cam.position.x += (3.2 - cam.position.x) * k;
        cam.position.y += (2.2 - cam.position.y) * k;
        cam.position.z += (p.z + 9.8 - cam.position.z) * k;
        this._camLook.lerp(this._shopLookTarget || (this._shopLookTarget = new THREE.Vector3()), k);
        this._shopLookTarget.set(0, -1.75, p.z);
        cam.lookAt(this._camLook);
        cam.rotation.z = 0;
        this.fov += (45 - this.fov) * k;
        if (p.rig) p.rig.root.rotation.y = Math.PI * 0.92 + Math.sin(this.time * 0.85) * 0.55;
      } else {
        const tx = 3.1 + Math.sin(this.time * 0.32) * 0.75;
        const tz = p.z + 5.1 + Math.cos(this.time * 0.28) * 0.3;
        cam.position.x += (tx - cam.position.x) * k;
        cam.position.y += (2.15 - cam.position.y) * k;
        cam.position.z += (tz - cam.position.z) * k;
        const lookX = cam.aspect > 1.05 ? -2.4 : 0;
        this._camLook.lerp(this._menuLookTarget || (this._menuLookTarget = new THREE.Vector3()), k);
        this._menuLookTarget.set(lookX, 0.9, p.z - 0.2);
        cam.lookAt(this._camLook);
        cam.rotation.z = 0;
        this.fov += (49 - this.fov) * k;
      }
    } else {
      // Smooth decaying impulses (snappy without jitter accumulation).
      const decay = Math.exp(-11 * kdt);
      this.fovKick *= decay;
      this.laneImpulse *= Math.exp(-9 * kdt);
      this.dipImpulse *= Math.exp(-12 * kdt);
      if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - kdt * 5.5);

      const k = 1 - Math.exp(-11 * kdt);
      const targetX = p.x * 0.66 + this.laneImpulse * 0.7;
      const targetY = 4.35 + p.y * 0.36 + this.dipImpulse - (p.sliding ? 0.38 : 0) + (this.power.jetpack > 0 ? 0.6 : 0);
      const targetZ = p.z + 6.9 + (this.state === 'over' ? 1.5 : 0) + (this.power.jetpack > 0 ? 0.8 : 0);
      cam.position.x += (targetX - cam.position.x) * k;
      cam.position.y += (targetY - cam.position.y) * (1 - Math.exp(-14 * kdt));
      cam.position.z += (targetZ - cam.position.z) * (1 - Math.exp(-15 * kdt));

      const lookY = 1.25 + p.y * 0.5 + (this.state === 'over' ? 0.3 : 0) - (p.sliding ? 0.15 : 0);
      const targetLook = this._targetLook || (this._targetLook = new THREE.Vector3());
      targetLook.set(p.x * 0.85 - this.laneImpulse * 1.2, lookY, p.z - 11);
      this._camLook.lerp(targetLook, 1 - Math.exp(-13 * kdt));
      cam.lookAt(this._camLook);

      if (!this.reducedMotion) {
        const roll = (this.laneImpulse * -0.09 + p.tilt * -0.35);
        cam.rotateZ(roll);
      }

      const motionScale = this.reducedMotion ? 0.12 : 1;
      if (this.shakeAmt > 0.01) {
        const s = this.shakeAmt * 0.42 * motionScale;
        cam.position.x += (Math.random() - 0.5) * s;
        cam.position.y += (Math.random() - 0.5) * s;
      }

      const speedFov = Math.min(15, (this.speed - 14.5) * 0.55);
      const jetFov = this.power.jetpack > 0 ? 7 : 0;
      const targetFov = 57 + speedFov + jetFov + this.fovKick;
      this.fov += (targetFov - this.fov) * (1 - Math.exp(-8 * kdt));
    }
    if (Math.abs(cam.fov - this.fov) > 0.02) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
