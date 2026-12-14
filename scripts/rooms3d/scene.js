// THE CONTAINERS IN REAL 3D. This file models each room (walls, shelves, workbench, boxes) and lights it.
// Soft light: every picture is drawn about 200 times with the sun, lamp and the glow from the walls moved a
// little each time, and the average is kept. scripts/rooms3d/pack.py then saves what the game uses.
// It runs on our laptop only. Players just download finished pictures, so the game stays fast.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// ---------- small tools ----------
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * rnd();
function noiseField(n, octaves, s0 = 4) { // cloudy noise, 0..1
  const out = new Float32Array(n * n); let amp = 1, total = 0, g = s0;
  for (let o = 0; o < octaves; o++) {
    const gx = g + 1, grid = Float32Array.from({ length: gx * gx }, rnd);
    for (let k = 0; k < gx; k++) { grid[g * gx + k] = grid[k]; grid[k * gx + g] = grid[k * gx]; } grid[g * gx + g] = grid[0]; // edges match, so it can repeat
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x / n) * g, w = (y / n) * g, i = u | 0, j = w | 0, a = u - i, b = w - j, fa = a * a * (3 - 2 * a), fb = b * b * (3 - 2 * b);
      const p = grid[j * gx + i], q = grid[j * gx + i + 1], r = grid[(j + 1) * gx + i], t = grid[(j + 1) * gx + i + 1];
      out[y * n + x] += amp * (p + (q - p) * fa + (r - p) * fb + (p - q - r + t) * fa * fb);
    }
    total += amp; amp *= 0.55; g *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
const N = 1024;
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
function canvasOf(fn) { // fn(x, y, i) -> [r,g,b]
  const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), d = g.createImageData(N, N);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const q = fn(x, y, i); d.data[i * 4] = q[0]; d.data[i * 4 + 1] = q[1]; d.data[i * 4 + 2] = q[2]; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0); return [c, g];
}
function tex(c, rx = 1, ry = 1) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
function bumps(h, k, rx = 1, ry = 1) { // height field -> surface direction picture
  const [c] = canvasOf((x, y) => {
    const at = (a, b) => h[((b + N) % N) * N + ((a + N) % N)];
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1);
    return [(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  });
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t;
}
const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });

// ---------- materials ----------
function concrete(base, rep = 1, stain = 0.35, cloud = 0.34) {
  const a = noiseField(N, 7, 3), b = noiseField(N, 3, 2), f = noiseField(N, 3, 200), col = hex(base), h = new Float32Array(N * N);
  const [c, g] = canvasOf((x, y, i) => { const m = 0.97 - cloud / 2 + a[i] * cloud + (f[i] - 0.5) * 0.14 - Math.max(0, b[i] - 0.55) * stain * 2.2; h[i] = a[i] * 0.6 + f[i] * 0.5; return col.map((v) => v * m); });
  g.globalAlpha = 0.3; g.strokeStyle = "#1d1712"; // hairline cracks
  for (let k = 0; k < 5; k++) { let x = rnd() * N, y = rnd() * N, t = rnd() * 6; g.lineWidth = between(0.8, 2); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 40; j++) { t += between(-0.5, 0.5); x += Math.cos(t) * 12; y += Math.sin(t) * 12; g.lineTo(x, y); } g.stroke(); }
  return mat({ map: tex(c, rep, rep), normalMap: bumps(h, 1.6, rep, rep), roughness: 0.86 });
}
function wood(base, planks = 1, { dir = "x", gap = 0.35, rep = [1, 1], rough = 0.7, dark = 0.5 } = {}) {
  const a = noiseField(N, 6, 4), col = hex(base), h = new Float32Array(N * N), tone = Array.from({ length: planks }, () => between(0.82, 1.14)), off = Array.from({ length: planks }, () => rnd() * N);
  const [c] = canvasOf((x, y, i) => {
    const u = dir === "x" ? x : y, v = dir === "x" ? y : x, p = Math.min(planks - 1, (v / N * planks) | 0), e = (v / N * planks) % 1;
    const s = a[(((v * 1.0 + off[p]) | 0) % N) * N + (((u * 0.09 + off[p]) | 0) % N)], w = a[((v * 3) % N | 0) * N + ((u * 0.22) % N | 0)];
    const ring = 0.5 + 0.5 * Math.sin((s * 26 + v * 0.02) * 3), edge = planks > 1 ? Math.min(1, Math.min(e, 1 - e) * N / planks / 5) : 1;
    const m = tone[p] * (0.74 + ring * 0.2 + w * 0.3 * dark * 1.6) * (gap + (1 - gap) * edge); h[i] = ring * 0.25 + w * 0.4 + edge * 1.4;
    return col.map((q, k) => q * m * (k === 2 ? 0.96 : 1));
  });
  return mat({ map: tex(c, ...rep), normalMap: bumps(h, 1.5, ...rep), roughness: rough });
}
function paintedMetal(base, { rust = 0.5, rep = [1, 1], metal = 0.25, rough = 0.5 } = {}) {
  const a = noiseField(N, 7, 5), b = noiseField(N, 4, 60), col = hex(base), r = hex(0x7a3d1c), h = new Float32Array(N * N);
  const [c] = canvasOf((x, y, i) => { const m = 0.86 + a[i] * 0.28, k = Math.max(0, Math.min(1, (a[i] * 0.75 + b[i] * 0.35 - (0.86 - rust * 0.2)) * 9)); h[i] = -k * 0.8 + b[i] * 0.2; return col.map((v, q) => v * m * (1 - k) + r[q] * (0.6 + b[i] * 0.7) * k); });
  return mat({ map: tex(c, ...rep), normalMap: bumps(h, 1.1, ...rep), roughness: rough, metalness: metal });
}
function bricks(base, mortar, rep) {
  const a = noiseField(N, 6, 8), col = hex(base), mo = hex(mortar), h = new Float32Array(N * N), rows = 12, cols = 5, tone = Array.from({ length: rows * (cols + 1) }, () => between(0.72, 1.18));
  const [c] = canvasOf((x, y, i) => {
    const r = (y / N * rows) | 0, u = x / N * cols + (r % 2) * 0.5, q = u | 0, fx = (u % 1) * N / cols, fy = ((y / N * rows) % 1) * N / rows, ed = Math.min(fx, N / cols - fx, fy, N / rows - fy) + (a[i] - 0.5) * 5, k = Math.max(0, Math.min(1, (ed - 4) / 4));
    h[i] = k * 2 + a[i] * 0.9; const t = tone[r * cols + (q % cols)] * (0.7 + a[i] * 0.6); return col.map((v, j) => v * t * k + mo[j] * (0.7 + a[i] * 0.5) * (1 - k));
  });
  return mat({ map: tex(c, ...rep), normalMap: bumps(h, 1.5, ...rep), roughness: 0.92 });
}
// Cardboard: tape down the middle, scuffed corners, sometimes a hand-written "?"
function cardMats(base, { mark = false, tape = 0xd9b98a } = {}) {
  const a = noiseField(N, 6, 5), f = noiseField(N, 2, 180), col = hex(base);
  const face = (kind) => {
    const [c, g] = canvasOf((x, y, i) => { const e = Math.min(x, y, N - x, N - y) / N, m = (0.84 + a[i] * 0.26 + (f[i] - 0.5) * 0.06) * (0.8 + 0.2 * Math.min(1, e * 16)); return col.map((v) => v * m); });
    g.globalAlpha = 0.8; g.fillStyle = `rgb(${hex(tape).join(",")})`; const tw = 96;
    if (kind === "top") { g.fillRect(0, N / 2 - tw / 2, N, tw); g.globalAlpha = 0.45; g.fillStyle = "#3b2412"; g.fillRect(0, N / 2 - 2, N, 4); }
    if (kind === "side") { g.fillRect(N / 2 - tw / 2, 0, tw, 190); }
    g.globalAlpha = 0.6; g.strokeStyle = g.fillStyle = "#3a2211"; g.lineWidth = 7;
    if (kind === "front" && !mark) { for (const x of [770, 850]) { g.beginPath(); g.moveTo(x, 900); g.lineTo(x, 790); g.moveTo(x - 26, 826); g.lineTo(x, 788); g.lineTo(x + 26, 826); g.stroke(); } g.strokeRect(716, 762, 188, 156); }
    if (kind === "front" && mark) { g.globalAlpha = 0.86; g.fillStyle = "#24140a"; g.font = "900 620px 'Marker Felt', 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.translate(N / 2, N / 2 + 30); g.rotate(-0.05); g.fillText("?", 0, 0); }
    return mat({ map: tex(c), roughness: 0.9 });
  };
  const s = face("side"), t = face("top"), fr = face("front"), plain = face("plain");
  return [s, s, t, plain, fr, plain];
}

// ---------- building blocks (everything stands on y, centred on x and z) ----------
let root;
const add = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
const box = (w, h, d, m, x, y, z, ry = 0, r = 0.012) => add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), m), x, y + h / 2, z, ry);
const cyl = (r1, r2, h, m, x, y, z, seg = 40) => add(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m), x, y + h / 2, z);
const lathe = (pts, m, x, y, z, s = 1) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a * s, b * s)), 40), m); m.side = THREE.DoubleSide; return add(o, x, y, z); };
const group = (x, y, z, ry, fn) => { const keep = root, g = new THREE.Group(); root = g; fn(); root = keep; g.position.set(x, y, z); g.rotation.y = ry; root.add(g); return g; };
function wall(w, h, m, wave, x, y, z, ry) { // flat, or folded like a container's steel side
  const n = wave ? Math.round(w / wave.step) * 8 : 1, g = new THREE.PlaneGeometry(w, h, n, 1);
  if (wave) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = ((i % (n + 1)) % 8) / 8, k = t < 0.25 ? 1 : t < 0.5 ? 1 - (t - 0.25) * 4 : t < 0.75 ? 0 : (t - 0.75) * 4; p.setZ(i, k * wave.depth); } }
  const f = wave ? g.toNonIndexed() : g; f.computeVertexNormals(); m.side = THREE.DoubleSide; return add(new THREE.Mesh(f, m), x, y + h / 2, z, ry);
}
const steel = () => mat({ color: 0x8d9299, roughness: 0.38, metalness: 0.85 });
const iron = () => mat({ color: 0x33312f, roughness: 0.5, metalness: 0.7 });

function shelf(x, z, w, d, levels, postM, boardM, top) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.045, top, 0.045, postM, x + a * (w / 2 - 0.022), 0, z + b * (d / 2 - 0.022), 0, 0.004);
  for (const y of levels) { box(w, 0.035, d, boardM, x, y - 0.035, z, 0, 0.005); box(w, 0.05, 0.02, postM, x, y - 0.06, z + d / 2 - 0.008, 0, 0.003); }
}
function table(x, z, w, d, h, topM, legM) {
  box(w, 0.05, d, topM, x, h - 0.05, z, 0, 0.01); box(w - 0.12, 0.1, d - 0.1, legM, x, h - 0.15, z, 0, 0.006);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.07, h - 0.05, 0.07, legM, x + a * (w / 2 - 0.07), 0, z + b * (d / 2 - 0.07), 0, 0.006);
  box(w - 0.16, 0.03, d - 0.14, topM, x, 0.16, z, 0, 0.006);
}
function crate(x, y, z, s, m, ry = 0, mark = false, hgt = 0.8) {
  return group(x, y, z, ry, () => {
    const h = s * hgt, t = 0.028; box(s - 0.03, h - 0.02, s * 0.8 - 0.03, m[1], 0, 0.01, 0, 0, 0.004);
    for (const [fz, rot, w] of [[s * 0.4, 0, s], [s / 2, Math.PI / 2, s * 0.8], [s / 2, -Math.PI / 2, s * 0.8]]) group(0, 0, 0, rot, () => {
      for (const y0 of [0, h - 0.085]) box(w, 0.085, t, m[0], 0, y0, fz, 0, 0.004);
      for (const a of [-1, 1]) box(0.085, h, t, m[0], a * (w / 2 - 0.042), 0, fz + 0.004, 0, 0.004);
      if (!mark || rot) { const q = box(Math.hypot(w - 0.17, h - 0.17), 0.075, t * 0.8, m[0], 0, h / 2 - 0.037, fz - 0.004, 0, 0.004); q.rotation.z = Math.atan2(h - 0.17, w - 0.17); }
    });
    for (let k = 0; k < 4; k++) box(s, 0.024, s * 0.2 - 0.012, m[0], 0, h, -s * 0.3 + k * s * 0.2, 0, 0.004);
    if (mark) stencil(0, h / 2, s * 0.4 + 0.004, h * 0.52, "#1c120a");
  });
}
function stencil(x, y, z, size, color) {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.font = "900 470px 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = color; g.fillText("?", 256, 276);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return add(new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat({ map: t, transparent: true, alphaTest: 0.5, roughness: 0.9 })), x, y, z);
}
function trunk(x, y, z, w, m, ry = 0, mark = false) { // a travel trunk with brass corners
  return group(x, y, z, ry, () => {
    const h = w * 0.62, d = w * 0.6, brass = mat({ color: 0xb98b3c, roughness: 0.35, metalness: 0.9 }), belt = mat({ color: 0x3a2213, roughness: 0.6 });
    box(w, h * 0.66, d, m, 0, 0, 0, 0, 0.018); box(w + 0.012, h * 0.34, d + 0.012, m, 0, h * 0.66, 0, 0, 0.03); box(w + 0.02, 0.022, d + 0.02, brass, 0, h * 0.655, 0, 0, 0.004);
    for (const a of [-0.3, 0.3]) box(0.05, h + 0.012, d + 0.026, belt, a * w, 0, 0, 0, 0.006);
    for (const a of [-1, 1]) for (const y0 of [0, h - 0.07]) box(0.075, 0.075, d + 0.03, brass, a * (w / 2 - 0.032), y0, 0, 0, 0.01);
    box(0.09, 0.11, 0.03, brass, 0, h * 0.6, d / 2 + 0.012, 0, 0.01); if (mark) stencil(0, h * 0.33, d / 2 + 0.006, h * 0.5, "#e9cf93");
  });
}
function suitcase(x, y, z, w, m, ry = 0, mark = false) {
  return group(x, y, z, ry, () => {
    const h = w * 0.68, d = w * 0.3, dark = mat({ color: 0x2d1a10, roughness: 0.55 }), brass = mat({ color: 0xc39a4d, roughness: 0.3, metalness: 0.9 });
    box(w, h, d, m, 0, 0, 0, 0, 0.05); for (const b of [-1, 1]) box(w + 0.008, h + 0.008, 0.022, dark, 0, -0.004, b * d * 0.28, 0, 0.03);
    for (const a of [-1, 1]) for (const b of [0, 1]) box(0.1, 0.1, d + 0.012, dark, a * (w / 2 - 0.044), b * (h - 0.092), 0, 0, 0.03);
    for (const a of [-0.26, 0.26]) box(0.05, 0.06, 0.02, brass, a * w, h - 0.09, d / 2, 0, 0.006);
    const q = add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 12, 30, Math.PI), dark), 0, h, 0); q.scale.x = 1.3; if (mark) stencil(0, h * 0.42, d / 2 + 0.004, h * 0.6, "#f0dcae");
  });
}
const carton = (x, y, z, w, h, d, m, ry = 0) => box(w, h, d, m, x, y, z, ry, 0.008);
function tyre(x, y, z, r, ry = 0, flat = true) {
  const m = mat({ color: 0x1d1c1c, roughness: 0.85 }), g = new THREE.TorusGeometry(r * 0.72, r * 0.28, 22, 60), o = new THREE.Mesh(g, m); o.scale.z = 1.15;
  if (flat) { o.rotation.x = Math.PI / 2; o.position.set(x, y + r * 0.32, z); } else { o.position.set(x, y + r, z); o.rotation.set(-0.16, ry, 0); } root.add(o);
  if (flat) for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2, b = box(0.03, r * 0.5, 0.022, m, x + Math.cos(a) * r * 0.985, y + r * 0.07, z + Math.sin(a) * r * 0.985, -a, 0.004); b.material = m; }
}
function ladder(x, z, h, m, lean) { group(x, 0, z, 0, () => { for (const a of [-0.2, 0.2]) box(0.045, h, 0.07, m, a, 0, 0, 0, 0.008); for (let y = 0.25; y < h - 0.1; y += 0.28) box(0.4, 0.032, 0.045, m, 0, y, 0, 0, 0.008); }).rotation.x = -lean; }
const paint = (x, y, z, c, s = 1) => { cyl(0.075 * s, 0.075 * s, 0.16 * s, steel(), x, y, z); cyl(0.0765 * s, 0.0765 * s, 0.1 * s, mat({ color: c, roughness: 0.55 }), x, y + 0.026 * s, z); cyl(0.08 * s, 0.08 * s, 0.012, steel(), x, y + 0.155 * s, z); };
const jar = (x, y, z, c, s = 1) => { lathe([[0, 0], [0.05, 0], [0.056, 0.02], [0.056, 0.12], [0.04, 0.15], [0.04, 0.165]], mat({ color: c, roughness: 0.2, metalness: 0.05 }), x, y, z, s); cyl(0.044 * s, 0.044 * s, 0.025 * s, iron(), x, y + 0.16 * s, z); };
function books(x, y, z, n, s = 1) { const cs = [0x7b2d26, 0x2f4a3a, 0x9a7b3f, 0x33415c, 0x5b3a52, 0x8a5a2b]; let u = x; for (let i = 0; i < n; i++) { const w = between(0.03, 0.055) * s, h = between(0.2, 0.28) * s; box(w, h, 0.17 * s, mat({ color: cs[(i * 5 + n) % 6], roughness: 0.75 }), u + w / 2, y, z, 0, 0.004); u += w + 0.003; } }
const pole = (x, z, h, r, m, rz, rx = 0) => { const o = cyl(r, r, h, m, 0, 0, 0, 16); o.geometry.translate(0, h / 2, 0); o.position.set(x, 0, z); o.rotation.set(rx, 0, rz); return o; };
function broom(x, z, lean) { const g = group(x, 0, z, 0, () => { pole(0, 0, 1.5, 0.014, mat({ color: 0xb98a52, roughness: 0.6 }), 0); box(0.34, 0.06, 0.06, mat({ color: 0x8c3b22 }), 0, 0.12, 0); box(0.32, 0.13, 0.045, mat({ color: 0xcaa560, roughness: 1 }), 0, 0, 0, 0, 0.01); }); g.rotation.z = lean; g.rotation.x = -0.1; }
function rug(x, y, z, len, r, color, ry = 0) { const o = cyl(r, r, len, mat({ color, roughness: 1 }), 0, 0, 0); o.position.set(x, y + r, z); o.rotation.set(0, ry, Math.PI / 2, "YXZ"); for (const a of [-0.3, 0.3]) { const b = cyl(r * 1.03, r * 1.03, 0.03, mat({ color: 0xd8c49a }), 0, 0, 0); b.position.set(x + a * len * Math.cos(ry), y + r, z - a * len * Math.sin(ry)); b.rotation.set(0, ry, Math.PI / 2, "YXZ"); } }
function lampShade(x, y, z, s, c) { lathe([[0.1, 0], [0.11, 0.02], [0.03, 0.05], [0.02, 0.3], [0.03, 0.34]], mat({ color: 0x7a5427, roughness: 0.35, metalness: 0.4 }), x, y, z, s); lathe([[0.17, 0.3], [0.09, 0.5]], mat({ color: c, roughness: 0.9 }), x, y, z, s); }
function dustSheet(x, z, w, h, d, color) { // a cloth thrown over furniture: soft folds that fall to the floor
  const g = new THREE.SphereGeometry(1, 120, 70, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, a = noiseField(64, 3, 5);
  for (let i = 0; i < p.count; i++) { let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); const t = Math.atan2(Z, X), down = 1 - Y, sq = 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))) ** 0.6, fold = 1 + Math.sin(t * 11 + a[((Y * 60) | 0) * 64 + 5] * 5) * 0.07 * down + Math.sin(t * 23) * 0.03 * down; const rad = Math.hypot(X, Z) ** 0.55 * sq * fold * (1 + 0.1 * down); p.setXYZ(i, Math.cos(t) * rad * w / 2, Y ** 0.5 * h, Math.sin(t) * rad * d / 2); }
  g.computeVertexNormals(); add(new THREE.Mesh(g, mat({ color, roughness: 1, side: THREE.DoubleSide })), x, 0, z);
}

function weld(scene, skip) { // join everything made of the same material, so it draws fast
  scene.updateMatrixWorld(true); const by = new Map(), gone = [];
  scene.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; for (let q = o; q; q = q.parent) if (skip.includes(q)) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.clearGroups(); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); gone.push(o); });
  gone.forEach((o) => o.removeFromParent()); for (const [m, list] of by) scene.add(new THREE.Mesh(mergeGeometries(list), m));
  scene.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.emissive || o.material.emissiveIntensity < 5; o.receiveShadow = true; } });
}

// ---------- the four rooms ----------
// W, D, H: size in metres. cam: how far back you stand. px: canvas pixels per metre at the doorway.
export const VIEWS = {
  tall: { W: 2.4, D: 2.0, H: 3.2, cam: 2.6, eye: 1.95, doorPx: 393, side: 300, up: 560, down: 570, front: 0.34 },
  wide: { W: 5.0, D: 2.1, H: 2.95, cam: 4.5, eye: 2.0, doorPx: 690, side: 500, up: 440, down: 400, front: 0.3 },
};
// Where things can stand. `up` = on a shelf, table or chest (good for small things).
const PLACES = {
  tall: {
    open: [{ x: -0.27, y: 0, z: -0.42 }, { x: 0.36, y: 0.8, z: -1.06, up: 1 }, { x: 0.4, y: 0, z: -0.4 }, { x: -0.3, y: 0.92, z: -1.5, up: 1 }, { x: 0.96, y: 0, z: -0.46 }, { x: -0.92, y: 0, z: -0.46 }],
    shut: [["trunk", -0.74, 0, -1.02, 0.7, 0.16], ["carton", 0.86, 0.8, -1.16, 0.46, -0.2], ["crate", 0.06, 0, -1.2, 0.56, -0.12], ["suitcase", -0.8, 0.92, -1.66, 0.5, 0.08], ["carton", 0.74, 0, -0.98, 0.56, -0.16], ["carton", -0.42, 1.55, -1.66, 0.46, 0.14]],
  },
  wide: {
    open: [{ x: -0.95, y: 0, z: -0.45 }, { x: 1.36, y: 0.8, z: -1.12, up: 1 }, { x: 0.24, y: 0, z: -0.4 }, { x: -0.3, y: 0.86, z: -1.5, up: 1 }, { x: 1.42, y: 0, z: -0.42 }, { x: -1.95, y: 0, z: -0.46 }],
    shut: [["trunk", -1.5, 0, -1.05, 0.74, 0.14], ["carton", 2.0, 0.8, -1.2, 0.5, -0.2], ["crate", 0.82, 0, -0.98, 0.6, -0.14], ["suitcase", 0.36, 0.86, -1.6, 0.54, -0.06], ["carton", -0.46, 0, -0.98, 0.58, 0.12], ["carton", -1.9, 0.92, -1.66, 0.48, 0.16]],
  },
};
// wall: what the room is made of. Everything else is dressing.
const LOOK = {
  garage: { mirror: false, floor: () => concrete(0xb3a591, 1.6, 0.5), wallM: () => wood(0xc79a68, 7, { dir: "x", gap: 0.5 }), facade: () => bricks(0x9a5440, 0xa8998a, [1, 1]), frame: 0xe8e0d0, shutter: 0xe6dfcf, post: 0x6b5a48, board: 0xb07f4b, sun: 1, bounce: 0xd8a870, cool: false },
  storage: { mirror: true, floor: () => concrete(0xbdb4a4, 1.6, 0.35), wallM: () => paintedMetal(0xe0c794, { rust: 0.1, metal: 0.05, rough: 0.6 }), dim: 1.15, wave: { step: 0.16, depth: 0.025 }, facade: () => concrete(0xd2a87c, 1, 0.1, 0.16), frame: 0xc9581c, shutter: 0xe06a22, post: 0x51626d, board: 0xb98b58, sun: 1, bounce: 0xeed9ac, cool: false },
  shipping: { mirror: false, floor: () => wood(0xa9855a, 8, { dir: "y", gap: 0.3 }), wallM: () => paintedMetal(0x5b93b5, { rust: 0.75, metal: 0.15, rough: 0.55 }), wave: { step: 0.26, depth: 0.05 }, facade: () => paintedMetal(0x2f6d9b, { rust: -0.6, metal: 0.15, rough: 0.55 }), frame: 0x2a5f88, shutter: 0x2a5f88, post: 0x7d5b34, board: 0xc09a62, sun: 1.1, bounce: 0x7fb0cc, cool: false },
  vault: { mirror: true, floor: () => concrete(0x9c9388, 2, 0.15), wallM: () => paintedMetal(0xa9a294, { rust: 0, metal: 0.75, rough: 0.34 }), facade: () => concrete(0x57524d, 1, 0.3, 0.26), frame: 0x4b4a4c, shutter: 0x3e3d40, post: 0x2f2d2c, board: 0x6d3f24, sun: 0, bounce: 0xb8ab95, cool: true },
};

function build(type, view, withShut) {
  seed = 11 + type.length * 97; const V = VIEWS[view], L = LOOK[type], P = PLACES[view], { W, D, H } = V, m = L.mirror ? -1 : 1, wide = view === "wide";
  const scene = new THREE.Scene(); root = scene;
  // the room itself
  const floorM = L.floor(), f = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM), 0, 0, -D / 2); f.rotation.x = -Math.PI / 2;
  const wm = L.wallM(); wall(W, H, wm, L.wave, 0, 0, -D, 0); wall(D, H, wm, L.wave, -W / 2, 0, -D / 2, Math.PI / 2); wall(D, H, wm, L.wave, W / 2, 0, -D / 2, -Math.PI / 2);
  const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), type === "vault" ? paintedMetal(0x8d877b, { rust: 0, metal: 0.4 }) : wood(0xa98b66, 6, { dir: "y" })), 0, H, -D / 2); ceil.rotation.x = Math.PI / 2;
  const skirt = mat({ color: type === "vault" ? 0x3a3734 : type === "shipping" ? 0x274e6b : 0x6e5238, roughness: 0.7 });
  box(W, 0.09, 0.03, skirt, 0, 0, -D + 0.04 + (L.wave?.depth ?? 0)); for (const a of [-1, 1]) box(0.03, 0.09, D, skirt, a * (W / 2 - 0.02 - (L.wave?.depth ?? 0)), 0, -D / 2);
  if (type === "garage") { for (let x = -W / 2 + 0.6; x < W / 2; x += 0.9) box(0.08, H, 0.06, wood(0x9a6f43, 1), x, 0, -D + 0.04); for (const a of [-1, 1]) for (const z of [-0.7, -1.4]) box(0.06, H, 0.08, wood(0x9a6f43, 1), a * (W / 2 - 0.04), 0, z); }
  if (type === "vault") { // walls of little locked drawers
    const dm = [0xb9b09d, 0xada592, 0xc3baa8].map((c) => mat({ color: c, roughness: 0.32, metalness: 0.8 })), brass = mat({ color: 0xc79b46, roughness: 0.3, metalness: 0.95 }), cw = 0.3, ch = 0.2;
    const cell = (x, y, z, ry) => group(x, y, z, ry, () => { box(cw - 0.022, ch - 0.022, 0.03, dm[(rnd() * 3) | 0], 0, 0, 0, 0, 0.008); box(0.07, 0.035, 0.012, brass, 0, ch * 0.5, 0.018, 0, 0.003); const k = cyl(0.014, 0.014, 0.02, brass, 0, 0, 0, 18); k.rotation.x = Math.PI / 2; k.position.set(cw * 0.3, ch * 0.4, 0.024); });
    for (let y = 0.14; y < H - 0.12; y += ch) { for (let x = -W / 2 + cw / 2 + 0.02; x < W / 2 - 0.08; x += cw) cell(x, y, -D + 0.02, 0); for (let z = -D + cw / 2 + 0.05; z < -0.1; z += cw) for (const a of [-1, 1]) cell(a * (W / 2 - 0.02), y, z, -a * Math.PI / 2); }
  }
  // the outside: wall, frame, rolled-up door and the ground you stand on
  const fa = L.facade(), top = 3.6; const slab = (w, h, x, y) => { const g = new THREE.BoxGeometry(w, h, 0.2), uv = g.attributes.uv, po = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (po.getX(i) + x) / 1.25, (po.getY(i) + y) / 1.05); add(new THREE.Mesh(g, fa), x, y, -0.1); };
  for (const a of [-1, 1]) slab(3, H + top, a * (W / 2 + 1.5), (H + top) / 2); slab(W, top, 0, H + top / 2);
  const fm = paintedMetal(L.frame, { rust: type === "vault" ? 0 : 0.45, metal: type === "vault" ? 0.8 : 0.2, rough: 0.42 }); const fw = type === "vault" ? 0.2 : 0.12;
  for (const a of [-1, 1]) box(fw, H + fw, 0.34, fm, a * (W / 2 + fw / 2 - 0.03), 0, -0.07, 0, 0.015); box(W + fw * 2, fw * 1.2, 0.16, fm, 0, H - 0.02, 0.02, 0, 0.015);
  if (type === "vault") for (let k = 0; k < Math.floor((H - 0.1) / 0.24); k++) for (const a of [-1, 1]) { const b = cyl(0.026, 0.03, 0.03, steel(), 0, 0, 0, 20); b.rotation.x = Math.PI / 2; b.position.set(a * (W / 2 + 0.08), 0.2 + k * 0.24, 0.11); }
  if (type === "garage" || type === "storage") { const sm = paintedMetal(L.shutter, { rust: 0.3, metal: 0.15 }); for (let k = 0; k < 4; k++) box(W, 0.085, 0.03, sm, 0, H - 0.02 - (k + 1) * 0.09, -0.12, 0, 0.012); box(W, 0.04, 0.06, iron(), 0, H - 0.43, -0.12, 0, 0.01); }
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(W + 6, 4), concrete(type === "vault" ? 0x6f675f : 0x9c8f80, 2.4, 0.5)), 0, -0.02, 2); ground.rotation.x = -Math.PI / 2; box(W, 0.025, 0.12, iron(), 0, -0.02, 0.04);

  // furniture you can put things on
  const post = paintedMetal(L.post, { rust: 0.3, metal: 0.4 }), board = wood(L.board, 3), leg = wood(type === "vault" ? 0x4e2c19 : 0x8a6238, 1), deck = wood(type === "vault" ? 0x7c4627 : 0xbb8a54, 4);
  const X = (x) => x * m;
  const kraft = cardMats(0xb98d5c), kraft2 = cardMats(0xa87a49), boards = [wood(0xc19a62, 1), wood(0x9c7441, 4)];
  if (!wide) {
    shelf(X(-0.58), -1.68, 1.12, 0.5, [0.12, 0.92, 1.55, 2.15], post, board, 2.2);
    table(X(0.64), -1.12, 1.08, 0.6, 0.8, deck, leg);
    // dressing: things that are just part of the room
    carton(X(-0.88), 2.15, -1.68, 0.4, 0.3, 0.36, kraft2, 0.1); books(X(-0.5) - 0.16, 2.15, -1.6, 7, 1.1); paint(X(-0.14), 2.15, -1.62, 0x3f6f8f, 1.1);
    jar(X(-0.98), 1.55, -1.58, 0x8a5a2b, 1.3); jar(X(-0.85), 1.55, -1.66, 0xc9a56a, 1.2); paint(X(-0.1), 1.55, -1.62, 0xa8432f, 1.1); if (type !== "vault") tyre(X(-0.32), 0.12, -1.66, 0.22); else suitcase(X(-0.32), 0.12, -1.66, 0.4, mat({ color: 0x4a4038, roughness: 0.5 })); carton(X(-0.85), 0.12, -1.68, 0.44, 0.3, 0.38, kraft, -0.06);
    if (type !== "vault") { ladder(X(0.98), -1.86, 2.5, wood(0xb98749, 1), 0.02); broom(X(0.3), -1.86, X(0.05)); } rug(X(0.62), 0.19, -1.12, 0.86, 0.1, type === "vault" ? 0x6d2a2a : 0x8d4a32);
    if (type === "garage") tyre(X(1.02), 0, -1.6, 0.24, X(-0.4), false);
  } else {
    shelf(X(-1.82), -1.72, 1.24, 0.48, [0.12, 0.92, 1.55, 2.15], post, board, 2.2);
    table(X(1.68), -1.16, 1.32, 0.62, 0.8, deck, leg);
    const cab = wood(type === "vault" ? 0x5d321c : 0x96683a, 1), knob = mat({ color: 0xc9a04e, roughness: 0.3, metalness: 0.9 }); // the old sideboard in the middle
    box(1.3, 0.78, 0.5, cab, X(0.02), 0.08, -1.62, 0, 0.012); box(1.38, 0.04, 0.56, deck, X(0.02), 0.82, -1.62, 0, 0.01); box(1.2, 0.08, 0.42, leg, X(0.02), 0, -1.62);
    for (let k = 0; k < 3; k++) { box(0.39, 0.17, 0.03, deck, X(0.02) + (k - 1) * 0.42, 0.63, -1.365, 0, 0.008); box(0.39, 0.46, 0.03, deck, X(0.02) + (k - 1) * 0.42, 0.14, -1.365, 0, 0.008); for (const y of [0.7, 0.5]) { const q = cyl(0.018, 0.018, 0.03, knob, 0, 0, 0, 18); q.rotation.x = Math.PI / 2; q.position.set(X(0.02) + (k - 1) * 0.42, y, -1.34); } }
    carton(X(-2.16), 2.15, -1.7, 0.42, 0.3, 0.36, kraft2, 0.1); books(X(-1.72) - 0.2, 2.15, -1.62, 9, 1.1);
    jar(X(-1.5), 0.92, -1.62, 0x8a5a2b, 1.3); jar(X(-1.36), 0.92, -1.68, 0xc9a56a, 1.2); paint(X(-2.2), 1.55, -1.62, 0xa8432f, 1.2); paint(X(-2.0), 1.55, -1.66, 0x3f6f8f, 1.2); lampShade(X(-1.5), 1.55, -1.7, 1.15, 0xd9b77a); if (type !== "vault") tyre(X(-1.6), 0.12, -1.7, 0.24); else suitcase(X(-1.6), 0.12, -1.68, 0.46, mat({ color: 0x4a4038, roughness: 0.5 })); carton(X(-2.1), 0.12, -1.7, 0.5, 0.32, 0.38, kraft, -0.06);
    if (type !== "vault") { ladder(X(1.1), -1.96, 2.6, wood(0xb98749, 1), 0.02); broom(X(-0.92), -1.95, X(0.05)); } rug(X(1.66), 0.19, -1.16, 1.0, 0.1, type === "vault" ? 0x6d2a2a : 0x8d4a32);
    if (type !== "vault") { tyre(X(2.22), 0, -1.75, 0.27, X(-0.5), false); dustSheet(X(0.98) + X(0.72), -1.85, 0.7, 1.35, 0.4, 0xb9ae98); }
  }

  // the sealed boxes
  const shut = [];
  if (withShut) for (const [kind, x, y, z, s, ry] of P.shut) {
    const g = new THREE.Group(); scene.add(g); root = g;
    if (kind === "trunk") trunk(X(x), y, z, s, wood(type === "vault" ? 0x35506b : 0x7d4a26, 5), X(ry), true);
    if (kind === "crate") crate(X(x), y, z, s, boards, X(ry), true);
    if (kind === "suitcase") suitcase(X(x), y, z, s, mat({ color: 0x8a4a24, roughness: 0.5 }), X(ry), true);
    if (kind === "carton") carton(X(x), y, z, s, s * 0.74, s * 0.8, cardMats(0xc1935f, { mark: true }), X(ry));
    root = scene; shut.push(g);
  }

  // the bulb you can see
  cyl(0.008, 0.008, 0.36, iron(), 0, H - 0.36, -0.9, 10); cyl(0.03, 0.04, 0.08, iron(), 0, H - 0.43, -0.9); add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 18), mat({ color: 0xfff0cf, emissive: 0xffcf85, emissiveIntensity: 9 })), 0, H - 0.47, -0.9);
  weld(scene, shut);
  return { scene, shut, V, L };
}

function camera(view) { // looks straight ahead, so walls stay upright; the picture is cut off-centre instead
  const V = VIEWS[view], f = (V.doorPx / V.W) * V.cam, near = 0.05, far = 60, c = new THREE.PerspectiveCamera(50, (V.side * 2) / (V.up + V.down), near, far);
  c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(V.up, V.down) / f)); c.position.set(0, V.eye, V.cam);
  const full = Math.max(V.up, V.down) * 2; c.aspect = (V.side * 2) / full; c.setViewOffset(V.side * 2, full, 0, full / 2 - V.up, V.side * 2, V.up + V.down); c.updateProjectionMatrix(); c.updateMatrixWorld(); return c;
}

// Picture coordinates (canvas pixels, 0,0 = middle of the picture at eye height) of every place
export function places(type, view) {
  const V = VIEWS[view], m = LOOK[type].mirror ? -1 : 1, f = (V.doorPx / V.W) * V.cam, at = (x, y, z) => { const k = f / (V.cam - z); return { x: +(x * m * k).toFixed(1), y: +((V.eye - y) * k).toFixed(1), k: +k.toFixed(1) }; };
  return { view: { side: V.side, up: V.up, down: V.down, door: V.doorPx, front: at(0, 0, -V.front).y }, open: PLACES[view].open.map((p) => ({ ...at(p.x, p.y, p.z), ...(p.up ? { up: 1 } : {}) })), shut: PLACES[view].shut.map(([, x, y, z]) => at(x, y, z)) };
}

let renderer;
function setup(scale, view) {
  const V = VIEWS[view], w = Math.round(V.side * 2 * scale), h = Math.round((V.up + V.down) * scale);
  if (!renderer) { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.appendChild(renderer.domElement); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; }
  renderer.setPixelRatio(1); renderer.setSize(w, h); return [w, h];
}
window.info = () => { const g = document.createElement("canvas").getContext("webgl2"), e = g?.getExtension("WEBGL_debug_renderer_info"); return g ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "no webgl2"; };
window.places = places;
const QUAD = (frag, uniforms) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: "varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: `varying vec2 u; ${frag}`, depthTest: false })); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); return [s, q.material.uniforms]; };
window.shoot = async (type, view, scale, passes, withShut, exposure = 1) => {
  const [w, h] = setup(scale, view), { scene, V, L } = build(type, view, withShut), cam = camera(view), { W, D, H } = V, wide = view === "wide", t0 = performance.now(); await document.fonts.ready;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = L.cool ? 0.2 : 0.16;
  const far = (c, k) => { const l = new THREE.DirectionalLight(c, k), r = wide ? 4.4 : 2.6; Object.assign(l.shadow.camera, { left: -r, right: r, top: r + 0.6, bottom: -r, near: 0.5, far: 18 }); l.shadow.mapSize.set(2048, 2048); l.castShadow = true; l.shadow.normalBias = 0.012; l.shadow.bias = -0.0004; l.target.position.set(0, 1.4, -0.8); scene.add(l, l.target); return l; };
  const near = (c, k, decay) => { const l = new THREE.PointLight(c, k, 0, decay); l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = 0.03; l.shadow.normalBias = 0.015; l.shadow.bias = -0.002; scene.add(l); return l; };
  const sun = L.sun ? far(0xffd79c, 3.6 * L.sun) : null, sky = far(L.cool ? 0xd9d2c8 : 0xdfe8f5, L.cool ? 0.9 : 1.15), lamp = near(0xffc98a, L.cool ? 9 : 7, 2), glow = near(0xffffff, 1, 0.5);
  const bounce = new THREE.Color(L.bounce), warm = new THREE.Color(0xffe2bd), type2 = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  const frame = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), acc = [new THREE.WebGLRenderTarget(w, h, type2), new THREE.WebGLRenderTarget(w, h, type2)], flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const [sumS, sumU] = QUAD("uniform sampler2D a,b; uniform float k; void main(){gl_FragColor=texture2D(a,u)*k+min(texture2D(b,u),vec4(12.));}", { a: { value: null }, b: { value: null }, k: { value: 0 } });
  const [outS, outU] = QUAD("uniform sampler2D a; uniform float n; void main(){gl_FragColor=vec4(texture2D(a,u).rgb/n,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}", { a: { value: null }, n: { value: 1 } });
  const full = Math.max(V.up, V.down) * 2, view0 = [V.side * 2, full, 0, full / 2 - V.up, V.side * 2, V.up + V.down];
  seed = 7; // the same light every time, with or without the boxes
  for (let i = 0; i < passes; i++) {
    cam.setViewOffset(view0[0], view0[1], (rnd() - 0.5) / scale, view0[3] + (rnd() - 0.5) / scale, view0[4], view0[5]); cam.updateProjectionMatrix();
    if (sun) sun.position.set(-2.6 + between(-0.22, 0.22), 1.4 + 3.6 + between(-0.22, 0.22), 5);
    { const a = between(-1.25, 1.25), b = Math.asin(between(0, 0.95)); sky.position.set(Math.sin(a) * Math.cos(b) * 8, 1.4 + Math.sin(b) * 8, Math.cos(a) * Math.cos(b) * 8); }
    { const n = wide ? 3 : 1, k = i % n; lamp.intensity = (L.cool ? 12 : 8.5) * (wide ? 2.2 : 1); lamp.position.set((k - (n - 1) / 2) * 1.6 + between(-0.16, 0.16), H - 0.5 + between(-0.12, 0.1), -0.95 + between(-0.16, 0.16)); }
    { // light coming back off the walls, floor and ceiling
      const q = rnd(); if (q < 0.34) glow.position.set(between(-W / 2 + 0.2, W / 2 - 0.2), between(0.4, H - 0.2), -D + 0.14); else if (q < 0.6) glow.position.set((rnd() < 0.5 ? -1 : 1) * (W / 2 - 0.14), between(0.3, H - 0.2), between(-D + 0.2, -0.1)); else if (q < 0.82) glow.position.set(between(-W / 2 + 0.2, W / 2 - 0.2), H - 0.14, between(-D + 0.2, -0.1)); else glow.position.set(between(-W / 2 + 0.2, W / 2 - 0.2), 0.1, between(-D * 0.5, 0.3));
      glow.color.copy(warm).lerp(bounce, 0.55); glow.intensity = (L.cool ? 1.15 : L.dim ?? 1.35) * (wide ? 1.25 : 1); }
    renderer.setRenderTarget(frame); renderer.render(scene, cam);
    sumU.a.value = acc[i % 2].texture; sumU.b.value = frame.texture; sumU.k.value = i ? 1 : 0; renderer.setRenderTarget(acc[(i + 1) % 2]); renderer.render(sumS, flat);
    if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  renderer.setRenderTarget(null); renderer.toneMappingExposure = exposure; outU.a.value = acc[passes % 2].texture; outU.n.value = passes; renderer.render(outS, flat);
  window.last = { out: renderer.domElement.toDataURL("image/png") }; return `${w}x${h} ${((performance.now() - t0) / 1000).toFixed(1)}s`;
};
window.masks = (type, view, scale) => { // one black-and-white outline per sealed box
  setup(scale, view); const { scene, shut } = build(type, view, true), cam = camera(view), list = []; renderer.toneMapping = THREE.NoToneMapping; scene.background = new THREE.Color(0); scene.environment = null; const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  scene.children.forEach((o) => { o.visible = shut.includes(o); }); shut.forEach((g) => g.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => white) : white; }));
  for (const g of shut) { shut.forEach((o) => { o.visible = o === g; }); renderer.render(scene, cam); list.push(renderer.domElement.toDataURL("image/png")); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; window.last = { list }; return list.length;
};
