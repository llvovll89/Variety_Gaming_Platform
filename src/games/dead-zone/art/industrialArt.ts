import * as T from 'three';
import type { Track } from '../districtWorld';
import type { Solid } from '../world';
import { doorway, type BuildingTextures } from './buildings';
import type { Chunks } from './chunks';
import { box, cylinder, mat, mergeStatic, prism } from './kit';

/**
 * 14단계 동부 산업 지대와 동쪽 국도 길가 이야기의 그림: 물류 창고, 타워 크레인, 사일로, 지게차, 화차, 무너진 고가, 철로.
 * 바깥 이미지 없이 코드로 짓는다. 철로 말고는 다른 정적 물체처럼 칸마다 합친다(scene.ts). 재질은 같은 설정이면 하나를
 * 나눠 쓰므로(kit.mat) 칸마다 그리기 호출이 몇 개만 는다. 철로는 TrackLayer가 칸 조각으로 나눠 넣는다.
 */

const steelPaint = () => mat('#c79b34', { roughness: 0.65, metalness: 0.35 });
const concrete = (tx: BuildingTextures) => mat('#8b8881', { map: tx.concrete, tile: [2, 2] });
const darkMetal = () => mat('#2e3130', { roughness: 0.6, metalness: 0.45 });

const Z_AXIS = new T.Vector3(0, 0, 1);
/** 두 점(부모 기준 좌표)을 잇는 가는 각재(철골 부재). */
export function strut(g: T.Object3D, a: T.Vector3, b: T.Vector3, t: number, m: T.Material, shadow = true) {
  const len = a.distanceTo(b);
  const mesh = new T.Mesh(new T.BoxGeometry(t, t, len), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(Z_AXIS, b.clone().sub(a).normalize());
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

/**
 * 물류 창고(16단계부터 남쪽 문으로 들어간다): 바랜 청회색 골강판 벽, 아래 시멘트 띠, 낮은 박공지붕(용마루는 x 방향),
 * 문 쪽 벽(rot: 동 +x / 서 −x)에 셔터 둘과 쪽문 자리(문짝은 뒤질 곳 그림), 낮은 하역 턱, 노란 띠.
 * 남쪽 벽에는 드나드는 문의 문간을 낸다(문짝은 art/interior.ts의 ExteriorDoors, 자리는 DEPOT_DOOR_X).
 */
export const DEPOT_DOOR_X = 1;
export function depot(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 20, d = s.d ?? 14, top = s.h ?? 7, wallH = top - 1.6;
  const side = (s.rot ?? Math.PI / 2) >= 0 ? 1 : -1;
  const wall = mat('#6f7f86', { map: tx.metal, tile: [1, 2.2], roughness: 0.7, metalness: 0.3 });
  const roof = mat('#55595a', { map: tx.metal, tile: [1, 3], roughness: 0.6, metalness: 0.4 });
  const conc = concrete(tx), dark = darkMetal();
  const shutter = mat('#8d918b', { roughness: 0.55, metalness: 0.45 });
  box(g, w + 0.2, 0.25, d + 0.2, 0, 0.125, 0, conc);
  box(g, w, wallH, d, 0, wallH / 2 + 0.25, 0, wall);
  box(g, w + 0.04, 1.2, d + 0.04, 0, 0.85, 0, conc, false);
  // 박공 끝벽과 지붕 두 장(용마루 x 방향)
  const eave = wallH + 0.25, half = d / 2 + 0.4, rise = top - eave;
  for (const end of [-1, 1]) {
    const gable = new T.Mesh(prism([[-d / 2, 0], [0, rise], [d / 2, 0]], 0.1), wall);
    gable.rotation.y = Math.PI / 2; gable.position.set(end * (w / 2 - 0.05), eave, 0);
    gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
  }
  for (const sz of [-1, 1]) {
    const len = Math.hypot(half, rise + 0.1);
    const panel = box(g, w + 0.6, 0.12, len, 0, eave + rise / 2, sz * half / 2, roof);
    panel.rotation.x = sz * Math.atan2(rise + 0.1, half);
  }
  // 긴 벽 위쪽의 채광 띠
  for (const sz of [-1, 1]) box(g, w * 0.8, 0.5, 0.06, 0, wallH - 0.5, sz * (d / 2 + 0.02), dark, false);
  // 문 쪽 벽: 셔터 둘(닫힘), 쪽문 자리, 노란 띠, 낮은 하역 턱
  const fx = side * (w / 2 + 0.03);
  for (const z of [-d * 0.32, -d * 0.02]) {
    box(g, 0.08, 4, 3.6, fx, 2.25, z, shutter, false);
    for (let k = 0; k < 8; k++) box(g, 0.1, 0.05, 3.6, fx + side * 0.02, 0.5 + k * 0.5, z, dark, false);
    box(g, 0.12, 0.3, 3.9, fx + side * 0.03, 4.35, z, dark, false);
  }
  box(g, 0.08, 2.2, 1.1, fx, 1.35, d * 0.37, dark, false);
  box(g, 0.1, 0.35, d * 0.9, fx + side * 0.04, wallH - 0.1, 0, mat('#c9a23a', { roughness: 0.7 }), false);
  box(g, 1.2, 0.35, d * 0.7, side * (w / 2 + 0.6), 0.175, -d * 0.12, conc);
  // 남쪽 문간: 밑동 띠보다 앞에 틀을 세우고, 디딤판과 문 위 갓등을 둔다.
  const u = new T.Group(); u.position.set(DEPOT_DOOR_X, 0.25, d / 2 + 0.03); g.add(u);
  doorway(u, 1.3, 2.25, '#3f4648', true);
  box(u, 0.5, 0.14, 0.3, 0, 2.62, 0.18, dark, false);
  box(g, 2.2, 0.2, 0.7, DEPOT_DOOR_X, 0.1, d / 2 + 0.4, conc);
}

/**
 * 타워 크레인(랜드마크, 높이 h): 시멘트 받침, 네모 격자 마스트, 꼭대기 회전부와 운전실, 뾰족 머리, 붐(rot 쪽으로 26m),
 * 뒤쪽 균형 붐과 시멘트 추, 당김줄, 붐 중간의 트롤리에 매달린 컨테이너. 부재는 노란 칠 하나로 합친다.
 */
export function crane(g: T.Group, tx: BuildingTextures, s: Solid) {
  const H = s.h ?? 24, a = (s.rot ?? -Math.PI / 2) - Math.PI / 2;
  const c = new T.Group(); c.rotation.y = a; g.add(c);
  const paint = steelPaint(), dark = darkMetal(), conc = concrete(tx);
  box(c, 3, 0.6, 3, 0, 0.3, 0, conc);
  // 마스트: 1.6m 네모, 2.4m 마디마다 가로대와 대각
  const m = 0.8, seg = 2.4, n = Math.floor((H - 0.6) / seg);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(c, 0.14, H - 0.6, 0.14, sx * m, 0.6 + (H - 0.6) / 2, sz * m, paint);
  for (let i = 0; i < n; i++) {
    const y0 = 0.6 + i * seg, y1 = y0 + seg;
    for (const sz of [-1, 1]) { box(c, m * 2, 0.08, 0.08, 0, y1, sz * m, paint, false); strut(c, V(-m, y0, sz * m), V(m, y1, sz * m), 0.07, paint, false); }
    for (const sx of [-1, 1]) { box(c, 0.08, 0.08, m * 2, sx * m, y1, 0, paint, false); strut(c, V(sx * m, y0, -m), V(sx * m, y1, m), 0.07, paint, false); }
  }
  // 회전부·운전실·뾰족 머리
  box(c, 2.4, 0.6, 2.4, 0, H + 0.3, 0, dark);
  box(c, 1.5, 1.6, 1.4, 0.4, H - 0.6, 1.5, paint);
  box(c, 0.06, 0.9, 1.2, 1.17, H - 0.4, 1.5, mat('#1d2326', { roughness: 0.2, metalness: 0.5 }), false);
  const apex = V(0, H + 6.5, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) strut(c, V(sx * 0.7, H + 0.6, sz * 0.7), apex, 0.12, paint);
  // 붐: 삼각 격자, 길이 L
  const L = 26, b0 = 1.2, by = H + 0.6, bw = 0.55, bt = 1.1;
  for (const sz of [-1, 1]) box(c, L, 0.1, 0.1, b0 + L / 2, by, sz * bw, paint);
  box(c, L, 0.1, 0.1, b0 + L / 2, by + bt, 0, paint);
  for (let x = b0; x < b0 + L - 0.1; x += 2.6) {
    for (const sz of [-1, 1]) strut(c, V(x, by, sz * bw), V(x + 1.3, by + bt, 0), 0.06, paint, false);
    for (const sz of [-1, 1]) strut(c, V(x + 1.3, by + bt, 0), V(x + 2.6, by, sz * bw), 0.06, paint, false);
  }
  // 균형 붐과 추
  box(c, 9, 0.15, 1.4, -4.6, by, 0, paint);
  for (const sz of [-0.7, 0.7]) box(c, 9, 0.5, 0.1, -4.6, by + 0.3, sz, paint, false);
  for (let k = 0; k < 3; k++) box(c, 0.9, 2, 1.5, -6.6 - k * 0.95, by - 0.9, 0, conc);
  // 당김줄
  strut(c, apex, V(b0 + 17, by + bt, 0), 0.05, dark, false);
  strut(c, apex, V(-8.5, by + 0.3, 0), 0.05, dark, false);
  // 트롤리·줄·매단 컨테이너(붐 16m 지점)
  const tx0 = 16, hangY = 8.4;
  box(c, 1.2, 0.4, 1.3, tx0, by - 0.3, 0, dark);
  box(c, 0.05, by - 0.5 - (hangY + 3.6), 0.05, tx0, (by - 0.5 + hangY + 3.6) / 2, 0, dark, false);
  box(c, 0.6, 0.5, 0.4, tx0, hangY + 3.4, 0, paint);
  box(c, 5.6, 0.2, 0.3, tx0, hangY + 2.9, 0, dark, false);
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) strut(c, V(tx0 + ex * 2.6, hangY + 2.8, 0), V(tx0 + ex * 2.9, hangY + 2.6, ez * 1.15), 0.04, dark, false);
  const hung = new T.Group(); hung.position.set(tx0, hangY, 0); hung.rotation.y = 0.15; c.add(hung);
  box(hung, 6.1, 2.6, 2.5, 0, 1.3, 0, mat('#3f5361', { map: tx.metal, tile: [1, 2.6], roughness: 0.7, metalness: 0.3 }));
}

/** 사일로(랜드마크): 시멘트 받침, 골강판 원통과 띠, 원뿔 지붕과 환기구, 남쪽 사다리. variant 1은 서쪽 사일로로 건너는 다리. */
export function silo(g: T.Group, tx: BuildingTextures, s: Solid) {
  const r = s.r ?? 2.6, h = s.h ?? 15, v = s.variant ?? 0, bodyH = h - 3;
  const body = mat(v ? '#9a9d97' : '#aeb0aa', { map: tx.metal, tile: [6, 3], roughness: 0.55, metalness: 0.4 });
  const dark = darkMetal(), conc = concrete(tx);
  cylinder(g, r + 0.35, r + 0.45, 0.7, 0, 0.35, 0, conc, 16);
  cylinder(g, r, r, bodyH, 0, 0.7 + bodyH / 2, 0, body, 18);
  for (let k = 1; k <= 4; k++) cylinder(g, r + 0.04, r + 0.04, 0.12, 0, 0.7 + (bodyH * k) / 5, 0, dark, 18, false);
  cylinder(g, 0.45, r + 0.12, 2.2, 0, 0.7 + bodyH + 1.1, 0, body, 18);
  cylinder(g, 0.3, 0.3, 0.6, 0, h + 0.1, 0, dark, 8);
  // 사다리(남쪽, +z)
  for (const sx of [-0.22, 0.22]) box(g, 0.05, bodyH + 1, 0.05, sx, 0.7 + (bodyH + 1) / 2, r + 0.25, dark, false);
  for (let y = 1.4; y < bodyH; y += 0.9) box(g, 0.48, 0.04, 0.04, 0, y, r + 0.25, dark, false);
  if (v === 1) {
    const span = 6.4 - 2 * r + 0.4, y = 0.7 + bodyH - 0.2;
    box(g, span, 0.12, 0.9, -r - span / 2 + 0.2, y, 0, dark);
    for (const sz of [-0.42, 0.42]) box(g, span, 0.9, 0.04, -r - span / 2 + 0.2, y + 0.5, sz, dark, false);
  }
}

/** 지게차: 노란 몸통과 뒤 추, 머리 위 보호대, 앞 마스트와 포크, 바퀴. rot 쪽이 포크(앞)다. */
export function forklift(g: T.Group, s: Solid) {
  const f = new T.Group(); f.rotation.y = (s.rot ?? 0) + (s.skew ?? 0); g.add(f);
  const paint = steelPaint(), dark = darkMetal(), tire = mat('#1f1f1d', { roughness: 0.95 });
  box(f, 1.2, 0.8, 1.9, 0, 0.75, -0.2, paint);
  box(f, 1.2, 0.6, 0.5, 0, 1.0, -1.05, dark);
  for (const [sx, sz] of [[-0.5, -0.7], [0.5, -0.7], [-0.5, 0.5], [0.5, 0.5]]) box(f, 0.07, 1.1, 0.07, sx, 1.7, sz, dark, false);
  box(f, 1.15, 0.06, 1.35, 0, 2.25, -0.1, dark);
  for (const sx of [-0.4, 0.4]) box(f, 0.1, 2.1, 0.1, sx, 1.1, 0.95, dark);
  box(f, 0.9, 0.5, 0.08, 0, 0.45, 1.02, dark, false);
  for (const sx of [-0.25, 0.25]) box(f, 0.12, 0.05, 1.1, sx, 0.12, 1.55, mat('#3a3b37', { metalness: 0.5 }), false);
  for (const [sx, sz, r] of [[-0.62, 0.55, 0.32], [0.62, 0.55, 0.32], [-0.6, -0.8, 0.26], [0.6, -0.8, 0.26]]) {
    const w = cylinder(f, r, r, 0.22, sx, r, sz, tire, 10, false); w.rotation.z = Math.PI / 2;
  }
}

/** 화차: 녹슨 갈색 상자, 세로 골, 가운데 미닫이문(양쪽), 지붕, 밑틀, 앞뒤 대차와 바퀴, 연결기. 길이는 x 방향. */
export function boxcar(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 12, d = s.d ?? 2.9, h = s.h ?? 3.9, y0 = 1.05;
  const bodyM = mat('#6b3b2a', { map: tx.metal, tile: [1, 2.4], roughness: 0.75, metalness: 0.3 }), dark = darkMetal();
  box(g, w, h - y0, d, 0, y0 + (h - y0) / 2, 0, bodyM);
  box(g, w + 0.1, 0.12, d + 0.1, 0, h + 0.06, 0, dark);
  box(g, w - 0.4, 0.3, d - 0.3, 0, y0 - 0.15, 0, dark);
  for (let x = -w / 2 + 0.6; x < w / 2 - 0.3; x += 1) for (const sz of [-1, 1]) box(g, 0.06, h - y0 - 0.2, 0.04, x, y0 + (h - y0) / 2, sz * (d / 2 + 0.02), dark, false);
  for (const sz of [-1, 1]) box(g, 2.4, h - y0 - 0.4, 0.06, 0.4, y0 + (h - y0) / 2, sz * (d / 2 + 0.05), mat('#5a3122', { map: tx.metal, tile: [1, 2.4], roughness: 0.75, metalness: 0.3 }), false);
  for (const bx of [-w / 2 + 1.8, w / 2 - 1.8]) {
    box(g, 2.4, 0.4, d - 0.6, bx, 0.62, 0, dark);
    for (const ox of [-0.75, 0.75]) for (const sz of [-1, 1]) { const wh = cylinder(g, 0.42, 0.42, 0.12, bx + ox, 0.42, sz * 0.72, dark, 12, false); wh.rotation.x = Math.PI / 2; }
  }
  for (const sx of [-1, 1]) box(g, 0.5, 0.25, 0.3, sx * (w / 2 + 0.25), 0.95, 0, dark, false);
}

/**
 * 무너진 고가: variant 0 북쪽 교각(국도는 −z 쪽), 2 남쪽 교각(국도는 +z 쪽) — 교각과 그 위에 남은 상판 토막(국도 쪽 끝이
 * 부서지고 철근이 삐져나왔다). variant 1 떨어진 상판: 교각 쪽(−z)이 들리고 국도 가운데로 기울어 내려앉았다.
 */
export function overpass(g: T.Group, tx: BuildingTextures, s: Solid) {
  const v = s.variant ?? 0, conc = concrete(tx);
  const rebar = mat('#5b3f2e', { roughness: 0.8, metalness: 0.4 });
  const deckW = 8;
  if (v === 1) {
    const w = s.w ?? 7, d = s.d ?? 6.6, h = s.h ?? 3.2, tilt = Math.atan2(h, d), len = Math.hypot(d, h);
    const slab = new T.Group(); slab.position.set(0, h / 2 + 0.2, 0); slab.rotation.x = tilt; g.add(slab);
    box(slab, w + 0.4, 0.8, len, 0, 0, 0, conc);
    for (const sx of [-1, 1]) box(slab, 0.3, 0.8, len, sx * (w / 2 + 0.05), 0.75, 0, conc);
    for (let k = 0; k < 7; k++) strut(slab, V(-w / 2 + 0.5 + k, 0, -len / 2), V(-w / 2 + 0.6 + k + (k % 2 ? 0.3 : -0.2), 0.3 + (k % 3) * 0.2, -len / 2 - 0.9), 0.05, rebar, false);
    for (const [x, z, sz] of [[-2.6, d / 2 + 0.3, 0.8], [1.8, d / 2 + 0.6, 0.6], [3.4, d / 2 - 0.4, 0.5], [-3.8, -d / 2 + 0.8, 0.7]]) {
      const chunk = box(g, sz * 1.4, sz, sz, x, sz / 2, z, conc); chunk.rotation.set(0.3, x, 0.2);
    }
    return;
  }
  const w = s.w ?? 7, d = s.d ?? 1.6, h = s.h ?? 6.5, road = v === 2 ? 1 : -1;
  box(g, w, h - 0.8, d, 0, (h - 0.8) / 2, 0, conc);
  box(g, w + 0.6, 0.8, d + 0.6, 0, h - 0.4, 0, conc);
  // 상판 토막: 국도 쪽으로 near m, 반대쪽으로 far m. 국도 쪽 끝은 부서졌다.
  const near = v === 2 ? 1.8 : 4.1, far = 6.4, len = near + far, mid = road * (near - far) / 2;
  box(g, deckW, 0.9, len, 0, h + 0.45, mid, conc);
  for (const sx of [-1, 1]) box(g, 0.3, 0.9, len, sx * (deckW / 2 - 0.15), h + 1.35, mid, conc);
  const edge = road * near;
  for (let k = 0; k < 6; k++) strut(g, V(-deckW / 2 + 1 + k * 1.2, h + 0.4, edge), V(-deckW / 2 + 1.2 + k * 1.2, h + 0.1 - (k % 3) * 0.35, edge + road * (0.7 + (k % 2) * 0.4)), 0.05, rebar, false);
  for (const [x, sz] of [[-2.4, 0.7], [0.6, 0.5], [2.9, 0.8]]) { const ch = box(g, sz * 1.3, sz, sz, x, h + 0.2, edge + road * 0.2, conc, false); ch.rotation.set(0.4, x, 0.3); }
}

/** 정적으로 그리는 산업 지대 물체(scene.ts의 buildSolid가 여기로 보낸다). */
export function industrialProp(g: T.Group, tx: BuildingTextures, s: Solid) {
  if (s.kind === 'depot') depot(g, tx, s);
  else if (s.kind === 'crane') crane(g, tx, s);
  else if (s.kind === 'silo') silo(g, tx, s);
  else if (s.kind === 'forklift') forklift(g, s);
  else if (s.kind === 'boxcar') boxcar(g, tx, s);
  else if (s.kind === 'overpass') overpass(g, tx, s);
}

/** 크레인 붐처럼 받침보다 멀리 뻗는 물체의 칸 네모 반폭(칸 감추기가 붐 끝을 먼저 감추지 않게). */
export function industrialReach(s: Solid): number | null {
  return s.kind === 'crane' ? 28 : null;
}

/**
 * 철로(장식): 레일 둘과 침목, 양 끝의 멈춤 턱. 부딪히지 않는다. 20m 남짓 조각으로 나눠 조각마다 칸에 넣고 합친다
 * (칸 감추기가 조각마다 따로 된다).
 */
export class TrackLayer {
  constructor(chunks: Chunks, tracks: readonly Track[], surface: (x: number, z: number) => number) {
    const rail = mat('#5d5a55', { roughness: 0.5, metalness: 0.6 }), tie = mat('#4a3b2e', { roughness: 0.95 }), stop = steelPaint();
    for (const t of tracks) {
      const pieces = Math.max(1, Math.round((t.x1 - t.x0) / 20)), step = (t.x1 - t.x0) / pieces;
      for (let i = 0; i < pieces; i++) {
        const a = t.x0 + i * step, b = a + step, cx = (a + b) / 2, y = surface(cx, t.z);
        const g = new T.Group(); g.position.set(cx, y, t.z);
        for (const sz of [-0.72, 0.72]) box(g, step, 0.14, 0.12, 0, 0.2, sz, rail, false);
        for (let x = -step / 2 + 0.35; x < step / 2; x += 0.75) box(g, 0.24, 0.12, 2.3, x, 0.08, 0, tie, false);
        if (i === 0) box(g, 0.4, 1, 2, -step / 2 - 0.1, 0.5, 0, stop);
        if (i === pieces - 1) box(g, 0.4, 1, 2, step / 2 + 0.1, 0.5, 0, stop);
        chunks.at(cx, t.z, step / 2, 1.2).add(mergeStatic(g));
      }
    }
  }
}
