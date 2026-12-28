import { L } from '../../../shared/lang';
// 특수능력: 등급에 따라 단계(+, ++, +++)가 제한됩니다. 1~2성은 없음, 3성 +, 4성 ++, 5성 +++.
export type SkillKind = "attack" | "guard" | "initiative" | "tactics" | "fury" | "recover" | "fiscal" | "tutor"
  | "counter" | "desperate" | "ambush" | "awe" | "fire" | "plunder";
export type SkillEffect = { kind: SkillKind; value: number };

export const SKILL_KINDS: Record<SkillKind, { common: string; scope: "battle" | "castle"; values: readonly [number, number, number]; describe: (v: number) => string }> = {
  attack: { common: L('공격적 지휘', 'Bold Command'), scope: "battle", values: [0.05, 0.1, 0.15], describe: v => L(`가하는 피해 +${Math.round(v * 100)}%`, `Damage dealt +${Math.round(v * 100)}%`) },
  guard: { common: L('방어적 지휘', 'Steady Command'), scope: "battle", values: [0.04, 0.08, 0.12], describe: v => L(`받는 피해 -${Math.round(v * 100)}%`, `Damage taken -${Math.round(v * 100)}%`) },
  initiative: { common: L('선제 지휘', 'Swift Command'), scope: "battle", values: [10, 20, 30], describe: v => L(`선제 판정 통솔 +${v}`, `Lead for the first strike +${v}`) },
  tactics: { common: L('계략 지휘', 'Cunning Command'), scope: "battle", values: [0.05, 0.1, 0.15], describe: v => L(`계략 발동 확률 +${Math.round(v * 100)}%p`, `Scheme chance +${Math.round(v * 100)} pts`) },
  fury: { common: L('맹장', 'Fierce'), scope: "battle", values: [0.08, 0.12, 0.16], describe: v => L(`${Math.round(v * 100)}% 확률로 피해 1.5배`, `${Math.round(v * 100)}% chance of 1.5× damage`) },
  recover: { common: L('군의', 'Medic'), scope: "battle", values: [0.01, 0.02, 0.03], describe: v => L(`매 턴 병력 ${Math.round(v * 100)}% 회복`, `Heals ${Math.round(v * 100)}% of troops each turn`) },
  fiscal: { common: L('내정', 'Governance'), scope: "castle", values: [0.05, 0.1, 0.15], describe: v => L(`금 생산 +${Math.round(v * 100)}%`, `Gold output +${Math.round(v * 100)}%`) },
  counter: { common: L('반격', 'Counter'), scope: "battle", values: [0.04, 0.08, 0.12], describe: v => L(`받은 피해의 ${Math.round(v * 100)}%를 적에게 반사`, `Returns ${Math.round(v * 100)}% of damage taken`) },
  desperate: { common: L('불굴', 'Unyielding'), scope: "battle", values: [0.1, 0.2, 0.3], describe: v => L(`병력 50% 이하일 때 가하는 피해 +${Math.round(v * 100)}%`, `Damage dealt +${Math.round(v * 100)}% at half troops or less`) },
  ambush: { common: L('기습', 'Ambush'), scope: "battle", values: [0.2, 0.35, 0.5], describe: v => L(`첫 턴 가하는 피해 +${Math.round(v * 100)}%`, `First-turn damage +${Math.round(v * 100)}%`) },
  awe: { common: L('위엄', 'Majesty'), scope: "battle", values: [0.5, 1, 1.5], describe: v => L(`매력의 사기 효과 +${Math.round(v * 100)}% (피해 감소 상한 ${20 + Math.round(v * 20)}%)`, `Charm’s morale effect +${Math.round(v * 100)}% (cuts damage by up to ${20 + Math.round(v * 20)}%)`) },
  fire: { common: L('화공', 'Fire Attack'), scope: "battle", values: [0.2, 0.35, 0.5], describe: v => L(`계략 발동 시 피해 배율 +${v.toFixed(2)}`, `Scheme damage multiplier +${v.toFixed(2)}`) },
  plunder: { common: L('약탈', 'Plunder'), scope: "castle", values: [0.1, 0.2, 0.3], describe: v => L(`토벌 승리 금 보상 +${Math.round(v * 100)}%`, `Gold for sortie wins +${Math.round(v * 100)}%`) },
  tutor: { common: L('학습', 'Study'), scope: "castle", values: [0.1, 0.2, 0.3], describe: v => L(`획득 경험치 +${Math.round(v * 100)}%`, `XP gained +${Math.round(v * 100)}%`) },
};

export const SKILL_STEPS = ["", "+", "++", "+++"] as const;
/** 별 등급 → 단계. 1~2성 0(없음), 3성 1, 4성 2, 5성 3. */
export function skillTier(stars: number) { return Math.max(0, Math.min(3, Math.floor(stars) - 2)); }
export function skillLabel(tier: number) { return SKILL_STEPS[Math.max(0, Math.min(3, tier))]; }

export type HeroSkill = { name: string; kind: SkillKind; common: boolean; tier: number; label: string; description: string; effect: SkillEffect };
export function skillEffect(kind: SkillKind, tier: number): SkillEffect | null {
  return tier < 1 ? null : { kind, value: SKILL_KINDS[kind].values[Math.min(3, tier) - 1] };
}
export function makeSkill(name: string, kind: SkillKind, common: boolean, stars: number): HeroSkill | null {
  const tier = skillTier(stars); const effect = skillEffect(kind, tier);
  return effect ? { name, kind, common, tier, label: skillLabel(tier), description: SKILL_KINDS[kind].describe(effect.value), effect } : null;
}
