import { L } from '../../shared/lang';
import type { Point, Role } from './game';

export type Slot = 'weapon' | 'armor' | 'accessory';
export type GearStats = { attack: number; defense: number; move: number; mpDiscount: number; healing: number; dash: number };
export interface Equipment { id: string; name: string; slot: Slot; roles: Role[]; description: string; bonus: Partial<GearStats>; }
const fighters: Role[] = ['sword','spear','rogue'], casters: Role[] = ['mage','healer'], everyone: Role[] = [...fighters,...casters,'ranger'];
const item = (id: string, name: string, slot: Slot, roles: Role[], bonus: Partial<GearStats>, description: string): Equipment => ({id,name,slot,roles,bonus,description});
export const EQUIPMENT: Equipment[] = [
  item('sword-start',L('여행자의 검', 'Traveler’s Sword'),'weapon',['sword'],{},L('손에 익은 첫 번째 검.', 'A familiar first sword.')),
  item('sword-iron',L('강철 장검', 'Steel Longsword'),'weapon',['sword'],{attack:3},L('안정적인 공격력.', 'Reliable attack.')),
  item('sword-star',L('별가름 검', 'Starsplitter'),'weapon',['sword'],{attack:5,defense:-1},L('공격에 집중하는 검사에게.', 'For a swordsman who goes all in.')),
  item('spear-start',L('수비대의 창', 'Guard’s Spear'),'weapon',['spear'],{},L('왕국 수비대의 기본 창.', 'Standard spear of the royal guard.')),
  item('spear-oak',L('참나무 돌격창', 'Oak Lance'),'weapon',['spear'],{attack:2,dash:.25},L('직선 돌진의 피해 배율 +0.25.', 'Charge damage multiplier +0.25.')),
  item('spear-wind',L('바람의 창', 'Wind Spear'),'weapon',['spear'],{attack:3,move:1},L('기동성이 좋은 창.', 'A spear made for moving fast.')),
  item('mage-start',L('수습 마법봉', 'Novice Wand'),'weapon',['mage'],{},L('리아가 처음 받은 마법봉.', 'The first wand Ria was given.')),
  item('mage-ember',L('잿불 지팡이', 'Ember Staff'),'weapon',['mage'],{attack:2,mpDiscount:1},L('모든 스킬 소모 MP -1, 최소 1.', 'All skills cost 1 less MP (at least 1).')),
  item('mage-flame',L('불꽃별 지팡이', 'Flame Star Staff'),'weapon',['mage'],{attack:5},L('강력한 마법 공격.', 'Strong magic attack.')),
  item('healer-start',L('순례자의 지팡이', 'Pilgrim’s Staff'),'weapon',['healer'],{},L('노아의 여행 지팡이.', 'Noah’s traveling staff.')),
  item('healer-heal',L('온기의 지팡이', 'Staff of Warmth'),'weapon',['healer'],{healing:7},L('치유 스킬 회복량 +7.', 'Healing skills restore 7 more.')),
  item('healer-dawn',L('새벽의 지팡이', 'Staff of Dawn'),'weapon',['healer'],{attack:2,healing:10,mpDiscount:1},L('회복과 마나 효율을 함께 높인다.', 'Better healing and lower MP cost.')),
  item('armor-cloth',L('여행복', 'Travel Clothes'),'armor',everyone,{defense:1},L('누구나 입을 수 있는 가벼운 옷.', 'Light clothes anyone can wear.')),
  item('armor-leather',L('가죽 갑옷', 'Leather Armor'),'armor',everyone,{defense:2},L('튼튼한 여행용 갑옷.', 'Sturdy armor for the road.')),
  item('armor-mail',L('사슬 갑옷', 'Chain Mail'),'armor',fighters,{defense:4,move:-1},L('이동력을 낮추는 대신 높은 방어력.', 'High defense, but less movement.')),
  item('armor-robe',L('마나 로브', 'Mana Robe'),'armor',casters,{defense:1,mpDiscount:1},L('스킬 소모 MP -1, 최소 1.', 'Skills cost 1 less MP (at least 1).')),
  item('armor-spell',L('별무늬 로브', 'Starry Robe'),'armor',casters,{defense:3,healing:3},L('마법사를 보호하고 치유를 돕는다.', 'Protects casters and helps healing.')),
  item('armor-star',L('등대 수호갑', 'Lighthouse Plate'),'armor',everyone,{defense:5},L('검은 기사에게서 되찾은 보물.', 'A treasure taken back from the Black Knight.')),
  item('acc-travel',L('여행자의 부적', 'Traveler’s Charm'),'accessory',everyone,{},L('원정의 시작을 기억하는 부적.', 'A charm to remember how it began.')),
  item('acc-moon',L('달빛 목걸이', 'Moonlight Necklace'),'accessory',everyone,{mpDiscount:1},L('스킬 소모 MP -1, 최소 1.', 'Skills cost 1 less MP (at least 1).')),
  item('acc-swift',L('질풍 부츠', 'Gale Boots'),'accessory',everyone,{move:1,defense:-1},L('방어력 -1, 이동력 +1.', 'Defense -1, move +1.')),
  item('acc-heal',L('생명의 브로치', 'Brooch of Life'),'accessory',everyone,{healing:5},L('치유 스킬 회복량 +5.', 'Healing skills restore 5 more.')),
  item('acc-guard',L('수호의 반지', 'Guardian Ring'),'accessory',everyone,{defense:2},L('동료를 지키는 작은 반지.', 'A small ring that protects.')),
  item('acc-focus',L('집중의 수정', 'Focus Crystal'),'accessory',everyone,{attack:2},L('다리 전투의 첫 승리 보상.', 'Reward for the first win at the bridge.')),
  item('acc-comet',L('혜성 발찌', 'Comet Anklet'),'accessory',everyone,{move:1,defense:1},L('이동력 +1, 방어력 +1.', 'Move +1, defense +1.')),
  item('acc-nova',L('초신성 목걸이', 'Supernova Necklace'),'accessory',everyone,{attack:4,mpDiscount:1},L('공격력 +4, 스킬 소모 MP -1.', 'Attack +4, skills cost 1 less MP.')),
  item('acc-constellation',L('별자리 반지', 'Constellation Ring'),'accessory',everyone,{attack:3,defense:3,healing:5},L('공격력 +3, 방어력 +3, 회복량 +5.', 'Attack +3, defense +3, healing +5.')),
];
export const GEAR = Object.fromEntries(EQUIPMENT.map(g=>[g.id,g])) as Record<string,Equipment>;
export const SLOTS: Slot[] = ['weapon','armor','accessory'];
export const SLOT_LABEL: Record<Slot,string> = {weapon:L('무기', 'Weapon'),armor:L('방어구', 'Armor'),accessory:L('장신구', 'Accessory')};
export const START_GEAR = ['sword-start','spear-start','mage-start','healer-start','armor-cloth','acc-travel'];
export type Loadout = Partial<Record<Slot,string>>;
export interface Treasure extends Point { id: string; name: string; items: string[]; potions: number; }
export const TREASURES: Treasure[][] = [
  [ {id:'forest-road',name:L('다리 앞 상자', 'Bridge chest'),x:3,y:5,items:['sword-iron'],potions:1}, {id:'forest-detour',name:L('숲 가장자리 상자', 'Forest edge chest'),x:0,y:8,items:['mage-ember','armor-leather'],potions:0}, {id:'forest-high',name:L('궁수 고지 상자', 'Archer’s rise chest'),x:9,y:1,items:['spear-oak','acc-moon'],potions:0} ],
  [ {id:'hill-road',name:L('언덕길 상자', 'Hill road chest'),x:4,y:5,items:['healer-heal'],potions:1}, {id:'hill-detour',name:L('성벽 아래 상자', 'Under the wall chest'),x:3,y:9,items:['armor-mail','acc-swift'],potions:0}, {id:'hill-high',name:L('망루 옆 상자', 'Watchtower chest'),x:10,y:2,items:['sword-star','mage-flame'],potions:0} ],
  [ {id:'tower-road',name:L('뜰 입구 상자', 'Court gate chest'),x:4,y:4,items:['spear-wind','armor-robe'],potions:0}, {id:'tower-detour',name:L('외곽 정원 상자', 'Outer garden chest'),x:2,y:9,items:['acc-heal','armor-spell'],potions:0}, {id:'tower-high',name:L('봉인 뒤 상자', 'Behind the seal chest'),x:10,y:5,items:['healer-dawn','acc-guard'],potions:0} ],
  [ {id:'port-road',name:L('항구 보급 상자', 'Harbor supply chest'),x:3,y:5,items:['armor-star'],potions:1}, {id:'port-detour',name:L('창고 뒤 상자', 'Behind the warehouse chest'),x:2,y:8,items:['acc-moon'],potions:1}, {id:'port-high',name:L('부두 망루 상자', 'Dock tower chest'),x:10,y:2,items:['sword-star'],potions:0} ],
  [ {id:'ship-road',name:L('갑판 보급 상자', 'Deck supply chest'),x:3,y:4,items:['spear-wind'],potions:1}, {id:'ship-detour',name:L('선실 입구 상자', 'Cabin door chest'),x:2,y:8,items:['healer-dawn'],potions:1}, {id:'ship-high',name:L('선장실 상자', 'Captain’s room chest'),x:10,y:5,items:['acc-guard'],potions:0} ],
  [ {id:'island-road',name:L('해변 보급 상자', 'Beach supply chest'),x:3,y:5,items:['mage-flame'],potions:1}, {id:'island-detour',name:L('별의 정원 상자', 'Star garden chest'),x:5,y:8,items:['acc-heal'],potions:0}, {id:'island-high',name:L('분화구 상자', 'Crater chest'),x:10,y:3,items:['armor-spell'],potions:1} ],
];
export const ALL_CHEST_IDS = TREASURES.flat().map(t=>t.id);
