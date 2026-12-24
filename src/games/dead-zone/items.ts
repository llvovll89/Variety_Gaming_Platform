import type { GunId, OpticId, PartId } from './guns';
import type { ThrowId } from './throwables';
import type { WeaponId } from './weapons';

/**
 * 아이템 정의(기획 문서 6장). 키는 고유 ID이고 이름은 보이기만 한다(이름을 키로 쓰지 않는다).
 * 2단계는 줍고 가방에 담는 데까지, 4단계부터 쓰기(use)·장착(equip)·버리기가 붙었다. 6단계부터 재료(목재·고철·
 * 부품)로 쉘터를 짓는다(비용은 shelter.ts의 STRUCTURES). 8단계부터 근접 무기(야구방망이·식칼)와 총(권총·산탄총·
 * 소총)과 탄약이 있다. 무기는 한 칸에 하나라, 칸마다 그 무기의 내구도와 탄창에 든 탄(Wear)을 함께 적는다. 효과는 모두 이
 * 표의 데이터이고, 규칙(쓸 수 있는가, 얼마나 채우는가)은 inventory.ts가 이 데이터를 읽어 정한다.
 * 그림(아이콘)은 아직 없어 분류별 기호로 보인다. 나중에 아이콘을 넣을 때도 ID는 그대로 둔다.
 */
export type ItemCategory = 'food' | 'drink' | 'medical' | 'weapon' | 'ammo' | 'armor' | 'attachment' | 'material' | 'tool' | 'special';
export type Rarity = 'common' | 'uncommon' | 'rare';

/** 쓰면 채워지는 것(음수면 줄어든다: 건빵은 목이 마르다). 모두 0~100 수치에 더한다. */
export interface ItemUse {
  hunger?: number;
  thirst?: number;
  health?: number;
  /** 체력을 이 값까지만 채운다(31단계, 붕대류). 없으면 끝까지. */
  cap?: number;
  /** 활력(31단계, 0~100): 천천히 낫고 걸음이 빨라진다(healing.ts). */
  boost?: number;
  stamina?: number;
  /** 쓰는 데 걸리는 시간(초). 걸을 수는 있지만(약은 느리게) 달리거나 맞으면 그만둔다. */
  time: number;
  /** "~ 중"에 붙는 말: 먹는, 마시는, 감는… */
  verb: string;
}

export type EquipSlot = 'weapon' | 'head' | 'armor' | 'pack';

/** 장착할 수 있는 것. 무기는 weapons.ts의 수치를, 방어구는 막는 피해 비율을 가진다. */
export interface ItemEquip {
  slot: EquipSlot;
  /** 배낭(20단계): 메면 가방에 더해지는 칸 수. */
  slots?: number;
  /** 근접 무기(weapons.ts). */
  weapon?: WeaponId;
  /** 총(guns.ts, 8단계). 무기 칸에 낀다. */
  gun?: GunId;
  /** 맞을 때 줄어드는 피해 비율(0~1). 투구(21단계)와 몸 방어구는 차례로 곱해 줄인다(inventory.armorOf). */
  armor?: number;
}

export interface ItemInfo {
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  /** 한 칸에 쌓을 수 있는 수. 1이면 한 칸에 하나. */
  stack: number;
  desc: string;
  use?: ItemUse;
  equip?: ItemEquip;
  /** 버릴 수 없다(열쇠처럼 잃으면 진행이 막히는 것. 땅에 둔 것은 오래되면 사라진다). */
  keep?: boolean;
  /** 탄약(8단계): 이 탄을 쓰는 총. 가방에 든 수가 남은 예비 탄이다. */
  ammoFor?: GunId;
  /** 총에 다는 부착물(조준경 21단계, 그 밖 30단계. guns.ts의 PARTS). 단 총의 상태(Wear)에 적혀 총과 함께 다닌다. */
  part?: PartId;
  /** 던지는 것(39단계, throwables.ts). G나 던지기 칸으로 겨누고 던진다. */
  throw?: ThrowId;
  /**
   * 연료(10단계, 리터). 11단계부터 차에 붓는다(vehicles.ts의 pourCans). 가방에서 바로 쓰지 않으므로 쓰는 동작(use)은 없다.
   */
  fuel?: number;
  /** 켜고 끄는 등(15단계, flashlight.ts). 퀵슬롯에 올릴 수 있다. */
  torch?: boolean;
  /** 쓰는 규칙이 아직 없다(16단계에 먼저 나온다). 가방에서 다른 재료처럼 안내하지 않는다. 쓰임이 생기면 지운다. */
  later?: boolean;
  /** 작업대에서 만든 구조물 한 벌(17단계). 건설 모드에서 세운다(shelter.ts의 STRUCTURES에서 이 아이템이 비용인 것). */
  kit?: boolean;
}

export const ITEMS = {
  canned: { name: '통조림', category: 'food', rarity: 'common', stack: 5, desc: '라벨이 반쯤 떨어진 콩 통조림. 국물까지 마시면 한 끼가 된다.', use: { hunger: 40, thirst: 5, time: 1.6, verb: '먹는' } },
  crackers: { name: '건빵', category: 'food', rarity: 'common', stack: 5, desc: '눅눅하지만 먹을 만하다. 가볍고 오래가지만 목이 마르다.', use: { hunger: 20, thirst: -6, time: 1, verb: '먹는' } },
  ration: { name: '비상식량', category: 'food', rarity: 'uncommon', stack: 3, desc: '군용 비상식량 한 봉. 고열량이라 한 봉이면 한참 버틴다.', use: { hunger: 60, time: 1.8, verb: '먹는' } },
  water: { name: '생수', category: 'drink', rarity: 'common', stack: 5, desc: '뚜껑이 그대로인 500mL 생수.', use: { thirst: 45, time: 0.8, verb: '마시는' } },
  soda: { name: '탄산음료', category: 'drink', rarity: 'common', stack: 5, desc: '김은 빠졌지만 단맛이 기운을 돋운다.', use: { thirst: 25, stamina: 25, boost: 20, time: 0.8, verb: '마시는' } },
  bandage: { name: '붕대', category: 'medical', rarity: 'common', stack: 5, desc: '깨끗한 거즈 붕대. 상처를 감싼다.', use: { health: 20, cap: 75, time: 2.5, verb: '감는' } },
  antiseptic: { name: '소독약', category: 'medical', rarity: 'uncommon', stack: 3, desc: '반쯤 남은 소독약 병. 상처가 덧나지 않게 한다.', use: { health: 12, cap: 75, time: 1.5, verb: '바르는' } },
  medkit: { name: '구급상자', category: 'medical', rarity: 'rare', stack: 1, desc: '봉인이 뜯기지 않은 구급상자. 귀하다.', use: { health: 60, time: 5, verb: '치료하는' } },
  crowbar: { name: '쇠지렛대', category: 'weapon', rarity: 'common', stack: 1, desc: '손잡이에 테이프를 감은 쇠지렛대. 묵직하게 두 마리까지 후려친다.', equip: { slot: 'weapon', weapon: 'crowbar' } },
  jacket: { name: '가죽 재킷', category: 'armor', rarity: 'uncommon', stack: 1, desc: '두꺼운 오토바이 가죽 재킷. 물리고 할퀴는 것을 어느 정도 막아 준다.', equip: { slot: 'armor', armor: 0.25 } },
  planks: { name: '목재', category: 'material', rarity: 'common', stack: 10, desc: '못을 뽑아낸 판자와 각목. 울타리·문·창고를 짓고 고치는 데 쓴다.' },
  scrap: { name: '고철', category: 'material', rarity: 'common', stack: 10, desc: '찌그러진 철판과 파이프 토막. 바리케이드를 덧대고 감시탑을 받친다.' },
  parts: { name: '부품', category: 'material', rarity: 'uncommon', stack: 10, desc: '나사, 경첩, 스프링, 볼트 한 줌. 문과 창고처럼 움직이는 것을 만들 때 필요하다.' },
  cloth: { name: '천 조각', category: 'material', rarity: 'common', stack: 10, desc: '찢어 쓴 옷감. 쉘터 작업대에서 붕대를 만들고 깡통을 엮는다. 빗물 수집기의 필터로도 쓴다.' },
  tape: { name: '덕트 테이프', category: 'material', rarity: 'uncommon', stack: 5, desc: '무엇이든 붙여 놓는다. 쉘터 작업대에서 닳은 무기를 고치고, 차 엔진을 고칠 때도 쓴다.' },
  batteries: { name: '건전지', category: 'tool', rarity: 'uncommon', stack: 5, desc: '아직 힘이 남은 AA 건전지. 하나로 손전등을 4시간 켠다.' },
  flashlight: { name: '손전등', category: 'tool', rarity: 'uncommon', stack: 1, desc: '밤길과 어두운 실내를 비춘다. 가슴에 걸어 두 손이 빈다. 어두운 곳에서 켜면 좀비 눈에 더 잘 띈다.', torch: true },
  wrench: { name: '렌치', category: 'tool', rarity: 'uncommon', stack: 1, desc: '묵직한 렌치. 볼트를 풀고, 급하면 휘두른다. 쇠지렛대보다 약하지만 빠르고 숨이 덜 찬다.', equip: { slot: 'weapon', weapon: 'wrench' } },
  // 8단계: 근접 무기 둘과 총 셋, 탄약 셋.
  bat: { name: '야구방망이', category: 'weapon', rarity: 'uncommon', stack: 1, desc: '못을 몇 개 박아 넣은 알루미늄 방망이. 크게 휘둘러 셋까지 쓸어 낸다. 느리고 숨이 많이 찬다.', equip: { slot: 'weapon', weapon: 'bat' } },
  knife: { name: '식칼', category: 'weapon', rarity: 'common', stack: 1, desc: '날이 잘 선 주방 식칼. 짧고 약하지만 빠르고 거의 소리가 나지 않는다.', equip: { slot: 'weapon', weapon: 'knife' } },
  pistol: { name: '권총', category: 'weapon', rarity: 'rare', stack: 1, desc: '경찰용 9mm 권총. 한 발씩 정확하게. 총소리는 한 블록 너머까지 들린다.', equip: { slot: 'weapon', gun: 'pistol' } },
  shotgun: { name: '산탄총', category: 'weapon', rarity: 'rare', stack: 1, desc: '펌프식 산탄총. 가까이서는 무엇이든 쓰러뜨리지만 멀면 흩어진다. 동네 전체가 듣는다.', equip: { slot: 'weapon', gun: 'shotgun' } },
  rifle: { name: '소총', category: 'weapon', rarity: 'rare', stack: 1, desc: '군용 자동 소총. 멀리 곧게 나가고 두 마리를 꿰뚫는다. 누르고 있으면 이어 쏜다.', equip: { slot: 'weapon', gun: 'rifle' } },
  ammo9: { name: '9mm 탄', category: 'ammo', rarity: 'uncommon', stack: 30, desc: '권총탄. 종이 상자에 반쯤 남았다.', ammoFor: 'pistol' },
  shells: { name: '산탄', category: 'ammo', rarity: 'uncommon', stack: 12, desc: '붉은 플라스틱 탄피의 12게이지 산탄.', ammoFor: 'shotgun' },
  ammo556: { name: '소총탄', category: 'ammo', rarity: 'rare', stack: 30, desc: '군용 5.56mm 소총탄. 탄띠째 묶여 있다.', ammoFor: 'rifle' },
  shedKey: { name: '공구 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"남동 창고"라고 적힌 꼬리표가 달린 열쇠.', keep: true },
  // 21단계: 총 셋과 탄 하나, 조준경 둘, 투구 셋, 작은 배낭.
  smg: { name: '기관단총', category: 'weapon', rarity: 'rare', stack: 1, desc: '짧고 가벼운 9mm 기관단총. 빠르게 쏟아 내지만 한 발은 약하고 멀면 흩어진다. 권총탄을 쓴다.', equip: { slot: 'weapon', gun: 'smg' } },
  hunter: { name: '사냥총', category: 'weapon', rarity: 'rare', stack: 1, desc: '한 발씩 노리쇠를 당기는 사냥용 소총. 아주 멀리서도 한 방이 무겁다. 스코프를 달아야 제 몫을 한다.', equip: { slot: 'weapon', gun: 'hunter' } },
  marksman: { name: '지정사수 소총', category: 'weapon', rarity: 'rare', stack: 1, desc: '군용 반자동 소총. 멀리 정확하게, 사냥총보다 빠르게 쏜다.', equip: { slot: 'weapon', gun: 'marksman' } },
  ammo762: { name: '7.62mm 탄', category: 'ammo', rarity: 'uncommon', stack: 20, desc: '사냥총과 지정사수 소총이 함께 쓰는 굵은 소총탄.', ammoFor: 'hunter' },
  reflexSight: { name: '도트 사이트', category: 'attachment', rarity: 'uncommon', stack: 1, desc: '붉은 점으로 겨누는 조준경. 모든 총에 달 수 있다. 조준하면 덜 흩어지고 앞이 더 보인다.', part: 'reflex' },
  scope4: { name: '4배율 스코프', category: 'attachment', rarity: 'rare', stack: 1, desc: '먼 곳을 당겨 보는 스코프. 소총류에만 달 수 있다. 조준하는 동안 등 뒤는 잘 보이지 않는다.', part: 'scope4' },
  suppressor: { name: '소음기', category: 'attachment', rarity: 'rare', stack: 1, desc: '총구에 돌려 끼우는 소음기. 총소리가 가까이에만 들려 감염자가 덜 몰린다. 산탄총과 사냥총에는 맞지 않는다.', part: 'suppressor' },
  extMag: { name: '대용량 탄창', category: 'attachment', rarity: 'uncommon', stack: 1, desc: '탄이 절반쯤 더 드는 긴 탄창. 무거워서 갈아 끼우는 데 조금 더 걸린다.', part: 'extMag' },
  foregrip: { name: '수직 손잡이', category: 'attachment', rarity: 'uncommon', stack: 1, desc: '총열 아래에 다는 손잡이. 이어 쏠 때 덜 튀고 덜 흩어진다.', part: 'foregrip' },
  bikeHelmet: { name: '오토바이 헬멧', category: 'armor', rarity: 'uncommon', stack: 1, desc: '긁힌 자국이 많은 오토바이 헬멧. 없는 것보다 훨씬 낫다.', equip: { slot: 'head', armor: 0.1 } },
  policeHelmet: { name: '진압 헬멧', category: 'armor', rarity: 'rare', stack: 1, desc: '얼굴 가리개가 달린 경찰 진압용 헬멧.', equip: { slot: 'head', armor: 0.15 } },
  combatHelmet: { name: '군용 방탄모', category: 'armor', rarity: 'rare', stack: 1, desc: '위장 덮개를 씌운 군용 방탄모. 가장 단단한 투구다.', equip: { slot: 'head', armor: 0.2 } },
  schoolBag: { name: '책가방', category: 'special', rarity: 'uncommon', stack: 1, desc: '끈을 새로 꿰맨 튼튼한 책가방. 메면 가방이 네 칸 는다.', equip: { slot: 'pack', slots: 4 } },
  // 9단계: 건물 안의 잠긴 문 열쇠. 문을 열면 자물쇠에 꽂아 둔 채 두므로 가방에서 빠진다(문은 열린 채로 남는다).
  bedroomKey: { name: '안방 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '분홍 실로 묶은 작은 열쇠. 남동쪽 단층집 안방 문 열쇠다.', keep: true },
  storeroomKey: { name: '편의점 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '편의점 로고가 찍힌 플라스틱 꼬리표. "창고 — 직원 외 출입 금지".', keep: true },
  officeKey: { name: '소장실 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"소장실"이라고 적힌 금속 꼬리표가 달린 열쇠. 길 건너 사무실 것이다.', keep: true },
  pharmacyKey: { name: '약국 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"동네 약국 정문"이라고 매직으로 쓴 열쇠.', keep: true },
  // ── 10단계: 새 지역의 보상. 모두 지금 있는 규칙(먹기·치료·장착·탄약·재료)으로 쓴다.
  jerky: { name: '육포', category: 'food', rarity: 'common', stack: 5, desc: '캠핑장 매점에서 팔던 진공 포장 육포. 짜서 목이 조금 마르다.', use: { hunger: 28, thirst: -4, stamina: 10, time: 1.2, verb: '먹는' } },
  saline: { name: '식염수', category: 'medical', rarity: 'uncommon', stack: 3, desc: '병원용 생리 식염수 한 팩. 상처를 씻고, 급하면 마셔서 버틴다.', use: { health: 14, cap: 75, thirst: 22, time: 2.2, verb: '맞는' } },
  painkillers: { name: '진통제', category: 'medical', rarity: 'uncommon', stack: 5, desc: '알약 몇 알이 남은 처방 진통제. 통증을 눌러 숨을 돌리게 해 준다.', use: { boost: 40, stamina: 40, time: 1.2, verb: '삼키는' } },
  surgicalKit: { name: '수술 도구 세트', category: 'medical', rarity: 'rare', stack: 1, desc: '봉합사와 지혈대까지 든 응급 수술 세트. 깊은 상처도 꿰맬 수 있다.', use: { health: 85, time: 7, verb: '꿰매는' } },
  adrenaline: { name: '아드레날린 주사기', category: 'medical', rarity: 'rare', stack: 2, desc: '자가 주사형 주사기. 쓰러지기 직전에 몸을 다시 일으켜 세운다.', use: { health: 30, boost: 100, stamina: 100, time: 0.6, verb: '찌르는' } },
  axe: { name: '손도끼', category: 'weapon', rarity: 'uncommon', stack: 1, desc: '장작을 패던 캠핑용 손도끼. 쇠지렛대보다 세게 내려찍지만 한 마리씩이다.', equip: { slot: 'weapon', weapon: 'axe' } },
  baton: { name: '진압봉', category: 'weapon', rarity: 'uncommon', stack: 1, desc: '경찰 진압봉. 약하지만 빠르고 숨이 덜 차며, 맞은 것을 크게 비틀거리게 한다.', equip: { slot: 'weapon', weapon: 'baton' } },
  policeVest: { name: '방탄조끼', category: 'armor', rarity: 'rare', stack: 1, desc: '경찰용 방탄·방검 조끼. 물리고 할퀴는 것을 꽤 막아 준다.', equip: { slot: 'armor', armor: 0.4 } },
  combatVest: { name: '군용 방탄복', category: 'armor', rarity: 'rare', stack: 1, desc: '판을 넣은 군용 방탄복. 무겁지만 가장 단단하다.', equip: { slot: 'armor', armor: 0.5 } },
  hazmatSuit: { name: '화학 보호복', category: 'armor', rarity: 'rare', stack: 1, desc: '연구시설의 두꺼운 고무 보호복. 이빨이 잘 들어가지 않는다.', equip: { slot: 'armor', armor: 0.35 } },
  fuelCan: { name: '연료통', category: 'material', rarity: 'uncommon', stack: 1, desc: '휘발유 10L가 든 철제 연료통. 차 옆에서 T(휴대폰은 차량 버튼)로 차량 메뉴의 주유를 열어 붓는다. 쉘터 발전기에도 붓는다. 부으면 빈 통이 남는다.', fuel: 10 },
  cellKey: { name: '유치장 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"유치장 2호"라고 새긴 묵직한 열쇠. 남쪽 경찰서 것이다.', keep: true },
  armoryKey: { name: '무기고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '경찰서 무기 보관실 열쇠. 반장의 열쇠고리에 달려 있었다.', keep: true },
  dispensaryKey: { name: '약제실 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"약제실 — 수간호사"라고 적힌 꼬리표가 달린 열쇠. 북쪽 병원 것이다.', keep: true },
  stockKey: { name: '마트 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '대형 마트 직원용 열쇠. 꼬리표에 "창고·하역장"이라고 적혀 있다.', keep: true },
  commandKey: { name: '지휘실 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '군용 끈에 매단 열쇠. "지휘통제실"이라고 적혀 있다.', keep: true },
  armsKey: { name: '군 무기고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '탄약고 표지가 찍힌 두꺼운 열쇠. 군사시설 무기 보관실 것이다.', keep: true },
  labCard: { name: '연구소 출입 카드', category: 'special', rarity: 'rare', stack: 1, desc: '"보관실 — 3등급 이상"이라고 찍힌 출입 카드. 군이 연구시설에서 거둬 온 것이다.', keep: true },
  controlCard: { name: '통제실 카드', category: 'special', rarity: 'rare', stack: 1, desc: '연구원 사진이 붙은 통제실 출입 카드. 모서리에 피가 말라붙어 있다.', keep: true },
  // ── 11단계: 차. 빈 연료통은 주유소 주유기에서 다시 채운다. 자동차 배터리는 방전된 차에 갈아 끼운다(렌치가 있어야 한다).
  emptyCan: { name: '빈 연료통', category: 'material', rarity: 'common', stack: 1, desc: '바닥에 휘발유 냄새만 남은 철제 연료통. 주유소 주유기 앞에서 F로 10L를 채울 수 있다.' },
  carBattery: { name: '자동차 배터리', category: 'material', rarity: 'uncommon', stack: 1, desc: '아직 힘이 남은 12V 자동차 배터리. 방전된 차에 갈아 끼우면 시동이 걸린다. 렌치가 있어야 한다.' },
  patrolKey: { name: '순찰차 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '경찰서 로고가 찍힌 차 열쇠. 경찰서 앞 주차장의 순찰 SUV 것이다.', keep: true },
  truckKey: { name: '군용 픽업 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '군번 줄에 매단 차 열쇠. 군사시설 연병장의 픽업트럭 것이다.', keep: true },
  // ── 16단계: 새 장소에서만 나오는 것. 등산 배낭은 20단계부터 멘다.
  tire: { name: '타이어', category: 'material', rarity: 'uncommon', stack: 2, desc: '트레드가 살아 있는 새 타이어. 범퍼 철판 앞에 덧대면 부딪힐 때 충격을 먹는다.' },
  bumper: { name: '범퍼 철판', category: 'material', rarity: 'uncommon', stack: 2, desc: '볼트 구멍을 뚫어 둔 두꺼운 철판. 타이어와 함께 차 앞에 덧대면 좀비를 더 세게 밀어낸다.' },
  hose: { name: '호스', category: 'material', rarity: 'uncommon', stack: 3, desc: '기름에 삭지 않는 고무호스. 빈 연료통이 있으면 버려진 차에서 연료를 뺀다. 빼는 데는 닳지 않는다.' },
  nails: { name: '못 상자', category: 'material', rarity: 'uncommon', stack: 5, desc: '녹슬지 않은 못이 가득한 상자. 쉘터 작업대에서 못 바리케이드와 가시 바리케이드를 만든다.' },
  hinge: { name: '경첩', category: 'material', rarity: 'uncommon', stack: 5, desc: '무거운 문을 버티는 철제 경첩. 쉘터에 발전기를 놓을 때 틀에 단다.' },
  hikingPack: { name: '등산 배낭', category: 'special', rarity: 'uncommon', stack: 1, desc: '누군가 꾸려 두고 못 가져간 큰 배낭. 메면 가방이 여덟 칸 는다.', equip: { slot: 'pack', slots: 8 } },
  // 20단계: 군사시설 무기고에 하나 있고, 위험 5 지역에 다시 들어오는 보급에 이따금 섞인다.
  militaryPack: { name: '군용 배낭', category: 'special', rarity: 'rare', stack: 1, desc: '철제 틀이 든 대형 군장. 메면 가방이 열두 칸 는다.', equip: { slot: 'pack', slots: 12 } },
  partsKey: { name: '부품 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '기름때 묻은 열쇠. 동부 산업 지대 자동차 정비소의 부품 창고 것이다.', keep: true },
  // ── 17단계: 작업대에서 만드는 구조물. 건설 모드에서 세운다. 멀쩡한 것을 철거하면 다시 이 한 벌로 돌아온다.
  nailWall: { name: '못 바리케이드', category: 'material', rarity: 'uncommon', stack: 3, desc: '각목을 엇대고 못을 촘촘히 박은 벽 한 벌. 울타리보다 두 배 넘게 버틴다. 쉘터 마당에서 세운다.', kit: true },
  spikeWall: { name: '가시 바리케이드', category: 'material', rarity: 'uncommon', stack: 3, desc: '못과 뾰족한 고철을 바깥으로 내민 벽 한 벌. 두드리는 좀비가 찔린다. 쉘터 마당에서 세운다.', kit: true },
  canLine: { name: '깡통 경보 줄', category: 'material', rarity: 'common', stack: 5, desc: '빈 깡통을 끈에 꿴 줄 한 벌. 좀비가 걸리면 요란하게 울린다. 쉘터 마당에서 친다.', kit: true },
  // ── 18단계: 텃밭에 심는 것과 거두는 것.
  seeds: { name: '씨앗', category: 'material', rarity: 'uncommon', stack: 5, desc: '봉투에 든 채소 씨앗. 쉘터 마당의 텃밭에 심으면 사흘 뒤 거둔다. 거둔 뒤에는 씨를 받아 저절로 다시 자란다.' },
  veggies: { name: '채소', category: 'food', rarity: 'common', stack: 5, desc: '쉘터 텃밭에서 거둔 무와 푸성귀. 흙만 털면 그 자리에서 먹을 수 있다.', use: { hunger: 22, thirst: 4, time: 1.2, verb: '먹는' } },
  pantryKey: { name: '급식 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"급식 창고"라고 적힌 나무 꼬리표가 달린 열쇠. 북쪽 초등학교 것이다.', keep: true },
  // 39단계: 던지는 것.
  grenade: { name: '수류탄', category: 'weapon', rarity: 'rare', stack: 3, desc: '안전핀이 그대로인 군용 수류탄. 땅에 닿고 1초 뒤 터진다. 가까우면 나도 다친다.', throw: 'grenade' },
  molotov: { name: '화염병', category: 'weapon', rarity: 'uncommon', stack: 3, desc: '휘발유를 채우고 천으로 막은 병. 깨진 자리가 8초 동안 불탄다. 길목에 던지면 무리가 지나며 탄다.', throw: 'molotov' },
  alarm: { name: '유인 알람', category: 'weapon', rarity: 'uncommon', stack: 3, desc: '건전지를 물린 알람시계. 떨어진 자리에서 9초 동안 울려, 나를 쫓던 감염자도 그쪽으로 달려간다.', throw: 'alarm' },
} satisfies Record<string, ItemInfo>;

export type ItemId = keyof typeof ITEMS;

/**
 * 무기 한 자루의 상태(8단계). dur: 남은 내구도(없으면 새것), mag: 탄창에 든 탄(총만, 없으면 빈 탄창).
 * cap: 고쳐 쓴 무기의 최대 내구도(17단계, 없으면 새것 그대로). 고칠 때마다 준다.
 * optic: 총에 단 조준경(21단계). muzzle·magazine·grip: 총구·탄창·손잡이에 단 것(30단계). 무기는 한 칸에 하나라 가방 칸·상자 묶음·장착한 무기마다 따로 적는다.
 */
export interface Wear { dur?: number; mag?: number; cap?: number; optic?: OpticId; muzzle?: 'suppressor'; magazine?: 'extMag'; grip?: 'foregrip' }

/** 가방 한 칸, 또는 상자 속 한 묶음. 무기면 그 한 자루의 상태(Wear)도 함께. */
export interface Stack extends Wear { item: ItemId; n: number }

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  food: '식량', drink: '음료', medical: '의료', weapon: '무기', ammo: '탄약', armor: '방어구', attachment: '부착물', material: '재료', tool: '도구', special: '특수',
};

export function itemInfo(id: ItemId): ItemInfo {
  return ITEMS[id];
}

/** 묶음에서 무기 상태만 떼어 낸다(값이 있는 것만). 옮길 때 붙여 다닌다. */
export function wearOf(s: Wear): Wear {
  const w: Wear = {};
  if (s.dur !== undefined) w.dur = s.dur;
  if (s.mag !== undefined) w.mag = s.mag;
  if (s.cap !== undefined) w.cap = s.cap;
  if (s.optic !== undefined) w.optic = s.optic;
  if (s.muzzle !== undefined) w.muzzle = s.muzzle;
  if (s.magazine !== undefined) w.magazine = s.magazine;
  if (s.grip !== undefined) w.grip = s.grip;
  return w;
}

/** 상태를 가진 한 자루(합치면 상태를 잃는다)인가. 한 칸에 하나뿐인 것은 합치지 않는다. */
export function isSingle(id: ItemId): boolean {
  return ITEMS[id].stack === 1;
}
