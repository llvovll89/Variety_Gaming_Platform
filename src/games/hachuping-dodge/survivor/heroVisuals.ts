import { L } from '../../../shared/lang';
import { WEAPONS, type Hero, type Loadout } from './world';

/** Stable hero identity; clothing choices alter trim instead of repainting every hero. */
export const HERO_VISUALS: Record<Hero,{color:string;light:string;cloth:string;shade:string;role:string;effect:string}> = {
  ranger:{color:'#9dca94',light:'#e3efcd',cloth:'#426048',shade:'#253c30',role:L('기동 · 정밀 사격', 'Mobile · precise shots'),effect:L('나뭇잎 궤적과 초록 룬탄', 'Leaf trails and green rune shots')},
  knight:{color:'#e2bc78',light:'#fff0c7',cloth:'#43597b',shade:'#283952',role:L('방어 · 근접 전투', 'Tough · close combat'),effect:L('황금 참격과 방패 문양', 'Golden slashes and shield crests')},
  witch:{color:'#bba5ee',light:'#ede5ff',cloth:'#655282',shade:'#382d51',role:L('마력 · 광역 제어', 'Magic · area control'),effect:L('별 결정과 마법진', 'Star crystals and magic circles')},
  robot:{color:'#e89b6c',light:'#ffe3b4',cloth:'#8e5840',shade:'#4b352c',role:L('연사 · 기계 지원', 'Rapid fire · machine support'),effect:L('주황 불꽃과 금속 파편', 'Orange sparks and metal shards')},
  assassin:{color:'#de9eb9',light:'#ffe0ef',cloth:'#70445c',shade:'#292733',role:L('기동 · 연속 참격', 'Mobile · chained slashes'),effect:L('자홍 초승달과 잔상 칼날', 'Magenta crescents and afterimage blades')},
  storm:{color:'#8ecbe9',light:'#def5ff',cloth:'#3e7089',shade:'#263e56',role:L('관통 · 번개 타격', 'Piercing · lightning strikes'),effect:L('푸른 번개와 전기 궤적', 'Blue lightning and electric trails')},
};

export function heroWeaponName(loadout:Loadout) {
  if(loadout.hero==='witch'&&loadout.weapon==='laser')return L('별빛 지팡이', 'Starlight Staff');
  if(loadout.hero==='storm'&&loadout.weapon==='laser')return L('뇌전창', 'Thunder Spear');
  if(loadout.hero==='assassin'&&loadout.weapon==='sword')return L('월영 쌍검', 'Moonshade Blades');
  if(loadout.hero==='robot'&&loadout.weapon==='shotgun')return L('중장 산탄포', 'Heavy Scattergun');
  return WEAPONS[loadout.weapon].name;
}
