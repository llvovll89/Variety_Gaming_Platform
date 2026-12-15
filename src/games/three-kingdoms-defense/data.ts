/** 삼국 넷(위·촉·오·군웅)과 고금의 넷(춘추전국·초한·서방·전설). */
export type Faction = 'wei' | 'shu' | 'wu' | 'qun' | 'zhou' | 'chu' | 'west' | 'legend';
export type Role = 'sword' | 'spear' | 'cavalry' | 'archer' | 'strategist';

/** 진지(필드) 7×5. 참고 게임과 같다(2026-12-08, 참고 게임 맞추기 3단계. 예전 8×8). */
export const ROWS = 5;
export const COLS = 7;
/** 대기열 칸. 참고작 병영과 같다. */
export const BENCH = 9;
/** 격자에 함께 설 수 있는 유닛 수. 진지 칸 수와 같은 35명. */
export const FIELD_MAX = ROWS * COLS;
/** 길에 붙은 가장자리 칸(20칸). 근접 병과(검·창)는 여기에만 선다. */
export const isEdge = (r: number, c: number) => r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1;
/**
 * 순환로: 진지를 한 겹으로 감는 길(9×7 타일 고리, 격자에서 반 칸 밖 -0.5·COLS+0.5 위를 지난다). 참고 게임과 같다.
 * 적은 오른쪽 변 가운데로 들어와 위로 꺾어 돌고(위 → 왼쪽 → 아래 → 오른쪽), 한 바퀴 하고 반을 더 돌아
 * 왼쪽 변 가운데 성문으로 빠져 성 HP를 깎고 사라진다(CASTLE_D = 42칸).
 * 참고 게임(왼쪽 가운데로 들어와 1.5바퀴 뒤 오른쪽 가운데로 빠진다)을 좌우로 뒤집은 모양이다. 우리 성이 왼쪽에 있어서다(2026-12-08).
 * 마지막 웨이브의 장각만은 사라지지 않고 한 바퀴(LAP)마다 다시 성을 친다.
 * 예전: 3단계에서는 왼쪽 위 모퉁이로 들어와 두 바퀴째 성문(53칸), 그 전에는 8×8 진지를 두 겹 고리(한 순환 80칸)가 감쌌다.
 */
const WAYPOINTS: readonly (readonly [number, number])[] = [
  [COLS + 0.5, ROWS / 2], [COLS + 0.5, -0.5], [-0.5, -0.5], [-0.5, ROWS + 0.5], [COLS + 0.5, ROWS + 0.5], [COLS + 0.5, ROWS / 2],
];
const SEGMENTS = WAYPOINTS.slice(1).map((to, i) => {
  const from = WAYPOINTS[i];
  return { from, to, len: Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]) };
});
/** 고리 한 바퀴(28칸). */
export const LAP = SEGMENTS.reduce((sum, seg) => sum + seg.len, 0);
/** 성문 앞: 들어온 오른쪽 가운데의 맞은편(왼쪽 가운데)이라, 한 바퀴 하고 반 바퀴(42칸). 참고 게임의 진지 안 길과 같다. */
export const CASTLE_D = LAP * 1.5;
/** 적은 오른쪽 황건 진영에서 이만큼 걸어 들어와 순환로에 들어선다(거리 -SPAWN_LEAD에서 태어난다, 참고 게임과 같다). */
export const SPAWN_LEAD = 2.5;

/** 순환로 위 거리 d의 좌표(칸 단위, 격자 왼쪽 위가 0,0). 음수 d는 진영에서 오른쪽 가운데로 들어오는 길. */
export function pathPoint(d: number): { x: number; y: number } {
  const [x0, y0] = WAYPOINTS[0];
  if (d < 0) return { x: x0 - d, y: y0 };
  let k = d % LAP;
  for (const seg of SEGMENTS) {
    if (k < seg.len) return { x: seg.from[0] + Math.sign(seg.to[0] - seg.from[0]) * k, y: seg.from[1] + Math.sign(seg.to[1] - seg.from[1]) * k };
    k -= seg.len;
  }
  return { x: x0, y: y0 };
}

/** 길이 지나는 타일(격자 좌표의 정수 칸, 진지 왼쪽 위 칸이 0,0). 진영에서 들어오는 길은 빠져 있다. */
export const PATH_TILES: readonly { x: number; y: number }[] = (() => {
  const seen = new Map<string, { x: number; y: number }>();
  for (let d = 0; d < LAP; d += 0.5) {
    const p = pathPoint(d), x = Math.floor(p.x), y = Math.floor(p.y);
    seen.set(`${x},${y}`, { x, y });
  }
  return [...seen.values()];
})();

export const FACTIONS: Record<Faction, { name: string; color: string }> = {
  wei: { name: '위', color: '#3a6fc4' },
  shu: { name: '촉', color: '#3f9b4f' },
  wu: { name: '오', color: '#c9433a' },
  qun: { name: '군웅', color: '#8a5cc2' },
  zhou: { name: '춘추전국', color: '#2a9a96' },
  chu: { name: '초한', color: '#d9822b' },
  west: { name: '서방', color: '#8c97a8' },
  legend: { name: '전설', color: '#c23f86' },
};

/** 삼국 넷과 다른 시대 넷. 모든 판에 여덟 세력 80명이 다 나온다. */
export const THREE_KINGDOMS: readonly Faction[] = ['wei', 'shu', 'wu', 'qun'];
export const ANCIENTS: readonly Faction[] = ['zhou', 'chu', 'west', 'legend'];
export const ALL_FACTIONS: readonly Faction[] = [...THREE_KINGDOMS, ...ANCIENTS];

/**
 * 병과 다섯(2026-12-08, 참고 게임 맞추기 2단계). 참고 게임과 같은 쿨다운·사거리·피해 계수·특수다.
 * 사거리는 칸 가운데에서 적까지 잰 칸 수. 검·창은 근접이라 길에 붙은 가장자리 칸에만 선다(3단계, engine `canStand`).
 *  - 검: 짧고 빠르게 세게 벤다. 한 대 피해가 가장 크다.
 *  - 창: 느리지만 과녁 둘레(PIERCE_GAP칸 안)에서 가장 가까운 적 하나를 함께 꿰뚫는다(pierce 2 = 과녁까지 둘, 참고 게임과 같다).
 *  - 기병: 아주 빠르게 여러 번 치고, 가장자리에서 길을 따라 두 칸 옆까지 닿는다.
 *  - 궁: 가장 멀리 닿는다.
 *  - 책략: 한 대는 약하지만 과녁 둘레(splash)를 함께 치고, 맞은 적을 느리게 하며(slow), 받는 피해를 늘린다(vuln, 등급별).
 * 예전 여덟 병종(창병·기병·궁병·책사·궁기병·호표기·공성병·노병)은 이 다섯으로 합쳤다.
 */
export interface RoleDef {
  name: string; range: number;
  /** 공격 쿨다운(초). 장수마다 따로 두지 않고 병과가 정한다. */
  cd: number;
  /** 피해 계수(1초에 넣는 피해의 비율, 참고 게임의 계수 × 보정). 한 대 피해 = 공격력 × coef × cd. */
  coef: number;
  /** 근접 병과. 길에 붙은 가장자리 칸에만 선다(engine `canStand`). */
  melee: boolean;
  /** 과녁 둘레 이 칸 안의 적도 같은 피해로 친다. */
  splash?: number;
  /** 한 번에 꿰뚫는 적 수(과녁 포함, 같은 피해). 과녁 둘레에서 가까운 적부터 더한다. */
  pierce?: number;
  /** 맞은 적을 이 비율만큼 time초 동안 느리게(우두머리는 BOSS_CC만큼만). */
  slow?: { amt: number; time: number };
  /** 맞은 적이 time초 동안 받는 피해 +amt[등급]. */
  vuln?: { amt: readonly number[]; time: number };
}
export const ROLES: Record<Role, RoleDef> = {
  sword: { name: '검병', range: 1.5, cd: 0.6, coef: 1.5 * 1.9, melee: true },
  spear: { name: '창병', range: 1.8, cd: 1.2, coef: 1.35 * 0.8, melee: true, pierce: 2 },
  cavalry: { name: '기병', range: 2.5, cd: 0.4, coef: 1.2 * 0.72, melee: false },
  archer: { name: '궁병', range: 3.8, cd: 1.0, coef: 1.0 * 1.4, melee: false },
  strategist: {
    name: '책사', range: 3.0, cd: 1.5, coef: 0.6 * 0.6, melee: false, splash: 0.9,
    slow: { amt: 0.3, time: 1.5 }, vuln: { amt: [0, 0, 0.1, 0.15, 0.2, 0.25, 0.25], time: 3 },
  },
};
/** 병과 순서. 상성은 이 고리를 따라 돈다(검 → 창 → 기병 → 궁 → 책략 → 검). */
export const ROLE_CYCLE: readonly Role[] = ['sword', 'spear', 'cavalry', 'archer', 'strategist'];
/** 우두머리에게 감속·기절이 통하는 비율(참고 게임과 같다). */
export const BOSS_CC = 0.3;
/** 공격력이 따르는 능력치. 책사는 지력, 나머지는 무력. */
export const keyStatOf = (role: Role): 'might' | 'wit' => (role === 'strategist' ? 'wit' : 'might');

/**
 * 등급. 뽑기와 합성으로 오른다. 일반·숙련·정예는 이름 없는 병사(병종만 있다), 희귀·전설·고대는 이름 있는 장수다.
 * 장수는 등급이 정해져 있다: 세력마다 고대 1 · 전설 3 · 희귀 6명(모두 희귀 48, 전설 24, 고대 8). 그 세력에서 이름난 순서로 나눴다. 병사는 같은 병종이 세 등급을 오간다.
 */
export type Grade = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const GRADES: readonly { name: string; color: string }[] = [
  { name: '일반', color: '#c9c0ae' },
  { name: '숙련', color: '#7fd06a' },
  { name: '정예', color: '#62a8f0' },
  { name: '희귀', color: '#b98af0' },
  { name: '전설', color: '#f0a63a' },
  { name: '고대', color: '#ff6a4a' },
  { name: '신화', color: '#ff7ae0' },
];
/** 합성으로 오를 수 있는 가장 높은 등급(고대). 신화는 등급 합성이 아니라 같은 장수 셋이 모여야 된다(MYTH_GRADE). */
export const MAX_GRADE = 5;
/**
 * 신화(★7, 2026-12-11 사용자: 「동일한 장수 3명이면 그 장수가 7성 신화로」): 같은 장수 MYTH_COUNT명이 모이면(잠근 유닛 빼고) 저절로 하나가 된다.
 * 희귀·전설·고대 장수 모두 된다. 힘은 제 등급을 따른다: 공격력은 제 등급의 MYTH_ATK배, 사거리 ×MYTH_RANGE, 나머지(공격 속도·강화 묶음·각성)는 제 등급 그대로.
 * 특급 스킬은 신화면 등급과 상관없이 열린다. 예전에는 고대 장수 넷만 신화가 됐다(고대 신화의 힘은 그때와 같다).
 */
export const MYTH_GRADE = 6;
export const MYTH_COUNT = 3;
export const MYTH_ATK = 4;
export const MYTH_RANGE = 1.3;
/** 이 등급부터 이름 있는 장수(스킬·시너지 세력·사건·각성이 있다). */
export const GENERAL_GRADE = 3;
/**
 * 등급 공격력 사다리(참고 게임과 같다): 1000 · 3000 · 9000 · 27000 · 81000 · 324000을 일반 = 1로.
 * 한 대 피해에는 등급 속도 보정(GRADE_SPEED)도 곱하고, 일반~전설은 공격 속도가 1.14배(GRADE_HASTE)다.
 */
export const GRADE_ATK = [1, 3, 9, 27, 81, 324, 1296] as const;
export const GRADE_SPEED = [1.3, 1.3, 1.3, 1.04, 1.04, 0.88, 0.88] as const;
export const GRADE_HASTE = [1.14, 1.14, 1.14, 1.14, 1.14, 1, 1] as const;
/** 등급이 1초 피해에 곱하는 배수(일반 = 1). 위 셋을 곱한 값이라 대략 세 배씩 오른다: 1 · 3 · 9 · 21.6 · 64.8 · 192. */
export const GRADE_MULT = GRADE_ATK.map((a, g) => (a * GRADE_SPEED[g] * GRADE_HASTE[g]) / (GRADE_SPEED[0] * GRADE_HASTE[0]));
/** 등급에 따른 스킬 재사용 대기 배수(장수만). */
export const GRADE_CD_MULT = [1, 1, 1, 1, 0.85, 0.7, 0.7] as const;
/** 등급을 그림의 ★ 차림으로: 병사는 ★1~3(망토·금 허리띠가 붙는다), 장수는 ★3~5(금 견갑·금빛 갑주). */
/** 힘을 재는 등급: 신화는 그 장수의 제 등급, 나머지는 지금 등급. */
export const baseGrade = (unit: { id: string; grade: number }) => (unit.grade === MYTH_GRADE ? UNIT_BY_ID[unit.id].grade : unit.grade);
export const lookStar = (grade: number) => (grade < GENERAL_GRADE ? grade + 1 : Math.min(grade, MAX_GRADE));

/**
 * 무력(might)·지력(wit)은 정사·연의·전승에서 그 인물이 얼마나 이름났는지를 1~100으로 매긴 값이다(이 게임의 어림값).
 * 병과가 쓰는 능력치(keyStatOf)가 그 장수의 배율이 된다(statPower). 병사는 세력이 없고(faction null) 등급이 유닛마다 다르다(grade는 바탕 0).
 * atk는 등급을 곱하기 전 한 대 피해, interval은 병과 쿨다운이다.
 */
export interface UnitDef { id: string; name: string; faction: Faction | null; role: Role; grade: Grade; atk: number; interval: number; might: number; wit: number }

/** 공격력 바탕(일반 등급·배율 1인 공격력). 적 체력과 함께 봇 승률로 맞춘다. */
export const ATK_UNIT = 5;
/** 스킬 피해의 바탕은 병과 계수 없이 공격력이다(「공격력 N배」). 예전 한 대 피해와 비슷한 크기로 맞춘 배수. */
export const SKILL_UNIT = 2.4;
/** 무력·지력이 힘이 되는 비율: 100이면 1, 80이면 0.84, 60이면 0.71. 이름값이 세지만 등급을 뒤집지는 못한다. */
export const statPower = (stat: number) => 0.55 + 0.45 * (stat / 100) ** 2;
/** 병종이 쓰는 능력치의 값(keyStatOf). */
export const keyStat = (def: Pick<UnitDef, 'role' | 'might' | 'wit'>) => def[keyStatOf(def.role)];
/** 등급 배수를 곱하기 전 한 대 피해. */
export const atkOf = (role: Role, stat: number) => Math.round(ATK_UNIT * ROLES[role].coef * ROLES[role].cd * statPower(stat) * 100) / 100;

const u = (id: string, name: string, faction: Faction, role: Role, grade: Grade, might: number, wit: number): UnitDef =>
  ({ id, name, faction, role, grade, interval: ROLES[role].cd, might, wit, atk: atkOf(role, keyStat({ role, might, wit })) });

/** 병사의 능력치(무력·지력 60). */
const TROOP_STAT = 60;
const troop = (role: Role, name: string): UnitDef =>
  ({ id: `troop-${role}`, name, faction: null, role, grade: 0, interval: ROLES[role].cd, might: TROOP_STAT, wit: TROOP_STAT, atk: atkOf(role, TROOP_STAT) });
/** 이름 없는 병사(일반·숙련·정예). 병과마다 하나이고 등급은 유닛이 가진다. */
export const TROOPS: Record<Role, UnitDef> = {
  sword: troop('sword', '검병'),
  spear: troop('spear', '창병'),
  cavalry: troop('cavalry', '기병'),
  archer: troop('archer', '궁병'),
  strategist: troop('strategist', '책사'),
};
export const isTroop = (id: string) => id.startsWith('troop-');

export const UNITS: UnitDef[] = [
  // 위
  u('xuchu', '허저', 'wei', 'sword', 3, 96, 36),
  u('xiahouyuan', '하후연', 'wei', 'archer', 3, 90, 60),
  u('xiahoudun', '하후돈', 'wei', 'cavalry', 4, 92, 58),
  u('guojia', '곽가', 'wei', 'strategist', 3, 15, 98),
  u('zhangliao', '장료', 'wei', 'cavalry', 4, 93, 78),
  u('dianwei', '전위', 'wei', 'sword', 3, 95, 35),
  u('caocao', '조조', 'wei', 'strategist', 5, 72, 91),
  u('simayi', '사마의', 'wei', 'strategist', 4, 63, 99),
  u('xuhuang', '서황', 'wei', 'cavalry', 3, 90, 72),
  u('zhanghe', '장합', 'wei', 'spear', 3, 89, 75),
  // 촉
  u('liubei', '유비', 'shu', 'sword', 3, 75, 76),
  u('zhangfei', '장비', 'shu', 'spear', 4, 98, 30),
  u('huangzhong', '황충', 'shu', 'archer', 3, 93, 60),
  u('guanyu', '관우', 'shu', 'cavalry', 4, 97, 75),
  u('zhaoyun', '조운', 'shu', 'spear', 4, 96, 76),
  u('machao', '마초', 'shu', 'spear', 3, 97, 50),
  u('zhugeliang', '제갈량', 'shu', 'strategist', 5, 38, 100),
  u('weiyan', '위연', 'shu', 'cavalry', 3, 91, 55),
  u('jiangwei', '강유', 'shu', 'spear', 3, 89, 90),
  u('pangtong', '방통', 'shu', 'strategist', 3, 30, 97),
  // 오
  u('huanggai', '황개', 'wu', 'sword', 3, 83, 68),
  u('taishici', '태사자', 'wu', 'archer', 3, 93, 66),
  u('ganning', '감녕', 'wu', 'cavalry', 3, 94, 70),
  u('sunshangxiang', '손상향', 'wu', 'archer', 3, 84, 62),
  u('zhouyu', '주유', 'wu', 'strategist', 5, 70, 96),
  u('luxun', '육손', 'wu', 'strategist', 4, 60, 96),
  u('sunce', '손책', 'wu', 'spear', 4, 92, 74),
  u('sunquan', '손권', 'wu', 'archer', 3, 72, 82),
  u('sunjian', '손견', 'wu', 'sword', 3, 91, 70),
  u('lvmeng', '여몽', 'wu', 'spear', 4, 84, 90),
  // 군웅
  u('huaxiong', '화웅', 'qun', 'sword', 3, 90, 40),
  u('yuanshao', '원소', 'qun', 'archer', 4, 69, 70),
  u('dongzhuo', '동탁', 'qun', 'sword', 4, 86, 65),
  u('diaochan', '초선', 'qun', 'strategist', 4, 26, 80),
  u('yanliang', '안량', 'qun', 'cavalry', 3, 93, 40),
  u('gongsunzan', '공손찬', 'qun', 'cavalry', 3, 82, 62),
  u('lubu', '여포', 'qun', 'cavalry', 5, 100, 26),
  u('chengong', '진궁', 'qun', 'strategist', 3, 52, 91),
  u('gaoshun', '고순', 'qun', 'spear', 3, 87, 60),
  u('wenchou', '문추', 'qun', 'spear', 3, 93, 30),
  // 남만(2026-12-11): 적 우두머리로도 나온다. 맹획은 일곱 번 잡힌 끝에 귀순한 인물이라 양쪽에 다 둔다.
  u('menghuo', '맹획', 'qun', 'sword', 4, 91, 45),
  u('zhurong', '축융', 'qun', 'spear', 3, 86, 58),
  u('wutugu', '올돌골', 'qun', 'sword', 3, 92, 22),
  // 춘추전국
  u('lianpo', '염파', 'zhou', 'spear', 3, 88, 70),
  u('yangyouji', '양유기', 'zhou', 'archer', 3, 90, 50),
  u('jingke', '형가', 'zhou', 'sword', 4, 80, 62),
  u('wuqi', '오기', 'zhou', 'cavalry', 4, 85, 90),
  u('baiqi', '백기', 'zhou', 'cavalry', 4, 95, 88),
  u('limu', '이목', 'zhou', 'archer', 3, 86, 88),
  u('sunwu', '손무', 'zhou', 'strategist', 5, 60, 100),
  u('sunbin', '손빈', 'zhou', 'strategist', 3, 40, 97),
  u('wangjian', '왕전', 'zhou', 'spear', 3, 88, 90),
  u('wuzixu', '오자서', 'zhou', 'sword', 3, 86, 92),
  // 초한
  u('fankuai', '번쾌', 'chu', 'sword', 3, 94, 40),
  u('liubang', '유방', 'chu', 'archer', 4, 70, 75),
  u('yuji', '우희', 'chu', 'sword', 3, 40, 78),
  u('yingbu', '영포', 'chu', 'cavalry', 3, 92, 55),
  u('hanxin', '한신', 'chu', 'strategist', 4, 80, 99),
  u('fanzeng', '범증', 'chu', 'strategist', 3, 30, 92),
  u('xiangyu', '항우', 'chu', 'cavalry', 5, 100, 62),
  u('zifang', '장자방', 'chu', 'strategist', 4, 32, 99),
  u('jibu', '계포', 'chu', 'spear', 3, 86, 62),
  u('pengyue', '팽월', 'chu', 'archer', 3, 84, 70),
  // 서방
  u('leonidas', '레오니다스', 'west', 'spear', 3, 93, 70),
  u('odysseus', '오디세우스', 'west', 'archer', 3, 85, 96),
  u('cleopatra', '클레오파트라', 'west', 'strategist', 3, 30, 94),
  u('hannibal', '한니발', 'west', 'spear', 4, 86, 97),
  u('caesar', '카이사르', 'west', 'strategist', 4, 82, 97),
  u('achilles', '아킬레우스', 'west', 'spear', 4, 99, 55),
  u('alexander', '알렉산더', 'west', 'cavalry', 5, 95, 92),
  u('hector', '헥토르', 'west', 'spear', 3, 96, 72),
  u('scipio', '스키피오', 'west', 'sword', 3, 88, 95),
  u('archimedes', '아르키메데스', 'west', 'strategist', 3, 15, 100),
  // 전설
  u('robinhood', '로빈 후드', 'legend', 'archer', 3, 88, 70),
  u('jack', '잭 더 리퍼', 'legend', 'sword', 3, 78, 88),
  u('joan', '잔 다르크', 'legend', 'strategist', 4, 70, 82),
  u('attila', '아틸라', 'legend', 'cavalry', 3, 92, 72),
  u('arthur', '아서 왕', 'legend', 'sword', 4, 94, 80),
  u('williamtell', '윌리엄 텔', 'legend', 'archer', 3, 84, 70),
  u('genghis', '칭기즈 칸', 'legend', 'cavalry', 5, 90, 92),
  u('napoleon', '나폴레옹', 'legend', 'strategist', 4, 75, 98),
  u('saladin', '살라딘', 'legend', 'sword', 3, 88, 88),
  u('richard', '사자심왕 리처드', 'legend', 'sword', 3, 95, 62),
];
/** 장수와 병사 모두. */
export const UNIT_BY_ID = Object.fromEntries([...UNITS, ...Object.values(TROOPS)].map(def => [def.id, def])) as Record<string, UnitDef>;
/** 등급별 장수(희귀·전설·고대). */
export const generalsOf = (grade: number) => UNITS.filter(def => def.grade === grade);
/** 병사는 세력이 없어 흙빛 테를 두른다. */
export const TROOP_COLOR = '#a08a62';
export const unitColor = (id: string) => { const f = UNIT_BY_ID[id].faction; return f ? FACTIONS[f].color : TROOP_COLOR; };

/** 장수 소개: [어느 시대·나라의 누구, 그 사람을 떠올리게 하는 한 줄]. 툴팁과 장수 정보 창에 나온다. */
export const BIOS: Record<string, readonly [string, string]> = {
  xuchu: ['삼국지 위나라 장수', '조조를 곁에서 지킨 호위대장. 마초와 웃통을 벗고 맞붙은 「호치」'],
  xiahouyuan: ['삼국지 위나라 장수', '사흘에 오백 리, 엿새에 천 리를 달린 급습의 명수'],
  xiahoudun: ['삼국지 위나라 장수', '화살 맞은 눈알을 "부모가 주신 것"이라며 삼킨 애꾸눈 맹장'],
  guojia: ['삼국지 위나라 책사', '조조가 가장 아낀 귀재. 원소를 이길 열 가지 까닭을 꼽았다'],
  zhangliao: ['삼국지 위나라 장수', '합비에서 팔백 기로 손권의 대군을 흔든 맹장. 그 이름에 우는 아이도 그쳤다'],
  dianwei: ['삼국지 위나라 장수', '여든 근 쇠극 두 자루를 휘두른 조조의 호위. 완성에서 문을 막고 선 채 숨을 거뒀다'],
  caocao: ['삼국지 위나라의 주인', '「치세의 능신, 난세의 간웅」. 북방을 평정한 난세의 패자'],
  simayi: ['삼국지 위나라 책사', '제갈량의 북벌을 끝내 버텨 낸 맞수. 그 손자가 삼국을 하나로 묶었다'],
  xuhuang: ['삼국지 위나라 장수', '큰 도끼를 든 명장. 번성 포위를 풀며 관우의 진 깊숙이 곧장 들어갔다'],
  zhanghe: ['삼국지 위나라 장수', '형세에 따라 진을 바꾸는 데 능해 제갈량도 꺼린 오자양장의 하나'],
  liubei: ['삼국지 촉나라의 주인', '돗자리 장수에서 황제가 된 인덕의 군주. 도원에서 관우·장비와 형제를 맺었다'],
  zhangfei: ['삼국지 촉나라 장수', '장판교에서 홀로 호통쳐 조조의 대군을 멈춰 세운 맹장'],
  huangzhong: ['삼국지 촉나라 장수', '예순 넘어 정군산에서 하후연을 벤 백발의 명궁'],
  guanyu: ['삼국지 촉나라 장수', '청룡언월도와 적토마의 무신. 다섯 관문을 지나며 여섯 장수를 베었다'],
  zhaoyun: ['삼국지 촉나라 장수', '장판파에서 아두를 품고 조조군 한가운데를 휘저은 상산의 조자룡'],
  machao: ['삼국지 촉나라 장수', '동관에서 조조가 수염을 자르고 전포를 버리고 달아나게 한 서량의 「금마초」'],
  zhugeliang: ['삼국지 촉나라 승상', '삼고초려 끝에 나선 와룡. 천하삼분지계와 적벽의 동남풍'],
  weiyan: ['삼국지 촉나라 장수', '한중을 지킨 맹장. 자오곡으로 장안을 치자는 대담한 계책을 냈다'],
  jiangwei: ['삼국지 촉나라 장수', '제갈량이 「기린아」라 부르며 뒤를 맡긴 장수. 아홉 번 북벌에 나섰다'],
  pangtong: ['삼국지 촉나라 책사', '「와룡과 봉추 가운데 하나만 얻어도 천하를 얻는다」의 봉추'],
  huanggai: ['삼국지 오나라 장수', '고육지계로 매를 맞고 거짓 항복해 적벽에 불을 지른 노장'],
  taishici: ['삼국지 오나라 장수', '손책과 일대일로 맞붙었던 명궁. 신의로 이름난 장수'],
  ganning: ['삼국지 오나라 장수', '방울 소리로 이름난 강적 출신. 백 기로 조조의 진영을 밤에 휘저었다'],
  sunshangxiang: ['삼국지 오나라 공주', '손권의 누이이자 유비의 부인. 시녀들까지 칼을 찬 무예의 공주'],
  zhouyu: ['삼국지 오나라 도독', '적벽에서 화공으로 조조의 대군을 불태운 미주랑'],
  luxun: ['삼국지 오나라 도독', '백면서생이라 얕보였으나 이릉에서 칠백 리 진영을 불태워 유비를 꺾었다'],
  sunce: ['삼국지 오나라 장수', '스무 살 남짓에 강동을 평정한 「소패왕」'],
  sunquan: ['삼국지 오나라의 주인', '푸른 눈에 붉은 수염의 군주. 조조가 「아들을 낳으려면 손권 같아야」라 했다'],
  sunjian: ['삼국지 오나라의 기틀', '「강동의 범」. 낙양에 가장 먼저 들어가 전국옥새를 건졌다'],
  lvmeng: ['삼국지 오나라 도독', '글을 몰라 놀림받다 공부해 「괄목상대」를 남겼다. 흰옷으로 강을 건너 형주를 빼앗았다'],
  huaxiong: ['삼국지 군웅 · 동탁의 장수', '연합군 장수들을 잇달아 벤 맹장. 관우가 데운 술이 식기 전에 베였다'],
  yuanshao: ['삼국지 군웅', '사대에 걸쳐 삼공을 낸 명문가의 맹주. 관도에서 조조에게 졌다'],
  dongzhuo: ['삼국지 군웅', '어린 황제를 끼고 낙양을 쥔 폭군. 양아들 여포의 손에 죽었다'],
  diaochan: ['삼국지 군웅', '연환계로 동탁과 여포 사이를 갈라 놓은 경국지색'],
  yanliang: ['삼국지 군웅 · 원소의 장수', '원소군 으뜸 맹장. 백마에서 관우의 일격에 쓰러졌다'],
  gongsunzan: ['삼국지 군웅', '흰 말 탄 활 기병 「백마의종」을 이끌고 북방 오환을 떨게 한 장수'],
  lubu: ['삼국지 군웅', '「사람 중엔 여포, 말 중엔 적토」. 방천화극의 천하무쌍'],
  chengong: ['삼국지 군웅 · 여포의 책사', '조조를 버리고 여포를 도왔으나 계책이 쓰이지 않았다. 하비에서 죽음을 택했다'],
  gaoshun: ['삼국지 군웅 · 여포의 장수', '칠백 정예 「함진영」으로 맞서는 진마다 무너뜨린 청렴한 장수'],
  wenchou: ['삼국지 군웅 · 원소의 장수', '안량과 함께 하북의 두 기둥. 조운과 수십 합을 겨뤘다'],
  menghuo: ['삼국지 남만 · 남만왕', '제갈량에게 일곱 번 사로잡히고 일곱 번 풀려난 끝에 마음으로 따랐다'],
  zhurong: ['삼국지 남만 · 맹획의 아내', '불의 신 축융의 후예. 비도를 던져 촉의 장수 둘을 사로잡았다'],
  wutugu: ['삼국지 남만 · 오과국 왕', '기름 먹인 등나무 갑옷 「등갑」의 군사 삼만을 이끈 거인'],
  lianpo: ['전국시대 조나라 장수', '인상여에게 가시나무를 지고 사죄한 「문경지교」의 노장'],
  yangyouji: ['춘추시대 초나라 장수', '백 걸음 밖 버들잎을 맞힌 「백보천양」의 신궁'],
  jingke: ['전국시대 자객', '진왕을 찌르러 역수를 건넌 자객. "장사 한번 가면 돌아오지 않으리"'],
  wuqi: ['전국시대 위나라 장수', '병사의 종기를 입으로 빨아 준 명장. 「오자병법」을 남겼다'],
  baiqi: ['전국시대 진나라 장수', '장평에서 조나라 대군을 무너뜨려 「인도(사람 백정)」라 불린 장수'],
  limu: ['전국시대 조나라 장수', '북방에서 짐짓 약한 척하다 흉노 대군을 에워싸 무찌른 명장'],
  sunwu: ['춘추시대 오나라 병법가', '「지피지기면 백전불태」. 「손자병법」을 쓴 병법의 성인'],
  sunbin: ['전국시대 제나라 병법가', '다리를 잘리고도 마릉에서 방연을 꺾은 병법가. 「손빈병법」을 남겼다'],
  wangjian: ['전국시대 진나라 장수', '「초를 치려면 육십만」이라 버텨 끝내 초나라를 무너뜨린 노장'],
  wuzixu: ['춘추시대 오나라 장수', '하룻밤에 머리가 세었다는 복수의 화신. 오나라를 강국으로 키웠다'],
  fankuai: ['초한전쟁 한나라 장수', '개 잡던 백정 출신 맹장. 홍문연에 뛰어들어 유방을 구했다'],
  liubang: ['초한전쟁 한나라 고조', '시골 정장에서 항우를 꺾고 한나라를 연 황제'],
  yuji: ['초한전쟁 항우의 연인', '해하의 사면초가 속에서 항우와 마지막 노래를 나눈 우미인'],
  yingbu: ['초한전쟁 장수', '얼굴에 먹물 형벌을 받아 「경포」라 불린 맹장. 항우를 떠나 유방 편에 섰다'],
  hanxin: ['초한전쟁 한나라 대장군', '남의 가랑이 밑을 기었던 사내. 배수진으로 조나라를 꺾은 「국사무쌍」'],
  fanzeng: ['초한전쟁 항우의 책사', '항우가 「아부」라 받든 노책사. 홍문연에서 유방을 놓치자 옥두를 깨뜨렸다'],
  xiangyu: ['초한전쟁 서초패왕', '「힘은 산을 뽑고 기개는 세상을 덮는다」. 오추마를 탄 패왕'],
  zifang: ['초한전쟁 한나라 책사', '장막 안에서 천 리 밖 승부를 정한 한초삼걸. 이름은 장량, 자는 자방'],
  jibu: ['초한전쟁 초나라 장수', '「황금 백 근보다 계포의 한 번 승낙」. 약속을 목숨처럼 지킨 장수'],
  pengyue: ['초한전쟁 장수', '거야 호수의 어부 출신 유격대장. 항우의 군량길을 거듭 끊었다'],
  leonidas: ['고대 그리스 스파르타의 왕', '테르모필레에서 삼백 명으로 페르시아 대군을 막아 선 왕'],
  odysseus: ['고대 그리스 이타카의 왕', '트로이 목마를 꾸며 십 년 전쟁을 끝낸 꾀 많은 영웅'],
  cleopatra: ['고대 이집트의 마지막 여왕', '카이사르와 안토니우스를 사로잡은 나일의 여왕'],
  hannibal: ['고대 카르타고 장군', '코끼리를 끌고 알프스를 넘어 칸나이에서 로마군을 에워싼 명장'],
  caesar: ['고대 로마 장군', '「주사위는 던져졌다」. 루비콘을 건너 로마를 쥔 독재관'],
  achilles: ['고대 그리스 전설의 영웅', '트로이 성 앞에서 헥토르를 쓰러뜨린 발 빠른 용사. 약점은 발뒤꿈치 하나'],
  alexander: ['고대 마케도니아 왕', '서른 남짓에 그리스에서 인도 언저리까지 정복한 대왕'],
  hector: ['고대 그리스 전설 트로이의 왕자', '트로이 성문 앞을 끝까지 지킨 「투구가 빛나는」 영웅'],
  scipio: ['고대 로마 장군', '자마에서 한니발을 꺾고 「아프리카누스」라는 이름을 얻었다'],
  archimedes: ['고대 그리스 시라쿠사의 학자', '기계와 거울로 로마 함대를 막아 냈다는 「유레카」의 학자'],
  robinhood: ['영국 전설의 의적', '셔우드 숲의 명궁. 부자에게 빼앗아 가난한 이에게 나눴다'],
  jack: ['19세기 런던의 살인마', '안개 낀 화이트채플 골목의 정체 모를 살인자. 끝내 잡히지 않았다'],
  joan: ['백년전쟁 프랑스의 성녀', '신의 목소리를 듣고 오를레앙 포위를 푼 시골 소녀'],
  attila: ['5세기 훈족의 왕', '로마를 떨게 한 「신의 채찍」'],
  arthur: ['브리튼 전설의 왕', '바위에서 엑스칼리버를 뽑은 원탁의 기사들의 왕'],
  williamtell: ['스위스 전설의 명사수', '아들 머리 위의 사과를 화살 하나로 꿰뚫고 폭정에 맞선 사냥꾼'],
  genghis: ['몽골 제국의 칸', '초원의 부족을 하나로 묶어 세계 최대의 제국을 연 칸'],
  napoleon: ['19세기 프랑스의 황제', '포병 장교에서 황제가 된 전쟁의 천재. 아우스터리츠에서 연합군을 꺾었다'],
  saladin: ['12세기 아이유브 왕조의 술탄', '하틴에서 십자군을 꺾고 예루살렘을 되찾은 너그러운 술탄'],
  richard: ['12세기 잉글랜드의 왕', '「사자의 심장」이라 불린 십자군의 왕. 아르수프에서 살라딘과 맞섰다'],
};

/**
 * 장수 고유 스킬. 정사·연의의 일화에서 이름을 따고, 효과도 그 일화를 닮게 했다.
 * 전투 중 cd초마다 저절로 펼친다(닿는 적이 있을 때). 피해는 그 장수 공격력의 배수다.
 * 설명 문장은 describeSkill이 아래 수치에서 만든다(글과 수치가 어긋나지 않게).
 */
export interface SkillDef {
  name: string;
  hanja: string;
  /** 일화 한 줄. */
  lore: string;
  /** 재사용 대기(초). 전설·고대 장수는 짧다(GRADE_CD_MULT). */
  cd: number;
  /** 누구를 노리나: 사거리 안 / 자기 주변 반경 / 전장 전체. */
  area?: 'range' | 'near' | 'all';
  /** 사거리 안에서 고를 때: 가장 앞선 적 / 체력이 가장 많은 적 / 아무나(사거리 무시). */
  pick?: 'front' | 'strongest' | 'random';
  /** 고른 적 수(없으면 닿는 적 모두). */
  count?: number;
  /** area가 near일 때 반경(칸). */
  radius?: number;
  /** 고른 적 주변까지 같이 맞는 반경(칸). */
  splash?: number;
  dmg?: number;
  stun?: number;
  slow?: { amount: number; time: number };
  burn?: { dps: number; time: number };
  push?: number;
  charm?: number;
  /** 맞은 적이 받는 피해를 amount만큼 늘린다(time초). */
  vuln?: { amount: number; time: number };
  /** 체력이 이 비율 이하인 일반 적은 바로 쓰러진다. */
  execute?: number;
  self?: { atk?: number; speed?: number; crit?: number; range?: number; time: number };
  allies?: { atk?: number; speed?: number; crit?: number; time: number };
  heal?: number;
  gold?: number;
}

export const SKILLS: Record<string, SkillDef> = {
  // 위
  xuchu: { name: '나의전', hanja: '裸衣戰', lore: '갑옷을 벗어 던지고 마초와 맞붙었다.', cd: 10, self: { atk: 1, time: 4 } },
  xiahouyuan: { name: '삼일오백', hanja: '三日五百', lore: '사흘에 오백 리, 엿새에 천 리를 달린 급습의 명수.', cd: 10, self: { speed: 1, time: 4 } },
  xiahoudun: { name: '발시담정', hanja: '拔矢啖睛', lore: '눈에 박힌 화살을 뽑아 눈알째 삼키고 다시 싸웠다.', cd: 9, area: 'range', pick: 'strongest', count: 1, dmg: 4 },
  guojia: { name: '십승십패', hanja: '十勝十敗', lore: '원소가 질 열 가지와 조조가 이길 열 가지를 꿰뚫었다.', cd: 12, area: 'all', slow: { amount: 0.4, time: 3 } },
  zhangliao: { name: '위진소요진', hanja: '威震逍遙津', lore: '결사대 팔백으로 손권의 십만 대군을 흔들었다.', cd: 11, area: 'range', dmg: 2, stun: 1.2 },
  dianwei: { name: '완성 사수', hanja: '死守宛城', lore: '완성에서 홀로 문을 막아 조조가 달아날 시간을 벌었다.', cd: 10, area: 'near', radius: 2.2, dmg: 2, stun: 1 },
  caocao: { name: '망매지갈', hanja: '望梅止渴', lore: '앞에 매실 숲이 있다는 한마디로 목마른 군사를 일으켰다.', cd: 14, allies: { atk: 0.2, speed: 0.4, time: 5 } },
  simayi: { name: '견수불출', hanja: '堅守不出', lore: '제갈량이 여인의 옷을 보내 조롱해도 진지를 지키며 나가지 않았다.', cd: 13, area: 'all', slow: { amount: 0.4, time: 4 }, allies: { atk: 0.15, time: 5 } },
  xuhuang: { name: '장구직입', hanja: '長驅直入', lore: '번성 포위를 풀며 관우의 진 깊숙이 곧장 짓쳐 들어갔다.', cd: 10, area: 'range', pick: 'front', count: 1, splash: 2, dmg: 2.5, stun: 0.8 },
  zhanghe: { name: '교변', hanja: '巧變', lore: '지형과 형세에 따라 진을 바꾸는 데 능했다.', cd: 10, self: { atk: 0.5, range: 0.5, time: 5 } },
  // 촉
  liubei: { name: '휴민도강', hanja: '攜民渡江', lore: '쫓기면서도 따르는 백성을 버리지 않고 함께 강을 건넜다.', cd: 15, heal: 4 },
  zhangfei: { name: '장판교 일갈', hanja: '長坂一喝', lore: '다리 위에서 한 번 호통쳐 조조의 대군을 물렸다.', cd: 10, area: 'near', radius: 2.2, push: 1.5, stun: 1 },
  huangzhong: { name: '정군산', hanja: '定軍山', lore: '일흔 노장이 정군산에서 하후연을 베었다.', cd: 10, area: 'range', pick: 'strongest', count: 1, dmg: 5 },
  guanyu: { name: '수엄칠군', hanja: '水淹七軍', lore: '한수를 터뜨려 우금의 일곱 군을 물에 잠기게 했다.', cd: 12, area: 'range', pick: 'front', count: 1, splash: 2.5, dmg: 2.5, slow: { amount: 0.4, time: 3 } },
  zhaoyun: { name: '일신시담', hanja: '一身是膽', lore: '장판에서 홀로 아두를 품고 조조의 진을 뚫었다.', cd: 12, self: { speed: 1, range: 1, time: 5 } },
  machao: { name: '할수기포', hanja: '割鬚棄袍', lore: '쫓기던 조조가 수염을 자르고 전포를 버리고 달아났다.', cd: 11, area: 'range', pick: 'front', count: 2, dmg: 2.5, push: 1 },
  zhugeliang: { name: '팔진도', hanja: '八陣圖', lore: '돌을 쌓은 진법에 육손의 대군이 길을 잃었다.', cd: 15, area: 'all', dmg: 1, stun: 2 },
  weiyan: { name: '자오곡', hanja: '子午谷', lore: '자오곡을 지나 장안을 기습하자는 대담한 계책을 냈다.', cd: 10, area: 'all', pick: 'random', count: 3, dmg: 2 },
  jiangwei: { name: '구벌중원', hanja: '九伐中原', lore: '아홉 번이나 중원으로 북벌을 나섰다.', cd: 11, area: 'range', pick: 'front', count: 3, dmg: 1.8 },
  pangtong: { name: '연환계', hanja: '連環計', lore: '조조의 배를 쇠사슬로 묶게 해 불길을 키웠다.', cd: 12, area: 'all', pick: 'front', count: 4, stun: 1.2 },
  // 오
  huanggai: { name: '고육계', hanja: '苦肉計', lore: '매를 맞고 거짓 항복해 불배를 조조 진에 들이밀었다.', cd: 10, area: 'near', radius: 2, burn: { dps: 1, time: 3 } },
  taishici: { name: '백발백중', hanja: '百發百中', lore: '성 위에서 적의 손을 쏘아 기둥에 꿰어 버렸다.', cd: 10, self: { crit: 1, time: 3 } },
  ganning: { name: '백기겁영', hanja: '百騎劫營', lore: '기병 백으로 조조 진영을 밤에 치고 하나도 잃지 않았다.', cd: 10, area: 'all', pick: 'random', count: 5, dmg: 1.5 },
  sunshangxiang: { name: '재첩강맹', hanja: '才捷剛猛', lore: '재빠르고 굳세어 오라비들의 기풍이 있었다.', cd: 10, area: 'range', pick: 'front', count: 4, dmg: 1.5 },
  zhouyu: { name: '적벽 화공', hanja: '赤壁火攻', lore: '동남풍에 불배를 띄워 조조의 대군을 태웠다.', cd: 14, area: 'all', burn: { dps: 0.8, time: 4 } },
  luxun: { name: '이릉 화공', hanja: '夷陵火攻', lore: '이릉에서 줄지어 늘어선 유비의 진영에 차례로 불을 놓았다.', cd: 13, area: 'all', pick: 'front', count: 5, burn: { dps: 1.2, time: 4 } },
  sunce: { name: '소패왕', hanja: '小霸王', lore: '강동을 휩쓸어 항우에 견준 젊은 패왕.', cd: 12, self: { atk: 0.6, speed: 0.4, time: 6 } },
  sunquan: { name: '사호', hanja: '射虎', lore: '말을 달리며 범을 쏘아 잡았다.', cd: 10, area: 'range', pick: 'strongest', count: 1, dmg: 4 },
  sunjian: { name: '강동지호', hanja: '江東之虎', lore: '강동의 범이라 불리며 낙양에 가장 먼저 들어갔다.', cd: 10, area: 'near', radius: 2.2, dmg: 2.2, stun: 0.8 },
  lvmeng: { name: '백의도강', hanja: '白衣渡江', lore: '흰옷 입은 장사치로 꾸며 강을 건너 형주를 빼앗았다.', cd: 11, area: 'all', pick: 'front', count: 2, dmg: 3, stun: 1 },
  // 군웅
  huaxiong: { name: '연참', hanja: '連斬', lore: '사수관에서 연합군 장수를 잇달아 베었다.', cd: 8, area: 'range', pick: 'front', count: 1, execute: 0.3, dmg: 2 },
  yuanshao: { name: '사세삼공', hanja: '四世三公', lore: '네 대에 걸쳐 삼공을 낸 명문가의 재력.', cd: 14, gold: 1 },
  dongzhuo: { name: '폭정', hanja: '暴政', lore: '황제를 끼고 낙양을 불태워 천하를 떨게 했다.', cd: 10, area: 'near', radius: 2.5, dmg: 1, slow: { amount: 0.5, time: 3 } },
  diaochan: { name: '폐월', hanja: '閉月', lore: '달도 부끄러워 구름 뒤로 숨었다는 미모.', cd: 11, area: 'all', pick: 'front', count: 2, charm: 3 },
  yanliang: { name: '백마 선봉', hanja: '白馬先鋒', lore: '백마에서 원소군 선봉으로 조조의 장수 둘을 베었다.', cd: 10, area: 'range', pick: 'front', count: 1, splash: 1.5, dmg: 2.5 },
  gongsunzan: { name: '백마의종', hanja: '白馬義從', lore: '흰 말을 탄 활 기병이 오환을 쫓아냈다.', cd: 10, area: 'range', pick: 'front', count: 3, dmg: 1.6 },
  lubu: { name: '호뢰관 무쌍', hanja: '虎牢關無雙', lore: '유비·관우·장비 셋을 상대로 물러서지 않았다.', cd: 10, area: 'near', radius: 3, dmg: 3 },
  chengong: { name: '복양 화공', hanja: '濮陽火攻', lore: '복양성에 조조를 끌어들여 불을 놓았다.', cd: 12, area: 'all', pick: 'front', count: 3, burn: { dps: 1, time: 4 } },
  gaoshun: { name: '함진영', hanja: '陷陣營', lore: '칠백 정예로 맞서는 진마다 무너뜨렸다.', cd: 10, area: 'range', dmg: 1.8, stun: 0.8 },
  wenchou: { name: '연진 돌격', hanja: '延津突擊', lore: '연진에서 기병을 이끌고 조조군을 들이쳤다.', cd: 10, area: 'range', pick: 'front', count: 2, dmg: 2.3, push: 1 },
  menghuo: { name: '칠종칠금', hanja: '七縱七擒', lore: '일곱 번 잡히고도 다시 일어나 싸웠다.', cd: 11, self: { atk: 0.7, speed: 0.3, time: 6 } },
  zhurong: { name: '비도', hanja: '飛刀', lore: '던지는 칼이 백에 백 번 맞았다.', cd: 9, area: 'range', pick: 'front', count: 3, dmg: 1.8, stun: 0.6 },
  wutugu: { name: '등갑군', hanja: '藤甲軍', lore: '칼과 화살이 들지 않는 등나무 갑옷.', cd: 10, area: 'near', radius: 2.5, dmg: 1.8, push: 1 },
  // 춘추전국
  lianpo: { name: '일반두미', hanja: '一飯斗米', lore: '늙어서도 한 끼에 쌀 한 말을 먹어 아직 싸울 수 있음을 보였다.', cd: 10, self: { atk: 0.8, speed: 0.3, time: 4 } },
  yangyouji: { name: '백보천양', hanja: '百步穿楊', lore: '백 걸음 밖에서 버들잎을 꿰뚫었다.', cd: 10, area: 'range', pick: 'strongest', count: 1, dmg: 4.5 },
  jingke: { name: '도궁비현', hanja: '圖窮匕見', lore: '지도를 끝까지 펼치자 숨긴 비수가 드러났다.', cd: 9, area: 'range', pick: 'strongest', count: 1, execute: 0.35, dmg: 2.5 },
  wuqi: { name: '연저', hanja: '吮疽', lore: '병사의 종기를 입으로 빨아 주어 모두가 목숨을 걸게 했다.', cd: 12, allies: { atk: 0.15, speed: 0.15, time: 5 } },
  baiqi: { name: '이궐대첩', hanja: '伊闕大捷', lore: '이궐에서 한·위 연합군 이십사만을 무찔렀다.', cd: 11, area: 'range', dmg: 2, slow: { amount: 0.4, time: 3 } },
  limu: { name: '안문 매복', hanja: '雁門伏兵', lore: '안문에서 약한 척 물러나다 흉노 대군을 에워쌌다.', cd: 11, area: 'range', dmg: 1.8, stun: 1 },
  sunwu: { name: '풍림화산', hanja: '風林火山', lore: '빠르기는 바람, 고요하기는 숲, 치기는 불, 버티기는 산.', cd: 14, area: 'all', slow: { amount: 0.35, time: 4 }, allies: { speed: 0.3, time: 5 } },
  sunbin: { name: '위위구조', hanja: '圍魏救趙', lore: '위나라 도읍을 쳐서 조나라를 구했다.', cd: 13, area: 'all', pick: 'strongest', count: 2, dmg: 2, slow: { amount: 0.4, time: 3 } },
  wangjian: { name: '육십만', hanja: '六十萬', lore: '초나라를 치려면 육십만이 있어야 한다며 물러서지 않았다.', cd: 12, self: { atk: 0.7, speed: 0.3, time: 5 } },
  wuzixu: { name: '굴묘편시', hanja: '掘墓鞭屍', lore: '원수의 무덤을 파헤쳐 시신에 채찍질했다.', cd: 10, area: 'range', pick: 'strongest', count: 1, execute: 0.3, dmg: 3 },
  // 초한
  fankuai: { name: '홍문 난입', hanja: '鴻門闖帳', lore: '칼과 방패를 들고 홍문의 잔치 자리에 뛰어들었다.', cd: 10, area: 'near', radius: 2, dmg: 1.5, stun: 0.8 },
  liubang: { name: '약법삼장', hanja: '約法三章', lore: '법을 세 조목으로 줄여 관중의 민심을 얻었다.', cd: 14, allies: { atk: 0.12, time: 5 } },
  yuji: { name: '검무', hanja: '劍舞', lore: '장막 안에서 패왕을 위해 칼춤을 추었다.', cd: 11, area: 'all', pick: 'random', count: 4, dmg: 1.5, slow: { amount: 0.3, time: 2 } },
  yingbu: { name: '경포 돌격', hanja: '黥布突擊', lore: '얼굴에 먹물 형벌을 받은 죄수에서 구강왕이 되었다.', cd: 10, area: 'range', pick: 'front', count: 2, dmg: 2.5, push: 1 },
  hanxin: { name: '배수진', hanja: '背水陣', lore: '강을 등지고 진을 쳐 물러설 곳을 없앴다.', cd: 13, allies: { atk: 0.3, time: 5 } },
  fanzeng: { name: '옥두 파쇄', hanja: '碎玉斗', lore: '홍문에서 유방을 놓치자 옥두를 칼로 쳐 깨뜨렸다.', cd: 12, area: 'all', pick: 'strongest', count: 1, dmg: 3, slow: { amount: 0.4, time: 3 } },
  xiangyu: { name: '파부침주', hanja: '破釜沈舟', lore: '솥을 깨고 배를 가라앉혀 돌아갈 길을 끊었다.', cd: 12, self: { atk: 0.8, speed: 0.5, time: 6 } },
  zifang: { name: '운주유악', hanja: '運籌帷幄', lore: '장막 안에서 계책을 세워 천 리 밖 승부를 정했다.', cd: 13, area: 'all', pick: 'front', count: 3, stun: 1.5 },
  jibu: { name: '계포일낙', hanja: '季布一諾', lore: '황금 백 근보다 계포의 한 번 승낙이 낫다.', cd: 11, area: 'near', radius: 2.2, dmg: 1.8, stun: 1 },
  pengyue: { name: '유격', hanja: '游擊', lore: '초나라 군량길을 끊고 사라지기를 거듭했다.', cd: 10, area: 'all', pick: 'random', count: 3, dmg: 1.8, slow: { amount: 0.3, time: 2 } },
  // 서방
  leonidas: { name: '테르모필레', hanja: '溫泉關', lore: '삼백 용사가 좁은 길목에서 페르시아 대군을 막았다.', cd: 10, area: 'near', radius: 2, dmg: 1, push: 1.2 },
  odysseus: { name: '트로이 목마', hanja: '木馬計', lore: '큰 목마 속에 병사를 숨겨 트로이를 함락했다.', cd: 12, area: 'all', pick: 'random', count: 3, dmg: 2, stun: 1 },
  cleopatra: { name: '진주 술잔', hanja: '珍珠酒', lore: '진주를 식초에 녹여 마셔 안토니우스를 놀라게 했다.', cd: 12, area: 'all', pick: 'front', count: 2, charm: 2.5, gold: 1 },
  hannibal: { name: '알프스 횡단', hanja: '越雪山', lore: '코끼리를 이끌고 눈 덮인 알프스를 넘었다.', cd: 11, area: 'range', dmg: 1.8, stun: 1 },
  caesar: { name: '루비콘', hanja: '渡河', lore: '「주사위는 던져졌다」 한마디와 함께 강을 건넜다.', cd: 13, area: 'all', pick: 'strongest', count: 1, dmg: 3, allies: { speed: 0.35, time: 5 } },
  achilles: { name: '헥토르와의 결투', hanja: '決鬪', lore: '트로이 성 앞에서 헥토르와 맞붙어 쓰러뜨렸다.', cd: 10, area: 'range', pick: 'strongest', count: 1, dmg: 4.5 },
  alexander: { name: '고르디우스의 매듭', hanja: '斷結', lore: '아무도 풀지 못한 매듭을 칼로 단번에 끊었다.', cd: 11, area: 'range', pick: 'strongest', count: 2, dmg: 4 },
  hector: { name: '트로이의 방패', hanja: '城盾', lore: '트로이 성문 앞에서 그리스군을 막아 섰다.', cd: 10, area: 'near', radius: 2, dmg: 1.5, push: 1 },
  scipio: { name: '자마 전투', hanja: '札馬', lore: '코끼리 돌격을 열어 둔 길로 흘려보내 한니발을 꺾었다.', cd: 11, area: 'range', pick: 'front', count: 2, dmg: 2.5, stun: 0.8 },
  archimedes: { name: '거울 화공', hanja: '鏡火', lore: '거울로 햇빛을 모아 로마 함선을 불태웠다고 전한다.', cd: 12, area: 'all', pick: 'strongest', count: 2, burn: { dps: 1.5, time: 4 } },
  // 전설
  robinhood: { name: '셔우드의 의적', hanja: '綠林', lore: '셔우드 숲에 숨어 부자의 것을 털어 가난한 이에게 나눴다.', cd: 12, area: 'range', pick: 'front', count: 2, dmg: 1.5, gold: 1 },
  jack: { name: '안개 속 그림자', hanja: '霧影', lore: '안개 낀 런던 뒷골목에서 끝내 잡히지 않았다.', cd: 9, area: 'range', pick: 'front', count: 1, execute: 0.3, dmg: 2 },
  joan: { name: '오를레앙의 깃발', hanja: '聖旗', lore: '깃발을 들고 앞장서 오를레앙의 포위를 풀었다.', cd: 13, heal: 4, allies: { atk: 0.15, speed: 0.15, time: 5 } },
  attila: { name: '신의 채찍', hanja: '天鞭', lore: '로마 사람들은 그를 신의 채찍이라 불렀다.', cd: 10, area: 'range', dmg: 1.6, burn: { dps: 0.6, time: 3 } },
  arthur: { name: '바위 속의 검', hanja: '石中劍', lore: '아무도 뽑지 못한 바위 속 검을 뽑아 왕이 되었다.', cd: 11, area: 'near', radius: 2.2, dmg: 2.5 },
  williamtell: { name: '사과 쏘기', hanja: '射果', lore: '아들 머리 위의 사과를 화살 하나로 꿰뚫었다.', cd: 10, area: 'range', pick: 'strongest', count: 1, dmg: 4 },
  genghis: { name: '기사', hanja: '騎射', lore: '달리는 말 위에서 몸을 돌려 쏘았다.', cd: 10, area: 'range', pick: 'front', count: 4, dmg: 2 },
  napoleon: { name: '아우스터리츠의 태양', hanja: '日出', lore: '안개가 걷히며 떠오른 해와 함께 연합군을 꺾었다.', cd: 13, allies: { atk: 0.2, speed: 0.2, time: 5 } },
  saladin: { name: '하틴의 뿔', hanja: '哈丁', lore: '목마른 십자군을 하틴 언덕에서 에워쌌다.', cd: 11, area: 'range', dmg: 1.8, slow: { amount: 0.4, time: 3 } },
  richard: { name: '사자의 심장', hanja: '獅心', lore: '사자의 심장을 가졌다 불린 십자군의 왕.', cd: 10, self: { atk: 0.8, crit: 0.3, time: 5 } },
};

/** 각성했으면 각성 무기가 바꾼 스킬. */
export const skillOf = (id: string, awake = false): SkillDef => (awake ? { ...SKILLS[id], ...AWAKEN[id].skill } : SKILLS[id]);
export const skillCd = (id: string, awake = false) => skillOf(id, awake).cd * GRADE_CD_MULT[UNIT_BY_ID[id].grade];

/**
 * 스킬이 터지는 방식(참고 게임처럼 셋, 2026-12-08 참고 게임 맞추기 4단계).
 *  - 자기 강화만 하는 스킬: N번째 공격마다(every).
 *  - 한 명을 노리는 일격(사거리 안 한 명, 둘레 없음): 맞힐 때 확률로(chance).
 *  - 나머지: 재사용 대기(cd). 대기는 사거리 안에 적이 있을 때만 흐른다.
 * N과 확률은 그 장수의 공격 간격으로 대기 시간을 나눠, 평균 빈도가 대기와 같게 맞춘다.
 */
export type SkillTrigger = { kind: 'cd'; cd: number } | { kind: 'every'; n: number } | { kind: 'chance'; p: number };
export function skillTrigger(id: string, awake = false): SkillTrigger {
  const sk = skillOf(id, awake), cd = skillCd(id, awake), def = UNIT_BY_ID[id];
  const interval = ROLES[def.role].cd / GRADE_HASTE[def.grade];
  if (sk.self && !sk.area && !sk.allies && !sk.heal && !sk.gold) return { kind: 'every', n: Math.max(2, Math.round(cd / interval)) };
  if (sk.area === 'range' && sk.count === 1 && !sk.splash) return { kind: 'chance', p: Math.min(0.5, Math.round((interval / cd) * 1000) / 1000) };
  return { kind: 'cd', cd };
}
/** 스킬이 터지는 방식을 글로. */
export function describeTrigger(t: SkillTrigger): string {
  if (t.kind === 'every') return `공격 ${t.n}번마다`;
  if (t.kind === 'chance') return `맞힐 때 ${Math.round(t.p * 1000) / 10}% 확률`;
  return `${Math.round(t.cd * 10) / 10}초마다(사거리 안에 적이 있을 때)`;
}

/**
 * 특급 스킬(장수의 가장 이름난 장면). 전설·고대 장수, 그리고 각성한 희귀 장수가 고유 스킬과 따로 cd초마다 펼친다.
 */
export const ULT_GRADE = 4;
export const ULTIMATES: Record<string, SkillDef> = {
  // 위
  xuchu: { name: '거안호주', hanja: '擧鞍護主', lore: '말안장을 들어 쏟아지는 화살을 막고 조조를 지켰다.', cd: 20, area: 'near', radius: 2.5, dmg: 4, stun: 1.5, self: { atk: 1.5, time: 6 } },
  xiahouyuan: { name: '호보관우', hanja: '虎步關右', lore: '관우(關右) 땅을 범처럼 누비며 반란을 평정했다.', cd: 20, area: 'all', pick: 'random', count: 8, dmg: 3 },
  xiahoudun: { name: '강렬', hanja: '剛烈', lore: '한 눈을 잃고도 물러설 줄 모르던 기개.', cd: 20, area: 'range', pick: 'strongest', count: 3, dmg: 6, stun: 1 },
  guojia: { name: '유계정요동', hanja: '遺計定遼東', lore: '죽으면서 남긴 계책 하나로 요동이 평정되었다.', cd: 22, area: 'all', dmg: 2, slow: { amount: 0.6, time: 5 } },
  zhangliao: { name: '팔백파십만', hanja: '八百破十萬', lore: '팔백 결사대로 십만 대군의 본진까지 짓쳐 들어갔다.', cd: 22, area: 'all', pick: 'front', count: 8, dmg: 4, stun: 2 },
  dianwei: { name: '고지악래', hanja: '古之惡來', lore: '조조가 옛날의 장사 악래에 견주었다.', cd: 20, area: 'near', radius: 3, dmg: 5, self: { atk: 1, time: 6 } },
  caocao: { name: '협천자령제후', hanja: '挾天子令諸侯', lore: '천자를 끼고 제후를 호령했다.', cd: 24, allies: { atk: 0.6, speed: 0.6, crit: 0.2, time: 8 }, gold: 3 },
  simayi: { name: '고평릉의 변', hanja: '高平陵之變', lore: '병을 핑계로 숨죽이다 하루아침에 조정을 손에 넣었다.', cd: 24, area: 'all', pick: 'strongest', count: 3, dmg: 6, stun: 2 },
  xuhuang: { name: '주아부의 풍모', hanja: '周亞夫之風', lore: '조조가 옛 명장 주아부의 풍모가 있다고 칭찬했다.', cd: 20, area: 'all', pick: 'front', count: 6, splash: 1.5, dmg: 3.5 },
  zhanghe: { name: '오자양장', hanja: '五子良將', lore: '위나라 다섯 명장 가운데 하나로 꼽혔다.', cd: 20, area: 'near', radius: 3, dmg: 4, stun: 1.5 },
  // 촉
  liubei: { name: '인덕', hanja: '仁德', lore: '덕으로 사람을 얻어 맨손에서 나라를 세웠다.', cd: 22, heal: 12, allies: { atk: 0.3, speed: 0.3, time: 6 } },
  zhangfei: { name: '만인지적', hanja: '萬人之敵', lore: '혼자서 만 사람을 당해 낸다는 용맹.', cd: 20, area: 'near', radius: 3.5, dmg: 3, push: 3, stun: 2 },
  huangzhong: { name: '노당익장', hanja: '老當益壯', lore: '늙을수록 더욱 굳세다.', cd: 20, area: 'all', pick: 'strongest', count: 3, dmg: 10 },
  guanyu: { name: '과오관참육장', hanja: '過五關斬六將', lore: '다섯 관문을 지나며 여섯 장수를 베었다.', cd: 22, area: 'all', pick: 'front', count: 6, splash: 1.5, dmg: 5 },
  zhaoyun: { name: '칠진칠출', hanja: '七進七出', lore: '조조의 대군 속을 일곱 번 들어갔다 일곱 번 나왔다.', cd: 22, area: 'all', pick: 'random', count: 7, dmg: 4, self: { speed: 1, range: 1, time: 6 } },
  machao: { name: '금마초', hanja: '錦馬超', lore: '비단처럼 빛나는 갑옷의 마초라 불렸다.', cd: 22, area: 'all', pick: 'front', count: 6, dmg: 4, self: { speed: 0.6, time: 6 } },
  zhugeliang: { name: '차동풍', hanja: '借東風', lore: '칠성단에서 제를 올려 동남풍을 빌렸다.', cd: 25, area: 'all', dmg: 2, stun: 3, burn: { dps: 1, time: 5 } },
  weiyan: { name: '반골', hanja: '反骨', lore: '「누가 감히 나를 죽이랴」 세 번 외쳤다.', cd: 20, area: 'near', radius: 2.5, dmg: 3, self: { atk: 1.2, speed: 0.5, time: 6 } },
  jiangwei: { name: '담대여란', hanja: '膽大如卵', lore: '죽고 나서 보니 쓸개가 달걀만 했다.', cd: 20, area: 'all', pick: 'front', count: 6, dmg: 4 },
  pangtong: { name: '봉추', hanja: '鳳雛', lore: '와룡과 봉추 가운데 하나만 얻어도 천하를 얻는다.', cd: 24, area: 'all', dmg: 2, burn: { dps: 1.2, time: 5 } },
  // 오
  huanggai: { name: '화선돌격', hanja: '火船突擊', lore: '기름 먹인 배에 불을 붙여 조조의 선단에 들이받았다.', cd: 22, area: 'all', dmg: 1, burn: { dps: 2, time: 5 } },
  taishici: { name: '신정감전', hanja: '神亭酣戰', lore: '신정에서 손책과 해가 지도록 맞붙었다.', cd: 20, self: { atk: 1, speed: 0.6, crit: 1, time: 7 } },
  ganning: { name: '유수야습', hanja: '濡須夜襲', lore: '유수에서 밤에 조조 진을 휘젓고 돌아왔다.', cd: 20, area: 'all', pick: 'random', count: 12, dmg: 3 },
  sunshangxiang: { name: '궁요희', hanja: '弓腰姬', lore: '활을 허리에 차고 다니던 공주.', cd: 20, area: 'range', dmg: 3, self: { speed: 1, time: 6 } },
  zhouyu: { name: '우선윤건', hanja: '羽扇綸巾', lore: '깃 부채와 비단 두건 차림으로 웃으며 적을 불태웠다.', cd: 24, area: 'all', dmg: 3, burn: { dps: 1.5, time: 6 } },
  luxun: { name: '연영칠백리', hanja: '連營七百里', lore: '칠백 리 이어진 진영이 하룻밤에 불탔다.', cd: 24, area: 'all', dmg: 2.5, burn: { dps: 1.5, time: 5 } },
  sunce: { name: '평정강동', hanja: '平定江東', lore: '몇 해 만에 강동을 모두 손에 넣었다.', cd: 20, area: 'near', radius: 3, dmg: 4, self: { atk: 1.5, speed: 0.8, time: 8 } },
  sunquan: { name: '생자당여손중모', hanja: '生子當如孫仲謀', lore: '조조가 아들을 낳으려면 손권 같아야 한다고 탄식했다.', cd: 22, allies: { atk: 0.35, speed: 0.3, time: 7 }, gold: 2 },
  sunjian: { name: '전국옥새', hanja: '傳國玉璽', lore: '불탄 낙양의 우물에서 전국옥새를 건졌다.', cd: 22, area: 'all', pick: 'front', count: 6, dmg: 3.5, gold: 2 },
  lvmeng: { name: '괄목상대', hanja: '刮目相對', lore: '사흘 떨어져 있으면 눈을 비비고 다시 봐야 한다.', cd: 22, area: 'all', pick: 'strongest', count: 2, dmg: 6, self: { atk: 1.2, crit: 0.4, time: 7 } },
  // 군웅
  huaxiong: { name: '사수관', hanja: '汜水關', lore: '사수관 앞에서 연합군의 이름난 장수들을 잇달아 베었다.', cd: 20, area: 'range', pick: 'front', count: 3, execute: 0.5, dmg: 4 },
  yuanshao: { name: '하북패주', hanja: '河北霸主', lore: '하북 네 주를 거느린 천하 최대의 세력.', cd: 22, gold: 4, allies: { atk: 0.3, time: 6 } },
  dongzhuo: { name: '천도장안', hanja: '遷都長安', lore: '낙양을 불태우고 백성을 장안으로 몰아갔다.', cd: 22, area: 'all', dmg: 1.5, slow: { amount: 0.7, time: 5 } },
  diaochan: { name: '미인계', hanja: '美人計', lore: '동탁과 여포 사이를 갈라 놓은 계책.', cd: 22, area: 'all', pick: 'front', count: 6, charm: 5 },
  yanliang: { name: '하북명장', hanja: '河北名將', lore: '하북 제일이라 불린 원소군의 선봉장.', cd: 20, area: 'range', pick: 'front', count: 3, splash: 2, dmg: 5 },
  gongsunzan: { name: '백마장사', hanja: '白馬長史', lore: '흰 말 탄 장사라 불리며 북방을 누볐다.', cd: 20, area: 'all', pick: 'random', count: 8, dmg: 3 },
  lubu: { name: '인중여포', hanja: '人中呂布', lore: '사람 가운데 여포, 말 가운데 적토.', cd: 20, area: 'near', radius: 4.5, dmg: 7, stun: 1 },
  chengong: { name: '하비 사수', hanja: '下邳死守', lore: '하비성이 무너지자 조조의 회유를 뿌리치고 죽음을 택했다.', cd: 22, area: 'all', dmg: 2, slow: { amount: 0.6, time: 5 } },
  gaoshun: { name: '청백유위', hanja: '淸白有威', lore: '술을 입에 대지 않고 뇌물을 받지 않아 위엄이 섰다.', cd: 20, area: 'near', radius: 3, dmg: 4, stun: 1.5, allies: { atk: 0.2, time: 6 } },
  wenchou: { name: '하북쌍웅', hanja: '河北雙雄', lore: '안량과 함께 하북의 두 기둥이라 불렸다.', cd: 20, area: 'all', pick: 'front', count: 5, dmg: 4, push: 1.5 },
  menghuo: { name: '남만왕', hanja: '南蠻王', lore: '은갱동에 앉아 남쪽 땅의 수많은 동을 다스렸다.', cd: 20, area: 'near', radius: 3, dmg: 4, self: { atk: 1.4, speed: 0.6, time: 8 } },
  zhurong: { name: '화신의 후예', hanja: '火神後裔', lore: '불의 신 축융씨의 후손이라 일컬었다.', cd: 20, area: 'all', pick: 'front', count: 5, dmg: 4, stun: 1.2 },
  wutugu: { name: '오과국 삼만', hanja: '烏戈三萬', lore: '등갑군 삼만은 강을 건너도 가라앉지 않았다.', cd: 20, area: 'near', radius: 3, dmg: 4, push: 1.5, allies: { atk: 0.2, time: 6 } },
  // 춘추전국
  lianpo: { name: '부형청죄', hanja: '負荊請罪', lore: '가시나무를 지고 인상여를 찾아가 잘못을 빌었다.', cd: 20, area: 'near', radius: 2.5, dmg: 3, stun: 1.5, allies: { atk: 0.2, time: 6 } },
  yangyouji: { name: '신전수', hanja: '神箭手', lore: '갑옷 일곱 겹을 한 화살로 꿰뚫었다.', cd: 20, area: 'all', pick: 'strongest', count: 3, dmg: 8 },
  jingke: { name: '풍소소', hanja: '風蕭蕭', lore: '바람은 쓸쓸하고 역수는 차갑구나, 장사는 한 번 가면 돌아오지 않으리.', cd: 20, area: 'all', pick: 'front', count: 4, execute: 0.5, dmg: 4 },
  wuqi: { name: '오자병법', hanja: '吳子兵法', lore: '일흔여섯 번 싸워 예순넷을 이기고 나머지는 비겼다.', cd: 22, area: 'all', pick: 'front', count: 6, dmg: 3, allies: { atk: 0.3, time: 6 } },
  baiqi: { name: '장평지전', hanja: '長平之戰', lore: '장평에서 조나라 대군을 에워싸 무너뜨렸다.', cd: 22, area: 'all', dmg: 3.5, stun: 1.5 },
  limu: { name: '대파흉노', hanja: '大破匈奴', lore: '흉노 기병 십여만을 무찔러 십 년 넘게 변방을 넘보지 못하게 했다.', cd: 22, area: 'all', pick: 'front', count: 8, dmg: 4, stun: 1.5 },
  sunwu: { name: '부전굴병', hanja: '不戰屈兵', lore: '싸우지 않고 적을 굴복시키는 것이 으뜸이다.', cd: 25, area: 'all', pick: 'front', count: 8, dmg: 2, charm: 4 },
  sunbin: { name: '마릉지전', hanja: '馬陵之戰', lore: '「방연이 이 나무 아래서 죽는다」 글씨에 불이 켜지자 쇠뇌 만 개가 쏟아졌다.', cd: 24, area: 'all', pick: 'strongest', count: 3, dmg: 7 },
  wangjian: { name: '멸초', hanja: '滅楚', lore: '육십만 대군으로 초나라를 무너뜨렸다.', cd: 22, area: 'all', dmg: 3, slow: { amount: 0.4, time: 4 } },
  wuzixu: { name: '일모도원', hanja: '日暮途遠', lore: '날은 저물고 갈 길은 멀다.', cd: 20, area: 'all', pick: 'front', count: 5, dmg: 4, slow: { amount: 0.4, time: 3 } },
  // 초한
  fankuai: { name: '생체견', hanja: '生彘肩', lore: '날돼지 다리를 방패 위에서 썰어 먹고 항우를 꾸짖었다.', cd: 20, area: 'near', radius: 2.5, dmg: 3, self: { atk: 1.5, speed: 0.5, time: 6 } },
  liubang: { name: '대풍가', hanja: '大風歌', lore: '큰 바람이 일어 구름이 날리네.', cd: 22, heal: 8, allies: { atk: 0.35, speed: 0.3, time: 7 } },
  yuji: { name: '패왕별희', hanja: '霸王別姬', lore: '패왕의 노래에 화답하고 스스로 목숨을 끊었다.', cd: 22, area: 'all', pick: 'front', count: 5, charm: 4, allies: { atk: 0.25, time: 6 } },
  yingbu: { name: '거록 선봉', hanja: '鉅鹿先鋒', lore: '거록에서 앞장서 강을 건너 진군을 깨뜨렸다.', cd: 20, area: 'all', pick: 'front', count: 6, dmg: 3.5, push: 1.5 },
  hanxin: { name: '사면초가', hanja: '四面楚歌', lore: '사방에서 들려오는 초나라 노래에 초군이 흩어졌다.', cd: 25, area: 'all', dmg: 2.5, slow: { amount: 0.6, time: 6 } },
  fanzeng: { name: '아부', hanja: '亞父', lore: '항우가 아버지 다음으로 받든 책사.', cd: 22, area: 'all', dmg: 2, allies: { atk: 0.3, time: 6 } },
  xiangyu: { name: '역발산', hanja: '力拔山', lore: '힘은 산을 뽑고 기개는 세상을 덮었다.', cd: 20, area: 'near', radius: 4.5, dmg: 8, stun: 1.5 },
  zifang: { name: '박랑사', hanja: '博浪沙', lore: '박랑사에서 철퇴로 진시황의 수레를 내리쳤다.', cd: 24, area: 'all', pick: 'strongest', count: 1, dmg: 12, stun: 2 },
  jibu: { name: '주가 은신', hanja: '朱家隱身', lore: '현상금이 걸리자 머리를 깎고 노비가 되어 숨었다가 돌아왔다.', cd: 20, area: 'near', radius: 2.5, dmg: 3, self: { atk: 1.2, crit: 0.5, time: 6 } },
  pengyue: { name: '절량도', hanja: '絶糧道', lore: '항우의 군량길을 끊어 초군을 굶주리게 했다.', cd: 20, area: 'all', dmg: 2, slow: { amount: 0.5, time: 5 } },
  // 서방
  leonidas: { name: '와서 가져가라', hanja: '來取之', lore: '무기를 내놓으라는 말에 와서 가져가라고 답했다.', cd: 20, area: 'near', radius: 3, dmg: 3, stun: 1.5, self: { atk: 1, time: 6 } },
  odysseus: { name: '열두 도끼', hanja: '穿十二斧', lore: '열두 도끼 자루의 구멍을 화살 하나로 꿰뚫었다.', cd: 20, area: 'all', pick: 'front', count: 6, dmg: 5 },
  cleopatra: { name: '나일의 여왕', hanja: '尼羅女王', lore: '이집트의 마지막 파라오.', cd: 22, area: 'all', pick: 'front', count: 6, charm: 4, gold: 2 },
  hannibal: { name: '칸나에 포위', hanja: '坎尼包圍', lore: '두 날개로 감싸 로마군을 하루 만에 무너뜨렸다.', cd: 22, area: 'all', pick: 'front', count: 8, dmg: 3, stun: 2 },
  caesar: { name: '왔노라 보았노라 이겼노라', hanja: '來見勝', lore: '닷새 만에 끝낸 전쟁을 세 마디로 알렸다.', cd: 24, area: 'all', dmg: 3, allies: { atk: 0.4, speed: 0.3, time: 7 } },
  achilles: { name: '불사의 몸', hanja: '不死身', lore: '스틱스 강물에 몸을 담가 발뒤꿈치 말고는 다치지 않았다.', cd: 20, self: { atk: 1.4, speed: 0.6, crit: 0.5, time: 7 } },
  alexander: { name: '동방 원정', hanja: '東征', lore: '그리스에서 인도까지 한 번도 지지 않았다.', cd: 22, area: 'all', pick: 'front', count: 8, dmg: 5, self: { speed: 0.6, time: 6 } },
  hector: { name: '함선을 불태워라', hanja: '焚船', lore: '그리스군의 배까지 밀어붙여 불을 놓았다.', cd: 20, area: 'all', pick: 'front', count: 5, dmg: 3, burn: { dps: 1, time: 4 } },
  scipio: { name: '아프리카누스', hanja: '征非', lore: '카르타고를 꺾고 아프리카를 정복한 자라는 이름을 얻었다.', cd: 22, area: 'all', pick: 'front', count: 7, dmg: 4 },
  archimedes: { name: '지렛대', hanja: '槓桿', lore: '「설 곳만 주면 지구를 들어 올리겠다」.', cd: 24, area: 'all', pick: 'front', count: 6, dmg: 3, push: 2 },
  // 전설
  robinhood: { name: '화살 가르기', hanja: '劈箭', lore: '과녁에 박힌 화살을 다른 화살로 쪼갰다.', cd: 20, area: 'all', pick: 'strongest', count: 2, dmg: 7, gold: 2 },
  jack: { name: '미제 사건', hanja: '未解', lore: '백 년이 지나도록 누구인지 밝혀지지 않았다.', cd: 20, area: 'near', radius: 2.5, execute: 0.45, dmg: 3 },
  joan: { name: '랭스 대관식', hanja: '加冕', lore: '샤를 7세를 랭스에서 왕위에 올렸다.', cd: 24, heal: 8, allies: { atk: 0.35, crit: 0.2, time: 7 } },
  attila: { name: '풀도 나지 않는 땅', hanja: '寸草不生', lore: '그 말발굽이 지나간 곳에는 풀도 다시 나지 않았다.', cd: 20, area: 'all', dmg: 1.5, burn: { dps: 1.5, time: 5 } },
  arthur: { name: '원탁의 기사', hanja: '圓卓', lore: '원탁에 둘러앉은 기사들이 함께 싸웠다.', cd: 22, area: 'near', radius: 3, dmg: 4, allies: { atk: 0.4, speed: 0.3, time: 7 } },
  williamtell: { name: '자유의 화살', hanja: '自由箭', lore: '그 화살 하나가 스위스 독립의 불씨가 되었다.', cd: 20, area: 'all', pick: 'strongest', count: 3, dmg: 6 },
  genghis: { name: '천하 정복', hanja: '征服', lore: '역사상 가장 넓은 땅을 차지한 제국을 세웠다.', cd: 22, area: 'all', pick: 'random', count: 12, dmg: 4, self: { speed: 0.6, time: 6 } },
  napoleon: { name: '포병의 왕', hanja: '砲兵', lore: '포병 장교 출신답게 대포를 한곳에 모아 쏘았다.', cd: 24, area: 'all', pick: 'front', count: 8, splash: 1.5, dmg: 3 },
  saladin: { name: '예루살렘 탈환', hanja: '收復', lore: '예루살렘을 되찾고도 포로를 너그러이 놓아주었다.', cd: 22, area: 'all', pick: 'front', count: 6, dmg: 3.5, heal: 4 },
  richard: { name: '아르수프 돌격', hanja: '阿蘇夫', lore: '아르수프에서 기사들을 이끌고 살라딘의 군을 꺾었다.', cd: 20, area: 'near', radius: 3, dmg: 4.5, push: 1.5 },
};

/**
 * 각성 무기: 장수마다 하나뿐인 병기. 장수가 적을 쓰러뜨릴 때 그 장수의 각성 확률(AWAKEN_CHANCE, 등급별)로 나온다(참고 게임과 같다, 4단계).
 * 얻으면 그 장수(같은 장수 모두)의 공격력이 오르고 스킬이 강해진다. 예전에는 우두머리를 쓰러뜨리면 반드시, 아무 적이나 0.5%로 격자의 아무 장수에게 나왔다.
 * skill은 SKILLS 위에 덮어쓰는 값이다(describeSkill이 바뀐 수치로 다시 문장을 만든다).
 */
export interface AwakenDef { weapon: string; hanja: string; lore: string; skill: Partial<SkillDef> }
/** 각성하면 오르는 공격력(등급별, 참고 게임: 희귀 +30%, 전설·고대 +25%). */
export const AWAKEN_ATK: readonly number[] = [0, 0, 0, 0.3, 0.25, 0.25, 0.25];
/** 장수가 적 하나를 쓰러뜨릴 때 각성할 확률(등급별, 참고 게임의 0.01~0.5% 안). 높은 등급일수록 드물다. */
export const AWAKEN_CHANCE: readonly number[] = [0, 0, 0, 0.005, 0.0025, 0.001, 0.001];
export const AWAKEN: Record<string, AwakenDef> = {
  // 위
  xuchu: { weapon: '호치 대도', hanja: '虎癡大刀', lore: '군중에서 호치라 불린 장사의 큰 칼.', skill: { self: { atk: 1.6, time: 5 } } },
  xiahouyuan: { weapon: '질풍궁', hanja: '疾風弓', lore: '바람보다 먼저 닿는다던 급습의 활.', skill: { cd: 8, self: { speed: 1.5, time: 5 } } },
  xiahoudun: { weapon: '독목 장창', hanja: '獨目長槍', lore: '한 눈을 잃고도 놓지 않은 창.', skill: { dmg: 6 } },
  guojia: { weapon: '귀재선', hanja: '鬼才扇', lore: '귀재라 불린 책사가 쥐던 부채.', skill: { dmg: 0.6, slow: { amount: 0.55, time: 4 } } },
  zhangliao: { weapon: '요래극', hanja: '遼來戟', lore: '「장료가 온다」 한마디에 강동의 아이도 울음을 그쳤다.', skill: { dmg: 3, stun: 1.8 } },
  dianwei: { weapon: '쌍철극', hanja: '雙鐵戟', lore: '여든 근 무게의 쇠극 두 자루.', skill: { radius: 2.6, dmg: 2.8 } },
  caocao: { weapon: '의천검', hanja: '倚天劍', lore: '조조가 몸에 지닌 두 보검 가운데 하나.', skill: { allies: { atk: 0.35, speed: 0.5, time: 6 } } },
  simayi: { weapon: '태부 인수', hanja: '太傅印綬', lore: '태부의 인끈을 쥐고 위나라를 움직였다.', skill: { slow: { amount: 0.55, time: 5 }, allies: { atk: 0.25, time: 6 } } },
  xuhuang: { weapon: '개산대부', hanja: '開山大斧', lore: '산을 쪼갠다는 큰 도끼.', skill: { splash: 2.5, dmg: 3.5 } },
  zhanghe: { weapon: '하간 철창', hanja: '河間鐵槍', lore: '하간 출신 명장의 쇠창.', skill: { self: { atk: 0.9, range: 1, time: 6 } } },
  // 촉
  liubei: { weapon: '자웅일대검', hanja: '雌雄一對劍', lore: '암수 한 쌍으로 벼린 두 자루 검.', skill: { cd: 12, heal: 8 } },
  zhangfei: { weapon: '장팔사모', hanja: '丈八蛇矛', lore: '한 길 여덟 자, 뱀처럼 굽은 날의 창.', skill: { radius: 3, push: 2.2, stun: 1.5 } },
  huangzhong: { weapon: '이석강궁', hanja: '二石強弓', lore: '두 섬 무게를 걸어야 휘는 활을 당겼다.', skill: { dmg: 8 } },
  guanyu: { weapon: '청룡언월도', hanja: '靑龍偃月刀', lore: '무게 여든두 근, 푸른 용을 새긴 언월도.', skill: { count: 2, splash: 3, dmg: 4 } },
  zhaoyun: { weapon: '청강검', hanja: '靑釭劍', lore: '장판에서 조조의 검객에게서 빼앗은 보검.', skill: { self: { atk: 0.5, speed: 1.4, range: 1.5, time: 6 } } },
  machao: { weapon: '호두 금창', hanja: '虎頭金槍', lore: '범 머리를 새긴 금빛 창.', skill: { count: 3, dmg: 3 } },
  zhugeliang: { weapon: '백우선', hanja: '白羽扇', lore: '흰 깃털 부채 하나로 삼군을 움직였다.', skill: { dmg: 1.5, stun: 3 } },
  weiyan: { weapon: '한중 대도', hanja: '漢中大刀', lore: '한중 태수로 북쪽 관문을 지킨 칼.', skill: { count: 5, dmg: 2.2 } },
  jiangwei: { weapon: '기린아 창', hanja: '麒麟兒槍', lore: '제갈량이 기린아라 부르며 아낀 장수의 창.', skill: { count: 4, dmg: 2.2 } },
  pangtong: { weapon: '봉추선', hanja: '鳳雛扇', lore: '봉황 새끼라 불린 책사의 부채.', skill: { count: 6, stun: 1.5 } },
  // 오
  huanggai: { weapon: '쌍철편', hanja: '雙鐵鞭', lore: '쇠 채찍 두 자루를 휘두른 노장.', skill: { radius: 3, burn: { dps: 1.5, time: 4 } } },
  taishici: { weapon: '단극', hanja: '短戟', lore: '손책과 맞붙어 서로 투구와 단극을 빼앗았다.', skill: { self: { atk: 0.5, crit: 1, time: 5 } } },
  ganning: { weapon: '금범령', hanja: '錦帆鈴', lore: '비단 돛에 방울 소리, 듣기만 해도 적이 달아났다.', skill: { count: 8, dmg: 2 } },
  sunshangxiang: { weapon: '봉황 각궁', hanja: '鳳凰角弓', lore: '시녀 백여 명이 칼을 차고 곁을 지킨 공주의 활.', skill: { count: 6, dmg: 2 } },
  zhouyu: { weapon: '주랑 보검', hanja: '周郞寶劍', lore: '곡조가 틀리면 주랑이 돌아본다던 풍류 도독의 검.', skill: { burn: { dps: 1.3, time: 5 } } },
  luxun: { weapon: '서생검', hanja: '書生劍', lore: '백면서생이라 얕보이던 젊은 도독의 검.', skill: { count: 8, burn: { dps: 1.5, time: 4 } } },
  sunce: { weapon: '고정도', hanja: '古錠刀', lore: '아버지 손견에게서 물려받은 보도.', skill: { self: { atk: 1, speed: 0.6, time: 7 } } },
  sunquan: { weapon: '오왕 보검', hanja: '吳王寶劍', lore: '책상 모서리를 베며 조조와 싸우기로 정한 칼.', skill: { dmg: 5.5 } },
  sunjian: { weapon: '적책', hanja: '赤幘', lore: '쫓기자 붉은 두건을 벗어 부하에게 씌우고 빠져나왔다.', skill: { radius: 2.8, dmg: 3 } },
  lvmeng: { weapon: '오하 철창', hanja: '吳下鐵槍', lore: '「오하의 아몽」이라 놀림받던 시절을 지운 창.', skill: { count: 3, dmg: 3.5 } },
  // 군웅
  huaxiong: { weapon: '관서 대도', hanja: '關西大刀', lore: '관서의 맹장이 연합군 장수를 잇달아 베던 칼.', skill: { execute: 0.45, dmg: 3 } },
  yuanshao: { weapon: '원씨 보검', hanja: '袁氏寶劍', lore: '동탁 앞에서 칼을 뽑아 들고 낙양을 떠났다.', skill: { cd: 11, gold: 2 } },
  dongzhuo: { weapon: '칠성보도', hanja: '七星寶刀', lore: '조조가 찌르려다 들키자 바친 칼.', skill: { radius: 3.2, dmg: 1.6, slow: { amount: 0.6, time: 3 } } },
  diaochan: { weapon: '연환 비녀', hanja: '連環簪', lore: '연환계에 몸을 던진 가희의 비녀.', skill: { count: 4, charm: 4 } },
  yanliang: { weapon: '하북 대도', hanja: '河北大刀', lore: '하북 제일의 명장이라 불렸다.', skill: { splash: 2, dmg: 4 } },
  gongsunzan: { weapon: '백마 각궁', hanja: '白馬角弓', lore: '오환이 그 활을 보고 달아났다.', skill: { count: 5, dmg: 2 } },
  lubu: { weapon: '방천화극', hanja: '方天畫戟', lore: '사람 가운데 여포, 말 가운데 적토.', skill: { radius: 3.8, dmg: 4.5 } },
  chengong: { weapon: '공대 죽간', hanja: '公臺竹簡', lore: '여포에게 올렸으나 쓰이지 못한 계책들.', skill: { count: 5, burn: { dps: 1.3, time: 4 } } },
  gaoshun: { weapon: '함진 장창', hanja: '陷陣長槍', lore: '함진영 칠백이 들던 긴 창.', skill: { dmg: 2.6, stun: 1.2 } },
  wenchou: { weapon: '하북 장창', hanja: '河北長槍', lore: '조운과 수십 합을 겨룬 창.', skill: { count: 3, dmg: 3 } },
  menghuo: { weapon: '남만 쌍부', hanja: '南蠻雙斧', lore: '남만왕이 양손에 든 큰 도끼.', skill: { self: { atk: 1.1, speed: 0.5, time: 7 } } },
  zhurong: { weapon: '오구 비도', hanja: '五口飛刀', lore: '등에 꽂고 다닌 다섯 자루 비도.', skill: { count: 4, dmg: 2.5 } },
  wutugu: { weapon: '등갑', hanja: '藤甲', lore: '기름에 절여 말린 등나무 갑옷. 불에는 약했다.', skill: { radius: 3.2, dmg: 2.6 } },
  // 춘추전국
  lianpo: { weapon: '조국 대검', hanja: '趙國大劍', lore: '조나라를 끝까지 지킨 노장의 큰 칼.', skill: { self: { atk: 1.2, speed: 0.4, time: 5 } } },
  yangyouji: { weapon: '양씨 철궁', hanja: '養氏鐵弓', lore: '초나라 제일의 신궁이 당기던 쇠 활.', skill: { dmg: 6.5 } },
  jingke: { weapon: '서부인 비수', hanja: '徐夫人匕首', lore: '독을 먹인 조나라 서부인의 비수.', skill: { execute: 0.5, dmg: 3 } },
  wuqi: { weapon: '무졸 극', hanja: '武卒戟', lore: '오기가 길러 낸 위나라 정예 무졸의 극.', skill: { allies: { atk: 0.25, speed: 0.25, time: 6 } } },
  baiqi: { weapon: '무안군 장검', hanja: '武安君劍', lore: '싸워서 진 적이 없다는 무안군의 칼.', skill: { dmg: 3, slow: { amount: 0.55, time: 4 } } },
  limu: { weapon: '변방 강궁', hanja: '邊塞強弓', lore: '북방 성벽 위에서 당기던 활.', skill: { dmg: 2.6, stun: 1.4 } },
  sunwu: { weapon: '손자병법 죽간', hanja: '孫子兵法', lore: '열세 편에 싸움의 모든 이치를 담았다.', skill: { slow: { amount: 0.5, time: 5 }, allies: { speed: 0.45, time: 6 } } },
  sunbin: { weapon: '손빈병법 죽간', hanja: '孫臏兵法', lore: '다리를 잃고도 수레 위에서 군을 부린 병법가의 죽간.', skill: { count: 3, dmg: 2.6 } },
  wangjian: { weapon: '왕씨 장창', hanja: '王氏長槍', lore: '진나라 통일을 이끈 노장의 창.', skill: { self: { atk: 1, speed: 0.4, time: 6 } } },
  wuzixu: { weapon: '촉루검', hanja: '屬鏤劍', lore: '오왕이 자결하라며 내린 칼.', skill: { execute: 0.4, dmg: 3.5 } },
  // 초한
  fankuai: { weapon: '홍문 철순', hanja: '鴻門鐵盾', lore: '홍문에서 위병을 들이받아 쓰러뜨린 방패.', skill: { radius: 2.6, stun: 1.3 } },
  liubang: { weapon: '참사검', hanja: '斬蛇劍', lore: '길을 막은 흰 뱀을 베어 적제의 아들이라 불렸다.', skill: { cd: 12, allies: { atk: 0.2, time: 6 } } },
  yuji: { weapon: '우미인초', hanja: '虞美人草', lore: '그 무덤에 피었다는 붉은 꽃.', skill: { count: 6, dmg: 1.8 } },
  yingbu: { weapon: '구강왕 대도', hanja: '九江王刀', lore: '죄수에서 왕이 된 장수의 큰 칼.', skill: { count: 3, dmg: 3 } },
  hanxin: { weapon: '국사 병부', hanja: '國士兵符', lore: '나라에 둘도 없는 선비라 불린 대장군의 병부.', skill: { allies: { atk: 0.45, speed: 0.15, time: 6 } } },
  fanzeng: { weapon: '옥결', hanja: '玉玦', lore: '잔치 자리에서 세 번이나 들어 올린 옥고리.', skill: { dmg: 4.5, slow: { amount: 0.5, time: 4 } } },
  xiangyu: { weapon: '패왕극', hanja: '霸王戟', lore: '서초패왕이 오추마 위에서 휘두른 극.', skill: { self: { atk: 1.3, speed: 0.6, time: 7 } } },
  zifang: { weapon: '태공병법', hanja: '太公兵法', lore: '다리 밑 노인 황석공에게 받은 병서.', skill: { count: 5, stun: 1.8 } },
  jibu: { weapon: '천금 철창', hanja: '千金鐵槍', lore: '천금보다 무거운 약속을 지킨 장수의 창.', skill: { radius: 2.6, stun: 1.3 } },
  pengyue: { weapon: '거야 어부궁', hanja: '鉅野漁弓', lore: '거야 호수에서 고기 잡던 시절의 활.', skill: { count: 5, dmg: 2.2 } },
  // 서방
  leonidas: { weapon: '스파르타 방패', hanja: '斯巴達盾', lore: '방패를 들고 돌아오거나, 방패에 실려 돌아오라.', skill: { dmg: 1.6, push: 1.8 } },
  odysseus: { weapon: '영웅의 활', hanja: '英雄弓', lore: '그 말고는 아무도 시위를 걸지 못한 활.', skill: { count: 5, dmg: 2.4 } },
  cleopatra: { weapon: '코브라 왕관', hanja: '蛇冠', lore: '이마에 코브라를 세운 파라오의 관.', skill: { count: 3, charm: 3.5 } },
  hannibal: { weapon: '전투 코끼리', hanja: '戰象', lore: '알프스를 함께 넘은 전투 코끼리.', skill: { dmg: 2.6, stun: 1.4 } },
  caesar: { weapon: '월계관', hanja: '月桂冠', lore: '개선장군에게 씌운 월계수 관.', skill: { dmg: 4, allies: { speed: 0.5, time: 6 } } },
  achilles: { weapon: '헤파이스토스 방패', hanja: '神盾', lore: '대장장이 신이 벼린 방패.', skill: { count: 2, dmg: 4 } },
  alexander: { weapon: '부케팔로스', hanja: '名馬', lore: '누구도 길들이지 못한 말을 소년 알렉산더가 탔다.', skill: { count: 3, dmg: 5 } },
  hector: { weapon: '빛나는 투구', hanja: '閃盔', lore: '투구가 빛나는 헥토르라 불렸다.', skill: { dmg: 2.2, push: 1.5 } },
  scipio: { weapon: '스페인 검', hanja: '西班牙劍', lore: '로마 군단이 들게 된 스페인식 칼.', skill: { count: 3, dmg: 3 } },
  archimedes: { weapon: '쇠 발톱', hanja: '鐵爪', lore: '로마 배를 들어 올려 뒤집었다는 기계.', skill: { count: 3, burn: { dps: 2, time: 4 } } },
  // 전설
  robinhood: { weapon: '셔우드 장궁', hanja: '長弓', lore: '참나무 숲에서 깎은 긴 활.', skill: { count: 3, dmg: 2 } },
  jack: { weapon: '외과용 칼', hanja: '手術刀', lore: '의사였다는 소문만 남은 칼.', skill: { execute: 0.4, dmg: 2.6 } },
  joan: { weapon: '성녀의 깃발', hanja: '聖女旗', lore: '흰 바탕에 백합을 수놓은 깃발.', skill: { allies: { atk: 0.25, speed: 0.25, time: 6 } } },
  attila: { weapon: '전쟁신의 검', hanja: '戰神劍', lore: '땅에서 파낸 전쟁신의 검이라 했다.', skill: { dmg: 2.2, burn: { dps: 1, time: 4 } } },
  arthur: { weapon: '엑스칼리버', hanja: '聖劍', lore: '호수의 여인이 건넨 성검.', skill: { radius: 2.8, dmg: 3.5 } },
  williamtell: { weapon: '텔의 석궁', hanja: '石弓', lore: '사과를 꿰뚫은 석궁.', skill: { dmg: 6 } },
  genghis: { weapon: '술데', hanja: '蘇勒德', lore: '흰 말총을 단 몽골의 수호 깃대.', skill: { count: 6, dmg: 2.5 } },
  napoleon: { weapon: '이각모', hanja: '二角帽', lore: '뿔 두 개 달린 황제의 모자.', skill: { allies: { atk: 0.3, speed: 0.3, time: 6 } } },
  saladin: { weapon: '다마스쿠스 검', hanja: '大馬士革劍', lore: '물결무늬가 흐르는 다마스쿠스 강철 검.', skill: { dmg: 2.6, slow: { amount: 0.55, time: 4 } } },
  richard: { weapon: '사자심왕의 도끼', hanja: '戰斧', lore: '사자심왕이 휘둘렀다는 큰 도끼.', skill: { self: { atk: 1.2, crit: 0.5, time: 6 } } },
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** 스킬 수치를 한 문장으로. */
export function describeSkill(sk: SkillDef): string {
  const x = (k: number) => Math.round(k * 10) / 10;
  const who = sk.area === 'all'
    ? sk.pick === 'random' ? `전장의 적 ${sk.count}명` : sk.pick === 'front' ? `성에 가장 가까운 적 ${sk.count}명`
      : sk.pick === 'strongest' ? `전장에서 체력이 가장 많은 적 ${sk.count}명` : '모든 적'
    : sk.area === 'near' ? `주변 ${sk.radius}칸 안 적`
      : sk.pick === 'strongest' ? `사거리 안 체력이 가장 많은 적${(sk.count ?? 1) > 1 ? ` ${sk.count}명` : ''}` : sk.count ? `사거리 안 앞선 적 ${sk.count === 1 ? '하나' : `${sk.count}명`}` : '사거리 안 모든 적';
  const parts: string[] = [];
  if (sk.execute) return `${who}: 체력이 ${pct(sk.execute)} 이하인 일반 적이면 바로 쓰러뜨리고, 아니면 공격력 ${x(sk.dmg ?? 0)}배 피해`;
  if (sk.dmg) parts.push(`공격력 ${x(sk.dmg)}배 피해${sk.splash ? `(주변 ${sk.splash}칸까지)` : ''}`);
  if (sk.burn) parts.push(`${sk.burn.time}초 동안 불 피해(초당 공격력 ${x(sk.burn.dps)}배)`);
  if (sk.push) parts.push(`${sk.push}칸 밀어냄`);
  if (sk.stun) parts.push(`${sk.stun}초 기절`);
  if (sk.slow) parts.push(`${sk.slow.time}초 동안 이동 속도 -${pct(sk.slow.amount)}`);
  if (sk.charm) parts.push(`${sk.charm}초 동안 홀려 거꾸로 걷게 함`);
  if (sk.vuln) parts.push(`${sk.vuln.time}초 동안 받는 피해 +${pct(sk.vuln.amount)}`);
  const out: string[] = [];
  if (parts.length) out.push(`${who}에게 ${parts.join(', ')}`);
  const buff = (b: { atk?: number; speed?: number; crit?: number; range?: number; time: number }) => [
    b.atk ? `공격력 +${pct(b.atk)}` : '', b.speed ? `공격 속도 +${pct(b.speed)}` : '',
    b.crit ? (b.crit >= 1 ? '모든 공격 치명타' : `치명타 +${pct(b.crit)}`) : '', b.range ? `사거리 +${b.range}` : '',
  ].filter(Boolean).join(', ');
  if (sk.self) out.push(`${sk.self.time}초 동안 ${buff(sk.self)}`);
  if (sk.allies) out.push(`격자의 모든 아군 ${sk.allies.time}초 동안 ${buff(sk.allies)}`);
  if (sk.heal) out.push(`성이 다쳤으면 성 HP +${sk.heal}`);
  if (sk.gold) out.push(`싸우는 동안 금 +${sk.gold}`);
  return out.join('. ');
}

/**
 * 경제(참고작 「협동 삼국지 랜덤 디펜스」와 같은 값).
 * 뽑기 한 번 DRAW_COST원에 등급을 DRAW_WEIGHTS로 추첨한다(일반~고대, 백분율). 정예 이하는 병종을 고루, 희귀 이상은 그 등급 장수를 고루.
 * 같은 등급 셋을 합성하면 MERGE_STEP 확률로 한 단계·두 단계·세 단계 위가 된다.
 */
export const DRAW_COST = 5;
export const DRAW_WEIGHTS = [40, 30, 20, 8.6, 1.1, 0.3] as const;
export const MERGE_COUNT = 3;
export const MERGE_STEP = [92, 7.2, 0.8] as const;
/**
 * 장수 합성에 드는 금(재료의 등급별, 2026-12-13). 병사 합성은 거저다.
 * 사용자: 「고대·전설이 너무 많이 나온다」. 아무 생각 없이 뜨는 합성을 다 눌러도 어려움 22웨이브에 고대가 나왔다(뽑기 한 번이 희귀 0.28명분이고 합성은 값이 없었다).
 * 금을 뽑기에 쓸지, 장수를 올리는 데 쓸지, 강화에 쓸지 고르게 한다.
 * 2026-12-14 사용자: 「합성에 금 드는 건 아닌 듯」. 모두 0으로 돌렸다(희귀 25·전설 75였다). 값을 다시 매기면 합성대와 정보 창에 저절로 보인다.
 */
export const MERGE_COST: readonly number[] = [0, 0, 0, 0, 0, 0, 0];
/**
 * 군세(軍勢, 2026-12-13): 격자에 선 유닛 한 명마다 모든 유닛 공격력 +HOST_ATK. 합성은 셋을 하나로 줄이므로 군세가 깎인다.
 * 예전에는 합성이 늘 이득이라 25웨이브에 격자 35칸 가운데 6명만 서고 가장 높은 장수 하나가 피해의 97%를 냈다.
 */
export const HOST_ATK = 0.02;
/** 팔면 돌려받는 금(등급별). 신화는 제 등급 값의 MYTH_COUNT배다(unitValue). */
export const SELL_VALUE = [1, 2, 3, 8, 20, 50, 200] as const;
/**
 * 웨이브마다 받는 금. 첫 FLAT_ALLOWANCE_WAVES 웨이브는 웨이브가 열릴 때 한꺼번에 받고,
 * 그 뒤로는 그 웨이브 적들이 나눠 들고 와서 쓰러뜨릴 때 받는다.
 */
export const ALLOWANCE = 5;
export const FLAT_ALLOWANCE_WAVES = 5;
/**
 * 혼자 하는 판의 시작 금(참고 게임과 같다, 모두 100): 1~6웨이브가 열릴 때 나눠 받는다. 1웨이브 몫은 판을 열 때 받아 정비 시간에 뽑는다.
 * 2026-12-08 「참고 게임과 최대한 비슷하게」로 바꿨다. 예전에는 처음 25에 웨이브 수당 10이었다.
 */
export const OPENING_GOLD = [40, 20, 10, 10, 10, 10] as const;
/** 웨이브가 열릴 때 받는 금: 시작 금 몫 + 첫 FLAT_ALLOWANCE_WAVES 웨이브의 수당. */
export const waveIncome = (wave: number) => (OPENING_GOLD[wave - 1] ?? 0) + (wave <= FLAT_ALLOWANCE_WAVES ? ALLOWANCE : 0);
/** 판을 열 때 가진 금(1웨이브 몫). */
export const START_GOLD = waveIncome(1);
/** 우두머리를 쓰러뜨리면 받는 금. 전리품으로 유닛 하나(BOSS_LOOT 등급 확률)도 받는다. */
export const BOSS_GOLD = 5;
/** 우두머리 전리품 등급 확률(일반~고대). 30웨이브까지는 전설이 더 잘 나오고, 40웨이브부터는 고대도 나온다(참고작과 같다). */
export const bossLoot = (wave: number): readonly number[] => (wave < 40 ? [0, 0, 60, 30, 10, 0] : [0, 0, 60, 30, 5, 5]);

/**
 * 책략(2026-12-11, 사용자: 「게임적으로 더」): 우두머리를 쓰러뜨릴 때마다 셋 가운데 하나를 고른다(BOON_CHOICES).
 * 판마다 다른 길을 고르게 하는 장치다. 버프(buff)는 격자의 모든 유닛에 늘 붙고 고를 때마다 쌓인다. 나머지는 고르는 순간 한 번 받는다.
 * 싸움은 멈추지 않는다. 고르지 않은 책략은 쌓여 기다린다.
 */
export interface Boon { id: string; name: string; hanja: string; text: string; buff?: Buff; gold?: number; heal?: number; recruit?: Grade; drill?: number }
export const BOON_CHOICES = 3;
export const BOONS: readonly Boon[] = [
  { id: 'might', name: '맹공', hanja: '猛', text: '모든 유닛 공격력 +12%', buff: { atk: 0.12 } },
  { id: 'swift', name: '신속', hanja: '速', text: '모든 유닛 공격 속도 +8%', buff: { speed: 0.08 } },
  { id: 'lethal', name: '필살', hanja: '必', text: '모든 유닛 치명타 +6%', buff: { crit: 0.06 } },
  { id: 'scheme', name: '기책', hanja: '奇', text: '스킬 대기 -6%', buff: { haste: 0.06 } },
  { id: 'behead', name: '참수', hanja: '斬', text: '우두머리에게 주는 피해 +20%', buff: { boss: 0.2 } },
  { id: 'reach', name: '원사', hanja: '遠', text: '모든 유닛 사거리 +0.3칸', buff: { range: 0.3 } },
  { id: 'funds', name: '군자금', hanja: '金', text: '바로 금 +40', gold: 40 },
  { id: 'repair', name: '성벽 보수', hanja: '城', text: '성 HP를 30 되찾는다(가득까지만)', heal: 30 },
  { id: 'recruit', name: '초현', hanja: '賢', text: '전설 장수 한 명이 찾아온다', recruit: 4 },
  { id: 'drill', name: '조련', hanja: '鍊', text: '세 강화 묶음을 한 단계씩 거저 올린다', drill: 1 },
];
export const BOON_BY_ID: Record<string, Boon> = Object.fromEntries(BOONS.map(b => [b.id, b]));

/**
 * 강화(참고작과 같은 값): 등급 묶음(병사 일반~정예 / 희귀·전설 / 고대)마다 금을 내고 단계를 올린다.
 * 한 단계에 그 묶음 유닛의 기본 공격력 +40%. 값은 묶음마다 base + perLevel × 지금 단계.
 * 2026-12-11 사용자: 「업그레이드가 20까지밖에 없어 금방 해 버린다」. 상한을 없애고, UPGRADE_STEEP단계부터는 값이 가파르게 오른다(upgradePrice).
 */
export const UPGRADE_GROUPS: readonly { name: string; grades: readonly Grade[]; base: number; perLevel: number }[] = [
  { name: '병사', grades: [0, 1, 2], base: 5, perLevel: 2 },
  { name: '희귀·전설', grades: [3, 4], base: 10, perLevel: 4 },
  { name: '고대', grades: [5, 6], base: 20, perLevel: 8 },
];
export const UPGRADE_ATK = 0.4;
export const UPGRADE_STEEP = 20;
/** lv단계에서 한 단계 올리는 값: UPGRADE_STEEP부터는 넘은 단계의 제곱만큼 더 든다. */
export const upgradePrice = (group: number, lv: number) => {
  const g = UPGRADE_GROUPS[group], over = Math.max(0, lv - UPGRADE_STEEP + 1);
  return g.base + g.perLevel * (lv + over * over);
};
/** 강화를 한 단계 되돌리면 그 단계에 낸 금의 이만큼(내림)을 돌려받는다(참고 게임과 같다). */
export const UPGRADE_REFUND = 0.8;
/** 이 웨이브를 넘기면 클리어로 기록한다(참고 게임과 같다). 판은 마지막 웨이브의 장각까지 이어진다. */
export const CLEAR_WAVE = 90;
/** 이 웨이브는 시계 없이 적을 모두 쓰러뜨려야 넘어간다(참고 게임의 60라운드와 같다). 마지막 웨이브도 그렇다. */
export const HOLD_WAVE = 60;
export const upgradeGroupOf = (grade: number) => UPGRADE_GROUPS.findIndex(g => g.grades.includes(grade as Grade));

/**
 * 적 세력(2026-12-11 사용자: 「웨이브별 적군 캐릭터 추가」). 웨이브 구간마다 다른 세력이 온다. 세력마다 일반 다섯(병과는 같다)과 우두머리 셋.
 * 체력·걸음은 세력이 달라도 같다(생김새와 이름만 다르다). 그래서 세력을 늘려도 밸런스를 다시 잴 필요가 없다.
 * 남만의 우두머리 셋(축융·올돌골·맹획)은 아군 장수이기도 하다(맹획은 일곱 번 잡힌 끝에 귀순한 인물). 다른 세력의 우두머리는 아군에 없는 인물만 쓴다.
 */
export type EnemyFaction = 'huangjin' | 'dong' | 'yuan' | 'nanman';
type Rank = 'soldier' | 'brute' | 'rider' | 'bowman' | 'sorcerer';
export type EnemyKind = Rank | 'zhangbao' | 'zhangliang' | 'zhangjiao'
  | `dong-${Rank}` | 'guosi' | 'lijue' | 'liru' | 'huaxiong' | 'lubu' | 'dongzhuo'
  | `yuan-${Rank}` | 'chunyuqiong' | 'gaolan' | 'shenpei'
  | 'xiahoudun' | 'zhanghe' | 'xuhuang' | 'zhangliao' | 'xuchu' | 'xiahouyuan' | 'caocao'
  | `nanman-${Rank}` | 'zhurong' | 'wutugu' | 'menghuo';
/**
 * 적 병과. 우리와 같은 다섯 병과로 나온다(참고 게임과 같다). 웨이브마다 한 병과가 많이 나오고(예고된다), 상성 고리(ROLE_CYCLE)를 탄다.
 * 우두머리는 그 웨이브의 병과를 따른다(Spawn.cls).
 */
export type EnemyClass = Role;
export const ENEMY_CLASSES: Record<EnemyClass, { name: string; kind: Rank; text: string }> = {
  sword: { name: '검병', kind: 'brute', text: '큰 칼을 휘두르는 황건 장사' },
  spear: { name: '창병', kind: 'soldier', text: '죽창을 든 황건병' },
  cavalry: { name: '기병', kind: 'rider', text: '빠르게 길을 도는 기마' },
  archer: { name: '궁병', kind: 'bowman', text: '활을 멘 황건 궁수' },
  strategist: { name: '책사', kind: 'sorcerer', text: '부적과 요술을 쓰는 태평도 도사' },
};
/** 나오는 웨이브 순서(앞의 것부터 열린다): 1~2웨이브는 창병만, 3웨이브부터 하나씩 더해 6웨이브에 다섯이 다 나온다. */
export const CLASS_ORDER: readonly EnemyClass[] = ['spear', 'sword', 'cavalry', 'archer', 'strategist'];
/**
 * 상성(참고 게임과 같다): 고리(검 → 창 → 기병 → 궁 → 책략 → 검)에서 바로 다음 병과에 +60%, 그다음에 +25%,
 * 거꾸로 두 칸 앞 병과에 −20%, 바로 앞 병과에 −40%. 우두머리에게는 두 배로 세게(+120% · +50% · −40% · −80%, 아래로 0.1배까지).
 */
const COUNTER_STEP = [0, 0.6, 0.25, -0.2, -0.4] as const;
const BOSS_COUNTER_STEP = [0, 1.2, 0.5, -0.4, -0.8] as const;
/** 우리 병과 → 적 병과의 피해 가감(+0.6은 1.6배). 화면에 쓰는 표. */
export const COUNTER: Record<Role, Record<EnemyClass, number>> = Object.fromEntries(ROLE_CYCLE.map((r, i) =>
  [r, Object.fromEntries(ROLE_CYCLE.map((c, j) => [c, COUNTER_STEP[(j - i + 5) % 5]]))])) as Record<Role, Record<EnemyClass, number>>;
/** 우리 병과가 이 병과 적에게 주는 피해 배수. 병과가 없으면 1. */
export const counterOf = (role: Role, cls: EnemyClass | undefined, boss = false) => {
  if (!cls) return 1;
  const k = (ROLE_CYCLE.indexOf(cls) - ROLE_CYCLE.indexOf(role) + 5) % 5;
  return Math.max(0.1, 1 + (boss ? BOSS_COUNTER_STEP : COUNTER_STEP)[k]);
};
/**
 * 적 걸음 바탕(칸/초). 기병은 1.1배, 우두머리는 0.65배. 참고 게임과 같은 2칸/초다.
 * 진지 둘레를 도는 시간(42칸, 21초)이 참고 게임과 같다. 참고 게임은 진지를 빠져나간 뒤 성까지 17칸쯤 더 걷지만(맞지 않는다),
 * 우리 성은 진지 바로 왼쪽에 붙어 있어 빠져나가면 곧 성을 친다. 3단계까지는 55칸을 1.8칸/초로 걸었다.
 */
const WALK = 2;
/**
 * stand: 아군에도 있는 우두머리(2·3장)의 같은 인물 아군 시트. 적 시트(enemy-<kind>)가 없을 때 대신 쓰고(걷는 줄이 없어 대기 동작으로 걷는다),
 * 적 판을 자를 때 그 장수의 병과로 키를 맞춘다(units.mjs). 2026-12-15부터 10명 모두 적 시트가 있어 그쪽을 쓴다(art.ts enemySheetId).
 */
export const ENEMIES: Record<EnemyKind, { name: string; hp: number; speed: number; boss?: boolean; cls?: EnemyClass; stand?: string }> = {
  // 참고 게임처럼 병과가 달라도 체력·걸음이 같다(기병만 조금 빠르다). hp는 1웨이브 기준이고 웨이브마다 hpScale만큼 는다(우두머리도).
  // 성에 닿으면 깎는 양은 등급으로 정한다(ENEMY_TIERS, BOSS_LEAK).
  soldier: { name: '황건 창병', hp: 100, speed: WALK, cls: 'spear' },
  brute: { name: '황건 장사', hp: 100, speed: WALK, cls: 'sword' },
  rider: { name: '황건 기병', hp: 100, speed: WALK * 1.1, cls: 'cavalry' },
  bowman: { name: '황건 궁수', hp: 100, speed: WALK, cls: 'archer' },
  sorcerer: { name: '황건 도사', hp: 100, speed: WALK, cls: 'strategist' },
  // 우두머리는 일반 적의 약 11.5배(참고 게임의 등급 배율 11). 2026-12-11까지는 혼자 하는 판 2배를 곱한 23배였는데,
  // 놓치면 성 HP 60이 깎이는 우두머리가 20~40웨이브의 벽이 되어 절반으로 낮췄다(DIFFICULTIES의 후반 가중 참고).
  zhangbao: { name: '장보', hp: 1000, speed: WALK * 0.65, boss: true },
  zhangliang: { name: '장량', hp: 1150, speed: WALK * 0.65, boss: true },
  // 장각은 30웨이브 우두머리다(마지막은 맹획). 그 자리에 나오던 장보와 체력이 같다.
  zhangjiao: { name: '장각', hp: 1000, speed: WALK * 0.65, boss: true },
  // 동탁군(서량군).
  'dong-soldier': { name: '서량 창병', hp: 100, speed: WALK, cls: 'spear' },
  'dong-brute': { name: '서량 도부수', hp: 100, speed: WALK, cls: 'sword' },
  'dong-rider': { name: '서량 철기', hp: 100, speed: WALK * 1.1, cls: 'cavalry' },
  'dong-bowman': { name: '강족 궁수', hp: 100, speed: WALK, cls: 'archer' },
  'dong-sorcerer': { name: '서량 모사', hp: 100, speed: WALK, cls: 'strategist' },
  // 40~90웨이브 우두머리의 체력은 그 자리에 나오던 장보(1000)·장량(1150)과 같다(세력을 넣으며 밸런스가 바뀌지 않게).
  guosi: { name: '곽사', hp: 1150, speed: WALK * 0.65, boss: true },
  lijue: { name: '이각', hp: 1000, speed: WALK * 0.65, boss: true },
  liru: { name: '이유', hp: 1150, speed: WALK * 0.65, boss: true },
  // 2장 우두머리(v2.0 9단계). 체력은 같은 자리의 1장 우두머리와 맞춘다(20웨이브 장량 1150, 마지막 웨이브 1300). 여포는 말을 타 조금 빠르다.
  huaxiong: { name: '화웅', hp: 1150, speed: WALK * 0.65, boss: true, stand: 'huaxiong' },
  lubu: { name: '여포', hp: 1300, speed: WALK * 0.75, boss: true, stand: 'lubu' },
  dongzhuo: { name: '동탁', hp: 1300, speed: WALK * 0.6, boss: true, stand: 'dongzhuo' },
  // 3장 우두머리(v3.0 14단계): 조조와 위나라 장수. 적 그림이 없어 아군 시트를 빌린다. 체력은 2장 같은 자리 우두머리와 맞춘다
  // (10·20·30웨이브 1150, 40 1300, 50의 둘 1000·1150, 마지막 1300). 말 탄 장수(하후돈·장료·서황)는 여포처럼 조금 빠르다.
  xiahoudun: { name: '하후돈', hp: 1150, speed: WALK * 0.75, boss: true, stand: 'xiahoudun' },
  zhanghe: { name: '장합', hp: 1150, speed: WALK * 0.65, boss: true, stand: 'zhanghe' },
  xuhuang: { name: '서황', hp: 1150, speed: WALK * 0.75, boss: true, stand: 'xuhuang' },
  zhangliao: { name: '장료', hp: 1300, speed: WALK * 0.75, boss: true, stand: 'zhangliao' },
  xuchu: { name: '허저', hp: 1000, speed: WALK * 0.65, boss: true, stand: 'xuchu' },
  xiahouyuan: { name: '하후연', hp: 1150, speed: WALK * 0.65, boss: true, stand: 'xiahouyuan' },
  caocao: { name: '조조', hp: 1300, speed: WALK * 0.6, boss: true, stand: 'caocao' },
  // 원소군(하북군).
  'yuan-soldier': { name: '하북 창병', hp: 100, speed: WALK, cls: 'spear' },
  'yuan-brute': { name: '하북 대극사', hp: 100, speed: WALK, cls: 'sword' },
  'yuan-rider': { name: '하북 중기병', hp: 100, speed: WALK * 1.1, cls: 'cavalry' },
  'yuan-bowman': { name: '하북 노수', hp: 100, speed: WALK, cls: 'archer' },
  'yuan-sorcerer': { name: '하북 참모', hp: 100, speed: WALK, cls: 'strategist' },
  chunyuqiong: { name: '순우경', hp: 1000, speed: WALK * 0.65, boss: true },
  gaolan: { name: '고람', hp: 1150, speed: WALK * 0.65, boss: true },
  shenpei: { name: '심배', hp: 1000, speed: WALK * 0.65, boss: true },
  // 남만군. 100웨이브의 둘과 마지막 웨이브 맹획의 체력은 그 자리에 나오던 장보·장량·장각과 같다.
  'nanman-soldier': { name: '남만 창병', hp: 100, speed: WALK, cls: 'spear' },
  'nanman-brute': { name: '남만 거한병', hp: 100, speed: WALK, cls: 'sword' },
  'nanman-rider': { name: '남만 맹수기병', hp: 100, speed: WALK * 1.1, cls: 'cavalry' },
  'nanman-bowman': { name: '남만 독궁병', hp: 100, speed: WALK, cls: 'archer' },
  'nanman-sorcerer': { name: '남만 주술사', hp: 100, speed: WALK, cls: 'strategist' },
  zhurong: { name: '축융', hp: 1000, speed: WALK * 0.65, boss: true },
  wutugu: { name: '올돌골', hp: 1150, speed: WALK * 0.65, boss: true },
  menghuo: { name: '맹획', hp: 1300, speed: WALK * 0.65, boss: true },
};
/** 마지막 웨이브의 우두머리와, 그 앞 우두머리 웨이브에 함께 나오는 둘. 평정 뒤 추가 웨이브에도 이들이 다시 나온다. */
export const FINAL_BOSS: EnemyKind = 'menghuo';
export const FINAL_PAIR: readonly EnemyKind[] = ['zhurong', 'wutugu'];

/** 세력이 오는 웨이브 구간(from부터 다음 구간 앞까지)과 그 구간 우두머리(열 웨이브마다 차례로). */
export interface WaveSection { id: EnemyFaction; name: string; from: number; bosses?: readonly EnemyKind[] }
export const ENEMY_FACTIONS: readonly WaveSection[] = [
  { id: 'huangjin', name: '황건적', from: 1, bosses: ['zhangbao', 'zhangliang', 'zhangjiao'] },
  { id: 'dong', name: '동탁군', from: 31, bosses: ['guosi', 'lijue', 'liru'] },
  { id: 'yuan', name: '원소군', from: 61, bosses: ['chunyuqiong', 'gaolan', 'shenpei'] },
  { id: 'nanman', name: '남만군', from: 91 },
];
/**
 * 장마다 웨이브 구간(CHAPTER_SECTIONS, 없으면 1장의 ENEMY_FACTIONS). 2장은 모두 동탁군이고 자리 이름으로 나뉜다.
 * 2장 우두머리: 10 곽사, 20 화웅(사수관), 30 이유, 40 여포(호뢰관), 50 이각·곽사, 60 동탁. 50·60은 finale(CHAPTER_FINALES)가 정한다.
 */
const CHAPTER_SECTIONS: Partial<Record<number, readonly WaveSection[]>> = {
  2: [
    { id: 'dong', name: '사수관', from: 1, bosses: ['guosi', 'huaxiong'] },
    { id: 'dong', name: '호뢰관', from: 21, bosses: ['liru', 'lubu'] },
    { id: 'dong', name: '낙양', from: 41 },
  ],
  // 3장 적벽대전: 조조에게 넘어간 하북군(원소군 그림). 북쪽 병사들이 배멀미를 해 배를 쇠사슬로 묶었다(연의의 연환계).
  // 10 하후돈, 20 장합(장판파), 30 서황, 40 장료(삼강구), 50 허저·하후연, 60 조조.
  3: [
    { id: 'yuan', name: '장판', from: 1, bosses: ['xiahoudun', 'zhanghe'] },
    { id: 'yuan', name: '삼강구', from: 21, bosses: ['xuhuang', 'zhangliao'] },
    { id: 'yuan', name: '적벽', from: 41 },
  ],
};
/** 그 웨이브의 구간(세력·이름). 추가 웨이브(마지막 웨이브 뒤)도 마지막 구간이다. */
export const factionOf = (wave: number, chapter = 1): WaveSection => {
  const list = CHAPTER_SECTIONS[chapter] ?? ENEMY_FACTIONS;
  return [...list].reverse().find(f => wave >= f.from) ?? list[0];
};
/** 그 웨이브에 그 병과로 나오는 적. */
export const enemyKindOf = (cls: EnemyClass, wave: number, chapter = 1): EnemyKind => {
  const f = factionOf(wave, chapter).id, rank = ENEMY_CLASSES[cls].kind;
  return f === 'huangjin' ? rank : `${f}-${rank}`;
};

/**
 * 적 등급(참고 게임과 같다). 우두머리가 아닌 적은 나올 때 등급을 굴린다: 전설 → 정예 → 희귀 순으로,
 * from 웨이브부터 base + per × (웨이브 − from) 확률. 체력·처치 금·성에 닿았을 때 깎는 양·걸음이 등급을 따른다.
 * 적의 등급 사다리는 유닛과 달리 희귀 < 정예 < 전설이다(참고 게임 그대로).
 */
export interface EnemyTier { name: string; hp: number; gold: number; leak: number; speed: number; color: string; from: number; base: number; per: number }
export const ENEMY_TIERS: readonly EnemyTier[] = [
  { name: '', hp: 1, gold: 0, leak: 2, speed: 1, color: '', from: 0, base: 0, per: 0 },
  { name: '희귀', hp: 3, gold: 1, leak: 4, speed: 0.95, color: '#b06cff', from: 3, base: 0.03, per: 0.006 },
  { name: '정예', hp: 7, gold: 1, leak: 4, speed: 0.9, color: '#4aa8ff', from: 12, base: 0.02, per: 0.005 },
  { name: '전설', hp: 16, gold: 2, leak: 8, speed: 0.85, color: '#ffcf3a', from: 25, base: 0.01, per: 0.003 },
];
/** 그 웨이브에 적이 이 등급(1~3)으로 나올 확률. */
export const tierChance = (tier: number, wave: number) => {
  const t = ENEMY_TIERS[tier];
  return wave < t.from ? 0 : Math.min(1, t.base + t.per * (wave - t.from));
};
/** 우두머리가 성에 닿으면 깎는 성 HP(참고 게임과 같다). */
export const BOSS_LEAK = 60;

/**
 * 나올 적 하나. wave는 몇 웨이브 적인지(「다음 웨이브」로 앞당기면 앞 웨이브의 남은 적과 한 줄에 선다. 없으면 지금 웨이브).
 * gold는 이 적이 들고 오는 웨이브 수입 몫(쓰러뜨리면 받는다), tier는 적 등급(ENEMY_TIERS, 없으면 일반).
 */
export interface Spawn { at: number; kind: EnemyKind; gold?: number; wave?: number; tier?: number; /** 우두머리의 병과(그 웨이브 병과). */ cls?: EnemyClass; /** 전황이 곱하는 체력·걸음(WAVE_TRAITS). */ hpx?: number; spx?: number }

/**
 * 전황(2026-12-11, 사용자: 「게임적으로 더」): 우두머리가 없는 웨이브 셋에 하나꼴로(TRAIT_FROM웨이브부터) 그 웨이브만의 사정이 붙는다.
 * 어느 웨이브에 무엇이 붙는지는 판 씨앗으로 정해져 미리 예고한다(waveTrait). 전황 웨이브는 금을 TRAIT_GOLD만큼 더 들고 온다(보급대는 더 많이).
 */
export interface WaveTrait { id: string; name: string; hanja: string; text: string; hp?: number; speed?: number; count?: number; gold?: number }
export const TRAIT_FROM = 8;
export const TRAIT_GOLD = 2;
export const WAVE_TRAITS: readonly WaveTrait[] = [
  { id: 'iron', name: '철갑', hanja: '鐵', text: '적 체력 +35%', hp: 1.35 },
  { id: 'rush', name: '급습', hanja: '急', text: '적 걸음 +25%', speed: 1.25 },
  { id: 'horde', name: '대군', hanja: '衆', text: '적 수 +40%', count: 1.4 },
  { id: 'supply', name: '보급대', hanja: '糧', text: '금을 6 더 들고 온다', gold: 6 },
];

/**
 * 난이도(참고 게임처럼 둘 다 110웨이브). 쉬움은 바탕 체력이 어려움의 78%이고 후반 가중도 작다(마지막 웨이브에서 어려움의 66%).
 * 적 체력 배수는 hp × (1 + growth·n + quad·n² + cube·n³) × 후반 가중(n = 웨이브 - 1, hpScale). count는 적 수 배수.
 * cube는 초반을 건드리지 않고 후반만 가파르게 한다(2차 항을 키우면 5~10웨이브부터 무너지는 판이 많았다).
 */
export type Difficulty = 'easy' | 'hard' | 'quick';
export interface DifficultyDef { id: Difficulty; name: string; seal: string; waves: number; castle: number; hp: number; growth: number; quad: number; cube: number; late: number; count: number; score: number; text: string; /** 한 판에 걸리는 시간(메뉴 안내). */ minutes: string; /** 마지막 웨이브의 우두머리와 그 앞 우두머리 웨이브의 둘(없으면 맹획과 축융·올돌골). */ finale?: { boss: EnemyKind; pair: readonly EnemyKind[] } }
/**
 * 적 체력 바탕과 곡선. 봇 승률로 맞춘다. 아래는 어려움 바탕의 기록이다(그때 쉬움은 어려움의 0.7배였다).
 * 0.6 / 0.469(2026-12-11): 우두머리 체력을 절반으로 낮추고 후반 가중을 넣으며 어려움 0.67 → 0.6. 쉬움은 그대로 0.469(= 0.67 × 0.7).
 * 1.45: 7×5 진지·한 겹 길(3단계)에서 궁병·책사가 가운데서도 길에 닿아 1.3이면 봇 평정이 32%로 뛰었다. 1.45로 13%(60판).
 * 0.85: 4단계에서 병과 시너지(병사도 한 명씩 세던 +45% 따위)와 사건 버프가 빠지고 스킬 대기가 사거리 안에서만 흘러 1.45면 봇 평정이 0%가 되었다. 0.85로 어려움 13%, 쉬움 31%(100판). 리뷰 뒤 스킬 강화가 겹치지 않게 고치자 어려움 6%로 떨어져 0.79로 내렸다: 어려움 13%, 쉬움 49%(100판). 지도를 참고 게임과 같게(진지 안 길 53 → 42칸, 걸음 1.8 → 2) 바꾸자 적이 진지 안에 머무는 시간이 29초에서 21초로 줄어 어려움 6%가 되어 0.67로 내렸다: 어려움 12%, 쉬움 44%(100판).
 * 2026-12-14: 합성 값을 없앤 뒤 봇 60판이 쉬움 37%·어려움 13%·단판 32%. 쉬움 0.6 → 0.7(100판 20%), 단판 1.5 → 1.15(55%), 어려움은 그대로.
 *   쉬움은 0.63이면 35%로 거의 그대로다. 봇이 50웨이브 안팎에서 지므로 후반 가중(0.55·0.65)도 승률을 못 바꿨다(29~31%). 그래서 바탕을 올렸고, 첫 웨이브는 어려움의 0.93배가 되었다(차이는 후반 가중에서 난다).
 */
const HARD_HP = 0.75;
const EASY_HP = 0.7;
const QUICK_HP = 1.15;
const CURVE = { growth: 0.32, quad: 0.018, cube: 0.0009 };
/**
 * 후반 가중(2026-12-11): 이 웨이브부터 마지막 웨이브까지 적 체력이 곧게 더 붙어 마지막에 (1 + late)배가 된다.
 * 그전에는 봇이 지는 판이 21~50웨이브에 몰리고 60웨이브를 넘긴 판은 거의 다 평정했다(300판: 쉬움 평정 48%, 어려움 15%, 61웨이브 뒤에 진 판은 6%·5%).
 * 중반 벽은 우두머리였다(성 HP 손실의 절반 남짓이 20~40웨이브 우두머리). 우두머리 체력을 절반으로 낮추고(ENEMIES) 그만큼을 후반 가중으로 옮겼다.
 * 300판: 쉬움 평정 42%·도달 가운데 91, 어려움 12%·59(예전 37). 61웨이브 뒤에 진 판이 쉬움 27%, 어려움 34%로 늘었다.
 */
export const LATE_FROM = 50;
export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  // 참고작처럼 판이 길다. 수입이 웨이브마다 금 ALLOWANCE로 고정이라 아군은 뽑기·합성·강화로 꾸준히(대략 웨이브에 비례해) 세지므로,
  // 적 체력도 지수가 아니라 다항식으로 붙인다(참고작도 1차 위주의 곡선이다).
  // 성 HP는 두 난이도 모두 100이다(2026-12-08, 사용자: 「성 HP가 너무 낮음」 → 「100으로 고정, 난이도로 밸런스 조절」). 예전 25·15.
  easy: { id: 'easy', name: '쉬움', seal: '易', waves: 110, castle: 100, hp: EASY_HP, ...CURVE, late: 0.4, count: 2, score: 1, text: '110웨이브 · 적 체력이 낮아요. 처음엔 여기서.', minutes: '40~70' },
  hard: { id: 'hard', name: '어려움', seal: '難', waves: 110, castle: 100, hp: HARD_HP, ...CURVE, late: 0.7, count: 2, score: 2, text: '110웨이브 · 적이 제 체력 그대로 와요.', minutes: '40~70' },
  // 단판(2026-12-11, 사용자: 한 판 40~70분은 휴대폰에서 끝까지 가기 어렵다): 황건적 구간 30웨이브만. 20웨이브에 장보·장량, 30웨이브에 장각.
  // 본편 곡선으로는 30웨이브가 너무 쉬워 바탕 체력을 올렸다(QUICK_HP, 봇으로 맞춘다). 후반 가중은 쓰지 않는다(LATE_FROM보다 짧다).
  quick: { id: 'quick', name: '단판', seal: '速', waves: 30, castle: 100, hp: QUICK_HP, ...CURVE, late: 0, count: 2, score: 1, text: '30웨이브 · 황건적 장각까지. 짧게 한 판.', minutes: '10~15', finale: { boss: 'zhangjiao', pair: ['zhangbao', 'zhangliang'] } },
};
/**
 * 위험 조건(v2.0 11단계, 리스크 조합): 판을 열 때 골라 켜고, 켠 만큼 점수를 더 받는다(점수 × (1 + 켠 것들의 score 합)).
 * 평정한 뒤 다시 할 이유를 주려는 것이라 한 번이라도 평정한 사람에게만 메뉴에 보인다. 오늘의 출진에는 붙지 않는다.
 * 값과 점수 몫은 봇으로 잰 승률 하락에 맞췄다(1장 쉬움 100판, 끈 판 24%): 철갑 13%·강행군 12%·폭군 12%·군량난 10%는 +25%,
 * 허물어진 성 16%는 +15%. 다섯을 다 켜면 점수 ×2.15.
 */
export type RiskId = 'armor' | 'march' | 'ruin' | 'famine' | 'tyrant';
export interface RiskDef { id: RiskId; name: string; hanja: string; text: string; score: number }
export const RISKS: Record<RiskId, RiskDef> = {
  armor: { id: 'armor', name: '철갑', hanja: '鐵甲', text: '적 체력 +15%', score: 0.25 },
  march: { id: 'march', name: '강행군', hanja: '強行', text: '적 걸음 +15%', score: 0.25 },
  tyrant: { id: 'tyrant', name: '폭군', hanja: '暴君', text: '우두머리 체력 +60%', score: 0.25 },
  ruin: { id: 'ruin', name: '허물어진 성', hanja: '廢城', text: '성 HP 절반', score: 0.15 },
  famine: { id: 'famine', name: '군량난', hanja: '兵糧', text: '웨이브 군자금 −25%', score: 0.25 },
};
export const RISK_IDS = Object.keys(RISKS) as RiskId[];
/** 위험 조건의 세기(엔진이 쓴다). */
export const RISK_ENEMY_HP = 1.15;
export const RISK_SPEED = 1.15;
export const RISK_CASTLE = 0.5;
export const RISK_INCOME = 0.75;
export const RISK_BOSS_HP = 1.6;
/** 켠 위험 조건들의 점수 배수. */
export const riskScore = (risks: readonly RiskId[] | undefined) => 1 + (risks ?? []).reduce((n, r) => n + RISKS[r].score, 0);
/** 점수 배수 글: 「×1.5」, 「×1.25」. */
export const riskMultText = (risks: readonly RiskId[] | undefined) => `×${riskScore(risks).toFixed(2).replace(/0$/, '')}`;
/**
 * 장(章, v2.0). 장마다 적·우두머리·전장이 다르고 기록(최고 점수)도 따로 남는다. 1장은 예전 기록 이름('campaign'·'endless')을 그대로 쓴다.
 * 앞 장(after)을 평정해야 열린다. ready가 false인 장은 아직 웨이브가 없어 메뉴에 「준비 중」으로만 보이고 출진할 수 없다.
 * 2장 반동탁 연합은 v2.0 10단계(밸런스)에서 열었다.
 */
export type ChapterId = 1 | 2 | 3;
export interface ChapterDef {
  id: ChapterId; name: string; hanja: string; ready: boolean; after?: ChapterId;
  /** 메뉴 소개(1장은 난이도의 웨이브 수를 넣어 메뉴가 쓴다). */ lead?: string;
  /** 길 위의 관문(2장 호뢰관). 없으면 길이 막힘 없이 성문까지 이어진다. */ gate?: GateDef;
  /** 길 위의 강(3장 장강). 그 구간의 적은 배를 타고 쇠사슬로 묶여 온다(RiverDef). */ river?: RiverDef;
  /** 난이도마다 웨이브 수·메뉴 설명·걸리는 시간·마지막 우두머리(없으면 DIFFICULTIES 그대로, 1장). */
  modes?: Record<Difficulty, ChapterMode>;
  /** 평정 알림(결과 창 머리글): 본편과 단판. 우두머리 이름표(waveName)에 쓸 칭호. */
  win: { full: string; quick: string };
  titles?: Partial<Record<EnemyKind, string>>;
}
export interface ChapterMode {
  waves: number; text: string; minutes: string; finale: { boss: EnemyKind; pair: readonly EnemyKind[] };
  /** 적 체력 곡선 전체에 곱하는 배수(없으면 1). 같은 난이도라도 장마다 판의 결이 달라(관문 등) 장마다 맞춘다. */ hp?: number;
  /** 후반 가중(마지막 웨이브에서 1 + late배). 없으면 난이도의 late. */ late?: number;
}
/**
 * 관문(v2.0 8단계, 2장 호뢰관): 순환로 위 거리 d(바퀴마다 같은 자리)에 선다. 관문이 서 있는 동안 적은 그 앞에 줄지어 멈춰
 * 관문을 친다(성에 닿을 때 깎는 양 × GATE_HIT를 1초마다). HP가 다하면 무너져 적이 지나가고, 다음 웨이브가 열릴 때 다시 세운다.
 * 적이 한곳에 모이므로 관문 둘레에 광역(책사)·관통(창)을 세우는 판이 된다. 우리 편이 지키는 관문이라 장수가 관문 위에 서지는 않는다.
 */
export interface GateDef { name: string; hanja: string; d: number; hp: number }
/** 관문 앞에 선 적이 1초에 깎는 관문 HP: 그 적이 성에 닿으면 깎는 양(등급 2·4·4·8, 우두머리 BOSS_LEAK)의 이만큼. */
export const GATE_HIT = 0.5;
/** 관문 한가운데에서 이만큼(칸) 앞에 첫 적이 서고, 뒤로 GATE_QUEUE칸씩 GATE_SLOTS명까지 줄을 선다(그 뒤는 겹쳐 선다). */
export const GATE_GAP = 0.45;
export const GATE_QUEUE = 0.3;
export const GATE_SLOTS = 8;
/**
 * 강(v3.0 13단계, 3장 장강): 순환로 위 거리 from~to(바퀴마다 같은 자리, 위쪽 변)가 강이다. 그 구간의 적은 배를 탄다.
 * - 연환선: 조조의 배는 쇠사슬로 묶여 있어, 강 위의 적 하나에 불이 붙으면 강 위의 모든 적에게 같은 불이 번진다(번진 불도 붙인 장수 몫).
 * - 배 위의 적은 검병·창병(길가 칸에 서는 근접 병과)에게 받는 피해가 RIVER_MELEE배다. 칼과 창이 배에 잘 닿지 않는다.
 * 그래서 위쪽 길가에는 궁병·책사·불을 쓰는 장수를 세우고, 근접 병과는 다른 변에 세우는 판이 된다.
 */
export interface RiverDef { name: string; hanja: string; from: number; to: number }
export const RIVER_MELEE = 0.6;
export const CHAPTERS: Record<ChapterId, ChapterDef> = {
  1: { id: 1, name: '난세 평정', hanja: '亂世', ready: true, win: { full: '맹획을 쓰러뜨렸습니다. 난세 평정!', quick: '장각을 쓰러뜨렸습니다. 황건 토벌!' }, titles: { menghuo: '남만왕 맹획', zhangjiao: '천공장군 장각' } },
  // 호뢰관은 위쪽 변 한가운데(첫 바퀴 7칸, 둘째 바퀴 35칸). 오른쪽에서 들어와 위로 꺾은 적이 처음 만나는 곧은길이다.
  // 2장은 60웨이브(1장 110의 절반 남짓, 한 판 25~40분), 단판은 사수관 화웅까지 20웨이브.
  // 관문이 무너질 때 몰리는 탓에 21~40웨이브에서 지는 판이 1장보다 많고, 넘긴 판은 짧은 곡선이라 쉽게 이겼다.
  // 그래서 체력 바탕은 1장과 같게 두고 후반 가중(50~60웨이브, 동탁 앞)을 올려 1장과 비슷한 평정률로 맞췄다(10단계).
  2: {
    id: 2, name: '반동탁 연합', hanja: '討董', ready: true, after: 1, lead: '호뢰관을 지켜 동탁군을 막고, 제후들과 함께 낙양으로 가요.',
    gate: { name: '호뢰관', hanja: '虎牢', d: 7, hp: 100 },
    modes: {
      easy: { waves: 60, text: '60웨이브 · 적 체력이 낮아요. 동탁까지.', minutes: '25~40', late: 1, finale: { boss: 'dongzhuo', pair: ['lijue', 'guosi'] } },
      hard: { waves: 60, text: '60웨이브 · 적이 제 체력 그대로 와요.', minutes: '25~40', late: 1.4, finale: { boss: 'dongzhuo', pair: ['lijue', 'guosi'] } },
      quick: { waves: 20, text: '20웨이브 · 사수관 화웅까지. 짧게 한 판.', minutes: '8~12', hp: 1.12, finale: { boss: 'huaxiong', pair: ['lijue', 'guosi'] } },
    },
    win: { full: '동탁을 쓰러뜨렸습니다. 반동탁 연합 승리!', quick: '화웅을 베었습니다. 사수관 돌파!' },
    titles: { huaxiong: '사수관의 화웅', lubu: '호뢰관의 여포', dongzhuo: '상국 동탁' },
  },
  // 3장 적벽대전(v3.0). 13단계는 장강(위쪽 변, 첫 바퀴 3~11칸·둘째 바퀴 31~39칸)만 넣었다. 웨이브·우두머리는 14단계, 여는 것은 15단계.
  // 15단계(봇, 맞추기 전 쉬움 16%·어려움 7%·단판 64%): 장강에서 검·창이 약해져 본편은 2장보다 어렵고,
  // 단판(20웨이브)은 연환선 불 번짐이 일찍 먹혀 쉬웠다. 후반 가중을 낮추고(쉬움 1 → 0.9, 어려움 1.4 → 1.25) 단판 체력을 올렸다(1.12 → 1.32).
  // 봇: 쉬움 23%·어려움 10%·단판 56%(200판). 1장 18%·13%, 2장 21%·11%·58%와 비슷하다.
  3: {
    id: 3, name: '적벽대전', hanja: '赤壁', ready: true, after: 2, lead: '장강을 건너오는 조조의 연환선을 불태우고 강동을 지켜요.',
    river: { name: '장강', hanja: '長江', from: 3, to: 11 },
    modes: {
      easy: { waves: 60, text: '60웨이브 · 적 체력이 낮아요. 조조까지.', minutes: '25~40', late: 0.9, finale: { boss: 'caocao', pair: ['xuchu', 'xiahouyuan'] } },
      hard: { waves: 60, text: '60웨이브 · 적이 제 체력 그대로 와요.', minutes: '25~40', late: 1.25, finale: { boss: 'caocao', pair: ['xuchu', 'xiahouyuan'] } },
      quick: { waves: 20, text: '20웨이브 · 장판파 장합까지. 짧게 한 판.', minutes: '8~12', hp: 1.32, finale: { boss: 'zhanghe', pair: ['xuchu', 'xiahouyuan'] } },
    },
    win: { full: '조조를 물리쳤습니다. 적벽대전 승리!', quick: '장합을 물리쳤습니다. 장판파를 지켰어요!' },
    titles: { zhanghe: '장판파의 장합', zhangliao: '삼강구의 장료', caocao: '승상 조조' },
  },
};
/** 그 장·난이도의 웨이브 수·설명·시간·마지막 우두머리. */
export const modeOf = (diff: Difficulty, chapter = 1): ChapterMode => {
  const m = CHAPTERS[chapter as ChapterId]?.modes?.[diff];
  if (m) return m;
  const d = DIFFICULTIES[diff];
  return { waves: d.waves, text: d.text, minutes: d.minutes, finale: d.finale ?? { boss: FINAL_BOSS, pair: FINAL_PAIR } };
};
export const CHAPTER_IDS = Object.keys(CHAPTERS).map(Number) as ChapterId[];
/** 판의 장. 장이 생기기 전에 저장한 판에는 없어 1장이다. */
export const chapterOf = (run: { chapter?: ChapterId }): ChapterDef => CHAPTERS[run.chapter ?? 1];
/** 기록 이름. 본편은 'campaign', 평정 뒤 추가 웨이브는 'endless'이고, 2장부터는 뒤에 장 번호를 붙인다(예: 'campaign-2'). */
export const chapterMode = (chapter: ChapterId, kind: 'campaign' | 'endless') => (chapter === 1 ? kind : `${kind}-${chapter}`);
/**
 * 2장부터 그 장을 쉬움·어려움으로 평정하면 판 기록에 남기는 값의 이름(peaks에 1로 남는다. 단판·오늘의 출진·추가 웨이브는 남기지 않는다).
 */
export const chapterWinStat = (chapter: ChapterId) => `chapter${chapter}`;
/**
 * 그 장을 평정했나.
 * 1장은 기록의 최고 넘긴 웨이브(peaks.waves)로 본다: 쉬움·어려움 110웨이브를 모두 넘긴 판이 있으면 평정이다
 * 업적 「난세 평정」과 같은 기준이라, 장 고르기가 생기기 전에 평정한 사람도 2장이 열린다. 단판(30웨이브)은 평정 뒤 추가 웨이브로 110웨이브까지 버티면 든다.
 * 적이 계속 단단해지는 추가 웨이브 80번이라 쉬움 본편보다 어려워, 막지 않고 메뉴 글을 맞췄다(2026-12-15 사용자 결정).
 * 2장부터는 웨이브 수가 장마다 달라 peaks.waves로 가릴 수 없어, 그 장을 쉬움·어려움으로 평정한 판이 남긴 값(chapterWinStat)으로 본다(v3.0 15단계).
 */
export const chapterCleared = (chapter: ChapterId, peaks: Readonly<Record<string, number>> | undefined) =>
  chapter === 1 ? (peaks?.waves ?? 0) >= DIFFICULTIES.easy.waves : (peaks?.[chapterWinStat(chapter)] ?? 0) >= 1;
/** 그 장에 들어갈 수 있나(앞 장을 평정했나). */
export const chapterOpen = (chapter: ChapterId, peaks: Readonly<Record<string, number>> | undefined) => {
  const after = CHAPTERS[chapter].after;
  return after === undefined || chapterCleared(after, peaks);
};

/** 그 난이도(와 장)의 마지막 우두머리와, 그 앞 우두머리 웨이브에 함께 나오는 둘. */
export const finaleOf = (diff: Difficulty, chapter = 1) => modeOf(diff, chapter).finale;

/**
 * 웨이브 n의 적 체력 배수. 장수 성장(뽑기·합성·강화·시너지·각성)이 대략 이 곡선을 따라잡아야 한다.
 * 곡선은 장이 달라도 같고, 후반 가중만 그 장의 웨이브 수에 맞춰 마지막 웨이브에서 (1 + late)배가 된다(2장 60웨이브는 50~60웨이브에 붙는다).
 * 마지막 웨이브 뒤(추가 웨이브)에는 1장과 같은 기울기로 잇는다. 짧은 장의 가파른 기울기를 그대로 이으면 추가 웨이브가 곧 막힌다.
 */
export const hpScale = (wave: number, diff: Difficulty = 'easy', chapter = 1) => {
  const d = DIFFICULTIES[diff], n = wave - 1, mode = modeOf(diff, chapter), waves = mode.waves;
  // 본편(LATE_FROM~마지막 웨이브)에는 장의 후반 가중, 추가 웨이브 몫에는 난이도 본래의 가중을 곱한다(1장은 둘이 같다).
  const late = waves > LATE_FROM ? Math.max(0, Math.min(wave, waves) - LATE_FROM) / (waves - LATE_FROM) : 0;
  const extra = waves > LATE_FROM ? Math.max(0, wave - waves) / (d.waves - LATE_FROM) : 0;
  return d.hp * (mode.hp ?? 1) * (1 + d.growth * n + d.quad * n * n + d.cube * n * n * n) * (1 + (mode.late ?? d.late) * late + d.late * extra);
};

/**
 * 열 웨이브마다 우두머리가 나온다(참고작처럼). 마지막 웨이브는 장각, 그 앞 우두머리 웨이브는 장보·장량 형제가 함께,
 * 나머지는 장보와 장량이 번갈아.
 * 평정한 뒤 이어 싸우는 추가 웨이브(마지막 웨이브보다 뒤)는 열째마다 형제가 함께, 스무째마다 장각까지 셋이 나온다.
 */
export const BOSS_EVERY = 10;
export function bossesOf(wave: number, diff: Difficulty, chapter = 1): EnemyKind[] {
  const { waves, finale: { boss, pair } } = modeOf(diff, chapter);
  if (wave > waves) {
    const extra = wave - waves;
    if (extra % (2 * BOSS_EVERY) === 0) return [...pair, boss];
    return extra % BOSS_EVERY === 0 ? [...pair] : [];
  }
  if (wave === waves) return [boss];
  if (wave % BOSS_EVERY !== 0) return [];
  if (wave === waves - BOSS_EVERY) return [...pair];
  // 세력 구간의 우두머리: 구간 안 첫 우두머리 웨이브부터 차례로.
  const f = factionOf(wave, chapter);
  if (f.bosses) return [f.bosses[Math.floor((wave - f.from) / BOSS_EVERY) % f.bosses.length]];
  return (wave / BOSS_EVERY) % 2 === 1 ? ['zhangbao'] : ['zhangliang'];
}

export function waveName(wave: number, diff: Difficulty, chapter = 1) {
  const bosses = bossesOf(wave, diff, chapter);
  const extra = wave - modeOf(diff, chapter).waves;
  const names = (list: readonly EnemyKind[]) => list.map(k => ENEMIES[k].name).join('·');
  if (extra > 0) {
    if (bosses.length === 3 && chapter === 1) return bosses.includes(FINAL_BOSS) ? '남만 세 우두머리 재기' : '황건 삼형제 재기';
    return bosses.length ? `${names(bosses)} 재기` : `잔당 ${extra}진`;
  }
  // 칭호가 있는 우두머리(1장 맹획·장각, 2장 화웅·여포·동탁)는 칭호로. 형제·짝이 함께 오면 이름을 잇는다.
  const titled = bosses.find(k => CHAPTERS[chapter as ChapterId]?.titles?.[k]);
  if (titled && bosses.length === 1) return CHAPTERS[chapter as ChapterId].titles![titled]!;
  if (bosses.length === 2) return `${names(bosses)} 출진`;
  if (bosses.length === 1) return `${ENEMIES[bosses[0]].name} 출진`;
  return `${factionOf(wave, chapter).name} ${wave}진`;
}

/** atk·speed·range·crit 말고도 세력 시너지가 주는 것: 스킬 대기 감소(haste), 우두머리 추가 피해(boss), 처형 기준(execute). */
export type Buff = { atk?: number; speed?: number; range?: number; crit?: number; haste?: number; boss?: number; execute?: number };

/**
 * 세력 시너지(참고 게임 방식, 2026-12-08 참고 게임 맞추기 4단계): 같은 세력의 서로 다른 장수가 SYNERGY_MIN명 이상 서면
 * 인원 × SYNERGY_PER를 격자의 모든 유닛(병사 포함)에 준다. 세력 장수 열 명 가운데 UNIFY_MIN명 이상이면 통일로 UNIFY_BONUS를 더한다.
 * 세력마다 오르는 것이 하나다. 예전에는 그 세력 장수만 2명·4명 단계로 올랐고, 병과 시너지(검·창·기병·궁·책사)도 있었다.
 */
export const SYNERGY_MIN = 3;
export const SYNERGY_PER = 0.02;
export const UNIFY_MIN = 9;
export const UNIFY_BONUS = 0.2;
export type SynergyStat = 'atk' | 'speed' | 'crit' | 'gold' | 'haste' | 'boss' | 'range' | 'execute';
export interface Synergy { key: Faction; name: string; stat: SynergyStat }
export const SYNERGIES: Synergy[] = [
  { key: 'wei', name: '위', stat: 'atk' },
  { key: 'shu', name: '촉', stat: 'speed' },
  { key: 'wu', name: '오', stat: 'crit' },
  { key: 'qun', name: '군웅', stat: 'gold' },
  { key: 'zhou', name: '춘추전국', stat: 'haste' },
  { key: 'chu', name: '초한', stat: 'boss' },
  { key: 'west', name: '서방', stat: 'range' },
  { key: 'legend', name: '전설', stat: 'execute' },
];
/** 시너지가 올리는 것의 짧은 이름(도움말). */
export const SYNERGY_LABEL: Record<SynergyStat, string> = {
  atk: '공격력', speed: '공격 속도', crit: '치명타', gold: '웨이브 금', haste: '스킬 대기 감소', boss: '우두머리 피해', range: '사거리', execute: '처형',
};
/** 서로 다른 장수 count명이 섰을 때 그 세력 시너지의 크기(0이면 꺼짐). */
export const synergyAmount = (count: number) => (count < SYNERGY_MIN ? 0 : count * SYNERGY_PER + (count >= UNIFY_MIN ? UNIFY_BONUS : 0));
/**
 * 군웅 시너지가 웨이브를 넘길 때마다 주는 금(amount는 synergyAmount 값): 3~8명 +1, 통일(9명부터) +3.
 * 2026-12-11까지는 「적을 쓰러뜨리면 amount 확률로 금 +1」이었다. 적 수가 웨이브마다 늘어 통일하면 웨이브 수입(5)의 네댓 배가 들어왔고,
 * 봇에 그 금을 주면 어려움 평정이 3% → 87%였다(사용자: 「군웅 덱 가면 금 빨리 캐고」, 「고대·전설이 너무 많이 나오고 너무 빨리 끝나」).
 */
/**
 * 스킬(원소·조조·손권·손견·클레오파트라·로빈 후드)로 받는 금은 한 웨이브에 모두 합쳐 이만큼까지다(2026-12-11, 사용자: 「금 주는 스킬을 줄이자」).
 * 각성한 원소 하나가 웨이브마다 금 17쯤(웨이브 수입 5의 세 배)을 벌었고, 스킬 대기 감소가 붙으면 더 벌었다.
 */
export const SKILL_GOLD_CAP = 4;
export const synergyGold = (amount: number) => (amount <= 0 ? 0 : Math.max(1, Math.round(amount * 8)));
/** 시너지 하나를 글로(amount는 synergyAmount 값). */
export function describeSynergy(stat: SynergyStat, amount: number): string {
  const p = `${Math.round(amount * 100)}%`;
  switch (stat) {
    case 'atk': return `모든 유닛 공격력 +${p}`;
    case 'speed': return `모든 유닛 공격 속도 +${p}`;
    case 'crit': return `모든 유닛 치명타 ${p} (2배)`;
    case 'gold': return `웨이브를 넘길 때마다 금 +${synergyGold(amount)}`;
    case 'haste': return `모든 장수 스킬 대기 -${p}`;
    case 'boss': return `모든 유닛이 우두머리에게 피해 +${p}`;
    case 'range': return `모든 유닛 사거리 +${p}`;
    case 'execute': return `체력 ${p} 이하인 일반 적을 치면 바로 쓰러뜨림`;
  }
}
/**
 * 진형: 격자 위 모양. (행, 열) 오프셋이고, 열이 클수록 적 쪽(앞)이다.
 * text는 「모양 · 효과」(장 한정이면 「2장에서만 · 모양 · 효과」). 화면은 마지막 조각을 효과로 쓴다.
 * 같은 진형은 한 번만 친다. 장수 한 명이 여러 진형에 들어가도 된다.
 */
/** chapter가 있으면 그 장에서만 선다(v2.0 2장의 방진). */
export interface Formation { id: string; name: string; cells: [number, number][]; buff: Buff; text: string; chapter?: number }
export const FORMATIONS: Formation[] = [
  { id: 'fish', name: '어린진', cells: [[0, 0], [-1, -1], [1, -1]], buff: { atk: 0.3 }, text: '오른쪽을 향한 삼각형 · 공격력 +30%' },
  { id: 'crane', name: '학익진', cells: [[0, 0], [1, -1], [2, -1], [3, 0]], buff: { atk: 0.15, range: 1 }, text: '양 날개를 편 V · 공격력 +15%, 사거리 +1' },
  { id: 'snake', name: '장사진', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], buff: { speed: 0.3 }, text: '세로로 넷 한 줄 · 공격 속도 +30%' },
  // 2장(반동탁 연합): 화웅·여포·동탁을 상대로 굳게 뭉친 네모.
  { id: 'square', name: '방진', cells: [[0, 0], [1, 0], [1, -1], [0, -1]], buff: { boss: 0.3 }, text: '2장에서만 · 2×2 네모 · 우두머리에게 피해 +30%', chapter: 2 },
];

/**
 * 연의 사건(참고 게임의 조합): 정한 장수가 모두 서면(등급 무관) every초마다 기술(tech)을 저절로 펼친다(2026-12-08, 참고 게임 맞추기 4단계).
 * 기술의 「공격력」은 함께 선 장수들 공격력의 합이다. 협천자는 기술 대신 웨이브마다 금을 준다.
 * risky는 이득과 함께 대가가 있는 조합이다(양부의 칼). 예전에는 사건마다 그 장수들의 공격력·공격 속도를 올렸다.
 */
/** hanja는 사건이 처음 설 때 전장에 뜨는 알림(EventCall)의 두 글자 도장. */
/** chapter가 있으면 그 장에서만 일어난다(v2.0 2장 반동탁 연합의 사건). 글(text)은 「2장에서만」으로 시작한다. */
export interface StoryEvent { id: string; name: string; hanja: string; members: string[]; text: string; risky?: boolean; blockedBy?: string; tech?: SkillDef; every?: number; chapter?: number }
/** 사건 기술의 이름표 글자(SkillDef의 name·hanja·lore·cd는 기술에서 쓰지 않는다). */
const tech = (t: Omit<SkillDef, 'name' | 'hanja' | 'lore' | 'cd'>): SkillDef => ({ name: '', hanja: '', lore: '', cd: 0, ...t });
export const EVENTS: StoryEvent[] = [
  { id: 'peach', name: '도원결의', hanja: '桃園', members: ['liubei', 'guanyu', 'zhangfei'], text: '12초마다 모든 적에게 공격력 합의 1.5배 피해', every: 12, tech: tech({ area: 'all', dmg: 1.5 }) },
  { id: 'cottage', name: '삼고초려', hanja: '三顧', members: ['liubei', 'zhugeliang'], text: '15초마다 모든 적 4초 동안 이동 속도 -40%', every: 15, tech: tech({ area: 'all', slow: { amount: 0.4, time: 4 } }) },
  { id: 'redcliff', name: '적벽대전', hanja: '赤壁', members: ['zhouyu', 'huanggai', 'zhugeliang'], text: '10초마다 화공: 모든 적에게 공격력 합의 3배 불 피해', every: 10, tech: tech({ area: 'all', dmg: 3 }) },
  { id: 'chain', name: '연환계', hanja: '連環', members: ['diaochan', 'lubu', 'dongzhuo'], text: '15초마다 성에 가장 가까운 적 5명 2초 기절. 양부의 칼(배신)을 막는다', every: 15, tech: tech({ area: 'all', pick: 'front', count: 5, stun: 2 }) },
  { id: 'emperor', name: '협천자', hanja: '挾天', members: ['caocao', 'guojia'], text: '웨이브를 넘길 때마다 금 +3' },
  { id: 'tigers', name: '오호대장군', hanja: '五虎', members: ['guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong'], text: '12초마다 일제 사격: 전장의 적 10명에게 공격력 합의 2배 피해', every: 12, tech: tech({ area: 'all', pick: 'random', count: 10, dmg: 2 }) },
  { id: 'guards', name: '조조의 호위', hanja: '虎衛', members: ['caocao', 'dianwei', 'xuchu'], text: '15초마다 모든 적 5초 동안 받는 피해 +20%', every: 15, tech: tech({ area: 'all', vuln: { amount: 0.2, time: 5 } }) },
  { id: 'yiling', name: '이릉대전', hanja: '夷陵', members: ['luxun', 'liubei'], text: '15초마다 성에 가장 가까운 적 6명에게 4초 동안 불 피해(초당 공격력 합의 0.6배)', every: 15, tech: tech({ area: 'all', pick: 'front', count: 6, burn: { dps: 0.6, time: 4 } }) },
  { id: 'betrayal', name: '양부의 칼', hanja: '弑父', members: ['lubu', 'dongzhuo'], text: '12초마다 전장에서 체력이 가장 많은 적에게 공격력 합의 6배 피해. 단, 웨이브마다 30% 확률로 여포가 동탁을 베고 그 재산(판 값)을 금으로 챙긴다', every: 12, tech: tech({ area: 'all', pick: 'strongest', count: 1, dmg: 6 }), risky: true, blockedBy: 'chain' },
  // 남만(2026-12-11): 제갈량의 남정과 남만의 세 우두머리.
  { id: 'sevenfold', name: '칠종칠금', hanja: '七擒', members: ['zhugeliang', 'menghuo'], text: '14초마다 성에 가장 가까운 적 7명 1.5초 기절', every: 14, tech: tech({ area: 'all', pick: 'front', count: 7, stun: 1.5 }) },
  { id: 'nanman', name: '남만 삼군', hanja: '南蠻', members: ['menghuo', 'zhurong', 'wutugu'], text: '14초마다 전장의 적 8명에게 공격력 합의 2.5배 피해', every: 14, tech: tech({ area: 'all', pick: 'random', count: 8, dmg: 2.5 }) },
  // 고금의 장면: 시대를 넘어 함께 선 장수들.
  { id: 'farewell', name: '패왕별희', hanja: '別姬', members: ['xiangyu', 'yuji'], text: '15초마다 전장에서 체력이 가장 많은 적에게 공격력 합의 5배 피해', every: 15, tech: tech({ area: 'all', pick: 'strongest', count: 1, dmg: 5 }) },
  { id: 'hongmen', name: '홍문연', hanja: '鴻門', members: ['liubang', 'fankuai', 'xiangyu'], text: '18초마다 모든 적 4초 동안 받는 피해 +25%', every: 18, tech: tech({ area: 'all', vuln: { amount: 0.25, time: 4 } }) },
  { id: 'peerless', name: '고금무쌍', hanja: '無雙', members: ['lubu', 'xiangyu'], text: '12초마다 전장에서 체력이 가장 많은 적에게 공격력 합의 8배 피해', every: 12, tech: tech({ area: 'all', pick: 'strongest', count: 1, dmg: 8 }) },
  { id: 'artofwar', name: '병법가의 자리', hanja: '兵法', members: ['sunwu', 'hanxin', 'zhugeliang'], text: '18초마다 모든 적 4초 동안 이동 속도 -30%, 받는 피해 +15%', every: 18, tech: tech({ area: 'all', slow: { amount: 0.3, time: 4 }, vuln: { amount: 0.15, time: 4 } }) },
  { id: 'rubicon', name: '루비콘을 건너', hanja: '渡河', members: ['caesar', 'cleopatra'], text: '14초마다 성에 가장 가까운 적 5명에게 공격력 합의 2배 피해', every: 14, tech: tech({ area: 'all', pick: 'front', count: 5, dmg: 2 }) },
  { id: 'pillars', name: '조나라의 두 기둥', hanja: '雙柱', members: ['lianpo', 'limu'], text: '14초마다 성에 가장 가까운 적 4명 1.5초 기절', every: 14, tech: tech({ area: 'all', pick: 'front', count: 4, stun: 1.5 }) },
  { id: 'troy', name: '트로이 전쟁', hanja: '木馬', members: ['achilles', 'odysseus'], text: '12초마다 전장의 적 6명에게 공격력 합의 2배 피해', every: 12, tech: tech({ area: 'all', pick: 'random', count: 6, dmg: 2 }) },
  { id: 'archers', name: '명궁의 내기', hanja: '神弓', members: ['williamtell', 'robinhood'], text: '10초마다 일제 사격: 전장의 적 8명에게 공격력 합의 1.2배 피해', every: 10, tech: tech({ area: 'all', pick: 'random', count: 8, dmg: 1.2 }) },
  // 2장(반동탁 연합)에서만: 화웅을 벤 술잔, 호뢰관의 세 영웅, 제후들의 맹약.
  { id: 'wine', name: '온주참화웅', hanja: '溫酒', members: ['guanyu', 'caocao'], text: '2장에서만 · 14초마다 전장에서 체력이 가장 많은 적에게 공격력 합의 6배 피해', every: 14, tech: tech({ area: 'all', pick: 'strongest', count: 1, dmg: 6 }), chapter: 2 },
  { id: 'heroes', name: '삼영전여포', hanja: '三英', members: ['liubei', 'guanyu', 'zhangfei'], text: '2장에서만 · 15초마다 모든 적 4초 동안 받는 피해 +20%', every: 15, tech: tech({ area: 'all', vuln: { amount: 0.2, time: 4 } }), chapter: 2 },
  { id: 'alliance', name: '반동탁 연합', hanja: '會盟', members: ['yuanshao', 'caocao', 'sunjian'], text: '2장에서만 · 16초마다 성에 가장 가까운 적 6명 1.5초 기절', every: 16, tech: tech({ area: 'all', pick: 'front', count: 6, stun: 1.5 }), chapter: 2 },
  // 3장(적벽대전)에서만: 제갈량이 빈 바람, 황개의 거짓 항복과 불배, 장판교의 호통.
  { id: 'eastwind', name: '동남풍', hanja: '東風', members: ['zhugeliang', 'zhouyu'], text: '3장에서만 · 15초마다 모든 적에게 4초 동안 불 피해(초당 공격력 합의 0.4배)', every: 15, tech: tech({ area: 'all', burn: { dps: 0.4, time: 4 } }), chapter: 3 },
  { id: 'feint', name: '고육지계', hanja: '苦肉', members: ['huanggai', 'zhouyu'], text: '3장에서만 · 16초마다 성에 가장 가까운 적 3명에게 공격력 합의 2.5배 피해와 5초 불(초당 0.6배)', every: 16, tech: tech({ area: 'all', pick: 'front', count: 3, dmg: 2.5, burn: { dps: 0.6, time: 5 } }), chapter: 3 },
  { id: 'changban', name: '장판교', hanja: '長坂', members: ['zhaoyun', 'zhangfei'], text: '3장에서만 · 14초마다 성에 가장 가까운 적 6명 2초 기절', every: 14, tech: tech({ area: 'all', pick: 'front', count: 6, stun: 2 }), chapter: 3 },
  { id: 'conquerors', name: '정복왕', hanja: '征服', members: ['alexander', 'genghis'], text: '12초마다 성에 가장 가까운 적 6명에게 공격력 합의 2배 피해', every: 12, tech: tech({ area: 'all', pick: 'front', count: 6, dmg: 2 }) },
];

