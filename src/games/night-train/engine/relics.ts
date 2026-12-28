import { L } from '../../../shared/lang';
export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  icon: 'lantern' | 'thermos' | 'glove' | 'candy' | 'scarf' | 'cap' | 'bell' | 'coal' | 'flint' | 'compass' | 'ticket' | 'watch' | 'mittens' | 'snowglobe' | 'sunstone' | 'kettle';
  starter?: boolean;
  /** 2면 새벽역 뒤에서만 나온다. */
  act?: 2;
}

export const RELICS: Record<string, RelicDef> = Object.fromEntries(([
  { id: 'lantern', name: L('작은 랜턴', 'Small Lantern'), desc: L('전투 첫 턴에 카드를 1장 더 뽑습니다.', 'Draw 1 more card on the first turn of battle.'), icon: 'lantern', starter: true },
  { id: 'thermos', name: L('따뜻한 보온병', 'Warm Thermos'), desc: L('전투에서 이기면 체력을 5 회복합니다.', 'Heal 5 HP after winning a battle.'), icon: 'thermos' },
  { id: 'gloves', name: L('검은 가죽 장갑', 'Black Leather Gloves'), desc: L('전투 시작 시 힘 1을 얻습니다.', 'Start battle with 1 Strength.'), icon: 'glove' },
  { id: 'candy', name: L('별사탕 병', 'Star Candy Jar'), desc: L('전투 시작 시 방어 10을 얻습니다.', 'Start battle with 10 block.'), icon: 'candy' },
  { id: 'scarf', name: L('붉은 목도리', 'Red Scarf'), desc: L('전투 시작 시 모든 적에게 취약 1을 겁니다.', 'Give all enemies 1 Vulnerable at the start of battle.'), icon: 'scarf' },
  { id: 'cap', name: L('기관사 모자', 'Driver’s Cap'), desc: L('얻을 때 최대 체력 +10, 체력 10 회복.', 'When you get it: max HP +10 and heal 10 HP.'), icon: 'cap' },
  { id: 'bell', name: L('고양이 방울', 'Cat Bell'), desc: L('휴식칸에서 체력을 15 더 회복합니다.', 'Heal 15 more HP in the sleeper car.'), icon: 'bell' },
  { id: 'coal', name: L('여분 석탄', 'Spare Coal'), desc: L('전투 첫 턴에 증기 1을 더 얻습니다.', 'Gain 1 more steam on the first turn of battle.'), icon: 'coal' },
  { id: 'flint', name: L('부싯돌', 'Flint'), desc: L('적에게 거는 화상이 1 늘어납니다.', 'Burn you give enemies goes up by 1.'), icon: 'flint' },
  { id: 'compass', name: L('고장 난 나침반', 'Broken Compass'), desc: L('매점 가격이 25% 싸집니다.', 'Buffet prices are 25% lower.'), icon: 'compass' },
  { id: 'ticket', name: L('금빛 정기권', 'Golden Pass'), desc: L('전투 보상 골드가 10 늘어납니다.', 'Get 10 more gold from battles.'), icon: 'ticket' },
  { id: 'watch', name: L('회중시계', 'Pocket Watch'), desc: L('3번째 턴마다 카드를 2장 더 뽑습니다.', 'Draw 2 more cards every 3rd turn.'), icon: 'watch' },
  { id: 'mittens', act: 2, name: L('털실 벙어리장갑', 'Wool Mittens'), desc: L('서리를 받을 때 1 덜 받습니다.', 'Take 1 less Frost each time.'), icon: 'mittens' },
  { id: 'snowglobe', act: 2, name: L('스노 글로브', 'Snow Globe'), desc: L('3번째 턴마다 모든 적에게 피해 10을 줍니다.', 'Deal 10 damage to all enemies every 3rd turn.'), icon: 'snowglobe' },
  { id: 'sunstone', act: 2, name: L('해 조각', 'Sun Shard'), desc: L('강적과 보스 전투의 첫 턴에 증기 1과 카드 1장을 더 얻습니다.', 'In elite and boss battles, get 1 more steam and 1 more card on the first turn.'), icon: 'sunstone' },
  { id: 'kettle', act: 2, name: L('은주전자', 'Silver Kettle'), desc: L('턴을 마칠 때 남은 증기 1마다 방어 5를 얻습니다.', 'Gain 5 block for each steam left when you end your turn.'), icon: 'kettle' },
] satisfies RelicDef[]).map(relic => [relic.id, relic]));

const poolFor = (act: 1 | 2) => Object.values(RELICS).filter(relic => !relic.starter && (relic.act ?? 1) <= act).map(relic => relic.id);
/** 노선마다 나올 수 있는 유물. 1막 목록은 2막이 생기기 전과 같다. */
export const RELIC_POOLS = { 1: poolFor(1), 2: poolFor(2) } as const;
