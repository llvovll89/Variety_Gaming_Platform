import * as T from 'three';
import { seeded, type Solid } from '../world';
import type { BuildingTextures } from './buildings';
import { archOn, buildCar, glassMat, hull, matte, meshOf, parkedType, policeKit, post, shiny, sideAt, wheel } from './carBody';
import { box, cylinder, mat, PALETTE, prism } from './kit';

/**
 * 버려진 차. 옆모습 다각형을 밀어내 만든다(앞이 +x). 몸통, 유리 칸, 지붕, 범퍼, 등, 바퀴(휠),
 * 녹 자국. 변형에 따라 바람 빠진 바퀴로 기울거나, 유리가 깨졌거나, 문이 열렸거나, 앞이 찌그러졌다.
 * 긴 쪽이 w면 x 방향, d면 z 방향으로 놓이고 rot은 앞뒤, skew는 비스듬히 선 각도다.
 */
export function vehicle(g: T.Group, s: Solid) {
  const kind = s.kind as 'car' | 'van' | 'bus';
  const w = s.w ?? 2, d = s.d ?? 4.3, v = s.variant ?? 0;
  const body = new T.Group();
  g.add(body);
  const L = Math.max(w, d), W = Math.min(w, d), h = L / 2;
  body.rotation.y = (w > d ? 0 : Math.PI / 2) + (Math.cos(s.rot ?? 0) < 0 ? Math.PI : 0) + (s.skew ?? 0);
  const broken = v % 3 === 1, crashed = v === 4, flat = v % 2 === 1;
  const glass = broken ? matte(PALETTE.interior) : glassMat(), lamp = matte('#cfc9b6'), tail = matte('#6b2521'), rust = matte(PALETTE.rust);
  const axles: [number, number] = kind === 'bus' ? [-h + 1.9, h - 2.2] : [-h + 0.88, h - 0.86];
  const r = kind === 'car' ? 0.34 : kind === 'van' ? 0.37 : 0.46;
  if (kind === 'car') parkedCar(body, { v, L, W, h, glass, lamp, tail, axles, crashed });
  else if (kind === 'van') van(body, { v, L, W, h, glass, lamp, tail, axles, r });
  else bus(body, { L, W, h, glass, lamp, tail, axles, r });
  // 녹 자국: 문턱 위와 휀더.
  if (kind !== 'bus') for (const sz of [-1, 1]) box(body, L * 0.34, 0.11, 0.02, -L * 0.1, 0.4, sz * (W / 2 - (kind === 'car' ? 0.05 : 0.03)), rust);
  // 바퀴. 바람 빠진 바퀴(변형 홀수)는 차를 한쪽으로 기울인다.
  axles.forEach((x, i) => {
    for (const sz of [-1, 1]) {
      const low = flat && i === 0 && sz === 1, spin = new T.Group();
      spin.position.set(x, low ? r * 0.78 : r, sz * (W / 2 - (kind === 'bus' ? 0.16 : 0.13)));
      if (low) spin.scale.y = 0.78; else spin.rotation.z = (x * 7 + sz) % 6;
      wheel(spin, r, sz, kind === 'bus' ? 0.3 : 0.25);
      body.add(spin);
    }
  });
  if (flat) body.rotation.x = 0.045;
}

interface Wreck { v: number; L: number; W: number; h: number; glass: T.Material; lamp: T.Material; tail: T.Material; axles: [number, number] }

/** 버려진 승용차: 탈 수 있는 차와 같은 차체. 변형 3은 SUV, 4는 앞이 찌그러졌고, 5는 경찰차다. 짝수는 앞문이 열렸다. */
function parkedCar(body: T.Group, { v, L, W, h, glass, lamp, tail, axles, crashed }: Wreck & { crashed: boolean }) {
  const paint = shiny(PALETTE.car[v % 6]), { shape } = buildCar(body, { type: parkedType(v), L, W, paint, glass, head: lamp, tail, axles, lampOut: crashed });
  if (v === 5) policeKit(body, shape.roof, W, h, shape.lift);
  if (v % 2 === 0) {
    const door = new T.Group(), top = shape.cabin[0][1], len = shape.seams[0] - shape.seams[1];
    door.position.set(shape.seams[0], 0, W / 2 - 0.06);
    door.rotation.y = 0.75;
    box(door, len, top - shape.lift - 0.08, 0.06, -len / 2, (top + shape.lift) / 2 + 0.03, 0, paint);
    post(door, [-0.12, top, 0], [-0.42, top + 0.38, -0.03], 0.045, paint);
    post(door, [-0.42, top + 0.38, -0.03], [-len, top + 0.38, -0.03], 0.045, paint);
    post(door, [-len + 0.02, top + 0.38, -0.03], [-len + 0.02, top, 0], 0.045, paint);
    box(door, len * 0.7, 0.2, 0.03, -len / 2, shape.lift + 0.32, -0.04, matte('#2a2b29'));
    body.add(door);
    // 문이 열린 자리: 어두운 차 안과 앞자리.
    box(body, len * 0.94, top - shape.lift - 0.12, 0.02, (shape.seams[0] + shape.seams[1]) / 2, (top + shape.lift) / 2 + 0.02, W / 2 - 0.022, matte(PALETTE.interior));
  }
  if (crashed) {
    const x = shape.cabin[0][0] + 0.12, len = h - x - 0.3, hood = box(body, len, 0.045, W - 0.42, x + (len / 2) * Math.cos(0.42), shape.cabin[0][1] + 0.03 + (len / 2) * Math.sin(0.42), 0, paint);
    hood.rotation.z = 0.42;
    box(body, len * 0.8, 0.05, W - 0.6, x + len * 0.5, shape.cabin[0][1] - 0.01, 0, matte('#1a1b19'));
    // 등이 떨어져 나간 자리.
    box(body, 0.05, 0.13, 0.3, h - 0.02, 0.63, W * 0.27, matte('#141514'));
    box(body, 0.03, 0.09, 0.26, h + 0.02, 0.61, W * 0.25, matte(PALETTE.rust)).rotation.x = 0.35;
  }
}

/** 승합차. 변형 1은 구급차, 2는 캠핑카(10단계: 뒷문 뒤질 곳의 색과 같은 칠). */
function van(body: T.Group, { v, L, W, h, glass, lamp, tail, axles, r }: Wreck & { r: number }) {
  const ambulance = v === 1, camper = v === 2, paint = shiny(ambulance ? PALETTE.car[6] : camper ? PALETTE.car[8] : PALETTE.car[v % 6]), w = W / 2, trim = matte('#262725'), seam = matte('#191a19');
  const shell: Parameters<typeof hull>[0] = [[-h, 0.4, 1.0, 1.96, w * 0.88, w * 0.96, w * 0.82], [-h + 0.1, 0.34, 1.0, 2.05, w * 0.93, w, w * 0.87], [h - 1.45, 0.34, 1.0, 2.07, w * 0.93, w, w * 0.87], [h - 1.25, 0.34, 1.0, 2.0, w * 0.93, w, w * 0.86], [h - 0.6, 0.34, 0.9, 1.22, w * 0.92, w * 0.99, w * 0.86], [h - 0.12, 0.38, 0.78, 1.06, w * 0.88, w * 0.95, w * 0.8], [h, 0.46, 0.72, 0.94, w * 0.8, w * 0.87, w * 0.72]];
  meshOf(body, hull(shell), paint);
  // 앞유리, 앞문의 창, 닦개.
  const pane = (a: number, b: number, lo: number, hi: number, m: T.Material, out = 0.006) => { for (const sz of [-1, 1]) { const za = sideAt(shell, a, lo) + out, zb = sideAt(shell, a, hi) + out, p = box(body, b - a, Math.hypot(hi - lo, za - zb), 0.02, (a + b) / 2, (lo + hi) / 2, sz * (za + zb) / 2, m); p.rotation.x = sz * -Math.atan2(za - zb, hi - lo); } };
  const front = box(body, 0.03, 0.88, W * 0.74, h - 0.92, 1.63, 0, glass);
  front.rotation.z = Math.atan2(0.65, 0.78);
  pane(h - 1.95, h - 1.35, 1.2, 1.82, glass);
  for (const sz of [-1, 1]) {
    for (const x of [h - 1.22, h - 2.02, -h + 1.35]) for (const [a, b] of [[0.46, 0.98], [1.0, 1.88]]) post(body, [x, a, sz * (sideAt(shell, x, a) + 0.002)], [x, b, sz * (sideAt(shell, x, b) + 0.002)], 0.018, seam, 0.012);
    post(body, [-h + 0.2, 1.12, sz * (sideAt(shell, 0, 1.12) + 0.01)], [h - 2.1, 1.12, sz * (sideAt(shell, 0, 1.12) + 0.01)], 0.03, trim, 0.02);
    post(body, [-h * 0.9, 0.4, sz * (sideAt(shell, 0, 0.4) + 0.002)], [h * 0.88, 0.4, sz * (sideAt(shell, 0, 0.4) + 0.002)], 0.09, trim, 0.03);
    box(body, 0.08, 0.24, 0.16, h - 1.12, 1.36, sz * (w + 0.1), trim);
    box(body, 0.07, 0.17, 0.26, h - 0.02, 0.83, sz * w * 0.66, lamp);
    box(body, 0.05, 0.34, 0.12, -h - 0.005, 1.08, sz * w * 0.86, tail);
    // 뒷문 둘과 그 창.
    box(body, 0.03, 0.46, W * 0.27, -h - 0.002, 1.6, sz * W * 0.17, glass);
    box(body, 0.03, 0.09, 0.03, -h - 0.01, 1.1, sz * 0.06, trim);
  }
  box(body, 0.012, 1.4, 0.016, -h - 0.002, 1.15, 0, seam);
  box(body, 0.05, 0.22, W * 0.46, h - 0.01, 0.8, 0, matte('#141514'));
  for (const end of [-1, 1]) { box(body, 0.16, 0.19, W * 0.92, end * (h + 0.02), 0.43, 0, trim); box(body, 0.02, 0.1, 0.42, end * (h + 0.11), 0.45, 0, matte('#a8a698')); }
  for (const x of axles) archOn(body, shell, x, r);
  if (ambulance) {
    // 구급차(10단계): 옆면 붉은 띠와 십자, 지붕 경광등(꺼졌다).
    const red = matte('#8c2f26');
    pane(-h + 0.15, h - 2.05, 1.16, 1.34, red, 0.012);
    pane(-L * 0.23, -L * 0.23 + 0.5, 1.56, 1.7, red, 0.014);
    pane(-L * 0.23 + 0.18, -L * 0.23 + 0.32, 1.38, 1.88, red, 0.014);
    box(body, 0.3, 0.12, W * 0.66, h - 1.75, 2.15, 0, shiny('#7a1f1c'));
    box(body, 0.32, 0.04, W * 0.7, h - 1.75, 2.09, 0, trim);
    box(body, 0.7, 0.14, 0.6, -h + 1.1, 2.13, 0, matte('#a9a699'));
  } else if (camper) {
    // 캠핑카(10단계): 들어 올린 지붕 칸, 옆 창 줄, 접힌 차양.
    meshOf(body, hull([[-h + 0.35, 2.03, 2.1, 2.3, w * 0.72, w * 0.74, w * 0.62], [-h + 0.5, 2.03, 2.12, 2.42, w * 0.76, w * 0.78, w * 0.66], [h - 2.1, 2.03, 2.12, 2.42, w * 0.76, w * 0.78, w * 0.66], [h - 1.7, 2.03, 2.08, 2.2, w * 0.7, w * 0.72, w * 0.6]]), matte('#5a5346'));
    for (let i = 0; i < 3; i++) pane(-h + 0.55 + i * 0.85, -h + 1.2 + i * 0.85, 1.36, 1.76, glassMat(), 0.01);
    const roll = cylinder(body, 0.09, 0.09, L * 0.5, -L * 0.12, 1.98, w * 0.98, matte('#8c7a58'), 8);
    roll.rotation.z = Math.PI / 2;
  } else {
    // 짐차: 지붕의 짐받이와 사다리.
    for (const z of [-0.5, 0.5]) box(body, L * 0.52, 0.05, 0.05, -L * 0.14, 2.17, z, trim);
    for (const x of [-h + 0.5, -L * 0.14, h - 2]) box(body, 0.05, 0.09, 1.2, x, 2.12, 0, trim);
    for (const z of [0.08, 0.42]) box(body, L * 0.48, 0.05, 0.05, -L * 0.13, 2.23, z, matte('#8f8a76'));
    for (let i = 0; i < 6; i++) box(body, 0.04, 0.04, 0.34, -L * 0.13 + (i - 2.5) * L * 0.08, 2.23, 0.25, matte('#8f8a76'));
  }
}

/** 노란 버스: 창 줄, 옆의 검은 띠 셋, 앞의 접이문, 지붕의 비상 탈출구. */
function bus(body: T.Group, { L, W, h, glass, lamp, tail, axles, r }: Omit<Wreck, 'v'> & { r: number }) {
  const w = W / 2, paint = shiny('#a48e52'), trim = matte('#262725'), inside = matte(PALETTE.interior);
  const shell: Parameters<typeof hull>[0] = [[-h, 0.5, 1.3, 2.6, w * 0.92, w * 0.96, w * 0.84], [-h + 0.12, 0.42, 1.3, 2.75, w * 0.96, w, w * 0.88], [h - 0.3, 0.42, 1.3, 2.75, w * 0.96, w, w * 0.88], [h - 0.06, 0.44, 1.3, 2.55, w * 0.93, w * 0.97, w * 0.84], [h, 0.5, 1.2, 1.4, w * 0.88, w * 0.92, w * 0.86]];
  meshOf(body, hull(shell, 0.06), paint);
  const on = (x: number, y: number, sz: number, out = 0.005): [number, number, number] => [x, y, sz * (sideAt(shell, x, y) + out)];
  for (const sz of [-1, 1]) {
    for (const y of [0.62, 1.05, 1.38]) post(body, on(-h + 0.15, y, sz), on(h - 0.35, y, sz), 0.05, trim, 0.02);
    const n = 8, step = (L - 2.6) / n, tilt = Math.atan2(sideAt(shell, 0, 1.56) - sideAt(shell, 0, 2.28), 0.72);
    for (let i = 0; i < n; i++) {
      const x = -h + 0.75 + (i + 0.5) * step, pane = box(body, step - 0.14, 0.72, 0.03, x, 1.92, sz * (sideAt(shell, x, 1.92) + 0.002), (i * 3 + (sz > 0 ? 1 : 0)) % 4 === 0 ? inside : glass);
      pane.rotation.x = -sz * tilt;
      box(body, step - 0.14, 0.025, 0.04, x, 1.95, sz * (sideAt(shell, x, 1.95) + 0.004), trim).rotation.x = -sz * tilt;
    }
    box(body, 0.06, 0.22, 0.3, h - 0.005, 0.82, sz * w * 0.7, lamp);
    box(body, 0.06, 0.2, 0.2, -h - 0.005, 0.95, sz * w * 0.78, tail);
    for (const end of [-1, 1]) box(body, 0.05, 0.13, 0.22, end * (h - 0.05), 2.6, sz * w * 0.6, shiny(end > 0 ? '#8a6a2a' : '#7a2a22'));
    box(body, 0.06, 0.34, 0.2, h + 0.12, 1.75, sz * (w + 0.06), trim);
    post(body, [h - 0.05, 1.7, sz * w * 0.92], [h + 0.1, 1.72, sz * (w + 0.02)], 0.03, trim);
  }
  box(body, 0.03, 0.95, W * 0.76, h - 0.02, 1.96, 0, glass).rotation.z = 0.05;
  box(body, 0.04, 0.96, 0.05, h + 0.002, 1.96, 0, paint);
  box(body, 0.03, 0.66, W * 0.6, -h - 0.002, 2.0, 0, inside);
  // 앞의 접이문(오른쪽 앞바퀴 앞).
  for (const x of [h - 0.58, h - 0.98]) box(body, 0.36, 1.7, 0.02, x, 1.32, w * 0.985, glass);
  box(body, 0.05, 0.4, W * 0.42, h - 0.002, 0.82, 0, matte('#141514'));
  for (const end of [-1, 1]) box(body, 0.2, 0.24, W * 0.96, end * (h + 0.02), 0.52, 0, trim);
  for (const x of [-L * 0.24, L * 0.14]) box(body, 0.8, 0.08, 0.7, x, 2.83, 0, matte('#8a784a'));
  for (const x of axles) archOn(body, shell, x, r);
}

/**
 * 나무 울타리: 굵은 기둥(2.4m마다), 안쪽 가로대 둘, 폭이 조금씩 다른 판자. 판자는 몇 장 빠지거나
 * 부러졌다. 변형 1은 망가진 구간: 칸 몇 개가 바깥으로 기울었고 떨어진 판자가 바닥에 있다.
 */
export function fence(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 1, d = s.d ?? 1, along = w >= d, len = Math.max(w, d);
  const damaged = (s.variant ?? 0) === 1;
  const rand = seeded(Math.round(len * 31 + s.x * 7 + s.z * 3));
  const woods = PALETTE.wood.map(c => mat(c, { map: tx.wood, tile: [0.8, 1.6] }));
  const post = mat('#5c4b3a', { map: tx.wood, tile: [0.6, 1.6] });
  const bays = Math.max(1, Math.round(len / 2.4)), bay = len / bays;
  for (let b = 0; b < bays; b++) {
    const t0 = -len / 2 + b * bay;
    const panel = new T.Group();
    // 칸의 왼쪽 아래 모서리를 축으로 기울인다.
    panel.position.set(along ? t0 : 0, 0, along ? 0 : t0);
    g.add(panel);
    const leaning = damaged && rand() < 0.35;
    if (leaning) { const lean = (rand() < 0.5 ? -1 : 1) * (0.18 + rand() * 0.2); if (along) panel.rotation.x = lean; else panel.rotation.z = lean; }
    const at = (t: number, y: number, side: number): [number, number, number] => along ? [t, y, side] : [side, y, t];
    // 기둥(맨 앞 칸만 시작 기둥을 하나 더)
    for (const t of b === 0 ? [0, bay] : [bay]) {
      const ph = 1.65 + rand() * 0.1;
      box(panel, 0.13, ph, 0.13, ...at(t, ph / 2, 0), post);
      box(panel, 0.17, 0.05, 0.17, ...at(t, ph + 0.02, 0), post, false);
    }
    // 가로대(안쪽 면)
    for (const y of [0.35, 1.25]) box(panel, along ? bay : 0.06, 0.1, along ? 0.06 : bay, ...at(bay / 2, y, -0.08), woods[1], false);
    // 판자
    for (let t = 0.12; t < bay - 0.08;) {
      const pw = 0.12 + rand() * 0.05;
      const missing = rand() < (damaged ? 0.22 : 0.08);
      if (!missing) {
        const broken = rand() < (damaged ? 0.18 : 0.06);
        const ph = broken ? 0.5 + rand() * 0.5 : 1.42 + rand() * 0.1;
        const plank = box(panel, along ? pw : 0.035, ph, along ? 0.035 : pw, ...at(t + pw / 2, 0.06 + ph / 2, 0.02), woods[Math.floor(rand() * 3)], false);
        plank.rotation[along ? 'z' : 'x'] = (rand() - 0.5) * 0.06;
      } else if (damaged && rand() < 0.3) {
        // 떨어진 판자: 울타리 밑에 비스듬히 누웠다.
        const fallen = box(g, along ? 1.3 : 0.14, 0.035, along ? 0.14 : 1.3, ...(along ? [t0 + t, 0.03, 0.45] : [0.45, 0.03, t0 + t]) as [number, number, number], woods[0], false);
        fallen.rotation.y = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.4);
      }
      t += pw + 0.025;
    }
  }
}

/** 블록 담. 변형 1·2는 +x·-x 끝이 무너져 계단처럼 깨졌다. */
export function wall(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 1, d = s.d ?? 0.5, h = s.h ?? 1.4, v = s.variant ?? 0;
  const block = mat('#a29d90', { map: tx.concrete, tile: [0.8, 0.4] });
  const brokenEnd = v === 1 ? 1 : v === 2 ? -1 : 0;
  const cut = brokenEnd ? 1.4 : 0;
  box(g, w - cut, h, d, -brokenEnd * cut / 2, h / 2, 0, block);
  box(g, w - cut + 0.08, 0.1, d + 0.1, -brokenEnd * cut / 2, h + 0.05, 0, mat('#8a867b', { map: tx.concrete, tile: [1.5, 1.5] }));
  if (brokenEnd) {
    // 끝 1.4m: 높이가 들쭉날쭉한 블록 기둥
    const rand = seeded(Math.round(s.x * 13));
    for (let k = 0; k < 4; k++) {
      const x = brokenEnd * (w / 2 - cut + 0.175 + k * 0.35), hh = h * (0.85 - k * 0.2) * (0.8 + rand() * 0.3);
      box(g, 0.34, hh, d, x, hh / 2, 0, block);
    }
  }
}

/** 콘크리트 방벽(저지 방벽): 아래가 넓은 단면 + 바랜 빨강·흰 줄무늬. */
export function barrier(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 3, d = s.d ?? 0.7, along = w >= d, len = Math.max(w, d);
  const shape = prism([[-0.32, 0], [0.32, 0], [0.12, 0.25], [0.1, 0.82], [-0.1, 0.82], [-0.12, 0.25]], len);
  meshOf(g, shape, mat(PALETTE.concrete, { map: tx.concrete, tile: [1.5, 1.5] })).rotation.y = along ? Math.PI / 2 : 0;
  for (let k = -1; k <= 1; k += 2) {
    const stripe = box(g, along ? 0.5 : 0.24, 0.16, along ? 0.24 : 0.5, along ? k * len / 4 : 0, 0.62, along ? 0 : k * len / 4, mat('#9c4636'), false);
    stripe.castShadow = false;
  }
}

/** 큰 쓰레기통: 녹슨 철함, 뚜껑 하나는 열려 젖혀졌다. */
export function dumpster(g: T.Group, s: Solid) {
  const w = s.w ?? 2.6, d = s.d ?? 1.6;
  const green = mat('#3f5747', { roughness: 0.7, metalness: 0.25 });
  box(g, w, 1.25, d, 0, 0.72, 0, green);
  box(g, w * 0.48, 0.07, d + 0.06, -w / 4, 1.38, 0, mat('#2f4135', { roughness: 0.7, metalness: 0.2 }));
  const lid = box(g, w * 0.48, 0.07, d + 0.06, w / 4, 1.7, -d / 2 - 0.1, mat('#2f4135', { roughness: 0.7, metalness: 0.2 }));
  lid.rotation.x = -1.2;
  box(g, w + 0.02, 0.3, 0.02, 0, 0.35, d / 2 + 0.005, mat(PALETTE.rust, { roughness: 0.95 }), false);
  for (const sx of [-1, 1]) cylinder(g, 0.1, 0.1, 0.12, sx * (w / 2 - 0.2), 0.06, d / 2 - 0.2, mat(PALETTE.tire), 8, false);
}

/** 나무 상자: 판자 결이 보이는 상자와 테두리. 변형 1은 옆판이 부서졌다. */
export function crate(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 1, d = s.d ?? 1, v = s.variant ?? 0, h = w * 0.8;
  const wood = mat(PALETTE.wood[v % 3], { map: tx.wood, tile: [0.6, 0.6] });
  box(g, w, h, d, 0, h / 2, 0, wood);
  const rim = mat('#4f4130', { map: tx.wood, tile: [0.6, 0.6] });
  for (const y of [0.05, h - 0.05]) box(g, w + 0.04, 0.1, d + 0.04, 0, y, 0, rim, false);
  const brace = box(g, 0.08, h * 1.25, 0.03, 0, h / 2, d / 2 + 0.02, rim, false); brace.rotation.z = 0.68;
  if (v === 1) box(g, w * 0.5, h * 0.4, 0.05, w * 0.15, h * 0.4, d / 2 + 0.01, mat(PALETTE.interior), false);
}

export function sandbags(g: T.Group, s: Solid) {
  const w = s.w ?? 2.6;
  const rand = seeded(Math.round(s.x * 11));
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 4 - row; k++) {
      const bag = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), mat(rand() < 0.5 ? PALETTE.sand : '#8a7d60'));
      bag.scale.set(0.75, 0.32, 0.5);
      bag.position.set(-w / 2 + 0.45 + k * 0.6 + row * 0.3, 0.17 + row * 0.3, (rand() - 0.5) * 0.06);
      bag.rotation.y = (rand() - 0.5) * 0.2;
      bag.castShadow = bag.receiveShadow = true; g.add(bag);
    }
}

export function barrel(g: T.Group, s: Solid) {
  const r = s.r ?? 0.45, v = s.variant ?? 0;
  cylinder(g, r, r, 1.1, 0, 0.55, 0, mat(v ? '#40584a' : '#7d3f26', { roughness: 0.6, metalness: 0.3 }), 12);
  for (const y of [0.3, 0.8]) cylinder(g, r + 0.02, r + 0.02, 0.05, 0, y, 0, mat(PALETTE.rust, { roughness: 0.6, metalness: 0.4 }), 12, false);
  cylinder(g, r - 0.02, r - 0.02, 0.02, 0, 1.11, 0, mat('#3a3330'), 12, false);
}

/** 나무 전봇대: 가로 완목, 애자, 변압기 통, 가로등 팔. */
export function pole(g: T.Group, s: Solid) {
  const h = s.h ?? 7;
  const wood = mat('#5a4a3b', { roughness: 0.95 });
  cylinder(g, 0.11, 0.16, h, 0, h / 2, 0, wood, 8);
  box(g, 1.8, 0.12, 0.12, 0, h - 0.5, 0, wood);
  for (const x of [-0.75, 0, 0.75]) cylinder(g, 0.05, 0.05, 0.16, x, h - 0.36, 0, mat('#8d8f88'), 6, false);
  cylinder(g, 0.24, 0.24, 0.65, 0.3, h - 1.4, 0, mat('#7a7d78', { metalness: 0.4, roughness: 0.6 }), 10);
  const arm = box(g, 1.7, 0.08, 0.08, -0.85, h - 1.9, 0, mat(PALETTE.steel, { roughness: 0.6, metalness: 0.4 }), false); arm.rotation.z = 0.08;
  box(g, 0.5, 0.12, 0.26, -1.65, h - 1.92, 0, mat('#2b2e30'), false);
}

/** 쓰러진 나무: 누운 줄기, 뽑힌 뿌리, 꺾인 가지. 충돌 상자(w·d) 방향으로 눕는다. */
export function log(g: T.Group, s: Solid) {
  const w = s.w ?? 5, d = s.d ?? 0.7, along = w >= d, len = Math.max(w, d), r = Math.min(w, d) / 2;
  const bark = mat('#4f4234', { roughness: 0.95 });
  const trunk = cylinder(g, r * 0.7, r, len, 0, r, 0, bark, 9);
  trunk.rotation.set(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0);
  // 뿌리판(굵은 쪽 끝, 흙이 묻었다)
  const root = cylinder(g, r * 2.1, r * 1.6, 0.4, along ? -len / 2 : 0, r * 1.5, along ? 0 : -len / 2, mat('#4a3f33', { roughness: 1 }), 9);
  root.rotation.set(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0);
  const rand = seeded(Math.round(s.x * 5 + s.z));
  for (let k = 0; k < 4; k++) {
    const t = -len / 4 + k * len / 5;
    const branch = cylinder(g, 0.04, 0.08, 1.2 + rand(), along ? t : (rand() - 0.5) * 0.2, r + 0.4, along ? (rand() - 0.5) * 0.2 : t, bark, 5);
    branch.rotation.set(along ? (rand() - 0.5) * 1.6 : 0.7, 0, along ? 0.7 : (rand() - 0.5) * 1.6);
  }
}

/** 나무 팔레트 더미(변형 0) 또는 쌓아 둔 각목·합판(변형 1). */
export function pallet(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 1.2, d = s.d ?? 1.2, h = s.h ?? 1, v = s.variant ?? 0;
  const rand = seeded(Math.round(s.x * 9 + s.z));
  const wood = (k: number) => mat(PALETTE.wood[k % 3], { map: tx.wood, tile: [0.6, 1.2] });
  if (v === 0) {
    const layers = Math.round(h / 0.16);
    for (let k = 0; k < layers; k++) {
      const y = k * 0.16;
      for (const z of [-d / 2 + 0.06, 0, d / 2 - 0.06]) box(g, w, 0.08, 0.1, (rand() - 0.5) * 0.06, y + 0.04, z, wood(k), false);
      for (let x = -w / 2 + 0.07; x < w / 2; x += w / 5) box(g, 0.11, 0.025, d, x, y + 0.095, 0, wood(k + 1), false);
    }
  } else {
    // 각목: 길게 겹쳐 쌓고 위에 합판 두 장
    const along = w >= d, len = Math.max(w, d), wid = Math.min(w, d);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 5; k++) {
      const off = -wid / 2 + 0.11 + k * (wid - 0.22) / 4;
      box(g, along ? len : 0.12, 0.12, along ? 0.12 : len, along ? (rand() - 0.5) * 0.2 : off, 0.07 + row * 0.13, along ? off : (rand() - 0.5) * 0.2, wood(row + k));
    }
    const ply = box(g, along ? len * 0.9 : wid, 0.04, along ? wid : len * 0.9, 0.1, 0.6, 0, mat('#a38f6c', { map: tx.wood, tile: [1.2, 1.2] }));
    ply.rotation.y = 0.05;
  }
}

/** 콘크리트 잔해 더미: 크고 작은 덩어리와 튀어나온 철근. */
export function rubble(g: T.Group, s: Solid) {
  const r = s.r ?? 1, rand = seeded(Math.round(s.x * 17 + s.z * 5));
  for (let k = 0; k < 9; k++) {
    const a = rand() * Math.PI * 2, dist = rand() * r * 0.75, size = 0.25 + rand() * 0.35;
    const chunk = new T.Mesh(new T.DodecahedronGeometry(size, 0), mat(rand() < 0.5 ? '#9b978c' : '#85817a'));
    chunk.position.set(Math.cos(a) * dist, size * 0.6 + (k < 3 ? 0.25 : 0), Math.sin(a) * dist);
    chunk.scale.set(1, 0.65, 0.9); chunk.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    chunk.castShadow = chunk.receiveShadow = true; g.add(chunk);
  }
  for (let k = 0; k < 3; k++) {
    const bar = cylinder(g, 0.02, 0.02, 1 + rand() * 0.6, (rand() - 0.5) * r, 0.6, (rand() - 0.5) * r, mat(PALETTE.rust, { metalness: 0.5, roughness: 0.6 }), 4, false);
    bar.rotation.set((rand() - 0.5) * 1.2, 0, (rand() - 0.5) * 1.2);
  }
}

/** 길가 쓰레기통. 변형 1은 쓰러졌다(뚜껑이 옆에 굴러 있다). */
export function bin(g: T.Group, s: Solid) {
  const r = s.r ?? 0.32, fallen = (s.variant ?? 0) === 1;
  const color = mat('#56605a', { roughness: 0.6, metalness: 0.3 });
  const can = cylinder(g, r, r * 0.88, 0.95, 0, fallen ? r * 0.92 : 0.48, 0, color, 10);
  if (fallen) can.rotation.z = Math.PI / 2;
  const lid = cylinder(g, r + 0.03, r + 0.03, 0.06, fallen ? 0.9 : 0, fallen ? 0.03 : 0.98, fallen ? 0.4 : 0, mat('#46504a', { roughness: 0.6, metalness: 0.3 }), 10);
  if (fallen) lid.rotation.x = 0.1;
}

/** 장작더미: 쪼갠 통나무를 쌓고 양끝을 말뚝으로 막았다. */
export function woodpile(g: T.Group, s: Solid) {
  const w = s.w ?? 1.1, d = s.d ?? 2.6, h = s.h ?? 1.2, along = w >= d, len = Math.max(w, d), deep = Math.min(w, d);
  const rand = seeded(Math.round(s.z * 7));
  for (let row = 0; row < Math.round(h / 0.2); row++)
    for (let k = 0; k < Math.round(len / 0.24); k++) {
      const t = -len / 2 + 0.12 + k * 0.24 + (row % 2) * 0.06;
      if (t > len / 2 - 0.1) continue;
      const logPiece = cylinder(g, 0.1, 0.11, deep, along ? t : 0, 0.11 + row * 0.2, along ? 0 : t, mat(rand() < 0.5 ? '#6e5a42' : '#7c6549', { roughness: 0.95 }), 6, row > 2);
      logPiece.rotation.set(along ? Math.PI / 2 : 0, 0, along ? 0 : Math.PI / 2);
    }
  for (const end of [-1, 1]) box(g, along ? 0.08 : deep + 0.1, h + 0.2, along ? deep + 0.1 : 0.08, along ? end * len / 2 : 0, (h + 0.2) / 2, along ? 0 : end * len / 2, mat('#4f4234'));
}

/**
 * 쉘터 간이침대(7단계): 쇠파이프 다리 위에 올리브색 천을 팽팽히 건 야전 침대. 머리맡(북쪽, −z)에 베개, 발치에
 * 접은 담요, 바닥에 빈 물병 하나. 긴 쪽이 z(d)다. 잘 때 생존자가 이 위(높이 0.45)에 눕는다.
 */
export function cot(g: T.Group, s: Solid) {
  const w = s.w ?? 0.95, d = s.d ?? 2.1, top = 0.42;
  const metal = mat('#55574f', { roughness: 0.55, metalness: 0.45 });
  const canvas = mat('#5d6447', { roughness: 0.95 });
  // 다리: 양 끝의 X자 대신 굵은 다리 넷과 옆 막대 둘.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(g, 0.025, 0.025, top, sx * (w / 2 - 0.06), top / 2, sz * (d / 2 - 0.08), metal, 6, false);
  for (const sx of [-1, 1]) cylinder(g, 0.03, 0.03, d - 0.05, sx * (w / 2 - 0.06), top, 0, metal, 6, false).rotation.x = Math.PI / 2;
  // 천(가운데가 조금 처진다)
  box(g, w - 0.12, 0.05, d - 0.12, 0, top - 0.02, 0, canvas);
  // 베개와 접은 담요
  box(g, w - 0.3, 0.1, 0.36, 0, top + 0.07, -d / 2 + 0.3, mat('#b8b2a0', { roughness: 0.95 }));
  box(g, w - 0.18, 0.12, 0.5, 0, top + 0.08, d / 2 - 0.4, mat('#7a5a43', { roughness: 0.95 }));
  box(g, w - 0.16, 0.02, 0.16, 0, top + 0.15, d / 2 - 0.4, mat('#9a7a5a', { roughness: 0.95 }), false);
  // 발치 바닥의 물병
  cylinder(g, 0.05, 0.05, 0.22, w / 2 + 0.12, 0.11, d / 2 - 0.2, mat('#7f9aa3', { roughness: 0.3 }), 8, false);
}
