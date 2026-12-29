import * as THREE from '../vendor/three.module.min.js';

/* Procedural canvas textures. No external image assets are used. */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function canvasTexture(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function speckle(ctx, w, h, r, count, colors, min = 1, max = 2.5) {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.08 + r() * 0.28;
    ctx.fillStyle = colors[(r() * colors.length) | 0];
    const s = min + r() * (max - min);
    ctx.fillRect(r() * w, r() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

function cracks(ctx, w, h, r, count, color = 'rgba(8,9,10,.7)') {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = r() * w, y = r() * h, a = r() * Math.PI * 2;
    ctx.lineWidth = 0.8 + r() * 2.2;
    ctx.beginPath(); ctx.moveTo(x, y);
    const steps = 4 + ((r() * 8) | 0);
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 1.4;
      x += Math.cos(a) * (8 + r() * 26);
      y += Math.sin(a) * (8 + r() * 26);
      ctx.lineTo(x, y);
      if (r() < 0.3) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a + 1.2) * (6 + r() * 14), y + Math.sin(a + 1.2) * (6 + r() * 14));
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
}

function roadTexture() {
  const [c, x] = makeCanvas(512, 2048);
  const r = rng(11);
  const g = x.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#24272a'); g.addColorStop(0.5, '#2c2e31'); g.addColorStop(1, '#222527');
  x.fillStyle = g; x.fillRect(0, 0, 512, 2048);
  // large dirt / wear streaks
  for (let i = 0; i < 70; i++) {
    x.globalAlpha = 0.04 + r() * 0.08;
    x.fillStyle = r() < 0.5 ? '#0d0f11' : '#665b4e';
    x.beginPath();
    x.ellipse(r() * 512, r() * 2048, 20 + r() * 80, 40 + r() * 190, r(), 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
  speckle(x, 512, 2048, r, 5200, ['#0c0d0e', '#4b4e51', '#6a6257', '#1a1c1e'], 1, 3);
  // repaired patches
  for (let i = 0; i < 5; i++) {
    x.fillStyle = 'rgba(15,16,18,.35)';
    x.fillRect(40 + r() * 340, r() * 2048, 60 + r() * 90, 70 + r() * 190);
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3;
    x.strokeRect(40 + r() * 340, r() * 2048, 60 + r() * 90, 70 + r() * 190);
  }
  cracks(x, 512, 2048, r, 26);
  // worn lane paint
  const paint = (v) => `rgba(206,194,164,${v})`;
  for (let pass = 0; pass < 2; pass++) {
    x.fillStyle = paint(pass === 0 ? 0.58 : 0.28);
    for (let y = 40; y < 2048; y += 380) x.fillRect(250 + (pass ? 4 : 0), y, 12, 190);
    x.fillStyle = paint(pass === 0 ? 0.5 : 0.2);
    x.fillRect(18, 0, 10 + pass * 3, 2048); x.fillRect(484, 0, 10 + pass * 3, 2048);
  }
  // wear off the paint
  for (let i = 0; i < 380; i++) {
    x.fillStyle = 'rgba(35,37,40,.55)';
    x.fillRect(238 + r() * 40, r() * 2048, 3 + r() * 14, 2 + r() * 8);
    x.fillRect(r() < 0.5 ? 14 + r() * 24 : 476 + r() * 24, r() * 2048, 3 + r() * 10, 2 + r() * 10);
  }
  // manhole cover
  x.fillStyle = '#1b1d1f'; x.beginPath(); x.arc(380, 820, 34, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#3d4042'; x.lineWidth = 5; x.stroke();
  const t = canvasTexture(c);
  t.repeat.set(1, 8);
  return t;
}

function groundTexture() {
  const [c, x] = makeCanvas(512, 512);
  const r = rng(23);
  x.fillStyle = '#2b2622'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 80; i++) {
    x.globalAlpha = 0.06 + r() * 0.1;
    x.fillStyle = ['#42382f', '#1a1715', '#4a3f35', '#25211e'][(r() * 4) | 0];
    x.beginPath(); x.ellipse(r() * 512, r() * 512, 16 + r() * 70, 12 + r() * 50, r() * 3, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;
  speckle(x, 512, 512, r, 2800, ['#151311', '#5b5046', '#6b5a4a', '#332b25'], 1, 3);
  for (let i = 0; i < 50; i++) {
    x.strokeStyle = 'rgba(12,10,9,.4)'; x.lineWidth = 1 + r() * 2;
    x.beginPath(); x.moveTo(r() * 512, r() * 512); x.lineTo(r() * 512, r() * 512); x.stroke();
  }
  const t = canvasTexture(c); t.repeat.set(30, 34); return t;
}

function concreteTexture() {
  const [c, x] = makeCanvas(256, 256);
  const r = rng(41);
  x.fillStyle = '#b4afa6'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    x.globalAlpha = 0.05 + r() * 0.13;
    x.fillStyle = r() < 0.6 ? '#5f5b55' : '#e0d8ca';
    x.beginPath(); x.ellipse(r() * 256, r() * 256, 12 + r() * 44, 10 + r() * 38, r() * 3, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;
  for (let i = 0; i < 16; i++) {
    const sx = r() * 256;
    x.globalAlpha = 0.08 + r() * 0.1; x.fillStyle = '#2c2722';
    x.fillRect(sx, r() * 80, 3 + r() * 10, 70 + r() * 180);
  }
  x.globalAlpha = 1;
  speckle(x, 256, 256, r, 900, ['#595650', '#e3dbcd', '#77726a'], 1, 2.5);
  cracks(x, 256, 256, r, 5, 'rgba(40,38,35,.5)');
  // panel seams
  x.strokeStyle = 'rgba(50,46,42,.35)'; x.lineWidth = 2;
  x.strokeRect(1, 1, 254, 254); x.beginPath(); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke();
  const t = canvasTexture(c); t.repeat.set(2, 2); return t;
}

function brickTexture() {
  const [c, x] = makeCanvas(256, 256);
  const r = rng(57);
  x.fillStyle = '#8b8178'; x.fillRect(0, 0, 256, 256);
  const bh = 16, bw = 42;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 8; col++) {
      const off = row % 2 ? bw / 2 : 0;
      const px = col * bw + off + 2, py = row * bh + 2;
      const v = 74 + ((r() * 34) | 0);
      x.fillStyle = `rgb(${v + 38},${v - 4},${v - 22})`;
      x.fillRect(px, py, bw - 3, bh - 3);
      x.fillStyle = `rgba(20,12,8,${0.05 + r() * 0.15})`;
      x.fillRect(px, py + bh - 7, bw - 3, 4);
    }
  }
  for (let i = 0; i < 24; i++) {
    x.globalAlpha = 0.07 + r() * 0.1; x.fillStyle = '#16110d';
    x.fillRect(r() * 256, 0, 4 + r() * 22, 80 + r() * 176);
  }
  x.globalAlpha = 1;
  const t = canvasTexture(c); t.repeat.set(2.6, 2.6); return t;
}

function crackedGlassTexture() {
  const [c, x] = makeCanvas(512, 512);
  const r = rng(73);
  // grime + old tint
  const g = x.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, 'rgba(52,58,55,.28)'); g.addColorStop(0.5, 'rgba(85,92,88,.08)'); g.addColorStop(1, 'rgba(30,34,32,.35)');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  // impact point
  const cx = 310, cy = 240;
  const rad = x.createRadialGradient(cx, cy, 0, cx, cy, 22);
  rad.addColorStop(0, 'rgba(240,248,245,.95)'); rad.addColorStop(0.45, 'rgba(205,220,218,.6)'); rad.addColorStop(1, 'rgba(190,210,208,0)');
  x.fillStyle = rad; x.beginPath(); x.arc(cx, cy, 23, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(224,238,236,.82)'; x.lineCap = 'round';
  // radial fractures
  for (let i = 0; i < 16; i++) {
    let a = (i / 16) * Math.PI * 2 + (r() - 0.5) * 0.3;
    let px = cx, py = cy, len = 0;
    x.lineWidth = 1.2 + r() * 1.8;
    x.beginPath(); x.moveTo(px, py);
    const segs = 3 + ((r() * 5) | 0);
    for (let s = 0; s < segs; s++) {
      const d = 24 + r() * 62; a += (r() - 0.5) * 0.42;
      px += Math.cos(a) * d; py += Math.sin(a) * d; len += d;
      x.lineTo(px, py);
      if (r() < 0.5) {
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(a + 1.3) * (10 + r() * 28), py + Math.sin(a + 1.3) * (10 + r() * 28));
        x.moveTo(px, py);
      }
    }
    x.stroke();
  }
  // concentric shards
  for (let ring = 0; ring < 3; ring++) {
    x.lineWidth = 1 + r();
    x.beginPath();
    const rr = 34 + ring * 38 + r() * 10;
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2 + ring;
      const rr2 = rr * (0.75 + r() * 0.5);
      const px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2 * 0.85;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  // corner cracks
  cracks(x, 512, 512, r, 5, 'rgba(220,235,232,.5)');
  // dust splatter
  for (let i = 0; i < 160; i++) {
    x.fillStyle = `rgba(196,184,164,${0.04 + r() * 0.14})`;
    x.beginPath(); x.arc(r() * 512, r() * 512, 2 + r() * 12, 0, Math.PI * 2); x.fill();
  }
  return canvasTexture(c, { repeat: false });
}

function barrierTexture() {
  const [c, x] = makeCanvas(256, 64);
  x.fillStyle = '#b59b3d'; x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#1a1a18';
  for (let i = -1; i < 8; i++) {
    x.beginPath();
    x.moveTo(i * 44, 64); x.lineTo(i * 44 + 22, 0); x.lineTo(i * 44 + 44, 0); x.lineTo(i * 44 + 22, 64); x.closePath(); x.fill();
  }
  const r = rng(5);
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(35,30,24,${0.15 + r() * 0.4})`; x.fillRect(r() * 256, r() * 64, 2 + r() * 8, 1 + r() * 4); }
  return canvasTexture(c);
}

function crateTexture() {
  const [c, x] = makeCanvas(256, 256);
  const r = rng(88);
  x.fillStyle = '#6f583c'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5; i++) {
    x.fillStyle = `rgb(${88 + ((r() * 24) | 0)},${66 + ((r() * 18) | 0)},${40 + ((r() * 12) | 0)})`;
    x.fillRect(i * 51 + 2, 0, 47, 256);
    x.fillStyle = 'rgba(20,14,8,.4)'; x.fillRect(i * 51, 0, 2, 256);
  }
  for (let i = 0; i < 60; i++) {
    x.fillStyle = `rgba(35,25,15,${0.08 + r() * 0.16})`;
    x.fillRect(r() * 256, r() * 256, 1 + r() * 3, 20 + r() * 140);
  }
  x.strokeStyle = '#3b2c1b'; x.lineWidth = 18; x.strokeRect(9, 9, 238, 238);
  x.lineWidth = 14; x.beginPath(); x.moveTo(16, 16); x.lineTo(240, 240); x.moveTo(240, 16); x.lineTo(16, 240); x.stroke();
  x.strokeStyle = 'rgba(200,170,120,.25)'; x.lineWidth = 2; x.strokeRect(20, 20, 216, 216);
  return canvasTexture(c);
}

function canvasFabricTexture() {
  const [c, x] = makeCanvas(256, 256);
  const r = rng(101);
  x.fillStyle = '#777357'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(30,28,20,.12)' : 'rgba(180,170,135,.1)';
    x.fillRect(r() * 256, r() * 256, 1 + r() * 9, 1);
  }
  x.strokeStyle = 'rgba(28,26,18,.45)'; x.lineWidth = 4;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke(); }
  for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(25,22,16,.22)'; x.beginPath(); x.ellipse(r() * 256, r() * 256, 14 + r() * 36, 8 + r() * 20, r() * 3, 0, Math.PI * 2); x.fill(); }
  return canvasTexture(c);
}

function signTexture() {
  const [c, x] = makeCanvas(512, 160);
  x.fillStyle = '#1e3a2c'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#d8d2bd'; x.lineWidth = 7; x.strokeRect(8, 8, 496, 144);
  x.fillStyle = '#e6dfc9'; x.textAlign = 'center';
  x.font = '700 58px Arial, sans-serif'; x.fillText('SECTOR 7', 256, 72);
  x.font = '600 34px Arial, sans-serif'; x.fillText('CHECKPOINT  ·  EVAC ROUTE', 256, 122);
  const r = rng(3);
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(25,20,15,${0.1 + r() * 0.35})`; x.fillRect(r() * 512, r() * 160, 2 + r() * 28, 1 + r() * 7); }
  return canvasTexture(c, { repeat: false });
}

function particleTextures() {
  const soft = (() => {
    const [c, x] = makeCanvas(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return canvasTexture(c, { repeat: false });
  })();
  const smoke = (() => {
    const [c, x] = makeCanvas(128, 128);
    const r = rng(7);
    for (let i = 0; i < 22; i++) {
      const px = 46 + r() * 36, py = 46 + r() * 36, rr = 16 + r() * 26;
      const g = x.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    // erase edges for irregular outline
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, rr = 56 + r() * 10;
      const g = x.createRadialGradient(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 0, 64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 20);
      g.addColorStop(0, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    return canvasTexture(c, { repeat: false, srgb: false });
  })();
  const fire = (() => {
    const [c, x] = makeCanvas(128, 128);
    const r = rng(19);
    const g = x.createRadialGradient(64, 66, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,205,105,.95)');
    g.addColorStop(0.55, 'rgba(255,120,36,.7)'); g.addColorStop(1, 'rgba(180,30,5,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 14; i++) {
      const px = 64 + (r() - 0.5) * 78, py = 64 + (r() - 0.5) * 78;
      const rr = 8 + r() * 20;
      const g2 = x.createRadialGradient(px, py, 0, px, py, rr);
      g2.addColorStop(0, 'rgba(0,0,0,.55)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g2; x.fillRect(0, 0, 128, 128);
    }
    return canvasTexture(c, { repeat: false, srgb: false });
  })();
  const muzzle = (() => {
    const [c, x] = makeCanvas(256, 256);
    const r = rng(29);
    x.translate(128, 128);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 96);
    g.addColorStop(0, 'rgba(255,252,230,1)'); g.addColorStop(0.25, 'rgba(255,214,120,.95)'); g.addColorStop(0.6, 'rgba(255,130,40,.55)'); g.addColorStop(1, 'rgba(255,80,10,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 100, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.35;
      const len = 70 + r() * 52, wid = 10 + r() * 16;
      const lg = x.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      lg.addColorStop(0, 'rgba(255,240,190,.95)'); lg.addColorStop(0.5, 'rgba(255,170,60,.65)'); lg.addColorStop(1, 'rgba(255,100,20,0)');
      x.fillStyle = lg;
      x.beginPath();
      x.moveTo(Math.cos(a + 0.5) * wid, Math.sin(a + 0.5) * wid);
      x.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      x.lineTo(Math.cos(a - 0.5) * wid, Math.sin(a - 0.5) * wid);
      x.closePath(); x.fill();
    }
    return canvasTexture(c, { repeat: false, srgb: false });
  })();
  const shadow = (() => {
    const [c, x] = makeCanvas(128, 128);
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(0.55, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return canvasTexture(c, { repeat: false, srgb: false });
  })();
  const spark = (() => {
    const [c, x] = makeCanvas(32, 32);
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.35, 'rgba(255,200,100,.9)'); g.addColorStop(1, 'rgba(255,100,20,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return canvasTexture(c, { repeat: false, srgb: false });
  })();
  return { soft, smoke, fire, muzzle, shadow, spark };
}

export function createTextures() {
  return {
    road: roadTexture(),
    ground: groundTexture(),
    concrete: concreteTexture(),
    brick: brickTexture(),
    crackedGlass: crackedGlassTexture(),
    barrier: barrierTexture(),
    crate: crateTexture(),
    canvasFabric: canvasFabricTexture(),
    sign: signTexture(),
    ...particleTextures(),
  };
}
