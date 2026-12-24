import * as T from 'three';
import type { Solid, Strip, World } from '../world';
import { seeded } from '../world';
import { box, fbm, mat, noise, PALETTE } from './kit';
import { asphalt, concrete, grassDetail } from './textures';
import { RENDER } from '../config';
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
 * 땅의 꼭짓점 색(선형 RGB). 땅을 칠할 때와 테스트에서 쓴다. area를 주면 그 네모(+여유) 둘레의 흙 띠·건물만 본다
 * (10단계: 땅을 칸마다 칠하므로, 칸마다 가까운 것만 견주면 훨씬 빠르다).
 */
export function groundColor(world: World, area?: { x0: number; z0: number; x1: number; z1: number }) {
  const near = (x: number, z: number, hw: number, hd: number) => !area || (x + hw > area.x0 - 3 && x - hw < area.x1 + 3 && z + hd > area.z0 - 3 && z - hd < area.z1 + 3);
  const dirtStrips = world.strips.filter(s => s.kind === 'dirt' && near(s.x, s.z, s.w / 2, s.d / 2));
  const footprints = world.solids.filter(s => FOOTPRINT_KINDS.has(s.kind) && s.r === undefined && near(s.x, s.z, (s.w ?? 1) / 2, (s.d ?? 1) / 2));
  const c = new T.Color(), dirt = new T.Color();
  return (x: number, z: number): T.Color => {
    const big = fbm(x * 0.035 + 11, z * 0.035 - 7), mid = fbm(x * 0.12 - 3, z * 0.12 + 5), small = noise(x * 0.6, z * 0.6);
    c.copy(GRASS.green).lerp(GRASS.dark, smooth(0.38, 0.18, big) * 0.3);
    c.lerp(GRASS.straw, smooth(0.52, 0.72, big) * 0.85);
    c.lerp(GRASS.olive, smooth(0.45, 0.7, mid) * 0.5);
    c.multiplyScalar(0.92 + small * 0.16);

    // 흙의 몫(0~1)
    const wobble = (noise(x * 0.35 + 40, z * 0.35) - 0.5) * 2.4 + (noise(x * 1.1, z * 1.1 - 9) - 0.5) * 0.8;
    let m = 0;
    for (const s of dirtStrips) m = Math.max(m, smooth(0.9, -0.7, rectDistance(x, z, s.x, s.z, s.w / 2, s.d / 2) + wobble));
    for (const s of footprints) {
      const d = rectDistance(x, z, s.x, s.z, (s.w ?? 1) / 2, (s.d ?? 1) / 2);
      m = Math.max(m, smooth(1.8, 0.1, d + wobble * 0.5) * 0.75);
    }
    if (m > 0) {
      const stain = fbm(x * 0.22 + 70, z * 0.22);
      dirt.copy(DIRT.dry).lerp(DIRT.dark, smooth(0.4, 0.7, fbm(x * 0.09, z * 0.09 + 30)) * 0.4);
      dirt.lerp(DIRT.oily, smooth(0.7, 0.85, stain) * 0.4);
      dirt.multiplyScalar(0.94 + small * 0.12);
      c.lerp(dirt, m);
    }
    return c;
  };
}

/**
 * 땅: 칸(chunks)마다 한 장씩. 꼭짓점마다 색을 다르게 칠한다.
 * - 잔디: 큰 얼룩(마른 곳·짙은 곳)과 작은 얼룩을 겹쳐, 잔무늬 질감이 반복돼도 눈에 띄지 않게.
 * - 흙: 마당·진입로·숲길은 잡음으로 가장자리를 흔들어 네모 띠처럼 보이지 않게, 건물 밑동은 닳은 흙.
 * - 10단계: 동네(fine 안쪽)는 1m 격자, 그 바깥은 2m 격자(꼭짓점 수가 1/4). 먼 칸은 칸째로 감춘다.
 */
export function buildGround(chunks: Chunks, world: World, fine: number) {
  const edge = world.half + 35, size = RENDER.chunk;
  const texture = grassDetail();
  texture.repeat.set(size / 5, size / 5);
  const material = new T.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 1 });
  const from = Math.floor(-edge / size) * size;
  for (let x0 = from; x0 < edge; x0 += size) for (let z0 = from; z0 < edge; z0 += size) {
    const x1 = x0 + size, z1 = z0 + size;
    const inner = Math.max(Math.abs(x0 + size / 2), Math.abs(z0 + size / 2)) - size / 2 < fine;
    const segs = inner ? size : size / 2;
    const geometry = new T.PlaneGeometry(size, size, segs, segs);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(x0 + size / 2, 0, z0 + size / 2);
    const pos = geometry.attributes.position, colors = new Float32Array(pos.count * 3);
    const colorAt = groundColor(world, { x0, z0, x1, z1 });
    for (let i = 0; i < pos.count; i++) {
      const c = colorAt(pos.getX(i), pos.getZ(i));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    const ground = new T.Mesh(geometry, material);
    ground.receiveShadow = true;
    ground.matrixAutoUpdate = false;
    chunks.at(x0 + size / 2, z0 + size / 2).add(ground);
  }
}

/** 젖은 길(33단계)에 넣는 값: 젖은 정도(0~1)와 웅덩이에 비치는 하늘색. */
export interface Wetness { wet: { value: number }; sky: { value: T.Color } }

/**
 * 아스팔트를 젖게 한다: 젖을수록 짙고 매끈해지고, 넓은 얼룩의 낮은 곳부터 웅덩이가 번져 하늘빛과 등불을 비춘다. 셰이더 안에서 자리로
 * 정하므로 물체나 그리기 호출이 늘지 않고, 마른 날에는 셈을 건너뛴다.
 */
function soak(material: T.MeshStandardMaterial): Wetness {
  const u: Wetness = { wet: { value: 0 }, sky: { value: new T.Color() } };
  material.onBeforeCompile = s => {
    s.uniforms.wet = u.wet; s.uniforms.wetSky = u.sky;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRoad; uniform float wet; uniform vec3 wetSky;
        float roadHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float roadNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(roadHash(i), roadHash(i + vec2(1.0, 0.0)), f.x), mix(roadHash(i + vec2(0.0, 1.0)), roadHash(i + 1.0), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float puddle = 0.0;
        if (wet > 0.0) {
          float low = roadNoise(vRoad * 0.21 + 40.0) * 0.68 + roadNoise(vRoad * 0.83 + 90.0) * 0.32, edge = 0.86 - 0.26 * wet;
          puddle = smoothstep(edge, edge + 0.1, low);
          diffuseColor.rgb *= (1.0 - 0.3 * wet) * (1.0 - 0.45 * puddle);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.6, wet), 0.12, puddle);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wetSky * puddle;');
  };
  return u;
}

/**
 * 아스팔트(큰길·주차장): 잘게 나눈 판에 월드 좌표 UV(8m 한 장)를 주고, 꼭짓점 색으로 넓게
 * 바랜 곳·짙은 곳을 섞는다. 같은 질감이 되풀이돼도 밝기가 달라 무늬가 드러나지 않는다.
 */
export function buildPavement(scene: T.Object3D, strips: Strip[]): Wetness {
  const texture = asphalt();
  const material = new T.MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 0.95 }), wetness = soak(material);
  for (const s of strips) {
    if (s.kind !== 'road' && s.kind !== 'lot') continue;
    const g = new T.PlaneGeometry(s.w, s.d, Math.ceil(s.w / 2), Math.ceil(s.d / 2));
    g.rotateX(-Math.PI / 2);
    g.translate(s.x, s.kind === 'lot' ? ROAD_TOP - 0.002 : ROAD_TOP, s.z);
    const pos = g.attributes.position, uv = g.attributes.uv, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, x / 8, z / 8);
      // 주차장은 조금 더 밝고 바랬다. 13단계: 20~50m 주기의 넓은 밝기 차이를 더해, 질감(8m 한 장)의 되풀이가 묻히게 한다.
      const broad = (fbm(x * 0.022 - 2, z * 0.022 + 9) - 0.5) * 0.3;
      const v = (s.kind === 'lot' ? 1.06 : 1) * (0.78 + fbm(x * 0.07 + 5, z * 0.07) * 0.3 + broad);
      colors[i * 3] = v; colors[i * 3 + 1] = v; colors[i * 3 + 2] = v * 0.98;
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    const m = new T.Mesh(g, material);
    m.receiveShadow = true; m.matrixAutoUpdate = false;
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
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, width), new T.MeshStandardMaterial({ color, roughness: 0.85, transparent: true, opacity: 0.78, depthWrite: false }), keep.length);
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
