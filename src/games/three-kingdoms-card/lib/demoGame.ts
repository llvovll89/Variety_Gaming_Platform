import { L } from '../../../shared/lang';
import { z } from "zod";
import { simulateBattle, type BattleTroop, type BattleResult } from "./battleEngine";
import { gainExperience } from "./progression";
import { aggregateSkills } from "./battleEngine";
import { SCHEME_FITS, SCHEME_KEYS, stanceOf, withScheme, type SchemeKey } from "./schemes";
import { heroSkillEffects } from "./heroSkills";
import { troopBonds, troopSynergy } from "./synergy";
import { aptitude, formationResonates, FORMATION_RESONANCE, FORMATION_KEYS, FORMATIONS, UNIT_KEYS, UNITS, type Formation, type Unit } from "./tactics";
import { HERO_CATALOG, HERO_ROSTER_LIMIT, baseStats, catalogHero, type HeroKey } from "./heroCatalog";
import { busyHeroIds, expeditionReward, MILESTONES, milestoneProgress, RESEARCH, RESEARCH_KEYS, researchCost, ROUTES, ROUTE_KEYS, type ResearchKey, type RouteKey } from "./campaign";
import { DAILY_CHALLENGE_LIMIT, runChallenge, TOWER_FLOORS, WAR_OFFICERS, WAR_SHOP, WAR_SHOP_KEYS, type WarShopItem } from "./challenges";
import { CRAFT_COST, effectiveHero, EQUIPMENT, EQUIPMENT_KEYS, EQUIPMENT_LIMIT, EQUIPMENT_MAX_LEVEL, equipmentEffects, equipmentUpgradeCost, salvageMaterials, type EquipmentItem, type EquipmentKey } from "./equipment";

export const BUILDINGS = {
  ADMINISTRATION: { name: L('정방', 'Town Hall'), resource: "gold", label: L('금', 'Gold'), perMinute: 10, description: L('조세를 거두고 영지의 살림을 맡습니다.', 'Collects taxes and keeps the domain’s books.') },
  FARM: { name: L('농장', 'Farm'), resource: "food", label: L('식량', 'Food'), perMinute: 20, description: L('백성을 먹이고 원정을 준비합니다.', 'Feeds the people and readies expeditions.') },
  BARRACKS: { name: L('병영', 'Barracks'), resource: "reserves", label: L('예비군', 'Reserves'), perMinute: 8, description: L('훈련된 병사를 부대에 보충합니다.', 'Supplies trained soldiers to your squads.') },
} as const;
export type BuildingType = keyof typeof BUILDINGS;
export const MAX_BUILDING_LEVEL = 30;
/** 건물이 이 레벨에 도달하는 순간 한 번 지급되는 초빙장. */
export const BUILDING_MILESTONES: Record<number, number> = { 10: 2, 20: 3, 30: 5 };
export const DISMISS_REFUND = [30, 60, 150, 400, 1000] as const;
export const promoteCost = (stars: number) => stars * 500;
const count = z.number().finite().nonnegative();
const stat = z.number().int().min(0).max(10000);
const timestamp = z.number().int().min(0).max(8.64e15);
const freshCampaign = () => ({ research: { economy: 0, logistics: 0, training: 0 }, researchJob: null, expeditions: [], completedExpeditions: 0, claimedMilestones: [] });
const campaignSchema = z.object({
  research: z.object({ economy: count.int().max(10), logistics: count.int().max(10), training: count.int().max(10) }),
  researchJob: z.object({ key: z.enum(RESEARCH_KEYS), finishesAt: timestamp }).nullable(),
  expeditions: z.array(z.object({ id: z.string(), heroId: z.string(), route: z.enum(["scout", "trade", "frontier"]), startedAt: timestamp, finishesAt: timestamp, gold: count.int().max(1e6), food: count.int().max(1e6), experience: count.int().max(1e6) })).max(2),
  completedExpeditions: count.int(), claimedMilestones: z.array(z.string()).max(MILESTONES.length),
}).default(freshCampaign);
const heroObject = z.object({
  id: z.string(), userId: z.string(), name: z.string(), templateKey: z.string(), stars: z.number().int().min(1).max(5),
  level: z.number().int().min(1).max(100), experience: count.int(), leadership: stat,
  strength: stat, intelligence: stat, politics: stat, charm: stat, maxTroops: count.int(),
  statPoints: count.int().max(100000), spent: z.tuple([stat, stat, stat, stat, stat]),
  locked: z.boolean().default(false), favorite: z.boolean().default(false),
});
// 매력 도입 이전 저장본은 카탈로그 기준 값으로 채웁니다.
const heroSchema = z.preprocess(raw => {
  if (raw && typeof raw === "object") {
    const h = raw as { templateKey?: string; stars?: number; charm?: number; statPoints?: number; spent?: number[] };
    const known = HERO_CATALOG.some(t => t.key === h.templateKey) && Number.isInteger(h.stars) && h.stars! >= 1 && h.stars! <= 5;
    return { ...raw, charm: h.charm ?? (known ? baseStats(h.templateKey!, h.stars!).charm : 0), statPoints: h.statPoints ?? 0, spent: h.spent ?? [0, 0, 0, 0, 0] };
  }
  return raw;
}, heroObject);
export type DemoHero = z.infer<typeof heroSchema>;
const battleSchema = z.object({
  winner: z.enum(["ATTACKER", "DEFENDER", "DRAW"]), turns: z.number().int().min(0).max(10),
  logs: z.array(z.string()), attackerRemaining: count, defenderRemaining: count,
  experienceReward: count, goldReward: count, id: z.string(), targetName: z.string(), createdAt: z.string(),
  materialReward: count.int().optional(),
  scheme: z.object({ key: z.enum(SCHEME_KEYS), fit: z.enum(SCHEME_FITS) }).optional(),
  replay: z.object({ attackerName: z.string(), defenderName: z.string(), frames: z.array(z.object({ turn: count.int().max(10), attacker: count.int(), defender: count.int(), message: z.string() })).min(1).max(21) }).optional(),
});
const freshWarRoom = () => ({ towerFloor: 0, medals: 0, dailyDate: "", dailyAttempts: 0, dailyBest: 0, shopCounts: [0, 0, 0] as [number, number, number], lastReport: null });
const warRoomSchema = z.object({
  towerFloor: count.int().max(TOWER_FLOORS), medals: count.int().max(1e9), dailyDate: z.string().max(10), dailyAttempts: count.int().max(DAILY_CHALLENGE_LIMIT), dailyBest: count.int().max(3),
  shopCounts: z.tuple([count.int().max(2), count.int().max(3), count.int().max(1)]),
  lastReport: battleSchema.extend({ mode: z.enum(["tower", "daily"]), medals: count.int(), rewarded: z.boolean() }).nullable(),
}).default(freshWarRoom);
const presetSchema = z.object({ name: z.string().min(1).max(16), heroIds: z.tuple([z.string().nullable(), z.string().nullable(), z.string().nullable()]), unit: z.enum(UNIT_KEYS), formation: z.enum(FORMATION_KEYS) }).nullable();
const freshForge = () => ({ materials: 30, items: [] as EquipmentItem[] });
const forgeSchema = z.object({ materials: count.int().max(1e9), items: z.array(z.object({ id: z.string(), key: z.enum(EQUIPMENT_KEYS), level: z.number().int().min(1).max(EQUIPMENT_MAX_LEVEL), heroId: z.string().nullable() })).max(EQUIPMENT_LIMIT) }).default(freshForge);
const troopSchema = z.object({ id: z.string(), name: z.string(), currentTroops: count.int().max(1e6), heroIds: z.tuple([z.string().nullable(), z.string().nullable(), z.string().nullable()]),
  unit: z.enum(UNIT_KEYS).default("spear"), formation: z.enum(FORMATION_KEYS).default("basic") });
type TroopState = z.infer<typeof troopSchema>;
const dailySchema = z.object({ date: z.string().max(10), progress: z.tuple([count.int(), count.int(), count.int()]), claimed: z.tuple([z.boolean(), z.boolean(), z.boolean()]), sweeps: count.int().max(99).default(0) });
const TROOP_NAMES = [L('제1군', '1st Squad'), L('제2군', '2nd Squad'), L('제3군', '3rd Squad')];
/** 1단계의 토벌 대상. n은 저장에 남는 대상의 uid 번호다. */
const FIRST_TARGETS = [
  { n: 20, name: L('황건적 잔당', 'Yellow Turban Remnants'), commander: L('황건 두목', 'Yellow Turban Chief') },
  { n: 22, name: L('산적의 은신처', 'Bandit Hideout'), commander: L('산적 두령', 'Bandit Chief') },
  { n: 24, name: L('흑산군 주둔지', 'Black Mountain Camp'), commander: L('장연', 'Zhang Yan') },
];
const emptyTroop = (n: number, name: string): TroopState => ({ id: uid(n), name, currentTroops: 0, heroIds: [null, null, null], unit: "spear", formation: "basic" });
const freshDaily = (date: string) => ({ date, progress: [0, 0, 0] as [number, number, number], claimed: [false, false, false] as [boolean, boolean, boolean], sweeps: 0 });
type Named = { id: string; name: string; templateKey: string };
const localizeHero = <H extends Named>(h: H): H => HERO_CATALOG.some(t => t.key === h.templateKey) ? { ...h, name: catalogHero(h.templateKey).name } : h;
/**
 * 저장에는 장수·부대·토벌 대상의 이름이 글로 들어 있다. 불러올 때 지금 언어의 이름으로 바꾼다.
 * 플레이어가 지은 이름(군주, 영지, 프리셋)과 지난 전투 기록은 그대로 둔다.
 */
function localizeNames<S extends { heroes: Named[]; troops: { name: string }[]; targets: { id: string; name: string; commander: Named; deputies: Named[] }[] }>(s: S): S {
  return { ...s, heroes: s.heroes.map(localizeHero), troops: s.troops.map((t, i) => ({ ...t, name: TROOP_NAMES[i] })), targets: s.targets.map(t => {
    const first = FIRST_TARGETS.find(f => uid(f.n) === t.id);
    if (first) return { ...t, name: first.name, commander: { ...t.commander, name: first.commander } };
    const commander = localizeHero(t.commander), slot = /^stage-\d+-([012])$/.exec(t.id)?.[1];
    return { ...t, name: slot ? targetName(commander.name, Number(slot)) : t.name, commander, deputies: t.deputies.map(localizeHero) };
  }) };
}
// 부대가 하나뿐이던 저장본(troop)과 초빙장 시계·일일 과제가 없던 저장본을 현재 형식으로 옮깁니다.
function migrateSave(raw: unknown) {
  if (!raw || typeof raw !== "object") return raw;
  const s = { ...raw } as Record<string, unknown> & { troop?: TroopState; troops?: TroopState[]; castle?: { lastUpdatedAt?: string } };
  if (!s.troops && s.troop) { s.troops = [s.troop, emptyTroop(4, TROOP_NAMES[1]), emptyTroop(5, TROOP_NAMES[2])]; delete s.troop; }
  s.ticketClock ??= s.castle?.lastUpdatedAt;
  s.daily ??= freshDaily("");
  const heroes = Array.isArray(s.heroes) ? s.heroes as { templateKey?: unknown }[] : [];
  s.collected ??= [...new Set(heroes.map(h => h.templateKey).filter((k): k is string => typeof k === "string"))];
  return s;
}
export const demoSchema = z.preprocess(migrateSave, z.object({
  version: z.literal(2),
  lordName: z.string().max(12), castleName: z.string().max(12), recruitmentTickets: count.int().max(999),
  castle: z.object({ id: z.string(), userId: z.string(), gold: count.max(1e9), food: count.max(1e9), reserves: count.max(1e9), lastUpdatedAt: z.iso.datetime() }),
  buildings: z.array(z.object({ type: z.enum(["ADMINISTRATION", "FARM", "BARRACKS"]), level: z.number().int().min(1).max(MAX_BUILDING_LEVEL) })).length(3),
  stage: count.int().min(1).max(10000).default(1),
  heroes: z.array(heroSchema).max(HERO_ROSTER_LIMIT),
  troops: z.array(troopSchema).length(3), activeTroop: z.number().int().min(0).max(2).default(0),
  ticketClock: z.iso.datetime(), daily: dailySchema, pity: count.int().max(1000).default(0),
  collected: z.array(z.string()).max(1000).default([]), collectionClaimed: count.int().max(100).default(0),
  targets: z.array(z.object({ id: z.string(), name: z.string(), currentTroops: count.int(), goldReward: count.int(), commander: heroSchema, deputies: z.array(heroSchema).max(2).default([]), unit: z.enum(UNIT_KEYS).default("spear") })).length(3),
  battles: z.array(battleSchema).max(10),
  campaign: campaignSchema,
  warRoom: warRoomSchema,
  presets: z.tuple([presetSchema, presetSchema, presetSchema]).default(() => [null, null, null] as [null, null, null]),
  forge: forgeSchema,
}).refine(s => new Set(s.buildings.map(b => b.type)).size === 3
  && new Set(s.heroes.map(h => h.id)).size === s.heroes.length
  && s.troops.flatMap(t => t.heroIds).filter(Boolean).every(id => s.heroes.some(h => h.id === id))
  && new Set(s.troops.flatMap(t => t.heroIds).filter(Boolean)).size === s.troops.flatMap(t => t.heroIds).filter(Boolean).length
  && s.heroes.every(h => HERO_CATALOG.some(template => template.key === h.templateKey))
  && s.troops.every(t => (t.heroIds[0] !== null || (t.heroIds.every(id => id === null) && t.currentTroops === 0))
    && t.currentTroops <= Math.floor(s.heroes.filter(h => t.heroIds.includes(h.id)).reduce((sum, h) => sum + h.maxTroops + effectiveHero(s.forge.items, h).leadership * 10, 0) * (1 + s.campaign.research.logistics * 0.03)))
  && s.campaign.expeditions.every(e => s.heroes.some(h => h.id === e.heroId) && !s.troops.some(t => t.heroIds.includes(e.heroId)) && e.finishesAt >= e.startedAt)
  && new Set(s.campaign.expeditions.map(e => e.heroId)).size === s.campaign.expeditions.length
  && new Set(s.campaign.expeditions.map(e => e.id)).size === s.campaign.expeditions.length
  && s.campaign.claimedMilestones.every(id => MILESTONES.some(m => m.id === id))
  && new Set(s.campaign.claimedMilestones).size === s.campaign.claimedMilestones.length
  && (!s.campaign.researchJob || s.campaign.research[s.campaign.researchJob.key] < 10)
  && new Set(s.forge.items.map(item => item.id)).size === s.forge.items.length
  && s.forge.items.every(item => !item.heroId || s.heroes.some(h => h.id === item.heroId))
  && new Set(s.forge.items.filter(item => item.heroId).map(item => `${item.heroId}:${EQUIPMENT[item.key].slot}`)).size === s.forge.items.filter(item => item.heroId).length)
  .transform(localizeNames));
export type DemoState = z.infer<typeof demoSchema>;
export type DemoBattle = z.infer<typeof battleSchema>;
/** 자리를 비운 동안 자원은 최대 12시간분까지만 쌓입니다. */
export const OFFLINE_CAP_SECONDS = 12 * 3600;
export const SWEEP_LIMIT = 3;
/** 도감(만난 장수 수) 달성 보상. 순서대로 한 번씩 받습니다. */
export const COLLECTION_REWARDS = [
  { count: 10, tickets: 2, gold: 1000 }, { count: 20, tickets: 3, gold: 2000 }, { count: 30, tickets: 5, gold: 3000 },
  { count: 40, tickets: 5, gold: 5000 }, { count: 50, tickets: 8, gold: 8000 }, { count: 64, tickets: 15, gold: 15000 },
  { count: 88, tickets: 20, gold: 25000 },
] as const;
/** 재접속 시 보여줄 방치 보상 요약. */
export function offlineSummary(before: DemoState, after: DemoState) {
  return {
    seconds: Math.max(0, Math.floor((Date.parse(after.castle.lastUpdatedAt) - Date.parse(before.castle.lastUpdatedAt)) / 1000)),
    gold: Math.floor(after.castle.gold - before.castle.gold), food: Math.floor(after.castle.food - before.castle.food),
    reserves: Math.floor(after.castle.reserves - before.castle.reserves), tickets: after.recruitmentTickets - before.recruitmentTickets,
  };
}
/** 소탕: 지난 단계 보상의 일부를 병력 손실 없이 받습니다. */
export function sweepReward(state: DemoState) {
  const previous = [0, 1, 2].map(slot => generateTarget(state.stage - 1, slot));
  const barracks = state.buildings.find(b => b.type === "BARRACKS")!.level;
  return { gold: Math.floor(previous.reduce((sum, t) => sum + t.goldReward, 0) * 0.5), experience: Math.floor((state.stage - 1) * 30 * (1 + barracks * 0.02)) };
}
/** 이 횟수 안에 5성이 반드시 나옵니다. */
export const PITY_LIMIT = 80;
export const TICKET_INTERVAL = 30 * 60 * 1000;
export const TICKET_CAP = 10;
export const DAILY_QUESTS = [
  { name: L('토벌 승리', 'Win sorties'), goal: 3, reward: L('초빙장 1장', '1 invitation') },
  { name: L('장수 모집', 'Recruit officers'), goal: 5, reward: L('금 800', '800 gold') },
  { name: L('영지 활동', 'Tend the domain'), goal: 2, reward: L('식량 1000', '1,000 food') },
] as const;
/** 기기 현지 날짜 기준 YYYY-MM-DD. */
export function dayKey(now: number) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** 제2군은 정방 10레벨, 제3군은 20레벨에 열립니다. */
export function troopSlots(state: DemoState) {
  const level = state.buildings.find(b => b.type === "ADMINISTRATION")!.level;
  return 1 + (level >= 10 ? 1 : 0) + (level >= 20 ? 1 : 0);
}
export const activeTroop = (state: DemoState) => state.troops[state.activeTroop];
export const assignedIds = (state: DemoState) => state.troops.flatMap(t => t.heroIds).filter((id): id is string => id !== null);
export function nextTicketIn(state: DemoState, now: number) {
  return state.recruitmentTickets >= TICKET_CAP ? null : Math.max(0, Date.parse(state.ticketClock) + TICKET_INTERVAL - now);
}
export const STORAGE_KEY = "three-kingdoms-local-v2";
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function hero(n: number, name: string, stars: number, stats: number[]): DemoHero {
  return { id: uid(n), userId: uid(1), name, templateKey: "npc", stars, level: 1, experience: 0,
    leadership: stats[0], strength: stats[1], intelligence: stats[2], politics: stats[3], charm: stats[4] ?? 0, maxTroops: stars * 300, statPoints: 0, spent: [0, 0, 0, 0, 0], locked: false, favorite: false };
}
export function createDemo(now: number): DemoState {
  return {
    version: 2, lordName: "", castleName: "", recruitmentTickets: 3,
    castle: { id: uid(2), userId: uid(1), gold: 1200, food: 1800, reserves: 1500, lastUpdatedAt: new Date(now).toISOString() },
    buildings: [{ type: "ADMINISTRATION", level: 1 }, { type: "FARM", level: 1 }, { type: "BARRACKS", level: 1 }],
    heroes: [],
    troops: [emptyTroop(3, TROOP_NAMES[0]), emptyTroop(4, TROOP_NAMES[1]), emptyTroop(5, TROOP_NAMES[2])], activeTroop: 0,
    ticketClock: new Date(now).toISOString(), daily: freshDaily(dayKey(now)), pity: 0, collected: [], collectionClaimed: 0,
    targets: [
      { id: uid(20), name: FIRST_TARGETS[0].name, currentTroops: 300, goldReward: 150, commander: hero(21, FIRST_TARGETS[0].commander, 1, [25, 30, 20, 10, 15]), deputies: [], unit: "spear" },
      { id: uid(22), name: FIRST_TARGETS[1].name, currentTroops: 700, goldReward: 300, commander: hero(23, FIRST_TARGETS[1].commander, 2, [58, 65, 40, 20, 30]), deputies: [], unit: "cavalry" },
      { id: uid(24), name: FIRST_TARGETS[2].name, currentTroops: 1300, goldReward: 600, commander: hero(25, FIRST_TARGETS[2].commander, 3, [78, 82, 65, 40, 45]), deputies: [], unit: "archer" },
    ], battles: [], stage: 1, campaign: freshCampaign(), warRoom: freshWarRoom(), presets: [null, null, null], forge: freshForge(),
  };
}
/** 단계별 적 병력 배율. 지수 증가는 후반에 벽이 되어 완만한 거듭제곱 곡선을 씁니다(밸런스 시뮬레이션으로 조정). */
export const enemyScale = (stage: number) => (1 + 0.3 * (stage - 1)) ** 1.7;
const targetName = (commander: string, slot: number) => [
  L(`${commander}의 선봉대`, `${commander}’s Vanguard`), L(`${commander}의 주둔군`, `${commander}’s Garrison`), L(`${commander}의 본진`, `${commander}’s Main Camp`),
][slot];
/** 2단계부터의 토벌 대상. 같은 단계·슬롯이면 항상 같은 적이 나옵니다. */
export function generateTarget(stage: number, slot: number): DemoState["targets"][number] {
  const template = HERO_CATALOG[(stage * 3 + slot) % HERO_CATALOG.length];
  const stars = Math.min(5, 1 + Math.floor(stage / 2));
  const bonus = Math.floor((stage - 1) * 3);
  const base = baseStats(template.key, stars);
  const troops = Math.round(300 * enemyScale(stage) * (1 + slot * 0.6) / 10) * 10;
  const commander: DemoHero = { id: `stage-${stage}-${slot}-commander`, userId: uid(1), name: template.name, templateKey: template.key, stars,
    level: Math.min(100, stage), experience: 0, leadership: base.leadership + bonus, strength: base.strength + bonus, intelligence: base.intelligence + bonus,
    politics: base.politics, charm: base.charm + bonus, maxTroops: base.maxTroops, statPoints: 0, spent: [0, 0, 0, 0, 0], locked: false, favorite: false };
  const deputyCount = stage >= 6 ? 2 : stage >= 3 ? 1 : 0;
  const deputies = Array.from({ length: deputyCount }, (_, k) => {
    const t = HERO_CATALOG[(stage * 7 + slot * 3 + k * 5 + 11) % HERO_CATALOG.length]; const s = Math.max(1, stars - 1); const b = baseStats(t.key, s);
    return { ...commander, id: `stage-${stage}-${slot}-deputy-${k}`, name: t.name, templateKey: t.key, stars: s,
      leadership: b.leadership + bonus, strength: b.strength + bonus, intelligence: b.intelligence + bonus, politics: b.politics, charm: b.charm + bonus, maxTroops: b.maxTroops };
  }).filter(d => d.templateKey !== template.key);
  return { id: `stage-${stage}-${slot}`, name: targetName(template.name, slot), currentTroops: Math.min(1e6, troops), goldReward: Math.floor(troops * 0.5), commander, deputies, unit: UNIT_KEYS[(stage + slot) % UNIT_KEYS.length] };
}
/** 모든 대상을 토벌했다면 다음 단계로 넘어갑니다(입력 불변). */
export function advanceStage(state: DemoState): DemoState {
  if (state.targets.some(t => t.currentTroops > 0)) return state;
  const stage = state.stage + 1;
  return { ...state, stage, targets: [0, 1, 2].map(slot => generateTarget(stage, slot)) };
}
/** 영지 효과 계산용: 제1군 기준, 주장 100% + 부장 30% (주장이 없으면 빈 부대). */
function troopForSkills(state: DemoState) {
  const [lead, ...rest] = selectedHeroes(state, 0).map(h => ({ ...h, skills: heroSkillEffects(h.templateKey, h.stars) }));
  return { id: "", name: "", currentTroops: 0, commander: lead ?? { name: "", leadership: 0, strength: 0, intelligence: 0 }, deputies: rest };
}
export function production(state: DemoState) {
  const skills = aggregateSkills(troopForSkills(state));
  const bonus = (1 + Math.max(0, ...state.heroes.map(h => h.politics)) / 1000) * (1 + skills.fiscal) * (1 + state.campaign.research.economy * 0.05);
  const result = { gold: 0, food: 0, reserves: 0 };
  state.buildings.forEach(b => { const rule = BUILDINGS[b.type]; result[rule.resource] = b.level * rule.perMinute * bonus; });
  return result;
}
export function syncDemo(original: DemoState, now: number): DemoState {
  if (!original.lordName) return original;
  let state = advanceStage(original);
  if (state.daily.date !== dayKey(now)) state = { ...state, daily: freshDaily(dayKey(now)) };
  if (state.warRoom.dailyDate !== dayKey(now)) state = { ...state, warRoom: { ...state.warRoom, dailyDate: dayKey(now), dailyAttempts: 0, dailyBest: 0, shopCounts: [0, 0, 0] } };
  const clock = Date.parse(state.ticketClock);
  if (state.recruitmentTickets >= TICKET_CAP) { if (clock < now) state = { ...state, ticketClock: new Date(now).toISOString() }; }
  else if (now - clock >= TICKET_INTERVAL) {
    const gained = Math.floor((now - clock) / TICKET_INTERVAL); const tickets = Math.min(TICKET_CAP, state.recruitmentTickets + gained);
    state = { ...state, recruitmentTickets: tickets, ticketClock: new Date(tickets >= TICKET_CAP ? now : clock + gained * TICKET_INTERVAL).toISOString() };
  }
  const elapsed = Math.max(0, Math.floor((now - Date.parse(state.castle.lastUpdatedAt)) / 1000));
  if (!elapsed) return state;
  const rate = production(state); const productive = Math.min(elapsed, OFFLINE_CAP_SECONDS);
  const castle = { ...state.castle, lastUpdatedAt: new Date(Date.parse(state.castle.lastUpdatedAt) + elapsed * 1000).toISOString() };
  for (const key of ["gold", "food", "reserves"] as const) castle[key] = Math.min(1e9, castle[key] + rate[key] * productive / 60);
  return { ...state, castle };
}
export function selectedHeroes(state: DemoState, index = state.activeTroop) {
  return state.troops[index].heroIds.flatMap(id => { const h = state.heroes.find(h => h.id === id); return h ? [h] : []; });
}
export function troopCapacity(state: DemoState, index = state.activeTroop) {
  return Math.min(1e6, Math.floor(selectedHeroes(state, index).reduce((sum, h) => sum + h.maxTroops + effectiveHero(state.forge.items, h).leadership * 10, 0) * (1 + state.campaign.research.logistics * 0.03)));
}
/** 특수능력을 붙이고, 세력 시너지는 주장 능력에 더합니다. */
function withSynergy(troop: { id: string; name: string; currentTroops: number; commander: DemoHero; deputies: DemoHero[]; unit?: Unit; formation?: Formation }, equipment: readonly EquipmentItem[] = []): BattleTroop {
  const withSkills = (h: DemoHero) => ({ ...effectiveHero(equipment, h), skills: [...heroSkillEffects(h.templateKey, h.stars), ...equipmentEffects(equipment, h.id)] });
  const commander = withSkills(troop.commander);
  const synergy = troopSynergy([troop.commander, ...troop.deputies].map(h => h.templateKey));
  const fit = troop.unit ? aptitude(HERO_CATALOG.find(t => t.key === troop.commander.templateKey)?.role, troop.unit) : null;
  const formation = troop.formation ?? "basic";
  const members = [troop.commander, ...troop.deputies].map(h => ({ ...h, ...catalogHero(h.templateKey), intelligence: effectiveHero(equipment, h).intelligence }));
  const resonance = formationResonates(formation, members);
  commander.skills = [...commander.skills, ...(synergy ? [synergy.effect] : []), ...(fit ? [fit] : []), ...FORMATIONS[formation].effects,
    ...(resonance ? FORMATION_RESONANCE[formation].effects : []), ...(troop.unit ? UNITS[troop.unit].effects : []),
    ...troopBonds([troop.commander, ...troop.deputies].map(h => h.templateKey)).flatMap(b => b.effects)];
  return { id: troop.id, name: troop.name, currentTroops: troop.currentTroops, commander, deputies: troop.deputies.map(withSkills), unit: troop.unit };
}
export function playerTroop(state: DemoState, index = state.activeTroop): BattleTroop {
  const troop = state.troops[index];
  const commander = state.heroes.find(h => h.id === troop.heroIds[0]);
  if (!commander) throw new Error(L('먼저 장수를 모집하고 주장으로 편성하세요.', 'Recruit an officer first and make them chief.'));
  const result = withSynergy({ id: troop.id, name: troop.name, currentTroops: troop.currentTroops, commander, unit: troop.unit, formation: troop.formation,
    deputies: selectedHeroes(state, index).filter(h => h.id !== commander.id) }, state.forge.items);
  result.commander.skills = [...(result.commander.skills ?? []), { kind: "guard", value: state.campaign.research.training * 0.015 }];
  return result;
}
export function targetTroop(target: DemoState["targets"][number]): BattleTroop { return withSynergy(target); }
export function createCollectedHero(key: HeroKey, stars: number, id: string): DemoHero {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Error(L('장수 등급은 1~5성입니다.', 'Officer grades run from 1 to 5 stars.'));
  return { id, userId: uid(1), templateKey: key, name: catalogHero(key).name, stars, level: 1, experience: 0, ...baseStats(key, stars), statPoints: 0, spent: [0, 0, 0, 0, 0], locked: false, favorite: false };
}
export function recruitmentCost(state: DemoState, amount: number) { return Math.max(0, amount - state.recruitmentTickets) * 300; }
export function upgradeCost(level: number) {
  const scale = level >= 20 ? 4 : level >= 10 ? 2 : 1;
  return { gold: level * 200 * scale, food: level * 100 * scale };
}
export const STAT_KEYS = ["leadership", "strength", "intelligence", "politics", "charm"] as const;
export type StatKey = typeof STAT_KEYS[number];
export const STAT_POINTS_PER_LEVEL = 3;
export const STAT_CAP = 200;
export const resetStatsCost = (level: number) => level * 50;
export type DemoAction =
  | { type: "start"; lordName: string; castleName: string }
  | { type: "upgrade"; building: BuildingType }
  | { type: "reinforce"; count: number }
  | { type: "assign"; slot: number; heroId: string | null }
  | { type: "draw"; amount?: number }
  | { type: "allocate"; heroId: string; stat: StatKey; amount: number }
  | { type: "resetStats"; heroId: string }
  | { type: "promote"; heroId: string; materialId: string }
  | { type: "dismiss"; heroId: string }
  | { type: "selectTroop"; index: number }
  | { type: "claimDaily"; index: number }
  | { type: "battle"; targetId: string; scheme?: SchemeKey }
  | { type: "battleAll"; targetId: string }
  | { type: "sweep" }
  | { type: "setUnit"; unit: Unit }
  | { type: "setFormation"; formation: Formation }
  | { type: "dismissMany"; heroIds: string[] }
  | { type: "claimCollection" }
  | { type: "startResearch"; key: ResearchKey }
  | { type: "completeResearch" }
  | { type: "sendExpedition"; heroId: string; route: RouteKey }
  | { type: "claimExpedition"; expeditionId: string }
  | { type: "claimMilestone"; milestoneId: string }
  | { type: "challenge"; mode: "tower" | "daily"; level: number; scheme?: SchemeKey }
  | { type: "warShop"; item: WarShopItem; heroId?: string; officerKey?: string }
  | { type: "savePreset"; slot: number; name: string }
  | { type: "loadPreset"; slot: number }
  | { type: "craftEquipment"; key: EquipmentKey }
  | { type: "upgradeEquipment"; itemId: string }
  | { type: "equip"; itemId: string; heroId: string | null }
  | { type: "salvageEquipment"; itemId: string }
  | { type: "setHeroFlag"; heroId: string; flag: "locked" | "favorite"; value: boolean };
export function actDemo(original: DemoState, action: DemoAction, now: number, random: () => number, id: string): { state: DemoState; message: string } {
  const state = structuredClone(syncDemo(original, now));
  const pay = (gold: number, food = 0) => {
    if (state.castle.gold < gold || state.castle.food < food) throw new Error(L('자원이 부족합니다. 생산을 기다리거나 다른 행동을 선택하세요.', 'Not enough resources. Wait for production or do something else.'));
    state.castle.gold -= gold; state.castle.food -= food;
  };
  const troop = state.troops[state.activeTroop];
  const reconcileArmies = () => {
    state.troops.forEach((army, index) => {
      const excess = Math.max(0, army.currentTroops - troopCapacity(state, index));
      army.currentTroops -= excess; state.castle.reserves = Math.min(1e9, state.castle.reserves + excess);
    });
  };
  const barracks = state.buildings.find(b => b.type === "BARRACKS")!.level;
  const grantExperience = (heroes: DemoHero[], experience: number) => {
    const sorted = [...heroes].sort((a, b) => a.id.localeCompare(b.id));
    sorted.forEach((h, index) => {
      const reward = Math.floor(experience / sorted.length) + (index < experience % sorted.length ? 1 : 0);
      const tutor = heroSkillEffects(h.templateKey, h.stars).filter(e => e.kind === "tutor").reduce((sum, e) => sum + e.value, 0);
      const growth = gainExperience(h.level, h.experience, Math.floor(reward * (1 + tutor)));
      h.level = growth.level; h.experience = growth.experience;
      h.statPoints += growth.levelsGained * STAT_POINTS_PER_LEVEL; h.maxTroops += growth.levelsGained * 50;
    });
  };
  /** index 부대로 target을 공격합니다. 전투 기록·보상·단계 진행까지 처리합니다. */
  const fight = (index: number, target: DemoState["targets"][number], battleId: string, schemeKey?: SchemeKey) => {
    const attacker = state.troops[index];
    const planned = withScheme(playerTroop(state, index), schemeKey, stanceOf(target.id, target.currentTroops));
    const result: BattleResult = simulateBattle(planned.troop, withSynergy(target), random, planned.opening);
    const won = result.winner === "ATTACKER";
    const plunder = 1 + aggregateSkills(playerTroop(state, index)).plunder;
    const goldReward = won ? Math.min(Math.floor(target.goldReward * plunder), Math.floor(1e9 - state.castle.gold)) : 0;
    state.castle.gold += goldReward; attacker.currentTroops = result.attackerRemaining; target.currentTroops = result.defenderRemaining;
    const experience = won ? Math.floor((result.experienceReward + state.stage * 40) * (1 + barracks * 0.02)) : 0;
    if (won) {
      state.recruitmentTickets = Math.min(999, state.recruitmentTickets + 1); state.daily.progress[0]++;
      grantExperience(selectedHeroes(state, index), experience);
    }
    const materialReward = won && result.defenderRemaining === 0 ? Math.min(10, 2 + state.stage) : 0;
    const cleared = won && state.targets.every(t => t.currentTroops <= 0);
    if (cleared) { state.recruitmentTickets = Math.min(999, state.recruitmentTickets + 2); Object.assign(state, advanceStage(state)); }
    state.forge.materials = Math.min(1e9, state.forge.materials + materialReward);
    state.battles.unshift({ ...result, ...(planned.scheme && { scheme: planned.scheme }), experienceReward: experience, goldReward, materialReward, id: battleId, targetName: `${target.name} (${attacker.name})`, createdAt: new Date(now).toISOString() });
    state.battles = state.battles.slice(0, 10);
    return { result, won, cleared, goldReward };
  };
  let message = "";
  switch (action.type) {
    case "setHeroFlag": {
      const h = state.heroes.find(h => h.id === action.heroId);
      if (!h || !["locked", "favorite"].includes(action.flag) || typeof action.value !== "boolean") throw new Error(L('장수 설정을 확인하세요.', 'Check the officer setting.'));
      h[action.flag] = action.value;
      message = action.flag === "locked" ? (action.value ? L(`${h.name} 잠금 설정`, `${h.name} locked`) : L(`${h.name} 잠금 해제`, `${h.name} unlocked`))
        : action.value ? L(`${h.name} 즐겨찾기 설정`, `${h.name} added to favorites`) : L(`${h.name} 즐겨찾기 해제`, `${h.name} removed from favorites`); break;
    }
    case "craftEquipment": {
      if (!EQUIPMENT_KEYS.includes(action.key)) throw new Error(L('없는 장비 도안입니다.', 'No such gear design.'));
      if (state.forge.items.length >= EQUIPMENT_LIMIT) throw new Error(L('장비 보관함이 가득 찼습니다.', 'Your gear storage is full.'));
      if (state.forge.materials < CRAFT_COST.materials) throw new Error(L('철재가 부족합니다. 토벌·연무탑·요일 전장·소탕에서 획득하세요.', 'Not enough iron. Earn it from sorties, the Training Tower, the daily battlefield and sweeps.'));
      pay(CRAFT_COST.gold); state.forge.materials -= CRAFT_COST.materials;
      state.forge.items.push({ id: `${id}:equipment`, key: action.key, level: 1, heroId: null });
      message = L(`${EQUIPMENT[action.key].name} 제작 완료. 장수를 선택해 장착하세요.`, `${EQUIPMENT[action.key].name} made. Choose an officer to wear it.`); break;
    }
    case "upgradeEquipment": {
      const item = state.forge.items.find(item => item.id === action.itemId);
      if (!item || item.level >= EQUIPMENT_MAX_LEVEL) throw new Error(L('강화할 장비를 확인하세요. 최대 +10입니다.', 'Check the gear to upgrade. The limit is +10.'));
      const cost = equipmentUpgradeCost(item.level);
      if (state.forge.materials < cost.materials) throw new Error(L('강화에 필요한 철재가 부족합니다.', 'Not enough iron for this upgrade.'));
      pay(cost.gold); state.forge.materials -= cost.materials; item.level++;
      message = L(`${EQUIPMENT[item.key].name} +${item.level} 강화 성공!`, `${EQUIPMENT[item.key].name} is now +${item.level}!`); break;
    }
    case "equip": {
      const item = state.forge.items.find(item => item.id === action.itemId);
      if (!item || (action.heroId && !state.heroes.some(h => h.id === action.heroId))) throw new Error(L('장비 또는 장수를 확인하세요.', 'Check the gear or the officer.'));
      if (action.heroId) state.forge.items.forEach(other => { if (other.id !== item.id && other.heroId === action.heroId && EQUIPMENT[other.key].slot === EQUIPMENT[item.key].slot) other.heroId = null; });
      item.heroId = action.heroId; reconcileArmies();
      message = action.heroId ? L(`${EQUIPMENT[item.key].name} 장착 완료. 동일 슬롯의 이전 장비는 보관함으로 돌아갑니다.`, `${EQUIPMENT[item.key].name} equipped. The old gear in that slot goes back to storage.`) : L('장비를 해제했습니다. 초과 병력은 예비군으로 반환됩니다.', 'Gear taken off. Extra troops go back to the reserves.'); break;
    }
    case "salvageEquipment": {
      const item = state.forge.items.find(item => item.id === action.itemId);
      if (!item || item.heroId) throw new Error(L('장착하지 않은 장비만 분해할 수 있습니다.', 'You can only scrap gear nobody is wearing.'));
      const materials = salvageMaterials(item);
      state.forge.materials = Math.min(1e9, state.forge.materials + materials);
      state.forge.items = state.forge.items.filter(other => other.id !== item.id);
      message = L(`${EQUIPMENT[item.key].name} 분해: 철재 ${materials} 획득.`, `${EQUIPMENT[item.key].name} scrapped for ${materials} iron.`); break;
    }
    case "challenge": {
      if (!["tower", "daily"].includes(action.mode)) throw new Error(L('없는 도전전입니다.', 'No such challenge.'));
      if (action.mode === "tower" && action.level > state.warRoom.towerFloor + 1) throw new Error(L('앞 층을 먼저 돌파하세요.', 'Clear the floor below first.'));
      if (action.mode === "daily" && state.warRoom.dailyAttempts >= DAILY_CHALLENGE_LIMIT) throw new Error(L('오늘의 전장 도전을 모두 사용했습니다.', 'You have used all of today’s battlefield tries.'));
      const { result, enemy, reward, scheme } = runChallenge(playerTroop(state), action.mode, action.level, now, dayKey(now), action.scheme);
      const won = result.winner === "ATTACKER";
      const firstClear = action.mode === "daily" || action.level > state.warRoom.towerFloor;
      const rewarded = won && firstClear;
      const goldAward = rewarded ? Math.min(reward.gold, Math.floor(1e9 - state.castle.gold)) : 0;
      const medalAward = rewarded ? Math.min(reward.medals, 1e9 - state.warRoom.medals) : 0;
      const materialReward = rewarded ? action.mode === "tower" ? 3 + Math.floor(action.level / 5) : action.level * 4 : 0;
      if (action.mode === "daily") { state.warRoom.dailyAttempts++; if (won) state.warRoom.dailyBest = Math.max(state.warRoom.dailyBest, action.level); }
      if (rewarded) {
        if (action.mode === "tower") state.warRoom.towerFloor = action.level;
        state.warRoom.medals += medalAward;
        state.castle.gold += goldAward;
        grantExperience(selectedHeroes(state), reward.experience);
        state.forge.materials = Math.min(1e9, state.forge.materials + materialReward);
      }
      state.warRoom.lastReport = { ...result, ...(scheme && { scheme }), id, targetName: enemy.name, createdAt: new Date(now).toISOString(), goldReward: goldAward,
        experienceReward: rewarded ? reward.experience : 0, mode: action.mode, medals: medalAward, rewarded, materialReward };
      message = won ? L(`${enemy.name} 승리!${rewarded ? ` 전공 ${medalAward}, 금 ${goldAward}, 경험치 ${reward.experience} 획득.` : " 이미 돌파한 층은 추가 보상이 없습니다."}`, `${enemy.name}: victory!${rewarded ? ` You earned ${medalAward} merit, ${goldAward} gold and ${reward.experience} XP.` : " Cleared floors give no more rewards."}`) : L(`${enemy.name} ${result.winner === "DRAW" ? "무승부" : "패배"}. 실제 병력은 감소하지 않았습니다. 병종·진형을 바꿔 도전하세요.`, `${enemy.name}: ${result.winner === "DRAW" ? "draw" : "defeat"}. You lost no real troops. Try another troop type or formation.`);
      break;
    }
    case "warShop": {
      const index = WAR_SHOP_KEYS.indexOf(action.item);
      if (index < 0) throw new Error(L('없는 교환 품목입니다.', 'No such item to exchange.'));
      const offer = WAR_SHOP[action.item];
      if (state.warRoom.shopCounts[index] >= offer.limit) throw new Error(L('오늘의 교환 한도를 모두 사용했습니다.', 'You have reached today’s exchange limit.'));
      if (state.warRoom.medals < offer.price) throw new Error(L('전공이 부족합니다. 연무탑과 요일 전장에서 획득하세요.', 'Not enough merit. Earn it in the Training Tower and the daily battlefield.'));
      if (action.item === "tickets") {
        if (state.recruitmentTickets > 997) throw new Error(L('초빙장 보관 한도를 초과합니다.', 'You can’t hold that many invitations.'));
        state.recruitmentTickets += 2;
      } else if (action.item === "manual") {
        const h = state.heroes.find(h => h.id === action.heroId);
        if (!h || h.level >= 100) throw new Error(L('100레벨 미만의 보유 장수를 선택하세요.', 'Choose one of your officers below level 100.'));
        grantExperience([h], 500);
      } else {
        const key = WAR_OFFICERS.find(key => key === action.officerKey);
        if (!key) throw new Error(L('초빙할 장수를 선택하세요.', 'Choose an officer to invite.'));
        if (state.heroes.length >= HERO_ROSTER_LIMIT) throw new Error(L('장수 명부가 가득 찼습니다.', 'Your roster is full.'));
        state.heroes.push(createCollectedHero(key, 3, `${id}:officer`));
        if (!state.collected.includes(key)) state.collected.push(key);
      }
      state.warRoom.medals -= offer.price; state.warRoom.shopCounts[index]++;
      message = L(`${offer.name} 교환 완료. 전공 ${offer.price}을 사용했습니다.`, `${offer.name} received for ${offer.price} merit.`); break;
    }
    case "savePreset": {
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot > 2) throw new Error(L('프리셋 위치를 확인하세요.', 'Check the preset slot.'));
      const name = action.name.trim();
      if (!name || name.length > 16 || !troop.heroIds[0]) throw new Error(L('주장을 배치하고 프리셋 이름을 1~16자로 입력하세요.', 'Set a chief and give the preset a name of 1–16 characters.'));
      state.presets[action.slot] = { name, heroIds: [...troop.heroIds], unit: troop.unit, formation: troop.formation };
      message = L(`${name} 편성을 저장했습니다.`, `Formation “${name}” saved.`); break;
    }
    case "loadPreset": {
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot > 2) throw new Error(L('프리셋 위치를 확인하세요.', 'Check the preset slot.'));
      const preset = state.presets[action.slot];
      if (!preset) throw new Error(L('저장된 편성이 없습니다.', 'No formation is saved here.'));
      const ids = preset.heroIds.filter((id): id is string => id !== null);
      if (!preset.heroIds[0] || new Set(ids).size !== ids.length || ids.some(id => !state.heroes.some(h => h.id === id))) throw new Error(L('프리셋의 장수를 보유하고 있는지 확인하세요.', 'Check that you still have the officers in this preset.'));
      if (ids.some(id => busyHeroIds(state).includes(id) || state.troops.some((t, i) => i !== state.activeTroop && t.heroIds.includes(id)))) throw new Error(L('다른 부대·파견에서 사용 중인 장수가 있습니다.', 'One of the officers is in another squad or on a mission.'));
      troop.heroIds = [...preset.heroIds]; troop.unit = preset.unit; troop.formation = preset.formation;
      const excess = Math.max(0, troop.currentTroops - troopCapacity(state));
      troop.currentTroops -= excess; state.castle.reserves = Math.min(1e9, state.castle.reserves + excess);
      message = L(`${preset.name} 편성을 적용했습니다.${excess ? ` 초과 병력 ${excess}명은 예비군으로 돌아갔습니다.` : ""}`, `Formation “${preset.name}” applied.${excess ? ` ${excess} extra troops went back to the reserves.` : ""}`); break;
    }
    case "startResearch": {
      if (!RESEARCH_KEYS.includes(action.key)) throw new Error(L('없는 연구입니다.', 'No such research.'));
      if (state.campaign.researchJob) throw new Error(L('진행 중인 연구를 완료한 후 시작하세요.', 'Finish the current research first.'));
      const level = state.campaign.research[action.key];
      if (level >= RESEARCH[action.key].max) throw new Error(L('최대 연구 레벨입니다.', 'This research is at its top level.'));
      const cost = researchCost(level); pay(cost.gold, cost.food);
      state.campaign.researchJob = { key: action.key, finishesAt: now + cost.duration };
      state.daily.progress[2]++;
      message = L(`${RESEARCH[action.key].name} 연구를 시작했습니다. 완료 시 군정에서 적용하세요.`, `${RESEARCH[action.key].name} research started. Apply it in the Council when it is done.`); break;
    }
    case "completeResearch": {
      const job = state.campaign.researchJob;
      if (!job || job.finishesAt > now) throw new Error(L('완료된 연구가 없습니다.', 'No research is finished.'));
      state.campaign.research[job.key]++; state.campaign.researchJob = null;
      message = L(`${RESEARCH[job.key].name} Lv.${state.campaign.research[job.key]} 효과가 영구 적용됩니다.`, `${RESEARCH[job.key].name} Lv.${state.campaign.research[job.key]} is now in effect for good.`); break;
    }
    case "sendExpedition": {
      if (!ROUTE_KEYS.includes(action.route)) throw new Error(L('없는 파견 임무입니다.', 'No such mission.'));
      if (state.campaign.expeditions.length >= 2) throw new Error(L('파견은 동시에 2개까지 가능합니다.', 'You can run 2 missions at a time.'));
      if (assignedIds(state).includes(action.heroId) || busyHeroIds(state).includes(action.heroId)) throw new Error(L('편성·파견 중인 장수는 보낼 수 없습니다.', 'Officers in a squad or on a mission can’t be sent.'));
      const reward = expeditionReward(state, action.heroId, action.route);
      state.campaign.expeditions.push({ id, heroId: action.heroId, route: action.route, startedAt: now, finishesAt: now + ROUTES[action.route].minutes * 60000, ...reward });
      state.daily.progress[2]++;
      message = L(`${ROUTES[action.route].name}에 장수를 파견했습니다. 접속을 종료해도 임무는 진행됩니다.`, `Officer sent: ${ROUTES[action.route].name}. The mission goes on while you are away.`); break;
    }
    case "claimExpedition": {
      const mission = state.campaign.expeditions.find(e => e.id === action.expeditionId);
      if (!mission || mission.finishesAt > now) throw new Error(L('완료된 파견 임무가 없습니다.', 'No mission is finished.'));
      const h = state.heroes.find(h => h.id === mission.heroId);
      if (!h) throw new Error(L('파견 장수를 찾을 수 없습니다.', 'The officer on this mission can’t be found.'));
      state.castle.gold = Math.min(1e9, state.castle.gold + mission.gold);
      state.castle.food = Math.min(1e9, state.castle.food + mission.food);
      grantExperience([h], mission.experience);
      state.campaign.completedExpeditions++;
      state.campaign.expeditions = state.campaign.expeditions.filter(e => e.id !== mission.id);
      message = L(`${h.name} 귀환: 금 ${mission.gold}, 식량 ${mission.food}, 경험치 ${mission.experience} 획득.`, `${h.name} is back with ${mission.gold} gold, ${mission.food} food and ${mission.experience} XP.`); break;
    }
    case "claimMilestone": {
      const goal = MILESTONES.find(m => m.id === action.milestoneId);
      if (!goal || state.campaign.claimedMilestones.includes(goal.id) || milestoneProgress(state, goal.metric) < goal.goal) throw new Error(L('아직 달성하지 않았거나 이미 받은 공적입니다.', 'This feat is not done yet or already claimed.'));
      state.campaign.claimedMilestones.push(goal.id);
      state.castle.gold = Math.min(1e9, state.castle.gold + goal.gold);
      state.recruitmentTickets = Math.min(999, state.recruitmentTickets + goal.tickets);
      message = L(`${goal.name} 달성! 금 ${goal.gold}, 초빙장 ${goal.tickets}장 획득.`, `${goal.name} achieved! You got ${goal.gold} gold and ${goal.tickets} invitations.`); break;
    }
    case "selectTroop": {
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= troopSlots(state)) throw new Error(L('아직 열리지 않은 부대입니다. 정방을 강화하세요.', 'This squad is still locked. Upgrade the Town Hall.'));
      state.activeTroop = action.index; message = L(`${state.troops[action.index].name}을(를) 선택했습니다.`, `${state.troops[action.index].name} selected.`); break;
    }
    case "claimDaily": {
      const quest = DAILY_QUESTS[action.index];
      if (!quest) throw new Error(L('없는 과제입니다.', 'No such quest.'));
      if (state.daily.claimed[action.index]) throw new Error(L('이미 보상을 받았습니다.', 'You already claimed this reward.'));
      if (state.daily.progress[action.index] < quest.goal) throw new Error(L('아직 과제를 완료하지 않았습니다.', 'This quest is not finished yet.'));
      state.daily.claimed[action.index] = true;
      if (action.index === 0) state.recruitmentTickets = Math.min(999, state.recruitmentTickets + 1);
      if (action.index === 1) state.castle.gold = Math.min(1e9, state.castle.gold + 800);
      if (action.index === 2) state.castle.food = Math.min(1e9, state.castle.food + 1000);
      message = L(`일일 과제 보상: ${quest.reward}`, `Daily quest reward: ${quest.reward}`); break;
    }
    case "start": {
      if (state.lordName) throw new Error(L('이미 출사한 군주입니다.', 'You are already a lord.'));
      const lordName = action.lordName.trim(); const castleName = action.castleName.trim();
      if (!lordName || lordName.length > 12 || !castleName || castleName.length > 12) throw new Error(L('군주와 영지 이름을 각각 1~12자로 입력하세요.', 'Enter a lord name and a domain name of 1–12 characters each.'));
      state.lordName = lordName; state.castleName = castleName; state.castle.lastUpdatedAt = new Date(now).toISOString(); state.ticketClock = state.castle.lastUpdatedAt;
      message = L(`${lordName} 군주님, 초빙장으로 첫 인연을 만나세요.`, `Lord ${lordName}, use your invitations to meet your first officers.`); break;
    }
    case "allocate": {
      const h = state.heroes.find(x => x.id === action.heroId); const index = STAT_KEYS.indexOf(action.stat);
      if (!h || index < 0) throw new Error(L('장수 또는 능력치를 찾을 수 없습니다.', 'The officer or stat can’t be found.'));
      if (!Number.isInteger(action.amount) || action.amount < 1) throw new Error(L('배분할 포인트는 1 이상의 정수여야 합니다.', 'Points must be a whole number of 1 or more.'));
      if (action.amount > h.statPoints) throw new Error(L('남은 포인트가 부족합니다.', 'Not enough points left.'));
      if (h[action.stat] + action.amount > STAT_CAP) throw new Error(L(`능력치는 ${STAT_CAP}을 넘을 수 없습니다.`, `Stats can’t go over ${STAT_CAP}.`));
      h[action.stat] += action.amount; h.spent[index] += action.amount; h.statPoints -= action.amount;
      message = L(`${h.name}의 능력치를 강화했습니다.`, `${h.name} grew stronger.`); break;
    }
    case "resetStats": {
      const h = state.heroes.find(x => x.id === action.heroId);
      if (!h) throw new Error(L('장수를 찾을 수 없습니다.', 'The officer can’t be found.'));
      const refund = h.spent.reduce((a, b) => a + b, 0);
      if (!refund) throw new Error(L('초기화할 배분 포인트가 없습니다.', 'There are no spent points to reset.'));
      pay(resetStatsCost(h.level));
      STAT_KEYS.forEach((k, i) => { h[k] -= h.spent[i]; h.spent[i] = 0; });
      h.statPoints += refund; reconcileArmies(); message = L(`${h.name}의 능력치를 초기화했습니다. ${refund}포인트를 돌려받았습니다.`, `${h.name}’s stats were reset. ${refund} points returned.`); break;
    }
    case "upgrade": {
      const building = state.buildings.find(b => b.type === action.building)!;
      if (building.level >= MAX_BUILDING_LEVEL) throw new Error(L(`건물은 ${MAX_BUILDING_LEVEL}레벨까지 강화할 수 있습니다.`, `Buildings can’t go past level ${MAX_BUILDING_LEVEL}.`));
      const cost = upgradeCost(building.level); pay(cost.gold, cost.food); building.level++;
      const tickets = BUILDING_MILESTONES[building.level] ?? 0;
      state.recruitmentTickets = Math.min(999, state.recruitmentTickets + tickets); state.daily.progress[2]++;
      message = L(`${BUILDINGS[building.type].name}이 ${building.level}레벨로 올랐습니다.${tickets ? ` 기념으로 초빙장 ${tickets}장을 받았습니다.` : ""}`, `${BUILDINGS[building.type].name} is now level ${building.level}.${tickets ? ` You got ${tickets} invitations to celebrate.` : ""}`); break;
    }
    case "promote": {
      const h = state.heroes.find(x => x.id === action.heroId); const material = state.heroes.find(x => x.id === action.materialId);
      if (!h || !material || h.id === material.id) throw new Error(L('승급할 장수와 재료 장수를 확인하세요.', 'Check the officer to promote and the one to use up.'));
      if (h.templateKey !== material.templateKey || h.stars !== material.stars) throw new Error(L('같은 장수, 같은 등급의 카드만 재료로 쓸 수 있습니다.', 'Only a card of the same officer and grade can be used.'));
      if (h.stars >= 5) throw new Error(L('이미 최고 등급입니다.', 'Already at the top grade.'));
      if ([...assignedIds(state), ...busyHeroIds(state)].includes(material.id)) throw new Error(L('편성·파견 중인 장수는 재료로 쓸 수 없습니다.', 'Officers in a squad or on a mission can’t be used up.'));
      if (material.locked || material.favorite) throw new Error(L('잠금·즐겨찾기 장수는 승급 재료로 사용할 수 없습니다.', 'Locked or favorite officers can’t be used up.'));
      pay(promoteCost(h.stars));
      const before = baseStats(h.templateKey, h.stars); const after = baseStats(h.templateKey, h.stars + 1);
      for (const key of [...STAT_KEYS, "maxTroops"] as const) h[key] = after[key] + h[key] - before[key];
      state.forge.items.forEach(item => { if (item.heroId === material.id) item.heroId = null; });
      h.stars++; state.heroes = state.heroes.filter(x => x.id !== material.id);
      message = L(`${h.name}이(가) ${h.stars}성으로 승급했습니다!`, `${h.name} was promoted to ${h.stars} stars!`); break;
    }
    case "dismiss": {
      const h = state.heroes.find(x => x.id === action.heroId);
      if (!h) throw new Error(L('장수를 찾을 수 없습니다.', 'The officer can’t be found.'));
      if ([...assignedIds(state), ...busyHeroIds(state)].includes(h.id)) throw new Error(L('편성·파견 중인 장수는 방출할 수 없습니다.', 'Officers in a squad or on a mission can’t be dismissed.'));
      if (h.locked) throw new Error(L('잠금을 해제한 뒤 방출하세요.', 'Unlock the officer before dismissing.'));
      state.forge.items.forEach(item => { if (item.heroId === h.id) item.heroId = null; });
      const refund = DISMISS_REFUND[h.stars - 1];
      state.heroes = state.heroes.filter(x => x.id !== h.id); state.castle.gold = Math.min(1e9, state.castle.gold + refund);
      message = L(`${h.name}을(를) 방출하고 금 ${refund}을 받았습니다.`, `${h.name} dismissed for ${refund} gold.`); break;
    }
    case "reinforce": {
      if (!troop.heroIds[0]) throw new Error(L('주장을 편성한 뒤 병력을 보충하세요.', 'Set a chief before you reinforce.'));
      if (!Number.isSafeInteger(action.count) || action.count <= 0) throw new Error(L('보충할 병력을 1명 이상 입력하세요.', 'Enter 1 or more troops.'));
      if (action.count > Math.floor(state.castle.reserves)) throw new Error(L('예비군이 부족합니다.', 'Not enough reserves.'));
      if (troop.currentTroops + action.count > troopCapacity(state)) throw new Error(L('부대의 최대 통솔 병력을 초과합니다.', 'That is more than this squad can lead.'));
      pay(0, action.count); state.castle.reserves -= action.count; troop.currentTroops += action.count;
      message = L(`${action.count}명을 보충했습니다.`, `${action.count} troops added.`); break;
    }
    case "assign": {
      if (![0, 1, 2].includes(action.slot)) throw new Error(L('올바른 편성 위치를 선택하세요.', 'Choose a valid slot.'));
      if (action.heroId && busyHeroIds(state).includes(action.heroId)) throw new Error(L('파견 중인 장수는 귀환 후 편성할 수 있습니다.', 'Officers on a mission can join a squad when they return.'));
      if (action.slot > 0 && action.heroId && !troop.heroIds[0]) throw new Error(L('주장부터 편성하세요.', 'Set the chief first.'));
      if (action.heroId && (!state.heroes.some(h => h.id === action.heroId) || state.troops.some((t, ti) => t.heroIds.some((id, i) => id === action.heroId && !(ti === state.activeTroop && i === action.slot)))))
        throw new Error(L('이미 편성된 장수이거나 보유하지 않은 장수입니다.', 'This officer is already in a squad or is not yours.'));
      troop.heroIds[action.slot] = action.heroId;
      if (action.slot === 0 && !action.heroId) troop.heroIds = [null, null, null];
      const excess = Math.max(0, troop.currentTroops - troopCapacity(state));
      troop.currentTroops -= excess; state.castle.reserves = Math.min(1e9, state.castle.reserves + excess);
      message = excess ? L(`편성을 변경하고 초과 병력 ${excess}명을 예비군으로 돌려보냈습니다.`, `Squad changed. ${excess} extra troops went back to the reserves.`) : L('부대 편성을 변경했습니다.', 'Squad changed.'); break;
    }
    case "draw": {
      const amount = action.amount ?? 1;
      if (amount !== 1 && amount !== 5) throw new Error(L('1회 또는 5회 모집만 가능합니다.', 'You can recruit 1 or 5 at a time.'));
      if (state.heroes.length + amount > HERO_ROSTER_LIMIT) throw new Error(L(`장수 명부가 가득 찼습니다. 최대 ${HERO_ROSTER_LIMIT}명까지 보유할 수 있습니다.`, `Your roster is full. You can hold up to ${HERO_ROSTER_LIMIT} officers.`));
      pay(recruitmentCost(state, amount)); state.recruitmentTickets = Math.max(0, state.recruitmentTickets - amount); state.daily.progress[1] += amount;
      const roll = () => { const n = random(); if (!Number.isFinite(n) || n < 0 || n >= 1) throw new Error(L('모집 추첨을 다시 시도하세요.', 'Try the draw again.')); return n; };
      const drawn: number[] = [];
      for (let i = 0; i < amount; i++) {
        const rarity = roll();
        let stars = rarity < 0.45 ? 1 : rarity < 0.75 ? 2 : rarity < 0.92 ? 3 : rarity < 0.99 ? 4 : 5;
        if (state.pity + 1 >= PITY_LIMIT) stars = 5;
        else if (amount === 5 && i === 4 && stars < 3 && drawn.every(s => s < 3)) stars = 3;
        state.pity = stars === 5 ? 0 : state.pity + 1; drawn.push(stars);
        const template = HERO_CATALOG[Math.floor(roll() * HERO_CATALOG.length)];
        state.heroes.push(createCollectedHero(template.key, stars, `${id}:${i}`));
        if (!state.collected.includes(template.key)) state.collected.push(template.key);
      }
      message = L(`${amount}명의 장수가 새롭게 합류했습니다.`, `${amount === 1 ? "A new officer has" : `${amount} new officers have`} joined you.`); break;
    }
    case "battleAll": {
      const target = state.targets.find(t => t.id === action.targetId);
      if (!target || target.currentTroops <= 0) throw new Error(L('이미 토벌했거나 없는 대상입니다.', 'This target is already beaten or does not exist.'));
      const lines: string[] = [];
      for (let index = 0; index < troopSlots(state) && target.currentTroops > 0; index++) {
        const t = state.troops[index];
        if (!t.heroIds[0] || t.currentTroops <= 0) continue;
        const { result, won, cleared } = fight(index, target, `${id}:${index}`);
        lines.push(L(`${t.name} ${won ? "승리" : result.winner === "DRAW" ? "무승부" : "패배"}`, `${t.name} ${won ? "won" : result.winner === "DRAW" ? "drew" : "lost"}`));
        if (cleared) lines.push(L(`${state.stage}단계 개방`, `stage ${state.stage} open`));
      }
      if (!lines.length) throw new Error(L('출정할 수 있는 부대가 없습니다. 주장과 병력을 확인하세요.', 'No squad can march. Check your chiefs and troops.'));
      message = L(`전군 출정: ${lines.join(" → ")}`, `All squads marched: ${lines.join(" → ")}`); break;
    }
    case "sweep": {
      if (state.stage < 2) throw new Error(L('1단계를 모두 토벌하면 소탕할 수 있습니다.', 'Clear stage 1 to unlock sweeps.'));
      if (state.daily.sweeps >= SWEEP_LIMIT) throw new Error(L(`오늘의 소탕 횟수(${SWEEP_LIMIT}회)를 모두 사용했습니다.`, `You have used all ${SWEEP_LIMIT} sweeps for today.`));
      if (!troop.heroIds[0]) throw new Error(L('주장을 편성한 부대로 소탕할 수 있습니다.', 'You need a squad with a chief to sweep.'));
      const reward = sweepReward(state);
      state.castle.gold = Math.min(1e9, state.castle.gold + reward.gold); grantExperience(selectedHeroes(state), reward.experience);
      state.forge.materials = Math.min(1e9, state.forge.materials + 3);
      state.daily.sweeps++;
      message = L(`${state.stage - 1}단계 소탕 완료! 금 ${reward.gold}, 경험치 ${reward.experience}를 얻었습니다. (${state.daily.sweeps}/${SWEEP_LIMIT})`, `Stage ${state.stage - 1} swept! You got ${reward.gold} gold and ${reward.experience} XP. (${state.daily.sweeps}/${SWEEP_LIMIT})`); break;
    }
    case "setUnit": {
      if (!UNIT_KEYS.includes(action.unit)) throw new Error(L('없는 병종입니다.', 'No such troop type.'));
      troop.unit = action.unit; message = L('병종을 변경했습니다.', 'Troop type changed.'); break;
    }
    case "setFormation": {
      if (!FORMATION_KEYS.includes(action.formation)) throw new Error(L('없는 진형입니다.', 'No such formation.'));
      troop.formation = action.formation; message = L(`${FORMATIONS[action.formation].name}으로 진형을 바꿨습니다.`, `Formation changed to ${FORMATIONS[action.formation].name}.`); break;
    }
    case "dismissMany": {
      const ids = new Set(action.heroIds);
      if (!ids.size) throw new Error(L('방출할 장수를 선택하세요.', 'Choose officers to dismiss.'));
      const targets = state.heroes.filter(h => ids.has(h.id));
      if (targets.length !== ids.size) throw new Error(L('보유하지 않은 장수가 포함되어 있습니다.', 'One of these officers is not yours.'));
      if (targets.some(h => [...assignedIds(state), ...busyHeroIds(state)].includes(h.id))) throw new Error(L('편성·파견 중인 장수는 방출할 수 없습니다.', 'Officers in a squad or on a mission can’t be dismissed.'));
      if (targets.some(h => h.locked || h.favorite)) throw new Error(L('잠금·즐겨찾기 장수는 일괄 방출할 수 없습니다.', 'Locked or favorite officers can’t be dismissed in bulk.'));
      state.forge.items.forEach(item => { if (item.heroId && ids.has(item.heroId)) item.heroId = null; });
      const refund = targets.reduce((sum, h) => sum + DISMISS_REFUND[h.stars - 1], 0);
      state.heroes = state.heroes.filter(h => !ids.has(h.id)); state.castle.gold = Math.min(1e9, state.castle.gold + refund);
      message = L(`${targets.length}명을 방출하고 금 ${refund}을 받았습니다.`, `${targets.length} dismissed for ${refund} gold.`); break;
    }
    case "claimCollection": {
      const reward = COLLECTION_REWARDS[state.collectionClaimed];
      if (!reward) throw new Error(L('모든 도감 보상을 받았습니다.', 'You have claimed every album reward.'));
      if (state.collected.length < reward.count) throw new Error(L(`장수 ${reward.count}명을 만나면 받을 수 있습니다.`, `Meet ${reward.count} officers to claim this.`));
      state.collectionClaimed++; state.recruitmentTickets = Math.min(999, state.recruitmentTickets + reward.tickets);
      state.castle.gold = Math.min(1e9, state.castle.gold + reward.gold);
      message = L(`도감 ${reward.count}명 달성 보상: 초빙장 ${reward.tickets}장, 금 ${reward.gold}`, `Album reward for ${reward.count} officers: ${reward.tickets} invitations, ${reward.gold} gold`); break;
    }
    case "battle": {
      const target = state.targets.find(t => t.id === action.targetId);
      if (!target || target.currentTroops <= 0) throw new Error(L('이미 토벌했거나 없는 대상입니다.', 'This target is already beaten or does not exist.'));
      if (troop.currentTroops <= 0) throw new Error(L('먼저 부대에 병력을 보충하세요.', 'Reinforce this squad first.'));
      const { result, won, cleared, goldReward } = fight(state.activeTroop, target, id, action.scheme);
      message = won ? L(`${target.name} 토벌 승리! 금 ${goldReward}, 초빙장 1장을 얻었습니다.${cleared ? ` ${state.stage}단계가 열렸습니다! (초빙장 +2)` : ""}`, `${target.name}: victory! You got ${goldReward} gold and 1 invitation.${cleared ? ` Stage ${state.stage} is open! (+2 invitations)` : ""}`) : result.winner === "DRAW" ? L('무승부입니다. 병력을 보충하고 다시 도전하세요.', 'A draw. Reinforce and try again.') : L('패배했습니다. 장수 편성과 병력을 점검하세요.', 'Defeat. Check your squad and troops.');
      break;
    }
  }
  return { state, message };
}
