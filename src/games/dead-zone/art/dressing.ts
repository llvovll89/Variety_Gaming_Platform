import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { leadShare, pickLamps, type CoverItem, type PropItem, type PropKind, type RoadMark, type StreetLamp } from '../dressing';
import type { QualityProfile } from '../quality';
import { seeded, type World } from '../world';
import { Chunks } from './chunks';
import { groundColor } from './ground';
import { PALETTE } from './kit';
import { chunksShape, clothShape, PANELS } from './scatter';
import { asphalt, glowTexture, gravelDecal } from './textures';

/**
 * 월드 꾸밈 그림(13단계). 자리는 dressing.ts(순수 데이터)가 정하고, 여기서는 칸(40m)마다 묶어 그린다.
 * - 바닥 덮개: 칸마다 InstancedMesh 둘(풀 덤불·관목). 그림자를 드리우지 않는다. 품질 단계의 몫만큼만 그린다(count).
 * - 길가 꾸밈: 칸마다 합친 메시 셋(소품·납작한 자국·갓길 자갈). 소품은 품질 단계에 따라 그림자를 드리운다.
 * - 가로등 불빛: 월드 전체에서 InstancedMesh 셋(등 머리·바닥 빛 웅덩이·머리 둘레 번짐). 점광원은 하나도 더하지 않는다.
 * 덮개와 길가 꾸밈은 바깥 칸(Chunks)과 따로 묶어, 품질 단계의 거리(viewDist보다 짧다) 안의 칸만 보인다.
 */

type Surface = (x: number, z: number) => number;

// ── 바닥 덮개 ──────────────────────────────────────────────────────────────

/**
 * 풀 덤불 하나: 비스듬히 선 잎 세 장. 잎마다 앞뒤 두 장(감기는 방향이 반대)을 겹쳐 어느 쪽에서 봐도 보이고,
 * 법선은 위쪽으로 기울여 뒷면도 같은 밝기다(양면 재질의 뒷면은 법선이 뒤집혀 까맣게 된다). 삼각형 6개.
 * 꼭짓점 색으로 밑동을 어둡게 해 땅에서 자란 것처럼 보인다.
 */
function bladeGeometry() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2 + 0.35, ca = Math.cos(a), sa = Math.sin(a);
    const w = 0.08, lean = 0.14, h = 0.44, px = -sa * w, pz = ca * w, ox = ca * 0.03, oz = sa * 0.03;
    const p1 = [ox + px, 0, oz + pz], p2 = [ox - px, 0, oz - pz], tip = [ca * lean, h * (0.85 + b * 0.12), sa * lean];
    const n = new T.Vector3(ca * 0.45, 1, sa * 0.45).normalize();
    for (const tri of [[p1, p2, tip], [p2, p1, tip]]) {
      tri.forEach((p, k) => { pos.push(...p); nor.push(n.x, n.y, n.z); const v = k === 2 ? 1 : 0.5; col.push(v, v, v); });
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

/**
 * 키 작은 관목: 넓은 잎 일곱 장을 둥글게 펼친 덤불(잎마다 앞뒤 두 장씩, 삼각형 28개). 둥근 덩어리(이십면체)는 위에서
 * 보면 바위처럼 보여 잎으로 바꿨다. 밑동은 어둡고 잎끝이 밝다.
 */
function shrubGeometry() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const leaves = 7;
  for (let b = 0; b < leaves; b++) {
    const a = (b / leaves) * Math.PI * 2 + (b % 2) * 0.3, ca = Math.cos(a), sa = Math.sin(a);
    const len = 0.5 + (b % 3) * 0.08, rise = 0.32 + (b % 2) * 0.16, w = 0.13;
    const base = [ca * 0.04, 0.02, sa * 0.04], mid1 = [ca * len * 0.5 - sa * w, rise * 0.8, sa * len * 0.5 + ca * w];
    const mid2 = [ca * len * 0.5 + sa * w, rise * 0.8, sa * len * 0.5 - ca * w], tip = [ca * len, rise * 0.55, sa * len];
    const n = new T.Vector3(ca * 0.3, 1, sa * 0.3).normalize();
    for (const tri of [[base, mid1, mid2], [mid2, mid1, tip], [base, mid2, mid1], [mid1, mid2, tip]]) {
      tri.forEach(p => { pos.push(...p); nor.push(n.x, n.y, n.z); const v = p === base ? 0.45 : p === tip ? 1 : 0.8; col.push(v, v, v); });
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

const GRASS_TINT = new T.Color('#74804a'), STRAW_TINT = new T.Color('#9a8f5c');
/** 들꽃: 흰색은 위에서 보면 종잇조각 같아 누런·연보라·옅은 주황만 쓴다. */
const FLOWERS = ['#c8b452', '#a993b4', '#c99a5a', '#b9ad62'].map(c => new T.Color(c));
const SHRUB_TINT = new T.Color(PALETTE.leaf[1]);

function upperBound(sorted: Float32Array, v: number) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
  return lo;
}

export class CoverLayer {
  readonly chunks: Chunks;
  private readonly meshes: { mesh: T.InstancedMesh; ranks: Float32Array; shrub: boolean }[] = [];
  private share = 1;

  constructor(parent: T.Object3D, world: World, items: readonly CoverItem[]) {
    this.chunks = new Chunks(parent);
    const blades = bladeGeometry(), shrub = shrubGeometry();
    const bladeMat = new T.MeshLambertMaterial({ vertexColors: true });
    const shrubMat = bladeMat;
    // 칸마다 모은다(칸 네모는 Chunks가 잰다).
    const cells = new Map<T.Group, CoverItem[]>();
    for (const it of items) {
      const g = this.chunks.at(it.x, it.z);
      const list = cells.get(g);
      if (list) list.push(it); else cells.set(g, [it]);
    }
    const o = new T.Object3D(), c = new T.Color();
    for (const [group, list] of cells) {
      // 땅색은 그 칸 둘레만 견주는 groundColor로(땅을 칠할 때와 같은 값).
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const it of list) { x0 = Math.min(x0, it.x); z0 = Math.min(z0, it.z); x1 = Math.max(x1, it.x); z1 = Math.max(z1, it.z); }
      const colorAt = groundColor(world, { x0, z0, x1, z1 });
      for (const [kinds, geometry, material] of [[['tuft', 'tall', 'flower'], blades, bladeMat], [['shrub'], shrub, shrubMat]] as const) {
        const mine = list.filter(it => (kinds as readonly string[]).includes(it.kind)).sort((a, b) => a.rank - b.rank);
        if (!mine.length) continue;
        const mesh = new T.InstancedMesh(geometry, material, mine.length);
        mine.forEach((it, i) => {
          const tall = it.kind === 'tall' ? 1.75 : it.kind === 'flower' ? 0.75 : 1;
          o.position.set(it.x, 0, it.z); o.rotation.set(0, it.rot, 0); o.scale.set(it.s, it.s * tall, it.s); o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          const ground = colorAt(it.x, it.z);
          const v = (it.rot * 7.3) % 1;
          if (it.kind === 'flower') c.copy(FLOWERS[Math.floor(v * FLOWERS.length) % FLOWERS.length]).multiplyScalar(0.75);
          else if (it.kind === 'shrub') c.copy(ground).lerp(SHRUB_TINT, 0.55).multiplyScalar(0.9 + v * 0.2);
          else c.copy(ground).lerp(it.kind === 'tall' ? STRAW_TINT : GRASS_TINT, 0.35 + v * 0.2).multiplyScalar(1.08 + v * 0.22);
          mesh.setColorAt(i, c);
        });
        mesh.castShadow = false; mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.computeBoundingSphere();
        group.add(mesh);
        this.meshes.push({ mesh, ranks: Float32Array.from(mine, it => it.rank), shrub: geometry === shrub });
      }
    }
  }

  /** 그리는 몫(0~1)과 관목을 그리는가. 칸마다 rank 순으로 앞쪽만 그린다(다시 짓지 않는다). count가 0인 메시는 그리지 않는다. */
  setShare(share: number, shrubs = true) {
    this.share = share;
    for (const m of this.meshes) m.mesh.count = m.shrub && !shrubs ? 0 : upperBound(m.ranks, share);
  }

  update(fx: number, fz: number, radius: number) { this.chunks.update(fx, fz, radius); }

  /** 시험·성능 표시용: 지금 그리는(보이는 칸의) 덮개 수와 만든 전체. */
  stats() {
    let shown = 0, total = 0;
    for (const m of this.meshes) { total += m.ranks.length; if (m.mesh.parent?.visible) shown += m.mesh.count; }
    return { shown, total, share: this.share };
  }
}

// ── 길가 꾸밈 ──────────────────────────────────────────────────────────────

function lifted(g: T.BufferGeometry, y: number) { g.translate(0, y, 0); return g; }
function flat(g: T.BufferGeometry) { return g.index ? g.toNonIndexed() : g; }
function join(parts: T.BufferGeometry[]) {
  const list = parts.map(p => { const n = flat(p); for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a); return n; });
  const g = mergeGeometries(list)!;
  list.forEach(p => p.dispose());
  return g;
}

/** 소품 모양(art/scatter.ts의 바닥 장식과 같은 꼴, 쓰러진 표지판은 새로)과 색 후보. */
function propShapes(): Record<PropKind, { geometry: T.BufferGeometry; colors: readonly string[] }> {
  const sack = new T.DodecahedronGeometry(0.32, 0); sack.scale(1.05, 0.78, 0.9); sack.translate(0, 0.22, 0);
  const knot = new T.ConeGeometry(0.08, 0.16, 5); knot.translate(0, 0.5, 0);
  const tire = new T.TorusGeometry(0.32, 0.12, 4, 9); tire.rotateX(Math.PI / 2); tire.translate(0, 0.12, 0);
  const debris = chunksShape();
  const stone = new T.DodecahedronGeometry(0.16, 0); stone.scale(1, 0.7, 1); stone.translate(0, 0.08, 0);
  const branch = new T.CylinderGeometry(0.035, 0.06, 1.5, 5); branch.rotateZ(Math.PI / 2); branch.translate(0, 0.06, 0);
  const twig = new T.CylinderGeometry(0.02, 0.03, 0.6, 4); twig.rotateZ(Math.PI / 2); twig.rotateY(0.7); twig.translate(0.3, 0.08, 0.15);
  const cone = new T.ConeGeometry(0.16, 0.55, 8); cone.translate(0, 0.3, 0);
  const coneBase = lifted(new T.BoxGeometry(0.36, 0.04, 0.36), 0.02);
  const caseBody = lifted(new T.BoxGeometry(0.62, 0.22, 0.42), 0.11);
  const handle = lifted(new T.BoxGeometry(0.2, 0.05, 0.04), 0.25);
  const can = new T.CylinderGeometry(0.05, 0.05, 0.14, 6); can.rotateZ(Math.PI / 2); can.translate(0, 0.05, 0);
  const shards = new T.BufferGeometry();
  shards.setAttribute('position', new T.Float32BufferAttribute([0, 0.012, 0, 0.14, 0.012, -0.05, 0.05, 0.012, -0.13, -0.2, 0.012, 0.1, -0.08, 0.012, 0.16, -0.25, 0.012, 0.2, 0.18, 0.012, 0.12, 0.3, 0.012, 0.18, 0.22, 0.012, 0.25], 3));
  shards.setAttribute('normal', new T.Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3));
  const plate = lifted(new T.BoxGeometry(0.76, 0.03, 0.62), 0.07);
  const post = lifted(new T.BoxGeometry(1.9, 0.06, 0.06), 0.04); post.translate(-0.9, 0, 0);
  return {
    tire: { geometry: join([tire]), colors: [PALETTE.tire] },
    bag: { geometry: join([sack, knot]), colors: ['#3a3d3c', '#3e4d40', '#4f5150', '#2f3236', '#5a5546'] },
    debris: { geometry: join([debris]), colors: ['#837f74', '#6f6c65', '#8f897b'] },
    paper: { geometry: join([clothShape(0.3, 0.21, 3, 2, 0.035, 3)]), colors: ['#a7a190', '#918b7b', '#b5ae9c'] },
    plank: { geometry: join([lifted(new T.BoxGeometry(1.6, 0.05, 0.15), 0.03)]), colors: PALETTE.wood },
    branch: { geometry: join([branch, twig]), colors: ['#55493c', '#4c4235'] },
    cone: { geometry: join([cone, coneBase]), colors: ['#b5612f', '#a8582c'] },
    box: { geometry: join([lifted(new T.BoxGeometry(0.5, 0.36, 0.42), 0.18)]), colors: ['#9a8463', '#8a7658', '#a48f6c'] },
    case: { geometry: join([caseBody, handle]), colors: ['#5b3b2e', '#2f3c52', '#6b2f2f', '#3f3b36'] },
    stone: { geometry: join([stone]), colors: ['#7c7a72', '#6c6a63', '#8a877e'] },
    sign: { geometry: join([plate, post]), colors: ['#b8a04a', '#a9a49a', '#9c4a3a'] },
    glass: { geometry: shards, colors: ['#8a9a9c', '#6f8083'] },
    part: { geometry: join([clothShape(1.05, 0.65, 4, 3, 0.1, 12)]), colors: PANELS },
    can: { geometry: join([can]), colors: ['#8d3a2e', '#9a9c98', '#3f5a78'] },
  };
}

/** 납작한 자국의 모양(바닥에 눕힌 판). 색은 꼭짓점 색으로 준다. */
function markParts(m: RoadMark, rand: () => number): { geometry: T.BufferGeometry; color: string }[] {
  const plane = (w: number, d: number) => { const g = new T.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return g; };
  const disc = (r: number) => { const g = new T.CircleGeometry(r, 14); g.rotateX(-Math.PI / 2); return g; };
  // 보수 자국: 길과 같은 아스팔트 질감(월드 좌표 UV)을 조금 짙게. 꼭짓점 색이 질감에 곱해진다.
  if (m.kind === 'patch') { const v = 0.72 + rand() * 0.12; return [{ geometry: plane(1, 1).scale(m.w, 1, m.d), color: `rgb(${v * 255 | 0},${v * 255 | 0},${v * 250 | 0})` }]; }
  if (m.kind === 'manhole') return [{ geometry: disc(m.w / 2), color: '#c4c2b8' }, { geometry: lifted(disc(m.w / 2 - 0.06), 0.002), color: '#8d8b84' }];
  // 배수구: 어두운 틀과 쇠살 넷.
  const along = m.w > m.d, parts: { geometry: T.BufferGeometry; color: string }[] = [{ geometry: plane(m.w, m.d), color: '#3a3b3a' }];
  for (let k = -1.5; k <= 1.5; k++) {
    const g = lifted(plane(along ? 0.05 : m.w * 0.9, along ? m.d * 0.9 : 0.05), 0.002);
    g.translate(along ? k * m.w * 0.22 : 0, 0, along ? 0 : k * m.d * 0.22);
    parts.push({ geometry: g, color: '#b9b7ae' });
  }
  return parts;
}

/** 바닥에 눕힌 판의 UV를 월드 좌표로(size m에 한 장). 길 아스팔트와 무늬가 이어진다. */
function worldUV(g: T.BufferGeometry, size: number) {
  const pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / size; uv[i * 2 + 1] = pos.getZ(i) / size; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
}

function colored(g: T.BufferGeometry, color: T.Color) {
  const n = flat(g.clone());
  for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a);
  if (!n.attributes.normal) n.computeVertexNormals();
  const count = n.attributes.position.count, arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  n.setAttribute('color', new T.BufferAttribute(arr, 3));
  return n;
}

export class RoadsideLayer {
  readonly chunks: Chunks;
  private readonly casters: T.Mesh[] = [];
  private readonly counts = { props: 0, marks: 0, shoulders: 0 };

  constructor(parent: T.Object3D, plan: { props: readonly PropItem[]; marks: readonly RoadMark[] }, surface: Surface) {
    this.chunks = new Chunks(parent);
    const rand = seeded(20261219);
    const shapes = propShapes();
    const propMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    // 납작한 자국은 길과 같은 아스팔트 질감(월드 좌표 8m 한 장)에 꼭짓점 색을 곱한다: 보수 자국은 조금 짙은 새 아스팔트,
    // 맨홀·배수구는 질감 위의 쇠 색이라 때 묻어 보인다.
    const asphaltMap = asphalt();
    const markMat = new T.MeshStandardMaterial({ map: asphaltMap, vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const gravelMat = new T.MeshStandardMaterial({ map: gravelDecal(), vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    type Bucket = { props: T.BufferGeometry[]; marks: T.BufferGeometry[]; gravel: T.BufferGeometry[] };
    const buckets = new Map<T.Group, Bucket>();
    const bucket = (x: number, z: number, hw = 0, hd = 0) => {
      const g = this.chunks.at(x, z, hw, hd);
      let b = buckets.get(g);
      if (!b) { b = { props: [], marks: [], gravel: [] }; buckets.set(g, b); }
      return b;
    };
    const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color();
    const place = (g: T.BufferGeometry, x: number, y: number, z: number, rot: number, s = 1) => {
      m4.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(up, rot), new T.Vector3(s, s, s));
      return g.applyMatrix4(m4);
    };
    for (const p of plan.props) {
      const shape = shapes[p.kind];
      c.set(shape.colors[Math.floor(rand() * shape.colors.length) % shape.colors.length]).multiplyScalar(0.9 + rand() * 0.18);
      bucket(p.x, p.z).props.push(place(colored(shape.geometry, c), p.x, surface(p.x, p.z), p.z, p.rot, p.s));
      this.counts.props++;
    }
    for (const m of plan.marks) {
      if (m.kind === 'shoulder') {
        // 판 한 장: 로컬 x가 길 방향(길이), z가 길을 가로지르는 폭. 자갈 질감의 짙은 쪽(v = 0, 로컬 +z)이 길 쪽을 보게 돌린다.
        const g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.scale(m.w, 1, m.d);
        const tone = 0.85 + rand() * 0.25;
        c.setRGB(tone, tone * 0.97, tone * 0.9);
        const geo = colored(g, c);
        geo.setAttribute('uv', flat(g).attributes.uv.clone());
        bucket(m.x, m.z, m.w / 2, m.d / 2).gravel.push(place(geo, m.x, surface(m.x, m.z) + 0.004, m.z, m.rot));
        g.dispose();
        this.counts.shoulders++;
        continue;
      }
      const y = surface(m.x, m.z) + 0.008;
      for (const part of markParts(m, rand)) {
        c.set(part.color).multiplyScalar(0.92 + rand() * 0.14);
        const geo = place(colored(part.geometry, c), m.x, y, m.z, m.rot);
        worldUV(geo, 4);
        bucket(m.x, m.z).marks.push(geo);
        part.geometry.dispose();
      }
      this.counts.marks++;
    }
    for (const [group, b] of buckets) {
      const add = (parts: T.BufferGeometry[], material: T.Material, cast: boolean) => {
        if (!parts.length) return;
        const g = mergeGeometries(parts)!;
        parts.forEach(p => p.dispose());
        const mesh = new T.Mesh(g, material);
        mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
        // 투명한 자갈 띠는 길(포장) 뒤, 차선(renderOrder 1)과 같은 때 그린다.
        if (material === gravelMat) mesh.renderOrder = 1;
        group.add(mesh);
        if (cast) this.casters.push(mesh);
      };
      add(b.marks, markMat, false);
      add(b.gravel, gravelMat, false);
      add(b.props, propMat, true);
    }
    for (const s of Object.values(shapes)) s.geometry.dispose();
  }

  /** 작은 소품이 그림자를 드리우는가(품질 단계). */
  setShadows(on: boolean) { for (const m of this.casters) m.castShadow = on; }
  update(fx: number, fz: number, radius: number) {
    this.chunks.update(fx, fz, radius);
  }
  stats() { return { ...this.counts, ...this.chunks.stats() }; }
}

// ── 가로등 가짜 불빛 ──────────────────────────────────────────────────────

const LAMP_COLOR = new T.Color('#ffc98a');
/** 진짜 빛을 내는 등 하나의 세기와 닿는 거리(m). 등이 6m 높이라 바닥까지 닿으려면 세야 한다. */
const LEAD = { power: 40, reach: 15, decay: 1.5 } as const;
/** 바닥 빛 웅덩이의 지름(m)과 높이(보도 윗면 위, 겹쳐 그려지지 않게 땅에서 띄운다). */
const POOL_SIZE = 10.5, POOL_Y = 0.17;

/**
 * 밤의 가로등(13단계). 전기가 끊긴 세상이라 몇 개만 켜져 있다(dressing.ts streetLamps). 실제 빛 계산은 하지 않는다:
 * - 등 머리: 빛나는 작은 판(빛을 받지 않는 재질, 톤 매핑 없음).
 * - 바닥: 더하기 섞기(additive)로 그린 둥근 빛 웅덩이. 그 위의 물체·땅이 밝아 보인다.
 * - 머리 둘레 번짐(높음): 카메라를 보는 판. 카메라 방향은 고정(쿼터뷰)이라 한 번 돌려 두면 된다.
 * - 진짜 빛(44단계, 보통·높음): 가장 가까운 등 하나만 점조명(lead)을 조명 모으기에 맡긴다. 그 아래를 지나는 생존자·좀비·차가 빛을 받고
 *   젖은 길에 비친다. 그 등의 바닥 웅덩이는 그만큼 옅게 그려 밝기가 튀지 않는다.
 * - 빛기둥(44단계, 높음): 등에서 바닥까지의 옅은 원뿔. 비와 안개 속에서 짙어진다.
 * 켜 둘 등은 초점에서 가까운 순으로 품질 단계의 수만큼, 거리에 따라 흐려진다. 낮에는 셋 다 감춘다.
 * 모든 등을 인스턴스 하나씩에 담고, 켜진 것만 앞으로 모아 count로 그린다(꺼진 등은 그리지 않는다).
 */
export class StreetLights {
  private readonly lens: T.InstancedMesh;
  private readonly pool: T.InstancedMesh;
  private readonly halo: T.InstancedMesh;
  private readonly shaft: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  /** 가장 가까운 켜진 등의 진짜 빛(LightRig에 맡긴다). */
  readonly lead = new T.PointLight('#ffc98a', 0, LEAD.reach, LEAD.decay);
  private readonly o = new T.Object3D();
  private readonly c = new T.Color();
  private lit = 0;

  constructor(parent: T.Object3D, readonly lamps: readonly StreetLamp[], private readonly surface: Surface) {
    const n = Math.max(1, lamps.length);
    const glow = glowTexture();
    this.lens = new T.InstancedMesh(new T.BoxGeometry(0.42, 0.035, 0.2), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), n);
    const poolGeo = new T.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
    const additive = { map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false } as const;
    this.pool = new T.InstancedMesh(poolGeo, new T.MeshBasicMaterial({ ...additive, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
    this.halo = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ ...additive }), n);
    const cone = new T.CylinderGeometry(0.16, 1, 1, 20, 1, true); cone.translate(0, -0.5, 0);
    this.shaft = new T.InstancedMesh(cone, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: /* glsl */`
        varying vec3 vN, vV, vC; varying float vDown;
        void main() {
          vec4 at = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
          vDown = - position.y; vC = instanceColor; vV = - at.xyz;
          vN = normalMatrix * ( mat3( instanceMatrix ) * vec3( normal.x, 0.0, normal.z ) );
          gl_Position = projectionMatrix * at;
        }`,
      // 비스듬히 스치는 가장자리는 지워 원뿔의 테두리가 보이지 않게 한다.
      fragmentShader: /* glsl */`
        varying vec3 vN, vV, vC; varying float vDown;
        void main() { float face = abs( dot( normalize( vN ), normalize( vV ) ) ); gl_FragColor = vec4( vC * face * face * pow( 1.0 - vDown, 1.4 ), 1.0 ); }`,
    }), n);
    this.pool.renderOrder = 2; this.halo.renderOrder = 3; this.shaft.renderOrder = 3;
    for (const m of [this.lens, this.pool, this.halo, this.shaft]) {
      m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.count = 0;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.setColorAt(0, this.c.setScalar(0));
      parent.add(m);
    }
  }

  /**
   * lamp: daynight 등불 세기(0~1). 켜 둘 등을 고르고 세기를 넣는다. 등이 스무 개 남짓이라 매 프레임 불러도 싸다.
   * room: 진짜 빛의 몫(0~1). 쉘터 등불이 보이는 곳에 다가가면 0이 된다. murk: 비와 안개로 빛이 흩어지는 정도(0~1).
   */
  update(lamp: number, fx: number, fz: number, time: number, profile: QualityProfile, camera: T.Camera, room = 1, murk = 0) {
    const on = pickLamps(this.lamps, lamp, fx, fz, time, profile.lamps), halo = profile.lamps.halo;
    this.lit = on.length;
    const night = lamp > 0.15;
    // 등 머리(렌즈)는 밤이면 꺼진 등도 그린다(어두운 유리). 낮에는 전봇대 모양의 머리만 보인다.
    this.lens.visible = night; this.pool.visible = night && on.length > 0; this.halo.visible = this.shaft.visible = night && halo && on.length > 0;
    const real = profile.light.street ? leadShare(on.map(e => e.d)) * room : 0;
    this.lead.intensity = real > 0 ? LEAD.power * on[0].glow * real : 0;
    if (real > 0) this.lead.position.set(on[0].lamp.hx, this.surface(on[0].lamp.x, on[0].lamp.z) + on[0].lamp.hy - 0.35, on[0].lamp.hz);
    if (!night) return;
    const { o, c } = this;
    // 렌즈: 등마다 하나. 켜 둔 등은 빛나고, 나머지(꺼짐·멀리)는 어두운 유리다.
    this.lamps.forEach((L, i) => {
      o.position.set(L.hx, this.surface(L.x, L.z) + L.hy - 0.01, L.hz); o.quaternion.identity(); o.scale.setScalar(1); o.updateMatrix();
      this.lens.setMatrixAt(i, o.matrix);
      const g = on.find(e => e.lamp === L)?.glow ?? 0;
      this.lens.setColorAt(i, g > 0 ? c.copy(LAMP_COLOR).multiplyScalar(0.25 + g * 1.6) : c.setRGB(0.05, 0.05, 0.055));
    });
    this.lens.count = this.lamps.length;
    on.forEach((e, i) => {
      const L = e.lamp;
      o.position.set(L.hx, POOL_Y, L.hz); o.quaternion.identity(); o.scale.set(POOL_SIZE, 1, POOL_SIZE); o.updateMatrix();
      this.pool.setMatrixAt(i, o.matrix);
      this.pool.setColorAt(i, c.copy(LAMP_COLOR).multiplyScalar((0.42 - (i ? 0 : 0.24 * real)) * e.glow * (1 - 0.25 * murk)));
      o.position.set(L.hx, this.surface(L.x, L.z) + L.hy - 0.15, L.hz); o.quaternion.copy(camera.quaternion); o.scale.setScalar(2.2 + 1.6 * murk); o.updateMatrix();
      this.halo.setMatrixAt(i, o.matrix);
      this.halo.setColorAt(i, c.copy(LAMP_COLOR).multiplyScalar(0.5 * e.glow));
      const top = this.surface(L.x, L.z) + L.hy - 0.05;
      o.position.set(L.hx, top, L.hz); o.quaternion.identity(); o.scale.set(3.1, top - 0.1, 3.1); o.updateMatrix();
      this.shaft.setMatrixAt(i, o.matrix);
      this.shaft.setColorAt(i, c.copy(LAMP_COLOR).multiplyScalar((0.09 + 0.2 * murk) * e.glow));
    });
    this.pool.count = this.halo.count = this.shaft.count = on.length;
    for (const m of [this.lens, this.pool, this.halo, this.shaft]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  /** 시험·성능 표시용: 등 수, 지금 켜 둔 수, 낮인가(감췄는가). */
  stats() { return { lamps: this.lamps.length, lit: this.pool.visible ? this.lit : 0, visible: this.lens.visible, lead: Math.round(this.lead.intensity) }; }
}
