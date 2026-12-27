import { AUTOSHOP_SOLIDS, AUTOSHOP_STRIPS, EAST_CLEARINGS, EAST_LABELS, EAST_LOOTABLES, EAST_SOLIDS, EAST_STRIPS, EAST_TRACKS, STORY_LOOTABLES as EAST_STORY_LOOTABLES, STORY_SOLIDS as EAST_STORY_SOLIDS, eastDecals } from './districtEast';
import { WEST_CLEARINGS, WEST_LABELS, WEST_LOOTABLES, WEST_SOLIDS, WEST_STRIPS, westDecals } from './districtWest';
import { NORTH_CLEARINGS, NORTH_LABELS, NORTH_LOOTABLES, NORTH_SOLIDS, NORTH_STORY_LOOTABLES, NORTH_STORY_SOLIDS, NORTH_STRIPS, northDecals } from './districtNorth';
import { HELI_LABELS, HELI_LOOTABLES, HELI_SOLIDS, HELI_STRIPS, heliDecals } from './heliCrash';
import type { DistrictId } from './districts';
import type { Lootable } from './loot';
import { EAST, SOUTH, WEST } from './regionWorld';
import type { Decal, DecalKind, Solid, Strip, World } from './world';
import { L } from './lang';

export type { Track } from './districtEast';

/**
 * 구역(14단계)의 바깥 배치. 순수 데이터다(three.js를 모른다). 구역 표는 districts.ts.
 *
 * 기존 월드(world.ts의 baseWorld)는 한 글자도 바꾸지 않고, 다 지은 뒤 덧붙인다.
 * - 난수는 따로 쓴다(DISTRICT_SEED). 동네·지역 난수 순서는 그대로다.
 * - 구역 자리(CLEARINGS)에 바깥 숲이 흩어 둔 나무·바위만 치운다(9단계 새 건물 자리와 같은 방식). 다른 물체는 그대로다.
 * - 새 물체는 길 띠, 차 처음 자리, 주유기, 쉘터 건설 구역, 기존 뒤질 곳을 피한다(시험이 확인한다).
 *
 * 남서 농경지(x −150~−57, z 57~150): 서쪽 국도에서 내려오는 농가 흙길(x −95) 동편에 밭 둘과 건초, 허수아비.
 * 농가 마당 동쪽에 붉은 헛간. 마당에서 남쪽으로 샛길이 이어져 과수원과 풍차(랜드마크), 급수탑을 돌아 서쪽 끝에 닿는다.
 *
 * 동부 산업 지대와 동쪽 국도의 길가 이야기(정체 구간·무너진 고가)는 districtEast.ts, 서부 숲 외곽은 districtWest.ts,
 * 북부 주거 외곽과 북쪽 국도의 길가 이야기(군 검문소)는 districtNorth.ts,
 * 남쪽 숲의 추락한 헬기는 heliCrash.ts.
 * 구역마다 넣은 순서대로 덧붙인다(앞 구역의 배치·장식 난수는 뒤 구역을 넣기 전과 같다).
 */

export const DISTRICT_SEED = 20261217;

/** 밭: 고랑(z 방향 줄)과 작물. 땅은 흙 띠(DISTRICT_STRIPS)가 칠하고, 고랑·작물은 그림(art/districtArt.ts)이 얹는다. */
export interface Field { x: number; z: number; w: number; d: number; crop: boolean }
export const DISTRICT_FIELDS: readonly Field[] = [
  // 마른 옥수숫대가 선 밭(서쪽)과 갈아만 둔 밭(동쪽). 사이 3.5m는 풀밭 길.
  { x: -82, z: 65, w: 12, d: 16, crop: true },
  { x: -67.5, z: 65, w: 10, d: 16, crop: false },
];

const FARM_STRIPS: Strip[] = [
  ...DISTRICT_FIELDS.map((f): Strip => ({ kind: 'dirt', x: f.x, z: f.z, w: f.w, d: f.d })),
  // 농가 마당 → 헛간 문 앞
  { kind: 'dirt', x: -81, z: 90, w: 4, d: 6 },
  // 남쪽 샛길: 마당(z 96)에서 남쪽으로, z 128에서 동서로
  { kind: 'dirt', x: -95, z: 113, w: 3, d: 34 },
  { kind: 'dirt', x: -100, z: 128, w: 60, d: 3 },
  // 풍차 밑 흙
  { kind: 'dirt', x: -84, z: 123.5, w: 5, d: 6 },
];

/** 과수원: 5m 간격 4줄 × 4그루. 줄 맞춰 선 나무라 숲과 다르게 보인다. */
const ORCHARD: [number, number][] = [];
for (const x of [-78, -73, -68, -63]) for (const z of [103, 108, 113, 118]) ORCHARD.push([x, z]);

const FARM_SOLIDS: Solid[] = [
  // ── 밭: 허수아비 둘, 서쪽·남쪽 나무 울타리, 남쪽 가장자리와 동쪽 밭 북쪽의 둥근 건초
  { kind: 'scarecrow', x: -83, z: 63, r: 0.3, h: 2.2, variant: 0 },
  { kind: 'scarecrow', x: -67, z: 68, r: 0.3, h: 2.2, variant: 1, rot: 0.6 },
  { kind: 'fence', x: -90, z: 65, w: 0.3, d: 16, variant: 1 },
  { kind: 'fence', x: -83.5, z: 74.6, w: 13, d: 0.3, variant: 1 },
  { kind: 'hay', x: -79, z: 76.6, r: 0.75, h: 1.4, variant: 0, rot: 0.3 },
  { kind: 'hay', x: -77, z: 77.8, r: 0.75, h: 1.4, variant: 0, rot: 1.4 },
  { kind: 'hay', x: -70, z: 76.4, r: 0.75, h: 1.4, variant: 0, rot: 2.2 },
  { kind: 'hay', x: -66, z: 58.2, r: 0.75, h: 1.4, variant: 0, rot: 0.9 },
  { kind: 'hay', x: -64, z: 59, r: 0.75, h: 1.4, variant: 0, rot: 2.6 },
  // ── 헛간(들어갈 수 없다): 문은 서쪽(농가 마당 쪽). 옆에 네모 건초 더미
  { kind: 'barn', x: -74, z: 90, w: 12, d: 9, h: 6, rot: WEST },
  { kind: 'hay', x: -66.2, z: 83.6, w: 2.6, d: 1.3, h: 1.3, variant: 1 },
  { kind: 'hay', x: -66.6, z: 96.6, w: 1.3, d: 2.6, h: 0.9, variant: 1 },
  // ── 과수원
  ...ORCHARD.map(([x, z], i): Solid => ({ kind: 'tree', x, z, r: 0.45, h: 4 + (i % 3) * 0.5, variant: i % 4 })),
  // ── 풍차(랜드마크, 높이 20m)와 급수탑(높이 12m)
  // r는 그림의 다리 발끝(대각 2.26m + 다리 굵기)까지 덮는다. 물통은 철탑 안쪽에 있다.
  { kind: 'windmill', x: -84, z: 121, r: 2.4, h: 20 },
  { kind: 'tower', x: -118, z: 110, r: 1.6, h: 12, variant: 1 },
];

const FARM_LOOTABLES: Lootable[] = [
  { id: 'sw-hay-cache', kind: 'duffel', name: L('건초 사이에 숨긴 가방', 'Bag hidden in the hay'), x: -74.8, z: 77, w: 0.8, d: 0.5, face: SOUTH, table: 'farm' },
  { id: 'sw-orchard-box', kind: 'deckbox', name: L('과수원 수확 상자', 'Orchard harvest crate'), x: -60.6, z: 110.5, w: 0.6, d: 1.2, face: EAST, solid: true, table: 'farmField' },
  { id: 'sw-windmill-tools', kind: 'toolbox', name: L('풍차 밑 공구함', 'Toolbox under the windmill'), x: -84, z: 124, w: 0.8, d: 0.5, face: SOUTH, solid: true, table: 'tools' },
  { id: 'sw-tower-pump', kind: 'toolbox', name: L('급수탑 펌프 공구함', 'Water tower pump toolbox'), x: -118, z: 112.4, w: 0.8, d: 0.5, face: SOUTH, solid: true, table: 'tools' },
  { id: 'sw-lane-bag', kind: 'duffel', name: L('샛길 끝에 버린 가방', 'Bag dumped at the end of the lane'), x: -128, z: 130.4, w: 0.8, d: 0.5, face: SOUTH, table: 'travel' },
  {
    id: 'sw-windmill-note', kind: 'notice', name: L('풍차에 붙은 쪽지', 'Note on the windmill'), x: -81, z: 123.8, w: 0.7, d: 0.25, face: SOUTH, solid: true,
    note: { title: L('풍차에 붙은 쪽지', 'Note on the windmill'), body: L('물은 급수탑에서 받아 갔다. 펌프 공구함은 잠그지 않았다.\n해가 지면 들판에 서 있지 마라. 저것들은 멀리서도 본다.\n— 서쪽 길로 떠난 사람들', 'We took water from the water tower. The pump toolbox is unlocked.\nDo not stand in the fields after sunset. Those things see from far away.\n— The people who left by the west road') },
  },
];

const FARM_LABELS: { name: string; x: number; z: number }[] = [
  { name: L('풍차', 'Windmill'), x: -84, z: 115.5 },
  { name: L('과수원', 'Orchard'), x: -70, z: 100 },
];

/** 바깥 숲(regionNature)이 흩어 둔 나무·바위를 치우는 자리(구역 물체·길 + 여유). */
const FARM_CLEARINGS: readonly { x: number; z: number; w: number; d: number }[] = [
  { x: -75, z: 66, w: 32, d: 25 },
  { x: -74, z: 89, w: 22, d: 17 },
  { x: -95, z: 113, w: 9, d: 36 },
  { x: -100, z: 128, w: 68, d: 9 },
  { x: -70, z: 111, w: 26, d: 22 },
  { x: -84, z: 121, w: 12, d: 12 },
  { x: -118, z: 111, w: 10, d: 10 },
];

// ── 모든 구역을 합친 목록(구역 순서대로).

/** 구역 안의 땅 띠·물체(길가 이야기는 STORY_SOLIDS로 따로). */
export const DISTRICT_STRIPS: Strip[] = [...FARM_STRIPS, ...EAST_STRIPS, ...WEST_STRIPS, ...NORTH_STRIPS, ...HELI_STRIPS, ...AUTOSHOP_STRIPS];
export const DISTRICT_SOLIDS: Solid[] = [...FARM_SOLIDS, ...EAST_SOLIDS, ...WEST_SOLIDS, ...NORTH_SOLIDS, ...AUTOSHOP_SOLIDS];
/** 국도의 길가 이야기: 동쪽 국도(정체 구간·무너진 고가), 북쪽 국도(군 검문소), 남쪽 국도 서편 숲(추락한 헬기). */
export const STORY_SOLIDS: Solid[] = [...EAST_STORY_SOLIDS, ...NORTH_STORY_SOLIDS, ...HELI_SOLIDS];
export const STORY_LOOTABLES: Lootable[] = [...EAST_STORY_LOOTABLES, ...NORTH_STORY_LOOTABLES, ...HELI_LOOTABLES];
/** 14단계에 더한 뒤질 곳 전부(구역 안 + 국도의 길가 이야기). 넣은 순서대로 덧붙인다. */
export const DISTRICT_LOOTABLES: Lootable[] = [...FARM_LOOTABLES, ...EAST_LOOTABLES, ...EAST_STORY_LOOTABLES, ...WEST_LOOTABLES, ...NORTH_LOOTABLES, ...NORTH_STORY_LOOTABLES, ...HELI_LOOTABLES];
export const DISTRICT_TRACKS = EAST_TRACKS;
export const DISTRICT_CLEARINGS: readonly { x: number; z: number; w: number; d: number }[] = [...FARM_CLEARINGS, ...EAST_CLEARINGS, ...WEST_CLEARINGS, ...NORTH_CLEARINGS];

/**
 * 지도에 쓰는 구역 안 이름(밝힌 땅에서만 보인다). 구역 이름은 districts.ts.
 * 랜드마크는 지금 카메라(내려다보는 각 53°, 화면 위쪽 끝 너머가 12m 남짓)로는 멀리서 화면에 들지 않는다. 그래서 지도에 이름을
 * 두고, 들른 구역의 랜드마크는 화면 가장자리 표시(LANDMARKS)로 방향을 알린다.
 */
export const DISTRICT_LABELS: { name: string; x: number; z: number }[] = [...FARM_LABELS, ...EAST_LABELS, ...WEST_LABELS, ...NORTH_LABELS, ...HELI_LABELS];

/** 랜드마크: 멀리서 길잡이가 되는 높은 것. 그 구역에 들어가 본 뒤부터 화면 밖이면 가장자리에 방향과 거리를 띄운다. */
export interface Landmark { id: string; name: string; district: DistrictId; x: number; z: number }
export const LANDMARKS: readonly Landmark[] = [
  { id: 'windmill', name: L('풍차', 'Windmill'), district: 'farmland', x: -84, z: 121 },
  { id: 'crane', name: L('타워 크레인', 'Tower crane'), district: 'industrial', x: 138.5, z: 20 },
  { id: 'silo', name: L('사일로', 'Silo'), district: 'industrial', x: 68.2, z: 56.5 },
  { id: 'steeple', name: L('교회 첨탑', 'Church steeple'), district: 'woodland', x: -100.5, z: 24 },
  { id: 'radiotower', name: L('통신탑', 'Radio tower'), district: 'suburb', x: 55.5, z: -73 },
];

const inBox = (x: number, z: number, b: { x: number; z: number; w: number; d: number }, pad = 0) =>
  Math.abs(x - b.x) <= b.w / 2 + pad && Math.abs(z - b.z) <= b.d / 2 + pad;
const NATURAL = new Set<Solid['kind']>(['tree', 'pine', 'rock']);
const SOFT = new Set<DecalKind>(['grass', 'weeds', 'bush', 'leaves', 'branch']);

/** 구역의 몸을 막는 뒤질 곳. */
export function districtLootSolids(): Solid[] {
  return DISTRICT_LOOTABLES.filter(l => l.solid).map(l => ({ kind: 'loot' as const, x: l.x, z: l.z, w: l.w, d: l.d }));
}

/** 구역 자리에 있어 치울 바깥 숲 나무·바위인가. */
export function clearedByDistrict(s: Solid): boolean {
  return NATURAL.has(s.kind) && DISTRICT_CLEARINGS.some(b => inBox(s.x, s.z, b, s.r ?? 0.5));
}

/**
 * 기존 월드(base)에 구역을 덧붙인다. 기존 물체·장식의 순서는 그대로 두고, 구역 자리의 나무·바위와 그 위의 풀·잎
 * 장식만 뺀다. rand는 구역 전용 난수기(DISTRICT_SEED)다.
 */
export function withDistricts(base: World, rand: () => number): World {
  const solids = base.solids.filter(s => !clearedByDistrict(s));
  const added = [...DISTRICT_SOLIDS, ...STORY_SOLIDS, ...districtLootSolids()];
  const overNew = (d: Decal) =>
    (SOFT.has(d.kind) && DISTRICT_STRIPS.some(s => inBox(d.x, d.z, s, 0.4)))
    || added.some(s => s.r !== undefined ? Math.hypot(d.x - s.x, d.z - s.z) < s.r + 0.4 : inBox(d.x, d.z, { x: s.x, z: s.z, w: s.w ?? 1, d: s.d ?? 1 }, 0.4));
  const decals = base.decals.filter(d => !overNew(d));
  return {
    ...base,
    strips: [...base.strips, ...DISTRICT_STRIPS],
    solids: [...solids, ...added],
    decals: [...decals, ...districtDecals(rand, added)],
  };
}

/** 구역 바닥 장식(구역 순서대로 같은 난수를 잇는다). */
function districtDecals(rand: () => number, added: readonly Solid[]): Decal[] {
  const out: Decal[] = [];
  const free = (x: number, z: number) =>
    !added.some(s => s.r !== undefined ? Math.hypot(x - s.x, z - s.z) < s.r + 0.3 : inBox(x, z, { x: s.x, z: s.z, w: s.w ?? 1, d: s.d ?? 1 }, 0.3))
    && !DISTRICT_LOOTABLES.some(l => inBox(x, z, l, 0.6));
  const put = (kind: DecalKind, x: number, z: number, s: number) => { if (free(x, z)) out.push({ kind, x, z, s, rot: rand() * Math.PI * 2 }); };
  farmDecals(put, rand);
  // 동부 산업 지대(농경지 다음 난수), 서부 숲 외곽(동부 다음 난수), 북부 주거 외곽(서부 다음 난수), 추락한 헬기(북부 다음 난수)
  out.push(...eastDecals(rand, free));
  out.push(...westDecals(rand, free));
  out.push(...northDecals(rand, free));
  out.push(...heliDecals(rand, free));
  return out;
}

/** 농경지 바닥 장식: 헛간 둘레의 판자·잡초, 과수원 나무 밑 낙엽, 밭 가장자리 잡초. */
function farmDecals(put: (kind: DecalKind, x: number, z: number, s: number) => void, rand: () => number) {
  // 헛간 둘레
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2, r = 6.5 + rand() * 3;
    const kind: DecalKind = (['plank', 'weeds', 'grass', 'branch'] as const)[Math.floor(rand() * 4)];
    put(kind, -74 + Math.cos(a) * r * 1.1, 90 + Math.sin(a) * r * 0.85, 0.8 + rand() * 0.5);
  }
  // 과수원 나무 밑 낙엽
  for (const [x, z] of ORCHARD) if (rand() < 0.7) put('leaves', x + (rand() - 0.5) * 2, z + (rand() - 0.5) * 2, 1 + rand() * 0.6);
  // 밭 가장자리 잡초
  for (const f of DISTRICT_FIELDS) for (let i = 0; i < 10; i++) {
    const side = rand() < 0.5 ? -1 : 1, along = (rand() - 0.5) * f.d;
    put(rand() < 0.6 ? 'weeds' : 'grass', f.x + side * (f.w / 2 + 0.4 + rand() * 0.8), f.z + along, 0.8 + rand() * 0.5);
  }
}
