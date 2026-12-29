import * as THREE from '../vendor/three.module.min.js';
import { std, addBox, addCyl, limbBetween } from './vehicles.js';

const PI = Math.PI;
const TAU = PI * 2;

/* -------------------------------- assault rifle ------------------------------- */

export function buildRifle() {
  const g = new THREE.Group();
  const body = std(0x1b1e21, { roughness: 0.42, metalness: 0.72 });
  const tan = std(0x948168, { roughness: 0.68, metalness: 0.14 });
  const tanDark = std(0x6d5e4a, { roughness: 0.72, metalness: 0.15 });
  const black = std(0x0b0c0e, { roughness: 0.56, metalness: 0.45 });
  const steel = std(0x4d5256, { roughness: 0.32, metalness: 0.9 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0x7ad7ff, transparent: true, opacity: 0.14, depthWrite: false });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false });

  // receiver
  addBox(g, 0.074, 0.088, 0.34, body, 0, 0.022, -0.02);
  addBox(g, 0.066, 0.075, 0.23, body, 0, -0.046, 0.025);
  addBox(g, 0.078, 0.03, 0.12, black, 0, 0.066, 0.11);
  // top rail
  addBox(g, 0.038, 0.026, 0.64, black, 0, 0.086, -0.23);
  for (let i = 0; i < 13; i++) addBox(g, 0.045, 0.012, 0.018, black, 0, 0.103, 0.03 - i * 0.045);
  // tan handguard
  addBox(g, 0.066, 0.074, 0.34, tan, 0, 0.012, -0.37);
  for (let i = 0; i < 6; i++) addBox(g, 0.071, 0.018, 0.028, tanDark, 0, 0.012, -0.235 - i * 0.052);
  addBox(g, 0.08, 0.034, 0.3, tan, 0, -0.03, -0.37);
  // barrel + muzzle brake
  addCyl(g, 0.013, 0.013, 0.34, 10, steel, 0, 0.02, -0.69, PI / 2);
  addCyl(g, 0.027, 0.027, 0.085, 10, black, 0, 0.02, -0.9, PI / 2);
  for (let i = 0; i < 3; i++) addBox(g, 0.058, 0.014, 0.014, black, 0, 0.02, -0.875 - i * 0.024);
  addBox(g, 0.03, 0.04, 0.045, black, 0, 0.078, -0.56);
  // flashlight
  addCyl(g, 0.026, 0.026, 0.16, 10, black, 0.012, -0.062, -0.54, PI / 2);
  addCyl(g, 0.032, 0.032, 0.035, 10, steel, 0.012, -0.062, -0.63, PI / 2);
  // angled foregrip
  addBox(g, 0.046, 0.11, 0.055, tanDark, 0, -0.095, -0.38, 0.22);
  // stock
  addCyl(g, 0.024, 0.024, 0.17, 8, black, 0, 0.025, 0.235, PI / 2);
  addBox(g, 0.056, 0.1, 0.3, tan, 0, -0.01, 0.37);
  addBox(g, 0.06, 0.045, 0.27, tan, 0, 0.052, 0.37);
  addBox(g, 0.07, 0.17, 0.05, black, 0, -0.035, 0.535);
  addBox(g, 0.02, 0.08, 0.1, tanDark, 0.04, -0.01, 0.32);
  // pistol grip
  addBox(g, 0.052, 0.14, 0.066, black, 0, -0.15, 0.125, -0.28);
  addBox(g, 0.012, 0.012, 0.08, black, 0, -0.082, 0.055, 0.2);
  // ejection port + charging handle + bolt
  addBox(g, 0.006, 0.038, 0.1, steel, 0.039, 0.036, 0.035);
  addBox(g, 0.066, 0.024, 0.045, steel, 0, 0.062, 0.185);
  addBox(g, 0.024, 0.03, 0.04, steel, 0.05, 0.046, 0.18);
  // magazine (pivot at the mag well)
  const mag = new THREE.Group();
  mag.position.set(0, -0.072, -0.045);
  g.add(mag);
  addBox(mag, 0.048, 0.2, 0.088, std(0x2d3034, { roughness: 0.55, metalness: 0.55 }), 0, -0.1, 0.005, 0.12);
  addBox(mag, 0.052, 0.024, 0.1, black, 0, -0.207, 0.017, 0.12);
  addBox(mag, 0.054, 0.035, 0.07, tanDark, 0, -0.075, 0.0, 0.12);
  // holographic sight
  addBox(g, 0.064, 0.028, 0.15, black, 0, 0.111, -0.045);
  addBox(g, 0.014, 0.094, 0.088, black, -0.043, 0.165, -0.05);
  addBox(g, 0.014, 0.094, 0.088, black, 0.043, 0.165, -0.05);
  addBox(g, 0.098, 0.016, 0.088, black, 0, 0.212, -0.05);
  addBox(g, 0.03, 0.02, 0.1, black, 0, 0.214, -0.08);
  const lens = addBox(g, 0.068, 0.072, 0.008, lensMat, 0, 0.165, -0.075);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.007, 12), dotMat);
  dot.position.set(0, 0.165, -0.081); g.add(dot);
  addBox(g, 0.022, 0.022, 0.035, black, 0.045, 0.14, -0.015);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, -0.95);
  g.add(muzzle);
  const optic = new THREE.Object3D();
  optic.position.set(0, 0.165, -0.085);
  g.add(optic);
  g.userData.mag = mag;
  g.userData.magBase = mag.position.clone();
  g.userData.muzzle = muzzle;
  g.userData.optic = optic;
  g.userData.lens = lens;
  g.userData.dot = dot;
  return g;
}

/* ---------------------------------- soldier ---------------------------------- */

const PALETTES = {
  enemy: {
    uniform: 0x2b3035, armor: 0x3d4247, helmet: 0x292d30, accent: 0x9a231f,
    glove: 0x151719, boot: 0x0d0e0f, rifle: 0x191b1d, visor: 0xff4a24, visible: true,
  },
  heavy: {
    uniform: 0x23272b, armor: 0x4c3b34, helmet: 0x1d2022, accent: 0xb52722,
    glove: 0x121416, boot: 0x0c0d0e, rifle: 0x17191b, visor: 0xff5b2c, visible: true,
  },
  friendly: {
    uniform: 0x4a523c, armor: 0x6d644c, helmet: 0x59563f, accent: 0x6d644c,
    glove: 0x2e2b23, boot: 0x1c1914, rifle: 0x1c1e20, visor: 0x000000, visible: false,
  },
};

const matCache = {};
function mat(key, color, opts = {}) {
  const id = key + color + JSON.stringify(opts);
  if (!matCache[id]) matCache[id] = std(color, opts);
  return matCache[id];
}

export function buildSoldier({ heavy = false, friendly = false } = {}) {
  const key = friendly ? 'friendly' : heavy ? 'heavy' : 'enemy';
  const pal = PALETTES[key];
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const M = {
    uniform: mat('uniform', pal.uniform, { roughness: 0.9 }),
    armor: mat('armor', pal.armor, { roughness: 0.75, metalness: 0.18 }),
    helmet: mat('helmet', pal.helmet, { roughness: 0.62, metalness: 0.28 }),
    accent: mat('accent', pal.accent, { roughness: 0.72 }),
    glove: mat('glove', pal.glove, { roughness: 0.85 }),
    boot: mat('boot', pal.boot, { roughness: 0.9 }),
    rifle: mat('rifle', pal.rifle, { roughness: 0.5, metalness: 0.6 }),
    black: mat('black', 0x0b0c0d, { roughness: 0.55, metalness: 0.4 }),
  };
  const visorMat = new THREE.MeshBasicMaterial({ color: pal.visor, toneMapped: false });
  const hits = [];
  const tag = (mesh, part) => { mesh.userData.part = part; hits.push(mesh); return mesh; };

  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.155, 0.93, 0);
    body.add(leg);
    tag(addBox(leg, 0.185, 0.46, 0.215, M.uniform, 0, -0.22, 0), 'limb');
    addBox(leg, 0.175, 0.12, 0.075, M.armor, 0, -0.46, 0.115);
    tag(addBox(leg, 0.155, 0.42, 0.18, M.uniform, 0, -0.67, -0.005), 'limb');
    addBox(leg, 0.17, 0.14, 0.32, M.boot, 0, -0.86, 0.055);
    addBox(leg, 0.19, 0.035, 0.34, M.boot, 0, -0.92, 0.055);
    addBox(leg, 0.165, 0.1, 0.08, M.accent, 0, -0.22, 0.1);
    return leg;
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  // pelvis + torso
  tag(addBox(body, 0.4, 0.2, 0.27, M.uniform, 0, 0.99, 0), 'body');
  addBox(body, 0.43, 0.085, 0.29, M.black, 0, 1.03, 0);
  for (const sx of [-0.13, 0, 0.13]) addBox(body, 0.09, 0.11, 0.06, M.armor, sx, 1.01, 0.16);
  tag(addBox(body, 0.54, 0.58, 0.3, M.uniform, 0, 1.31, 0), 'body');
  const rig = tag(addBox(body, 0.45, 0.34, 0.085, M.armor, 0, 1.37, 0.19), 'body');
  for (const sx of [-0.145, 0, 0.145]) addBox(body, 0.1, 0.14, 0.055, M.armor, sx, 1.23, 0.25);
  addBox(body, 0.12, 0.16, 0.05, M.accent, -0.2, 1.43, 0.2);
  addBox(body, 0.44, 0.42, 0.11, M.armor, 0, 1.36, -0.18);
  addBox(body, 0.3, 0.26, 0.12, M.uniform, 0, 1.24, -0.27);
  // shoulder pads
  for (const sx of [-1, 1]) {
    addBox(body, 0.19, 0.17, 0.3, M.armor, sx * 0.345, 1.55, 0);
    addBox(body, 0.2, 0.05, 0.31, M.uniform, sx * 0.35, 1.62, 0);
  }
  if (heavy) {
    addBox(body, 0.36, 0.1, 0.33, M.armor, 0, 1.63, 0.02);
    addBox(body, 0.52, 0.12, 0.1, M.accent, 0, 1.42, 0.25);
    addBox(body, 0.2, 0.26, 0.16, M.armor, -0.4, 1.48, 0.02);
    addBox(body, 0.2, 0.26, 0.16, M.armor, 0.4, 1.48, 0.02);
  } else {
    addBox(body, 0.15, 0.06, 0.05, M.accent, 0.25, 1.5, 0.01);
  }
  // neck + head
  addCyl(body, 0.075, 0.075, 0.12, 8, M.glove, 0, 1.62, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.168, 14, 10), M.glove);
  head.position.set(0, 1.75, 0.01); body.add(head); tag(head, 'head');
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 10, 0, TAU, 0, PI * 0.58), M.helmet);
  helmet.scale.set(1.06, 0.95, 1.13); helmet.position.set(0, 1.79, 0.005); body.add(helmet); tag(helmet, 'head');
  addBox(body, 0.31, 0.045, 0.31, M.helmet, 0, 1.79, 0.015);
  addBox(body, 0.27, 0.075, 0.08, M.helmet, 0, 1.71, 0.2);
  if (pal.visible) {
    addBox(body, 0.24, 0.05, 0.035, visorMat, 0, 1.775, 0.208);
    addBox(body, 0.03, 0.055, 0.04, visorMat, -0.11, 1.782, 0.17);
    addBox(body, 0.16, 0.055, 0.075, M.armor, 0.06, 1.685, 0.17);
  }
  addBox(body, 0.1, 0.085, 0.09, M.armor, -0.17, 1.735, 0);
  addBox(body, 0.1, 0.085, 0.09, M.armor, 0.17, 1.735, 0);

  // arms gripping the rifle
  limbBetween(body, [-0.34, 1.51, 0.02], [-0.3, 1.28, 0.25], 0.072, M.uniform);
  limbBetween(body, [-0.3, 1.28, 0.25], [-0.05, 1.3, 0.57], 0.058, M.uniform);
  limbBetween(body, [0.34, 1.51, 0.02], [0.31, 1.26, 0.22], 0.072, M.uniform);
  limbBetween(body, [0.31, 1.26, 0.22], [0.16, 1.24, 0.42], 0.058, M.uniform);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 7), M.glove); handL.position.set(-0.05, 1.29, 0.57); body.add(handL);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 7), M.glove); handR.position.set(0.15, 1.24, 0.43); body.add(handR);
  addBox(body, 0.19, 0.13, 0.11, M.armor, -0.3, 1.29, 0.25, 0.2);
  addBox(body, 0.2, 0.1, 0.13, M.accent, 0.32, 1.45, 0.1, 0.2);

  // rifle (points toward +Z, the direction the soldier faces)
  const rifle = new THREE.Group();
  rifle.position.set(0.1, 1.3, 0.34);
  rifle.rotation.y = 0.07;
  body.add(rifle);
  addBox(rifle, 0.065, 0.095, 0.42, M.rifle, 0, 0, 0);
  addBox(rifle, 0.055, 0.075, 0.3, M.black, 0, 0.005, 0.35);
  addBox(rifle, 0.04, 0.03, 0.36, M.black, 0, 0.065, 0.24);
  addCyl(rifle, 0.015, 0.015, 0.32, 7, M.rifle, 0, 0.02, 0.66, PI / 2);
  addCyl(rifle, 0.027, 0.027, 0.075, 7, M.black, 0, 0.02, 0.84, PI / 2);
  addBox(rifle, 0.058, 0.11, 0.26, M.rifle, 0, -0.03, -0.32);
  addBox(rifle, 0.07, 0.16, 0.05, M.black, 0, -0.05, -0.455);
  addBox(rifle, 0.048, 0.19, 0.09, M.black, 0, -0.145, 0.06, 0.2);
  addBox(rifle, 0.05, 0.12, 0.065, M.black, 0, -0.125, -0.08, -0.26);
  addBox(rifle, 0.05, 0.06, 0.15, M.black, 0, 0.1, 0.06);
  addBox(rifle, 0.025, 0.025, 0.14, M.black, 0, 0.136, 0.08);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, 0.9);
  rifle.add(muzzle);

  if (heavy) group.scale.setScalar(1.15);
  return { group, body, legL, legR, hits, muzzle, rifle, rig, height: heavy ? 2.1 : 1.86, heavy, friendly };
}
