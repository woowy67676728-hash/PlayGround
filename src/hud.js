/* DOM HUD, overlays, subtitles, compass, banners and prompts. */

const $ = id => document.getElementById(id);
const SPAWN = 360 * 2.4;

export class HUD {
  constructor() {
    this.el = {
      body: document.body,
      hud: $('hud'),
      mission: $('mission'), objTitle: $('objTitle'), objSub: $('objSub'),
      compassStrip: $('compassStrip'), compassRead: $('compassRead'),
      threat: $('threat'), threatLevel: $('threatLevel'), waveLabel: $('waveLabel'), hostileCount: $('hostileCount'),
      vitals: $('vitals'), hpText: $('hpText'), hpFill: $('hpFill'), stanceText: $('stanceText'), healthState: $('healthState'),
      weaponHud: $('weaponHud'), weaponName: $('weaponName'), weaponMode: $('weaponMode'),
      ammoMag: $('ammoMag'), ammoReserve: $('ammoReserve'), reloadMeter: $('reloadMeter'), reloadFill: $('reloadFill'),
      crosshair: $('crosshair'), hitmarker: $('hitmarker'),
      inspectCard: $('inspectCard'),
      hint: $('hint'),
      killfeed: $('killfeed'),
      waypoint: $('waypoint'), wpDist: $('wpDist'),
      interact: $('interactPrompt'), interactKey: $('interactKey'), interactSmall: $('interactSmall'), interactLabel: $('interactLabel'),
      radioPanel: $('radioPanel'),
      subtitle: $('subtitle'), subSpeaker: $('subSpeaker'), subText: $('subText'),
      banner: $('banner'), bannerKicker: $('bannerKicker'), bannerTitle: $('bannerTitle'), bannerSub: $('bannerSub'),
      blackout: $('blackout'), wakeFx: $('wakeFx'), scanlines: $('scanlines'),
      damageVignette: $('damageVignette'), lowVignette: $('lowVignette'),
      skipBtn: $('skipBtn'), soundBtn: $('soundBtn'),
      touch: $('touchControls'), scene: $('scene'),
      title: $('titleScreen'), end: $('endScreen'),
      endKicker: $('endKicker'), endTitle: $('endTitle'), endText: $('endText'),
      statKills: $('statKills'), statAcc: $('statAcc'), statHeads: $('statHeads'), statTime: $('statTime'),
      btnRetry: $('btnRetry'), endNote: $('endNote'),
      letterTop: $('letterTop'), letterBottom: $('letterBottom'),
      fatal: $('fatal'),
    };
    this.subT = 0; this.subDur = 0;
    this.hintT = 0; this.hintDur = 0;
    this.bannerT = 0;
    this.hitT = 0;
    this.dmgT = 0;
    this.dmgLevel = 0;
    this.radioT = 0;
    this.objectiveText = '';
    this.buildCompass();
  }

  /* ------------------------------- compass -------------------------------- */
  buildCompass() {
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    const frag = document.createDocumentFragment();
    for (let copy = -1; copy <= 1; copy++) {
      for (let b = 0; b < 360; b += 5) {
        const el = document.createElement('div');
        const major = b % 45 === 0;
        const mid = b % 15 === 0;
        el.className = 'c-tick' + (major ? ' major cardinal' : mid ? ' major' : '');
        el.style.position = 'absolute';
        el.style.left = (b * 2.4 + copy * SPAWN) + 'px';
        el.style.top = '0';
        el.style.width = '42px';
        el.style.marginLeft = '-21px';
        if (major) el.textContent = names[b];
        else if (mid) el.textContent = String(b).padStart(3, '0');
        else el.textContent = '';
        frag.appendChild(el);
      }
    }
    const strip = this.el.compassStrip;
    strip.style.position = 'absolute';
    strip.style.left = '0'; strip.style.top = '0';
    strip.style.width = '0'; strip.style.height = '42px';
    strip.style.willChange = 'transform';
    strip.appendChild(frag);
    this.compassW = 316;
  }

  setCompass(yaw) {
    // yaw = 0 looks north (-Z); positive yaw turns west
    let heading = ((-yaw * 180) / Math.PI) % 360;
    if (heading < 0) heading += 360;
    const cx = (this.el.compassStrip.parentElement.clientWidth || 316) / 2;
    const tx = cx - (heading + 360) * 2.4;
    this.el.compassStrip.style.transform = `translate3d(${tx.toFixed(1)}px,0,0)`;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const d = dirs[Math.round(heading / 45) % 8];
    this.el.compassRead.textContent = `${d} ${String(Math.round(heading) % 360).padStart(3, '0')}`;
  }

  /* ------------------------------- visibility ------------------------------ */
  showHud(on) { this.el.hud.classList.toggle('hidden', !on); }
  showTitle(on) { this.el.title.classList.toggle('hidden', !on); }
  setCinematic(on) { this.el.body.classList.toggle('cinematic', on); }
  showSkip(on) { this.el.skipBtn.classList.toggle('hidden', !on); }
  showBlackout(on, instant = false) {
    const b = this.el.blackout;
    b.classList.toggle('instant', instant && on);
    b.classList.toggle('show', on);
    if (!on) b.classList.remove('instant');
  }
  wakeFx(on) {
    this.el.wakeFx.classList.toggle('on', on);
    if (!on) this.el.wakeFx.style.opacity = '';
  }
  blurScene(on) { this.el.scene.classList.toggle('blurred', on); }
  setLowHealth(on) { this.el.lowVignette.classList.toggle('on', on); }

  /* ------------------------------- objective ------------------------------- */
  setObjective(title, sub) {
    if (this.objectiveText === title) { this.el.objSub.textContent = sub || ''; return; }
    this.objectiveText = title;
    this.el.objTitle.textContent = title;
    this.el.objSub.textContent = sub || '';
    this.el.mission.classList.remove('flash');
    // restart CSS animation
    void this.el.mission.offsetWidth;
    this.el.mission.classList.add('flash');
  }

  setWave(wave, total, hostiles, alert = false) {
    this.el.waveLabel.textContent = `WAVE ${wave} / ${total}`;
    this.el.hostileCount.textContent = `HOSTILES ${hostiles}`;
    this.el.threat.classList.toggle('alert', alert);
  }
  setThreat(level, alert = false) {
    this.el.threatLevel.textContent = level;
    this.el.threat.classList.toggle('alert', alert);
  }

  /* --------------------------------- vitals -------------------------------- */
  setVitals(hp, maxHp, crouching) {
    const v = Math.max(0, Math.round(hp));
    this.el.hpText.textContent = String(v);
    this.el.hpFill.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
    this.el.stanceText.textContent = crouching ? 'CROUCHED' : 'STANDING';
    const critical = hp <= 30;
    this.el.vitals.classList.toggle('critical', critical);
    this.el.healthState.textContent = critical ? 'CRITICAL' : hp < 65 ? 'WOUNDED' : 'STABLE';
  }

  /* --------------------------------- weapon -------------------------------- */
  setWeapon(info) {
    const w = this.el;
    w.weaponHud.classList.toggle('unarmed', !info.hasWeapon);
    w.weaponHud.classList.toggle('low', info.hasWeapon && info.mag <= 7 && info.mag > 0);
    w.weaponHud.classList.toggle('empty', info.hasWeapon && info.mag <= 0);
    if (!info.hasWeapon) {
      w.weaponName.textContent = 'UNARMED';
      w.weaponMode.textContent = 'NO WEAPON · FIND A RIFLE';
      w.ammoMag.textContent = '—';
      w.ammoReserve.textContent = '—';
    } else {
      w.weaponName.textContent = 'M4A1';
      w.weaponMode.textContent = info.reloading ? 'RELOADING' : info.inspecting ? 'INSPECTING' : info.ads ? 'AIMING · 5.56' : 'AUTO · 5.56×45';
      w.ammoMag.textContent = String(info.mag).padStart(2, '0');
      w.ammoReserve.textContent = String(info.reserve).padStart(3, '0');
    }
    w.reloadMeter.classList.toggle('on', !!info.reloading);
    if (info.reloading) w.reloadFill.style.width = `${Math.min(100, info.reloadK * 100)}%`;
    w.crosshair.classList.toggle('unarmed', !info.hasWeapon);
    w.crosshair.classList.toggle('ads', !!info.ads);
    w.crosshair.classList.toggle('enemy', !!info.enemy);
    w.crosshair.style.setProperty('--gap', `${(info.gap ?? 7).toFixed(1)}px`);
    w.crosshair.style.opacity = info.hidden ? '0' : '1';
  }

  hitmarker(kill, head) {
    const m = this.el.hitmarker;
    m.classList.remove('kill', 'head');
    if (kill) m.classList.add('kill');
    if (head) m.classList.add('head');
    m.classList.add('show');
    this.hitT = 0.14;
  }

  showInspect(on) { this.el.inspectCard.classList.toggle('show', on); this.el.hud.classList.toggle('inspecting', on); }

  addKill(text, { head = false, heavy = false } = {}) {
    const item = document.createElement('div');
    item.className = 'kf-item' + (head ? ' head' : '') + (heavy ? ' heavy' : '');
    item.innerHTML = text;
    this.el.killfeed.appendChild(item);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.removeChild(this.el.killfeed.firstChild);
    setTimeout(() => { item.classList.add('out'); setTimeout(() => item.remove(), 500); }, 4200);
  }

  /* ------------------------------ interactions ----------------------------- */
  showInteract(on, { key = 'E', small = 'INTERACT', label = '', pulse = true } = {}) {
    const el = this.el.interact;
    if (on) {
      this.el.interactKey.textContent = key;
      this.el.interactSmall.textContent = small;
      this.el.interactLabel.textContent = label;
    }
    el.classList.toggle('hidden', !on);
    el.classList.toggle('pulse', on && pulse);
  }

  showRadio(on, title = 'CONVOY SEVEN') {
    if (on && title) {
      const top = this.el.radioPanel.querySelector('.radio-top span:nth-child(2)');
      if (top) top.textContent = title;
    }
    this.el.radioPanel.classList.toggle('hidden', !on);
    if (on) this.radioT = 0.6;
  }

  /* -------------------------------- subtitles ------------------------------ */
  subtitle(speaker, html, dur = 3.6) {
    this.el.subSpeaker.textContent = speaker || '';
    this.el.subText.innerHTML = html;
    this.el.subtitle.classList.add('show');
    this.subDur = dur; this.subT = dur;
  }
  clearSubtitle() {
    this.el.subtitle.classList.remove('show');
    this.subT = 0;
  }

  banner(kicker, title, sub, dur = 3.6) {
    this.el.bannerKicker.textContent = kicker || '';
    this.el.bannerTitle.textContent = title || '';
    this.el.bannerSub.textContent = sub || '';
    this.el.banner.classList.remove('show');
    void this.el.banner.offsetWidth;
    this.el.banner.classList.add('show');
    this.bannerT = dur;
  }
  hideBanner() { this.el.banner.classList.remove('show'); this.bannerT = 0; }

  hint(html, dur = 4.5) {
    this.el.hint.innerHTML = html;
    this.el.hint.classList.add('show');
    this.hintDur = dur; this.hintT = dur;
  }
  hideHint() { this.el.hint.classList.remove('show'); this.hintT = 0; }

  /* -------------------------------- waypoint ------------------------------- */
  updateWaypoint(show, worldVec, camera, dist) {
    const wp = this.el.waypoint;
    if (!show) { wp.classList.add('hidden'); return; }
    const v = worldVec.clone().project(camera);
    const behind = v.z > 1;
    const w = window.innerWidth, h = window.innerHeight;
    if (behind) { v.x = -v.x; v.y = -v.y; }
    let x = (v.x * 0.5 + 0.5) * w;
    let y = (-v.y * 0.5 + 0.5) * h;
    const mx = 46, myTop = 96, myBot = 150;
    const clampedX = Math.max(mx, Math.min(w - mx, x));
    const clampedY = Math.max(myTop, Math.min(h - myBot, y));
    wp.classList.remove('hidden');
    wp.style.left = `${clampedX}px`;
    wp.style.top = `${clampedY}px`;
    this.el.wpDist.textContent = `${Math.max(0, Math.round(dist))} M`;
  }

  /* ---------------------------- vignette / damage --------------------------- */
  flashDamage(amount = 0.6) {
    this.dmgLevel = Math.max(this.dmgLevel, Math.min(1, amount));
    this.dmgT = 0.45;
    this.el.damageVignette.style.opacity = String(this.dmgLevel);
  }
  fadeDamage(dt) {
    if (this.dmgT > 0) {
      this.dmgT -= dt;
      if (this.dmgT <= 0) { this.dmgLevel = 0; this.el.damageVignette.style.opacity = '0'; }
    }
  }

  /* --------------------------------- screens -------------------------------- */
  showEnd({ fail = false, kicker, title, text, stats, note }) {
    const e = this.el;
    e.end.classList.remove('hidden');
    e.end.classList.toggle('fail', fail);
    e.endKicker.textContent = kicker;
    e.endTitle.textContent = title;
    e.endText.textContent = text;
    e.statKills.textContent = String(stats.kills);
    e.statAcc.textContent = `${stats.accuracy}%`;
    e.statHeads.textContent = String(stats.headshots);
    e.statTime.textContent = stats.time;
    e.endNote.textContent = note || '';
    e.btnRetry.textContent = fail ? 'RETRY FROM CHECKPOINT' : 'REPLAY CAMPAIGN';
  }
  hideEnd() { this.el.end.classList.add('hidden'); }

  fatal(msg) {
    this.el.fatal.textContent = msg;
    this.el.fatal.classList.remove('hidden');
  }

  /* --------------------------------- update -------------------------------- */
  update(dt) {
    if (this.subT > 0) {
      this.subT -= dt;
      if (this.subT <= 0) this.clearSubtitle();
    }
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.el.hint.classList.remove('show');
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.banner.classList.remove('show');
    }
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.el.hitmarker.classList.remove('show');
    }
    if (this.radioT > 0) {
      this.radioT += dt;
      if (this.radioT > 6.5) { this.el.radioPanel.classList.add('hidden'); this.radioT = 0; }
    }
    this.fadeDamage(dt);
  }
}
