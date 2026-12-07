import {
  AWAKEN_ATK, BENCH, bossesOf, CASTLE_D, CLASS_ORDER, counterOf, ENEMY_CLASSES, COLS, DIFFICULTIES, ENEMIES, EVENTS, FACTIONS, FORMATIONS, LAP, MAX_STAR, pathPoint, hpScale, REROLL_COST, REWARDS, ROLES, ROWS, SPAWN_LEAD,
  SHOP, shopOdds, skillCd, skillOf, STAR_COPIES, STAR_MULT, STAR_SPEED, starOf, START_GOLD, SYNERGIES, ULTIMATES, UNIT_BY_ID, UNITS,
  type Buff, type Difficulty, type EnemyClass, type EnemyKind, type Faction, type RewardId, type Role, type SkillDef, type Spawn, type UnitDef,
} from './data';

/**
 * 같은 장수는 한 명만 둘 수 있다. copies는 이 장수에게 들인 수(산 수), star는 거기서 나온 ★(starOf).
 * cd = 다음 공격까지, sk = 다음 스킬까지, ult = 다음 ★5 특급 스킬까지(초). sk·ult는 출진할 때 채운다.
 * face는 마지막으로 친 쪽(1 = 오른쪽, -1 = 왼쪽). 그리기만 쓴다.
 */
export interface Unit {
  uid: number; id: string; star: number; copies?: number; cd: number; sk?: number; ult?: number; face?: 1 | -1;
  /** 조합으로 얻은 장수의 판 값(재료 둘을 팔 때 받았을 금). 없으면 들인 수로 셈한다. */
  value?: number;
}
/** 이 장수에게 들인 수. copies가 없는(예전에 만든) 장수는 ★에서 거꾸로 셈한다. */
export const copiesOf = (unit: Pick<Unit, 'star' | 'copies'>) => unit.copies ?? STAR_COPIES[unit.star];
/** 다음 ★까지 더 사야 하는 수. ★5면 null. */
export function toNextStar(unit: Pick<Unit, 'star' | 'copies'>): { have: number; need: number } | null {
  if (unit.star >= MAX_STAR) return null;
  const base = STAR_COPIES[unit.star];
  return { have: copiesOf(unit) - base, need: STAR_COPIES[unit.star + 1] - base };
}
/**
 * d는 순환로를 따라 걸은 거리(바퀴를 넘어 계속 는다). nextHit에 닿으면 성을 치고 한 바퀴 뒤로 미룬다.
 * ~Until은 상태이상이 풀리는 전투 시각.
 */
export interface Enemy {
  eid: number; kind: EnemyKind; d: number; nextHit: number; hp: number; maxHp: number; hitAt: number;
  stunUntil: number; slowUntil: number; slowAmt: number; charmUntil: number; burnUntil: number; burnDps: number;
  /** 지금 타는 불을 놓은 장수(id). 화상 피해를 그 장수의 전공으로 센다. */
  burnBy?: string;
  /** 이 적이 나온 웨이브. 앞 웨이브 적이 남아 있으면 다음 웨이브가 기다린다. 예전 저장본에는 없다. */
  wave?: number;
}
export const enemyPos = (e: Enemy) => pathPoint(e.d);
export type Loc = { kind: 'grid'; r: number; c: number } | { kind: 'bench'; i: number };
/** 스킬이 잠깐 올려 주는 능력치. */
export interface Boost { uid: number; until: number; atk: number; speed: number; crit: number; range: number }
export type Fx =
  | { kind: 'shot'; uid: number; role: Role; r: number; c: number; tx: number; ty: number; at: number; crit: boolean }
  | { kind: 'fire'; at: number }
  | { kind: 'poof'; x: number; y: number; at: number; boss: boolean }
  | { kind: 'text'; x: number; y: number; text: string; at: number; tone: 'gold' | 'leak' | 'crit' | 'heal' }
  /** 스킬 이름표(장수 머리 위). ult는 ★5 특급 스킬. */
  | { kind: 'skill'; uid: number; id: string; r: number; c: number; at: number; ult?: boolean }
  /** 스킬이 터진 자리(격자 좌표 중심, 반경 칸). */
  | { kind: 'burst'; id: string; x: number; y: number; radius: number; at: number; ult?: boolean };
export type Phase = 'plan' | 'battle' | 'reward' | 'won' | 'lost';

export interface RunState {
  seed: number;
  difficulty: Difficulty;
  /** 이 판의 마지막 웨이브(난이도가 정한다). 평정한 뒤 추가 웨이브를 이어 가면 wave가 이보다 커진다. */
  waves: number;
  /** 평정한 뒤 추가 웨이브를 이어 가는 중인가. */
  endless?: boolean;
  /** 오늘의 출진(일일 도전)으로 시작한 판: 도전 id와 목표 웨이브. 판이 끝나면 이 id로 기록한다. */
  daily?: { id: string; goal: number };
  /** 양부의 칼(배신)을 마지막으로 굴린 웨이브. 웨이브마다 한 번만 굴린다. */
  betrayWave?: number;
  phase: Phase;
  wave: number;
  /** 첫 웨이브 전 정비 시간이 끝나 저절로 출진하기까지 남은 초. 첫 웨이브 앞에만 정비 단계가 있다. */
  planLeft: number;
  /**
   * 다음 웨이브가 저절로 오기까지 남은 초(싸우는 중에만 준다). 남은 적이 있어도 시간이 되면 다음 웨이브가 겹쳐 온다.
   * 마지막 웨이브에는 없다(다 쓰러뜨려야 평정). 예전 저장본에는 없다.
   */
  waveLeft?: number;
  /** 웨이브마다 많이 나오는 적 병종을 정하는 씨앗(판 난수와 따로라 미리 예고할 수 있다). 예전 저장본에는 없다. */
  classSeed?: number;
  gold: number;
  hp: number;
  maxHp: number;
  grid: (Unit | null)[];
  bench: (Unit | null)[];
  shop: (string | null)[];
  /** 각성 무기를 얻은 장수(id). 같은 장수는 몇 명이든 모두 각성한다. */
  awakened: string[];
  /** 잠근 장수(id). 상점·모병 보상·조합에 나오지 않는다. */
  locked: string[];
  /** 방금 각성한 장수. UI가 큰 알림으로 띄우고 비운다. */
  drops: string[];
  perks: Partial<Record<RewardId, number>>;
  rewardChoices: RewardId[];
  time: number;
  spawns: Spawn[];
  spawnIdx: number;
  enemies: Enemy[];
  fireAt: number;
  fx: Fx[];
  boosts: Boost[];
  /** 화면에 띄울 알림. UI가 읽고 비운다. */
  notes: string[];
  nextUid: number;
  nextEid: number;
  stats: { kills: number; leaked: number; events: string[]; formations: string[]; bestStar: number; bosses: number };
  /**
   * 장수별 전공(실제로 깎은 적 체력, 넘친 피해는 빼고). wave는 이번(또는 방금 끝난) 웨이브, total은 판 전체.
   * 같은 장수는 한 명뿐이라 장수 id로 센다. 판 데미지 미터와 결과 화면이 읽는다. 예전 저장본에는 없다.
   */
  dealt?: Record<string, Dealt>;
}

export interface Dealt { wave: number; total: number }

/** 장수 id에 실제 피해를 더한다. */
function credit(s: RunState, id: string, amount: number) {
  if (amount <= 0) return;
  const d = ((s.dealt ??= {})[id] ??= { wave: 0, total: 0 });
  d.wave += amount;
  d.total += amount;
}

/** 전공 순위: 이번 웨이브(wave) 또는 판 전체(total)가 큰 순. 0은 뺀다. */
export function dealtRanking(s: RunState, by: keyof Dealt): { id: string; amount: number }[] {
  return Object.entries(s.dealt ?? {}).map(([id, d]) => ({ id, amount: d[by] })).filter(x => x.amount > 0).sort((a, b) => b.amount - a.amount);
}

/** 상태 안에 씨앗을 두어 한 판을 그대로 다시 돌릴 수 있게 한다(mulberry32). */
export function rand(s: RunState) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(s: RunState, list: readonly T[]) => list[Math.floor(rand(s) * list.length)];

export const interestCap = (s: RunState) => 5 + 2 * (s.perks.granary ?? 0);
export const isAwake = (s: RunState, id: string) => s.awakened.includes(id);
/** 정비(사기·팔기·새로고침·옮기기)는 웨이브 사이에도, 전투 중에도 할 수 있다. 보상을 고르는 동안과 판이 끝난 뒤만 막는다. */
export const canManage = (s: RunState) => s.phase === 'plan' || s.phase === 'battle';
/** 전투 중에 옮긴 장수는 자리를 잡느라 이만큼(초) 공격을 쉰다. */
export const MOVE_DELAY = 0.5;
export const gridIndex = (r: number, c: number) => r * COLS + c;
export const unitAt = (s: RunState, loc: Loc) => (loc.kind === 'grid' ? s.grid[gridIndex(loc.r, loc.c)] : s.bench[loc.i]);
const setAt = (s: RunState, loc: Loc, unit: Unit | null) => {
  if (loc.kind === 'grid') s.grid[gridIndex(loc.r, loc.c)] = unit; else s.bench[loc.i] = unit;
};
export const onGrid = (s: RunState) => s.grid.filter((x): x is Unit => x !== null);
/** 팔 때 돌려받는 금: 들인 수만큼, 둘 이상 들였으면 1 덜. 조합한 장수는 재료 값에 그 뒤로 더한 몫. */
export const unitValue = (unit: Unit) => {
  if (unit.value !== undefined) return unit.value;
  const n = copiesOf(unit);
  return UNIT_BY_ID[unit.id].cost * n - (n > 1 ? 1 : 0);
};

/** 판을 새로 연다. 56명 모두 상점·보상·조합에 나온다. */
export function newRun(difficulty: Difficulty, seed: number): RunState {
  const d = DIFFICULTIES[difficulty];
  const s: RunState = {
    seed, difficulty, waves: d.waves, phase: 'plan', wave: 1, planLeft: planTime(1), gold: START_GOLD, hp: d.castle, maxHp: d.castle,
    grid: Array(ROWS * COLS).fill(null), bench: Array(BENCH).fill(null), shop: [], awakened: [], locked: [], drops: [],
    perks: {}, rewardChoices: [],
    time: 0, spawns: [], spawnIdx: 0, enemies: [], fireAt: 0, fx: [], boosts: [], notes: [],
    nextUid: 1, nextEid: 1, stats: { kills: 0, leaked: 0, events: [], formations: [], bestStar: 1, bosses: 0 }, dealt: {},
    classSeed: Math.imul(seed ^ 0x5bd1e995, 0x27d4eb2d) >>> 0,
  };
  rollShop(s);
  return s;
}

/** 오늘의 출진: 그날의 씨앗과 난이도로 새 판을 열고, 기록할 도전 id와 목표 웨이브를 붙인다. 같은 날이면 누구나 같은 판이다. */
export function newDailyRun(challenge: { id: string; seed: number; goal: number; difficulty?: string }): RunState {
  // 플랫폼이 같은 씨앗·같은 난수로 그날의 템플릿과 목표를 뽑았다. 그대로 쓰면 첫 모병 창이 난이도·목표에 묶이므로 섞어 쓴다.
  const seed = Math.imul(challenge.seed ^ 0x9e3779b9, 0x85ebca6b) ^ 0x2545f491;
  const s = newRun(challenge.difficulty === 'hard' ? 'hard' : 'easy', seed);
  s.daily = { id: challenge.id, goal: challenge.goal };
  return s;
}

/** 진지·대기열에 있는 이 장수(같은 장수는 하나뿐). */
export function ownedUnit(s: RunState, id: string): Unit | null {
  return s.grid.find(x => x?.id === id) ?? s.bench.find(x => x?.id === id) ?? null;
}
const maxed = (s: RunState, id: string) => (ownedUnit(s, id)?.star ?? 0) >= MAX_STAR;
export const isLocked = (s: RunState, id: string) => s.locked.includes(id);

/** 한 판에 잠글 수 있는 장수 수. 많이 잠그면 원하는 장수만 골라 나오게 되어 승급이 너무 쉬워진다. */
export const LOCK_MAX = 5;

/** 잠그거나 푼다. 바꿨으면 true(이미 LOCK_MAX명을 잠갔으면 더 잠그지 못한다). 지금 상점에 올라 있는 것은 그대로 둔다. */
export function toggleLock(s: RunState, id: string): boolean {
  if (!UNIT_BY_ID[id]) return false;
  if (isLocked(s, id)) { s.locked = s.locked.filter(x => x !== id); return true; }
  if (s.locked.length >= LOCK_MAX) return false;
  s.locked = [...s.locked, id];
  return true;
}

/**
 * 장수가 56명이라 고르게 뽑으면 같은 장수를 다시 만나기 어렵다. 그래서 등급을 정한 뒤 이 몫만큼은
 * 그 등급에서 이미 데리고 있는 장수 가운데서 고른다(★를 올릴 길). 나머지는 그 등급 전체에서.
 */
export const OWNED_BIAS = 0.4;

/** 상점에 올릴 장수 하나. ★5를 채운 장수와 잠근 장수는 빼고 고른다(그 등급이 다 찼으면 다른 등급에서). */
function rollUnit(s: RunState): string | null {
  const odds = shopOdds(s.wave, s.waves);
  const pool = (tier: number) => UNITS.filter(def => def.cost === tier && !maxed(s, def.id) && !isLocked(s, def.id));
  const weights = odds.map((w, i) => (pool(i + 1).length ? w : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let roll = rand(s) * total;
  // 소수점 끝수로 끝까지 못 고르면 마지막으로 열린 등급.
  let tier = weights.reduce((last, w, i) => (w > 0 ? i + 1 : last), 1);
  for (const [i, w] of weights.entries()) { if (w > 0 && roll < w) { tier = i + 1; break; } roll -= w; }
  const all = pool(tier), mine = all.filter(def => ownedUnit(s, def.id));
  return pick(s, mine.length && rand(s) < OWNED_BIAS ? mine : all).id;
}

export function rollShop(s: RunState) {
  s.shop = Array.from({ length: SHOP }, () => rollUnit(s));
}

export function reroll(s: RunState): boolean {
  if (!canManage(s) || s.gold < REROLL_COST) return false;
  s.gold -= REROLL_COST;
  rollShop(s);
  return true;
}

/** 새 장수를 들일 수 있나: 이미 있는 장수(★5 미만)는 승급하므로 자리가 필요 없고, 처음 오는 장수는 대기열 빈자리가 있어야 한다. */
export function canTake(s: RunState, id: string) {
  const own = ownedUnit(s, id);
  return own ? own.star < MAX_STAR : s.bench.includes(null);
}

/**
 * 장수를 들인다. 이미 있는 장수면 그 장수에게 더해 ★를 올리고(promoted = 이번에 ★가 올랐나), 처음이면 대기열에 둔다.
 * 들일 수 없으면 null.
 */
function addUnit(s: RunState, id: string): { unit: Unit; promoted: boolean } | null {
  if (!canTake(s, id)) return null;
  const own = ownedUnit(s, id);
  if (own) {
    const before = own.star;
    if (own.value !== undefined) own.value += UNIT_BY_ID[id].cost;
    own.copies = copiesOf(own) + 1;
    own.star = starOf(own.copies);
    s.stats.bestStar = Math.max(s.stats.bestStar, own.star);
    // 싸우는 중에 ★5가 되면 특급 스킬은 대기의 절반부터 찬다.
    if (own.star >= MAX_STAR && before < MAX_STAR && s.phase === 'battle') own.ult = ULTIMATES[id].cd * 0.5;
    return { unit: own, promoted: own.star > before };
  }
  const unit: Unit = { uid: s.nextUid++, id, star: 1, copies: 1, cd: 0 };
  s.bench[s.bench.indexOf(null)] = unit;
  return { unit, promoted: false };
}

export function buy(s: RunState, slot: number): { ok: boolean; unit?: Unit; promoted: boolean } {
  const id = s.shop[slot];
  if (!canManage(s) || !id) return { ok: false, promoted: false };
  const cost = UNIT_BY_ID[id].cost;
  if (s.gold < cost || !canTake(s, id)) return { ok: false, promoted: false };
  s.gold -= cost;
  s.shop[slot] = null;
  const added = addUnit(s, id)!;
  // ★5를 채웠으면 상점에 남은 같은 장수는 거둔다(더 살 수 없다).
  if (added.unit.star >= MAX_STAR) s.shop = s.shop.map(x => (x === id ? null : x));
  return { ok: true, unit: added.unit, promoted: added.promoted };
}

/** 옮기거나(빈 자리) 맞바꾼다. 격자에 세울 수 있는 수에는 한도가 없다. */
export function move(s: RunState, from: Loc, to: Loc): boolean {
  if (!canManage(s)) return false;
  const a = unitAt(s, from);
  if (!a) return false;
  const b = unitAt(s, to);
  setAt(s, from, b);
  setAt(s, to, a);
  if (s.phase === 'battle') {
    for (const u of [a, b]) if (u) u.cd = Math.max(u.cd, MOVE_DELAY);
    // 대기열에서 막 들어온 장수는 지난 전투의 스킬 대기가 남아 있을 수 있다(음수면 바로 터진다). 출진 때처럼 반쯤에서 시작.
    const entered = from.kind === 'bench' && to.kind === 'grid' ? a : to.kind === 'bench' && from.kind === 'grid' ? b : null;
    // 남은 대기가 그보다 길면 그대로 둔다(대기열에 넣었다 빼서 대기를 줄이지 못하게).
    if (entered) {
      entered.sk = Math.max(entered.sk ?? 0, skillCd(entered.id, entered.star, isAwake(s, entered.id)) * 0.5);
      if (entered.star >= MAX_STAR) entered.ult = Math.max(entered.ult ?? 0, ULTIMATES[entered.id].cd * 0.5);
    }
  }
  return true;
}

export function sell(s: RunState, loc: Loc): boolean {
  const unit = unitAt(s, loc);
  if (!canManage(s) || !unit) return false;
  s.gold += unitValue(unit);
  setAt(s, loc, null);
  return true;
}

/** 조합 재료의 ★과, 조합해서 나오는 ★. */
export const COMBINE_FROM = 3, COMBINE_TO = 4;

/** 조합으로 나올 수 있는 장수인가: 갖고 있지도 잠그지도 않았고, 재료도 아니다. */
const combinable = (s: RunState, a: Unit, b: Unit) => (def: UnitDef) =>
  def.id !== a.id && def.id !== b.id && !isLocked(s, def.id) && !ownedUnit(s, def.id);

/**
 * 조합해서 나올 수 있는 장수: 아직 없는(재료 둘도 아닌) 장수, 잠그지 않은 장수.
 * 재료 두 장수의 금 등급 사이(위로 한 등급까지)에서 고르고, 거기 아무도 없으면 아무 등급에서나.
 */
function combinePool(s: RunState, a: Unit, b: Unit): string[] {
  const free = UNITS.filter(combinable(s, a, b));
  const lo = Math.min(UNIT_BY_ID[a.id].cost, UNIT_BY_ID[b.id].cost), hi = Math.max(UNIT_BY_ID[a.id].cost, UNIT_BY_ID[b.id].cost) + 1;
  const near = free.filter(def => def.cost >= lo && def.cost <= hi);
  return (near.length ? near : free).map(def => def.id);
}

/** 두 자리의 장수를 조합할 수 있나: 서로 다른 ★3 장수 둘이고, 나올 장수가 남아 있어야 한다. */
export function canCombine(s: RunState, from: Loc, to: Loc): boolean {
  const a = unitAt(s, from), b = unitAt(s, to);
  return canManage(s) && !!a && !!b && a.uid !== b.uid && a.id !== b.id && a.star === COMBINE_FROM && b.star === COMBINE_FROM
    && UNITS.some(combinable(s, a, b)); // 비슷한 값이 없으면 전체에서 고르므로 하나만 남아도 된다
}

/**
 * 서로 다른 ★3 장수 둘을 바쳐 ★4 장수 하나를 무작위로 얻는다. 새 장수는 from 자리에 서고 to 자리는 빈다
 * (from이 대기열이고 to가 격자면 격자 쪽에 선다).
 * 판 값은 재료 둘의 값을 그대로 물려받아, 비싼 장수가 나와도 팔아서 금을 불릴 수 없다.
 */
export function combine(s: RunState, from: Loc, to: Loc): Unit | null {
  if (!canCombine(s, from, to)) return null;
  const [keep, drop] = from.kind === 'bench' && to.kind === 'grid' ? [to, from] : [from, to];
  const a = unitAt(s, keep)!, b = unitAt(s, drop)!;
  const id = pick(s, combinePool(s, a, b));
  const unit: Unit = { uid: s.nextUid++, id, star: COMBINE_TO, copies: STAR_COPIES[COMBINE_TO], cd: 0, value: unitValue(a) + unitValue(b) };
  setAt(s, drop, null);
  setAt(s, keep, unit);
  s.stats.bestStar = Math.max(s.stats.bestStar, unit.star);
  // 싸우는 중에 격자에 바로 서면, 막 옮겨 온 장수처럼 잠깐 쉬고 스킬은 반쯤에서 시작한다.
  if (s.phase === 'battle' && keep.kind === 'grid') {
    unit.cd = MOVE_DELAY;
    unit.sk = skillCd(id, unit.star, isAwake(s, id)) * 0.5;
  }
  return unit;
}

/** 보상 한 번이 올려 주는 몫(REWARDS 글과 맞춘다). */
export const REWARD_TACTICS = 0.06, REWARD_CROSSBOW = 0.12, REWARD_SADDLE = 0.15, REWARD_FIRE = 0.2, REWARD_PIKE = 0.5;

/** 격자 위에서 지금 켜진 것들: 시너지, 진형, 사건, 그리고 장수마다 합친 버프. */
export interface Analysis {
  synergies: { key: Faction | Role; name: string; count: number; tier: number; next: number | null }[];
  formations: { id: string; name: string; cells: [number, number][] }[];
  events: string[];
  buffs: Map<number, Required<Buff>>;
  slow: number;
}

export function analyze(s: RunState): Analysis {
  const placed: { unit: Unit; r: number; c: number }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) placed.push({ unit, r, c });
  }
  const ids = new Set(placed.map(p => p.unit.id));
  const synergies = SYNERGIES.map(syn => {
    const count = [...ids].filter(id => UNIT_BY_ID[id].faction === syn.key || UNIT_BY_ID[id].role === syn.key).length;
    let tier = -1;
    syn.tiers.forEach((need, i) => { if (count >= need) tier = i; });
    return { key: syn.key, name: syn.name, count, tier, next: syn.tiers[tier + 1] ?? null };
  });
  const tierOf = (key: string) => synergies.find(x => x.key === key)!.tier;

  const formations: Analysis['formations'] = [];
  for (const f of FORMATIONS) {
    search: for (let c = COLS - 1; c >= 0; c--) for (let r = 0; r < ROWS; r++) {
      const cells = f.cells.map(([dr, dc]) => [r + dr, c + dc] as [number, number]);
      if (cells.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && s.grid[gridIndex(rr, cc)])) {
        formations.push({ id: f.id, name: f.name, cells });
        break search;
      }
    }
  }

  const events = EVENTS.filter(e => e.members.every(id => ids.has(id))).map(e => e.id);
  const active = events.filter(id => !EVENTS.find(e => e.id === id)!.blockedBy || !events.includes(EVENTS.find(e => e.id === id)!.blockedBy!));

  const buffs = new Map<number, Required<Buff>>();
  for (const { unit, r, c } of placed) {
    const def = UNIT_BY_ID[unit.id];
    const b: Required<Buff> = { ...NO_BUFF, atk: REWARD_TACTICS * (s.perks.tactics ?? 0) + (isAwake(s, unit.id) ? AWAKEN_ATK : 0) };
    const t = (key: string) => tierOf(key);
    if (def.faction === 'wei' && t('wei') >= 0) b.atk += [0.15, 0.4][t('wei')];
    if (def.faction === 'shu' && t('shu') >= 0) b.speed += [0.15, 0.4][t('shu')];
    if (def.faction === 'wu' && t('wu') >= 0) b.crit += [0.15, 0.35][t('wu')];
    if (def.faction === 'zhou' && t('zhou') >= 0) b.haste += [0.15, 0.35][t('zhou')];
    if (def.faction === 'chu' && t('chu') >= 0) b.boss += [0.35, 0.8][t('chu')];
    if (def.faction === 'west' && t('west') >= 0) { b.atk += [0.12, 0.25][t('west')]; b.speed += [0.12, 0.25][t('west')]; }
    if (def.faction === 'legend' && t('legend') >= 0) b.execute = Math.max(b.execute, [0.15, 0.3][t('legend')]);
    if (def.role === 'spear' && t('spear') >= 0) b.range += [0.5, 1][t('spear')];
    if (def.role === 'cavalry' && t('cavalry') >= 0) b.speed += [0.2, 0.45][t('cavalry')];
    if (def.role === 'archer' && t('archer') >= 0) b.atk += [0.2, 0.45][t('archer')];
    if (def.role === 'archer') b.speed += REWARD_CROSSBOW * (s.perks.crossbow ?? 0);
    if (def.role === 'cavalry') b.atk += REWARD_SADDLE * (s.perks.saddle ?? 0);
    if (def.role === 'strategist') b.atk += REWARD_FIRE * (s.perks.fire ?? 0);
    if (def.role === 'spear') b.range += REWARD_PIKE * (s.perks.pike ?? 0);
    for (const f of formations) {
      if (!f.cells.some(([rr, cc]) => rr === r && cc === c)) continue;
      const buff = FORMATIONS.find(x => x.id === f.id)!.buff;
      b.atk += buff.atk ?? 0; b.speed += buff.speed ?? 0; b.range += buff.range ?? 0;
    }
    if (active.includes('peach') && ['liubei', 'guanyu', 'zhangfei'].includes(unit.id)) { b.atk += 0.4; b.speed += 0.2; }
    if (active.includes('cottage') && unit.id === 'zhugeliang') b.atk += 0.6;
    if (active.includes('chain') && unit.id === 'lubu') b.atk += 0.8;
    if (active.includes('betrayal') && unit.id === 'lubu') b.atk += 0.5;
    if (active.includes('farewell') && unit.id === 'xiangyu') b.atk += 0.6;
    if (active.includes('hongmen') && ['liubang', 'fankuai'].includes(unit.id)) b.speed += 0.4;
    if (active.includes('peerless') && ['lubu', 'xiangyu'].includes(unit.id)) b.atk += 0.4;
    if (active.includes('artofwar') && def.role === 'strategist') b.atk += 0.3;
    if (active.includes('rubicon') && ['caesar', 'cleopatra'].includes(unit.id)) { b.atk += 0.3; b.speed += 0.2; }
    if (active.includes('conquerors') && ['alexander', 'genghis'].includes(unit.id)) b.speed += 0.4;
    if (active.includes('tigers') && ['guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong'].includes(unit.id)) { b.atk += 0.3; b.speed += 0.2; }
    if (active.includes('guards') && ['dianwei', 'xuchu'].includes(unit.id)) b.atk += 0.4;
    if (active.includes('yiling') && unit.id === 'luxun') b.atk += 0.6;
    if (active.includes('pillars') && ['lianpo', 'limu'].includes(unit.id)) { b.atk += 0.3; b.speed += 0.2; }
    if (active.includes('troy') && ['achilles', 'odysseus'].includes(unit.id)) b.atk += 0.4;
    if (active.includes('archers') && ['williamtell', 'robinhood'].includes(unit.id)) b.speed += 0.4;
    buffs.set(unit.uid, b);
  }
  const slowTier = tierOf('strategist');
  return { synergies, formations, events: active, buffs, slow: slowTier >= 0 ? [0.12, 0.25][slowTier] : 0 };
}

/** 웨이브 구성. 같은 씨앗이면 같은 적이 같은 순서로 온다. */
/** 웨이브 n까지 열린 적 병종: 1~2웨이브는 보병만, 3웨이브부터 역사, 4웨이브부터 기병, 5웨이브부터 도사. */
const classesBy = (wave: number) => CLASS_ORDER.slice(0, wave < 3 ? 1 : Math.min(CLASS_ORDER.length, wave - 1));
/** 이 웨이브의 적 대부분(MAIN_SHARE)이 이 병종이다. 판 난수를 쓰지 않아 미리 알 수 있다(다음 웨이브 예고). */
export function waveClass(s: Pick<RunState, 'classSeed'>, wave: number): EnemyClass {
  const open = classesBy(wave);
  let h = Math.imul((s.classSeed ?? 0) ^ Math.imul(wave, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return open[(h >>> 0) % open.length];
}
/** 웨이브에서 그 웨이브 병종이 차지하는 몫. 나머지는 열린 병종이 고루 섞인다. */
export const MAIN_SHARE = 0.65;
/** 적 하나의 평균 체력(1웨이브 기준). 웨이브의 체력 총량을 맞추는 데 쓴다. 병종에 따라 마릿수가 바뀐다. */
const HP_PER_SPAWN = 100;

/**
 * 웨이브의 적. 체력 총량과 나오는 시간은 웨이브 번호로 정하고, 병종이 단단하면 적게, 무르면 많이 나온다.
 * at은 웨이브가 열린 때부터 센 초.
 */
export function makeWave(s: RunState, wave: number): Spawn[] {
  const spawns: Spawn[] = [];
  const bosses = bossesOf(wave, s.difficulty);
  const boss = bosses.length > 0;
  const count = Math.round(((boss ? 4 : 5) + wave * (boss ? 1.1 : 1.9)) * DIFFICULTIES[s.difficulty].count);
  const duration = count * Math.max(0.45, 1.0 - wave * 0.03);
  const main = waveClass(s, wave), open = classesBy(wave);
  const kinds: EnemyKind[] = [];
  for (let budget = count * HP_PER_SPAWN; budget > 0;) {
    const cls = rand(s) < MAIN_SHARE ? main : pick(s, open);
    const kind = ENEMY_CLASSES[cls].kind;
    kinds.push(kind);
    budget -= ENEMIES[kind].hp;
  }
  const gap = duration / kinds.length;
  kinds.forEach((kind, i) => spawns.push({ at: i * gap, kind }));
  bosses.forEach((kind, i) => spawns.push({ at: duration * 0.5 + i * 3, kind }));
  return spawns.sort((a, b) => a.at - b.at);
}

/** 웨이브의 적이 다 나온 뒤 다음 웨이브까지 기다리는 초. 그 안에 다 쓰러뜨리면 바로 넘어가고, 남으면 다음 웨이브가 겹쳐 온다. */
export const WAVE_GRACE = 15;
/** 「다음 웨이브」를 앞당겨 부르면 남은 초 이만큼마다 금 1. */
export const CALL_GOLD_EVERY = 3;
/** 마지막 웨이브(평정이 걸린 웨이브)인가. 이 웨이브에는 타이머가 없다. */
const finalWave = (s: RunState) => s.wave >= s.waves && !s.endless;

/** 다음 웨이브를 연다: 적을 줄 세우고(남은 적은 그대로 두어 겹친다), 이번 웨이브 전공을 0으로, 타이머를 건다. */
function openWave(s: RunState) {
  const spawns = makeWave(s, s.wave);
  s.spawns = spawns.map(sp => ({ ...sp, at: s.time + sp.at }));
  s.spawnIdx = 0;
  for (const d of Object.values(s.dealt ??= {})) d.wave = 0;
  s.waveLeft = finalWave(s) ? undefined : spawns[spawns.length - 1].at + WAVE_GRACE;
}

/**
 * 앞 웨이브(이번 웨이브보다 먼저 나온) 적이 아직 있나. 있으면 다음 웨이브는 오지 않고 기다린다.
 * 전장에 겹치는 웨이브는 둘까지라, 밀리기 시작해도 끝없이 쌓이지는 않는다.
 */
export const olderLeft = (s: RunState) => s.enemies.some(e => e.hp > 0 && (e.wave ?? s.wave) < s.wave);
/** 지금 「다음 웨이브」를 부를 수 있나: 싸우는 중, 이번 웨이브 적이 다 나왔고, 앞 웨이브 적이 없고, 마지막 웨이브가 아님. */
export const canCallNext = (s: RunState) => s.phase === 'battle' && s.waveLeft !== undefined && s.spawnIdx >= s.spawns.length && !olderLeft(s);
/** 앞당겨 부를 때 받을 금. */
export const callGold = (s: RunState) => (s.waveLeft === undefined ? 0 : Math.floor(Math.max(0, s.waveLeft) / CALL_GOLD_EVERY));
/**
 * 「다음 웨이브」: 남은 적을 둔 채 이번 웨이브를 끝내고 수입·보상으로 넘어간다. 남은 시간만큼 금을 더 받는다.
 * 부를 수 없으면 false.
 */
export function callNext(s: RunState): boolean {
  if (!canCallNext(s)) return false;
  const bonus = callGold(s);
  if (bonus > 0) { s.gold += bonus; s.notes.push(`일찍 불러 금 +${bonus}`); }
  endWave(s, analyze(s));
  return true;
}

/** 첫 웨이브 전 정비 시간(초). 그 뒤로는 웨이브가 쉬지 않고 이어지고, 정비는 싸우면서 한다. 다 지나면 저절로 출진한다. */
export const planTime = (wave: number) => (wave === 1 ? 30 : 15);

/**
 * 정비 시간을 dt초 흘린다. 다 되면 출진한다. 출진했으면 true.
 * 격자가 비어 있으면 0초에서 기다린다(「출진」 단추처럼 빈 진지로는 나가지 않는다).
 */
export function tickPlan(s: RunState, dt: number): boolean {
  if (s.phase !== 'plan') return false;
  s.planLeft = Math.max(0, s.planLeft - dt);
  if (s.planLeft > 0 || onGrid(s).length === 0) return false;
  startBattle(s);
  return true;
}

/** 펼쳐 본 사건·진형을 기록에 남긴다(업적). 싸우는 중에 옮겨 만든 것도 센다. */
function noteShapes(s: RunState, a: Analysis) {
  for (const id of a.events) if (!s.stats.events.includes(id)) s.stats.events.push(id);
  for (const f of a.formations) if (!s.stats.formations.includes(f.id)) s.stats.formations.push(f.id);
}

/** 배신 확률(웨이브마다 한 번). */
export const BETRAY_CHANCE = 0.3;
/**
 * 양부의 칼: 여포와 동탁이 함께 서 있으면 웨이브마다 한 번 굴려, 걸리면 여포가 동탁을 벤다. 동탁에게 들인 금은
 * 여포가 챙겨 돌려받는다(★5 동탁도 판 값은 남는다). 출진 때 서 있지 않았어도 싸우는 중에 함께 서면 그때 굴린다.
 * 동탁을 벴으면 true.
 */
function betrayal(s: RunState, a: Analysis): boolean {
  if (!a.events.includes('betrayal') || s.betrayWave === s.wave) return false;
  s.betrayWave = s.wave;
  if (rand(s) >= BETRAY_CHANCE) return false;
  const i = s.grid.findIndex(x => x?.id === 'dongzhuo');
  if (i < 0) return false;
  const worth = unitValue(s.grid[i]!);
  s.grid[i] = null;
  s.gold += worth;
  s.notes.push(`여포가 동탁을 베었습니다! 동탁의 재산 금 +${worth}`);
  return true;
}

export function startBattle(s: RunState) {
  if (s.phase !== 'plan') return;
  const a = analyze(s);
  noteShapes(s, a);
  betrayal(s, a);
  s.phase = 'battle';
  s.time = 0;
  s.enemies = [];
  s.fx = [];
  s.fireAt = 10;
  s.boosts = [];
  openWave(s);
  // 첫 스킬은 대기의 절반쯤에서. 장수마다 조금씩 어긋나게 한다.
  for (const unit of onGrid(s)) {
    unit.cd = rand(s) * 0.4;
    unit.sk = skillCd(unit.id, unit.star, isAwake(s, unit.id)) * (0.4 + rand(s) * 0.2);
    if (unit.star >= MAX_STAR) unit.ult = ULTIMATES[unit.id].cd * (0.5 + rand(s) * 0.2);
  }
}

/** 버프가 없는 장수. 세력 시너지가 주는 haste·boss·execute도 0에서 시작한다. */
export const NO_BUFF: Required<Buff> = { atk: 0, speed: 0, range: 0, crit: 0, haste: 0, boss: 0, execute: 0 };
/**
 * 실제 능력치. boss는 우두머리에게 더 넣는 피해 비율, execute는 이 비율 이하로 남은 일반 적을 바로 쓰러뜨리는 기준,
 * haste는 스킬 대기를 줄이는 비율.
 */
export interface Stats { dmg: number; interval: number; range: number; crit: number; boss: number; execute: number; haste: number }

/** 장수의 실제 능력치. ★는 공격력과 공격 속도를 함께 올린다. buff는 analyze가 준 상시 버프, boost는 스킬이 잠깐 올려 준 몫. */
export function statsOf(unit: Pick<Unit, 'id' | 'star'>, buff: Required<Buff> = NO_BUFF, boost?: Partial<Buff>): Stats {
  const def = UNIT_BY_ID[unit.id];
  return {
    dmg: def.atk * STAR_MULT[unit.star] * (1 + buff.atk + (boost?.atk ?? 0)),
    interval: def.interval / (1 + STAR_SPEED[unit.star] + buff.speed + (boost?.speed ?? 0)),
    range: ROLES[def.role].range + buff.range + (boost?.range ?? 0),
    crit: Math.min(1, buff.crit + (boost?.crit ?? 0)),
    boss: buff.boss, execute: buff.execute, haste: Math.min(0.6, buff.haste),
  };
}

interface Attacker { unit: Unit; r: number; c: number; buff: Required<Buff> }

function attackers(s: RunState, a: Analysis): Attacker[] {
  const list: Attacker[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) list.push({ unit, r, c, buff: a.buffs.get(unit.uid)! });
  }
  return list;
}

/** 장수마다 지금 걸린 스킬 강화를 더한다. */
function boostMap(s: RunState) {
  const map = new Map<number, Required<Buff>>();
  for (const b of s.boosts) {
    const m = map.get(b.uid) ?? { ...NO_BUFF };
    m.atk += b.atk; m.speed += b.speed; m.range += b.range; m.crit += b.crit;
    map.set(b.uid, m);
  }
  return map;
}

/**
 * flash=false는 화상처럼 매 순간 들어가는 피해(맞은 깜빡임을 띄우지 않는다). by는 피해를 낸 장수(id)로, 그 장수의 전공에 더한다.
 * 실제로 깎은 체력(넘친 피해는 뺀다)을 돌려준다.
 */
function damage(s: RunState, enemy: Enemy, amount: number, qunTier: number, flash = true, by?: string): number {
  if (enemy.hp <= 0) return 0;
  const dealt = Math.min(amount, enemy.hp);
  enemy.hp -= amount;
  if (by) credit(s, by, dealt);
  if (flash) enemy.hitAt = s.time;
  if (enemy.hp > 0) return dealt;
  const info = ENEMIES[enemy.kind];
  const p = enemyPos(enemy);
  s.fx.push({ kind: 'poof', x: p.x, y: p.y, at: s.time, boss: !!info.boss });
  let gold = rand(s) < info.drop ? info.gold : 0;
  if (qunTier >= 0 && rand(s) < [0.2, 0.45][qunTier]) gold++;
  s.stats.kills++;
  if (info.boss) {
    s.stats.bosses++;
    // 우두머리 전리품: 금과 각성 무기 하나. 각성할 장수가 없으면 금을 더 준다.
    // 마지막 웨이브의 장각은 쓰러뜨리면 판이 끝나므로 전리품이 없다(추가 웨이브의 우두머리는 준다).
    if (s.wave < s.waves || s.endless) {
      if (!awaken(s)) gold += BOSS_SPARE_GOLD;
      s.notes.push(`${info.name} 격파! 전리품 금 +${gold}`);
    }
  } else if (rand(s) < AWAKEN_CHANCE) awaken(s);
  if (gold > 0) { s.gold += gold; s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `+${gold}`, at: s.time, tone: 'gold' }); }
  return dealt;
}

/** 일반 적을 쓰러뜨렸을 때 각성 무기가 나올 확률. */
export const AWAKEN_CHANCE = 0.005;
/** 우두머리를 쓰러뜨렸는데 각성할 장수가 없을 때 대신 주는 금. */
export const BOSS_SPARE_GOLD = 10;

/** 각성 무기를 받을 수 있는 가장 낮은 ★. */
export const AWAKEN_MIN_STAR = 4;

/** 격자에 선 ★4 이상, 아직 각성하지 않은 장수 하나에게 각성 무기를 준다. 줄 장수가 없으면 null. */
export function awaken(s: RunState): string | null {
  const ids = onGrid(s).filter(u => u.star >= AWAKEN_MIN_STAR && !isAwake(s, u.id)).map(u => u.id);
  if (ids.length === 0) return null;
  const id = pick(s, ids);
  s.awakened.push(id);
  s.drops.push(id);
  return id;
}

/** 적벽대전 화공 한 번의 피해: 세 장수 공격력 합의 배수. */
const FIRE_MULT = 3;
/** 우두머리는 기절·밀림·홀림을 이만큼만 받는다. 홀림은 우두머리에게 짧은 기절이 된다. */
const BOSS_RESIST = 0.35;
/** 스킬 이름표가 떠 있는 시간(초). */
export const FX_SKILL_LIFE = 1.4;
/** 홀린 적은 제 속도의 이만큼으로 거꾸로 걷는다. */
const CHARM_WALK = 0.6;

type Pos = Map<Enemy, { x: number; y: number }>;
/**
 * 성에 가까운 순. 걸은 거리 d로 재면 한 바퀴 더 돈 적(d가 LAP을 넘음)이 성문 바로 앞 적보다 앞서므로,
 * 다음에 성을 칠 자리까지 남은 길이로 잰다.
 */
const nearestCastle = (p: Enemy, q: Enemy) => (p.nextHit - p.d) - (q.nextHit - q.d);

/**
 * 스킬을 펼친다. 쓸 데가 없으면(칠 적이 없거나 성이 멀쩡하면) false를 돌려 다음 틱에 다시 본다.
 * 자기 강화는 사거리 안에 적이 있을 때, 아군 강화·금·회복은 전장에 적이 있을 때 쓴다.
 */
function castSkill(s: RunState, at: Attacker, st: Stats, team: Attacker[], pos: Pos, qunTier: number, sk: SkillDef, ult = false): boolean {
  const live = s.enemies.filter(e => e.hp > 0);
  if (live.length === 0) return false;
  const cx = at.c + 0.5, cy = at.r + 0.5;
  const dist = (e: Enemy) => { const p = pos.get(e)!; return Math.hypot(p.x - cx, p.y - cy); };

  let targets: Enemy[] = [];
  if (sk.area) {
    targets = sk.area === 'all' ? live : live.filter(e => dist(e) <= (sk.area === 'near' ? sk.radius! : st.range));
    if (targets.length === 0) return false;
    if (sk.pick === 'random') {
      for (let i = targets.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [targets[i], targets[j]] = [targets[j], targets[i]]; }
    } else if (sk.pick === 'strongest') targets.sort((p, q) => q.hp - p.hp);
    else targets.sort(nearestCastle);
    if (sk.count) targets = targets.slice(0, sk.count);
  } else if (sk.self && !live.some(e => dist(e) <= st.range)) return false;
  // 회복만 하는 스킬은 성이 멀쩡하면 아껴 둔다. 다른 효과가 붙어 있으면 그냥 쓴다(회복은 건너뛴다).
  if (sk.heal && s.hp >= s.maxHp && !sk.area && !sk.self && !sk.allies && !sk.gold) return false;

  const hit = new Set(targets);
  if (sk.splash) for (const t of targets) {
    const tp = pos.get(t)!;
    for (const e of live) { const p = pos.get(e)!; if (Math.hypot(p.x - tp.x, p.y - tp.y) <= sk.splash) hit.add(e); }
  }
  for (const e of hit) {
    const boss = !!ENEMIES[e.kind].boss;
    const resist = boss ? BOSS_RESIST : 1;
    if (sk.execute && !boss && e.hp <= e.maxHp * sk.execute) { damage(s, e, e.hp, qunTier, true, at.unit.id); continue; }
    if (sk.dmg) damage(s, e, st.dmg * sk.dmg * (boss ? 1 + st.boss : 1) * counterOf(UNIT_BY_ID[at.unit.id].role, e.kind), qunTier, true, at.unit.id);
    if (e.hp <= 0) continue;
    if (sk.stun) e.stunUntil = Math.max(e.stunUntil, s.time + sk.stun * resist);
    if (sk.charm) {
      if (boss) e.stunUntil = Math.max(e.stunUntil, s.time + sk.charm * resist);
      else e.charmUntil = Math.max(e.charmUntil, s.time + sk.charm);
    }
    if (sk.slow) {
      e.slowAmt = Math.max(e.slowUntil > s.time ? e.slowAmt : 0, sk.slow.amount);
      e.slowUntil = Math.max(e.slowUntil, s.time + sk.slow.time);
    }
    if (sk.burn) {
      const dps = st.dmg * sk.burn.dps, burning = e.burnUntil > s.time ? e.burnDps : 0;
      // 더 센 불이 덮으면 그 불을 놓은 장수의 전공이 된다.
      if (dps >= burning) e.burnBy = at.unit.id;
      e.burnDps = Math.max(burning, dps);
      e.burnUntil = Math.max(e.burnUntil, s.time + sk.burn.time);
    }
    // 뒤로 밀려 성 앞을 거꾸로 지나도 nextHit는 그대로라 성을 두 번 치지 않는다.
    if (sk.push) {
      e.d = Math.max(-SPAWN_LEAD, e.d - sk.push * resist);
      // 같은 틱에 뒤이어 치는 장수가 밀려난 자리를 보게 한다.
      pos.set(e, pathPoint(e.d));
    }
  }

  const boost = (uid: number, b: { atk?: number; speed?: number; crit?: number; range?: number; time: number }) =>
    s.boosts.push({ uid, until: s.time + b.time, atk: b.atk ?? 0, speed: b.speed ?? 0, crit: b.crit ?? 0, range: b.range ?? 0 });
  if (sk.self) boost(at.unit.uid, sk.self);
  if (sk.allies) for (const o of team) boost(o.unit.uid, sk.allies);
  const castle = pathPoint(CASTLE_D);
  if (sk.heal && s.hp < s.maxHp) {
    s.hp = Math.min(s.maxHp, s.hp + sk.heal);
    s.fx.push({ kind: 'text', x: castle.x, y: castle.y, text: `+${sk.heal}`, at: s.time, tone: 'heal' });
  }
  if (sk.gold) {
    s.gold += sk.gold;
    s.fx.push({ kind: 'text', x: cx, y: cy - 0.6, text: `+${sk.gold}`, at: s.time, tone: 'gold' });
  }

  s.fx.push({ kind: 'skill', uid: at.unit.uid, id: at.unit.id, r: at.r, c: at.c, at: s.time, ult });
  const burst = (x: number, y: number, radius: number) => s.fx.push({ kind: 'burst', id: at.unit.id, x, y, radius, at: s.time, ult });
  if (sk.area === 'near') burst(cx, cy, sk.radius!);
  else if (sk.area === 'all' && !sk.count) burst(COLS / 2, ROWS / 2, 99);
  else for (const t of targets) { const p = pos.get(t)!; burst(p.x, p.y, sk.splash ?? 0.7); }
  return true;
}

/**
 * 한 번 칠 때 들어가는 피해: 병종 상성을 곱하고, 우두머리면 초한 시너지만큼 더,
 * 처형 기준 아래로 떨어질 일반 적이면 남은 체력 전부.
 */
function hitFor(e: Enemy, base: number, st: Stats, role: Role) {
  const dmg = base * counterOf(role, e.kind);
  if (ENEMIES[e.kind].boss) return dmg * (1 + st.boss);
  return st.execute > 0 && e.hp - dmg <= e.maxHp * st.execute ? Math.max(dmg, e.hp) : dmg;
}

const STEP = 1 / 30;

/** 전투를 dt초만큼 진행한다. 큰 dt는 잘게 나눠 같은 결과가 나오게 한다. */
export function step(s: RunState, dt: number) {
  if (s.phase !== 'battle') return;
  let a = analyze(s);
  noteShapes(s, a);
  if (betrayal(s, a)) a = analyze(s);
  const team = attackers(s, a);
  const qunTier = a.synergies.find(x => x.key === 'qun')!.tier;
  for (let left = dt; left > 1e-9 && s.phase === 'battle'; left -= STEP) {
    tick(s, Math.min(STEP, left), a, team, qunTier);
  }
}

function tick(s: RunState, dt: number, a: Analysis, team: Attacker[], qunTier: number) {
  s.time += dt;
  const scale = hpScale(s.wave, s.difficulty);
  while (s.spawnIdx < s.spawns.length && s.spawns[s.spawnIdx].at <= s.time) {
    const sp = s.spawns[s.spawnIdx++];
    const hp = ENEMIES[sp.kind].hp * scale;
    s.enemies.push({
      eid: s.nextEid++, kind: sp.kind, d: -SPAWN_LEAD, nextHit: CASTLE_D, hp, maxHp: hp, hitAt: -1,
      stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0, wave: s.wave,
    });
  }
  if (s.boosts.length) s.boosts = s.boosts.filter(b => b.until > s.time);

  for (const e of s.enemies) {
    if (e.burnUntil > s.time) damage(s, e, e.burnDps * dt, qunTier, false, e.burnBy);
    if (e.hp <= 0 || e.stunUntil > s.time) continue;
    const v = ENEMIES[e.kind].speed * (1 - a.slow) * (1 - (e.slowUntil > s.time ? e.slowAmt : 0));
    e.d = e.charmUntil > s.time ? Math.max(-SPAWN_LEAD, e.d - v * CHARM_WALK * dt) : e.d + v * dt;
  }
  const pos: Pos = new Map(s.enemies.map(e => [e, pathPoint(e.d)]));
  const boosted = s.boosts.length ? boostMap(s) : null;

  for (const at of team) {
    const st = statsOf(at.unit, at.buff, boosted?.get(at.unit.uid));
    const awake = isAwake(s, at.unit.id);
    // 춘추전국 시너지(haste)는 스킬과 특급 스킬의 대기를 함께 줄인다.
    at.unit.sk ??= skillCd(at.unit.id, at.unit.star, awake) * 0.5;
    at.unit.sk -= dt;
    if (at.unit.sk <= 0 && castSkill(s, at, st, team, pos, qunTier, skillOf(at.unit.id, awake))) at.unit.sk = skillCd(at.unit.id, at.unit.star, awake) * (1 - st.haste);
    if (at.unit.star >= MAX_STAR) {
      const ult = ULTIMATES[at.unit.id];
      at.unit.ult ??= ult.cd * 0.5;
      at.unit.ult -= dt;
      if (at.unit.ult <= 0 && castSkill(s, at, st, team, pos, qunTier, ult, true)) at.unit.ult = ult.cd * (1 - st.haste);
    }

    at.unit.cd -= dt;
    if (at.unit.cd > 0) continue;
    const def = UNIT_BY_ID[at.unit.id];
    const role = ROLES[def.role];
    const cx = at.c + 0.5, cy = at.r + 0.5;
    const reach = (e: Enemy) => { const p = pos.get(e)!; return e.hp > 0 && Math.hypot(p.x - cx, p.y - cy) <= st.range; };
    const inRange = s.enemies.filter(reach);
    if (inRange.length === 0) continue;
    at.unit.cd = st.interval;
    const crit = st.crit > 0 && rand(s) < st.crit;
    const dmg = st.dmg * (crit ? 2 : 1);
    // 성에 가장 가까운(다음 성문까지 남은 길이 가장 짧은) 적부터. 책사는 그런 적 여럿을 동시에 친다.
    const targets = [...inRange].sort(nearestCastle).slice(0, role.targets);
    for (const target of targets) {
      const tp = pos.get(target)!;
      if (Math.abs(tp.x - cx) > 0.25) at.unit.face = tp.x < cx ? -1 : 1;
      s.fx.push({ kind: 'shot', uid: at.unit.uid, role: def.role, r: at.r, c: at.c, tx: tp.x, ty: tp.y, at: s.time, crit });
      if (role.splash > 0) {
        for (const e of s.enemies) { const p = pos.get(e)!; if (e !== target && e.hp > 0 && Math.hypot(p.x - tp.x, p.y - tp.y) <= role.splash) damage(s, e, hitFor(e, dmg * 0.6, st, def.role), qunTier, true, at.unit.id); }
      }
      damage(s, target, hitFor(target, dmg, st, def.role), qunTier, true, at.unit.id);
    }
  }

  if (a.events.includes('redcliff') && s.time >= s.fireAt) {
    s.fireAt += 10;
    s.fx.push({ kind: 'fire', at: s.time });
    // 불의 세기는 세 장수의 공격력에서 나온다(적 체력 비율로 깎으면 웨이브가 아무리 단단해져도 다 녹는다).
    const members = EVENTS.find(e => e.id === 'redcliff')!.members;
    const power = members.reduce((sum, id) => sum + Math.max(0, ...team.filter(t => t.unit.id === id).map(t => statsOf(t.unit, t.buff).dmg)), 0);
    // 화공의 전공은 세 장수가 똑같이 나눈다.
    for (const e of s.enemies) if (e.hp > 0) { const dealt = damage(s, e, power * FIRE_MULT, qunTier); for (const id of members) credit(s, id, dealt / members.length); }
  }

  for (const e of s.enemies) {
    // 성 앞을 지날 때마다 친다. 죽지 않으면 계속 돌며 다음 바퀴에 또 친다.
    if (e.hp > 0 && e.d >= e.nextHit) {
      e.nextHit += LAP;
      const leak = ENEMIES[e.kind].leak;
      s.hp -= leak;
      s.stats.leaked += leak;
      const p = pathPoint(e.d);
      s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `-${leak}`, at: s.time, tone: 'leak' });
    }
  }
  s.enemies = s.enemies.filter(e => e.hp > 0);
  // 스킬 이름표는 읽을 시간이 필요해 조금 더 오래 둔다.
  const life = (f: Fx) => (f.kind === 'skill' ? FX_SKILL_LIFE : 1);
  if (s.fx.length > 80 || (s.fx.length && s.time - s.fx[0].at > life(s.fx[0]))) s.fx = s.fx.filter(f => s.time - f.at < life(f));

  if (s.hp <= 0) { s.hp = 0; s.phase = 'lost'; return; }
  // 이번 웨이브 적이 다 나왔고 전장이 비면 바로 넘어간다. 아니면 타이머가 다 되는 대로 다음 웨이브가 겹쳐 온다.
  const out = s.spawnIdx >= s.spawns.length;
  if (s.waveLeft !== undefined) s.waveLeft = Math.max(0, s.waveLeft - dt);
  if ((out && s.enemies.length === 0) || (s.waveLeft !== undefined && s.waveLeft <= 0 && !olderLeft(s))) endWave(s, a);
}

/** 웨이브를 마친다. 마지막 웨이브를 다 쓰러뜨렸으면 평정, 아니면 수입과 보상(남은 적은 보상을 고르는 동안 멈춰 있다). */
function endWave(s: RunState, a: Analysis) {
  if (finalWave(s)) { s.phase = 'won'; return; }
  payAndOffer(s, a);
}

/** 웨이브를 넘긴 수입을 주고 보상 셋을 내놓는다. 고르면 곧바로 다음 웨이브가 온다(정비 단계 없이). */
function payAndOffer(s: RunState, a: Analysis) {
  const interest = Math.min(interestCap(s), Math.floor(s.gold / 10));
  const income = 5 + Math.floor(s.wave / 3) + interest + (a.events.includes('emperor') ? 3 : 0);
  s.gold += income;
  s.notes.push(`전투 수입 +${income}${interest ? ` (이자 ${interest})` : ''}`);
  s.phase = 'reward';
  const pool = Object.keys(REWARDS) as RewardId[];
  const choices: RewardId[] = [];
  while (choices.length < 3) { const id = pick(s, pool); if (!choices.includes(id)) choices.push(id); }
  s.rewardChoices = choices;
}

export function chooseReward(s: RunState, index: number) {
  const id = s.rewardChoices[index];
  if (s.phase !== 'reward' || !id) return;
  if (id === 'gold') s.gold += 8;
  else if (id === 'walls') { s.maxHp += 5; s.hp += 5; }
  else if (id === 'recruit') {
    const unitId = rollUnit(s);
    const added = unitId ? addUnit(s, unitId) : null;
    if (unitId && added) {
      const name = UNIT_BY_ID[unitId].name;
      s.notes.push(added.promoted ? `${name} ★${added.unit.star} 승급` : copiesOf(added.unit) > 1 ? `${name} 병력 보충` : `${name} 합류`);
    }
    else s.gold += unitId ? UNIT_BY_ID[unitId].cost : 4;
  } else s.perks[id] = (s.perks[id] ?? 0) + 1;
  s.rewardChoices = [];
  s.wave++;
  s.phase = 'battle';
  rollShop(s);
  openWave(s);
}

/**
 * 평정한 판을 추가 웨이브로 잇는다. 마지막 웨이브를 넘긴 수입과 보상을 받고, 보상을 고르면 다음 웨이브가 온다.
 * 적은 계속 단단해져 언젠가는 성이 뚫린다. 이었으면 true.
 */
export function continueEndless(s: RunState): boolean {
  if (s.phase !== 'won') return false;
  s.endless = true;
  payAndOffer(s, analyze(s));
  return true;
}

export const clearedOf = (s: RunState) => (s.phase === 'won' ? s.waves : s.wave - 1);
/** 평정한 뒤 넘긴 추가 웨이브 수. */
export const extraOf = (s: RunState) => Math.max(0, clearedOf(s) - s.waves);

/** 기록에 남기는 점수: 넘긴 웨이브가 기본, 평정하면 남은 성 HP를 더한다. 어려움은 배로 쳐 준다. */
export function scoreOf(s: RunState) {
  const base = clearedOf(s) * 100 + s.stats.kills + (s.phase === 'won' ? s.hp * 25 : 0);
  return Math.round(base * DIFFICULTIES[s.difficulty].score);
}

export const factionColor = (id: string) => FACTIONS[UNIT_BY_ID[id].faction].color;
