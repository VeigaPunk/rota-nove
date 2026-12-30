/* Shared obstacle specs and fair collision: real platforms, push-out scrapes and true near misses. */
export const PLAYER_HW = 0.26;

export const OBSTACLE_SPECS = {
  barrier: { hw: 0.86, bottom: 0, top: 1.05 },
  beam: { hw: 0.86, bottom: 1.45, top: 2.62, beam: true },
  crate: { hw: 0.80, bottom: 0, top: 2.2 },
  train: { hw: 0.90, bottom: 0, top: 2.7 },
  ramp: { hw: 0.94, bottom: 0, top: 2.7, ramp: true }
};

export function makeBox(kind, laneX, zFront, len) {
  const s = OBSTACLE_SPECS[kind] || OBSTACLE_SPECS.barrier;
  const hd = kind === 'barrier' ? 0.3 : kind === 'beam' ? 0.38 : kind === 'crate' ? 0.62 : len / 2;
  return { kind, x: laneX, z: zFront - hd, hw: s.hw, hd, top: s.top, bottom: s.bottom, len, dead: false };
}

/* Returns { support, platform, onRamp, hit, pushX, slidePass, near }.
   - Barriers are obstacles to clear, never platforms: skimming over one never triggers a fake landing.
   - Real platforms (trains, crates) support only when feet are at/above deck and descending. */
export function collide(p, obstacles, speed, dt) {
  const hw = PLAYER_HW, hd = 0.34;
  const h = p.height();
  let support = 0, platform = null, onRamp = false, hit = null, pushX = 0, pushLane = null;
  let slidePass = false;
  const near = [];

  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (ob.dead) continue;

    /* ---- ramps: smooth climb support, never lethal ---- */
    if (ob.kind === 'ramp') {
      if (Math.abs(ob.x - p.x) <= ob.hw + hw * 0.6 &&
          ob.z - ob.hd <= p.z + hd && ob.z + ob.hd >= p.z - hd) {
        const t = (ob.z + ob.hd - p.z) / (ob.hd * 2);
        const rh = ob.top * Math.max(0, Math.min(1, t));
        if (rh > support) { support = rh; onRamp = true; platform = ob; }
      }
      continue;
    }

    const dzOverlap = Math.min(ob.z + ob.hd, p.z + hd) - Math.max(ob.z - ob.hd, p.z - hd);
    const dx = p.x - ob.x;
    const latGap = Math.abs(dx) - (ob.hw + hw);
    const overlap = dzOverlap > 0 && latGap < 0;
    const passedFront = ob.z + ob.hd > p.z + hd; // obstacle nose has moved behind player's rear edge

    /* ---- beams: slide under (routine slides are NOT near misses) ---- */
    if (ob.kind === 'beam') {
      if (overlap) {
        if (p.y + h > ob.bottom + 0.03 && p.y < ob.top) { hit = ob; break; }
        if (!ob.slideDone) { ob.slideDone = true; slidePass = true; }
      }
      if (!ob.nearDone && passedFront) {
        ob.nearDone = true;
        if (ob._lateSlide && !ob._shieldSaved) near.push({ kind: 'slide', x: p.x, y: p.y + 0.8, z: p.z });
      }
      continue;
    }

    /* ---- solids ---- */
    if (overlap && ob.kind !== 'barrier') {
      ob._minClear = Math.min(ob._minClear ?? Infinity, p.y - ob.top);
    }
    if (ob.kind === 'barrier' && dzOverlap > 0 && Math.abs(dx) < ob.hw + hw) {
      ob._minClear = Math.min(ob._minClear ?? Infinity, p.y - ob.top);
    }

    if (overlap) {
      if (ob.kind === 'barrier') {
        // Cleanly over the bar? Fly on through — no platform snap, no landing thud.
        if (p.y < ob.top - 0.14) {
          const pastFront = (ob.z + ob.hd) - p.z > 0.45;
          if (pastFront && latGap > -0.36) {
            const dir = dx >= 0 ? 1 : -1;
            pushX += dir * Math.max(0.04, -latGap + 0.03);
            pushLane = Math.max(0, Math.min(2, (ob.lane ?? p.lane) + dir));
            ob._sideGraze = true;
          } else {
            hit = ob;
            break;
          }
        }
      } else if (p.y >= ob.top - (ob.kind === 'train' ? 0.28 : 0.22)) {
        // Train/crate roof landing (only real platforms support).
        if (ob.top > support) { support = ob.top; platform = ob; onRamp = false; }
      } else if (p.y + h > ob.bottom + 0.05) {
        const pastFront = (ob.z + ob.hd) - p.z > 0.42;
        if (pastFront && latGap > -0.38) {
          const dir = dx >= 0 ? 1 : -1;
          pushX += dir * Math.max(0.04, -latGap + 0.04);
          pushLane = Math.max(0, Math.min(2, (ob.lane ?? p.lane) + dir));
          ob._sideGraze = true;
        } else {
          hit = ob;
          break;
        }
      }
    }

    // Award genuine near misses once per obstacle, after clearing cleanly.
    const clearedDepth = (ob.z - ob.hd) > p.z + hd - 0.2;
    if (!ob.nearDone && !ob._shieldSaved) {
      if (clearedDepth && ob.kind === 'barrier' && ob._minClear !== undefined && ob._minClear >= -0.05 && ob._minClear <= 0.42) {
        ob.nearDone = true;
        near.push({ kind: 'jump', x: p.x, y: ob.top + 0.4, z: p.z });
      } else if (passedFront && (ob._sideGraze || ob._dodgedLate)) {
        ob.nearDone = true;
        near.push({ kind: 'dodge', x: (p.x + ob.x) * 0.5, y: p.y + 1.0, z: p.z });
      } else if (clearedDepth && ob._minClear !== undefined && ob.kind === 'crate' && ob._minClear >= 0 && ob._minClear <= 0.38) {
        ob.nearDone = true;
        near.push({ kind: 'jump', x: p.x, y: ob.top + 0.4, z: p.z });
      }
    }
  }

  return { support, platform, onRamp, hit, pushX: Math.max(-0.45, Math.min(0.45, pushX)), pushLane, slidePass, near };
}
