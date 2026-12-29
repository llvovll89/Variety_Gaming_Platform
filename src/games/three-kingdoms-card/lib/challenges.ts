import { L } from '../../../shared/lang';
import { simulateBattle, type BattleTroop } from "./battleEngine";
import { baseStats, catalogHero } from "./heroCatalog";
import { heroSkillEffects } from "./heroSkills";
import { FORMATIONS, FORMATION_KEYS, UNITS, UNIT_KEYS, type Unit } from "./tactics";
import type { SkillEffect } from "./skills";
import { stanceOf, withScheme, type SchemeKey } from "./schemes";

export const TOWER_FLOORS = 30;
export const DAILY_CHALLENGE_LIMIT = 3;
export const TRAINING_TROOPS = 1000;
export const BATTLEFIELDS: readonly { name: string; description: string; unit: Unit | null; effect: SkillEffect; opponent: string }[] = [
  { name: L('중원 합동전', 'Central Plains Melee'), description: L('모든 병종 병력 회복 +1%', 'All troop types heal 1% of troops'), unit: null, effect: { kind: "recover", value: 0.01 }, opponent: "caocao" },
  { name: L('철벽 공방전', 'Iron Wall Battle'), description: L('도순병 받는 피해 −8%', 'Swordsmen take 8% less damage'), unit: "sword", effect: { kind: "guard", value: 0.08 }, opponent: "gaoshun" },
  { name: L('평원 돌격전', 'Charge on the Plain'), description: L('기병 가하는 피해 +8%', 'Cavalry deal 8% more damage'), unit: "cavalry", effect: { kind: "attack", value: 0.08 }, opponent: "machao" },
  { name: L('군략 대항전', 'Battle of Wits'), description: L('노병 계략 피해 배율 +0.15', 'Crossbowmen scheme damage multiplier +0.15'), unit: "crossbow", effect: { kind: "fire", value: 0.15 }, opponent: "zhugeliang" },
  { name: L('장강 사격전', 'Volleys on the Yangtze'), description: L('궁병 가하는 피해 +8%', 'Archers deal 8% more damage'), unit: "archer", effect: { kind: "attack", value: 0.08 }, opponent: "handang" },
  { name: L('기동 추격전', 'The Running Chase'), description: L('궁기병 선제 통솔 +15', 'Horse Archers first-strike lead +15'), unit: "mountedArcher", effect: { kind: "initiative", value: 15 }, opponent: "sunshangxiang" },
  { name: L('관문 방어전', 'Defense of the Pass'), description: L('창병 반격 피해 +8%', 'Spearmen counter damage +8%'), unit: "spear", effect: { kind: "counter", value: 0.08 }, opponent: "guanyu" },
];
export function battlefield(now: number) { return BATTLEFIELDS[new Date(now).getDay()]; }
export function towerReward(floor: number) { return { gold: floor * 250, experience: 80 + floor * 20, medals: 5 + floor * 2 }; }
export function dailyWarReward(tier: number) { return { gold: [600, 1400, 2600][tier - 1], experience: [200, 400, 700][tier - 1], medals: tier * 10 }; }
export const WAR_SHOP = {
  tickets: { name: L('초빙장 2장', '2 invitations'), price: 20, limit: 2, description: L('새로운 장수를 모집할 초빙장을 받습니다.', 'Get invitations to recruit new officers.') },
  manual: { name: L('병법서', 'Book of War'), price: 15, limit: 3, description: L('선택한 장수에게 경험치 500을 지급합니다.', 'Gives 500 XP to the officer you choose.') },
  officer: { name: L('3성 장수 초빙', '3-star officer'), price: 120, limit: 1, description: L('요화·이전·한당·고순 중 한 명을 선택합니다.', 'Choose Liao Hua, Li Dian, Han Dang or Gao Shun.') },
} as const;
export type WarShopItem = keyof typeof WAR_SHOP;
export const WAR_SHOP_KEYS = ["tickets", "manual", "officer"] as const;
export const WAR_OFFICERS = ["liaohua", "lidian", "handang", "gaoshun"] as const;
const TOWER_OFFICERS = ["guanyu", "zhangliao", "pangtong", "ganning", "gaoshun", "lidian", "machao", "zhouyu"] as const;

export function challengeOpponent(mode: "tower" | "daily", level: number, now: number): BattleTroop {
  if (!Number.isInteger(level) || level < 1 || level > (mode === "tower" ? TOWER_FLOORS : 3)) throw new Error(L('도전 단계를 확인하세요.', 'Check the level you want to try.'));
  const key = mode === "tower" ? TOWER_OFFICERS[(level - 1) % TOWER_OFFICERS.length] : battlefield(now).opponent;
  const stars = mode === "tower" ? Math.min(5, 2 + Math.floor((level - 1) / 8)) : level + 1;
  const bonus = mode === "tower" ? (level - 1) * 3 : (level - 1) * 18;
  const stats = baseStats(key, stars);
  const formation = FORMATION_KEYS[mode === "tower" ? (level - 1) % FORMATION_KEYS.length : level];
  const unit = mode === "tower" ? UNIT_KEYS[(level - 1) % UNIT_KEYS.length] : battlefield(now).unit ?? "spear";
  const commander = { name: catalogHero(key).name, leadership: stats.leadership + bonus, strength: stats.strength + bonus, intelligence: stats.intelligence + bonus, charm: stats.charm,
    skills: [...heroSkillEffects(key, stars), ...FORMATIONS[formation].effects, ...UNITS[unit].effects] };
  const deputies = mode === "tower" && level >= 11 ? [
    { name: L('좌군 참모', 'Left Adviser'), leadership: 40 + level, strength: 40 + level, intelligence: 40 + level },
    ...(level >= 21 ? [{ name: L('우군 참모', 'Right Adviser'), leadership: 40 + level, strength: 40 + level, intelligence: 40 + level }] : []),
  ] : [];
  return { id: `training-enemy-${mode}-${level}`, name: mode === "tower" ? L(`연무탑 ${level}층`, `Training Tower floor ${level}`) : L(`${battlefield(now).name} ${level}단계`, `${battlefield(now).name}, level ${level}`), currentTroops: TRAINING_TROOPS, commander, deputies, unit };
}
function seededRandom(seed: string) {
  let value = 2166136261;
  for (const c of seed) value = Math.imul(value ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; };
}
/** 연무탑은 층마다, 요일 전장은 날짜와 단계마다 적의 움직임이 정해져 있다. */
export function challengeStance(mode: "tower" | "daily", level: number, date: string) { return stanceOf(mode === "tower" ? `tower-${level}` : `${date}-${level}`, TRAINING_TROOPS); }
export function runChallenge(player: BattleTroop, mode: "tower" | "daily", level: number, now: number, date: string, schemeKey?: SchemeKey) {
  const enemy = challengeOpponent(mode, level, now);
  const attacker = structuredClone(player); attacker.currentTroops = TRAINING_TROOPS;
  if (mode === "daily") {
    const field = battlefield(now);
    for (const army of [attacker, enemy]) if (!field.unit || army.unit === field.unit) army.commander.skills = [...(army.commander.skills ?? []), field.effect];
  }
  const planned = withScheme(attacker, schemeKey, challengeStance(mode, level, date));
  const result = simulateBattle(planned.troop, enemy, seededRandom(mode === "tower" ? `tower-${level}` : `${date}-${level}`), planned.opening);
  return { result, scheme: planned.scheme, enemy, reward: mode === "tower" ? towerReward(level) : dailyWarReward(level) };
}
