import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, type Decal, type DecalKind, type Solid } from '../world';
import { PALETTE } from './kit';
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

/** 웃자란 잡초 한 덤불: 가늘고 긴 삼각뿔 여섯 개를 기울여 묶은 한 덩어리. */
function weedGeometry() {
  const parts: T.BufferGeometry[] = [];
  const blades = [[0, 0, 1.3, 0], [0.2, 0.08, 1, 0.35], [-0.18, 0.1, 1.1, -0.3], [0.06, -0.2, 0.85, 0.28], [-0.1, -0.14, 1.15, -0.22], [0.16, -0.1, 0.75, 0.45]];
  for (const [x, z, h, tilt] of blades) {
    const g = new T.ConeGeometry(0.11, h, 3);
    g.translate(0, h / 2, 0); g.rotateZ(tilt); g.rotateX(tilt * 0.6); g.translate(x, 0, z);
    parts.push(g.toNonIndexed());
  }
  const out = new T.BufferGeometry();
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count; g.dispose();
  }
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return out;
}

/**
 * 나무: 활엽수(덩어리 셋), 소나무(원뿔 셋), 마른 나무(잎 없이 가지만), 바위.
 * 마른 나무는 동네(half 안쪽)의 활엽수 일부로, 버려진 동네의 쓸쓸함을 더한다.
 */
export function buildNature(scene: Place, solids: Solid[], half: number) {
  const rand = seeded(5);
  const trees = solids.filter(s => s.kind === 'tree'), pines = solids.filter(s => s.kind === 'pine'), rocks = solids.filter(s => s.kind === 'rock');
  const inside = (s: Solid) => Math.abs(s.x) < half && Math.abs(s.z) < half;
  const dead = trees.filter(s => (s.variant ?? 0) === 3 && inside(s)), leafy = trees.filter(s => !dead.includes(s));

  const trunk = new T.CylinderGeometry(0.14, 0.24, 1, 6); trunk.translate(0, 0.5, 0);
  instanced(scene, trunk, standard({ color: PALETTE.bark }), [...trees, ...pines].map(s => ({ x: s.x, y: 0, z: s.z, ry: rand() * 6, sx: dead.includes(s) ? 1.1 : 1, sy: (s.h ?? 6) * (s.kind === 'pine' ? 0.35 : dead.includes(s) ? 0.8 : 0.5) })), true);

  const crown = new T.IcosahedronGeometry(1, 0);
  instanced(scene, crown, standard({ color: '#ffffff' }), leafy.flatMap(s => {
    const h = s.h ?? 6, v = s.variant ?? 0;
    return [[0, 0.62, 0, 0.34], [0.7, 0.74, -0.4, 0.24], [-0.5, 0.8, 0.45, 0.22]].map(([dx, y, dz, k]) => ({
      x: s.x + dx * (h / 6), y: h * y, z: s.z + dz * (h / 6), ry: rand() * 6, rx: rand() * 0.6,
      sx: h * k * (0.9 + rand() * 0.2), sy: h * k * (0.75 + rand() * 0.2), color: pick(PALETTE.leaf, (v + rand()) / 4),
    }));
  }), true);

  const cone = new T.ConeGeometry(1, 1, 7);
  instanced(scene, cone, standard({ color: '#ffffff' }), pines.flatMap(s => {
    const h = s.h ?? 7, color = pick(PALETTE.pine, rand());
    return [0, 1, 2].map(k => ({ x: s.x, y: h * (0.4 + k * 0.19), z: s.z, ry: s.x + k, sx: h * (0.25 - k * 0.055), sy: h * 0.34, color }));
  }), true);

  // 마른 나무 가지: 줄기 위쪽에서 비스듬히 뻗는다.
  const branch = new T.CylinderGeometry(0.03, 0.07, 1, 5); branch.translate(0, 0.5, 0);
  instanced(scene, branch, standard({ color: '#55493c' }), dead.flatMap(s => {
    const h = (s.h ?? 6) * 0.8;
    return Array.from({ length: 6 }, (_, k) => ({ x: s.x, y: h * (0.45 + k * 0.09), z: s.z, ry: k * 2.1 + rand(), rz: 0.55 + rand() * 0.5, sx: 1, sy: h * (0.45 - k * 0.04) }));
  }), true);

  const rock = new T.DodecahedronGeometry(1, 0);
  instanced(scene, rock, standard({ color: '#ffffff' }), rocks.map(s => ({ x: s.x, y: (s.r ?? 1) * 0.3, z: s.z, ry: s.x * 3, sx: s.r ?? 1, sy: (s.r ?? 1) * 0.7, color: rand() < 0.5 ? PALETTE.rock : '#6e6c65' })), true);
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
 * 바닥 장식을 그린다. 그림자를 드리우는 작은 장식 묶음을 돌려준다(13단계: 품질 단계 low에서 그림자를 끈다).
 */
export function buildDecals(scene: Place, decals: Decal[], surfaceAt: (x: number, z: number) => number): T.InstancedMesh[] {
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
  const debris = new T.DodecahedronGeometry(0.22, 0); debris.scale(1, 0.55, 0.85); debris.translate(0, 0.08, 0);
  const stone = new T.DodecahedronGeometry(0.16, 0); stone.scale(1, 0.7, 1); stone.translate(0, 0.08, 0);
  const glass = new T.CircleGeometry(0.12, 3); glass.rotateX(-Math.PI / 2); glass.translate(0, 0.012, 0);
  const paper = new T.PlaneGeometry(0.32, 0.24); paper.rotateX(-Math.PI / 2); paper.translate(0, 0.012, 0);
  const weeds = weedGeometry();

  const specs: Record<DecalKind, Spec> = {
    debris: { geometry: debris, material: standard(), size: 1, colors: ['#9b978c', '#85817a', '#a8a294'], cast: true },
    bush: { geometry: lifted(new T.IcosahedronGeometry(0.6, 0), 0.3), material: standard(), size: 1, colors: PALETTE.leaf, cast: true },
    grass: { geometry: weeds, material: standard(), size: 0.6, colors: ['#6f7a4a', '#7d8350', '#636d42'] },
    weeds: { geometry: weeds, material: standard(), size: 1, colors: ['#8e8656', '#7a7a4c', '#9a9060', '#6d7346'], cast: true },
    paper: { geometry: paper, material: standard({ side: T.DoubleSide }), size: 1, colors: ['#c9c4b4', '#b3ad9d', '#d6d0bf'] },
    tire: { geometry: tire, material: standard({ color: PALETTE.tire }), size: 1, cast: true },
    bag: { geometry: bag, material: standard({ roughness: 0.35 }), size: 1, colors: ['#3a3d3c', '#3e4d40', '#4f5150', '#2f3236', '#5a5546'], cast: true },
    can: { geometry: can, material: standard({ roughness: 0.4, metalness: 0.5 }), size: 1, colors: ['#8d3a2e', '#9a9c98', '#3f5a78'] },
    part: { geometry: lifted(new T.BoxGeometry(1.05, 0.05, 0.65), 0.03), material: standard({ roughness: 0.6, metalness: 0.25 }), size: 1, colors: PALETTE.car, cast: true },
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
    tarp: { geometry: lifted(new T.BoxGeometry(1.9, 0.03, 1.3), 0.03), material: standard({ roughness: 0.7 }), size: 1, colors: ['#4f6a7c', '#56707e'] },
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
