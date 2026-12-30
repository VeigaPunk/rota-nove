/* Geometry helpers: coloured parts merged into a single draw-call mesh. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export function glow(hex, k = 1) {
  return new THREE.Color(hex).multiplyScalar(k);
}

export function part(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = geo.clone();
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _v.set(pos[0], pos[1], pos[2]);
  _s.set(scale[0], scale[1], scale[2]);
  _m.compose(_v, _q, _s);
  g.applyMatrix4(_m);
  if (!g.attributes.normal) g.computeVertexNormals();

  if (color instanceof THREE.Color) _c.copy(color);
  else _c.set(color);

  const count = g.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Drop non-essential attributes so custom and primitive shapes always merge.
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

export function merge(parts) {
  const mixed = parts.some(p => !p.index);
  const ready = mixed ? parts.map(p => (p.index ? p.toNonIndexed() : p)) : parts;
  const g = mergeGeometries(ready, false);
  ready.forEach((p, i) => { p.dispose(); if (p !== parts[i]) parts[i].dispose(); });
  if (!mixed) parts.forEach(p => p.dispose());
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/* Ramp wedge: ground at +z, height h at -z (the running direction). */
export function wedgeGeo(w, h, l) {
  const hw = w / 2, hl = l / 2;
  const pos = [
    -hw, 0, hl, hw, 0, hl,
    -hw, 0, -hl, hw, 0, -hl,
    -hw, h, -hl, hw, h, -hl
  ];
  const idx = [0, 2, 3, 0, 3, 1, 2, 4, 5, 2, 5, 3, 0, 4, 2, 1, 3, 5, 0, 1, 5, 0, 5, 4];
  const uv = [0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* Rounded lathe silhouette from [radius, y] pairs. */
export function latheGeo(points, segments = 14) {
  return new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), segments);
}

/* Tube along control points for cables, fronds and scarves. */
export function tubeGeo(points, radius = 0.05, tubular = 12, radial = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubular, radius, radial, false);
}
