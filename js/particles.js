/* Particles: pooled point sparks/dust, directional cones and expanding shockwave rings. */
import * as THREE from 'three';

export class Particles {
  constructor(scene, max = 360) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.list = [];
    this.pool = [];
    for (let i = 0; i < max; i++) this.pool.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, drag: 0, life: 0, max: 1, g: 0, r: 1, gc: 1, b: 1 });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.geo = geo;

    this.mat = new THREE.PointsMaterial({
      size: 0.3, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
    this._c = new THREE.Color();

    // Pooled shockwave rings (4 total draw calls max when active).
    this.rings = [];
    const rGeo = new THREE.RingGeometry(0.72, 1, 24);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false
      }));
      m.visible = false;
      m.renderOrder = 5;
      scene.add(m);
      this.rings.push({ mesh: m, life: 0, max: 1, grow: 6 });
    }
  }

  _push(x, y, z, vx, vy, vz, color, life, gravity, drag = 1.5) {
    if (!this.pool.length) return;
    const p = this.pool.pop();
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life; p.g = gravity; p.drag = drag;
    p.r = this._c.r; p.gc = this._c.g; p.b = this._c.b;
    this.list.push(p);
  }

  burst(x, y, z, n, color, speed = 5, life = 0.45, gravity = -14) {
    this._c.set(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.35) * 1.5;
      const sp = speed * (0.45 + Math.random() * 0.85);
      this._push(x, y, z, Math.cos(a) * sp, Math.sin(e) * sp + speed * 0.35, Math.sin(a) * sp * 0.7, color, life * (0.65 + Math.random() * 0.65), gravity);
    }
  }

  /* Directional spray: cone around (dirX, dirY, dirZ), plus spread. */
  spray(x, y, z, n, color, dx, dy, dz, speed = 8, spread = 0.5, life = 0.45, gravity = -12) {
    this._c.set(color);
    for (let i = 0; i < n; i++) {
      const s = speed * (0.45 + Math.random() * 0.85);
      this._push(
        x, y, z,
        (dx + (Math.random() - 0.5) * spread * 2) * s,
        (dy + (Math.random() - 0.5) * spread * 2) * s,
        (dz + (Math.random() - 0.5) * spread * 2) * s,
        color, life * (0.6 + Math.random() * 0.7), gravity, 2.2
      );
    }
  }

  ring(x, y, z, color, maxRadius = 4.5, dur = 0.42) {
    const r = this.rings.find(r => r.life <= 0) || this.rings[0];
    r.life = dur; r.max = dur; r.grow = maxRadius;
    r.mesh.material.color.set(color);
    r.mesh.position.set(x, y, z);
    r.mesh.scale.setScalar(0.4);
    r.mesh.visible = true;
  }

  update(dt, cullZ) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0 || p.z > cullZ) {
        list[i] = list[list.length - 1];
        list.pop();
        this.pool.push(p);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vz *= damp;
      p.vy = p.vy * damp + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    const n = Math.min(list.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const k = p.life / p.max;
      const kk = k * k;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r * kk; this.col[i * 3 + 1] = p.gc * kk; this.col[i * 3 + 2] = p.b * kk;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;

    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const t = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.4 + t * r.grow);
      r.mesh.material.opacity = (1 - t) * 0.75;
    }
  }

  clear() {
    while (this.list.length) this.pool.push(this.list.pop());
    this.geo.setDrawRange(0, 0);
    for (const r of this.rings) { r.life = 0; r.mesh.visible = false; }
  }
}
