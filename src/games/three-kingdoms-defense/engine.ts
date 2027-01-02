import { L } from '../../shared/lang';
import {
  ALLOWANCE, AWAKEN_ATK, AWAKEN_CHANCE, BENCH, BOSS_GOLD, BOSS_LEAK, bossesOf, bossLoot, CASTLE_D, CLASS_ORDER, counterOf, DIFFICULTIES, DRAW_COST, DRAW_WEIGHTS, ENEMIES, enemyKindOf, ENEMY_TIERS, COLS, EVENTS, FIELD_MAX, FLAT_ALLOWANCE_WAVES,
  BOSS_CC, CLEAR_WAVE, FORMATIONS, HOLD_WAVE, GENERAL_GRADE, isEdge, generalsOf, GRADE_ATK, GRADE_HASTE, GRADE_SPEED, GRADES, isTroop, LAP, MAX_GRADE, MERGE_COUNT, MERGE_STEP, MYTH_ATK, MYTH_COUNT, MYTH_GRADE, MYTH_RANGE, baseGrade, upgradePrice, MERGE_COST, HOST_ATK, synergyGold, SKILL_GOLD_CAP, BOONS, BOON_BY_ID, BOON_CHOICES, TRAIT_FROM, TRAIT_GOLD, WAVE_TRAITS, type WaveTrait, pathPoint, hpScale, ROLES, ROWS, SELL_VALUE, SKILL_UNIT, SPAWN_LEAD, skillCd, skillOf, skillTrigger, statPower, keyStat, synergyAmount, SYNERGY_MIN, UNIFY_MIN,
  CHAPTERS, modeOf, RISK_BOSS_HP, RISK_CASTLE, RISK_ENEMY_HP, RISK_INCOME, RISK_SPEED, riskScore, type RiskId, GATE_GAP, GATE_HIT, GATE_QUEUE, GATE_SLOTS, RIVER_MELEE, START_GOLD, SYNERGIES, tierChance, TROOPS, ULT_GRADE, ULTIMATES, UNIT_BY_ID, UPGRADE_ATK, UPGRADE_GROUPS, UPGRADE_REFUND, upgradeGroupOf, waveIncome,
  type Buff, type ChapterId, type RiverDef, type Difficulty, type SynergyStat, type EnemyClass, type EnemyKind, type Faction, type Grade, type Role, type RoleDef, type SkillDef, type Spawn,
} from './data';
import { subjectParticle } from '../../shared/korean';

/**
 * 평정했을 때 성이 온전하면 더하는 점수. 남은 성 HP 비율만큼 받는다.
 * 예전에는 성 HP 1당 25점(쉬움 성 25 → 625점)이었다. 성 HP를 100으로 올리며(2026-12-08) 비율로 바꿔 점수 크기를 지켰다.
 */
const CASTLE_SCORE = 625;

/**
 * 진지·대기열의 유닛 하나. 병사(troop-*)와 장수가 있고, grade는 등급(일반 0 ~ 신화 6). 같은 장수가 여럿일 수도 있다.
 * cd = 다음 공격까지, sk = 다음 스킬까지, ult = 다음 특급 스킬까지(초). sk·ult는 출진할 때 채운다.
 * face는 마지막으로 친 쪽(1 = 오른쪽, -1 = 왼쪽), faceUp은 그 과녁이 위쪽이었는지(등을 보인다). 그리기만 쓴다.
 * 둘 다 없으면(아직 치지 않았으면) 진지 바깥쪽을 본다. keep이면 합성 재료로 쓰지 않는다(잠금).
 */
export interface Unit { uid: number; id: string; grade: Grade; cd: number; sk?: number; ult?: number; /** N번째 공격마다 터지는 스킬을 위해 센 공격 수. */ hits?: number; face?: 1 | -1; faceUp?: boolean; keep?: boolean }
/** 유닛 이름: 병사는 「숙련 창병」, 장수는 이름만. */
export const unitName = (unit: Pick<Unit, 'id' | 'grade'>) => (isTroop(unit.id) ? `${GRADES[unit.grade].name} ${UNIT_BY_ID[unit.id].name}` : UNIT_BY_ID[unit.id].name);
/** 등급을 붙인 이름: 「숙련 창병」, 「희귀 관우」. */
export const gradedName = (unit: Pick<Unit, 'id' | 'grade'>) => (isTroop(unit.id) ? unitName(unit) : `${GRADES[unit.grade].name} ${unitName(unit)}`);
/**
 * d는 순환로를 따라 걸은 거리(바퀴를 넘어 계속 는다). nextHit에 닿으면 성을 치고 한 바퀴 뒤로 미룬다.
 * ~Until은 상태이상이 풀리는 전투 시각.
 */
export interface Enemy {
  eid: number; kind: EnemyKind; d: number; nextHit: number; hp: number; maxHp: number; hitAt: number;
  stunUntil: number; slowUntil: number; slowAmt: number; charmUntil: number; burnUntil: number; burnDps: number;
  /** 책사에게 맞아 받는 피해가 늘어난 동안(vulnUntil까지 +vulnAmt). */
  vulnUntil?: number;
  vulnAmt?: number;
  /** 우두머리의 병과(그 웨이브 병과). 일반 적은 ENEMIES[kind].cls. */
  cls?: EnemyClass;
  /** 지금 타는 불을 놓은 장수(id). 화상 피해를 그 장수의 전공으로 센다. */
  /** 불을 놓은 장수(id). 사건 기술의 불이면 함께 선 장수들(id 목록)이 나눠 갖는다. */
  burnBy?: string | string[];
  /** 이 적이 나온 웨이브. 앞 웨이브 적이 남아 있으면 다음 웨이브가 기다린다. 예전 저장본에는 없다. */
  wave?: number;
  /** 쓰러뜨리면 받는 웨이브 수입 몫. */
  gold?: number;
  /** 적 등급(ENEMY_TIERS, 없으면 일반). */
  tier?: number;
  /** 전황이 곱하는 걸음(급습). */
  spx?: number;
}
export const enemyPos = (e: Enemy) => pathPoint(e.d);
/** 적의 병과(상성). */
export const enemyClass = (e: Pick<Enemy, 'kind' | 'cls'>): EnemyClass | undefined => e.cls ?? ENEMIES[e.kind].cls;
export type Loc = { kind: 'grid'; r: number; c: number } | { kind: 'bench'; i: number };
/** 누르기(마우스·터치)만으로 놓는 경우: 대기열에서 고른 유닛을 빈 격자 칸에. 격자의 유닛은 빈 칸을 눌러 고르기를 풀다가 움직이지 않게 끌어서만 옮긴다. */
export const tapPlaces = (selected: Loc | null, to: Loc, occupied: boolean) => selected?.kind === 'bench' && to.kind === 'grid' && !occupied;
/** 스킬이 잠깐 올려 주는 능력치. */
/** 스킬 강화 하나. src는 어디서 왔는지(펼친 장수 uid와 스킬 종류)로, 같은 src의 강화는 겹치지 않고 새로 건다. */
export interface Boost { uid: number; src: string; until: number; atk: number; speed: number; crit: number; range: number }
export type Fx =
  /** dmg: 과녁에 준 피해(화면에 띄우는 숫자. 예전 저장에는 없다). */
  | { kind: 'shot'; uid: number; role: Role; r: number; c: number; tx: number; ty: number; at: number; crit: boolean; dmg?: number }
  | { kind: 'fire'; at: number }
  /** 적이 쓰러진 자리. foe·d·tier가 있으면 그 적의 쓰러지는 동작을 그린다(foe는 ENEMIES 키, d는 길 위 거리). */
  | { kind: 'poof'; x: number; y: number; at: number; boss: boolean; foe?: EnemyKind; d?: number; tier?: number }
  | { kind: 'text'; x: number; y: number; text: string; at: number; tone: 'gold' | 'leak' | 'crit' | 'heal' }
  /** 스킬 이름표(장수 머리 위). ult는 ★5 특급 스킬. */
  /** ev가 있으면 장수 스킬이 아니라 그 사건의 기술이다. */
  | { kind: 'skill'; uid: number; id: string; r: number; c: number; at: number; ult?: boolean; ev?: string }
  /** 스킬이 터진 자리(격자 좌표 중심, 반경 칸). */
  | { kind: 'burst'; id: string; x: number; y: number; radius: number; at: number; ult?: boolean; ev?: string };
export type Phase = 'plan' | 'battle' | 'won' | 'lost';

export interface RunState {
  seed: number;
  difficulty: Difficulty;
  /** 장(CHAPTERS). 장이 생기기 전(2026-12-14)에 저장한 판에는 없어 1장이다. */
  chapter?: ChapterId;
  /** 켠 위험 조건(RISKS). 없으면 켜지 않은 판. 판을 연 뒤로는 바뀌지 않는다. */
  risks?: RiskId[];
  /** 그 장의 관문(CHAPTERS[chapter].gate)이 남은 HP. hp가 0이면 무너진 채(다음 웨이브에 다시 선다). hitAt은 마지막으로 맞은 전투 시각(그리기만 쓴다). */
  gate?: { hp: number; maxHp: number; hitAt?: number };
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
  /** 각성 무기를 얻은 장수(id). 같은 장수는 몇 명이든 모두 각성한다. */
  awakened: string[];
  /** 방금 각성한 장수. UI가 큰 알림으로 띄우고 비운다. */
  drops: string[];
  /** 강화 단계: 병사 / 희귀·전설 / 고대(UPGRADE_GROUPS 순). */
  upgrades: number[];
  time: number;
  spawns: Spawn[];
  spawnIdx: number;
  enemies: Enemy[];
  /** 사건 기술이 다음에 펼쳐지는 전투 시각(사건 id별). 사건이 켜져 있는 동안만 센다. */
  techAt: Record<string, number>;
  fx: Fx[];
  boosts: Boost[];
  /** 화면에 띄울 알림. UI가 읽고 비운다. */
  notes: string[];
  /** CLEAR_WAVE를 넘겼다(클리어 기록). 그 뒤 성이 뚫려도 이긴 판으로 기록한다. */
  cleared?: boolean;
  nextUid: number;
  nextEid: number;
  /** bestGrade: 이 판에서 얻은 가장 높은 등급(업적). */
  stats: { kills: number; leaked: number; events: string[]; formations: string[]; bestGrade: number; bosses: number };
  /**
   * 장수별 전공(실제로 깎은 적 체력, 넘친 피해는 빼고). wave는 이번 웨이브, total은 판 전체.
   * 장수 id로 센다(같은 장수 여럿과 같은 병종 병사들은 한 줄로 모인다). 판 데미지 미터와 결과 화면이 읽는다.
   */
  dealt?: Record<string, Dealt>;
  /** 고른 책략(id별 횟수). 예전 저장본에는 없다. */
  boons?: Record<string, number>;
  /** 이번 웨이브에 스킬로 받은 금(SKILL_GOLD_CAP까지). wave가 바뀌면 다시 센다. 예전 저장본에는 없다. */
  skillGold?: { wave: number; got: number };
  /** 고르기를 기다리는 책략 묶음(앞에서부터 고른다). 우두머리를 쓰러뜨릴 때마다 하나씩 쌓인다. */
  offers?: string[][];
}

export interface Dealt { wave: number; total: number }

/** 장수 id에 실제 피해를 더한다. */
function credit(s: RunState, by: string | readonly string[], amount: number) {
  if (amount <= 0) return;
  if (typeof by !== 'string') { for (const id of by) credit(s, id, amount / by.length); return; }
  const id = by;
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

export const isAwake = (s: RunState, id: string) => s.awakened.includes(id);
/** 특급 스킬을 쓰나: 전설·고대 장수, 또는 각성한 장수. */
export const ultOpen = (id: string, grade: number, awake: boolean) => !isTroop(id) && (grade >= ULT_GRADE || awake);
export const hasUlt = (s: RunState, unit: Pick<Unit, 'id' | 'grade'>) => ultOpen(unit.id, unit.grade, isAwake(s, unit.id));
/** 정비(뽑기·합성·팔기·옮기기)는 첫 웨이브 앞에도, 전투 중에도 할 수 있다. 판이 끝난 뒤만 막는다. */
export const canManage = (s: RunState) => s.phase === 'plan' || s.phase === 'battle';
/** 전투 중에 옮긴 장수는 자리를 잡느라 이만큼(초) 공격을 쉰다. */
export const MOVE_DELAY = 0.5;
export const gridIndex = (r: number, c: number) => r * COLS + c;
export const unitAt = (s: RunState, loc: Loc) => (loc.kind === 'grid' ? s.grid[gridIndex(loc.r, loc.c)] : s.bench[loc.i]);
const setAt = (s: RunState, loc: Loc, unit: Unit | null) => {
  if (loc.kind === 'grid') s.grid[gridIndex(loc.r, loc.c)] = unit; else s.bench[loc.i] = unit;
};
export const onGrid = (s: RunState) => s.grid.filter((x): x is Unit => x !== null);
/** 팔 때 돌려받는 금(등급으로 정해진다). */
export const unitValue = (unit: Pick<Unit, 'id' | 'grade'>) => (unit.grade === MYTH_GRADE ? SELL_VALUE[baseGrade(unit)] * MYTH_COUNT : SELL_VALUE[unit.grade]);

/** 판을 새로 연다. risks는 켠 위험 조건(없으면 빈 칸은 저장하지 않는다). */
export function newRun(difficulty: Difficulty, seed: number, chapter: ChapterId = 1, risks: readonly RiskId[] = []): RunState {
  const d = DIFFICULTIES[difficulty], gate = CHAPTERS[chapter].gate, waves = modeOf(difficulty, chapter).waves;
  const castle = risks.includes('ruin') ? Math.round(d.castle * RISK_CASTLE) : d.castle;
  return {
    ...(gate ? { gate: { hp: gate.hp, maxHp: gate.hp } } : {}),
    ...(risks.length ? { risks: [...risks] } : {}),
    seed, difficulty, chapter, waves, phase: 'plan', wave: 1, planLeft: PREP_TIME, gold: START_GOLD, hp: castle, maxHp: castle,
    grid: Array(ROWS * COLS).fill(null), bench: Array(BENCH).fill(null), awakened: [], drops: [], upgrades: UPGRADE_GROUPS.map(() => 0),
    time: 0, spawns: [], spawnIdx: 0, enemies: [], techAt: {}, fx: [], boosts: [], notes: [],
    nextUid: 1, nextEid: 1, stats: { kills: 0, leaked: 0, events: [], formations: [], bestGrade: 0, bosses: 0 }, dealt: {},
    classSeed: Math.imul(seed ^ 0x5bd1e995, 0x27d4eb2d) >>> 0,
  };
}

/** 오늘의 출진: 그날의 씨앗과 난이도로 새 판을 열고, 기록할 도전 id와 목표 웨이브를 붙인다. 같은 날이면 누구나 같은 판이다. */
export function newDailyRun(challenge: { id: string; seed: number; goal: number; difficulty?: string }): RunState {
  // 플랫폼이 같은 씨앗·같은 난수로 그날의 템플릿과 목표를 뽑았다. 그대로 쓰면 뽑기 결과가 난이도·목표에 묶이므로 섞어 쓴다.
  const seed = Math.imul(challenge.seed ^ 0x9e3779b9, 0x85ebca6b) ^ 0x2545f491;
  const s = newRun(challenge.difficulty === 'hard' ? 'hard' : 'easy', seed);
  s.daily = { id: challenge.id, goal: challenge.goal };
  return s;
}

/** 등급 하나를 가중치(일반~고대)로 뽑는다. */
function rollGrade(s: RunState, weights: readonly number[]): Grade {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rand(s) * total;
  for (const [i, w] of weights.entries()) { if (roll < w) return i as Grade; roll -= w; }
  // 소수점 끝수로 끝까지 못 고르면 가중치가 있는 마지막 등급.
  return weights.reduce((last, w, i) => (w > 0 ? i : last), 0) as Grade;
}

/**
 * 그 등급의 새 유닛. 정예 이하는 병사(role이 없으면 병종을 고루), 희귀 이상은 그 등급 장수를 고루 뽑는다.
 * role을 주면 그 병종 장수 가운데서 고르고, 그 병종 장수가 없으면 아무 장수나.
 */
function makeUnit(s: RunState, grade: Grade, role?: Role): Unit {
  const roles = Object.keys(TROOPS) as Role[];
  let id: string;
  if (grade < GENERAL_GRADE) id = TROOPS[role ?? pick(s, roles)].id;
  else {
    const all = generalsOf(grade), same = role ? all.filter(def => def.role === role) : [];
    id = pick(s, same.length ? same : all).id;
  }
  s.stats.bestGrade = Math.max(s.stats.bestGrade, grade);
  return { uid: s.nextUid++, id, grade, cd: 0 };
}

/** 뽑을 수 있나: 금이 DRAW_COST 이상이고 대기열에 빈자리가 있다. */
export const canDraw = (s: RunState) => canManage(s) && s.gold >= DRAW_COST && s.bench.includes(null);

/** 뽑기: 금을 내고 등급을 추첨해 유닛 하나를 대기열에 둔다. 뽑을 수 없으면 null. */
export function draw(s: RunState): Unit | null {
  if (!canDraw(s)) return null;
  s.gold -= DRAW_COST;
  const unit = makeUnit(s, rollGrade(s, DRAW_WEIGHTS));
  s.bench[s.bench.indexOf(null)] = unit;
  return survivor(s, unit, formMyths(s));
}

/** 뽑거나 합친 유닛이 곧바로 신화의 재료가 되었으면 그 신화를 돌려준다. */
const survivor = (s: RunState, unit: Unit, myths: Unit[]) =>
  (allLocs().some(l => unitAt(s, l)?.uid === unit.uid) ? unit : myths.find(m => m.id === unit.id) ?? unit);

/**
 * 신화: 같은 장수(희귀~고대)가 MYTH_COUNT명(잠근 유닛 빼고) 모이면 저절로 신화 하나가 된다. 격자에 선 자리(없으면 대기열)를 먼저 쓴다.
 * 만든 신화를 돌려준다(없으면 빈 배열). 뽑기·합성·전리품 뒤에 부른다.
 */
export function formMyths(s: RunState): Unit[] {
  const made: Unit[] = [];
  for (;;) {
    const locs = [...allLocs().filter(l => l.kind === 'grid'), ...allLocs().filter(l => l.kind === 'bench')];
    const byId = new Map<string, Loc[]>();
    for (const l of locs) { const u = unitAt(s, l); if (u && u.grade >= GENERAL_GRADE && u.grade <= MAX_GRADE && !u.keep) byId.set(u.id, [...(byId.get(u.id) ?? []), l]); }
    const group = [...byId.values()].find(g => g.length >= MYTH_COUNT);
    if (!group) return made;
    const [at, ...rest] = group.slice(0, MYTH_COUNT);
    const id = unitAt(s, at)!.id;
    for (const l of rest) setAt(s, l, null);
    const myth: Unit = { uid: s.nextUid++, id, grade: MYTH_GRADE as Grade, cd: 0 };
    setAt(s, at, myth);
    if (s.phase === 'battle' && at.kind === 'grid') warmUp(s, myth, 0.5);
    s.stats.bestGrade = Math.max(s.stats.bestGrade, MYTH_GRADE);
    const name = UNIT_BY_ID[id].name;
    s.notes.push(L(`신화 탄생! ${name} 셋이 ★7 신화 ${name}${subjectParticle(name)} 되었어요`, `A myth is born! Three of ${name} became one ★7 Mythic ${name}`));
    made.push(myth);
  }
}

/** 모든 자리(대기열 먼저, 그다음 격자). */
const allLocs = (): Loc[] => [
  ...Array.from({ length: BENCH }, (_, i): Loc => ({ kind: 'bench', i })),
  ...Array.from({ length: ROWS * COLS }, (_, k): Loc => ({ kind: 'grid', r: Math.floor(k / COLS), c: k % COLS })),
];

/**
 * 이 자리 유닛과 함께 합성될 재료 둘(MERGE_COUNT - 1). 같은 등급이고 잠그지 않은 유닛 가운데
 * 같은 병사, 같은 병종, 대기열 순으로 먼저 고른다(장수는 짝이 있는 유닛을 아낀다). 모자라거나 고대·잠금이면 null.
 */
export function mergePartners(s: RunState, loc: Loc): Loc[] | null {
  const base = unitAt(s, loc);
  if (!base || base.keep || base.grade >= MAX_GRADE) return null;
  const role = UNIT_BY_ID[base.id].role;
  // 장수는 같은 장수 셋이면 신화라, 같은 장수가 또 있는 유닛(신화까지 한 걸음)은 재료로 맨 나중에 쓴다.
  const twins = new Map<string, number>();
  if (base.grade >= GENERAL_GRADE) for (const l of allLocs()) { const u = unitAt(s, l); if (u && !u.keep && u.grade === base.grade) twins.set(u.id, (twins.get(u.id) ?? 0) + 1); }
  const rank = (u: Unit, l: Loc) => ((twins.get(u.id) ?? 0) > 1 ? 8 : 0) + (u.id === base.id ? 0 : 4) + (UNIT_BY_ID[u.id].role === role ? 0 : 2) + (l.kind === 'bench' ? 0 : 1);
  const found = allLocs()
    .map(l => ({ l, u: unitAt(s, l) }))
    .filter((x): x is { l: Loc; u: Unit } => !!x.u && x.u.uid !== base.uid && x.u.grade === base.grade && !x.u.keep)
    .sort((p, q) => rank(p.u, p.l) - rank(q.u, q.l))
    .slice(0, MERGE_COUNT - 1);
  return found.length === MERGE_COUNT - 1 ? found.map(x => x.l) : null;
}

/** 이 자리 유닛을 합성하는 데 드는 금(장수만 든다). */
export const mergeCost = (s: RunState, loc: Loc) => MERGE_COST[unitAt(s, loc)?.grade ?? 0] ?? 0;
export const canMerge = (s: RunState, loc: Loc) => canManage(s) && mergePartners(s, loc) !== null && s.gold >= mergeCost(s, loc);

/**
 * 지금 합칠 수 있는 등급마다 합성 자리와 몇 번 합칠 수 있는지(전장 위 합성 단추).
 * 자리는 격자 유닛을 먼저 골라 새 유닛이 격자에 서게 한다. 재료는 mergePartners대로 대기열부터 쓴다.
 */
export function mergeOptions(s: RunState): { grade: Grade; loc: Loc; times: number; cost: number; short: boolean }[] {
  if (!canManage(s)) return [];
  const out: { grade: Grade; loc: Loc; times: number; cost: number; short: boolean }[] = [];
  for (let g = 0; g < MAX_GRADE; g++) {
    const locs = allLocs().filter(l => { const u = unitAt(s, l); return !!u && u.grade === g && !u.keep; });
    if (locs.length < MERGE_COUNT) continue;
    // 장수 합성은 금이 든다: 금이 되는 만큼만 합칠 수 있고, 한 번 값도 모자라면 short(단추는 보이되 못 누른다).
    const cost = MERGE_COST[g], can = Math.floor(locs.length / MERGE_COUNT), afford = cost > 0 ? Math.floor(s.gold / cost) : can;
    out.push({ grade: g as Grade, loc: locs.find(l => l.kind === 'grid') ?? locs[0], times: Math.max(1, Math.min(can, afford)), cost, short: afford < 1 });
  }
  return out;
}

/**
 * 합성: 이 자리 유닛과 같은 등급 둘(mergePartners)을 합쳐 위 등급 하나를 만든다. MERGE_STEP 확률로 한·두·세 단계 위(고대까지).
 * 병종은 셋 중 가장 많은 병종(모두 다르면 이 자리 유닛의 병종)을 따르고, 새 유닛은 이 자리에 선다. 재료 자리는 빈다.
 * 단, 근접 병과가 안쪽 칸에서 나오면 가장 가까운 빈 가장자리 칸(없으면 대기열)으로 간다.
 */
export function merge(s: RunState, loc: Loc): Unit | null {
  const partners = canManage(s) ? mergePartners(s, loc) : null;
  if (!partners || s.gold < mergeCost(s, loc)) return null;
  s.gold -= mergeCost(s, loc);
  const base = unitAt(s, loc)!;
  const roles = [base, ...partners.map(l => unitAt(s, l)!)].map(u => UNIT_BY_ID[u.id].role);
  const role = roles.find(r => roles.filter(x => x === r).length >= 2) ?? roles[0];
  const grade = Math.min(MAX_GRADE, base.grade + 1 + rollGrade(s, MERGE_STEP)) as Grade;
  const unit = makeUnit(s, grade, role);
  for (const l of partners) setAt(s, l, null);
  // 근접 병과가 안쪽 칸에서 나오면 가장 가까운 빈 가장자리 칸, 없으면 빈 대기열로 보낸다(둘 다 없으면 그 자리에 두고, 옮기기를 기다린다).
  setAt(s, loc, null);
  const free = allLocs().filter(l => !unitAt(s, l) && canStand(unit.id, l));
  const gap = (l: Loc) => (l.kind === 'grid' && loc.kind === 'grid' ? Math.abs(l.r - loc.r) + Math.abs(l.c - loc.c) : 99);
  const near = free.filter(l => l.kind === 'grid').sort((p, q) => gap(p) - gap(q))[0];
  const at = canStand(unit.id, loc) ? loc : near ?? free.find(l => l.kind === 'bench') ?? loc;
  setAt(s, at, unit);
  // 싸우는 중에 격자에 바로 서면, 막 옮겨 온 장수처럼 잠깐 쉬고 스킬은 반쯤에서 시작한다.
  if (s.phase === 'battle' && at.kind === 'grid') warmUp(s, unit, 0.5);
  return survivor(s, unit, formMyths(s));
}

/** 이 묶음을 한 단계 강화하는 값(상한은 없다). */
export const upgradeCost = (s: RunState, group: number) => upgradePrice(group, s.upgrades[group]);
export const canUpgrade = (s: RunState, group: number) => canManage(s) && s.gold >= upgradeCost(s, group);

/** 강화: 금을 내고 그 묶음(병사 / 희귀·전설 / 고대)의 기본 공격력을 UPGRADE_ATK만큼 올린다. 올렸으면 true. */
export function upgrade(s: RunState, group: number): boolean {
  if (!canUpgrade(s, group)) return false;
  s.gold -= upgradeCost(s, group);
  s.upgrades[group]++;
  return true;
}

/** 강화를 한 단계 되돌리면 돌려받는 금(그 단계에 낸 값의 UPGRADE_REFUND, 내림). 되돌릴 단계가 없으면 null. */
export const upgradeRefund = (s: RunState, group: number) =>
  (s.upgrades[group] <= 0 ? null : Math.floor(upgradePrice(group, s.upgrades[group] - 1) * UPGRADE_REFUND));

/** 강화 되돌리기: 한 단계 내리고 upgradeRefund만큼 돌려받는다. 되돌렸으면 true. */
export function undoUpgrade(s: RunState, group: number): boolean {
  const back = canManage(s) ? upgradeRefund(s, group) : null;
  if (back === null) return false;
  s.upgrades[group]--;
  s.gold += back;
  return true;
}

/**
 * 등급 일괄 합성: 이 등급을 합칠 수 있는 만큼 합친다(mergeOptions의 자리 고르기 그대로).
 * 합쳐서 생긴 위 등급 유닛은 이번에 다시 합치지 않는다. 만든 유닛들(신화가 되었으면 그 신화)을 돌려준다.
 */
export function mergeAll(s: RunState, grade: Grade): Unit[] {
  const made: Unit[] = [];
  for (;;) {
    const o = mergeOptions(s).find(x => x.grade === grade);
    const unit = o ? merge(s, o.loc) : null;
    if (!unit) return made;
    made.push(unit);
  }
}

/** 등급 일괄 합성이 써 버릴 유닛의 자리(합성 단추 미리 보기). 판을 복사해 실제로 해 보고, 사라진 그 등급 유닛을 고른다. */
export function mergeAllUses(s: RunState, grade: Grade): Loc[] {
  const trial = structuredClone(s);
  mergeAll(trial, grade);
  const kept = new Set(allLocs().map(l => unitAt(trial, l)?.uid));
  return allLocs().filter(l => { const u = unitAt(s, l); return !!u && u.grade === grade && !kept.has(u.uid); });
}

/** 잠그거나 푼다(잠근 유닛은 합성 재료로 쓰이지 않는다). */
export function toggleKeep(s: RunState, loc: Loc): boolean {
  const unit = unitAt(s, loc);
  if (!unit) return false;
  unit.keep = !unit.keep;
  // 잠금을 풀어 같은 장수 셋이 모였으면 신화가 된다.
  if (!unit.keep) formMyths(s);
  return true;
}

/**
 * 싸우는 중에 격자로 들어오는 유닛: 잠깐 쉬고, 스킬·특급 스킬 대기는 그 몫(part)에서 시작한다.
 * 남은 대기가 그보다 길면 그대로 둔다(대기열에 넣었다 빼서 대기를 줄이지 못하게).
 */
function warmUp(s: RunState, unit: Unit, part: number) {
  unit.cd = Math.max(unit.cd, MOVE_DELAY);
  if (isTroop(unit.id)) return;
  unit.sk = Math.max(unit.sk ?? 0, skillCd(unit.id, isAwake(s, unit.id)) * part);
  if (hasUlt(s, unit)) unit.ult = Math.max(unit.ult ?? 0, ULTIMATES[unit.id].cd * part);
}

/** 유닛이 선 자리(격자나 대기열). 없으면 null. */
export function locOf(s: RunState, unit: Unit): Loc | null {
  const k = s.grid.indexOf(unit);
  if (k >= 0) return { kind: 'grid', r: Math.floor(k / COLS), c: k % COLS };
  const i = s.bench.indexOf(unit);
  return i >= 0 ? { kind: 'bench', i } : null;
}

/** 이 유닛이 이 자리에 설 수 있는가: 근접 병과(검·창)는 길에 붙은 가장자리 칸에만 선다(참고 게임과 같다). 대기열은 늘 된다. */
export const canStand = (id: string, loc: Loc) => loc.kind === 'bench' || !ROLES[UNIT_BY_ID[id].role].melee || isEdge(loc.r, loc.c);
/** 격자가 꽉 찼는가(FIELD_MAX명). 꽉 차도 맞바꾸기는 된다. */
export const fieldFull = (s: RunState) => onGrid(s).length >= FIELD_MAX;

/** 옮기거나(빈 자리) 맞바꾼다. 근접 병과는 가장자리 칸으로만(canStand), 맞바꾸면 상대도 그 자리에 설 수 있어야 한다. */
export function move(s: RunState, from: Loc, to: Loc): boolean {
  if (!canManage(s)) return false;
  const a = unitAt(s, from);
  if (!a) return false;
  const b = unitAt(s, to);
  if (from.kind === 'bench' && to.kind === 'grid' && !b && fieldFull(s)) return false;
  if (!canStand(a.id, to) || (b && !canStand(b.id, from))) return false;
  setAt(s, from, b);
  setAt(s, to, a);
  // 옮긴 자리에서는 다시 진지 바깥을 보고 선다(옛 자리에서 친 쪽을 계속 보지 않게).
  for (const u of [a, b]) if (u) { delete u.face; delete u.faceUp; }
  if (s.phase === 'battle') {
    for (const u of [a, b]) if (u) u.cd = Math.max(u.cd, MOVE_DELAY);
    // 대기열에서 막 들어온 장수는 지난 전투의 스킬 대기가 남아 있을 수 있다(음수면 바로 터진다). 출진 때처럼 반쯤에서 시작.
    const entered = from.kind === 'bench' && to.kind === 'grid' ? a : to.kind === 'bench' && from.kind === 'grid' ? b : null;
    if (entered) warmUp(s, entered, 0.5);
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

/** 격자 위에서 지금 켜진 것들: 시너지, 진형, 사건, 그리고 장수마다 합친 버프. */
export interface Analysis {
  /** 세력 시너지: 서로 다른 장수 수, 크기(synergyAmount, 0이면 꺼짐), 통일했나, 다음 문턱(없으면 null). */
  synergies: { key: Faction; name: string; stat: SynergyStat; count: number; amount: number; unified: boolean; next: number | null }[];
  formations: { id: string; name: string; cells: [number, number][] }[];
  events: string[];
  buffs: Map<number, Required<Buff>>;
  /** 군웅 시너지: 적을 쓰러뜨리면 금 +1이 나올 확률. */
  /** 군웅 시너지의 크기(synergyAmount). 웨이브를 넘길 때 synergyGold만큼 금이 된다(이름은 처치 금 확률이던 때의 것). */
  goldChance: number;
  /** 군세: 격자에 선 유닛 수 × HOST_ATK(모든 유닛 공격력에 이미 들어 있다). */
  host: number;
}

export function analyze(s: RunState): Analysis {
  const placed: { unit: Unit; r: number; c: number }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) placed.push({ unit, r, c });
  }
  const ids = new Set(placed.map(p => p.unit.id));
  // 시너지는 서로 다른 장수를 센다(같은 장수 여럿은 한 명). 병사는 이름이 없어 한 명씩 센다.
  const members = new Map(placed.map(p => [isTroop(p.unit.id) ? `${p.unit.id}#${p.unit.uid}` : p.unit.id, UNIT_BY_ID[p.unit.id]]));
  const synergies = SYNERGIES.map(syn => {
    const count = [...members.values()].filter(def => def.faction === syn.key).length;
    const amount = synergyAmount(count);
    return { key: syn.key, name: syn.name, stat: syn.stat, count, amount, unified: count >= UNIFY_MIN, next: count < SYNERGY_MIN ? SYNERGY_MIN : count < UNIFY_MIN ? UNIFY_MIN : null };
  });
  /** 시너지가 모든 유닛에 주는 몫. */
  const map = (stat: SynergyStat) => synergies.filter(x => x.stat === stat).reduce((sum, x) => sum + x.amount, 0);

  const formations: Analysis['formations'] = [];
  const chapter = s.chapter ?? 1;
  for (const f of FORMATIONS) {
    if (f.chapter && f.chapter !== chapter) continue;
    search: for (let c = COLS - 1; c >= 0; c--) for (let r = 0; r < ROWS; r++) {
      const cells = f.cells.map(([dr, dc]) => [r + dr, c + dc] as [number, number]);
      if (cells.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && s.grid[gridIndex(rr, cc)])) {
        formations.push({ id: f.id, name: f.name, cells });
        break search;
      }
    }
  }

  const events = EVENTS.filter(e => (!e.chapter || e.chapter === chapter) && e.members.every(id => ids.has(id))).map(e => e.id);
  const active = events.filter(id => !EVENTS.find(e => e.id === id)!.blockedBy || !events.includes(EVENTS.find(e => e.id === id)!.blockedBy!));

  const boon = boonBuff(s);
  const host = placed.length * HOST_ATK;
  const buffs = new Map<number, Required<Buff>>();
  for (const { unit, r, c } of placed) {
    const def = UNIT_BY_ID[unit.id];
    const b: Required<Buff> = { ...NO_BUFF, atk: (isAwake(s, unit.id) ? AWAKEN_ATK[baseGrade(unit)] : 0) + UPGRADE_ATK * s.upgrades[upgradeGroupOf(baseGrade(unit))] };
    b.atk += map('atk'); b.speed += map('speed'); b.crit += map('crit'); b.haste += map('haste'); b.boss += map('boss');
    b.range += ROLES[def.role].range * map('range') + boon.range;
    b.atk += boon.atk + host; b.speed += boon.speed; b.crit += boon.crit; b.haste += boon.haste; b.boss += boon.boss;
    b.execute = Math.max(b.execute, map('execute'));
    for (const f of formations) {
      if (!f.cells.some(([rr, cc]) => rr === r && cc === c)) continue;
      const buff = FORMATIONS.find(x => x.id === f.id)!.buff;
      b.atk += buff.atk ?? 0; b.speed += buff.speed ?? 0; b.range += buff.range ?? 0; b.boss += buff.boss ?? 0;
    }
    buffs.set(unit.uid, b);
  }
  return { synergies, formations, events: active, buffs, goldChance: map('gold'), host };
}

/** 웨이브 구성. 같은 씨앗이면 같은 적이 같은 순서로 온다. */
/** 웨이브 n까지 열린 적 병과: 1~2웨이브는 창병만, 3웨이브부터 검병, 4웨이브 기병, 5웨이브 궁병, 6웨이브부터 책사까지 다섯. */
const classesBy = (wave: number) => CLASS_ORDER.slice(0, wave < 3 ? 1 : Math.min(CLASS_ORDER.length, wave - 1));
/** 이 웨이브의 적 대부분(MAIN_SHARE)이 이 병종이다. 판 난수를 쓰지 않아 미리 알 수 있다(다음 웨이브 예고). */
export function waveClass(s: Pick<RunState, 'classSeed'>, wave: number): EnemyClass {
  const open = classesBy(wave);
  let h = Math.imul((s.classSeed ?? 0) ^ Math.imul(wave, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return open[(h >>> 0) % open.length];
}
/** 그 웨이브의 전황(없으면 null). 판 난수를 쓰지 않아 미리 알 수 있다. 우두머리 웨이브와 TRAIT_FROM 앞에는 없다. */
export function waveTrait(s: Pick<RunState, 'classSeed' | 'difficulty' | 'chapter'>, wave: number): WaveTrait | null {
  if (wave < TRAIT_FROM || bossesOf(wave, s.difficulty, s.chapter).length > 0) return null;
  let h = Math.imul((s.classSeed ?? 0) ^ 0x51ed270b ^ Math.imul(wave, 0x7feb352d), 0x846ca68b);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  h >>>= 0;
  return h % 3 === 0 ? WAVE_TRAITS[(h >>> 8) % WAVE_TRAITS.length] : null;
}
/** 웨이브에서 그 웨이브 병종이 차지하는 몫. 나머지는 열린 병종이 고루 섞인다. */
export const MAIN_SHARE = 0.75;
/** 적 하나의 평균 체력(1웨이브 기준). 웨이브의 체력 총량을 맞추는 데 쓴다. 병종에 따라 마릿수가 바뀐다. */
const HP_PER_SPAWN = 100;

/**
 * 웨이브의 적. 체력 총량과 나오는 시간은 웨이브 번호로 정하고, 병종이 단단하면 적게, 무르면 많이 나온다.
 * 적 수는 참고작처럼 10에서 네 웨이브마다 하나씩 늘고(우두머리 웨이브는 절반), 1초 남짓마다 하나씩 나온다(뒤로 갈수록 촘촘히).
 * at은 웨이브가 열린 때부터 센 초.
 */
export function makeWave(s: RunState, wave: number): Spawn[] {
  const spawns: Spawn[] = [];
  const bosses = bossesOf(wave, s.difficulty, s.chapter);
  const boss = bosses.length > 0;
  const trait = waveTrait(s, wave);
  const count = Math.round((10 + Math.floor((wave - 1) / 4)) * (boss ? 0.5 : 1) * DIFFICULTIES[s.difficulty].count * (trait?.count ?? 1));
  const duration = count * Math.max(0.5, 1 - (wave - 1) * 0.005);
  const main = waveClass(s, wave), open = classesBy(wave);
  const kinds: EnemyKind[] = [];
  for (let budget = count * HP_PER_SPAWN; budget > 0;) {
    const cls = rand(s) < MAIN_SHARE ? main : pick(s, open);
    const kind = enemyKindOf(cls, wave, s.chapter);
    kinds.push(kind);
    budget -= ENEMIES[kind].hp;
  }
  const gap = duration / kinds.length;
  kinds.forEach((kind, i) => spawns.push({ at: i * gap, kind }));
  bosses.forEach((kind, i) => spawns.push({ at: duration * 0.5 + i * 3, kind, cls: main }));
  spawns.sort((a, b) => a.at - b.at);
  // 우두머리가 아닌 적은 등급을 굴린다(전설 → 정예 → 희귀, 참고 게임과 같다).
  for (const sp of spawns) {
    if (ENEMIES[sp.kind].boss) continue;
    for (let t = ENEMY_TIERS.length - 1; t >= 1; t--) if (rand(s) < tierChance(t, wave)) { sp.tier = t; break; }
  }
  // 6웨이브부터는 웨이브 수입을 적들이 나눠 들고 온다(쓰러뜨려야 받는다). 금 1씩 고르게 흩어 둔다. 전황 웨이브는 더 들고 온다.
  // 군량난이면 이것도 줄어든다(openWave가 주는 앞 웨이브 몫과 같은 배수).
  const carried = Math.round((ALLOWANCE + (trait ? trait.gold ?? TRAIT_GOLD : 0)) * (s.risks?.includes('famine') ? RISK_INCOME : 1));
  if (wave > FLAT_ALLOWANCE_WAVES) for (let k = 0; k < carried; k++) {
    const sp = spawns[Math.floor(((k + 0.5) * spawns.length) / carried)];
    sp.gold = (sp.gold ?? 0) + 1;
  }
  if (trait?.hp || trait?.speed) for (const sp of spawns) { if (trait.hp) sp.hpx = trait.hp; if (trait.speed) sp.spx = trait.speed; }
  return spawns;
}

/**
 * 한 웨이브의 시간(초, 참고 게임과 같다). 다 되면 남은 적이 있어도 다음 웨이브가 겹쳐 온다(아직 나오지 않은 적도 이어서 나온다).
 * 그 전에 이번 웨이브까지의 적을 다 쓰러뜨리면 ADVANCE_DELAY초 뒤에 넘어간다.
 */
export const ROUND_TIME = 40;
export const ADVANCE_DELAY = 3;
/** 마지막 웨이브(평정이 걸린 웨이브)인가. 이 웨이브에는 타이머가 없다. */
const finalWave = (s: RunState) => s.wave >= s.waves && !s.endless;

/**
 * 다음 웨이브를 연다: 적을 줄 세우고(남은 적은 그대로 두어 겹친다), 이번 웨이브 전공을 0으로, 타이머를 건다.
 * 첫 FLAT_ALLOWANCE_WAVES 웨이브는 웨이브 수입을 여기서 한꺼번에 준다.
 */
function openWave(s: RunState) {
  // 1웨이브 몫은 판을 열 때(START_GOLD) 받았다.
  const income = s.wave >= 2 ? Math.round(waveIncome(s.wave) * (s.risks?.includes('famine') ? RISK_INCOME : 1)) : 0;
  if (income > 0) { s.gold += income; s.notes.push(L(`${s.wave}웨이브 군자금 +${income}`, `Wave ${s.wave} gold +${income}`)); }
  // 관문은 웨이브가 열릴 때마다 다시 선다(무너졌으면 새로, 깎였으면 가득).
  if (s.gate) {
    if (s.gate.hp <= 0 && s.wave > 1) s.notes.push(L(`${gateOf(s)?.name ?? '관문'}을 다시 세웠어요`, `${gateOf(s)?.name ?? 'The gate'} stands again`));
    s.gate.hp = s.gate.maxHp;
  }
  const spawns = makeWave(s, s.wave);
  // 앞 웨이브를 다 나오기 전에 불렀으면 그 남은 적도 제 웨이브 표를 달고 함께 나온다.
  const rest = s.spawns.slice(s.spawnIdx).map(sp => ({ ...sp, wave: sp.wave ?? s.wave - 1 }));
  s.spawns = [...rest, ...spawns.map(sp => ({ ...sp, at: s.time + sp.at, wave: s.wave }))].sort((a, b) => a.at - b.at);
  s.spawnIdx = 0;
  for (const d of Object.values(s.dealt ??= {})) d.wave = 0;
  // 마지막 웨이브와 HOLD_WAVE는 시계 없이 다 쓰러뜨려야 넘어간다(참고 게임과 같다).
  s.waveLeft = finalWave(s) || s.wave === HOLD_WAVE ? undefined : ROUND_TIME;
}

/** 아직 나오지 않은 적 가운데 가장 앞 웨이브. 없으면 Infinity. */
function lowestPending(s: RunState) {
  let low = Infinity;
  for (let i = s.spawnIdx; i < s.spawns.length; i++) low = Math.min(low, s.spawns[i].wave ?? s.wave);
  return low;
}
/**
 * 지금 「다음 웨이브」를 부를 수 있나: 싸우는 중이고 시계가 있는 웨이브(마지막·HOLD_WAVE가 아닌)면 언제든.
 * 앞 웨이브가 아직 나오는 중이어도 바로 부른다(2026-12-10 사용자 요청: 눌러서 바로바로 다음 웨이브). 겹쳐 싸우는 위험은 부른 사람 몫.
 */
export const canCallNext = (s: RunState) => s.phase === 'battle' && s.waveLeft !== undefined && waveAge(s) >= CALL_LOCK - 1e-6;
/**
 * 웨이브가 열리고 이만큼(판 시계 초)은 부르지 못한다. 한 그림(프레임) 안에서 두 번 불리지 않게 하는 정도로 짧다.
 * 출진 단추를 두 번 눌러 열자마자 2웨이브가 오는 것은 화면 쪽(출진 직후 잠깐 무시)에서 막는다.
 */
export const CALL_LOCK = 0.2;
/** 이번 웨이브가 열린 뒤 흐른 초(이번 웨이브 첫 적이 나올 시각부터). */
function waveAge(s: RunState) {
  let opened = Infinity;
  for (const sp of s.spawns) if ((sp.wave ?? s.wave) === s.wave) opened = Math.min(opened, sp.at);
  return opened === Infinity ? Infinity : s.time - opened;
}
/** 이번 웨이브 적이 아직 다 나오지 않았나. */
export function waveSpawning(s: RunState) {
  for (let i = s.spawnIdx; i < s.spawns.length; i++) if ((s.spawns[i].wave ?? s.wave) === s.wave) return true;
  return false;
}
/**
 * 「다음 웨이브」: 남은 적(아직 나오지 않은 적도)을 둔 채 이번 웨이브를 끝내고 다음 웨이브를 부른다.
 * 참고 게임처럼 앞당겨도 금은 더 주지 않는다. 부를 수 없으면 false.
 */
export function callNext(s: RunState): boolean {
  if (!canCallNext(s)) return false;
  endWave(s, analyze(s));
  return true;
}

/** 첫 웨이브 전 정비 시간(초, 참고 게임과 같다). 그 뒤로는 웨이브가 쉬지 않고 이어지고, 정비는 싸우면서 한다. 다 지나면 저절로 출진한다. */
export const PREP_TIME = 5;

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
 * 여포가 챙겨 돌려받는다(팔 때 받을 값). 출진 때 서 있지 않았어도 싸우는 중에 함께 서면 그때 굴린다.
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
  s.notes.push(L(`여포가 동탁을 베었습니다! 동탁의 재산 금 +${worth}`, `Lu Bu cut down Dong Zhuo! Dong Zhuo’s fortune: gold +${worth}`));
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
  s.techAt = {};
  s.boosts = [];
  openWave(s);
  // 첫 스킬은 대기의 절반쯤에서. 장수마다 조금씩 어긋나게 한다.
  for (const unit of onGrid(s)) {
    unit.cd = rand(s) * 0.4;
    if (isTroop(unit.id)) continue;
    unit.sk = skillCd(unit.id, isAwake(s, unit.id)) * (0.4 + rand(s) * 0.2);
    if (hasUlt(s, unit)) unit.ult = ULTIMATES[unit.id].cd * (0.5 + rand(s) * 0.2);
  }
}

/** 버프가 없는 장수. 세력 시너지가 주는 haste·boss·execute도 0에서 시작한다. */
export const NO_BUFF: Required<Buff> = { atk: 0, speed: 0, range: 0, crit: 0, haste: 0, boss: 0, execute: 0 };
/**
 * 실제 능력치. boss는 우두머리에게 더 넣는 피해 비율, execute는 이 비율 이하로 남은 일반 적을 바로 쓰러뜨리는 기준,
 * haste는 스킬 대기를 줄이는 비율.
 */
export interface Stats { dmg: number; power: number; interval: number; range: number; crit: number; boss: number; execute: number; haste: number }

/**
 * 유닛의 실제 능력치(참고 게임의 공식). buff는 analyze가 준 상시 버프, boost는 스킬이 잠깐 올려 준 몫.
 * dmg는 평타 한 대: 병과 한 대 피해(def.atk) × 등급 공격력 × 등급 속도 보정 × (1 + 공격력 버프).
 * power는 스킬의 바탕 「공격력」: 병과 계수 없이 등급 공격력 × 속도 보정 × 장수 배율 × (1 + 공격력 버프).
 * interval은 병과 쿨다운을 등급 공격 속도(일반~전설 1.14배)와 속도 버프로 나눈 값.
 */
export function statsOf(unit: Pick<Unit, 'id' | 'grade'>, buff: Required<Buff> = NO_BUFF, boost?: Partial<Buff>): Stats {
  const def = UNIT_BY_ID[unit.id];
  // 신화는 제 등급의 MYTH_ATK배로 친다(속도는 제 등급 그대로).
  const g = baseGrade(unit), myth = unit.grade === MYTH_GRADE;
  const grade = GRADE_ATK[g] * (myth ? MYTH_ATK : 1) * GRADE_SPEED[g], atk = 1 + buff.atk + (boost?.atk ?? 0);
  return {
    dmg: def.atk * grade * atk,
    power: SKILL_UNIT * statPower(keyStat(def)) * grade * atk,
    interval: def.interval / (GRADE_HASTE[g] * (1 + buff.speed + (boost?.speed ?? 0))),
    range: ROLES[def.role].range * (myth ? MYTH_RANGE : 1) + buff.range + (boost?.range ?? 0),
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
function damage(s: RunState, enemy: Enemy, amount: number, flash = true, by?: string | readonly string[]): number {
  if (enemy.hp <= 0) return 0;
  if ((enemy.vulnUntil ?? 0) > s.time) amount *= 1 + (enemy.vulnAmt ?? 0);
  const dealt = Math.min(amount, enemy.hp);
  enemy.hp -= amount;
  if (by) credit(s, by, dealt);
  if (flash) enemy.hitAt = s.time;
  if (enemy.hp > 0) return dealt;
  const info = ENEMIES[enemy.kind];
  const p = enemyPos(enemy);
  s.fx.push({ kind: 'poof', x: p.x, y: p.y, at: s.time, boss: !!info.boss, foe: enemy.kind, d: enemy.d, tier: enemy.tier });
  // 웨이브 수입 몫(6웨이브부터 적들이 나눠 들고 온다), 등급 처치 금(희귀·정예 1, 전설 2). 군웅 시너지는 웨이브를 넘길 때 준다(synergyGold).
  let gold = (enemy.gold ?? 0) + ENEMY_TIERS[enemy.tier ?? 0].gold;
  s.stats.kills++;
  if (info.boss) {
    s.stats.bosses++;
    // 우두머리 전리품: 금, 유닛 하나, 각성 무기 하나(받을 장수가 있으면).
    // 마지막 웨이브의 맹획은 쓰러뜨리면 판이 끝나므로 전리품이 없다(추가 웨이브의 우두머리는 준다).
    // 지금 웨이브가 아니라 그 우두머리의 웨이브로 본다: 앞당겨 불러 마지막 웨이브가 열린 뒤에 앞 웨이브 우두머리를 쓰러뜨릴 수 있다.
    const wave = enemy.wave ?? s.wave;
    if (wave < s.waves || s.endless) {
      gold += BOSS_GOLD;
      offerBoons(s);
      const spoils = loot(s, wave);
      s.notes.push(L(`${info.name} 격파! 전리품 ${spoils} · 금 +${gold}`, `${info.name} defeated! Spoils: ${spoils} · Gold +${gold}`));
    }
  }
  // 쓰러뜨린 장수가 제 각성 확률로 각성한다(참고 게임과 같다). 사건 기술(여럿이 나눈 피해)로는 각성하지 않는다.
  if (typeof by === 'string' && !isAwake(s, by)) {
    const killer = onGrid(s).find(u => u.id === by);
    if (killer && rand(s) < AWAKEN_CHANCE[baseGrade(killer)]) awaken(s, by);
  }
  if (gold > 0) { s.gold += gold; s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `+${gold}`, at: s.time, tone: 'gold' }); }
  return dealt;
}

/**
 * 우두머리 전리품 유닛(bossLoot 등급 확률)을 대기열에 둔다. 대기열이 꽉 찼으면 그 유닛을 판 값만큼 금으로 준다.
 * 무엇을 받았는지 글로 돌려준다. wave는 쓰러뜨린 우두머리의 웨이브(확률표가 웨이브에 따라 바뀐다).
 */
function loot(s: RunState, wave: number): string {
  const unit = makeUnit(s, rollGrade(s, bossLoot(wave)));
  const name = gradedName(unit);
  const free = s.bench.indexOf(null);
  if (free >= 0) { s.bench[free] = unit; formMyths(s); return name; }
  s.gold += unitValue(unit);
  return L(`${name}(대기열이 꽉 차 금 +${unitValue(unit)})`, `${name} (bench full, gold +${unitValue(unit)} instead)`);
}

/** 책략 셋을 골라 내놓는다(서로 다른 것). */
function offerBoons(s: RunState) {
  const pool = [...BOONS], picks: string[] = [];
  while (picks.length < BOON_CHOICES && pool.length) picks.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0].id);
  (s.offers ??= []).push(picks);
}

/** 맨 앞에 내놓은 책략 가운데 i번째를 고른다. 버프는 쌓이고, 나머지는 바로 받는다. 고른 책략을 돌려준다(못 골랐으면 null). */
export function chooseBoon(s: RunState, i: number) {
  const id = s.offers?.[0]?.[i], boon = id ? BOON_BY_ID[id] : undefined;
  if (!boon || s.phase === 'lost') return null;
  s.offers!.shift();
  (s.boons ??= {})[boon.id] = (s.boons[boon.id] ?? 0) + 1;
  if (boon.gold) s.gold += boon.gold;
  // 가득까지만 되찾는다(예전 저장본의 넘친 HP는 깎지 않는다).
  if (boon.heal) s.hp = Math.max(s.hp, Math.min(s.maxHp, s.hp + boon.heal));
  if (boon.drill) s.upgrades = s.upgrades.map(n => n + boon.drill!);
  if (boon.recruit !== undefined) {
    const unit = makeUnit(s, boon.recruit);
    const free = s.bench.indexOf(null);
    if (free >= 0) { s.bench[free] = unit; formMyths(s); } else s.gold += unitValue(unit);
    s.notes.push(free >= 0 ? L(`${gradedName(unit)}${subjectParticle(UNIT_BY_ID[unit.id].name)} 찾아왔어요`, `${gradedName(unit)} has joined you`) : L(`${gradedName(unit)}(대기열이 꽉 차 금 +${unitValue(unit)})`, `${gradedName(unit)} (bench full, gold +${unitValue(unit)} instead)`));
  }
  return boon;
}

/** 고른 책략이 모든 유닛에 주는 버프의 합. */
export function boonBuff(s: Pick<RunState, 'boons'>): Required<Buff> {
  const sum: Required<Buff> = { atk: 0, speed: 0, range: 0, crit: 0, haste: 0, boss: 0, execute: 0 };
  for (const [id, n] of Object.entries(s.boons ?? {})) {
    const buff = BOON_BY_ID[id]?.buff;
    if (buff) for (const k of Object.keys(buff) as (keyof Buff)[]) sum[k] += (buff[k] ?? 0) * n;
  }
  return sum;
}

/** 장수 하나(id를 주면 그 장수, 없으면 격자에 선 아직 각성하지 않은 장수 가운데 아무나)에게 각성 무기를 준다. 줄 장수가 없으면 null. */
export function awaken(s: RunState, who?: string): string | null {
  const ids = onGrid(s).filter(u => u.grade >= GENERAL_GRADE && !isAwake(s, u.id) && (!who || u.id === who)).map(u => u.id);
  if (ids.length === 0) return null;
  const id = pick(s, ids);
  s.awakened.push(id);
  s.drops.push(id);
  return id;
}

/** 우두머리는 기절·밀림·홀림을 이만큼만 받는다. 홀림은 우두머리에게 짧은 기절이 된다. */
const BOSS_RESIST = BOSS_CC;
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

/** 강화가 어디서 왔나: 펼친 장수 uid와 고유 스킬(s)·특급 스킬(u)·사건 기술(t:사건). */
const boostSrc = (uid: number, ult: boolean, ev?: string) => `${uid}:${ev ? `t:${ev}` : ult ? 'u' : 's'}`;

/**
 * 스킬을 펼친다. 쓸 데가 없으면(칠 적이 없거나 성이 멀쩡하면) false를 돌려 다음 틱에 다시 본다.
 * 자기 강화는 사거리 안에 적이 있을 때, 아군 강화·금·회복은 전장에 적이 있을 때 쓴다.
 */
function castSkill(s: RunState, at: Attacker, st: Stats, team: Attacker[], pos: Pos, sk: SkillDef, ult = false, tech?: { id: string; share: string[] }): boolean {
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

  // 사건 기술(tech)의 피해는 함께 선 장수들이 똑같이 나눠 전공으로 갖는다.
  const by = tech?.share ?? at.unit.id;
  const hurt = (e: Enemy, amount: number) => damage(s, e, amount, true, by);
  const hit = new Set(targets);
  // 불: 더 센 불이 덮으면 그 불을 놓은 장수(사건 기술이면 함께 선 장수들)의 전공이 된다.
  const ignite = (e: Enemy, dps: number, time: number) => {
    const burning = e.burnUntil > s.time ? e.burnDps : 0;
    if (dps >= burning) e.burnBy = by;
    e.burnDps = Math.max(burning, dps);
    e.burnUntil = Math.max(e.burnUntil, s.time + time);
  };
  // 연환선(3장 장강): 강 위의 적에게 불이 붙으면 강 위의 모든 적에게 번진다.
  const river = riverOf(s);
  let chained = false;
  if (sk.splash) for (const t of targets) {
    const tp = pos.get(t)!;
    for (const e of live) { const p = pos.get(e)!; if (Math.hypot(p.x - tp.x, p.y - tp.y) <= sk.splash) hit.add(e); }
  }
  for (const e of hit) {
    const boss = !!ENEMIES[e.kind].boss;
    const resist = boss ? BOSS_RESIST : 1;
    if (sk.execute && !boss && e.hp <= e.maxHp * sk.execute) { hurt(e, e.hp); continue; }
    // 사건 기술은 펼친 장수 하나의 병과가 아니라 여럿의 힘이라 병과 상성을 타지 않는다.
    const role = UNIT_BY_ID[at.unit.id].role;
    const counter = tech ? 1 : counterOf(role, enemyClass(e), boss) * riverMelee(s, e, role);
    if (sk.dmg) hurt(e, st.power * sk.dmg * (boss ? 1 + st.boss : 1) * counter);
    if (e.hp <= 0) continue;
    if (sk.stun) e.stunUntil = Math.max(e.stunUntil, s.time + sk.stun * resist);
    if (sk.charm) {
      if (boss) e.stunUntil = Math.max(e.stunUntil, s.time + sk.charm * resist);
      else e.charmUntil = Math.max(e.charmUntil, s.time + sk.charm);
    }
    if (sk.slow) {
      e.slowAmt = Math.max(e.slowUntil > s.time ? e.slowAmt : 0, sk.slow.amount * resist);
      e.slowUntil = Math.max(e.slowUntil, s.time + sk.slow.time);
    }
    if (sk.vuln) {
      e.vulnAmt = Math.max((e.vulnUntil ?? 0) > s.time ? e.vulnAmt ?? 0 : 0, sk.vuln.amount);
      e.vulnUntil = Math.max(e.vulnUntil ?? 0, s.time + sk.vuln.time);
    }
    if (sk.burn) {
      ignite(e, st.power * sk.burn.dps, sk.burn.time);
      if (onRiver(river, e.d)) chained = true;
    }
    // 뒤로 밀려 성 앞을 거꾸로 지나도 nextHit는 그대로라 성을 두 번 치지 않는다.
    if (sk.push) {
      e.d = Math.max(-SPAWN_LEAD, e.d - sk.push * resist);
      // 같은 틱에 뒤이어 치는 장수가 밀려난 자리를 보게 한다.
      pos.set(e, pathPoint(e.d));
    }
  }
  if (chained && sk.burn) for (const e of live) if (e.hp > 0 && !hit.has(e) && onRiver(river, e.d)) ignite(e, st.power * sk.burn.dps, sk.burn.time);

  // 같은 장수의 같은 스킬이 건 강화는 겹치지 않고 시간만 새로 건다(N번째 공격마다 터지는 스킬이 강화로 더 빨리 치며 쌓여 가지 않게).
  const src = boostSrc(at.unit.uid, ult, tech?.id);
  const boost = (uid: number, b: { atk?: number; speed?: number; crit?: number; range?: number; time: number }) => {
    const next: Boost = { uid, src, until: s.time + b.time, atk: b.atk ?? 0, speed: b.speed ?? 0, crit: b.crit ?? 0, range: b.range ?? 0 };
    const old = s.boosts.findIndex(x => x.uid === uid && x.src === src);
    if (old >= 0) s.boosts[old] = next; else s.boosts.push(next);
  };
  if (sk.self) boost(at.unit.uid, sk.self);
  if (sk.allies) for (const o of team) boost(o.unit.uid, sk.allies);
  const castle = pathPoint(CASTLE_D);
  if (sk.heal && s.hp < s.maxHp) {
    s.hp = Math.min(s.maxHp, s.hp + sk.heal);
    s.fx.push({ kind: 'text', x: castle.x, y: castle.y, text: `+${sk.heal}`, at: s.time, tone: 'heal' });
  }
  if (sk.gold) {
    // 스킬 금은 웨이브마다 SKILL_GOLD_CAP까지(다 받았으면 금만 빠지고 스킬의 나머지는 그대로 나간다).
    if (s.skillGold?.wave !== s.wave) s.skillGold = { wave: s.wave, got: 0 };
    const gold = Math.min(sk.gold, SKILL_GOLD_CAP - s.skillGold.got);
    if (gold > 0) {
      s.skillGold.got += gold;
      s.gold += gold;
      s.fx.push({ kind: 'text', x: cx, y: cy - 0.6, text: `+${gold}`, at: s.time, tone: 'gold' });
    }
  }

  const ev = tech ? { ev: tech.id } : {};
  s.fx.push({ kind: 'skill', uid: at.unit.uid, id: at.unit.id, r: at.r, c: at.c, at: s.time, ult, ...ev });
  const burst = (x: number, y: number, radius: number) => s.fx.push({ kind: 'burst', id: at.unit.id, x, y, radius, at: s.time, ult, ...ev });
  if (sk.area === 'near') burst(cx, cy, sk.radius!);
  else if (sk.area === 'all' && !sk.count) burst(COLS / 2, ROWS / 2, 99);
  else for (const t of targets) { const p = pos.get(t)!; burst(p.x, p.y, sk.splash ?? 0.7); }
  return true;
}

/**
 * 한 번 칠 때 들어가는 피해: 병종 상성을 곱하고, 우두머리면 초한 시너지만큼 더,
 * 처형 기준 아래로 떨어질 일반 적이면 남은 체력 전부.
 */
function hitFor(s: RunState, e: Enemy, base: number, st: Stats, role: Role) {
  const boss = !!ENEMIES[e.kind].boss;
  const dmg = base * counterOf(role, enemyClass(e), boss) * riverMelee(s, e, role);
  if (boss) return dmg * (1 + st.boss);
  return st.execute > 0 && e.hp - dmg <= e.maxHp * st.execute ? Math.max(dmg, e.hp) : dmg;
}

/** 창이 함께 꿰뚫는 적을 찾는 과녁 둘레(칸). 참고 게임과 같다. */
const PIERCE_GAP = 1.2;

/** 평타 한 대: 피해를 주고, 책사는 맞은 적을 느리게 하고 받는 피해를 늘린다(우두머리에게 감속은 BOSS_CC만큼만). */
/** 화면에 띄울 피해: 과녁이 실제로 받는 값(상성·우두머리·처형을 거친 hitFor에 취약까지). damage와 같은 잣대. */
const shownHit = (s: RunState, e: Enemy, amount: number) => amount * ((e.vulnUntil ?? 0) > s.time ? 1 + (e.vulnAmt ?? 0) : 1);

function strike(s: RunState, e: Enemy, amount: number, role: RoleDef, grade: Grade, by: string) {
  damage(s, e, amount, true, by);
  if (e.hp <= 0) return;
  // 더 센 감속(스킬)이 걸려 있으면 건드리지 않는다. 자꾸 맞혀 센 감속의 시간을 늘리지 않게.
  const amt = role.slow ? role.slow.amt * (ENEMIES[e.kind].boss ? BOSS_CC : 1) : 0;
  if (role.slow && (!(e.slowUntil > s.time) || amt >= e.slowAmt)) {
    e.slowAmt = amt;
    e.slowUntil = Math.max(e.slowUntil, s.time + role.slow.time);
  }
  const vuln = role.vuln?.amt[grade] ?? 0;
  if (role.vuln && vuln > 0 && (!((e.vulnUntil ?? 0) > s.time) || vuln >= (e.vulnAmt ?? 0))) {
    e.vulnAmt = vuln;
    e.vulnUntil = s.time + role.vuln.time;
  }
}

const STEP = 1 / 30;

/** 전투를 dt초만큼 진행한다. 큰 dt는 잘게 나눠 같은 결과가 나오게 한다. */
export function step(s: RunState, dt: number) {
  if (s.phase !== 'battle') return;
  let a = analyze(s);
  noteShapes(s, a);
  if (betrayal(s, a)) a = analyze(s);
  let team = attackers(s, a);
  // 유닛이 새로 생기면(우두머리 전리품, 그 전리품으로 생긴 신화) nextUid가 바뀐다. 그러면 진영을 다시 본다(신화의 재료가 계속 싸우지 않게).
  let made = s.nextUid;
  for (let left = dt; left > 1e-9 && s.phase === 'battle'; left -= STEP) {
    tick(s, Math.min(STEP, left), a, team);
    if (s.nextUid !== made) { made = s.nextUid; a = analyze(s); team = attackers(s, a); }
  }
  markClear(s);
}

function tick(s: RunState, dt: number, a: Analysis, team: Attacker[]) {
  s.time += dt;
  while (s.spawnIdx < s.spawns.length && s.spawns[s.spawnIdx].at <= s.time) {
    const sp = s.spawns[s.spawnIdx++];
    const wave = sp.wave ?? s.wave;
    const boss = !!ENEMIES[sp.kind].boss, risks = s.risks;
    const riskHp = risks ? (risks.includes('armor') ? RISK_ENEMY_HP : 1) * (boss && risks.includes('tyrant') ? RISK_BOSS_HP : 1) : 1;
    const hp = ENEMIES[sp.kind].hp * hpScale(wave, s.difficulty, s.chapter) * ENEMY_TIERS[sp.tier ?? 0].hp * (sp.hpx ?? 1) * riskHp;
    const spx = (sp.spx ?? 1) * (risks?.includes('march') ? RISK_SPEED : 1);
    s.enemies.push({
      eid: s.nextEid++, kind: sp.kind, d: -SPAWN_LEAD, nextHit: CASTLE_D, hp, maxHp: hp, hitAt: -1,
      stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0, wave, gold: sp.gold,
      ...(sp.tier ? { tier: sp.tier } : {}), ...(sp.cls ? { cls: sp.cls } : {}), ...(spx !== 1 ? { spx } : {}),
    });
  }
  if (s.boosts.length) s.boosts = s.boosts.filter(b => b.until > s.time);

  // 서 있는 관문 앞에서는 줄지어 멈춰 관문을 친다(앞에 온 적부터 앞자리). 기절한 적은 제자리에 서 있을 뿐 치지 않는다.
  const gateD = s.gate && s.gate.hp > 0 ? gateOf(s)?.d : undefined;
  let queued = 0, pound = 0;
  for (const e of s.enemies) {
    if (e.burnUntil > s.time) damage(s, e, e.burnDps * dt, false, e.burnBy);
    if (e.hp <= 0 || e.stunUntil > s.time) continue;
    const v = ENEMIES[e.kind].speed * ENEMY_TIERS[e.tier ?? 0].speed * (e.spx ?? 1) * (1 - (e.slowUntil > s.time ? e.slowAmt : 0));
    const before = e.d;
    e.d = e.charmUntil > s.time ? Math.max(-SPAWN_LEAD, e.d - v * CHARM_WALK * dt) : e.d + v * dt;
    if (gateD === undefined || e.d <= before) continue;
    const g = gateAhead(before, gateD);
    const hold = g - GATE_GAP - (queued % GATE_SLOTS) * GATE_QUEUE;
    if (g >= e.nextHit || e.d < hold) continue;
    e.d = Math.max(before, hold);
    queued++;
    pound += (ENEMIES[e.kind].boss ? BOSS_LEAK : ENEMY_TIERS[e.tier ?? 0].leak) * GATE_HIT;
  }
  if (pound > 0 && s.gate) {
    s.gate.hp = Math.max(0, s.gate.hp - pound * dt);
    s.gate.hitAt = s.time;
    if (s.gate.hp <= 0) s.notes.push(L(`${gateOf(s)?.name ?? '관문'}이 무너졌어요! 다음 웨이브에 다시 세워요`, `${gateOf(s)?.name ?? 'The gate'} has fallen! It will be rebuilt next wave`));
  }
  const pos: Pos = new Map(s.enemies.map(e => [e, pathPoint(e.d)]));
  const boosted = s.boosts.length ? boostMap(s) : null;

  for (const at of team) {
    const st = statsOf(at.unit, at.buff, boosted?.get(at.unit.uid));
    const awake = isAwake(s, at.unit.id);
    const ucx = at.c + 0.5, ucy = at.r + 0.5;
    // 스킬 대기는 사거리 안에 적이 있을 때만 흐른다(참고 게임과 같다).
    const engaged = s.enemies.some(e => { const p = pos.get(e)!; return e.hp > 0 && Math.hypot(p.x - ucx, p.y - ucy) <= st.range; });
    // 병사는 스킬이 없다. 춘추전국 시너지(haste)는 스킬과 특급 스킬의 대기를 함께 줄인다.
    // N번째 공격마다·맞힐 때 확률로 터지는 스킬은 아래 평타에서 다룬다.
    const trigger = isTroop(at.unit.id) ? null : skillTrigger(at.unit.id, awake);
    if (trigger?.kind === 'cd') {
      at.unit.sk ??= trigger.cd * 0.5;
      if (engaged) at.unit.sk -= dt;
      if (at.unit.sk <= 0 && castSkill(s, at, st, team, pos, skillOf(at.unit.id, awake))) at.unit.sk = trigger.cd * (1 - st.haste);
    }
    if (hasUlt(s, at.unit)) {
      const ult = ULTIMATES[at.unit.id];
      at.unit.ult ??= ult.cd * 0.5;
      if (engaged) at.unit.ult -= dt;
      if (at.unit.ult <= 0 && castSkill(s, at, st, team, pos, ult, true)) at.unit.ult = ult.cd * (1 - st.haste);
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
    // 성에 가장 가까운(다음 성문까지 남은 길이 가장 짧은) 적을 친다.
    const target = inRange.reduce((p, q) => (nearestCastle(q, p) < 0 ? q : p));
    const tp = pos.get(target)!;
    if (Math.abs(tp.x - cx) > 0.25) at.unit.face = tp.x < cx ? -1 : 1;
    at.unit.faceUp = Math.abs(tp.y - cy) > 0.25 && tp.y < cy;
    s.fx.push({ kind: 'shot', uid: at.unit.uid, role: def.role, r: at.r, c: at.c, tx: tp.x, ty: tp.y, at: s.time, crit, dmg: Math.round(shownHit(s, target, hitFor(s, target, dmg, st, def.role))) });
    const hits = [target];
    // 책사: 과녁 둘레의 적도 같은 피해로.
    if (role.splash) for (const e of s.enemies) { const p = pos.get(e)!; if (e !== target && e.hp > 0 && Math.hypot(p.x - tp.x, p.y - tp.y) <= role.splash) hits.push(e); }
    if (role.pierce) {
      // 창: 과녁 둘레 PIERCE_GAP칸 안의 적을 과녁에 가까운 순으로 pierce - 1명 더 꿰뚫는다(참고 게임과 같다).
      const near = s.enemies
        .map(e => ({ e, gap: Math.hypot(pos.get(e)!.x - tp.x, pos.get(e)!.y - tp.y) }))
        .filter(x => x.e !== target && x.e.hp > 0 && x.gap <= PIERCE_GAP)
        .sort((p, q) => p.gap - q.gap).slice(0, role.pierce - 1);
      for (const { e } of near) hits.push(e);
    }
    for (const e of hits) strike(s, e, hitFor(s, e, dmg, st, def.role), role, baseGrade(at.unit) as Grade, at.unit.id);
    // N번째 공격마다(춘추전국 시너지만큼 덜 세고), 맞힐 때 확률로(그만큼 자주) 터지는 스킬.
    // 공격 N번마다 터진 스킬의 자기 강화가 걸려 있는 동안은 공격 수를 세지 않는다(강화가 끝나야 다음을 센다).
    if (trigger?.kind === 'every') {
      const src = boostSrc(at.unit.uid, false);
      if (!s.boosts.some(b => b.uid === at.unit.uid && b.src === src)) at.unit.hits = (at.unit.hits ?? 0) + 1;
      if ((at.unit.hits ?? 0) >= Math.max(1, Math.round(trigger.n * (1 - st.haste))) && castSkill(s, at, st, team, pos, skillOf(at.unit.id, awake))) at.unit.hits = 0;
    } else if (trigger?.kind === 'chance' && rand(s) < Math.min(1, trigger.p / (1 - st.haste))) castSkill(s, at, st, team, pos, skillOf(at.unit.id, awake));
  }

  // 사건 기술: 켜진 사건마다 every초마다 펼친다. 「공격력」은 함께 선 장수들 공격력의 합(같은 장수가 여럿이면 가장 센 하나).
  // 펼친 장수는 맨 앞 구성원이고, 전공(불 피해도)은 함께 선 장수들이 나눈다. 병과 상성은 타지 않는다.
  // 꺼진 사건의 대기는 지운다. 다시 켜지면 처음처럼 절반에서 시작한다.
  s.techAt ??= {};
  for (const id of Object.keys(s.techAt)) if (!a.events.includes(id)) delete s.techAt[id];
  for (const id of a.events) {
    const ev = EVENTS.find(e => e.id === id)!;
    if (!ev.tech || !ev.every) continue;
    s.techAt[id] ??= s.time + ev.every * 0.5;
    if (s.time < s.techAt[id]) continue;
    const caster = team.find(t => t.unit.id === ev.members[0]) ?? team.find(t => ev.members.includes(t.unit.id));
    if (!caster) continue;
    const power = ev.members.reduce((sum, m) => sum + Math.max(0, ...team.filter(t => t.unit.id === m).map(t => statsOf(t.unit, t.buff).power)), 0);
    const share = ev.members.filter(m => team.some(t => t.unit.id === m));
    if (castSkill(s, caster, { ...statsOf(caster.unit, caster.buff), power, boss: 0 }, team, pos, ev.tech, false, { id, share })) {
      s.techAt[id] = s.time + ev.every;
      if (id === 'redcliff') s.fx.push({ kind: 'fire', at: s.time });
    }
  }

  for (const e of s.enemies) {
    // 한 바퀴 반(CASTLE_D) 걸어 성문에 닿은 적은 성으로 들어가 성 HP를 깎고 사라진다(참고 게임과 같다, 들고 온 금도 사라진다).
    // 마지막 웨이브의 맹획만은 쓰러뜨려야 평정이라 사라지지 않고 계속 돌며 바퀴마다 친다.
    if (e.hp > 0 && e.d >= e.nextHit) {
      const boss = !!ENEMIES[e.kind].boss;
      const leak = boss ? BOSS_LEAK : ENEMY_TIERS[e.tier ?? 0].leak;
      s.hp -= leak;
      s.stats.leaked += leak;
      const p = pathPoint(e.d);
      s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `-${leak}`, at: s.time, tone: 'leak' });
      if (boss && finalWave(s) && (e.wave ?? s.wave) >= s.waves) e.nextHit += LAP;
      else e.hp = 0;
    }
  }
  s.enemies = s.enemies.filter(e => e.hp > 0);
  // 스킬 이름표는 읽을 시간이 필요해 조금 더 오래 둔다.
  const life = (f: Fx) => (f.kind === 'skill' ? FX_SKILL_LIFE : 1);
  if (s.fx.length > 80 || (s.fx.length && s.time - s.fx[0].at > life(s.fx[0]))) s.fx = s.fx.filter(f => s.time - f.at < life(f));

  if (s.hp <= 0) { s.hp = 0; s.phase = 'lost'; return; }
  // 적이 다 나왔고 전장이 비면 ADVANCE_DELAY초 뒤에 넘어간다(마지막 웨이브는 바로 평정, HOLD_WAVE는 그때 시계를 건다).
  // 아니면 시계가 다 되는 대로 다음 웨이브가 겹쳐 온다(참고 게임처럼 앞 웨이브 적이 남아도 기다리지 않는다).
  const clear = s.spawnIdx >= s.spawns.length && s.enemies.length === 0;
  if (s.waveLeft === undefined) {
    if (clear && s.wave === HOLD_WAVE && !finalWave(s)) s.waveLeft = ADVANCE_DELAY;
    else if (clear) endWave(s, a);
    return;
  }
  if (clear) s.waveLeft = Math.min(s.waveLeft, ADVANCE_DELAY);
  s.waveLeft = Math.max(0, s.waveLeft - dt);
  if (s.waveLeft <= 0) endWave(s, a);
}

/** 판의 관문(그 장에 관문이 있을 때). */
export const gateOf = (s: Pick<RunState, 'chapter' | 'gate'>) => (s.gate ? CHAPTERS[s.chapter ?? 1].gate : undefined);
/** 그 판의 강(3장 장강). */
export const riverOf = (s: Pick<RunState, 'chapter'>) => CHAPTERS[s.chapter ?? 1].river;
/** 걸은 거리 d의 적이 강 위(배)에 있나. 바퀴마다 같은 구간(성을 치고도 계속 도는 마지막 우두머리도 바퀴마다 강을 건넌다). */
export const onRiver = (river: RiverDef | undefined, d: number) => !!river && d >= 0 && d % LAP >= river.from && d % LAP <= river.to;
/** 배 위의 적이 검병·창병에게 받는 피해 배수(RIVER_MELEE). */
const riverMelee = (s: RunState, e: Enemy, role: Role) => ((role === 'sword' || role === 'spear') && onRiver(riverOf(s), e.d) ? RIVER_MELEE : 1);
/** 길 위 거리 d보다 앞(같은 자리는 지난 것으로 친다)에 있는 첫 관문 자리. 관문은 바퀴마다 같은 자리라 gd + LAP × n. */
export const gateAhead = (d: number, gd: number) => gd + LAP * Math.max(0, Math.ceil((d - gd + 1e-9) / LAP));

/** 협천자(조조·곽가)가 서 있으면 웨이브를 넘길 때마다 받는 금. */
export const EMPEROR_GOLD = 3;

/**
 * CLEAR_WAVE를 처음 넘기면 클리어로 적고 알린다.
 * 추가 웨이브(평정 뒤)에서는 알리지 않는다: 이 칸이 없던 옛 저장본의 평정 판을 이어도 장각까지 싸우라는 말이 뜨지 않게.
 */
function markClear(s: RunState) {
  if (s.cleared || s.waves < CLEAR_WAVE || clearedOf(s) < CLEAR_WAVE) return;
  s.cleared = true;
  if (!s.endless) s.notes.push(L(`${CLEAR_WAVE}웨이브 돌파! 클리어로 기록돼요. ${s.waves}웨이브 맹획까지 이어서 싸워요`, `Past wave ${CLEAR_WAVE}! This counts as a clear. Fight on to Meng Huo at wave ${s.waves}`));
}

/** 웨이브를 마친다. 마지막 웨이브를 다 쓰러뜨렸으면 평정, 아니면 곧바로 다음 웨이브(남은 적은 그대로 겹친다). */
function endWave(s: RunState, a: Analysis) {
  if (finalWave(s)) { s.phase = 'won'; return; }
  nextWave(s, a);
}

function nextWave(s: RunState, a: Analysis) {
  if (a.events.includes('emperor')) { s.gold += EMPEROR_GOLD; s.notes.push(L(`협천자 금 +${EMPEROR_GOLD}`, `Emperor in Hand: gold +${EMPEROR_GOLD}`)); }
  const synGold = synergyGold(a.goldChance);
  if (synGold > 0) { s.gold += synGold; s.notes.push(L(`군웅 금 +${synGold}`, `Warlords: gold +${synGold}`)); }
  s.wave++;
  s.phase = 'battle';
  openWave(s);
}

/** 평정한 판을 추가 웨이브로 잇는다. 적은 계속 단단해져 언젠가는 성이 뚫린다. 이었으면 true. */
export function continueEndless(s: RunState): boolean {
  if (s.phase !== 'won') return false;
  s.endless = true;
  nextWave(s, analyze(s));
  return true;
}

/**
 * 넘긴 웨이브: 끝난 웨이브 가운데 적이 다 나온 것까지. 앞당겨 불러 끝냈어도 아직 다 나오지 않은 웨이브는 세지 않는다
 * (웨이브를 불러 놓기만 하고 넘긴 것으로 치지 않게).
 */
export const clearedOf = (s: RunState) => (s.phase === 'won' ? s.waves : Math.min(s.wave, lowestPending(s)) - 1);
/** 평정한 뒤 넘긴 추가 웨이브 수. */
export const extraOf = (s: RunState) => Math.max(0, clearedOf(s) - s.waves);

/** 기록에 남기는 점수: 넘긴 웨이브가 기본, 평정하면 남은 성 HP를 더한다. 어려움은 배로 쳐 주고, 위험 조건은 켠 만큼 더 쳐 준다. */
export function scoreOf(s: RunState) {
  const base = clearedOf(s) * 100 + s.stats.kills + (s.phase === 'won' ? Math.round((s.hp / s.maxHp) * CASTLE_SCORE) : 0);
  return Math.round(base * DIFFICULTIES[s.difficulty].score * riskScore(s.risks));
}
