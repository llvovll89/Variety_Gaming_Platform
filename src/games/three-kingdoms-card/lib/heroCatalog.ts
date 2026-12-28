import { L } from '../../../shared/lang';
import { ADDITIONAL_HEROES } from "./additionalHeroes";
import { EXPANSION_HEROES } from "./expansionHeroes";
import { EXPANSION3_HEROES } from "./expansion3Heroes";
import { EXPANSION4_HEROES } from "./expansion4Heroes";
import { EXPANSION5_HEROES } from "./expansion5Heroes";

export const HERO_CATALOG = [
  { key: "guanyu", name: L('관우', 'Guan Yu'), title: L('미염공', 'Lord of the Fine Beard'), faction: "shu", role: "warrior", quote: L('의리를 저버리는 칼은 들지 않소.', 'I will not raise a blade that betrays loyalty.'), stats: [94, 97, 73, 60, 93], atlas: "original", tile: 0 },
  { key: "zhaoyun", name: L('조운', 'Zhao Yun'), title: L('상산의 용', 'Dragon of Changshan'), faction: "shu", role: "warrior", quote: L('이 창이 닿는 곳까지, 주군을 지키겠습니다.', 'I will guard my lord as far as this spear can reach.'), stats: [90, 95, 72, 62, 88], atlas: "original", tile: 1 },
  { key: "lubu", name: L('여포', 'Lu Bu'), title: L('비장', 'The Flying General'), faction: "warlord", role: "warrior", quote: L('천하의 강자라면, 내 앞에 서 보아라.', 'If you are the strongest in the land, stand before me.'), stats: [82, 100, 30, 22, 55], atlas: "original", tile: 2 },
  { key: "zhugeliang", name: L('제갈량', 'Zhuge Liang'), title: L('와룡', 'The Sleeping Dragon'), faction: "shu", role: "strategist", quote: L('천하의 형세를 읽는 것이 첫 번째 계책입니다.', 'Reading the state of the land is the first plan.'), stats: [93, 35, 98, 96, 95], atlas: "original", tile: 3 },
  { key: "caocao", name: L('조조', 'Cao Cao'), title: L('난세의 간웅', 'Hero of a Chaotic Age'), faction: "wei", role: "commander", quote: L('내게 인재가 있다면, 천하는 멀지 않다.', 'If talent is with me, the land is not far off.'), stats: [96, 72, 94, 95, 92], atlas: "original", tile: 4 },
  { key: "sunshangxiang", name: L('손상향', 'Sun Shangxiang'), title: L('강동의 궁희', 'Bow Princess of Jiangdong'), faction: "wu", role: "archer", quote: L('내 운명은, 내가 겨눈 곳에 있다.', 'My fate lies where I take aim.'), stats: [72, 82, 70, 65, 88], atlas: "original", tile: 5 },
  ...ADDITIONAL_HEROES.map(hero => ({ ...hero, atlas: "expanded" as const })),
  ...EXPANSION_HEROES.map(hero => ({ ...hero, atlas: "expansion2" as const })),
  ...EXPANSION3_HEROES.map((hero, tile) => ({ ...hero, tile, atlas: "expansion3" as const })),
  ...EXPANSION4_HEROES.map(hero => ({ ...hero, atlas: "expansion4" as const })),
  ...EXPANSION5_HEROES.map((hero, tile) => ({ ...hero, tile, atlas: "expansion5" as const })),
] as const;
export type HeroKey = typeof HERO_CATALOG[number]["key"];
export const FACTIONS = ["shu", "wei", "wu", "warlord"] as const;
export type HeroFaction = typeof FACTIONS[number];
export const FACTION_NAMES: Record<HeroFaction, string> = { shu: L('촉', 'Shu'), wei: L('위', 'Wei'), wu: L('오', 'Wu'), warlord: L('군웅', 'Warlords') };
export type HeroRole = typeof HERO_CATALOG[number]["role"];
export const ROLE_NAMES: Record<HeroRole, string> = {
  warrior: L('무장', 'Warrior'), rider: L('기장', 'Rider'), archer: L('궁장', 'Archer'),
  strategist: L('책사', 'Strategist'), commander: L('지휘관', 'Commander'), steward: L('내정관', 'Steward'),
};
export const HERO_ROSTER_LIMIT = 300;
export const RARITIES = [
  { stars: 1, name: L('일반', 'Common'), color: "#a2b0bd", chance: 45, multiplier: 0.48 },
  { stars: 2, name: L('정예', 'Elite'), color: "#69bfa0", chance: 30, multiplier: 0.61 },
  { stars: 3, name: L('희귀', 'Rare'), color: "#69b9ee", chance: 17, multiplier: 0.74 },
  { stars: 4, name: L('영웅', 'Epic'), color: "#bd91f0", chance: 7, multiplier: 0.87 },
  { stars: 5, name: L('전설', 'Legendary'), color: "#efc571", chance: 1, multiplier: 1 },
] as const;
export function catalogHero(key: string) { return HERO_CATALOG.find(h => h.key === key) ?? HERO_CATALOG[0]; }
export function baseStats(key: string, stars: number) {
  const template = catalogHero(key);
  const scale = RARITIES[stars - 1].multiplier;
  const [leadership, strength, intelligence, politics, charm] = template.stats.map(n => Math.round(n * scale));
  return { leadership, strength, intelligence, politics, charm, maxTroops: stars * 250 };
}
