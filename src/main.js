import * as THREE from '../vendor/three.module.min.js';
import {
  World, PICKUP_POS, WRECK_POS, WRECK_ROT, PLAYER_STAND, ENEMY_SPAWNS, ENEMY_TARGETS, BOUNDS,
} from './world.js';
import { AudioEngine } from './audio.js';
import { WeaponSystem } from './weapon.js';
import { EnemyManager, TOTAL_WAVES } from './enemies.js';
import { Player } from './player.js';
import { HUD } from './hud.js';

/* ============================================================================
   LAST CONVOY — Chapter 01: The Crash
   State machine: title -> intro (ride / ambush / crash / blackout / wake / exit)
                  -> play (explore / pickup / waves) -> dead | complete
   ========================================================================== */

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const wrapAngle = a => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };

const MAG_SIZE = 30;
const START_RESERVE = 180;
const FIRE_INTERVAL = 0.092;
const WEAPON_DAMAGE = 40;
const EYE = 1.68;
const PA_DRIVE_Z0 = 112;
const RIDE_SPEED = 12.2;
const RIDE_DUR = 2.6;
const CONVOY_LANES = [-1.7, 1.2, 1.8];
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmpV1 = V3(), tmpV2 = V3(), tmpV3 = V3(), tmpV4 = V3();
const tmpQ1 = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();
const tmpE1 = new THREE.Euler();

class Game {
  constructor() {
    this.canvas = document.getElementById('scene');
    this.hud = new HUD();
    this.audio = new AudioEngine();

    /* renderer ------------------------------------------------------------ */
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      this.hud.fatal('WebGL is required to play Last Convoy.\nEnable hardware acceleration or try another browser.');
      throw err;
    }
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    /* scene --------------------------------------------------------------- */
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x8a6a58, 0.0092);
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.045, 380);
    this.scene.add(this.camera);

    this.world = new World(this.scene, renderer);
    this.player = new Player(this.camera, {
      onStep: (sprint, crouch) => { if (this.state === 'play' && !this.paused) this.audio.step(sprint && !crouch); },
      onLand: () => { if (this.state === 'play') this.audio.step(true); },
    });
    this.weapon = new WeaponSystem(this.camera, this.world.tex, {
      onEvent: kind => this.audio.reloadEvent(kind),
      onReloadDone: () => this.onReloadDone(),
      onInspectEnd: () => { this.hud.showInspect(false); },
      onPickupDone: () => this.onPickupDone(),
    });
    this.enemies = new EnemyManager(this.scene, this.world, ENEMY_SPAWNS, ENEMY_TARGETS, {
      onPlayerHit: (dmg, e) => this.damagePlayer(dmg, e),
      onNearMiss: p => this.onNearMiss(p),
      onKilled: (e, head) => this.onEnemyKilled(e, head),
      onShoot: (e, muzzle, dist) => { if (this.state === 'play' && !this.paused) this.audio.enemyShot(dist); },
    });

    /* runtime state ------------------------------------------------------- */
    this.state = 'boot';
    this.phase = '';
    this.phaseT = 0;
    this.elapsed = 0;
    this.gt = 0;
    this.paused = false;
    this.resumeHint = false;
    this.timers = [];
    this.flags = {};
    this.mag = 0; this.reserve = 0;
    this.fireCd = 0; this.firing = false; this.aimHeld = false; this.touchAimToggle = false;
    this.autoReloadCd = 0;
    this.lastDamageT = -99;
    this.camShake = 0;
    this.stats = { kills: 0, shots: 0, hits: 0, headshots: 0, startT: 0 };
    this.pickupT = 0; this.pickupFrom = V3(); this.pickupTo = V3();
    this.exitStart = { pos: V3(), yaw: 0, pitch: 0, roll: 0 };
    this.convoyFires = [];
    this.deadT = 0; this.endT = 0;
    this.crossEnemyT = 0; this.crossEnemy = false;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 140;
    this.revealT = 0;
    this.promptMode = '';
    this.dustAcc = 0;
    this.titleAngle = 0;

    /* input --------------------------------------------------------------- */
    this.keys = new Set();
    this.mouse = { left: false, right: false };
    this.lookDX = 0; this.lookDY = 0;
    this.isTouch = false;
    try {
      this.isTouch = (navigator.maxTouchPoints || 0) > 0 || window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && !window.matchMedia('(hover: hover)').matches);
    } catch { this.isTouch = false; }
    this.touchMove = { x: 0, y: 0 };
    this.touchFire = false;
    this.touchLookId = null; this.touchLookLast = { x: 0, y: 0 };
    this.joyId = null; this.joyCenter = { x: 0, y: 0 }; this.joyRadius = 42;

    this.bindUI();
    this.bindInput();
    this.bindTouch();
    window.addEventListener('resize', () => this.onResize());

    this.hero = this.world.heroTruck;
    this.enterTitle();

    this.clock = new THREE.Clock();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  /* ============================== UI EVENTS =============================== */

  bindUI() {
    const h = this.hud.el;
    h.title.querySelector('#btnStart').addEventListener('click', () => this.startCampaign());
    h.btnRetry.addEventListener('click', () => {
      if (this.failed) this.restartFromCheckpoint(); else this.startCampaign();
    });
    h.skipBtn.addEventListener('click', e => { e.stopPropagation(); this.skipIntro(); });
    h.soundBtn.addEventListener('click', e => {
      e.stopPropagation();
      const on = !this.audio.enabled;
      if (!this.audio.ctx) this.audio.init();
      this.audio.setEnabled(on);
      h.soundBtn.textContent = on ? 'SOUND ON' : 'SOUND OFF';
      h.soundBtn.classList.toggle('off', !on);
      if (on) this.audio.uiClick();
    });
    h.interact.addEventListener('click', e => {
      e.stopPropagation();
      this.interact();
      if (this.state === 'play' && !this.isTouch) this.takeControl();
    });
  }

  requestLock() {
    if (this.isTouch) return;
    try {
      const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  onResize() {
    const w = window.innerWidth, hgt = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, hgt, false);
    this.camera.aspect = w / hgt;
    this.camera.updateProjectionMatrix();
  }

  bindInput() {
    window.addEventListener('keydown', e => {
      const code = e.code;
      if (this.state === 'intro') {
        if (code === 'Space' || code === 'Enter' || code === 'Escape') { e.preventDefault(); this.skipIntro(); return; }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(code);
      if (this.state === 'title' && (code === 'Enter' || code === 'Space')) {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        this.startCampaign(); return;
      }
      if (this.state !== 'play' || this.paused) return;
      if (code === 'KeyR') this.tryReload();
      else if (code === 'KeyF') this.tryInspect();
      else if (code === 'KeyE') this.interact();
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = false; this.mouse.right = false; });

    document.addEventListener('mousemove', e => {
      if (this.state !== 'play' || this.paused || this.isTouch) return;
      const sens = 0.0021 * (this.aimActive() ? 0.62 : 1);
      const dx = clamp(e.movementX || 0, -140, 140) * sens;
      const dy = clamp(e.movementY || 0, -140, 140) * sens;
      this.player.look(dx, dy);
      this.lookDX += dx; this.lookDY += dy;
    });
    this.canvas.addEventListener('mousedown', e => {
      if (this.state !== 'play') return;
      if (!this.isTouch) {
        if (this.paused) { this.takeControl(); return; }
        if (!this.locked) this.requestLock();
      }
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    window.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) {
        if (this.state === 'play') {
          this.paused = false;
          if (this.resumeHint) {
            this.resumeHint = false;
            this.hud.hideHint();
            this.showControlsHint();
          }
        }
      } else if (this.state === 'play' && !this.isTouch) {
        if (this.phase === 'dead') return;
        this.paused = true;
        this.resumeHint = true;
        this.mouse.left = false; this.mouse.right = false;
        this.hud.hint('PAUSED · CLICK TO RESUME', 9999);
      }
    });
  }

  bindTouch() {
    const joy = document.getElementById('joystick'), knob = document.getElementById('joyKnob');
    const fire = document.getElementById('touchFire'), aim = document.getElementById('touchAim');
    const reload = document.getElementById('touchReload'), inspect = document.getElementById('touchInspect');
    const resetJoy = () => {
      this.joyId = null; this.touchMove.x = 0; this.touchMove.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    joy.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      this.joyId = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const r = joy.getBoundingClientRect();
      this.joyCenter.x = r.left + r.width / 2; this.joyCenter.y = r.top + r.height / 2;
      this.joyRadius = r.width * 0.34;
      this._joyMove(e.clientX, e.clientY, knob);
    });
    joy.addEventListener('pointermove', e => {
      if (e.pointerId !== this.joyId) return;
      e.preventDefault();
      this._joyMove(e.clientX, e.clientY, knob);
    });
    const joyEnd = e => { if (e.pointerId === this.joyId) { e.preventDefault(); resetJoy(); } };
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);
    joy.addEventListener('lostpointercapture', joyEnd);

    // look by dragging anywhere on the canvas
    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || this.state !== 'play' || this.paused) return;
      if (this.touchLookId !== null) return;
      e.preventDefault();
      this.touchLookId = e.pointerId;
      this.touchLookLast.x = e.clientX; this.touchLookLast.y = e.clientY;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    this.canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== this.touchLookId) return;
      e.preventDefault();
      const dx = e.clientX - this.touchLookLast.x, dy = e.clientY - this.touchLookLast.y;
      this.touchLookLast.x = e.clientX; this.touchLookLast.y = e.clientY;
      const sens = 0.0048 * (this.aimActive() ? 0.7 : 1);
      const rx = clamp(dx, -110, 110) * sens, ry = clamp(dy, -110, 110) * sens;
      this.player.look(rx, ry);
      this.lookDX += rx; this.lookDY += ry;
    });
    const lookEnd = e => { if (e.pointerId === this.touchLookId) this.touchLookId = null; };
    this.canvas.addEventListener('pointerup', lookEnd);
    this.canvas.addEventListener('pointercancel', lookEnd);

    fire.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.touchFire = true; fire.classList.add('on'); });
    const fireEnd = e => { e.preventDefault(); this.touchFire = false; fire.classList.remove('on'); };
    fire.addEventListener('pointerup', fireEnd);
    fire.addEventListener('pointercancel', fireEnd);
    fire.addEventListener('pointerleave', fireEnd);
    fire.addEventListener('contextmenu', e => e.preventDefault());

    aim.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      this.touchAimToggle = !this.touchAimToggle;
      aim.classList.toggle('on', this.touchAimToggle);
    });
    reload.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.tryReload(); reload.classList.add('on'); setTimeout(() => reload.classList.remove('on'), 160); });
    inspect.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.tryInspect(); inspect.classList.add('on'); setTimeout(() => inspect.classList.remove('on'), 160); });
    for (const b of [aim, reload, inspect]) b.addEventListener('contextmenu', e => e.preventDefault());
  }

  _joyMove(cx, cy, knob) {
    let dx = cx - this.joyCenter.x, dy = cy - this.joyCenter.y;
    const d = Math.hypot(dx, dy), max = this.joyRadius;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const dead = 0.14;
    let nx = dx / max, ny = dy / max;
    if (Math.hypot(nx, ny) < dead) { nx = 0; ny = 0; }
    this.touchMove.x = nx; this.touchMove.y = -ny;
  }

  aimActive() { return this.mouse.right || (this.isTouch && this.touchAimToggle); }

  /* ================================ TIMERS ================================ */

  after(sec, fn) { this.timers.push({ t: this.gt + sec, fn, used: false }); }
  updateTimers(gdt) {
    this.gt += gdt;
    if (!this.timers.length) return;
    for (const tm of this.timers) {
      if (!tm.used && this.gt >= tm.t) { tm.used = true; tm.fn(); }
    }
    this.timers = this.timers.filter(t => !t.used);
  }
  clearTimers() { this.timers = []; }
  once(key) {
    if (this.flags[key]) return false;
    this.flags[key] = true;
    return true;
  }

  /* ============================== HELPERS ================================= */

  heroLocal(x, y, z) {
    return this.hero.localToWorld(tmpV1.set(x, y, z));
  }

  setHeroCam(localPos, pitch, yaw, roll = 0) {
    const p = this.hero.localToWorld(tmpV1.set(localPos.x, localPos.y, localPos.z));
    this.camera.position.copy(p);
    tmpE1.set(pitch, yaw, roll, 'YXZ');
    tmpQ1.setFromEuler(tmpE1);
    this.camera.quaternion.copy(this.hero.quaternion).multiply(tmpQ1);
  }

  /* ============================= RESET / TITLE ============================ */

  resetScene() {
    this.enemies.reset();
    const fx = this.world.fx;
    fx.setGroupEnabled('convoy', false);
    this.convoyFires = [];
    this.tumbling = [];
    const cg = this.world.convoyGroup;
    this.world.convoy.forEach((tr, i) => {
      tr.userData.destroyed = false;
      cg.add(tr);
      tr.rotation.set(0, 0, 0);
      tr.position.set(CONVOY_LANES[i], 0, tr.userData.offsetZ);
      tr.visible = true;
    });
    cg.position.set(0, 0, 0);
    this.world.setConvoyVisible(false);
    this.world.setHeadlights(false);
    this.hero.position.set(0, 0, 0);
    this.hero.rotation.set(0, 0, 0);
    this.world.setWreckState(true);
    this.world.pickup.visible = false;

    const w = this.weapon;
    w.hasWeapon = false; w.root.visible = false;
    w.cancelReload(); w.inspecting = false; w.inspectT = 0;
    w.pickupT = w.pickupDur; w.pickupDone = true;
    w.adsAmount = 0; w.flash.visible = false; w.flashLight.intensity = 0;
    w.kick.z = w.kick.rx = w.kick.rz = 0; w.swayX = w.swayY = 0;
    this.hud.showInspect(false);

    this.camShake = 0; this.crossEnemy = false;
    this.mouse.left = false; this.mouse.right = false;
    this.touchFire = false; this.touchAimToggle = false;
    this.touchMove.x = 0; this.touchMove.y = 0;
    this.joyId = null; this.touchLookId = null;
    document.getElementById('joyKnob').style.transform = 'translate(0px, 0px)';
    document.getElementById('touchAim').classList.remove('on');
    this.hud.el.touch.classList.add('hidden');
    if (this.locked) { try { document.exitPointerLock(); } catch { /* ignore */ } }
    this.paused = false; this.resumeHint = false; this.promptMode = '';
    this.keys.clear();
  }

  resetStats() {
    this.stats = { kills: 0, shots: 0, hits: 0, headshots: 0, startT: this.gt };
    this.mag = 0; this.reserve = 0;
    this.fireCd = 0; this.firing = false; this.aimHeld = false;
    this.lastDamageT = -99; this.deadT = 0; this.endT = 0;
    this.flags = {};
    this.player.reset(PLAYER_STAND.x, PLAYER_STAND.z, PLAYER_STAND.yaw, PLAYER_STAND.pitch);
    this.hud.el.killfeed.innerHTML = '';
    this.hud.el.damageVignette.style.opacity = '0';
    this.hud.setLowHealth(false);
    this.hud.el.waypoint.classList.add('hidden');
    this.failed = false;
  }

  enterTitle() {
    this.resetScene();
    this.resetStats();
    this.clearTimers();
    this.state = 'title'; this.phase = 'title'; this.phaseT = 0; this.titleT = 0;
    this.hud.showTitle(true); this.hud.showHud(false); this.hud.hideEnd();
    this.hud.showInteract(false); this.hud.clearSubtitle(); this.hud.hideBanner();
    this.hud.hideHint(); this.hud.showRadio(false); this.hud.showSkip(false);
    this.hud.setCinematic(false); this.hud.wakeFx(false); this.hud.setLowHealth(false);
    this.hud.showBlackout(false);
    this.audio.engineStop(); this.audio.stopRinging(0.4);
    this.camera.fov = 46; this.camera.updateProjectionMatrix();
    this.camera.rotation.order = 'YXZ';
    this.updateTitleCamera(0);
  }

  updateTitleCamera(dt) {
    this.titleT += dt;
    const ang = 0.63 + Math.sin(this.titleT * 0.06) * 0.2;
    const r = 11.2;
    const cx = WRECK_POS.x + 0.6, cz = WRECK_POS.z + 0.4;
    this.camera.position.set(cx + Math.sin(ang) * r, 2.5 + Math.sin(this.titleT * 0.12) * 0.35, cz + Math.cos(ang) * r);
    tmpV4.set(WRECK_POS.x - 1.6, 2.2, WRECK_POS.z - 2.2);
    this.camera.lookAt(tmpV4);
  }

  updateTitle(dt) {
    this.updateTitleCamera(dt);
  }

  startCampaign() {
    if (this.state !== 'title' && this.state !== 'dead' && this.state !== 'complete') return;
    this.audio.init();
    this.audio.setEnabled(this.audio.enabled);
    this.audio.uiClick();
    this.hud.showTitle(false); this.hud.hideEnd();
    this.clearTimers();
    this.resetScene();
    this.resetStats();
    this.beginIntro();
  }

  /* ================================= INTRO ================================ */

  beginIntro() {
    this.state = 'intro'; this.phase = 'rideCab'; this.phaseT = 0;
    this.flags = {};
    this.paused = false; this.promptMode = '';
    this.hud.setCinematic(true); this.hud.showHud(false); this.hud.showSkip(true);
    this.hud.showBlackout(false, true);
    this.hud.wakeFx(false);
    this.camera.fov = 68; this.camera.updateProjectionMatrix();
    this.camera.rotation.order = 'YXZ';

    this.hero.position.set(0.35, 0, PA_DRIVE_Z0);
    this.hero.rotation.set(0, 0, 0);
    this.world.setWreckState(false);
    this.world.setConvoyVisible(true);
    this.world.setHeadlights(true);
    this.world.convoyGroup.position.set(0.35, 0, PA_DRIVE_Z0);
    this.world.convoy.forEach((tr, i) => {
      tr.position.set(CONVOY_LANES[i], 0, tr.userData.offsetZ);
      tr.rotation.set(0, 0, 0);
    });
    this.hero.updateMatrixWorld(true);
    this.audio.engineStart();
    this.audio.engineUpdate(RIDE_SPEED);
    this.hud.showRadio(true, 'CONVOY SEVEN');
    this.hud.subtitle('RADIO · COMMAND', 'Convoy Seven, you are crossing into the <em>red zone</em>. Keep it tight and keep moving.', 3.8);
  }

  spinWheels(truck, speed, dt) {
    const ws = truck.userData.wheels;
    if (!ws) return;
    const a = (speed / 0.56) * dt;
    for (const w of ws) w.rotation.x -= a;
  }

  updateConvoyMotion(dt, speed, t) {
    const hx = this.hero.position.x, hz = this.hero.position.z;
    this.world.convoyGroup.position.set(hx, 0, hz);
    this.world.convoy.forEach((tr, i) => {
      if (tr.userData.destroyed) return;
      tr.position.set(CONVOY_LANES[i], Math.sin(t * 6.5 + i * 1.7) * 0.014, tr.userData.offsetZ);
      tr.rotation.z = Math.sin(t * 3.1 + i) * 0.012;
      this.spinWheels(tr, speed, dt);
    });
    this.spinWheels(this.hero, speed, dt);
  }

  updateTumbling(dt) {
    if (!this.tumbling) return;
    for (const b of this.tumbling) {
      const tr = b.truck;
      b.vy -= 15 * dt;
      tr.position.x += b.vx * dt; tr.position.y += b.vy * dt; tr.position.z += b.vz * dt;
      tr.rotation.x += b.wx * dt; tr.rotation.z += b.wz * dt; tr.rotation.y += b.wy * dt;
      if (tr.position.y < 0.25) {
        tr.position.y = 0.25;
        if (b.vy < -1) {
          b.vy = -b.vy * 0.28; b.vx *= 0.72; b.vz *= 0.7; b.wy *= 0.7;
          // settle toward lying on its side
          b.wz *= 0.55; b.wx *= 0.6;
        } else { b.vy = 0; b.vx *= Math.exp(-dt * 2.4); b.vz *= Math.exp(-dt * 2.4); b.wz *= Math.exp(-dt * 2); b.wx *= Math.exp(-dt * 2.5); b.wy *= Math.exp(-dt * 2.2); }
      }
    }
  }

  emitRoadDust(dt) {
    this.dustAcc += dt;
    if (this.dustAcc < 0.055) return;
    this.dustAcc = 0;
    const fx = this.world.fx;
    for (const off of [0.4, -0.5]) {
      const p = this.hero.localToWorld(tmpV2.set(off, 0.25, 3.6));
      fx.spawnSprite({
        kind: 'smoke', x: p.x + rnd(0.5, -0.5), y: 0.3, z: p.z + rnd(1.2, -0.2),
        vx: rnd(0.8, -0.4), vy: rnd(0.8, 0.25), vz: rnd(2.4, 0.8), life: rnd(1.6, 0.9),
        size0: rnd(0.9, 0.5), size1: rnd(2.8, 1.6), color: 0x9a8470, colorEnd: 0x6f6152, opacity: 0.22, drag: 0.4, fadeIn: 0.15, rotSpeed: rnd(0.5, -0.5),
      });
    }
    // headlight cones of dust ahead? subtle warm exhaust from lead truck
    if (Math.random() < 0.6) {
      const lead = this.world.convoy[0];
      const p = lead.localToWorld(tmpV2.set(0.7, 0.35, 3.8));
      fx.spawnSprite({ kind: 'smoke', x: p.x, y: 0.35, z: p.z, vx: rnd(0.6, -0.3), vy: rnd(0.6, 0.2), vz: rnd(2.2, 0.6), life: rnd(1.5, 0.8), size0: 0.8, size1: 2.6, color: 0x9a8470, opacity: 0.18, drag: 0.4, fadeIn: 0.15 });
    }
  }

  setCabCam(local, pitch, yaw, roll, shake = 0) {
    this.hero.updateMatrixWorld(true);
    const lx = local.x + (shake ? rnd(shake, -shake) * 0.2 : 0);
    const ly = local.y + (shake ? rnd(shake, -shake) * 0.2 : 0);
    const lz = local.z;
    this.setHeroCam({ x: lx, y: ly, z: lz }, pitch + (shake ? rnd(shake, -shake) * 0.18 : 0), yaw + (shake ? rnd(shake, -shake) * 0.18 : 0), roll + (shake ? rnd(shake, -shake) * 0.25 : 0));
  }

  updateIntro(dt) {
    this.phaseT += dt;
    const t = this.phaseT;

    if (this.phase === 'rideCab') {
      /* ---------------- opening: riding in the cab of the truck ------------- */
      const speed = RIDE_SPEED;
      const z = PA_DRIVE_Z0 - speed * t;
      const shake = 0.012 + Math.sin(t * 0.8) * 0.006;
      this.hero.position.set(0.35 + Math.sin(t * 0.7) * 0.1, Math.sin(t * 5.2) * 0.012, z);
      this.hero.rotation.set(Math.sin(t * 3.7) * 0.002, Math.sin(t * 0.55) * 0.012, Math.sin(t * 3.3) * 0.006);
      this.hero.updateMatrixWorld(true);
      this.updateConvoyMotion(dt, speed, t);
      this.emitRoadDust(dt);
      this.audio.engineUpdate(speed);
      const bump = Math.sin(t * 8.3) * 0.004 + Math.sin(t * 15.1) * 0.002;
      this.setCabCam(
        { x: 0.56 + Math.sin(t * 1.1) * 0.018, y: 2.70 + bump, z: -1.68 },
        -0.035 + Math.sin(t * 8.3) * 0.004,
        0.015 + Math.sin(t * 0.6) * 0.03,
        Math.sin(t * 1.3) * 0.008,
      );
      if (t > 1.75) {
        if (this.once('ride_2')) this.hud.subtitle('BISHOP · DRIVER', "I don't like this street, Sergeant. Too quiet. Where's the checkpoint patrol?", 3.4);
        if (t > 3.15 && this.once('ride_3')) {
          this.audio.staticBurst(0.45); this.audio.radioBeep();
          this.hud.subtitle('RADIO · COMMAND', '—all units, be advised— <em>—kzzzt—</em>', 1.3);
        }
      }
      if (t >= 4.2) this.enterRideExt();
      return;
    }

    if (this.phase === 'rideExt') {
      /* ---------------- exterior: ambush on the convoy --------------------- */
      const speed = lerp(RIDE_SPEED, 9.2, clamp(t / RIDE_DUR, 0, 1));
      this.hero.position.x = 0.35 + Math.sin(t * 3.0) * 0.25 * smooth(1.4, 2.4, t);
      this.hero.position.z -= speed * dt;
      this.hero.position.y = Math.sin(t * 9) * 0.01;
      this.hero.rotation.z = Math.sin(t * 7) * 0.014 + smooth(1.9, 2.6, t) * 0.06;
      this.hero.rotation.y = Math.sin(t * 5) * 0.02 + smooth(1.9, 2.6, t) * 0.08;
      this.hero.updateMatrixWorld(true);
      this.updateConvoyMotion(dt, speed, t);
      this.emitRoadDust(dt);
      this.audio.engineUpdate(speed);

      if (t >= 0.5 && this.once('ext_boom1')) {
        this.explodeConvoy(0, { vx: -4.6, vy: 5.2, vz: -4.5, wx: 0.9, wz: 1.7, wy: 0.5 });
        this.camShake = Math.max(this.camShake, 0.7);
      }
      if (t >= 0.86 && this.once('ext_line1')) {
        this.audio.staticBurst(0.3); this.audio.radioBeep();
        this.hud.subtitle('BISHOP · DRIVER', 'Contact front! Lead truck is hit—!', 1.5);
      }
      if (t >= 1.1 && this.once('ext_boom2')) {
        this.explodeConvoy(1, { vx: 3.6, vy: 4.4, vz: -2.0, wx: -0.7, wz: -1.4, wy: -0.6 });
        this.camShake = Math.max(this.camShake, 0.85);
      }
      if (t >= 1.82 && this.once('ext_boom3')) {
        const p = this.hero.localToWorld(tmpV2.set(2.4, 1.9, -7.5)).clone();
        this.world.spawnExplosion(p, 0.8);
        this.audio.explosion(true);
        this.camShake = 1.5;
        this.audio.horn();
      }
      if (t >= 2.12 && this.once('ext_line2')) {
        this.hud.subtitle('BISHOP · DRIVER', 'Hold on—!', 1.0);
      }
      this.camShake = Math.max(0, this.camShake - dt * 1.9);
      const sh = this.camShake;
      const tgtUp = smooth(1.5, 2.2, t) * 1.2;
      const cp = this.hero.localToWorld(tmpV2.set(3.95 + sh * rnd(0.35, -0.35), 2.3 + sh * rnd(0.3, -0.3), 5.4));
      const lp = this.hero.localToWorld(tmpV3.set(-0.6, 1.75 + tgtUp + sh * rnd(0.4, -0.4), -10));
      this.camera.position.copy(cp);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(lp);
      this.camera.rotateZ(sh * rnd(0.06, -0.06) + 0.012);
      this.updateTumbling(dt);
      if (t >= RIDE_DUR) this.enterCrash();
      return;
    }

    if (this.phase === 'crash') {
      /* ---------------- the truck swerves, rolls and stops ----------------- */
      const T = 2.15;
      const k = clamp(t / T, 0, 1);
      const e = 1 - Math.pow(1 - k, 1.7);
      const f = this.crashFrom;
      const x = lerp(f.x, WRECK_POS.x, e);
      const z = lerp(f.z, WRECK_POS.z, e);
      const wob = Math.sin(k * PI * 1.0);
      const bounce = Math.abs(Math.sin(k * PI * 2.3)) * 0.34 * (1 - k * 0.6) * smooth(0.02, 0.18, k);
      const rollWob = Math.sin(k * PI * 2.4) * 0.26 * (1 - k) * 0.8;
      const yawWob = Math.sin(k * PI * 1.7) * 0.22 * (1 - k);
      const pitchWob = Math.sin(k * PI * 1.2) * 0.06 * (1 - k);
      this.hero.position.set(x, bounce, z);
      this.hero.rotation.set(
        lerp(0, WRECK_ROT.x, e) + pitchWob,
        lerp(f.yaw, WRECK_ROT.y, e) + yawWob,
        lerp(0, WRECK_ROT.z, e) + rollWob,
      );
      this.hero.updateMatrixWorld(true);
      this.updateConvoyMotion(dt, lerp(9.2, 0, Math.min(1, k * 1.6)), t);
      this.spinWheels(this.hero, lerp(9.2, 0, Math.min(1, k * 1.5)), dt);
      this.updateTumbling(dt);

      if (t >= 0.22 && this.once('crash_boom')) {
        const p = this.hero.localToWorld(tmpV2.set(1.5, 2.0, -4.0)).clone();
        this.world.spawnExplosion(p, 1.15);
        this.audio.crash();
        this.camShake = 1.7;
      }
      if (t >= 0.6 && this.once('crash_line')) {
        this.audio.staticBurst(0.6);
        this.hud.subtitle('RADIO · COMMAND', '—kzzzt— ...do you copy... <em>—static—</em>', 1.4);
      }
      // scrape sparks while the truck grinds along
      if (k < 0.72 && Math.random() < 0.7) {
        const p = this.hero.localToWorld(tmpV2.set(rnd(1.2, 0.6), 0.35, rnd(-2.5, 2.5)));
        this.world.fx.spawnSprite({ kind: 'spark', x: p.x, y: 0.25, z: p.z, vx: rnd(4, -4), vy: rnd(3.5, 0.8), vz: rnd(5, 1.5), life: rnd(0.5, 0.25), size0: 0.16, size1: 0.03, color: 0xffc070, opacity: 0.9, additive: true, gravity: 9, drag: 0.7 });
      }
      this.camShake = Math.max(0, this.camShake - dt * 1.5);
      const sh = this.camShake;
      const ck = smooth(0, 2.2, t);
      const cp = this.hero.localToWorld(tmpV2.set(5.6 - ck * 1.1, 1.15 + ck * 0.35, 4.8 - ck * 0.6));
      const lp = this.hero.localToWorld(tmpV3.set(0.1, 1.8, -1.0));
      this.camera.position.set(cp.x + sh * rnd(0.55, -0.55), cp.y + sh * rnd(0.45, -0.45), cp.z + sh * rnd(0.55, -0.55));
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(lp.x + sh * rnd(0.4, -0.4), lp.y + sh * rnd(0.4, -0.4), lp.z);
      this.camera.rotateZ(sh * rnd(0.1, -0.1) + 0.025);

      if (t >= T) {
        if (this.once('crash_settled')) {
          this.world.setWreckState(true);
          this.world.pickup.visible = false;
          this.world.convoyGroup.position.set(WRECK_POS.x, 0, WRECK_POS.z);
          this.world.setConvoyVisible(false);
          // Escort trucks tumbled free of the convoy group when hit; take them (and their
          // mid-air blast fires) out of the street so nothing lands on the pickup or combat lane.
          if (this.tumbling) for (const b of this.tumbling) b.truck.visible = false;
          this.world.fx.setGroupEnabled('convoy', false);
        }
      }
      if (t >= 2.45) this.hud.showBlackout(true);
      if (t >= 3.55) this.enterBlackout();
      return;
    }

    if (this.phase === 'blackout') {
      if (t >= 0.9 && this.once('bo_art1')) this.audio.artillery();
      if (t >= 1.5 && this.once('bo_art2')) { this.audio.distantBurst(); this.audio.artillery(); }
      if (t >= 2.25) this.enterWake();
      return;
    }

    if (this.phase === 'wake') {
      /* ---------------- waking up in the cab ------------------------------- */
      const k = smooth(0, 3.2, t);
      const breath = Math.sin(t * 1.55) * 0.005;
      const px = lerp(0.64, 0.52, k) + Math.sin(t * 0.75) * 0.014 * (0.4 + k);
      const py = lerp(2.34, 2.56, k) + breath + Math.sin(t * 2.2) * 0.004;
      const pz = lerp(-1.84, -1.88, k);
      const pitch = lerp(-0.58, -0.09, k) + Math.sin(t * 1.2) * 0.012 - 0.012 * Math.max(0, Math.sin(t * 0.62));
      const yaw = lerp(-0.34, 0.06, k) + Math.sin(t * 0.7) * 0.022 * k;
      const roll = lerp(0.34, 0.0, k) + Math.sin(t * 0.55) * 0.014;
      this.hero.updateMatrixWorld(true);
      this.setCabCam({ x: px, y: py, z: pz }, pitch, yaw, roll, 0.0035);
      const wf = this.hud.el.wakeFx;
      wf.style.opacity = String(lerp(1, 0.34, smooth(0.15, 3.1, t)));

      if (t >= 0.7 && this.once('wake_radio')) {
        this.audio.staticBurst(0.4); this.audio.radioBeep();
        this.hud.showRadio(true, 'OVERWATCH');
        this.hud.subtitle('RADIO · OVERWATCH', 'Convoy Seven... this is Overwatch. <em>Anyone still breathing out there?</em>', 3.2);
      }
      if (t >= 3.85 && this.once('wake_out')) {
        this.hud.subtitle('RADIO · OVERWATCH', 'Get up. Get out of the cab. <em>Now.</em>', 2.8);
      }
      if (t >= 4.35) {
        if (this.promptMode !== 'wake') this.hud.clearSubtitle();
        this.showPrompt('wake', { key: this.isTouch ? 'TAP' : 'E', small: 'EXIT VEHICLE', label: 'CLIMB OUT', pulse: true });
      }
      return;
    }

    if (this.phase === 'exit') {
      /* ---------------- stepping out of the truck -------------------------- */
      const T = 2.15;
      const k = clamp(t / T, 0, 1);
      const e = easeInOutCubic(k);
      this.hero.userData.rightDoor.rotation.y = 1.24 + smooth(0, 0.45, t) * 0.26 + Math.sin(t * 2) * 0.02 * (1 - k);
      // cubic bezier from the cab, out the passenger door, down to the street
      const p0 = this.exitStart.pos, p1 = this.exitP1;
      const tx = PLAYER_STAND.x, tz = PLAYER_STAND.z;
      const p2 = tmpV2.set(lerp(p1.x, tx, 0.72), 2.55, lerp(p1.z, tz, 0.42));
      const p3 = tmpV3.set(tx, EYE, tz);
      const u = 1 - e;
      const bx = u * u * u * p0.x + 3 * u * u * e * p1.x + 3 * u * e * e * p2.x + e * e * e * p3.x;
      const by = u * u * u * p0.y + 3 * u * u * e * p1.y + 3 * u * e * e * p2.y + e * e * e * p3.y;
      const bz = u * u * u * p0.z + 3 * u * u * e * p1.z + 3 * u * e * e * p2.z + e * e * e * p3.z;
      // step bob as the boots hit the asphalt
      const step = Math.sin(clamp((k - 0.68) / 0.32, 0, 1) * PI) * -0.035;
      this.camera.position.set(bx, by + step, bz);
      const yaw = this.exitStart.yaw + wrapAngle(PLAYER_STAND.yaw - this.exitStart.yaw) * (1 - Math.pow(1 - k, 1.5));
      const pitch = lerp(this.exitStart.pitch, PLAYER_STAND.pitch, e);
      const roll = this.exitStart.roll * (1 - e);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(pitch, yaw, roll);
      if (t >= 1.55 && this.once('exit_land')) this.audio.step(true);
      if (t >= T) this.finishExit();
      return;
    }
  }

  /* ============================ INTRO TRANSITIONS ========================== */

  showPrompt(mode, opts) {
    if (this.promptMode === mode) return;
    this.promptMode = mode;
    this.hud.showInteract(true, opts);
  }
  hidePrompt() {
    if (this.promptMode) { this.promptMode = ''; this.hud.showInteract(false); }
  }
  setPromptLabel(opts) {
    this.hud.showInteract(true, opts);
  }

  explodeConvoy(idx, vel) {
    const tr = this.world.convoy[idx];
    if (!tr || tr.userData.destroyed || !tr.parent) return;
    const wp = tr.getWorldPosition(new THREE.Vector3());
    wp.y += 1.7;
    this.scene.attach(tr);
    tr.userData.destroyed = true;
    this.tumbling.push({ truck: tr, vx: vel.vx, vy: vel.vy, vz: vel.vz, wx: vel.wx, wz: vel.wz, wy: vel.wy });
    this.world.spawnExplosion(wp, 1.35);
    this.audio.explosion(true);
    const fp = wp.clone(); fp.y = 1.6;
    this.world.fx.addFire({ pos: fp, size: 1.35, rate: 12, light: 60, smoke: 8, smokeSize: 1.75, smokeLife: 7, dark: 0x262220, group: 'convoy' });
    this.convoyFires.push(fp);
  }

  enterRideExt() {
    this.phase = 'rideExt'; this.phaseT = 0;
    this.hud.clearSubtitle();
    this.camera.fov = 56; this.camera.updateProjectionMatrix();
    this.camShake = 0.1;
  }

  enterCrash() {
    this.phase = 'crash'; this.phaseT = 0;
    this.hud.clearSubtitle();
    this.crashFrom = { x: this.hero.position.x, z: this.hero.position.z, yaw: this.hero.rotation.y };
    this.camera.fov = 54; this.camera.updateProjectionMatrix();
    this.audio.staticBurst(0.7);
  }

  enterBlackout() {
    this.phase = 'blackout'; this.phaseT = 0;
    this.hud.clearSubtitle();
    this.hud.showRadio(false);
    this.hud.showBlackout(true, true);
    this.audio.engineStop();
    this.audio.startRinging(0.055);
    this.audio.artillery();
  }

  enterWake() {
    this.phase = 'wake'; this.phaseT = 0;
    const bo = this.hud.el.blackout;
    bo.classList.remove('instant');
    requestAnimationFrame(() => { bo.classList.remove('show'); });
    this.hud.showRadio(false);
    this.hud.clearSubtitle();
    this.hud.showHud(false);
    this.hud.setCinematic(true);
    this.hud.showSkip(true);
    this.hud.wakeFx(true);
    this.hud.el.wakeFx.style.opacity = '1';
    this.hud.el.touch.classList.add('hidden');
    this.world.setWreckState(true);
    this.world.pickup.visible = false;
    this.hero.userData.rightDoor.rotation.y = 1.24;
    this.hero.updateMatrixWorld(true);
    this.audio.engineStop();
    this.audio.stopRinging(5);
    this.camera.fov = 66; this.camera.updateProjectionMatrix();
    this.camera.rotation.order = 'YXZ';
    this.paused = false;
    this.camShake = 0;
    this.hidePrompt();
    // start inside the cab
    this.setCabCam({ x: 0.64, y: 2.34, z: -1.84 }, -0.58, -0.34, 0.34);
  }

  enterExit() {
    this.phase = 'exit'; this.phaseT = 0;
    this.hidePrompt();
    this.hud.wakeFx(false);
    this.hud.showRadio(false);
    this.hud.clearSubtitle();
    this.hud.showSkip(false);
    this.hero.updateMatrixWorld(true);
    tmpE1.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.exitStart = { pos: this.camera.position.clone(), yaw: tmpE1.y, pitch: tmpE1.x, roll: tmpE1.z };
    this.exitP1 = this.hero.localToWorld(new THREE.Vector3(2.55, 2.62, -1.55));
    this.audio.reloadEvent('cloth');
    this.audio.step(true);
  }

  finishExit() {
    this.camera.fov = 72; this.camera.updateProjectionMatrix();
    this.camera.rotation.order = 'YXZ';
    this.player.reset(PLAYER_STAND.x, PLAYER_STAND.z, PLAYER_STAND.yaw, PLAYER_STAND.pitch);
    this.state = 'play'; this.phase = 'explore'; this.phaseT = 0;
    this.world.pickup.visible = true;
    this.world.resetPickup();
    this.hud.wakeFx(false);
    this.hud.setCinematic(false);
    this.hud.showSkip(false);
    this.hud.showHud(true);
    this.hud.showRadio(false);
    this.hud.clearSubtitle();
    this.hud.setObjective('FIND A WEAPON', 'A rifle is lying beside the fallen trooper ahead.');
    this.hud.setWave(0, TOTAL_WAVES, 0, false);
    this.hud.setThreat('HIGH', false);
    this.hud.setVitals(this.player.hp, this.player.maxHp, false);
    this.hud.setWeapon({ hasWeapon: false });
    this.stats.startT = this.gt;
    this.hidePrompt();
    this.audio.radioBeep();
    if (this.isTouch) {
      this.paused = false;
      this.hud.el.touch.classList.remove('hidden');
      this.hud.hint('LEFT STICK MOVE · DRAG TO LOOK', 5.5);
    } else {
      this.paused = true;
      this.resumeHint = true;
      this.hud.hint('CLICK TO TAKE CONTROL', 9999);
      this.hud.el.touch.classList.add('hidden');
    }
  }

  skipIntro() {
    if (this.state !== 'intro') return;
    if (this.phase === 'wake') {
      if (this.phaseT > 0.25) this.enterExit();
      return;
    }
    if (this.phase === 'exit') return;
    // cut straight to the wreck
    this.audio.engineStop();
    this.audio.startRinging(0.03);
    if (this.tumbling) { for (const b of this.tumbling) b.truck.visible = false; }
    this.world.setConvoyVisible(false);
    this.hud.showBlackout(false, true);
    this.hud.clearSubtitle();
    this.world.setWreckState(true);
    this.world.pickup.visible = false;
    this.enterWake();
    this.phaseT = 2.6;
    this.flags.wake_radio = true;
    this.flags.wake_out = true;
    this.hud.subtitle('RADIO · OVERWATCH', 'Get up. Get out of the cab. <em>Now.</em>', 2.6);
  }

  /* ================================== PLAY ================================= */

  takeControl() {
    if (this.state !== 'play') return;
    if (!this.paused && (this.locked || this.isTouch)) return;
    this.paused = false;
    if (this.resumeHint) {
      this.resumeHint = false;
      this.hud.hideHint();
      this.showControlsHint();
    }
    if (!this.isTouch && !this.locked) this.requestLock();
  }

  showControlsHint() {
    if (this.phase === 'explore') this.hud.hint('WASD MOVE · SHIFT SPRINT · C CROUCH · SPACE JUMP', 6);
    else if (this.phase === 'combat' || this.phase === 'waveClear') this.hud.hint('LMB FIRE · RMB AIM · R RELOAD · F INSPECT', 5);
  }

  interact() {
    if (this.state === 'intro') {
      if (this.phase === 'wake' && this.phaseT >= 4.25) this.enterExit();
      return;
    }
    if (this.state !== 'play' || this.paused) return;
    if (this.phase === 'explore' && !this.weapon.hasWeapon) {
      const d = Math.hypot(this.player.pos.x - PICKUP_POS.x, this.player.pos.z - PICKUP_POS.z);
      if (d < 3.0) this.startPickup();
    }
  }

  startPickup() {
    this.phase = 'pickup'; this.pickupT = 0;
    this.hidePrompt();
    this.world.takePickup();
    this.weapon.equip();
    this.audio.pickup();
    this.hud.showInspect(false);
    this.mag = MAG_SIZE; this.reserve = START_RESERVE;
    this.emptyClick = false;
    this.hud.setObjective('RE-ARM', 'M4A1 acquired — check your weapon.');
  }

  onPickupDone() {
    if (this.state !== 'play') return;
    this.phase = 'wavePrep'; this.phaseT = 0;
    this.hud.setObjective('HOSTILES INBOUND', "They're coming through the checkpoint. Take cover.");
    this.hud.hint(this.isTouch ? 'FIRE · RELOAD · INSPECT' : 'LMB FIRE · RMB AIM · R RELOAD · F INSPECT', 6.5);
    this.audio.radioBeep();
    this.hud.subtitle('RADIO · OVERWATCH', 'Movement at the checkpoint. They know you are there. <em>Hold the street.</em>', 3.4);
    this.after(2.4, () => this.beginWave(0));
  }

  tryReload() {
    if (this.state !== 'play' || this.paused) return false;
    const w = this.weapon;
    if (!w.canReload()) return false;
    if (this.mag >= MAG_SIZE || this.reserve <= 0) return false;
    if (w.inspecting) { w.cancelInspect(); this.hud.showInspect(false); }
    if (w.startReload()) { this.emptyClick = false; return true; }
    return false;
  }

  onReloadDone() {
    const need = MAG_SIZE - this.mag;
    const take = Math.min(need, this.reserve);
    this.mag += take; this.reserve -= take;
    this.emptyClick = false;
  }

  tryInspect() {
    if (this.state !== 'play' || this.paused) return false;
    const w = this.weapon;
    if (w.inspecting || !w.canInspect()) return false;
    if (w.startInspect()) { this.hud.showInspect(true); return true; }
    return false;
  }

  getMoveInput(ads) {
    let forward = 0, side = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) forward += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) forward -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) side += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) side -= 1;
    if (this.isTouch) { forward += this.touchMove.y; side += this.touchMove.x; }
    forward = clamp(forward, -1, 1); side = clamp(side, -1, 1);
    const crouch = k.has('KeyC') || k.has('ControlLeft');
    const joy = Math.hypot(this.touchMove.x, this.touchMove.y);
    const sprintKey = k.has('ShiftLeft') || k.has('ShiftRight') || (this.isTouch && joy > 0.88);
    const sprint = sprintKey && forward > 0.25 && !crouch && !ads;
    const jump = !this.isTouch && k.has('Space');
    return { forward, side, crouch, sprint, jump, ads, speedScale: ads ? 0.6 : 1 };
  }

  beginWave(i) {
    if (this.state !== 'play') return;
    if (this.phase !== 'wavePrep' && this.phase !== 'waveClear') return;
    this.phase = 'combat'; this.phaseT = 0;
    this.enemies.startWave(i);
    const titles = ['FIRST CONTACT', 'PRESSURE RISING', 'LAST PUSH'];
    const subs = ['Hostiles advancing from the checkpoint', 'Heavy trooper inbound — aim for the head', 'Final assault — hold the line'];
    this.hud.banner(`WAVE 0${i + 1} / 0${TOTAL_WAVES}`, titles[i] || 'ENGAGE', subs[i] || '', 2.8);
    this.hud.setObjective('HOLD THE STREET', i === 0 ? 'Break the counterattack — 3 waves incoming.' : `Wave ${i + 1} of ${TOTAL_WAVES} — hostiles advancing.`);
    this.hud.setWave(i + 1, TOTAL_WAVES, this.enemies.aliveCount, true);
    this.audio.radioBeep(); this.audio.distantBurst();
    const lines = [
      'Here they come — through the checkpoint. <em>Weapons free.</em>',
      'Second wave. I see a heavy — watch those armor plates.',
      'Last wave. They are throwing everything at you. <em>Make it count.</em>',
    ];
    this.hud.subtitle('RADIO · OVERWATCH', lines[i] || lines[0], 3.2);
  }

  waveCleared() {
    if (this.phase !== 'combat' || this.enemies.wave + 1 >= TOTAL_WAVES) {
      if (this.phase !== 'combat') return;
      this.phase = 'waveFinal'; this.phaseT = 0;
      this.hud.setObjective('SECTOR SECURED', 'All waves repelled. Hold your position.');
      this.hud.banner('OBJECTIVE COMPLETE', 'STREET HELD', 'Counterattack neutralized', 3.0);
      this.hud.setWave(TOTAL_WAVES, TOTAL_WAVES, 0, false);
      this.hud.setThreat('CLEAR', false);
      this.audio.radioBeep();
      this.hud.subtitle('RADIO · OVERWATCH', 'That is all of them. Outstanding work, Sergeant. <em>Recovery team is inbound.</em>', 3.4);
      this.after(2.8, () => this.endMission(true));
      return;
    }
    this.phase = 'waveClear'; this.phaseT = 0;
    this.hud.banner('WAVE CLEARED', `${this.enemies.wave + 1} / ${TOTAL_WAVES} REPELLED`, 'Reload. They are sending more.', 2.2);
    this.hud.setWave(this.enemies.wave + 1, TOTAL_WAVES, 0, false);
    this.hud.setObjective('REGROUP', 'Reload and steady yourself — the next wave is forming.');
    this.audio.radioBeep();
    this.after(3.3, () => this.beginWave(this.enemies.wave + 1));
  }

  onEnemyKilled(e, head) {
    this.stats.kills++;
    if (head) this.stats.headshots++;
    this.hud.hitmarker(true, head);
    this.audio.killConfirm();
    const tag = e.heavy ? 'HEAVY DOWN' : head ? 'HEADSHOT' : 'HOSTILE DOWN';
    this.hud.addKill(`M4A1 <b>· ${tag}</b>`, { head, heavy: e.heavy });
    this.reserve = Math.min(240, this.reserve + 6);
  }

  onNearMiss(p) {
    if (this.gt - (this._lastWhiz || -9) > 0.16) {
      this._lastWhiz = this.gt;
      this.audio.whiz();
      if (Math.random() < p * 0.55) this.player.addRecoil(0.28, (Math.random() - 0.5) * 0.7);
    }
  }

  damagePlayer(amount, e) {
    if (this.state !== 'play' || this.paused) return;
    const p = this.player;
    if (p.dead || this.phase === 'dead') return;
    p.hp -= amount;
    this.lastDamageT = this.gt;
    this.hud.flashDamage(0.55 + Math.min(0.45, amount / 30));
    this.audio.hurt();
    this.player.addRecoil(-(0.45 + Math.random() * 0.45), (Math.random() - 0.5) * 1.3);
    this.camShake = Math.max(this.camShake, 0.45);
    if (p.hp <= 0) this.die();
  }

  die() {
    this.player.hp = 0; this.player.dead = true;
    this.phase = 'dead'; this.deadT = 0;
    this.hidePrompt(); this.hud.showInspect(false); this.hud.hideBanner();
    this.hud.clearSubtitle();
    this.hud.setLowHealth(true);
    this.audio.hurt(); this.audio.stinger?.(false);
    if (this.weapon.reloading) this.weapon.cancelReload();
    if (this.weapon.inspecting) { this.weapon.inspecting = false; this.hud.showInspect(false); }
    this.mouse.left = false; this.mouse.right = false; this.touchFire = false; this.keys.clear();
    this.hud.el.touch.classList.add('hidden');
    this.hud.showInteract(false); this.promptMode = '';
    if (this.locked) { try { document.exitPointerLock(); } catch { /* ignore */ } }
  }

  endMission(win) {
    this.clearTimers();
    const h = this.hud;
    h.hideHint(); h.showInteract(false); h.showInspect(false); h.clearSubtitle(); h.hideBanner();
    h.setLowHealth(false);
    this.promptMode = ''; this.resumeHint = false;
    const elapsed = Math.max(0, this.gt - this.stats.startT);
    const mm = Math.floor(elapsed / 60), ss = Math.floor(elapsed % 60);
    const accuracy = this.stats.shots > 0 ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0;
    const stats = { kills: this.stats.kills, accuracy, headshots: this.stats.headshots, time: `${mm}:${String(ss).padStart(2, '0')}` };
    this.failed = !win;
    h.showHud(false);
    h.el.touch.classList.add('hidden');
    h.showInteract(false);
    if (win) {
      this.state = 'complete';
      if (this.locked) { try { document.exitPointerLock(); } catch { /* ignore */ } }
      h.showEnd({
        fail: false, kicker: 'CHAPTER 01 COMPLETE', title: 'THE STREET HOLDS',
        text: 'Three waves came through the checkpoint. None of them got past you. Overwatch is moving a recovery team in — hold what you have until they arrive.',
        stats, note: 'END OF CHAPTER 01 · THE CRASH',
      });
      this.audio.radioBeep();
      this.audio.stinger(true);
      setTimeout(() => this.audio.killConfirm(), 220);
    } else {
      this.state = 'dead';
      if (this.locked) { try { document.exitPointerLock(); } catch { /* ignore */ } }
      h.showEnd({
        fail: true, kicker: 'KIA · SIGNAL LOST', title: 'YOU DIED',
        text: 'They came through the checkpoint and you went down holding the street. Regroup at the wreck and try again.',
        stats, note: 'RETRY RESUMES FROM THE CHECKPOINT',
      });
    }
  }

  restartFromCheckpoint() {
    this.hud.hideEnd(); this.hud.showTitle(false);
    this.clearTimers();
    this.resetScene();
    this.resetStats();
    this.world.convoyGroup.position.set(WRECK_POS.x, 0, WRECK_POS.z);
    this.world.pickup.visible = true;
    this.world.resetPickup();
    this.world.takePickup();
    this.weapon.equip();
    this.weapon.pickupT = this.weapon.pickupDur; this.weapon.pickupDone = true;
    this.mag = MAG_SIZE; this.reserve = START_RESERVE;
    this.state = 'play'; this.phase = 'wavePrep'; this.phaseT = 0;
    this.hud.setCinematic(false); this.hud.showSkip(false); this.hud.wakeFx(false); this.hud.showBlackout(false);
    this.hud.showRadio(false); this.hud.clearSubtitle(); this.hud.hideBanner(); this.hud.hideHint();
    this.hud.setObjective('HOLD THE STREET', 'Break the counterattack — 3 waves incoming.');
    this.hud.setWave(1, TOTAL_WAVES, 0, false);
    this.hud.setThreat('HIGH', false);
    this.stats.startT = this.gt;
    this.player.applyCamera();
    this.weapon.root.visible = true;
    this.audio.init();
    this.audio.uiClick();
    this.hud.showHud(true);
    if (this.isTouch) {
      this.paused = false; this.hud.el.touch.classList.remove('hidden');
      this.hud.hint('LEFT STICK MOVE · DRAG TO LOOK', 4.5);
    } else {
      this.paused = true; this.resumeHint = true;
      this.hud.hint('CLICK TO TAKE CONTROL', 9999);
    }
    this.after(2.0, () => this.beginWave(0));
  }

  /* --------------------------------- shooting ------------------------------ */

  shoot(ads) {
    const w = this.weapon, cam = this.camera;
    this.mag--; this.stats.shots++;
    w.playRecoil(1);
    this.audio.gunshot();
    this.player.addRecoil(0.85 + Math.random() * 0.3, (Math.random() - 0.5) * 0.65);
    this.camShake = Math.max(this.camShake, 0.22);

    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const p = this.player;
    const moving = clamp(p.moveSpeed / 5.2, 0, 1.5);
    let spread = (ads ? 0.0032 : 0.0115) + moving * (ads ? 0.0055 : 0.011);
    if (!p.grounded) spread += 0.022;
    if (p.crouching) spread *= 0.72;
    if (p.sprinting) spread *= 1.7;
    const a = Math.random() * PI * 2, rr = Math.sqrt(Math.random()) * spread;
    dir.addScaledVector(right, Math.cos(a) * rr).addScaledVector(up, Math.sin(a) * rr).normalize();

    const origin = cam.position.clone();
    this.raycaster.set(origin, dir);
    this.raycaster.far = 140;
    const enemyHits = this.enemies.aliveHits();
    const eHits = enemyHits.length ? this.raycaster.intersectObjects(enemyHits, false) : [];
    const eHit = eHits.length ? eHits[0] : null;
    this.raycaster.far = eHit ? eHit.distance + 0.05 : 140;
    const wHits = this.raycaster.intersectObjects(this.world.shootables, false);
    this.raycaster.far = 140;
    const wHit = wHits.length ? wHits[0] : null;

    const muzzle = w.getMuzzleWorld(tmpV4).clone();
    const end = new THREE.Vector3();
    const fx = this.world.fx;

    if (eHit && (!wHit || eHit.distance <= wHit.distance)) {
      end.copy(eHit.point);
      const mesh = eHit.object;
      const e = mesh.userData.enemy;
      const part = mesh.userData.part || 'body';
      if (e && !e.dead) {
        const killed = this.enemies.damage(e, WEAPON_DAMAGE, part, eHit.point, dir);
        this.stats.hits++;
        if (!killed) {
          const head = part === 'head';
          this.hud.hitmarker(false, head);
          this.audio.hitmarker(head);
        }
      }
      this.world.spawnBeam(muzzle, end, 0xffe2ad, 0.015, 0.055, 0.95);
      fx.spawnSprite({ kind: 'spark', x: eHit.point.x, y: eHit.point.y, z: eHit.point.z, life: 0.1, size0: 0.4, size1: 0.1, color: 0xffd28a, opacity: 0.9, additive: true });
    } else if (wHit) {
      end.copy(wHit.point);
      const n = wHit.face ? wHit.face.normal.clone().transformDirection(wHit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      const px = end.x + n.x * 0.05, py = end.y + n.y * 0.05, pz = end.z + n.z * 0.05;
      for (let i = 0; i < 4; i++) {
        fx.spawnSprite({ kind: 'spark', x: px, y: py, z: pz, vx: n.x * rnd(2.2, 0.5) + rnd(2.6, -2.6), vy: n.y * 1.5 + rnd(3.2, 0.2), vz: n.z * rnd(2.2, 0.5) + rnd(2.6, -2.6), life: rnd(0.42, 0.18), size0: rnd(0.2, 0.09), size1: 0.02, color: 0xffc070, opacity: 0.95, additive: true, gravity: 9, drag: 1 });
      }
      fx.spawnSprite({ kind: 'smoke', x: px, y: py, z: pz, vx: n.x * 0.7, vy: 0.5 + n.y * 0.5, vz: n.z * 0.7, life: 0.65, size0: 0.18, size1: 1.05, color: 0xb7a894, opacity: 0.42, drag: 2.2 });
      fx.spawnSprite({ kind: 'smoke', x: px, y: py, z: pz, vx: n.x * 1.1, vy: 0.3, vz: n.z * 1.1, life: 0.4, size0: 0.12, size1: 0.6, color: 0x6d645a, opacity: 0.4, drag: 3 });
      this.audio.impact();
      this.world.spawnBeam(muzzle, end, 0xffe2ad, 0.012, 0.05, 0.85);
    } else {
      end.copy(origin).addScaledVector(dir, 70);
      this.world.spawnBeam(muzzle, end, 0xffe2ad, 0.012, 0.05, 0.78);
    }
  }

  /* ---------------------------------- update -------------------------------- */

  updatePlay(dt) {
    const h = this.hud, p = this.player, w = this.weapon;
    if (this.phase === 'dead') { this.updatePlayerDeath(dt); return; }
    if (this.paused) return;
    this.phaseT += dt;

    const canAim = w.hasWeapon && w.pickupDone && !w.reloading && !w.inspecting;
    const ads = this.aimActive() && canAim;

    // aim-down-sights zoom (subtle sprint widening); ease off the zoom on tall portrait screens
    // so the optic does not swallow the narrow horizontal view
    const adsFov = this.camera.aspect < 0.82 ? 62 : 51;
    const targetFov = ads ? adsFov : (p.sprinting ? 74.5 : 72);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-dt * 13));
      this.camera.updateProjectionMatrix();
    }

    const inp = this.getMoveInput(ads);
    if (this.phase === 'pickup') { inp.forward = 0; inp.side = 0; inp.sprint = false; inp.jump = false; }
    p.update(dt, inp, this.world.colliders, BOUNDS);

    // slow out-of-combat recovery up to 60 HP
    if (p.hp > 0 && p.hp < 62 && this.gt - this.lastDamageT > 6.5) p.hp = Math.min(62, p.hp + dt * 5.5);
    h.setLowHealth(p.hp <= 30 && p.hp > 0);

    if (this.phase === 'explore') {
      const d = Math.hypot(p.pos.x - PICKUP_POS.x, p.pos.z - PICKUP_POS.z);
      if (!w.hasWeapon && d < 3.0) {
        this.showPrompt('pickup', { key: this.isTouch ? 'USE' : 'E', small: 'INTERACT', label: 'PICK UP RIFLE', pulse: true });
      } else if (this.promptMode === 'pickup') this.hidePrompt();
    } else if (this.phase === 'combat') {
      const pp = tmpV3.set(p.pos.x, 0.85 + p.jumpY + (p.crouching ? -0.3 : 0), p.pos.z);
      const alive = this.enemies.update(dt, this.gt, pp, { dead: false, moving: p.moveSpeed > 1.1, crouching: p.crouching, sprinting: p.sprinting, grounded: p.grounded });
      if (alive === 0 && this.phase === 'combat') this.waveCleared();
    } else if (this.phase === 'wavePrep' || this.phase === 'waveClear' || this.phase === 'waveFinal') {
      this.enemies.update(dt, this.gt, tmpV3.set(p.pos.x, 1.2, p.pos.z), { dead: true });
    }

    // weapon pose / animations
    w.update(dt, {
      ads, moveSpeed: p.moveSpeed, sprinting: p.sprinting, crouch: p.crouching, grounded: p.grounded,
      lookDX: this.lookDX, lookDY: this.lookDY,
    });
    this.lookDX = 0; this.lookDY = 0;

    // trigger, reload, inspect
    if (w.hasWeapon) {
      this.fireCd -= dt;
      const wantFire = this.mouse.left || this.touchFire;
      if (w.inspecting && (wantFire || this.keys.has('KeyR') || this.keys.has('KeyF'))) {
        w.cancelInspect(); h.showInspect(false);
      }
      if (wantFire && w.pickupDone && !w.reloading && !w.inspecting) {
        if (this.mag > 0) {
          if (this.fireCd <= 0) { this.fireCd = FIRE_INTERVAL; this.shoot(ads); }
        } else if (this.reserve > 0) {
          this.tryReload();
        } else if (!this.emptyClick) {
          this.audio.emptyClick(); this.emptyClick = true;
        }
      }
      if (!wantFire) this.emptyClick = false;
    }

    // camera shake from firing / hits
    this.camShake = Math.max(0, this.camShake - dt * 2.2);
    if (this.camShake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake * 0.03;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.03;
    }

    this.updateHudFrame(dt, ads);
  }

  updatePlayerDeath(dt) {
    this.deadT += dt;
    const k = clamp(this.deadT / 1.1, 0, 1);
    const e = 1 - Math.pow(1 - k, 2.2);
    const p = this.player;
    this.camera.position.set(p.pos.x, lerp(p.eye, 0.36, e), p.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(lerp(p.pitch, 0.3, e), p.yaw + Math.sin(this.deadT * 1.4) * 0.03, lerp(0, 0.85, e));
    if (this.deadT > 0.2) this.weapon.root.visible = false;
    if (this.deadT > 1.5) this.endMission(false);
  }

  updateDead() { /* resting on the KIA screen; world & FX keep animating */ }
  updateComplete() { /* resting on the chapter end screen */ }

  updateHudFrame(dt, ads) {
    const h = this.hud, p = this.player, w = this.weapon, cam = this.camera;
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    h.setCompass(cam.rotation.y);
    h.setVitals(p.hp, p.maxHp, p.crouching);
    if (this.phase === 'combat') h.setWave(this.enemies.wave + 1, TOTAL_WAVES, this.enemies.aliveCount, true);

    // crosshair target tint (throttled)
    this.crossEnemyT -= dt;
    if (this.crossEnemyT <= 0) {
      this.crossEnemyT = 0.07;
      this.crossEnemy = false;
      if (w.hasWeapon) {
        const hits = this.enemies.aliveHits();
        if (hits.length) {
          cam.getWorldDirection(tmpV1);
          this.raycaster.set(cam.position, tmpV1);
          this.raycaster.far = 85;
          const r = this.raycaster.intersectObjects(hits, false);
          this.raycaster.far = 140;
          if (r.length) this.crossEnemy = true;
        }
      }
    }

    const reloading = w.reloading;
    h.setWeapon({
      hasWeapon: w.hasWeapon,
      mag: this.mag, reserve: this.reserve,
      reloading, reloadK: reloading ? w.reloadT / w.reloadDur : 0,
      inspecting: w.inspecting, ads,
      enemy: this.crossEnemy,
      gap: (ads ? 2 : 7) + clamp(p.moveSpeed, 0, 6.5) * 1.25 + (p.grounded ? 0 : 4) + (reloading ? 3 : 0),
      hidden: w.inspecting || this.phase === 'pickup',
    });

    const showWp = !w.hasWeapon && this.phase === 'explore';
    if (showWp) {
      h.updateWaypoint(true, tmpV4.set(PICKUP_POS.x, 1.25, PICKUP_POS.z), cam, Math.hypot(p.pos.x - PICKUP_POS.x, p.pos.z - PICKUP_POS.z));
    } else {
      h.updateWaypoint(false, tmpV4, cam, 0);
    }
  }

  /* ================================== LOOP ================================== */

  tick() {
    requestAnimationFrame(this.tick);
    const rawDt = Math.min(0.05, this.clock.getDelta());
    const pausedLogic = this.state === 'play' && this.paused;
    const gdt = pausedLogic ? 0 : rawDt;
    this.elapsed += rawDt;

    if (gdt > 0) this.updateTimers(gdt);

    if (this.state === 'title') this.updateTitle(rawDt);
    else if (this.state === 'intro') this.updateIntro(gdt);
    else if (this.state === 'play') this.updatePlay(gdt);
    else if (this.state === 'dead') this.updateDead(gdt);
    else if (this.state === 'complete') this.updateComplete(gdt);

    this.hud.update(rawDt);
    this.world.update(rawDt, this.elapsed, this.camera);
    this.renderer.render(this.scene, this.camera);
  }
}

/* ================================== BOOT ================================== */

window.addEventListener('error', ev => {
  if (window.__lastConvoy) return;
  const f = document.getElementById('fatal');
  if (f) { f.textContent = 'Failed to start Last Convoy.\n' + (ev.message || 'Unknown error'); f.classList.remove('hidden'); }
});

try {
  window.__lastConvoy = new Game();
} catch (err) {
  console.error(err);
  const f = document.getElementById('fatal');
  if (f) { f.textContent = 'Failed to start Last Convoy.\n' + (err && err.message ? err.message : err); f.classList.remove('hidden'); }
}
