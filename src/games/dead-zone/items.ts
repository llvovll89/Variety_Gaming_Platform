import type { WeaponId } from './weapons';

/**
 * 아이템 정의(기획 문서 6장). 키는 고유 ID이고 이름은 보이기만 한다(이름을 키로 쓰지 않는다).
 * 2단계는 줍고 가방에 담는 데까지, 4단계부터 쓰기(use)·장착(equip)·버리기가 붙었다. 6단계부터 재료(목재·고철·\n * 부품)로 쉘터를 짓는다(비용은 shelter.ts의 STRUCTURES). 효과는 모두 이
 * 표의 데이터이고, 규칙(쓸 수 있는가, 얼마나 채우는가)은 inventory.ts가 이 데이터를 읽어 정한다.
 * 그림(아이콘)은 아직 없어 분류별 기호로 보인다. 나중에 아이콘을 넣을 때도 ID는 그대로 둔다.
 */
export type ItemCategory = 'food' | 'drink' | 'medical' | 'weapon' | 'armor' | 'material' | 'tool' | 'special';
export type Rarity = 'common' | 'uncommon' | 'rare';

/** 쓰면 채워지는 것(음수면 줄어든다: 건빵은 목이 마르다). 모두 0~100 수치에 더한다. */
export interface ItemUse {
  hunger?: number;
  thirst?: number;
  health?: number;
  stamina?: number;
  /** 쓰는 데 걸리는 시간(초). 그동안 움직이거나 맞으면 그만둔다. */
  time: number;
  /** "~ 중"에 붙는 말: 먹는, 마시는, 감는… */
  verb: string;
}

export type EquipSlot = 'weapon' | 'armor';

/** 장착할 수 있는 것. 무기는 weapons.ts의 수치를, 방어구는 막는 피해 비율을 가진다. */
export interface ItemEquip {
  slot: EquipSlot;
  weapon?: WeaponId;
  /** 맞을 때 줄어드는 피해 비율(0~1). */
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
}

export const ITEMS = {
  canned: { name: '통조림', category: 'food', rarity: 'common', stack: 5, desc: '라벨이 반쯤 떨어진 콩 통조림. 국물까지 마시면 한 끼가 된다.', use: { hunger: 40, thirst: 5, time: 1.6, verb: '먹는' } },
  crackers: { name: '건빵', category: 'food', rarity: 'common', stack: 5, desc: '눅눅하지만 먹을 만하다. 가볍고 오래가지만 목이 마르다.', use: { hunger: 20, thirst: -6, time: 1, verb: '먹는' } },
  ration: { name: '비상식량', category: 'food', rarity: 'uncommon', stack: 3, desc: '군용 비상식량 한 봉. 고열량이라 한 봉이면 한참 버틴다.', use: { hunger: 60, time: 1.8, verb: '먹는' } },
  water: { name: '생수', category: 'drink', rarity: 'common', stack: 5, desc: '뚜껑이 그대로인 500mL 생수.', use: { thirst: 45, time: 0.8, verb: '마시는' } },
  soda: { name: '탄산음료', category: 'drink', rarity: 'common', stack: 5, desc: '김은 빠졌지만 단맛이 기운을 돋운다.', use: { thirst: 25, stamina: 25, time: 0.8, verb: '마시는' } },
  bandage: { name: '붕대', category: 'medical', rarity: 'common', stack: 5, desc: '깨끗한 거즈 붕대. 상처를 감싼다.', use: { health: 20, time: 2, verb: '감는' } },
  antiseptic: { name: '소독약', category: 'medical', rarity: 'uncommon', stack: 3, desc: '반쯤 남은 소독약 병. 상처가 덧나지 않게 한다.', use: { health: 12, time: 1.5, verb: '바르는' } },
  medkit: { name: '구급상자', category: 'medical', rarity: 'rare', stack: 1, desc: '봉인이 뜯기지 않은 구급상자. 귀하다.', use: { health: 60, time: 3.5, verb: '치료하는' } },
  crowbar: { name: '쇠지렛대', category: 'weapon', rarity: 'common', stack: 1, desc: '손잡이에 테이프를 감은 쇠지렛대. 묵직하게 두 마리까지 후려친다.', equip: { slot: 'weapon', weapon: 'crowbar' } },
  jacket: { name: '가죽 재킷', category: 'armor', rarity: 'uncommon', stack: 1, desc: '두꺼운 오토바이 가죽 재킷. 물리고 할퀴는 것을 어느 정도 막아 준다.', equip: { slot: 'armor', armor: 0.25 } },
  planks: { name: '목재', category: 'material', rarity: 'common', stack: 10, desc: '못을 뽑아낸 판자와 각목. 울타리·문·창고를 짓고 고치는 데 쓴다.' },
  scrap: { name: '고철', category: 'material', rarity: 'common', stack: 10, desc: '찌그러진 철판과 파이프 토막. 바리케이드를 덧대고 감시탑을 받친다.' },
  parts: { name: '부품', category: 'material', rarity: 'uncommon', stack: 10, desc: '나사, 경첩, 스프링, 볼트 한 줌. 문과 창고처럼 움직이는 것을 만들 때 필요하다.' },
  cloth: { name: '천 조각', category: 'material', rarity: 'common', stack: 10, desc: '찢어 쓴 옷감. 붕대나 끈이 된다.' },
  tape: { name: '덕트 테이프', category: 'material', rarity: 'uncommon', stack: 5, desc: '무엇이든 붙여 놓는다.' },
  batteries: { name: '건전지', category: 'tool', rarity: 'uncommon', stack: 5, desc: '아직 힘이 남은 AA 건전지.' },
  flashlight: { name: '손전등', category: 'tool', rarity: 'uncommon', stack: 1, desc: '밤길과 어두운 실내를 비춘다.' },
  wrench: { name: '렌치', category: 'tool', rarity: 'uncommon', stack: 1, desc: '묵직한 렌치. 볼트를 풀고, 급하면 휘두른다. 쇠지렛대보다 약하지만 빠르고 숨이 덜 찬다.', equip: { slot: 'weapon', weapon: 'wrench' } },
  shedKey: { name: '공구 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"남동 창고"라고 적힌 꼬리표가 달린 열쇠.', keep: true },
} satisfies Record<string, ItemInfo>;

export type ItemId = keyof typeof ITEMS;

/** 가방 한 칸, 또는 상자 속 한 묶음. */
export interface Stack { item: ItemId; n: number }

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  food: '식량', drink: '음료', medical: '의료', weapon: '무기', armor: '방어구', material: '재료', tool: '도구', special: '특수',
};

export function itemInfo(id: ItemId): ItemInfo {
  return ITEMS[id];
}
