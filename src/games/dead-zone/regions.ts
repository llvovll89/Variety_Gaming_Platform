import type { BuildingId } from './interiorKit';
import { L } from './lang';

/**
 * 새 지역(10단계)의 데이터: 이름, 위험도, 핵심 보상, 넓이, 그 지역의 들어갈 수 있는 건물, 분위기. three.js를 모르는
 * 순수 데이터다. 바깥 배치(길·소품·나무)는 regionWorld.ts, 실내는 regionBuildings.ts, 출현 지점은 horde.ts가
 * 이 표를 기준으로 짓는다.
 *
 * 월드: 동네(±50m, 둘레 숲)는 그대로 두고, 바깥으로 ±150m까지 넓혔다. 동네의 큰길 네 갈래가 바깥으로 이어지고,
 * 그 길과 갈림길·숲길 끝에 지역이 있다. 가까운 곳(주유소)은 덜 위험하고, 먼 구석(군사시설·연구시설)일수록 위험하다.
 */

/** 동네 반 폭(9단계까지의 월드). 이 안의 배치와 난수는 그대로 둔다. */
export const TOWN_HALF = 50;
/** 넓어진 월드의 반 폭(걸을 수 있는 땅). (WORLD_HALF + 10)이 4의 배수라 지도 칸(4m)이 옛 격자와 그대로 겹친다. */
export const WORLD_HALF = 150;

export type RegionId = 'gas' | 'camp' | 'market' | 'police' | 'hospital' | 'military' | 'lab';

export interface Region {
  id: RegionId;
  name: string;
  /** 1(낮음) ~ 5(매우 높음). 지도·안내에 보이는 말은 riskLabel. */
  risk: 1 | 2 | 3 | 4 | 5;
  riskLabel: string;
  /** 핵심 보상(지도·처음 들어설 때의 안내). */
  reward: string;
  /** 처음 들어설 때 한 줄. */
  intro: string;
  /** 지역의 넓이(가운데·폭·깊이, 세상 좌표). */
  x: number; z: number; w: number; d: number;
  /** 지도에 이름을 쓰는 자리. */
  label: { x: number; z: number };
  building: BuildingId;
  /** 이 지역에 서 있으면 평소 무리 상한에 더하는 수(위험한 곳에 조금 더 많다. 수보다 종류로 어렵게 한다). */
  extraAlive: number;
  /** 안개를 당기는 배율(1 = 그대로). 숲속 캠핑장은 시야가 좁다. */
  fog: number;
}

export const REGIONS: readonly Region[] = [
  {
    id: 'gas', name: L('주유소', 'Gas station'), risk: 1, riskLabel: L('낮음~중간', 'Low~Medium'), reward: L('공구·부품', 'Tools·Parts'), intro: L('동쪽 국도변 주유소. 정비소에 공구가 남아 있을지 모른다.', 'Gas station on the east highway. There may be tools left in the garage.'),
    x: 82, z: -18.5, w: 40, d: 27, label: { x: 86, z: -30 }, building: 'garage', extraAlive: 0, fog: 1,
  },
  {
    id: 'camp', name: L('캠핑장', 'Campground'), risk: 2, riskLabel: L('중간', 'Medium'), reward: L('식량·생존 장비', 'Food·Survival gear'), intro: L('숲속 캠핑장. 나무가 빽빽해 멀리 보이지 않는다.', 'Campground in the woods. The trees are thick and you cannot see far.'),
    x: -114, z: -116, w: 68, d: 64, label: { x: -112, z: -126 }, building: 'lodge', extraAlive: 1, fog: 0.62,
  },
  {
    id: 'market', name: L('대형 마트', 'Supermarket'), risk: 2, riskLabel: L('중간', 'Medium'), reward: L('식량·식수', 'Food·Water'), intro: L('서쪽 길가의 대형 마트. 창고 쪽이 더 위험하다.', 'Supermarket by the west road. The storeroom side is more dangerous.'),
    x: -107, z: -25.5, w: 66, d: 41, label: { x: -108, z: -40 }, building: 'market', extraAlive: 2, fog: 1,
  },
  {
    id: 'police', name: L('경찰서', 'Police station'), risk: 3, riskLabel: L('중간~높음', 'Medium~High'), reward: L('무기·방어 장비', 'Weapons·Armor'), intro: L('남쪽 경찰서. 무기 보관실은 잠겨 있다.', 'Police station to the south. The armory is locked.'),
    x: 29, z: 89, w: 46, d: 46, label: { x: 28, z: 80 }, building: 'police', extraAlive: 2, fog: 1,
  },
  {
    id: 'hospital', name: L('병원', 'Hospital'), risk: 4, riskLabel: L('높음', 'High'), reward: L('의료용품', 'Medical supplies'), intro: L('북쪽 병원. 복도가 좁고 어둡다.', 'Hospital to the north. The hallways are narrow and dark.'),
    x: -35, z: -101, w: 58, d: 54, label: { x: -34, z: -114 }, building: 'hospital', extraAlive: 3, fog: 0.9,
  },
  {
    id: 'military', name: L('군사시설', 'Military base'), risk: 5, riskLabel: L('매우 높음', 'Very high'), reward: L('고급 무기·탄약', 'High-grade weapons·Ammo'), intro: L('남동쪽 군사시설. 방호복을 입은 감염자가 지키고 있다.', 'Military base to the southeast. Infected in hazmat suits guard it.'),
    x: 107, z: 111, w: 82, d: 74, label: { x: 112, z: 98 }, building: 'barracks', extraAlive: 4, fog: 1,
  },
  {
    id: 'lab', name: L('연구시설', 'Research lab'), risk: 5, riskLabel: L('매우 높음', 'Very high'), reward: L('희귀 아이템·기록', 'Rare items·Records'), intro: L('북동쪽 연구시설. 무슨 일이 있었는지 아무도 모른다.', 'Research lab to the northeast. Nobody knows what happened there.'),
    x: 107, z: -109, w: 82, d: 78, label: { x: 112, z: -122 }, building: 'lab', extraAlive: 4, fog: 0.85,
  },
];

const BY_ID = new Map(REGIONS.map(r => [r.id, r]));
export function region(id: RegionId): Region { return BY_ID.get(id)!; }
export function isRegionId(v: unknown): v is RegionId { return typeof v === 'string' && BY_ID.has(v as RegionId); }

/** (x, z)가 어느 지역 안인가(바깥 세상 좌표). */
export function regionAt(x: number, z: number): Region | null {
  for (const r of REGIONS) if (Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2) return r;
  return null;
}

/** 그 건물이 있는 지역(동네 건물이면 null). */
export function regionOfBuilding(id: BuildingId): Region | null {
  return REGIONS.find(r => r.building === id) ?? null;
}
