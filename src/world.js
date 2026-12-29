import * as THREE from '../vendor/three.module.min.js';
import { createTextures } from './textures.js';
import { buildCity, addCollider, BOUNDS, WRECK_XY, FRONT_X } from './city.js';
import { buildTruck, addBlob } from './vehicles.js';
import { buildRifle, buildSoldier } from './models.js';
import { Effects } from './effects.js';

export { BOUNDS, FRONT_X };

export const WRECK_POS = new THREE.Vector3(3.8, 0.52, 21.2);
export const WRECK_ROT = new THREE.Euler(-0.035, 0.24, 0.22);
export const PICKUP_POS = new THREE.Vector3(4.25, 0.1, 10.72);
export const PLAYER_STAND = { x: 7.0, z: 18.6, yaw: 0.335, pitch: -0.06 };

export const ENEMY_SPAWNS = [
  [-4.8, -11.5], [3.6, -13.5], [-0.8, -17.0], [5.8, -19.0], [-5.5, -21.5],
  [1.2, -24.0], [6.8, -18.0], [-2.6, -25.5], [4.3, -23.0], [-7.0, -16.5],
];
export const ENEMY_TARGETS = [
  [-6.8, 7.4], [-3.6, 7.2], [0.9, 4.9], [3.1, 8.6], [6.5, 8.5],
  [-2.2, 12.2], [2.1, 2.7], [5.9, 1.4], [-6.4, 3.1], [-8.6, 10.2],
  [9.8, 14.2], [-5.0, -5.5], [4.2, -10.2], [-0.6, -8.0], [6.9, -2.6],
  [-7.9, 0.2], [0.8, 11.7],
];

const PI = Math.PI;
const TAU = PI * 2;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Push a circle (px,pz,r) out of oriented-box colliders. Returns [x,z]. */
export function resolveCircle(px, pz, r, colliders) {
  for (let iter = 0; iter < 2; iter++) {
    for (const c of colliders) {
      const dx = px - c.x, dz = pz - c.z;
      const co = Math.cos(c.rot), si = Math.sin(c.rot);
      let lx = dx * co - dz * si;
      let lz = dx * si + dz * co;
      if (Math.abs(lx) > c.hw + r + 0.2 || Math.abs(lz) > c.hd + r + 0.2) continue;
      const qx = Math.max(-c.hw, Math.min(c.hw, lx));
      const qz = Math.max(-c.hd, Math.min(c.hd, lz));
      const ddx = lx - qx, ddz = lz - qz;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 > 0.000001) {
        if (d2 < r * r) {
          const d = Math.sqrt(d2), push = r - d;
          lx += (ddx / d) * push; lz += (ddz / d) * push;
        }
      } else {
        const pxd = c.hw - Math.abs(lx) + r, pzd = c.hd - Math.abs(lz) + r;
        if (pxd < pzd) lx += (lx >= 0 ? 1 : -1) * pxd;
        else lz += (lz >= 0 ? 1 : -1) * pzd;
      }
      px = c.x + lx * co + lz * si;
      pz = c.z - lx * si + lz * co;
    }
  }
  return [px, pz];
}

export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.tex = createTextures();
    this.rng = mulberry(20261229);
    this.colliders = [];
    this.shootables = [];
    this.windowData = [];
    this.rubbleData = [];

    buildCity(this);

    this.fx = new Effects(scene, this.tex);
    if (this.flag) this.fx.flags.push({ mesh: this.flag, base: this.flagBase, width: 2.3 });

    this._initTrucks();
    this._initPickup();
    this._initFires();

    this.wrecked = true;
    this.setWreckState(true);
  }

  wreckLocal(x, y, z) {
    return new THREE.Vector3(x, y, z).applyEuler(WRECK_ROT).add(WRECK_POS);
  }

  _initTrucks() {
    const hero = buildTruck({ hero: true, shadowTex: this.tex.shadow, canvasTex: this.tex.canvasFabric });
    this.scene.add(hero);
    this.heroTruck = hero;
    hero.traverse(o => { if (o.isMesh && o.material && !o.material.transparent) this.shootables.push(o); });
    // wreck collider aligned with the truck's final resting heading
    addCollider(this, WRECK_POS.x - 0.65 * Math.sin(WRECK_ROT.y), WRECK_POS.z - 0.65 * Math.cos(WRECK_ROT.y), 1.55, 4.45, WRECK_ROT.y);

    this.crackedGlassMat = new THREE.MeshBasicMaterial({
      map: this.tex.crackedGlass, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
      color: 0x8d9995, fog: false,
    });

    // fixed shadow under the wreck
    const ws = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({ map: this.tex.shadow, transparent: true, opacity: 0.72, depthWrite: false, color: 0x000000 });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 11.2), shadowMat);
    sp.rotation.x = -PI / 2;
    ws.add(sp);
    ws.position.set(WRECK_POS.x - 0.1, 0.05, WRECK_POS.z - 0.6);
    ws.rotation.y = WRECK_ROT.y;
    this.scene.add(ws);
    this.wreckShadow = ws;
    // scorch ellipse
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), new THREE.MeshBasicMaterial({ color: 0x070707, transparent: true, opacity: 0.5, depthWrite: false }));
    scorch.rotation.x = -PI / 2; scorch.position.set(WRECK_POS.x + 0.3, 0.044, WRECK_POS.z + 1.3); scorch.scale.set(1.1, 1.5, 1);
    ws.add(scorch); scorch.position.set(0.4, -0.001, 1.9);

    // convoy trucks for the opening shot
    const convoy = new THREE.Group();
    this.scene.add(convoy);
    this.convoyGroup = convoy;
    this.convoy = [];
    [-16, -33, 17].forEach((off, i) => {
      const t = buildTruck({ shadowTex: this.tex.shadow, canvasTex: this.tex.canvasFabric });
      t.userData.offsetZ = off; t.userData.idx = i;
      convoy.add(t); this.convoy.push(t);
    });
    convoy.visible = false;
  }

  _initPickup() {
    const pickup = new THREE.Group();
    this.scene.add(pickup);
    this.pickup = pickup;

    // fallen friendly trooper beside the sandbags
    const sol = buildSoldier({ friendly: true });
    sol.group.position.set(4.98, 0.02, 11.12);
    sol.group.rotation.y = 0.95;
    sol.body.rotation.x = -1.48;
    sol.body.position.y = 0.2;
    sol.legL.rotation.z = 0.15; sol.legR.rotation.z = -0.18;
    sol.rifle.visible = false;
    pickup.add(sol.group);
    this.fallenSoldier = sol;

    // blob under the body
    addBlob(pickup, this.tex.shadow, 3.6, 2.3, 4.35, 10.75, 0.5);

    // the rifle lying in the dust
    const rifle = buildRifle();
    rifle.position.copy(PICKUP_POS); rifle.position.y = 0.105;
    rifle.rotation.set(0, 1.02, PI / 2);
    pickup.add(rifle);
    this.pickupRifle = rifle;

    // beacon
    const beacon = new THREE.Group();
    pickup.add(beacon);
    this.beacon = beacon;
    const amber = 0xffb347;
    const beamMat = new THREE.MeshBasicMaterial({ color: amber, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.16, 5.0, 12, 1, true), beamMat);
    beam.position.set(PICKUP_POS.x, 2.55, PICKUP_POS.z); beacon.add(beam);
    this.beaconBeam = beam;
    const ringMat = new THREE.MeshBasicMaterial({ color: amber, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.026, 6, 36), ringMat);
    ring.rotation.x = -PI / 2; ring.position.set(PICKUP_POS.x, 0.075, PICKUP_POS.z); beacon.add(ring);
    this.beaconRing = ring;
    const diamondMat = new THREE.MeshBasicMaterial({ color: 0xffcf7a, toneMapped: false });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), diamondMat);
    diamond.position.set(PICKUP_POS.x, 1.35, PICKUP_POS.z); beacon.add(diamond);
    const wire = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: amber, wireframe: true, transparent: true, opacity: 0.45, toneMapped: false }));
    wire.position.copy(diamond.position); beacon.add(wire);
    this.beaconDiamond = diamond; this.beaconWire = wire;
    const glowMat = new THREE.SpriteMaterial({ map: this.tex.soft, color: amber, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(PICKUP_POS.x, 0.45, PICKUP_POS.z); glow.scale.set(2.6, 2.6, 1); beacon.add(glow);
    this.beaconGlow = glow;
  }

  _initFires() {
    const fx = this.fx;
    fx.addFire({ pos: this.wreckLocal(0.22, 2.12, -4.05), size: 1.08, rate: 30, light: 26, smoke: 9.5, smokeSize: 1.55, smokeLife: 6.2, dark: 0x2b2624, group: 'wreck' });
    fx.addFire({ pos: this.wreckLocal(-0.42, 2.0, -3.55), size: 0.68, rate: 15, light: 0, smoke: 5, smokeSize: 1.15, smokeLife: 5.4, dark: 0x2e2926, group: 'wreck' });
    // burning wrecked car in the combat zone
    fx.addFire({ pos: new THREE.Vector3(4.05, 1.18, 4.66), size: 0.8, rate: 18, light: 22, smoke: 5.5, smokeSize: 1.1, smokeLife: 5.6, dark: 0x2d2825 });
    // fire barrel on the left
    fx.addFire({ pos: new THREE.Vector3(-8.55, 1.0, 15.6), size: 0.36, rate: 12, light: 14, smoke: 1.6, smokeSize: 0.42, smokeLife: 3.4, dark: 0x3a3430 });
    // distant fires / smoke columns
    fx.addFire({ pos: new THREE.Vector3(-15.2, 8.8, -20.5), size: 2.1, rate: 15, light: 0, smoke: 8, smokeSize: 2.6, smokeLife: 9, dark: 0x272321 });
    fx.addFire({ pos: new THREE.Vector3(6.2, 1.7, -36), size: 1.25, rate: 8, light: 0, smoke: 6, smokeSize: 1.8, smokeLife: 8, dark: 0x292523 });
    fx.addFire({ pos: new THREE.Vector3(-11.2, 3.6, 31.5), size: 0.85, rate: 6, light: 0, smoke: 4.5, smokeSize: 1.4, smokeLife: 7, dark: 0x2c2725 });
  }

  setWreckState(on) {
    const u = this.heroTruck.userData;
    u.driver.visible = !on;
    u.rightDoor.rotation.y = on ? 1.24 : 0;
    u.doorGlass.visible = !on;
    u.windshield.material = on ? this.crackedGlassMat : u.mats.glass;
    u.blob.visible = !on;
    this.wreckShadow.visible = on;
    this.pickup.visible = on;
    this.pickupRifle.visible = on;
    this.beacon.visible = on;
    this.fx.setGroupEnabled('wreck', on);
    if (u.cabLight) u.cabLight.intensity = on ? 0.42 : 0.62;
    if (on) {
      this.heroTruck.position.copy(WRECK_POS);
      this.heroTruck.rotation.copy(WRECK_ROT);
    }
    this.wrecked = on;
  }

  takePickup() {
    this.pickupRifle.visible = false;
    this.beacon.visible = false;
  }

  resetPickup() {
    this.pickup.visible = true;
    this.pickupRifle.visible = true;
    this.beacon.visible = true;
  }

  setConvoyVisible(v) { this.convoyGroup.visible = v; }
  setHeadlights(on) { if (this.heroTruck.userData.headlight) this.heroTruck.userData.headlight.visible = on; }

  spawnExplosion(pos, scale = 1) { this.fx.spawnExplosion(pos, scale); }
  spawnBeam(a, b, color, width, life, opacity) { this.fx.spawnBeam(a, b, color, width, life, opacity); }

  update(dt, time, camera) {
    this.fx.update(dt, time, camera);
    // keep the sky dome centred on the viewer
    this.sky.position.x = camera.position.x; this.sky.position.z = camera.position.z;
    // pickup beacon animation
    if (this.pickup.visible && this.beacon.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
      this.beaconRing.scale.setScalar(1 + pulse * 0.12);
      this.beaconRing.material.opacity = 0.45 + 0.35 * pulse;
      this.beaconBeam.material.opacity = 0.12 + 0.08 * pulse;
      this.beaconDiamond.position.y = 1.32 + Math.sin(time * 2.2) * 0.1;
      this.beaconDiamond.rotation.y = time * 1.8;
      this.beaconWire.position.y = this.beaconDiamond.position.y;
      this.beaconWire.rotation.y = -time * 1.1; this.beaconWire.rotation.x = time * 0.7;
      this.beaconGlow.material.opacity = 0.3 + 0.15 * pulse;
    }
  }
}
