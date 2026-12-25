import * as T from 'three';
import { seeded, type Solid } from '../world';
import { windowUnit, type BuildingTextures } from './buildings';
import { box, cylinder, mat, PALETTE, prism } from './kit';

/**
 * 14단계 북부 주거 외곽과 북쪽 국도 검문소의 그림: 불탄 집, 초등학교, 버스 정류장, 놀이터, 시신 수습 자루. 통신탑은 깜박이는
 * 등이 있어 art/landmarks.ts가 따로 짓는다. 바깥 이미지 없이 코드로 짓고, 다른 정적 물체처럼 칸마다 합친다(scene.ts).
 * 카메라가 남동쪽에서 보므로 볼거리는 남쪽(+z)·동쪽(+x) 면에 둔다. 몸 높이의 그림은 충돌 상자(w·d) 안에 든다.
 */

const brickOf = (tx: BuildingTextures) => mat('#ffffff', { map: tx.brick, tile: [1.2, 0.6] });
const char = (tx: BuildingTextures) => mat('#26221f', { map: tx.wood, tile: [0.6, 1.6] });

/**
 * 불탄 집. 0은 벽이 서 있고 지붕은 타서 서까래만 남았다(안이 들여다보인다). 1은 무너져 벽 밑동과 굴뚝만 서 있고, 지붕 조각이
 * 안으로 내려앉았다.
 */
export function ruin(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 9, d = s.d ?? 8, h = s.h ?? 3.2, base = 0.4, t = 0.24, fallen = (s.variant ?? 0) === 1;
  const rand = seeded(Math.round(s.x * 31 + s.z * 17));
  const wall = mat('#b3a894', { map: tx.siding, tile: [3, 3.2] }), soot = mat('#57504a', { map: tx.siding, tile: [3, 3.2] }), beam = char(tx);
  box(g, w, base, d, 0, base / 2, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w - 0.5, 0.05, d - 0.5, 0, base + 0.03, 0, mat('#35302c', { roughness: 1 }), false);
  /** 벽 한 조각(아래는 바랜 칠, 위 0.7m는 그을음). (x, z)는 가운데, along이면 x 방향. */
  const seg = (x: number, z: number, len: number, hh: number, along: boolean) => {
    const lo = Math.max(0.2, hh - 0.7), ww = along ? len : t, dd = along ? t : len;
    box(g, ww, lo, dd, x, base + lo / 2, z, wall);
    if (hh > lo) box(g, ww, hh - lo, dd, x, base + lo + (hh - lo) / 2, z, soot);
  };
  const nz = -d / 2 + t / 2, sz = d / 2 - t / 2, wx = -w / 2 + t / 2, ex = w / 2 - t / 2, full = h - base;
  // 굴뚝은 어느 쪽이든 서 있다.
  const chimneyH = h + 1.6;
  box(g, 0.8, chimneyH, 0.8, -w * 0.28, chimneyH / 2, -d * 0.18, brickOf(tx));
  box(g, 0.94, 0.12, 0.94, -w * 0.28, chimneyH, -d * 0.18, mat('#3b3733'), false);
  if (fallen) {
    // 벽 밑동: 높이가 들쭉날쭉한 조각들
    const stub = (n: number, f: (k: number, step: number) => void) => { for (let k = 0; k < n; k++) f(k, 1 / n); };
    stub(6, (k, st) => seg(-w / 2 + (k + 0.5) * st * w, nz, st * w, full * (0.35 + rand() * 0.55), true));
    stub(5, (k, st) => seg(wx, -d / 2 + (k + 0.5) * st * d, st * d - 0.02, full * (0.3 + rand() * 0.5), false));
    stub(6, (k, st) => { if (k !== 3) seg(-w / 2 + (k + 0.5) * st * w, sz, st * w, full * (0.12 + rand() * 0.25), true); });
    stub(5, (k, st) => seg(ex, -d / 2 + (k + 0.5) * st * d, st * d - 0.02, full * (0.12 + rand() * 0.3), false));
    // 안으로 내려앉은 지붕 조각 둘과 타다 만 들보
    const roof = mat('#33302d', { map: tx.shingles, tile: [2, 2] });
    const a = box(g, w * 0.5, 0.14, d * 0.5, w * 0.12, 1.15, -d * 0.08, roof); a.rotation.set(0.42, 0.2, -0.1);
    const b = box(g, w * 0.34, 0.14, d * 0.36, -w * 0.12, 0.8, d * 0.2, roof); b.rotation.set(-0.25, -0.3, 0.18);
    for (let k = 0; k < 4; k++) { const m = box(g, 0.16, 0.16, 3 + rand() * 1.4, (rand() - 0.5) * w * 0.5, 0.9 + rand() * 0.7, (rand() - 0.5) * d * 0.3, beam); m.rotation.set((rand() - 0.5) * 0.7, rand() * 3, 0); }
    return;
  }
  // 북쪽·서쪽 벽은 온전히 서 있다. 남쪽은 문 자리와 창 구멍, 동쪽은 앞쪽이 무너져 내려앉았다.
  seg(0, nz, w, full, true);
  seg(wx, 0, d - t * 2, full, false);
  const run = (axis: 'S' | 'E', from: number, to: number, hh: number) => axis === 'S' ? seg((from + to) / 2, sz, to - from, hh, true) : seg(ex, (from + to) / 2, to - from, hh, false);
  const lintel = (axis: 'S' | 'E', from: number, to: number) => {
    const len = to - from, mid = (from + to) / 2, y = h - 0.25;
    box(g, axis === 'S' ? len : t, 0.5, axis === 'S' ? t : len, axis === 'S' ? mid : ex, y, axis === 'S' ? sz : mid, soot);
  };
  const hw = w / 2, hd = d / 2 - t;
  run('S', -hw, -hw + 1.1, full); run('S', -hw + 1.1, -hw + 2.4, 0.95); run('S', -hw + 2.4, -0.55, full); lintel('S', -hw + 1.1, -hw + 2.4);
  lintel('S', -0.55, 0.55);
  run('S', 0.55, 1.7, full); run('S', 1.7, 3, 0.95); run('S', 3, hw, full * 0.62);
  run('E', -hd, -hd + 1.4, full); run('E', -hd + 1.4, -hd + 2.8, 0.95); lintel('E', -hd + 1.4, -hd + 2.8); run('E', -hd + 2.8, 0.6, full * 0.85);
  run('E', 0.6, 1.9, full * 0.45); run('E', 1.9, hd, full * 0.25);
  // 타고 남은 지붕틀: 용마루(x 방향)와 서까래. 동쪽 몇 짝은 떨어졌다.
  const rise = d * 0.28, slope = Math.atan2(rise, d / 2), len = Math.hypot(rise, d / 2);
  box(g, w * 0.72, 0.18, 0.16, -w * 0.13, h + rise, 0, beam);
  for (let k = 0; k < 6; k++) {
    const x = -w / 2 + 0.3 + k * (w - 0.6) / 5;
    for (const side of [-1, 1]) {
      if (k === 5 || (k === 4 && side === 1) || (k === 2 && side === 1)) continue;
      const r = box(g, 0.13, 0.16, len, x, h + rise / 2, side * d / 4, beam); r.rotation.x = side * slope;
    }
  }
  const drop = box(g, 0.14, 0.16, len, w * 0.3, 1.5, 0.4, beam); drop.rotation.set(0.6, 0.5, 0);
  for (let k = 0; k < 5; k++) { const c = box(g, 0.5 + rand() * 0.5, 0.3, 0.4 + rand() * 0.4, (rand() - 0.3) * w * 0.6, base + 0.18, (rand() - 0.4) * d * 0.6, k % 2 ? soot : beam, false); c.rotation.set(rand() * 0.4, rand() * 3, 0); }
}

/**
 * 초등학교 본관(16단계부터 정문으로 들어간다): 두 층, 아래 벽돌 띠와 크림색 벽, 층 사이 띠, 남쪽 창 줄(깨지고 막힌 칸), 가운데
 * 현관(유리문·차양·돌계단)과 난간 위로 솟은 시계, 평지붕과 옥상 물탱크. 남쪽 0.6m는 계단 몫이다(SCHOOL_STEPS). 급식실 쪽문은 동쪽 끝
 * 아래층 칸에 닫힌 문을 그려 두고, 열면 뒤질 곳 그림(shedDoor)이 어두운 속과 젖힌 문짝으로 덮는다.
 */
export const SCHOOL_STEPS = 0.6;
export function school(root: T.Group, tx: BuildingTextures, s: Solid) {
  const w = (s.w ?? 26) - 0.2, d = (s.d ?? 10) - SCHOOL_STEPS - 0.1, h = s.h ?? 7.4, base = 0.4;
  const g = new T.Group(); g.position.z = -SCHOOL_STEPS / 2 + 0.05; root.add(g);
  const rand = seeded(Math.round(s.x * 13 + s.z * 7));
  const wall = mat('#cfc6ab', { map: tx.stucco, tile: [2.4, 2.4] }), trim = mat('#7d8f84', { roughness: 0.8 }), stone = mat('#8f8b81', { map: tx.concrete, tile: [1.5, 1.5] });
  const dark = mat('#2a2c2a', { roughness: 0.8 }), door = mat('#4a5a52', { map: tx.wood, tile: [1, 2.2] });
  box(g, w, h, d, 0, h / 2, 0, wall);
  box(g, w + 0.04, 1.3, d + 0.04, 0, 0.65, 0, brickOf(tx));
  const mid = h / 2 + 0.2;
  box(g, w + 0.1, 0.3, d + 0.1, 0, mid, 0, trim, false);
  // 평지붕 난간과 옥상(물탱크, 계단실, 환기구)
  for (const z of [-1, 1]) box(g, w + 0.16, 0.6, 0.25, 0, h + 0.3, z * (d / 2 - 0.05), stone);
  for (const x of [-1, 1]) box(g, 0.25, 0.6, d - 0.3, x * (w / 2 - 0.05), h + 0.3, 0, stone);
  box(g, w - 0.5, 0.06, d - 0.5, 0, h + 0.03, 0, mat('#5e5c56', { map: tx.roofing, tile: [3, 3], roughness: 1 }), false);
  box(g, 3.2, 2.1, 2.8, -w * 0.3, h + 1.05, -d * 0.18, wall); box(g, 3.4, 0.14, 3, -w * 0.3, h + 2.17, -d * 0.18, stone);
  cylinder(g, 0.9, 0.9, 1.5, w * 0.3, h + 1.05, -d * 0.2, mat('#6f8a94', { roughness: 0.6 }), 12);
  box(g, 1.2, 0.8, 1, w * 0.08, h + 0.45, d * 0.12, mat('#8d918b', { roughness: 0.6, metalness: 0.3 }));
  // 남쪽 창: 아홉 칸 두 층. 아래층 가운데는 현관, 오른쪽 여덟째 칸은 급식실 쪽문 자리.
  const bays = 9, step = w / bays, face = d / 2 + 0.01;
  const state = () => { const r = rand(); return r < 0.45 ? 'glass' : r < 0.8 ? 'broken' : 'boarded'; };
  for (let floor = 0; floor < 2; floor++) for (let i = 0; i < bays; i++) {
    if (floor === 0 && (i === 4 || i === 7)) continue;
    const u = new T.Group(); u.position.set(-w / 2 + (i + 0.5) * step, floor ? mid + 1.75 : 2.35, face); g.add(u);
    windowUnit(u, tx, state(), '#d9d5c6', 1.8, 1.5, false, rand);
  }
  for (let floor = 0; floor < 2; floor++) for (const z of [-d * 0.27, d * 0.2]) {
    const u = new T.Group(); u.position.set(w / 2 + 0.01, floor ? mid + 1.75 : 2.35, z); u.rotation.y = Math.PI / 2; g.add(u);
    windowUnit(u, tx, state(), '#d9d5c6', 1.6, 1.4, false, rand);
  }
  // 현관: 돌계단(남쪽 0.6m), 두 짝 유리문, 기둥 없는 차양, 위의 시계
  box(g, 4.4, 0.2, SCHOOL_STEPS, 0, 0.1, d / 2 + SCHOOL_STEPS / 2, stone); box(g, 3.8, 0.2, 0.3, 0, 0.3, d / 2 + 0.15, stone);
  box(g, 2.8, 2.5, 0.08, 0, base + 1.25, face + 0.02, dark, false);
  for (const sx of [-1.4, 0, 1.4]) box(g, 0.1, 2.5, 0.12, sx, base + 1.25, face + 0.04, trim, false);
  box(g, 2.9, 0.1, 0.12, 0, base + 2.5, face + 0.04, trim, false);
  box(g, 4.6, 0.22, 1.6, 0, base + 2.95, d / 2 + 0.7, trim);
  // 시계는 난간보다 솟은 가운데 벽에 단다(2층 창과 겹치지 않게).
  const cy = h + 0.55;
  box(g, 2.6, 1.8, 0.4, 0, cy, d / 2 - 0.18, wall); box(g, 2.8, 0.12, 0.5, 0, cy + 0.96, d / 2 - 0.18, stone);
  const ring = cylinder(g, 0.72, 0.72, 0.1, 0, cy, face + 0.03, trim, 16, false); ring.rotation.x = Math.PI / 2;
  const dial = cylinder(g, 0.6, 0.6, 0.12, 0, cy, face + 0.05, mat('#d8d2c0', { roughness: 0.6 }), 16, false); dial.rotation.x = Math.PI / 2;
  for (const [a, l] of [[0.9, 0.42], [-2, 0.28]] as const) { const hand = box(g, 0.05, l, 0.03, Math.sin(a) * l / 2, cy + Math.cos(a) * l / 2, face + 0.13, dark, false); hand.rotation.z = -a; }
  // 급식실 쪽문: 닫힌 문은 벽에 바짝(앞면 +0.03), 연 문의 어두운 속(+0.045~)이 그 앞을 덮는다.
  const dx = SCHOOL_DOOR_X;
  box(g, 1, 2.1, 0.06, dx, 1.05, d / 2, door, false);
  for (const sx of [-1, 1]) box(g, 0.18, 2.3, 0.12, dx + sx * 0.6, 1.15, d / 2 + 0.04, trim, false);
  box(g, 1.38, 0.2, 0.12, dx, 2.3, d / 2 + 0.04, trim, false);
}
/** 급식실 쪽문의 자리(본관 가운데에서 동쪽으로 잰 m). 뒤질 곳 n-school-door와 맞춘다. */
export const SCHOOL_DOOR_X = 8;

/** 버스 정류장: 뒷벽과 옆벽(때 낀 판), 기운 지붕, 긴 의자, 노선 표지 기둥. 앞은 남쪽(길 쪽)이다. */
export function busstop(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 4.4, d = s.d ?? 1.4, h = s.h ?? 2.5;
  const steel = mat('#5f6b70', { roughness: 0.55, metalness: 0.4 }), pane = mat('#8b9a99', { roughness: 0.35, metalness: 0.2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.09, h, 0.09, sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06), steel);
  for (const k of [-1, 0, 1]) if (k !== 1) box(g, w / 3 - 0.12, h * 0.62, 0.04, k * w / 3, h * 0.52, -d / 2 + 0.06, pane);
  box(g, 0.04, h * 0.62, d - 0.25, -w / 2 + 0.06, h * 0.52, 0, pane);
  const roof = box(g, w + 0.3, 0.1, d + 0.5, 0, h + 0.05, 0.1, mat('#3f5361', { roughness: 0.7 })); roof.rotation.x = 0.06;
  box(g, w * 0.62, 0.07, 0.42, -w * 0.08, 0.48, -d * 0.18, mat(PALETTE.wood[0], { map: tx.wood, tile: [0.6, 1.2] }));
  for (const sx of [-1, 1]) box(g, 0.07, 0.46, 0.36, -w * 0.08 + sx * w * 0.24, 0.23, -d * 0.18, steel, false);
  box(g, 0.9, 1.2, 0.05, w * 0.33, h * 0.55, -d / 2 + 0.07, mat('#c9b45a', { roughness: 0.8 }), false);
}

/** 놀이터와 운동장 기구: 0 미끄럼틀, 1 그네(한쪽 줄이 끊어졌다), 2 정글짐, 3 축구 골대(긴 쪽이 골문, 앞은 서쪽). */
export function playset(g: T.Group, s: Solid) {
  const w = s.w ?? 3, d = s.d ?? 1.6, h = s.h ?? 2.2, v = s.variant ?? 0;
  const red = mat('#94473a', { roughness: 0.6, metalness: 0.3 }), blue = mat('#46637a', { roughness: 0.6, metalness: 0.3 }), steel = mat('#8a8d86', { roughness: 0.5, metalness: 0.45 }), yellow = mat('#b7963f', { roughness: 0.6, metalness: 0.2 });
  const bar = (len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', m: T.Material, th = 0.07) => box(g, axis === 'x' ? len : th, axis === 'y' ? len : th, axis === 'z' ? len : th, x, y, z, m);
  if (v === 0) {
    // 서쪽 사다리와 발판, 동쪽으로 내려오는 미끄럼판
    const deck = h * 0.68, px = -w / 2 + 0.75;
    for (const sx of [-0.45, 0.45]) for (const sz of [-1, 1]) bar(sx < 0 ? h : deck, px + sx, (sx < 0 ? h : deck) / 2, sz * (d / 2 - 0.25), 'y', blue, 0.09);
    box(g, 1, 0.08, d - 0.45, px, deck, 0, yellow);
    for (let k = 1; k <= 4; k++) bar(d - 0.5, px - 0.5, k * deck / 4.6, 0, 'z', steel);
    for (const sz of [-1, 1]) bar(0.9, px, h - 0.05, sz * (d / 2 - 0.25), 'x', blue);
    const run = w - 1.35, slide = box(g, Math.hypot(run, deck - 0.25), 0.07, 0.75, px + 0.5 + run / 2, (deck + 0.25) / 2, 0, red); slide.rotation.z = -Math.atan2(deck - 0.25, run);
    for (const sz of [-1, 1]) { const lip = box(g, Math.hypot(run, deck - 0.25), 0.2, 0.05, px + 0.5 + run / 2, (deck + 0.25) / 2 + 0.08, sz * 0.38, red, false); lip.rotation.z = slide.rotation.z; }
  } else if (v === 1) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = bar(h * 1.05, sx * (w / 2 - 0.12), h / 2, sz * d * 0.24, 'y', blue, 0.09); leg.rotation.x = -sz * 0.34; }
    bar(w - 0.15, 0, h, 0, 'x', blue, 0.1);
    for (const sx of [-0.75, 0.75]) {
      const broken = sx > 0;
      for (const k of [-0.22, 0.22]) if (!broken || k < 0) bar(h - 0.55, sx + k, h - (h - 0.55) / 2, 0, 'y', steel, 0.025);
      const seat = box(g, 0.5, 0.05, 0.22, sx, broken ? 0.36 : 0.53, 0, mat('#33302b'), false); if (broken) { seat.rotation.z = -1.1; seat.position.x = sx - 0.12; }
    }
  } else if (v === 2) {
    const n = 3, sx = (w - 0.1) / (n - 1), sz = (d - 0.1) / (n - 1);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) bar(i === 1 && k === 1 ? h : h * 0.68, -w / 2 + 0.05 + i * sx, (i === 1 && k === 1 ? h : h * 0.68) / 2, -d / 2 + 0.05 + k * sz, 'y', yellow);
    for (const y of [h * 0.34, h * 0.66]) for (let i = 0; i < n; i++) { bar(w - 0.1, 0, y, -d / 2 + 0.05 + i * sz, 'x', i % 2 ? red : yellow); bar(d - 0.1, -w / 2 + 0.05 + i * sx, y, 0, 'z', i % 2 ? red : yellow); }
  } else {
    for (const k of [-1, 1]) { bar(h, -w / 2 + 0.08, h / 2, k * (d / 2 - 0.08), 'y', steel, 0.1); const back = bar(Math.hypot(h, w - 0.2), 0, h / 2, k * (d / 2 - 0.08), 'y', steel, 0.05); back.rotation.z = Math.atan2(w - 0.2, h); bar(w - 0.16, 0, 0.04, k * (d / 2 - 0.08), 'x', steel, 0.05); }
    bar(d - 0.16, -w / 2 + 0.08, h, 0, 'z', steel, 0.1); bar(d - 0.16, w / 2 - 0.1, 0.04, 0, 'z', steel, 0.05);
  }
}

/** 시신 수습 자루 셋: 짙은 방수천 자루를 나란히 눕히고 지퍼 줄과 꼬리표를 달았다. */
export function bodybags(g: T.Group, s: Solid) {
  const w = s.w ?? 3.4, d = s.d ?? 2.1, cloth = mat('#2c322f', { roughness: 0.75 }), line = mat('#6d726b', { roughness: 0.6 }), tag = mat('#cfc8b4', { roughness: 0.9 });
  for (let k = 0; k < 3; k++) {
    const b = new T.Group(); b.position.set((k - 1) * (w / 3), 0, (k - 1) * 0.03); b.rotation.y = (k - 1) * 0.06; g.add(b);
    const len = d - 0.35;
    const body = new T.Mesh(prism([[-0.38, 0], [0.38, 0], [0.3, 0.24], [0.1, 0.34], [-0.1, 0.34], [-0.3, 0.24]], len), cloth);
    body.castShadow = body.receiveShadow = true; b.add(body);
    box(b, 0.03, 0.02, len * 0.86, 0, 0.35, 0, line, false);
    box(b, 0.12, 0.02, 0.18, 0.14, 0.34, len * 0.36, tag, false);
  }
}

/**
 * 비상 무전기(37단계): 철제 탁자 위의 군용 무전기와 배터리 상자, 접이식 안테나. 앞(−x)에 눈금 창과 손잡이, 수화기가 있다.
 */
export function radioset(g: T.Group, s: Solid) {
  const w = s.w ?? 0.7, d = s.d ?? 1.1, olive = mat('#5b6547', { roughness: 0.7, metalness: 0.2 }), steel = mat('#6f7476', { roughness: 0.6, metalness: 0.45 }), dark = mat('#22251f', { roughness: 0.8 });
  const paint = mat('#d9a441', { roughness: 0.7 }), dial = mat('#9fd8a4', { roughness: 0.4, emissive: '#5fc47a', emissiveIntensity: 0.9 });
  box(g, w, 0.05, d, 0, 0.72, 0, steel);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, 0.7, 0.05, sx * (w / 2 - 0.05), 0.35, sz * (d / 2 - 0.05), steel, false);
  box(g, w * 0.85, 0.34, 0.42, 0, 0.17, -0.2, dark);
  box(g, w * 0.86, 0.05, 0.1, 0, 0.35, -0.2, paint, false);
  // 몸통, 눈금 창, 손잡이 셋, 위의 손잡이
  box(g, 0.44, 0.42, 0.66, 0.06, 0.955, -0.12, olive);
  box(g, 0.02, 0.13, 0.26, -0.165, 1.05, -0.24, dial, false);
  for (const z of [-0.02, 0.1]) box(g, 0.05, 0.08, 0.08, -0.18, 1.05, z, dark, false);
  box(g, 0.03, 0.12, 0.5, -0.165, 0.86, -0.12, dark, false);
  box(g, 0.06, 0.04, 0.4, 0.06, 1.2, -0.12, steel, false);
  // 수화기와 안테나
  const phone = box(g, 0.1, 0.07, 0.24, -0.08, 0.79, 0.38, dark, false); phone.rotation.y = 0.4;
  box(g, 0.03, 1.5, 0.03, 0.2, 1.9, 0.12, steel);
  for (const [y, l] of [[2.2, 0.5], [2.45, 0.34]]) box(g, 0.02, 0.02, l, 0.2, y, 0.12, steel, false);
}

/** 정적으로 그리는 북부 주거 외곽 물체(scene.ts의 buildSolid가 여기로 보낸다). */
export function suburbProp(g: T.Group, tx: BuildingTextures, s: Solid) {
  if (s.kind === 'ruin') ruin(g, tx, s);
  else if (s.kind === 'school') school(g, tx, s);
  else if (s.kind === 'busstop') busstop(g, tx, s);
  else if (s.kind === 'playset') playset(g, s);
  else if (s.kind === 'bodybags') bodybags(g, s);
  else if (s.kind === 'radioset') radioset(g, s);
}
