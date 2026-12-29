import * as THREE from '../vendor/three.module.min.js';

/* Particle fires, smoke, explosions, tracer beams and ambient dust. */

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export class Effects {
  constructor(scene, tex) {
    this.scene = scene; this.tex = tex;
    this.sprites = [];
    this.emitters = [];
    this.beams = [];
    this.debris = [];
    this.flags = [];
    this.time = 0;

    // one shared explosion light (intensity decays quickly)
    this.explosionLight = new THREE.PointLight(0xffb060, 0, 55, 2);
    this.explosionLight.position.set(0, 3, 0);
    scene.add(this.explosionLight);
    this.explosionPeak = 1;

    this._initEmbers();
    this._initDust();
  }

  addFire({ pos, size = 1, rate = 14, light = 0, smoke = 6, smokeSize = 1, smokeLife = 5, dark = 0x35302d, wind = 0.55, group = 'world', enabled = true, color = 0xff7a2a, glow = 0.42 }) {
    const scene = this.scene;
    let lightObj = null;
    if (light > 0) {
      lightObj = new THREE.PointLight(color, light, 20 + size * 8, 2);
      lightObj.position.copy(pos); lightObj.position.y += 0.5 + size * 0.3;
      scene.add(lightObj);
    }
    const gmat = new THREE.SpriteMaterial({ map: this.tex.fire, color, transparent: true, opacity: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const gs = new THREE.Sprite(gmat);
    gs.position.copy(pos); gs.position.y += size * 0.35;
    gs.scale.setScalar(size * 4.2);
    scene.add(gs);
    const em = {
      pos: pos.clone(), size, rate, acc: rnd(1), smokeRate: smoke, smokeAcc: rnd(1), smokeSize, smokeLife,
      dark: new THREE.Color(dark), wind, group, enabled, light: lightObj, lightBase: light, glow: gs, glowBase: glow,
      phase: rnd(TAU), color: new THREE.Color(color),
    };
    this.emitters.push(em);
    if (!enabled) gs.visible = false;
    return em;
  }

  setGroupEnabled(group, on) {
    for (const em of this.emitters) {
      if (em.group !== group) continue;
      em.enabled = on;
      if (em.light) { em.light.visible = on; if (!on) em.light.intensity = 0; }
      if (em.glow) em.glow.visible = on;
    }
  }

  _initEmbers() {
    const n = 190;
    this.emberCount = n;
    this.emberPos = new Float32Array(n * 3);
    this.emberVel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.emberPos[i * 3] = rnd(10, -10);
      this.emberPos[i * 3 + 1] = rnd(7, 0.1);
      this.emberPos[i * 3 + 2] = rnd(34, -24);
      this.emberVel[i * 3] = rnd(0.8, 0.05);
      this.emberVel[i * 3 + 1] = rnd(1.0, 0.2);
      this.emberVel[i * 3 + 2] = rnd(0.4, -0.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.095, map: this.tex.soft, color: 0xff8a3c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    this.embers = new THREE.Points(geo, mat);
    this.embers.frustumCulled = false;
    this.scene.add(this.embers);
  }

  _initDust() {
    const n = 900;
    this.dustCount = n;
    this.dustPos = new Float32Array(n * 3);
    this.dustPhase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.dustPos[i * 3] = rnd(13, -13);
      this.dustPos[i * 3 + 1] = rnd(9, 0.1);
      this.dustPos[i * 3 + 2] = rnd(105, -120);
      this.dustPhase[i] = rnd(TAU);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.072, map: this.tex.soft, color: 0xe2c4a2, transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  spawnSprite({ kind = 'soft', x, y, z, vx = 0, vy = 0, vz = 0, life = 1, size0 = 1, size1 = 2, color = 0xffffff, colorEnd = null, opacity = 1, additive = false, gravity = 0, drag = 0, rot = null, rotSpeed = 0, fadeIn = 0 }) {
    if (this.sprites.length > 360) return null;
    const tex = this.tex[kind] || this.tex.soft;
    const mat = new THREE.SpriteMaterial({
      map: tex, color, transparent: true, opacity: 0, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, rotation: rot == null ? rnd(TAU) : rot,
      fog: !additive,
    });
    const s = new THREE.Sprite(mat);
    s.position.set(x, y, z); s.scale.set(size0, size0, 1);
    this.scene.add(s);
    const rec = {
      sprite: s, mat, age: 0, life, vx, vy, vz, size0, size1, opacity, gravity, drag, rotSpeed, fadeIn,
      c0: new THREE.Color(color), c1: colorEnd != null ? new THREE.Color(colorEnd) : new THREE.Color(color), hasC1: colorEnd != null,
    };
    this.sprites.push(rec);
    return rec;
  }

  spawnExplosion(pos, scale = 1) {
    const p = pos;
    // flash
    this.spawnSprite({ kind: 'soft', x: p.x, y: p.y + 0.5, z: p.z, life: 0.22, size0: 8 * scale, size1: 18 * scale, color: 0xffd9a0, opacity: 0.95, additive: true, fadeIn: 0.05 });
    this.spawnSprite({ kind: 'muzzle', x: p.x, y: p.y + 0.5, z: p.z, life: 0.16, size0: 7 * scale, size1: 13 * scale, color: 0xffb46b, opacity: 0.9, additive: true, rot: rnd(TAU), rotSpeed: 1.5 });
    this.explosionLight.position.set(p.x, p.y + 1.2, p.z);
    this.explosionLight.intensity = 520 * scale;
    this.explosionPeak = 520 * scale;
    // fireball
    for (let i = 0; i < 26; i++) {
      const a = rnd(TAU), r = Math.sqrt(Math.random());
      const sp = rnd(7, 1.3) * scale;
      this.spawnSprite({
        kind: 'fire', x: p.x + Math.cos(a) * r * 0.7 * scale, y: p.y + rnd(0.6, 0) * scale, z: p.z + Math.sin(a) * r * 0.7 * scale,
        vx: Math.cos(a) * sp, vy: rnd(9, 1.5) * scale * (0.5 + r), vz: Math.sin(a) * sp,
        life: rnd(1.25, 0.55), size0: rnd(2.4, 1.1) * scale, size1: rnd(4.8, 2.2) * scale,
        color: 0xfff0c0, colorEnd: 0xff3a0a, opacity: 0.95, additive: true, drag: 1.6, gravity: -2,
      });
    }
    // sparks
    for (let i = 0; i < 22; i++) {
      const a = rnd(TAU), sp = rnd(14, 4) * scale;
      this.spawnSprite({
        kind: 'spark', x: p.x, y: p.y + rnd(1.2, 0.2), z: p.z,
        vx: Math.cos(a) * sp, vy: rnd(11, 2) * scale, vz: Math.sin(a) * sp,
        life: rnd(0.9, 0.35), size0: rnd(0.34, 0.14) * scale, size1: 0.05, color: 0xffc070, opacity: 1, additive: true, gravity: 14, drag: 0.6,
      });
    }
    // black smoke
    for (let i = 0; i < 14; i++) {
      const a = rnd(TAU), r = Math.sqrt(Math.random());
      this.spawnSprite({
        kind: 'smoke', x: p.x + Math.cos(a) * r * 0.9 * scale, y: p.y + rnd(1.4, 0.2), z: p.z + Math.sin(a) * r * 0.9 * scale,
        vx: Math.cos(a) * rnd(2.5, 0.3), vy: rnd(4.2, 1.4) * scale, vz: Math.sin(a) * rnd(2.5, 0.3),
        life: rnd(5.5, 3), size0: rnd(2.2, 1.2) * scale, size1: rnd(7, 4.2) * scale,
        color: 0x241f1d, colorEnd: 0x5e5752, opacity: 0.6, additive: false, drag: 0.5, fadeIn: 0.08, rotSpeed: rnd(0.25, -0.25),
      });
    }
    this.spawnDebris(p, Math.round(10 * scale), scale);
  }

  spawnDebris(pos, count = 10, scale = 1) {
    for (let i = 0; i < count; i++) {
      let d = this.debris.find(x => !x.active);
      if (!d) {
        if (this.debris.length >= 20) return;
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), new THREE.MeshStandardMaterial({ color: [0x25282b, 0x3d2f27, 0x4a4c4e, 0x4c3c2c][i % 4], roughness: 0.85, metalness: 0.35, flatShading: true }));
        this.scene.add(mesh);
        d = { mesh, active: false, vel: new THREE.Vector3(), ang: new THREE.Vector3() };
        this.debris.push(d);
      }
      d.active = true; d.life = rnd(4.2, 2.2); d.bounced = 0;
      const a = rnd(TAU), sp = rnd(8, 2) * scale;
      d.mesh.visible = true;
      d.mesh.position.set(pos.x + rnd(1.2, -1.2), pos.y + rnd(2.2, 0.4), pos.z + rnd(1.2, -1.2));
      d.mesh.scale.set(rnd(1.6, 0.6) * scale, rnd(1.2, 0.4) * scale, rnd(1.8, 0.5) * scale);
      d.vel.set(Math.cos(a) * sp, rnd(11, 4) * Math.sqrt(scale), Math.sin(a) * sp);
      d.ang.set(rnd(9, -9), rnd(9, -9), rnd(9, -9));
    }
  }

  spawnBeam(a, b, color = 0xffd28a, width = 0.016, life = 0.065, opacity = 0.95) {
    let beam = this.beams.find(x => !x.active);
    if (!beam) {
      if (this.beams.length >= 40) beam = this.beams.reduce((m, x) => x.life < m.life ? x : m, this.beams[0]);
      else {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), mat);
        mesh.frustumCulled = false; mesh.visible = false; this.scene.add(mesh);
        beam = { mesh, mat, active: false, life: 0, maxLife: 1, opacity };
        this.beams.push(beam);
      }
    }
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.01) return;
    beam.mesh.position.copy(a).addScaledVector(dir, 0.5);
    beam.mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    beam.mesh.scale.set(width, len, width);
    beam.mesh.visible = true; beam.active = true; beam.life = life; beam.maxLife = life; beam.opacity = opacity;
    beam.mat.color.set(color); beam.mat.opacity = opacity;
  }

  update(dt, time, camera) {
    this.time = time;
    // continuous fires and smoke
    for (const em of this.emitters) {
      if (em.light) {
        if (em.enabled) {
          const f = 0.8 + 0.14 * Math.sin(time * 17 + em.phase) + 0.06 * Math.sin(time * 41 + em.phase * 2);
          em.light.intensity = em.lightBase * f * (0.8 + 0.2 * em.size);
        } else em.light.intensity = 0;
      }
      if (em.glow) {
        const s = em.size * 4.2 * (0.92 + 0.08 * Math.sin(time * 11 + em.phase));
        em.glow.scale.set(s, s, 1);
      }
      if (!em.enabled) continue;
      // fire sprites
      em.acc += dt * em.rate;
      let guard = 0;
      while (em.acc >= 1 && guard++ < 6) {
        em.acc -= 1;
        const s = em.size;
        this.spawnSprite({
          kind: 'fire',
          x: em.pos.x + rnd(s * 0.42, -s * 0.42), y: em.pos.y + rnd(s * 0.15), z: em.pos.z + rnd(s * 0.42, -s * 0.42),
          vx: em.wind * 0.35 + rnd(0.35, -0.35), vy: s * rnd(2.2, 1.1), vz: rnd(0.3, -0.3),
          life: rnd(0.95, 0.48), size0: s * rnd(1.0, 0.55), size1: s * rnd(1.9, 1.15),
          color: 0xffedb8, colorEnd: 0xff4a10, opacity: 0.82, additive: true, drag: 0.7,
        });
      }
      em.smokeAcc += dt * em.smokeRate;
      guard = 0;
      while (em.smokeAcc >= 1 && guard++ < 4) {
        em.smokeAcc -= 1;
        const s = em.size * em.smokeSize;
        const dark = em.dark.clone().lerp(new THREE.Color(0x6f6761), rnd(0.5));
        this.spawnSprite({
          kind: 'smoke',
          x: em.pos.x + rnd(s * 0.5, -s * 0.5), y: em.pos.y + s * rnd(1.2, 0.4), z: em.pos.z + rnd(s * 0.5, -s * 0.5),
          vx: em.wind * rnd(1.4, 0.6) + rnd(0.3, -0.3), vy: rnd(2.3, 1.0) * Math.sqrt(em.size), vz: rnd(0.5, -0.5),
          life: em.smokeLife * rnd(1.25, 0.75), size0: s * rnd(1.5, 0.9), size1: s * rnd(6.4, 4.0),
          color: dark.getHex(), colorEnd: 0x3a3431, opacity: rnd(0.46, 0.3), drag: 0.22, fadeIn: 0.1, rotSpeed: rnd(0.32, -0.32),
        });
      }
    }

    // update sprites
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const p = this.sprites[i];
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        this.scene.remove(p.sprite); p.mat.dispose();
        this.sprites.splice(i, 1); continue;
      }
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
      p.vy -= p.gravity * dt;
      p.sprite.position.x += p.vx * dt; p.sprite.position.y += p.vy * dt; p.sprite.position.z += p.vz * dt;
      const s = p.size0 + (p.size1 - p.size0) * Math.sqrt(k);
      p.sprite.scale.set(s, s, 1);
      if (p.rotSpeed) p.mat.rotation += p.rotSpeed * dt;
      let op;
      if (p.fadeIn > 0 && k < p.fadeIn) op = p.opacity * (k / p.fadeIn);
      else op = p.opacity * Math.pow(1 - (k - p.fadeIn) / (1 - p.fadeIn), 1.3);
      p.mat.opacity = op;
      if (p.hasC1) p.mat.color.copy(p.c0).lerp(p.c1, k);
    }

    // beams
    for (const b of this.beams) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; continue; }
      b.mat.opacity = b.opacity * (b.life / b.maxLife);
    }

    // debris physics
    for (const d of this.debris) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) { d.active = false; d.mesh.visible = false; continue; }
      d.vel.y -= 17 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.ang.x * dt; d.mesh.rotation.y += d.ang.y * dt; d.mesh.rotation.z += d.ang.z * dt;
      if (d.mesh.position.y < 0.16) {
        d.mesh.position.y = 0.16; d.vel.y = Math.abs(d.vel.y) * 0.3; d.vel.x *= 0.65; d.vel.z *= 0.65; d.ang.multiplyScalar(0.55);
        if (Math.abs(d.vel.y) < 0.8) d.vel.y = 0;
      }
    }

    // explosion light decay
    if (this.explosionLight.intensity > 0.5) {
      this.explosionLight.intensity *= Math.exp(-dt * 9.5);
    } else if (this.explosionLight.intensity !== 0) this.explosionLight.intensity = 0;

    // embers
    for (let i = 0; i < this.emberCount; i++) {
      const ix = i * 3;
      this.emberPos[ix] += (this.emberVel[ix] + Math.sin(time * 1.3 + i) * 0.25) * dt;
      this.emberPos[ix + 1] += this.emberVel[ix + 1] * dt;
      this.emberPos[ix + 2] += this.emberVel[ix + 2] * dt;
      if (this.emberPos[ix + 1] > 7.5) { this.emberPos[ix + 1] = 0.05; this.emberPos[ix] = rnd(10, -10); this.emberPos[ix + 2] = rnd(34, -24); }
    }
    this.embers.geometry.attributes.position.needsUpdate = true;

    // drifting dust / ash
    for (let i = 0; i < this.dustCount; i++) {
      const ix = i * 3, ph = this.dustPhase[i];
      this.dustPos[ix] += (0.32 + Math.sin(time * 0.5 + ph) * 0.18) * dt;
      this.dustPos[ix + 1] += Math.cos(time * 0.6 + ph) * 0.1 * dt;
      this.dustPos[ix + 2] += (0.16 + Math.cos(time * 0.4 + ph) * 0.2) * dt;
      if (this.dustPos[ix] > 13) this.dustPos[ix] = -13;
      if (this.dustPos[ix + 2] > 105) this.dustPos[ix + 2] = -120;
      if (this.dustPos[ix + 1] > 9) this.dustPos[ix + 1] = 0.1;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;

    // flags (cloth wave)
    for (const fl of this.flags) {
      const arr = fl.mesh.geometry.attributes.position.array, base = fl.base;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i], by = base[i + 1];
        const k = Math.max(0, bx) / fl.width;
        arr[i + 2] = Math.sin(bx * 2.8 - time * 5.0 + by * 1.6) * 0.16 * k + Math.sin(bx * 6.5 - time * 8.5 + by * 2.0) * 0.05 * k;
        arr[i + 1] = by + Math.sin(bx * 2.2 - time * 4.2) * 0.06 * k - k * 0.1;
      }
      fl.mesh.geometry.attributes.position.needsUpdate = true;
      fl.mesh.geometry.computeVertexNormals();
    }
  }
}
