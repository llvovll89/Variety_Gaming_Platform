import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Solid } from '../world';

/**
 * 접지 그늘(42단계): 건물·차·나무가 땅과 만나는 둘레를 부드럽게 어둡게 한다. 하늘빛이 고르게 드는 흐린 낮에는 해 그림자만으로
 * 물체가 떠 보이기 때문이다. 진짜로 셈하는 대신(화면 공간 AO는 휴대폰에 비싸다), 물체 둘레에 바깥으로 옅어지는 띠를 깔고 칸마다
 * 하나로 합친다. 질감도 조명 셈도 없다.
 */

/** 둘레가 넓게 어두워지는 것(건물)과 그 폭(m). 나머지는 크기에 맞춘다. */
const BROAD = new Set(['house', 'shelter', 'store', 'shop', 'warehouse', 'office', 'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'barn', 'depot', 'church', 'ruin', 'school']);
/** 가늘거나 낮아 그늘이 필요 없는 것. */
const SKIP = new Set(['loot', 'bodybags', 'overpass', 'crane', 'windmill', 'radiotower']);

/** 네모 둘레의 띠: 안쪽 진하기 dark, 바깥은 0. 가운데도 채워 물체 밑이 비지 않게 한다. */
function skirt(hw: number, hd: number, spread: number, dark: number) {
  const inner = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], pos: number[] = [], col: number[] = [];
  const put = (x: number, z: number, a: number) => { pos.push(x, 0, z); col.push(0, 0, 0, a); };
  const tri = (...p: [number, number, number][]) => p.forEach(q => put(...q));
  // 모서리는 부채꼴로 둥글린다.
  const ring: [number, number, number, number][] = [];
  inner.forEach(([x, z], i) => { const a0 = Math.PI + i * Math.PI / 2; for (const k of [0, 0.5, 1]) { const a = a0 + k * Math.PI / 2; ring.push([x, z, x + Math.cos(a) * spread, z + Math.sin(a) * spread]); } });
  ring.forEach(([ix, iz, ox, oz], i) => {
    const [jx, jz, qx, qz] = ring[(i + 1) % ring.length];
    tri([ix, iz, dark], [qx, qz, 0], [ox, oz, 0]);
    if (ix !== jx || iz !== jz) tri([ix, iz, dark], [jx, jz, dark], [qx, qz, 0]);
  });
  tri([-hw, -hd, dark], [hw, hd, dark], [hw, -hd, dark], [-hw, -hd, dark], [-hw, hd, dark], [hw, hd, dark]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  return g;
}

export function buildContact(place: (x: number, z: number) => T.Object3D, solids: readonly Solid[], surface: (x: number, z: number) => number) {
  const buckets = new Map<T.Object3D, T.BufferGeometry[]>();
  for (const s of solids) {
    if (SKIP.has(s.kind)) continue;
    const round = s.r !== undefined && s.w === undefined, tree = s.kind === 'tree' || s.kind === 'pine';
    // 나무는 줄기가 아니라 잎이 드리운 넓은 그늘이다.
    const hw = tree ? 0.15 : round ? s.r! * 0.6 : (s.w ?? 1) / 2 - 0.06, hd = tree ? 0.15 : round ? s.r! * 0.6 : (s.d ?? 1) / 2 - 0.06;
    if (hw < 0.05 || hd < 0.05) continue;
    const broad = BROAD.has(s.kind), spread = tree ? (s.h ?? 6) * 0.24 : broad ? 1.5 : Math.min(0.6, 0.2 + Math.min(hw, hd) * 0.45);
    const g = skirt(hw, hd, spread, tree ? 0.34 : broad ? 0.5 : s.kind === 'sandbag' || s.kind === 'rubble' ? 0.2 : 0.4);
    if (s.skew) g.rotateY(s.skew);
    g.translate(s.x, surface(s.x, s.z) + 0.012, s.z);
    const parent = place(s.x, s.z), list = buckets.get(parent);
    if (list) list.push(g); else buckets.set(parent, [g]);
  }
  const material = new T.MeshBasicMaterial({ color: '#0b0a08', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const [parent, list] of buckets) {
    const merged = mergeGeometries(list)!;
    list.forEach(g => g.dispose());
    const mesh = new T.Mesh(merged, material);
    mesh.matrixAutoUpdate = false;
    // 투명한 것 가운데 맨 먼저: 흐려진 건물(깊이를 쓰지 않는다)보다 나중에 그리면 그늘이 벽 위에 겹친다.
    mesh.renderOrder = -2;
    parent.add(mesh);
  }
}
