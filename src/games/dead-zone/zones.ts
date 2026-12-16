import { buildingAt, roomAt } from './interiors';

/**
 * HUD에 띄우는 지명. 위에서부터 처음 맞는 칸의 이름을 쓴다(좁은 곳을 먼저 적는다).
 * 2단계에서 미니맵이 생기면 같은 데이터로 지도에 이름을 쓴다.
 */
interface Zone { name: string; x: number; z: number; w: number; d: number }

const ZONES: Zone[] = [
  { name: '쉘터 마당', x: -27, z: 27, w: 26, d: 23 },
  { name: '편의점 주차장', x: 25, z: -28, w: 28, d: 26 },
  { name: '물탱크 탑 아래', x: -34, z: -33, w: 10, d: 10 },
  { name: '교차로', x: 0, z: 0, w: 12, d: 12 },
  { name: '동서 큰길', x: 0, z: 0, w: 120, d: 12 },
  { name: '남북 큰길', x: 0, z: 0, w: 12, d: 120 },
  { name: '북서 주택가', x: -27, z: -27, w: 54, d: 54 },
  { name: '북동 상가', x: 27, z: -27, w: 54, d: 54 },
  { name: '남동 주택가', x: 27, z: 27, w: 54, d: 54 },
  { name: '쉘터 주변', x: -27, z: 27, w: 54, d: 54 },
];

/** 월드 가장자리(숲)로 보는 거리. */
const EDGE = 44;
const FOREST = '숲 가장자리';
/** 어디에도 들지 않는 빈터. 둘러본 구역으로 세지 않는다. */
const ELSEWHERE = '주택가';

/** 탐험 업적이 세는 구역(meta.ts의 '모두 둘러보기' 목표 수와 같다). */
export const EXPLORE_ZONES: readonly string[] = [...ZONES.map(z => z.name), FOREST];
export const TOWER_ZONE = '물탱크 탑 아래';

/** 건물 안(9단계)이면 "건물 · 방"(둘러본 구역으로 세지 않는다). */
export function zoneAt(x: number, z: number): string {
  const b = buildingAt(x, z);
  if (b) { const r = roomAt(b, x, z); return r ? `${b.name} · ${r.name}` : b.name; }
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return FOREST;
  return ZONES.find(a => Math.abs(x - a.x) <= a.w / 2 && Math.abs(z - a.z) <= a.d / 2)?.name ?? ELSEWHERE;
}
