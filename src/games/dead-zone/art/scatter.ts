import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, type Decal, type DecalKind, type Solid } from '../world';
import { PALETTE } from './kit';
import { bushGeometry, crownGeometry, firCore, firGeometry, leafMaterial, rockGeometry, trunkGeometry, thinShadow, tuftGeometry } from './foliage';
import { leafy as clearOfPlayer, weathered } from './surface';
import { blotDecal, crackDecal, leavesDecal, potholeDecal } from './textures';

/**
 * 수가 많은 것(나무·잡초·쓰레기·바닥 자국)은 종류마다 InstancedMesh 하나로 그린다.
 * 색은 인스턴스마다 조금씩 달리 준다(같은 모양이 똑같아 보이지 않게).
 */

type Item = { x: number; y: number; z: number; rx?: number; ry: number; rz?: number; sx: number; sy?: number; sz?: number; color?: string };

/**
 * 어디에 넣는가: 묶음 하나, 또는 자리마다 묶음을 돌려주는 함수(10단계, art/chunks.ts의 칸). 함수면 칸마다
 * InstancedMesh를 따로 만들어 먼 칸·화면 밖 칸의 나무는 그리지 않는다.
 */
export type Place = T.Object3D | ((x: number, z: number) => T.Object3D);

function instanced(place: Place, geometry: T.BufferGeometry, material: T.Material, items: Item[], cast: boolean): T.InstancedMesh[] {
  const made: T.InstancedMesh[] = [];
  if (!items.length) return made;
  const buckets = new Map<T.Object3D, Item[]>();
  for (const it of items) {
    const parent = typeof place === 'function' ? place(it.x, it.z) : place;
    const list = buckets.get(parent);
    if (list) list.push(it); else buckets.set(parent, [it]);
  }
  const o = new T.Object3D(), c = new T.Color();
  for (const [parent, list] of buckets) {
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.rotation.set(it.rx ?? 0, it.ry, it.rz ?? 0);
      o.scale.set(it.sx, it.sy ?? it.sx, it.sz ?? it.sx);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (it.color) mesh.setColorAt(i, c.set(it.color));
    });
    mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    // 칸마다 나눴으니 그 칸 인스턴스만 감싸는 구로 화면 밖 칸을 건너뛴다.
    mesh.computeBoundingSphere();
    parent.add(mesh);
    made.push(mesh);
  }
  return made;
}

const pick = <V,>(list: readonly V[], r: number) => list[Math.floor(r * list.length) % list.length];
const standard = (o: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ roughness: 0.9, flatShading: true, ...o });

/** 떨어져 나온 차체 조각의 색. 차의 색 가운데 흰 것은 뺐다(바닥에서 종잇장처럼 튄다). */
export const PANELS = ['#6e3d32', '#3f5361', '#8a8779', '#5a5e45', '#7b7468', '#55626a'];

/** 바닥에 떨어진 천·종이: 잘게 나눈 판을 구김만큼 들어 올리고 가장자리를 흩뜨린다. 바닥 장식과 길가 소품이 함께 쓴다. */
export function clothShape(w: number, d: number, nx: number, nz: number, lift: number, seed: number) {
  const rand = seeded(seed), g = new T.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, p = rand() * 9, q = rand() * 9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), rim = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2)) > 0.98 ? 1 : 0;
    const fold = Math.abs(Math.sin(x / w * 7 + z / d * 4 + p)) * 0.6 + Math.abs(Math.sin(z / d * 9 - x / w * 3 + q)) * 0.4;
    pos.setXYZ(i, x + rim * (rand() - 0.5) * w * 0.09, 0.012 + lift * fold * (1 - rim * 0.75), z + rim * (rand() - 0.5) * d * 0.09);
  }
  g.computeVertexNormals();
  return g;
}

/** 깨진 콘크리트 조각 한 무더기: 큰 조각 하나와 잔조각 셋. */
export function chunksShape() {
  const rand = seeded(23), parts = [[0, 0, 0.2], [0.27, 0.12, 0.1], [-0.2, 0.2, 0.08], [0.1, -0.26, 0.11]].map(([x, z, r]) => {
    const g = new T.BoxGeometry(r * 2, r * 1.1, r * 1.5), pos = g.attributes.position, jog = new Map<string, number[]>();
    for (let i = 0; i < pos.count; i++) {
      const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(3)).join();
      let j = jog.get(key); if (!j) jog.set(key, j = [0, 1, 2].map(() => (rand() - 0.5) * r * 0.45));
      pos.setXYZ(i, pos.getX(i) + j[0], pos.getY(i) + j[1], pos.getZ(i) + j[2]);
    }
    g.rotateY(rand() * 3); g.rotateZ((rand() - 0.5) * 0.7); g.translate(x, r * 0.45, z);
    return g.toNonIndexed();
  });
  const out = mergeGeometries(parts)!;
  out.computeVertexNormals();
  return out;
}

/**
 * 나무: 활엽수·침엽수(잎 무리를 그린 판, art/foliage.ts), 마른 나무(잎 없이 가지만), 바위.
 * 마른 나무는 동네(half 안쪽)의 활엽수 일부로, 버려진 동네의 쓸쓸함을 더한다.
 */
const FIR = ['#5c6b4c', '#667452', '#546349', '#6c7550'];
export function buildNature(scene: Place, solids: Solid[], half: number) {
  const rand = seeded(5);
  const trees = solids.filter(s => s.kind === 'tree'), pines = solids.filter(s => s.kind === 'pine'), rocks = solids.filter(s => s.kind === 'rock');
  const inside = (s: Solid) => Math.abs(s.x) < half && Math.abs(s.z) < half;
  const dead = trees.filter(s => (s.variant ?? 0) === 3 && inside(s)), leafy = trees.filter(s => !dead.includes(s));

  const leaves = leafMaterial();
  instanced(scene, trunkGeometry(), standard({ color: PALETTE.bark }), trees.map(s => ({ x: s.x, y: 0, z: s.z, ry: rand() * 6, sx: dead.includes(s) ? 1.1 : (s.h ?? 6) / 6.5, sy: (s.h ?? 6) * (dead.includes(s) ? 0.8 : 0.5) })), true);
  const spruce = new T.CylinderGeometry(0.06, 0.2, 1, 6); spruce.translate(0, 0.5, 0);
  instanced(scene, spruce, standard({ color: PALETTE.bark }), pines.map(s => ({ x: s.x, y: 0, z: s.z, ry: rand() * 6, sx: 1, sy: (s.h ?? 7) * 0.6 })), true);

  // 잎: 모양을 둘씩 두고 자리마다 돌리고 늘여, 나란히 선 나무가 똑같아 보이지 않게 한다.
  for (const k of [0, 1]) for (const m of instanced(scene, crownGeometry(31 + k * 58), leaves, leafy.filter((_, i) => i % 2 === k).map(s => {
    const h = s.h ?? 6, wide = h * (0.68 + rand() * 0.14);
    return { x: s.x, y: h * 0.3, z: s.z, ry: rand() * 6, sx: wide, sy: h * (0.68 + rand() * 0.12), sz: wide * (0.9 + rand() * 0.2), color: pick(PALETTE.leaf, ((s.variant ?? 0) + rand()) / 4) };
  }), true)) thinShadow(m);
  for (const k of [0, 1]) for (const m of instanced(scene, firGeometry(17 + k * 44), leaves, pines.filter((_, i) => i % 2 === k).map(s => {
    const h = s.h ?? 7, wide = h * (0.98 + rand() * 0.2);
    return { x: s.x, y: 0, z: s.z, ry: rand() * 6, sx: wide, sy: h * 1.04, color: pick(FIR, rand()) };
  }), true)) thinShadow(m);
  instanced(scene, firCore(), clearOfPlayer(new T.MeshStandardMaterial({ color: '#1c231a', roughness: 1 })), pines.map(s => ({ x: s.x, y: 0, z: s.z, ry: s.x, sx: s.h ?? 7, sy: s.h ?? 7 })), false);

  // 마른 나무 가지: 줄기 위쪽에서 비스듬히 뻗는다.
  const branch = new T.CylinderGeometry(0.03, 0.07, 1, 5); branch.translate(0, 0.5, 0);
  instanced(scene, branch, standard({ color: '#55493c' }), dead.flatMap(s => {
    const h = (s.h ?? 6) * 0.8;
    return Array.from({ length: 6 }, (_, k) => ({ x: s.x, y: h * (0.45 + k * 0.09), z: s.z, ry: k * 2.1 + rand(), rz: 0.55 + rand() * 0.5, sx: 1, sy: h * (0.45 - k * 0.04) }));
  }), true);

  instanced(scene, rockGeometry(5), weathered(standard({ color: '#ffffff' })), rocks.map(s => ({ x: s.x, y: (s.r ?? 1) * 0.3, z: s.z, ry: s.x * 3, sx: s.r ?? 1, sy: (s.r ?? 1) * 0.7, color: rand() < 0.5 ? PALETTE.rock : '#6e6c65' })), true);
}

interface Spec {
  geometry: T.BufferGeometry;
  material: T.Material;
  /** 크기 배율(장식의 s에 곱한다). 바닥 자국은 [가로, 세로]. */
  size: number | [number, number];
  colors?: readonly string[];
  cast?: boolean;
  /** 바닥 자국(땅에 눕힌 판). 띠 위에 겹쳐 그리도록 살짝 띄운다. */
  flat?: boolean;
}

function flatPlane() { const g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; }
function decalMaterial(map: T.Texture, color: string, opacity: number) {
  return new T.MeshStandardMaterial({ map, color, transparent: true, opacity, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
const lifted = (g: T.BufferGeometry, y: number) => { g.translate(0, y, 0); return g; };

/**
 * 바닥 장식을 그린다. 그림자를 드리우는 작은 장식 묶음을 돌려준다(13단계: 품질 단계 low에서 그림자를 끈다). indoor면 잔해에 실내의 때와 창빛을 입힌다.
 */
export function buildDecals(scene: Place, decals: Decal[], surfaceAt: (x: number, z: number) => number, indoor = false): T.InstancedMesh[] {
  const casters: T.InstancedMesh[] = [];
  const blot = blotDecal();
  const can = new T.CylinderGeometry(0.05, 0.05, 0.14, 6); can.rotateZ(Math.PI / 2); can.translate(0, 0.05, 0);
  const tire = new T.TorusGeometry(0.32, 0.12, 6, 12); tire.rotateX(Math.PI / 2); tire.translate(0, 0.12, 0);
  const branch = new T.CylinderGeometry(0.035, 0.06, 1.5, 5); branch.rotateZ(Math.PI / 2); branch.translate(0, 0.06, 0);
  const coneG = new T.ConeGeometry(0.16, 0.55, 10); coneG.translate(0, 0.3, 0);
  // 쓰레기봉투: 찌그러진 덩어리 위에 묶은 매듭.
  const sack = new T.DodecahedronGeometry(0.32, 0); sack.scale(1.05, 0.78, 0.9); sack.translate(0, 0.22, 0);
  const knot = new T.ConeGeometry(0.08, 0.16, 5); knot.translate(0, 0.5, 0);
  const bag = mergeGeometries([sack, knot.toNonIndexed()])!;
  const debris = chunksShape();
  const stone = new T.DodecahedronGeometry(0.16, 0); stone.scale(1, 0.7, 1); stone.translate(0, 0.08, 0);
  const glass = new T.CircleGeometry(0.12, 3); glass.rotateX(-Math.PI / 2); glass.translate(0, 0.012, 0);
  const paper = clothShape(0.3, 0.21, 3, 2, 0.035, 3), weeds = tuftGeometry(), blades = leafMaterial();

  const specs: Record<DecalKind, Spec> = {
    debris: { geometry: debris, material: weathered(standard(), indoor), size: 1, colors: ['#837f74', '#6f6c65', '#8f897b'], cast: true },
    bush: { geometry: bushGeometry(9), material: blades, size: 0.85, colors: PALETTE.leaf, cast: true },
    grass: { geometry: weeds, material: blades, size: 0.55, colors: ['#6f7a4a', '#7d8350', '#636d42'] },
    weeds: { geometry: weeds, material: blades, size: 0.95, colors: ['#8e8656', '#7a7a4c', '#9a9060', '#6d7346'], cast: true },
    paper: { geometry: paper, material: standard({ side: T.DoubleSide }), size: 1, colors: ['#a7a190', '#918b7b', '#b5ae9c'] },
    tire: { geometry: tire, material: standard({ color: PALETTE.tire }), size: 1, cast: true },
    bag: { geometry: bag, material: standard({ roughness: 0.35 }), size: 1, colors: ['#3a3d3c', '#3e4d40', '#4f5150', '#2f3236', '#5a5546'], cast: true },
    can: { geometry: can, material: standard({ roughness: 0.4, metalness: 0.5 }), size: 1, colors: ['#8d3a2e', '#9a9c98', '#3f5a78'] },
    part: { geometry: clothShape(1.05, 0.65, 4, 3, 0.1, 12), material: weathered(standard({ roughness: 0.6, metalness: 0.25, side: T.DoubleSide })), size: 1, colors: PANELS, cast: true },
    plank: { geometry: lifted(new T.BoxGeometry(1.6, 0.05, 0.15), 0.03), material: standard(), size: 1, colors: PALETTE.wood, cast: true },
    block: { geometry: lifted(new T.BoxGeometry(0.4, 0.2, 0.2), 0.1), material: standard(), size: 1, colors: ['#8f8b80', '#9c988d'], cast: true },
    glass: { geometry: glass, material: standard({ roughness: 0.15, metalness: 0.4, side: T.DoubleSide }), size: 1, colors: ['#8a9a9c', '#6f8083'] },
    cone: { geometry: coneG, material: standard({ roughness: 0.7 }), size: 1, colors: ['#b5612f', '#a8582c'], cast: true },
    leaves: { geometry: flatPlane(), material: decalMaterial(leavesDecal(), '#ffffff', 0.95), size: 1.6, flat: true },
    crack: { geometry: flatPlane(), material: decalMaterial(crackDecal(), '#ffffff', 0.6), size: 2.2, flat: true },
    pothole: { geometry: flatPlane(), material: decalMaterial(potholeDecal(), '#ffffff', 0.9), size: 1.2, flat: true },
    oil: { geometry: flatPlane(), material: decalMaterial(blot, '#141414', 0.6), size: 1.6, flat: true },
    stain: { geometry: flatPlane(), material: decalMaterial(blot, '#3a1712', 0.82), size: [1.5, 0.9], flat: true },
    ash: { geometry: flatPlane(), material: decalMaterial(blot, '#1f1c19', 0.9), size: 1.5, flat: true },
    tarp: { geometry: clothShape(1.9, 1.35, 9, 7, 0.13, 8), material: weathered(standard({ roughness: 0.7, side: T.DoubleSide })), size: 1, colors: ['#4a5c66', '#56605a'], cast: true },
    stone: { geometry: stone, material: standard(), size: 1, colors: ['#7c7a72', '#6c6a63', '#8a877e'], cast: true },
    box: { geometry: lifted(new T.BoxGeometry(0.5, 0.36, 0.42), 0.18), material: standard(), size: 1, colors: ['#9a8463', '#8a7658', '#a48f6c'], cast: true },
    branch: { geometry: branch, material: standard({ color: '#55493c' }), size: 1, cast: true },
    case: { geometry: lifted(new T.BoxGeometry(0.62, 0.22, 0.42), 0.11), material: standard({ roughness: 0.6 }), size: 1, colors: ['#5b3b2e', '#2f3c52', '#6b2f2f', '#3f3b36'], cast: true },
  };
  const rand = seeded(17);
  for (const [kind, spec] of Object.entries(specs) as [DecalKind, Spec][]) {
    const list = decals.filter(d => d.kind === kind);
    const [sx, sz] = typeof spec.size === 'number' ? [spec.size, spec.size] : spec.size;
    const made = instanced(scene, spec.geometry, spec.material, list.map(d => ({
      x: d.x, y: surfaceAt(d.x, d.z) + (spec.flat ? 0.006 : 0), z: d.z, ry: d.rot,
      sx: sx * d.s, sy: spec.flat ? 1 : d.s, sz: sz * d.s,
      color: spec.colors ? pick(spec.colors, rand()) : undefined,
    })), !!spec.cast);
    if (spec.cast) casters.push(...made);
  }
  return casters;
}
