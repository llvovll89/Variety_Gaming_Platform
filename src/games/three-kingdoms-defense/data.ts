export type Faction = 'wei' | 'shu' | 'wu' | 'qun';
export type Role = 'spear' | 'cavalry' | 'archer' | 'strategist';

export const ROWS = 6;
export const COLS = 6;
export const BENCH = 6;
export const SHOP = 5;
/**
 * 순환로: 격자(0~COLS, 0~ROWS 칸) 바깥 반 칸을 시계 방향으로 도는 사각 길.
 * 적은 왼쪽 위 모퉁이(거리 0)에서 출발해 위→오른쪽→아래→왼쪽 변을 돈다.
 * 성은 왼쪽 변 가운데에 붙어 있고, 적이 그 앞을 지날 때마다 성 HP를 깎는다. 죽을 때까지 계속 돈다.
 */
export const LAP = 2 * (COLS + 1) + 2 * (ROWS + 1);
export const CASTLE_D = 2 * (COLS + 1) + (ROWS + 1) + (ROWS + 1) / 2;

/** 순환로 위 거리 d의 좌표(칸 단위, 격자 왼쪽 위가 0,0). */
export function pathPoint(d: number): { x: number; y: number } {
  const w = COLS + 1, h = ROWS + 1;
  let k = ((d % LAP) + LAP) % LAP;
  if (k < w) return { x: -0.5 + k, y: -0.5 };
  k -= w;
  if (k < h) return { x: COLS + 0.5, y: -0.5 + k };
  k -= h;
  if (k < w) return { x: COLS + 0.5 - k, y: ROWS + 0.5 };
  k -= w;
  return { x: -0.5, y: ROWS + 0.5 - k };
}
export const WAVES = 15;
export const REROLL_COST = 2;
export const START_GOLD = 10;

export const FACTIONS: Record<Faction, { name: string; color: string }> = {
  wei: { name: '위', color: '#3a6fc4' },
  shu: { name: '촉', color: '#3f9b4f' },
  wu: { name: '오', color: '#c9433a' },
  qun: { name: '군웅', color: '#8a5cc2' },
};

/**
 * 병종은 사거리를 정한다(칸 중심에서 잰 칸 수). 창은 순환로에 붙은 바깥 칸에 둬야 닿고,
 * 궁은 한 칸 안쪽에서도 닿는다. 책사는 거리와 상관없이 가장 앞선 적 여럿을 동시에 친다.
 */
export const ROLES: Record<Role, { name: string; range: number; targets: number; splash: number }> = {
  spear: { name: '창병', range: 1.6, targets: 1, splash: 0 },
  cavalry: { name: '기병', range: 2.3, targets: 1, splash: 1.1 },
  archer: { name: '궁병', range: 3.6, targets: 1, splash: 0 },
  strategist: { name: '책사', range: 99, targets: 3, splash: 0 },
};

export interface UnitDef { id: string; name: string; faction: Faction; role: Role; cost: 1 | 2 | 3 | 4; atk: number; interval: number }

const u = (id: string, name: string, faction: Faction, role: Role, cost: UnitDef['cost'], atk: number, interval: number): UnitDef => ({ id, name, faction, role, cost, atk, interval });

export const UNITS: UnitDef[] = [
  u('xuchu', '허저', 'wei', 'spear', 1, 15, 1.0),
  u('xiahouyuan', '하후연', 'wei', 'archer', 1, 7, 0.9),
  u('xiahoudun', '하후돈', 'wei', 'cavalry', 2, 15, 1.2),
  u('guojia', '곽가', 'wei', 'strategist', 2, 7, 1.6),
  u('zhangliao', '장료', 'wei', 'cavalry', 3, 24, 1.1),
  u('caocao', '조조', 'wei', 'strategist', 4, 18, 1.3),
  u('liubei', '유비', 'shu', 'archer', 1, 7, 1.0),
  u('zhangfei', '장비', 'shu', 'spear', 1, 16, 1.1),
  u('huangzhong', '황충', 'shu', 'archer', 2, 12, 1.0),
  u('guanyu', '관우', 'shu', 'cavalry', 3, 26, 1.2),
  u('zhaoyun', '조운', 'shu', 'spear', 3, 30, 0.8),
  u('zhugeliang', '제갈량', 'shu', 'strategist', 4, 17, 1.2),
  u('huanggai', '황개', 'wu', 'spear', 1, 14, 1.0),
  u('taishici', '태사자', 'wu', 'archer', 1, 8, 1.0),
  u('ganning', '감녕', 'wu', 'cavalry', 2, 16, 1.1),
  u('sunshangxiang', '손상향', 'wu', 'archer', 2, 11, 0.8),
  u('zhouyu', '주유', 'wu', 'strategist', 3, 12, 1.4),
  u('sunce', '손책', 'wu', 'cavalry', 4, 38, 1.0),
  u('huaxiong', '화웅', 'qun', 'spear', 1, 16, 1.1),
  u('yuanshao', '원소', 'qun', 'archer', 1, 7, 0.9),
  u('dongzhuo', '동탁', 'qun', 'spear', 2, 22, 1.3),
  u('diaochan', '초선', 'qun', 'strategist', 2, 6, 1.5),
  u('yanliang', '안량', 'qun', 'cavalry', 3, 25, 1.1),
  u('lubu', '여포', 'qun', 'cavalry', 4, 44, 1.0),
];
export const UNIT_BY_ID = Object.fromEntries(UNITS.map(def => [def.id, def])) as Record<string, UnitDef>;

/** ★가 오를 때 공격력 배수. 3장을 합쳐 1장이 되므로 2배보다 조금 덜 오르면 합성이 손해처럼 느껴진다. */
export const STAR_MULT = [0, 1, 2.2, 4.8];

/** 웨이브가 지날수록 비싼 장수가 상점에 나온다. [1원, 2원, 3원, 4원] 가중치. */
export function shopOdds(wave: number): [number, number, number, number] {
  if (wave <= 2) return [80, 20, 0, 0];
  if (wave <= 4) return [60, 32, 8, 0];
  if (wave <= 7) return [40, 38, 18, 4];
  if (wave <= 10) return [28, 34, 28, 10];
  return [18, 30, 32, 20];
}

/** 격자에 동시에 세울 수 있는 장수 수. 웨이브가 지나면 늘어난다. */
export function boardCap(wave: number, bonus: number) {
  return Math.min(COLS * ROWS, 3 + Math.floor(wave / 2) + bonus);
}

export type EnemyKind = 'soldier' | 'brute' | 'rider' | 'zhangbao' | 'zhangliang' | 'zhangjiao';
export const ENEMIES: Record<EnemyKind, { name: string; hp: number; speed: number; leak: number; gold: number; boss?: boolean }> = {
  soldier: { name: '황건병', hp: 60, speed: 1.6, leak: 1, gold: 1 },
  brute: { name: '황건 역사', hp: 190, speed: 1.05, leak: 2, gold: 2 },
  rider: { name: '황건 기병', hp: 80, speed: 2.6, leak: 1, gold: 1 },
  zhangbao: { name: '장보', hp: 1000, speed: 0.8, leak: 5, gold: 10, boss: true },
  zhangliang: { name: '장량', hp: 3600, speed: 0.75, leak: 8, gold: 15, boss: true },
  zhangjiao: { name: '장각', hp: 11000, speed: 0.7, leak: 20, gold: 0, boss: true },
};

export interface Spawn { at: number; kind: EnemyKind }

/** 웨이브 n의 적 체력 배수. 장수 성장(★·시너지)이 대략 이 곡선을 따라잡아야 한다. */
export const hpScale = (wave: number) => Math.pow(1.19, wave - 1);

export function waveName(wave: number) {
  if (wave === 5) return '장보 출진';
  if (wave === 10) return '장량 출진';
  if (wave === WAVES) return '천공장군 장각';
  return `황건적 ${wave}진`;
}

export type Buff = { atk?: number; speed?: number; range?: number; crit?: number };

/** 인원 단계별 시너지. 같은 장수를 둘 세워도 한 명으로 센다. */
export interface Synergy { key: Faction | Role; name: string; tiers: number[]; describe: (tier: number) => string }
export const SYNERGIES: Synergy[] = [
  { key: 'wei', name: '위', tiers: [2, 4], describe: t => `위 장수 공격력 +${[15, 40][t]}%` },
  { key: 'shu', name: '촉', tiers: [2, 4], describe: t => `촉 장수 공격 속도 +${[15, 40][t]}%` },
  { key: 'wu', name: '오', tiers: [2, 4], describe: t => `오 장수 치명타 ${[15, 35][t]}% (2배)` },
  { key: 'qun', name: '군웅', tiers: [2, 4], describe: t => `적 처치 시 ${[20, 45][t]}% 확률로 금 +1` },
  { key: 'spear', name: '창병', tiers: [2, 4], describe: t => `창병 사거리 +${[0.5, 1][t]}` },
  { key: 'cavalry', name: '기병', tiers: [2, 4], describe: t => `기병 공격 속도 +${[20, 45][t]}%` },
  { key: 'archer', name: '궁병', tiers: [2, 4], describe: t => `궁병 공격력 +${[20, 45][t]}%` },
  { key: 'strategist', name: '책사', tiers: [2, 3], describe: t => `모든 적 이동 속도 -${[12, 25][t]}%` },
];

/**
 * 진형: 격자 위 모양. (행, 열) 오프셋이고, 열이 클수록 적 쪽(앞)이다.
 * 같은 진형은 한 번만 친다. 장수 한 명이 여러 진형에 들어가도 된다.
 */
export interface Formation { id: string; name: string; cells: [number, number][]; buff: Buff; text: string }
export const FORMATIONS: Formation[] = [
  { id: 'fish', name: '어린진', cells: [[0, 0], [-1, -1], [1, -1]], buff: { atk: 0.3 }, text: '오른쪽을 향한 삼각형 · 공격력 +30%' },
  { id: 'crane', name: '학익진', cells: [[0, 0], [1, -1], [2, -1], [3, 0]], buff: { atk: 0.15, range: 1 }, text: '양 날개를 편 V · 공격력 +15%, 사거리 +1' },
  { id: 'snake', name: '장사진', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], buff: { speed: 0.3 }, text: '세로로 넷 한 줄 · 공격 속도 +30%' },
];

/**
 * 연의 사건: 특정 장수가 함께 서면 발동한다. risky는 이득과 함께 대가가 있는 조합이다.
 * 구체 효과는 engine이 id로 처리한다.
 */
export interface StoryEvent { id: string; name: string; members: string[]; text: string; risky?: boolean; blockedBy?: string }
export const EVENTS: StoryEvent[] = [
  { id: 'peach', name: '도원결의', members: ['liubei', 'guanyu', 'zhangfei'], text: '세 형제 공격력 +40%, 공격 속도 +20%' },
  { id: 'cottage', name: '삼고초려', members: ['liubei', 'zhugeliang'], text: '제갈량 공격력 +60%' },
  { id: 'redcliff', name: '적벽대전', members: ['zhouyu', 'huanggai', 'zhugeliang'], text: '10초마다 화공: 모든 적에게 큰 불 피해' },
  { id: 'chain', name: '연환계', members: ['diaochan', 'lubu', 'dongzhuo'], text: '여포 공격력 +80%, 배신 걱정 없음' },
  { id: 'emperor', name: '협천자', members: ['caocao', 'guojia'], text: '웨이브를 넘길 때마다 금 +3' },
  { id: 'betrayal', name: '양부의 칼', members: ['lubu', 'dongzhuo'], text: '여포 공격력 +50%. 단, 웨이브마다 30% 확률로 여포가 동탁을 벤다', risky: true, blockedBy: 'chain' },
];

export type MonarchId = 'liubei' | 'caocao' | 'sunquan';
export interface Monarch { id: MonarchId; name: string; title: string; faction: Faction; text: string; unlock: string }
export const MONARCHS: Monarch[] = [
  { id: 'liubei', name: '유비', title: '인덕', faction: 'shu', text: '촉 장수가 자주 보이고, 웨이브를 넘길 때마다 성 HP +1', unlock: '처음부터' },
  { id: 'caocao', name: '조조', title: '인재 등용', faction: 'wei', text: '위 장수가 자주 보이고, 정비마다 무료 새로고침 1번', unlock: '8웨이브 도달' },
  { id: 'sunquan', name: '손권', title: '강동의 부', faction: 'wu', text: '오 장수가 자주 보이고, 이자 상한 5 → 8', unlock: '1장 평정' },
];

export type RewardId = 'gold' | 'recruit' | 'tactics' | 'walls' | 'command' | 'crossbow' | 'saddle' | 'fire' | 'pike' | 'granary';
export const REWARDS: Record<RewardId, { name: string; text: string; once?: boolean }> = {
  gold: { name: '군자금', text: '금 +8' },
  recruit: { name: '인재 천거', text: '지금 상점 등급의 장수 1명을 대기열로' },
  tactics: { name: '병법서', text: '모든 장수 공격력 +10%' },
  walls: { name: '성벽 보수', text: '성 HP +5' },
  command: { name: '통솔', text: '격자에 세울 수 있는 장수 +1', once: true },
  crossbow: { name: '연노', text: '궁병 공격 속도 +20%' },
  saddle: { name: '등자', text: '기병 공격력 +25%' },
  fire: { name: '화공 비책', text: '책사 공격력 +35%' },
  pike: { name: '장창', text: '창병 사거리 +0.5' },
  granary: { name: '군량미', text: '이자 상한 +2' },
};
