import * as T from 'three';
import type { Solid, Strip, World } from '../world';
import { seeded } from '../world';
import { box, fbm, mat, noise, PALETTE } from './kit';
import { asphalt, concrete, grassDetail } from './textures';
import { painted, paved, terrain, type Wetness } from './surface';
import { RENDER } from '../config';
import { REGIONS } from '../regions';
import { DISTRICTS } from '../districts';
import type { Chunks } from './chunks';

/** 땅 높이: 보도는 연석만큼(15cm) 높고, 아스팔트는 땅보다 2cm 위. 사람·소품을 올려놓을 때 쓴다. */
export const SIDEWALK_TOP = 0.15;
const ROAD_TOP = 0.02;

export function surfaceAt(strips: Strip[]) {
  const sidewalks = strips.filter(s => s.kind === 'sidewalk');
  const paved = strips.filter(s => s.kind === 'road' || s.kind === 'lot');
  const inside = (s: Strip, x: number, z: number) => Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2;
  return (x: number, z: number) => sidewalks.some(s => inside(s, x, z)) ? SIDEWALK_TOP : paved.some(s => inside(s, x, z)) ? ROAD_TOP : 0;
}

const linear = (hex: string) => new T.Color(hex);
const GRASS = { green: linear('#6c754f'), dark: linear('#535c3e'), straw: linear('#8f8862'), olive: linear('#7a7a56') };
const DIRT = { dry: linear('#71685a'), dark: linear('#5c5449'), oily: linear('#4a4540') };

/**
 * 구역마다의 땅(42단계): 풀빛·흙빛에 곱하는 색, 포장에 곱하는 색, 콘크리트 판으로 덮인 정도(0~1). 어디나 같은 풀밭과 같은
 * 아스팔트로 보이지 않게, 쓰임에 맞춰 바닥부터 다르게 한다. 표에 없는 구역은 동네와 같다.
 */
interface Tone { grass: [number, number, number]; dirt: [number, number, number]; paving: [number, number, number]; slab: number }
const PLAIN: Tone = { grass: [1, 1, 1], dirt: [1, 1, 1], paving: [1, 1, 1], slab: 0 };
const TONES: Record<string, Tone> = {
  gas: { ...PLAIN, grass: [1.06, 1, 0.86], paving: [1.12, 1.08, 1] },
  camp: { ...PLAIN, grass: [0.86, 0.74, 0.58], dirt: [0.82, 0.74, 0.66] },
  market: { ...PLAIN, paving: [1.38, 1.34, 1.26] },
  police: { ...PLAIN, paving: [1.12, 1.16, 1.22] },
  hospital: { ...PLAIN, grass: [0.94, 1.02, 0.9], paving: [2.1, 2.06, 1.94], slab: 1 },
  military: { grass: [1.2, 1.04, 0.8], dirt: [1.22, 1.08, 0.84], paving: [2.35, 2.2, 1.78], slab: 1 },
  lab: { ...PLAIN, grass: [0.86, 0.98, 0.88], paving: [2.9, 2.95, 2.86], slab: 1 },
  farmland: { ...PLAIN, grass: [1.2, 1.08, 0.72], dirt: [1.08, 0.92, 0.74] },
  industrial: { grass: [0.94, 0.86, 0.74], dirt: [0.84, 0.74, 0.66], paving: [1.02, 0.88, 0.74], slab: 0 },
  woodland: { ...PLAIN, grass: [0.8, 0.84, 0.62], dirt: [0.86, 0.78, 0.66] },
  suburb: { ...PLAIN, grass: [1.08, 1, 0.8] },
};
/** 자리에 맞는 구역의 색 배율. 구역 바깥 8m에 걸쳐 스르르 바뀐다. */
function toneAt(x: number, z: number, out: { grass: T.Color; dirt: T.Color; paving: T.Color; slab: number }) {
  out.grass.setRGB(1, 1, 1); out.dirt.setRGB(1, 1, 1); out.paving.setRGB(1, 1, 1); out.slab = 0;
  for (const r of [...DISTRICTS, ...REGIONS]) {
    const tone = TONES[r.id];
    if (!tone) continue;
    const k = smooth(8, 0, rectDistance(x, z, r.x, r.z, r.w / 2, r.d / 2));
    if (k <= 0) continue;
    for (const key of ['grass', 'dirt', 'paving'] as const) { const c = out[key], t = tone[key]; c.setRGB(c.r + (t[0] - c.r) * k, c.g + (t[1] - c.g) * k, c.b + (t[2] - c.b) * k); }
    out.slab += (tone.slab - out.slab) * k;
  }
  return out;
}
const newTone = () => ({ grass: new T.Color(), dirt: new T.Color(), paving: new T.Color(), slab: 0 });

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** 직사각형 바깥으로 떨어진 거리(안쪽은 음수). */
function rectDistance(x: number, z: number, cx: number, cz: number, hw: number, hd: number) {
  const dx = Math.abs(x - cx) - hw, dz = Math.abs(z - cz) - hd;
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
}

/** 흙빛을 칠하는 건물 바닥 자리(건물 밑동이 닳은 흙). 10단계 지역 건물도 함께. */
const FOOTPRINT_KINDS = new Set(['house', 'shelter', 'shed', 'store', 'woodpile', 'pallet', 'dumpster', 'shop', 'warehouse', 'office',
  'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'container', 'booth', 'tent', 'generator', 'barn', 'depot', 'church', 'steeple', 'ruin', 'school']);

/**
 * 땅 한 자리의 풀빛·흙빛(선형 RGB)과 흙의 몫(0~1). area를 주면 그 네모(+여유) 둘레의 흙 띠·건물만 본다
 * (10단계: 땅을 칸마다 칠하므로, 칸마다 가까운 것만 견주면 훨씬 빠르다). 돌려주는 값은 다음 부름에서 덮어쓴다.
 */
function groundShade(world: World, area?: { x0: number; z0: number; x1: number; z1: number }) {
  const near = (x: number, z: number, hw: number, hd: number) => !area || (x + hw > area.x0 - 3 && x - hw < area.x1 + 3 && z + hd > area.z0 - 3 && z - hd < area.z1 + 3);
  const dirtStrips = world.strips.filter(s => s.kind === 'dirt' && near(s.x, s.z, s.w / 2, s.d / 2));
  const footprints = world.solids.filter(s => FOOTPRINT_KINDS.has(s.kind) && s.r === undefined && near(s.x, s.z, (s.w ?? 1) / 2, (s.d ?? 1) / 2));
  const c = new T.Color(), dirt = new T.Color(), tone = newTone(), out = { grass: c, dirt, share: 0 };
  return (x: number, z: number) => {
    const big = fbm(x * 0.035 + 11, z * 0.035 - 7), mid = fbm(x * 0.12 - 3, z * 0.12 + 5), small = noise(x * 0.6, z * 0.6);
    c.copy(GRASS.green).lerp(GRASS.dark, smooth(0.38, 0.18, big) * 0.3);
    c.lerp(GRASS.straw, smooth(0.52, 0.72, big) * 0.85);
    c.lerp(GRASS.olive, smooth(0.45, 0.7, mid) * 0.5);
    c.multiplyScalar(0.92 + small * 0.16);
    toneAt(x, z, tone);
    c.multiply(tone.grass);

    // 흙의 몫(0~1)
    const wobble = (noise(x * 0.35 + 40, z * 0.35) - 0.5) * 2.4 + (noise(x * 1.1, z * 1.1 - 9) - 0.5) * 0.8;
    let m = 0;
    for (const s of dirtStrips) m = Math.max(m, smooth(0.9, -0.7, rectDistance(x, z, s.x, s.z, s.w / 2, s.d / 2) + wobble));
    for (const s of footprints) {
      const d = rectDistance(x, z, s.x, s.z, (s.w ?? 1) / 2, (s.d ?? 1) / 2);
      m = Math.max(m, smooth(1.8, 0.1, d + wobble * 0.5) * 0.75);
    }
    // 풀밭에도 군데군데 드러난 흙이 있어(art/surface.ts terrain) 흙빛은 늘 셈한다.
    const stain = fbm(x * 0.22 + 70, z * 0.22);
    dirt.copy(DIRT.dry).lerp(DIRT.dark, smooth(0.4, 0.7, fbm(x * 0.09, z * 0.09 + 30)) * 0.4);
    dirt.lerp(DIRT.oily, smooth(0.7, 0.85, stain) * 0.4);
    dirt.multiplyScalar(0.94 + small * 0.12).multiply(tone.dirt);
    out.share = m;
    return out;
  };
}

/** 땅의 한 자리 색(풀과 흙을 섞은 값, 선형 RGB). 덮개 풀의 색을 땅에 맞출 때 쓴다. */
export function groundColor(world: World, area?: { x0: number; z0: number; x1: number; z1: number }) {
  const shade = groundShade(world, area), c = new T.Color();
  return (x: number, z: number): T.Color => { const s = shade(x, z); return c.copy(s.grass).lerp(s.dirt, s.share); };
}

/**
 * 땅: 칸(chunks)마다 한 장씩. 꼭짓점마다 풀빛과 흙빛을 따로 담고, 섞는 것은 셰이더가 한다(art/surface.ts terrain).
 * - 잔디: 큰 얼룩(마른 곳·짙은 곳)과 작은 얼룩을 겹쳐, 잔무늬 질감이 반복돼도 눈에 띄지 않게.
 * - 흙: 마당·진입로·숲길은 잡음으로 가장자리를 흔들어 네모 띠처럼 보이지 않게, 건물 밑동은 닳은 흙.
 * - 10단계: 동네(fine 안쪽)는 1m 격자, 그 바깥은 2m 격자(꼭짓점 수가 1/4). 먼 칸은 칸째로 감춘다.
 */
export function buildGround(chunks: Chunks, world: World, fine: number) {
  const edge = world.half + 35, size = RENDER.chunk;
  const texture = grassDetail();
  texture.repeat.set(size / 5, size / 5);
  const material = terrain(new T.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 1 }));
  const from = Math.floor(-edge / size) * size;
  for (let x0 = from; x0 < edge; x0 += size) for (let z0 = from; z0 < edge; z0 += size) {
    const x1 = x0 + size, z1 = z0 + size;
    const inner = Math.max(Math.abs(x0 + size / 2), Math.abs(z0 + size / 2)) - size / 2 < fine;
    const segs = inner ? size : size / 2;
    const geometry = new T.PlaneGeometry(size, size, segs, segs);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(x0 + size / 2, 0, z0 + size / 2);
    const pos = geometry.attributes.position, colors = new Float32Array(pos.count * 3), dirt = new Float32Array(pos.count * 4);
    const shadeAt = groundShade(world, { x0, z0, x1, z1 });
    for (let i = 0; i < pos.count; i++) {
      const s = shadeAt(pos.getX(i), pos.getZ(i));
      s.grass.toArray(colors, i * 3); s.dirt.toArray(dirt, i * 4); dirt[i * 4 + 3] = s.share;
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometry.setAttribute('dirt', new T.BufferAttribute(dirt, 4));
    const ground = new T.Mesh(geometry, material);
    ground.receiveShadow = true;
    // 땅은 불투명한 것 가운데 맨 나중에 그린다: 건물·차·길에 가린 화소는 깊이로 걸러져 셈하지 않는다.
    ground.renderOrder = 2;
    ground.matrixAutoUpdate = false;
    chunks.at(x0 + size / 2, z0 + size / 2).add(ground);
  }
}

export type { Wetness };

/** 포장이 끝나는 곳까지의 거리를 재는 끝(m). 이보다 안쪽은 모두 같은 값이다. */
const EDGE_REACH = 2.5;
/** 포장(길·마당·보도)이 이어진 안쪽으로 들어온 깊이(m, 0~EDGE_REACH). 맞닿은 포장 사이에는 가장자리가 없다. */
function edgeDepth(near: readonly Strip[], x: number, z: number) {
  const covered = (px: number, pz: number) => near.some(s => Math.abs(px - s.x) <= s.w / 2 + 0.02 && Math.abs(pz - s.z) <= s.d / 2 + 0.02);
  let best = EDGE_REACH;
  for (let k = 0; k < 8; k++) {
    const dx = Math.cos(k * Math.PI / 4), dz = Math.sin(k * Math.PI / 4);
    for (let t = 0.05; t < best; t += 0.35) if (!covered(x + dx * t, z + dz * t)) { best = t < 0.1 ? 0 : t; break; }
  }
  return best;
}

/**
 * 아스팔트(큰길·주차장): 잘게 나눈 판에 월드 좌표 UV(4m 한 장)를 주고, 꼭짓점마다 넓은 밝기 차이와 구역의 색, 셰이더가 쓸
 * 자리 값(road: 가장자리까지 거리, 길 가운데에서 잰 거리, 바퀴 자국의 몫, 콘크리트 판의 몫)을 담는다. 두 길이 겹치는 곳은
 * 같은 높이라, 바퀴 자국을 지워 어느 쪽이 그려져도 같아 보이게 한다.
 */
export function buildPavement(scene: T.Object3D, strips: Strip[]): Wetness {
  const material = new T.MeshStandardMaterial({ map: asphalt(), vertexColors: true, roughness: 0.95 }), wetness = paved(material);
  const hard = strips.filter(s => s.kind !== 'dirt'), roads = strips.filter(s => s.kind === 'road'), tone = newTone();
  for (const s of strips) {
    if (s.kind !== 'road' && s.kind !== 'lot') continue;
    const g = new T.PlaneGeometry(s.w, s.d, Math.ceil(s.w / 2), Math.ceil(s.d / 2));
    g.rotateX(-Math.PI / 2);
    g.translate(s.x, s.kind === 'lot' ? ROAD_TOP - 0.002 : ROAD_TOP, s.z);
    const pos = g.attributes.position, uv = g.attributes.uv, colors = new Float32Array(pos.count * 3), road = new Float32Array(pos.count * 4);
    const near = hard.filter(o => Math.abs(o.x - s.x) < (o.w + s.w) / 2 + 3 && Math.abs(o.z - s.z) < (o.d + s.d) / 2 + 3);
    const crossing = near.filter(o => o !== s && roads.includes(o)), along = s.w > s.d;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, x / 4, z / 4);
      // 13단계: 20~50m 주기의 넓은 밝기 차이를 더해, 질감의 되풀이가 묻히게 한다. 마당은 구역마다 바닥이 다르다(TONES).
      const v = 0.86 + (fbm(x * 0.022 - 2, z * 0.022 + 9) - 0.5) * 0.3;
      if (s.kind === 'lot') toneAt(x, z, tone); else { tone.paving.setRGB(1, 1, 0.98); tone.slab = 0; }
      colors[i * 3] = v * tone.paving.r; colors[i * 3 + 1] = v * tone.paving.g; colors[i * 3 + 2] = v * tone.paving.b;
      let lane = s.kind === 'road' ? 1 : 0;
      for (const o of crossing) lane = Math.min(lane, smooth(0.5, 3.5, rectDistance(x, z, o.x, o.z, o.w / 2, o.d / 2)));
      road.set([edgeDepth(near, x, z), along ? z - s.z : x - s.x, lane, tone.slab], i * 4);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.setAttribute('road', new T.BufferAttribute(road, 4));
    const m = new T.Mesh(g, material);
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1;
    scene.add(m);
  }
  return wetness;
}

/** 보도: 연석 높이의 콘크리트 판(1.5m 이음줄). 정적 묶음에 넣어 합친다. */
export function buildSidewalks(parent: T.Object3D, strips: Strip[]) {
  const material = mat(PALETTE.concrete, { map: concrete(), tile: [1.5, 1.5], roughness: 0.95 });
  for (const s of strips) {
    if (s.kind !== 'sidewalk') continue;
    box(parent, s.w, SIDEWALK_TOP, s.d, s.x, SIDEWALK_TOP / 2, s.z, material, false);
  }
}

/**
 * 길의 선: 가운데 바랜 노란 점선, 양쪽 가장자리 흰 실선(군데군데 닳아 끊겼다), 주차 칸.
 * 모두 InstancedMesh 하나에 담는다.
 */
export function buildRoadLines(scene: T.Object3D, strips: Strip[], solids: Solid[]) {
  const rand = seeded(77);
  const yellow: [number, number, number, number][] = [], white: [number, number, number, number][] = [];
  for (const s of strips) {
    if (s.kind !== 'road') continue;
    // 가장자리 선은 길 끝에서 0.4m 안쪽(동네 큰길 9m는 4.1m, 10단계 갈림길 7m는 3.1m).
    const along = s.w > s.d, length = along ? s.w : s.d, edge = (along ? s.d : s.w) / 2 - 0.4;
    for (let t = -length / 2 + 2; t < length / 2 - 2; t += 4.5) {
      const x = along ? s.x + t : s.x, z = along ? s.z : s.z + t;
      if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
      if (rand() < 0.12) continue;
      yellow.push([x, z, along ? 0 : Math.PI / 2, 2.2]);
    }
    for (const side of [-1, 1]) {
      for (let t = -length / 2; t < length / 2; t += 3) {
        const x = along ? s.x + t + 1.5 : s.x + side * edge, z = along ? s.z + side * edge : s.z + t + 1.5;
        if (Math.abs(x) < 5.5 && Math.abs(z) < 5.5) continue;
        if (rand() < 0.3) continue;
        white.push([x, z, along ? 0 : Math.PI / 2, 2.2 + rand() * 0.8]);
      }
    }
  }
  // 주차 칸: 편의점 앞 주차장 북쪽 줄
  const lot = strips.find(s => s.kind === 'lot');
  if (lot) for (let x = lot.x - lot.w / 2 + 2; x < lot.x + lot.w / 2 - 1; x += 2.8) white.push([x, lot.z - lot.d / 2 + 2.6, Math.PI / 2, 4.8]);
  const blocked = (x: number, z: number) => solids.some(s => s.r === undefined && Math.abs(x - s.x) < (s.w ?? 0) / 2 && Math.abs(z - s.z) < (s.d ?? 0) / 2 && (s.kind === 'bus' || s.kind === 'van'));
  const o = new T.Object3D(), tint = new T.Color();
  for (const [list, color, width] of [[yellow, '#bca865', 0.16], [white, '#c9c6b8', 0.14]] as const) {
    const keep = list.filter(([x, z]) => !blocked(x, z));
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, width), painted(new T.MeshStandardMaterial({ color, roughness: 0.85, transparent: true, opacity: 0.86, depthWrite: false })), keep.length);
    keep.forEach(([x, z, ry, len], i) => {
      o.position.set(x, ROAD_TOP + 0.004, z); o.rotation.set(-Math.PI / 2, 0, ry); o.scale.set(len, 1, 1); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      // 13단계 차선 닳음: 열에 셋쯤은 바래 거의 지워졌다(자리로 정한 값이라 난수 순서와 상관없다).
      const wear = noise(x * 3.1 + 17, z * 3.1 - 5);
      mesh.setColorAt(i, tint.setScalar(wear < 0.3 ? 0.42 + wear : 0.82 + wear * 0.18));
    });
    mesh.receiveShadow = true; mesh.renderOrder = 1;
    scene.add(mesh);
  }
}
