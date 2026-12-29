import * as THREE from '../vendor/three.module.min.js';
import { buildRifle } from './models.js';
import { std, addBox } from './vehicles.js';

/* First-person weapon rig: procedural poses for hip, ADS, pickup, reload, inspect, recoil. */

const PI = Math.PI;
const TAU = PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class WeaponSystem {
  constructor(camera, tex, hooks = {}) {
    this.camera = camera; this.tex = tex; this.hooks = hooks;
    this.root = new THREE.Group();
    camera.add(this.root);
    this.gun = buildRifle();
    this.root.add(this.gun);
    this.mag = this.gun.userData.mag;
    this.magBase = this.gun.userData.magBase.clone();
    this.opticPos = this.gun.userData.optic.position.clone();

    // flash sprite + light at the muzzle
    const fmat = new THREE.SpriteMaterial({ map: tex.muzzle, color: 0xffd9a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
    this.flash = new THREE.Sprite(fmat);
    this.flash.position.copy(this.gun.userData.muzzle.position);
    this.flash.visible = false; this.flash.renderOrder = 20;
    this.gun.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 9, 2);
    this.flashLight.position.copy(this.gun.userData.muzzle.position);
    this.gun.add(this.flashLight);

    this._buildHands();

    this.root.visible = false;
    this.hasWeapon = false;
    this.pickupT = 0; this.pickupDur = 1.65; this.pickupDone = true;
    this.reloading = false; this.reloadT = 0; this.reloadDur = 1.9; this.reloadEvents = {};
    this.inspecting = false; this.inspectT = 0; this.inspectDur = 3.1; this.inspectEvents = {};
    this.adsAmount = 0;
    this.bobPhase = 0; this.swayX = 0; this.swayY = 0;
    this.kick = { z: 0, rx: 0, rz: 0 };
    this.flashT = 0;
    this.time = 0;

    this.hipPos = new THREE.Vector3(0.205, -0.215, -0.43);
    this.hipRot = new THREE.Euler(0.015, 0.062, 0.03);
    this.aimPos = new THREE.Vector3(-this.opticPos.x, -this.opticPos.y, -0.33);
  }

  _buildHands() {
    const glove = std(0x24282c, { roughness: 0.9, metalness: 0.02 });
    const pad = std(0x8e7d63, { roughness: 0.82 });
    const sleeve = std(0x414a39, { roughness: 0.95 });
    const cuff = std(0x1c1f1e, { roughness: 0.9 });
    // right hand on the pistol grip
    addBox(this.gun, 0.078, 0.088, 0.1, glove, 0.018, -0.14, 0.12, -0.26);
    addBox(this.gun, 0.07, 0.026, 0.06, pad, 0.018, -0.102, 0.1, -0.26);
    addBox(this.gun, 0.03, 0.066, 0.085, glove, -0.035, -0.15, 0.115, -0.2);
    addBox(this.gun, 0.022, 0.03, 0.085, glove, 0.056, -0.12, 0.085, -0.3);
    addBox(this.gun, 0.022, 0.03, 0.07, glove, 0.052, -0.145, 0.055, -0.45);
    addBox(this.gun, 0.09, 0.095, 0.14, cuff, 0.065, -0.215, 0.25, 0.45);
    addBox(this.gun, 0.105, 0.11, 0.44, sleeve, 0.155, -0.33, 0.44, 0.62, -0.26, -0.22);
    // left hand (grouped so it can leave the handguard during reloads)
    const lh = new THREE.Group();
    this.gun.add(lh);
    this.leftHand = lh;
    addBox(lh, 0.078, 0.066, 0.105, glove, -0.018, -0.085, -0.37, 0.18);
    addBox(lh, 0.066, 0.024, 0.065, pad, -0.018, -0.055, -0.375, 0.18);
    for (let i = 0; i < 3; i++) addBox(lh, 0.024, 0.06, 0.03, glove, 0.028, -0.095 - i * 0.004, -0.335 - i * 0.031, 0.25);
    addBox(lh, 0.03, 0.06, 0.14, glove, -0.05, -0.06, -0.38, 0.1, 0.0, -0.35);
    addBox(lh, 0.09, 0.09, 0.14, cuff, -0.085, -0.18, -0.25, 0.5, 0.25, 0.15);
    addBox(lh, 0.105, 0.1, 0.5, sleeve, -0.15, -0.34, -0.02, 0.62, 0.33, 0.22);
  }

  equip() {
    this.hasWeapon = true;
    this.root.visible = true;
    this.pickupT = 0; this.pickupDone = false;
    this.reloading = false; this.inspecting = false;
    this.adsAmount = 0; this.kick.z = this.kick.rx = this.kick.rz = 0;
    this.mag.position.copy(this.magBase); this.mag.rotation.set(0, 0, 0); this.mag.visible = true;
    this.leftHand.position.set(0, 0, 0);
  }

  canReload() { return this.hasWeapon && !this.reloading && this.pickupDone; }
  startReload() {
    if (!this.canReload()) return false;
    this.inspecting = false;
    this.reloading = true; this.reloadT = 0; this.reloadEvents = {};
    return true;
  }
  cancelReload() {
    this.reloading = false; this.reloadT = 0;
    this.mag.position.copy(this.magBase); this.mag.rotation.set(0, 0, 0); this.mag.visible = true;
    this.leftHand.position.set(0, 0, 0);
  }
  finishReload() {
    this.reloading = false;
    this.mag.position.copy(this.magBase); this.mag.rotation.set(0, 0, 0); this.mag.visible = true;
    this.leftHand.position.set(0, 0, 0);
  }
  canInspect() { return this.hasWeapon && !this.reloading && this.pickupDone; }
  startInspect() {
    if (!this.canInspect() || this.inspecting) return false;
    this.inspecting = true; this.inspectT = 0; this.inspectEvents = {};
    return true;
  }
  cancelInspect() { if (this.inspecting) { this.inspecting = false; this.inspectT = 0; if (this.hooks.onInspectEnd) this.hooks.onInspectEnd(); } }

  playRecoil(strength = 1) {
    this.kick.z = Math.min(0.12, this.kick.z + 0.052 * strength);
    this.kick.rx = Math.min(0.16, this.kick.rx + 0.038 * strength);
    this.kick.rz = clamp(this.kick.rz + (Math.random() - 0.5) * 0.05 * strength, -0.1, 0.1);
    this.flashT = 0.055;
    this.flash.visible = true;
    this.flash.material.rotation = Math.random() * TAU;
    this.flash.material.color.setHex([0xffd9a0, 0xffc17a, 0xffe7bd][(Math.random() * 3) | 0]);
    this.flashLight.intensity = 26;
  }

  getMuzzleWorld(target) { return this.gun.userData.muzzle.getWorldPosition(target); }

  update(dt, input = {}) {
    this.time += dt;
    if (!this.hasWeapon) { this.root.visible = false; return; }
    this.root.visible = true;

    // pickup
    if (this.pickupT < this.pickupDur) {
      this.pickupT = Math.min(this.pickupDur, this.pickupT + dt);
      if (this.pickupT >= this.pickupDur && !this.pickupDone) {
        this.pickupDone = true;
        if (this.hooks.onPickupDone) this.hooks.onPickupDone();
      }
    }
    // reload
    if (this.reloading) {
      this.reloadT += dt;
      const k = this.reloadT / this.reloadDur;
      if (!this.reloadEvents.magOut && k >= 0.13) { this.reloadEvents.magOut = true; this._ev('magOut'); }
      if (!this.reloadEvents.magIn && k >= 0.55) { this.reloadEvents.magIn = true; this._ev('magIn'); }
      if (!this.reloadEvents.boltBack && k >= 0.8) { this.reloadEvents.boltBack = true; this._ev('boltBack'); }
      if (!this.reloadEvents.bolt && k >= 0.855) { this.reloadEvents.bolt = true; this._ev('bolt'); }
      if (k >= 1) {
        this.finishReload();
        if (this.hooks.onReloadDone) this.hooks.onReloadDone();
      }
    }
    // inspect
    if (this.inspecting) {
      this.inspectT += dt;
      const k = this.inspectT / this.inspectDur;
      if (!this.inspectEvents.a && k >= 0.08) { this.inspectEvents.a = true; this._ev('inspect'); }
      if (!this.inspectEvents.b && k >= 0.55) { this.inspectEvents.b = true; this._ev('inspect'); }
      if (k >= 1) {
        this.inspecting = false;
        if (this.hooks.onInspectEnd) this.hooks.onInspectEnd();
      }
    }

    const kReload = this.reloading ? this.reloadT / this.reloadDur : 0;
    const kInspect = this.inspecting ? this.inspectT / this.inspectDur : 0;
    const busy = this.reloading || this.inspecting || this.pickupT < this.pickupDur;

    // ADS blend
    const adsTarget = (input.ads && !busy) ? 1 : 0;
    this.adsAmount += (adsTarget - this.adsAmount) * (1 - Math.exp(-dt * 13));
    this.adsAmount = clamp(this.adsAmount, 0, 1);
    const ads = smooth(0, 1, this.adsAmount);

    // sway
    const ldx = input.lookDX || 0, ldy = input.lookDY || 0;
    const swTargetX = clamp(-ldx * 0.85, -0.055, 0.055);
    const swTargetY = clamp(-ldy * 0.85, -0.05, 0.05);
    const swK = 1 - Math.exp(-dt * 9);
    this.swayX += (swTargetX - this.swayX) * swK;
    this.swayY += (swTargetY - this.swayY) * swK;

    const moving = input.moveSpeed > 0.3 && input.grounded !== false;
    const bobAmp = moving ? clamp(input.moveSpeed / 4.3, 0, 1.25) : 0;
    this.bobPhase += dt * (input.sprinting ? 11.5 : 8.4) * (moving ? clamp(input.moveSpeed / 4, 0.55, 1.15) : 0);
    const bobScale = (1 - ads * 0.78) * (input.crouch ? 0.72 : 1);
    const bobX = Math.sin(this.bobPhase) * 0.016 * bobAmp * bobScale;
    const bobY = -Math.abs(Math.cos(this.bobPhase)) * 0.014 * bobAmp * bobScale;
    const idle = Math.sin(this.time * 1.7) * 0.0028 * (1 - ads * 0.5);

    // recoil decay
    const dk = Math.exp(-dt * 15);
    this.kick.z *= dk; this.kick.rx *= Math.exp(-dt * 13); this.kick.rz *= Math.exp(-dt * 11);

    // base pose
    const pos = this.hipPos.clone().lerp(this.aimPos, ads);
    const rot = new THREE.Euler(
      this.hipRot.x * (1 - ads) + this.kick.rx,
      this.hipRot.y * (1 - ads) + this.swayX * (1 - ads * 0.5) + this.kick.rz * 0.3,
      this.hipRot.z * (1 - ads) + this.swayX * 0.7 * (1 - ads) + this.kick.rz,
    );
    pos.x += bobX + this.swayX * 0.38 * (1 - ads * 0.4) + this.swayY * 0.14;
    pos.y += bobY + idle - this.swayY * 0.22 * (1 - ads * 0.4) + this.kick.rx * 0.08;
    pos.z += this.kick.z * (1 - ads * 0.3);
    rot.x += this.swayY * 0.85 * (1 - ads * 0.45) + bobY * 1.2;

    // reset animated bits unless reloading
    if (!this.reloading) {
      this.mag.position.copy(this.magBase); this.mag.rotation.set(0, 0, 0); this.mag.visible = true;
      this.leftHand.position.set(0, 0, 0);
    }

    // reload pose + magazine choreography
    if (this.reloading) {
      const k = kReload;
      const env = smooth(0.0, 0.14, k) * (1 - smooth(0.87, 1.0, k));
      pos.x += -0.035 * env; pos.y += -0.085 * env; pos.z += 0.035 * env;
      rot.x += -0.24 * env; rot.y += 0.34 * env; rot.z += 0.58 * env;
      // extra dip during mag work
      const work = smooth(0.12, 0.22, k) * (1 - smooth(0.7, 0.82, k));
      pos.y += -0.025 * work; rot.z += 0.08 * work;
      // bolt rack twitch
      const bolt = smooth(0.78, 0.82, k) * (1 - smooth(0.88, 0.94, k));
      rot.z += -0.14 * bolt; pos.x += 0.02 * bolt;

      let mdy = 0, mrx = 0, mrz = 0, mx = 0, hidden = false;
      if (k < 0.125) { mdy = 0; }
      else if (k < 0.27) { const u = (k - 0.125) / 0.145; mdy = -0.34 * Math.pow(u, 1.6); mrx = 0.6 * u; mx = 0.03 * u; }
      else if (k < 0.5) { hidden = true; mdy = -0.34; }
      else if (k < 0.7) { const u = (k - 0.5) / 0.2; mdy = -0.34 * Math.pow(1 - u, 1.5); mrx = 0.6 * (1 - u); mx = 0.03 * (1 - u); }
      else if (k < 0.79) { const u = (k - 0.7) / 0.09; mdy = -0.025 * Math.sin(u * PI); }
      this.mag.visible = !hidden;
      this.mag.position.set(this.magBase.x + mx, this.magBase.y + mdy, this.magBase.z);
      this.mag.rotation.set(mrx, 0, mrz);
      // left hand fetches a fresh magazine
      const fetch = smooth(0.25, 0.36, k) * (1 - smooth(0.5, 0.68, k));
      this.leftHand.position.set(0.01 * fetch, -0.46 * fetch, 0.12 * fetch);
      // bolt handle reach
      const reach = smooth(0.74, 0.8, k) * (1 - smooth(0.88, 0.94, k));
      if (reach > 0) {
        this.leftHand.position.x += 0.16 * reach; this.leftHand.position.y += 0.24 * reach; this.leftHand.position.z += 0.44 * reach;
      }
    }

    // inspect pose
    if (this.inspecting) {
      const k = kInspect;
      const env = smooth(0.0, 0.12, k) * (1 - smooth(0.88, 1.0, k));
      const center = new THREE.Vector3(0.035, -0.17, -0.57);
      pos.lerp(center, env);
      const a = easeInOutCubic(k) * TAU;
      rot.x += env * (0.16 + Math.sin(k * PI * 2) * 0.3);
      rot.y += env * a;
      rot.z += env * (-0.28 + Math.sin(k * PI * 3) * 0.5);
    }

    // pickup animation (rises from below the view)
    if (this.pickupT < this.pickupDur) {
      const k = this.pickupT / this.pickupDur;
      const r = 1 - easeOutCubic(k);
      const settle = 1 - smooth(0.75, 1, k);
      pos.x += r * 0.12 + Math.sin(k * PI * 3) * 0.012 * settle;
      pos.y += -r * 0.66 + Math.sin(k * PI * 2.0) * 0.016 * settle;
      pos.z += r * 0.1;
      rot.x += -r * 0.5; rot.y += r * 0.35; rot.z += r * 0.8;
    }

    this.root.position.copy(pos);
    this.root.rotation.set(rot.x, rot.y, rot.z);

    // muzzle flash
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      const f = this.flashT / 0.055;
      const s = 0.3 + 0.36 * (0.4 + Math.random() * 0.6);
      this.flash.scale.set(s, s, 1);
      this.flash.material.opacity = 0.55 + 0.45 * f;
      this.flashLight.intensity = 26 * f * f;
      if (this.flashT <= 0) { this.flash.visible = false; this.flashLight.intensity = 0; }
    }
  }

  _ev(kind) { if (this.hooks.onEvent) this.hooks.onEvent(kind); }
}
