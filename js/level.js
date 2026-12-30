/* Level director: scripted easy opening, then a rhythmic build with guaranteed openings. */
import { LANE_X } from './lanes.js';

const pick = a => a[(Math.random() * a.length) | 0];
const shuffle = a => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const t = b[i]; b[i] = b[j]; b[j] = t;
  }
  return b;
};

export function speedAt(distance) {
  const d = Math.max(0, distance);
  // 14.5 m/s easy start -> 24 m/s by ~600 m -> 38 m/s cap, smooth ease-out.
  return 14.5 + 24 * (1 - Math.exp(-d / 820));
}

export function difficultyAt(distance) {
  return Math.max(0, Math.min(1, (distance - 120) / 2200));
}

export class Level {
  constructor(game) {
    this.g = game;
    this.cursor = 0;
    this.powerBudget = 210;
    this.opening = 0;
    this.rowsSpawned = 0;
    this.prevKind = '';
  }

  reset() {
    this.cursor = this.g.player.z - 46;
    this.powerBudget = 150;
    this.opening = 0;
    this.rowsSpawned = 0;
    this.prevKind = '';
  }

  update() {
    const g = this.g;
    let guard = 0;
    while (this.cursor > g.player.z - 230 && guard++ < 14) {
      this.cursor = this.row(this.cursor);
      this.rowsSpawned++;
    }
  }

  row(z) {
    const g = this.g;
    const d = g.distance + (g.player.z - z);
    const diff = difficultyAt(d);
    const theme = g.themeAt(d);
    const sp = speedAt(d);

    // Opening lessons (one action at a time, generous spacing, coin breadcrumbs teach the line).
    if (this.opening < 4) {
      return this.openingRow(z, this.opening++, theme);
    }

    const lanes = shuffle([0, 1, 2]);
    let used = 2, freeLane = lanes[2];
    const r = Math.random();

    if (r < 0.22) {
      this.prevKind = 'jump';
      /* Rhythmic jump line: barriers in 1-2 lanes, coin arcs mark the jump timing. */
      const n = Math.random() < 0.25 + diff * 0.45 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        g.addObstacle('barrier', lanes[i], z, 0.7, theme);
        g.addCoinArc(lanes[i], z + 3.2, 5, 7.4, 1.65, 1.0);
      }
      freeLane = lanes[2];
      g.addCoinLine(freeLane, z + 1, 5, 1.05, 2.4);
      used = 2;
      // Optional rhythmic double-hop in the same lane, spaced by jump arc time (not fixed metres).
      if (Math.random() < diff * 0.35) {
        const hopGap = sp * 0.82; // ~0.25 s of ground between two 0.57 s jumps
        const z2 = z - hopGap;
        g.addObstacle('barrier', lanes[0], z2, 0.7, theme);
        g.addCoinArc(lanes[0], z2 + 3.2, 5, 7.4, 1.65, 1.0);
        used = hopGap + 2;
      }
    } else if (r < 0.37) {
      this.prevKind = 'slide';
      /* Slide line: overhead gantry across all lanes — always passable by sliding anywhere. */
      for (const l of [0, 1, 2]) g.addObstacle('beam', l, z, 0.9, theme);
      freeLane = lanes[0];
      g.addCoinLine(freeLane, z + 2.5, 5, 0.65, 2.1);
      used = 2;
    } else if (r < 0.50) {
      /* Weave: after a full-width slide never demand an immediate 2-lane squeeze. */
      const wantTwo = Math.random() < 0.3 + diff * 0.4 && this.prevKind !== 'slide';
      if (wantTwo && Math.random() < 0.5) {
        g.addObstacle('crate', 0, z, 1.4, theme);
        g.addObstacle('crate', 2, z, 1.4, theme);
        freeLane = 1;
      } else if (wantTwo) {
        const order = Math.random() < 0.5 ? [0, 1, 2] : [2, 1, 0];
        g.addObstacle('crate', order[0], z, 1.4, theme);
        g.addObstacle('crate', order[1], z, 1.4, theme);
        freeLane = order[2];
      } else {
        g.addObstacle('crate', lanes[0], z, 1.4, theme);
        freeLane = lanes[1];
      }
      g.addCoinLine(freeLane, z + 6, 9, 1.05, 2.4);
      used = 3;
      this.prevKind = 'weave';
    } else if (r < 0.80) {
      this.prevKind = 'train';
      /* Train block, often with a ramp up onto the roof (higher coin line, near-miss potential). */
      const lane = lanes[0];
      const L = pick(diff < 0.25 ? [12, 15, 18] : [14, 18, 22, 26]);
      const RL = 7;
      const withRamp = Math.random() < 0.42 + diff * 0.28;
      if (withRamp) {
        g.addObstacle('ramp', lane, z, RL, theme);
        g.addObstacle('train', lane, z - RL, L, theme);
        for (let i = 0; i <= 5; i++) {
          const t = i / 5;
          g.addCoin(LANE_X[lane], 0.95 + 2.7 * t, z - t * RL);
        }
        g.addCoinLine(lane, z - RL - 2, Math.max(3, Math.round(L / 3.2)), 3.25, 3.1);
        used = RL + L + 1;
      } else {
        g.addObstacle('train', lane, z, L, theme);
        used = L + 1;
      }
      freeLane = lanes[1];
      g.addCoinLine(freeLane, z + 2, Math.max(6, Math.min(9, Math.round(used / 2.6))), 1.05, 2.6);
      if (Math.random() < 0.4) g.addCoinLine(lanes[2], z - 4, 5, 1.05, 2.6);
    } else if (r < 0.90 && diff > 0.18) {
      this.prevKind = 'twin';
      /* Twin trains flanking an open centre lane (side near-miss opportunities). */
      const L = pick([12, 16]);
      g.addObstacle('train', 0, z, L, theme);
      g.addObstacle('train', 2, z, L, theme);
      freeLane = 1;
      g.addCoinLine(1, z + 1, Math.max(6, Math.floor(L / 2)), 1.05, 2.3);
      used = L + 1;
    } else {
      this.prevKind = 'ramp';
      /* Free ramp launch with coins hugging the slope then arcing off the lip. */
      freeLane = lanes[0];
      g.addObstacle('ramp', freeLane, z, 7, theme);
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        g.addCoin(LANE_X[freeLane], 0.95 + 2.7 * t, z - t * 7);
      }
      for (let i = 1; i <= 4; i++) {
        const t = i / 4;
        g.addCoin(LANE_X[freeLane], 3.65 + Math.sin(t * Math.PI) * 1.1, z - 7 - t * 6);
      }
      used = 10;
    }

    // Breathing room scales with speed AND eases off at higher difficulty.
    const timeGap = 1.18 - diff * 0.32; // seconds of travel between rows
    const gap = Math.max(13, sp * (timeGap + Math.random() * 0.24));

    this.powerBudget -= used + gap;
    if (this.powerBudget <= 0) {
      const kind = pick(diff < 0.15 ? ['magnet', 'shield', 'jetpack'] : ['magnet', 'shield', 'double', 'jetpack']);
      g.addPower(kind, freeLane, z + 5);
      this.powerBudget = 230 + Math.random() * 150;
    }

    return z - used - gap;
  }

  openingRow(z, step, theme) {
    const g = this.g;
    let nextZ = z;
    if (step === 0) {
      g.addObstacle('barrier', 1, z, 0.7, theme);
      g.addCoinArc(1, z + 3.2, 5, 7.4, 1.65, 1.0);
      g.addCoinLine(0, z - 2, 4, 1.05, 2.4);
      nextZ = z - 2; this.prevKind = 'jump';
    } else if (step === 1) {
      for (const l of [0, 1, 2]) g.addObstacle('beam', l, z, 0.9, theme);
      g.addCoinLine(1, z + 2.5, 6, 0.65, 2.1);
      nextZ = z - 2; this.prevKind = 'slide';
    } else if (step === 2) {
      g.addObstacle('crate', 0, z, 1.4, theme);
      g.addObstacle('crate', 2, z, 1.4, theme);
      g.addCoinLine(1, z + 5, 9, 1.05, 2.4);
      nextZ = z - 3; this.prevKind = 'weave';
    } else {
      g.addObstacle('ramp', 1, z, 7, theme);
      g.addObstacle('train', 1, z - 7, 14, theme);
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        g.addCoin(LANE_X[1], 0.95 + 2.7 * t, z - t * 7);
      }
      g.addCoinLine(1, z - 9, 4, 3.25, 3.2);
      g.addCoinLine(0, z + 1, 7, 1.05, 2.6);
      g.addCoinLine(2, z + 1, 7, 1.05, 2.6);
      g.addPower('shield', 0, z - 26);
      nextZ = z - 22; this.prevKind = 'train';
    }
    return nextZ - Math.max(17, speedAt(0) * 1.28);
  }
}
