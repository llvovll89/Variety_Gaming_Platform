import { L } from '../../../shared/lang';
import type { HeroRole } from "./heroCatalog";
import type { SkillEffect } from "./skills";

// 병종 상성: 창병 > 기병 > 궁병 > 창병. 유리하면 가하는 피해 ×1.25, 불리하면 ×0.8.
export const UNIT_KEYS = ["spear", "cavalry", "archer", "sword", "crossbow", "mountedArcher"] as const;
export type Unit = typeof UNIT_KEYS[number];
export const UNITS: Record<Unit, { name: string; symbol: string; beats: Unit; advantages: readonly Unit[]; role: HeroRole; description: string; effects: SkillEffect[] }> = {
  spear: { name: L('창병', 'Spearmen'), symbol: "槍", beats: "cavalry", advantages: ["cavalry", "mountedArcher"], role: "warrior", description: L('기마 부대의 돌격을 저지하는 보병', 'Foot soldiers who stop mounted charges'), effects: [] },
  cavalry: { name: L('기병', 'Cavalry'), symbol: "騎", beats: "archer", advantages: ["archer", "crossbow"], role: "rider", description: L('궁병과 노병의 진지를 돌파하는 기마병', 'Riders who break the lines of archers and crossbowmen'), effects: [] },
  archer: { name: L('궁병', 'Archers'), symbol: "弓", beats: "spear", advantages: ["spear", "sword"], role: "archer", description: L('보병을 원거리에서 제압하는 궁수', 'Bowmen who beat foot soldiers from afar'), effects: [] },
  sword: { name: L('도순병', 'Swordsmen'), symbol: "盾", beats: "crossbow", advantages: ["crossbow", "cavalry"], role: "commander", description: L('받는 피해 −8% · 가하는 피해 −4%', 'Damage taken −8% · damage dealt −4%'), effects: [{ kind: "guard", value: 0.08 }, { kind: "attack", value: -0.04 }] },
  crossbow: { name: L('노병', 'Crossbowmen'), symbol: "弩", beats: "mountedArcher", advantages: ["mountedArcher", "spear"], role: "strategist", description: L('계략 피해 배율 +0.15 · 선제 통솔 −10', 'Scheme damage multiplier +0.15 · first-strike lead −10'), effects: [{ kind: "fire", value: 0.15 }, { kind: "initiative", value: -10 }] },
  mountedArcher: { name: L('궁기병', 'Horse Archers'), symbol: "驍", beats: "sword", advantages: ["sword", "archer"], role: "archer", description: L('첫 턴 피해 +10% · 받는 피해 +4%', 'First-turn damage +10% · damage taken +4%'), effects: [{ kind: "ambush", value: 0.1 }, { kind: "guard", value: -0.04 }] },
};
export const UNIT_ADVANTAGE = 1.25;
export const UNIT_DISADVANTAGE = 0.8;
export function unitMultiplier(attacker?: Unit, defender?: Unit) {
  if (!attacker || !defender) return 1;
  if (UNITS[attacker].advantages.includes(defender)) return UNIT_ADVANTAGE;
  if (UNITS[defender].advantages.includes(attacker)) return UNIT_DISADVANTAGE;
  return 1;
}
/** 주장의 역할이 병종과 맞으면(무장-창병, 기장-기병, 궁장-궁병) 가하는 피해 +10%. */
export const APTITUDE_BONUS = 0.1;
export function aptitude(role: string | undefined, unit: Unit): SkillEffect | null {
  return role === UNITS[unit].role ? { kind: "attack", value: APTITUDE_BONUS } : null;
}

// 진형: 부대마다 하나를 고릅니다. 음수 효과는 약점입니다(방어 -0.1 = 받는 피해 +10%).
export const FORMATION_KEYS = ["basic", "fish", "circle", "wedge", "goose", "crane", "square", "eight"] as const;
export type Formation = typeof FORMATION_KEYS[number];
export const FORMATIONS: Record<Formation, { name: string; description: string; effects: SkillEffect[] }> = {
  basic: { name: L('기본진', 'Basic'), description: L('보정 없음', 'No bonus'), effects: [] },
  fish: { name: L('어린진', 'Fish Scale'), description: L('가하는 피해 +15% · 받는 피해 +10%', 'Damage dealt +15% · damage taken +10%'), effects: [{ kind: "attack", value: 0.15 }, { kind: "guard", value: -0.1 }] },
  circle: { name: L('방원진', 'Circle'), description: L('받는 피해 -15% · 가하는 피해 -10%', 'Damage taken -15% · damage dealt -10%'), effects: [{ kind: "guard", value: 0.15 }, { kind: "attack", value: -0.1 }] },
  wedge: { name: L('추행진', 'Wedge'), description: L('선제 통솔 +25 · 첫 턴 피해 +15% · 받는 피해 +5%', 'First-strike lead +25 · first-turn damage +15% · damage taken +5%'), effects: [{ kind: "initiative", value: 25 }, { kind: "ambush", value: 0.15 }, { kind: "guard", value: -0.05 }] },
  goose: { name: L('안행진', 'Wild Goose'), description: L('계략 확률 +8%p · 피해 +8% · 받는 피해 +5%', 'Scheme chance +8 pts · damage +8% · damage taken +5%'), effects: [{ kind: "tactics", value: 0.08 }, { kind: "attack", value: 0.08 }, { kind: "guard", value: -0.05 }] },
  crane: { name: L('학익진', 'Crane Wing'), description: L('반격 피해 +8% · 피해 +5% · 선제 통솔 −10', 'Counter damage +8% · damage +5% · first-strike lead −10'), effects: [{ kind: "counter", value: 0.08 }, { kind: "attack", value: 0.05 }, { kind: "initiative", value: -10 }] },
  square: { name: L('방진', 'Square'), description: L('받는 피해 −12% · 병력 회복 1% · 선제 통솔 −15', 'Damage taken −12% · heals 1% of troops · first-strike lead −15'), effects: [{ kind: "guard", value: 0.12 }, { kind: "recover", value: 0.01 }, { kind: "initiative", value: -15 }] },
  eight: { name: L('팔괘진', 'Eight Trigrams'), description: L('계략 확률 +6%p · 받는 피해 −6%', 'Scheme chance +6 pts · damage taken −6%'), effects: [{ kind: "tactics", value: 0.06 }, { kind: "guard", value: 0.06 }] },
};

export const FORMATION_RESONANCE: Record<Formation, { requirement: string; description: string; effects: SkillEffect[] }> = {
  basic: { requirement: L('추가 조건 없음', 'No condition'), description: L('추가 효과 없음', 'No extra effect'), effects: [] },
  fish: { requirement: L('무장·기장 합계 2명 이상', '2 or more Warriors or Riders'), description: L('피해 +5%', 'Damage +5%'), effects: [{ kind: "attack", value: 0.05 }] },
  circle: { requirement: L('지휘관 1명 이상', '1 or more Commanders'), description: L('받는 피해 −5%', 'Damage taken −5%'), effects: [{ kind: "guard", value: 0.05 }] },
  wedge: { requirement: L('기장 1명 이상', '1 or more Riders'), description: L('선제 통솔 +15', 'First-strike lead +15'), effects: [{ kind: "initiative", value: 15 }] },
  goose: { requirement: L('궁장·책사 합계 2명 이상', '2 or more Archers or Strategists'), description: L('계략 확률 +5%p', 'Scheme chance +5 pts'), effects: [{ kind: "tactics", value: 0.05 }] },
  crane: { requirement: L('서로 다른 세력 장수 3명', '3 officers from different factions'), description: L('반격 피해 +4%', 'Counter damage +4%'), effects: [{ kind: "counter", value: 0.04 }] },
  square: { requirement: L('주장과 부장 2명 모두 배치', 'A chief and both deputies in place'), description: L('병력 회복 +1%', 'Heals 1% of troops'), effects: [{ kind: "recover", value: 0.01 }] },
  eight: { requirement: L('주장 지력 80 이상·3명 편성', 'Chief with 80+ intellect and a full squad of 3'), description: L('계략 확률 +5%p · 받는 피해 −3%', 'Scheme chance +5 pts · damage taken −3%'), effects: [{ kind: "tactics", value: 0.05 }, { kind: "guard", value: 0.03 }] },
};
export function formationResonates(formation: Formation, members: readonly { role: string; faction: string; intelligence: number }[]) {
  if (formation === "basic") return false;
  if (formation === "fish") return members.filter(h => ["warrior", "rider"].includes(h.role)).length >= 2;
  if (formation === "circle") return members.some(h => h.role === "commander");
  if (formation === "wedge") return members.some(h => h.role === "rider");
  if (formation === "goose") return members.filter(h => ["archer", "strategist"].includes(h.role)).length >= 2;
  if (formation === "crane") return new Set(members.map(h => h.faction)).size >= 3;
  if (formation === "square") return members.length === 3;
  return members.length === 3 && members[0].intelligence >= 80;
}
