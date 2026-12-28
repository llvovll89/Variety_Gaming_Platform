// Fictional game balance and dialogue. Atlas order: left-to-right, then top-to-bottom.
import { L } from '../../../shared/lang';
export const EXPANSION4_HEROES = [
  { key: 'zhangbao', name: L('장포', 'Zhang Bao'), title: L('맹호를 잇는 창', "Spear of the Tiger's Heir"), faction: 'shu', role: 'warrior', quote: L('이 창으로 선봉의 길을 열겠습니다.', 'With this spear I will open the way for the vanguard.'), stats: [77, 88, 52, 44, 72], tile: 0 },
  { key: 'jiangwan', name: L('장완', 'Jiang Wan'), title: L('촉한의 버팀목', 'Pillar of Shu Han'), faction: 'shu', role: 'steward', quote: L('굳건한 살림이 먼 원정도 지탱합니다.', 'A sound house supports even a distant campaign.'), stats: [72, 34, 86, 95, 85], tile: 1 },
  { key: 'zhonghui', name: L('종회', 'Zhong Hui'), title: L('야심을 품은 지략', 'The Ambitious Mind'), faction: 'wei', role: 'strategist', quote: L('승리의 다음 수까지 내다보아야 합니다.', 'You must see past victory to the move after it.'), stats: [85, 54, 92, 82, 58], tile: 2 },
  { key: 'wangyuanji', name: L('왕원희', 'Wang Yuanji'), title: L('사람을 읽는 혜안', 'The Eye That Reads People'), faction: 'wei', role: 'steward', quote: L('작은 기색에도 큰 변화를 읽을 수 있습니다.', 'A small sign can tell of a great change.'), stats: [52, 28, 88, 90, 92], tile: 3 },
  { key: 'sunjian', name: L('손견', 'Sun Jian'), title: L('강동의 호랑이', 'Tiger of Jiangdong'), faction: 'wu', role: 'commander', quote: L('우리 깃발이 가는 곳에 길을 열어라!', 'Open the road wherever our banner goes!'), stats: [92, 91, 72, 68, 86], tile: 4 },
  { key: 'dingfeng', name: L('정봉', 'Ding Feng'), title: L('설원의 결전', 'Battle in the Snow'), faction: 'wu', role: 'warrior', quote: L('차가운 바람도 돌격을 막지는 못한다.', 'No cold wind can stop a charge.'), stats: [82, 86, 70, 54, 62], tile: 5 },
  { key: 'wenchou', name: L('문추', 'Wen Chou'), title: L('하북의 쌍벽', 'The Other Pillar of Hebei'), faction: 'warlord', role: 'rider', quote: L('선봉을 맡겨라. 적진을 가르겠다.', 'Give me the front. I will split their lines.'), stats: [78, 94, 38, 32, 48], tile: 6 },
  { key: 'zhurong', name: L('축융', 'Zhurong'), title: L('남중의 불꽃', 'Flame of Nanzhong'), faction: 'warlord', role: 'warrior', quote: L('산과 바람이 우리의 편이다.', 'The mountains and the wind are on our side.'), stats: [74, 88, 60, 48, 82], tile: 7 },
] as const;
