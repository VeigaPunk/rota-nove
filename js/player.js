/* Player physics and expressive courier animation (forward = -z). */
import * as THREE from 'three';
import { buildRunner } from './characters.js';
import { LANE_X } from './lanes.js';

export { LANE_X };

export const GRAVITY = 64;
export const JUMP_V = 18.4;
export const SLIDE_TIME = 0.62;
const JUMP_BUFFER = 0.14, COYOTE_TIME = 0.105;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const blend = (cur, target, k) => cur + (target - cur) * k;

export class Player {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rig = null;
    this.vx = 0; this.vy = 0;
    this.slideAge = 0;
    this.fastFall = false;
    this.jumpBuffer = 0; this.coyoteTimer = 0;
    this.events = { jump: 0, land: 0, slide: 0, fastFall: 0, impact: 0 };
    this.reset();
    this.x = 0; this.y = 0; this.z = 0;
    this.lane = 1; this.grounded = true;
  }

  setCharacter(def) {
    if (this.rig) {
      this.group.remove(this.rig.root);
      this.rig.root.traverse(o => {
        if (o.isMesh) {
          o.geometry.dispose();
          if (o === this.rig.shadow) o.material.dispose();
        }
      });
    }
    this.rig = buildRunner(def);
    this.group.add(this.rig.root);
  }

  reset() {
    this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0;
    this.lane = 1; this.grounded = true;
    this.sliding = false; this.slideT = 0; this.slideAge = 0; this.fastFall = false;
    this.jetting = false; this.dead = false;
    this.tilt = 0; this.deathSpin = 0; this.squash = 0; this.lastSupport = 0;
    this.jumpBuffer = 0; this.coyoteTimer = 0;
    this.slideBlend = 0; this.airBlend = 0; this.runBlend = 0; this.jetBlend = 0;
    this.phase = 0; this.idleTime = 0;
    this.events = { jump: 0, land: 0, slide: 0, fastFall: 0, impact: 0 };
    if (this.rig) {
      this.rig.root.rotation.set(0, 0, 0);
      this.rig.root.position.set(0, 0, 0);
      this.rig.body.scale.set(1, 1, 1);
      this.rig.body.rotation.set(0, 0, 0);
      this.rig.body.position.set(0, 0.88, 0);
      this.rig.head.rotation.set(0, 0, 0);
      this.rig.scarf.rotation.set(0, 0, 0);
      this.rig.jet.visible = false;
      this.rig.shadow.visible = true;
    }
    this.group.position.set(0, 0, 0);
  }

  consumeEvents() {
    const e = { ...this.events };
    this.events = { jump: 0, land: 0, slide: 0, fastFall: 0, impact: 0 };
    return e;
  }

  // Collision height is slightly tighter than the visual mesh for fair grazing passes.
  height() { return this.sliding ? 0.82 : 1.62; }

  _doJump() {
    this.vy = JUMP_V;
    this.grounded = false;
    this.sliding = false;
    this.fastFall = false;
    this.slideT = 0;
    this.jumpBuffer = 0;
    this.coyoteTimer = 0;
    this.squash = -0.9; // stretch upward on take-off
    this.events.jump++;
    return true;
  }

  jump() {
    if (this.jetting || this.dead) return false;
    if (this.grounded || this.coyoteTimer > 0) return this._doJump();
    this.jumpBuffer = JUMP_BUFFER; // remember a press just before touchdown
    return false;
  }

  slide() {
    if (this.jetting || this.dead) return false;
    if (!this.grounded) {
      // Mid-air down-swipe slams down and flows into a ground slide on touchdown.
      this.vy = Math.min(this.vy, -26);
      this.fastFall = true;
      if (!this.sliding) this.events.fastFall++;
      this.sliding = true;
      this.slideAge = 0;
      this.slideT = 0.44;
      return true;
    }
    const fresh = !this.sliding;
    this.sliding = true;
    this.fastFall = false;
    this.slideAge = 0;
    this.slideT = SLIDE_TIME;
    if (fresh) this.events.slide++;
    return true;
  }

  moveLane(dir) {
    const n = clamp(this.lane + dir, 0, 2);
    if (n === this.lane) return false;
    this.lane = n;
    return true;
  }

  _integrate(dt) {
    // Critically damped-ish spring: ~0.14 s lane change with continuous velocity on re-swipe.
    const targetX = LANE_X[this.lane];
    const w = 38, zeta = 0.92;
    const ax = (targetX - this.x) * w * w - 2 * zeta * w * this.vx;
    this.vx += ax * dt;
    this.x += this.vx * dt;
    if (this.x < -2.92) { this.x = -2.92; this.vx = Math.max(0, this.vx); }
    if (this.x > 2.92) { this.x = 2.92; this.vx = Math.min(0, this.vx); }
    this.tilt = blend(this.tilt, clamp(-this.vx * 0.031, -0.38, 0.38), 1 - Math.exp(-18 * dt));

    if (this.jetting) {
      const prevY = this.y;
      this.y += (6.2 - this.y) * (1 - Math.exp(-5.2 * dt));
      this.vy = (this.y - prevY) / Math.max(1e-5, dt);
      this.grounded = false;
    } else {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
    }
  }

  _resolve(support, dt) {
    this.lastSupport = support;
    const wasGrounded = this.grounded;
    const impactVy = this.vy;
    if (this.jetting) {
      this.grounded = false;
    } else if (this.y <= support && this.vy <= 0) {
      const landed = !wasGrounded && impactVy < -4.5;
      this.y = support;
      this.vy = 0;
      this.grounded = true;
      if (landed) {
        this.squash = clamp(-impactVy * 0.048, 0.55, 1.35);
        this.events.land++;
        this.events.impact = Math.max(this.events.impact, -impactVy);
      }
    } else {
      this.grounded = false;
    }

    if (this.grounded) this.coyoteTimer = COYOTE_TIME;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.sliding) {
      this.slideAge += dt;
      if (this.grounded) {
        this.slideT -= dt;
        if (this.slideT <= 0) { this.sliding = false; this.fastFall = false; this.slideT = 0; }
      } else if (this.fastFall) {
        this.slideT = Math.max(this.slideT, 0.44); // landing preserves the slide
      }
    }

    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0 && !this.jetting && (this.grounded || this.coyoteTimer > 0)) {
      this._doJump();
    }
  }

  /* Compatibility helper for simple callers; Game uses integrate + resolveSupport per substep. */
  step(dt, speed, support = 0) {
    const n = Math.max(1, Math.ceil(dt * 90));
    const h = dt / n;
    for (let i = 0; i < n; i++) { this._integrate(h); this._resolve(support, h); }
  }

  integrate(dt) { this._integrate(dt); }
  resolveSupport(support, dt) { this._resolve(support, dt); }

  animate(dt, speed, support = 0) {
    const rig = this.rig;
    if (!rig) return;
    this.idleTime += dt;

    const running = speed > 0.5 && this.grounded && !this.sliding && !this.jetting;
    this.phase += dt * (running ? 7.5 + speed * 0.76 : 3.2);
    this.squash = blend(this.squash, 0, 1 - Math.exp(-10 * dt));

    const sb = this.slideBlend = blend(this.slideBlend, this.sliding ? 1 : 0, 1 - Math.exp(-25 * dt));
    const ab = this.airBlend = blend(this.airBlend, (this.grounded || this.jetting) ? 0 : 1, 1 - Math.exp(-16 * dt));
    const jb = this.jetBlend = blend(this.jetBlend || 0, this.jetting ? 1 : 0, 1 - Math.exp(-10 * dt));
    const rb = this.runBlend = blend(this.runBlend, running ? 1 : 0, 1 - Math.exp(-16 * dt));
    const idle = Math.max(0, 1 - Math.max(rb, sb, ab, jb));

    const s = Math.sin(this.phase);
    const stride = s * (0.8 + Math.min(0.25, speed * 0.006)) * rb;

    let legL = stride, legR = -stride;
    let kneeL = -(0.16 + Math.max(0, -Math.sin(this.phase + 0.7)) * 1.12) * rb;
    let kneeR = -(0.16 + Math.max(0, Math.sin(this.phase + 0.7)) * 1.12) * rb;
    let armL = -s * 0.92 * rb, armR = s * 0.92 * rb;
    let elbL = 0.85 * rb + 0.25, elbR = 0.85 * rb + 0.25;

    legL = legL * (1 - idle) + -0.06 * idle;
    legR = legR * (1 - idle) + 0.08 * idle;
    kneeL *= 1 - idle; kneeR *= 1 - idle;
    armL = armL * (1 - idle) + (-0.16 + Math.sin(this.idleTime * 1.7) * 0.05) * idle;
    armR = armR * (1 - idle) + (2.15 + Math.sin(this.idleTime * 3.4) * 0.24) * idle;
    elbL = elbL * (1 - idle) + 0.35 * idle;
    elbR = elbR * (1 - idle) + 0.65 * idle;

    const legTuck = this.vy > 2 ? 1.05 : 0.65;
    const jLegL = legTuck, jLegR = -0.48, jKneeL = -1.25, jKneeR = -0.55;
    legL = legL * (1 - ab) + jLegL * ab; legR = legR * (1 - ab) + jLegR * ab;
    kneeL = kneeL * (1 - ab) + jKneeL * ab; kneeR = kneeR * (1 - ab) + jKneeR * ab;
    armL = armL * (1 - ab) + 2.05 * ab; armR = armR * (1 - ab) + 2.35 * ab;
    elbL = elbL * (1 - ab) + 0.35 * ab; elbR = elbR * (1 - ab) + 0.35 * ab;

    const sLegL = 1.18, sLegR = 0.32, sKneeL = -0.12, sKneeR = -1.45;
    legL = legL * (1 - sb) + sLegL * sb; legR = legR * (1 - sb) + sLegR * sb;
    kneeL = kneeL * (1 - sb) + sKneeL * sb; kneeR = kneeR * (1 - sb) + sKneeR * sb;
    armL = armL * (1 - sb) + 1.25 * sb; armR = armR * (1 - sb) + 0.55 * sb;
    elbL = elbL * (1 - sb) + 0.4 * sb; elbR = elbR * (1 - sb) + 0.8 * sb;

    if (jb > 0.001) {
      legL = blend(legL, -0.2 + Math.sin(this.phase * 1.7) * 0.12, jb);
      legR = blend(legR, 0.16 - Math.sin(this.phase * 1.7) * 0.12, jb);
      kneeL = blend(kneeL, -0.38, jb); kneeR = blend(kneeR, -0.3, jb);
      armL = blend(armL, 0.72, jb); armR = blend(armR, 0.72, jb);
      elbL = blend(elbL, 1.45, jb); elbR = blend(elbR, 1.45, jb);
    }

    rig.legL.rotation.x = legL; rig.legR.rotation.x = legR;
    rig.legL.position.y = rig.legR.position.y = 0.88 - sb * 0.48;
    rig.legL.position.z = rig.legR.position.z = sb * 0.22;
    rig.kneeL.rotation.x = kneeL; rig.kneeR.rotation.x = kneeR;
    rig.armL.rotation.x = armL; rig.armR.rotation.x = armR;
    rig.elbowL.rotation.x = elbL; rig.elbowR.rotation.x = elbR;
    rig.armL.rotation.z = -0.1 - ab * 0.22 + sb * 0.2;
    rig.armR.rotation.z = 0.1 + ab * 0.22 - sb * 0.1;

    const stepBob = running ? Math.abs(Math.sin(this.phase)) * 0.09 : 0;
    const breathe = idle * Math.sin(this.idleTime * 2.4) * 0.012;
    rig.body.position.y = 0.88 + stepBob + breathe - sb * 0.47 - jb * 0.12;
    rig.body.position.z = sb * 0.24 - ab * 0.04;
    rig.body.scale.set(1 + this.squash * 0.1, 1 - this.squash * 0.11, 1 + this.squash * 0.06);

    const runLean = -0.2 - Math.min(0.14, speed * 0.0035);
    rig.body.rotation.x = runLean * rb * (1 - ab * 0.65) + (-0.12 * jb) + (1.08 * sb) + (-0.03 * idle);
    rig.body.rotation.y = -s * 0.11 * rb + idle * Math.sin(this.idleTime * 0.75) * 0.16;
    rig.body.rotation.z = s * 0.035 * rb + clamp(this.vx * 0.012, -0.16, 0.16);
    rig.head.rotation.x = -runLean * 0.65 * rb - sb * 0.52 - jb * 0.1;
    rig.head.rotation.y = idle * Math.sin(this.idleTime * 0.9) * 0.28;
    rig.head.rotation.z = -s * 0.04 * rb;

    rig.scarf.rotation.x = 0.12 + Math.sin(this.phase * 0.6 + this.idleTime * 4) * (0.12 + rb * 0.18) - jb * 0.25;
    rig.scarf.rotation.y = Math.sin(this.phase * 0.7) * 0.12;

    rig.shadow.position.y = support - this.y + 0.025;
    const shadowScale = Math.max(0.42, 1 - Math.max(0, this.y - support) * 0.08);
    rig.shadow.scale.setScalar(shadowScale);
    rig.shadow.visible = !this.jetting && !this.dead && shadowScale > 0.45;

    rig.jet.visible = this.jetting;
    if (this.jetting) {
      const f = 0.85 + Math.sin(this.phase * 7.5) * 0.22;
      rig.jet.children.forEach((child, i) => { if (i % 2 === 1) child.scale.set(1, f, 1); });
    }

    if (this.dead) {
      this.deathSpin += dt * 9;
      rig.root.rotation.x = Math.min(1.48, this.deathSpin);
      rig.root.position.y = Math.sin(Math.min(1, this.deathSpin / 1.48) * Math.PI) * 0.35;
    } else {
      rig.root.rotation.x = 0;
      rig.root.position.y = 0;
    }

    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.z = this.tilt;
  }
}
