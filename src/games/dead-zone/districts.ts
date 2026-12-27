import { L } from './lang';

/**
 * 구역(14단계): 지역(regions.ts) 사이의 빈 땅을 성격 있는 곳으로 만든 넓은 구역. three.js를 모르는 순수 데이터다.
 *
 * 지역과 따로 둔다. 지역 표에 넣으면 들른 지역 업적(n/7), 세이브의 지역 목록 검사, 무리 상한·안개가 함께 바뀐다.
 * 구역은 이름·위험도·얻는 것을 지도와 HUD에 보이고, 그 안에 서 있을 때만 그 구역의 출현 지점을 쓰고 상한을 조금 올린다.
 *
 * 설계(docs/dead-zone-world-expansion.md ③-1)는 네 구역(북부 주거 외곽·동부 산업 지대·남서 농경지·서부 숲 외곽)이다.
 * 하나씩 넣어 네 구역이 모두 있다. 배치는 districtWorld.ts(농경지)·districtEast.ts·districtWest.ts·districtNorth.ts.
 */

export type DistrictId = 'farmland' | 'industrial' | 'woodland' | 'suburb';

export interface District {
  id: DistrictId;
  name: string;
  /** 1(낮음) ~ 5(매우 높음). 지도에는 위험 막대로, 처음 들어설 때는 riskLabel로 보인다. */
  risk: 1 | 2 | 3 | 4 | 5;
  riskLabel: string;
  reward: string;
  /** 처음 들어설 때 한 줄. */
  intro: string;
  /** 넓이(세상 좌표, 가운데·폭·깊이). 지역과 겹치지 않는다. */
  x: number; z: number; w: number; d: number;
  /** 지도에 이름을 쓰는 자리. */
  label: { x: number; z: number };
  /** 이 구역에 서 있으면 평소 무리 상한에 더하는 수. */
  extraAlive: number;
}

export const DISTRICTS: readonly District[] = [
  {
    id: 'farmland', name: L('남서 농경지', 'Southwest farmland'), risk: 2, riskLabel: L('중간', 'Medium'), reward: L('식량·목재', 'Food·Wood'),
    intro: L('버려진 밭과 과수원. 탁 트여 멀리서도 보이고, 숨을 곳이 적다.', 'Abandoned fields and orchards. Wide open: you are seen from afar, with few places to hide.'),
    // x −150~−57, z 57~150: 설계의 범위(−150~−50, 50~150)에서 동네 둘레 숲(±57m)을 뺐다.
    x: -103.5, z: 103.5, w: 93, d: 93, label: { x: -126, z: 128 }, extraAlive: 1,
  },
  {
    id: 'industrial', name: L('동부 산업 지대', 'East industrial zone'), risk: 3, riskLabel: L('중간~높음', 'Medium–High'), reward: L('목재·고철·부품', 'Wood·Scrap·Parts'),
    intro: L('녹슨 컨테이너와 창고가 늘어선 물류 단지. 넓게 트여 무리가 크게 몰린다.', 'A logistics park lined with rusty containers and warehouses. Wide open, so big hordes gather.'),
    // x 57~150, z 9~72: 동쪽 국도(보도 끝 z 7.5) 남쪽부터 군사시설(z 74) 앞까지. 설계 범위(55~150, −5~70)에서 국도·주유소를 뺐다.
    x: 103.5, z: 40.5, w: 93, d: 63, label: { x: 100, z: 40 }, extraAlive: 2,
  },
  {
    id: 'woodland', name: L('서부 숲 외곽', 'West woodland outskirts'), risk: 2, riskLabel: L('중간', 'Medium'), reward: L('식량·식수·의약품', 'Food·Water·Medicine'),
    intro: L('숲 가장자리의 교회와 무너진 구호소. 나무가 빽빽해 가까이 올 때까지 보이지 않는다.', 'A church at the forest edge and a fallen aid camp. The trees are thick: you see nothing until it is close.'),
    // x −150~−57, z 9~57: 서쪽 국도(z ±4.5) 남쪽부터 농경지(z 57) 앞까지. 설계 범위(−150~−55, −5~50)에서 국도와 동네 둘레 숲을 뺐다.
    x: -103.5, z: 33, w: 93, d: 48, label: { x: -138, z: 40 }, extraAlive: 1,
  },
  {
    id: 'suburb', name: L('북부 주거 외곽', 'North residential outskirts'), risk: 3, riskLabel: L('중간~높음', 'Medium–High'), reward: L('식량·생활용품', 'Food·Household goods'),
    intro: L('불탄 집과 비어 버린 대피소. 걸음은 느리지만 수가 많다.', 'Burned houses and an emptied evacuation shelter. They are slow, but there are many.'),
    // x 6~66, z −150~−57: 병원(x −6까지)과 연구시설(x 66부터) 사이. 설계 범위(−5~65, −150~−55)에서 북쪽 국도와 동네 둘레 숲을 뺐다.
    x: 36, z: -103.5, w: 60, d: 93, label: { x: 36, z: -108 }, extraAlive: 2,
  },
];

const BY_ID = new Map(DISTRICTS.map(d => [d.id, d]));
export function district(id: DistrictId): District { return BY_ID.get(id)!; }
export function isDistrictId(v: unknown): v is DistrictId { return typeof v === 'string' && BY_ID.has(v as DistrictId); }

/** (x, z)가 어느 구역 안인가. 구역 넓이는 동네 둘레 숲(±57m) 밖에만 있다. */
export function districtAt(x: number, z: number): District | null {
  for (const d of DISTRICTS) if (Math.abs(x - d.x) <= d.w / 2 && Math.abs(z - d.z) <= d.d / 2) return d;
  return null;
}
