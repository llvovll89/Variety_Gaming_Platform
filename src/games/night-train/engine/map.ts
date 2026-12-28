import { L } from '../../../shared/lang';
import { random, randInt, weighted, type RngHolder } from './rng';
import type { MapNode, NodeType, RunState } from './types';

/** Floors 0..11 are stations along the line; floor 12 is the terminal boss. */
export const FLOORS = 12;
export const BOSS_FLOOR = FLOORS;
export const TREASURE_FLOOR = 6;
export const REST_FLOOR = FLOORS - 1;

export type Act = 1 | 2;
export const actOf = (run: Pick<RunState, 'act'>): Act => (run.act === 2 ? 2 : 1);

/** 노선 하나의 뼈대. `boss`는 종착역의 층이고, 그 앞 층이 역의 수다. */
interface Line {
  boss: number;
  treasure: number;
  /** 이 층부터 강적 칸과 침대칸이 나온다. */
  hard: number;
  prefix: string;
}
export const LINES: Record<Act, Line> = {
  1: { boss: BOSS_FLOOR, treasure: TREASURE_FLOOR, hard: 4, prefix: '' },
  // 해돋이선은 짧고, 첫 역 다음부터 바로 강적이 나온다.
  2: { boss: 8, treasure: 3, hard: 1, prefix: 's' },
};
export const bossFloorOf = (run: Pick<RunState, 'act'>) => LINES[actOf(run)].boss;

interface Region { from: number; to: number; name: string; note: string; color: string }

/** Each stretch of the line has its own name and scenery. */
export const REGIONS: readonly Region[] = [
  { from: 0, to: 3, name: L('교외 선로', 'Suburban Line'), note: L('불 꺼진 마을을 지나는 첫 구간', 'The first stretch, past darkened villages'), color: '#2f8a5a' },
  { from: 4, to: 7, name: L('안개 협곡', 'Fog Gorge'), note: L('강적이 숨어드는 깊은 골짜기', 'A deep valley where strong foes hide'), color: '#7a52b0' },
  { from: 8, to: 11, name: L('별빛 철교', 'Starlight Bridge'), note: L('하늘과 가장 가까운 다리', 'The bridge closest to the sky'), color: '#2c6cc0' },
  { from: 12, to: 12, name: L('새벽역', 'Dawn Station'), note: L('검은 기관차가 기다리는 종착역', 'The last stop, where the black locomotive waits'), color: '#d0562a' },
];

/** 해돋이선(2막)의 구간. */
const SUNRISE_REGIONS: readonly Region[] = [
  { from: 0, to: 3, name: L('서리 고원', 'Frost Plateau'), note: L('해가 오지 않아 얼어붙은 들판', 'Fields frozen while the sun stays away'), color: '#1f7288' },
  { from: 4, to: 7, name: L('오로라 고개', 'Aurora Pass'), note: L('빛의 커튼 사이로 오르는 고갯길', 'A climb between curtains of light'), color: '#a03a80' },
  { from: 8, to: 8, name: L('해돋이역', 'Sunrise Station'), note: L('그믐 역장이 해를 붙잡고 있는 마지막 역', 'The final stop, where the Moonless Stationmaster holds back the sun'), color: '#c2611a' },
];
export const regionsOf = (act: Act) => (act === 2 ? SUNRISE_REGIONS : REGIONS);

const STATION_POOLS = [
  [L('등불마을', 'Lamp Village'), L('버드나무', 'Willow'), L('우체국 앞', 'Post Office'), L('물레방아', 'Watermill'), L('붉은 지붕', 'Red Roofs'), L('종탑', 'Bell Tower'), L('양떼 목장', 'Sheep Farm'), L('건초 언덕', 'Hay Hill'), L('작은 다리', 'Little Bridge'), L('시계방', 'Clock Shop'), L('빵집 골목', 'Bakery Lane'), L('풍차', 'Windmill'), L('사과밭', 'Orchard'), L('우물가', 'Old Well'), L('개울', 'Brook'), L('달맞이', 'Moonrise')],
  [L('안개 고개', 'Fog Pass'), L('이끼 동굴', 'Moss Cave'), L('메아리 절벽', 'Echo Cliff'), L('흐린 호수', 'Dim Lake'), L('부엉이 숲', 'Owl Wood'), L('고사리 계곡', 'Fern Valley'), L('낡은 등대', 'Old Beacon'), L('회색 폭포', 'Gray Falls'), L('구름다리', 'Cloud Bridge'), L('늑대 바위', 'Wolf Rock'), L('버섯 마을', 'Mushroom'), L('은방울 숲', 'Lily Wood'), L('바람 고개', 'Wind Pass'), L('물안개 나루', 'Mist Ferry'), L('갈대밭', 'Reed Field'), L('이슬 언덕', 'Dew Hill')],
  [L('북두 철교', 'Big Dipper'), L('은하 나루', 'Galaxy Pier'), L('별똥 언덕', 'Meteor Hill'), L('혜성 광장', 'Comet Plaza'), L('달빛 정원', 'Moon Garden'), L('오리온', 'Orion'), L('견우 다리', 'Altair'), L('직녀 정원', 'Vega'), L('유성 전망대', 'Star View'), L('성운 터널', 'Nebula'), L('샛별 마을', 'Venus'), L('천문대', 'Observatory'), L('은빛 철탑', 'Silver Mast'), L('별자리 공원', 'Zodiac Park'), L('하늘 정원', 'Sky Garden'), L('새벽별', 'Dawn Star')],
] as const;

const SUNRISE_POOLS = [
  [L('눈꽃 들판', 'Snowbloom'), L('고드름 처마', 'Icicle Eaves'), L('썰매 언덕', 'Sled Hill'), L('얼음 연못', 'Ice Pond'), L('자작나무 숲', 'Birch Wood'), L('눈사람 마을', 'Snowman Town'), L('서리꽃', 'Frost Flower'), L('흰여우 굴', 'Fox Den'), L('벽난로 산장', 'Hearth Lodge'), L('빙하 나루', 'Glacier Pier'), L('함박눈', 'Big Snow'), L('털모자 가게', 'Hat Shop'), L('순록 목장', 'Reindeer Farm'), L('얼음 굴뚝', 'Ice Chimney'), L('싸락눈 고개', 'Sleet Pass'), L('첫눈', 'First Snow')],
  [L('초록 장막', 'Green Veil'), L('보랏빛 능선', 'Violet Ridge'), L('빛의 폭포', 'Light Falls'), L('북극성', 'Polaris'), L('유리 고개', 'Glass Pass'), L('은하 온천', 'Star Springs'), L('춤추는 하늘', 'Dancing Sky'), L('무지개 터널', 'Rainbow Tunnel'), L('극광 전망대', 'Aurora View'), L('별빛 빙벽', 'Star Icewall'), L('메아리 하늘', 'Echo Sky'), L('여명 고개', 'Daybreak'), L('수정 다리', 'Crystal Bridge'), L('비단 구름', 'Silk Cloud'), L('먼동 마루', 'Morning Ridge'), L('햇귀', 'First Ray')],
] as const;

/**
 * Deterministic station names: every node gets a unique name from its region's pool, shuffled by
 * the run seed, so the same run always shows the same line without storing names in the save.
 */
export function stationNames(map: MapNode[], seed: number, act: Act = 1): Map<string, string> {
  const names = new Map<string, string>();
  (act === 2 ? SUNRISE_POOLS : STATION_POOLS).forEach((pool, region) => {
    const nodes = map.filter(n => n.type !== 'boss' && regionIndex(n.floor, act) === region).sort((a, b) => a.floor - b.floor || a.x - b.x);
    const order = [...pool];
    let h = (seed ^ (region + 1) * 0x9e3779b1) >>> 0;
    for (let i = order.length - 1; i > 0; i--) {
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
      const j = h % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    nodes.forEach((node, i) => names.set(node.id, order[i % order.length]));
  });
  for (const node of map) if (node.type === 'boss') names.set(node.id, nodeName('boss', act));
  return names;
}

export function regionIndex(floor: number, act: Act = 1) {
  return Math.max(0, regionsOf(act).findIndex(region => floor >= region.from && floor <= region.to));
}

/** Pretend timetable: the train leaves at 23:58 and each stop is 24 minutes up the line. */
export function departureTime(floor: number, platform = 0, act: Act = 1) {
  // 해돋이선은 새벽역(05:12 도착) 다음 시각부터 이어진다.
  const minutes = (23 * 60 + 58 + (floor + (act === 2 ? BOSS_FLOOR + 2 : 0)) * 24 + platform * 4) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function regionOf(floor: number, act: Act = 1) {
  const regions = regionsOf(act);
  return regions.find(region => floor >= region.from && floor <= region.to) ?? regions[0];
}

export const NODE_NOTES: Record<NodeType, string> = {
  battle: L('그림자 승객과 싸워 카드와 골드를 얻어요.', 'Fight shadow passengers for cards and gold.'),
  elite: L('위험하지만 유물을 꼭 하나 줘요.', 'Dangerous, but always gives a relic.'),
  rest: L('체력을 회복하거나 카드 한 장을 강화해요.', 'Heal or upgrade one card.'),
  shop: L('카드·유물·간식을 사거나 카드를 덜어 내요.', 'Buy cards, relics and snacks, or remove a card.'),
  event: L('무슨 일이 일어날지 몰라요.', 'Anything could happen.'),
  treasure: L('잠긴 화물 상자에 유물이 들어 있어요.', 'A locked crate holds a relic.'),
  boss: L('새벽을 삼킨 검은 기관차. 체력이 절반 아래면 폭주해요.', 'The black locomotive that ate the dawn. Rampages below half HP.'),
};

export const NODE_NAMES: Record<NodeType, string> = {
  battle: L('그림자 승객', 'Battle'), elite: L('강적 칸', 'Elite'), rest: L('침대칸', 'Sleeper'), shop: L('매점칸', 'Buffet'), event: L('수상한 객차', 'Odd car'), treasure: L('화물칸', 'Cargo'), boss: L('새벽역', 'Dawn Station'),
};

/** 종착역은 노선마다 다르므로 화면은 이 둘로 이름과 설명을 읽는다. */
export const nodeName = (type: NodeType, act: Act) => (type === 'boss' && act === 2 ? L('해돋이역', 'Sunrise Station') : NODE_NAMES[type]);
export const nodeNote = (type: NodeType, act: Act) => (type === 'boss' && act === 2 ? L('해를 붙잡은 그믐 역장. 체력이 절반 아래면 온 세상이 캄캄해져요.', 'The Moonless Stationmaster holds the sun. Below half HP, everything goes dark.') : NODE_NOTES[type]);

function rollType(rng: RngHolder, floor: number, parents: NodeType[], line: Line): NodeType {
  const restFloor = line.boss - 1;
  if (floor === 0) return 'battle';
  if (floor === line.treasure) return 'treasure';
  if (floor === restFloor) return 'rest';
  const early = floor < line.hard;
  const weights: Partial<Record<NodeType, number>> = early
    ? { battle: 55, event: 30, shop: 15 }
    : { battle: 44, event: 20, elite: 16, rest: floor === restFloor - 1 || floor === line.treasure - 1 ? 0 : 12, shop: 8 };
  for (let attempt = 0; attempt < 6; attempt++) {
    const type = weighted(rng, weights);
    // Special stops (rest, shop, elite) should not repeat back to back.
    if (type !== 'battle' && type !== 'event' && parents.includes(type)) continue;
    return type;
  }
  return 'battle';
}

/** Connects two sorted floors without crossing lines; every node gets at least one link both ways. */
function connect(rng: RngHolder, upper: MapNode[], lower: MapNode[]) {
  let i = 0, j = 0;
  const link = () => { if (!upper[i].next.includes(lower[j].id)) upper[i].next.push(lower[j].id); };
  link();
  while (i < upper.length - 1 || j < lower.length - 1) {
    if (i === upper.length - 1) j++;
    else if (j === lower.length - 1) i++;
    else {
      const roll = random(rng);
      if (roll < 0.36) i++;
      else if (roll < 0.72) j++;
      else { i++; j++; }
    }
    link();
  }
}

export function generateMap(rng: RngHolder, act: Act = 1): MapNode[] {
  const line = LINES[act];
  const floors: MapNode[][] = [];
  for (let floor = 0; floor < line.boss; floor++) {
    const count = floor === 0 ? 3 : randInt(rng, 2, 4);
    const row: MapNode[] = [];
    for (let i = 0; i < count; i++) {
      const jitter = (random(rng) - 0.5) * (0.5 / count);
      row.push({ id: `${line.prefix}${floor}-${i}`, floor, x: Math.min(0.94, Math.max(0.06, (i + 0.5) / count + jitter)), type: 'battle', next: [] });
    }
    floors.push(row);
  }
  for (let floor = 0; floor < line.boss - 1; floor++) connect(rng, floors[floor], floors[floor + 1]);
  const boss: MapNode = { id: `${line.prefix}${line.boss}-0`, floor: line.boss, x: 0.5, type: 'boss', next: [] };
  for (const node of floors[line.boss - 1]) node.next.push(boss.id);

  const parentsOf = (node: MapNode) => (node.floor === 0 ? [] : floors[node.floor - 1].filter(p => p.next.includes(node.id)));
  for (const row of floors) for (const node of row) node.type = rollType(rng, node.floor, parentsOf(node).map(p => p.type), line);

  // Guarantee at least one shop and one elite somewhere in the middle of the line.
  const middle = floors.slice(line.hard, line.boss - 2).flat();
  for (const needed of ['elite', 'shop'] as const) {
    if (middle.some(node => node.type === needed)) continue;
    const candidates = middle.filter(node => node.type === 'battle' || node.type === 'event');
    if (candidates.length) candidates[Math.floor(random(rng) * candidates.length)].type = needed;
  }
  return [...floors.flat(), boss];
}

export function nodeById(map: MapNode[], id: string) {
  return map.find(node => node.id === id);
}

export function availableNodes(map: MapNode[], path: string[]): MapNode[] {
  if (path.length === 0) return map.filter(node => node.floor === 0);
  const current = nodeById(map, path[path.length - 1]);
  return current ? current.next.map(id => nodeById(map, id)).filter((node): node is MapNode => Boolean(node)) : [];
}
