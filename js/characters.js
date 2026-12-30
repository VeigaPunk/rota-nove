/* Original couriers: articulated toy-figure rigs and graphic shop portraits. */
import * as THREE from 'three';
import { part, merge, glow } from './geo.js';
import { PROP_MAT, GLOW_MAT } from './props.js';

export const CHARACTERS = [
  {
    id: 'kiko', name: 'Kiko', price: 0, perk: 'balanced',
    jacket: 0xffc82e, pants: 0x194a9c, helmet: 0xff552e, skin: 0x9c6440, pack: 0x0f9b8e, accent: 0xfff3d6,
    hair: 0x241812, accessory: 'brim'
  },
  {
    id: 'nina', name: 'Nina', price: 250, perk: 'magnet',
    jacket: 0x16bfa8, pants: 0x222844, helmet: 0xff3f7f, skin: 0x7c4d31, pack: 0xffc62b, accent: 0x172a46,
    hair: 0x1b1722, accessory: 'ponytail'
  },
  {
    id: 'tupa', name: 'Tupã', price: 600, perk: 'shield',
    jacket: 0xff5a2e, pants: 0x20352f, helmet: 0x218b53, skin: 0xa66f48, pack: 0x184b8c, accent: 0xffd23f,
    hair: 0x201612, accessory: 'band'
  },
  {
    id: 'zulmira', name: 'Dona Zulmira', price: 1200, perk: 'coin',
    jacket: 0xf5ecdc, pants: 0x7f2550, helmet: 0xe62d76, skin: 0x89553b, pack: 0x178b6f, accent: 0xffc928,
    hair: 0xded6ce, accessory: 'bun'
  }
];

export function getCharacter(id) {
  return CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPH = new THREE.SphereGeometry(0.5, 12, 9);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const CONE = new THREE.ConeGeometry(0.5, 1, 6);

function mesh(parts, glowParts = false) {
  const m = new THREE.Mesh(merge(parts), glowParts ? GLOW_MAT : PROP_MAT);
  m.castShadow = !glowParts;
  return m;
}

const hex = n => '#' + n.toString(16).padStart(6, '0');

export function avatarSVG(def) {
  const extra = def.accessory === 'ponytail'
    ? `<path d="M47 21 Q62 25 57 43 L50 39 Z" fill="${hex(def.hair)}"/><circle cx="54" cy="36" r="5" fill="${hex(def.accent)}"/>`
    : def.accessory === 'bun'
      ? `<circle cx="38" cy="12" r="9" fill="${hex(def.helmet)}"/>`
      : def.accessory === 'band'
        ? `<path d="M22 16 L38 3 L54 16 Z" fill="${hex(def.accent)}"/>`
        : `<path d="M16 24 L51 19 L55 24 L18 29 Z" fill="${hex(def.helmet)}"/>`;
  return `<svg viewBox="0 0 76 84" aria-hidden="true" focusable="false">
    <rect x="4" y="6" width="68" height="74" rx="14" fill="${hex(def.pack)}" opacity=".18"/>
    ${extra}
    <path d="M20 48 Q38 40 56 48 L62 78 L14 78 Z" fill="${hex(def.jacket)}"/>
    <path d="M33 47 L38 76 L43 47 Z" fill="${hex(def.accent)}"/>
    <rect x="16" y="44" width="8" height="24" rx="3" fill="${hex(def.pack)}"/>
    <rect x="52" y="44" width="8" height="24" rx="3" fill="${hex(def.pack)}"/>
    <ellipse cx="38" cy="31" rx="15" ry="16" fill="${hex(def.skin)}"/>
    <path d="M21 28 Q21 12 38 12 Q55 12 55 28 Z" fill="${hex(def.helmet)}"/>
    <rect x="21" y="25" width="34" height="12" rx="5" fill="#101c2f"/>
    <path d="M25 28 H44" stroke="#66e8ff" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

export function buildRunner(def) {
  const root = new THREE.Group();
  // Ground contact shadow travels with the runner at the support height.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 18),
    new THREE.MeshBasicMaterial({ color: 0x050914, transparent: true, opacity: 0.3, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Torso pivot at the hips; legs are siblings so knee and hip rotations stay clean.
  const body = new THREE.Group();
  body.position.y = 0.88;
  root.add(body);

  body.add(mesh([
    part(BOX, def.pants, [0, -0.03, 0], [0, 0, 0], [0.46, 0.22, 0.32]),
    part(new THREE.CylinderGeometry(0.35, 0.28, 0.6, 8), def.jacket, [0, 0.3, 0], [0, Math.PI / 8, 0], [1.04, 1, 0.72]),
    part(BOX, def.accent, [0, 0.31, -0.235], [0, 0, 0], [0.045, 0.5, 0.03]),
    part(BOX, def.accent, [0, 0.15, -0.24], [0, 0, 0], [0.55, 0.055, 0.025]),
    part(BOX, 0x152338, [0, 0.07, 0], [0, 0, 0], [0.52, 0.075, 0.34]),
    part(BOX, 0xffd23f, [0, 0.07, -0.18], [0, 0, 0], [0.11, 0.09, 0.04]),
    part(BOX, def.jacket, [-0.34, 0.52, 0], [0, 0, 0.2], [0.16, 0.16, 0.34]),
    part(BOX, def.jacket, [0.34, 0.52, 0], [0, 0, -0.2], [0.16, 0.16, 0.34]),
    part(BOX, def.pack, [-0.19, 0.32, -0.2], [0, 0, 0.08], [0.055, 0.5, 0.035]),
    part(BOX, def.pack, [0.19, 0.32, -0.2], [0, 0, -0.08], [0.055, 0.5, 0.035])
  ]));

  // Delivery pack on the BACK (+z): runner travels toward -z.
  const pack = mesh([
    part(BOX, def.pack, [0, 0.34, 0.29], [0, 0, 0], [0.44, 0.5, 0.24]),
    part(BOX, def.accent, [0, 0.5, 0.42], [0, 0, 0], [0.38, 0.12, 0.04]),
    part(CYL, def.accent, [0, 0.64, 0.29], [0, 0, Math.PI / 2], [0.17, 0.52, 0.17]),
    part(BOX, 0x142237, [0, 0.29, 0.42], [0, 0, 0], [0.26, 0.18, 0.025]),
    part(SPH, glow(0x5cf2dc, 2), [0, 0.67, 0.29], [0, 0, 0], [0.09, 0.09, 0.09])
  ]);
  body.add(pack);

  // Head, helmet and glossy visor on the FRONT (-z).
  const head = new THREE.Group();
  head.position.set(0, 0.75, 0);
  head.add(mesh([
    part(CYL, def.skin, [0, -0.16, 0], [0, 0, 0], [0.16, 0.16, 0.16]),
    part(SPH, def.skin, [0, 0.02, 0], [0, 0, 0], [0.35, 0.38, 0.34]),
    part(SPH, def.hair, [0, 0.06, 0.1], [0, 0, 0], [0.37, 0.33, 0.25]),
    part(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), def.helmet, [0, 0.075, 0.01], [0, 0, 0], [0.43, 0.4, 0.43]),
    part(BOX, def.accent, [0, 0.245, -0.01], [0, 0, 0], [0.07, 0.06, 0.34]),
    part(BOX, def.helmet, [0, 0.085, -0.19], [0.1, 0, 0], [0.4, 0.055, 0.18]),
    part(BOX, 0x0d192c, [0, 0.03, -0.17], [0, 0, 0], [0.32, 0.12, 0.08]),
    part(BOX, glow(0x6eeeff, 1.35), [-0.03, 0.055, -0.212], [0, 0, -0.06], [0.22, 0.026, 0.015])
  ]));

  if (def.accessory === 'brim') {
    head.add(mesh([
      part(BOX, 0xfff3dc, [0, 0.165, -0.215], [0, 0, 0], [0.11, 0.075, 0.02]),
      part(BOX, def.helmet, [0, 0.09, -0.28], [-0.12, 0, 0], [0.3, 0.035, 0.16])
    ]));
  } else if (def.accessory === 'ponytail') {
    const tail = mesh([
      part(SPH, def.hair, [0, 0.03, 0.24], [0, 0, 0], [0.2, 0.2, 0.22]),
      part(BOX, def.hair, [0, -0.13, 0.32], [-0.5, 0, 0], [0.15, 0.38, 0.14]),
      part(BOX, def.accent, [0, -0.01, 0.29], [0, 0, 0], [0.2, 0.07, 0.2]),
      part(CYL, def.accent, [-0.2, 0.02, 0], [0, 0, Math.PI / 2], [0.16, 0.08, 0.16]),
      part(CYL, def.accent, [0.2, 0.02, 0], [0, 0, Math.PI / 2], [0.16, 0.08, 0.16])
    ]);
    head.add(tail);
  } else if (def.accessory === 'band') {
    head.add(mesh([
      part(BOX, def.accent, [0, 0.15, -0.2], [0, 0, 0], [0.36, 0.055, 0.04]),
      part(CONE, def.accent, [0, 0.37, 0.03], [Math.PI / 2, 0, 0], [0.18, 0.42, 0.36])
    ]));
  } else {
    head.add(mesh([
      part(SPH, def.helmet, [0, 0.24, 0.15], [0, 0, 0], [0.23, 0.23, 0.23]),
      part(new THREE.TorusGeometry(0.045, 0.012, 5, 10), def.accent, [-0.175, -0.03, 0], [0, Math.PI / 2, 0], [1, 1, 1]),
      part(new THREE.TorusGeometry(0.045, 0.012, 5, 10), def.accent, [0.175, -0.03, 0], [0, Math.PI / 2, 0], [1, 1, 1])
    ]));
  }
  body.add(head);

  // Scarf streams backwards (+z).
  const scarf = new THREE.Group();
  scarf.position.set(0, 0.63, 0.2);
  scarf.add(mesh([
    part(BOX, def.accessory === 'band' ? 0xffd23f : 0xff4d32, [0.06, -0.06, 0.23], [0.22, -0.12, 0], [0.12, 0.045, 0.52]),
    part(BOX, def.accent, [-0.06, -0.03, 0.2], [0.18, 0.12, 0], [0.1, 0.04, 0.44])
  ]));
  body.add(scarf);

  // Articulated arms: shoulder -> elbow -> glove.
  const arms = [], elbows = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.37, 0.5, 0);
    shoulder.add(mesh([
      part(BOX, def.jacket, [0, -0.17, 0], [0, 0, side * -0.06], [0.16, 0.35, 0.18]),
      part(BOX, def.accent, [0, -0.22, -0.095], [0, 0, 0], [0.13, 0.045, 0.015])
    ]));
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    elbow.add(mesh([
      part(BOX, def.jacket, [0, -0.13, 0], [0, 0, 0], [0.14, 0.25, 0.15]),
      part(BOX, 0x162033, [0, -0.28, -0.01], [0, 0, 0], [0.16, 0.14, 0.17])
    ]));
    shoulder.add(elbow);
    body.add(shoulder);
    arms.push(shoulder); elbows.push(elbow);
  }

  // Articulated legs: hip -> knee -> chunky sneaker. Toes point toward -z.
  const legs = [], knees = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.88, 0);
    hip.add(mesh([
      part(BOX, def.pants, [0, -0.2, 0], [0, 0, 0], [0.2, 0.4, 0.22]),
      part(BOX, def.jacket, [0, -0.13, -0.115], [0, 0, 0], [0.17, 0.12, 0.02])
    ]));
    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    knee.add(mesh([
      part(BOX, def.pants, [0, -0.18, 0], [0, 0, 0], [0.17, 0.36, 0.19]),
      part(BOX, 0x172033, [0, -0.01, -0.11], [0, 0, 0], [0.16, 0.13, 0.05]),
      part(BOX, def.helmet, [0, -0.38, -0.07], [0, 0, 0], [0.21, 0.15, 0.34]),
      part(BOX, 0xfff5e4, [0, -0.455, -0.075], [0, 0, 0], [0.225, 0.05, 0.36])
    ]));
    hip.add(knee);
    root.add(hip);
    legs.push(hip); knees.push(knee);
  }

  // Twin jetpack mounted behind the delivery bag (+z).
  const jet = new THREE.Group();
  jet.position.set(0, 0.35, 0.53);
  jet.visible = false;
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(merge([
      part(CYL, 0xffbd2e, [side * 0.16, 0, 0], [0, 0, 0], [0.22, 0.56, 0.22]),
      part(CONE, 0x273449, [side * 0.16, -0.34, 0], [0, 0, Math.PI], [0.18, 0.16, 0.18])
    ]), PROP_MAT);
    tank.castShadow = true;
    const flame = new THREE.Mesh(merge([
      part(new THREE.ConeGeometry(0.5, 1, 8), 0xff7a2b, [side * 0.16, -0.62, 0], [0, 0, Math.PI], [0.28, 0.58, 0.28]),
      part(new THREE.ConeGeometry(0.5, 1, 6), glow(0x9ef8ff, 1.8), [side * 0.16, -0.52, 0], [0, 0, Math.PI], [0.14, 0.34, 0.14])
    ]), GLOW_MAT);
    jet.add(tank, flame);
  }
  body.add(jet);

  root.traverse(o => { if (o.isMesh && o !== shadow) o.castShadow = true; });
  return {
    root, body, head, pack, scarf, shadow, jet,
    armL: arms[0], armR: arms[1], elbowL: elbows[0], elbowR: elbows[1],
    legL: legs[0], legR: legs[1], kneeL: knees[0], kneeR: knees[1]
  };
}

export function silhouette(def) {
  return {
    '--j': hex(def.jacket),
    '--p': hex(def.pants),
    '--h': hex(def.helmet)
  };
}
