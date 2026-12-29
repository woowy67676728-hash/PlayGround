import * as THREE from '../vendor/three.module.min.js';

/* Procedural vehicles, cover props and street furniture. */

const PI = Math.PI;

export function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.08, ...opts });
}

export function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function addCyl(parent, rt, rb, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function addBlob(parent, tex, w, l, x = 0, z = 0, opacity = 0.6) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, color: 0x000000 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.rotation.x = -PI / 2; m.scale.set(w, l, 1); m.position.set(x, 0.045, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

export function limbBetween(parent, a, b, radius, mat, seg = 8) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, len, seg), mat);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

/* ------------------------------- military truck ------------------------------ */

export function buildTruck({ hero = false, shadowTex, canvasTex } = {}) {
  const g = new THREE.Group();
  g.userData.isTruck = true;

  const paint = std(0x4e583d, { roughness: 0.72, metalness: 0.22 });
  const paintDark = std(0x353d2b, { roughness: 0.8, metalness: 0.2 });
  const under = std(0x16181a, { roughness: 0.85, metalness: 0.25 });
  const metal = std(0x55595b, { roughness: 0.48, metalness: 0.75 });
  const chrome = std(0xa8aaa5, { roughness: 0.3, metalness: 0.9 });
  const rubber = std(0x101112, { roughness: 0.96, metalness: 0.0 });
  const hub = std(0x3b432f, { roughness: 0.7, metalness: 0.3 });
  const seatMat = std(0x54412f, { roughness: 0.9 });
  const dark = std(0x141618, { roughness: 0.7, metalness: 0.2 });
  const rust = std(0x6b3a25, { roughness: 0.95 });
  const redCan = std(0x8a2a1e, { roughness: 0.65, metalness: 0.35 });
  const skin = std(0xb98a68, { roughness: 0.85 });
  const cloth = std(0x4a523d, { roughness: 0.95 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0xa09b7b, map: canvasTex || null, roughness: 0.96, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa8c0bd, transparent: true, opacity: 0.14, roughness: 0.08, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false });
  const gaugeMat = new THREE.MeshBasicMaterial({ color: 0xffb35e, toneMapped: false });
  const radioLed = new THREE.MeshBasicMaterial({ color: 0x6dff93, toneMapped: false });
  g.userData.mats = { canvasMat, glass, paint, lightMat, tailMat };

  /* chassis + running gear */
  addBox(g, 1.85, 0.26, 7.5, under, 0, 0.94, -0.25);
  addBox(g, 0.34, 0.16, 0.5, under, -1.24, 1.24, -2.2);
  addBox(g, 0.34, 0.16, 0.5, under, 1.24, 1.24, -2.2);

  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.42, 18);
  tireGeo.rotateZ(PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.44, 12);
  hubGeo.rotateZ(PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.47, 10);
  capGeo.rotateZ(PI / 2);
  for (const [x, z] of [[-1.18, -2.62], [1.18, -2.62], [-1.2, 0.92], [1.2, 0.92], [-1.2, 2.12], [1.2, 2.12]]) {
    const wh = new THREE.Group();
    wh.add(new THREE.Mesh(tireGeo, rubber));
    wh.add(new THREE.Mesh(hubGeo, hub));
    wh.add(new THREE.Mesh(capGeo, metal));
    wh.position.set(x, 0.56, z);
    g.add(wh); wheels.push(wh);
  }
  g.userData.wheels = wheels;

  /* hood + front end */
  addBox(g, 1.95, 0.5, 1.5, paint, 0, 1.92, -3.93);
  addBox(g, 1.82, 0.32, 1.52, paintDark, 0, 1.56, -3.93);
  addBox(g, 1.15, 0.07, 1.3, paint, 0, 2.2, -3.9);
  addBox(g, 1.72, 0.55, 0.1, dark, 0, 1.8, -4.69);
  for (let i = -3; i <= 3; i++) addBox(g, 0.07, 0.46, 0.06, metal, i * 0.2, 1.8, -4.75);
  addBox(g, 1.82, 0.07, 0.12, paintDark, 0, 2.1, -4.71);
  addBox(g, 1.82, 0.07, 0.12, paintDark, 0, 1.5, -4.71);
  addBox(g, 2.28, 0.24, 0.22, metal, 0, 1.18, -4.76);
  addBox(g, 0.26, 0.16, 0.08, dark, -0.75, 1.18, -4.89);
  addBox(g, 0.26, 0.16, 0.08, dark, 0.75, 1.18, -4.89);
  const headlights = [];
  for (const sx of [-1, 1]) {
    addCyl(g, 0.17, 0.17, 0.08, 16, metal, sx * 0.78, 1.95, -4.72, PI / 2);
    const lens = addCyl(g, 0.135, 0.135, 0.03, 16, lightMat, sx * 0.78, 1.95, -4.775, PI / 2);
    headlights.push(lens);
    addBox(g, 0.44, 0.16, 1.7, paintDark, sx * 1.07, 1.62, -3.95);
    addBox(g, 0.12, 0.26, 0.62, paintDark, sx * 1.12, 1.36, -2.62);
    addBox(g, 0.22, 0.1, 0.05, dark, sx * 1.2, 1.5, 3.42);
    const tl = addBox(g, 0.17, 0.11, 0.04, tailMat, sx * 0.98, 1.55, 3.47);
    tl.userData.tail = true;
  }

  /* cab shell (hollow so the player can sit inside) */
  addBox(g, 2.36, 0.14, 2.05, paintDark, 0, 1.48, -2.08);
  addBox(g, 2.36, 0.44, 0.1, paintDark, 0, 1.75, -3.06);
  addBox(g, 2.38, 1.34, 0.1, paint, 0, 2.2, -1.1);
  addBox(g, 2.46, 0.14, 2.14, paint, 0, 2.94, -2.1);
  addBox(g, 2.3, 0.06, 0.34, paintDark, 0, 2.9, -3.2, -0.14);
  // left side (fixed)
  addBox(g, 0.08, 0.92, 1.95, paint, -1.2, 1.95, -2.08);
  addBox(g, 0.08, 0.1, 1.98, paint, -1.2, 2.88, -2.08);
  addBox(g, 0.09, 0.84, 0.12, paint, -1.2, 2.44, -1.15);
  addBox(g, 0.09, 0.84, 0.12, paint, -1.2, 2.44, -2.1);
  addBox(g, 0.035, 0.6, 0.82, glass, -1.2, 2.45, -1.62);
  addBox(g, 0.035, 0.6, 0.82, glass, -1.2, 2.45, -2.56);
  // windshield
  const windshield = addBox(g, 2.12, 0.84, 0.035, glass, 0, 2.45, -3.1, -0.1);
  addBox(g, 0.12, 0.86, 0.14, paint, -1.09, 2.45, -3.09, -0.08);
  addBox(g, 0.12, 0.86, 0.14, paint, 1.09, 2.45, -3.09, -0.08);
  addBox(g, 2.36, 0.12, 0.16, paint, 0, 2.89, -3.04);

  /* right door on a hinge pivot */
  const rightDoor = new THREE.Group();
  rightDoor.position.set(1.19, 2.92, -3.03);
  g.add(rightDoor);
  addBox(rightDoor, 0.07, 0.92, 1.88, paint, 0, -1.0, 0.96);
  addBox(rightDoor, 0.03, 0.74, 1.68, seatMat, -0.052, -1.0, 0.96);
  addBox(rightDoor, 0.09, 0.08, 1.9, paint, 0, -0.56, 0.95);
  addBox(rightDoor, 0.09, 0.1, 1.9, paint, 0, -0.04, 0.95);
  addBox(rightDoor, 0.09, 0.58, 0.1, paint, 0, -0.3, 1.86);
  const doorGlass = addBox(rightDoor, 0.035, 0.5, 1.68, glass, 0, -0.31, 0.94);
  addBox(rightDoor, 0.05, 0.035, 0.22, chrome, 0.06, -0.88, 0.35);
  addBox(rightDoor, 0.03, 0.08, 0.14, dark, -0.06, -0.82, 0.3);
  g.userData.rightDoor = rightDoor;
  g.userData.doorGlass = doorGlass;
  g.userData.windshield = windshield;

  /* dashboard + interior */
  addBox(g, 2.14, 0.16, 0.52, dark, 0, 2.08, -2.82);
  addBox(g, 2.12, 0.4, 0.09, under, 0, 1.84, -3.0);
  addBox(g, 0.6, 0.29, 0.14, under, -0.62, 2.2, -2.62);
  for (const gx of [-0.76, -0.5]) {
    addCyl(g, 0.085, 0.085, 0.02, 18, dark, gx, 2.2, -2.545, PI / 2);
    addCyl(g, 0.072, 0.072, 0.022, 18, gaugeMat, gx, 2.2, -2.538, PI / 2);
  }
  addBox(g, 0.34, 0.2, 0.1, dark, 0.12, 1.985, -2.52);
  addBox(g, 0.24, 0.12, 0.02, under, 0.12, 2.0, -2.462);
  addBox(g, 0.06, 0.025, 0.025, gaugeMat, 0.06, 2.03, -2.448);
  addBox(g, 0.06, 0.025, 0.025, radioLed, 0.14, 2.03, -2.448);
  addBox(g, 0.06, 0.025, 0.025, gaugeMat, 0.22, 2.03, -2.448);
  addBox(g, 0.3, 0.1, 0.04, dark, 0.48, 2.12, -2.55);
  for (const kx of [0.4, 0.48, 0.56]) addBox(g, 0.05, 0.05, 0.05, chrome, kx, 1.97, -2.53);
  addBox(g, 0.38, 0.1, 0.03, chrome, -0.42, 2.26, -2.88, -0.2);
  addBox(g, 0.32, 0.085, 0.03, dark, 0.02, 2.745, -2.9);
  addBox(g, 0.3, 0.07, 0.032, std(0x7b8d92, { roughness: 0.1, metalness: 0.8 }), 0.02, 2.745, -2.88);
  // hanging dog tags
  addCyl(g, 0.004, 0.004, 0.22, 5, chrome, 0.1, 2.59, -2.88);
  addBox(g, 0.05, 0.1, 0.012, chrome, 0.1, 2.45, -2.88, 0, 0, 0.1);
  addBox(g, 0.05, 0.1, 0.012, std(0x9c8d60, { metalness: 0.7, roughness: 0.4 }), 0.135, 2.44, -2.875, 0, 0.3, -0.18);

  // seats
  for (const sx of [-0.62, 0.62]) {
    addBox(g, 0.56, 0.18, 0.52, seatMat, sx, 1.88, -1.68);
    addBox(g, 0.56, 0.74, 0.15, seatMat, sx, 2.3, -1.42, -0.08);
    addBox(g, 0.36, 0.2, 0.1, seatMat, sx, 2.72, -1.38, -0.08);
  }
  // steering wheel + column
  addCyl(g, 0.036, 0.036, 0.52, 8, dark, -0.62, 2.2, -2.74, PI / 2);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 8, 24), dark);
  wheelRim.position.set(-0.62, 2.24, -2.48); wheelRim.rotation.x = -0.32; g.add(wheelRim);
  addBox(g, 0.44, 0.035, 0.035, dark, -0.62, 2.24, -2.48, 0, 0, 0.2);
  addBox(g, 0.035, 0.4, 0.035, dark, -0.62, 2.24, -2.48);
  addCyl(g, 0.065, 0.065, 0.06, 12, metal, -0.62, 2.24, -2.48, PI / 2);
  // mirrors
  for (const sx of [-1, 1]) {
    addBox(g, 0.035, 0.035, 0.32, dark, sx * 1.33, 2.56, -3.0, 0, sx * 0.5);
    addBox(g, 0.2, 0.28, 0.05, dark, sx * 1.43, 2.6, -3.14);
    addBox(g, 0.16, 0.22, 0.02, std(0x5d7477, { roughness: 0.12, metalness: 0.9 }), sx * 1.43, 2.6, -3.165);
  }

  /* driver */
  const driver = new THREE.Group();
  g.add(driver); g.userData.driver = driver;
  addBox(driver, 0.46, 0.56, 0.27, cloth, -0.62, 2.24, -1.65);
  addBox(driver, 0.5, 0.18, 0.3, cloth, -0.62, 2.5, -1.63);
  addCyl(driver, 0.073, 0.073, 0.12, 10, skin, -0.62, 2.59, -1.64);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), skin);
  head.position.set(-0.62, 2.69, -1.62); driver.add(head);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 10, 0, TAU, 0, PI * 0.6), paintDark);
  helm.scale.set(1.02, 0.86, 1.12); helm.position.set(-0.62, 2.74, -1.61); driver.add(helm);
  addBox(driver, 0.3, 0.045, 0.12, paintDark, -0.62, 2.74, -1.46);
  limbBetween(driver, [-0.86, 2.46, -1.62], [-0.84, 2.22, -2.08], 0.062, cloth);
  limbBetween(driver, [-0.84, 2.22, -2.08], [-0.76, 2.3, -2.46], 0.052, cloth);
  limbBetween(driver, [-0.38, 2.46, -1.62], [-0.43, 2.2, -2.06], 0.062, cloth);
  limbBetween(driver, [-0.43, 2.2, -2.06], [-0.5, 2.31, -2.46], 0.052, cloth);
  addBox(driver, 0.1, 0.1, 0.12, dark, -0.76, 2.31, -2.47);
  addBox(driver, 0.1, 0.1, 0.12, dark, -0.5, 2.31, -2.47);
  addBox(driver, 0.33, 0.07, 0.03, std(0x8b8400, { roughness: 0.6 }), -0.62, 2.43, -1.78, 0.1);

  /* cargo bed + canvas canopy */
  addBox(g, 2.46, 0.24, 4.45, paintDark, 0, 1.42, 1.22);
  addBox(g, 0.08, 0.74, 4.45, paint, -1.2, 1.88, 1.22);
  addBox(g, 0.08, 0.74, 4.45, paint, 1.2, 1.88, 1.22);
  addBox(g, 2.46, 0.74, 0.08, paint, 0, 1.88, -0.97);
  addBox(g, 2.46, 0.74, 0.08, paint, 0, 1.88, 3.4);
  addBox(g, 0.09, 0.08, 4.5, paintDark, -1.2, 2.26, 1.22);
  addBox(g, 0.09, 0.08, 4.5, paintDark, 1.2, 2.26, 1.22);
  const canopyGeo = new THREE.CylinderGeometry(1.29, 1.29, 4.36, 16, 1, true, PI / 2, PI);
  canopyGeo.rotateX(PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, canvasMat);
  canopy.position.set(0, 2.22, 1.22);
  g.add(canopy);
  g.userData.canopy = canopy;
  for (const rz of [-0.92, 0.17, 1.26, 2.35, 3.38]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.295, 0.032, 6, 22, PI), paintDark);
    rib.position.set(0, 2.22, rz); g.add(rib);
  }
  // spare wheel on the tailgate
  const spareWrap = new THREE.Group(); spareWrap.position.set(0.02, 2.02, 3.47); spareWrap.rotation.x = PI / 2; g.add(spareWrap);
  spareWrap.add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 18), rubber));
  spareWrap.add(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.28, 12), hub));
  // details
  addBox(g, 0.19, 0.44, 0.3, redCan, -1.03, 1.8, -0.72);
  addBox(g, 0.19, 0.44, 0.3, redCan, -0.8, 1.8, -0.72);
  addBox(g, 0.14, 0.04, 0.08, dark, -1.03, 2.05, -0.72);
  addBox(g, 0.14, 0.04, 0.08, dark, -0.8, 2.05, -0.72);
  addCyl(g, 0.055, 0.055, 1.85, 8, metal, 1.1, 2.36, -0.88);
  addCyl(g, 0.07, 0.07, 0.2, 8, under, 1.1, 3.32, -0.88);
  addCyl(g, 0.012, 0.012, 2.5, 5, dark, -1.03, 4.16, -2.92, 0, 0, 0.05);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), tailMat);
  antTip.position.set(-1.09, 5.4, -2.92); g.add(antTip);
  // pickaxe + shovel on the left flank
  addCyl(g, 0.022, 0.022, 1.7, 6, std(0x6c5438, { roughness: 0.9 }), -1.26, 1.92, 1.0, PI / 2);
  addBox(g, 0.04, 0.22, 0.3, metal, -1.27, 1.92, 1.9);
  addCyl(g, 0.022, 0.022, 1.5, 6, std(0x6c5438, { roughness: 0.9 }), -1.27, 1.8, 0.6, PI / 2);
  addBox(g, 0.035, 0.25, 0.34, metal, -1.28, 1.8, 1.38);

  if (shadowTex) addBlob(g, shadowTex, 4.0, 10.6, 0.05, -0.1, 0.62);
  g.userData.blob = g.children[g.children.length - 1];

  if (hero) {
    const headlight = new THREE.SpotLight(0xffe1b0, 65, 38, 0.52, 0.6, 1.7);
    headlight.position.set(0, 2.1, -4.6);
    headlight.target.position.set(0, 0.2, -19);
    g.add(headlight); g.add(headlight.target);
    headlight.visible = false;
    g.userData.headlight = headlight;
    const cabLight = new THREE.PointLight(0xffcf9a, 0.55, 3.2, 2);
    cabLight.position.set(0.1, 2.7, -2.35);
    g.add(cabLight); g.userData.cabLight = cabLight;
    const cabAnchor = new THREE.Object3D();
    cabAnchor.position.set(0.55, 2.52, -1.82);
    g.add(cabAnchor); g.userData.cabAnchor = cabAnchor;
  }
  return g;
}

const TAU = PI * 2;

/* ----------------------------------- car ------------------------------------ */

export function buildCar({ color = 0x4a4239, shadowTex, burnt = true } = {}) {
  const g = new THREE.Group();
  const body = std(color, { roughness: 0.72, metalness: burnt ? 0.25 : 0.5 });
  const dark = std(0x131516, { roughness: 0.85 });
  const glass = std(burnt ? 0x0b0d0e : 0x30454b, { roughness: burnt ? 0.9 : 0.15, metalness: burnt ? 0 : 0.6 });
  const rust = std(0x743d23, { roughness: 0.98 });
  const tire = std(0x0c0d0e, { roughness: 1 });
  addBox(g, 1.84, 0.28, 4.3, rust, 0, 0.38, 0);              // underbody / sills
  addBox(g, 1.9, 0.52, 4.35, body, 0, 0.7, 0);               // main body
  addBox(g, 1.78, 0.2, 1.35, body, 0, 1.02, -1.42);          // hood
  addBox(g, 1.64, 0.62, 2.0, body, 0, 1.26, 0.2);            // cabin
  addBox(g, 1.5, 0.5, 0.05, glass, 0, 1.3, -0.82, -0.32);    // windshield
  addBox(g, 1.5, 0.46, 0.05, glass, 0, 1.3, 1.22, 0.28);     // rear glass
  addBox(g, 0.04, 0.42, 1.45, glass, -0.83, 1.31, 0.22);
  addBox(g, 0.04, 0.42, 1.45, glass, 0.83, 1.31, 0.22);
  addBox(g, 1.95, 0.14, 0.22, dark, 0, 0.5, -2.2);
  addBox(g, 1.95, 0.14, 0.22, dark, 0, 0.5, 2.2);
  for (const sx of [-0.84, 0.84]) {
    for (const sz of [-1.4, 1.35]) {
      addCyl(g, 0.34, 0.34, 0.24, 14, tire, sx, 0.34, sz, 0, 0, PI / 2);
      addCyl(g, 0.17, 0.17, 0.25, 10, rust, sx, 0.34, sz, 0, 0, PI / 2);
    }
  }
  // burn / rust patches
  if (burnt) {
    addBox(g, 1.2, 0.04, 1.3, dark, 0.15, 1.58, 0.3, 0, 0.2, 0);
    addBox(g, 0.9, 0.05, 0.9, rust, -0.3, 1.13, -1.5, 0, 0.2, 0);
  }
  if (shadowTex) addBlob(g, shadowTex, 2.7, 5.2, 0, 0, 0.62);
  return g;
}

/* --------------------------------- barricade -------------------------------- */

export function buildBarrier(length = 3.0, tex = null, shadowTex = null) {
  const g = new THREE.Group();
  const mat = std(0x8b8880, { roughness: 0.95 });
  const shape = new THREE.Shape();
  shape.moveTo(-0.36, 0); shape.lineTo(0.36, 0); shape.lineTo(0.23, 0.3);
  shape.lineTo(0.13, 1.04); shape.lineTo(-0.13, 1.04); shape.lineTo(-0.23, 0.3);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  geo.rotateY(PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.y = 0.02; g.add(m);
  if (tex) {
    const stripe = new THREE.MeshBasicMaterial({ map: tex, transparent: false });
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(length * 0.76, 0.25), stripe);
      p.position.set(0, 0.62, sz * 0.185);
      if (sz < 0) p.rotation.y = PI;
      g.add(p);
    }
  }
  if (shadowTex) addBlob(g, shadowTex, length + 0.6, 1.5, 0, 0, 0.55);
  return g;
}

export function buildSandbags(length = 3.2, rows = 4, shadowTex = null) {
  const g = new THREE.Group();
  const cols = Math.max(3, Math.round(length / 0.68));
  const bagGeo = new THREE.CapsuleGeometry(0.165, 0.42, 4, 8);
  bagGeo.rotateZ(PI / 2);
  const mats = [std(0x766a52, { roughness: 1 }), std(0x85775c, { roughness: 1 }), std(0x685d48, { roughness: 1 })];
  for (let r = 0; r < rows; r++) {
    const y = 0.17 + r * 0.255;
    const n = cols - (r === rows - 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(bagGeo, mats[(i + r) % 3]);
      const x = (i - (n - 1) / 2) * 0.67 + (r % 2 ? 0.05 : -0.03);
      m.position.set(x, y, (r % 2 ? 0.05 : -0.04) + Math.sin(i * 2.7 + r) * 0.025);
      m.rotation.set((Math.sin(i * 1.3 + r) * 0.06), Math.sin(i * 3 + r) * 0.1, (Math.sin(i * 2 + r) * 0.05));
      g.add(m);
    }
  }
  if (shadowTex) addBlob(g, shadowTex, length + 0.7, 1.5, 0, 0, 0.55);
  return g;
}

export function buildCrate(size = 1.1, tex = null, shadowTex = null) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xcdb48d, map: tex || null, roughness: 0.9, metalness: 0.02 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
  m.position.y = size / 2; g.add(m);
  if (shadowTex) addBlob(g, shadowTex, size * 1.7, size * 1.7, 0, 0, 0.5);
  return g;
}

export function buildBarrel(color = 0x6a3a26, shadowTex = null) {
  const g = new THREE.Group();
  const mat = std(color, { roughness: 0.7, metalness: 0.35 });
  const rim = std(0x2a2b2b, { roughness: 0.6, metalness: 0.5 });
  addCyl(g, 0.31, 0.31, 0.92, 14, mat, 0, 0.46, 0);
  addCyl(g, 0.33, 0.33, 0.055, 14, rim, 0, 0.16, 0);
  addCyl(g, 0.33, 0.33, 0.055, 14, rim, 0, 0.76, 0);
  addCyl(g, 0.28, 0.28, 0.02, 14, std(0x20130c, { roughness: 1 }), 0, 0.93, 0);
  if (shadowTex) addBlob(g, shadowTex, 1.0, 1.0, 0, 0, 0.5);
  return g;
}
