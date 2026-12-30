/* World art direction: sky, atmosphere, shadows, track surface and Rio/NY scenery. */
import * as THREE from 'three';
import { PROP_MAT, sceneryGeo } from './props.js';
import { part, merge, latheGeo } from './geo.js';

const CYCLE = 1800, LEG = 900, TRANS = 150;

export function themeMix(distance) {
  const d = ((distance % CYCLE) + CYCLE) % CYCLE;
  let b;
  if (d < LEG - TRANS) b = 0;
  else if (d < LEG) b = (d - (LEG - TRANS)) / TRANS;
  else if (d < CYCLE - TRANS) b = 1;
  else b = 1 - (d - (CYCLE - TRANS)) / TRANS;
  return b * b * (3 - 2 * b);
}

const col = h => new THREE.Color(h);

function groundTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const W = 256, roadL = 28, roadR = 228;
  // Sidewalk base.
  g.fillStyle = kind === 'rio' ? '#f4ead4' : '#333a49';
  g.fillRect(0, 0, W, 512);

  if (kind === 'rio') {
    // Copacabana Portuguese-stone waves, clipped to both sidewalks.
    for (const [x0, x1] of [[0, roadL], [roadR, W]]) {
      g.save();
      g.beginPath(); g.rect(x0, 0, x1 - x0, 512); g.clip();
      g.strokeStyle = '#202938';
      g.lineWidth = 8;
      for (let row = -1; row < 10; row++) {
        g.beginPath();
        for (let x = x0 - 8; x <= x1 + 8; x += 4) {
          const y = row * 64 + Math.sin((x - x0) * Math.PI * 2 / 96) * 11;
          if (x === x0 - 8) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.restore();
    }
  } else {
    g.fillStyle = '#434c5e';
    for (let y = 0; y < 512; y += 64) {
      g.fillRect(0, y, roadL, 2); g.fillRect(roadR, y, W - roadR, 2);
    }
    g.fillStyle = '#1f2634';
    for (let i = 0; i < 70; i++) g.fillRect((i * 73) % W, (i * 137) % 512, 7, 3);
  }

  // Asphalt roadway.
  g.fillStyle = kind === 'rio' ? '#2d3340' : '#202737';
  g.fillRect(roadL, 0, roadR - roadL, 512);
  // Curbs: Rio sun-yellow, NY concrete.
  g.fillStyle = kind === 'rio' ? '#ffca32' : '#a7b0bf';
  g.fillRect(roadL, 0, 4, 512); g.fillRect(roadR - 4, 0, 4, 512);

  // Three rail tracks aligned with LANE_X = [-2.6, 0, 2.6].
  const lanePx = [91, 128, 165];
  for (const cx of lanePx) {
    g.fillStyle = 'rgba(15,20,30,.42)';
    g.fillRect(cx - 15, 0, 30, 512);
    g.fillStyle = kind === 'rio' ? '#59606e' : '#4a5365';
    for (let y = 0; y < 512; y += 16) g.fillRect(cx - 13, y, 26, 4);
    g.fillStyle = '#b8c2ce';
    g.fillRect(cx - 10, 0, 2, 512); g.fillRect(cx + 8, 0, 2, 512);
  }
  // Crisp dashed lane separators.
  g.strokeStyle = kind === 'rio' ? 'rgba(255,221,112,.8)' : 'rgba(235,242,255,.75)';
  g.lineWidth = 3;
  g.setLineDash([20, 18]);
  for (const x of [110, 146]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  g.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeHorizonRio() {
  const parts = [];
  const sil = 0x35284f, sil2 = 0x282344, city = 0x3f2d53;
  // Sugarloaf and Morro da Urca silhouettes.
  const prof = [[10, 0], [10.4, 4], [9, 14], [6.5, 25], [3.5, 32], [0, 35]];
  parts.push(part(latheGeo(prof, 18), sil, [-23, -8, 0], [0, 0, 0], [1.15, 1.25, 0.7]));
  parts.push(part(latheGeo(prof, 16), sil, [-35, -8, 4], [0, 0, 0], [1.05, 0.78, 0.7]));
  // Corcovado and Christ the Redeemer with unmistakable open arms.
  parts.push(part(new THREE.ConeGeometry(19, 52, 7), sil2, [26, 15, -2], [0, 0.3, 0], [1.15, 1, 0.65]));
  parts.push(part(new THREE.CylinderGeometry(0.85, 1.6, 6.5, 6), 0x211c3a, [26, 42.5, -1]));
  parts.push(part(new THREE.BoxGeometry(7.6, 0.8, 1.1), 0x211c3a, [26, 44.6, -1]));
  parts.push(part(new THREE.SphereGeometry(0.85, 8, 6), 0x211c3a, [26, 46.7, -1]));
  // Distant city shoreline.
  for (let i = -9; i <= 9; i++) {
    const h = 4 + ((i * i * 7 + 5) % 11);
    parts.push(part(new THREE.BoxGeometry(4.2, h, 4), city, [i * 5.2, h / 2 - 8, 6]));
  }
  const m = new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 1 }));
  return m;
}

function makeHorizonNY() {
  const parts = [];
  const dark = 0x0b1830, mid = 0x112444;
  // Dense Manhattan skyline silhouette.
  for (let i = -10; i <= 10; i++) {
    const h = 12 + ((i * i * 13 + 17) % 26);
    const w = 3.8 + (Math.abs(i) % 3);
    parts.push(part(new THREE.BoxGeometry(w, h, 5), i % 2 ? dark : mid, [i * 4.8, h / 2 - 8, (i % 3) * 2]));
  }
  // Empire State stepped tower and needle.
  let y = -8;
  for (const [w, h] of [[10, 25], [7.5, 10], [5, 7], [3.2, 4]]) {
    parts.push(part(new THREE.BoxGeometry(w, h, 6), dark, [-14, y + h / 2, -1])); y += h;
  }
  parts.push(part(new THREE.ConeGeometry(1.5, 5, 4), dark, [-14, y + 2.5, -1]));
  parts.push(part(new THREE.CylinderGeometry(0.16, 0.25, 8, 5), 0x9fc4e8, [-14, y + 8, -1]));
  // One World Trade taper and Chrysler crown.
  parts.push(part(new THREE.CylinderGeometry(2.6, 4.3, 38, 4), mid, [19, 11, -2], [0, Math.PI / 4, 0]));
  parts.push(part(new THREE.CylinderGeometry(0.12, 0.3, 9, 5), 0x9fc4e8, [19, 34, -2]));
  parts.push(part(new THREE.ConeGeometry(3.3, 9, 8), dark, [34, 27, 0]));
  parts.push(part(new THREE.CylinderGeometry(0.14, 0.2, 6, 5), 0x9fc4e8, [34, 34, 0]));
  const m = new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0 }));
  return m;
}

function cloudGeometry() {
  const parts = [];
  const clusters = [[-52, 48, -210, 1.2], [-18, 64, -235, 1.4], [32, 52, -215, 1.1], [68, 72, -240, 1.5], [4, 82, -255, 1.2]];
  for (const [x, y, z, s] of clusters) {
    for (let i = -2; i <= 2; i++) {
      const r = (1.4 - Math.abs(i) * 0.25) * 6 * s;
      parts.push(part(new THREE.SphereGeometry(1, 10, 6), 0xffffff, [x + i * 5.5 * s, y + (2 - Math.abs(i)) * 1.4, z], [0, 0, 0], [r * 1.5, r * 0.52, r * 0.65]));
    }
  }
  return merge(parts);
}

export class World {
  constructor(scene) {
    this.scene = scene;
    scene.fog = new THREE.FogExp2(0xe98563, 0.0058);
    scene.background = col(0x171332);

    this.hemi = new THREE.HemisphereLight(0xffc29b, 0x4a3150, 1.25);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffa565, 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -17; sc.right = 17; sc.top = 28; sc.bottom = -22; sc.near = 1; sc.far = 90;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0014;
    this.sun.shadow.normalBias = 0.025;
    scene.add(this.sun, this.sun.target);

    this.rim = new THREE.DirectionalLight(0x66d8ff, 0.65);
    scene.add(this.rim, this.rim.target);
    this.heroLight = new THREE.PointLight(0x4de6ff, 0, 15, 2);
    scene.add(this.heroLight);

    /* Sky dome with vertex gradient. */
    this.skyGroup = new THREE.Group();
    scene.add(this.skyGroup);
    const skyGeo = new THREE.SphereGeometry(360, 32, 22);
    const skyPos = skyGeo.attributes.position;
    this.skyCount = skyPos.count;
    this.skyColors = new Float32Array(skyPos.count * 3);
    this.skyY = new Float32Array(skyPos.count);
    for (let i = 0; i < skyPos.count; i++) this.skyY[i] = skyPos.getY(i) / 360;
    skyGeo.setAttribute('color', new THREE.BufferAttribute(this.skyColors, 3));
    this.skyGeoColor = skyGeo.attributes.color;
    this.skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false });
    const dome = new THREE.Mesh(skyGeo, this.skyMat);
    dome.renderOrder = -10;
    this.skyGroup.add(dome);

    this.sunDisc = new THREE.Mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshBasicMaterial({ color: 0xfff1bd, fog: false, depthWrite: false }));
    this.sunDisc.position.set(-44, 34, -225);
    this.halo = new THREE.Mesh(new THREE.CircleGeometry(37, 32), new THREE.MeshBasicMaterial({ color: 0xff8f5a, transparent: true, opacity: 0.24, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.position.set(-44, 34, -226);
    this.skyGroup.add(this.sunDisc, this.halo);

    const starCount = 420;
    const sp = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.85 + 0.08, r = 290;
      sp[i * 3] = Math.cos(a) * Math.cos(e) * r;
      sp[i * 3 + 1] = Math.sin(e) * r;
      sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, color: 0xdff4ff, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.skyGroup.add(new THREE.Points(sg, this.starMat));

    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffb68f, transparent: true, opacity: 0.62, fog: false, depthWrite: false });
    this.clouds = new THREE.Mesh(cloudGeometry(), this.cloudMat);
    this.skyGroup.add(this.clouds);

    this.horizonRio = makeHorizonRio();
    this.horizonNY = makeHorizonNY();
    scene.add(this.horizonRio, this.horizonNY);

    /* Road planes. */
    const texA = groundTexture('rio'), texB = groundTexture('ny');
    texA.repeat.set(1, 24); texB.repeat.set(1, 24);
    this.texGround = [texA, texB];
    const plane = new THREE.PlaneGeometry(18, 360);
    this.groundMat = new THREE.MeshStandardMaterial({ map: texA, roughness: 0.84, metalness: 0.02 });
    this.groundMatB = new THREE.MeshStandardMaterial({ map: texB, roughness: 0.78, metalness: 0.06, transparent: true, opacity: 0, depthWrite: false });
    this.ground = new THREE.Mesh(plane, this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.renderOrder = 1;
    this.groundB = new THREE.Mesh(plane, this.groundMatB);
    this.groundB.rotation.x = -Math.PI / 2;
    this.groundB.position.y = 0.014;
    this.groundB.receiveShadow = true;
    this.groundB.renderOrder = 2;
    scene.add(this.ground, this.groundB);

    /* Lateral terrain: beach + Atlantic on left, promenade/hillside on right, city floor in NY. */
    this.sandMat = new THREE.MeshLambertMaterial({ color: 0xe9bd79 });
    this.sand = new THREE.Mesh(new THREE.PlaneGeometry(18, 360), this.sandMat);
    this.sand.rotation.x = -Math.PI / 2; this.sand.position.set(-17.5, -0.02, 0); this.sand.receiveShadow = true;
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x0d91ad, roughness: 0.24, metalness: 0.32 });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(65, 360), this.waterMat);
    this.water.rotation.x = -Math.PI / 2; this.water.position.set(-48, -0.14, 0);

    this.sideMat = new THREE.MeshLambertMaterial({ color: 0x3a3044 });
    this.sideR = new THREE.Mesh(new THREE.PlaneGeometry(55, 360), this.sideMat);
    this.sideR.rotation.x = -Math.PI / 2; this.sideR.position.set(36.5, -0.03, 0); this.sideR.receiveShadow = true;
    this.sideL = new THREE.Mesh(new THREE.PlaneGeometry(55, 360), this.sideMat);
    this.sideL.rotation.x = -Math.PI / 2; this.sideL.position.set(-36.5, -0.05, 0); this.sideL.receiveShadow = true;
    scene.add(this.sand, this.water, this.sideR, this.sideL);

    const foamParts = [];
    for (let z = -170; z <= 170; z += 9) {
      foamParts.push(part(new THREE.BoxGeometry(6, 0.02, 0.24), 0xd8fbff, [-27 + Math.sin(z) * 1.4, 0, z], [0, Math.sin(z * 0.3) * 0.2, 0]));
    }
    this.foamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 });
    this.foam = new THREE.Mesh(merge(foamParts), this.foamMat);
    scene.add(this.foam);

    this.props = [];
    this.cursor = 0;
    this.lastBridgeZ = -999;

    this.P = {
      rioFog: col(0xe98563), nyFog: col(0x122545),
      rioTop: col(0x24194e), nyTop: col(0x030817),
      rioMid: col(0xd94d68), nyMid: col(0x102c5c),
      rioBot: col(0xffc269), nyBot: col(0x20527a),
      rioHemiSky: col(0xffc29b), nyHemiSky: col(0x6b95d8),
      rioHemiGnd: col(0x5b334c), nyHemiGnd: col(0x111a2c),
      rioSun: col(0xffa565), nySun: col(0x9dc2ff),
      rioSide: col(0x45334c), nySide: col(0x182033),
      sunDisc: col(0xfff0b8), moonDisc: col(0xddeaff),
      cloudRio: col(0xffb18b), cloudNy: col(0x1d345e),
      waterRio: col(0x0d91ad), waterNy: col(0x0b2947)
    };
    this._cA = new THREE.Color(); this._cB = new THREE.Color(); this._cC = new THREE.Color(); this._tmp = new THREE.Color();
    this._lastB = -1;
    this.paintSky(this.P, 0);
  }

  update(dt, camera, playerZ, distance, cull) {
    const b = themeMix(distance);
    const P = this.P;
    this.skyGroup.position.copy(camera.position);
    if (Math.abs(b - this._lastB) > 0.0015) { this._lastB = b; this.paintSky(P, b); }

    const fog = this.scene.fog;
    fog.color.copy(P.rioFog).lerp(P.nyFog, b);
    fog.density = 0.0058 + b * 0.001;

    this.groundMatB.opacity = b;
    this.groundMatB.visible = b > 0.004;

    this.hemi.color.copy(P.rioHemiSky).lerp(P.nyHemiSky, b);
    this.hemi.groundColor.copy(P.rioHemiGnd).lerp(P.nyHemiGnd, b);
    this.hemi.intensity = 1.25 - b * 0.2;
    this.sun.color.copy(P.rioSun).lerp(P.nySun, b);
    this.sun.intensity = 2.9 - b * 0.85;
    this.rim.intensity = 0.65 + b * 0.45;
    this.sideMat.color.copy(P.rioSide).lerp(P.nySide, b);
    this.waterMat.color.copy(P.waterRio).lerp(P.waterNy, b);

    this.sunDisc.material.color.copy(P.sunDisc).lerp(P.moonDisc, b);
    const dx = -44 + b * 86, dy = 34 + b * 34;
    this.sunDisc.position.set(dx, dy, -225);
    this.sunDisc.scale.setScalar(1 - b * 0.28);
    this.halo.position.set(dx, dy, -226);
    this.halo.material.opacity = 0.24 * (1 - b);
    this.starMat.opacity = b * 0.92;
    this.cloudMat.color.copy(P.cloudRio).lerp(P.cloudNy, b);
    this.cloudMat.opacity = 0.62 - b * 0.28;
    this.clouds.position.x = Math.sin(performance.now() * 0.00004) * 4;

    // Horizon landmarks sit far ahead and cross-fade between cities.
    const hz = playerZ - 185;
    this.horizonRio.position.set(0, 0, hz);
    this.horizonNY.position.set(0, 0, hz);
    this.horizonRio.material.opacity = 1 - b;
    this.horizonNY.material.opacity = b;
    this.horizonRio.visible = b < 0.99;
    this.horizonNY.visible = b > 0.01;

    // Shadow light and rim light follow the player.
    this.sun.position.set(-18 + b * 24, 36, playerZ + 15);
    this.sun.target.position.set(0, 0, playerZ - 14);
    this.sun.target.updateMatrixWorld();
    this.rim.position.set(16, 12, playerZ - 24);
    this.rim.target.position.set(0, 1, playerZ);
    this.rim.target.updateMatrixWorld();
    this.heroLight.position.set(0, 4, playerZ - 3);
    this.heroLight.intensity = b * 2.4;

    // Ground locked to player travel.
    const gz = playerZ - 150;
    this.ground.position.z = gz;
    this.groundB.position.z = gz;
    this.sand.position.z = gz;
    this.water.position.z = gz;
    this.sideR.position.z = gz;
    this.sideL.position.z = gz;
    this.sideL.position.y = -0.28 + b * 0.25; // below the Atlantic in Rio, city ground in NY
    this.foam.position.z = gz - 10 + Math.sin(performance.now() * 0.0012) * 0.5;
    const sandOp = 1 - b;
    this.sand.visible = sandOp > 0.03;
    this.water.visible = sandOp > 0.03;
    this.foam.visible = sandOp > 0.03;
    this.foamMat.opacity = 0.55 * sandOp;
    const off = -gz / 15;
    this.texGround[0].offset.y = off;
    this.texGround[1].offset.y = off;

    if (cull) {
      while (this.cursor > playerZ - 215) {
        this.spawn(this.cursor, playerZ, distance);
        this.cursor -= 12 + Math.random() * 4;
      }
      for (let i = this.props.length - 1; i >= 0; i--) {
        const p = this.props[i];
        if (p.position.z > playerZ + 28) {
          this.scene.remove(p);
          this.props.splice(i, 1);
        }
      }
    }
  }

  resetCursor(z) {
    for (const p of this.props) this.scene.remove(p);
    this.props.length = 0;
    this.lastBridgeZ = -999;
    // Curated opening vista: Sugarloaf left, palms and beach, colourful houses right.
    this.addProp('sugarloaf', 0, -24, z - 118, 0.25, 0.92, -2, 'rio');
    this.addProp('hill', 1, 27, z - 132, -0.4, 1.05, -3, 'rio');
    for (let dz = 34; dz < 205; dz += 15) {
      this.spawn(z - dz + (Math.random() - 0.5) * 2, z, 0, true);
    }
    this.cursor = z - 205;
  }

  addProp(kind, variant, x, z, rot, scale, y, theme, scaleY) {
    const mesh = new THREE.Mesh(sceneryGeo(theme, kind, variant), PROP_MAT);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rot;
    mesh.scale.set(scale, scaleY || scale, scale);
    mesh.castShadow = kind === 'palm';
    this.scene.add(mesh);
    this.props.push(mesh);
  }

  spawn(z, playerZ, distance, initial = false) {
    const dBirth = distance + (playerZ - z);
    const ny = !initial && themeMix(dBirth) > 0.5;
    const rL = Math.random(), rR = Math.random();

    if (!ny) {
      // Left: Atlantic beach, palms and umbrellas. Right: colourful houses and palms.
      if (rL < 0.48) this.addProp('palm', (Math.random() * 5) | 0, -(6.3 + Math.random() * 2.2), z, Math.random() * 6.28, 0.85 + Math.random() * 0.35, 0, 'rio');
      else if (rL < 0.8) this.addProp('umbrella', (Math.random() * 4) | 0, -(11 + Math.random() * 5), z + 2, Math.random() * 6.28, 0.9, 0, 'rio');
      else if (rL < 0.94) this.addProp('kiosk', 0, -(12 + Math.random() * 3), z, 0.25, 0.95, 0, 'rio');
      else this.addProp('sugarloaf', (Math.random() * 2) | 0, -24, z - 8, Math.random() * 0.4, 0.86, -2, 'rio');

      if (rR < 0.56) this.addProp('house', (Math.random() * 6) | 0, 11 + Math.random() * 6, z + 2, -Math.PI / 2, 0.85 + Math.random() * 0.35, 0, 'rio');
      else this.addProp('palm', (Math.random() * 5) | 0, 6.6 + Math.random() * 2.4, z, Math.random() * 6.28, 0.85 + Math.random() * 0.3, 0, 'rio');

      if (Math.random() < 0.08 && z - this.lastBridgeZ < -95) {
        // Occasional hill on the right or second Sugarloaf vista on the beach horizon.
        this.addProp('hill', (Math.random() * 4) | 0, 32 + Math.random() * 12, z - 20, Math.random(), 0.95, -3, 'rio');
      }
    } else {
      if (Math.random() < 0.075 && Math.abs(z - this.lastBridgeZ) > 90) {
        this.addProp('bridge', (Math.random() * 2) | 0, 0, z - 8, 0, 1, 0, 'ny');
        this.lastBridgeZ = z - 8;
        this.addProp('tower', (Math.random() * 6) | 0, -17, z - 20, -Math.PI / 2, 1.1, 0, 'ny');
        this.addProp('tower', (Math.random() * 6) | 0, 17, z - 20, -Math.PI / 2, 1.05, 0, 'ny');
        return;
      }
      for (const side of [-1, 1]) {
        const r = Math.random();
        if (r < 0.13) {
          this.addProp('liberty', 0, side * (14.5 + Math.random() * 3), z - 12, side * 0.35, 0.95, 0, 'ny');
        } else if (r < 0.34) {
          this.addProp('deco', (Math.random() * 4) | 0, side * (11 + Math.random() * 6), z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.85 + Math.random() * 0.3, 0, 'ny');
        } else if (r < 0.82) {
          this.addProp('tower', (Math.random() * 6) | 0, side * (10 + Math.random() * 8), z + (Math.random() - 0.5) * 3, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.9 + Math.random() * 0.28, 0, 'ny');
        } else if (r < 0.92) {
          this.addProp('neon', (Math.random() * 4) | 0, side * 5.9, z, 0, 0.95, 0, 'ny');
        } else {
          this.addProp('watertower', 0, side * 6.4, z, 0, 1, 0, 'ny');
        }
      }
    }
  }

  paintSky(P, b) {
    const bot = this._cA.copy(P.rioBot).lerp(P.nyBot, b);
    const mid = this._cB.copy(P.rioMid).lerp(P.nyMid, b);
    const top = this._cC.copy(P.rioTop).lerp(P.nyTop, b);
    const out = this.skyColors, tmp = this._tmp;
    for (let i = 0; i < this.skyCount; i++) {
      const h = this.skyY[i];
      tmp.copy(bot).lerp(mid, smooth(-0.02, 0.2, h)).lerp(top, smooth(0.13, 0.68, h));
      out[i * 3] = tmp.r; out[i * 3 + 1] = tmp.g; out[i * 3 + 2] = tmp.b;
    }
    this.skyGeoColor.needsUpdate = true;
  }
}

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
