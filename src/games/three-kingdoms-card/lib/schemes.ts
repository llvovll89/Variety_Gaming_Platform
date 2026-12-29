import { L } from '../../../shared/lang';
import { aggregateSkills, aggregateStats, guardRate, schemeChance, type BattleTroop } from "./battleEngine";
import type { SkillEffect } from "./skills";

// 출정 계략: 출정 명령 때 하나를 골라 첫 턴부터 쓴다. 전투가 대개 2~3턴에 끝나서, 싸움 도중에 고르면 늦다.
export const SCHEME_KEYS = ["fire", "raid", "hold"] as const;
export type SchemeKey = typeof SCHEME_KEYS[number];
/** 적의 움직임. 적을 강하게 만들지는 않고, 어떤 계략이 통하는지만 정한다. */
export const STANCE_KEYS = ["charge", "dense", "plot"] as const;
export type Stance = typeof STANCE_KEYS[number];
export const SCHEME_FITS = ["good", "even", "bad"] as const;
export type SchemeFit = typeof SCHEME_FITS[number];

export const STANCES: Record<Stance, { name: string; description: string }> = {
  charge: { name: L('돌격', 'charging'), description: L('앞만 보고 밀고 들어옵니다.', 'They rush straight at you.') },
  dense: { name: L('밀집', 'packed'), description: L('빽빽하게 모여 자리를 지킵니다.', 'They stand packed close together.') },
  plot: { name: L('계책', 'plotting'), description: L('움직이지 않고 함정을 준비합니다.', 'They hold still and set a trap.') },
};
export const SCHEMES: Record<SchemeKey, { name: string; stat: "intelligence" | "strength" | "leadership"; statName: string; beats: Stance; losesTo: Stance; lines: Record<SchemeFit, string> }> = {
  fire: { name: L('화공', 'Fire'), stat: "intelligence", statName: L('지력', 'Intellect'), beats: "dense", losesTo: "charge", lines: {
    good: L('화공이 통했습니다! 빽빽한 적진에 불길이 번집니다.', 'The fire works! It spreads through their packed ranks.'),
    even: L('화공을 펼치며 싸움을 시작합니다.', 'You open the battle with fire.'),
    bad: L('화공이 읽혔습니다. 불을 놓기 전에 적이 들이닥칩니다.', 'They saw the fire coming and charge in before it is lit.') } },
  raid: { name: L('급습', 'Raid'), stat: "strength", statName: L('무력', 'War'), beats: "plot", losesTo: "dense", lines: {
    good: L('급습이 통했습니다! 함정을 준비하던 적이 흩어집니다.', 'The raid works! They scatter before their trap is ready.'),
    even: L('급습으로 싸움을 시작합니다.', 'You open the battle with a raid.'),
    bad: L('급습이 읽혔습니다. 빽빽한 적진에 막혀 에워싸입니다.', 'They saw the raid coming. Their packed ranks close around you.') } },
  hold: { name: L('굳히기', 'Hold'), stat: "leadership", statName: L('통솔', 'Lead'), beats: "charge", losesTo: "plot", lines: {
    good: L('굳히기가 통했습니다! 돌격해 온 적이 방패에 막힙니다.', 'Holding works! Their charge breaks on your shields.'),
    even: L('자리를 굳히고 적을 맞습니다.', 'You hold your ground and meet them.'),
    bad: L('굳히기가 읽혔습니다. 멈춰 선 사이에 함정에 걸려듭니다.', 'They saw you hold. You stand still and their trap closes.') } },
};

/** 같은 상대, 같은 병력이면 늘 같은 움직임이다. 싸워서 병력이 줄면 바뀔 수 있다. 저장하지 않는다. */
export function stanceOf(id: string, troops: number): Stance {
  let hash = 2166136261;
  for (const c of `${id}:${troops}`) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  return STANCE_KEYS[(hash >>> 8) % STANCE_KEYS.length];
}
export function schemeFit(key: SchemeKey, stance: Stance): SchemeFit {
  return SCHEMES[key].beats === stance ? "good" : SCHEMES[key].losesTo === stance ? "bad" : "even";
}
/** 계략의 효과. 부대의 해당 능력(주장 100%, 부장 30%)이 250이면 가장 세다. 읽히면 이득 없이 받는 피해만 는다. */
export function schemeEffects(key: SchemeKey, fit: SchemeFit, stat: number): SkillEffect[] {
  if (fit === "bad") return [{ kind: "guard", value: -0.12 }];
  const power = Math.min(1, Math.max(0, stat) / 250), scale = (from: number, more: number) => Math.round((from + more * power) * 100) / 100;
  const good = fit === "good";
  if (key === "fire") return [{ kind: "tactics", value: good ? scale(0.2, 0.3) : scale(0.08, 0.12) }, { kind: "fire", value: good ? scale(0.2, 0.3) : scale(0.05, 0.1) }];
  if (key === "raid") return [{ kind: "attack", value: good ? scale(0.16, 0.26) : scale(0.07, 0.13) }];
  return [{ kind: "guard", value: good ? scale(0.11, 0.18) : scale(0.05, 0.09) }];
}
const percent = (value: number) => Math.round(Math.abs(value) * 100);
/** 부대가 이미 상한에 가까우면 계략의 효과가 다 들어가지 않는다. 실제로 느는 만큼만 적고, 깎였으면 한도라고 알린다. */
function effectText(effect: SkillEffect, stats: ReturnType<typeof aggregateStats>, skills: ReturnType<typeof aggregateSkills>) {
  const { kind } = effect;
  const value = kind === "tactics" ? schemeChance(stats.intelligence, skills.tactics + effect.value) - schemeChance(stats.intelligence, skills.tactics)
    : kind === "guard" ? guardRate(skills.guard + effect.value) - guardRate(skills.guard) : effect.value;
  const limit = percent(value) < percent(effect.value) ? L(' (한도)', ' (at the limit)') : "";
  if (kind === "tactics") return L(`계략 확률 +${percent(value)}%p${limit}`, `Scheme chance +${percent(value)} pts${limit}`);
  if (kind === "fire") return L(`계략 피해 배율 +${effect.value}`, `Scheme damage multiplier +${effect.value}`);
  if (kind === "attack") return L(`가하는 피해 +${percent(effect.value)}%`, `Damage dealt +${percent(effect.value)}%`);
  return effect.value < 0 ? L(`받는 피해 +${percent(value)}%`, `Damage taken +${percent(value)}%`) : L(`받는 피해 −${percent(value)}%${limit}`, `Damage taken −${percent(value)}%${limit}`);
}
/** 고르기 전에 보여 줄 값과, 싸울 때 쓰는 값이 같은 곳에서 나온다. */
export function planScheme(troop: BattleTroop, key: SchemeKey, stance: Stance) {
  if (!SCHEME_KEYS.includes(key)) throw new Error(L('없는 계략입니다.', 'No such scheme.'));
  const fit = schemeFit(key, stance), stats = aggregateStats(troop), skills = aggregateSkills(troop), stat = stats[SCHEMES[key].stat], effects = schemeEffects(key, fit, stat);
  return { fit, stat, effects, text: effects.map(effect => effectText(effect, stats, skills)).join(" · ") };
}
export type UsedScheme = { key: SchemeKey; fit: SchemeFit };
/** 계략을 붙인 부대. 고르지 않으면 받은 부대를 그대로 돌려준다. */
export function withScheme(troop: BattleTroop, key: SchemeKey | undefined, stance: Stance): { troop: BattleTroop; scheme?: UsedScheme; opening?: string } {
  if (key === undefined) return { troop };
  const plan = planScheme(troop, key, stance);
  return { troop: { ...troop, commander: { ...troop.commander, skills: [...(troop.commander.skills ?? []), ...plan.effects] } }, scheme: { key, fit: plan.fit }, opening: SCHEMES[key].lines[plan.fit] };
}
