import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Field } from '../districtWorld';
import { seeded, type Solid } from '../world';
import type { BuildingTextures } from './buildings';
import type { Chunks } from './chunks';
import { box, cylinder, mat, mergeStatic, PALETTE, prism } from './kit';

/**
 * 14단계 구역 소품의 그림: 붉은 헛간, 건초, 허수아비, 밭(고랑과 마른 작물). 바깥 이미지 없이 코드로 짓는다.
 * 헛간·건초·허수아비는 다른 정적 물체처럼 칸마다 합친다(scene.ts). 밭은 FieldLayer가 칸에 넣고, 작물 수는 품질 단계가 정한다.
 */

/**
 * 붉은 헛간(22단계부터 남쪽 옆문으로 들어간다. 문짝은 art/interior.ts): 바랜 붉은 판벽, 흰 모서리 띠, 꺾인 박공지붕(용마루는 x 방향), 문 쪽 벽(rot의 방향,
 * 기본 서쪽)의 큰 미닫이문과 흰 X 띠, 그 옆 막아 둔 쪽문, 위쪽 건초 창.
 */
export function barn(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 12, d = s.d ?? 9, wallH = Math.min(4, (s.h ?? 6) * 0.62), top = s.h ?? 6;
  const side = (s.rot ?? -Math.PI / 2) > 0 ? 1 : -1; // 문이 있는 벽: −1 서쪽(−x), 1 동쪽(+x)
  // 재질은 다섯(벽·짙은 문·흰 띠·지붕·기초)만 쓴다. 헛간은 가림 건물이라 재질마다 그리기 호출이 하나씩 든다.
  const red = mat('#7a3427', { map: tx.wood, tile: [1, 2.4] });
  const dark = mat('#4e2b22', { map: tx.wood, tile: [1, 2.2] });
  const white = mat('#cfc8b6', { roughness: 0.85 });
  const roofMat = mat('#4a4d4f', { roughness: 0.7, metalness: 0.35 });
  box(g, w + 0.2, 0.3, d + 0.2, 0, 0.15, 0, mat('#7d7a72'));
  box(g, w, wallH, d, 0, wallH / 2 + 0.3, 0, red);
  // 모서리 흰 띠
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.2, wallH, 0.2, x * (w / 2), wallH / 2 + 0.3, z * (d / 2), white, false);
  // 꺾인 박공(옆모습 x=z 방향, y 위): 처마 → 꺾임 → 용마루
  const eave = wallH + 0.3, knee = eave + (top - eave) * 0.62, half = d / 2 + 0.35;
  const profile: [number, number][] = [[-half, eave], [-d * 0.32, knee], [0, top + 0.6], [d * 0.32, knee], [half, eave]];
  const gableShape: [number, number][] = [[-d / 2, 0], [-d * 0.32, knee - eave], [0, top + 0.6 - eave], [d * 0.32, knee - eave], [d / 2, 0]];
  for (const end of [-1, 1]) {
    const gable = new T.Mesh(prism(gableShape, 0.12), red);
    gable.rotation.y = Math.PI / 2; gable.position.set(end * (w / 2 - 0.06), eave, 0);
    gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [z0, y0] = profile[i], [z1, y1] = profile[i + 1];
    const len = Math.hypot(z1 - z0, y1 - y0);
    const panel = box(g, w + 0.5, 0.12, len, 0, (y0 + y1) / 2, (z0 + z1) / 2, roofMat);
    panel.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
  }
  // 문 쪽 벽: 큰 미닫이문(닫힘)과 X 띠, 그 위 건초 창
  const fx = side * (w / 2 + 0.03), door = Math.min(4.2, d * 0.5), dz = -d * 0.12;
  box(g, 0.08, 3.2, door, fx, 0.3 + 1.6, dz, dark, false);
  box(g, 0.1, 0.16, door + 0.3, fx + side * 0.02, 0.3 + 3.25, dz, dark, false);
  for (const sign of [-1, 1]) {
    const bar = box(g, 0.1, 0.16, Math.hypot(door, 3.2) - 0.2, fx + side * 0.03, 0.3 + 1.6, dz, white, false);
    bar.rotation.x = sign * Math.atan2(3.2, door);
  }
  box(g, 0.1, 0.12, door, fx + side * 0.03, 0.3 + 0.06, dz, white, false);
  box(g, 0.1, 0.12, door, fx + side * 0.03, 0.3 + 3.14, dz, white, false);
  box(g, 0.08, 1.1, 1.4, fx, knee - 0.1, 0, dark, false);
  box(g, 0.1, 0.12, 1.6, fx + side * 0.02, knee + 0.5, 0, white, false);
  // 남쪽 옆문(22단계): 어두운 속과 흰 테두리, 디딤판
  const front = d / 2 + 0.02;
  box(g, 1.2, 2.2, 0.06, 0, 0.3 + 1.1, front, mat(PALETTE.interior), false);
  for (const sx of [-1, 1]) box(g, 0.14, 2.3, 0.12, sx * 0.67, 0.3 + 1.15, front, white, false);
  box(g, 1.48, 0.14, 0.12, 0, 0.3 + 2.33, front, white, false);
  box(g, 1.4, 0.3, 0.4, 0, 0.15, d / 2 + 0.2, dark);
  // 막아 둔 서쪽 쪽문
  const sz = d * 0.29;
  box(g, 0.08, 2.2, 1.2, fx, 0.3 + 1.1, sz, dark, false);
  box(g, 0.1, 0.12, 1.4, fx + side * 0.02, 0.3 + 2.26, sz, white, false);
}

/**
 * 건초: 둥근 것(r, 눕혀 둔 둥근 더미)과 네모 더미(variant 1, w·d·h에 작은 묶음을 쌓는다). 재질은 둘(밝은·짙은 짚)이고
 * 칸마다 합칠 때 한 덩어리씩 되도록 그림자 설정도 같게 둔다(허수아비 머리·손도 같은 짚 재질).
 */
export function hay(g: T.Group, s: Solid) {
  const straw = mat('#b39858', { roughness: 1 }), strawDark = mat('#9a7f48', { roughness: 1 });
  if ((s.variant ?? 0) === 1) {
    const w = s.w ?? 2.4, d = s.d ?? 1.2, h = s.h ?? 1.2, along = w >= d, len = Math.max(w, d), deep = Math.min(w, d);
    const rand = seeded(Math.round(s.x * 13 + s.z * 7));
    const rows = Math.max(1, Math.round(h / 0.45)), per = Math.max(1, Math.round(len / 0.9));
    for (let r = 0; r < rows; r++) for (let k = 0; k < per - (r % 2); k++) {
      const t = -len / 2 + (len / per) * (k + 0.5 + (r % 2) * 0.5), bw = len / per - 0.04;
      const b = box(g, along ? bw : deep, 0.42, along ? deep : bw, along ? t : 0, 0.21 + r * 0.43, along ? 0 : t, rand() < 0.5 ? straw : strawDark);
      b.rotation.y = (rand() - 0.5) * 0.08;
    }
    return;
  }
  const r = s.r ?? 0.75, len = (s.h ?? 1.4);
  const bale = new T.Group(); bale.rotation.y = s.rot ?? 0; g.add(bale);
  const body = cylinder(bale, r, r, len, 0, r, 0, straw, 12);
  body.rotation.z = Math.PI / 2;
  for (const end of [-1, 1]) {
    const face = cylinder(bale, r * 0.92, r * 0.92, 0.03, end * (len / 2 + 0.005), r, 0, strawDark, 12);
    face.rotation.z = Math.PI / 2;
  }
  // 바랜 끈 두 줄
  for (const x of [-len * 0.25, len * 0.25]) {
    const band = cylinder(bale, r + 0.01, r + 0.01, 0.05, x, r, 0, strawDark, 12);
    band.rotation.z = Math.PI / 2;
  }
}

/** 허수아비: 기둥과 가로대, 자루 머리, 낡은 외투와 모자. 몸은 살짝 기운다. */
export function scarecrow(g: T.Group, s: Solid) {
  const h = s.h ?? 2.2, v = s.variant ?? 0;
  const wood = mat('#5c4b3a', { roughness: 0.95 });
  const coat = mat(v === 1 ? '#4c5a5e' : '#6b5a3a', { roughness: 1 });
  const body = new T.Group(); body.rotation.set(0.05, s.rot ?? 0, v === 1 ? -0.08 : 0.06); g.add(body);
  box(body, 0.1, h, 0.1, 0, h / 2, 0, wood);
  const straw = mat('#b39858', { roughness: 1 });
  box(body, 1.5, 0.08, 0.08, 0, h * 0.72, 0, wood);
  box(body, 0.62, 0.78, 0.3, 0, h * 0.62, 0, coat);
  for (const x of [-1, 1]) {
    const sleeve = box(body, 0.42, 0.16, 0.2, x * 0.5, h * 0.7, 0, coat);
    sleeve.rotation.z = x * -0.25;
    box(body, 0.12, 0.14, 0.12, x * 0.74, h * 0.66, 0, straw);
  }
  const head = new T.Mesh(new T.IcosahedronGeometry(0.2, 0), straw);
  head.position.set(0, h * 0.9, 0); head.castShadow = true; body.add(head);
  cylinder(body, 0.34, 0.34, 0.04, 0, h * 0.97, 0, wood, 10);
  cylinder(body, 0.15, 0.18, 0.2, 0, h * 1.03, 0, wood, 8);
}

/** 정적 물체로 그리는 구역 소품(scene.ts의 buildSolid가 여기로 보낸다). */
export function districtProp(g: T.Group, tx: BuildingTextures, s: Solid) {
  if (s.kind === 'barn') barn(g, tx, s);
  else if (s.kind === 'hay') hay(g, s);
  else if (s.kind === 'scarecrow') scarecrow(g, s);
}

const hashRank = (x: number, z: number) => {
  let h = Math.imul(Math.round(x * 100) | 0, 374761393) + Math.imul(Math.round(z * 100) | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** 마른 옥수숫대 하나: 줄기와 잎 둘을 한 도형으로(인스턴스 하나로 그린다). 높이 1, 밑동이 원점. */
function stalkGeometry() {
  const stalk = new T.BoxGeometry(0.06, 1, 0.06).toNonIndexed(); stalk.translate(0, 0.5, 0);
  const leaves = [[0.45, 0.4, -0.5], [0.67, 0.4 + Math.PI, -0.7]].map(([y, ry, rz]) => {
    const leaf = new T.PlaneGeometry(0.5, 0.09).toNonIndexed();
    leaf.translate(0.25, 0, 0); leaf.rotateZ(rz); leaf.rotateY(ry); leaf.translate(0, y, 0);
    return leaf;
  });
  const parts = [stalk, ...leaves];
  for (const g of parts) g.deleteAttribute('uv');
  const merged = mergeGeometries(parts, false)!;
  parts.forEach(g => g.dispose());
  return merged;
}

/**
 * 밭: 고랑(z 방향 흙 두둑)과 마른 옥수숫대. 두둑·바닥은 한 재질로 합쳐 칸에 넣는다. 작물은 밭마다 InstancedMesh 하나이고,
 * 미리 섞어 둔 순서의 앞쪽 몫만 그린다(setShare, 품질 단계). 그림자는 드리우지 않는다(작은 장식).
 */
export class FieldLayer {
  private readonly crops: { mesh: T.InstancedMesh; total: number }[] = [];
  constructor(chunks: Chunks, fields: readonly Field[], surface: (x: number, z: number) => number) {
    const soil = mat('#4f4134', { roughness: 1 });
    const stalkGeo = stalkGeometry();
    const stalkMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: T.DoubleSide, flatShading: true });
    const o = new T.Object3D(), c = new T.Color();
    for (const f of fields) {
      const y0 = surface(f.x, f.z);
      const group = new T.Group(); group.position.set(f.x, y0, f.z);
      const pitch = 0.85, rows = Math.floor(f.w / pitch);
      box(group, f.w - 0.2, 0.02, f.d - 0.2, 0, 0.01, 0, soil, false);
      const xs: number[] = [];
      for (let i = 0; i < rows; i++) {
        const x = -f.w / 2 + pitch * (i + 0.5) + (f.w - rows * pitch) / 2;
        xs.push(x);
        box(group, 0.42, 0.14, f.d - 0.5, x, 0.07, 0, soil, false);
      }
      chunks.at(f.x, f.z, f.w / 2, f.d / 2).add(mergeStatic(group));
      if (!f.crop) continue;
      // 줄기: 두둑마다 0.45m 간격, 군데군데 빠지고 쓰러졌다.
      const rand = seeded(Math.round(f.x * 31 + f.z * 17));
      const items: { x: number; z: number; h: number; rx: number; rz: number; ry: number; color: string; rank: number }[] = [];
      for (const x of xs) for (let z = -f.d / 2 + 0.5; z < f.d / 2 - 0.4; z += 0.45) {
        if (rand() < 0.14) continue;
        const fallen = rand() < 0.06;
        items.push({
          x: f.x + x + (rand() - 0.5) * 0.12, z: f.z + z + (rand() - 0.5) * 0.12, h: 1.2 + rand() * 0.7,
          rx: fallen ? 1.2 : (rand() - 0.5) * 0.22, rz: (rand() - 0.5) * 0.22, ry: rand() * Math.PI * 2,
          color: ['#a88f55', '#9b8048', '#b39c62', '#8c7442'][Math.floor(rand() * 4)], rank: 0,
        });
      }
      for (const it of items) it.rank = hashRank(it.x, it.z);
      items.sort((a, b) => a.rank - b.rank);
      const mesh = new T.InstancedMesh(stalkGeo, stalkMat, items.length);
      items.forEach((it, i) => {
        o.position.set(it.x, y0 + 0.12, it.z); o.rotation.set(it.rx, it.ry, it.rz); o.scale.set(1, it.h, 1); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(it.color));
      });
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere();
      chunks.at(f.x, f.z, f.w / 2, f.d / 2).add(mesh);
      this.crops.push({ mesh, total: items.length });
    }
  }

  /** 품질 단계의 작물 몫(0~1). */
  setShare(share: number) {
    for (const c of this.crops) c.mesh.count = Math.ceil(c.total * Math.max(0, Math.min(1, share)));
  }

  /** 시험·성능 표시용: 지금 그리는 줄기 수와 전체. */
  stats() {
    let shown = 0, total = 0;
    for (const c of this.crops) { shown += c.mesh.count; total += c.total; }
    return { shown, total };
  }
}
