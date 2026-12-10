// 積木坦克對決 —— 方塊坦克砲擊遊戲（原創）
import * as THREE from 'three';

const VERSION = 'v1.0';
const S = 0.5;                 // 一個方塊的邊長（世界單位）
const G = 18;                  // 重力
const WATER_Y = -0.7;          // 河面高度
const RIVER = [-16, -10];      // 河的 z 範圍
const CLIFF_X = 20;            // 左右峽谷牆
const BACK_Z = -58;            // 後方峽谷牆
const WIN_RATIO = 0.5;         // 敵方剩一半以下就贏
const LOSE_RATIO = 0.5;        // 我方剩一半以下就輸
const SHELL_RADIUS = 2.6;      // 我方砲彈爆炸半徑
const ENEMY_RADIUS = 1.6;      // 敵方砲彈爆炸半徑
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
scene.background = makeSky();
scene.fog = new THREE.Fog(0xf2d3a6, 70, 150);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

scene.add(new THREE.HemisphereLight(0xfff1dc, 0xa0703c, 1.15));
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

function makeSky() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#5aa4e0'); gr.addColorStop(0.55, '#a9d2ef'); gr.addColorStop(1, '#f6dcae');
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
function buildTerrain() {
  const list = []; // [x, yCenter, z, sy, color]
  const strata = ['#c8693a', '#dc8d52', '#b65832', '#e2a368', '#cf7744'];
  for (let tz = -72; tz <= 26; tz++) {
    for (let tx = -30; tx < 30; tx++) {
      const h = groundH(tx + 0.5, tz + 0.5);
      if (h > 0.5) {
        for (let y = -2; y < h; y += 2) {
          const top = Math.min(h, y + 2);
          list.push([tx + 0.5, (y + top) / 2, tz + 0.5, top - y, strata[((y + 2) / 2 + (hash2(tx, tz) > 0.85 ? 1 : 0)) % strata.length]]);
        }
        list.push([tx + 0.5, h + 0.1, tz + 0.5, 0.2, hash2(tz, tx) > 0.7 ? '#9bb04a' : '#e8b67a']);
      } else if (h < -1) {
        list.push([tx + 0.5, -2.3, tz + 0.5, 1.4, hash2(tx, tz) > 0.5 ? '#8a6a48' : '#7d5f40']);
      } else {
        const path = Math.abs(tx + 0.5) < 2.6;
        const r = hash2(tx * 3, tz * 7);
        let col = path ? (r > 0.5 ? '#c9a066' : '#c0975e') : (r > 0.92 ? '#d7b47c' : r > 0.5 ? '#e8cb93' : '#e2c48a');
        if (!path && r < 0.03) col = '#8fae4c';
        list.push([tx + 0.5, -1, tz + 0.5, 2, col]);
      }
    }
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ map: blockTex });
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new V3(), s = new V3(), c = new THREE.Color();
  list.forEach((t, i) => {
    m.compose(p.set(t[0], t[1], t[2]), q, s.set(1, t[3], 1));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(t[4]).multiplyScalar(0.94 + hash2(i, 5) * 0.12));
  });
  mesh.receiveShadow = true; mesh.castShadow = true;
  scene.add(mesh);
  // 河水
  const water = new THREE.Mesh(new THREE.PlaneGeometry(CLIFF_X * 2, RIVER[1] - RIVER[0]),
    new THREE.MeshLambertMaterial({ color: 0x3ab0c6, transparent: true, opacity: 0.82 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, (RIVER[0] + RIVER[1]) / 2);
  water.receiveShadow = true;
  scene.add(water);
  // 遠方的平頂山
  const farMat = new THREE.MeshLambertMaterial({ color: 0xc77b4a });
  const far = [[-55, -120, 30, 22, 26], [10, -140, 44, 30, 20], [60, -110, 26, 18, 24], [-30, -160, 50, 26, 30], [70, -60, 20, 14, 30], [-70, -70, 22, 16, 30]];
  for (const [x, z, w, h, d] of far) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), farMat);
    b.position.set(x, h / 2 - 2, z);
    scene.add(b);
  }
  return water;
}
const water = buildTerrain();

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
    if (c[4] === 'barrel') o.barrel.push(i);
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
  boss:   { main: '#6a43b0', dark: '#43287a', turret: '#7f58c8', track: '#2a2433', wheel: '#6c6478', barrel: '#2f2838', light: '#9cf3ff' },
};
// 坦克：砲口朝 -z；mirror=true 時朝 +z
function tankCells(s, P, mirror) {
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
  b.box(-1, 1, ty0 + 1, ty0 + 2, bz1, tz0 - 1, P.barrel, 'barrel');
  b.box(-2, 2, ty0, ty0 + 3, bz1 - 2, bz1 - 1, P.barrel, 'barrel');
  b.set(-(hw - 1), th, -hl, P.light).set(hw - 1, th, -hl, P.light);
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
    if (x * x + (y * 1.3) ** 2 + z * z <= r * r * (0.75 + Math.random() * 0.4)) b.set(x, y, z, Math.random() > 0.5 ? '#9c7d60' : '#8a6c52');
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
    case 'cactus': return addObject('deco', place(cactusCells(d.h || 9), d.x, d.z));
  }
}

// ================= 關卡 =================
const LEVELS = [
  { name: '沙漠初戰', es: 1, ez: -34, reload: 6.5, spread: 7, par: 6, things: [
    { t: 'wall', x: -5, z: -22, w: 5, h: 6 }, { t: 'wall', x: 6, z: -20, w: 4, h: 5 },
    { t: 'tnt', x: -7, z: -31 }, { t: 'tnt', x: 7, z: -36 },
    { t: 'cactus', x: -11, z: -24 }, { t: 'cactus', x: 12, z: -30 }, { t: 'cactus', x: -13, z: -40 }, { t: 'cactus', x: 10, z: 1 },
    { t: 'rock', x: -14, z: -4 }, { t: 'crate', x: -9, z: -36 }, { t: 'crate', x: 11, z: -22 } ] },
  { name: '地雷公路', es: 1.1, ez: -35, reload: 5.5, spread: 6, par: 7, things: [
    { t: 'sand', x: 0, z: -5, w: 6, team: 'player' },
    { t: 'sand', x: 0, z: -24, w: 8 }, { t: 'wall', x: -9, z: -28, w: 3, h: 7 }, { t: 'wall', x: 9, z: -28, w: 3, h: 7 },
    { t: 'mine', x: -6, z: -19 }, { t: 'mine', x: -2, z: -20 }, { t: 'mine', x: 2, z: -19 }, { t: 'mine', x: 6, z: -20 },
    { t: 'mine', x: -4, z: -22 }, { t: 'mine', x: 4, z: -22 },
    { t: 'tnt', x: 8, z: -34 }, { t: 'tnt', x: -8, z: -38 },
    { t: 'cactus', x: -13, z: -18 }, { t: 'cactus', x: 13, z: -38 }, { t: 'rock', x: 14, z: -6 } ] },
  { name: '紫晶要塞', es: 1.35, ez: -40, boss: true, reload: 4.6, spread: 5, par: 9, things: [
    { t: 'sand', x: -4, z: -5, w: 4, team: 'player' }, { t: 'sand', x: 5, z: -5, w: 4, team: 'player' },
    { t: 'tower', x: -9, z: -30, h: 13 }, { t: 'tower', x: 9, z: -30, h: 13 },
    { t: 'wall', x: 0, z: -24, w: 6, h: 4 }, { t: 'wall', x: -5, z: -20, w: 3, h: 6 },
    { t: 'tnt', x: -10, z: -36 }, { t: 'tnt', x: 10, z: -38 }, { t: 'tnt', x: -5, z: -29 }, { t: 'tnt', x: 5, z: -29 },
    { t: 'mine', x: -2, z: -19 }, { t: 'mine', x: 3, z: -20 },
    { t: 'cactus', x: -14, z: -26 }, { t: 'cactus', x: 14, z: -44 }, { t: 'crate', x: 12, z: -18 } ] },
];
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function getLevel(n) {
  if (n <= LEVELS.length) return LEVELS[n - 1];
  const r = mulberry(n * 977), k = n - LEVELS.length;
  const R = (a, b) => a + r() * (b - a);
  const boss = n % 5 === 0;
  const es = boss ? 1.35 : Math.min(1.25, 1 + k * 0.03);
  const ez = boss ? -40 : -35;
  const things = [{ t: 'sand', x: R(-3, 3), z: -5, w: 5, team: 'player' }];
  const nw = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nw; i++) {
    const kind = r();
    things.push(kind < 0.4 ? { t: 'wall', x: R(-10, 10), z: R(-27, -19), w: 2 + Math.floor(r() * 4), h: 4 + Math.floor(r() * 4) }
      : kind < 0.7 ? { t: 'sand', x: R(-9, 9), z: R(-26, -19), w: 3 + Math.floor(r() * 4) }
      : { t: 'tower', x: r() < 0.5 ? R(-11, -7) : R(7, 11), z: R(-32, -24), h: 10 + Math.floor(r() * 5) });
  }
  const nt = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nt; i++) things.push({ t: 'tnt', x: (r() < 0.5 ? -1 : 1) * R(6, 11), z: R(ez - 6, ez + 4) });
  const nm = Math.floor(r() * 6);
  for (let i = 0; i < nm; i++) things.push({ t: 'mine', x: -7.5 + i * 3 + R(-0.4, 0.4), z: R(-18, -17) });
  for (let i = 0; i < 4; i++) { let z = R(-44, 2); if (z > RIVER[0] - 3 && z < RIVER[1] + 3) z = RIVER[1] + 4; things.push({ t: r() < 0.6 ? 'cactus' : 'rock', x: (r() < 0.5 ? -1 : 1) * R(11, 15), z }); }
  return { name: boss ? '頭目關' : '無盡戰場', es, ez, boss, reload: Math.max(3.2, 4.8 - k * 0.12), spread: Math.max(3, 5 - k * 0.15), par: 8, things };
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
    d.v.y -= G * dt;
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
  for (let i = 0; i < 12; i++) puff(false, tmpV.set(p.x + rand(-0.6, 0.6), WATER_Y + 0.2, p.z + rand(-0.6, 0.6)), tmpV2.set(rand(-1.5, 1.5), rand(5, 11), rand(-1.5, 1.5)), 0.6, rand(1.6, 2.6), rand(0.6, 1.0), 0xeaf8ff, -9);
  for (let i = 0; i < 24; i++) spawnDebris(tmpV.set(p.x, WATER_Y + 0.2, p.z), tmpC.set(i % 2 ? 0xbfefff : 0x7fd3e6), tmpV2.set(rand(-3, 3), rand(5, 10), rand(-3, 3)), 0.45, rand(0.8, 1.3));
  shake = Math.min(1.4, shake + 0.15);
  sfx.splash();
}
function fxDust(p) {
  for (let i = 0; i < 14; i++) spawnDebris(tmpV.copy(p).setY(groundH(p.x, p.z) + 0.3), tmpC.set(i % 2 ? 0xd9b97f : 0xc79f63), tmpV2.set(rand(-5, 5), rand(4, 9), rand(-5, 5)), 0.6, rand(1.5, 2.5));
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
let levelNo = 1, L = null, player = null, enemy = null;
let shells = [], timers = [], pendingTNT = [];
let shots = 0, enemyShots = 0, enemyTimer = 0, reload = 0, chain = 0, chainTimer = 0;
let barrelToast = false, shake = 0, hintShown = true;
let unlocked = Math.max(1, parseInt(localStorage.getItem('blocktank.unlocked') || '1', 10) || 1);
let stars = {}; try { stars = JSON.parse(localStorage.getItem('blocktank.stars') || '{}') || {}; } catch (e) { stars = {}; }

function after(t, fn) { timers.push({ t, fn }); }

function clearLevel() {
  for (const o of objects) { scene.remove(o.mesh); o.mesh.dispose(); }
  objects = []; grid.clear();
  for (const s of shells) scene.remove(s.m);
  shells = []; timers = []; pendingTNT = [];
  chain = 0; chainTimer = 0;
  for (const r of recoils) r.o.mesh.position.z = 0;
  recoils.length = 0;
  for (let i = 0; i < DMAX; i++) { deb[i].on = false; debrisMesh.setMatrixAt(i, ZERO); }
  debrisMesh.instanceMatrix.needsUpdate = true;
  for (const o of sprites) { o.on = false; o.sp.visible = false; }
}
function buildLevel(n) {
  clearLevel();
  levelNo = n; L = getLevel(n);
  player = addObject('tank', place(tankCells(1, PAL.player, false), 0, 4), { team: 'player' });
  enemy = addObject('tank', place(tankCells(L.es, L.boss ? PAL.boss : PAL.enemy, true), 0, L.ez), { team: 'enemy' });
  for (const d of L.things) buildThing(d);
  shots = 0; enemyShots = 0; enemyTimer = 5; reload = 0; chain = 0; barrelToast = false;
  camMode = 'base'; camPos.copy(CAM_BASE.pos); camLook.copy(CAM_BASE.look);
  $('lv').textContent = `第 ${n} 關`;
  updateHUD();
}
function startLevel(n) {
  audio();
  buildLevel(n);
  state = 'play';
  $('menu').classList.add('hidden'); $('result').classList.add('hidden');
  $('hud').classList.remove('hidden'); $('reticle').classList.remove('hidden');
  hintShown = true; $('hint').classList.remove('hidden'); $('hint').style.opacity = 1;
  resetReticle();
  toast(`第 ${n} 關・${L.name}`);
}
function updateHUD() {
  const e = enemy ? clamp((enemy.alive / enemy.total - WIN_RATIO) / (1 - WIN_RATIO), 0, 1) : 1;
  const p = player ? clamp((player.alive / player.total - LOSE_RATIO) / (1 - LOSE_RATIO), 0, 1) : 1;
  $('ehp').style.width = (e * 100).toFixed(1) + '%';
  $('php').style.width = (p * 100).toFixed(1) + '%';
  $('shots').textContent = `砲彈 ${shots}`;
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
  for (const o of touched) {
    if (o.type === 'tnt') { if (!o.exploded) { o.exploded = true; pendingTNT.push({ o, t: 0.14 }); } }
    else collapse(o);
  }
  if (!touched.size && pos.y <= groundH(pos.x, pos.z) + 0.6) fxDust(pos);
  fxExplosion(pos, power);
  sfx.boom(power > 1.2);
  buzz(power > 1.2 ? 90 : 35);
  updateHUD();
  checkEnd();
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
  if (enemy.alive / enemy.total < WIN_RATIO) {
    state = 'ending';
    after(0.3, () => megaBlast(enemy));
    after(2.1, () => showResult(true));
  } else if (player.alive / player.total < LOSE_RATIO) {
    state = 'ending';
    after(0.3, () => megaBlast(player));
    after(2.1, () => showResult(false));
  }
}
function showResult(win) {
  state = 'result';
  $('hud').classList.add('hidden'); $('reticle').classList.add('hidden'); $('hint').classList.add('hidden');
  const title = $('resTitle');
  title.textContent = win ? '勝利！' : '被打爆了…';
  title.classList.toggle('lose', !win);
  title.style.animation = 'none'; void title.offsetWidth; title.style.animation = '';
  const st = $('stars');
  st.classList.toggle('hidden', !win);
  if (win) {
    const n = shots <= L.par ? 3 : shots <= L.par + 3 ? 2 : 1;
    [...st.children].forEach((s, i) => { s.classList.toggle('on', i < n); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; });
    stars[levelNo] = Math.max(stars[levelNo] || 0, n);
    unlocked = Math.max(unlocked, levelNo + 1);
    localStorage.setItem('blocktank.unlocked', unlocked);
    localStorage.setItem('blocktank.stars', JSON.stringify(stars));
    $('resInfo').textContent = `用了 ${shots} 發砲彈${n === 3 ? '，完美！' : `（${L.par} 發內打完可拿 3 星）`}`;
    sfx.win();
  } else {
    $('resInfo').textContent = '躲在掩體後面、先打斷敵人的砲管試試看！';
    sfx.lose();
  }
  $('btnNext').classList.toggle('hidden', !win);
  $('result').classList.remove('hidden');
}

// ================= 砲彈 =================
const shellGeo = new THREE.SphereGeometry(0.3, 12, 8);
const shellMatP = new THREE.MeshLambertMaterial({ color: 0x2b2f35 });
const shellMatE = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
function launchVel(p0, T) {
  const dx = T.x - p0.x, dz = T.z - p0.z;
  const t = 0.75 + Math.hypot(dx, dz) * 0.032;
  return new V3(dx / t, (T.y - p0.y) / t + 0.5 * G * t, dz / t);
}
function muzzle(o, dir) {
  let best = -1, bz = 0;
  for (const i of o.barrel) {
    if (!o.live[i]) continue;
    const z = o.cells[i][2] * dir;
    if (best < 0 || z > bz) { best = i; bz = z; }
  }
  if (best < 0) return null;
  let sx = 0, sy = 0, n = 0;
  for (const i of o.barrel) if (o.live[i] && o.cells[i][2] * dir === bz) { sx += o.cells[i][0]; sy += o.cells[i][1]; n++; }
  return new V3((sx / n) * S + S / 2, (sy / n) * S + S / 2, o.cells[best][2] * S + S / 2 + dir * S);
}
function spawnShell(p0, v, owner) {
  const m = new THREE.Mesh(shellGeo, owner === 'player' ? shellMatP : shellMatE);
  m.castShadow = true; m.position.copy(p0); scene.add(m);
  shells.push({ p: p0.clone(), v, owner, m, trail: 0 });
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
      s.v.y -= G * h;
      s.p.addScaledVector(s.v, h);
      hit = shellHits(s.p, s.owner);
    }
    s.m.position.copy(s.p);
    s.trail -= dt;
    if (s.trail <= 0) { s.trail = 0.03; puff(false, s.p, tmpV.set(0, 0.3, 0), 0.35, 1.2, 0.7, s.owner === 'player' ? 0xf2eee8 : 0xffc89a); }
    if (!hit) continue;
    scene.remove(s.m); shells.splice(k, 1);
    if (hit === 'water') fxSplash(s.p);
    else if (hit !== 'out') explode(s.p, s.owner === 'player' ? SHELL_RADIUS : ENEMY_RADIUS, s.owner === 'player' ? 1.15 : 0.85);
    if (s.owner === 'player') { camMode = 'hold'; camHold = 1.0; holdAt.copy(s.p); }
  }
}
function playerFire() {
  if (!canFire() || !aimPoint) return;
  const p0 = muzzle(player, -1) || player.center.clone().add(tmpV.set(0, 1.5, -2));
  spawnShell(p0, launchVel(p0, aimPoint), 'player');
  shots++; reload = 0.5; updateHUD();
  sfx.fire(); buzz(25);
  recoil(player, 1);
  camMode = 'follow';
  if (hintShown) { hintShown = false; $('hint').style.opacity = 0; }
}
function enemyFire() {
  const p0 = muzzle(enemy, 1);
  if (!p0) {
    if (!barrelToast) { barrelToast = true; toast('敵人砲管斷了，不能開砲！'); }
    return;
  }
  const sp = Math.max(1.2, L.spread - enemyShots * 1.6);
  const T = player.center.clone();
  T.y = 1.2; T.x += rand(-sp, sp); T.z += rand(-sp, sp) * 0.6;
  enemyShots++;
  spawnShell(p0, launchVel(p0, T), 'enemy');
  sfx.fire(0.6);
  recoil(enemy, -1);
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
function canFire() { return state === 'play' && reload <= 0 && camMode !== 'follow' && camMode !== 'hold' && !shells.some(s => s.owner === 'player'); }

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
    wantPos.copy(CAM_BASE.pos); wantLook.copy(CAM_BASE.look);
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
  const v = enemy.center.clone().project(camera);
  rx = (v.x * 0.5 + 0.5) * W + 60; ry = (-v.y * 0.5 + 0.5) * H + 30;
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
  const v = launchVel(p0, aimPoint);
  const p = new V3(), m = new THREE.Matrix4();
  let n = 0;
  for (let i = 1; i < 400 && n < 60; i++) {
    const t = i * 0.012;
    p.set(p0.x + v.x * t, p0.y + v.y * t - 0.5 * G * t * t, p0.z + v.z * t);
    if (shellHits(p, 'player')) break;
    if (i % 7 === 0) { m.makeTranslation(p.x, p.y, p.z); dots.setMatrixAt(n++, m); }
  }
  dots.count = n; dots.instanceMatrix.needsUpdate = true;
}

let drag = null;
canvas.addEventListener('pointerdown', e => {
  audio();
  if (state !== 'play' || drag) return;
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
  const maxShow = Math.max(6, Math.min(cur + 2, 30));
  for (let i = 1; i <= maxShow; i++) {
    const b = document.createElement('button');
    b.innerHTML = `${i}<small>${'★'.repeat(stars[i] || 0)}</small>`;
    b.disabled = i > unlocked;
    if (i === cur) b.className = 'cur';
    b.onclick = () => startLevel(i);
    box.appendChild(b);
  }
}
function showMenu() {
  state = 'menu';
  $('result').classList.add('hidden'); $('hud').classList.add('hidden');
  $('reticle').classList.add('hidden'); $('hint').classList.add('hidden');
  buildLevel(Math.min(unlocked, 99));
  renderMenu();
  $('menu').classList.remove('hidden');
}
$('btnPlay').onclick = () => startLevel(Math.min(unlocked, 99));
$('btnNext').onclick = () => startLevel(levelNo + 1);
$('btnRetry').onclick = () => startLevel(levelNo);
$('btnMenu').onclick = showMenu;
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

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;

  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
  for (let i = pendingTNT.length - 1; i >= 0; i--) { pendingTNT[i].t -= dt; if (pendingTNT[i].t <= 0) { const p = pendingTNT.splice(i, 1)[0]; detonateTNT(p.o); } }
  if (chainTimer > 0) { chainTimer -= dt; if (chainTimer <= 0) { if (chain >= 2) toast(`TNT 連鎖 ×${chain}！`); chain = 0; } }

  if (state === 'play') {
    reload -= dt;
    enemyTimer -= dt;
    if (enemyTimer <= 0 && !noEnemy) { enemyTimer = L.reload * rand(0.85, 1.15); enemyFire(); }
  }
  updateShells(dt);
  updateDebris(dt);
  updateSprites(dt);
  updateRecoil(dt);
  flash.intensity *= Math.exp(-dt * 9);
  water.material.opacity = 0.8 + Math.sin(now / 700) * 0.04;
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
requestAnimationFrame(frame);

// 給測試用
let noEnemy = false;
window.__game = { set noEnemy(v) { noEnemy = v; }, get state() { return state; }, get enemy() { return enemy; }, get player() { return player; }, get shells() { return shells; }, startLevel, explode, playerFire, setAim(x, y) { rx = x; ry = y; } };
