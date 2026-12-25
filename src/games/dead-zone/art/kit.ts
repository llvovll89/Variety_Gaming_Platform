import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weathered } from './surface';

/**
 * 장면을 만드는 공용 도구: 색, 재질 캐시, 기본 도형, 면 기준 UV, 정적 물체 합치기.
 *
 * 색은 "버려지고 몇 달 지난 교외의 흐린 낮"을 기준으로 한다. 채도는 낮게 두되 잔디·흙·아스팔트·
 * 콘크리트가 서로 다른 밝기와 색 쪽을 갖게 해서, 한눈에 땅의 종류가 갈리도록 했다.
 */
export const PALETTE = {
  sky: '#a3aaa6',
  paint: ['#b9b5a6', '#8e9a98', '#a99a82', '#9ba08c', '#a8a49b'],
  trim: ['#e0dccf', '#3b3a35', '#d2c9b4', '#5a4b3d'],
  roof: ['#5b4a42', '#454b4f', '#5e5346', '#4a3f38'],
  door: ['#5a3a2c', '#3b4a4d', '#6d5b45', '#2f3a33'],
  glass: '#1d2629',
  interior: '#0f1211',
  board: '#8a7558',
  wood: ['#77654f', '#6a5946', '#837057'],
  concrete: '#9e9b92',
  foundation: '#7d7a72',
  // 5번은 경찰차(8단계): 바랜 흰 차체. 10단계: 6 구급차(때 탄 흰색), 7 군용(올리브), 8 캠핑카(바랜 황토), 9 농가 트럭(청회색).
  car: ['#6e3d32', '#3f5361', '#a5a294', '#5a5e45', '#7b7468', '#d9d6cc', '#c9c5b8', '#4b5233', '#9d8f70', '#55626a'],
  rust: '#7a4a2e',
  tire: '#1e1f1d',
  steel: '#6c7274',
  bark: '#4d4033',
  leaf: ['#56633f', '#4b5838', '#66693f', '#5b6141'],
  pine: ['#33402f', '#384530', '#2e3a2d', '#3d4834'],
  rock: '#7c7a72',
  sand: '#988a6a',
  accent: '#d9a441',
} as const;

export interface MatOptions {
  roughness?: number;
  metalness?: number;
  /** 질감(캔버스 텍스처). 면 기준 UV를 쓰므로 tile로 한 장이 덮는 크기(m)를 준다. */
  map?: T.Texture;
  tile?: [number, number];
  emissive?: string;
  emissiveIntensity?: number;
}

const cache = new Map<string, T.MeshStandardMaterial>();

/** 같은 설정의 재질은 하나를 나눠 쓴다(합치기·그리기 호출을 줄인다). */
export function mat(color: string, o: MatOptions = {}) {
  const key = `${color}|${o.roughness ?? 0.9}|${o.metalness ?? 0}|${o.map?.uuid ?? ''}|${o.tile ?? ''}|${o.emissive ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new T.MeshStandardMaterial({
      color, roughness: o.roughness ?? 0.9, metalness: o.metalness ?? 0, flatShading: true, map: o.map ?? null,
      emissive: o.emissive ?? '#000000', emissiveIntensity: o.emissiveIntensity ?? 0,
    });
    if (o.map) m.userData.tile = o.tile ?? [1, 1];
    cache.set(key, m);
  }
  return m;
}

export function clearMaterials() { cache.clear(); tinted.clear(); }

/**
 * 색만 다른 재질을 한 재질로 모은다(mergeStatic의 tint). 같은 질감·거칠기·금속성·자체 발광이면 색은 꼭짓점 색으로 옮기고
 * 흰 재질 하나를 나눠 쓴다. 투명·양면·다른 종류 재질은 모으지 않는다(키 없음).
 */
/** 낡은 자국의 종류: 비바람을 맞은 바깥, 사람이 살던 실내, 실내의 뒤질 곳(어두운 구석에서도 덜 어둡다). 없으면 입히지 않는다. */
export type Worn = 'outdoor' | 'indoor' | 'loot' | undefined;
const tinted = new Map<string, T.MeshStandardMaterial>();
function tintKey(m: T.Material): string | null {
  if (m.type !== 'MeshStandardMaterial') return null;
  const s = m as T.MeshStandardMaterial;
  if (s.transparent || s.opacity !== 1 || s.side !== T.FrontSide || s.vertexColors || s.alphaMap || s.normalMap || s.alphaTest || !s.flatShading || !s.fog || !s.toneMapped || !s.depthWrite) return null;
  return `${s.map?.uuid ?? ''}|${s.roughness}|${s.metalness}|${s.emissive.getHexString()}|${s.emissiveIntensity}`;
}
function tintedMaterial(key: string, s: T.MeshStandardMaterial, worn: Worn) {
  if (worn) key += `|${worn}`;
  let m = tinted.get(key);
  if (!m) {
    m = new T.MeshStandardMaterial({
      color: '#ffffff', roughness: s.roughness, metalness: s.metalness, flatShading: true, map: s.map, vertexColors: true,
      emissive: s.emissive.clone(), emissiveIntensity: s.emissiveIntensity,
    });
    if (worn && !(s.emissiveIntensity > 0 && s.emissive.getHex())) weathered(m, worn !== 'outdoor', worn === 'loot' ? 0.85 : 0); // 불 켜진 등갓에는 금이 비치지 않게
    tinted.set(key, m);
  }
  return m;
}

export function box(parent: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material, shadow = true) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  return m;
}

export function cylinder(parent: T.Object3D, rTop: number, rBottom: number, h: number, x: number, y: number, z: number, material: T.Material, segments = 10, shadow = true) {
  const m = new T.Mesh(new T.CylinderGeometry(rTop, rBottom, h, segments), material);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  return m;
}

/** 옆모습(x = 앞뒤, y = 위) 다각형을 폭 width만큼 밀어낸 도형. 가운데가 원점이다. */
export function prism(points: [number, number][], width: number) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  const g = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  return g;
}

/** 간단한 값 잡음(0~1). 같은 좌표는 늘 같은 값. 여러 배율을 겹쳐 자연스러운 얼룩을 만든다. */
function hash(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, octaves = 3) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
  return sum / norm;
}

/**
 * 면 기준 UV: 삼각형마다 면의 가로(수평) 방향과 세로(면을 따라 위) 방향으로 좌표를 잰다.
 * 벽은 v가 땅에서부터의 높이, 경사 지붕은 처마에서 용마루 쪽, 바닥면은 x·z가 된다.
 * 월드 좌표로 재므로 상자가 커도 질감이 늘어나지 않고, 이웃한 벽끼리 무늬가 이어진다.
 */
export function faceUV(geometry: T.BufferGeometry, tileU: number, tileV: number) {
  const pos = geometry.attributes.position, count = pos.count;
  const uv = new Float32Array(count * 2);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), t = new T.Vector3(), bt = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const flat = Math.abs(n.y) > 0.97;
    if (!flat) { t.crossVectors(up, n).normalize(); bt.crossVectors(n, t).normalize(); }
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : c;
      uv[(i + k) * 2] = (flat ? p.x : p.dot(t)) / tileU;
      uv[(i + k) * 2 + 1] = (flat ? p.z : p.dot(bt)) / tileV;
    }
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
}

/**
 * 움직이지 않는 물체 묶음을 재질별로 한 덩어리씩 합친다(그리기 호출 수백 번 → 수십 번).
 * 질감이 있는 재질은 여기서 월드 좌표로 면 기준 UV를 다시 잰다. 불빛(PointLight)은 따로 옮겨 둔다.
 *
 * tint를 켜면 색만 다른 재질끼리 한 덩어리로 모은다(색은 꼭짓점 색). 바깥 정적 물체 칸처럼 합친 뒤 재질을 따로 바꾸지
 * 않는 곳에서만 쓴다(재질 하나를 여러 색이 나눠 쓰게 되므로).
 *
 * worn을 켜면 모은 재질에 낡은 자국을 입힌다(42단계, art/surface.ts weathered). 자국은 월드 좌표에 붙으므로 움직이지 않는
 * 바깥 물체와 실내에만 쓴다.
 */
export function mergeStatic(group: T.Object3D, opts: { tint?: boolean; worn?: Worn } = {}): T.Group {
  group.updateMatrixWorld(true);
  const buckets = new Map<string, { material: T.Material; cast: boolean; parts: T.BufferGeometry[] }>();
  const out = new T.Group();
  group.traverse(o => {
    if (o instanceof T.Light) {
      const light = o.clone();
      o.getWorldPosition(light.position);
      out.add(light);
      return;
    }
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh) return;
    const material = o.material as T.MeshStandardMaterial;
    let g = (o.geometry as T.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    const tile = material.userData.tile as [number, number] | undefined;
    if (tile) faceUV(g, tile[0], tile[1]);
    else if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const tk = opts.tint ? tintKey(material) : null;
    if (tk) {
      const c = material.color, n = g.attributes.position.count, rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { rgb[i * 3] = c.r; rgb[i * 3 + 1] = c.g; rgb[i * 3 + 2] = c.b; }
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    }
    const key = tk ? `tint|${tk}|${o.castShadow}` : `${material.uuid}|${o.castShadow}`;
    let bucket = buckets.get(key);
    if (!bucket) { bucket = { material: tk ? tintedMaterial(tk, material, opts.worn) : material, cast: o.castShadow, parts: [] }; buckets.set(key, bucket); }
    bucket.parts.push(g);
  });
  for (const { material, cast, parts } of buckets.values()) {
    const merged = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    if (!merged) continue;
    const mesh = new T.Mesh(merged, material);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  group.traverse(o => { if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh)) o.geometry.dispose(); });
  return out;
}

/** 묶음 안의 메시가 그림자를 드리우는지 켜고 끈다(받는 것은 그대로). 원래 드리우지 않던 것은 켜지 않는다. */
export function castShadows(root: T.Object3D, on: boolean) {
  root.traverse(o => {
    if (!on && o.castShadow) { o.castShadow = false; o.userData.caster = true; }
    else if (on && o.userData.caster) { o.castShadow = true; o.userData.caster = false; }
  });
}
