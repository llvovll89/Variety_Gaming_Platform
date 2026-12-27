import { buildingAt, roomAt } from './interiors';
import { districtAt } from './districts';
import { regionAt, TOWN_HALF } from './regions';
import { L } from './lang';

/**
 * HUD에 띄우는 지명. 위에서부터 처음 맞는 칸의 이름을 쓴다(좁은 곳을 먼저 적는다).
 * 2단계에서 미니맵이 생기면 같은 데이터로 지도에 이름을 쓴다.
 */
interface Zone { name: string; x: number; z: number; w: number; d: number }

const ZONES: Zone[] = [
  { name: '쉘터 마당', x: -27, z: 27, w: 26, d: 23 }, // ko-only
  { name: '편의점 주차장', x: 25, z: -28, w: 28, d: 26 }, // ko-only
  { name: '물탱크 탑 아래', x: -34, z: -33, w: 10, d: 10 }, // ko-only
  { name: '교차로', x: 0, z: 0, w: 12, d: 12 }, // ko-only
  { name: '동서 큰길', x: 0, z: 0, w: 120, d: 12 }, // ko-only
  { name: '남북 큰길', x: 0, z: 0, w: 12, d: 120 }, // ko-only
  { name: '북서 주택가', x: -27, z: -27, w: 54, d: 54 }, // ko-only
  { name: '북동 상가', x: 27, z: -27, w: 54, d: 54 }, // ko-only
  { name: '남동 주택가', x: 27, z: 27, w: 54, d: 54 }, // ko-only
  { name: '쉘터 주변', x: -27, z: 27, w: 54, d: 54 }, // ko-only
];

/** 월드 가장자리(숲)로 보는 거리. */
const EDGE = 44;
const FOREST = '숲 가장자리'; // ko-only
/** 어디에도 들지 않는 빈터. 둘러본 구역으로 세지 않는다. */
const ELSEWHERE = L('주택가', 'Residential area');

/** 탐험 업적이 세는 구역(meta.ts의 '모두 둘러보기' 목표 수와 같다). */
export const EXPLORE_ZONES: readonly string[] = [...ZONES.map(z => z.name), FOREST];
export const TOWER_ZONE = '물탱크 탑 아래'; // ko-only

/** 화면에 적는 구역 이름(zoneLabel.ts). */
export { zoneLabel } from './zoneLabel';

/**
 * 동네 밖(10단계). 지역(regions.ts) 이름이 먼저고, 큰길이 이어진 국도와 농가, 나머지는 바깥 숲이다.
 * 지역은 둘러본 구역(EXPLORE_ZONES, 업적)과 따로 세고(들른 지역), 이 이름들은 구역 업적에 들지 않는다.
 * 14단계 구역(districts.ts)의 이름도 업적에 들지 않는다.
 */
const TOWN_EDGE = TOWN_HALF + 7;
const OUTER: Zone[] = [
  { name: L('농가', 'Farmhouse'), x: -104, z: 94, w: 44, d: 34 },
  { name: L('동쪽 국도', 'East highway'), x: 104, z: 0, w: 94, d: 12 },
  { name: L('서쪽 국도', 'West highway'), x: -104, z: 0, w: 94, d: 12 },
  { name: L('북쪽 국도', 'North highway'), x: 0, z: -104, w: 12, d: 94 },
  { name: L('남쪽 국도', 'South highway'), x: 0, z: 104, w: 12, d: 94 },
  { name: L('연구소 가는 길', 'Road to the lab'), x: 48, z: -90, w: 90, d: 10 },
  { name: L('군 진입로', 'Military access road'), x: 42, z: 128, w: 78, d: 10 },
];
export const OUTER_FOREST = L('바깥 숲', 'Outer forest');

/** 건물 안(9단계)이면 "건물 · 방"(둘러본 구역으로 세지 않는다). */
export function zoneAt(x: number, z: number): string {
  const b = buildingAt(x, z);
  if (b) { const r = roomAt(b, x, z); return r ? `${b.name} · ${r.name}` : b.name; }
  if (Math.abs(x) > TOWN_EDGE || Math.abs(z) > TOWN_EDGE) {
    const reg = regionAt(x, z);
    if (reg) return reg.name;
    // 14단계: 좁은 바깥 이름(농가·국도)이 먼저고, 그 밖의 구역 땅은 구역 이름이다.
    return OUTER.find(a => Math.abs(x - a.x) <= a.w / 2 && Math.abs(z - a.z) <= a.d / 2)?.name ?? districtAt(x, z)?.name ?? OUTER_FOREST;
  }
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return FOREST;
  return ZONES.find(a => Math.abs(x - a.x) <= a.w / 2 && Math.abs(z - a.z) <= a.d / 2)?.name ?? ELSEWHERE;
}
