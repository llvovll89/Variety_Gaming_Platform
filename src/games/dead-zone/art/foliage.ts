import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../world';
import { leafy } from './surface';
import { leafCards } from './textures';

/**
 * 나무와 덤불의 잎(42단계). 둥근 덩어리(이십면체)와 원뿔 대신, 잎 무리를 그린 판을 둥글게 둘러 세운다. 판의 법선은 나무 가운데에서
 * 바깥을 보게 해, 판이 아니라 한 덩어리로 빛을 받는다. 안쪽·아래쪽 꼭짓점을 어둡게 해 잎 속의 그늘을 낸다.
 *
 * 삼각형 수는 옛 모양과 비슷하다(활엽수 60 → 84, 침엽수 42 → 80). 잎 질감 한 장(leafCards)을 넷으로 나눠 쓴다.
 */

/** 잎 질감 한 장의 네 칸: 0 넓은 잎, 1 웃자란 풀, 2 바늘잎 가지, 3 덤불. */
type Cell = 0 | 1 | 2 | 3;
const cellUV = (cell: Cell, u: number, v: number): [number, number] => [(cell % 2 + u) / 2, ((cell < 2 ? 1 : 0) + v) / 2];

class Cards {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];

  /** 네 꼭짓점(왼아래, 오른아래, 오른위, 왼위)의 판. shade는 자리의 밝기, heart는 법선이 퍼져 나오는 곳. */
  quad(cell: Cell, corners: T.Vector3[], heart: T.Vector3, shade: (p: T.Vector3) => number) {
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => cellUV(cell, u, v)), n = new T.Vector3();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = corners[i];
      n.subVectors(p, heart).normalize(); n.y += 0.35; n.normalize();
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(...uvs[i]);
      const s = shade(p); this.col.push(s, s, s);
    }
  }

  build() {
    const g = new T.BufferGeometry();
    const put = (name: string, list: number[], n: number) => g.setAttribute(name, new T.Float32BufferAttribute(halved(list, n * 6), n));
    put('position', this.pos, 3); put('normal', this.nor, 3); put('uv', this.uv, 2); put('color', this.col, 3);
    return g;
  }
}

/** 짝수 번째 판을 앞에, 홀수 번째 판을 뒤에 놓는다: 앞쪽 절반만 그려도 나무 전체에 고르게 남는다(thinShadow). */
function halved(list: number[], step: number) {
  const out: number[] = [];
  for (const odd of [0, 1]) for (let i = odd * step; i < list.length; i += step * 2) out.push(...list.slice(i, i + step));
  return out;
}

/** 나무 그림자는 잎 판의 절반만 그린다: 땅에 번진 그림자로는 차이가 거의 보이지 않고, 그림자 지도에서 잎이 차지하는 값이 준다. */
export function thinShadow(mesh: T.InstancedMesh) {
  const g = mesh.geometry, all = g.attributes.position.count, half = Math.ceil(all / 12) * 6;
  mesh.onBeforeShadow = () => g.setDrawRange(0, half);
  mesh.onAfterShadow = () => g.setDrawRange(0, Infinity);
}

/** 가운데 c, 바라보는 쪽 dir, 한 변 size의 판을 spin만큼 돌려 세운 네 꼭짓점. */
function facing(c: T.Vector3, dir: T.Vector3, size: number, spin: number) {
  const right = new T.Vector3(-dir.z, 0, dir.x); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize();
  const up = new T.Vector3().crossVectors(dir, right).normalize();
  if (up.y < 0) up.negate();
  const a = right.clone().multiplyScalar(Math.cos(spin)).addScaledVector(up, Math.sin(spin)), b = up.clone().multiplyScalar(Math.cos(spin)).addScaledVector(right, -Math.sin(spin));
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => c.clone().addScaledVector(a, x * size / 2).addScaledVector(b, y * size / 2));
}

/**
 * 활엽수의 잎(높이 1, 가지가 갈라지는 자리가 y = 0): 크기가 다른 뭉치 다섯에 판을 두른다. 위에서 내려다보는 화면이라 윗면을
 * 넉넉히 덮고, 뭉치 사이의 틈으로 가지와 땅이 비친다.
 */
export function crownGeometry(seed: number) {
  const rand = seeded(seed), cards = new Cards(), v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const heart = v(0, 0.3, 0);
  const shade = (p: T.Vector3) => { const out = Math.min(1, Math.hypot(p.x, p.z) / 0.62), up = Math.max(0, Math.min(1, (p.y + 0.05) / 0.9)); return 0.34 + 0.3 * out + 0.42 * up; };
  const turn = rand() * 6;
  const lumps: [T.Vector3, number, number][] = [[v(0, 0.56, 0), 0.4, 10]];
  for (let k = 0; k < 4; k++) { const a = turn + k * Math.PI / 2 + (rand() - 0.5) * 0.7, d = 0.3 + rand() * 0.14; lumps.push([v(Math.cos(a) * d, 0.2 + rand() * 0.26, Math.sin(a) * d), 0.26 + rand() * 0.08, 8]); }
  for (const [c, r, count] of lumps) for (let i = 0; i < count; i++) {
    // 구 위에 고르게(황금각), 아래쪽 뒤는 덜 두른다.
    const y = 1 - (i + 0.5) / count * 1.45, ring = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4 + rand() * 0.8;
    const dir = v(Math.cos(a) * ring, y, Math.sin(a) * ring);
    cards.quad(0, facing(c.clone().addScaledVector(dir, r * 0.62), dir, r * 1.75, rand() * 6), heart, shade);
  }
  return cards.build();
}

/** 침엽수의 잎(높이 1, 땅이 y = 0): 층마다 아래로 처진 가지 판을 둘러 세운다. 위로 갈수록 짧고 촘촘하다. */
export function firGeometry(seed: number) {
  const rand = seeded(seed), cards = new Cards(), v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const tiers = [[0.19, 0.27, 8], [0.33, 0.24, 8], [0.47, 0.2, 7], [0.61, 0.155, 6], [0.74, 0.11, 5], [0.86, 0.07, 4]] as const;
  const shade = (p: T.Vector3) => 0.4 + 0.42 * Math.min(1, Math.hypot(p.x, p.z) / 0.2) + 0.2 * p.y;
  tiers.forEach(([y, len, count], t) => {
    for (let i = 0; i < count; i++) {
      const a = (i + t * 0.5) / count * Math.PI * 2 + (rand() - 0.5) * 0.35, ca = Math.cos(a), sa = Math.sin(a), l = len * (0.86 + rand() * 0.28), w = l * 0.52, drop = l * (0.34 + rand() * 0.16);
      const rise = 0.075 - t * 0.004;
      // 줄기 쪽이 위, 끝이 아래로 처진 판. 가지의 결이 줄기에서 바깥으로 뻗는다.
      cards.quad(2, [v(ca * l - sa * w, y - drop, sa * l + ca * w), v(ca * l + sa * w, y - drop, sa * l - ca * w), v(sa * w * 0.5, y + rise, -ca * w * 0.5), v(-sa * w * 0.5, y + rise, ca * w * 0.5)], v(0, y - 0.1, 0), shade);
    }
  });
  const top = 1.02;
  for (const a of [0.3, 0.3 + Math.PI / 2]) { const c = Math.cos(a) * 0.05, s = Math.sin(a) * 0.05; cards.quad(2, [v(-c, 0.8, -s), v(c, 0.8, s), v(c * 0.3, top, s * 0.3), v(-c * 0.3, top, -s * 0.3)], v(0, 0.6, 0), () => 0.95); }
  return cards.build();
}

/** 침엽수 가지 안쪽의 어두운 심: 판 사이로 반대편이 훤히 비치지 않게 한다. */
export function firCore() {
  const g = new T.ConeGeometry(0.13, 0.72, 5, 1, true); g.translate(0, 0.52, 0);
  return g;
}

/** 덤불(반지름 1쯤, 땅이 y = 0): 엇갈려 선 판 셋과 위를 덮은 판 둘. */
export function bushGeometry(seed: number) {
  const rand = seeded(seed), cards = new Cards(), v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const shade = (p: T.Vector3) => 0.36 + 0.64 * Math.min(1, Math.max(0, p.y / 0.8));
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + rand() * 0.4, c = Math.cos(a) * 0.85, s = Math.sin(a) * 0.85; cards.quad(3, [v(-c, -0.05, -s), v(c, -0.05, s), v(c, 1.15, s), v(-c, 1.15, -s)], v(0, -0.3, 0), shade); }
  for (let k = 0; k < 3; k++) { const a = rand() * 6 + k * 2.1, dir = v(Math.cos(a) * 0.55, 0.8, Math.sin(a) * 0.55).normalize(); cards.quad(3, facing(v(Math.cos(a) * 0.3, 0.55, Math.sin(a) * 0.3), dir, 1.15, rand()), v(0, -0.3, 0), shade); }
  return cards.build();
}

/** 웃자란 풀 한 포기(높이 1.2쯤): 엇갈려 선 판 셋. */
export function tuftGeometry() {
  const cards = new Cards(), v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + 0.2, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55; cards.quad(1, [v(-c, 0, -s), v(c, 0, s), v(c * 1.15, 1.15, s * 1.15), v(-c * 1.15, 1.15, -s * 1.15)], v(0, -1.2, 0), p => 0.42 + 0.58 * Math.min(1, p.y)); }
  return cards.build();
}

/** 바위: 잘게 나눈 공을 잡음으로 울퉁불퉁하게 밀고 밑을 눌러 앉힌다. */
export function rockGeometry(seed: number) {
  const rand = seeded(seed), g = new T.IcosahedronGeometry(1, 1), pos = g.attributes.position, p = new T.Vector3(), dents = Array.from({ length: 7 }, () => new T.Vector3(rand() - 0.5, rand() * 0.8 - 0.2, rand() - 0.5).normalize());
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    // 몇 방향에서 깎인 면: 그 면 바깥으로 나온 만큼 눌러 평평한 자리가 생긴다.
    for (const d of dents) { const over = p.dot(d) - 0.72; if (over > 0) p.addScaledVector(d, -over); }
    p.y = Math.max(p.y, -0.45);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** 활엽수의 갈라진 가지(높이 1): 줄기 위에서 잎 뭉치 쪽으로 뻗는다. 줄기와 한 모양으로 합친다. */
export function trunkGeometry() {
  const parts: T.BufferGeometry[] = [];
  const trunk = new T.CylinderGeometry(0.11, 0.24, 1, 7, 3); trunk.translate(0, 0.5, 0);
  // 밑동은 넓게 퍼지고 가운데가 살짝 휜다.
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), k = Math.sin(y * Math.PI) * 0.07; pos.setX(i, pos.getX(i) * (y < 0.05 ? 1.35 : 1) + k); pos.setZ(i, pos.getZ(i) * (y < 0.05 ? 1.35 : 1)); }
  trunk.computeVertexNormals();
  parts.push(trunk.toNonIndexed());
  for (let k = 0; k < 4; k++) {
    const b = new T.CylinderGeometry(0.03, 0.075, 0.42, 4, 1, true); b.translate(0, 0.21, 0); b.rotateZ(0.85); b.rotateY(k * 1.57 + 0.4); b.translate(0, 0.84, 0);
    parts.push(b.toNonIndexed());
  }
  const g = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return g;
}

/** 잎 재질: 한 장을 모든 나무와 덤불이 나눠 쓴다. 잎의 가장자리는 MSAA로 매끈하게 다듬는다. */
export function leafMaterial() {
  return leafy(new T.MeshStandardMaterial({ map: leafCards(), vertexColors: true, roughness: 0.92, alphaTest: 0.42, alphaToCoverage: true, side: T.DoubleSide }));
}
