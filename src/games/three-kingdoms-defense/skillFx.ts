/**
 * 스킬 연출표: 어느 스킬이 터질 때 어떤 pixelfx 이펙트를 어디에 띄우는가(그리기는 fxLayer.ts).
 *
 * 기본은 스킬의 성격(불·매혹·기절·감속·처형·강화·회복·금)과 장수의 병종에서 정한다.
 * 이름난 장면(관우의 물, 제갈량의 진법, 장비의 호통, 장량의 철퇴…)은 OVERRIDES에서 따로 정한다.
 * DOM을 쓰지 않아 node 시험에서 바로 읽을 수 있다.
 */
import { SKILLS, ULTIMATES, UNIT_BY_ID, type Role, type SkillDef } from './data';

/** pixelfx/index.js의 EFFECTS 이름. */
export type FxKey =
  | 'slash' | 'cross' | 'cleave' | 'spin' | 'thrust' | 'reap' | 'flurry' | 'whip' | 'hammer' | 'crit' | 'spark' | 'slam'
  | 'shield' | 'thunder' | 'firering' | 'pillar' | 'burning' | 'wave' | 'splash' | 'shatter' | 'healaoe' | 'bless'
  | 'smite' | 'holypillar' | 'circle' | 'runes' | 'starfall' | 'timestop' | 'charm' | 'stun' | 'slow' | 'rage'
  | 'haste' | 'coins' | 'tornado' | 'quake' | 'roots' | 'smoke' | 'boom' | 'curse';

/**
 * 이펙트를 띄우는 자리.
 *  - caster: 스킬을 쓴 장수의 발밑.
 *  - hit: 엔진이 낸 burst 자리(과녁마다, 주변 범위면 장수 둘레의 한가운데). 전장 전체 burst면 foes와 같다.
 *  - foes: 그 순간 판 위의 적(가까운 몇 명만).
 *  - allies: 같은 판의 아군 장수(몇 명만).
 *  - castle: 성 앞.
 *  - center: 판 한가운데.
 */
export type FxAt = 'caster' | 'hit' | 'foes' | 'allies' | 'castle' | 'center';

export interface FxLayer {
  fx: FxKey;
  at: FxAt;
  /** 이펙트 옵션. 'pal:<이름>'은 pixelfx의 PAL 램프로 바뀐다. */
  opts?: Record<string, unknown>;
  /** 크기 옵션(reach·radius)을 스킬 반경에 맞춘다: radius면 스킬 반경, splash면 둘레 반경(칸 → 화소). */
  fit?: 'radius' | 'splash';
  /** 과녁 쪽을 보게 좌우를 뒤집는다(베기·찌르기처럼 방향이 있는 이펙트). */
  face?: boolean;
  /** 늦게 시작(초). */
  delay?: number;
}

/** 이펙트마다 재생 빠르기(원본은 2~5초짜리가 많아 판이 어지럽다)와 최대 수명(판 시간, 초). */
export const FX_TIMING: Record<FxKey, { speed: number; life: number }> = {
  slash: { speed: 1, life: 0.75 }, cross: { speed: 1, life: 0.8 }, cleave: { speed: 1.4, life: 1.3 }, spin: { speed: 1, life: 0.8 },
  thrust: { speed: 1, life: 0.75 }, reap: { speed: 1.5, life: 1.3 }, flurry: { speed: 1, life: 0.95 }, whip: { speed: 1, life: 0.85 },
  hammer: { speed: 1.3, life: 1.5 }, crit: { speed: 1, life: 0.9 }, spark: { speed: 1, life: 0.5 }, slam: { speed: 2, life: 0.9 },
  shield: { speed: 1, life: 1.1 }, thunder: { speed: 1.3, life: 1.4 }, firering: { speed: 2, life: 1.8 }, pillar: { speed: 2.5, life: 1.3 },
  burning: { speed: 1, life: 1.6 }, wave: { speed: 1.8, life: 1.7 }, splash: { speed: 1.6, life: 1.5 }, shatter: { speed: 1.6, life: 1.6 },
  healaoe: { speed: 1.6, life: 1.8 }, bless: { speed: 1, life: 1.5 }, smite: { speed: 1.6, life: 1.7 }, holypillar: { speed: 2, life: 1.7 },
  circle: { speed: 2, life: 1.9 }, runes: { speed: 1, life: 1.4 }, starfall: { speed: 1.4, life: 1.7 }, timestop: { speed: 2, life: 1.8 },
  charm: { speed: 1, life: 1.8 }, stun: { speed: 1, life: 1.4 }, slow: { speed: 1, life: 1.6 }, rage: { speed: 1, life: 1.4 },
  haste: { speed: 1, life: 1.4 }, coins: { speed: 1.5, life: 1.9 }, tornado: { speed: 1, life: 2 }, quake: { speed: 1.8, life: 1.2 },
  roots: { speed: 1.5, life: 1.7 }, smoke: { speed: 2.5, life: 1.1 }, boom: { speed: 2.5, life: 1 }, curse: { speed: 1.8, life: 1.8 },
};

/** 판의 흙빛(원본의 보랏빛 돌·먼지 대신). */
const EARTH = { stone: '#6b5a3e' };
const SHADOW = { palette: 'pal:shadow' };
const GOLD = { palette: 'pal:gold' };
const JADE = { palette: ['#0f2a1c', '#1d5038', '#2f7a52', '#5bb07a', '#9adcaa', '#e2f8e6'] };

const L = (fx: FxKey, at: FxAt, extra: Omit<FxLayer, 'fx' | 'at'> = {}): FxLayer => ({ fx, at, ...extra });

/** 병종이 치는 모양(한 명·몇 명을 노리는 피해 스킬의 기본). */
const ROLE_HIT: Record<Role, FxKey> = { sword: 'slash', spear: 'thrust', cavalry: 'cleave', archer: 'spark', strategist: 'smite' };

/** 성격과 병종으로 정하는 기본 연출. */
export function defaultFx(sk: SkillDef, role: Role, ult: boolean): FxLayer[] {
  const out: FxLayer[] = [];
  if (sk.self) out.push(L((sk.self.speed ?? 0) > (sk.self.atk ?? 0) ? 'haste' : 'rage', 'caster'));
  if (sk.allies) out.push(L('bless', 'allies', { opts: GOLD }));
  if (sk.heal) out.push(L('healaoe', 'castle'));
  if (sk.gold) out.push(L('coins', 'caster'));
  if (!sk.area) return out;

  if (sk.area === 'near') {
    if (sk.burn) out.push(L('firering', 'hit', { fit: 'radius' }));
    else if (sk.push) out.push(L('thunder', 'hit', { fit: 'radius' }));
    else out.push(L('slam', 'hit', { fit: 'radius', opts: EARTH }));
    if (sk.dmg && (sk.dmg >= 3 || ult)) out.push(L('spin', 'hit', { fit: 'radius' }));
    if (sk.stun) out.push(L('stun', 'foes', { delay: 0.15 }));
    if (sk.charm) out.push(L('charm', 'foes'));
    return out;
  }

  if (sk.area === 'all' && !sk.count) {
    // 전장 전체: 판 위의 적마다.
    if (sk.burn) out.push(L('pillar', 'foes', { opts: { height: 32, light: 0.4, ...EARTH } }));
    if (sk.stun) out.push(L('circle', 'center'), L('stun', 'foes', { delay: 0.2 }));
    else if (sk.slow) out.push(L('timestop', 'center'), L('slow', 'foes', { delay: 0.2 }));
    if (sk.dmg && !sk.burn) out.push(L('spark', 'foes'));
    if (sk.charm) out.push(L('charm', 'foes'));
    return out;
  }

  // 사거리 안 또는 전장에서 고른 과녁마다.
  if (sk.charm) out.push(L('charm', 'hit'));
  else if (sk.execute) out.push(L('reap', 'hit', { face: true }));
  else if (sk.burn) out.push(L('pillar', 'hit', { opts: { height: 38, light: 0.4, ...EARTH } }));
  else if (sk.dmg) out.push(L(ROLE_HIT[role], 'hit', { face: true, ...(role === 'cavalry' ? { opts: EARTH } : {}) }));
  else if (sk.stun) out.push(L('runes', 'hit'));
  if (sk.splash) out.push(L('slam', 'hit', { fit: 'splash', opts: EARTH }));
  if (sk.stun) out.push(L('stun', 'hit', { delay: 0.15 }));
  if (sk.slow && !sk.charm) out.push(L('slow', 'hit', { delay: 0.1 }));
  if (sk.burn && sk.dmg) out.push(L('burning', 'hit'));
  if ((sk.dmg ?? 0) >= 4 && (sk.count === 1 || sk.pick === 'strongest')) out.push(L('crit', 'hit', { delay: 0.05 }));
  return out;
}

/** 이름난 장면: 고유 스킬. */
const SKILL_FX: Record<string, FxLayer[]> = {
  guanyu: [L('wave', 'hit'), L('splash', 'hit', { delay: 0.5 }), L('slow', 'hit', { delay: 0.6 })],
  zhugeliang: [L('circle', 'center'), L('runes', 'foes', { delay: 0.2 }), L('stun', 'foes', { delay: 0.3 })],
  zhangfei: [L('thunder', 'caster', { fit: 'radius' }), L('stun', 'foes', { delay: 0.2 })],
  lubu: [L('spin', 'hit', { fit: 'radius' }), L('slam', 'hit', { fit: 'radius', opts: EARTH, delay: 0.1 })],
  guojia: [L('timestop', 'center'), L('slow', 'foes', { delay: 0.2 })],
  simayi: [L('timestop', 'center'), L('slow', 'foes', { delay: 0.2 }), L('bless', 'allies', { opts: GOLD })],
  sunwu: [L('circle', 'center'), L('slow', 'foes', { delay: 0.2 }), L('haste', 'allies')],
  zhouyu: [L('pillar', 'foes', { opts: { height: 32, light: 0.4, ...EARTH } }), L('burning', 'foes', { delay: 0.3 })],
  fanzeng: [L('shatter', 'hit', { opts: JADE }), L('slow', 'hit', { delay: 0.3 })],
  archimedes: [L('smite', 'hit', { opts: { palette: 'pal:fire' } }), L('burning', 'hit', { delay: 0.4 })],
  odysseus: [L('smoke', 'hit'), L('stun', 'hit', { delay: 0.3 })],
  jack: [L('flurry', 'hit', { face: true, opts: { sparks: ['#ffffff', '#c8c0d8', '#6a5a8a', '#2a1a3a'] } }), L('curse', 'hit', { delay: 0.2 })],
  jingke: [L('thrust', 'hit', { face: true }), L('crit', 'hit', { delay: 0.1 })],
  wuzixu: [L('whip', 'hit', { face: true }), L('reap', 'hit', { face: true, delay: 0.15 })],
  attila: [L('whip', 'hit', { face: true }), L('burning', 'hit', { delay: 0.15 })],
  arthur: [L('holypillar', 'caster'), L('spin', 'hit', { fit: 'radius', delay: 0.2 })],
  leonidas: [L('shield', 'caster', { face: true }), L('slam', 'hit', { fit: 'radius', opts: EARTH })],
  hector: [L('shield', 'caster', { face: true }), L('slam', 'hit', { fit: 'radius', opts: EARTH })],
  dongzhuo: [L('curse', 'caster'), L('slam', 'hit', { fit: 'radius', opts: { stone: '#3a2a4a' } }), L('slow', 'foes', { delay: 0.2 })],
  pangtong: [L('roots', 'hit'), L('stun', 'hit', { delay: 0.3 })],
  zifang: [L('runes', 'hit'), L('stun', 'hit', { delay: 0.2 })],
  sunbin: [L('starfall', 'hit'), L('slow', 'hit', { delay: 0.3 })],
  yuji: [L('flurry', 'hit', { face: true, opts: { sparks: ['#ffffff', '#ffd6e8', '#ff8ac8', '#c8306a'] } }), L('slow', 'hit', { delay: 0.2 })],
  joan: [L('holypillar', 'caster'), L('healaoe', 'castle'), L('bless', 'allies', { opts: GOLD })],
  alexander: [L('cleave', 'hit', { face: true }), L('crit', 'hit', { delay: 0.1 })],
  achilles: [L('thrust', 'hit', { face: true }), L('crit', 'hit', { delay: 0.05 })],
  napoleon: [L('holypillar', 'caster', { opts: GOLD }), L('bless', 'allies', { opts: GOLD })],
  huangzhong: [L('spark', 'hit', { face: true }), L('crit', 'hit', { delay: 0.05 })],
  xiahoudun: [L('thrust', 'hit', { face: true }), L('crit', 'hit', { delay: 0.05 }), L('rage', 'caster')],
};

/** 이름난 장면: 특급 스킬. */
const ULT_FX: Record<string, FxLayer[]> = {
  guanyu: [L('wave', 'hit'), L('cleave', 'hit', { face: true, delay: 0.3 }), L('slam', 'hit', { fit: 'splash', opts: EARTH, delay: 0.4 })],
  zhugeliang: [L('tornado', 'center'), L('pillar', 'foes', { opts: { height: 32, light: 0.4, ...EARTH }, delay: 0.3 }), L('stun', 'foes', { delay: 0.4 })],
  zhangfei: [L('thunder', 'caster', { fit: 'radius' }), L('slam', 'hit', { fit: 'radius', opts: EARTH, delay: 0.1 }), L('stun', 'foes', { delay: 0.3 })],
  lubu: [L('spin', 'hit', { fit: 'radius' }), L('quake', 'hit', { fit: 'radius', delay: 0.1 }), L('stun', 'foes', { delay: 0.3 })],
  xiangyu: [L('quake', 'hit', { fit: 'radius' }), L('slam', 'hit', { fit: 'radius', opts: EARTH, delay: 0.15 }), L('stun', 'foes', { delay: 0.3 })],
  zifang: [L('hammer', 'hit', { face: true }), L('crit', 'hit', { delay: 0.3 }), L('stun', 'hit', { delay: 0.4 })],
  napoleon: [L('boom', 'hit', { opts: { size: 0.45, ...EARTH } })],
  sunbin: [L('starfall', 'hit'), L('crit', 'hit', { delay: 0.4 })],
  simayi: [L('smite', 'hit', { opts: SHADOW }), L('stun', 'hit', { delay: 0.4 })],
  huanggai: [L('boom', 'foes', { opts: { size: 0.35, ...EARTH } }), L('burning', 'foes', { delay: 0.4 })],
  zhouyu: [L('firering', 'center', { opts: { reach: 140 } }), L('pillar', 'foes', { opts: { height: 38, light: 0.4, ...EARTH }, delay: 0.2 })],
  zhaoyun: [L('haste', 'caster'), L('thrust', 'hit', { face: true })],
  caocao: [L('holypillar', 'caster', { opts: GOLD }), L('bless', 'allies', { opts: GOLD }), L('coins', 'caster')],
  liubei: [L('holypillar', 'caster'), L('healaoe', 'castle'), L('bless', 'allies', { opts: GOLD })],
  liubang: [L('holypillar', 'caster'), L('healaoe', 'castle'), L('bless', 'allies', { opts: GOLD })],
  joan: [L('holypillar', 'caster'), L('healaoe', 'castle'), L('bless', 'allies', { opts: GOLD })],
  arthur: [L('holypillar', 'caster'), L('spin', 'hit', { fit: 'radius', delay: 0.2 }), L('bless', 'allies', { opts: GOLD })],
  archimedes: [L('quake', 'hit', { opts: { reach: 30 } })],
  richard: [L('rage', 'caster'), L('slam', 'hit', { fit: 'radius', opts: EARTH })],
  leonidas: [L('shield', 'caster', { face: true }), L('rage', 'caster'), L('slam', 'hit', { fit: 'radius', opts: EARTH }), L('stun', 'foes', { delay: 0.3 })],
  jack: [L('flurry', 'hit', { opts: { sparks: ['#ffffff', '#c8c0d8', '#6a5a8a', '#2a1a3a'] } }), L('reap', 'hit', { delay: 0.2 }), L('curse', 'caster')],
  jingke: [L('thrust', 'hit', { face: true }), L('reap', 'hit', { face: true, delay: 0.15 })],
  wuzixu: [L('whip', 'hit', { face: true }), L('slow', 'hit', { delay: 0.2 })],
  hannibal: [L('cleave', 'hit', { face: true, opts: EARTH }), L('stun', 'hit', { delay: 0.2 })],
  lvmeng: [L('rage', 'caster'), L('thrust', 'hit', { face: true }), L('crit', 'hit', { delay: 0.1 })],
  odysseus: [L('spark', 'hit', { face: true }), L('crit', 'hit', { delay: 0.05 })],
  xuchu: [L('rage', 'caster'), L('slam', 'hit', { fit: 'radius', opts: EARTH }), L('stun', 'foes', { delay: 0.3 })],
  dianwei: [L('rage', 'caster'), L('spin', 'hit', { fit: 'radius' }), L('slam', 'hit', { fit: 'radius', opts: EARTH, delay: 0.1 })],
};

/** 스킬 하나의 연출. 사건 기술(ev)은 기본 규칙을 쓴다. */
export function skillFx(id: string, ult: boolean, sk: SkillDef, ev?: string): FxLayer[] {
  if (!ev) {
    const special = (ult ? ULT_FX : SKILL_FX)[id];
    if (special) return special;
  }
  return defaultFx(sk, UNIT_BY_ID[id]?.role ?? 'sword', ult);
}

/** 모든 장수의 고유·특급 스킬 연출(시험용). */
export function allSkillFx(): { id: string; ult: boolean; layers: FxLayer[] }[] {
  return [
    ...Object.entries(SKILLS).map(([id, sk]) => ({ id, ult: false, layers: skillFx(id, false, sk) })),
    ...Object.entries(ULTIMATES).map(([id, sk]) => ({ id, ult: true, layers: skillFx(id, true, sk) })),
  ];
}
