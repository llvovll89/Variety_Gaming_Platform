import * as T from 'three';
import { facilityLook, isFacility } from '../facilities';
import type { TurretView } from '../guard';
import { footprint, SHELTER_AREA, STRUCTURES, type Structure, type StructureKind } from '../shelter';
import type { BuildingTextures } from './buildings';
import { box, cylinder, mat, mergeStatic, PALETTE } from './kit';

/**
 * 쉘터 구조물의 그림(6단계). 기획 7.2(낡은 판자·녹슨 철판·모래주머니, 살아남은 사람이 손으로 덧댄 결)에
 * 맞춰 열두 가지를 따로 짓는다(17단계: 작업대와, 작업대에서 만든 못·가시 바리케이드·깡통 줄. 18단계: 빗물 수집기·텃밭·발전기). 상자 하나가 아니라 기둥·가로대·판자·철판·볼트를 하나씩 놓고 재질별로 합친다.
 *
 * 좌표: 구조물 가운데가 원점, 길이는 x(−w/2~w/2), 깊이는 z, 바깥(좀비가 오는 쪽으로 놓을 면)이 +z다.
 * rot만큼 90°씩 돌린다. 내구도에 따라 세 단계(멀쩡·상함·많이 상함)와 잔해로 다시 짓는다: 판자가 빠지고
 * 기울고, 철판이 떨어진다. 단계가 바뀔 때만 다시 지으므로(구조물마다 많아야 네 번) 비용이 작다.
 *
 * 함께 그리는 것: 짓기 미리보기(초록·빨강 반투명), 바닥의 발자리 테두리, 쉘터 구역 점선(건설 모드),
 * 상한 구조물 위의 내구도 막대, 출입문 문짝(플레이어가 다가가면 열린다).
 */

type Tier = 0 | 1 | 2 | 3;

/** 내구도 단계: 0 멀쩡(⅔ 이상), 1 상함, 2 많이 상함(⅓ 미만), 3 잔해. */
export function tierOf(s: Structure): Tier {
  if (s.hp <= 0) return 3;
  const k = s.hp / STRUCTURES[s.kind].maxHp;
  return k >= 0.67 ? 0 : k >= 0.34 ? 1 : 2;
}

/** 같은 구조물은 늘 같은 모양으로(다시 지어도 판자 결이 그대로). */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Kit {
  rand: () => number;
  tier: Tier;
  /** 시설의 모습(18단계, facilities.ts의 facilityLook): 찬 물, 자란 정도, 도는지. */
  look: number;
  woods: T.Material[];
  post: T.Material;
  dark: T.Material;
  steel: T.Material;
  rust: T.Material;
}

/** 판자가 빠졌는가, 기울었는가(상한 단계일수록 많이). */
function wear(k: Kit): 'ok' | 'tilt' | 'gone' {
  const miss = [0, 0.14, 0.32, 1][k.tier], tilt = [0, 0.2, 0.3, 0][k.tier];
  const r = k.rand();
  return r < miss ? 'gone' : r < miss + tilt ? 'tilt' : 'ok';
}

/** 모래주머니 하나(눌린 공). */
function sandbag(g: T.Object3D, x: number, y: number, z: number, rot: number, color: string) {
  const bag = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), mat(color, { roughness: 1 }));
  bag.scale.set(0.5, 0.2, 0.3);
  bag.position.set(x, y, z);
  bag.rotation.y = rot;
  bag.castShadow = bag.receiveShadow = true;
  g.add(bag);
}

/** 바닥에 흩어진 부러진 판자(잔해·상한 단계). */
function debris(g: T.Object3D, k: Kit, w: number, d: number, n: number) {
  for (let i = 0; i < n; i++) {
    const len = 0.4 + k.rand() * 0.9;
    const p = box(g, len, 0.05, 0.14 + k.rand() * 0.06, (k.rand() - 0.5) * w, 0.03 + (i % 3) * 0.045, (k.rand() - 0.5) * d, k.woods[i % 3], false);
    p.rotation.set((k.rand() - 0.5) * 0.25, k.rand() * Math.PI, (k.rand() - 0.5) * 0.2);
  }
}

/** 나무 울타리: 기둥 셋, 가로대 둘, 끝을 뾰족하게 깎은 판자, 안쪽의 빗장 받침. */
function fence(g: T.Group, k: Kit) {
  const L = STRUCTURES.fence.w;
  if (k.tier === 3) {
    for (const x of [-1.12, 0, 1.12]) box(g, 0.14, 0.3 + k.rand() * 0.4, 0.14, x, 0.25, 0, k.post);
    debris(g, k, L, 1.2, 9);
    return;
  }
  for (const x of [-1.12, 0, 1.12]) {
    box(g, 0.14, 1.78, 0.14, x, 0.89, -0.02, k.post);
    box(g, 0.18, 0.05, 0.18, x, 1.8, -0.02, k.post, false);
  }
  for (const y of [0.38, 1.3]) box(g, L, 0.09, 0.06, 0, y, -0.08, k.woods[1], false);
  // 판자: 너비와 높이가 조금씩 다르고 사이가 벌어졌다. 끝은 45° 돌린 작은 판으로 뾰족하게.
  for (let x = -L / 2 + 0.1; x < L / 2 - 0.08;) {
    const pw = 0.15 + k.rand() * 0.05, ph = 1.42 + k.rand() * 0.2, wood = k.woods[Math.floor(k.rand() * 3)];
    const state = wear(k);
    if (state !== 'gone') {
      const plank = new T.Group();
      plank.position.set(x + pw / 2, 0.06, 0.03);
      if (state === 'tilt') plank.rotation.z = (k.rand() < 0.5 ? -1 : 1) * (0.1 + k.rand() * 0.18);
      g.add(plank);
      const h = state === 'tilt' && k.rand() < 0.5 ? ph * 0.62 : ph;
      box(plank, pw, h, 0.035, 0, h / 2, 0, wood);
      if (h === ph) box(plank, pw * 0.7, pw * 0.7, 0.035, 0, h, 0, wood, false).rotation.z = Math.PI / 4;
    }
    x += pw + 0.03 + k.rand() * 0.03;
  }
  // 안쪽 빗장 받침(기둥 사이 대각선)과 못 박은 자리.
  for (const s of [-1, 1]) {
    const brace = box(g, 1.32, 0.08, 0.05, s * 0.56, 0.84, -0.13, k.woods[2], false);
    brace.rotation.z = s * 0.72;
  }
  for (const x of [-1.12, 0, 1.12]) for (const y of [0.38, 1.3]) box(g, 0.03, 0.03, 0.02, x, y, 0.07, k.steel, false);
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.6, k.tier * 2);
}

/** 강화 바리케이드: A자 받침 둘, 가로 각목, 덧댄 철판(색이 다른 셋), 볼트, 앞의 모래주머니, 비스듬한 말뚝. */
function barricade(g: T.Group, k: Kit) {
  const L = STRUCTURES.barricade.w;
  const sheets = [mat(PALETTE.rust, { roughness: 0.85, metalness: 0.35 }), mat('#6f7069', { roughness: 0.6, metalness: 0.55 }), mat('#4f5b55', { roughness: 0.7, metalness: 0.4 })];
  if (k.tier === 3) {
    for (let i = 0; i < 3; i++) {
      const s = box(g, 0.8, 0.04, 0.9, -0.8 + i * 0.8 + (k.rand() - 0.5) * 0.3, 0.05 + i * 0.03, (k.rand() - 0.5) * 0.5, sheets[i]);
      s.rotation.set((k.rand() - 0.5) * 0.3, k.rand() * 1.2, (k.rand() - 0.5) * 0.2);
    }
    for (let i = 0; i < 4; i++) sandbag(g, -0.9 + i * 0.6, 0.12, 0.2, (k.rand() - 0.5) * 0.5, i % 2 ? PALETTE.sand : '#8a7d60');
    debris(g, k, L, 0.8, 5);
    return;
  }
  // A자 받침: 앞뒤로 벌린 다리 둘과 위 가로대.
  for (const x of [-0.9, 0.9]) {
    for (const s of [-1, 1]) {
      const leg = box(g, 0.12, 1.62, 0.12, x, 0.76, s * 0.14 - 0.04, k.post);
      leg.rotation.x = s * 0.3;
    }
    box(g, 0.14, 0.12, 0.5, x, 0.45, -0.04, k.woods[0], false);
  }
  for (const y of [0.42, 1.12]) box(g, L, 0.14, 0.12, 0, y, 0.06, k.woods[1]);
  // 철판: 조금씩 겹치고 비뚤다. 골(세로 줄)과 모서리 볼트.
  const ys = [0.85, 0.82, 0.88];
  for (let i = 0; i < 3; i++) {
    const state = wear(k);
    if (state === 'gone') continue;
    const sh = new T.Group();
    sh.position.set(-0.8 + i * 0.8, ys[i], 0.17);
    sh.rotation.z = (k.rand() - 0.5) * 0.07 + (state === 'tilt' ? (k.rand() < 0.5 ? -0.28 : 0.28) : 0);
    g.add(sh);
    box(sh, 0.86, 1.06, 0.03, 0, 0, 0, sheets[i]);
    for (let r = -3; r <= 3; r++) box(sh, 0.035, 1.04, 0.02, r * 0.11, 0, 0.022, sheets[i], false);
    for (const [bx, by] of [[-0.37, 0.45], [0.37, 0.45], [-0.37, -0.45], [0.37, -0.45]]) box(sh, 0.04, 0.04, 0.03, bx, by, 0.03, k.dark, false);
  }
  // 앞쪽 아래 모래주머니 두 줄.
  for (let i = 0; i < 4; i++) sandbag(g, -0.9 + i * 0.6, 0.12, 0.2, (k.rand() - 0.5) * 0.2, i % 2 ? PALETTE.sand : '#8a7d60');
  for (let i = 0; i < 3; i++) sandbag(g, -0.6 + i * 0.6, 0.33, 0.18, (k.rand() - 0.5) * 0.2, i % 2 ? '#8a7d60' : PALETTE.sand);
  // 위로 비스듬히 내민 말뚝(끝이 뾰족하다).
  for (const x of [-0.75, 0, 0.75]) {
    if (k.tier >= 2 && k.rand() < 0.5) continue;
    const stake = cylinder(g, 0.0, 0.05, 0.9, x, 1.38, 0.2, k.post, 6);
    stake.rotation.x = 0.9;
  }
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.5, k.tier * 2);
}

/** 출입문: 문기둥 둘과 위 들보는 붙박이, 문짝(세로 판자·Z자 띠·경첩 철판·손잡이)은 따로 돌린다. */
function gate(g: T.Group, k: Kit): T.Group | null {
  const L = STRUCTURES.gate.w;
  if (k.tier === 3) {
    for (const x of [-1.13, 1.13]) box(g, 0.2, 0.7 + k.rand() * 0.6, 0.2, x, 0.5, 0, k.post);
    debris(g, k, L, 1.2, 10);
    box(g, 0.6, 0.04, 0.08, 0.3, 0.04, 0.4, k.rust, false).rotation.y = 0.8;
    return null;
  }
  for (const x of [-1.13, 1.13]) {
    box(g, 0.2, 2.32, 0.2, x, 1.16, 0, k.post);
    box(g, 0.26, 0.06, 0.26, x, 2.34, 0, k.post, false);
  }
  box(g, L + 0.1, 0.16, 0.18, 0, 2.2, 0, k.woods[0]);
  // 문짝: 왼쪽 기둥 안쪽(x = −1.02)이 경첩 축. 안에서 +x로 2.04m.
  const pivot = new T.Group();
  pivot.position.set(-1.02, 0, 0);
  const leaf = new T.Group();
  pivot.add(leaf);
  const W = 2.04, H = 1.86;
  if (k.tier >= 1) pivot.rotation.z = -0.02 * k.tier;
  for (let i = 0, x = 0.02; i < 9; i++) {
    const pw = W / 9 - 0.015, state = i === 0 || i === 8 ? 'ok' : wear(k);
    if (state !== 'gone') {
      const h = state === 'tilt' ? H * (0.6 + k.rand() * 0.2) : H - (i % 2) * 0.05;
      box(leaf, pw, h, 0.05, x + pw / 2, 0.1 + h / 2, 0, k.woods[i % 3]);
    }
    x += pw + 0.015;
  }
  // 안쪽(−z) 띠 둘과 Z자 대각선: 문짝이 처지지 않게.
  for (const y of [0.42, 1.62]) box(leaf, W - 0.06, 0.14, 0.05, W / 2, y, -0.05, k.woods[1], false);
  const diag = box(leaf, 1.62, 0.12, 0.05, W / 2, 1.02, -0.05, k.woods[1], false);
  diag.rotation.z = 0.62;
  // 바깥(+z) 경첩 철판, 아래 녹슨 발판 철판, 손잡이와 걸쇠.
  for (const y of [0.42, 1.62]) box(leaf, 0.62, 0.07, 0.02, 0.3, y, 0.04, k.steel, false);
  box(leaf, W - 0.1, 0.26, 0.02, W / 2, 0.25, 0.04, k.rust, false);
  box(leaf, 0.05, 0.24, 0.05, W - 0.18, 1.0, 0.07, k.steel, false);
  box(leaf, 0.22, 0.05, 0.03, W - 0.08, 1.12, 0.05, k.dark, false);
  g.add(pivot);
  if (k.tier >= 1) debris(g, k, L * 0.7, 0.7, k.tier * 2);
  return pivot;
}

/** 창고: 깔판 위의 판자 함, 모서리 기둥, 두 짝 문과 자물쇠, 골함석 지붕, 한쪽에 씌운 방수포, 칠한 표시. */
function storage(g: T.Group, k: Kit) {
  const { w: L, d: D } = STRUCTURES.storage;
  const tarp = mat('#4e5a5c', { roughness: 0.95 }), roof = mat('#6a6c64', { roughness: 0.6, metalness: 0.5 });
  if (k.tier === 3) {
    box(g, L * 0.9, 0.12, D * 0.9, 0, 0.06, 0, k.woods[0]);
    debris(g, k, L, D, 10);
    const r = box(g, L * 0.7, 0.04, D * 0.8, 0.2, 0.3, 0, roof);
    r.rotation.set(0.25, 0.3, 0.2);
    const t = box(g, L * 0.5, 0.03, D * 0.6, -0.5, 0.2, 0.1, tarp, false);
    t.rotation.set(-0.15, -0.4, 0.1);
    return;
  }
  // 깔판과 받침목.
  box(g, L, 0.1, D, 0, 0.13, 0, k.woods[0]);
  for (const z of [-D / 2 + 0.1, 0, D / 2 - 0.1]) box(g, L, 0.08, 0.1, 0, 0.04, z, k.dark, false);
  // 모서리 기둥.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, 1.62, 0.1, sx * (L / 2 - 0.05), 1.0, sz * (D / 2 - 0.05), k.post);
  // 뒤·옆 벽: 가로 판자를 쌓았다.
  for (let i = 0; i < 7; i++) {
    const y = 0.3 + i * 0.2, wd = k.woods[(i + 1) % 3];
    if (wear(k) !== 'gone') box(g, L - 0.1, 0.18, 0.035, 0, y, -D / 2 + 0.03, wd);
    for (const sx of [-1, 1]) if (wear(k) !== 'gone') box(g, 0.035, 0.18, D - 0.1, sx * (L / 2 - 0.03), y, 0, wd);
  }
  // 앞문 두 짝: 세로 판자, Z자 띠, 가운데 걸쇠와 자물쇠. 많이 상하면 한 짝이 처진다.
  for (const s of [-1, 1]) {
    const door = new T.Group();
    door.position.set(s * (L / 2 - 0.06), 0.2, D / 2 - 0.02);
    if (k.tier === 2 && s === 1) door.rotation.y = 0.35;
    g.add(door);
    const dw = L / 2 - 0.08;
    for (let i = 0; i < 5; i++) {
      if (wear(k) === 'gone') continue;
      box(door, dw / 5 - 0.012, 1.38, 0.04, -s * (dw / 10 + i * dw / 5), 0.7, 0, k.woods[(i + (s > 0 ? 1 : 0)) % 3]);
    }
    for (const y of [0.25, 1.15]) box(door, dw, 0.12, 0.03, -s * dw / 2, y, 0.035, k.woods[1], false);
    const z = box(door, dw * 1.12, 0.1, 0.03, -s * dw / 2, 0.7, 0.035, k.woods[1], false);
    z.rotation.z = s * 0.72;
  }
  box(g, 0.3, 0.05, 0.03, 0, 1.0, D / 2 + 0.04, k.steel, false);
  box(g, 0.08, 0.1, 0.05, 0.02, 0.93, D / 2 + 0.06, mat('#8a7a3a', { roughness: 0.4, metalness: 0.6 }), false);
  // 칠한 표시(흰 페인트 줄 둘): 보급품을 모은 곳.
  box(g, 0.5, 0.06, 0.005, -0.5, 1.45, D / 2 + 0.005, mat('#cfc8b4', { roughness: 1 }), false);
  box(g, 0.32, 0.06, 0.005, -0.59, 1.33, D / 2 + 0.005, mat('#cfc8b4', { roughness: 1 }), false);
  // 골함석 지붕(뒤로 기울어 물이 빠진다)과 골.
  const lid = new T.Group();
  lid.position.set(0, 1.84, 0);
  lid.rotation.x = -0.1;
  if (k.tier === 2) lid.rotation.z = 0.08;
  g.add(lid);
  box(lid, L + 0.2, 0.04, D + 0.3, 0, 0, 0, roof);
  for (let i = -5; i <= 5; i++) box(lid, 0.04, 0.03, D + 0.3, i * (L / 11), 0.03, 0, roof, false);
  // 방수포: 지붕 한쪽 끝을 덮고 옆으로 늘어졌다.
  const tp = box(lid, 0.9, 0.03, D + 0.35, L / 2 - 0.3, 0.06, 0, tarp, false);
  tp.rotation.z = -0.05;
  const hang = box(g, 0.03, 0.8, D * 0.9, L / 2 + 0.08, 1.45, 0, tarp, false);
  hang.rotation.z = 0.08;
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.4, k.tier * 2);
}

/** 감시탑: 주춧돌 위 네 기둥, 엇갈린 버팀대, 판자 발판, 난간과 덧댄 철판, 앞쪽 사다리, 모서리의 깃발. */
function watchtower(g: T.Group, k: Kit) {
  const { w: L, perch = 3.1 } = STRUCTURES.watchtower;
  const leg = 1.0, flag = mat('#8c3a2e', { roughness: 0.95 }), stone = mat(PALETTE.foundation, { roughness: 1 });
  if (k.tier === 3) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(g, 0.36, 0.18, 0.36, sx * leg, 0.09, sz * leg, stone);
      const h = 0.5 + k.rand() * 0.8;
      const stump = box(g, 0.16, h, 0.16, sx * leg, h / 2 + 0.1, sz * leg, k.post);
      stump.rotation.z = (k.rand() - 0.5) * 0.3;
    }
    debris(g, k, L, L, 14);
    const lad = box(g, 0.6, 0.06, 2.4, 0.5, 0.06, 0.3, k.woods[1], false);
    lad.rotation.y = 0.5;
    return;
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(g, 0.36, 0.18, 0.36, sx * leg, 0.09, sz * leg, stone);
    box(g, 0.16, perch + 1.05, 0.16, sx * leg, (perch + 1.05) / 2 + 0.1, sz * leg, k.post);
  }
  // 버팀대: 네 면에 X자로(사다리 쪽 +z 면은 아래 절반만 비운다).
  const span = leg * 2, rise = perch - 0.5, diag = Math.hypot(span, rise), ang = Math.atan2(rise, span);
  for (const [axis, side] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]] as const) {
    for (const s of [-1, 1]) {
      if (axis === 'z' && side === 1 && s === 1) continue;
      if (k.tier >= 1 && k.rand() < 0.2 * k.tier) continue;
      const b = box(g, diag, 0.1, 0.06, 0, 0.3 + rise / 2, 0, k.woods[2], false);
      if (axis === 'z') { b.position.z = side * (leg + 0.1); b.rotation.z = s * ang; }
      else { b.position.x = side * (leg + 0.1); b.rotation.y = Math.PI / 2; b.rotation.x = s * ang; }
    }
  }
  // 발판: 장선 위에 판자를 깔았다.
  for (const x of [-leg, 0, leg]) box(g, 0.12, 0.14, L, x, perch - 0.12, 0, k.woods[0], false);
  for (let i = 0; i < 10; i++) {
    const state = k.tier >= 2 && k.rand() < 0.15 ? 'gone' : 'ok';
    if (state === 'gone') continue;
    box(g, L, 0.06, L / 10 - 0.015, 0, perch, -L / 2 + (i + 0.5) * (L / 10), k.woods[i % 3]);
  }
  // 난간: 위 가로대, 세 면의 판자 가림막(사다리 쪽 가운데는 열렸다), 바깥에 덧댄 철판.
  const top = perch + 1.0;
  for (const s of [-1, 1]) {
    box(g, L, 0.08, 0.08, 0, top, s * (leg + 0.06), k.woods[1], false);
    box(g, 0.08, 0.08, L, s * (leg + 0.06), top, 0, k.woods[1], false);
  }
  for (const [x, z, w, d] of [[0, -leg - 0.08, L - 0.1, 0.04], [-leg - 0.08, 0, 0.04, L - 0.1], [leg + 0.08, 0, 0.04, L - 0.1], [-leg * 0.7, leg + 0.08, 0.7, 0.04], [leg * 0.7, leg + 0.08, 0.7, 0.04]]) {
    if (k.tier >= 1 && k.rand() < 0.15 * k.tier) continue;
    box(g, w, 0.5, d, x, perch + 0.35, z, k.woods[Math.floor(k.rand() * 3)]);
  }
  box(g, 0.9, 0.55, 0.03, -0.3, perch + 0.38, -leg - 0.12, k.rust, false);
  box(g, 0.03, 0.5, 0.8, leg + 0.12, perch + 0.36, 0.4, mat('#6f7069', { roughness: 0.6, metalness: 0.5 }), false);
  // 앞쪽 사다리(위가 탑 쪽으로 기울었다).
  const ladder = new T.Group();
  ladder.position.set(0, 0, leg + 0.15);
  ladder.rotation.x = -0.1;
  g.add(ladder);
  for (const s of [-1, 1]) box(ladder, 0.06, perch + 0.35, 0.06, s * 0.24, (perch + 0.35) / 2, 0, k.post);
  for (let y = 0.3; y < perch; y += 0.32) box(ladder, 0.48, 0.04, 0.05, 0, y, 0, k.woods[1], false);
  // 모서리 장대와 해진 깃발, 발판 구석의 모래주머니.
  box(g, 0.05, 1.5, 0.05, -leg, top + 0.7, -leg, k.post, false);
  const f = box(g, 0.55, 0.32, 0.01, -leg + 0.3, top + 1.25, -leg, flag, false);
  f.rotation.y = 0.15;
  sandbag(g, leg - 0.3, perch + 0.1, -leg + 0.3, 0.3, PALETTE.sand);
  sandbag(g, leg - 0.3, perch + 0.25, -leg + 0.3, 0.1, '#8a7d60');
  if (k.tier >= 1) debris(g, k, L, L, k.tier * 3);
}

/** 작업대(17단계): 두꺼운 상판과 굵은 다리, 아래 선반의 공구함·깡통, 바이스, 뒤 공구판에 건 망치·톱·렌치, 흩어진 못. */
function workbench(g: T.Group, k: Kit) {
  const { w: L, d: D } = STRUCTURES.workbench, H = 0.9;
  const red = mat('#8a3b2c', { roughness: 0.6, metalness: 0.3 }), blade = mat('#9a9c96', { roughness: 0.4, metalness: 0.7 });
  if (k.tier === 3) {
    const top = box(g, L * 0.9, 0.1, D * 0.8, 0.1, 0.24, 0, k.woods[0]);
    top.rotation.set(0.12, 0.15, 0.16);
    for (const x of [-0.9, 0.8]) box(g, 0.14, 0.4, 0.14, x, 0.2, -0.2, k.post).rotation.z = 0.2;
    box(g, 0.44, 0.2, 0.24, -0.5, 0.1, 0.5, red).rotation.y = 0.6;
    debris(g, k, L, D, 8);
    return;
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.14, H, 0.14, sx * (L / 2 - 0.16), H / 2, sz * (D / 2 - 0.14), k.post);
  // 상판: 두꺼운 판자 셋. 앞 가장자리에 덧댄 각목.
  for (let i = 0; i < 3; i++) {
    const plank = box(g, L, 0.09, D / 3 - 0.012, 0, H + 0.03, -D / 2 + (i + 0.5) * (D / 3), k.woods[i]);
    if (k.tier === 2 && i === 2) plank.rotation.z = 0.04;
  }
  box(g, L, 0.12, 0.05, 0, H - 0.04, D / 2 - 0.02, k.woods[1], false);
  // 아래 선반과 그 위의 공구함, 깡통 둘.
  box(g, L - 0.3, 0.05, D - 0.24, 0, 0.26, 0, k.woods[2]);
  box(g, 0.5, 0.22, 0.26, -0.55, 0.4, 0.05, red);
  box(g, 0.24, 0.04, 0.03, -0.55, 0.55, 0.05, k.dark, false);
  for (const x of [0.35, 0.56]) cylinder(g, 0.08, 0.08, 0.2, x, 0.39, 0.08, k.steel, 10);
  // 바이스: 몸통, 물림쇠 둘, 손잡이.
  box(g, 0.2, 0.14, 0.26, 0.82, H + 0.14, 0.2, k.steel);
  for (const z of [0.18, 0.36]) box(g, 0.26, 0.12, 0.05, 0.82, H + 0.25, z, k.steel, false);
  box(g, 0.34, 0.025, 0.025, 0.82, H + 0.14, 0.44, k.dark, false);
  // 상판 위의 일감: 반쯤 고친 쇠지렛대, 테이프 뭉치, 천 두루마리, 못 상자.
  const bar = box(g, 0.75, 0.03, 0.04, -0.12, H + 0.09, 0.2, blade, false);
  bar.rotation.y = 0.25;
  cylinder(g, 0.07, 0.07, 0.05, 0.36, H + 0.1, 0.24, mat('#b7b3a4', { roughness: 0.8 }), 12);
  const roll = cylinder(g, 0.07, 0.07, 0.3, -0.85, H + 0.14, 0.18, mat('#c9c2ae', { roughness: 1 }), 10);
  roll.rotation.z = Math.PI / 2;
  box(g, 0.2, 0.08, 0.14, -0.5, H + 0.11, 0.06, mat('#7a6a45', { roughness: 0.95 }), false);
  // 뒤 공구판: 세로 받침 둘에 판자 석 줄, 건 공구(망치·톱·렌치).
  for (const s of [-1, 1]) box(g, 0.08, 0.86, 0.06, s * (L / 2 - 0.2), H + 0.44, -D / 2 + 0.05, k.post, false);
  for (let i = 0; i < 3; i++) if (wear(k) !== 'gone') box(g, L - 0.26, 0.2, 0.03, 0, H + 0.3 + i * 0.22, -D / 2 + 0.09, k.woods[(i + 2) % 3]);
  const z = -D / 2 + 0.13;
  box(g, 0.035, 0.34, 0.03, -0.7, H + 0.5, z, k.woods[0], false);
  box(g, 0.17, 0.07, 0.05, -0.7, H + 0.68, z, blade, false);
  if (k.tier < 2) {
    box(g, 0.46, 0.12, 0.015, -0.18, H + 0.58, z, blade, false).rotation.z = 0.12;
    box(g, 0.12, 0.16, 0.04, 0.1, H + 0.61, z, k.woods[1], false);
  }
  box(g, 0.05, 0.36, 0.02, 0.5, H + 0.52, z, k.steel, false).rotation.z = -0.15;
  box(g, 0.12, 0.09, 0.025, 0.53, H + 0.71, z, k.steel, false);
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.5, k.tier * 2);
}

/** 못 바리케이드(17단계): 기둥 셋에 비스듬히 엇댄 각목, 앞면에 촘촘한 못 끝, 뒤의 버팀목. */
function nailWall(g: T.Group, k: Kit) {
  const L = STRUCTURES.nailWall.w;
  if (k.tier === 3) {
    for (const x of [-1, 0.1, 1]) box(g, 0.15, 0.3 + k.rand() * 0.4, 0.15, x, 0.25, 0, k.post);
    debris(g, k, L, 1.1, 11);
    return;
  }
  for (const x of [-1.08, 0, 1.08]) box(g, 0.15, 1.5, 0.15, x, 0.75, -0.06, k.post);
  // 가로 각목 넷: 조금씩 기울고, 하나 건너 결이 다르다.
  for (let i = 0; i < 4; i++) {
    const state = wear(k);
    if (state === 'gone') continue;
    const y = 0.24 + i * 0.36;
    const b = box(g, L, 0.2, 0.07, 0, y, 0.06, k.woods[i % 3]);
    b.rotation.z = (k.rand() - 0.5) * 0.05 + (state === 'tilt' ? (k.rand() < 0.5 ? -0.16 : 0.16) : 0);
    // 못: 각목 앞으로 끝이 나왔다.
    for (let x = -L / 2 + 0.12 + (i % 2) * 0.1; x < L / 2 - 0.05; x += 0.22) {
      const nail = cylinder(g, 0, 0.014, 0.13, x, y + (k.rand() - 0.5) * 0.1, 0.15, k.steel, 5);
      nail.rotation.x = Math.PI / 2;
    }
  }
  // 엇댄 각목 둘(X자)과 뒤 버팀목.
  for (const s of [-1, 1]) {
    if (k.tier === 2 && s === 1) continue;
    box(g, 1.5, 0.13, 0.05, s * 0.55, 0.78, 0.12, k.woods[1]).rotation.z = s * 0.78;
  }
  for (const x of [-1.08, 1.08]) box(g, 0.09, 1.15, 0.09, x, 0.5, -0.12, k.post, false).rotation.x = 0.22;
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.5, k.tier * 2);
}

/** 가시 바리케이드(17단계): X자로 엮은 말뚝 틀(가로 통나무 하나)에 바깥으로 내민 뾰족한 말뚝과 쇠꼬챙이, 감은 철사. */
function spikeWall(g: T.Group, k: Kit) {
  const L = STRUCTURES.spikeWall.w;
  if (k.tier === 3) {
    const log = cylinder(g, 0.08, 0.08, L * 0.7, 0.2, 0.1, 0, k.post, 8);
    log.rotation.set(0, 0.35, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const s = cylinder(g, 0, 0.05, 0.9, -0.9 + i * 0.6, 0.06, (k.rand() - 0.5) * 0.8, i % 2 ? k.rust : k.post, 6);
      s.rotation.set(Math.PI / 2, 0, k.rand() * 3);
    }
    debris(g, k, L, 0.9, 6);
    return;
  }
  const log = cylinder(g, 0.085, 0.085, L, 0, 0.62, 0, k.post, 8);
  log.rotation.z = Math.PI / 2;
  for (const x of [-0.95, 0.95]) for (const s of [-1, 1]) {
    const leg = box(g, 0.1, 1.42, 0.1, x, 0.6, 0, k.post);
    leg.rotation.x = s * 0.62;
  }
  // 바깥(+z)·위로 내민 말뚝: 나무와 녹슨 쇠를 번갈아. 끝이 뾰족하다.
  for (let i = 0; i < 9; i++) {
    const state = wear(k);
    if (state === 'gone') continue;
    const x = -L / 2 + 0.14 + i * ((L - 0.28) / 8), iron = i % 3 === 1;
    const sp = cylinder(g, 0, iron ? 0.028 : 0.05, 1.0, x, 0.76, 0.26, iron ? k.rust : k.woods[i % 3], 6);
    sp.rotation.x = 1.0 + (i % 2) * 0.25 + (state === 'tilt' ? 0.4 : 0);
    sp.rotation.z = (k.rand() - 0.5) * 0.2;
  }
  // 아래쪽 낮은 말뚝(무릎 높이).
  for (let i = 0; i < 5; i++) {
    if (k.tier >= 1 && k.rand() < 0.2 * k.tier) continue;
    const sp = cylinder(g, 0, 0.04, 0.7, -0.9 + i * 0.45, 0.32, 0.2, k.post, 6);
    sp.rotation.x = 1.25;
  }
  // 통나무에 감은 철사.
  for (let i = 0; i < 7; i++) {
    const wire = box(g, 0.02, 0.2, 0.2, -1.0 + i * 0.33, 0.62, 0, k.steel, false);
    wire.rotation.x = Math.PI / 4;
  }
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.6, k.tier * 2);
}

/** 깡통 경보 줄(17단계): 낮은 말뚝 셋에 두 줄을 매고 깡통을 꿰었다. 낮아서 넘어 다닐 수 있다. */
function canLine(g: T.Group, k: Kit) {
  const L = STRUCTURES.canLine.w, rope = mat('#8d8266', { roughness: 1 });
  const cans = [mat('#8f928c', { roughness: 0.45, metalness: 0.6 }), mat('#9a4a34', { roughness: 0.6, metalness: 0.3 }), mat('#6d7f5b', { roughness: 0.6, metalness: 0.3 })];
  if (k.tier === 3) {
    for (const x of [-L / 2 + 0.06, 0, L / 2 - 0.06]) box(g, 0.07, 0.2, 0.07, x, 0.1, 0, k.post);
    for (let i = 0; i < 7; i++) {
      const c = cylinder(g, 0.05, 0.05, 0.13, -2 + i * 0.66, 0.05, (k.rand() - 0.5) * 0.7, cans[i % 3], 10);
      c.rotation.set(Math.PI / 2, 0, k.rand() * 3);
    }
    return;
  }
  for (const x of [-L / 2 + 0.06, 0, L / 2 - 0.06]) {
    const post = box(g, 0.08, 0.62, 0.08, x, 0.31, 0, k.post);
    post.rotation.z = (k.rand() - 0.5) * 0.12 * (1 + k.tier);
  }
  for (const s of [-1, 1]) {
    // 말뚝 사이의 줄은 가운데가 처진다: 짧은 토막 넷으로.
    const span = L / 2 - 0.1, x0 = s < 0 ? -L / 2 + 0.06 : 0.04;
    const y = (t: number) => 0.52 - Math.sin(t * Math.PI) * 0.1;
    for (let i = 0; i < 4; i++) {
      const a = i / 4, b = (i + 1) / 4, seg = box(g, span / 4 + 0.01, 0.018, 0.018, x0 + ((a + b) / 2) * span, (y(a) + y(b)) / 2, 0, rope, false);
      seg.rotation.z = Math.atan2(y(b) - y(a), span / 4);
    }
    for (let i = 0; i < 5; i++) {
      if (k.tier >= 1 && k.rand() < 0.22 * k.tier) continue;
      const t = (i + 0.6) / 5.2, c = cylinder(g, 0.055, 0.055, 0.14, x0 + t * span, y(t) - 0.12, 0, cans[(i + (s > 0 ? 1 : 0)) % 3], 10);
      c.rotation.set((k.rand() - 0.5) * 0.3, 0, (k.rand() - 0.5) * 0.5);
      box(g, 0.01, 0.07, 0.01, x0 + t * span, y(t) - 0.03, 0, rope, false);
    }
  }
}

/** 한 구조물을 짓는다(가운데 원점, 돌리기 전). 문짝은 따로 돌리므로 합치지 않고 돌려준다. */
/** 빗물 수집기(18단계): 네 기둥에 가운데가 처진 천을 매고, 깔때기로 파란 드럼통에 받는다. 앞의 수도꼭지와 눈금 창으로 찬 물이 보인다. */
function rainBarrel(g: T.Group, k: Kit) {
  const S = STRUCTURES.rainBarrel.w, P = S / 2 - 0.07;
  const blue = mat('#3f6076', { roughness: 0.7 }), sheet = mat('#a9a48d', { roughness: 0.95 });
  // 이 색은 여기서만 쓴다(mat은 같은 색을 나눠 쓴다). 천은 아래에서도 보인다.
  sheet.side = T.DoubleSide;
  if (k.tier === 3) {
    const barrel = cylinder(g, 0.3, 0.3, 0.8, 0.1, 0.3, 0.1, blue, 14);
    barrel.rotation.set(0, 0.5, Math.PI / 2);
    for (const x of [-0.45, 0.4]) box(g, 0.08, 0.5, 0.08, x, 0.24, -0.4, k.post).rotation.z = 0.3;
    const rag = box(g, 0.9, 0.03, 0.6, -0.1, 0.05, -0.25, sheet, false);
    rag.rotation.y = 0.4;
    debris(g, k, S, S, 5);
    return;
  }
  // 기둥은 뒤가 조금 높다. 천은 네 귀에서 가운데로 처진다.
  const top = (x: number, z: number) => (z < 0 ? 1.86 : 1.66) - (k.tier === 2 && x > 0 && z > 0 ? 0.35 : 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const h = top(sx, sz);
    box(g, 0.08, h, 0.08, sx * P, h / 2, sz * P, k.post);
  }
  for (const s of [-1, 1]) box(g, 0.05, 0.05, S - 0.1, s * P, 0.42, 0, k.woods[0], false);
  const N = 6, geo = new T.PlaneGeometry(1, 1, N, N);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2, v = pos.getY(i) * 2, sag = (1 - u * u) * (1 - v * v);
    const a = top(-1, -1) * (1 - u) * (1 - v) + top(1, -1) * (1 + u) * (1 - v) + top(-1, 1) * (1 - u) * (1 + v) + top(1, 1) * (1 + u) * (1 + v);
    pos.setXYZ(i, u * (P + 0.04), a / 4 - sag * 0.46 + 0.02, v * (P + 0.04));
  }
  geo.computeVertexNormals();
  const cloth = new T.Mesh(geo, sheet);
  cloth.castShadow = cloth.receiveShadow = true;
  g.add(cloth);
  // 깔때기와 드럼통: 테 둘, 뚜껑의 천 필터.
  cylinder(g, 0.13, 0.04, 0.2, 0, 1.18, 0, k.steel, 10);
  cylinder(g, 0.31, 0.31, 0.86, 0, 0.55, 0, blue, 16);
  for (const y of [0.32, 0.78]) cylinder(g, 0.325, 0.325, 0.035, 0, y, 0, k.dark, 16);
  cylinder(g, 0.27, 0.27, 0.04, 0, 1, 0, sheet, 14);
  box(g, 0.7, 0.1, 0.7, 0, 0.06, 0, k.woods[1]);
  // 앞 눈금 창: 병 수만큼 물이 차오른다.
  box(g, 0.09, 0.6, 0.02, 0.14, 0.56, 0.29, mat('#20262a', { roughness: 0.5 }), false);
  const fill = 0.56 * Math.min(1, k.look / 4);
  if (fill > 0) box(g, 0.065, fill, 0.02, 0.14, 0.28 + fill / 2, 0.3, mat('#7fc4dd', { roughness: 0.3, emissive: '#2f6f86', emissiveIntensity: 0.35 }), false);
  cylinder(g, 0.025, 0.025, 0.12, -0.1, 0.3, 0.34, k.steel, 8).rotation.x = Math.PI / 2;
  box(g, 0.08, 0.02, 0.03, -0.1, 0.34, 0.37, k.rust, false);
  // 받쳐 둔 생수병.
  if (k.look > 0) for (let i = 0; i < Math.min(2, k.look); i++) cylinder(g, 0.035, 0.035, 0.18, -0.3 + i * 0.1, 0.2, 0.36, mat('#9fd0de', { roughness: 0.25 }), 8);
  if (k.tier >= 1) debris(g, k, S, S, k.tier * 2);
}

/** 텃밭(18단계): 판자로 두른 높은 이랑. 빈 밭은 갈아 둔 흙과 이름표뿐이고, 심으면 새싹 → 잎 → 무와 푸성귀로 자란다. */
function garden(g: T.Group, k: Kit) {
  const { w: L, d: D } = STRUCTURES.garden, H = 0.36;
  const soil = mat('#4a3626', { roughness: 1 }), ridge = mat('#5a4330', { roughness: 1 });
  if (k.tier === 3) {
    for (let i = 0; i < 5; i++) {
      const clod = new T.Mesh(new T.SphereGeometry(0.5, 7, 5), i % 2 ? soil : ridge);
      clod.scale.set(0.7 + k.rand() * 0.5, 0.18, 0.5 + k.rand() * 0.3);
      clod.position.set((k.rand() - 0.5) * L * 0.7, 0.03, (k.rand() - 0.5) * D * 0.6);
      clod.receiveShadow = true;
      g.add(clod);
    }
    debris(g, k, L, D, 8);
    return;
  }
  // 두른 판자: 상하면 앞판이 벌어진다.
  for (const s of [-1, 1]) {
    const long = box(g, L, H, 0.07, 0, H / 2, s * (D / 2 - 0.035), k.woods[s > 0 ? 0 : 2]);
    if (k.tier === 2 && s > 0) { long.rotation.x = 0.22; long.position.z += 0.05; }
    box(g, 0.07, H, D - 0.14, s * (L / 2 - 0.035), H / 2, 0, k.woods[1]);
    for (const e of [-1, 1]) box(g, 0.09, H + 0.1, 0.09, s * (L / 2 - 0.06), (H + 0.1) / 2, e * (D / 2 - 0.06), k.post);
  }
  box(g, L - 0.14, H - 0.08, D - 0.14, 0, (H - 0.08) / 2, 0, soil);
  const rows = [-0.32, 0, 0.32];
  for (const z of rows) {
    const r = cylinder(g, 0.1, 0.1, L - 0.22, 0, H - 0.07, z, ridge, 8);
    r.rotation.z = Math.PI / 2;
    r.scale.x = 0.7;
  }
  // 이름표를 꽂은 막대.
  box(g, 0.03, 0.34, 0.03, L / 2 - 0.2, H + 0.12, 0.16, k.post, false);
  box(g, 0.2, 0.12, 0.02, L / 2 - 0.2, H + 0.27, 0.18, mat('#cfc6a8', { roughness: 0.9 }), false);
  if (!k.look) return;
  const greens = ['#6f8f45', '#5b7d3a', '#86a052'].map(c => mat(c, { roughness: 0.85 }));
  const root = mat('#e2ddc8', { roughness: 0.7 }), blush = mat('#c25a4a', { roughness: 0.7 });
  const size = [0, 0.09, 0.2, 0.3][k.look], leaves = [0, 2, 4, 6][k.look];
  rows.forEach((z, ri) => {
    for (let i = 0; i < 7; i++) {
      const x = -L / 2 + 0.3 + i * ((L - 0.75) / 6) + (k.rand() - 0.5) * 0.06, zz = z + (k.rand() - 0.5) * 0.05;
      // 상한 밭은 군데군데 뭉개졌다.
      if (k.tier && k.rand() < k.tier * 0.18) continue;
      const turn = k.rand() * Math.PI, s = size * (0.85 + k.rand() * 0.3);
      for (let j = 0; j < leaves; j++) {
        const leaf = new T.Mesh(new T.ConeGeometry(s * 0.26, s, 4), greens[(ri + j) % 3]);
        const a = turn + (j / leaves) * Math.PI * 2;
        leaf.scale.z = 0.35;
        leaf.position.set(x + Math.sin(a) * s * 0.28, H - 0.02 + s * 0.42, zz + Math.cos(a) * s * 0.28);
        leaf.rotation.set(Math.cos(a) * 0.6, a, -Math.sin(a) * 0.6, 'YXZ');
        leaf.castShadow = k.look > 1;
        g.add(leaf);
      }
      // 다 자라면 흙 위로 무가 올라온다.
      if (k.look === 3) {
        const r = new T.Mesh(new T.SphereGeometry(0.075, 6, 4), ri === 1 ? blush : root);
        r.position.set(x, H + 0.02, zz);
        r.castShadow = true;
        g.add(r);
      }
    }
  });
}

/** 발전기(18단계): 파이프 틀 안의 엔진과 연료통, 배기관, 콘센트 판. 돌 때는 표시등과 작업등이 켜진다. 등의 빛은 scene.ts가 맡는다. */
function generator(g: T.Group, k: Kit) {
  const { w: W, d: D } = STRUCTURES.generator, X = W / 2 - 0.05, Z = D / 2 - 0.05, H = 0.78;
  const on = k.look > 0 && k.tier < 3;
  const yellow = mat('#b98a2e', { roughness: 0.55, metalness: 0.25 }), engine = mat('#4b4d49', { roughness: 0.6, metalness: 0.45 });
  const glow = mat(on ? '#ffe9bd' : '#6d6a5e', on ? { roughness: 0.4, emissive: '#ffd58a', emissiveIntensity: 1.8 } : { roughness: 0.5 });
  if (k.tier === 3) {
    box(g, 0.6, 0.3, 0.46, 0.05, 0.17, 0, engine).rotation.set(0.2, 0.4, 0.15);
    box(g, 0.5, 0.2, 0.4, -0.35, 0.12, 0.25, yellow).rotation.set(0.5, 0.2, 0.3);
    for (const x of [-0.4, 0.4]) box(g, 0.05, 0.05, 0.9, x, 0.05, 0, k.rust).rotation.y = x;
    debris(g, k, W, D, 3);
    return;
  }
  // 틀: 아래 레일 둘(경첩으로 문 손잡이), 네 기둥, 위 테.
  for (const s of [-1, 1]) {
    box(g, W, 0.05, 0.05, 0, 0.09, s * Z, k.steel);
    box(g, W, 0.05, 0.05, 0, H, s * Z, k.steel);
    box(g, 0.05, 0.05, D - 0.1, s * X, H, 0, k.steel);
    for (const e of [-1, 1]) box(g, 0.05, H, 0.05, s * X, H / 2 + 0.06, e * Z, k.steel);
    box(g, 0.1, 0.08, D, s * (X - 0.15), 0.04, 0, k.dark, false);
  }
  // 엔진: 몸통, 냉각핀, 당김 시동 덮개.
  box(g, 0.52, 0.4, 0.5, 0.22, 0.34, 0, engine);
  for (let i = 0; i < 5; i++) box(g, 0.03, 0.34, 0.54, 0.04 + i * 0.09, 0.35, 0, k.steel, false);
  const pull = cylinder(g, 0.16, 0.16, 0.06, 0.5, 0.34, 0, k.dark, 14);
  pull.rotation.z = Math.PI / 2;
  // 발전통과 콘센트 판, 표시등.
  const coil = cylinder(g, 0.2, 0.2, 0.44, -0.27, 0.32, 0, k.rust, 14);
  coil.rotation.z = Math.PI / 2;
  box(g, 0.36, 0.22, 0.05, -0.26, 0.36, Z - 0.06, mat('#25282a', { roughness: 0.6 }));
  for (const x of [-0.34, -0.22]) box(g, 0.07, 0.07, 0.02, x, 0.35, Z - 0.03, mat('#c9c5b6', { roughness: 0.6 }), false);
  box(g, 0.035, 0.035, 0.02, -0.12, 0.42, Z - 0.03, on ? mat('#a8e07a', { roughness: 0.4, emissive: '#7fd04a', emissiveIntensity: 1.6 }) : mat('#5a2f28', { roughness: 0.6 }), false);
  // 위에 얹은 연료통과 마개, 배기관.
  const tank = box(g, 0.8, 0.2, 0.52, -0.04, 0.68, 0, yellow);
  if (k.tier === 2) tank.rotation.z = 0.07;
  cylinder(g, 0.05, 0.05, 0.05, -0.2, 0.8, 0, k.dark, 10);
  cylinder(g, 0.035, 0.035, 0.34, 0.46, 0.62, -0.22, k.rust, 8);
  // 작업등: 뒤 기둥에 단 갓등이 앞마당을 비춘다.
  box(g, 0.04, 0.5, 0.04, -X, H + 0.3, -Z, k.post, false);
  box(g, 0.24, 0.16, 0.08, -X + 0.06, H + 0.56, -Z + 0.05, k.dark, false);
  box(g, 0.19, 0.11, 0.02, -X + 0.06, H + 0.56, -Z + 0.1, glow, false);
  if (k.tier >= 1) debris(g, k, W, D, k.tier);
}

/**
 * 차고(19단계): 여섯 기둥과 들보, 뒤쪽 1/3만 덮은 양철 지붕, 공구를 건 판, 바퀴 자리 널판. 지붕을 다 덮으면 위에서 내려다보는
 * 화면에서 안의 차와 사람이 보이지 않아 앞쪽은 서까래만 둔다. 차는 ±z로 드나든다.
 */
function garage(g: T.Group, k: Kit) {
  const { w: W, d: D } = STRUCTURES.garage, X = W / 2 - 0.1, Z = D / 2 - 0.1, H = 2.6;
  if (k.tier === 3) {
    for (const s of [-1, 1]) box(g, 0.14, 0.14, D * 0.7, s * X * 0.6, 0.1, s * 0.5, k.post).rotation.y = s * 0.2;
    box(g, W * 0.7, 0.05, 1.5, 0.2, 0.16, -1.2, k.rust).rotation.set(0.1, 0.3, 0.06);
    debris(g, k, W, D, 3);
    return;
  }
  for (const s of [-1, 1]) {
    for (const z of [-Z, 0, Z]) box(g, 0.16, H, 0.16, s * X, H / 2, z, k.post);
    box(g, 0.14, 0.18, D, s * X, H, 0, k.post);
    // 바퀴 자리 널판.
    box(g, 0.5, 0.05, D - 0.3, s * 0.82, 0.03, 0, k.woods[0], false);
    // 버팀대.
    for (const z of [-Z, Z]) { const b = box(g, 0.08, 0.8, 0.08, s * X, H - 0.3, z - Math.sign(z) * 0.3, k.post, false); b.rotation.x = Math.sign(z) * 0.78; }
  }
  // 서까래와 뒤쪽 양철 지붕(골마다 빛깔을 조금씩 달리한다).
  for (let i = 0; i < 6; i++) box(g, W + 0.2, 0.1, 0.1, 0, H + 0.13, -Z + (i * (D - 0.2)) / 5, k.post);
  const tin = [k.steel, mat('#6b4e3f', { roughness: 0.85, metalness: 0.25 }), k.steel, mat('#7c7f79', { roughness: 0.6, metalness: 0.45 })];
  for (let i = 0; i < 8; i++) {
    const sheet = box(g, (W + 0.3) / 8 - 0.03, 0.05, D * 0.36, -(W + 0.3) / 2 + ((i + 0.5) * (W + 0.3)) / 8, H + 0.22 + (i % 2) * 0.03, -Z + D * 0.17, tin[i % 4]);
    if (k.tier === 2 && i === 5) sheet.rotation.x = 0.16;
  }
  // 왼쪽 뒤 기둥 사이의 공구판: 렌치·망치·톱, 아래에 타이어 두 개.
  box(g, 0.06, 0.9, 1.7, -X, 1.45, -Z / 2, k.woods[1]);
  for (const [z, h, m] of [[-0.55, 0.5, k.steel], [-0.25, 0.4, k.dark], [0.05, 0.55, k.steel], [0.4, 0.34, k.rust]] as const) {
    box(g, 0.04, h, 0.06, -X + 0.06, 1.45, -Z / 2 + z, m, false);
    box(g, 0.05, 0.09, 0.16, -X + 0.06, 1.45 + h / 2, -Z / 2 + z, m, false);
  }
  for (const y of [0.13, 0.36]) cylinder(g, 0.3, 0.3, 0.22, -X + 0.1, y, -Z + 0.5, mat(PALETTE.tire), 14);
  if (k.tier >= 1) debris(g, k, W, D, k.tier);
}

/**
 * 전기 울타리(40단계): 굵은 말뚝 셋에 애자를 달고 철선 다섯 줄을 팽팽히 맸다. 아래는 널판을 대 기어들지 못하게 했다. 가운데 말뚝의 경고등과
 * 철선의 푸른 기운은 전기가 들어올 때만 켜진다.
 */
function shockWall(g: T.Group, k: Kit) {
  const L = STRUCTURES.shockWall.w, on = k.look > 0 && k.tier < 3;
  const wire = on ? mat('#b9dcea', { roughness: 0.35, metalness: 0.6, emissive: '#5fb6e0', emissiveIntensity: 0.7 }) : k.steel;
  const clay = mat('#d9d2bf', { roughness: 0.45 }), yellow = mat('#c9a02c', { roughness: 0.6 });
  if (k.tier === 3) {
    for (const x of [-1.1, 0.1, 1.05]) box(g, 0.14, 0.3 + k.rand() * 0.45, 0.14, x, 0.25, 0, k.post);
    for (let i = 0; i < 5; i++) {
      const w = cylinder(g, 0.014, 0.014, 0.9 + k.rand() * 0.6, (k.rand() - 0.5) * 1.4, 0.05 + i * 0.02, (k.rand() - 0.5) * 0.7, k.steel, 5);
      w.rotation.set(0, k.rand() * 0.7, Math.PI / 2 + (k.rand() - 0.5) * 0.2);
    }
    debris(g, k, L, 0.9, 5);
    return;
  }
  for (const x of [-1.12, 0, 1.12]) {
    box(g, 0.14, 1.74, 0.14, x, 0.87, -0.02, k.post);
    box(g, 0.17, 0.05, 0.17, x, 1.76, -0.02, k.rust, false);
  }
  // 아래 널판 둘.
  for (let i = 0; i < 2; i++) { const s = wear(k); if (s !== 'gone') box(g, L, 0.17, 0.04, 0, 0.14 + i * 0.2, 0.06, k.woods[i], false).rotation.z = s === 'tilt' ? 0.05 : 0; }
  // 철선과 애자. 상한 울타리는 한쪽이 끊겨 늘어진다.
  for (let i = 0; i < 5; i++) {
    const y = 0.58 + i * 0.26;
    for (const x of [-1.12, 0, 1.12]) cylinder(g, 0.035, 0.045, 0.07, x, y, 0.09, clay, 8).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      if (wear(k) === 'gone') {
        const loose = cylinder(g, 0.011, 0.011, 0.6, s * 0.95, y - 0.26, 0.14, wire, 5);
        loose.rotation.z = s * 0.35;
        continue;
      }
      cylinder(g, 0.013, 0.013, 1.12, s * 0.56, y, 0.12, wire, 5).rotation.z = Math.PI / 2;
    }
  }
  // 세로로 묶은 철사 넷, 경고판(번개 자국), 경고등.
  for (const x of [-0.84, -0.3, 0.3, 0.84]) box(g, 0.012, 1.08, 0.012, x, 1.1, 0.12, wire, false);
  box(g, 0.34, 0.26, 0.02, -0.56, 0.98, 0.145, yellow, false);
  box(g, 0.05, 0.12, 0.01, -0.54, 1.02, 0.16, k.dark, false).rotation.z = -0.4;
  box(g, 0.05, 0.12, 0.01, -0.58, 0.95, 0.16, k.dark, false).rotation.z = -0.4;
  box(g, 0.11, 0.16, 0.1, 0, 1.6, 0.1, k.dark, false);
  cylinder(g, 0.035, 0.04, 0.06, 0, 1.82, -0.02, on ? mat('#ffd98a', { roughness: 0.3, emissive: '#ffb53a', emissiveIntensity: 2 }) : mat('#6a4a22', { roughness: 0.5 }), 8);
  if (k.tier >= 1) debris(g, k, L * 0.8, 0.5, k.tier * 2);
}

/** 포탑의 총이 도는 높이(m). */
const TURRET_PIVOT = 0.98;

/**
 * 자동 포탑(40단계): 모래주머니를 두른 삼각 받침, 탄통과 전선. 총(leaf)은 고철 방패를 단 기관총 몸통으로, 세로축으로 돌며 겨눈다.
 * 앞은 +z다. 표시등과 바닥의 빛은 StructureLayer가 따로 단다.
 */
function turret(g: T.Group, k: Kit): T.Group | null {
  const sand = [PALETTE.sand, '#8a7d60'];
  if (k.tier === 3) {
    for (let i = 0; i < 6; i++) sandbag(g, Math.cos(i * 1.1) * 0.42, 0.1, Math.sin(i * 1.1) * 0.42, i * 1.3, sand[i % 2]);
    box(g, 0.3, 0.22, 0.6, 0.1, 0.24, 0.05, k.steel).rotation.set(0.3, 0.7, 0.4);
    cylinder(g, 0.03, 0.03, 0.6, -0.2, 0.2, 0.25, k.dark, 8).rotation.set(1.3, 0.4, 0);
    debris(g, k, 1.2, 1.2, 3);
    return null;
  }
  // 모래주머니 두 단(상할수록 빠진다), 삼각 받침, 기둥.
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
    const a = ((i + row * 0.5) / 8) * Math.PI * 2;
    if (row && wear(k) === 'gone') continue;
    sandbag(g, Math.sin(a) * 0.45, 0.1 + row * 0.17, Math.cos(a) * 0.45, a, sand[(i + row) % 2]);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI, leg = box(g, 0.06, 0.62, 0.06, Math.sin(a) * 0.16, 0.42, Math.cos(a) * 0.16, k.rust);
    leg.rotation.set(-Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
  }
  cylinder(g, 0.055, 0.07, 0.42, 0, 0.74, 0, k.steel, 10);
  // 뒤에 둔 탄통과 전선 뭉치.
  box(g, 0.22, 0.2, 0.32, 0.34, 0.5, -0.34, mat('#4c5a3a', { roughness: 0.7, metalness: 0.2 }));
  cylinder(g, 0.1, 0.1, 0.05, -0.36, 0.44, -0.32, k.dark, 12);

  const gun = new T.Group();
  gun.position.y = TURRET_PIVOT;
  g.add(gun);
  const olive = mat('#59603f', { roughness: 0.65, metalness: 0.25 }), black = mat('#24272a', { roughness: 0.5, metalness: 0.5 });
  cylinder(gun, 0.12, 0.12, 0.06, 0, -0.02, 0, k.dark, 12);
  box(gun, 0.2, 0.2, 0.52, 0, 0.13, -0.04, olive);
  box(gun, 0.13, 0.05, 0.4, 0, 0.255, -0.04, black, false);
  // 총열과 덮개, 소염기.
  const jacket = cylinder(gun, 0.052, 0.052, 0.36, 0, 0.14, 0.4, black, 10); jacket.rotation.x = Math.PI / 2;
  const barrel = cylinder(gun, 0.026, 0.026, 0.34, 0, 0.14, 0.7, k.steel, 8); barrel.rotation.x = Math.PI / 2;
  const tip = cylinder(gun, 0.04, 0.034, 0.08, 0, 0.14, 0.88, black, 8); tip.rotation.x = Math.PI / 2;
  // 방패(가운데가 뚫린 철판 넷), 원통 탄창, 뒤의 전지와 안테나.
  for (const s of [-1, 1]) { const p = box(gun, 0.2, 0.42, 0.025, s * 0.2, 0.16, 0.25, s < 0 ? k.rust : k.steel); p.rotation.y = s * 0.22; if (k.tier === 2 && s > 0) p.rotation.z = 0.25; }
  box(gun, 0.2, 0.1, 0.025, 0, 0.33, 0.27, k.steel, false);
  const drum = cylinder(gun, 0.13, 0.13, 0.12, 0.17, 0.06, -0.02, olive, 14); drum.rotation.z = Math.PI / 2;
  box(gun, 0.17, 0.15, 0.14, 0, 0.13, -0.36, mat('#33383b', { roughness: 0.6 }));
  box(gun, 0.012, 0.34, 0.012, -0.07, 0.36, -0.36, black, false);
  // 앞을 비추는 갓등.
  const lamp = cylinder(gun, 0.05, 0.065, 0.09, -0.17, 0.3, 0.2, black, 10); lamp.rotation.x = Math.PI / 2;
  if (k.tier >= 1) debris(g, k, 1.2, 1.2, k.tier);
  return gun;
}

/** 포탑 갓등이 바닥에 깔리는 빛: 앞으로 퍼지며 옅어지는 부채꼴(정점 색). 진짜 조명을 더하지 않아 셰이더 구성이 그대로다. */
function beamFan(len: number, half: number): T.BufferGeometry {
  const rows = [0.5, 2, len * 0.45, len], cols = 8, pos: number[] = [], col: number[] = [], idx: number[] = [];
  rows.forEach((r, j) => {
    for (let i = 0; i <= cols; i++) {
      const a = ((i / cols) * 2 - 1) * half, edge = 1 - Math.abs((i / cols) * 2 - 1) ** 2, k = [0.5, 1, 0.55, 0][j] * edge;
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); col.push(k, k * 0.9, k * 0.68);
      if (j && i) { const b = j * (cols + 1) + i; idx.push(b - cols - 2, b - 1, b - cols - 1, b - cols - 1, b - 1, b); }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function buildModel(kind: StructureKind, tier: Tier, tx: BuildingTextures, seed: number, look = 0): { body: T.Group; leaf: T.Group | null } {
  const k: Kit = {
    rand: seeded(seed), tier, look,
    woods: PALETTE.wood.map(c => mat(c, { map: tx.wood, tile: [0.6, 1.4] })),
    post: mat('#5c4b3a', { map: tx.wood, tile: [0.5, 1.6] }),
    dark: mat('#2b2722', { roughness: 0.9 }),
    steel: mat(PALETTE.steel, { roughness: 0.55, metalness: 0.5 }),
    rust: mat(PALETTE.rust, { roughness: 0.85, metalness: 0.35 }),
  };
  const body = new T.Group();
  let leaf: T.Group | null = null;
  switch (kind) {
    case 'fence': fence(body, k); break;
    case 'barricade': barricade(body, k); break;
    case 'gate': leaf = gate(body, k); break;
    case 'storage': storage(body, k); break;
    case 'watchtower': watchtower(body, k); break;
    case 'workbench': workbench(body, k); break;
    case 'nailWall': nailWall(body, k); break;
    case 'spikeWall': spikeWall(body, k); break;
    case 'canLine': canLine(body, k); break;
    case 'rainBarrel': rainBarrel(body, k); break;
    case 'garden': garden(body, k); break;
    case 'generator': generator(body, k); break;
    case 'garage': garage(body, k); break;
    case 'shockWall': shockWall(body, k); break;
    case 'turret': leaf = turret(body, k); break;
  }
  if (leaf) body.remove(leaf);
  return { body, leaf };
}

interface Shown {
  kind: StructureKind;
  tier: Tier;
  look: number;
  rot: number;
  x: number;
  z: number;
  root: T.Group;
  /** 출입문 문짝(경첩 축 그룹)과 지금 열린 각도. 자동 포탑은 도는 총이다(각도는 setTurret이 준다). */
  leaf: T.Group | null;
  open: number;
  bar: T.Group;
  fill: T.Mesh;
  hp: number;
  maxHp: number;
  /** 최근에 맞았다(막대를 잠깐 보인다). */
  hit: number;
  /** 자동 포탑(40단계): 표시등과 바닥의 빛. */
  lamp?: T.Mesh;
  beam?: T.Mesh;
}

const GHOST_OK = '#7fbf6a', GHOST_BAD = '#c4503a';

/** 바닥에 눕힌 사각 테두리(네 변의 띠). 크기는 scale로 맞춘다. */
function outline(material: T.Material) {
  const g = new T.Group();
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), material);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    g.add(m);
  }
  return g;
}

function fitOutline(g: T.Group, w: number, d: number, t = 0.08) {
  const [a, b, c, e] = g.children;
  a.position.set(0, 0, -d / 2); a.scale.set(w + t, t, 1);
  b.position.set(0, 0, d / 2); b.scale.set(w + t, t, 1);
  c.position.set(-w / 2, 0, 0); c.scale.set(t, d, 1);
  e.position.set(w / 2, 0, 0); e.scale.set(t, d, 1);
}

export class StructureLayer {
  private readonly shown = new Map<string, Shown>();
  private readonly ghosts = new Map<StructureKind, T.Group>();
  private readonly ghostMat = new T.MeshBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.42, depthWrite: false });
  private readonly lineMat = new T.MeshBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide });
  private readonly focusMat = new T.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide });
  private readonly barBg = new T.MeshBasicMaterial({ color: '#1b1c19', transparent: true, opacity: 0.8, depthTest: false });
  private readonly barMats = { good: new T.MeshBasicMaterial({ color: '#8fa36a', depthTest: false }), mid: new T.MeshBasicMaterial({ color: PALETTE.accent, depthTest: false }), low: new T.MeshBasicMaterial({ color: '#b2432f', depthTest: false }) };
  private readonly barGeo = new T.PlaneGeometry(1, 1);
  private readonly lampGeo = new T.CircleGeometry(0.05, 10);
  private readonly beamGeo = beamFan(9, 0.3);
  private readonly lampMats = { on: new T.MeshBasicMaterial({ color: '#ffe7b0' }), off: new T.MeshBasicMaterial({ color: '#4a4338' }), hot: new T.MeshBasicMaterial({ color: '#ff6a3a' }) };
  private readonly beamMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  private readonly ghostLine: T.Group;
  private readonly focusLine: T.Group;
  private readonly area: T.InstancedMesh;
  private ghost: T.Group | null = null;
  private version = -1;
  private time = 0;

  constructor(private readonly scene: T.Scene, private readonly tx: BuildingTextures, private readonly surface: (x: number, z: number) => number) {
    this.ghostLine = outline(this.lineMat);
    this.ghostLine.visible = false;
    scene.add(this.ghostLine);
    this.focusLine = outline(this.focusMat);
    this.focusLine.visible = false;
    scene.add(this.focusLine);
    // 쉘터 구역 점선(건설 모드에서만): 0.9m 선, 0.5m 틈.
    const a = SHELTER_AREA, dash = 0.9, gap = 0.5;
    const edges: [number, number, number, number][] = [[a.x0, a.z0, a.x1, a.z0], [a.x1, a.z0, a.x1, a.z1], [a.x1, a.z1, a.x0, a.z1], [a.x0, a.z1, a.x0, a.z0]];
    const marks: { x: number; z: number; rot: number }[] = [];
    for (const [x0, z0, x1, z1] of edges) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (let t = 0; t + dash <= len; t += dash + gap) {
        const m = (t + dash / 2) / len;
        marks.push({ x: x0 + (x1 - x0) * m, z: z0 + (z1 - z0) * m, rot: Math.atan2(x1 - x0, z1 - z0) });
      }
    }
    const geo = new T.PlaneGeometry(0.14, dash);
    geo.rotateX(-Math.PI / 2);
    this.area = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.55, depthWrite: false }), marks.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(1, 1, 1);
    marks.forEach((mk, i) => {
      q.setFromAxisAngle(T.Object3D.DEFAULT_UP, mk.rot);
      p.set(mk.x, this.surface(mk.x, mk.z) + 0.05, mk.z);
      this.area.setMatrixAt(i, m4.compose(p, q, s));
    });
    this.area.visible = false;
    this.area.renderOrder = 1;
    scene.add(this.area);
  }

  /** 구조물 목록에 맞춘다. version이 그대로면 아무것도 하지 않는다(매 프레임 불러도 싸다). */
  sync(list: readonly Structure[], version: number, now: number) {
    if (version === this.version) return;
    this.version = version;
    const seen = new Set<string>(), power = list.some(s => s.kind === 'generator' && s.hp > 0 && !!s.fac && facilityLook(s.kind, s.fac, now) > 0);
    for (const s of list) {
      seen.add(s.id);
      const tier = tierOf(s), look = s.fac && isFacility(s.kind) ? facilityLook(s.kind, s.fac, now) : s.kind === 'shockWall' && power ? 1 : 0, old = this.shown.get(s.id);
      const maxHp = STRUCTURES[s.kind].maxHp;
      if (old && old.tier === tier && old.look === look && old.kind === s.kind && old.rot === s.rot && old.x === s.x && old.z === s.z) {
        if (s.hp < old.hp) old.hit = 2.5;
        old.hp = s.hp;
        continue;
      }
      const wasHit = old ? s.hp < old.hp : false;
      if (old) this.drop(s.id);
      this.show(s, tier, look, maxHp, wasHit);
    }
    for (const id of [...this.shown.keys()]) if (!seen.has(id)) this.drop(id);
  }

  private show(s: Structure, tier: Tier, look: number, maxHp: number, hit: boolean) {
    const seed = (Number(s.id.slice(2)) || 1) * 7919 + Math.round(s.x * 13 + s.z * 31);
    const { body, leaf } = buildModel(s.kind, tier, this.tx, seed, look);
    const root = new T.Group();
    root.position.set(s.x, this.surface(s.x, s.z), s.z);
    root.rotation.y = s.rot * (Math.PI / 2);
    root.add(body);
    // 붙박이 부분은 재질별로 합친다(월드 좌표로).
    const holder = new T.Group();
    holder.add(mergeStatic(root));
    // 문짝: 경첩 축 그룹(pivot) 안의 판자를 축 기준으로 합치고, 그 둘레로 돌릴 그룹(swing)에 단다.
    let swing: T.Group | null = null;
    if (leaf) {
      const inner = new T.Group();
      for (const c of [...leaf.children]) inner.add(c);
      const place = new T.Group();
      place.position.copy(root.position); place.rotation.copy(root.rotation);
      const pivot = new T.Group();
      pivot.position.copy(leaf.position); pivot.rotation.copy(leaf.rotation);
      swing = new T.Group();
      swing.add(mergeStatic(inner));
      pivot.add(swing); place.add(pivot); holder.add(place);
    }
    this.scene.add(holder);
    // 내구도 막대: 구조물 위에 떠서 카메라를 본다.
    const bar = new T.Group();
    const bg = new T.Mesh(this.barGeo, this.barBg);
    bg.scale.set(1.3, 0.14, 1);
    const fill = new T.Mesh(this.barGeo, this.barMats.good);
    fill.position.z = 0.001;
    bg.renderOrder = fill.renderOrder = 5;
    bar.add(bg, fill);
    const top = s.kind === 'watchtower' ? (STRUCTURES.watchtower.perch ?? 3) + 1.6 : STRUCTURES[s.kind].h + 0.55;
    bar.position.set(s.x, this.surface(s.x, s.z) + top, s.z);
    bar.visible = false;
    this.scene.add(bar);
    const it: Shown = { kind: s.kind, tier, look, rot: s.rot, x: s.x, z: s.z, root: holder, leaf: swing, open: 0, bar, fill, hp: s.hp, maxHp, hit: hit ? 2.5 : 0 };
    if (s.kind === 'turret' && swing) {
      it.lamp = new T.Mesh(this.lampGeo, this.lampMats.off);
      it.lamp.position.set(-0.17, 0.3, 0.255);
      it.beam = new T.Mesh(this.beamGeo, this.beamMat);
      it.beam.position.y = 0.07 - TURRET_PIVOT;
      it.beam.renderOrder = 1;
      it.beam.visible = false;
      swing.add(it.lamp, it.beam);
    }
    this.shown.set(s.id, it);
  }

  private drop(id: string) {
    const it = this.shown.get(id);
    if (!it) return;
    for (const o of [it.root, it.bar]) this.scene.remove(o);
    for (const o of [it.lamp, it.beam]) o?.removeFromParent();
    it.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    this.shown.delete(id);
  }

  /**
   * 짓기 미리보기: 그 자리에 반투명 모양과 바닥 테두리. ok가 아니면 빨갛게. null이면 감춘다.
   * 미리보기 모양은 종류마다 한 번 지어 두고 돌려 쓴다.
   */
  setGhost(g: { kind: StructureKind; x: number; z: number; rot: number; ok: boolean } | null) {
    if (this.ghost) this.ghost.visible = false;
    this.ghostLine.visible = !!g;
    if (!g) { this.ghost = null; return; }
    let model = this.ghosts.get(g.kind);
    if (!model) {
      const { body, leaf } = buildModel(g.kind, 0, this.tx, 1);
      if (leaf) body.add(leaf);
      model = mergeStatic(body);
      model.traverse(o => { if (o instanceof T.Mesh) { o.material = this.ghostMat; o.castShadow = false; o.renderOrder = 3; } });
      this.scene.add(model);
      this.ghosts.set(g.kind, model);
    }
    const y = this.surface(g.x, g.z);
    model.position.set(g.x, y + 0.02, g.z);
    model.rotation.y = g.rot * (Math.PI / 2);
    model.visible = true;
    this.ghost = model;
    const color = g.ok ? GHOST_OK : GHOST_BAD;
    this.ghostMat.color.set(color); this.lineMat.color.set(color);
    const { w, d } = footprint(g.kind, g.rot);
    fitOutline(this.ghostLine, w + 0.1, d + 0.1);
    this.ghostLine.position.set(g.x, y + 0.04, g.z);
  }

  /** 손 닿는 구조물(수리·열기) 또는 철거할 구조물의 바닥 테두리. danger면 붉게. */
  setFocus(id: string | null, danger = false) {
    const it = id ? this.shown.get(id) : null;
    this.focusLine.visible = !!it;
    if (!it) return;
    const { w, d } = footprint(it.kind, it.rot);
    fitOutline(this.focusLine, w + 0.35, d + 0.35, 0.07);
    this.focusLine.position.set(it.x, this.surface(it.x, it.z) + 0.045, it.z);
    this.focusMat.color.set(danger ? GHOST_BAD : PALETTE.accent);
  }

  /** 자동 포탑(40단계)이 보는 쪽(라디안)과 반동, 살아 있는지. dark가 짙을수록 앞을 비추는 빛이 뚜렷하다. */
  setTurret(id: string, view: TurretView, dark: number) {
    const it = this.shown.get(id);
    if (!it?.leaf || !it.lamp || !it.beam) return;
    const a = view.facing - it.rot * (Math.PI / 2);
    it.leaf.rotation.y = a;
    it.leaf.position.set(-Math.sin(a) * view.kick * 0.07, 0, -Math.cos(a) * view.kick * 0.07);
    it.lamp.material = view.hot ? this.lampMats.hot : view.live ? this.lampMats.on : this.lampMats.off;
    this.beamMat.opacity = Math.min(1, dark * 1.1) * 0.34;
    it.beam.visible = view.live && dark > 0.15;
  }

  /** 건설 모드에서 쉘터 구역 점선을 보인다. */
  showArea(on: boolean) { this.area.visible = on; }

  /** 좀비가 구조물을 친 자리 위로 막대를 잠깐 띄운다. */
  flash(id: string) { const it = this.shown.get(id); if (it) it.hit = 2.5; }

  /**
   * 매 프레임: 출입문은 플레이어가 가까우면 열리고, 상한 구조물은 가까이 있거나 맞는 중일 때 막대를 보인다.
   * camera로 막대를 화면 쪽으로 돌린다.
   */
  update(dt: number, px: number, pz: number, camera: T.Camera, building: boolean) {
    this.time += dt;
    for (const it of this.shown.values()) {
      it.hit = Math.max(0, it.hit - dt);
      if (it.leaf && it.kind === 'gate') {
        const near = Math.hypot(px - it.x, pz - it.z) < 1.9 && it.tier < 3;
        const want = near ? -1.45 : 0;
        it.open += (want - it.open) * Math.min(1, dt * 6);
        it.leaf.rotation.y = it.open;
      }
      const near = Math.hypot(px - it.x, pz - it.z) < 9;
      const show = it.tier < 3 && it.hp < it.maxHp && (near || it.hit > 0 || building);
      it.bar.visible = show;
      if (!show) continue;
      const k = Math.max(0, Math.min(1, it.hp / it.maxHp));
      it.fill.material = k >= 0.67 ? this.barMats.good : k >= 0.34 ? this.barMats.mid : this.barMats.low;
      it.fill.scale.set(1.24 * k, 0.09, 1);
      it.fill.position.x = -0.62 * (1 - k);
      it.bar.quaternion.copy(camera.quaternion);
    }
    if (this.focusLine.visible) this.focusMat.opacity = 0.55 + Math.sin(this.time * 5) * 0.25;
  }

  clear() {
    for (const id of [...this.shown.keys()]) this.drop(id);
    this.version = -1;
    this.setGhost(null);
    this.setFocus(null);
    this.showArea(false);
  }

  dispose() {
    this.clear();
    for (const g of this.ghosts.values()) { this.scene.remove(g); g.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); }); }
    for (const o of [this.area, ...this.ghostLine.children, ...this.focusLine.children]) if (o instanceof T.Mesh) o.geometry.dispose();
    for (const o of [this.barGeo, this.lampGeo, this.beamGeo]) o.dispose();
    for (const m of [...Object.values(this.lampMats), this.beamMat, this.ghostMat, this.lineMat, this.focusMat, this.barBg, this.area.material as T.Material, ...Object.values(this.barMats)]) m.dispose();
  }
}
