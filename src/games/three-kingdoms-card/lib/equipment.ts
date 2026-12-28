import { L } from '../../../shared/lang';
import type { SkillEffect } from "./skills";
export const EQUIPMENT_KEYS = ["vanguardBlade", "vanguardArmor", "vanguardHorse", "sageFan", "sageRobe", "sageScroll", "guardianSpear", "guardianArmor", "guardianSeal"] as const;
export type EquipmentKey = typeof EQUIPMENT_KEYS[number];
export const EQUIPMENT_SLOTS = ["weapon", "armor", "treasure"] as const;
export const SLOT_NAMES = { weapon: L('무기', 'Weapon'), armor: L('방어구', 'Armor'), treasure: L('보물', 'Treasure') } as const;
export const EQUIPMENT_SETS = {
  vanguard: { name: L('선봉', 'Vanguard'), two: L('가하는 피해 +4%', 'Damage dealt +4%'), three: L('선제 통솔 +10', 'First-strike lead +10'), effects2: [{ kind: "attack", value: 0.04 }], effects3: [{ kind: "initiative", value: 10 }] },
  sage: { name: L('책략', 'Sage'), two: L('계략 확률 +4%p', 'Scheme chance +4 pts'), three: L('계략 피해 배율 +0.15', 'Scheme damage multiplier +0.15'), effects2: [{ kind: "tactics", value: 0.04 }], effects3: [{ kind: "fire", value: 0.15 }] },
  guardian: { name: L('수호', 'Guardian'), two: L('받는 피해 −4%', 'Damage taken −4%'), three: L('매 턴 병력 회복 +1%', 'Heals 1% of troops each turn'), effects2: [{ kind: "guard", value: 0.04 }], effects3: [{ kind: "recover", value: 0.01 }] },
} satisfies Record<string, { name: string; two: string; three: string; effects2: SkillEffect[]; effects3: SkillEffect[] }>;
export type EquipmentSet = keyof typeof EQUIPMENT_SETS;
type Bonuses = { leadership: number; strength: number; intelligence: number };
export const EQUIPMENT: Record<EquipmentKey, { name: string; slot: typeof EQUIPMENT_SLOTS[number]; set: EquipmentSet; symbol: string; stats: Partial<Bonuses>; effects: SkillEffect[] }> = {
  vanguardBlade: { name: L('선봉 장도', 'Vanguard Saber'), slot: "weapon", set: "vanguard", symbol: "刃", stats: { strength: 5 }, effects: [] },
  vanguardArmor: { name: L('선봉 전갑', 'Vanguard Armor'), slot: "armor", set: "vanguard", symbol: "甲", stats: { leadership: 2 }, effects: [{ kind: "guard", value: 0.008 }] },
  vanguardHorse: { name: L('선봉 군마', 'Vanguard Warhorse'), slot: "treasure", set: "vanguard", symbol: "馬", stats: {}, effects: [{ kind: "initiative", value: 2 }] },
  sageFan: { name: L('책략 우선', 'Sage Feather Fan'), slot: "weapon", set: "sage", symbol: "扇", stats: { intelligence: 5 }, effects: [] },
  sageRobe: { name: L('책략 학창의', 'Sage Robe'), slot: "armor", set: "sage", symbol: "衣", stats: { intelligence: 2 }, effects: [{ kind: "guard", value: 0.005 }] },
  sageScroll: { name: L('책략 병서', 'Sage War Book'), slot: "treasure", set: "sage", symbol: "卷", stats: {}, effects: [{ kind: "tactics", value: 0.008 }] },
  guardianSpear: { name: L('수호 장창', 'Guardian Spear'), slot: "weapon", set: "guardian", symbol: "槍", stats: { leadership: 3, strength: 2 }, effects: [] },
  guardianArmor: { name: L('수호 중갑', 'Guardian Plate'), slot: "armor", set: "guardian", symbol: "盾", stats: {}, effects: [{ kind: "guard", value: 0.012 }] },
  guardianSeal: { name: L('수호 군인', 'Guardian Seal'), slot: "treasure", set: "guardian", symbol: "印", stats: { leadership: 2 }, effects: [{ kind: "counter", value: 0.008 }] },
};
export type EquipmentItem = { id: string; key: EquipmentKey; level: number; heroId: string | null };
export const EQUIPMENT_LIMIT = 300;
export const EQUIPMENT_MAX_LEVEL = 10;
export const CRAFT_COST = { gold: 300, materials: 15 };
export function equipmentUpgradeCost(level: number) { return { gold: 150 * level * level, materials: 5 * level }; }
export function equipmentEffectDescription(effect: SkillEffect) {
  const percent = Number((effect.value * 100).toFixed(1));
  switch (effect.kind) {
    case "guard": return L(`받는 피해 -${percent}%`, `Damage taken -${percent}%`);
    case "counter": return L(`받은 피해의 ${percent}% 반사`, `Returns ${percent}% of damage taken`);
    case "tactics": return L(`계략 발동 확률 +${percent}%p`, `Scheme chance +${percent} pts`);
    case "initiative": return L(`선제 판정 통솔 +${effect.value}`, `Lead for the first strike +${effect.value}`);
    default: return `${effect.kind} +${effect.value}`;
  }
}
export function salvageMaterials(item: EquipmentItem) { return Math.floor((CRAFT_COST.materials + 5 * (item.level - 1) * item.level / 2) / 2); }
export function equipmentStats(items: readonly EquipmentItem[], heroId: string): Bonuses {
  const stats = { leadership: 0, strength: 0, intelligence: 0 };
  for (const item of items.filter(item => item.heroId === heroId)) for (const key of Object.keys(stats) as (keyof Bonuses)[]) stats[key] += (EQUIPMENT[item.key].stats[key] ?? 0) * item.level;
  return stats;
}
export function effectiveHero<T extends Bonuses & { id: string }>(items: readonly EquipmentItem[], hero: T): T {
  const bonus = equipmentStats(items, hero.id);
  return { ...hero, leadership: hero.leadership + bonus.leadership, strength: hero.strength + bonus.strength, intelligence: hero.intelligence + bonus.intelligence };
}
export function equipmentSetCounts(items: readonly EquipmentItem[], heroId: string) {
  return Object.keys(EQUIPMENT_SETS).map(key => ({ key: key as EquipmentSet, count: items.filter(item => item.heroId === heroId && EQUIPMENT[item.key].set === key).length }));
}
export function equipmentEffects(items: readonly EquipmentItem[], heroId: string): SkillEffect[] {
  const effects = items.filter(item => item.heroId === heroId).flatMap(item => EQUIPMENT[item.key].effects.map(effect => ({ ...effect, value: effect.value * item.level })));
  for (const set of equipmentSetCounts(items, heroId)) {
    if (set.count >= 2) effects.push(...EQUIPMENT_SETS[set.key].effects2);
    if (set.count >= 3) effects.push(...EQUIPMENT_SETS[set.key].effects3);
  }
  return effects;
}
