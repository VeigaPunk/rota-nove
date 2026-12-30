/* Art direction: bold silhouettes, saturated local colour and shared vertex-lit materials. */
import * as THREE from 'three';
import { part, merge, glow, wedgeGeo, latheGeo, tubeGeo } from './geo.js';

/* Values brighter than 1.0 become emissive light sources, so windows and signs glow
   without extra lights or draw calls. */
export const PROP_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.62, metalness: 0.12
});
PROP_MAT.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n#if defined( USE_COLOR )\n\ttotalEmissiveRadiance += max( vColor.rgb - vec3( 1.0 ), vec3( 0.0 ) ) * 0.95;\n#endif'
  );
};
PROP_MAT.customProgramCacheKey = () => 'rota9-vertex-emissive-1';

export const GLOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const SPH = new THREE.SphereGeometry(0.5, 12, 8);
const CONE = new THREE.ConeGeometry(0.5, 1, 8);
const CONE4 = new THREE.ConeGeometry(0.5, 1, 4);
const QUAD = new THREE.PlaneGeometry(1, 1);
const RING = new THREE.TorusGeometry(0.5, 0.055, 6, 20);

const cache = new Map();
function cached(key, build) {
  let g = cache.get(key);
  if (!g) { g = build(); cache.set(key, g); }
  return g;
}

function seeded(seed) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

/* ============================ RIO ============================ */
function palm(variant) {
  const r = seeded(40 + variant);
  const lean = (r() - 0.5) * 0.24;
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const y = 0.65 + i * 1.3;
    const x = Math.sin(lean) * y;
    parts.push(part(CYL6, i % 2 ? 0x8c6040 : 0x735035, [x, y, 0], [0, 0, -lean], [0.34 - i * 0.035, 1.42, 0.34 - i * 0.035]));
  }
  const tx = Math.sin(lean) * 5.1, ty = 5.25;
  parts.push(part(SPH, 0x6d442b, [tx, ty, 0], [0, 0, 0], [0.55, 0.4, 0.55]));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    parts.push(part(SPH, 0x6b4a25, [tx + Math.cos(a) * 0.22, ty - 0.2, Math.sin(a) * 0.22], [0, 0, 0], [0.24, 0.26, 0.24]));
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.25;
    const col = i % 2 ? 0x1f8a4c : 0x36aa59;
    for (let s = 0; s < 3; s++) {
      const dist = 0.6 + s * 0.95;
      const drop = s * s * 0.2;
      parts.push(part(BOX, col,
        [tx + Math.sin(a) * dist, ty + 0.35 - drop, Math.cos(a) * dist],
        [0.18 + s * 0.27, a, 0],
        [0.5 - s * 0.11, 0.055, 1.35 - s * 0.18]));
    }
  }
  return merge(parts);
}

function house(seed) {
  const r = seeded(101 + seed);
  const walls = [0xffc857, 0xff7757, 0x3ec6b8, 0xf5efe0, 0xf15b78, 0x4c9be8];
  const wall = walls[seed % walls.length];
  const trim = [0xffffff, 0x173b52, 0xd9442b][seed % 3];
  const w = 3.5 + r() * 2, h = 3.2 + r() * 3.2, d = 3.4 + r() * 1.8;
  const parts = [];
  parts.push(part(BOX, wall, [0, h / 2, 0], [0, 0, 0], [w, h, d]));
  parts.push(part(BOX, 0xc95332, [0, h + 0.14, 0], [0, 0, 0], [w + 0.35, 0.28, d + 0.35]));
  // Balcony and awning facing the street.
  parts.push(part(BOX, trim, [0, h * 0.58, d / 2 + 0.42], [0, 0, 0], [w * 0.86, 0.12, 0.95]));
  parts.push(part(BOX, wall === 0xf5efe0 ? 0x18a999 : 0xfff2d8, [0, h * 0.78, d / 2 + 0.45], [0.24, 0, 0], [w * 0.88, 0.1, 1.15]));
  for (const sx of [-1, 1]) {
    parts.push(part(BOX, 0x233649, [sx * w * 0.25, h * 0.68, d / 2 + 0.04], [0, 0, 0], [0.78, 0.95, 0.08]));
    parts.push(part(QUAD, glow(0xffd277, 1.7), [sx * w * 0.25, h * 0.68, d / 2 + 0.09], [0, 0, 0], [0.58, 0.72, 1]));
    parts.push(part(BOX, 0x1f3245, [sx * w * 0.25, h * 0.25, d / 2 + 0.04], [0, 0, 0], [0.72, 0.85, 0.08]));
  }
  parts.push(part(BOX, 0x172a3b, [0, 1.05, d / 2 + 0.05], [0, 0, 0], [0.85, 1.9, 0.08]));
  // Rooftop water tank and railings.
  parts.push(part(CYL, 0x2b7d8c, [w * 0.22, h + 0.78, -d * 0.12], [0, 0, 0], [1.05, 1.05, 1.05]));
  parts.push(part(CONE, 0x236674, [w * 0.22, h + 1.4, -d * 0.12], [0, 0, 0], [1.18, 0.3, 1.18]));
  parts.push(part(BOX, trim, [0, h * 0.58 + 0.45, d / 2 + 0.86], [0, 0, 0], [w * 0.86, 0.06, 0.06]));
  return merge(parts);
}

function hill(seed) {
  const r = seeded(300 + seed);
  const parts = [];
  const greens = [0x18563e, 0x216d47, 0x2c8450, 0x134737];
  parts.push(part(DODE(), greens[seed % 4], [0, 2, 0], [0, r() * 2, 0], [26, 26, 22]));
  parts.push(part(SPH, 0x267349, [-9, 1, 5], [0, 0, 0], [22, 16, 18]));
  parts.push(part(SPH, 0x39a35a, [7, 3, 6], [0, 0, 0], [13, 13, 12]));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    parts.push(part(SPH, greens[(i + 1) % 4], [Math.cos(a) * 8, 2 + (i % 3) * 3, Math.sin(a) * 6], [0, 0, 0], [7, 6, 7]));
  }
  return merge(parts);
}
function DODE() { return new THREE.DodecahedronGeometry(0.5, 1); }

function umbrella(seed) {
  const cols = [[0xff4d3d, 0xfff4dc], [0xffc928, 0x1a62d8], [0x16bfa8, 0xfff4dc], [0xff5e9e, 0xffd23f]][seed % 4];
  const parts = [];
  parts.push(part(CYL6, 0xf2ead8, [0, 1.15, 0], [0, 0, 0], [0.08, 2.3, 0.08]));
  for (let i = 0; i < 8; i++) {
    const g = new THREE.CylinderGeometry(0.04, 1.5, 0.48, 3, 1, false, i * Math.PI / 4, Math.PI / 4 + 0.01);
    parts.push(part(g, cols[i % 2], [0, 2.15, 0]));
  }
  parts.push(part(SPH, cols[0], [0, 2.43, 0], [0, 0, 0], [0.14, 0.16, 0.14]));
  for (const sx of [-1, 1]) {
    parts.push(part(BOX, 0xf7ead2, [sx * 1.15, 0.26, 0.2], [0, sx * 0.3, 0], [0.58, 0.1, 1.35]));
    parts.push(part(BOX, cols[0], [sx * 1.15, 0.52, 0.72], [-0.55, sx * 0.3, 0], [0.58, 0.65, 0.1]));
  }
  return merge(parts);
}

function kiosk() {
  const parts = [];
  parts.push(part(BOX, 0xfff3d8, [0, 1.1, 0], [0, 0, 0], [3.2, 2.2, 2.6]));
  parts.push(part(BOX, 0x1aa892, [0, 2.38, 0], [0, 0, 0], [3.8, 0.35, 3.2]));
  parts.push(part(CYL, 0xff5a35, [0, 2.85, 0], [0, 0, 0], [2.8, 0.65, 2.4]));
  parts.push(part(BOX, 0x173c4b, [0, 1.45, 1.32], [0, 0, 0], [2.5, 0.85, 0.06]));
  parts.push(part(BOX, glow(0xffc832, 1.5), [0, 2.4, 1.65], [0, 0, 0], [2.3, 0.34, 0.06]));
  parts.push(part(BOX, 0xd95b36, [0, 0.86, 1.65], [0, 0, 0], [3.6, 0.12, 0.75]));
  for (let i = -2; i <= 2; i++) parts.push(part(CYL, i % 2 ? 0xffd23f : 0x2de0c5, [i * 0.42, 1.12, 1.65], [0, 0, 0], [0.16, 0.42, 0.16]));
  return merge(parts);
}

function sugarloaf(variant) {
  const parts = [];
  const profile = [[9.4, 0], [10, 3], [9.3, 8], [8.1, 14], [6.2, 20], [3.8, 24.5], [1.5, 26.5], [0, 27.2]];
  const rock = variant % 2 ? 0x6f667d : 0x786d82;
  parts.push(part(latheGeo(profile, 18), rock, [0, -1, 0], [0, 0, 0], [1.05, 1.08, 0.92]));
  parts.push(part(latheGeo(profile, 16), 0x625a70, [-14, -1, 7], [0, 0, 0], [0.92, 0.66, 0.9]));
  // Lush lower slopes and sunlit rock rim.
  parts.push(part(SPH, 0x1e5d40, [-4, 1, 3], [0, 0, 0], [24, 8, 20]));
  parts.push(part(SPH, 0x2d7d4d, [6, 2, -2], [0, 0, 0], [12, 10, 12]));
  // Cable-car line and two tiny cars between Morro da Urca and Sugarloaf.
  parts.push(part(tubeGeo([[-14, 16.2, 7], [-7, 14.2, 3.5], [0, 27.5, 0]], 0.08, 16, 4), 0x2c2738, [0, 0, 0]));
  for (const t of [0.28, 0.72]) {
    const x = -14 + t * 14, y = 16.2 + t * 11.3 - Math.sin(t * Math.PI) * 3.5, z = 7 + t * -7;
    parts.push(part(BOX, 0xe64532, [x, y - 0.65, z], [0, 0, 0], [1.5, 1.15, 1.15]));
    parts.push(part(BOX, glow(0xffe6ad, 1.4), [x, y - 0.55, z + 0.59], [0, 0, 0], [1.0, 0.45, 0.04]));
  }
  return merge(parts);
}

/* ============================ NEW YORK ============================ */
function tower(seed) {
  const r = seeded(500 + seed);
  const w = 4.8 + r() * 3.4, h = 15 + r() * 22, d = 4.6 + r() * 3;
  const bodies = [0x223452, 0x2d3e59, 0x3a3d52, 0x1c2b42, 0x4a4354, 0x263e4d];
  const body = bodies[seed % bodies.length];
  const parts = [];
  parts.push(part(BOX, body, [0, h / 2, 0], [0, 0, 0], [w, h, d]));
  const crownH = 3 + r() * 4;
  parts.push(part(BOX, body, [0, h + crownH / 2, 0], [0, 0, 0], [w * 0.72, crownH, d * 0.72]));
  parts.push(part(BOX, 0x596a85, [0, h + crownH + 0.2, 0], [0, 0, 0], [w * 0.76, 0.4, d * 0.76]));
  const warm = seed % 3 !== 1;
  const wc = warm ? glow(0xffd58c, 1.75) : glow(0x80e7ff, 1.65);
  // Vertical window bays broken by dark floor ledges.
  for (let c = -1; c <= 1; c++) {
    const ox = c * w * 0.27;
    parts.push(part(QUAD, wc, [ox, h * 0.5, d / 2 + 0.03], [0, 0, 0], [w * 0.15, h - 1.6, 1]));
    parts.push(part(QUAD, wc, [ox, h * 0.5, -d / 2 - 0.03], [0, Math.PI, 0], [w * 0.15, h - 1.6, 1]));
  }
  for (let s = -1; s <= 1; s += 2) {
    parts.push(part(QUAD, wc, [s * (w / 2 + 0.03), h * 0.5, 0], [0, s * Math.PI / 2, 0], [d * 0.5, h - 1.6, 1]));
  }
  for (let y = 1.8; y < h - 0.5; y += 2.3) {
    parts.push(part(BOX, body, [0, y, 0], [0, 0, 0], [w + 0.1, 0.36, d + 0.1]));
  }
  parts.push(part(BOX, glow(warm ? 0xffb84d : 0x46dfff, 1.5), [0, h + 0.06, 0], [0, 0, 0], [w + 0.16, 0.14, d + 0.16]));
  if (seed % 2 === 0) parts.push(part(CYL, 0x91a1ba, [0, h + crownH + 2, 0], [0, 0, 0], [0.16, 3.8, 0.16]));
  return merge(parts);
}

function deco(seed) {
  const parts = [];
  const stone = [0x8b8d98, 0x6f7e94, 0xa59d91, 0x697386][seed % 4];
  const lit = glow(seed % 2 ? 0xffe2a1 : 0x9be8ff, 1.65);
  const tiers = [[6.8, 13], [5.3, 7], [3.8, 5], [2.4, 3.2]];
  let y = 0;
  for (let i = 0; i < tiers.length; i++) {
    const [w, h] = tiers[i];
    parts.push(part(BOX, stone, [0, y + h / 2, 0], [0, 0, 0], [w, h, w * 0.9]));
    for (let k = -1; k <= 1; k++) {
      parts.push(part(QUAD, lit, [k * w * 0.25, y + h / 2, w * 0.45 + 0.04], [0, 0, 0], [0.36, h - 1, 1]));
      parts.push(part(QUAD, lit, [w / 2 + 0.04, y + h / 2, k * w * 0.22], [0, Math.PI / 2, 0], [0.36, h - 1, 1]));
      parts.push(part(QUAD, lit, [-w / 2 - 0.04, y + h / 2, k * w * 0.22], [0, -Math.PI / 2, 0], [0.36, h - 1, 1]));
    }
    y += h;
  }
  parts.push(part(CONE4, 0xc8d3e2, [0, y + 1.6, 0], [0, Math.PI / 4, 0], [2.4, 3.2, 2.4]));
  parts.push(part(CYL, 0xdce6f2, [0, y + 5.2, 0], [0, 0, 0], [0.18, 5, 0.18]));
  parts.push(part(SPH, glow(0xff4b45, 2.2), [0, y + 7.7, 0], [0, 0, 0], [0.36, 0.36, 0.36]));
  return merge(parts);
}

function neon(seed) {
  const palettes = [[0xff2e93, 0x29e6ff], [0xffcf26, 0xff3f5e], [0x36f5b5, 0x8d6bff], [0xff7a2e, 0x3ef3ff]];
  const [a, b] = palettes[seed % palettes.length];
  const parts = [];
  parts.push(part(CYL6, 0x222b3d, [0, 3, 0], [0, 0, 0], [0.22, 6, 0.22]));
  const panels = [[0, 6.4, 3.8, 2.5, a], [0.25, 8.2, 2.8, 1.4, b]];
  for (const [x, y, w, h, c] of panels) {
    parts.push(part(BOX, 0x111827, [x, y, 0], [0, 0, 0], [0.32, h + 0.3, w + 0.3]));
    for (const side of [-1, 1]) {
      parts.push(part(BOX, glow(c, 1.65), [x + side * 0.18, y, 0], [0, 0, 0], [0.04, h, w]));
      parts.push(part(BOX, glow(0xfff4dc, 1.5), [x + side * 0.21, y + h * 0.2, -w * 0.12], [0, 0, 0], [0.03, h * 0.16, w * 0.55]));
      parts.push(part(BOX, glow(b, 1.45), [x + side * 0.21, y - h * 0.2, w * 0.14], [0, 0, 0], [0.03, h * 0.13, w * 0.42]));
    }
  }
  return merge(parts);
}

function watertower() {
  const parts = [];
  for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) {
    parts.push(part(CYL6, 0x3b2b28, [x, 1.1, z], [0, 0, 0], [0.13, 2.2, 0.13]));
  }
  parts.push(part(CYL, 0x7d5135, [0, 3.05, 0], [0, 0, 0], [2.35, 2.6, 2.35]));
  parts.push(part(CYL, 0x4a3024, [0, 2.55, 0], [0, 0, 0], [2.42, 0.12, 2.42]));
  parts.push(part(CYL, 0x4a3024, [0, 3.6, 0], [0, 0, 0], [2.42, 0.12, 2.42]));
  parts.push(part(CONE, 0x35262a, [0, 4.7, 0], [0, 0, 0], [2.7, 1.3, 2.7]));
  return merge(parts);
}

function bridge(variant) {
  const parts = [];
  const stone = variant % 2 ? 0x4d7594 : 0x8d7f79;
  const cable = 0xc4d4df;
  // Two Gothic suspension towers straddling the road, high above traffic.
  for (const tx of [-8.4, 8.4]) {
    for (const dx of [-1.45, 0, 1.45]) {
      const w = dx === 0 ? 0.75 : 0.85;
      parts.push(part(BOX, stone, [tx + dx, 9.5, 0], [0, 0, 0], [w, 19, 3.4]));
    }
    parts.push(part(BOX, stone, [tx, 16.4, 0], [0, 0, 0], [4.1, 1.2, 3.6]));
    parts.push(part(BOX, stone, [tx, 19.2, 0], [0, 0, 0], [4.5, 0.65, 3.9]));
    for (const dx of [-1.2, 1.2]) {
      parts.push(part(CONE4, stone, [tx + dx, 20.7, 0], [0, Math.PI / 4, 0], [1.6, 2.4, 2.4]));
      parts.push(part(SPH, glow(0xff5a3c, 2), [tx + dx, 22.1, 0], [0, 0, 0], [0.3, 0.3, 0.3]));
    }
  }
  // Overhead bridge deck and cable web.
  parts.push(part(BOX, 0x263548, [0, 11.3, 0], [0, 0, 0], [48, 0.55, 3.2]));
  for (const z of [-1.55, 1.55]) {
    parts.push(part(tubeGeo([[-24, 14, z], [-8.4, 20, z], [0, 12.4, z], [8.4, 20, z], [24, 14, z]], 0.12, 28, 5), cable, [0, 0, 0]));
    for (let x = -7; x <= 7; x += 2) {
      const y = 12.4 + Math.pow(Math.abs(x) / 8.4, 2) * 7.6;
      parts.push(part(CYL6, cable, [x, (y + 11.5) / 2, z], [0, 0, 0], [0.045, Math.max(0.2, y - 11.5), 0.045]));
    }
  }
  return merge(parts);
}

function liberty() {
  const parts = [];
  const copper = 0x63b9a3, shade = 0x438f80;
  parts.push(part(BOX, 0x8f887f, [0, 2.6, 0], [0, 0, 0], [4.8, 5.2, 4.8]));
  parts.push(part(BOX, 0xb0a89c, [0, 5.4, 0], [0, 0, 0], [5.3, 0.45, 5.3]));
  parts.push(part(latheGeo([[1.9, 0], [1.65, 3], [1.1, 7.5], [1.3, 9], [0.6, 9.8], [0, 9.8]], 12), copper, [0, 5.6, 0]));
  parts.push(part(SPH, copper, [0, 16.1, 0], [0, 0, 0], [1.25, 1.4, 1.2]));
  for (let i = -3; i <= 3; i++) {
    parts.push(part(CONE4, copper, [i * 0.24, 17.2 + (3 - Math.abs(i)) * 0.12, -0.2], [0, 0, -i * 0.15], [0.22, 1.2, 0.22]));
  }
  // Raised torch arm and tablet.
  parts.push(part(CYL, copper, [1.45, 15.4, 0], [0, 0, -0.22], [0.58, 4.4, 0.58]));
  parts.push(part(CYL, 0xd5a52e, [1.9, 18.1, 0], [0, 0, 0], [0.62, 0.85, 0.62]));
  parts.push(part(CONE, glow(0xffc33d, 2.4), [1.9, 19.05, 0], [0, 0, 0], [0.85, 1.3, 0.85]));
  parts.push(part(BOX, shade, [-1.15, 12.4, 0.8], [0, 0, -0.25], [1.3, 2.7, 0.42]));
  return merge(parts);
}

export const SCENERY = {
  rio: {
    kinds: ['palm', 'house', 'hill', 'umbrella', 'kiosk', 'sugarloaf'],
    count: { palm: 5, house: 6, hill: 4, umbrella: 4, kiosk: 2, sugarloaf: 2 }
  },
  ny: {
    kinds: ['tower', 'deco', 'neon', 'watertower', 'bridge', 'liberty'],
    count: { tower: 6, deco: 4, neon: 4, watertower: 2, bridge: 2, liberty: 2 }
  }
};

export function sceneryGeo(theme, kind, variant) {
  return cached('s2:' + theme + ':' + kind + ':' + variant, () => {
    switch (kind) {
      case 'palm': return palm(variant);
      case 'house': return house(variant);
      case 'hill': return hill(variant);
      case 'umbrella': return umbrella(variant);
      case 'kiosk': return kiosk();
      case 'sugarloaf': return sugarloaf(variant);
      case 'tower': return tower(variant);
      case 'deco': return deco(variant);
      case 'neon': return neon(variant);
      case 'watertower': return watertower();
      case 'bridge': return bridge(variant);
      case 'liberty': return liberty();
      default: return palm(0);
    }
  });
}

/* ============================ OBSTACLES ============================ */
function barrier() {
  const parts = [];
  const orange = 0xff5a2b, white = 0xfff4e2, ink = 0x1b2535;
  for (const sx of [-1, 1]) {
    parts.push(part(BOX, ink, [sx * 0.78, 0.48, 0], [0.2 * sx, 0, 0], [0.16, 1.0, 0.22]));
    parts.push(part(BOX, ink, [sx * 0.78, 0.07, 0], [0, 0, 0], [0.34, 0.14, 0.86]));
    parts.push(part(SPH, glow(0xffb82e, 2.2), [sx * 0.82, 1.12, 0], [0, 0, 0], [0.16, 0.16, 0.16]));
  }
  parts.push(part(BOX, ink, [0, 0.8, 0], [0, 0, 0], [2.02, 0.58, 0.24]));
  for (let i = 0; i < 6; i++) {
    parts.push(part(BOX, i % 2 ? orange : white, [-0.83 + i * 0.332, 0.8, 0.02], [0, 0, -0.42], [0.23, 0.52, 0.25]));
  }
  parts.push(part(BOX, orange, [0, 1.06, 0], [0, 0, 0], [2.06, 0.08, 0.3]));
  return merge(parts);
}

function beam() {
  const parts = [];
  const ink = 0x1a2230, yellow = 0xffcb27;
  for (const sx of [-1, 1]) {
    parts.push(part(BOX, ink, [sx * 0.97, 1.5, 0], [0, 0, 0], [0.13, 3.0, 0.2]));
    parts.push(part(BOX, yellow, [sx * 0.97, 0.18, 0], [0, 0, 0], [0.28, 0.36, 0.38]));
  }
  parts.push(part(BOX, ink, [0, 2.9, 0], [0, 0, 0], [2.08, 0.2, 0.24]));
  // Overhead banner: bottom at y=1.48 (collider bottom is 1.45).
  parts.push(part(BOX, yellow, [0, 1.75, 0], [0, 0, 0], [2.04, 0.54, 0.36]));
  for (let i = 0; i < 6; i++) {
    parts.push(part(BOX, ink, [-0.84 + i * 0.336, 1.75, 0.01], [0, 0, -0.48], [0.15, 0.52, 0.39]));
  }
  parts.push(part(BOX, glow(0xff4d2e, 2), [0, 2.32, 0.06], [0, 0, 0], [1.72, 0.16, 0.18]));
  for (const x of [-0.45, 0.45]) {
    parts.push(part(BOX, glow(0x39f0dc, 1.8), [x, 2.5, 0.1], [0, 0, 0.75], [0.3, 0.08, 0.1]));
    parts.push(part(BOX, glow(0x39f0dc, 1.8), [x, 2.5, 0.1], [0, 0, -0.75], [0.3, 0.08, 0.1]));
  }
  return merge(parts);
}

function crate(kindTheme) {
  const rio = kindTheme !== 'ny';
  const body = rio ? 0x168f9c : 0x3156b8, dark = rio ? 0x0f5865 : 0x1e3578;
  const tape = rio ? 0xffc72e : 0xff6633;
  const parts = [];
  parts.push(part(BOX, body, [0, 1.1, 0], [0, 0, 0], [1.74, 2.2, 1.3]));
  parts.push(part(BOX, dark, [0, 1.1, 0], [0, 0, 0], [1.78, 0.16, 1.34]));
  parts.push(part(BOX, dark, [0, 1.1, 0], [0, 0, 0], [0.16, 2.2, 1.34]));
  for (const sx of [-0.52, 0.52]) {
    parts.push(part(BOX, tape, [sx, 1.1, 0.66], [0, 0, 0], [0.14, 2.14, 0.04]));
  }
  parts.push(part(BOX, tape, [0, 1.72, 0.67], [0, 0, 0], [1.3, 0.34, 0.04]));
  parts.push(part(BOX, 0xfff3dc, [0, 1.72, 0.7], [0, 0, 0], [0.62, 0.14, 0.03]));
  parts.push(part(BOX, dark, [0, 2.22, 0], [0, 0, 0], [1.82, 0.08, 1.38]));
  return merge(parts);
}

function train(theme, len) {
  const rio = theme !== 'ny';
  const body = rio ? 0x1768e5 : 0xcbd5df;
  const lower = rio ? 0x103b89 : 0x33445c;
  const roof = rio ? 0xfff0d4 : 0x6e7d91;
  const stripe = rio ? 0xffcf24 : 0xff632e;
  const parts = [];
  // Main shell and lower skirt, top stays within collision top 2.7.
  parts.push(part(BOX, body, [0, 1.38, 0], [0, 0, 0], [1.9, 1.96, len - 0.1]));
  parts.push(part(BOX, lower, [0, 0.48, 0], [0, 0, 0], [1.94, 0.3, len - 0.04]));
  const roofGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
  parts.push(part(roofGeo, roof, [0, 2.34, 0], [Math.PI / 2, 0, 0], [0.99, len - 0.2, 0.34]));
  parts.push(part(BOX, stripe, [0, 1.04, 0], [0, 0, 0], [1.94, 0.22, len - 0.06]));
  parts.push(part(BOX, stripe, [0, 2.33, len / 2 - 0.02], [0, 0, 0], [1.78, 0.16, 0.08]));

  // Bogies and wheels.
  for (const bz of [-len * 0.33, len * 0.33]) {
    parts.push(part(BOX, 0x161c27, [0, 0.24, bz], [0, 0, 0], [1.55, 0.24, 2.2]));
    for (const wx of [-0.84, 0.84]) for (const dz of [-0.68, 0.68]) {
      parts.push(part(CYL, 0x222936, [wx, 0.32, bz + dz], [0, 0, Math.PI / 2], [0.44, 0.22, 0.44]));
    }
  }
  // Roof AC pods.
  for (const rz of [-len * 0.25, len * 0.25]) {
    parts.push(part(BOX, rio ? 0xe8dcc4 : 0x98a5b4, [0, 2.64, rz], [0, 0, 0], [1.1, 0.12, 2.2]));
  }

  const glass = 0x142b45;
  const winGlow = glow(rio ? 0xffefbf : 0xcaf2ff, 1.55);
  const bays = Math.max(3, Math.floor(len / 2.3));
  for (let i = 0; i < bays; i++) {
    const z = -len / 2 + 1.15 + i * ((len - 2.3) / Math.max(1, bays - 1));
    for (const side of [-1, 1]) {
      parts.push(part(QUAD, glass, [side * 0.955, 1.68, z], [0, side * Math.PI / 2, 0], [1.28, 0.82, 1]));
      parts.push(part(QUAD, winGlow, [side * 0.965, 1.68, z], [0, side * Math.PI / 2, 0], [1.08, 0.62, 1]));
      // Door seam lines every other bay.
      if (i % 2 === 0) parts.push(part(BOX, lower, [side * 0.97, 1.36, z + 0.68], [0, 0, 0], [0.035, 1.65, 0.045]));
    }
  }
  // Front cab (+z faces the approaching runner).
  const fz = len / 2 + 0.015;
  parts.push(part(BOX, glass, [0, 1.78, fz], [-0.1, 0, 0], [1.56, 0.86, 0.06]));
  parts.push(part(BOX, glow(rio ? 0x39f0dc : 0xffa62b, 1.8), [0, 2.25, fz + 0.02], [0, 0, 0], [1.1, 0.18, 0.04]));
  for (const x of [-0.58, 0.58]) {
    parts.push(part(SPH, glow(0xfff2c2, 2.5), [x, 0.94, fz + 0.04], [0, 0, 0], [0.26, 0.24, 0.12]));
    parts.push(part(BOX, glow(0xff3b30, 1.6), [x, 0.66, fz + 0.04], [0, 0, 0], [0.18, 0.1, 0.05]));
  }
  parts.push(part(BOX, 0x202938, [0, 0.26, fz + 0.12], [0, 0, 0], [1.75, 0.18, 0.24]));
  return merge(parts);
}

function ramp(len) {
  const parts = [];
  const h = 2.7, w = 1.96;
  parts.push(part(wedgeGeo(w, h, len), 0x26364d, [0, 0, 0]));
  const ang = Math.atan2(h, len);
  // Bright side rails and chevrons on the slope.
  for (const sx of [-0.94, 0.94]) {
    parts.push(part(BOX, 0x18d1bd, [sx, h / 2 + 0.03, 0], [ang, 0, 0], [0.08, 0.08, Math.hypot(h, len)]));
  }
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.65) / 4.4;
    const y = h * t + 0.03, z = len / 2 - len * t;
    for (const sx of [-1, 1]) {
      parts.push(part(BOX, i % 2 ? 0xffc928 : 0xff6a2b, [sx * 0.34, y, z], [ang, 0, sx * 0.62], [0.66, 0.05, 0.2]));
    }
  }
  return merge(parts);
}

export function obstacleGeo(kind, theme, variant) {
  return cached('o2:' + kind + ':' + theme + ':' + variant, () => {
    switch (kind) {
      case 'barrier': return barrier();
      case 'beam': return beam();
      case 'crate': return crate(theme);
      case 'train': return train(theme, variant);
      case 'ramp': return ramp(variant);
      default: return barrier();
    }
  });
}

/* ============================ ITEMS ============================ */
export const COIN_GEO = (() => {
  const parts = [];
  parts.push(part(CYL, 0xffb51b, [0, 0, 0], [Math.PI / 2, 0, 0], [0.68, 0.11, 0.68]));
  parts.push(part(RING, 0xffe066, [0, 0, 0], [0, 0, 0], [0.68, 0.68, 1.2]));
  // Embossed route-bolt mark on both faces.
  for (const z of [-0.06, 0.06]) {
    parts.push(part(BOX, 0xfff0a8, [0.04, 0.05, z], [0, 0, -0.38], [0.11, 0.26, 0.035]));
    parts.push(part(BOX, 0xfff0a8, [-0.04, -0.06, z], [0, 0, -0.38], [0.11, 0.24, 0.035]));
  }
  return merge(parts);
})();
export const COIN_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, metalness: 0.3, roughness: 0.32,
  emissive: new THREE.Color(0x6b3800), emissiveIntensity: 0.7
});

/* All geometries needed in a run, as lazy thunks for time-sliced prewarm during the menu. */
export function warmupQueue() {
  const tasks = [];
  for (const theme of ['rio', 'ny']) {
    for (const kind of SCENERY[theme].kinds) {
      for (let v = 0; v < SCENERY[theme].count[kind]; v++) tasks.push(() => sceneryGeo(theme, kind, v));
    }
    for (const kind of ['barrier', 'beam', 'crate']) tasks.push(() => obstacleGeo(kind, theme, 0));
    for (const len of [12, 14, 15, 16, 18, 22, 26]) tasks.push(() => obstacleGeo('train', theme, len));
    tasks.push(() => obstacleGeo('ramp', theme, 7));
  }
  for (const k of ['magnet', 'shield', 'double', 'jetpack']) tasks.push(() => powerGeo(k));
  return tasks;
}

export function powerGeo(kind) {
  return cached('p2:' + kind, () => {
    const parts = [];
    const halo = { magnet: 0xff5640, shield: 0x2ee8d4, double: 0xff45a0, jetpack: 0xffbd2e }[kind];
    parts.push(part(CYL, 0x101b2d, [0, 0, -0.12], [Math.PI / 2, 0, 0], [1.48, 0.08, 1.48]));
    parts.push(part(new THREE.TorusGeometry(0.68, 0.055, 6, 24), glow(halo, 1.6), [0, 0, 0]));
    if (kind === 'magnet') {
      parts.push(part(new THREE.TorusGeometry(0.3, 0.105, 8, 16, Math.PI), glow(0xff3b2f, 1.35), [0, 0.12, 0.04], [0, 0, Math.PI]));
      for (const s of [-1, 1]) {
        parts.push(part(BOX, glow(0xff3b2f, 1.35), [s * 0.3, -0.08, 0.04], [0, 0, 0], [0.21, 0.34, 0.18]));
        parts.push(part(BOX, glow(0xfff4dc, 1.4), [s * 0.3, -0.3, 0.04], [0, 0, 0], [0.21, 0.13, 0.18]));
      }
    } else if (kind === 'shield') {
      parts.push(part(CYL, glow(0x2ee8d4, 1.4), [0, 0.03, 0.04], [Math.PI / 2, 0, 0], [0.92, 0.16, 1.06]));
      parts.push(part(BOX, glow(0x0e5c6c, 1.2), [0, 0.03, 0.14], [0, 0, 0], [0.48, 0.6, 0.05]));
      parts.push(part(BOX, glow(0xffffff, 1.5), [-0.07, 0.02, 0.18], [0, 0, 0.65], [0.1, 0.3, 0.05]));
      parts.push(part(BOX, glow(0xffffff, 1.5), [0.09, 0.08, 0.18], [0, 0, -0.65], [0.1, 0.48, 0.05]));
    } else if (kind === 'double') {
      // Bold lightning-bolt pair for 2x score.
      for (const s of [-1, 1]) {
        parts.push(part(BOX, glow(0xff3f9e, 1.5), [s * 0.24 + 0.04, 0.14, 0.06], [0, 0, -0.36], [0.19, 0.5, 0.16]));
        parts.push(part(BOX, glow(0xffd23f, 1.5), [s * 0.24 - 0.06, -0.16, 0.06], [0, 0, -0.36], [0.19, 0.5, 0.16]));
      }
    } else {
      for (const s of [-1, 1]) {
        parts.push(part(CYL, glow(0xffc22e, 1.35), [s * 0.2, 0.08, 0.04], [0, 0, 0], [0.28, 0.66, 0.24]));
        parts.push(part(CONE, glow(0x2ee8d4, 1.5), [s * 0.2, -0.38, 0.04], [0, 0, Math.PI], [0.3, 0.34, 0.3]));
        parts.push(part(CONE, glow(0xff5a2b, 1.6), [s * 0.2, -0.63, 0.04], [0, 0, Math.PI], [0.22, 0.3, 0.22]));
      }
    }
    return merge(parts);
  });
}
