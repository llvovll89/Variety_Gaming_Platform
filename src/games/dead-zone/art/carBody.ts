import * as T from 'three';
import type { VehicleType } from '../vehicles';
import { box, cylinder, mat, PALETTE } from './kit';

/**
 * 차체(23단계). 탈 수 있는 차(vehicleArt.ts)와 버려진 차(props.ts)가 함께 쓴다. 앞이 +x, 바닥이 y = 0이다.
 *
 * 차체는 앞뒤로 늘어놓은 단면을 이어 짓는다(hull): 아래와 위가 좁고 허리선이 가장 넓어 옆면이 두 면으로 꺾이고, 앞뒤 끝은
 * 둥글게 오므라든다. 유리 칸은 위로 갈수록 좁아지고 기둥·지붕·창턱이 차체 색으로 감싼다. 바퀴집은 옆면의 어두운 반원이다.
 *
 * 재질은 결을 둘(칠한 철판 shiny, 고무·플라스틱 matte)로만 쓴다: 색이 달라도 결이 같으면 합칠 때 한 덩어리가 된다
 * (kit.mergeStatic의 tint). 그래서 부품을 늘려도 그리기 호출은 늘지 않는다.
 */
export const shiny = (color: string) => mat(color, { roughness: 0.5, metalness: 0.3 });
export const matte = (color: string) => mat(color, { roughness: 0.85 });
export const glassMat = () => mat(PALETTE.glass, { roughness: 0.15, metalness: 0.4 });

type P3 = [x: number, y: number, z: number];
/** 앞뒤 자리 하나의 단면: 자리, 아래·허리선·위 높이, 아래·허리선·위의 반폭. */
type Station = readonly [x: number, lo: number, belt: number, top: number, wLo: number, wBelt: number, wTop: number];

/** 단면(뒤 → 앞)을 이어 붙인 덩어리. 윗면은 가운데가 crown만큼 볼록하다. */
export function hull(stations: readonly Station[], crown = 0.025): T.BufferGeometry {
  const rings = stations.map(([x, lo, belt, top, a, b, c]): P3[] => [[x, lo, -a], [x, belt, -b], [x, top, -c], [x, top + crown, 0], [x, top, c], [x, belt, b], [x, lo, a]]);
  const pos: number[] = [], n = rings[0].length;
  for (let s = 0; s < rings.length - 1; s++) for (let i = 0; i < n; i++) {
    const a = rings[s][i], b = rings[s][(i + 1) % n], c = rings[s + 1][(i + 1) % n], d = rings[s + 1][i];
    pos.push(...a, ...c, ...d, ...a, ...b, ...c);
  }
  const first = rings[0], last = rings[rings.length - 1];
  for (let i = 1; i < n - 1; i++) pos.push(...first[0], ...first[i + 1], ...first[i], ...last[0], ...last[i], ...last[i + 1]);
  return solid(pos);
}
function solid(pos: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export function meshOf(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** 두 점을 잇는 막대(기둥·창살·이음선). t = 두께, w = 옆 두께. 양 끝은 다른 부품에 묻히므로 막지 않는다. */
export function post(parent: T.Object3D, a: P3, b: P3, t: number, material: T.Material, w = t) {
  const p = new T.Vector3(...a), d = new T.Vector3(...b).sub(p), len = d.length();
  const g = new T.BoxGeometry(len, t, w), m = meshOf(parent, g, material);
  g.setIndex(Array.from(g.index!.array).slice(12)); // 앞의 두 면(±x)이 끝이다.
  m.position.copy(p).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), d.divideScalar(len));
  return m;
}

export interface CarShape {
  hull: Station[];
  /** 유리 칸 옆모습: 앞 아래, 앞 위, 뒤 위, 뒤 아래(x, y)와 아래·위의 반폭. */
  cabin: [number, number][];
  cabinW: [number, number];
  roof: { x: number; len: number; y: number };
  /** 바닥 높이, 바퀴 반지름, 문 이음선 자리(x). */
  lift: number;
  r: number;
  seams: number[];
}
/** 차종마다의 기준 모양. [기준 길이, 기준 폭, 모양]. 다른 크기로 부르면 앞뒤·옆으로 늘인다. */
const SHAPES: Record<VehicleType, [L: number, W: number, CarShape]> = {
  // 세단: 낮고 긴 보닛, 비스듬한 앞뒤 유리, 짧은 트렁크.
  sedan: [4.4, 1.84, {
    hull: [[-2.2, 0.42, 0.62, 0.8, 0.72, 0.79, 0.68], [-2.06, 0.3, 0.63, 0.9, 0.8, 0.89, 0.77], [-1.3, 0.26, 0.65, 0.93, 0.84, 0.92, 0.82], [0.3, 0.26, 0.65, 0.92, 0.84, 0.92, 0.82], [1.2, 0.26, 0.64, 0.9, 0.84, 0.92, 0.8], [2.0, 0.3, 0.6, 0.81, 0.8, 0.88, 0.71], [2.2, 0.42, 0.56, 0.7, 0.7, 0.78, 0.6]],
    cabin: [[1.18, 0.89], [0.42, 1.35], [-0.95, 1.35], [-1.62, 0.92]], cabinW: [0.78, 0.6], roof: { x: -0.27, len: 1.46, y: 1.35 }, lift: 0.28, r: 0.34, seams: [0.98, -0.1, -1.08],
  }],
  // SUV: 높은 차체, 뒤까지 이어진 네모난 유리 칸.
  suv: [4.8, 1.96, {
    hull: [[-2.4, 0.52, 0.8, 1.05, 0.84, 0.92, 0.82], [-2.3, 0.42, 0.82, 1.12, 0.9, 0.98, 0.88], [0.9, 0.4, 0.82, 1.12, 0.9, 0.98, 0.88], [1.4, 0.4, 0.8, 1.1, 0.9, 0.98, 0.87], [2.22, 0.44, 0.76, 1.01, 0.87, 0.95, 0.81], [2.4, 0.52, 0.72, 0.9, 0.8, 0.87, 0.73]],
    cabin: [[1.4, 1.09], [0.86, 1.7], [-2.18, 1.7], [-2.34, 1.1]], cabinW: [0.86, 0.72], roof: { x: -0.66, len: 3.1, y: 1.7 }, lift: 0.42, r: 0.4, seams: [1.16, 0.12, -0.92],
  }],
  // 픽업트럭: 긴 보닛과 짧은 운전석, 뒤의 열린 짐칸(vehicleArt가 짓는다), 높은 바퀴.
  pickup: [5.4, 2, {
    hull: [[-2.7, 0.5, 0.8, 1.06, 0.88, 0.97, 0.96], [-2.62, 0.44, 0.82, 1.08, 0.92, 1, 0.99], [-0.3, 0.42, 0.82, 1.1, 0.92, 1, 0.97], [1.55, 0.42, 0.82, 1.11, 0.92, 1, 0.9], [2.5, 0.46, 0.78, 1.03, 0.9, 0.97, 0.84], [2.7, 0.54, 0.74, 0.92, 0.82, 0.89, 0.76]],
    cabin: [[1.56, 1.1], [1.02, 1.74], [-0.2, 1.74], [-0.3, 1.1]], cabinW: [0.88, 0.74], roof: { x: 0.41, len: 1.28, y: 1.74 }, lift: 0.44, r: 0.42, seams: [1.3, 0.1],
  }],
};
export function carShape(type: VehicleType, L: number, W: number): CarShape {
  const [l0, w0, s] = SHAPES[type], kx = L / l0, kz = W / w0;
  return {
    ...s, hull: s.hull.map(([x, a, b, c, d, e, f]): Station => [x * kx, a, b, c, d * kz, e * kz, f * kz]), cabin: s.cabin.map(([x, y]) => [x * kx, y]),
    cabinW: [s.cabinW[0] * kz, s.cabinW[1] * kz], roof: { x: s.roof.x * kx, len: s.roof.len * kx, y: s.roof.y }, seams: s.seams.map(x => x * kx),
  };
}

/** 옆면의 반폭: 앞뒤 자리 x, 높이 y. */
export function sideAt(stations: readonly Station[], x: number, y: number) {
  const n = Math.max(1, Math.min(stations.length - 1, stations.findIndex(q => q[0] >= x))), a = stations[n - 1], b = stations[n], u = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
  const [, lo, belt, top, wl, wb, wt] = a.map((v, i) => v + (b[i] - v) * u);
  return y <= belt ? wl + (wb - wl) * Math.max(0, (y - lo) / (belt - lo)) : wb + (wt - wb) * Math.min(1, (y - belt) / (top - belt));
}
/** 유리 칸의 반폭: 높이 y. */
export function cabinAt(s: CarShape, y: number) {
  const lo = s.cabin[0][1], hi = s.cabin[1][1];
  return s.cabinW[0] + (s.cabinW[1] - s.cabinW[0]) * Math.max(0, Math.min(1, (y - lo) / (hi - lo)));
}

/** 옆면에 붙은 어두운 바퀴집(반원)과, 있으면 그 테두리. */
export function archOn(body: T.Object3D, hullOf: readonly Station[], x: number, r: number, lip = false) {
  const R = r * 1.2;
  for (const sz of [-1, 1]) {
    const on = (g: T.BufferGeometry, off: number, color: string) => meshOf(body, (sz < 0 ? g.rotateY(Math.PI) : g).translate(x, r * 0.92, sz * (sideAt(hullOf, x, r * 1.2) + off)), matte(color));
    on(new T.CircleGeometry(R, 9, 0, Math.PI), 0.004, '#0d0e0d');
    if (lip) on(new T.RingGeometry(R - 0.01, R + 0.05, 9, 1, 0, Math.PI), 0.01, '#262725');
  }
}

/** 바퀴 하나: 타이어, 바깥쪽(out = ±1, z 방향)의 오목한 휠과 살 다섯. 축은 z다. 결이 하나라 합치면 메시 하나다. */
export function wheel(parent: T.Object3D, r: number, out: number, width = 0.25) {
  // 안쪽 면은 차체에 가려 그리지 않는다.
  meshOf(parent, new T.CylinderGeometry(r, r, width, 14, 1, true).rotateX(Math.PI / 2), matte(PALETTE.tire));
  const face = (g: T.BufferGeometry, off: number, color: string) => meshOf(parent, (out < 0 ? g.rotateY(Math.PI) : g).translate(0, 0, out * (width / 2 + off)), matte(color));
  face(new T.CircleGeometry(r, 14, Math.PI / 14), 0, PALETTE.tire);
  face(new T.CircleGeometry(r * 0.64, 10), 0.006, '#3b3c3a');
  for (let i = 0; i < 5; i++) face(new T.PlaneGeometry(r * 0.52, r * 0.17).translate(r * 0.31, 0, 0).rotateZ((i / 5) * Math.PI * 2), 0.014, '#8a8c87');
  face(new T.CircleGeometry(r * 0.18, 6), 0.02, '#6d6f6b');
}

/** 버려진 승용차의 차종(변형 3만 SUV). 트렁크를 여는 그림(loot.ts)도 이것을 본다: 뒤질 곳의 paint가 차의 변형이다. */
export const parkedType = (variant: number): VehicleType => (variant === 3 ? 'suv' : 'sedan');

export interface CarOptions {
  type: VehicleType;
  L: number;
  W: number;
  paint: T.Material;
  glass: T.Material;
  head: T.Material;
  tail: T.Material;
  /** 앞뒤 바퀴 자리(x). 바퀴집을 여기에 둔다. */
  axles: [number, number];
  /** 그리지 않을 등(부서진 차): 앞 오른쪽. */
  lampOut?: boolean;
}
/** 바퀴를 뺀 차 한 대를 body에 짓는다. 유리 칸은 갈아 끼우도록 돌려준다. */
export function buildCar(body: T.Object3D, o: CarOptions): { glass: T.Mesh; shape: CarShape } {
  const s = carShape(o.type, o.L, o.W), { paint } = o, h = o.L / 2, trim = matte('#262725'), metal = shiny('#4a4b48'), seam = matte('#191a19'), high = o.type !== 'sedan';
  meshOf(body, hull(s.hull), paint);

  // 유리 칸: 위로 갈수록 좁은 사다리꼴 덩어리.
  const [fb, ft, bt, bb] = s.cabin, [wb, wt] = s.cabinW;
  const corner = (p: [number, number], w: number, sz: number): P3 => [p[0], p[1], sz * w];
  const q = (a: P3, b: P3, c: P3, d: P3) => [...a, ...b, ...c, ...a, ...c, ...d];
  const L = [fb, ft, bt, bb].map((p, i) => corner(p, i === 1 || i === 2 ? wt : wb, 1)), R = [fb, ft, bt, bb].map((p, i) => corner(p, i === 1 || i === 2 ? wt : wb, -1));
  const glass = meshOf(body, solid([...q(L[0], L[1], L[2], L[3]), ...q(R[3], R[2], R[1], R[0]), ...q(R[0], R[1], L[1], L[0]), ...q(L[3], L[2], R[2], R[3]), ...q(L[1], R[1], R[2], L[2])]), o.glass);
  // 지붕, 네 귀의 기둥, 문 사이 기둥, 창턱.
  const y = s.roof.y;
  meshOf(body, hull([[bt[0] - 0.07, y - 0.03, y - 0.01, y + 0.02, wt - 0.03, wt + 0.01, wt - 0.08], [bt[0] + 0.1, y - 0.03, y, y + 0.045, wt + 0.01, wt + 0.03, wt - 0.05], [ft[0] - 0.12, y - 0.03, y, y + 0.045, wt + 0.01, wt + 0.03, wt - 0.05], [ft[0] + 0.07, y - 0.03, y - 0.01, y + 0.015, wt - 0.03, wt + 0.01, wt - 0.08]], 0.02), paint);
  for (const side of [L, R]) {
    const out = Math.sign(side[0][2]) * 0.012, up = (p: P3): P3 => [p[0], p[1], p[2] + out];
    post(body, up(side[0]), up(side[1]), 0.07, paint, 0.05);
    post(body, up(side[3]), up(side[2]), o.type === 'sedan' ? 0.13 : 0.1, paint, 0.05);
    post(body, up(side[0]), up(side[3]), 0.045, trim, 0.05);
    for (const x of s.seams.slice(1)) if (x < ft[0] - 0.1 && x > bt[0] + 0.1) post(body, [x, fb[1], out * 1 + Math.sign(out) * wb], [x, y, out + Math.sign(out) * wt], 0.075, paint, 0.04);
  }
  // 옆면: 문 이음선·손잡이, 문턱의 어두운 띠, 뒷거울.
  for (const sz of [-1, 1]) {
    const on = (x: number, yy: number, off = 0.002): P3 => [x, yy, sz * (sideAt(s.hull, x, yy) + off)];
    const belt = 0.64 + (high ? 0.18 : 0), top = fb[1] - 0.02;
    for (const x of s.seams) { post(body, on(x, s.lift + 0.1), on(x, belt), 0.016, seam, 0.012); post(body, on(x, belt), on(x, top), 0.016, seam, 0.012); }
    for (const x of s.seams.slice(1)) post(body, on(x + 0.09, belt + 0.12, 0.014), on(x + 0.24, belt + 0.12, 0.014), 0.028, metal, 0.02);
    post(body, on(-h * 0.8, s.lift + 0.05), on(h * 0.8, s.lift + 0.05), 0.09, trim, 0.03);
    const mz = sz * (wb + 0.1);
    box(body, 0.07, 0.11, 0.17, fb[0] - 0.3, fb[1] + 0.12, mz + sz * 0.02, paint);
    box(body, 0.012, 0.085, 0.14, fb[0] - 0.34, fb[1] + 0.12, mz + sz * 0.02, metal);
  }
  for (const x of o.axles) archOn(body, s.hull, x, s.r, high);
  // 앞: 범퍼, 라디에이터 그릴, 번호판, 등. 뒤: 범퍼, 번호판, 등, 배기관.
  const by = s.lift + 0.13, w = o.W / 2, bump = (end: number): Station[] => { const a: Station = [end * (h - 0.16), by - 0.09, by, by + 0.08, w * 0.93, w * 0.99, w * 0.95], b: Station = [end * (h + 0.09), by - 0.07, by, by + 0.06, w * 0.78, w * 0.84, w * 0.8]; return end > 0 ? [a, b] : [b, a]; };
  for (const end of [-1, 1]) meshOf(body, hull(bump(end), 0), trim);
  const nose = s.hull[s.hull.length - 1], tailEnd = s.hull[0], ly = (nose[2] + nose[3]) / 2 + 0.005, lh = Math.max(0.11, nose[3] - nose[2] - 0.02);
  box(body, 0.05, lh + 0.05, nose[5] * 1.0, h - 0.004, ly - 0.02, 0, matte('#141514'));
  for (const k of [-0.25, 0.25]) box(body, 0.06, 0.016, nose[5] * 0.96, h, ly - 0.02 + k * lh, 0, metal);
  box(body, 0.02, 0.1, 0.42, h + 0.1, by, 0, matte('#a8a698'));
  box(body, 0.02, 0.1, 0.42, -h - 0.1, by + 0.01, 0, matte('#a8a698'));
  for (const sz of [-1, 1]) {
    if (!(o.lampOut && sz > 0)) box(body, 0.07, lh, 0.3, h - 0.015, ly, sz * (nose[5] - 0.17), o.head);
    const ty = high ? tailEnd[2] + 0.1 : (tailEnd[2] + tailEnd[3]) / 2 + 0.01;
    box(body, 0.06, high ? 0.26 : 0.13, high ? 0.13 : 0.32, -h - 0.005, ty, sz * (tailEnd[5] - (high ? 0.09 : 0.18)), o.tail);
  }
  const pipe = cylinder(body, 0.035, 0.035, 0.24, -h - 0.02, s.lift - 0.02, w - 0.35, metal, 6);
  pipe.rotation.z = Math.PI / 2;
  // 보닛의 이음선과 앞유리 닦개.
  for (const sz of [-1, 1]) {
    post(body, [fb[0] + 0.04, fb[1] + 0.012, sz * wb * 0.8], [h - 0.24, s.hull[s.hull.length - 2][3] + 0.012, sz * wb * 0.74], 0.014, seam);
    post(body, [fb[0] - 0.02, fb[1] + 0.05, sz * wb * 0.1], [fb[0] - 0.13, fb[1] + 0.12, sz * wb * 0.62], 0.016, seam);
  }
  return { glass, shape: s };
}

/** 경찰차의 것: 문짝의 검은 띠, 지붕 경광등(꺼졌다), 앞 범퍼 보호대. */
export function policeKit(body: T.Object3D, roof: CarShape['roof'], W: number, h: number, lift: number) {
  const black = matte('#1f2224'), y = roof.y + 0.11;
  for (const sz of [-1, 1]) {
    box(body, h * 0.92, 0.3, 0.02, 0, lift + 0.33, sz * (W / 2 - 0.004), black);
    box(body, 0.34, 0.09, 0.025, 0.35, lift + 0.35, sz * (W / 2 - 0.002), matte('#b59a45'));
    box(body, 0.24, 0.11, W * 0.27, roof.x, y + 0.03, sz * W * 0.155, shiny(sz < 0 ? '#7a1f1c' : '#1f3a78'));
    box(body, 0.06, 0.36, 0.06, h + 0.13, lift + 0.2, sz * W * 0.22, black);
  }
  box(body, 0.28, 0.05, W * 0.62, roof.x, y - 0.03, 0, black);
  for (const dy of [0.08, 0.34]) box(body, 0.06, 0.06, W * 0.56, h + 0.14, lift + dy, 0, black);
}
