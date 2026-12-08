// 3세대 리그의 바탕: 입체(타원체·상자·원기둥)를 3/4 시점으로 세우고 화소 하나에 광선 하나를 쏘아 칠한다.
// 축소·흐림 없이 프레임 크기 그대로 한 화소씩 정하고, 재질마다 7단 명암(그늘은 푸른 쪽·밝은 면은 따뜻한 쪽)으로 끊어 칠한다.
//  - 프레임 96×120(장수 칸 32×40의 3배). 시점: 오른쪽을 보는 몸이 30° 관객 쪽으로 돈 3/4, 위에서 20° 내려다봄. 빛은 오른쪽 위 앞.
//  - 바깥선은 닿은 재질의 가장 어두운 색과 먹을 섞은 색(sel-out), 앞뒤로 겹친 부위 사이에는 뒤쪽 재질의 가장 어두운 색 선.
//  - 흩뿌린 점 무늬는 쓰지 않는다(갑편·띠·주름처럼 구조가 있는 무늬만).
import { Canvas, INK, mix } from './paint.mjs';

export const FW = 96, FH = 120;
const R2D = Math.PI / 180;
export { R2D };
const PITCH = 20 * R2D, cP = Math.cos(PITCH), sP = Math.sin(PITCH);
// yaw: 앞모습은 30°(몸이 오른쪽을 보며 관객 쪽으로 돈다), 뒷모습은 -30°(오른쪽 위 안쪽을 보며 등이 보인다).
// 두 시점 모두 오른쪽 몸(+z)이 관객 쪽이라 먼 쪽 팔다리를 어둡게 칠하는 규칙이 그대로 맞는다.
let cY = 1, sY = 0;

// ── 벡터 ──
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const nrm = a => mul(a, 1 / (len(a) || 1));
export const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rotZ = (v, deg) => { const a = deg * R2D, c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
export const rotX = (v, deg) => { const a = deg * R2D, c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
export const rotY = (v, deg) => { const a = deg * R2D, c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };

// ── 시점 ──
// 모형 1단위를 화면 몇 화소로(SCALE)와 원점(X0, Y0)은 프레임마다 정한다: 기병은 말까지 칸에 들게, 보병은 사람이 칸 높이를 채우게.
let SCALE = 1.18, X0 = 46, Y0 = 112;
export function setView(scale, x0, y0) { SCALE = scale; X0 = x0; Y0 = y0; }
function toView(p) { const vx = p[0] * cY - p[2] * sY, vy = p[1], vz = p[0] * sY + p[2] * cY; return [vx * SCALE, (vy * cP - vz * sP) * SCALE, (vy * sP + vz * cP) * SCALE]; }
function fromView(v) { const w = mul(v, 1 / SCALE), vy = w[1] * cP + w[2] * sP, vz = -w[1] * sP + w[2] * cP; return [w[0] * cY + vz * sY, vy, -w[0] * sY + vz * cY]; }
const nView = n => { const vx = n[0] * cY - n[2] * sY, vz = n[0] * sY + n[2] * cY; return [vx, n[1] * cP - vz * sP, n[1] * sP + vz * cP]; };
/** 모형 좌표 → [화면 x, 화면 y, 깊이(클수록 앞)]. */
export const proj = p => { const v = toView(p); return [X0 + v[0], Y0 - v[1], v[2]]; };
let RAY;
/** 관객 쪽 방향(모형 좌표). */
export let TOWARD;
/** 시점 yaw(도). frame이 그리기 전에 정한다. */
export function setYaw(deg) {
  cY = Math.cos(deg * R2D); sY = Math.sin(deg * R2D);
  RAY = nrm(fromView([0, 0, -1])); TOWARD = nrm(fromView([0, 0, 1]));
}
setYaw(30);

// ── 색 ──
export function toHsl(hex) {
  const n = parseInt(hex.slice(1, 7), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const turn = (h, target, deg) => { const d = ((target - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), deg); };
/** 7단: [먹선용 가장 어두운, 그늘, 반그늘, 바탕, 밝은 면, 하이라이트, 반짝임]. */
export function ramp7(hex, kind) {
  let [h, s, l] = toHsl(hex);
  const metal = kind === 'metal' || kind === 'gold';
  l = clamp(l, 0.2, 0.82);
  const down = metal ? [0.42, 0.29, 0.15] : [0.36, 0.24, 0.12], up = metal ? [0.12, 0.24, 0.36] : [0.09, 0.18, 0.28];
  const shadowHue = kind === 'gold' ? 15 : 250, lightHue = kind === 'metal' ? 200 : 52;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const t = (3 - i) / 3;
    if (kind === 'skin') { out.push(fromHsl(turn(h, 12, 14 * t), s * (0.82 - 0.1 * t), l - down[i] * (0.5 + l))); continue; }
    out.push(fromHsl(s > 0.06 || kind === 'metal' ? turn(h, shadowHue, 26 * t) : h, Math.min(1, (s + (kind === 'metal' ? 0.08 : 0)) * (1 + 0.12 * t)), l - down[i] * (0.55 + l)));
  }
  out.push(hex);
  for (let i = 0; i < 3; i++) {
    const t = (i + 1) / 3;
    out.push(fromHsl(s > 0.06 ? turn(h, lightHue, 16 * t) : h, s * (1 - 0.28 * t * t), l + up[i] * (1.25 - l)));
  }
  return out;
}

// ── 입체 ──
export const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export function basisX(x, up = [0, 1, 0]) {
  x = nrm(x);
  let y = sub(up, mul(x, dot(x, up)));
  if (len(y) < 1e-4) y = sub([0, 0, 1], mul(x, x[2]));
  y = nrm(y);
  return [x, y, cross(x, y)];
}
/** 축 y가 dir을 향하는 바탕(원기둥·납작한 판). */
export function basisY(y, side = [1, 0, 0]) {
  y = nrm(y);
  let x = sub(side, mul(y, dot(y, side)));
  if (len(x) < 1e-4) x = sub([0, 0, 1], mul(y, y[2]));
  x = nrm(x);
  return [x, y, cross(x, y)];
}
/** o: mat 재질, part 부위 이름(겹침 선 기준), clip [[법선, d]](n·p ≤ d만 남김, 지역 좌표), holes 뚫을 타원체, pat 무늬, trim 잘린 가장자리 테, far 먼 쪽. */
function prim(kind, c, r, o = {}) { return { kind, c, r, s: 1, ax: o.ax ?? ID, mat: o.mat, part: o.part ?? o.mat, clip: o.clip ?? [], holes: o.holes ?? [], pat: o.pat, trim: o.trim, far: !!o.far }; }
export const ell = (c, r, o) => prim('ell', c, r, o);
export const box = (c, r, o) => prim('box', c, r, o);
/** 원기둥: 지역 y축이 길이 방향(반높이 r[1]), 단면 반지름 r[0]·r[2]. */
export const cyl = (c, r, o) => prim('cyl', c, r, o);
/** a→b를 잇는 길쭉한 타원체(팔다리·목). r0 = 굵기(앞뒤), rz = 굵기(옆). */
export function limb(a, b, r0, o = {}) { const L = len(sub(b, a)); return ell(mul(add(a, b), 0.5), [L / 2 + r0 * 0.35, r0, o.rz ?? r0], { ...o, ax: basisX(sub(b, a), o.up) }); }
/** a→b 원기둥. */
export function rod(a, b, r0, o = {}) { const L = len(sub(b, a)); return cyl(mul(add(a, b), 0.5), [r0, L / 2, o.rz ?? r0], { ...o, ax: basisY(sub(b, a), o.side) }); }
const toLocal = (pr, p) => { const q = sub(p, pr.c); return [dot(pr.ax[0], q) / pr.s, dot(pr.ax[1], q) / pr.s, dot(pr.ax[2], q) / pr.s]; };
const dirLocal = (pr, d) => [dot(pr.ax[0], d) / pr.s, dot(pr.ax[1], d) / pr.s, dot(pr.ax[2], d) / pr.s];
const toModelDir = (pr, n) => add(add(mul(pr.ax[0], n[0]), mul(pr.ax[1], n[1])), mul(pr.ax[2], n[2]));
export const localToModel = (pr, l) => add(pr.c, mul(toModelDir(pr, l), pr.s));
/** 지역 점을 타원체 겉면으로 민다. */
export const onSurface = (pr, l) => { const k = Math.sqrt((l[0] / pr.r[0]) ** 2 + (l[1] / pr.r[1]) ** 2 + (l[2] / pr.r[2]) ** 2) || 1; return mul(l, 1 / k); };
function span(pr, o, d) {
  const r = pr.r;
  if (pr.kind === 'ell') {
    const oo = [o[0] / r[0], o[1] / r[1], o[2] / r[2]], dd = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
    const a = dot(dd, dd), b = 2 * dot(oo, dd), c = dot(oo, oo) - 1, disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    return [(-b - s) / (2 * a), (-b + s) / (2 * a)];
  }
  let t0 = -Infinity, t1 = Infinity;
  if (pr.kind === 'cyl') {
    const ox = o[0] / r[0], oz = o[2] / r[2], dx = d[0] / r[0], dz = d[2] / r[2];
    const a = dx * dx + dz * dz, b = 2 * (ox * dx + oz * dz), c = ox * ox + oz * oz - 1;
    if (a < 1e-12) { if (c > 0) return null; }
    else { const disc = b * b - 4 * a * c; if (disc < 0) return null; const s = Math.sqrt(disc); t0 = (-b - s) / (2 * a); t1 = (-b + s) / (2 * a); }
    if (Math.abs(d[1]) < 1e-9) { if (Math.abs(o[1]) > r[1]) return null; }
    else { let ta = (-r[1] - o[1]) / d[1], tb = (r[1] - o[1]) / d[1]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); }
    return t0 <= t1 ? [t0, t1] : null;
  }
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > r[i]) return null; continue; }
    let ta = (-r[i] - o[i]) / d[i], tb = (r[i] - o[i]) / d[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
  }
  return t0 <= t1 ? [t0, t1] : null;
}
function normalLocal(pr, p) {
  const r = pr.r;
  if (pr.kind === 'ell') return nrm([p[0] / r[0] ** 2, p[1] / r[1] ** 2, p[2] / r[2] ** 2]);
  if (pr.kind === 'cyl') return Math.abs(p[1]) > r[1] - 1e-3 ? [0, Math.sign(p[1]), 0] : nrm([p[0] / r[0] ** 2, 0, p[2] / r[2] ** 2]);
  const q = [p[0] / r[0], p[1] / r[1], p[2] / r[2]], i = [0, 1, 2].reduce((m, k) => (Math.abs(q[k]) > Math.abs(q[m]) ? k : m), 0);
  const n = [0, 0, 0]; n[i] = Math.sign(q[i]); return n;
}
function hit(pr, O, D) {
  const o = toLocal(pr, O), d = dirLocal(pr, D);
  const sp = span(pr, o, d);
  if (!sp) return null;
  let [t0, t1] = sp, from = null;
  for (const [n, dd] of pr.clip) {
    const nd = dot(n, d), no = dot(n, o);
    if (Math.abs(nd) < 1e-9) { if (no > dd) return null; continue; }
    const t = (dd - no) / nd;
    if (nd > 0) t1 = Math.min(t1, t); else if (t > t0) { t0 = t; from = { plane: n }; }
  }
  if (t0 > t1) return null;
  for (let again = true; again;) {
    again = false;
    for (const h of pr.holes) {
      const ho = toLocal(h, O), hd = dirLocal(h, D), hs = span(h, ho, hd);
      if (hs && hs[0] <= t0 + 1e-6 && hs[1] > t0) { t0 = hs[1]; from = { hole: h, p: add(ho, mul(hd, hs[1])) }; again = true; }
    }
  }
  if (t0 > t1) return null;
  const pl = add(o, mul(d, t0));
  const nm = from?.plane ? toModelDir(pr, from.plane) : from?.hole ? mul(toModelDir(from.hole, normalLocal(from.hole, from.p)), -1) : toModelDir(pr, normalLocal(pr, pl));
  return { t: t0, pl, nm, edge: from?.plane ? 'cut' : from?.hole ? 'hole' : null };
}
/** 변환: p는 점, v는 방향. */
export const IDT = { p: q => q, v: q => q };
/** k: 크기 배율(scaleAt). 점은 p가 옮기고, 도형은 place가 배율(s)을 얹어 키운다. */
export const then = (A, B) => ({ p: q => B.p(A.p(q)), v: q => B.v(A.v(q)), k: (A.k ?? 1) * (B.k ?? 1) });
export const scaleAt = (c, k) => ({ p: q => add(c, mul(sub(q, c), k)), v: q => q, k });
export const move = d => ({ p: q => add(q, d), v: q => q });
export const pivotZ = (pivot, deg, after = IDT) => then({ p: q => add(pivot, rotZ(sub(q, pivot), deg)), v: q => rotZ(q, deg) }, after);
export const pivotX = (pivot, deg, after = IDT) => then({ p: q => add(pivot, rotX(sub(q, pivot), deg)), v: q => rotX(q, deg) }, after);
/** 무리 전체를 옮기고 돌린다. */
export function place(prims, T) {
  for (const pr of prims) {
    // 배율은 지역 좌표로 바꿀 때만 쓴다(s): 반지름·자르는 면·테 두께·무늬가 모두 함께 커진다.
    const k = T.k ?? 1;
    pr.c = T.p(pr.c); pr.ax = pr.ax.map(T.v); pr.s *= k;
    pr.holes = pr.holes.map(h => ({ ...h, c: T.p(h.c), ax: h.ax.map(T.v), s: h.s * k }));
  }
  return prims;
}

// ── 무늬(지역 좌표) ──
/** 갑편(미늘): 가로줄마다 엇갈린 작은 판. 판 아래는 그늘 한 줄, 위는 밝은 한 줄, 판 사이는 끈. */
export const lamellar = (rowH = 3, colW = 3.4, lace) => (p, pr) => {
  const v = (pr.r[1] - p[1]) / rowH, row = Math.floor(v), fv = v - row;
  const u = (Math.atan2(p[2] / pr.r[2], p[0] / pr.r[0]) * (pr.r[0] + pr.r[2])) / 2 / colW + (row % 2) * 0.5, fu = u - Math.floor(u);
  if (fv > 0.7) return { dt: -2 };
  if (fu < 0.16) return lace ? { mat: lace, dt: 0 } : { dt: -1 };
  if (fv < 0.3) return { dt: 1 };
  return null;
};
/** 둘레 방향 좌표(칸 폭 w 단위). */
const around = (p, pr, w) => (Math.atan2(p[2] / pr.r[2], p[0] / pr.r[0]) * (pr.r[0] + pr.r[2])) / 2 / w;
/** 어린갑(물고기 비늘): 줄마다 엇갈린 둥근 비늘. 비늘 끝은 그늘(lace를 주면 그 재질의 끈), 윗머리는 밝다. */
export const scales = (rowH = 2.4, colW = 2.8, lace) => (p, pr) => {
  const v = (pr.r[1] - p[1]) / rowH, row = Math.floor(v), fv = v - row;
  const u = around(p, pr, colW) + (row & 1) * 0.5, x = 2 * (u - Math.floor(u)) - 1;
  const edge = 0.3 + 0.62 * Math.sqrt(Math.max(0, 1 - x * x));
  if (fv > edge) return { dt: 1 };
  if (fv > edge - 0.24) return lace ? { mat: lace, dt: 0 } : { dt: -2 };
  if (fv < 0.28 && Math.abs(x) < 0.45) return { dt: 1 };
  return null;
};
/** 판갑: 가로로 겹친 넓은 판. 판 아래는 그늘, 위는 밝은 한 줄, 판 끝마다 징(rivet). */
export const plates = (rowH = 4, rivet, colW = 3.6) => (p, pr) => {
  const v = (pr.r[1] - p[1]) / rowH, fv = v - Math.floor(v);
  if (fv > 0.8) return { dt: -2 };
  if (fv < 0.2) return { dt: 1 };
  if (rivet && fv > 0.34 && fv < 0.56) { const u = around(p, pr, colW); if (u - Math.floor(u) < 0.16) return { mat: rivet, dt: 1 }; }
  return null;
};
/** 가죽 누빔: 마름모로 누빈 줄과 가운데 징. */
export const quilt = (cell = 2.6, stud) => (p, pr) => {
  const v = (pr.r[1] - p[1]) / cell, u = around(p, pr, cell), a = u + v - Math.floor(u + v), b = u - v - Math.floor(u - v);
  if (a < 0.14 || b < 0.14) return { dt: -1 };
  if (stud && Math.abs(a - 0.57) < 0.1 && Math.abs(b - 0.57) < 0.1) return { mat: stud, dt: 1 };
  return null;
};
/** 가죽 띠 치마(그리스·로마 프테뤼게스): 세로로 늘어진 띠. */
export const strips = (colW = 1.9, mat = 'leather') => (p, pr) => {
  const u = around(p, pr, colW), fu = u - Math.floor(u);
  return { mat, dt: fu < 0.2 ? -2 : fu > 0.7 ? 1 : 0 };
};
/** 천 주름: 옆으로 물결. */
export const folds = (k = 1.1, ph = 0) => p => (Math.sin(p[2] * k + p[0] * 0.5 + ph) > 0.5 ? { dt: -1 } : null);
/** 세로 주름(긴 옷자락): 둘레 방향 물결. */
export const pleats = (n = 9, ph = 0) => (p, pr) => (Math.sin(Math.atan2(p[2] / pr.r[2], p[0] / pr.r[0]) * n + ph) > 0.55 ? { dt: -1 } : null);
/** 가로 띠: 지역 y가 [y0, y1]인 곳. */
export const band = (y0, y1, mat, dt = 0) => p => (p[1] >= y0 && p[1] <= y1 ? { mat, dt } : null);
export const merge = (...fs) => (p, pr) => { for (const f of fs) { const r = f && f(p, pr); if (r) return r; } return null; };

// ── 빛 ──
const L = nrm([0.5, 0.72, 0.48]), LR = nrm([-0.9, 0.3, -0.3]), HH = nrm(add(L, [0, 0, 1]));
function toneOf(kind, N) {
  const d = dot(N, L), lum = 0.5 + 0.5 * d - 0.1 * Math.max(0, -N[1]);
  let t;
  if (kind === 'metal' || kind === 'gold') {
    t = lum < 0.3 ? 1 : lum < 0.46 ? 2 : lum < 0.62 ? 3 : lum < 0.8 ? 4 : 5;
    if (Math.max(0, dot(N, HH)) ** 26 > 0.5) t = 6;
  } else {
    t = lum < 0.3 ? 1 : lum < 0.5 ? 2 : lum < 0.74 ? 3 : lum < 0.9 ? 4 : 5;
    if (kind === 'hair' && Math.max(0, dot(N, HH)) ** 12 > 0.55) t = 4;
    if (kind === 'coat' && Math.max(0, dot(N, HH)) ** 14 > 0.6) t = 5;
  }
  if (N[2] < 0.42 && dot(N, LR) > 0.15) t = Math.min(5, t + 1);
  return t;
}

// ── 그리기 ──
export function newBuf() {
  const n = FW * FH;
  return { mat: new Array(n).fill(null), tone: new Int8Array(n), depth: new Float32Array(n).fill(-1e9), part: new Array(n).fill(null), fixed: new Array(n).fill(null), pat: new Uint8Array(n) };
}
function bbox(pr) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const [X, Y] = proj(localToModel(pr, [sx * pr.r[0], sy * pr.r[1], sz * pr.r[2]]));
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  return [Math.floor(x0) - 1, Math.floor(y0) - 1, Math.ceil(x1) + 1, Math.ceil(y1) + 1];
}
export function raycast(buf, prims, M) {
  const boxes = prims.map(bbox);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    let best = null, bp = null;
    const O = fromView([x + 0.5 - X0, Y0 - (y + 0.5), 400]);
    for (let k = 0; k < prims.length; k++) {
      const b = boxes[k];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      const h = hit(prims[k], O, RAY);
      if (h && h.t > 0 && (!best || h.t < best.t)) { best = h; bp = prims[k]; }
    }
    if (!best) continue;
    const i = y * FW + x;
    let N = nrm(nView(best.nm));
    if (N[2] < 0) N = mul(N, -1);
    let mat = bp.mat, dt = 0;
    if (bp.trim) for (const [n, dd] of bp.clip) if (dd - dot(n, best.pl) < bp.trim.w) { mat = bp.trim.mat; break; }
    if (mat === bp.mat && bp.pat) { const r = bp.pat(best.pl, bp); if (r) { if (r.mat) mat = r.mat; dt = r.dt ?? 0; buf.pat[i] = 1; } }
    if (best.edge === 'cut' && !bp.trim) dt -= 1;
    if (!M[mat]) throw new Error(`재질 없음: ${mat}`);
    const t = toneOf(M[mat].kind, N) + dt - (bp.far ? 1 : 0);
    buf.mat[i] = mat; buf.tone[i] = clamp(t, 1, 6); buf.depth[i] = (400 / SCALE - best.t) * SCALE; buf.part[i] = bp.part;
  }
}
/** 얇은 것(자루·고삐·깃·꼬리털): 화면에서 w화소 굵기 선. color(s, k) → [재질, 단]; s = 길이 비율, k = 가로 위치(−는 밝은 쪽). */
export function stroke(buf, pts, w, color, part = 'line', bias = 0.6) {
  const P = pts.map(proj);
  const W = Array.isArray(w) ? w : P.map(() => w);
  let total = 0; const segs = [];
  for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); segs.push(l); total += l; }
  let acc = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], l = segs[i] || 1e-6, n = Math.max(1, Math.ceil(l / 0.3));
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (let j = 0; j <= n; j++) {
      const f = j / n, X = a[0] + (b[0] - a[0]) * f, Y = a[1] + (b[1] - a[1]) * f, Z = a[2] + (b[2] - a[2]) * f + bias;
      const s = (acc + l * f) / (total || 1), ww = W[i] + (W[i + 1] - W[i]) * f;
      for (let k = -(ww - 1) / 2; k <= (ww - 1) / 2 + 1e-6; k += 0.5) {
        const px = Math.round(X + nx * k - 0.5), py = Math.round(Y + ny * k - 0.5);
        if (px < 0 || py < 0 || px >= FW || py >= FH) continue;
        const idx = py * FW + px;
        if (Z < buf.depth[idx] - 0.01) continue;
        const [mat, tone] = color(s, k / Math.max(0.5, (ww - 1) / 2 || 1));
        buf.mat[idx] = mat; buf.tone[idx] = tone; buf.depth[idx] = Z; buf.part[idx] = part; buf.fixed[idx] = null; buf.pat[idx] = 1;
      }
    }
    acc += l;
  }
}
/** 3차 베지어를 n토막으로 짚는다. */
export function bezier(c, n = 14) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, cc = 3 * (1 - t) * t * t, d = t ** 3;
    out.push([0, 1, 2].map(j => a * c[0][j] + b * c[1][j] + cc * c[2][j] + d * c[3][j]));
  }
  return out;
}
/** 한 화소(얼굴 이목구비 등): 보이는 자리일 때만. */
export function dotAt(buf, p, color, parts, dx = 0, dy = 0) {
  const [X, Y, Z] = proj(p), x = Math.floor(X) + dx, y = Math.floor(Y) + dy;
  if (x < 0 || y < 0 || x >= FW || y >= FH) return;
  const i = y * FW + x;
  if (!parts.includes(buf.part[i]) || Math.abs(buf.depth[i] - Z) > 3) return;
  buf.fixed[i] = color;
}
/** 앞뒤로 겹친 부위 경계에 뒤쪽 재질의 어두운 선, 드리운 그늘, 외톨이 화소 정리, 바깥선. */
export function finish(buf, M) {
  const at = (x, y) => (x < 0 || y < 0 || x >= FW || y >= FH ? -1 : y * FW + x);
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const line = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const i = y * FW + x;
    if (!buf.mat[i] || buf.part[i] === 'fx') continue;
    for (const [dx, dy] of N4) {
      const j = at(x + dx, y + dy);
      if (j >= 0 && buf.mat[j] && buf.part[j] !== buf.part[i] && buf.part[j] !== 'fx' && buf.depth[j] > buf.depth[i] + 2.5) { line.push(i); break; }
    }
  }
  for (const i of line) { buf.tone[i] = 0; buf.fixed[i] = null; }
  const shade = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const i = y * FW + x;
    if (!buf.mat[i] || buf.tone[i] <= 1 || buf.part[i] === 'fx') continue;
    for (const [dx, dy] of [[0, -1], [1, -1], [0, -2], [1, -2], [2, -2], [1, -3]]) {
      const j = at(x + dx, y + dy);
      if (j >= 0 && buf.mat[j] && buf.part[j] !== buf.part[i] && buf.depth[j] > buf.depth[i] + 2) { shade.push(i); break; }
    }
  }
  for (const i of shade) buf.tone[i] = Math.max(1, buf.tone[i] - 1);
  for (let y = 1; y < FH - 1; y++) for (let x = 1; x < FW - 1; x++) {
    const i = y * FW + x;
    if (!buf.mat[i] || buf.pat[i] || buf.fixed[i] || buf.tone[i] === 0) continue;
    const ns = N4.map(([dx, dy]) => at(x + dx, y + dy));
    if (ns.every(j => buf.mat[j] === buf.mat[i] && buf.tone[j] === buf.tone[ns[0]] && !buf.pat[j]) && buf.tone[ns[0]] !== buf.tone[i]) buf.tone[i] = buf.tone[ns[0]];
  }
  const cv = new Canvas(FW, FH);
  for (let i = 0; i < FW * FH; i++) if (buf.mat[i]) cv.set(i % FW, Math.floor(i / FW), buf.fixed[i] ?? M[buf.mat[i]].ramp[buf.tone[i]]);
  const out = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    if (buf.mat[y * FW + x]) continue;
    let best = null;
    for (const [dx, dy] of N4) { const j = at(x + dx, y + dy); if (j >= 0 && buf.mat[j] && buf.part[j] !== 'fx') { const c = M[buf.mat[j]].ramp[0]; if (!best || c < best) best = c; } }
    if (best) out.push([x, y, mix(best, INK, 0.5)]);
  }
  for (const [x, y, c] of out) cv.set(x, y, c);
  return cv;
}
/** 무기 궤적(바깥선 뒤에 얹는다). */
export function slash(cv, cx, cy, r, from, to) {
  for (let i = 0, n = 40; i <= n; i++) {
    const a = (from + ((to - from) * i) / n) * R2D, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
    const fade = i / n;
    for (let k = 0; k < 3; k++) cv.set(x - Math.cos(a) * k, y - Math.sin(a) * k * 0.8, k === 0 ? '#ffffff' : k === 1 ? (fade > 0.3 ? '#fff2c8' : '#ffffff') : '#e8c060');
  }
}
