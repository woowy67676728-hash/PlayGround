import * as THREE from '../vendor/three.module.min.js';
import {
  std, addBox, addCyl, addBlob, buildCar, buildBarrier, buildSandbags, buildCrate, buildBarrel,
} from './vehicles.js';

/* Procedural ruined city: everything is built from code. */

const PI = Math.PI;
export const FRONT_X = 12.5;
export const BOUNDS = { x: 11.7, zMin: -31, zMax: 33.5 };
export const WRECK_XY = { x: 3.8, z: 21.2, rot: 0.24 };

export function addCollider(world, x, z, hw, hd, rot = 0) {
  const c = { x, z, hw, hd, rot };
  world.colliders.push(c);
  return c;
}

function addShootableGroup(world, group) {
  group.traverse(o => {
    if (o.isMesh && o.material && !o.material.transparent) world.shootables.push(o);
  });
}

/* ----------------------------------- sky ------------------------------------ */

function buildSky(world) {
  const geo = new THREE.SphereGeometry(290, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x1c2534) },
      uMid: { value: new THREE.Color(0x5f4a4e) },
      uHorizon: { value: new THREE.Color(0xf09a5a) },
      uSun: { value: new THREE.Color(0xffd08a) },
      uSunDir: { value: new THREE.Vector3(-0.46, 0.13, -0.88).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = wp.xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHorizon, uSun, uSunDir;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.55;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(11.7, 3.1); a *= 0.5; }
        return v;
      }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.08, 1.0);
        vec3 sunDir = normalize(uSunDir);
        float sd = max(dot(d, sunDir), 0.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.16, 0.72, h));
        col += uSun * pow(sd, 24.0) * 1.1;
        col += uSun * pow(sd, 4.0) * 0.22;
        // horizon smoke glow
        col += vec3(0.5, 0.2, 0.08) * exp(-abs(h) * 14.0) * (0.35 + 0.3 * fbm(d.xz * 5.0));
        // broken cloud deck
        vec2 uv = d.xz / (abs(d.y) + 0.16);
        float c = fbm(uv * 0.9 + vec2(1.3, 0.4));
        float c2 = fbm(uv * 2.3 + vec2(4.0, 1.0));
        float cloud = smoothstep(0.42, 0.78, c * 0.72 + c2 * 0.28);
        cloud *= smoothstep(0.02, 0.26, h);
        vec3 cloudDark = vec3(0.055, 0.06, 0.078);
        vec3 cloudLit = mix(vec3(0.3, 0.21, 0.19), vec3(0.95, 0.5, 0.27), pow(sd, 1.5) * 0.9 + 0.12);
        vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.0, 0.08, h) * (0.35 + 0.65 * pow(sd, 2.0)) + exp(-h * 7.0) * 0.35);
        col = mix(col, cloudCol, cloud * 0.86);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  world.scene.add(sky);
  world.sky = sky;
  world.skySunDir = mat.uniforms.uSunDir.value.clone();
}

function buildLights(world) {
  const scene = world.scene;
  const hemi = new THREE.HemisphereLight(0x9eabc2, 0x3a2b22, 0.92);
  scene.add(hemi);
  // low, warm sun from beyond the checkpoint
  const sun = new THREE.DirectionalLight(0xffb478, 2.7);
  sun.position.set(-26, 22, -34);
  sun.target.position.set(0, 0, 8);
  scene.add(sun, sun.target);
  // cool sky fill from behind the player
  const fill = new THREE.DirectionalLight(0x6f8ba8, 0.75);
  fill.position.set(14, 16, 30);
  fill.target.position.set(0, 1, 8);
  scene.add(fill, fill.target);
  const ambient = new THREE.AmbientLight(0x403a3a, 0.55);
  scene.add(ambient);
  world.lights = { hemi, sun, fill, ambient };
}

/* ---------------------------------- ground ---------------------------------- */

function buildGround(world) {
  const { scene, tex } = world;
  const groundMat = std(0xffffff, { map: tex.ground, roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(380, 440), groundMat);
  ground.rotation.x = -PI / 2; ground.position.set(0, -0.025, -30);
  scene.add(ground); world.shootables.push(ground);

  const roadMat = new THREE.MeshStandardMaterial({ map: tex.road, roughness: 0.86, metalness: 0.08, color: 0xe0ddd8 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(15, 300), roadMat);
  road.rotation.x = -PI / 2; road.position.set(0, 0.012, -25);
  scene.add(road); world.shootables.push(road);
  world.road = road;

  // sidewalks in chipped segments
  const r = world.rng;
  const sideMatBase = std(0xffffff, { map: tex.concrete, roughness: 0.96, metalness: 0.02 });
  for (const side of [-1, 1]) {
    for (let z = -146; z < 110; z += 12) {
      const mat = sideMatBase.clone();
      mat.color.setHex([0xc6c1b7, 0xb8b3aa, 0xd0c9bd, 0xaaa69f][(r() * 4) | 0]);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.2, 11.86), mat);
      seg.position.set(side * 9.95, 0.07 + (r() - 0.5) * 0.035, z);
      seg.rotation.z = (r() - 0.5) * 0.012;
      seg.rotation.y = (r() - 0.5) * 0.006;
      scene.add(seg); world.shootables.push(seg);
    }
    // curb
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 260), std(0x9b978f, { roughness: 0.95 }));
    curb.position.set(side * 7.58, 0.08, -25);
    scene.add(curb);
  }
}

/* --------------------------------- buildings -------------------------------- */

const BUILDINGS = [
  { side: -1, z: -44, w: 22, d: 14, h: 17, kind: 'concrete', tint: 0xd6d0c6, seed: 3 },
  { side: -1, z: -21, w: 14, d: 15, h: 12.5, kind: 'brick', tint: 0xf2dacb, seed: 8 },
  { side: -1, z: 4, w: 18, d: 16, h: 23, kind: 'dark', tint: 0xb2b7be, seed: 13, antenna: true },
  { side: -1, z: 27, w: 16, d: 16, h: 11.5, kind: 'brick', tint: 0xe6c7b5, seed: 21 },
  { side: -1, z: 48, w: 20, d: 15, h: 16.5, kind: 'concrete', tint: 0xcfc9bf, seed: 27 },
  { side: -1, z: -70, w: 24, d: 16, h: 19, kind: 'dark', tint: 0xa3a9b2, seed: 33 },
  { side: 1, z: 46, w: 22, d: 15, h: 15, kind: 'brick', tint: 0xe8cdbe, seed: 41 },
  { side: 1, z: 25, w: 17, d: 16, h: 10.5, kind: 'concrete', tint: 0xdcd5c8, seed: 47 },
  { side: 1, z: 6, w: 14, d: 15, h: 19, kind: 'dark', tint: 0xb9bcc0, seed: 52 },
  { side: 1, z: -13, w: 16, d: 15, h: 13, kind: 'brick', tint: 0xedcfc0, seed: 59 },
  { side: 1, z: -34, w: 20, d: 16, h: 22, kind: 'concrete', tint: 0xcac4ba, seed: 65 },
  { side: 1, z: -59, w: 24, d: 16, h: 16, kind: 'dark', tint: 0xa9adb4, seed: 72 },
  { side: 1, z: -86, w: 22, d: 16, h: 21, kind: 'concrete', tint: 0xc0bcb4, seed: 79 },
];

function buildBuildings(world) {
  const { scene, tex } = world;
  const mats = {
    concrete: new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.96, metalness: 0.02 }),
    brick: new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.94, metalness: 0.02 }),
    dark: new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.92, metalness: 0.04 }),
  };
  const rebarMat = std(0x4b2c1d, { roughness: 0.9, metalness: 0.4 });
  const trimMat = std(0x8e8880, { roughness: 0.95 });
  for (const spec of BUILDINGS) buildBuilding(world, spec, mats, rebarMat, trimMat);
  world.facadeMats = mats;
}

function buildBuilding(world, spec, mats, rebarMat, trimMat) {
  const { side, z, w, d, h, kind, tint, seed } = spec;
  const r = (() => { let s = seed * 7919 + 17; return () => { s = (s * 16807) % 2147483647; return (s & 0xffffff) / 0xffffff; }; })();
  const mat = mats[kind].clone();
  mat.color.setHex(tint);
  const grp = new THREE.Group();
  world.scene.add(grp);
  const secW = w / 3;
  const sectionHeights = [h, h * (0.55 + r() * 0.2), h * (0.68 + r() * 0.24)];
  if (r() < 0.5) [sectionHeights[0], sectionHeights[2]] = [sectionHeights[2], sectionHeights[0]];
  if (spec.h > 17) sectionHeights[1] = h * (0.82 + r() * 0.1);
  for (let i = 0; i < 3; i++) {
    const sw = secW * (0.985 + r() * 0.01);
    const hh = Math.max(4.5, sectionHeights[i]);
    const zc = z - w / 2 + secW * (i + 0.5);
    const xc = side * (FRONT_X + d / 2);
    const box = addBox(grp, d, hh, sw, mat, xc, 0.2 + hh / 2, zc);
    world.shootables.push(box);
    // uneven parapet / collapsed wall piece on some roofs
    if (r() < 0.75) {
      const slab = addBox(grp, d * (0.35 + r() * 0.3), 0.38, sw * (0.3 + r() * 0.3), mat,
        xc + (r() - 0.5) * d * 0.3, 0.2 + hh + 0.12, zc + (r() - 0.5) * sw * 0.3,
        (r() - 0.5) * 0.7, r() * 2, (r() - 0.5) * 0.8);
      world.shootables.push(slab);
    }
    // facade pilasters add relief
    for (const pz of [-sw * 0.5 + 0.15, sw * 0.5 - 0.15]) {
      addBox(grp, 0.34, hh, 0.34, trimMat, side * (FRONT_X - 0.14), 0.2 + hh / 2, zc + pz);
    }
    addBox(grp, 0.22, 0.5, sw, trimMat, side * (FRONT_X - 0.08), 0.2 + 2.1, zc);
    // exposed roof rebar
    for (let k = 0; k < 2; k++) {
      const rb = addCyl(grp, 0.025, 0.025, 1.2 + r() * 1.2, 5, rebarMat,
        side * (FRONT_X + 0.15 + r() * 0.5), 0.2 + hh + 0.45, zc + (r() - 0.5) * sw * 0.8,
        (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.9);
      world.shootables.push(rb);
    }
    // windows
    if (hh > 5) {
      const rows = Math.floor((hh - 2.3) / 3.05);
      const cols = Math.max(1, Math.floor(sw / 2.5));
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          if (r() < 0.16) continue;
          const wy = 0.2 + 2.85 + rr * 3.05;
          const wz = zc - sw / 2 + (cc + 0.5) * (sw / cols);
          if (wy > hh - 0.6) continue;
          let color = [0x080b0f, 0x0c1117, 0x05080a, 0x11171d][(r() * 4) | 0];
          if (r() < 0.11) color = [0xffa54f, 0xffc06a, 0xf28b3c][(r() * 3) | 0];
          else if (r() < 0.025) color = 0x7fb9c2;
          world.windowData.push({ x: side * (FRONT_X - 0.035), y: wy, z: wz, side, w: 1.15 + r() * 0.2, h: 1.62 + r() * 0.18, color });
          if (r() < 0.35) {
            addBox(grp, 0.28, 0.12, 1.55, trimMat, side * (FRONT_X - 0.12), wy - 0.95, wz);
          }
        }
      }
    }
  }
  // rubble around the base
  for (let i = 0; i < 13; i++) {
    const lz = z - w / 2 + r() * w;
    const lx = side * (FRONT_X - 0.35 - r() * 2.4);
    world.rubbleData.push({ x: lx, z: lz, s: 0.22 + r() * 0.55, color: [0x6a655e, 0x5c5751, 0x7b6b5e, 0x715143][(r() * 4) | 0], ry: r() * 6 });
  }
  if (spec.antenna) {
    addCyl(grp, 0.06, 0.12, 6.5, 6, std(0x42494e, { metalness: 0.6, roughness: 0.5 }), side * (FRONT_X + 2.2), 0.2 + sectionHeights[1] + 3.2, z);
    addBox(grp, 0.08, 0.08, 3.0, std(0x42494e, { metalness: 0.6, roughness: 0.5 }), side * (FRONT_X + 2.2), 0.2 + sectionHeights[1] + 5.0, z);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3524, toneMapped: false }));
    tip.position.set(side * (FRONT_X + 2.2), 0.2 + sectionHeights[1] + 6.55, z);
    grp.add(tip);
  }
}

function finalizeWindows(world) {
  const data = world.windowData;
  if (!data.length) return;
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, data.length);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const qR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -PI / 2, 0));
  const qL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI / 2, 0));
  data.forEach((d, i) => {
    dummy.position.set(d.x, d.y, d.z);
    dummy.quaternion.copy(d.side > 0 ? qR : qL);
    dummy.scale.set(d.w, d.h, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, col.setHex(d.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  world.scene.add(mesh);
}

function buildSkyline(world) {
  const { scene } = world;
  const r = world.rng;
  const mat = std(0x4a4f58, { roughness: 1, metalness: 0 });
  const mat2 = std(0x3d4149, { roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const x = -56 + i * 8.5 + (r() - 0.5) * 5;
    const z = -112 - r() * 26;
    const hh = 22 + r() * 34;
    const w = 8 + r() * 9;
    const b = addBox(scene, w, hh, 10 + r() * 8, i % 2 ? mat : mat2, x, hh / 2, z, 0, r() * 0.3, 0);
    if (i % 4 === 1) {
      addBox(scene, w * 0.45, hh * 0.4, 8, mat, x + (r() - 0.5) * 3, hh + hh * 0.17, z, 0, r(), 0);
    }
  }
  // a distant broken bridge / elevated rail silhouette
  const bmat = std(0x383c43, { roughness: 0.95 });
  for (let i = 0; i < 5; i++) addBox(scene, 1.6, 10 + i * 1.5, 1.6, bmat, -36 + i * 18, 5.5 + i * 0.8, -93);
  addBox(scene, 76, 1.3, 2.0, bmat, 0, 11.5, -93, 0, 0, 0.025);
}

function finalizeRubble(world) {
  const data = world.rubbleData;
  const geo = new THREE.DodecahedronGeometry(0.5, 0);
  const mat = std(0xffffff, { roughness: 1, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, data.length);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  data.forEach((d, i) => {
    dummy.position.set(d.x, Math.max(0.1, d.s * 0.28), d.z);
    dummy.rotation.set(d.ry || 0, d.ry * 1.7 || 0, d.ry * 0.6 || 0);
    dummy.scale.set(d.s * (0.8 + ((i * 0.37) % 0.5)), d.s * (0.55 + ((i * 0.21) % 0.4)), d.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, col.setHex(d.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  world.scene.add(mesh);
}

/* ---------------------------------- props ----------------------------------- */

function addGlow(scene, tex, x, y, z, scale, color, opacity = 0.6) {
  const mat = new THREE.SpriteMaterial({ map: tex.soft, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z); s.scale.set(scale, scale, 1);
  scene.add(s);
  return s;
}

function addLamp(world, side, z, lit, lean = 0) {
  const { scene, tex } = world;
  const g = new THREE.Group();
  const dark = std(0x24282b, { roughness: 0.55, metalness: 0.65 });
  addCyl(g, 0.075, 0.12, 6.5, 8, dark, 0, 3.25, 0);
  addBox(g, 0.42, 0.22, 0.42, dark, 0, 0.11, 0);
  addBox(g, 1.75, 0.075, 0.075, dark, -side * 0.84, 6.5, 0);
  addBox(g, 0.3, 0.075, 0.075, dark, -side * 1.4, 6.42, 0, 0, 0, side * 0.5);
  addBox(g, 0.58, 0.13, 0.27, dark, -side * 1.62, 6.32, 0);
  const bulbMat = lit ? new THREE.MeshBasicMaterial({ color: 0xffd18a, toneMapped: false }) : std(0x3b3a36, { roughness: 0.4 });
  addBox(g, 0.4, 0.035, 0.18, bulbMat, -side * 1.62, 6.25, 0);
  g.position.set(side * 8.5, 0.2, z);
  g.rotation.z = lean;
  g.rotation.y = (Math.random() - 0.5) * 0.25;
  scene.add(g);
  if (lit) {
    const wp = new THREE.Vector3(-side * 1.62, 6.22, 0).applyEuler(g.rotation).add(g.position);
    addGlow(scene, tex, wp.x, wp.y, wp.z, 3.2, 0xffb45c, 0.55);
  }
}

function addCarProp(world, x, z, rot, color, scale = 1) {
  const car = buildCar({ color, shadowTex: world.tex.shadow, burnt: true });
  car.position.set(x, 0.02, z); car.rotation.y = rot; car.scale.setScalar(scale);
  world.scene.add(car);
  addShootableGroup(world, car);
  addCollider(world, x, z, 1.02 * scale, 2.3 * scale, rot);
  return car;
}

function addBarrierProp(world, x, z, length, rot) {
  const g = buildBarrier(length, world.tex.barrier, world.tex.shadow);
  g.position.set(x, 0.02, z); g.rotation.y = rot;
  world.scene.add(g);
  addShootableGroup(world, g);
  addCollider(world, x, z, length / 2, 0.42, rot);
  return g;
}

function addSandbagProp(world, x, z, length, rows, rot) {
  const g = buildSandbags(length, rows, world.tex.shadow);
  g.position.set(x, 0.16, z); g.rotation.y = rot;
  world.scene.add(g);
  addShootableGroup(world, g);
  addCollider(world, x, z, length / 2, 0.48, rot);
  return g;
}

function addCrateProp(world, x, y, z, size, rot = 0, collide = true) {
  const g = buildCrate(size, world.tex.crate, y === 0 ? world.tex.shadow : null);
  g.position.set(x, y, z); g.rotation.y = rot;
  world.scene.add(g);
  addShootableGroup(world, g);
  if (collide) addCollider(world, x, z, size / 2 + 0.05, size / 2 + 0.05, rot);
  return g;
}

function addBarrelProp(world, x, z, color, collide = true) {
  const g = buildBarrel(color, world.tex.shadow);
  g.position.set(x, 0.02, z); g.rotation.y = Math.random() * 5;
  world.scene.add(g);
  addShootableGroup(world, g);
  if (collide) addCollider(world, x, z, 0.34, 0.34, 0);
  return g;
}

function buildProps(world) {
  const { scene, tex } = world;
  // wrecked cars
  world.burningCar = addCarProp(world, 4.0, 4.8, 1.12, 0x453c34);
  addCarProp(world, -7.2, 26.4, 0.1, 0x3d4c55);
  addCarProp(world, 7.05, -7.8, -0.35, 0x50443a);
  addCarProp(world, -2.3, -17.2, 1.32, 0x4d4a43);
  addCarProp(world, 9.7, 31.8, 0.15, 0x3c3f41, 0.94);
  addCarProp(world, -9.9, -9.8, 0.22, 0x5a4b3b);

  // cover in the combat zone
  addBarrierProp(world, -1.7, 8.7, 3.2, 0.24);
  addBarrierProp(world, -5.6, 13.8, 2.7, 1.18);
  addBarrierProp(world, 8.25, 0.9, 2.6, 0.08);
  addBarrierProp(world, -7.6, -11.2, 3.0, 0.12);
  addSandbagProp(world, 6.45, 10.3, 3.2, 4, -0.32);
  addSandbagProp(world, 0.3, 1.7, 3.3, 4, -0.14);
  addSandbagProp(world, 7.6, 15.9, 2.2, 3, 1.12);
  // crates
  addCrateProp(world, 8.05, 0, 5.9, 1.12, 0.16);
  addCrateProp(world, 8.0, 1.12, 5.85, 1.02, -0.28, false);
  addCrateProp(world, 8.35, 0, 12.6, 1.0, 0.34);
  addCrateProp(world, 8.55, 0, 27.6, 1.15, 0.25);
  addCrateProp(world, 8.3, 1.15, 27.5, 0.95, -0.2, false);
  addCrateProp(world, -8.55, 0, 18.4, 1.05, 0.2);
  // barrels
  world.burningBarrel = addBarrelProp(world, -8.55, 15.6, 0x6d3323);
  addBarrelProp(world, 7.65, 2.2, 0x354c5c);
  addBarrelProp(world, 8.3, 2.35, 0x6b3a28);
  addBarrelProp(world, -9.0, 32.0, 0x4a4d50);
  addBarrelProp(world, 9.2, -5.2, 0x693b28);

  // lamp posts
  for (const [side, z, lit, lean] of [
    [1, 23, false, 0.03], [-1, 5, true, -0.05], [1, -11, true, 0.08], [-1, -27, false, 0.02],
    [1, 41, false, -0.04], [-1, 57, true, 0.06], [1, -45, false, 0.09], [-1, 69, false, 0.03],
    [1, 67, false, 0.02], [-1, -51, true, -0.03],
  ]) addLamp(world, side, z, lit, lean);

  buildCheckpoint(world);
  buildPoles(world);
  buildFlag(world);

  // scattered debris along the gutters and curbs
  const r = world.rng;
  for (let i = 0; i < 90; i++) {
    const side = r() < 0.5 ? -1 : 1;
    const x = side * (7.7 + r() * 4.2);
    const z = -32 + r() * 66;
    if (x > 7.2 && x < 9.2 && z > 18 && z < 24) continue; // keep exit path tidy
    world.rubbleData.push({ x, z, s: 0.12 + r() * 0.4, color: [0x69645d, 0x7a7268, 0x5d5a55, 0x7c5d4e][(r() * 4) | 0], ry: r() * 6 });
  }
  // big rubble heaps for hard cover
  for (const [x, z, s, col] of [[-7.4, -5.4, 1.5, 0x68635c], [7.7, -11.6, 1.35, 0x746b60], [-6.3, 4.8, 1.05, 0x7a6557], [2.6, -12.3, 1.1, 0x655f58]]) {
    const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), std(col, { roughness: 1, flatShading: true }));
    heap.position.set(x, s * 0.52, z); heap.rotation.set(0.4, x * 1.3, 0.25); heap.scale.set(1.1, 0.72, 0.95);
    scene.add(heap); world.shootables.push(heap);
    if (z > -12) addCollider(world, x, z, s * 0.78, s * 0.72, 0);
  }
}

function buildCheckpoint(world) {
  const { scene, tex } = world;
  const conc = std(0xa5a098, { map: tex.concrete, roughness: 0.95 });
  const concDark = std(0x7f7b75, { map: tex.concrete, roughness: 0.95 });
  const g = new THREE.Group(); scene.add(g);
  for (const sx of [-8.6, 8.6]) {
    addBox(g, 1.05, 6.6, 1.05, conc, sx, 3.5, -14.5);
    addBox(g, 1.45, 0.65, 1.45, concDark, sx, 0.5, -14.5);
    addBox(g, 1.25, 0.4, 1.25, concDark, sx, 6.95, -14.5, 0, 0.12, 0.08);
    // hazard stripes
    addBox(g, 0.95, 0.34, 0.05, new THREE.MeshBasicMaterial({ map: tex.barrier }), sx, 1.25, -13.95);
    addCollider(world, sx, -14.5, 0.58, 0.58, 0);
    // rebar poking from the tops
    for (let i = 0; i < 3; i++) {
      addCyl(g, 0.022, 0.022, 1.1, 5, std(0x4a2e20, { roughness: 0.9 }), sx + (i - 1) * 0.3, 7.45, -14.5 + (i - 1) * 0.18, (i - 1) * 0.3, 0, (i - 1) * 0.25);
    }
  }
  addBox(g, 12.7, 0.78, 0.95, conc, -2.8, 6.62, -14.5);
  addBox(g, 3.7, 0.72, 0.92, concDark, 7.25, 6.58, -14.5, 0, 0, -0.035);
  // broken dangling slab in the gap
  addBox(g, 2.1, 0.3, 0.85, concDark, 4.45, 6.35, -14.5, 0.1, 0, -0.32);
  // sign facing the player
  addBox(g, 6.05, 2.02, 0.14, std(0x1c2622, { roughness: 0.8 }), -2.5, 5.25, -14.36);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.86, 1.82), new THREE.MeshStandardMaterial({ map: tex.sign, roughness: 0.82, emissive: 0x1b1712, emissiveMap: tex.sign, emissiveIntensity: 0.45 }));
  sign.position.set(-2.5, 5.25, -14.28); g.add(sign);
  for (const sx of [-5.1, 0.1]) addCyl(g, 0.025, 0.025, 1.2, 5, std(0x26292a), sx, 6.25, -14.3);
  // hanging broken cables
  const cableMat = new THREE.LineBasicMaterial({ color: 0x121314 });
  for (let k = 0; k < 3; k++) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector3(4.0 + t * 2.0, 6.3 - Math.sin(t * PI) * (0.7 + k * 0.15), -14.4 + (k - 1) * 0.12));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  }
  addShootableGroup(world, g);
}

function buildPoles(world) {
  const { scene } = world;
  const wood = std(0x342c25, { roughness: 0.98 });
  const poleX = -9.7, zs = [-33, -6, 22, 49];
  const tops = [];
  for (const z of zs) {
    const g = new THREE.Group();
    addCyl(g, 0.1, 0.15, 9.0, 7, wood, 0, 4.5, 0);
    addBox(g, 2.0, 0.12, 0.12, wood, 0, 8.45, 0, 0, 0.05, 0);
    addBox(g, 1.2, 0.1, 0.1, wood, 0, 7.7, 0, 0, 0.05, 0);
    g.position.set(poleX, 0.18, z); g.rotation.z = (z % 3 - 1) * 0.012;
    scene.add(g);
    tops.push([new THREE.Vector3(poleX - 0.85, 8.65, z), new THREE.Vector3(poleX + 0.85, 8.69, z), new THREE.Vector3(poleX + 0.5, 7.9, z)]);
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x111213, transparent: true, opacity: 0.85 });
  for (let i = 0; i < tops.length - 1; i++) {
    for (let w = 0; w < 3; w++) {
      const a = tops[i][w], b = tops[i + 1][w], pts = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(t * PI) * (0.85 + w * 0.12);
        pts.push(p);
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
  }
}

function buildFlag(world) {
  const { scene } = world;
  const poleMat = std(0x666b6e, { roughness: 0.45, metalness: 0.7 });
  const g = new THREE.Group();
  addCyl(g, 0.045, 0.065, 6.2, 8, poleMat, 8.95, 3.1, 9.4);
  addCyl(g, 0.1, 0.1, 0.12, 8, poleMat, 8.95, 6.22, 9.4);
  const flagGeo = new THREE.PlaneGeometry(2.3, 1.28, 12, 5);
  flagGeo.translate(1.15, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0x8e2b22, roughness: 0.9, side: THREE.DoubleSide });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(8.97, 5.42, 9.4); flag.rotation.y = 0.28;
  g.add(flag);
  // emblem: tattered pale disc
  const emb = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, 16, 1, 0.4, 4.4), std(0xcabf9e, { roughness: 0.95, side: THREE.DoubleSide }));
  emb.position.set(-0.72, 0, 0.012); flag.add(emb);
  scene.add(g);
  addShootableGroup(world, g);
  addCollider(world, 8.95, 9.4, 0.16, 0.16, 0);
  world.flag = flag;
  world.flagBase = flagGeo.attributes.position.array.slice();
}

export function buildCity(world) {
  buildSky(world);
  buildLights(world);
  buildGround(world);
  buildBuildings(world);
  buildSkyline(world);
  buildProps(world);
  finalizeWindows(world);
  finalizeRubble(world);
}
