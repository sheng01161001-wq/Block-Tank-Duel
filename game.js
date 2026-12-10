// 積木坦克對決 —— 方塊坦克砲擊遊戲（原創）
import * as THREE from 'three';

const VERSION = 'v6.0';
const S = 0.5;                 // 一個方塊的邊長（世界單位）
const G = 18;                  // 重力
let grav = G, wind = 0;        // 這一關的重力（月球比較小）、風（左右推砲彈，正數往右）
const WATER_Y = -0.7;          // 河面高度
const RIVER = [-16, -10];      // 河的 z 範圍
const CLIFF_X = 20;            // 左右峽谷牆
const BACK_Z = -58;            // 後方峽谷牆
const WIN_RATIO = 0.5;         // 敵方剩一半以下就贏
const LOSE_RATIO = 0.5;        // 我方剩一半以下就輸
const SHELL_RADIUS = 2.6;      // 我方砲彈爆炸半徑
const ENEMY_RADIUS = 2.1;      // 敵方砲彈爆炸半徑（v6 可以閃躲了，所以加大）
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = id => document.getElementById(id);

// ================= 畫面 =================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2d3a6, 70, 150);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

const hemi = new THREE.HemisphereLight(0xfff1dc, 0xa0703c, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.3);
sun.position.set(-18, 32, 14);
sun.target.position.set(0, 0, -16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 38, bottom: -38, near: 1, far: 100 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const flash = new THREE.PointLight(0xffaa55, 0, 30, 2);
scene.add(flash);

function makeSky(cols) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, cols[0]); gr.addColorStop(0.55, cols[1]); gr.addColorStop(1, cols[2]);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeBlockTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32);
  g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 29, 29);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function makeRadial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const blockTex = makeBlockTex();
const boxGeo = new THREE.BoxGeometry(S, S, S);
const blockMat = new THREE.MeshLambertMaterial({ map: blockTex });
const fireTex = makeRadial(['rgba(255,252,230,1)', 'rgba(255,205,90,1)', 'rgba(255,120,30,0.85)', 'rgba(200,60,10,0)']);
const smokeTex = makeRadial(['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0)']);

// ================= 場景主題 =================
const THEMES = {
  desert: { name: '沙漠', sky: ['#5aa4e0', '#a9d2ef', '#f6dcae'], fog: 0xf2d3a6, exposure: 1.05,
    hemi: [0xfff1dc, 0xa0703c, 1.15], sun: [0xfff0d0, 2.3],
    ground: ['#e2c48a', '#e8cb93', '#d7b47c'], speck: '#8fae4c', path: ['#c9a066', '#c0975e'],
    strata: ['#c8693a', '#dc8d52', '#b65832', '#e2a368', '#cf7744'], cap: ['#e8b67a', '#9bb04a'],
    bed: ['#8a6a48', '#7d5f40'], water: 0x3ab0c6, waterOp: 0.82, lava: false, far: 0xc77b4a, tree: 'cactus', rock: ['#9c7d60', '#8a6c52'] },
  snow: { name: '雪原', sky: ['#6f9cc9', '#bcd3ea', '#eef3f8'], fog: 0xdfe8f1, exposure: 1.0,
    hemi: [0xf4f8ff, 0x8a9aae, 1.2], sun: [0xf2f6ff, 2.1],
    ground: ['#eef3f9', '#f7fafd', '#e2e9f2'], speck: '#b7c5d6', path: ['#c9d1db', '#bec7d2'],
    strata: ['#8b98a7', '#a6b2bf', '#7a8694', '#bcc6d1', '#95a1af'], cap: ['#ffffff', '#e8eef6'],
    bed: ['#4f6476', '#465a6b'], water: 0xa9e3f5, waterOp: 0.9, lava: false, far: 0x9eacbc, tree: 'pine', rock: ['#8d99a6', '#7b8794'] },
  lava: { name: '火山', sky: ['#1f1426', '#56242a', '#d0643a'], fog: 0x5a2a22, exposure: 1.1,
    hemi: [0xffc9a0, 0x4a1a10, 0.95], sun: [0xffb37a, 1.7],
    ground: ['#5b4b45', '#52423b', '#483933'], speck: '#7d3c22', path: ['#3b312d', '#342b27'],
    strata: ['#3a2e2a', '#4b3b34', '#2f2521', '#5b473d', '#41342e'], cap: ['#2a201c', '#7a3a1e'],
    bed: ['#ff6a1a', '#ff8a2a'], water: 0xff5a12, waterOp: 0.96, lava: true, far: 0x3c2c2a, tree: 'deadtree', rock: ['#3a2f2a', '#2e2622'] },
  moon: { name: '月球', sky: ['#020208', '#0a0c1c', '#23263a'], fog: 0x15172a, exposure: 1.05,
    hemi: [0xdfe6ff, 0x3a3c48, 1.0], sun: [0xffffff, 2.6],
    ground: ['#a7a9ae', '#b3b5ba', '#9a9ca2'], speck: '#6e7076', path: ['#8e9096', '#878990'],
    strata: ['#6f727a', '#82858c', '#5f6269', '#90939a', '#767980'], cap: ['#b9bbc0', '#9fa2a8'],
    bed: ['#1c1d24', '#16171d'], water: 0x0a0b12, waterOp: 0.97, lava: false, far: 0x55585f, tree: 'crystal', rock: ['#7d8087', '#6c6f76'],
    grav: 0.45, space: true },
};
let theme = THEMES.desert;

// ================= 地形（不會壞） =================
function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function cliffH(tx, tz) {
  const d = tz < BACK_Z ? BACK_Z - tz : (tx >= CLIFF_X ? tx - CLIFF_X + 1 : -CLIFF_X - tx);
  return Math.min(16, Math.floor(3 + d * 1.1 + hash2(tx >> 1, tz >> 1) * 5 + hash2(tx, tz) * 1.5));
}
function inRiver(x, z) { return z > RIVER[0] && z < RIVER[1] && x > -CLIFF_X && x < CLIFF_X; }
function groundH(x, z) {
  const tx = Math.floor(x), tz = Math.floor(z);
  if (tx >= CLIFF_X || tx < -CLIFF_X || tz < BACK_Z) return cliffH(tx, tz);
  if (inRiver(x, z)) return -1.6;
  return 0;
}
let terrainGroup = null, water = null;
// 岩漿光源一直留在場景裡（只調亮度），避免換場景時光源數量改變、整個畫面重新編譯卡頓
const lavaGlow = new THREE.PointLight(0xff6a20, 0, 26, 2);
lavaGlow.position.set(0, 1.5, -13);
scene.add(lavaGlow);
function pick(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]; }
function buildTerrain(th) {
  if (terrainGroup) {
    scene.remove(terrainGroup);
    terrainGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  terrainGroup = new THREE.Group();
  const list = []; // [x, yCenter, z, sy, color]
  for (let tz = -72; tz <= 26; tz++) {
    for (let tx = -30; tx < 30; tx++) {
      const h = groundH(tx + 0.5, tz + 0.5);
      if (h > 0.5) {
        for (let y = -2; y < h; y += 2) {
          const top = Math.min(h, y + 2);
          list.push([tx + 0.5, (y + top) / 2, tz + 0.5, top - y, th.strata[((y + 2) / 2 + (hash2(tx, tz) > 0.85 ? 1 : 0)) % th.strata.length]]);
        }
        list.push([tx + 0.5, h + 0.1, tz + 0.5, 0.2, hash2(tz, tx) > 0.7 ? th.cap[1] : th.cap[0]]);
      } else if (h < -1) {
        list.push([tx + 0.5, -2.3, tz + 0.5, 1.4, hash2(tx, tz) > 0.5 ? th.bed[0] : th.bed[1]]);
      } else {
        const path = Math.abs(tx + 0.5) < 2.6;
        const r = hash2(tx * 3, tz * 7);
        let col = path ? pick(th.path, r) : pick(th.ground, r);
        if (!path && r < 0.03) col = th.speck;
        if (th.space && !path) {      // 月球表面的隕石坑
          for (const [cx, cz, cr] of CRATERS) {
            const d = Math.hypot(tx + 0.5 - cx, tz + 0.5 - cz);
            if (d < cr) col = d > cr - 1.2 ? '#c4c6cb' : '#7c7e85';
          }
        }
        list.push([tx + 0.5, -1, tz + 0.5, 2, col]);
      }
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: blockTex }), list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new V3(), sc = new V3(), c = new THREE.Color();
  list.forEach((t, i) => {
    m.compose(p.set(t[0], t[1], t[2]), q, sc.set(1, t[3], 1));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(t[4]).multiplyScalar(0.94 + hash2(i, 5) * 0.12));
  });
  mesh.receiveShadow = true; mesh.castShadow = true;
  terrainGroup.add(mesh);
  // 河水／冰河／岩漿
  const wmat = th.lava ? new THREE.MeshBasicMaterial({ color: th.water, transparent: true, opacity: th.waterOp })
    : new THREE.MeshLambertMaterial({ color: th.water, transparent: true, opacity: th.waterOp });
  water = new THREE.Mesh(new THREE.PlaneGeometry(CLIFF_X * 2, RIVER[1] - RIVER[0]), wmat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, (RIVER[0] + RIVER[1]) / 2);
  water.receiveShadow = !th.lava;
  terrainGroup.add(water);
  lavaGlow.intensity = th.lava ? 120 : 0;
  // 遠方的山
  const farMat = new THREE.MeshLambertMaterial({ color: th.far });
  const far = [[-55, -120, 30, 22, 26], [10, -140, 44, 30, 20], [60, -110, 26, 18, 24], [-30, -160, 50, 26, 30], [70, -60, 20, 14, 30], [-70, -70, 22, 16, 30]];
  for (const [x, z, w, h, d] of far) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), farMat);
    b.position.set(x, h / 2 - 2, z);
    terrainGroup.add(b);
  }
  if (th.space) {           // 星星和地球
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = hash2(i, 11) * Math.PI * 2, e = 0.05 + hash2(i, 23) * 1.4, R = 300;
      pos.set([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R - 20, Math.sin(a) * Math.cos(e) * R], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    terrainGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
    const earth = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 16), new THREE.MeshBasicMaterial({ color: 0x3a7bd5, fog: false }));
    earth.position.set(-70, 85, -230);
    const land = new THREE.Mesh(new THREE.SphereGeometry(16.2, 16, 8, 0, 2, 0.6, 1.2), new THREE.MeshBasicMaterial({ color: 0x4fa34a, fog: false }));
    earth.add(land);
    terrainGroup.add(earth);
  }
  scene.add(terrainGroup);
}
const CRATERS = [[-9, -12, 3.2], [8, -15, 2.4], [-12, -38, 3.6], [11, -42, 2.8], [6, 0, 2.2], [-6, -27, 1.8], [13, -26, 2]];
function setTheme(key) {
  const th = THEMES[key] || THEMES.desert;
  if (th === theme && terrainGroup) return;
  theme = th;
  if (scene.background) scene.background.dispose();
  scene.background = makeSky(th.sky);
  scene.fog.color.set(th.fog);
  hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.set(th.sun[0]); sun.intensity = th.sun[1];
  renderer.toneMappingExposure = th.exposure;
  buildTerrain(th);
}
setTheme('desert');

// ================= 方塊世界 =================
const grid = new Map();       // 格子 → 物件編號*65536 + 方塊編號
const K = (x, y, z) => ((x + 512) * 256 + y) * 2048 + (z + 1024);
let objects = [];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpV = new V3(), tmpV2 = new V3();
const cellPos = (c, out) => out.set(c[0] * S + S / 2, c[1] * S + S / 2, c[2] * S + S / 2);
function cellRef(p) {
  if (p.y < 0) return undefined;
  return grid.get(K(Math.floor(p.x / S), Math.floor(p.y / S), Math.floor(p.z / S)));
}
const refObj = ref => objects[Math.floor(ref / 65536)];

class B {
  constructor() { this.m = new Map(); }
  set(x, y, z, c, tag) { this.m.set(x + ',' + y + ',' + z, [x, y, z, c, tag]); return this; }
  box(x0, x1, y0, y1, z0, z1, c, tag) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, c, tag);
    return this;
  }
  list() { return [...this.m.values()]; }
}

function addObject(type, cells, opt = {}) {
  cells = cells.filter(c => c[1] >= 0 && !grid.has(K(c[0], c[1], c[2])));
  const id = objects.length, n = cells.length;
  const mesh = new THREE.InstancedMesh(boxGeo, blockMat, Math.max(1, n));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const o = { id, type, mesh, cells, total: n, alive: n, live: new Uint8Array(n).fill(1), team: opt.team || null,
    radius: opt.radius || 0, baseY: Infinity, center: new V3(), barrel: [], exploded: false, dirty: false };
  cells.forEach((c, i) => {
    tmpM.makeTranslation(c[0] * S + S / 2, c[1] * S + S / 2, c[2] * S + S / 2);
    mesh.setMatrixAt(i, tmpM);
    mesh.setColorAt(i, tmpC.set(c[3]).multiplyScalar(0.93 + Math.random() * 0.14));
    grid.set(K(c[0], c[1], c[2]), id * 65536 + i);
    if (c[1] < o.baseY) o.baseY = c[1];
    o.center.add(cellPos(c, tmpV));
    if (c[4] && c[4].startsWith('barrel')) o.barrel.push(i);
  });
  if (n) o.center.divideScalar(n);
  if (!n) mesh.count = 0;
  scene.add(mesh);
  objects.push(o);
  return o;
}
function removeBlock(o, i, vel) {
  if (!o.live[i]) return false;
  o.live[i] = 0; o.alive--;
  if (o.team !== 'player' && state === 'play') stats.blocks++;
  if (o.drop && !o.collected && state === 'play') after(0, () => collectDrop(o));
  const c = o.cells[i];
  grid.delete(K(c[0], c[1], c[2]));
  if (vel) { o.mesh.getColorAt(i, tmpC); spawnDebris(cellPos(c, tmpV2), tmpC, vel); }
  o.mesh.setMatrixAt(i, ZERO);
  o.dirty = true;
  return true;
}
// 跟地面斷開的方塊會掉下來
function collapse(o) {
  if (!o.alive) return;
  const seen = new Uint8Array(o.total), q = [];
  for (let i = 0; i < o.total; i++) if (o.live[i] && o.cells[i][1] === o.baseY) { seen[i] = 1; q.push(i); }
  const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  while (q.length) {
    const c = o.cells[q.pop()];
    for (const d of N) {
      const ref = grid.get(K(c[0] + d[0], c[1] + d[1], c[2] + d[2]));
      if (ref === undefined || Math.floor(ref / 65536) !== o.id) continue;
      const j = ref % 65536;
      if (!seen[j]) { seen[j] = 1; q.push(j); }
    }
  }
  for (let i = 0; i < o.total; i++) {
    if (o.live[i] && !seen[i]) removeBlock(o, i, tmpV.set(rand(-1.2, 1.2), rand(0, 1.5), rand(-1.2, 1.2)));
  }
}

// ================= 造型 =================
const PAL = {
  player: { main: '#3d7fd6', dark: '#2a5ea8', turret: '#4f94e8', track: '#30343a', wheel: '#727a84', barrel: '#3b424b', light: '#ffe07a' },
  enemy:  { main: '#e3832e', dark: '#a8521c', turret: '#f19a45', track: '#3a2e2a', wheel: '#7d6c62', barrel: '#4a3b33', light: '#fff1b0' },
  scout:  { main: '#d9a93a', dark: '#9a7420', turret: '#e8bb4c', track: '#3a3226', wheel: '#7d725f', barrel: '#4a4030', light: '#fff1b0' },
  twin:   { main: '#5d6670', dark: '#3d444c', turret: '#6e7882', track: '#24282d', wheel: '#7a828c', barrel: '#2a2e33', light: '#ff9a3a' },
  boss:   { main: '#6a43b0', dark: '#43287a', turret: '#7f58c8', track: '#2a2433', wheel: '#6c6478', barrel: '#2f2838', light: '#9cf3ff' },
};
// 坦克：砲口朝 -z；mirror=true 時朝 +z
function tankCells(s, P, mirror, twin = false) {
  const R = v => Math.max(1, Math.round(v * s));
  const hw = R(3), tw = R(3), hl = R(8), th = R(2), ox = hw + tw;
  const b = new B();
  for (const sg of [-1, 1]) {
    const xa = sg < 0 ? -ox : hw + 1, xb = sg < 0 ? -(hw + 1) : ox;
    b.box(xa, xb, 0, th, -hl, hl, P.track);
    for (let z = -hl + 1; z <= hl - 1; z += 3) b.set(sg * ox, 1, z, P.wheel).set(sg * ox, 1, z + 1 > hl ? z : z + 1, P.wheel);
  }
  b.box(-hw, hw, 1, th, -hl + 1, hl - 1, P.main);
  b.box(-ox, ox, th + 1, th + 1, -hl, hl, P.dark);
  b.box(-hw, hw, th + 2, th + 2, -hl + 2, hl - 1, P.main);
  const ty0 = th + 3, ty1 = th + 3 + R(2), tz0 = -R(3) + R(1), tz1 = R(3) + R(1);
  b.box(-hw, hw, ty0, ty1, tz0, tz1, P.turret);
  b.box(-1, 1, ty1 + 1, ty1 + 1, tz0 + 2, Math.min(tz1, tz0 + 4), P.track);
  const bz1 = tz0 - R(9);
  if (twin) {          // 雙砲管：左右各一支，各自可以被打斷
    b.box(-3, -2, ty0 + 1, ty0 + 2, bz1, tz0 - 1, P.barrel, 'barrel');
    b.box(-4, -1, ty0, ty0 + 3, bz1 - 2, bz1 - 1, P.barrel, 'barrel');
    b.box(2, 3, ty0 + 1, ty0 + 2, bz1, tz0 - 1, P.barrel, 'barrel2');
    b.box(1, 4, ty0, ty0 + 3, bz1 - 2, bz1 - 1, P.barrel, 'barrel2');
    b.box(-hw, hw, ty0 + 1, ty0 + 1, tz1, tz1, P.light);
  } else {
    b.box(-1, 1, ty0 + 1, ty0 + 2, bz1, tz0 - 1, P.barrel, 'barrel');
    b.box(-2, 2, ty0, ty0 + 3, bz1 - 2, bz1 - 1, P.barrel, 'barrel');
  }
  b.set(-(hw - 1), th, -hl, P.light).set(hw - 1, th, -hl, P.light);
  const list = b.list();
  if (P.camo) {          // 迷彩塗裝：車身隨機換成迷彩色塊
    for (const c of list) {
      if (c[3] !== P.main && c[3] !== P.turret && c[3] !== P.dark) continue;
      if (hash2(c[0] * 7 + (c[1] >> 1) * 13, (c[2] >> 1) * 5 + c[1]) > 0.62) c[3] = P.camo[hash2(c[0], c[2] * 3 + c[1]) > 0.5 ? 1 : 0];
    }
  }
  if (mirror) for (const c of list) c[2] = -c[2];
  return list;
}
// 碉堡砲台：水泥底座＋圓頂砲塔＋長砲管（砲口朝 -z，mirror 時朝 +z）
function fortressCells(mirror) {
  const b = new B();
  for (let y = 0; y <= 5; y++) {
    const ins = y >= 4 ? y - 3 : 0;
    for (let x = -9 + ins; x <= 9 - ins; x++) for (let z = -7 + ins; z <= 7 - ins; z++) {
      const camo = hash2(x * 5 + 3, z * 7 + y) > 0.72;
      b.set(x, y, z, camo ? '#8a8270' : (y % 2 ? '#c4bdae' : '#b3ac9e'));
    }
  }
  for (const x0 of [-7, 4]) b.box(x0, x0 + 3, 3, 3, -7, -7, '#2a2622');                    // 射擊孔
  b.box(-9, 9, 1, 1, -7, -7, '#d8a62a');                                                   // 警示條
  const rs = [4, 4, 3, 2];
  rs.forEach((r, k) => {
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (x * x + z * z <= r * r + 1) b.set(x, 6 + k, z + 1, k === 3 ? '#4a4f55' : '#5f666e');
  });
  b.box(-1, 1, 7, 8, -17, -4, '#2c3034', 'barrel');
  b.box(-2, 2, 6, 9, -19, -18, '#2c3034', 'barrel');
  b.box(3, 3, 9, 13, 2, 2, '#3a3a3a').set(3, 13, 1, '#e23b2b').set(3, 12, 1, '#e23b2b');       // 天線＋小旗
  const list = b.list();
  if (mirror) for (const c of list) c[2] = -c[2];
  return list;
}
function wallCells(w, h) {
  const b = new B();
  for (let x = -w; x <= w; x++) for (let y = 0; y < h; y++) {
    let c = y === h - 1 ? '#8e8a80' : '#aaa69b';
    if (y === h - 2 && h > 3) c = ((x + 100) >> 1) % 2 ? '#f0c02c' : '#2d2d2d';
    b.box(x, x, y, y, 0, 1, c);
  }
  return b.list();
}
function sandbagCells(w) {
  const b = new B();
  for (let x = -w; x <= w; x++) for (let y = 0; y < 3; y++) b.box(x, x, y, y, 0, 2, (((x + 100) >> 1) + y) % 2 ? '#cfb27b' : '#b8975e');
  return b.list();
}
function crateCells() {
  const b = new B();
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) {
    const e = (x === 0 || x === 3) + (y === 0 || y === 3) + (z === 0 || z === 3);
    b.set(x - 2, y, z - 2, e >= 2 ? '#7b5228' : '#b07a3e');
  }
  return b.list();
}
function rockCells(r) {
  const b = new B();
  for (let x = -r; x <= r; x++) for (let y = 0; y <= r; y++) for (let z = -r; z <= r; z++) {
    if (x * x + (y * 1.3) ** 2 + z * z <= r * r * (0.75 + Math.random() * 0.4)) b.set(x, y, z, Math.random() > 0.5 ? theme.rock[0] : theme.rock[1]);
  }
  return b.list();
}
function towerCells(h) {
  const b = new B();
  for (let y = 0; y < h; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
    if (!edge && y < h - 1) continue;
    const win = (y % 4 === 2) && (x === 0 || z === 0);
    b.set(x, y, z, win ? '#3a3530' : (y % 4 === 0 ? '#9d978b' : '#b9b3a6'));
  }
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -2], [0, 2], [-2, 0], [2, 0]]) b.set(x, h, z, '#9d978b');
  return b.list();
}
function tntCells() {
  const b = new B();
  for (let y = 0; y < 5; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (x * x + z * z > 5) continue;
    b.set(x, y, z, y === 4 ? '#3b2a26' : y === 2 ? '#f4f0e6' : '#d8352a');
  }
  b.set(0, 5, 0, '#f4f0e6');
  return b.list();
}
function mineCells() {
  return new B().box(-1, 1, 0, 0, -1, 1, '#3d3d3d').set(0, 1, 0, '#e23b2b').set(-1, 1, 0, '#c22e22').set(1, 1, 0, '#c22e22').set(0, 1, -1, '#c22e22').set(0, 1, 1, '#c22e22').list();
}
function cactusCells(h) {
  const b = new B();
  for (let y = 0; y < h; y++) b.box(0, 1, y, y, 0, 1, y % 3 === 0 ? '#3f8030' : '#4f9a3c');
  b.box(-2, -1, 4, 4, 0, 0, '#4f9a3c').box(-2, -2, 5, 6, 0, 0, '#4f9a3c');
  b.box(2, 3, 3, 3, 1, 1, '#4f9a3c').box(3, 3, 4, 5, 1, 1, '#4f9a3c');
  return b.list();
}
function pineCells(h) {
  const b = new B();
  b.box(0, 1, 0, 2, 0, 1, '#6b4a2e');
  let y = 3;
  for (const r of [4, 3, 2, 1]) {
    for (let k = 0; k < 2; k++, y++) {
      for (let x = -r + 1; x <= r; x++) for (let z = -r + 1; z <= r; z++) {
        if ((x - 0.5) ** 2 + (z - 0.5) ** 2 > r * r) continue;
        const edge = (x - 0.5) ** 2 + (z - 0.5) ** 2 > (r - 1) * (r - 1);
        b.set(x, y, z, k === 1 && edge ? '#f4f8fc' : (x + z) % 2 ? '#2f6b45' : '#3a7d52');
      }
    }
  }
  b.set(0, y, 0, '#ffffff').set(1, y, 1, '#ffffff');
  return b.list();
}
function deadTreeCells(h) {
  const b = new B();
  for (let y = 0; y < h; y++) b.box(0, 1, y, y, 0, 1, y % 2 ? '#2b211d' : '#352823');
  b.box(-3, -1, 5, 5, 0, 0, '#2b211d').set(-3, 6, 0, '#2b211d').set(-3, 7, 0, '#ff7a2a');
  b.box(2, 4, 7, 7, 1, 1, '#2b211d').set(4, 8, 1, '#2b211d');
  b.set(0, h, 0, '#ff9a3a');
  return b.list();
}
function crystalCells(h) {      // 月球的發光水晶
  const b = new B(), H = Math.max(4, h - 2);
  for (let y = 0; y < H; y++) { const w = y < H - 2 ? 1 : 0; b.box(-w, w, y, y, -w, w, y % 2 ? '#8f6cf0' : '#a98bff'); }
  b.set(0, H, 0, '#e6dcff');
  for (let y = 0; y < 3; y++) b.set(2, y, 1, '#7ad8ff').set(-2, y, -1, '#c6a6ff');
  b.set(2, 3, 1, '#d6f4ff');
  return b.list();
}
function treeCells(h) { return theme.tree === 'pine' ? pineCells(h) : theme.tree === 'deadtree' ? deadTreeCells(h) : theme.tree === 'crystal' ? crystalCells(h) : cactusCells(h); }
function place(cells, wx, wz) {
  const ox = Math.round(wx / S), oz = Math.round(wz / S);
  return cells.map(c => [c[0] + ox, c[1], c[2] + oz, c[3], c[4]]);
}
function buildThing(d) {
  const team = d.team || null;
  switch (d.t) {
    case 'wall': return addObject('block', place(wallCells(d.w || 4, d.h || 5), d.x, d.z), { team });
    case 'sand': return addObject('block', place(sandbagCells(d.w || 5), d.x, d.z), { team });
    case 'crate': return addObject('block', place(crateCells(), d.x, d.z), { team });
    case 'rock': return addObject('block', place(rockCells(d.r || 3), d.x, d.z), { team });
    case 'tower': return addObject('block', place(towerCells(d.h || 12), d.x, d.z), { team });
    case 'tnt': return addObject('tnt', place(tntCells(), d.x, d.z), { radius: 3.4 });
    case 'mine': return addObject('tnt', place(mineCells(), d.x, d.z), { radius: 2.3 });
    case 'cactus': return addObject('deco', place(treeCells(d.h || 9), d.x, d.z));
  }
}

// ================= 關卡 =================
const LEVELS = [
  { name: '沙漠初戰', es: 1, ez: -34, reload: 5.5, spread: 4.5, par: 6, ammo: 12, things: [
    { t: 'wall', x: -5, z: -22, w: 5, h: 6 }, { t: 'wall', x: 6, z: -20, w: 4, h: 5 },
    { t: 'tnt', x: -7, z: -31 }, { t: 'tnt', x: 7, z: -36 },
    { t: 'cactus', x: -11, z: -24 }, { t: 'cactus', x: 12, z: -30 }, { t: 'cactus', x: -13, z: -40 }, { t: 'cactus', x: 10, z: 1 },
    { t: 'rock', x: -14, z: -4 }, { t: 'crate', x: -9, z: -36 }, { t: 'crate', x: 11, z: -22 } ] },
  { name: '地雷公路', move: true, es: 1.1, ez: -35, reload: 5, spread: 4, par: 7, ammo: 14, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'sand', x: 0, z: -24, w: 8 }, { t: 'wall', x: -9, z: -28, w: 3, h: 7 }, { t: 'wall', x: 9, z: -28, w: 3, h: 7 },
    { t: 'mine', x: -6, z: -19 }, { t: 'mine', x: -2, z: -20 }, { t: 'mine', x: 2, z: -19 }, { t: 'mine', x: 6, z: -20 },
    { t: 'mine', x: -4, z: -22 }, { t: 'mine', x: 4, z: -22 },
    { t: 'tnt', x: 8, z: -34 }, { t: 'tnt', x: -8, z: -38 },
    { t: 'cactus', x: -13, z: -18 }, { t: 'cactus', x: 13, z: -38 }, { t: 'rock', x: 14, z: -6 } ] },
  { name: '雙砲要塞', move: true, shield: true, foes: [{ k: 'twin', x: 0, z: -40, s: 1.35 }], boss: true, reload: 4.8, spread: 3.8, par: 9, ammo: 18, things: [
    { t: 'sand', x: -4, z: -5, w: 4, team: 'player' }, { t: 'sand', x: 5, z: -5, w: 4, team: 'player' },
    { t: 'tower', x: -9, z: -30, h: 13 }, { t: 'tower', x: 9, z: -30, h: 13 },
    { t: 'wall', x: 0, z: -24, w: 6, h: 4 }, { t: 'wall', x: -5, z: -20, w: 3, h: 6 },
    { t: 'tnt', x: -10, z: -36 }, { t: 'tnt', x: 10, z: -38 }, { t: 'tnt', x: -5, z: -29 }, { t: 'tnt', x: 5, z: -29 },
    { t: 'mine', x: -2, z: -19 }, { t: 'mine', x: 3, z: -20 },
    { t: 'cactus', x: -14, z: -26 }, { t: 'cactus', x: 14, z: -44 }, { t: 'crate', x: 12, z: -18 } ] },
  { name: '雪原堡壘', theme: 'snow', move: true, shield: true, es: 1.15, ez: -36, reload: 4.6, spread: 4, par: 7, ammo: 15, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'wall', x: -6, z: -22, w: 4, h: 7 }, { t: 'wall', x: 7, z: -24, w: 3, h: 6 },
    { t: 'tower', x: -10, z: -27, h: 12 }, { t: 'tower', x: 10, z: -27, h: 12 },
    { t: 'tnt', x: -7, z: -33 }, { t: 'tnt', x: 7, z: -38 }, { t: 'tnt', x: 10, z: -31.5 },
    { t: 'mine', x: -6, z: -18 }, { t: 'mine', x: -2, z: -18 }, { t: 'mine', x: 2, z: -18 }, { t: 'mine', x: 6, z: -18 },
    { t: 'cactus', x: -12, z: -20 }, { t: 'cactus', x: 13, z: -20 }, { t: 'cactus', x: -14, z: -40 }, { t: 'cactus', x: 12, z: 2 }, { t: 'cactus', x: -13, z: -2 },
    { t: 'rock', x: 14, z: -8 } ] },
  { name: '火山碉堡', theme: 'lava', foes: [{ k: 'fortress', x: 0, z: -42 }], boss: true, reload: 4.2, spread: 3.5, par: 7, ammo: 14, things: [
    { t: 'sand', x: -4, z: -5, w: 4, team: 'player' }, { t: 'sand', x: 5, z: -5, w: 4, team: 'player' },
    { t: 'wall', x: -6, z: -22, w: 4, h: 5 }, { t: 'wall', x: 6, z: -24, w: 4, h: 5 },
    { t: 'tower', x: -11, z: -31, h: 14 }, { t: 'tower', x: 11, z: -31, h: 14 },
    { t: 'tnt', x: -6.5, z: -36 }, { t: 'tnt', x: 6.5, z: -36 }, { t: 'tnt', x: -9, z: -44 }, { t: 'tnt', x: 9, z: -44 },
    { t: 'mine', x: -4, z: -18 }, { t: 'mine', x: 0, z: -18 }, { t: 'mine', x: 4, z: -18 },
    { t: 'cactus', x: -14, z: -24 }, { t: 'cactus', x: 13, z: -36 }, { t: 'cactus', x: -13, z: 2 }, { t: 'cactus', x: 14, z: -4 },
    { t: 'rock', x: -14, z: -8, r: 3 } ] },
  { name: '雙虎夾擊', move: true, shield: true, foes: [{ k: 'tank', x: -6.5, z: -35, s: 1 }, { k: 'tank', x: 6.5, z: -37, s: 1 }], reload: 8.5, spread: 5.5, par: 10, ammo: 20, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'wall', x: 0, z: -22, w: 4, h: 6 }, { t: 'tower', x: -12, z: -24, h: 11 },
    { t: 'tnt', x: 0, z: -35 }, { t: 'tnt', x: -12.5, z: -40 }, { t: 'tnt', x: 12.5, z: -32 },
    { t: 'mine', x: -3, z: -18 }, { t: 'mine', x: 3, z: -18 },
    { t: 'cactus', x: -14, z: -26 }, { t: 'cactus', x: 14, z: -44 }, { t: 'cactus', x: 13, z: 2 }, { t: 'rock', x: -14, z: -6 } ] },
  { name: '雪地偵察隊', theme: 'snow', foes: [{ k: 'scout', x: -8, z: -32 }, { k: 'scout', x: 0, z: -36 }, { k: 'scout', x: 8, z: -32 }], reload: 7, spread: 5, par: 9, ammo: 20, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'wall', x: -4, z: -22, w: 3, h: 5 }, { t: 'wall', x: 4, z: -22, w: 3, h: 5 },
    { t: 'tnt', x: -4, z: -30 }, { t: 'tnt', x: 4, z: -30 }, { t: 'tnt', x: 12, z: -38 },
    { t: 'tower', x: -13, z: -30, h: 11 },
    { t: 'cactus', x: -12, z: -18 }, { t: 'cactus', x: 13, z: -22 }, { t: 'cactus', x: -14, z: -42 }, { t: 'cactus', x: 12, z: 2 }, { t: 'rock', x: -14, z: -4 } ] },
  { name: '狂風峽谷', move: true, wind: 2.4, es: 1.1, ez: -36, reload: 5.5, spread: 5, par: 8, ammo: 16, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'tower', x: -8, z: -26, h: 12 }, { t: 'wall', x: 4, z: -22, w: 4, h: 5 },
    { t: 'tnt', x: -6, z: -34 }, { t: 'tnt', x: 7, z: -37 },
    { t: 'mine', x: -3, z: -18 }, { t: 'mine', x: 3, z: -18 },
    { t: 'cactus', x: -13, z: -22 }, { t: 'cactus', x: 14, z: -34 }, { t: 'cactus', x: -12, z: 2 }, { t: 'rock', x: 14, z: -8 } ] },
  { name: '月球基地', theme: 'moon', move: true, shield: true, foes: [{ k: 'tank', x: -6.5, z: -36, s: 1 }, { k: 'scout', x: 6.5, z: -33 }], reload: 6.8, spread: 5, par: 9, ammo: 20, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'wall', x: -6, z: -23, w: 3, h: 6 }, { t: 'wall', x: 6, z: -21, w: 3, h: 5 },
    { t: 'tower', x: 0, z: -42, h: 14 },
    { t: 'tnt', x: -12.5, z: -36 }, { t: 'tnt', x: 0, z: -34 }, { t: 'tnt', x: 12.5, z: -40 },
    { t: 'cactus', x: -14, z: -26 }, { t: 'cactus', x: 14, z: -44 }, { t: 'cactus', x: 13, z: 2 }, { t: 'cactus', x: -14, z: -8 }, { t: 'rock', x: 14, z: -14 } ] },
];
const THEME_CYCLE = ['desert', 'snow', 'lava', 'moon'];
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function getLevel(n) {
  if (n <= LEVELS.length) return LEVELS[n - 1];
  return genLevel(mulberry(n * 977), n, n - LEVELS.length, THEME_CYCLE[n % THEME_CYCLE.length], null);
}
// 每日挑戰：用今天的日期當亂數種子，大家同一天玩到同一關
const DAILY_BONUS = 150;
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function dailyLevel() {
  let seed = 7;
  for (const ch of todayKey()) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  seed = Math.abs(seed);
  const th = THEME_CYCLE[seed % THEME_CYCLE.length];
  return genLevel(mulberry(seed), 11 + (seed % 3), 6, th, '每日挑戰・' + THEMES[th].name);
}
// 自動產生關卡（無盡關、每日挑戰共用）
function genLevel(r, n, k, th, title) {
  const R = (a, b) => a + r() * (b - a);
  const boss = n % 5 === 0;
  let foes, multi = false;
  if (boss) {
    const bk = ['twin', 'fortress', 'boss'][Math.floor(n / 5) % 3];
    foes = [{ k: bk, x: 0, z: bk === 'fortress' ? -42 : -40, s: 1.35 }];
  } else {
    const m = r();
    if (m < 0.3) { foes = [{ k: 'tank', x: -6.5, z: -35, s: 1 }, { k: 'tank', x: 6.5, z: -37, s: 1 }]; multi = true; }
    else if (m < 0.5) { foes = [{ k: 'scout', x: -8, z: -32 }, { k: 'scout', x: 0, z: -36 }, { k: 'scout', x: 8, z: -32 }]; multi = true; }
    else foes = [{ k: 'tank', x: 0, z: -35, s: Math.min(1.25, 1 + k * 0.03) }];
  }
  const things = [{ t: 'sand', x: R(-3, 3), z: -5, w: 5, team: 'player' }];
  const nw = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nw; i++) {
    const kind = r();
    things.push(kind < 0.4 ? { t: 'wall', x: R(-10, 10), z: R(-26, -19), w: 2 + Math.floor(r() * 4), h: 4 + Math.floor(r() * 4) }
      : kind < 0.7 ? { t: 'sand', x: R(-9, 9), z: R(-25, -19), w: 3 + Math.floor(r() * 4) }
      : { t: 'tower', x: (r() < 0.5 ? -1 : 1) * (multi ? R(12, 14) : R(7, 11)), z: R(-32, -24), h: 10 + Math.floor(r() * 5) });
  }
  const nt = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nt; i++) things.push({ t: 'tnt', x: (r() < 0.5 ? -1 : 1) * (multi ? R(11.5, 13) : R(6, 11)), z: R(-44, -30) });
  const nm = Math.floor(r() * 6);
  for (let i = 0; i < nm; i++) things.push({ t: 'mine', x: -7.5 + i * 3 + R(-0.4, 0.4), z: R(-18, -17) });
  for (let i = 0; i < 4; i++) { let z = R(-44, 2); if (z > RIVER[0] - 3 && z < RIVER[1] + 3) z = RIVER[1] + 4; things.push({ t: r() < 0.6 ? 'cactus' : 'rock', x: (r() < 0.5 ? -1 : 1) * R(14, 16), z }); }
  const w = th !== 'moon' && r() < 0.4 ? (r() < 0.5 ? -1 : 1) * R(0.8, Math.min(2.6, 1.2 + k * 0.1)) : 0;   // 月球沒有空氣，不會有風
  return { name: title || (boss ? '頭目關・' : '無盡戰場・') + THEMES[th].name, theme: th, foes, boss, wind: Math.round(w * 10) / 10,
    reload: Math.max(3.2, 4.8 - k * 0.12) * (multi ? 1.45 : 1), spread: Math.max(2.8, 4.2 - k * 0.12), par: multi || boss ? 10 : 8,
    ammo: (multi || boss ? 10 : 8) + (multi || boss ? 9 : 6), move: true, shield: boss || (k >= 1 && r() < 0.4), things };
}

// ================= 碎塊（飛散的方塊） =================
const DMAX = 2600;
const debrisMesh = new THREE.InstancedMesh(boxGeo, blockMat, DMAX);
debrisMesh.castShadow = true; debrisMesh.frustumCulled = false;
const deb = [];
for (let i = 0; i < DMAX; i++) {
  debrisMesh.setMatrixAt(i, ZERO); debrisMesh.setColorAt(i, tmpC.set(0xffffff));
  deb.push({ on: false, p: new V3(), v: new V3(), e: new THREE.Euler(), w: new V3(), life: 0, s: 1, sink: false });
}
scene.add(debrisMesh);
let dHead = 0;
function spawnDebris(pos, color, vel, scale = 0.92, life) {
  const i = dHead; dHead = (dHead + 1) % DMAX;
  const d = deb[i];
  d.on = true; d.p.copy(pos); d.v.copy(vel);
  d.e.set(rand(0, 3), rand(0, 3), rand(0, 3));
  d.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)).multiplyScalar(Math.min(1, vel.length() / 6) + 0.1);
  d.life = life || rand(2.4, 4.2); d.s = scale; d.sink = false;
  debrisMesh.setColorAt(i, color);
  debrisMesh.instanceColor.needsUpdate = true;
}
const dq = new THREE.Quaternion(), ds = new V3();
function updateDebris(dt) {
  for (let i = 0; i < DMAX; i++) {
    const d = deb[i];
    if (!d.on) continue;
    d.life -= dt;
    if (d.life <= 0) { d.on = false; debrisMesh.setMatrixAt(i, ZERO); continue; }
    d.v.y -= grav * dt;
    d.p.addScaledVector(d.v, dt);
    d.e.x += d.w.x * dt; d.e.y += d.w.y * dt; d.e.z += d.w.z * dt;
    if (inRiver(d.p.x, d.p.z) && d.p.y < WATER_Y) {
      if (!d.sink) { d.sink = true; d.life = Math.min(d.life, 0.5); d.v.multiplyScalar(0.2); }
    } else {
      const floor = groundH(d.p.x, d.p.z) + S * 0.45 * d.s;
      if (d.p.y < floor) {
        d.p.y = floor;
        if (d.v.y < 0) d.v.y *= -0.28;
        d.v.x *= 0.55; d.v.z *= 0.55; d.w.multiplyScalar(0.5);
      }
    }
    const k = d.s * Math.min(1, d.life / 0.6);
    tmpM.compose(d.p, dq.setFromEuler(d.e), ds.set(k, k, k));
    debrisMesh.setMatrixAt(i, tmpM);
  }
  debrisMesh.instanceMatrix.needsUpdate = true;
}

// ================= 火光與煙 =================
const SPN = 200, sprites = [];
for (let i = 0; i < SPN; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false }));
  sp.visible = false; scene.add(sp);
  sprites.push({ sp, on: false, v: new V3(), life: 0, max: 1, s0: 1, s1: 2, fire: false, rise: 0 });
}
let spHead = 0;
function puff(fire, p, v, s0, s1, life, color = 0xffffff, rise = 0) {
  const o = sprites[spHead]; spHead = (spHead + 1) % SPN;
  o.on = true; o.fire = fire; o.sp.visible = true;
  o.sp.material.map = fire ? fireTex : smokeTex;
  o.sp.material.color.set(color);
  o.sp.material.rotation = rand(0, 6.28);
  o.sp.position.copy(p); o.v.copy(v);
  o.s0 = s0; o.s1 = s1; o.life = o.max = life; o.rise = rise;
  o.sp.scale.setScalar(s0);
}
function updateSprites(dt) {
  for (const o of sprites) {
    if (!o.on) continue;
    o.life -= dt;
    if (o.life <= 0) { o.on = false; o.sp.visible = false; continue; }
    const k = 1 - o.life / o.max;
    o.v.multiplyScalar(Math.exp(-dt * 2.2));
    o.v.y += o.rise * dt;
    o.sp.position.addScaledVector(o.v, dt);
    o.sp.scale.setScalar(o.s0 + (o.s1 - o.s0) * (1 - (1 - k) * (1 - k)));
    o.sp.material.opacity = o.fire ? Math.pow(1 - k, 1.4) : (1 - k) * 0.85;
  }
}
function randDir(out) { return out.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize(); }
function fxExplosion(p, power = 1) {
  flash.position.copy(p).y += 1.5; flash.intensity = 260 * power;
  for (let i = 0; i < 9 * power; i++) puff(true, tmpV.copy(p).add(randDir(tmpV2).multiplyScalar(rand(0, 0.8 * power))), randDir(tmpV2).multiplyScalar(rand(2, 6) * power), 0.8 * power, rand(2.4, 3.4) * power, rand(0.35, 0.6));
  for (let i = 0; i < 7 * power; i++) puff(false, tmpV.copy(p).add(randDir(tmpV2).multiplyScalar(rand(0, power))), randDir(tmpV2).multiplyScalar(rand(1, 3)), 1.2 * power, rand(3.5, 5) * power, rand(1.4, 2.4), i % 2 ? 0x6b625a : 0x8a8178, 1.2);
  shake = Math.min(1.4, shake + 0.45 * power);
}
function fxSplash(p) {
  const lava = theme.lava;
  for (let i = 0; i < 12; i++) puff(lava, tmpV.set(p.x + rand(-0.6, 0.6), WATER_Y + 0.2, p.z + rand(-0.6, 0.6)), tmpV2.set(rand(-1.5, 1.5), rand(5, 11), rand(-1.5, 1.5)), 0.6, rand(1.6, 2.6), rand(0.6, 1.0), lava ? 0xffffff : 0xeaf8ff, -9);
  for (let i = 0; i < 24; i++) spawnDebris(tmpV.set(p.x, WATER_Y + 0.2, p.z), tmpC.set(lava ? (i % 2 ? 0xffb02a : 0xff5a10) : (i % 2 ? 0xbfefff : 0x7fd3e6)), tmpV2.set(rand(-3, 3), rand(5, 10), rand(-3, 3)), 0.45, rand(0.8, 1.3));
  if (lava) for (let i = 0; i < 5; i++) puff(false, tmpV.set(p.x, WATER_Y + 0.5, p.z), tmpV2.set(rand(-1, 1), rand(1, 3), rand(-1, 1)), 1, 4, rand(1.5, 2.2), 0x3a3030, 1);
  shake = Math.min(1.4, shake + 0.15);
  sfx.splash();
}
function fxDust(p) {
  for (let i = 0; i < 14; i++) spawnDebris(tmpV.copy(p).setY(groundH(p.x, p.z) + 0.3), tmpC.set(i % 2 ? theme.ground[0] : theme.path[0]), tmpV2.set(rand(-5, 5), rand(4, 9), rand(-5, 5)), 0.6, rand(1.5, 2.5));
}

// ================= 聲音 =================
let actx = null, noiseBuf = null, muted = localStorage.getItem('blocktank.mute') === '1';
function audio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function noise(vol, dur, f0, f1, type = 'lowpass') {
  const a = audio(); if (!a || muted) return;
  const t = a.currentTime;
  const src = a.createBufferSource(); src.buffer = noiseBuf;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t); src.stop(t + dur + 0.05);
}
function tone(freq, vol, dur, type = 'sine', at = 0, f1) {
  const a = audio(); if (!a || muted) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  fire(v = 1) { noise(0.55 * v, 0.4, 2400, 200); tone(120, 0.5 * v, 0.25, 'sine', 0, 45); },
  boom(big) { noise(big ? 1 : 0.75, big ? 1.6 : 0.9, 1400, 60); tone(70, big ? 0.9 : 0.6, big ? 0.9 : 0.5, 'sine', 0, 30); },
  splash() { noise(0.4, 0.6, 3000, 400, 'bandpass'); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 0.35, 'square', i * 0.12)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 0.4, 'triangle', i * 0.18)); },
};
const buzz = ms => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { /* 不支援震動 */ } };

// ================= 遊戲狀態 =================
let state = 'menu';             // menu / play / ending / result
let levelNo = 1, L = null, player = null, enemies = [];
let shells = [], timers = [], pendingTNT = [];
let shots = 0, reload = 0, chain = 0, chainTimer = 0, bonusAmmo = 0, outTimer = 0, outOfAmmo = false;
let shake = 0, hintShown = true;
let unlocked = Math.max(1, parseInt(localStorage.getItem('blocktank.unlocked') || '1', 10) || 1);
let stars = {}; try { stars = JSON.parse(localStorage.getItem('blocktank.stars') || '{}') || {}; } catch (e) { stars = {}; }

// 存檔：金幣、升級、特殊砲彈（數字＝每關可用幾發，0＝還沒買）
const SAVE_KEY = 'blocktank.save';
const save = { coins: 0, power: 0, armor: 0, scatter: 0, rocket: 0, pierce: 0 };
try {
  const d = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {};
  for (const k of Object.keys(save)) { const v = Number(d[k]); if (Number.isFinite(v) && v >= 0) save[k] = Math.floor(v); }
} catch (e) { /* 存檔壞了就從頭 */ }
function persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
const SHOP = [
  { key: 'power', icon: '💥', name: '砲彈威力', desc: '每級爆炸範圍 +8%', price: l => 80 + l * 70 },
  { key: 'armor', icon: '🛡️', name: '坦克裝甲', desc: '每級被打少掉 8%', price: l => 80 + l * 70 },
  { key: 'scatter', icon: '🎆', name: '散彈', desc: '一次射 3 發，打一大片', price: l => l ? 60 + l * 50 : 120, weapon: true },
  { key: 'rocket', icon: '🚀', name: '火箭彈', desc: '超大爆炸，一發掀翻', price: l => l ? 90 + l * 60 : 200, weapon: true },
  { key: 'pierce', icon: '🔩', name: '穿甲彈', desc: '先鑽穿掩體，再爆炸', price: l => l ? 70 + l * 55 : 150, weapon: true },
];
const SHOP_MAX = 5;
const WEAPONS = {
  normal: { icon: '●', name: '一般' },
  scatter: { icon: '🎆', name: '散彈' },
  rocket: { icon: '🚀', name: '火箭' },
  pierce: { icon: '🔩', name: '穿甲' },
};
let weapon = 'normal';
const ammo = { scatter: 0, rocket: 0, pierce: 0 };
const powerMul = () => 1 + 0.08 * save.power;

// ---- 坦克塗裝 ----
const SKINS = [
  { key: 'blue', name: '海軍藍', price: 0, pal: null },
  { key: 'camo', name: '叢林迷彩', price: 300, pal: { main: '#5f7a3a', dark: '#45592a', turret: '#6c8843', track: '#2e3226', wheel: '#6f7560', barrel: '#363b2c', light: '#ffe07a' }, camo: ['#3c4f25', '#8b7b4b'] },
  { key: 'snow', name: '雪地迷彩', price: 300, pal: { main: '#dfe5ea', dark: '#aeb8c2', turret: '#eef2f5', track: '#3a3f46', wheel: '#8a929c', barrel: '#4a525c', light: '#9cf3ff' }, camo: ['#9aa6b2', '#c6ced6'] },
  { key: 'pink', name: '糖果粉', price: 400, pal: { main: '#f08cc0', dark: '#c9609a', turret: '#ffa8d4', track: '#4a3442', wheel: '#a07890', barrel: '#6a4a5c', light: '#fff2a8' } },
  { key: 'red', name: '火焰紅', price: 500, pal: { main: '#d23a2a', dark: '#9a2418', turret: '#e85a3a', track: '#2e2422', wheel: '#7a5a52', barrel: '#3a2a26', light: '#ffd24a' }, camo: ['#ff8a2a', '#f2c230'] },
  { key: 'gold', name: '黑金', price: 800, pal: { main: '#2a2a30', dark: '#1a1a1e', turret: '#3a3a42', track: '#141416', wheel: '#d4a52a', barrel: '#d4a52a', light: '#ffe27a' }, camo: ['#d4a52a', '#b88a1a'] },
];
const skinSave = { owned: ['blue'], cur: 'blue' };
try {
  const d = JSON.parse(localStorage.getItem('blocktank.skins') || 'null');
  if (d && Array.isArray(d.owned)) {
    skinSave.owned = d.owned.filter((k, i, a) => SKINS.some(sk => sk.key === k) && a.indexOf(k) === i);
    if (!skinSave.owned.includes('blue')) skinSave.owned.unshift('blue');
    if (skinSave.owned.includes(d.cur)) skinSave.cur = d.cur;
  }
} catch (e) { /* 存檔壞了就用預設 */ }
function persistSkins() { localStorage.setItem('blocktank.skins', JSON.stringify(skinSave)); }
function playerPal() {
  const sk = SKINS.find(x => x.key === skinSave.cur) || SKINS[0];
  return sk.pal ? { ...sk.pal, camo: sk.camo } : PAL.player;
}

// ---- 成就 ----
const stats = { wins: 0, chainMax: 0, barrels: 0, bosses: 0, flawless: 0, multi3: 0, blocks: 0, dailyWins: 0, moonWins: 0, windStars: 0, dodges: 0, drops: 0 };
try {
  const d = JSON.parse(localStorage.getItem('blocktank.stats') || '{}') || {};
  for (const k of Object.keys(stats)) { const v = Number(d[k]); if (Number.isFinite(v) && v >= 0) stats[k] = Math.floor(v); }
} catch (e) { /* 從頭算 */ }
const ACH = [
  { id: 'win1', icon: '🎖️', name: '初次勝利', desc: '打贏第一場', reward: 50, prog: () => [stats.wins, 1] },
  { id: 'win10', icon: '🏅', name: '身經百戰', desc: '打贏 10 場', reward: 150, prog: () => [stats.wins, 10] },
  { id: 'chain3', icon: '🧨', name: '連環爆破', desc: 'TNT 一次連鎖 3 個', reward: 100, prog: () => [stats.chainMax, 3] },
  { id: 'barrel', icon: '✂️', name: '繳械', desc: '打斷敵人的砲管', reward: 80, prog: () => [stats.barrels, 1] },
  { id: 'boss', icon: '👑', name: '頭目剋星', desc: '打爆一隻頭目', reward: 150, prog: () => [stats.bosses, 1] },
  { id: 'flawless', icon: '🛡️', name: '毫髮無傷', desc: '我方坦克一塊都沒掉就過關', reward: 150, prog: () => [stats.flawless, 1] },
  { id: 'multi', icon: '⚔️', name: '以一敵三', desc: '打贏有 3 台敵人的關卡', reward: 120, prog: () => [stats.multi3, 1] },
  { id: 'stars10', icon: '⭐', name: '神射手', desc: '10 關拿到 3 顆星', reward: 200, prog: () => [Object.values(stars).filter(v => v >= 3).length, 10] },
  { id: 'blocks', icon: '🧱', name: '拆遷大隊', desc: '累積打掉 10000 塊方塊', reward: 200, prog: () => [stats.blocks, 10000] },
  { id: 'daily3', icon: '📅', name: '每日好習慣', desc: '每日挑戰贏 3 天', reward: 200, prog: () => [stats.dailyWins, 3] },
  { id: 'maxed', icon: '🛠️', name: '武裝到牙齒', desc: '兵工廠任一項升到滿級', reward: 150, prog: () => [Math.max(...SHOP.map(it => save[it.key])), SHOP_MAX] },
  { id: 'skin', icon: '🎨', name: '換新裝', desc: '買一套新塗裝', reward: 50, prog: () => [skinSave.owned.length - 1, 1] },
  { id: 'moon', icon: '🌙', name: '月球漫步', desc: '打贏一場月球關卡', reward: 120, prog: () => [stats.moonWins, 1] },
  { id: 'dodge', icon: '💨', name: '閃避高手', desc: '閃過 20 發敵方砲彈', reward: 150, prog: () => [stats.dodges, 20] },
  { id: 'drop', icon: '🪂', name: '補給專家', desc: '打中 5 個空投補給箱', reward: 120, prog: () => [stats.drops, 5] },
  { id: 'wind', icon: '🌬️', name: '逆風神射', desc: '有風的關卡拿到 3 顆星', reward: 150, prog: () => [stats.windStars, 1] },
];
let achDone = new Set();
try { const d = JSON.parse(localStorage.getItem('blocktank.ach') || '[]'); if (Array.isArray(d)) achDone = new Set(d.filter(id => ACH.some(a => a.id === id))); } catch (e) { /* 從頭算 */ }
function persistStats() { localStorage.setItem('blocktank.stats', JSON.stringify(stats)); }
const achQueue = [];
let achShowing = false;
function checkAch() {
  let got = false;
  for (const a of ACH) {
    if (achDone.has(a.id)) continue;
    const [v, need] = a.prog();
    if (v >= need) { achDone.add(a.id); save.coins += a.reward; achQueue.push(a); got = true; }
  }
  persistStats();
  if (got) { persist(); localStorage.setItem('blocktank.ach', JSON.stringify([...achDone])); showAchPop(); }
}
function showAchPop() {
  if (achShowing || !achQueue.length) return;
  achShowing = true;
  const a = achQueue.shift(), el = $('achPop');
  el.innerHTML = `🏆 成就達成：${a.icon} ${a.name}<small>+${a.reward} 金幣</small>`;
  el.classList.add('show');
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 0.25, 'triangle', i * 0.09));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => { achShowing = false; showAchPop(); }, 400); }, 2300);
  if (!$('menu').classList.contains('hidden')) renderMenu();
}

function renderWind() {
  const el = $('wind');
  if (!wind) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const n = Math.min(3, Math.ceil(Math.abs(wind) / 0.9));
  const arr = (wind > 0 ? '▶' : '◀').repeat(n);
  el.innerHTML = wind > 0 ? `風 <b>${arr}</b>` : `<b>${arr}</b> 風`;
  el.className = wind > 0 ? 'r' : 'l';
}

function after(t, fn) { timers.push({ t, fn }); }

function clearLevel() {
  for (const o of objects) { scene.remove(o.mesh); o.mesh.dispose(); }
  objects = []; grid.clear();
  for (const s of shells) { scene.remove(s.m); if (s.warn) { scene.remove(s.warn); s.warn.material.dispose(); } }
  shells = []; timers = []; pendingTNT = [];
  clearDrops();
  bonusAmmo = 0; outTimer = 0; outOfAmmo = false; playerOff = 0; moveT = 0;
  chain = 0; chainTimer = 0;
  for (const r of recoils) r.o.mesh.position.z = 0;
  recoils.length = 0;
  for (let i = 0; i < DMAX; i++) { deb[i].on = false; debrisMesh.setMatrixAt(i, ZERO); }
  debrisMesh.instanceMatrix.needsUpdate = true;
  for (const o of sprites) { o.on = false; o.sp.visible = false; }
}
function buildLevel(n) {
  clearLevel();
  levelNo = n; L = n === 0 ? dailyLevel() : getLevel(n);
  setTheme(L.theme || 'desert');
  grav = G * (theme.grav || 1);
  wind = L.wind || 0;
  renderWind();
  player = addObject('tank', place(tankCells(1, playerPal(), false), 0, 4), { team: 'player' });
  const foes = L.foes || [{ k: L.boss ? 'boss' : 'tank', x: 0, z: L.ez, s: L.es }];
  enemies = foes.map((f, i) => {
    const o = addObject('tank', place(ENEMY_KIND[f.k].cells(f.s || 1), f.x, f.z), { team: 'enemy' });
    o.ai = { kind: f.k, timer: 3 + i * 1.7, shots: 0, dead: false, toast: false, win: ENEMY_KIND[f.k].win || WIN_RATIO };
    if (L.shield) {
      // 只包住車身（不含長砲管），取 90% 方塊的距離，最大 6 公尺
      const ds = o.cells.filter(c => !c[4]).map(c => cellPos(c, tmpV).distanceTo(o.center)).sort((a, b) => a - b);
      const R = Math.min(5.4, ds[Math.floor(ds.length * 0.9)] || 3);
      const m = new THREE.Mesh(shieldGeo, shieldMat);
      m.scale.setScalar(R + 0.6); m.visible = false; m.renderOrder = 2;
      o.mesh.add(m);
      o.ai.sh = { on: false, t: 2 + i * 2.2 + rand(0, 1), R: R + 0.6, m, pop: 0 };
    }
    if (ENEMY_KIND[f.k].move || (L.move && f.k !== 'fortress')) o.ai.mv = { dir: i % 2 ? 1 : -1, t: rand(0.8, 1.6), off: 0, range: 6, step: ENEMY_KIND[f.k].move ? 0.4 : 0.75 };
    return o;
  });
  for (const d of L.things) buildThing(d);
  shots = 0; reload = 0; chain = 0;
  weapon = 'normal';
  for (const k of Object.keys(ammo)) ammo[k] = save[k];
  camMode = 'base'; camPos.copy(CAM_BASE.pos); camLook.copy(CAM_BASE.look);
  $('lv').textContent = n === 0 ? '每日挑戰' : `第 ${n} 關`;
  updateHUD();
}
function startLevel(n) {
  audio();
  buildLevel(n);
  state = 'play';
  $('menu').classList.add('hidden'); $('result').classList.add('hidden');
  $('hud').classList.remove('hidden'); $('reticle').classList.remove('hidden');
  hintShown = true; $('hint').classList.remove('hidden'); $('hint').style.opacity = 1;
  $('shop').classList.add('hidden'); $('pauseScreen').classList.add('hidden'); paused = false;
  renderWeapons();
  resetReticle();
  toast(n === 0 ? L.name : `第 ${n} 關・${L.name}`);
}
function updateHUD() {
  let e = 0;
  for (const o of enemies) if (!o.ai.dead) e += clamp((o.alive / o.total - o.ai.win) / (1 - o.ai.win), 0, 1);
  e = enemies.length ? e / enemies.length : 1;
  const p = player ? clamp((player.alive / player.total - LOSE_RATIO) / (1 - LOSE_RATIO), 0, 1) : 1;
  $('ehp').style.width = (e * 100).toFixed(1) + '%';
  $('php').style.width = (p * 100).toFixed(1) + '%';
  const left = ammoLeft();
  $('shots').textContent = `砲彈 剩 ${left}`;
  $('shots').classList.toggle('low', left <= 3);
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
}

// ================= 爆炸 =================
function explode(pos, radius, power = 1) {
  const R = radius / S;
  const cx = Math.floor(pos.x / S), cy = Math.floor(pos.y / S), cz = Math.floor(pos.z / S), r = Math.ceil(R * 1.15);
  const touched = new Set();
  const cp = new V3(), vel = new V3();
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    if (cy + dy < 0) continue;
    const ref = grid.get(K(cx + dx, cy + dy, cz + dz));
    if (ref === undefined) continue;
    const lim = R * (0.8 + Math.random() * 0.35);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > lim * lim) continue;
    const o = refObj(ref), i = ref % 65536;
    cellPos(o.cells[i], cp);
    vel.subVectors(cp, pos);
    const dist = vel.length() || 0.1;
    vel.multiplyScalar(1 / dist).multiplyScalar(rand(5, 11) * power * (1.2 - dist / radius * 0.6));
    vel.y += rand(3, 7) * power;
    removeBlock(o, i, vel);
    touched.add(o);
  }
  if (!touched.size && pos.y <= groundH(pos.x, pos.z) + 0.6) fxDust(pos);
  fxExplosion(pos, power);
  sfx.boom(power > 1.2);
  buzz(power > 1.2 ? 90 : 35);
  settleTouched(touched);
}
function detonateTNT(o) {
  const c = o.center.clone();
  const vel = new V3(), cp = new V3();
  for (let i = 0; i < o.total; i++) {
    if (!o.live[i]) continue;
    vel.subVectors(cellPos(o.cells[i], cp), c).normalize().multiplyScalar(rand(6, 12));
    vel.y += rand(4, 9);
    removeBlock(o, i, vel);
  }
  chain++; chainTimer = 0.6;
  explode(c.setY(c.y + 0.4), o.radius, 1.6);
}
function megaBlast(o) {
  const c = o.center.clone();
  const vel = new V3(), cp = new V3();
  for (let i = 0; i < o.total; i++) {
    if (!o.live[i]) continue;
    vel.subVectors(cellPos(o.cells[i], cp), c).normalize().multiplyScalar(rand(5, 15));
    vel.y += rand(5, 12);
    removeBlock(o, i, vel);
  }
  for (let k = 0; k < 3; k++) after(k * 0.18, () => { fxExplosion(tmpV.copy(c).add(tmpV2.set(rand(-2, 2), rand(0, 2), rand(-2, 2))), 2.2); sfx.boom(true); });
  buzz(200);
}
function checkEnd() {
  if (state !== 'play') return;
  for (const o of enemies) {
    if (o.ai.dead || o.alive / o.total >= o.ai.win) continue;
    o.ai.dead = true;
    after(0.3, () => megaBlast(o));
    const left = enemies.filter(x => !x.ai.dead).length;
    if (left) toast(`打爆一台！還剩 ${left} 台`);
  }
  if (enemies.every(o => o.ai.dead)) {
    state = 'ending';
    $('weapons').classList.add('hidden');
    after(2.1, () => showResult(true));
  } else if (player.alive / player.total < LOSE_RATIO || outOfAmmo) {
    state = 'ending';
    $('weapons').classList.add('hidden');
    after(0.3, () => megaBlast(player));
    after(2.1, () => showResult(false));
  }
}
function showResult(win) {
  state = 'result';
  persistStats();      // 輸了也要記住打掉的方塊數
  $('hud').classList.add('hidden'); $('reticle').classList.add('hidden'); $('hint').classList.add('hidden');
  $('weapons').classList.add('hidden');
  const title = $('resTitle');
  title.textContent = win ? '勝利！' : outOfAmmo ? '砲彈用完了…' : '被打爆了…';
  title.classList.toggle('lose', !win);
  title.style.animation = 'none'; void title.offsetWidth; title.style.animation = '';
  const st = $('stars');
  st.classList.toggle('hidden', !win);
  if (win) {
    const n = shots <= L.par ? 3 : shots <= L.par + 3 ? 2 : 1;
    [...st.children].forEach((s, i) => { s.classList.toggle('on', i < n); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; });
    let coins, extra = '';
    if (levelNo === 0) {               // 每日挑戰：每天第一次打贏多拿獎勵
      coins = 40 + n * 15;
      if (localStorage.getItem('blocktank.daily') !== todayKey()) {
        coins += DAILY_BONUS; localStorage.setItem('blocktank.daily', todayKey());
        stats.dailyWins++;
        extra = `（含每日獎勵 ${DAILY_BONUS}）`;
      } else extra = '（今天的每日獎勵已經領過）';
    } else {
      stars[levelNo] = Math.max(stars[levelNo] || 0, n);
      unlocked = Math.max(unlocked, levelNo + 1);
      localStorage.setItem('blocktank.unlocked', unlocked);
      localStorage.setItem('blocktank.stars', JSON.stringify(stars));
      coins = (30 + n * 15 + levelNo * 5) * (L.boss ? 2 : 1);
    }
    save.coins += coins; persist();
    stats.wins++;
    if (L.boss) stats.bosses++;
    if (player.alive === player.total) stats.flawless++;
    if (enemies.length >= 3) stats.multi3++;
    if (theme.space) stats.moonWins++;
    if (wind && n >= 3) stats.windStars++;
    after(0.9, checkAch);
    $('resInfo').innerHTML = `用了 ${shots} 發砲彈${n === 3 ? '，完美！' : `（${L.par} 發內打完可拿 3 星）`}<br><span class="gain">+${coins} 金幣</span>${extra}`;
    sfx.win();
  } else {
    const coins = 10 + levelNo * 2;
    save.coins += coins; persist();
    $('resInfo').innerHTML = `${outOfAmmo ? '砲彈用完了！瞄準 TNT 和砲管比較省砲彈。' : '看到紅圈就按 ◀ ▶ 閃開，先打斷敵人的砲管！'}<br><span class="gain">+${coins} 金幣</span>　去兵工廠升級再來！`;
    sfx.lose();
  }
  $('weapons').classList.add('hidden');
  $('btnNext').classList.toggle('hidden', !win || levelNo === 0);
  $('result').classList.remove('hidden');
}

// ================= 砲彈 =================
const shellGeo = new THREE.SphereGeometry(0.3, 12, 8);
const shellMatP = new THREE.MeshLambertMaterial({ color: 0x2b2f35 });
const shellMatE = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
const shellMatR = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
const shellMatX = new THREE.MeshLambertMaterial({ color: 0xc9d2dc });
const PIERCE_FLAT = 0.6;      // 穿甲彈彈道比較平
const SHELL_KIND = {
  normal: { r: () => SHELL_RADIUS * powerMul(), pw: 1.15, mat: shellMatP, size: 1 },
  scatter: { r: () => 1.9 * powerMul(), pw: 0.9, mat: shellMatP, size: 0.8 },
  rocket: { r: () => 4.0 * powerMul(), pw: 1.9, mat: shellMatR, size: 1.5 },
  pierce: { r: () => 2.0 * powerMul(), pw: 1.05, mat: shellMatX, size: 1.1 },
  enemy: { r: () => ENEMY_RADIUS * (1 - 0.08 * save.armor), pw: 0.85, mat: shellMatE, size: 1 },
  heavy: { r: () => ENEMY_RADIUS * 1.45 * (1 - 0.08 * save.armor), pw: 1.1, mat: shellMatE, size: 1.6 },
};
// comp：要不要自己把風算進去（敵人會，玩家要自己抓）
function launchVel(p0, T, flat = 1, comp = false) {
  const dx = T.x - p0.x, dz = T.z - p0.z;
  const t = (0.75 + Math.hypot(dx, dz) * 0.032) * flat * Math.sqrt(G / grav);   // 月球上飛比較久、一樣高
  return new V3(dx / t - (comp ? 0.5 * wind * t : 0), (T.y - p0.y) / t + 0.5 * grav * t, dz / t);
}
function muzzle(o, dir, tag = 'barrel') {
  let best = -1, bz = 0;
  for (const i of o.barrel) {
    if (!o.live[i] || o.cells[i][4] !== tag) continue;
    const z = o.cells[i][2] * dir;
    if (best < 0 || z > bz) { best = i; bz = z; }
  }
  if (best < 0) return null;
  let sx = 0, sy = 0, n = 0;
  for (const i of o.barrel) if (o.live[i] && o.cells[i][4] === tag && o.cells[i][2] * dir === bz) { sx += o.cells[i][0]; sy += o.cells[i][1]; n++; }
  return new V3((sx / n) * S + S / 2, (sy / n) * S + S / 2, o.cells[best][2] * S + S / 2 + dir * S);
}
const ENEMY_KIND = {
  tank: { cells: s => tankCells(s, PAL.enemy, true), spread: 0, shell: 'enemy', reload: 1 },
  scout: { cells: () => tankCells(0.75, PAL.scout, true), spread: 1.5, shell: 'enemy', reload: 1.35, move: true },   // 小坦克會左右移動
  boss: { cells: s => tankCells(s, PAL.boss, true), spread: 0, shell: 'enemy', reload: 1 },
  twin: { cells: s => tankCells(s, PAL.twin, true, true), spread: 0.5, shell: 'enemy', reload: 1.15, twin: true },
  fortress: { cells: () => fortressCells(true), spread: 0, shell: 'heavy', reload: 1.3, win: 0.45 },   // 碉堡要打掉 55% 才算毀
};
// 敵方砲彈的落點紅圈
const warnGeo = new THREE.RingGeometry(0.2, 1, 32);
function predictLanding(p0, v, owner) {
  const p = p0.clone(), vv = v.clone(), h = 0.02;
  for (let i = 0; i < 600; i++) {
    vv.y -= grav * h; vv.x += wind * h;
    p.addScaledVector(vv, h);
    const hit = shellHits(p, owner);
    if (hit) return hit === 'out' ? null : p;
  }
  return null;
}
function spawnShell(p0, v, owner, kind = owner === 'player' ? 'normal' : 'enemy') {
  const K0 = SHELL_KIND[kind];
  const m = new THREE.Mesh(shellGeo, K0.mat);
  m.scale.setScalar(K0.size);
  m.castShadow = true; m.position.copy(p0); scene.add(m);
  let warn = null;
  if (owner === 'enemy') {
    const lp = predictLanding(p0, v, owner);
    if (lp) {
      warn = new THREE.Mesh(warnGeo, new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));   // 蓋在坦克上也看得到
      warn.rotation.x = -Math.PI / 2;
      warn.position.set(lp.x, Math.max(groundH(lp.x, lp.z), lp.y - 0.6) + 0.06, lp.z);
      warn.scale.setScalar(SHELL_KIND[kind].r() * 1.1);
      warn.renderOrder = 3;
      scene.add(warn);
      if (!moveHintShown && levelNo <= 2) { moveHintShown = true; toast('看到紅圈，按 ◀ ▶ 閃開！'); }
    }
  }
  shells.push({ p: p0.clone(), v, owner, m, trail: 0, kind, pierce: kind === 'pierce' ? 7 : 0, drilled: null, warn, px: player ? player.center.x : 0 });
  puff(true, p0, tmpV.copy(v).normalize().multiplyScalar(4), 0.6, 2.4, 0.25);
  for (let i = 0; i < 4; i++) puff(false, p0, tmpV.copy(v).normalize().multiplyScalar(rand(1, 3)).add(tmpV2.set(rand(-1, 1), rand(0, 1), rand(-1, 1))), 0.8, 2.8, rand(0.8, 1.3), 0xbdb5ab, 0.8);
}
function shellHits(p, owner) {
  if (inRiver(p.x, p.z) && p.y <= WATER_Y) return 'water';
  if (p.y <= groundH(p.x, p.z)) return 'ground';
  const ref = cellRef(p);
  if (ref !== undefined && refObj(ref).team !== owner) return 'block';
  if (p.z < -95 || p.z > 40 || Math.abs(p.x) > 60 || p.y < -10) return 'out';
  return null;
}
function updateShells(dt) {
  for (let k = shells.length - 1; k >= 0; k--) {
    const s = shells[k];
    const steps = Math.max(1, Math.ceil(s.v.length() * dt / 0.15));
    const h = dt / steps;
    let hit = null;
    for (let n = 0; n < steps && !hit; n++) {
      s.v.y -= grav * h;
      s.v.x += wind * h;
      s.p.addScaledVector(s.v, h);
      hit = shellHits(s.p, s.owner);
      if (s.owner === 'player' && (!hit || hit === 'block') && shieldHit(s.p)) hit = 'shield';
      if (hit === 'block' && s.pierce > 0) {     // 穿甲彈：鑽過去
        s.drilled = s.drilled || new Set();
        drill(s.p, s.v, s.drilled);
        s.pierce -= s.v.length() * h;
        hit = null;
      }
    }
    if (s.drilled && s.drilled.size) { settleTouched(s.drilled); s.drilled.clear(); }
    s.m.position.copy(s.p);
    if (s.warn) { const k2 = 0.45 + 0.35 * Math.abs(Math.sin(performance.now() / 120)); s.warn.material.opacity = k2; }
    s.trail -= dt;
    if (s.trail <= 0) {
      s.trail = 0.03;
      if (s.kind === 'rocket') puff(true, s.p, tmpV.set(0, 0.2, 0), 0.5, 1.4, 0.35);
      puff(false, s.p, tmpV.set(0, 0.3, 0), 0.35, 1.2, 0.7, s.owner === 'player' ? 0xf2eee8 : 0xffc89a);
    }
    if (!hit) continue;
    scene.remove(s.m); shells.splice(k, 1);
    if (s.warn) { scene.remove(s.warn); s.warn.material.dispose(); }
    const pBefore = player ? player.alive : 0;
    if (hit === 'water') fxSplash(s.p);
    else if (hit === 'shield') {
      for (let i = 0; i < 10; i++) puff(true, s.p, tmpV.set(rand(-4, 4), rand(0, 4), rand(-4, 4)), 0.3, 0.9, 0.3);
      puff(false, s.p, tmpV.set(0, 1, 0), 1.2, 3, 0.5, 0x9fe8ff);
      tone(1200, 0.15, 0.2, 'square', 0, 400); shake = Math.max(shake, 0.3);
      if (!shieldToast) { shieldToast = true; toast('被護盾擋住！等它消失再打'); }
    }
    else if (hit !== 'out') explode(s.p, SHELL_KIND[s.kind].r(), SHELL_KIND[s.kind].pw);
    // 閃過：本來瞄著我、我移動了、結果一塊都沒掉
    if (s.owner === 'enemy' && state === 'play' && player && player.alive === pBefore && Math.abs(s.px - player.center.x) > 1.2
      && Math.abs(s.p.x - s.px) < 3.5 && Math.abs(s.p.z - player.center.z) < 7) {
      stats.dodges++; toast('閃過！'); checkAch();
    }
    if (s.owner === 'player' && camMode !== 'hold') { camMode = 'hold'; camHold = 1.0; holdAt.copy(s.p); }
  }
}
function drill(p, v, touched) {
  const cx = Math.floor(p.x / S), cy = Math.floor(p.y / S), cz = Math.floor(p.z / S);
  const vel = new V3();
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) {
    if (cy + dy < 0 || dx * dx + dy * dy + dz * dz > 4.5) continue;
    const ref = grid.get(K(cx + dx, cy + dy, cz + dz));
    if (ref === undefined) continue;
    const o = refObj(ref);
    if (o.team === 'player') continue;
    vel.copy(v).multiplyScalar(rand(0.2, 0.45)).add(tmpV.set(rand(-3, 3), rand(1, 5), rand(-3, 3)));
    removeBlock(o, ref % 65536, vel);
    touched.add(o);
  }
  if (Math.random() < 0.3) puff(true, p, tmpV.set(rand(-2, 2), rand(1, 3), rand(-2, 2)), 0.3, 1.1, 0.25);
}
function settleTouched(touched) {
  for (const o of touched) {
    if (o.ai && !o.ai.dead && !o.ai.toast && !o.barrel.some(i => o.live[i])) {
      o.ai.toast = true; stats.barrels++;
      toast(enemies.length > 1 ? '有一台敵人砲管斷了！' : '敵人砲管斷了，不能開砲！');
      checkAch();
    }
    if (o.type === 'tnt') { if (!o.exploded) { o.exploded = true; pendingTNT.push({ o, t: 0.14 }); } }
    else collapse(o);
  }
  updateHUD();
  checkEnd();
}
function playerFire() {
  if (!canFire() || !aimPoint) return;
  const p0 = muzzle(player, -1) || player.center.clone().add(tmpV.set(0, 1.5, -2));
  const w = weapon !== 'normal' && ammo[weapon] > 0 ? weapon : 'normal';
  if (w === 'scatter') {
    const side = new V3(aimPoint.z - p0.z, 0, -(aimPoint.x - p0.x)).normalize();
    for (const off of [-2.2, 0, 2.2]) {
      const T = aimPoint.clone().addScaledVector(side, off);
      T.y = Math.max(T.y, groundH(T.x, T.z));
      spawnShell(p0, launchVel(p0, T), 'player', 'scatter');
    }
  } else {
    spawnShell(p0, launchVel(p0, aimPoint, w === 'pierce' ? PIERCE_FLAT : 1), 'player', w);
  }
  if (w !== 'normal') {
    ammo[w]--;
    if (ammo[w] <= 0) weapon = 'normal';
    renderWeapons();
  }
  shots++; reload = 0.5; updateHUD();
  const lf = ammoLeft();
  if (lf === 3) toast('只剩 3 發！');
  else if (lf === 0) toast('最後一發！');
  sfx.fire(w === 'rocket' ? 1.3 : 1); buzz(w === 'rocket' ? 60 : 25);
  recoil(player, 1);
  camMode = 'follow';
  if (hintShown) { hintShown = false; $('hint').style.opacity = 0; }
}
function enemyFire(o) {
  const EK = ENEMY_KIND[o.ai.kind];
  const tags = EK.twin ? ['barrel', 'barrel2'] : ['barrel'];
  let fired = false;
  tags.forEach((tag, j) => {
    if (!muzzle(o, 1, tag)) return;
    fired = true;
    const shoot = () => {
      if (state !== 'play' || o.ai.dead) return;
      const p0 = muzzle(o, 1, tag);
      if (!p0) return;
      const sp = Math.max(1.2, L.spread + EK.spread - o.ai.shots * 1.6);
      const T = player.center.clone();
      // 你在移動時，敵人有一半機會往你要去的方向預判開砲
      if (moveDir && Math.random() < (enemies.length > 1 ? 0.2 : 0.4)) T.x = clamp(T.x + moveDir * rand(2.5, 5), -7.5, 7.5);
      T.y = 1.2; T.x += rand(-sp, sp); T.z += rand(-sp, sp) * 0.6;
      spawnShell(p0, launchVel(p0, T, 1, true), 'enemy', EK.shell);
      sfx.fire(EK.shell === 'heavy' ? 0.9 : 0.6);
      recoil(o, -1);
    };
    if (j === 0) shoot(); else after(0.35, shoot);
  });
  o.ai.shots++;
  if (!fired && !o.ai.toast) { o.ai.toast = true; toast(enemies.length > 1 ? '有一台敵人砲管斷了！' : '敵人砲管斷了，不能開砲！'); }
}
const recoils = [];
function recoil(o, dir) { recoils.push({ o, t: 0, dir }); }
function updateRecoil(dt) {
  for (let i = recoils.length - 1; i >= 0; i--) {
    const r = recoils[i]; r.t += dt;
    const k = r.t < 0.06 ? r.t / 0.06 : Math.max(0, 1 - (r.t - 0.06) / 0.3);
    r.o.mesh.position.z = r.dir * 0.35 * k;
    if (r.t > 0.4) { r.o.mesh.position.z = 0; recoils.splice(i, 1); }
  }
}
function ammoLeft() { return L ? Math.max(0, (L.ammo || L.par + 6) + bonusAmmo - shots) : 0; }
function canFire() { return state === 'play' && ammoLeft() > 0 && reload <= 0 && camMode !== 'follow' && camMode !== 'hold' && !shells.some(s => s.owner === 'player'); }

// ================= 鏡頭 =================
const CAM_BASE = { pos: new V3(2.2, 12.5, 20), look: new V3(0, 0, -21) };
const camPos = CAM_BASE.pos.clone(), camLook = CAM_BASE.look.clone();
let camMode = 'base', camHold = 0;
const holdAt = new V3();
const wantPos = new V3(), wantLook = new V3();
function updateCamera(dt) {
  let k = 3.2;
  if (camMode === 'follow') {
    const s = shells.find(x => x.owner === 'player');
    if (s) { wantPos.copy(s.p).add(tmpV.set(0, 3, 9)); wantLook.copy(s.p).add(tmpV.set(0, -1, -8)); k = 4.5; }
    else camMode = 'return';
  } else if (camMode === 'hold') {
    wantPos.copy(holdAt).add(tmpV.set(0, 7, 16)); wantLook.copy(holdAt); k = 3;
    camHold -= dt;
    if (camHold <= 0) camMode = 'return';
  }
  if (camMode === 'base' || camMode === 'return') {
    k = moveDir ? 6 : k;
    wantPos.copy(CAM_BASE.pos); wantLook.copy(CAM_BASE.look);
    if (player && state !== 'menu') { wantPos.x += player.center.x * 0.75; wantLook.x += player.center.x * 0.45; }
    if (state === 'menu') { const t = performance.now() / 1000; wantPos.x = Math.sin(t * 0.25) * 4; }
    if (camMode === 'return' && camPos.distanceTo(wantPos) < 0.8) camMode = 'base';
  }
  const a = 1 - Math.exp(-dt * k);
  camPos.lerp(wantPos, a); camLook.lerp(wantLook, a);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.updateMatrixWorld();
}

// ================= 瞄準 =================
let rx = 0, ry = 0, W = 1, H = 1, aimPoint = null;
const reticle = $('reticle');
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const dotGeo = new THREE.SphereGeometry(0.11, 8, 6);
const dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 60);
dots.count = 0; dots.frustumCulled = false; scene.add(dots);
const marker = new THREE.Group();
const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
cone.rotation.x = Math.PI; cone.position.y = 1.6;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 24), new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
marker.add(cone, ring); marker.visible = false; scene.add(marker);

function resetReticle() {
  let tgt = enemies[0];
  for (const o of enemies) if (Math.abs(o.center.x) < Math.abs(tgt.center.x)) tgt = o;
  const v = tgt.center.clone().project(camera);
  rx = (v.x * 0.5 + 0.5) * W + 28; ry = (-v.y * 0.5 + 0.5) * H + 10;
  clampReticle();
}
function clampReticle() { rx = clamp(rx, 20, W - 20); ry = clamp(ry, 60, H - 20); }
function rayWorld(ro, rd) {
  const p = new V3();
  for (let t = 1; t < 170; t += 0.12) {
    p.copy(rd).multiplyScalar(t).add(ro);
    if (inRiver(p.x, p.z) && p.y <= WATER_Y) return p;
    if (p.y <= groundH(p.x, p.z)) return p;
    const ref = cellRef(p);
    if (ref !== undefined && refObj(ref).team !== 'player') return p;
  }
  return null;
}
function updateAim() {
  const show = state === 'play' && camMode !== 'follow' && camMode !== 'hold';
  reticle.style.transform = `translate(${rx}px,${ry}px)`;
  reticle.style.opacity = show ? '' : '0';
  reticle.classList.toggle('wait', !canFire());
  if (!show) { marker.visible = false; dots.count = 0; return; }
  ndc.set(rx / W * 2 - 1, -(ry / H) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  aimPoint = rayWorld(raycaster.ray.origin, raycaster.ray.direction);
  if (!aimPoint) { marker.visible = false; dots.count = 0; return; }
  marker.visible = true;
  marker.position.copy(aimPoint);
  cone.position.y = 1.6 + Math.sin(performance.now() / 180) * 0.25;
  // 拋物線預覽
  const p0 = muzzle(player, -1) || player.center.clone().add(tmpV.set(0, 1.5, -2));
  const v = launchVel(p0, aimPoint, weapon === 'pierce' && ammo.pierce > 0 ? PIERCE_FLAT : 1);
  const p = new V3(), m = new THREE.Matrix4();
  let n = 0;
  const maxDots = wind ? 13 : 60;    // 有風時預覽線只畫前半段（約 1 秒），後面要自己抓風
  for (let i = 1; i < 700 && n < maxDots; i++) {
    const t = i * 0.012;
    p.set(p0.x + v.x * t + 0.5 * wind * t * t, p0.y + v.y * t - 0.5 * grav * t * t, p0.z + v.z * t);
    const hh = shellHits(p, 'player');
    if (hh && !(hh === 'block' && weapon === 'pierce' && ammo.pierce > 0)) break;
    if (i % 7 === 0) { m.makeTranslation(p.x, p.y, p.z); dots.setMatrixAt(n++, m); }
  }
  dots.count = n; dots.instanceMatrix.needsUpdate = true;
}

let drag = null;
canvas.addEventListener('pointerdown', e => {
  audio();
  if (paused || state !== 'play' || drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
  if (drag.mouse) { rx = e.clientX; ry = e.clientY; clampReticle(); }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
});
canvas.addEventListener('pointermove', e => {
  if (state !== 'play') return;
  if (e.pointerType === 'mouse') { rx = e.clientX; ry = e.clientY; clampReticle(); return; }
  if (!drag || drag.id !== e.pointerId) return;
  rx += (e.clientX - drag.x) * 1.1; ry += (e.clientY - drag.y) * 1.1;
  drag.x = e.clientX; drag.y = e.clientY;
  clampReticle();
});
function endDrag(e, fire) {
  if (!drag || drag.id !== e.pointerId) return;
  drag = null;
  if (fire && state === 'play') { updateAim(); playerFire(); }
}
canvas.addEventListener('pointerup', e => endDrag(e, true));
canvas.addEventListener('pointercancel', e => endDrag(e, false));

// ================= 選單 =================
function renderMenu() {
  const cur = Math.min(unlocked, 99);
  $('btnPlay').textContent = `開始 第 ${cur} 關`;
  const box = $('levels'); box.innerHTML = '';
  $('menuCoins').textContent = save.coins;
  $('btnDaily').innerHTML = localStorage.getItem('blocktank.daily') === todayKey() ? '📅 每日挑戰 ✔' : `📅 每日挑戰 <small>+${DAILY_BONUS}</small>`;
  const maxShow = Math.max(6, Math.min(cur + 2, 30));
  for (let i = 1; i <= maxShow; i++) {
    const b = document.createElement('button');
    b.innerHTML = `${i}<small>${'★'.repeat(stars[i] || 0)}</small>`;
    b.disabled = i > unlocked;
    if (i === cur) b.className = 'cur';
    b.onclick = () => startLevel(i);
    box.appendChild(b);
  }
  const curBtn = box.querySelector('.cur');     // 關卡多時捲到目前這關
  if (curBtn) box.scrollTop = Math.max(0, curBtn.offsetTop - box.offsetTop - 50);
}
function showMenu() {
  state = 'menu';
  $('result').classList.add('hidden'); $('hud').classList.add('hidden'); $('shop').classList.add('hidden');
  $('reticle').classList.add('hidden'); $('hint').classList.add('hidden'); $('weapons').classList.add('hidden');
  buildLevel(Math.min(unlocked, 99));
  renderMenu();
  $('menu').classList.remove('hidden');
}
$('btnPlay').onclick = () => startLevel(Math.min(unlocked, 99));
$('btnNext').onclick = () => startLevel(levelNo + 1);
$('btnRetry').onclick = () => startLevel(levelNo);
$('btnMenu').onclick = showMenu;
$('btnDaily').onclick = () => startLevel(0);

// ================= 畫質 =================
const QUALITY = { high: { pr: 2, shadow: 2048, label: '高' }, mid: { pr: 1.5, shadow: 1024, label: '中' }, low: { pr: 1, shadow: 0, label: '低' } };
const QORDER = ['high', 'mid', 'low'];
let quality = localStorage.getItem('blocktank.quality');
if (!QUALITY[quality]) quality = window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'mid' : 'high';
function applyQuality() {
  const q = QUALITY[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  sun.castShadow = q.shadow > 0;
  if (q.shadow && sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  $('btnQuality').textContent = `畫質：${q.label}`;
}
$('btnQuality').onclick = () => {
  quality = QORDER[(QORDER.indexOf(quality) + 1) % QORDER.length];
  localStorage.setItem('blocktank.quality', quality);
  applyQuality();
};

// ================= 兵工廠（商店） =================
let shopFrom = 'menu';
function renderShop() {
  $('shopCoins').textContent = save.coins;
  const box = $('shopList'); box.innerHTML = '';
  for (const it of SHOP) {
    const lv = save[it.key], full = lv >= SHOP_MAX, price = it.price(lv);
    const card = document.createElement('div');
    card.className = 'card' + (lv ? ' own' : '');
    const pips = Array.from({ length: SHOP_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    const sub = it.weapon ? (lv ? `每關 ${lv} 發` : '還沒買') : `第 ${lv} 級`;
    card.innerHTML = `<div class="ic">${it.icon}</div><div class="tx"><b>${it.name}</b><span>${it.desc}</span><div class="pips">${pips}<em>${sub}</em></div></div>`;
    const b = document.createElement('button');
    b.className = 'buy';
    b.innerHTML = full ? '滿級' : `${it.weapon && !lv ? '購買' : (it.weapon ? '+1 發' : '升級')}<small><i class="coin"></i> ${price}</small>`;
    b.disabled = full || save.coins < price;
    b.onclick = () => {
      if (save[it.key] >= SHOP_MAX || save.coins < price) return;
      save.coins -= price; save[it.key]++; persist();
      tone(880, 0.2, 0.12, 'square'); tone(1320, 0.2, 0.18, 'square', 0.08);
      checkAch();
      renderShop();
    };
    card.appendChild(b);
    box.appendChild(card);
  }
  const head = document.createElement('div');
  head.className = 'shopsec'; head.textContent = '🎨 坦克塗裝';
  box.appendChild(head);
  for (const sk of SKINS) {
    const own = skinSave.owned.includes(sk.key), cur = skinSave.cur === sk.key;
    const P = sk.pal || PAL.player, c2 = sk.camo ? sk.camo[0] : P.dark;
    const card = document.createElement('div');
    card.className = 'card' + (cur ? ' own' : '');
    card.innerHTML = `<div class="swatch" style="background:linear-gradient(135deg,${P.turret} 0 32%,${c2} 32% 48%,${P.main} 48% 72%,${P.dark} 72%)"></div><div class="tx"><b>${sk.name}</b><span>${cur ? '使用中' : own ? '已擁有，按「換上」' : '還沒買'}</span></div>`;
    const b = document.createElement('button');
    b.className = 'buy';
    if (cur) { b.textContent = '使用中'; b.disabled = true; }
    else if (own) b.textContent = '換上';
    else { b.innerHTML = `購買<small><i class="coin"></i> ${sk.price}</small>`; b.disabled = save.coins < sk.price; }
    b.onclick = () => {
      if (!skinSave.owned.includes(sk.key)) {
        if (save.coins < sk.price) return;
        save.coins -= sk.price; persist();
        skinSave.owned.push(sk.key);
        tone(880, 0.2, 0.12, 'square'); tone(1320, 0.2, 0.18, 'square', 0.08);
      }
      skinSave.cur = sk.key; persistSkins();
      if (state === 'menu') buildLevel(levelNo);   // 背景的坦克馬上換色
      checkAch();
      renderShop();
    };
    card.appendChild(b);
    box.appendChild(card);
  }
}
function openShop(from) {
  audio();
  shopFrom = from;
  $('menu').classList.add('hidden'); $('result').classList.add('hidden');
  renderShop();
  $('shop').classList.remove('hidden');
}
$('btnShop').onclick = () => openShop('menu');

// ================= 成就畫面 =================
function renderAch() {
  $('achCount').textContent = `${achDone.size} / ${ACH.length}`;
  const box = $('achList'); box.innerHTML = '';
  for (const a of ACH) {
    const done = achDone.has(a.id);
    const [v, need] = a.prog();
    const pct = Math.min(100, Math.round(Math.min(v, need) / need * 100));
    const card = document.createElement('div');
    card.className = 'card ' + (done ? 'done' : 'locked');
    card.innerHTML = `<div class="ic">${a.icon}</div><div class="tx"><b>${a.name}${done ? ' ✔' : ''}</b><span>${a.desc}</span>${done ? '' : `<div class="prog"><i style="width:${pct}%"></i></div><span>${Math.min(v, need)} / ${need}</span>`}</div><div class="reward">+${a.reward} <i class="coin"></i></div>`;
    box.appendChild(card);
  }
}
$('btnAch').onclick = () => { audio(); $('menu').classList.add('hidden'); renderAch(); $('ach').classList.remove('hidden'); };
$('btnAchBack').onclick = () => { $('ach').classList.add('hidden'); renderMenu(); $('menu').classList.remove('hidden'); };

// ================= 移動按鈕／鍵盤 =================
const keyDir = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const keysDown = new Set();
function syncKeys() { let d = 0; for (const k of keysDown) d += keyDir[k]; moveKeys = Math.sign(d); }
window.addEventListener('keydown', e => { if (keyDir[e.code]) { keysDown.add(e.code); syncKeys(); e.preventDefault(); } if (e.code === 'Escape' || e.code === 'KeyP') setPause(!paused); });
window.addEventListener('keyup', e => { if (keyDir[e.code]) { keysDown.delete(e.code); syncKeys(); } });
window.addEventListener('blur', () => { keysDown.clear(); syncKeys(); moveBtn = 0; });
for (const [id, d] of [['moveL', -1], ['moveR', 1]]) {
  const el = $(id);
  const on = e => { e.preventDefault(); audio(); moveBtn = d; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (er) { /* 不支援 */ } };
  const off = () => { if (moveBtn === d) moveBtn = 0; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}

// ================= 暫停 =================
let paused = false;
function setPause(p) {
  if (p && state !== 'play') return;
  paused = p;
  $('pauseScreen').classList.toggle('hidden', !p);
  if (p) drag = null;
}
$('pause').onclick = () => setPause(true);
$('btnResume').onclick = () => setPause(false);
$('btnPRetry').onclick = () => { setPause(false); startLevel(levelNo); };
$('btnPMenu').onclick = () => { setPause(false); showMenu(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') setPause(true); });

// ================= 會移動的小坦克 =================
function canShift(o, d) {
  for (let i = 0; i < o.total; i++) {
    if (!o.live[i]) continue;
    const c = o.cells[i];
    const ref = grid.get(K(c[0] + d, c[1], c[2]));
    if (ref !== undefined && Math.floor(ref / 65536) !== o.id) return false;
  }
  return true;
}
function shiftObj(o, d) {
  for (let i = 0; i < o.total; i++) if (o.live[i]) { const c = o.cells[i]; grid.delete(K(c[0], c[1], c[2])); }
  for (let i = 0; i < o.total; i++) {
    const c = o.cells[i];
    c[0] += d;                     // 掉了的方塊也要跟著移，修理補回來時才會在對的位置
    if (!o.live[i]) continue;
    grid.set(K(c[0], c[1], c[2]), o.id * 65536 + i);
    tmpM.makeTranslation(c[0] * S + S / 2, c[1] * S + S / 2, c[2] * S + S / 2);
    o.mesh.setMatrixAt(i, tmpM);
  }
  o.mesh.position.x -= d * S;      // 從舊位置滑過去
  o.center.x += d * S;
  o.dirty = true;
}
// ---- 敵人護盾：開著的時候砲彈打不進去 ----
const shieldGeo = new THREE.SphereGeometry(1, 24, 16);
const shieldMat = new THREE.MeshBasicMaterial({ color: 0x39c6ff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
let shieldToast = false;
function updateShields(dt) {
  shieldMat.opacity = 0.22 + Math.sin(performance.now() / 160) * 0.06;
  for (const o of enemies) {
    const h = o.ai && o.ai.sh;
    if (!h) continue;
    h.m.position.set(o.center.x - o.mesh.position.x, o.center.y, o.center.z);
    if (o.ai.dead || state !== 'play') { h.on = false; h.m.visible = false; continue; }
    h.t -= dt;
    if (h.t <= 0) {
      h.on = !h.on;
      h.t = h.on ? 2.2 : rand(5, 6.5);
      h.pop = h.on ? 1 : 0;
      if (h.on) tone(300, 0.12, 0.35, 'sine', 0, 900); else tone(700, 0.08, 0.25, 'sine', 0, 200);
    }
    // 快要開護盾前 1.2 秒先閃爍預告（還擋不住砲彈）
    const pre = !h.on && h.t < 1.2;
    h.m.visible = h.on || (pre && Math.sin(performance.now() / 55) > 0);
    if (pre) h.m.scale.setScalar(h.R * 0.92);
    if (h.on) { h.pop = Math.max(0, h.pop - dt * 4); h.m.scale.setScalar(h.R * (1 + h.pop * 0.25) * (h.t < 0.5 ? 0.85 + Math.sin(h.t * 40) * 0.15 : 1)); }
  }
}
function shieldHit(p) {
  for (const o of enemies) {
    const h = o.ai && o.ai.sh;
    if (h && h.on && !o.ai.dead && p.distanceTo(o.center) < h.R) return o;
  }
  return null;
}

// ---- 空投補給箱：打中就有獎勵 ----
const DROP_KIND = [
  { key: 'ammo', name: '+3 發砲彈', col: '#e8b42a', dark: '#9a7414', mark: '#fff6d0' },
  { key: 'repair', name: '修理坦克', col: '#3fae4a', dark: '#26742e', mark: '#ffffff' },
  { key: 'coin', name: '+40 金幣', col: '#d0a020', dark: '#8a6a10', mark: '#fff2a0' },
];
let dropTimer = 0, dropFall = null;
function dropCells(k) {
  const b = new B();
  for (let x = -1; x <= 2; x++) for (let y = 0; y < 4; y++) for (let z = -1; z <= 2; z++) {
    const edge = (x === -1 || x === 2) + (y === 0 || y === 3) + (z === -1 || z === 2) >= 2;
    b.set(x, y, z, edge ? k.dark : k.col);
  }
  b.set(0, 2, 2, k.mark).set(1, 2, 2, k.mark).set(0, 1, 2, k.mark).set(1, 1, 2, k.mark);
  return b.list();
}
function clearDrops() {
  if (dropFall) { scene.remove(dropFall.g); dropFall.g.traverse(o => { if (o.geometry && o.geometry !== boxGeo) o.geometry.dispose(); if (o.material && o.material !== blockMat) o.material.dispose(); }); }
  dropFall = null; dropTimer = 9;
}
function freeSpot(x, z) {
  const cx = Math.floor(x / S), cz = Math.floor(z / S);
  for (let dx = -2; dx <= 3; dx++) for (let dz = -2; dz <= 3; dz++) for (let y = 0; y < 5; y++) if (grid.has(K(cx + dx, y, cz + dz))) return false;
  return true;
}
function updateDrops(dt) {
  if (dropFall) {
    const f = dropFall;
    f.g.position.y -= dt * 5;
    f.g.rotation.z = Math.sin(performance.now() / 300) * 0.08;
    if (f.g.position.y <= 0) {
      scene.remove(f.g);
      const o = addObject('drop', place(dropCells(f.k), f.x, f.z));
      o.drop = f.k;
      dropFall = null; dropTimer = rand(14, 20);
      puff(false, tmpV.set(f.x, 0.3, f.z), tmpV2.set(0, 1, 0), 1, 2.5, 0.8, theme.ground[0], 0.4);
    }
    return;
  }
  if (objects.some(o => o.drop && !o.collected && o.alive)) return;
  dropTimer -= dt;
  if (dropTimer > 0) return;
  let x = 0, z = 0, ok = false;
  for (let i = 0; i < 12 && !ok; i++) { x = rand(-10, 10); z = rand(-28, -18); ok = freeSpot(x, z); }
  if (!ok) { dropTimer = 3; return; }
  const k = DROP_KIND[Math.random() < 0.5 ? 0 : Math.random() < 0.6 ? 1 : 2];
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshLambertMaterial({ color: k.col }));
  box.position.y = 1; box.castShadow = true;
  const chute = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  chute.position.y = 5.2;
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(2.42, 12, 6, 0, Math.PI * 2, 0.9, 0.35), new THREE.MeshLambertMaterial({ color: 0xe23b2b, side: THREE.DoubleSide }));
  stripe.position.y = 5.2;
  g.add(box, chute, stripe);
  g.position.set(x, 20, z);
  scene.add(g);
  dropFall = { g, k, x, z };
  toast('空投補給！打中它');
  tone(660, 0.12, 0.15, 'triangle'); tone(880, 0.12, 0.2, 'triangle', 0.12);
}
function collectDrop(o) {
  if (o.collected) return;
  o.collected = true;
  const k = o.drop;
  if (k.key === 'ammo') bonusAmmo += 3;
  else if (k.key === 'coin') { save.coins += 40; persist(); }
  else if (k.key === 'repair') {
    // 把我方坦克掉的方塊補回來（最多補 15%）
    let n = Math.ceil(player.total * 0.15);
    for (let i = 0; i < player.total && n > 0; i++) {
      if (player.live[i]) continue;
      const c = player.cells[i], key = K(c[0], c[1], c[2]);
      if (grid.has(key)) continue;
      player.live[i] = 1; player.alive++; n--;
      grid.set(key, player.id * 65536 + i);
      player.mesh.setMatrixAt(i, tmpM.makeTranslation(c[0] * S + S / 2, c[1] * S + S / 2, c[2] * S + S / 2));
    }
    player.dirty = true;
  }
  stats.drops++;
  toast(k.name + '！');
  [784, 1047, 1319].forEach((f, i) => tone(f, 0.18, 0.2, 'triangle', i * 0.07));
  after(0.05, () => { for (let i = 0; i < o.total; i++) removeBlock(o, i, tmpV.set(rand(-3, 3), rand(3, 7), rand(-3, 3))); });
  updateHUD();
  checkAch();
}

// ---- 我方坦克左右移動 ----
const PLAYER_RANGE = 14;          // 左右最多各走 14 格（7 公尺）
let moveDir = 0, moveKeys = 0, moveBtn = 0, moveT = 0, playerOff = 0, moveHintShown = false;
function updatePlayerMove(dt) {
  if (!player) return;
  player.mesh.position.x *= Math.exp(-dt * 12);
  moveDir = moveBtn || moveKeys;
  if (state !== 'play' || !moveDir) { moveT = 0; return; }
  moveT -= dt;
  if (moveT > 0) return;
  moveT = 0.11;
  const d = moveDir;
  if (Math.abs(playerOff + d) > PLAYER_RANGE || !canShift(player, d)) return;
  shiftObj(player, d);
  playerOff += d;
  if (Math.random() < 0.5) puff(false, tmpV.set(player.center.x - d * 1.6, 0.3, player.center.z + rand(-1.5, 1.5)), tmpV2.set(-d, 0.6, 0), 0.4, 1.3, 0.6, theme.ground[0], 0.3);
}
function updateMovers(dt) {
  updatePlayerMove(dt);
  updateShields(dt);
  for (const o of enemies) {
    const m = o.ai.mv;
    if (!m) continue;
    o.mesh.position.x *= Math.exp(-dt * 9);
    if (o.ai.dead || state !== 'play') continue;
    m.t -= dt;
    if (m.t > 0) continue;
    m.t = m.step;
    if (Math.abs(m.off + m.dir) > m.range || !canShift(o, m.dir)) { m.dir = -m.dir; m.t = 0.9; continue; }
    if (Math.random() < 0.06) { m.dir = -m.dir; m.t = rand(0.5, 1.2); continue; }   // 偶爾突然掉頭，比較難預測
    shiftObj(o, m.dir);
    m.off += m.dir;
  }
}
$('btnShop2').onclick = () => openShop('result');
$('btnShopBack').onclick = () => {
  $('shop').classList.add('hidden');
  if (shopFrom === 'result') $('result').classList.remove('hidden');
  else { renderMenu(); $('menu').classList.remove('hidden'); }
};

// ================= 砲彈切換列 =================
function renderWeapons() {
  const bar = $('weapons');
  const owned = Object.keys(ammo).filter(k => save[k] > 0);
  bar.classList.toggle('hidden', !owned.length || state !== 'play');
  $('hint').classList.toggle('up', owned.length > 0);
  bar.innerHTML = '';
  for (const k of ['normal', ...owned]) {
    const b = document.createElement('button');
    const n = k === 'normal' ? '∞' : ammo[k];
    b.className = (weapon === k ? 'sel' : '') + (k !== 'normal' && ammo[k] <= 0 ? ' empty' : '');
    b.innerHTML = `<span class="ic">${WEAPONS[k].icon}</span><span class="nm">${WEAPONS[k].name}</span><span class="am">${n}</span>`;
    b.onclick = () => {
      if (k !== 'normal' && ammo[k] <= 0) { toast('這種砲彈用完了'); return; }
      weapon = k; renderWeapons();
    };
    bar.appendChild(b);
  }
}
const muteBtn = $('mute');
const setMuteIcon = () => { muteBtn.textContent = muted ? '🔇' : '🔊'; };
muteBtn.onclick = () => { muted = !muted; localStorage.setItem('blocktank.mute', muted ? '1' : '0'); setMuteIcon(); };
setMuteIcon();
$('ver').textContent = VERSION;

// ================= 主迴圈 =================
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.fov = W < H ? 62 : 48;
  camera.updateProjectionMatrix();
  clampReticle();
}
window.addEventListener('resize', resize);
resize();
applyQuality();

// 測試用：網址加 ?bgtest 時改用計時器跑畫面（視窗在背景也能自動試玩）
const nextFrame = location.search.includes('bgtest') ? f => setTimeout(() => f(performance.now()), 16) : requestAnimationFrame;
let last = performance.now();
function frame(now) {
  nextFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (paused) { renderer.render(scene, camera); return; }

  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
  for (let i = pendingTNT.length - 1; i >= 0; i--) { pendingTNT[i].t -= dt; if (pendingTNT[i].t <= 0) { const p = pendingTNT.splice(i, 1)[0]; detonateTNT(p.o); } }
  if (chainTimer > 0) { chainTimer -= dt; if (chainTimer <= 0) { if (chain >= 2) toast(`TNT 連鎖 ×${chain}！`); if (chain > stats.chainMax) { stats.chainMax = chain; checkAch(); } chain = 0; } }

  if (state === 'play') {
    reload -= dt;
    if (!noEnemy) for (const o of enemies) {
      if (o.ai.dead) continue;
      o.ai.timer -= dt;
      if (o.ai.timer <= 0) { o.ai.timer = L.reload * ENEMY_KIND[o.ai.kind].reload * rand(0.85, 1.15); enemyFire(o); }
    }
    updateDrops(dt);
    // 砲彈用完：等最後一發的爆炸、倒塌都結束才判輸
    if (ammoLeft() <= 0 && !shells.some(x => x.owner === 'player') && !pendingTNT.length && !chainTimer) {
      outTimer += dt;
      if (outTimer > 2.2) { outOfAmmo = true; checkEnd(); }
    } else outTimer = 0;
  }
  updateShells(dt);
  updateDebris(dt);
  updateSprites(dt);
  updateRecoil(dt);
  updateMovers(dt);
  flash.intensity *= Math.exp(-dt * 9);
  water.material.opacity = Math.min(1, theme.waterOp - 0.02 + Math.sin(now / 700) * 0.04);
  for (const o of objects) if (o.dirty) { o.mesh.instanceMatrix.needsUpdate = true; o.dirty = false; }

  updateCamera(dt);
  updateAim();
  if (shake > 0.001) {
    camera.position.add(tmpV.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shake * 0.35));
    shake *= Math.exp(-dt * 7);
  }
  renderer.render(scene, camera);
}
showMenu();
nextFrame(frame);

// 給測試用
let noEnemy = false;
window.__game = { set noEnemy(v) { noEnemy = v; }, get state() { return state; }, get enemy() { return enemies.find(o => !o.ai.dead) || enemies[0]; }, get enemies() { return enemies; }, get player() { return player; }, get shells() { return shells; }, get drop() { return objects.find(o => o.drop && !o.collected && o.alive); }, startLevel, explode, playerFire, setAim(x, y) { rx = x; ry = y; }, aimAt(o) { const v = o.center.clone().project(camera); rx = (v.x * 0.5 + 0.5) * W; ry = (-v.y * 0.5 + 0.5) * H; } };
