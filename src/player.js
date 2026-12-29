import * as THREE from '../vendor/three.module.min.js';
import { resolveCircle } from './world.js';

/* First-person ground controller: WASD / stick movement, sprint, crouch, jump, view easing. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PI = Math.PI;

export class Player {
  constructor(camera, hooks = {}) {
    this.camera = camera; this.hooks = hooks;
    this.pos = new THREE.Vector3(7.0, 0, 18.6);
    this.yaw = 0.335; this.pitch = -0.06;
    this.vel = new THREE.Vector3();
    this.moveSpeed = 0;
    this.vy = 0; this.jumpY = 0; this.grounded = true;
    this.eye = 1.68; this.crouchK = 0; this.crouching = false;
    this.bobPhase = 0; this.bobAmp = 0; this.stepFlip = false;
    this.recoilPitch = 0; this.recoilYaw = 0; this.recoilVelP = 0; this.recoilVelY = 0;
    this.sprinting = false; this.roll = 0;
    this.hp = 100; this.maxHp = 100;
    this.dead = false;
    this.landDip = 0; this.landVel = 0;
    this.useT = 0;
  }

  reset(x, z, yaw, pitch) {
    this.pos.set(x, 0, z);
    this.yaw = yaw; this.pitch = pitch;
    this.vel.set(0, 0, 0); this.moveSpeed = 0;
    this.vy = 0; this.jumpY = 0; this.grounded = true;
    this.eye = 1.68; this.crouchK = 0; this.crouching = false;
    this.bobPhase = 0; this.bobAmp = 0;
    this.recoilPitch = 0; this.recoilYaw = 0; this.recoilVelP = 0; this.recoilVelY = 0;
    this.sprinting = false; this.roll = 0;
    this.hp = 100; this.dead = false;
    this.landDip = 0; this.landVel = 0; this.useT = 0;
  }

  addRecoil(pitchKick, yawKick) {
    // velocity-based so it kicks fast then returns smoothly
    this.recoilVelP += pitchKick;
    this.recoilVelY += yawKick;
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch -= dy;
    this.pitch = clamp(this.pitch, -1.42, 1.42);
  }

  update(dt, input, colliders, bounds) {
    // recoil spring (critically-ish damped)
    const springK = 120, damp = 16;
    this.recoilVelP += (-this.recoilPitch * springK - this.recoilVelP * damp) * dt;
    this.recoilPitch += this.recoilVelP * dt * 0.35;
    this.recoilVelY += (-this.recoilYaw * springK - this.recoilVelY * damp) * dt;
    this.recoilYaw += this.recoilVelY * dt * 0.35;
    this.recoilPitch = clamp(this.recoilPitch, -0.25, 0.35);
    this.recoilYaw = clamp(this.recoilYaw, -0.2, 0.2);

    const active = !this.dead;
    let mf = active ? (input.forward || 0) : 0;
    let ms = active ? (input.side || 0) : 0;
    let mag = Math.hypot(mf, ms);
    if (mag > 1) { mf /= mag; ms /= mag; mag = 1; }
    const wantCrouch = active && !!input.crouch;
    this.crouching = wantCrouch;
    const sprint = active && input.sprint && !wantCrouch && mf > 0.2 && !input.ads;
    this.sprinting = sprint;
    const speedScale = input.speedScale != null ? input.speedScale : 1;
    const maxSpeed = wantCrouch ? 2.35 : sprint ? 6.4 : 4.35;
    const targetSpeed = maxSpeed * mag * speedScale;

    // world-space desired velocity
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    // forward = (-sin, 0, -cos), right = (cos, 0, -sin)
    let dx = (-sinY * mf + cosY * ms);
    let dz = (-cosY * mf - sinY * ms);
    const dl = Math.hypot(dx, dz);
    if (dl > 0.0001) { dx /= dl; dz /= dl; }
    const accel = this.grounded ? 14 : 3.2;
    const k = 1 - Math.exp(-dt * accel);
    this.vel.x += (dx * targetSpeed - this.vel.x) * k;
    this.vel.z += (dz * targetSpeed - this.vel.z) * k;
    if (Math.abs(this.vel.x) < 0.01) this.vel.x = 0;
    if (Math.abs(this.vel.z) < 0.01) this.vel.z = 0;

    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    [nx, nz] = resolveCircle(nx, nz, 0.42, colliders);
    nx = clamp(nx, -bounds.x, bounds.x);
    nz = clamp(nz, bounds.zMin, bounds.zMax);
    // keep outside the hero truck's immediate core even if collider resolution is imperfect
    this.pos.x = nx; this.pos.z = nz;

    // jump / gravity
    if (active && input.jump && this.grounded && !wantCrouch) {
      this.vy = 4.9; this.grounded = false;
    }
    if (!this.grounded) {
      this.vy -= 15.5 * dt;
      this.jumpY += this.vy * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0; this.grounded = true;
        this.landVel = -2.2 * Math.min(1, Math.abs(this.vy) / 5);
        this.vy = 0;
        if (this.hooks.onLand) this.hooks.onLand();
      }
    }

    // crouch / eye height
    const eyeTarget = wantCrouch ? 1.08 : 1.68;
    this.crouchK += (eyeTarget - this.crouchK) * (1 - Math.exp(-dt * 12));
    this.eye = this.crouchK;

    // landing dip spring
    this.landVel += (-this.landDip * 140 - this.landVel * 18) * dt;
    this.landDip += this.landVel * dt;

    // speed
    this.moveSpeed = Math.hypot(this.vel.x, this.vel.z);

    // head bob & footsteps
    const moving = this.grounded && this.moveSpeed > 0.4;
    const bobTarget = moving ? clamp(this.moveSpeed / 4.3, 0.3, 1.35) : 0;
    this.bobAmp += (bobTarget - this.bobAmp) * (1 - Math.exp(-dt * 9));
    if (moving) {
      const rate = sprint ? 12.4 : wantCrouch ? 6.2 : 8.8;
      const prev = this.bobPhase;
      this.bobPhase += dt * rate * clamp(this.moveSpeed / 4.2, 0.55, 1.2);
      const crossed = Math.floor(prev / PI) !== Math.floor(this.bobPhase / PI);
      if (crossed && this.hooks.onStep) this.hooks.onStep(sprint, wantCrouch);
    }
    const bobY = Math.sin(this.bobPhase * 2) * 0.028 * this.bobAmp * (input.ads ? 0.35 : 1);
    const bobX = Math.sin(this.bobPhase) * 0.022 * this.bobAmp * (input.ads ? 0.3 : 1);

    // camera roll from strafing
    const strafeK = (active ? ms : 0);
    this.roll += (strafeK * -0.018 - this.roll) * (1 - Math.exp(-dt * 8));

    this.applyCamera(bobX, bobY);
  }

  applyCamera(bobX = 0, bobY = 0, overrideY = null) {
    const cam = this.camera;
    cam.position.set(this.pos.x + bobX, this.eye + this.jumpY + bobY + this.landDip, this.pos.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, this.roll);
  }

  get forward() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  eyePosition(target = new THREE.Vector3()) {
    return target.set(this.pos.x, this.eye + this.jumpY, this.pos.z);
  }
}
