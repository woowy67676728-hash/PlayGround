import * as THREE from '../vendor/three.module.min.js';
import { buildSoldier } from './models.js';
import { resolveCircle } from './world.js';

/* Hostile squad logic: spawn, advance to cover, fire bursts, take hits and die. */

const PI = Math.PI;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const WAVE_COUNTS = [3, 3, 4];
export const TOTAL_WAVES = WAVE_COUNTS.length;

export class EnemyManager {
  constructor(scene, world, spawns, targets, hooks = {}) {
    this.scene = scene; this.world = world; this.hooks = hooks;
    this.spawns = spawns.map(([x, z]) => ({ x, z }));
    this.targets = targets.map(([x, z]) => ({ x, z }));
    this.enemies = [];
    this.wave = 0;
    this.waveActive = false;
    this.active = false;
    this.muzzleLight = new THREE.PointLight(0xffb060, 0, 16, 2);
    scene.add(this.muzzleLight);
    this.muzzleLightT = 0;
    this._losRc = new THREE.Raycaster();
    this._losFrom = new THREE.Vector3();
    this._losTo = new THREE.Vector3();
    this._losDir = new THREE.Vector3();
  }

  /* Line of sight check against solid world geometry (crates, barriers, vehicles, sandbags). */
  losBlocked(ex, ez, px, py, pz) {
    const from = this._losFrom.set(ex, 1.42, ez);
    const to = this._losTo.set(px, py, pz);
    const dir = this._losDir.copy(to).sub(from);
    const dist = dir.length();
    if (dist < 1.2) return false;
    dir.multiplyScalar(1 / dist);
    const rc = this._losRc;
    rc.set(from, dir);
    rc.near = 0.05; rc.far = dist - 0.5;
    const hits = rc.intersectObjects(this.world.shootables, false);
    rc.near = 0; rc.far = Infinity;
    return hits.length > 0;
  }

  /* Coarse grid navigation (A*) so squads route around cover instead of wedging on it. */
  _buildNav() {
    if (this._nav) return this._nav;
    const cell = 0.75, minX = -11, maxX = 11, minZ = -33, maxZ = 27;
    const cols = Math.ceil((maxX - minX) / cell), rows = Math.ceil((maxZ - minZ) / cell);
    const blocked = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = minX + (c + 0.5) * cell, z = minZ + (r + 0.5) * cell;
        const [rx, rz] = resolveCircle(x, z, 0.46, this.world.colliders);
        if (Math.hypot(rx - x, rz - z) > 0.02) blocked[r * cols + c] = 1;
      }
    }
    this._nav = { cell, minX, maxX, minZ, maxZ, cols, rows, blocked };
    return this._nav;
  }

  _nearestOpen(nav, c, r) {
    if (!nav.blocked[r * nav.cols + c]) return [c, r];
    for (let rad = 1; rad < 8; rad++) {
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= nav.cols || nr >= nav.rows) continue;
        if (!nav.blocked[nr * nav.cols + nc]) return [nc, nr];
      }
    }
    return [c, r];
  }

  findPath(sx, sz, tx, tz) {
    const nav = this._buildNav();
    const toCell = (x, z) => [
      clamp(Math.floor((x - nav.minX) / nav.cell), 0, nav.cols - 1),
      clamp(Math.floor((z - nav.minZ) / nav.cell), 0, nav.rows - 1),
    ];
    let [sc, sr] = this._nearestOpen(nav, ...toCell(sx, sz));
    let [tc, tr] = this._nearestOpen(nav, ...toCell(tx, tz));
    const { cols, rows, blocked, cell, minX, minZ } = nav;
    const start = sr * cols + sc, goal = tr * cols + tc;
    if (start === goal) return null;
    const gScore = new Float32Array(cols * rows).fill(Infinity);
    const came = new Int32Array(cols * rows).fill(-1);
    const closed = new Uint8Array(cols * rows);
    const heap = []; // binary min-heap of [f, idx]
    const push = (f, idx) => {
      heap.push([f, idx]); let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      return top;
    };
    const h = (c, r) => { const dc = Math.abs(c - tc), dr = Math.abs(r - tr); return (Math.max(dc, dr) * 1.4142 + (Math.min(dc, dr))) * 1.02; };
    gScore[start] = 0; push(h(sc, sr), start);
    let found = false, guard = 0;
    while (heap.length && guard++ < 6000) {
      const [, cur] = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) { found = true; break; }
      const cc = cur % cols, cr = (cur / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        // don't cut corners diagonally
        if (dc && dr && (blocked[cr * cols + nc] || blocked[nr * cols + cc])) continue;
        const step = (dc && dr) ? 1.4142 : 1;
        const ng = gScore[cur] + step;
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur;
          push(ng + h(nc, nr), ni);
        }
      }
    }
    if (!found) return null;
    const pts = [];
    for (let i = goal; i !== -1 && i !== start; i = came[i]) {
      pts.push({ x: minX + ((i % cols) + 0.5) * cell, z: minZ + (((i / cols) | 0) + 0.5) * cell });
    }
    pts.reverse();
    // string-pull: drop waypoints that have clear line of sight from the previous kept point
    const clear = (ax, az, bx, bz) => {
      const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / 0.3));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const [rx, rz] = resolveCircle(x, z, 0.42, this.world.colliders);
        if (Math.hypot(rx - x, rz - z) > 0.03) return false;
      }
      return true;
    };
    const out = []; let cur = { x: sx, z: sz }; let i = 0;
    while (i < pts.length) {
      let far = i;
      for (let j = pts.length - 1; j > i; j--) { if (clear(cur.x, cur.z, pts[j].x, pts[j].z)) { far = j; break; } }
      if (clear(cur.x, cur.z, tx, tz)) { out.push({ x: tx, z: tz }); break; }
      out.push(pts[far]); cur = pts[far]; i = far + 1;
    }
    if (!out.length) out.push({ x: tx, z: tz });
    return out;
  }

  reset() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      e.disposed = true;
    }
    this.enemies = [];
    this.wave = 0; this.waveActive = false; this.active = false;
  }

  get alive() { return this.enemies.filter(e => !e.dead); }
  get aliveCount() { return this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0); }

  aliveHits() {
    const out = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.group.updateMatrixWorld(true);
      for (const m of e.hits) out.push(m);
    }
    return out;
  }

  startWave(waveIdx) {
    this.wave = waveIdx;
    this.waveActive = true;
    const count = WAVE_COUNTS[waveIdx] || 3;
    const usedSpawns = new Set();
    const usedTargets = new Set();
    // hold positions in the mid-street; spawn at staggered depths down the checkpoint road
    const targetPool = this.targets
      .map((t, i) => ({ ...t, i }))
      .filter(t => t.z > -12 && t.z < 6.0)
      .sort((a, b) => (b.z - a.z));
    const spawnPool = this.spawns.map((s, i) => ({ ...s, i }));
    for (let k = 0; k < count; k++) {
      let sp = spawnPool.find(s => !usedSpawns.has(s.i) && Math.abs(s.z) > 10);
      if (!sp) sp = spawnPool.find(s => !usedSpawns.has(s.i)) || { x: rnd(4, -4), z: -22, i: k };
      usedSpawns.add(sp.i);
      let tg = null, bestDx = 1e9;
      for (const t of targetPool) {
        if (usedTargets.has(t.i)) continue;
        const dx = Math.abs(t.x - sp.x);
        const score = dx + Math.max(0, 6.0 - t.z) * 0.55; // prefer holding spots nearer the player's end
        if (score < bestDx && dx < 8.5) { bestDx = score; tg = t; }
      }
      if (!tg) tg = targetPool.find(t => !usedTargets.has(t.i)) || { x: clamp(sp.x * 0.6, -7, 7), z: rnd(5, 1), i: 100 + k };
      usedTargets.add(tg.i);
      const heavy = waveIdx >= 1 && k === count - 1;
      this._spawn(sp.x + rnd(0.5, -0.5), sp.z + rnd(0.8, -0.8), tg.x + rnd(0.4, -0.4), tg.z + rnd(0.4, -0.4), heavy, waveIdx, k);
    }
  }

  _spawn(x, z, tx, tz, heavy, waveIdx, idx) {
    const sol = buildSoldier({ heavy });
    const group = new THREE.Group();
    group.add(sol.group);
    const scale = heavy ? 1.12 : 1;
    sol.group.scale.setScalar(scale);
    group.position.set(x, 0.02, z);
    group.rotation.y = 0; // model faces +Z (towards the player's end of the street)
    this.scene.add(group);

    const e = {
      id: `${waveIdx}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      group, sol, hits: sol.hits, heavy, dead: false,
      hp: heavy ? 230 : 100, maxHp: heavy ? 230 : 100,
      speed: heavy ? 2.45 : rnd(4.05, 3.3) + waveIdx * 0.2,
      state: 'advance', target: new THREE.Vector3(tx, 0, tz),
      path: null, pathIdx: 0,
      fireCd: rnd(2.6, 1.4) + idx * 0.25, burst: 0, burstCd: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: rnd(2.4, 0.8),
      walkPhase: rnd(PI * 2), aimTime: 0, hitFlash: 0, deathT: 0, removeT: 0,
      yaw: 0, desiredYaw: 0, flinch: new THREE.Vector3(), recoilT: 0,
      aliveTime: 0, seesPlayer: false, aimOffset: rnd(0.35, -0.35),
      detourT: 0, detourSign: 0,
      waveIdx, muzzleFlashT: 0,
    };
    e.path = this.findPath(x, z, tx, tz);
    for (const m of sol.hits) { m.userData.enemy = e; }
    // muzzle flash sprite (hidden by default)
    const fmat = new THREE.SpriteMaterial({ map: this.world.tex.muzzle, color: 0xffc27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false, fog: false });
    const flash = new THREE.Sprite(fmat);
    flash.scale.setScalar(0.85); flash.visible = false;
    sol.muzzle.add(flash);
    e.flash = flash;

    // health pips are not shown; keep the object list lean
    this.enemies.push(e);
  }

  /* Called by weapon raycast when a bullet hits an enemy mesh. */
  damage(e, amount, part, point, dir) {
    if (!e || e.dead) return false;
    const isHead = part === 'head';
    const mult = isHead ? (e.heavy ? 1.9 : 2.6) : (part === 'limb' ? 0.82 : 1);
    e.hp -= amount * mult;
    e.hitFlash = 0.12;
    e.flinch.set(dir ? dir.x : 0, 0, dir ? dir.z : 0).multiplyScalar(isHead ? 0.5 : 1);
    // impact dust
    if (this.world.fx && point) {
      const c = e.heavy ? 0xff5a3a : 0xd8b48a;
      this.world.fx.spawnSprite({ kind: 'smoke', x: point.x, y: point.y, z: point.z, vx: rnd(1.6, -1.6), vy: rnd(1.4, 0.2), vz: rnd(1.6, -1.6), life: 0.42, size0: 0.22, size1: 0.8, color: c, opacity: 0.5, drag: 3 });
      for (let i = 0; i < 3; i++) this.world.fx.spawnSprite({ kind: 'spark', x: point.x, y: point.y, z: point.z, vx: rnd(4, -4), vy: rnd(3, 0.4), vz: rnd(4, -4), life: 0.28, size0: 0.12, size1: 0.02, color: 0xffc27a, opacity: 0.9, additive: true, gravity: 7, drag: 1 });
    }
    if (e.hp <= 0) { this._kill(e, isHead, point, dir); return true; }
    // small stagger on heavy or head shots
    if (e.hitFlash > 0) { e.recoilT = 0.18; }
    return false;
  }

  _kill(e, headshot, point, dir) {
    e.dead = true; e.state = 'dead'; e.deathT = 0; e.removeT = 0;
    e.sol.rifle.visible = false;
    e.flash.visible = false;
    // fall backwards (away from the shot)
    e.fallDir = (dir && dir.z > 0) ? 1 : -1; // bullet travelling +z hits enemy facing -z... use generic backward
    const fx = this.world.fx;
    if (fx && point) {
      fx.spawnSprite({ kind: 'smoke', x: point.x, y: point.y, z: point.z, vx: 0, vy: 0.6, vz: 0, life: 0.6, size0: 0.4, size1: 1.5, color: 0x9c2a1a, opacity: 0.5, drag: 1.5 });
    }
    for (const m of e.hits) m.userData.enemyDead = true;
    if (this.hooks.onKilled) this.hooks.onKilled(e, headshot);
  }

  update(dt, time, playerPos, playerInfo = {}) {
    if (this.muzzleLightT > 0) {
      this.muzzleLightT -= dt;
      this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 380);
      if (this.muzzleLightT <= 0) this.muzzleLight.intensity = 0;
    }
    let aliveCount = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) { this._updateDead(e, dt); if (e.removeT > 22) { this.scene.remove(e.group); this.enemies.splice(i, 1); } continue; }
      aliveCount++;
      this._updateAlive(e, dt, time, playerPos, playerInfo);
    }
    return aliveCount;
  }

  _updateDead(e, dt) {
    e.deathT += dt; e.removeT += dt;
    const g = e.group, s = e.sol;
    const k = clamp(e.deathT / 0.62, 0, 1);
    const ease = k * k * (3 - 2 * k);
    // topple backward around the heels
    g.rotation.x = -ease * (PI / 2 - 0.06);
    g.position.y = 0.02 + Math.sin(ease * PI) * 0.12;
    // limbs settle
    s.legL.rotation.x = -ease * 0.18; s.legR.rotation.x = ease * 0.12;
    s.body.rotation.x = -ease * 0.12;
    // bounce settle
    if (e.deathT > 0.62) {
      g.position.y = 0.02 + Math.max(0, 0.1 * Math.exp(-(e.deathT - 0.62) * 9) * Math.sin((e.deathT - 0.62) * 22));
      g.rotation.x = -(PI / 2 - 0.06) - Math.exp(-(e.deathT - 0.62) * 10) * 0.06 * Math.sin((e.deathT - 0.62) * 20);
    }
    // fade & sink away late
    if (e.deathT > 16) {
      g.position.y = 0.02 - (e.deathT - 16) * 0.22;
    }
  }

  _updateAlive(e, dt, time, playerPos, playerInfo) {
    const g = e.group, s = e.sol;
    e.aliveTime += dt;
    e.flinch.multiplyScalar(Math.exp(-dt * 10));
    e.hitFlash = Math.max(0, e.hitFlash - dt);

    const dxp = playerPos.x - g.position.x, dzp = playerPos.z - g.position.z;
    const dist = Math.hypot(dxp, dzp);
    const toPlayerYaw = Math.atan2(dxp, dzp);

    const speedMul = e.hitFlash > 0 ? 0.55 : 1;

    if (e.state === 'advance') {
      const tx = e.target.x - g.position.x, tz = e.target.z - g.position.z;
      const td = Math.hypot(tx, tz);
      let arrived = td < 0.85;
      if (!arrived && e.path && e.path.length) {
        const last = e.path[e.path.length - 1];
        if (e.pathIdx >= e.path.length - 1 && Math.hypot(last.x - g.position.x, last.z - g.position.z) < 0.7) arrived = true;
      }
      if (arrived) {
        e.state = 'combat'; e.path = null;
      } else {
        const sp = e.speed * speedMul;
        let wx = e.target.x, wz = e.target.z;
        if (e.path && e.path.length) {
          while (e.pathIdx < e.path.length - 1) {
            const w = e.path[e.pathIdx];
            if (Math.hypot(w.x - g.position.x, w.z - g.position.z) < 0.7) e.pathIdx++; else break;
          }
          const w = e.path[e.pathIdx]; wx = w.x; wz = w.z;
        }
        const wdx = wx - g.position.x, wdz = wz - g.position.z, wd = Math.hypot(wdx, wdz) || 1;
        const dirX = wdx / wd, dirZ = wdz / wd;
        // active detour when wedged against cover: sidestep perpendicular to the blocked path
        if (e.detourT > 0) e.detourT -= dt;
        let mx = dirX, mz = dirZ;
        if (e.detourT > 0) {
          const pdx = -dirZ * e.detourSign, pdz = dirX * e.detourSign;
          mx = dirX * 0.35 + pdx; mz = dirZ * 0.35 + pdz;
          const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
        }
        const wantX = g.position.x + mx * sp * dt, wantZ = g.position.z + mz * sp * dt;
        const beforeX = g.position.x, beforeZ = g.position.z;
        let nx = wantX, nz = wantZ;
        // steer around close obstacles
        [nx, nz] = resolveCircle(nx, nz, 0.42, this.world.colliders);
        // stay clear of other squadmates
        for (const o of this.enemies) {
          if (o === e || o.dead) continue;
          const ox = nx - o.group.position.x, oz = nz - o.group.position.z;
          const od = Math.hypot(ox, oz);
          if (od < 1.0 && od > 0.001) { nx += (ox / od) * (1.0 - od) * 0.6; nz += (oz / od) * (1.0 - od) * 0.6; }
        }
        nx = clamp(nx, -10.2, 10.2); nz = clamp(nz, -32, 26);
        const moved = Math.hypot(nx - beforeX, nz - beforeZ);
        const want = sp * dt;
        if (e.detourT <= 0 && want > 1e-5 && moved < want * 0.35) {
          // pick the side with the fewest obstacles: probe both perpendicular directions
          const probe = (sign) => {
            const pdx = -dirZ * sign, pdz = dirX * sign;
            const px = beforeX + pdx * 1.1, pz = beforeZ + pdz * 1.1;
            const [rx, rz] = resolveCircle(px, pz, 0.42, this.world.colliders);
            return Math.hypot(rx - px, rz - pz);
          };
          if (!e.detourSign) {
            // commit to one side for this approach so we don't oscillate on the corner
            const dA = probe(1), dB = probe(-1);
            e.detourSign = (dA <= dB) ? 1 : -1;
          }
          e.detourT = 1.0;
        }
        g.position.x = nx; g.position.z = nz;
        e.desiredYaw = e.detourT > 0 ? Math.atan2(mx, mz) : Math.atan2(tx, tz);
      }
      e.walkPhase += dt * e.speed * 2.9;
    } else {
      // combat: hold near the cover spot, shuffle a little, face the player
      e.desiredYaw = toPlayerYaw;
      e.strafeT -= dt;
      if (e.strafeT <= 0) { e.strafeDir *= -1; e.strafeT = rnd(3.2, 1.4); }
      const moveX = e.strafeDir * 0.55 * speedMul;
      // drift toward target position while strafing
      const tx = e.target.x - g.position.x, tz = e.target.z - g.position.z;
      let vx = moveX + tx * 0.25, vz = tz * 0.2;
      if (dist < 6.5) { // back away if the player gets very close
        vx -= (dxp / (dist || 1)) * 1.4; vz -= (dzp / (dist || 1)) * 1.2;
      }
      let nx = g.position.x + vx * dt, nz = g.position.z + vz * dt;
      [nx, nz] = resolveCircle(nx, nz, 0.42, this.world.colliders);
      nx = clamp(nx, -10.2, 10.2); nz = clamp(nz, -32, 26);
      g.position.x = nx; g.position.z = nz;
      const moving = Math.abs(vx) + Math.abs(vz) > 0.25;
      e.walkPhase += dt * (moving ? 6.0 : 0) * speedMul;
    }

    // smooth yaw toward desired
    let dy = e.desiredYaw - e.yaw;
    while (dy > PI) dy -= PI * 2;
    while (dy < -PI) dy += PI * 2;
    e.yaw += dy * Math.min(1, dt * 7);
    g.rotation.y = e.yaw;
    // small lean into strafing; flinch pushes the torso
    s.body.rotation.z = Math.sin(e.walkPhase) * 0.025 + clamp(e.flinch.x * 0.25, -0.16, 0.16);
    s.body.rotation.x = -0.04 + clamp(e.flinch.z * 0.22, -0.14, 0.14) - (e.recoilT > 0 ? 0.05 * (e.recoilT / 0.18) : 0);
    if (e.recoilT > 0) e.recoilT = Math.max(0, e.recoilT - dt);

    // walk cycle
    const sw = Math.sin(e.walkPhase);
    const amp = e.state === 'advance' ? 0.62 : 0.24;
    s.legL.rotation.x = sw * amp * 0.55;
    s.legR.rotation.x = -sw * amp * 0.55;
    s.group.position.y = Math.abs(Math.cos(e.walkPhase)) * 0.035 * (e.state === 'advance' ? 1 : 0.3);

    // aim head/gun slightly toward the player's height
    const pitch = Math.atan2((playerPos.y ?? 1.6) - 1.55, Math.max(2, dist));
    s.rifle.rotation.x = -pitch * 0.7 + Math.sin(time * 2.1 + e.aimOffset * 10) * 0.012;

    // hit flash -> emissive-ish tint by scaling rig glow is costly; flash sprite instead
    if (e.flash.visible) {
      e.muzzleFlashT -= dt;
      if (e.muzzleFlashT <= 0) e.flash.visible = false;
    }

    // shooting
    e.fireCd -= dt;
    if (e.burst > 0) {
      e.burstCd -= dt;
      if (e.burstCd <= 0) {
        this._fire(e, playerPos, playerInfo, dist);
        e.burst--;
        e.burstCd = e.heavy ? 0.095 : 0.115;
        if (e.burst <= 0) e.fireCd = this._nextFireDelay(e, dist);
      }
    } else if (e.fireCd <= 0 && !playerInfo.dead && dist < 46 && e.aliveTime > 1.1) {
      // only open fire with a clear line of sight; otherwise reposition/hold
      const targetY = 1.15 + (playerInfo.crouching ? -0.4 : 0);
      if (this.losBlocked(g.position.x, g.position.z, playerPos.x, targetY, playerPos.z)) {
        e.fireCd = 0.4 + Math.random() * 0.35;
      } else {
        // begin a burst
        e.burst = e.heavy ? 5 : 3;
        e.burstCd = 0;
      }
    }

    // avoid stacking exactly on top of the player
    if (dist < 1.2) {
      const push = (1.2 - dist);
      g.position.x -= (dxp / (dist || 1)) * push;
      g.position.z -= (dzp / (dist || 1)) * push;
    }
  }

  _nextFireDelay(e, dist) {
    const base = e.heavy ? rnd(2.5, 1.8) : rnd(2.15, 1.25);
    return base * (0.8 + 0.5 * Math.random()) * clamp(dist / 24, 0.85, 1.35);
  }

  _fire(e, playerPos, playerInfo, dist) {
    const s = e.sol, g = e.group;
    const muzzle = new THREE.Vector3();
    s.muzzle.getWorldPosition(muzzle);
    e.flash.visible = true;
    e.muzzleFlashT = 0.05;
    e.flash.material.rotation = Math.random() * PI * 2;
    const fs = e.heavy ? rnd(1.15, 0.85) : rnd(0.95, 0.65);
    e.flash.scale.setScalar(fs);
    e.recoilT = 0.18;

    // accuracy model
    const waveAcc = 0.78 + (e.waveIdx || 0) * 0.1;
    let pHit = (e.heavy ? 0.34 : 0.3) * waveAcc;
    pHit *= clamp(1.12 - dist / 55, 0.45, 1.05);
    if (e.state === 'advance') pHit *= 0.62;
    if (playerInfo.moving) pHit *= 0.72;
    if (playerInfo.crouching) pHit *= 0.72;
    if (playerInfo.sprinting) pHit *= 0.6;
    if (!playerInfo.grounded) pHit *= 0.6;
    if (e.burst > 0) pHit *= 1.12; // later shots in the burst are tighter
    pHit = clamp(pHit, 0.05, 0.6);

    const hit = Math.random() < pHit;
    const target = playerPos.clone();
    if (hit) {
      target.x += rnd(0.12, -0.12); target.y += rnd(0.15, -0.2); target.z += rnd(0.12, -0.12);
    } else {
      const a = rnd(PI * 2), r = rnd(1.15, 0.35);
      target.x += Math.cos(a) * r; target.y += rnd(0.7, -0.5); target.z += Math.sin(a) * r;
    }
    // tracer
    this.world.fx.spawnBeam(muzzle, target, 0xffb45c, e.heavy ? 0.016 : 0.012, 0.075, 0.95);
    // muzzle light
    this.muzzleLight.position.copy(muzzle);
    this.muzzleLight.intensity = 34;
    this.muzzleLightT = 0.08;
    // smoke puff at the muzzle
    this.world.fx.spawnSprite({ kind: 'muzzle', x: muzzle.x, y: muzzle.y, z: muzzle.z, life: 0.09, size0: 0.5, size1: 0.9, color: 0xffc27a, opacity: 0.9, additive: true });
    this.world.fx.spawnSprite({ kind: 'smoke', x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: rnd(0.6, -0.6), vy: rnd(0.8, 0.2), vz: rnd(0.6, -0.6), life: 0.7, size0: 0.25, size1: 1.1, color: 0x8d8478, opacity: 0.28, drag: 1.4 });
    if (this.hooks.onShoot) this.hooks.onShoot(e, muzzle, dist, hit);
    if (hit) {
      if (this.hooks.onPlayerHit) this.hooks.onPlayerHit(e.heavy ? rnd(11, 7.5) : rnd(8.5, 5.5), e);
    } else if (this.hooks.onNearMiss) {
      this.hooks.onNearMiss(1 - pHit);
    }
  }
}
