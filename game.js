/* ============================================================
   Maki Wrap — a cozy 2D roll, wrap, unwrap & eat game
   ============================================================ */
(() => {
  'use strict';

  /* ---------- tiny helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pad2 = n => String(n).padStart(2, '0');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* private mode */ } },
  };
  const wait = ms => new Promise(res => setTimeout(res, ms));

  /* ============================================================
     INGREDIENTS
     Each preset has custom-drawn SVG art (viewBox 48x48).
     ============================================================ */
  const PRESETS = [
    {
      id: 'salmon', name: 'Salmon', tint: '#ffe3da', colors: ['#ff8c75', '#ffd3c6', '#f26d57'],
      art: `<g transform="rotate(-12 24 24)"><path d="M7 24c0-9 6-15 15-15h11c7 0 11 5 11 10v5c0 7-5 12-12 12H18C11 36 7 31 7 24z" fill="#ff8e77"/><path d="M12 21c6 0 10 2 13 7M20 15c5 1 8 3 11 8M30 13c4 1 6 3 8 6M11 28c4 1 7 2 10 5" stroke="#ffd9cf" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>`,
    },
    {
      id: 'tuna', name: 'Tuna', tint: '#ffe0e2', colors: ['#d94e5e', '#f7a1a8', '#b83647'],
      art: `<g transform="rotate(8 24 24)"><rect x="8" y="13" width="32" height="23" rx="6" fill="#d94e5e"/><path d="M8 17c4-4 28-4 32 0v4c-6-4-25-4-32 0z" fill="#ee7583" opacity=".8"/><path d="M14 19l8 12M23 16l8 13M32 19l4 7" stroke="#ffc7cb" stroke-width="2.3" stroke-linecap="round" opacity=".9"/></g>`,
    },
    {
      id: 'avocado', name: 'Avocado', tint: '#e7f1d2', colors: ['#7ab35a', '#d3e8a0', '#4f8a3d'],
      art: `<g transform="rotate(-18 24 24)"><path d="M24 5c8 0 12 7 13 16 1 11-4 20-13 20s-14-9-13-20C12 12 16 5 24 5z" fill="#6ea84f"/><path d="M24 9c6 0 9 6 10 13 1 8-3 15-10 15s-11-7-10-15c1-7 4-13 10-13z" fill="#cfe39a"/><circle cx="24" cy="26" r="5.6" fill="#8b5a34"/><circle cx="22.4" cy="24.4" r="1.9" fill="#c08c5c" opacity=".85"/></g>`,
    },
    {
      id: 'cucumber', name: 'Cucumber', tint: '#e2f2df', colors: ['#4f9b67', '#d7ecb8', '#8dc27a'],
      art: `<g><circle cx="19" cy="26" r="13" fill="#3f8f5a"/><circle cx="19" cy="26" r="10" fill="#d5eab2"/><g fill="#91c179"><ellipse cx="19" cy="20" rx="2.2" ry="3.2"/><ellipse cx="25" cy="26" rx="3.2" ry="2.2"/><ellipse cx="19" cy="32" rx="2.2" ry="3.2"/><ellipse cx="13" cy="26" rx="3.2" ry="2.2"/></g><circle cx="19" cy="26" r="2.2" fill="#eff7d9"/><circle cx="36" cy="18" r="10" fill="#3f8f5a"/><circle cx="36" cy="18" r="7.4" fill="#d5eab2"/><g fill="#91c179"><circle cx="36" cy="14.5" r="1.4"/><circle cx="39.5" cy="18" r="1.4"/><circle cx="36" cy="21.5" r="1.4"/><circle cx="32.5" cy="18" r="1.4"/></g><circle cx="36" cy="18" r="1.4" fill="#eff7d9"/><circle cx="37" cy="36" r="8.5" fill="#3f8f5a"/><circle cx="37" cy="36" r="6.2" fill="#d5eab2"/><circle cx="37" cy="36" r="1.6" fill="#eff7d9"/></g>`,
    },
    {
      id: 'tamago', name: 'Tamago', tint: '#fff1c2', colors: ['#f6c843', '#ffe38a', '#e4a92c'],
      art: `<g transform="rotate(-6 24 24)"><rect x="9" y="12" width="31" height="15" rx="5" fill="#f2bc37"/><rect x="7" y="23" width="34" height="16" rx="5" fill="#ffd85e"/><path d="M13 28h22M14 33h20" stroke="#e3a629" stroke-width="2.2" stroke-linecap="round"/><path d="M14 17h20" stroke="#ffe89c" stroke-width="2.3" stroke-linecap="round"/></g>`,
    },
    {
      id: 'shrimp', name: 'Shrimp', tint: '#ffe6da', colors: ['#ff9b7e', '#ffe0d2', '#f0675f'],
      art: `<g><path d="M38 13c-12-6-27 1-28 14-1 10 7 15 17 13" fill="none" stroke="#ff9b7e" stroke-width="11" stroke-linecap="round"/><path d="M16 22c3 2 5 5 6 9M24 17c4 2 6 5 7 9M32 17c3 1 5 3 6 6" stroke="#ffe1d4" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M34 6l11 3-8 8-8-4z" fill="#f0675f"/><path d="M37 9l6 2-4 4-4-2z" fill="#ffb3a8" opacity=".8"/></g>`,
    },
    {
      id: 'mango', name: 'Mango', tint: '#fff0c7', colors: ['#f9b93f', '#ffe08a', '#f29c28'],
      art: `<g transform="rotate(8 24 24)"><rect x="8" y="12" width="16" height="15" rx="4" fill="#f9b93f"/><rect x="24" y="10" width="16" height="16" rx="4" fill="#ffd05a"/><rect x="12" y="27" width="17" height="15" rx="4" fill="#ffc247"/><rect x="29" y="26" width="13" height="14" rx="4" fill="#f4a92f"/><path d="M12 16h8M28 14h8M16 31h9M32 30h6" stroke="#ffe89f" stroke-width="2.2" stroke-linecap="round"/></g>`,
    },
    {
      id: 'cream', name: 'Cream cheese', tint: '#fff6df', colors: ['#fff3d1', '#fffbf0', '#e7d2a6'],
      art: `<g transform="rotate(-8 24 24)"><rect x="10" y="12" width="28" height="25" rx="6" fill="#fff3d1"/><rect x="10" y="12" width="28" height="9" rx="5" fill="#fffbf0"/><path d="M16 26c4 2 9 2 13 0" stroke="#e8d6ae" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="33" cy="30" r="2" fill="#e6cfa1"/></g>`,
    },
    {
      id: 'crab', name: 'Crab stick', tint: '#ffe7e0', colors: ['#ef5f58', '#fff5e8', '#ff9b91'],
      art: `<g transform="rotate(-28 24 24)"><rect x="5" y="18" width="38" height="13" rx="6.5" fill="#fff5e8"/><path d="M8 18h8v13H8a3 3 0 01-3-3v-7a3 3 0 013-3z" fill="#ef5f58"/><rect x="20" y="18" width="5" height="13" fill="#ef5f58" opacity=".8"/><path d="M31 18h7a5 5 0 015 5v3a5 5 0 01-5 5h-7z" fill="#ef5f58"/><path d="M7 24.5h34" stroke="#f7b3aa" stroke-width="1.6" opacity=".8"/></g>`,
    },
    {
      id: 'tofu', name: 'Tofu', tint: '#f6eede', colors: ['#f7efd9', '#fffaf0', '#d6c6a5'],
      art: `<g transform="rotate(6 24 24)"><rect x="10" y="11" width="29" height="27" rx="6" fill="#f7efd9"/><path d="M10 18c6-5 22-5 29 0v5c-8-4-21-4-29 0z" fill="#fffaf0"/><rect x="10" y="33" width="29" height="5" rx="2.5" fill="#e4d5b5"/><circle cx="18" cy="23" r="1.8" fill="#79ab62"/><circle cx="24" cy="29" r="1.6" fill="#79ab62"/><circle cx="31" cy="21" r="1.4" fill="#79ab62"/><path d="M15 29c4 2 11 2 16 0" stroke="#e0d0b0" stroke-width="2" fill="none" stroke-linecap="round"/></g>`,
    },
    {
      id: 'carrot', name: 'Carrot', tint: '#ffe8d2', colors: ['#f28c3c', '#ffc382', '#e27626'],
      art: `<g transform="rotate(-18 24 24)"><rect x="11" y="11" width="11" height="31" rx="5.5" fill="#f28c3c"/><rect x="26" y="7" width="11" height="32" rx="5.5" fill="#ffa552"/><path d="M16.5 17v4M31.5 14v4M16.5 31v4M31.5 28v4" stroke="#ffd3a1" stroke-width="2.2" stroke-linecap="round"/></g>`,
    },
    {
      id: 'crunch', name: 'Crunch', tint: '#f9e9c9', colors: ['#e7aa4f', '#f8ce80', '#cb8a35'],
      art: `<g><circle cx="16" cy="20" r="7.5" fill="#e7aa4f"/><circle cx="31" cy="15" r="6.5" fill="#f6c56b"/><circle cx="28" cy="30" r="8" fill="#eab257"/><circle cx="14" cy="33" r="5.5" fill="#f6c56b"/><path d="M12 19l5 2M28 15l4 1M24 30l5-1M12 33l4 1" stroke="#ffe0a3" stroke-width="2" stroke-linecap="round"/><circle cx="21" cy="25" r="2.2" fill="#c98a34"/></g>`,
    },
  ];
  const PRESET_BY_ID = Object.fromEntries(PRESETS.map(p => [p.id, p]));

  const CUSTOM_EMOJI = ['🥓', '🍍', '🌶️', '🍄', '🧄', '🥩', '🍗', '🥚', '🍅', '🫑', '🌽', '🥜', '🍯', '🍫', '🧅', '🥦', '🌿', '🍋'];
  const CUSTOM_TINTS = [
    ['#ff9b85', '#ffe0d6', '#ffece5'],
    ['#f6b53c', '#ffe6a6', '#fff4d1'],
    ['#8fbf5a', '#d9edb8', '#edf6df'],
    ['#e2634c', '#ffc2b3', '#ffe3dc'],
    ['#d68b4b', '#f6d0a6', '#fbead7'],
    ['#b97ad1', '#e8cdf4', '#f6eafb'],
    ['#5ba5b8', '#c3e3ea', '#e5f4f7'],
    ['#e26f9a', '#ffd0e0', '#ffeaf1'],
  ];

  function makeCustom(name) {
    const h = hashStr(name.toLowerCase());
    const pal = CUSTOM_TINTS[h % CUSTOM_TINTS.length];
    const emoji = CUSTOM_EMOJI[(h >>> 5) % CUSTOM_EMOJI.length];
    const color = pal[0], light = pal[1], tint = pal[2];
    return {
      id: 'custom-' + h.toString(36) + '-' + (customSeq++),
      name, custom: true, emoji, color, light, tint,
      colors: [color, light, color],
      art: `<g><rect x="5" y="5" width="38" height="38" rx="12" fill="${light}"/><rect x="5" y="5" width="38" height="38" rx="12" fill="none" stroke="${color}" stroke-width="2" stroke-opacity=".45"/><text x="24" y="32" text-anchor="middle" font-size="25">${emoji}</text></g>`,
    };
  }

  /* ============================================================
     AUDIO — tiny WebAudio synth, no asset files needed
     ============================================================ */
  const sound = (() => {
    let ctx = null, master = null;
    const ensure = () => {
      if (muted) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination); } catch { return null; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    };
    const tone = (freq, dur = 0.12, opts = {}) => {
      const c = ensure(); if (!c) return;
      const { type = 'sine', gain = 0.08, when = 0, slide = null, attack = 0.008 } = opts;
      const t0 = c.currentTime + when;
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(master); osc.start(t0); osc.stop(t0 + dur + 0.03);
    };
    const noise = (dur = 0.15, opts = {}) => {
      const c = ensure(); if (!c) return;
      const { gain = 0.07, freq = 1400, q = 0.8, type = 'bandpass', when = 0 } = opts;
      const t0 = c.currentTime + when;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt).connect(g).connect(master); src.start(t0); src.stop(t0 + dur + 0.02);
    };
    return {
      tap() { tone(520, 0.06, { type: 'sine', gain: 0.06, slide: 660 }); },
      add() { tone(620, 0.07, { type: 'triangle', gain: 0.075 }); tone(880, 0.1, { type: 'triangle', gain: 0.075, when: 0.06 }); },
      remove() { tone(420, 0.08, { type: 'triangle', gain: 0.06, slide: 280 }); },
      step() { tone(392, 0.09, { type: 'sine', gain: 0.07 }); tone(587, 0.13, { type: 'sine', gain: 0.07, when: 0.07 }); },
      tick() { tone(880, 0.025, { type: 'square', gain: 0.018 }); },
      swish() { noise(0.18, { gain: 0.055, freq: 1800, q: 0.7 }); },
      rollDone() { [523, 659, 784].forEach((f, i) => tone(f, 0.15, { type: 'triangle', gain: 0.075, when: i * 0.075 })); noise(0.12, { gain: 0.04, freq: 900 }); },
      wrapDone() { noise(0.28, { gain: 0.07, freq: 2600, q: 1.1 }); [784, 1046, 1318].forEach((f, i) => tone(f, 0.13, { type: 'sine', gain: 0.06, when: 0.09 + i * 0.06 })); },
      tabReady() { tone(740, 0.07, { type: 'triangle', gain: 0.06 }); tone(988, 0.11, { type: 'triangle', gain: 0.06, when: 0.07 }); },
      unwrapDone() { noise(0.24, { gain: 0.07, freq: 3200, q: 1.2 }); [659, 784, 988, 1318].forEach((f, i) => tone(f, 0.16, { type: 'sine', gain: 0.07, when: 0.08 + i * 0.06 })); },
      bite() { noise(0.08, { gain: 0.11, freq: 1100, q: 0.9 }); noise(0.06, { gain: 0.07, freq: 2400, q: 1.4, when: 0.07 }); tone(170, 0.1, { type: 'sine', gain: 0.07, slide: 95 }); },
      win() {
        const notes = [523, 659, 784, 1046, 988, 1046, 1318];
        notes.forEach((f, i) => tone(f, 0.2, { type: 'triangle', gain: 0.075, when: i * 0.095 }));
        [523, 659, 784, 1046].forEach(f => tone(f, 0.7, { type: 'sine', gain: 0.035, when: 0.72 }));
        noise(0.35, { gain: 0.035, freq: 5000, q: 0.6, when: 0.05 });
      },
      nudge() { tone(220, 0.09, { type: 'triangle', gain: 0.06, slide: 180 }); tone(220, 0.09, { type: 'triangle', gain: 0.06, when: 0.12, slide: 180 }); },
    };
  })();

  /* ============================================================
     STATE
     ============================================================ */
  let customSeq = 0;
  let muted = !!store.get('makiWrapMuted', false);
  const customItems = [];
  const EAT_PIECES = 6;
  const TINTS = {
    fill: '#fff3df', roll: '#eef5e2', wrap: '#e8f4f3', eat: '#fff0e2',
  };
  const state = {
    step: 'fill',
    selected: ['salmon', 'avocado', 'mango'],
    rollProgress: 0,
    wrapProgress: 0,
    eatPhase: 'wrapped',       // wrapped | unwrapping | pieces | done
    unwrapProgress: 0,
    eaten: [],                 // piece indices already eaten
    rollsEaten: store.get('makiWrapRolls', 0) || 0,
    muted,
    auto: null,
    done: { roll: false, wrap: false },
  };

  function getIngredient(id) {
    return PRESET_BY_ID[id] || customItems.find(c => c.id === id);
  }
  function selectedItems() {
    return state.selected.map(getIngredient).filter(Boolean);
  }
  function displayColor(ing) { return ing.color || ing.colors[0]; }
  function displayLight(ing) { return ing.light || ing.colors[1]; }

  /* ============================================================
     SVG BUILDING BLOCKS
     ============================================================ */
  const SVG_DEFS = `
    <linearGradient id="matGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b3cc92"/><stop offset=".5" stop-color="#94b478"/><stop offset="1" stop-color="#7fa263"/>
    </linearGradient>
    <linearGradient id="noriGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a5341"/><stop offset="1" stop-color="#163125"/>
    </linearGradient>
    <linearGradient id="rollBodyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#346651"/><stop offset=".38" stop-color="#214a38"/><stop offset="1" stop-color="#11281e"/>
    </linearGradient>
    <linearGradient id="pinGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#d9a854"/><stop offset=".45" stop-color="#f6dc9f"/><stop offset="1" stop-color="#c68f3d"/>
    </linearGradient>
    <linearGradient id="cartonGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f06a50"/><stop offset=".55" stop-color="#e85840"/><stop offset="1" stop-color="#c9432f"/>
    </linearGradient>
    <linearGradient id="filmGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#eefcfb" stop-opacity=".56"/><stop offset=".5" stop-color="#c4eef0" stop-opacity=".24"/><stop offset="1" stop-color="#e4faf9" stop-opacity=".46"/>
    </linearGradient>
    <linearGradient id="plateGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffdf7"/><stop offset="1" stop-color="#efe5d3"/>
    </linearGradient>
    <linearGradient id="noriBodyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2d5c47"/><stop offset="1" stop-color="#122a20"/>
    </linearGradient>
    <pattern id="ricePat" width="26" height="20" patternUnits="userSpaceOnUse">
      <rect width="26" height="20" fill="#fffaf0"/>
      <ellipse cx="6" cy="6" rx="3.5" ry="1.6" fill="#eee2ce" transform="rotate(24 6 6)"/>
      <ellipse cx="19" cy="5" rx="3" ry="1.4" fill="#f4ead9" transform="rotate(-30 19 5)"/>
      <ellipse cx="13" cy="14" rx="3.6" ry="1.6" fill="#eee2ce" transform="rotate(-18 13 14)"/>
      <ellipse cx="23" cy="16" rx="2.4" ry="1.2" fill="#f4ead9" transform="rotate(35 23 16)"/>
    </pattern>
    <pattern id="ricePatSmall" width="15" height="11" patternUnits="userSpaceOnUse">
      <rect width="15" height="11" fill="#fffaf0"/>
      <ellipse cx="4" cy="3.4" rx="2.1" ry="0.95" fill="#eee2ce" transform="rotate(25 4 3.4)"/>
      <ellipse cx="11" cy="8" rx="2" ry="0.9" fill="#f1e7d6" transform="rotate(-22 11 8)"/>
    </pattern>
    <pattern id="noriSpecks" width="40" height="34" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="8" r="1.4" fill="#5c967c" opacity=".45"/>
      <circle cx="24" cy="5" r="1" fill="#7fb89e" opacity=".35"/>
      <circle cx="34" cy="19" r="1.6" fill="#0a1a12" opacity=".35"/>
      <circle cx="14" cy="25" r="1.1" fill="#5c967c" opacity=".4"/>
      <circle cx="28" cy="30" r="1.3" fill="#7fb89e" opacity=".3"/>
      <ellipse cx="18" cy="15" rx="2.2" ry="1" fill="#5c967c" opacity=".3" transform="rotate(30 18 15)"/>
    </pattern>
    <filter id="softShadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#5a3c18" flood-opacity=".26"/>
    </filter>
    <filter id="smallShadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#3e2a12" flood-opacity=".28"/>
    </filter>
    <filter id="tinyShadow" x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#3e2a12" flood-opacity=".3"/>
    </filter>
  `;

  function matSVG(x, y, w, h, rx = 26, o = {}) {
    let slats = '';
    for (let sy = y + 17; sy < y + h - 9; sy += 13) {
      slats += `<line x1="${x + 13}" y1="${sy}" x2="${x + w - 13}" y2="${sy}" stroke="#567a49" stroke-width="2" opacity=".42"/>`;
      slats += `<line x1="${x + 13}" y1="${sy + 2.5}" x2="${x + w - 13}" y2="${sy + 2.5}" stroke="#d4e4b8" stroke-width="1.3" opacity=".32"/>`;
    }
    const b1 = x + w * 0.085, b2 = x + w * 0.915;
    return `
      <g ${o.noShadow ? '' : 'filter="url(#softShadow)"'}>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="url(#matGrad)"/>
      </g>
      <rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" rx="${rx - 8}" fill="none" stroke="#e1edc8" stroke-width="2" opacity=".45"/>
      ${slats}
      <g opacity=".92">
        <line x1="${b1}" y1="${y + 7}" x2="${b1}" y2="${y + h - 7}" stroke="#8d6c3e" stroke-width="6" stroke-linecap="round" opacity=".35"/>
        <line x1="${b1}" y1="${y + 7}" x2="${b1}" y2="${y + h - 7}" stroke="#e8d19b" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>
        <line x1="${b2}" y1="${y + 7}" x2="${b2}" y2="${y + h - 7}" stroke="#8d6c3e" stroke-width="6" stroke-linecap="round" opacity=".35"/>
        <line x1="${b2}" y1="${y + 7}" x2="${b2}" y2="${y + h - 7}" stroke="#e8d19b" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>
      </g>`;
  }

  /* A cluster of colourful filling blobs clipped inside an ellipse. */
  function fillingCluster(items, cx, cy, rx, ry, id) {
    const n = items.length;
    if (!n) return { defs: '', body: '' };
    const shapes = [];
    const blob = (ing, x, y, w, h, rot = 0) => {
      const fill = displayColor(ing), light = displayLight(ing);
      shapes.push(`<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(1)})">
        <ellipse rx="${w.toFixed(2)}" ry="${h.toFixed(2)}" fill="${fill}"/>
        <ellipse cx="${(-w * 0.22).toFixed(2)}" cy="${(-h * 0.28).toFixed(2)}" rx="${(w * 0.48).toFixed(2)}" ry="${(h * 0.34).toFixed(2)}" fill="${light}" opacity=".72"/>
      </g>`);
    };
    if (n === 1) {
      blob(items[0], cx, cy, rx * 1.65, ry * 1.72, -8);
      shapes.push(`<ellipse cx="${cx - rx * 0.38}" cy="${cy - ry * 0.42}" rx="${rx * 0.34}" ry="${ry * 0.22}" fill="#fff" opacity=".26" transform="rotate(-24 ${cx - rx * 0.38} ${cy - ry * 0.42})"/>`);
    } else if (n === 2) {
      blob(items[0], cx, cy - ry * 0.86, rx * 1.82, ry * 1.12, -4);
      blob(items[1], cx, cy + ry * 0.86, rx * 1.82, ry * 1.12, 3);
    } else {
      const outerCount = n <= 8 ? n : Math.ceil(n * 0.6);
      const innerCount = n - outerCount;
      const k = Math.min(1, Math.sqrt(8 / n));
      const few = n <= 5;
      const outerW = rx * (few ? 0.82 : 0.94) * k, outerH = ry * (few ? 0.72 : 0.86) * k;
      for (let i = 0; i < outerCount; i++) {
        const a = -Math.PI / 2 + (i / outerCount) * Math.PI * 2;
        const rad = n <= 3 ? 0.66 : n <= 5 ? 0.84 : 0.76;
        blob(items[i % n], cx + Math.cos(a) * rx * rad, cy + Math.sin(a) * ry * rad, outerW, outerH, (i * 37) % 50 - 25);
      }
      for (let i = 0; i < innerCount; i++) {
        const a = -Math.PI / 2 + ((i + 0.5) / innerCount) * Math.PI * 2;
        blob(items[(outerCount + i) % n], cx + Math.cos(a) * rx * 0.33, cy + Math.sin(a) * ry * 0.34, outerW * 0.86, outerH * 0.86, (i * 43) % 50 - 25);
      }
    }
    return {
      defs: `<clipPath id="${id}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath>`,
      body: `<g clip-path="url(#${id})">${shapes.join('')}</g>`,
    };
  }

  /* A complete rolled sushi log (viewed from the side with its cut face on the right). */
  function rollLogSVG(x0, y0, x1, y1, id, o = {}) {
    const w = Math.max(8, x1 - x0), h = y1 - y0, cy = (y0 + y1) / 2;
    const r = Math.min(w / 2, h / 2);
    const capRX = Math.min(o.capRX || 19, Math.max(5, w * 0.36));
    const capRY = h / 2 - 3;
    const items = o.items || selectedItems();
    const clip = fillingCluster(items, x1, cy, capRX * 0.64, capRY - 6, id + '-cap');
    const sheen = [];
    const marks = [0.14, 0.32, 0.52, 0.7, 0.86];
    marks.forEach((f, i) => {
      const sx = x0 + w * f;
      if (sx > x1 - 22) return;
      sheen.push(`<path d="M${sx.toFixed(1)} ${(y0 + 10).toFixed(1)} q ${i % 2 ? -13 : 13} ${(h * 0.28).toFixed(1)} 0 ${(h * 0.55).toFixed(1)}" fill="none" stroke="#4f8a6e" stroke-width="6" stroke-linecap="round" opacity=".28"/>`);
      sheen.push(`<path d="M${(sx + 8).toFixed(1)} ${(y0 + 22).toFixed(1)} q ${i % 2 ? -9 : 9} ${(h * 0.2).toFixed(1)} 0 ${(h * 0.4).toFixed(1)}" fill="none" stroke="#c8ead8" stroke-width="2.2" stroke-linecap="round" opacity=".22"/>`);
    });
    const capOpacity = o.capOpacity === undefined ? 1 : o.capOpacity;
    return `
      <g class="roll-log">
        <ellipse cx="${(x0 + w / 2).toFixed(1)}" cy="${(y1 + 13).toFixed(1)}" rx="${(w * 0.46 + 12).toFixed(1)}" ry="16" fill="#4b3215" opacity=".2"/>
        <g filter="url(#smallShadow)">
          <rect x="${x0.toFixed(1)}" y="${y0}" width="${w.toFixed(1)}" height="${h}" rx="${r.toFixed(1)}" fill="url(#rollBodyGrad)"/>
        </g>
        <rect x="${x0.toFixed(1)}" y="${y0}" width="${w.toFixed(1)}" height="${h}" rx="${r.toFixed(1)}" fill="url(#noriSpecks)" opacity=".75"/>
        ${sheen.join('')}
        <rect x="${(x0 + w * 0.2).toFixed(1)}" y="${(y0 + 8).toFixed(1)}" width="${Math.max(0, w * 0.44 - 16).toFixed(1)}" height="9" rx="4.5" fill="#ffffff" opacity=".09"/>
        <g opacity="${capOpacity.toFixed(2)}">
          <ellipse cx="${x1.toFixed(1)}" cy="${cy}" rx="${capRX.toFixed(1)}" ry="${capRY.toFixed(1)}" fill="#153528" stroke="#0c2119" stroke-width="2.5"/>
          <ellipse cx="${x1.toFixed(1)}" cy="${cy}" rx="${(capRX * 0.8).toFixed(1)}" ry="${(capRY - 5).toFixed(1)}" fill="#fffaf0"/>
          <ellipse cx="${x1.toFixed(1)}" cy="${cy}" rx="${(capRX * 0.8).toFixed(1)}" ry="${(capRY - 5).toFixed(1)}" fill="#fffaf0"/>
          ${clip.defs}
          ${clip.body}
          <path d="M${(x1 - capRX * 0.72).toFixed(1)} ${(cy - capRY * 0.55).toFixed(1)} q ${(capRX * 0.5).toFixed(1)} ${(-capRY * 0.32).toFixed(1)} ${(capRX * 1.25).toFixed(1)} ${(-capRY * 0.08).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".32"/>
        </g>
      </g>`;
  }

  function sparkle(x, y, s = 1, color = '#fff6da', opacity = 0.9) {
    return `<path d="M${x} ${y - 12 * s} Q${x + 2 * s} ${y - 2 * s} ${x + 12 * s} ${y} Q${x + 2 * s} ${y + 2 * s} ${x} ${y + 12 * s} Q${x - 2 * s} ${y + 2 * s} ${x - 12 * s} ${y} Q${x - 2 * s} ${y - 2 * s} ${x} ${y - 12 * s}Z" fill="${color}" opacity="${opacity}"/>`;
  }

  /* ============================================================
     SCENE 1 — FILL
     ============================================================ */
  function fillSceneSVG() {
    const items = selectedItems(), n = items.length;
    const maxShow = 15, show = Math.min(n, maxShow);
    let cols, rows, size;
    if (show <= 1) { cols = 1; rows = 1; } else if (show <= 3) { cols = show; rows = 1; } else if (show <= 4) { cols = 2; rows = 2; } else if (show <= 9) { cols = 3; rows = Math.ceil(show / 3); } else if (show <= 12) { cols = 4; rows = 3; } else { cols = 5; rows = 3; }
    const cellW = 398 / cols, cellH = 128 / rows;
    size = Math.min(cellW * 0.86, cellH * 0.96, 104);
    let fillings = '';
    for (let i = 0; i < show; i++) {
      const ing = items[i];
      const r = Math.floor(i / cols), c = i % cols;
      const inRow = r === rows - 1 ? show - r * cols : cols;
      const x = 380 + (c - (inRow - 1) / 2) * cellW;
      const y = 279 + (r - (rows - 1) / 2) * cellH;
      const rot = ((hashStr(ing.id) % 13) - 6) * 0.9;
      fillings += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <g class="filling-pop" style="animation-delay:${i * 24}ms">
          <g transform="scale(${(size / 48).toFixed(3)}) translate(-24 -24) rotate(${rot.toFixed(1)})">${ing.art}</g>
        </g>
      </g>`;
    }
    const placeholder = !n ? `
      <g>
        <rect x="234" y="247" width="292" height="64" rx="32" fill="#fffdf8" fill-opacity=".9" stroke="#d6c5a9" stroke-width="2.5" stroke-dasharray="8 8"/>
        <circle cx="270" cy="279" r="14" fill="#e85840"/>
        <path d="M270 272v14M263 279h14" stroke="#fff8ea" stroke-width="3" stroke-linecap="round"/>
        <text x="294" y="286" class="placeholder-text">Pick a filling to start!</text>
      </g>` : '';
    const more = n > maxShow ? `
      <g transform="translate(574 347)">
        <rect x="-39" y="-14" width="78" height="28" rx="14" fill="#1e392c"/>
        <text x="0" y="5" text-anchor="middle" font-size="13" font-weight="600" fill="#fff6e6">+${n - maxShow} more</text>
      </g>` : '';
    return `<svg class="scene-svg" viewBox="0 0 760 520" role="img" aria-label="Bamboo mat with a sheet of nori and rice, topped with ${n} filling${n === 1 ? '' : 's'}">
      <defs>${SVG_DEFS}</defs>
      ${matSVG(74, 140, 612, 276, 28)}
      <g filter="url(#smallShadow)">
        <rect x="140" y="178" width="480" height="204" rx="22" fill="url(#noriGrad)"/>
      </g>
      <rect x="140" y="178" width="480" height="204" rx="22" fill="url(#noriSpecks)" opacity=".6"/>
      <rect x="154" y="192" width="452" height="176" rx="14" fill="url(#ricePat)" stroke="#efe3d0" stroke-width="2"/>
      <rect x="154" y="192" width="452" height="176" rx="14" fill="none" stroke="#d9c8ae" stroke-width="1.5" opacity=".5"/>
      ${fillings}
      ${placeholder}
      ${more}
      ${n ? `<g opacity=".9">${sparkle(128, 176, .55, '#fff8e8', .85)}${sparkle(636, 386, .45, '#fff8e8', .7)}</g>` : ''}
    </svg>`;
  }

  /* ============================================================
     SCENE 2 — ROLL
     ============================================================ */
  const ROLL = { sheetL: 150, sheetR: 610, sheetY: 196, sheetH: 168, matX: 76, matY: 144, matW: 608, matH: 268 };
  function rollSceneSVG() {
    const p = state.rollProgress, done = p >= 1;
    const rollX = lerp(ROLL.sheetL, ROLL.sheetR, p);
    const items = selectedItems();
    const n = items.length;
    let ribbons = '';
    if (!done) {
      const shown = items.slice(0, 22);
      const rn = shown.length;
      const gap = rn > 14 ? 1.5 : 3;
      const h = Math.min(18, Math.max(3, (132 - (rn - 1) * gap) / Math.max(1, rn)));
      const total = rn * h + (rn - 1) * gap;
      const yStart = 279 - total / 2;
      const xa = Math.max(167, rollX + 7), xb = 593;
      if (xb - xa > 9.5) {
        shown.forEach((ing, i) => {
          const y = yStart + i * (h + gap);
          ribbons += `<rect x="${xa.toFixed(1)}" y="${y.toFixed(1)}" width="${(xb - xa).toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(h / 2, 7).toFixed(1)}" fill="${displayColor(ing)}"/>`;
          if (h >= 6.5) ribbons += `<rect x="${(xa + 4).toFixed(1)}" y="${(y + h * 0.2).toFixed(1)}" width="${(xb - xa - 8).toFixed(1)}" height="${Math.max(1.6, h * 0.2).toFixed(1)}" rx="${(h * 0.1).toFixed(1)}" fill="#ffffff" opacity=".32"/>`;
          if (h >= 10) ribbons += `<rect x="${(xa + 4).toFixed(1)}" y="${(y + h * 0.68).toFixed(1)}" width="${(xb - xa - 8).toFixed(1)}" height="${Math.max(1.2, h * 0.12).toFixed(1)}" rx="2" fill="#000000" opacity=".1"/>`;
        });
      }
    }
    let log = '';
    if (p > 0.004) {
      log = rollLogSVG(done ? 126 : 124, 198, done ? 612 : rollX, 360, 'rollCap', {
        items, capRX: 17, capOpacity: done ? 1 : clamp((p - 0.004) / 0.08),
      });
    }
    let roller = '';
    if (!done) {
      const cap = (yy) => `<rect x="${(rollX - 27).toFixed(1)}" y="${yy}" width="54" height="28" rx="14" fill="#e85840" stroke="#b93e2b" stroke-width="2.5"/><circle cx="${rollX.toFixed(1)}" cy="${yy + 14}" r="4.5" fill="#ffd8a0" opacity=".85"/>`;
      let bambooLines = '';
      for (let yy = 218; yy <= 342; yy += 25) bambooLines += `<line x1="${(rollX - 17).toFixed(1)}" y1="${yy}" x2="${(rollX + 17).toFixed(1)}" y2="${yy}" stroke="#b07c30" stroke-width="2.2" opacity=".55"/><line x1="${(rollX - 17).toFixed(1)}" y1="${yy + 2}" x2="${(rollX + 17).toFixed(1)}" y2="${yy + 2}" stroke="#fff0c6" stroke-width="1.2" opacity=".5"/>`;
      roller = `
        <g class="roller" filter="url(#smallShadow)">
          <rect x="${(rollX - 21).toFixed(1)}" y="160" width="42" height="242" rx="21" fill="url(#pinGrad)" stroke="#a8772f" stroke-width="3"/>
          ${bambooLines}
          <circle cx="${rollX.toFixed(1)}" cy="281" r="14" fill="#fff7e3" stroke="#a8772f" stroke-width="2.2"/>
          <path d="M${(rollX - 5).toFixed(1)} 275 h8 m-2.5 -3.5 l3.5 3.5 l-3.5 3.5 m3 -3.5 h-8" fill="none" stroke="#7e5a26" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(1 6)"/>
          ${cap(146)}${cap(388)}
        </g>`;
    }
    const finishFlair = done ? `
      <g>
        ${sparkle(676, 142, .75, '#fff7dc', .95)}${sparkle(92, 140, .55, '#fff7dc', .8)}${sparkle(664, 396, .5, '#f7c346', .9)}
        <g transform="translate(606 138) rotate(6)">
          <rect x="-78" y="-19" width="156" height="38" rx="19" fill="#fff8ea" stroke="#e85840" stroke-width="2.6" stroke-dasharray="6 5"/>
          <text x="0" y="5.5" text-anchor="middle" class="svg-sticker-text" font-size="14.5" fill="#c8422e">TIGHT ROLL!</text>
        </g>
      </g>` : '';
    return `<svg class="scene-svg" viewBox="0 0 760 520" role="img" aria-label="Rolling the sushi with a bamboo roller, ${Math.round(p * 100)} percent complete">
      <defs>${SVG_DEFS}</defs>
      ${matSVG(ROLL.matX, ROLL.matY, ROLL.matW, ROLL.matH, 28)}
      ${done ? '' : `
        <g filter="url(#smallShadow)">
          <rect x="${ROLL.sheetL}" y="${ROLL.sheetY}" width="${ROLL.sheetR - ROLL.sheetL}" height="${ROLL.sheetH}" rx="22" fill="url(#noriGrad)"/>
        </g>
        <rect x="${ROLL.sheetL}" y="${ROLL.sheetY}" width="${ROLL.sheetR - ROLL.sheetL}" height="${ROLL.sheetH}" rx="22" fill="url(#noriSpecks)" opacity=".6"/>
        <rect x="163" y="209" width="434" height="142" rx="13" fill="url(#ricePat)" stroke="#efe3d0" stroke-width="2"/>
        ${ribbons}
        <rect x="150" y="196" width="460" height="168" rx="22" fill="none" stroke="#0f241a" stroke-width="2.5" opacity=".55"/>
      `}
      ${log}
      ${roller}
      ${finishFlair}
    </svg>`;
  }

  /* ============================================================
     SCENE 3 — WRAP
     ============================================================ */
  const WRAP = { filmStart: 114, filmEnd: 630, filmY: 190, filmH: 180, handleX0: 128 };
  function filmSheen(x0, x1, y, h) {
    const width = Math.max(0, x1 - x0);
    if (width < 6) return '';
    const xs = [42, 128, 214, 300, 386, 472, 558, 644, 730];
    let sheen = '';
    xs.forEach((sx, i) => {
      sheen += `<path d="M${sx} ${y + h} L${sx + 112} ${y}" stroke="#ffffff" stroke-width="${i % 2 ? 12 : 20}" opacity="${i % 2 ? .13 : .23}"/>`;
    });
    let sheen2 = '';
    xs.forEach((sx, i) => {
      sheen2 += `<path d="M${sx + 48} ${y + h} L${sx + 128} ${y}" stroke="#74c3cb" stroke-width="3" opacity=".18"/>`;
    });
    const crinkles = [173, 214, 258, 306, 352, 404, 458, 512, 566, 610].map((cx, i) => {
      const yy = y + 20 + ((i * 29) % 28);
      return `<path d="M${cx} ${yy} l${i % 2 ? 13 : -11} 17 l${i % 2 ? -8 : 9} 18 l${i % 2 ? 10 : -7} 19" fill="none" stroke="#7ccbd1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".42"/>`;
    }).join('');
    const glints = [188, 278, 380, 478, 572].map((gx, i) => sparkle(gx, y + 38 + (i % 2) * 96, i % 2 ? .38 : .5, '#ffffff', .72)).join('');
    return `<g clip-path="url(#filmClip)">
      <rect x="${x0}" y="${y}" width="${width}" height="${h}" fill="url(#filmGrad)"/>
      ${sheen}${sheen2}${crinkles}${glints}
    </g>
    <rect x="${x0}" y="${y}" width="${width}" height="${h}" rx="14" fill="none" stroke="#78c3c8" stroke-width="2.5" opacity=".85"/>`;
  }

  function pullTabSVG(x, cy, rot = 0, extra = '') {
    return `<g class="${extra}" transform="translate(${x.toFixed(1)} ${cy}) rotate(${rot.toFixed(2)})" filter="url(#smallShadow)">
      <rect x="-30" y="-31" width="104" height="62" rx="15" fill="#e85840" stroke="#fff6e6" stroke-width="3.5"/>
      <g clip-path="url(#tabClip)" opacity=".9">
        <path d="M-46 34 L4 -34 M-20 36 L32 -34 M8 36 L60 -34 M34 36 L88 -34" stroke="#ffe7c6" stroke-width="10" opacity=".26"/>
      </g>
      <rect x="-30" y="-31" width="104" height="62" rx="15" fill="none" stroke="#b83c2a" stroke-width="1.5" opacity=".55"/>
      <text x="8" y="7.5" text-anchor="middle" class="svg-sticker-text" font-size="22" fill="#fff8ea">PULL</text>
      <circle cx="54" cy="0" r="8" fill="#fff6e6" stroke="#a83323" stroke-width="3"/>
      <path d="M-20 -12v24M-14 -12v24" stroke="#fff3dd" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>
    </g>`;
  }

  function wrapSceneSVG() {
    const p = state.wrapProgress, done = p >= 1;
    const items = selectedItems();
    const handleX = lerp(WRAP.handleX0, WRAP.filmEnd, p);
    const fw = Math.max(0, handleX - WRAP.filmStart);
    const film = p > 0.004 ? `
      <defs><clipPath id="filmClip"><rect x="${WRAP.filmStart}" y="${WRAP.filmY}" width="${fw.toFixed(1)}" height="${WRAP.filmH}" rx="14"/></clipPath></defs>
      ${filmSheen(WRAP.filmStart, handleX, WRAP.filmY, WRAP.filmH)}
      ${done ? `<path d="M${WRAP.filmEnd} ${WRAP.filmY + 2} q 18 34 0 62 q -14 30 6 58 q 16 30 -4 58" fill="none" stroke="#8bd3d6" stroke-width="3.5" stroke-linecap="round" opacity=".85"/>
        <path d="M${WRAP.filmEnd + 7} ${WRAP.filmY + 14} q 14 30 0 58 q -11 28 5 54 q 12 26 -2 44" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>` : ''}` : '';
    const seal = done ? `
      <g transform="translate(520 246) rotate(12)" filter="url(#tinyShadow)">
        <circle r="22" fill="#f6c34c" stroke="#fff8ea" stroke-width="3.5"/>
        <path d="M0 -11 L3.2 -3.6 L11 -3.2 L5 2 L7 9.6 L0 5.4 L-7 9.6 L-5 2 L-11 -3.2 L-3.2 -3.6 Z" fill="#fff8ea"/>
      </g>` : '';
    const handle = !done ? `
      <g transform="translate(${handleX.toFixed(1)} 280)" filter="url(#tinyShadow)">
        <rect x="-7" y="-88" width="14" height="176" rx="7" fill="#dff8f7" stroke="#7cc6ca" stroke-width="2.5"/>
        <circle r="23" fill="#e85840" stroke="#fff6e6" stroke-width="4.5"/>
        <path d="M-9 0h18m-6 -6l6 6l-6 6" fill="none" stroke="#fff8ea" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </g>` : pullTabSVG(WRAP.filmEnd + 26, 280, 2.5, 'tab-ready');
    const sticker = done ? `
      <g transform="translate(618 134) rotate(5)">
        <rect x="-76" y="-19" width="152" height="38" rx="19" fill="#fff8ea" stroke="#e85840" stroke-width="2.6" stroke-dasharray="6 5"/>
        <text x="0" y="5.5" text-anchor="middle" class="svg-sticker-text" font-size="14.5" fill="#c8422e">SEALED TIGHT!</text>
      </g>
      ${sparkle(680, 190, .62, '#fff8e0', .95)}${sparkle(130, 128, .5, '#fff8e0', .8)}${sparkle(680, 392, .46, '#7ccbd1', .9)}` : '';
    return `<svg class="scene-svg" viewBox="0 0 760 520" role="img" aria-label="Wrapping the sushi roll in plastic film, ${Math.round(p * 100)} percent complete">
      <defs>${SVG_DEFS}<clipPath id="tabClip"><rect x="-30" y="-31" width="104" height="62" rx="15"/></clipPath></defs>
      ${matSVG(76, 144, 608, 268, 28)}
      ${rollLogSVG(186, 206, 586, 354, 'wrapRollCap', { items, capRX: 20 })}
      ${film}
      ${seal}
      ${handle}
      <g filter="url(#smallShadow)">
        <rect x="46" y="162" width="68" height="238" rx="17" fill="url(#cartonGrad)" stroke="#a53625" stroke-width="2.5"/>
        <rect x="51" y="168" width="14" height="226" rx="7" fill="#fff6e6" opacity=".17"/>
        <rect x="56" y="192" width="48" height="62" rx="10" fill="#fff8ea"/>
        <text x="80" y="216" text-anchor="middle" class="svg-sticker-text" font-size="10.5" fill="#c8422e">FRESH</text>
        <text x="80" y="237" text-anchor="middle" class="svg-sticker-text" font-size="16.5" fill="#1e392c">FILM</text>
        <circle cx="80" cy="300" r="17" fill="none" stroke="#ffe9c7" stroke-width="2" opacity=".7"/>
        <path d="M73 300h14m-5 -5l5 5l-5 5" fill="none" stroke="#fff3dd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="80" cy="352" r="4.5" fill="#ffe9c7" opacity=".65"/>
        <circle cx="68" cy="366" r="4.5" fill="#ffe9c7" opacity=".45"/>
        <circle cx="92" cy="366" r="4.5" fill="#ffe9c7" opacity=".45"/>
      </g>
      ${sticker}
    </svg>`;
  }

  /* ============================================================
     SCENE 4 — UNWRAP & EAT
     ============================================================ */
  function makiPieceSVG(i, cx, cy, rot, items, gone) {
    const clip = fillingCluster(items, 0, 0, 41, 19, 'pieceClip' + i);
    const a11y = gone ? 'aria-hidden="true"' : `tabindex="0" role="button" aria-label="Eat piece ${i + 1} of ${EAT_PIECES}"`;
    return `<g class="piece-wrap${gone ? ' gone' : ''}" data-wrap="${i}" transform="translate(${cx} ${cy}) rotate(${rot})" style="--i:${i}">
      <ellipse class="piece-shadow" cx="0" cy="61" rx="58" ry="16" fill="#5a3c18" opacity=".22"/>
      <g class="eat-piece" data-piece="${i}" ${a11y}>
        <path d="M-56 0 L-56 34 A56 30 0 0 0 56 34 L56 0 Z" fill="url(#noriBodyGrad)"/>
        <path d="M-56 0 L-56 34 A56 30 0 0 0 56 34 L56 0 Z" fill="url(#noriSpecks)" opacity=".6"/>
        <path d="M-45 9 L-45 35" stroke="#4c856a" stroke-width="4" stroke-linecap="round" opacity=".45"/>
        <path d="M41 16 L41 41" stroke="#0b1d15" stroke-width="5" stroke-linecap="round" opacity=".35"/>
        <ellipse cx="0" cy="0" rx="56" ry="30" fill="#17382a" stroke="#0c2119" stroke-width="2.5"/>
        <ellipse cx="0" cy="0" rx="48" ry="24" fill="url(#ricePatSmall)" stroke="#e7d9c3" stroke-width="1.5"/>
        ${clip.defs}
        ${clip.body}
        <path d="M-49 -7 A52 27 0 0 1 46 -10" fill="none" stroke="#5c9a7d" stroke-width="3" stroke-linecap="round" opacity=".55"/>
        <ellipse cx="-18" cy="-18" rx="15" ry="3.6" fill="#fff" opacity=".14" transform="rotate(-8 -18 -18)"/>
      </g>
      <g class="piece-crumb">
        <ellipse cx="-16" cy="36" rx="7" ry="3" fill="#fff8e8" transform="rotate(-18 -16 36)"/>
        <ellipse cx="14" cy="48" rx="3.2" ry="5" fill="#274c3a" transform="rotate(24 14 48)"/>
        <ellipse cx="28" cy="28" rx="6" ry="2.6" fill="#f3e7d2" transform="rotate(30 28 28)"/>
        <ellipse cx="-30" cy="52" rx="3" ry="4.5" fill="#274c3a" transform="rotate(-30 -30 52)"/>
        <ellipse cx="2" cy="56" rx="5" ry="2.2" fill="#fff8e8" transform="rotate(12 2 56)"/>
        <ellipse cx="-8" cy="22" rx="2.8" ry="4" fill="${displayColor(items[(i + 1) % items.length])}" opacity=".85" transform="rotate(22 -8 22)"/>
        <path d="M-36 40 l10 3 M20 60 l8 -4" stroke="#d9c7a9" stroke-width="2" stroke-linecap="round" opacity=".7"/>
      </g>
    </g>`;
  }

  function eatSceneSVG() {
    const items = selectedItems();
    const phase = state.eatPhase;
    const p = state.unwrapProgress;
    const showFilm = phase === 'wrapped' || phase === 'unwrapping';
    const filmRight = 606 - p * (606 - 178);
    let wrapped = '';
    if (showFilm) {
      const fw = Math.max(0, filmRight - 148);
      const poof = phase === 'unwrapping' ? ' poof' : '';
      wrapped = `<g class="wrapped-layer${poof}">
        <defs>
          <clipPath id="eatFilmClip"><rect x="148" y="192" width="${fw.toFixed(1)}" height="176" rx="14"/></clipPath>
          <clipPath id="tabClip"><rect x="-30" y="-31" width="104" height="62" rx="15"/></clipPath>
        </defs>
        ${rollLogSVG(178, 210, 586, 350, 'eatRollCap', { items, capRX: 20 })}
        ${fw > 4 ? `
          <g clip-path="url(#eatFilmClip)">
            <rect x="148" y="192" width="${fw.toFixed(1)}" height="176" fill="url(#filmGrad)"/>
            ${[[30, 368, 140, 192, 20, .3], [120, 368, 232, 192, 12, .18], [220, 368, 330, 192, 22, .26], [320, 368, 432, 192, 12, .2], [420, 368, 530, 192, 20, .28], [520, 368, 636, 192, 12, .18], [620, 368, 730, 192, 20, .25]].map(a => `<path d="M${a[0]} ${a[1]} L${a[2]} ${a[3]}" stroke="#ffffff" stroke-width="${a[4]}" opacity="${a[5]}"/>`).join('')}
            ${[176, 222, 276, 330, 384, 438, 492, 548, 594].map((cx, i) => `<path d="M${cx} ${210 + (i * 23) % 30} l${i % 2 ? 12 : -10} 17 l${i % 2 ? -7 : 8} 18 l${i % 2 ? 9 : -6} 18" fill="none" stroke="#79c7cc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".4"/>`).join('')}
            <g transform="translate(514 236) rotate(11)">
              <circle r="19" fill="#f6c34c" stroke="#fff8ea" stroke-width="3"/>
              <path d="M0 -9 L2.7 -3 L9 -2.6 L4.1 1.6 L5.7 7.8 L0 4.4 L-5.7 7.8 L-4.1 1.6 L-9 -2.6 L-2.7 -3 Z" fill="#fff8ea"/>
            </g>
            ${sparkle(196, 226, .4, '#ffffff', .7)}${sparkle(392, 340, .46, '#ffffff', .65)}${sparkle(566, 320, .36, '#ffffff', .7)}
          </g>
          <rect x="148" y="192" width="${fw.toFixed(1)}" height="176" rx="14" fill="none" stroke="#78c3c8" stroke-width="2.5" opacity=".85"/>
          <path d="M${filmRight.toFixed(1)} 192 q ${p > 0.02 ? -16 : 13} 32 0 58 q ${p > 0.02 ? 14 : -12} 30 -4 58 q ${p > 0.02 ? -15 : 11} 28 4 60" fill="none" stroke="#8bd3d6" stroke-width="3" stroke-linecap="round" opacity=".8"/>
        ` : ''}
        ${p > 0.015 ? `
          <g filter="url(#tinyShadow)">
            <ellipse cx="${(filmRight - 4).toFixed(1)}" cy="290" rx="19" ry="86" fill="#d9f5f4" opacity=".8" stroke="#87ced2" stroke-width="2.5"/>
            <path d="M${(filmRight - 14).toFixed(1)} 212 q 14 24 0 48 M${(filmRight + 6).toFixed(1)} 236 q -14 24 0 48 M${(filmRight - 8).toFixed(1)} 300 q 14 28 0 54" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
            <path d="M${(filmRight - 10).toFixed(1)} 226 q 10 18 0 36 M${(filmRight + 3).toFixed(1)} 318 q -9 18 0 34" fill="none" stroke="#70bfc5" stroke-width="2" stroke-linecap="round" opacity=".55"/>
          </g>` : ''}
        ${pullTabSVG(filmRight + 26, 290, lerp(2.5, -3, p), 'pull-tab')}
      </g>`;
    }
    let piecesLayer = '';
    if (phase === 'unwrapping' || phase === 'pieces' || phase === 'done') {
      const ready = phase === 'pieces' || phase === 'done';
      const xs = [224, 380, 536, 224, 380, 536];
      const ys = [254, 250, 256, 374, 370, 376];
      const rots = [-5, 3, -2, 4, -3, 2.5];
      let pieces = '';
      for (let i = 0; i < EAT_PIECES; i++) {
        const gone = phase === 'done' || state.eaten.includes(i);
        pieces += makiPieceSVG(i, xs[i], ys[i], rots[i], items, gone);
      }
      piecesLayer = `<g class="pieces-layer ${ready ? 'ready' : 'revealing'}">${pieces}</g>`;
    }
    const aria = phase === 'wrapped'
      ? `Sushi roll wrapped in plastic with a red pull tab${p > 0 ? `, ${Math.round(p * 100)} percent unwrapped` : ''}`
      : phase === 'done' ? 'Empty plate with sushi crumbs' : 'Unwrapped sushi pieces ready to eat';
    return `<svg class="scene-svg" viewBox="0 0 760 520" role="img" aria-label="${aria}">
      <defs>
        ${SVG_DEFS}
        <filter id="bigBlur" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="13"/></filter>
      </defs>
      <ellipse cx="380" cy="344" rx="326" ry="166" fill="#5a3c18" opacity=".3" filter="url(#bigBlur)"/>
      <ellipse cx="380" cy="327" rx="332" ry="172" fill="#e6d7bf" stroke="#cdbc9f" stroke-width="2"/>
      <ellipse cx="380" cy="314" rx="332" ry="172" fill="url(#plateGrad)" stroke="#fffaf0" stroke-width="3"/>
      <ellipse cx="380" cy="314" rx="300" ry="154" fill="none" stroke="#e85840" stroke-width="3" stroke-dasharray="2 19" stroke-linecap="round" opacity=".55"/>
      <ellipse cx="380" cy="314" rx="287" ry="145" fill="#fffdf8" stroke="#c9d9df" stroke-width="3"/>
      <ellipse cx="380" cy="314" rx="273" ry="135" fill="none" stroke="#8baebe" stroke-width="2" stroke-dasharray="34 15" stroke-linecap="round" opacity=".4"/>
      <!-- soy sauce dish -->
      <g>
        <ellipse cx="98" cy="126" rx="58" ry="33" fill="#5a3c18" opacity=".22" filter="url(#bigBlur)"/>
        <ellipse cx="96" cy="119" rx="58" ry="33" fill="#e6d7bf" stroke="#c9b89b" stroke-width="2"/>
        <ellipse cx="96" cy="114" rx="58" ry="33" fill="#fffaf0" stroke="#e3d6c1" stroke-width="2.5"/>
        <ellipse cx="96" cy="115" rx="45" ry="24" fill="#3a2217"/>
        <ellipse cx="96" cy="118" rx="28" ry="12" fill="#26150e"/>
        <ellipse cx="78" cy="106" rx="16" ry="5.5" fill="#fff" opacity=".22" transform="rotate(-14 78 106)"/>
        <ellipse cx="112" cy="126" rx="9" ry="3" fill="#fff" opacity=".1"/>
      </g>
      <!-- wasabi -->
      <g transform="translate(632 116)">
        <ellipse cx="0" cy="20" rx="38" ry="19" fill="#5a3c18" opacity=".18" filter="url(#bigBlur)"/>
        <ellipse cx="0" cy="16" rx="38" ry="19" fill="#fffaf0" stroke="#dccdb6" stroke-width="2"/>
        <ellipse cx="0" cy="14" rx="27" ry="12" fill="#f3e7d2"/>
        <path d="M-17 10 q2 -15 12 -18 q3 -8 10 -3 q10 -3 12 7 q8 6 -2 13 q-15 7 -32 1z" fill="#8fbe62" stroke="#5f9245" stroke-width="2"/>
        <ellipse cx="-3" cy="-3" rx="7" ry="3" fill="#c0e198" opacity=".9"/>
        <path d="M5 2 q5 2 8 0" fill="none" stroke="#5f9245" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
      </g>
      <!-- pickled ginger -->
      <g transform="translate(696 120)">
        <ellipse cx="0" cy="18" rx="38" ry="19" fill="#5a3c18" opacity=".18" filter="url(#bigBlur)"/>
        <ellipse cx="0" cy="14" rx="38" ry="19" fill="#fffaf0" stroke="#dccdb6" stroke-width="2"/>
        <path d="M-23 10 q-2 -13 11 -14 q1 -9 11 -5 q10 -3 12 6 q10 3 6 12 q-16 7 -40 1z" fill="#ffc9c0" stroke="#ee9f95" stroke-width="2"/>
        <path d="M-12 3 q6 -6 12 0 M1 9 q7 -6 13 0 M-4 12 q5 -4 10 0" stroke="#f3a79e" stroke-width="2" fill="none" stroke-linecap="round"/>
        <ellipse cx="-3" cy="-5" rx="8" ry="2.8" fill="#fff" opacity=".38" transform="rotate(-12 -3 -5)"/>
      </g>
      ${wrapped}
      ${piecesLayer}
    </svg>`;
  }

  /* ============================================================
     UI RENDERING
     ============================================================ */
  const el = {
    stageScene: $('#stageScene'), sceneHost: $('#sceneHost'), gestureHint: $('#gestureHint'), fxLayer: $('#fxLayer'),
    stageTagNum: $('#stageTagNum'), stageTagText: $('#stageTagText'), stageMeta: $('#stageMeta'),
    stageBubble: $('#stageBubble'), bubbleText: $('#bubbleText'),
    panelScroll: $('#panelScroll'), panelFooter: $('#panelFooter'), soundBtn: $('#soundBtn'), newRollBtn: $('#newRollBtn'),
    resultOverlay: $('#resultOverlay'), resultCard: $('.result-card'), confetti: $('#confettiCanvas'),
  };

  function sceneSVG() {
    if (state.step === 'fill') return fillSceneSVG();
    if (state.step === 'roll') return rollSceneSVG();
    if (state.step === 'wrap') return wrapSceneSVG();
    return eatSceneSVG();
  }
  function renderScene(animate = true) {
    el.sceneHost.innerHTML = sceneSVG();
    const svg = el.sceneHost.firstElementChild;
    if (svg && !animate) svg.style.animation = 'none';
    el.stageScene.classList.toggle('draggable', !!dragKind() && !autoKind);
  }

  function stepIndex(s = state.step) { return ['fill', 'roll', 'wrap', 'eat'].indexOf(s); }
  function renderSteps() {
    const cur = stepIndex();
    $$('.step-chip').forEach(chip => {
      const i = stepIndex(chip.dataset.stepChip);
      chip.classList.toggle('active', i === cur);
      chip.classList.toggle('done', i < cur);
      if (i === cur) chip.setAttribute('aria-current', 'step'); else chip.removeAttribute('aria-current');
      chip.disabled = true;
    });
  }

  function hudInfo() {
    const items = selectedItems(), n = items.length;
    if (state.step === 'fill') {
      return {
        tagNum: '01', tagText: 'Fill it up',
        meta: n ? `${n} filling${n === 1 ? '' : 's'}` : 'Empty roll',
        bubble: n ? (n >= 7 ? 'Whoa — a loaded roll! Roll it up when ready.' : 'Looking tasty! Add more or roll it up.') : 'Pick a filling — or type your own!',
        good: false,
      };
    }
    if (state.step === 'roll') {
      const p = state.rollProgress, done = p >= 1;
      return {
        tagNum: '02', tagText: 'Roll it tight',
        meta: done ? 'Rolled tight!' : `${Math.round(p * 100)}% rolled`,
        bubble: done ? 'Tight roll! Ready for plastic.' : p > 0.01 ? 'Keep going — nice and even!' : 'Drag across the mat to roll it up.',
        good: done,
      };
    }
    if (state.step === 'wrap') {
      const p = state.wrapProgress, done = p >= 1;
      return {
        tagNum: '03', tagText: 'Wrap it up',
        meta: done ? 'Sealed tight!' : `${Math.round(p * 100)}% wrapped`,
        bubble: done ? 'Sealed tight! The pull tab is ready.' : p > 0.01 ? 'Smooth it out… almost sealed!' : 'Drag the film across the roll.',
        good: done,
      };
    }
    const phase = state.eatPhase, p = state.unwrapProgress;
    if (phase === 'wrapped') {
      return {
        tagNum: '04', tagText: 'Unwrap & eat',
        meta: p > 0.01 ? `${Math.round(p * 100)}% unwrapped` : 'Tab: pull me!',
        bubble: p > 0.01 ? 'Keep pulling left — it\'s unwrapping!' : 'Grab the red tab and pull it left.',
        good: false,
      };
    }
    if (phase === 'unwrapping') {
      return { tagNum: '04', tagText: 'Unwrap & eat', meta: 'Unwrapped!', bubble: 'Ta-da! Freshly unwrapped.', good: true };
    }
    if (phase === 'pieces') {
      const eaten = state.eaten.length, left = EAT_PIECES - eaten;
      return {
        tagNum: '04', tagText: 'Unwrap & eat', meta: `${eaten} / ${EAT_PIECES} eaten`,
        bubble: left === 1 ? 'One last bite — click it!' : 'Click a piece to eat it!', good: false,
      };
    }
    return { tagNum: '04', tagText: 'Unwrap & eat', meta: 'Clean plate!', bubble: 'Clean plate! That was delicious.', good: true };
  }

  let bubbleFlashTimer = null;
  function setHud(pop = false) {
    const info = hudInfo();
    el.stageTagNum.textContent = info.tagNum;
    el.stageTagText.textContent = info.tagText;
    el.stageMeta.textContent = info.meta;
    el.bubbleText.textContent = info.bubble;
    el.stageBubble.classList.toggle('good', info.good);
    if (pop) {
      el.stageMeta.classList.remove('pop');
      void el.stageMeta.offsetWidth;
      el.stageMeta.classList.add('pop');
    }
  }
  function flashBubble(text, opts = {}) {
    const { good = false, ms = 1600, wiggle = false } = opts;
    if (bubbleFlashTimer) clearTimeout(bubbleFlashTimer);
    el.bubbleText.textContent = text;
    el.stageBubble.classList.toggle('good', good);
    el.stageBubble.classList.remove('wiggle');
    if (wiggle) { void el.stageBubble.offsetWidth; el.stageBubble.classList.add('wiggle'); }
    bubbleFlashTimer = setTimeout(() => { bubbleFlashTimer = null; setHud(false); }, ms);
  }

  const HAND_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11.5V5.6a1.55 1.55 0 013.1 0v4.2m0-4a1.55 1.55 0 013.1 0V10m0-3.1a1.55 1.55 0 013.1 0v3.7m0-1a1.55 1.55 0 013.1 0v5.6c0 4.2-2.7 6.8-6.8 6.8h-1.2c-2.3 0-3.8-.9-5.2-2.7l-3-4a1.65 1.65 0 012.5-2.1l2 1.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ARROW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6m5-5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  function dragKind() {
    if (state.step === 'roll' && state.rollProgress < 1) return 'roll';
    if (state.step === 'wrap' && state.wrapProgress < 1) return 'wrap';
    if (state.step === 'eat' && state.eatPhase === 'wrapped') return 'unwrap';
    return null;
  }
  function renderGesture() {
    const kind = dragKind();
    const p = kind === 'roll' ? state.rollProgress : kind === 'wrap' ? state.wrapProgress : kind === 'unwrap' ? state.unwrapProgress : 0;
    const show = !!kind && !state.auto && !drag.active && p < 0.03;
    el.gestureHint.className = 'gesture-hint' + (show ? ' show' : '') + (kind === 'unwrap' ? ' eat' : '');
    if (!show) { el.gestureHint.innerHTML = ''; return; }
    if (kind === 'unwrap') el.gestureHint.innerHTML = `<span class="gh-ico">${ARROW_ICON}</span><span>Pull the tab</span>`;
    else el.gestureHint.innerHTML = `<span class="gh-ico">${HAND_ICON}</span><span>Drag across</span>`;
  }

  function progressOf(kind) {
    if (kind === 'roll') return state.rollProgress;
    if (kind === 'wrap') return state.wrapProgress;
    if (kind === 'unwrap') return state.unwrapProgress;
    return 0;
  }
  function setProgress(kind, val) {
    const v = clamp(val);
    if (kind === 'roll') state.rollProgress = v;
    else if (kind === 'wrap') state.wrapProgress = v;
    else if (kind === 'unwrap') state.unwrapProgress = v;
  }

  /* Lightweight UI sync used while dragging / auto-animating */
  function syncProgressUI() {
    const kind = dragKind() || (state.auto === 'roll' ? 'roll' : state.auto === 'wrap' ? 'wrap' : state.auto === 'unwrap' ? 'unwrap' : null);
    renderScene(false);
    setHud(false);
    renderGesture();
    if (!kind) return;
    const p = progressOf(kind), pct = Math.round(p * 100);
    const fill = el.panelScroll.querySelector('.meter-fill');
    const val = el.panelScroll.querySelector('.meter-value');
    const card = el.panelScroll.querySelector('.meter-card');
    if (fill) fill.style.width = `${(p * 100).toFixed(1)}%`;
    if (val) {
      if (kind === 'roll') val.textContent = p >= 1 ? 'Tight!' : `${pct}%`;
      else if (kind === 'wrap') val.textContent = p >= 1 ? 'Sealed!' : `${pct}%`;
      else val.textContent = p >= 1 ? 'Unwrapped!' : `${pct}%`;
    }
    if (card) card.classList.toggle('done', p >= 1);
    updateTipText(kind, p);
    el.stageScene.classList.toggle('draggable', !!kind && !autoKind && p < 1);
  }
  function updateTipText(kind, p) {
    const tip = el.panelScroll.querySelector('[data-tip-text]');
    if (!tip) return;
    const txt = tipCopy(kind, p);
    if (tip.dataset.copy !== txt) { tip.dataset.copy = txt; tip.innerHTML = txt; }
  }
  function tipCopy(kind, p) {
    if (kind === 'roll') {
      if (p >= 1) return `<strong>Chef's kiss!</strong> A tight roll means every bite stays together.`;
      if (p > 0.02) return `<strong>Nice and even!</strong> Keep dragging right until the whole sheet is rolled up.`;
      return `<strong>Grab the mat</strong> and drag to the right — or let us roll it for you.`;
    }
    if (kind === 'wrap') {
      if (p >= 1) return `<strong>Sealed for freshness!</strong> That red tab is waiting for snack time.`;
      if (p > 0.02) return `<strong>Almost sealed!</strong> Keep pulling the film to the far edge.`;
      return `<strong>Grab the film handle</strong> and drag it right across the roll — or let us wrap it.`;
    }
    if (kind === 'unwrap') {
      if (p > 0.02) return `<strong>Keep pulling left!</strong> Peel that plastic all the way off the roll.`;
      return `<strong>Snack time!</strong> Grab the red tab and drag it to the left to unwrap.`;
    }
    return '';
  }

  /* ---------- Panel pieces ---------- */
  const CHECK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.4l3.2 3.1L13 4.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const DICE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="9" r="1.5" fill="currentColor"/><circle cx="15" cy="15" r="1.5" fill="currentColor"/><circle cx="15" cy="9" r="1.5" fill="currentColor"/><circle cx="9" cy="15" r="1.5" fill="currentColor"/></svg>`;
  const PLUS_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.6v10.8M2.6 8h10.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  function panelHead(kicker, title, copy) {
    return `<div class="panel-head">
      <p class="eyebrow">${kicker}</p>
      <h1>${title}</h1>
      <p>${copy}</p>
    </div>`;
  }
  function chipsHTML(items, max = 6) {
    let out = '';
    items.slice(0, max).forEach(ing => {
      out += `<span class="ing-chip"><span class="dot" style="background:${displayColor(ing)}"></span>${esc(ing.name)}</span>`;
    });
    if (items.length > max) out += `<span class="ing-chip more">+${items.length - max} more</span>`;
    return `<div class="chip-row">${out}</div>`;
  }
  function meterHTML(o) {
    return `<div class="meter-card ${o.cls || ''}${o.done ? ' done' : ''}">
      <div class="meter-top"><span class="meter-label">${o.label}</span><span class="meter-value">${o.value}</span></div>
      <div class="meter-track"><div class="meter-fill" style="width:${(clamp(o.pct) * 100).toFixed(1)}%"></div></div>
      <div class="meter-scale"><span>${o.left}</span><span>${o.right}</span></div>
    </div>`;
  }
  function tipHTML(kind, p) {
    return `<div class="tip-card"><span class="tip-badge" aria-hidden="true">✦</span><span data-tip-text>${tipCopy(kind, p)}</span></div>`;
  }
  function pantryCardHTML(ing, isSelected) {
    return `<button class="pantry-card${isSelected ? ' selected' : ''}${ing.custom ? ' custom' : ''}" type="button" data-action="toggle" data-id="${ing.id}" aria-pressed="${isSelected}" aria-label="${esc(ing.name)}${isSelected ? ', on the roll. Click to remove' : ', click to add'}" style="--tint:${ing.tint || '#f5ecd9'}">
      <span class="pantry-icon">${ing.custom ? `<span class="emoji-art" aria-hidden="true">${ing.emoji}</span>` : `<svg viewBox="0 0 48 48" aria-hidden="true">${ing.art}</svg>`}</span>
      <span class="pantry-name">${esc(ing.name)}</span>
      <span class="pantry-check" aria-hidden="true">${CHECK_SVG}</span>
    </button>`;
  }
  function miniMakiSVG(items) {
    const cols = items.slice(0, 3).map(displayColor);
    while (cols.length < 3) cols.push('#f4bd4b');
    return `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#1d3a2c"/><circle cx="16" cy="16" r="10" fill="#fffaf0"/><circle cx="12.2" cy="13.4" r="3.5" fill="${cols[0]}"/><circle cx="19.6" cy="14.2" r="3" fill="${cols[1]}"/><circle cx="15.6" cy="20" r="3.4" fill="${cols[2]}"/></svg>`;
  }
  function buildEatSteps(phase) {
    const eaten = state.eaten.length;
    const s1 = phase === 'wrapped' ? 'active' : 'done';
    const s2 = phase === 'wrapped' || phase === 'unwrapping' ? '' : 'active';
    const s3 = phase === 'wrapped' || phase === 'unwrapping' || phase === 'pieces' ? '' : (eaten >= EAT_PIECES ? 'done' : 'active');
    const small1 = phase === 'wrapped' ? 'Drag it to the left' : 'Plastic is off';
    const small2 = phase === 'pieces' ? `${eaten} of ${EAT_PIECES} eaten` : 'Click each piece';
    const small3 = phase === 'done' ? 'Not a crumb left' : EAT_PIECES - eaten === 1 ? 'One bite to go' : 'Save room!';
    return `<div class="steps-mini">
      <div class="mini-step ${s1}"><span class="ms-num">1</span><span class="ms-text">Pull the tab<small>${small1}</small></span></div>
      <div class="mini-step ${s2}"><span class="ms-num">2</span><span class="ms-text">Eat every piece<small>${small2}</small></span></div>
      <div class="mini-step ${s3}"><span class="ms-num">3</span><span class="ms-text">Clean plate<small>${small3}</small></span></div>
    </div>`;
  }

  function renderPanel(resetScroll = false) {
    const prevScroll = resetScroll ? 0 : el.panelScroll.scrollTop;
    const items = selectedItems();
    let scroll = '', footer = '';

    if (state.step === 'fill') {
      const n = items.length;
      scroll = `
        ${panelHead('Step 01 of 04 · Fill', 'Fill it up!', 'Pick your favourites or invent your own. <strong>Rice and nori</strong> are already in.')}
        <div class="section-row">
          <span class="section-title">The pantry</span>
          <button class="shuffle-btn" type="button" data-action="surprise" title="Pick a random combo">${DICE_SVG}<span>Surprise me</span></button>
        </div>
        <div class="pantry-grid">
          ${PRESETS.map(p => pantryCardHTML(p, state.selected.includes(p.id))).join('')}
          ${customItems.map(c => pantryCardHTML(c, state.selected.includes(c.id))).join('')}
        </div>
        <div class="custom-box">
          <div class="custom-head"><span class="custom-label">Make it yours</span><span class="custom-sub">Bacon? Pineapple? Kimchi? Anything goes!</span></div>
          <form class="custom-form" id="customForm" autocomplete="off">
            <input class="custom-input" id="customInput" name="custom" type="text" maxlength="20" placeholder="Type any filling…" aria-label="Add your own filling">
            <button class="add-btn" type="submit">${PLUS_SVG}<span>Add</span></button>
          </form>
        </div>`;
      footer = `<button class="btn btn-primary" type="button" data-action="go-roll" ${n ? '' : 'disabled'}>${n ? `Roll it up <span class="arr">→</span>` : 'Add a filling first'}</button>`;
    } else if (state.step === 'roll') {
      const p = state.rollProgress, pct = Math.round(p * 100), done = p >= 1, busy = state.auto === 'roll';
      scroll = `
        ${panelHead('Step 02 of 04 · Roll', 'Roll it tight!', 'Drag the bamboo roller across the sheet — or let us do the rolling.')}
        ${meterHTML({ cls: 'roll', label: 'Roll-o-meter', value: done ? 'Tight!' : `${pct}%`, pct: p, left: 'Loose', right: 'Tight roll', done })}
        ${chipsHTML(items)}
        ${tipHTML('roll', p)}
        <button class="back-link" type="button" data-action="back-fill">← Change fillings</button>`;
      footer = done
        ? `<button class="btn btn-primary" type="button" data-action="go-wrap">Wrap it in plastic <span class="arr">→</span></button>`
        : `<button class="btn btn-ink${busy ? ' busy' : ''}" type="button" data-action="auto-roll" ${busy ? 'disabled' : ''}>${busy ? 'Rolling…' : 'Roll it for me'}</button>`;
    } else if (state.step === 'wrap') {
      const p = state.wrapProgress, pct = Math.round(p * 100), done = p >= 1, busy = state.auto === 'wrap';
      scroll = `
        ${panelHead('Step 03 of 04 · Wrap', 'Wrap it up!', 'Pull the plastic film across the roll to seal in the freshness.')}
        ${meterHTML({ cls: 'wrap', label: 'Wrap-o-meter', value: done ? 'Sealed!' : `${pct}%`, pct: p, left: 'Loose', right: 'Sealed', done })}
        ${chipsHTML(items)}
        ${tipHTML('wrap', p)}
        <button class="back-link" type="button" data-action="back-roll">← Roll it again</button>`;
      footer = done
        ? `<button class="btn btn-primary" type="button" data-action="go-eat">Time to unwrap &amp; eat <span class="arr">→</span></button>`
        : `<button class="btn btn-ink${busy ? ' busy' : ''}" type="button" data-action="auto-wrap" ${busy ? 'disabled' : ''}>${busy ? 'Wrapping…' : 'Wrap it for me'}</button>`;
    } else {
      const phase = state.eatPhase;
      if (phase === 'wrapped') {
        const p = state.unwrapProgress, pct = Math.round(p * 100), busy = state.auto === 'unwrap';
        scroll = `
          ${panelHead('Step 04 of 04 · Unwrap & eat', 'Unwrap & enjoy!', 'Grab the red tab and pull it left to free your roll. Then <strong>click each piece</strong> to eat it!')}
          ${meterHTML({ cls: 'unwrap', label: 'Plastic peel', value: `${pct}%`, pct: p, left: 'Wrapped', right: 'Unwrapped' })}
          ${buildEatSteps(phase)}
          ${tipHTML('unwrap', p)}`;
        footer = `<button class="btn btn-ink${busy ? ' busy' : ''}" type="button" data-action="auto-unwrap" ${busy ? 'disabled' : ''}>${busy ? 'Pulling the tab…' : 'Pull the tab for me'}</button>`;
      } else if (phase === 'unwrapping') {
        scroll = `
          ${panelHead('Step 04 of 04 · Unwrap & eat', 'Unwrap & enjoy!', 'Freshly unwrapped and ready for the best part.')}
          ${buildEatSteps(phase)}
          <div class="eat-callout"><span class="ec-ico" aria-hidden="true">🍣</span><span>Here comes the good stuff…</span></div>`;
        footer = `<p class="footer-note">Unwrapping your roll…</p>`;
      } else {
        const eaten = state.eaten.length, left = EAT_PIECES - eaten, done = phase === 'done';
        const dots = Array.from({ length: EAT_PIECES }, (_, i) => `<span class="bite-dot${state.eaten.includes(i) ? ' eaten' : ''}" data-bite-dot="${i}">${miniMakiSVG(items)}</span>`).join('');
        scroll = `
          ${panelHead('Step 04 of 04 · Unwrap & eat', done ? 'Clean plate!' : 'Take a bite!', done ? 'Every last piece is gone. That is a happy sushi roll.' : 'Plastic is off! Click any piece on the plate. Each one is a single glorious bite.')}
          ${buildEatSteps(phase)}
          <div class="bite-dots">${dots}</div>
          <div class="eat-callout${done ? ' ready' : ''}"><span class="ec-ico" aria-hidden="true">${done ? '✨' : '👉'}</span><span>${done ? 'All gone! Clean plate club, population: you.' : 'Click a piece on the plate to eat it.'}</span></div>`;
        if (done) {
          footer = `<button class="btn btn-primary" type="button" data-action="again">Roll another <span class="arr">→</span></button>
            <button class="btn btn-secondary" type="button" data-action="same">Same fillings, new roll</button>`;
        } else if (left === 1) {
          footer = `<p class="footer-note">One last piece left — <strong>click it!</strong></p>`;
        } else {
          footer = `<p class="footer-note">${eaten ? `${eaten} down, ` : ''}<strong>${left} pieces left</strong> — click one to eat it!</p>`;
        }
      }
    }
    el.panelScroll.innerHTML = scroll;
    el.panelFooter.innerHTML = footer;
    if (resetScroll) el.panelScroll.scrollTop = 0; else el.panelScroll.scrollTop = prevScroll;
  }

  function renderAll(opts = {}) {
    const { animate = true, resetPanelScroll = false } = opts;
    renderSteps();
    renderScene(animate);
    setHud(false);
    renderGesture();
    renderPanel(resetPanelScroll);
    el.stageScene.classList.toggle('draggable', !!dragKind() && !autoKind);
  }

  /* ============================================================
     FLOW CONTROL & AUDIO STATE
     ============================================================ */
  let autoKind = null, autoRAF = 0, revealTimer = 0, eatDoneTimer = 0, confettiRAF = 0;
  const drag = { active: false, kind: null, startX: 0, startValue: 0, span: 260, moved: false, pointerId: null };

  function cancelAuto() {
    if (autoRAF) cancelAnimationFrame(autoRAF);
    autoRAF = 0; autoKind = null; state.auto = null;
  }
  function cancelTimers() {
    clearTimeout(revealTimer); revealTimer = 0;
    clearTimeout(eatDoneTimer); eatDoneTimer = 0;
  }
  function endDrag() {
    drag.active = false; drag.kind = null; drag.pointerId = null;
    el.stageScene.classList.remove('dragging');
  }

  function goStep(step) {
    cancelAuto(); cancelTimers(); endDrag();
    if (bubbleFlashTimer) { clearTimeout(bubbleFlashTimer); bubbleFlashTimer = null; }
    state.eaten = [];
    if (step === 'fill') { state.rollProgress = 0; state.wrapProgress = 0; state.unwrapProgress = 0; state.eatPhase = 'wrapped'; }
    if (step === 'roll') { state.rollProgress = 0; state.wrapProgress = 0; state.unwrapProgress = 0; state.eatPhase = 'wrapped'; }
    if (step === 'wrap') { state.wrapProgress = 0; state.unwrapProgress = 0; state.eatPhase = 'wrapped'; }
    if (step === 'eat') { state.unwrapProgress = 0; state.eatPhase = 'wrapped'; }
    state.step = step;
    renderAll({ animate: true, resetPanelScroll: true });
    sound.step();
  }

  function updateSoundBtn() {
    state.muted = muted;
    el.soundBtn.classList.toggle('muted', muted);
    el.soundBtn.setAttribute('aria-pressed', String(muted));
    el.soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    el.soundBtn.title = muted ? 'Sound off' : 'Sound on';
  }
  function toggleSound() {
    muted = !muted;
    store.set('makiWrapMuted', muted);
    updateSoundBtn();
    if (!muted) { sound.tick(); setTimeout(() => sound.add(), 90); }
  }

  /* ============================================================
     FILLING ACTIONS
     ============================================================ */
  function refreshFill(opts = {}) {
    renderSteps();
    renderScene(false);
    setHud(false);
    renderGesture();
    renderPanel(!!opts.resetScroll);
    el.stageScene.classList.toggle('draggable', false);
  }
  function toggleFilling(id) {
    if (state.step !== 'fill') return;
    const i = state.selected.indexOf(id);
    if (i >= 0) { state.selected.splice(i, 1); sound.remove(); }
    else { state.selected.push(id); sound.add(); }
    refreshFill();
  }
  function surpriseMe() {
    if (state.step !== 'fill') return;
    const pool = PRESETS.map(p => p.id).slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const count = 2 + Math.floor(Math.random() * 3); // 2–4
    state.selected = pool.slice(0, count);
    refreshFill();
    sound.add();
    flashBubble(`Chef's surprise: ${selectedItems().map(x => x.name).join(', ')}!`, { ms: 1900 });
  }
  function shakeCustomForm() {
    const form = $('#customForm');
    if (!form) return;
    form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
  }
  function addCustomFromInput() {
    if (state.step !== 'fill') return;
    const input = $('#customInput');
    if (!input) return;
    const raw = input.value.replace(/\s+/g, ' ').trim();
    if (!raw) {
      shakeCustomForm(); sound.nudge();
      flashBubble('Type a filling first — anything you like!', { wiggle: true, ms: 1500 });
      input.focus();
      return;
    }
    const lower = raw.toLowerCase();
    const existing = [...PRESETS, ...customItems].find(x => x.name.toLowerCase() === lower);
    if (existing) {
      if (!state.selected.includes(existing.id)) {
        state.selected.push(existing.id);
        refreshFill();
        sound.add();
        flashBubble(`${existing.name} is on the roll!`, { ms: 1400 });
        input.value = '';
        input.focus();
      } else {
        shakeCustomForm(); sound.nudge();
        flashBubble(`${existing.name} is already on the roll!`, { wiggle: true, ms: 1500 });
        input.focus();
      }
      return;
    }
    const name = raw.slice(0, 20);
    const ing = makeCustom(name);
    customItems.push(ing);
    state.selected.push(ing.id);
    refreshFill();
    sound.add();
    const fresh = $('#customInput');
    if (fresh) fresh.focus();
    flashBubble(`Ooh, ${name}! Onto the roll it goes.`, { ms: 1600 });
  }

  /* ============================================================
     DRAG + AUTO PROGRESS
     ============================================================ */
  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (autoKind) return;
    const kind = dragKind();
    if (!kind || drag.active) return;
    const p = progressOf(kind);
    if (p >= 1) return;
    drag.active = true; drag.kind = kind; drag.pointerId = e.pointerId;
    drag.startX = e.clientX; drag.startValue = p; drag.moved = false;
    drag.span = Math.max(165, el.stageScene.getBoundingClientRect().width * 0.52);
    el.stageScene.classList.add('dragging');
    renderGesture();
    try { el.stageScene.setPointerCapture(e.pointerId); } catch { /* ok */ }
    if (e.cancelable) e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    if (e.cancelable) e.preventDefault();
    const rawDx = e.clientX - drag.startX;
    const dx = drag.kind === 'unwrap' ? -rawDx : rawDx;
    if (Math.abs(rawDx) > 3) drag.moved = true;
    const prev = progressOf(drag.kind);
    const next = Math.max(prev, clamp(drag.startValue + dx / drag.span));
    if (next > prev + 0.0005) {
      if (Math.floor(next * 10) > Math.floor(prev * 10)) sound.tick();
      setProgress(drag.kind, next);
      syncProgressUI();
    }
    if (next >= 0.985) {
      const kind = drag.kind;
      endDrag();
      completeProgress(kind);
    }
  }

  function onPointerUp(e) {
    if (!drag.active || (e.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    const kind = drag.kind, p = progressOf(kind), moved = drag.moved;
    endDrag();
    if (p < 0.985) {
      if (kind === 'unwrap') {
        flashBubble(p > 0.02 ? 'So close — keep pulling the tab left!' : 'Grab the red tab and drag it left!', { wiggle: true, ms: 1700 });
      } else if (kind === 'roll') {
        flashBubble(p > 0.02 ? 'Nearly there — keep dragging right!' : 'Press and drag to the right to roll it!', { wiggle: true, ms: 1700 });
      } else {
        flashBubble(p > 0.02 ? 'Nearly sealed — keep dragging right!' : 'Press and drag the film to the right!', { wiggle: true, ms: 1700 });
      }
      if (!moved || p < 0.02) sound.nudge();
      renderGesture();
    }
  }

  function performAuto(kind) {
    if (autoKind) return;
    const from = progressOf(kind);
    if (from >= 1) return;
    endDrag();
    cancelTimers();
    autoKind = kind; state.auto = kind;
    sound.swish();
    renderGesture();
    renderPanel(false);
    el.stageScene.classList.remove('draggable');
    const dur = 760 + (1 - from) * 420;
    const t0 = performance.now();
    let lastTick = Math.floor(from * 10);
    const step = now => {
      if (autoKind !== kind) return;
      const t = clamp((now - t0) / dur);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const next = lerp(from, 1, eased);
      setProgress(kind, next);
      if (Math.floor(next * 10) > lastTick) { lastTick = Math.floor(next * 10); sound.tick(); }
      if (t >= 1) { completeProgress(kind); return; }
      syncProgressUI();
      autoRAF = requestAnimationFrame(step);
    };
    autoRAF = requestAnimationFrame(step);
  }

  function completeProgress(kind) {
    cancelAuto();
    endDrag();
    if (bubbleFlashTimer) { clearTimeout(bubbleFlashTimer); bubbleFlashTimer = null; }
    if (kind === 'roll') {
      state.rollProgress = 1;
      sound.rollDone();
      renderAll({ animate: true });
      popMeta();
    } else if (kind === 'wrap') {
      state.wrapProgress = 1;
      sound.wrapDone();
      renderAll({ animate: true });
      popMeta();
    } else if (kind === 'unwrap') {
      clearTimeout(revealTimer);
      state.unwrapProgress = 1;
      state.eatPhase = 'unwrapping';
      state.eaten = [];
      sound.unwrapDone();
      renderAll({ animate: true });
      el.stageScene.classList.remove('draggable');
      revealTimer = setTimeout(() => {
        revealTimer = 0;
        if (state.step !== 'eat' || state.eatPhase !== 'unwrapping') return;
        state.eatPhase = 'pieces';
        sound.tabReady();
        renderAll({ animate: false });
        popMeta();
      }, 660);
    }
  }
  function popMeta() {
    el.stageMeta.classList.remove('pop');
    void el.stageMeta.offsetWidth;
    el.stageMeta.classList.add('pop');
  }

  /* ============================================================
     EATING
     ============================================================ */
  const BITE_WORDS = ['Yum!', 'Nom!', 'So good!', 'Crunch!', 'Mmm!', 'Fresh!', 'Chef\'s kiss!', 'More-ish!'];
  function biteFx(x, y, pieceIndex) {
    const items = selectedItems();
    const word = document.createElement('div');
    word.className = 'bite-word';
    word.textContent = BITE_WORDS[(pieceIndex + Math.floor(Math.random() * 3)) % BITE_WORDS.length];
    word.style.left = `${x}px`; word.style.top = `${y - 18}px`;
    el.fxLayer.appendChild(word);
    setTimeout(() => word.remove(), 900);
    const palette = ['#fff8e8', '#1d3a2c', '#e85840', '#f6c34c', ...items.slice(0, 4).map(displayColor)];
    const count = 13;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'crumb-dot';
      const size = 5 + Math.random() * 7;
      dot.style.width = `${size}px`; dot.style.height = `${size}px`;
      dot.style.left = `${x}px`; dot.style.top = `${y}px`;
      dot.style.background = palette[Math.floor(Math.random() * palette.length)];
      el.fxLayer.appendChild(dot);
      const ang = Math.random() * Math.PI * 2, dist = 34 + Math.random() * 80;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 26;
      const rot = (Math.random() * 2 - 1) * 260;
      const anim = dot.animate([
        { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy}px)) scale(.9) rotate(${rot * 0.7}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 46}px)) scale(.25) rotate(${rot}deg)`, opacity: 0 },
      ], { duration: 520 + Math.random() * 280, easing: 'cubic-bezier(.2,.65,.35,1)', fill: 'forwards' });
      anim.onfinish = () => dot.remove();
    }
    for (let i = 0; i < 4; i++) {
      const sp = document.createElement('span');
      sp.className = 'burst-spark';
      sp.style.left = `${x}px`; sp.style.top = `${y}px`;
      sp.style.background = ['#f6c34c', '#e85840', '#fff8e8'][i % 3];
      el.fxLayer.appendChild(sp);
      const ang = (i / 4) * Math.PI * 2 + Math.random();
      const a = sp.animate([
        { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 0 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * 46}px), calc(-50% + ${Math.sin(ang) * 46 - 10}px)) scale(1.2) rotate(90deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * 76}px), calc(-50% + ${Math.sin(ang) * 76 - 22}px)) scale(.2) rotate(170deg)`, opacity: 0 },
      ], { duration: 600, easing: 'ease-out' });
      a.onfinish = () => sp.remove();
    }
  }

  function eatPiece(index, node) {
    if (!node) node = el.sceneHost.querySelector(`.eat-piece[data-piece="${index}"]`);
    if (state.step !== 'eat' || state.eatPhase !== 'pieces') return;
    if (state.eaten.includes(index) || !node) return;
    const items = selectedItems();
    state.eaten.push(index);
    node.setAttribute('tabindex', '-1');
    node.setAttribute('aria-label', 'Piece eaten');
    const wrap = node.closest('.piece-wrap');
    if (wrap) wrap.classList.add('eaten');
    const nr = node.getBoundingClientRect(), sr = el.stageScene.getBoundingClientRect();
    const fxX = nr.left - sr.left + nr.width / 2;
    const fxY = nr.top - sr.top + nr.height * 0.42;
    biteFx(fxX, fxY, index);
    sound.bite();
    const eaten = state.eaten.length;
    renderPanel(false);
    if (eaten >= EAT_PIECES) {
      clearTimeout(eatDoneTimer);
      flashBubble('Last bite! Clean plate!', { good: true, ms: 1500 });
      eatDoneTimer = setTimeout(() => {
        eatDoneTimer = 0;
        if (state.step !== 'eat' || state.eatPhase !== 'pieces' || state.eaten.length < EAT_PIECES) return;
        state.eatPhase = 'done';
        renderAll({ animate: false });
        showResult();
      }, 760);
    } else {
      setHud(true);
      popMeta();
    }
  }

  /* ============================================================
     RESULT + CONFETTI
     ============================================================ */
  function dishName(items) {
    const names = items.map(i => i.name);
    const n = names.length;
    if (!n) return 'Plain Rice Roll';
    if (n === 1) return `${names[0]} Maki`;
    if (n === 2) return `${names[0]} & ${names[1]} Maki`;
    if (n === 3) return `${names[0]}, ${names[1]} & ${names[2]} Maki`;
    if (n <= 5) return `${names[0]}, ${names[1]} & ${n - 2} More Maki`;
    if (n <= 8) return `The Loaded ${names[0]} Maki`;
    return 'The Kitchen-Sink Maki';
  }
  function noteFor(n) {
    if (n <= 2) return 'Classic combo, clean plate!';
    if (n <= 4) return 'Flavor balance: immaculate.';
    if (n <= 7) return 'Certified flavor architect!';
    return 'Absolute legend of loading.';
  }
  function showResult() {
    const items = selectedItems(), n = items.length;
    state.rollsEaten = (state.rollsEaten || 0) + 1;
    store.set('makiWrapRolls', state.rollsEaten);
    $('#resultKicker').textContent = `ORDER UP · ROLL #${state.rollsEaten}`;
    $('#resultSub').textContent = n >= 6 ? 'You unwrapped that monster and ate every last bite.' : 'You unwrapped it and ate every last bite.';
    $('#resultDish').textContent = dishName(items);
    $('#resultFillings').textContent = String(n);
    $('#resultNote').textContent = noteFor(n);
    el.resultOverlay.hidden = false;
    startConfetti();
    sound.win();
    setTimeout(() => { if (!el.resultOverlay.hidden) { const b = $('#resultAgain'); if (b) b.focus({ preventScroll: true }); } }, 60);
  }
  function closeResult() {
    const wasOpen = !el.resultOverlay.hidden;
    el.resultOverlay.hidden = true;
    stopConfetti();
    if (wasOpen) {
      setTimeout(() => {
        if (el.resultOverlay.hidden) {
          const next = document.querySelector('#panelFooter [data-action="again"]') || document.querySelector('#panelFooter .btn');
          if (next) next.focus({ preventScroll: true });
        }
      }, 0);
    }
  }
  function stopConfetti() {
    if (confettiRAF) cancelAnimationFrame(confettiRAF);
    confettiRAF = 0;
    const c = el.confetti, ctx = c.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, c.width, c.height);
  }
  function startConfetti() {
    stopConfetti();
    const c = el.confetti, ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#e85840', '#f6c34c', '#6e9b5b', '#fff4dd', '#f2a38d', '#78c6cc', '#d94e5e'];
    const parts = Array.from({ length: 130 }, (_, i) => ({
      x: Math.random() * w, y: -30 - Math.random() * h * 0.7,
      vx: (Math.random() - 0.5) * 2.4, vy: 2.4 + Math.random() * 3.2,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.26,
      w: 5 + Math.random() * 7, h: 8 + Math.random() * 10,
      color: colors[i % colors.length], round: Math.random() < 0.32,
      sway: Math.random() * 6.28, swayAmp: 0.4 + Math.random() * 0.7,
    }));
    const t0 = performance.now(); let last = t0;
    const frame = now => {
      if (el.resultOverlay.hidden) return;
      const dt = Math.min(34, now - last); last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.x += (p.vx + Math.sin((now - t0) / 480 + p.sway) * p.swayAmp) * dt * 0.06;
        p.y += p.vy * dt * 0.06;
        p.vy += 0.012 * dt * 0.06;
        p.rot += p.vr * dt * 0.06;
        if (p.y > h + 30) { p.y = -25; p.x = Math.random() * w; p.vy = 2.2 + Math.random() * 2.6; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.55, 0, 6.283); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (now - t0 < 4800) confettiRAF = requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, w, h); confettiRAF = 0; }
    };
    confettiRAF = requestAnimationFrame(frame);
  }

  /* ============================================================
     PANEL ACTIONS
     ============================================================ */
  function handleAction(action, btn) {
    switch (action) {
      case 'toggle': {
        const id = btn.dataset.id;
        toggleFilling(id);
        const again = Array.from(el.panelScroll.querySelectorAll('.pantry-card')).find(c => c.dataset.id === id);
        if (again) again.focus({ preventScroll: true });
        break;
      }
      case 'surprise': surpriseMe(); break;
      case 'go-roll':
        if (!state.selected.length) return;
        goStep('roll');
        break;
      case 'go-wrap':
        if (state.rollProgress < 1) return;
        goStep('wrap');
        break;
      case 'go-eat':
        if (state.wrapProgress < 1) return;
        goStep('eat');
        sound.tabReady();
        break;
      case 'back-fill': goStep('fill'); break;
      case 'back-roll': goStep('roll'); break;
      case 'auto-roll': performAuto('roll'); break;
      case 'auto-wrap': performAuto('wrap'); break;
      case 'auto-unwrap': performAuto('unwrap'); break;
      case 'again':
        closeResult();
        state.selected = [];
        goStep('fill');
        break;
      case 'same':
        closeResult();
        goStep('roll');
        break;
      default: break;
    }
  }

  /* ============================================================
     EVENT WIRING
     ============================================================ */
  $('#panel').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    handleAction(btn.dataset.action, btn);
  });
  el.panelScroll.addEventListener('submit', e => {
    if (e.target && e.target.id === 'customForm') {
      e.preventDefault();
      addCustomFromInput();
    }
  });
  el.soundBtn.addEventListener('click', toggleSound);
  el.newRollBtn.addEventListener('click', () => {
    closeResult();
    state.selected = [];
    goStep('fill');
  });
  $('#brandHome').addEventListener('click', e => {
    e.preventDefault();
    if (state.step !== 'fill') { closeResult(); goStep('fill'); }
  });

  el.stageScene.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  el.stageScene.addEventListener('click', e => {
    if (state.step !== 'eat' || state.eatPhase !== 'pieces') return;
    const piece = e.target.closest('.eat-piece');
    if (!piece) return;
    eatPiece(Number(piece.dataset.piece), piece);
  });
  el.stageScene.addEventListener('keydown', e => {
    if (state.step !== 'eat' || state.eatPhase !== 'pieces') return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const piece = e.target.closest && e.target.closest('.eat-piece');
    if (!piece) return;
    e.preventDefault();
    eatPiece(Number(piece.dataset.piece), piece);
  });

  // Result modal
  $('#resultClose').addEventListener('click', closeResult);
  $('#resultAgain').addEventListener('click', () => handleAction('again'));
  $('#resultSame').addEventListener('click', () => handleAction('same'));
  el.resultOverlay.addEventListener('click', e => { if (e.target === el.resultOverlay) closeResult(); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !el.resultOverlay.hidden) closeResult();
    if (e.key === 'Tab' && !el.resultOverlay.hidden) {
      const focusables = Array.from(el.resultCard.querySelectorAll('button:not([disabled])'));
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!el.resultCard.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });

  /* ============================================================
     BOOT
     ============================================================ */
  updateSoundBtn();
  renderAll({ animate: true, resetPanelScroll: true });
})();
