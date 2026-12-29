import { L } from '../../shared/lang';
import type { Point, Role, Tile } from './game';

/**
 * 별자리 원정: 2부 엔딩 뒤에 여섯 장을 세 단계로 다시 도전하고, 별을 모아 마지막 전투를 연다.
 * 배치와 이야기는 본편(STAGES)의 것을 쓰고, 여기에는 난이도와 장마다 붙는 규칙만 둔다.
 */
export const TIERS = [1, 2, 3] as const;
export type Tier = typeof TIERS[number];
export const TIER_NAMES: Record<Tier, string> = { 1: L('샛별', 'Morning Star'), 2: L('혜성', 'Comet'), 3: L('초신성', 'Supernova') };
export type RuleId = 'ambush' | 'longbow' | 'twin' | 'blaze' | 'severed' | 'escort';
type Line = { speaker: string; text: string };
export interface StageInfo { name: string; place: string; objective: string; boss: boolean; dialogue: readonly Line[]; after: string }

/** 2단계부터 붙는 규칙. 장마다 하나씩이고, 전투 시작 대화가 그대로 알려 준다. */
export const TRIAL_RULES: { id: RuleId; text: string; line: Line }[] = [
  { id: 'ambush', text: L('3번째 차례에 적 셋이 더 온다. 먼저 다 물리치면 바로 온다', 'Three more enemies come in round 3, or as soon as the field is clear'), line: { speaker: L('테오', 'Theo'), text: L('발자국이 더 있어. 앞의 적을 물리쳐도 셋이 더 올 거야. 힘을 다 쓰지 말자.', 'There are more tracks. Even when these are down, three more will come. Don’t spend everything.') } },
  { id: 'longbow', text: L('적 궁수의 사거리 +1', 'Enemy archers reach 1 tile farther'), line: { speaker: L('노아', 'Noah'), text: L('궁수들이 더 긴 활을 들었어요. 지난번보다 한 칸 더 멀리서 쏠 거예요.', 'The archers have longer bows. They will shoot from one tile farther than last time.') } },
  { id: 'twin', text: L('모르덴이 가장 가까운 동료와 가장 먼 동료를 함께 노린다', 'Morden aims at both your nearest and your farthest companion'), line: { speaker: L('아린', 'Arin'), text: L('모르덴의 그림자가 둘로 갈라졌어. 뒤에 있는 동료도 붉은 칸을 살펴야 해!', 'Morden’s shadow has split in two. Those of us at the back must watch for red tiles too!') } },
  { id: 'blaze', text: L('풀밭 일부가 불탄 채 시작한다', 'Part of the grass is already on fire'), line: { speaker: L('리아', 'Ria'), text: L('풀밭이 벌써 타고 있어! 불은 적도 태우니까, 서두르지 말고 이용하자.', 'The grass is already burning! Fire hurts them too, so let’s take our time and use it.') } },
  { id: 'severed', text: L('낡은 다리가 이미 끊겨 있다', 'The old bridge is already down'), line: { speaker: L('테오', 'Theo'), text: L('낡은 다리는 벌써 끊겼어. 남쪽 다리 하나뿐이니 누가 먼저 설지 정하자.', 'The old bridge is gone. Only the south bridge is left, so let’s decide who goes first.') } },
  { id: 'escort', text: L('별의 기사가 아스트라를 지킨다', 'A Star Knight guards Astra'), line: { speaker: L('아린', 'Arin'), text: L('아스트라 곁에 기사가 있어. 기사는 두고 아스트라만 쓰러뜨려도 우리가 이겨.', 'A knight stands by Astra. We can leave the knight. If Astra falls, we win.') } },
];
export const FINALE_STARS = 12;
export const FINALE: StageInfo = {
  name: L('별을 삼킨 밤', 'The Night That Swallowed the Stars'), place: L('밤하늘 · 별의 제단', 'Night Sky · Altar of Stars'), objective: L('모르덴, 레벤, 아스트라를 모두 물리치세요.', 'Defeat Morden, Leven and Astra.'), boss: true,
  dialogue: [
    { speaker: L('리아', 'Ria'), text: L('우리가 모은 별들이 길을 만들었어. 그 끝에… 저 셋은, 우리가 이겼던 사람들이잖아.', 'The stars we gathered made a road. And at the end… those three. We beat them already.') },
    { speaker: L('노아', 'Noah'), text: L('쓰러진 뒤에도 놓지 못한 어둠이 남은 거예요. 이번에는 그 어둠까지 풀어 줘요.', 'The dark they could not let go of stayed behind. This time, let’s set that free too.') },
    { speaker: L('아린', 'Arin'), text: L('셋이 함께 노릴 거야. 한 명씩 쓰러뜨리면 붉은 칸도 줄어. 가자, 마지막 밤이야!', 'All three will aim at us. Each one we bring down means fewer red tiles. Come on, this is the last night!') },
  ],
  after: L('마지막 어둠이 걷히자 세 사람의 그림자가 고개를 숙이고 별이 되었다. 그날 밤, 여섯 개의 별자리가 처음으로 이어졌다. 항구의 아이들은 그 별들을 원정대라고 불렀다.', 'When the last of the dark lifted, the three shadows bowed and became stars. That night six constellations were joined for the first time. The children of the harbor call them the Expedition.'),
};
export function trialInfo(base: StageInfo, stage: number, tier: Tier): StageInfo {
  const first: Line = { speaker: L('아린', 'Arin'), text: L('전에 지나온 곳이지만 적들도 강해졌어. 우리가 얼마나 자랐는지 보여 주자!', 'We have been here before, but they are stronger now. Let’s show them how much we have grown!') };
  return { ...base, dialogue: [tier === 1 ? first : TRIAL_RULES[stage].line], after: L('되찾은 별 하나가 별자리 지도에 떠올랐다.', 'A star you won back rose on the star map.') };
}

/** 별을 모으면 받는 장신구. 이미 넘긴 기준도 매번 다시 확인해서 빠뜨리지 않는다. */
export const STAR_GEAR = [{ stars: 6, gear: 'acc-comet' }, { stars: 12, gear: 'acc-nova' }, { stars: 18, gear: 'acc-constellation' }] as const;
export const firstClearXp = (tier: Tier, finale: boolean) => finale ? 200 : 40 * tier;

// 적은 원정대 레벨에 맞춰 강해진다. 동료는 레벨마다 공격 +2, HP +5, 방어 +1이라 적의 체력은 공격 비율로, 공격은 동료의 방어보다 조금 빠르게만 따라간다(치유량은 레벨로 늘지 않아서 똑같이 올리면 높은 레벨에서 막힌다).
const power = (level: number) => 17 + 2 * level;
/** 장마다 적의 수와 지형이 달라 따로 맞춘 값. [체력 배율, 공격 더하기]이며 8레벨 원정대가 기준이다. */
const SCALE: [number, number][][] = [
  [[2.4, 16], [3.2, 27], [4.2, 38]],
  [[2.2, 15], [2.8, 22], [3.6, 31]],
  [[1.7, 10], [2.0, 13], [2.4, 18]],
  [[1.7, 10], [2.1, 16], [2.6, 22]],
  [[1.4, 8], [1.7, 12], [2.1, 17]],
  [[1.2, 4], [1.35, 7], [1.5, 10]],
];
const FINALE_SCALE: [number, number] = [1.6, 9];
export interface TrialSetup { tier: Tier; level: number; finale: boolean }
export function trialScale(stage: number, { tier, level, finale }: TrialSetup, base: { hp: number; attack: number }) {
  const [hp, attack] = finale ? FINALE_SCALE : SCALE[stage][tier - 1];
  return { hp: Math.max(base.hp, Math.round(base.hp * hp * power(level) / power(8))), attack: Math.max(base.attack, Math.round(base.attack + attack + 1.4 * (level - 8))) };
}
/** 보스의 예고 공격. 방어를 무시하므로 동료의 체력(레벨마다 5)과 같은 비율로 커진다. */
export const trialStrike = ({ tier, level, finale }: TrialSetup, base: number) => Math.max(base, Math.round((base + (finale ? 2 : tier * 3)) * (11 + level) / 19));
export const trialFire = (level: number) => Math.max(8, Math.round(8 * power(level) / power(1)));

export const AMBUSH: [Role, number, number][] = [['goblin', 11, 5], ['archer', 11, 3], ['goblin', 11, 7]];
export const BLAZE: Point[] = [[6, 3], [6, 4], [7, 4], [7, 5], [6, 6], [7, 6], [8, 6], [6, 7]].map(([x, y]) => ({ x, y }));
export const ESCORT: [Role, number, number] = ['boss', 8, 5];
export const FINALE_ENEMIES: [Role, number, number][] = [['boss', 8, 3], ['boss', 8, 6], ['boss', 10, 5], ['shaman', 10, 3], ['archer', 9, 7], ['shield', 7, 5]];
/** 밤하늘에 뜬 제단. 가장자리와 가운데 틈은 허공이라 물처럼 지나갈 수 없고, 밀려나면 떨어진다. */
export function finaleTile(p: Point): Tile {
  const { x, y } = p, gap = x === 5 && (y < 4 || y > 6);
  return { ...p, height: x >= 9 && y >= 3 && y <= 6 ? 1 : 0, terrain: y === 0 || y === 9 || x === 0 || x === 11 || gap ? 'water' : 'stone' };
}
