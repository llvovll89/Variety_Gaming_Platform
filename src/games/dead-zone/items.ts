/**
 * 아이템 정의(기획 문서 6장). 키는 고유 ID이고 이름은 보이기만 한다(이름을 키로 쓰지 않는다).
 * 2단계는 줍고 가방에 담는 데까지. 쓰기·버리기·장착은 4단계(파밍과 인벤토리)에서 붙인다.
 * 그림(아이콘)은 아직 없어 분류별 기호로 보인다. 나중에 아이콘을 넣을 때도 ID는 그대로 둔다.
 */
export type ItemCategory = 'food' | 'drink' | 'medical' | 'material' | 'tool' | 'special';
export type Rarity = 'common' | 'uncommon' | 'rare';

export interface ItemInfo {
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  /** 한 칸에 쌓을 수 있는 수. 1이면 한 칸에 하나. */
  stack: number;
  desc: string;
}

export const ITEMS = {
  canned: { name: '통조림', category: 'food', rarity: 'common', stack: 5, desc: '라벨이 반쯤 떨어진 콩 통조림. 따는 도구가 있으면 한 끼가 된다.' },
  crackers: { name: '건빵', category: 'food', rarity: 'common', stack: 5, desc: '눅눅하지만 먹을 만하다. 가볍고 오래간다.' },
  water: { name: '생수', category: 'drink', rarity: 'common', stack: 5, desc: '뚜껑이 그대로인 500mL 생수.' },
  soda: { name: '탄산음료', category: 'drink', rarity: 'common', stack: 5, desc: '김은 빠졌지만 단맛이 기운을 돋운다.' },
  bandage: { name: '붕대', category: 'medical', rarity: 'common', stack: 5, desc: '깨끗한 거즈 붕대. 상처를 감싼다.' },
  antiseptic: { name: '소독약', category: 'medical', rarity: 'uncommon', stack: 3, desc: '반쯤 남은 소독약 병. 상처가 덧나지 않게 한다.' },
  medkit: { name: '구급상자', category: 'medical', rarity: 'rare', stack: 1, desc: '봉인이 뜯기지 않은 구급상자. 귀하다.' },
  planks: { name: '목재 판자', category: 'material', rarity: 'common', stack: 10, desc: '못을 뽑아낸 판자. 바리케이드와 수리에 쓴다.' },
  scrap: { name: '금속 부품', category: 'material', rarity: 'common', stack: 10, desc: '나사, 경첩, 철판 조각.' },
  cloth: { name: '천 조각', category: 'material', rarity: 'common', stack: 10, desc: '찢어 쓴 옷감. 붕대나 끈이 된다.' },
  tape: { name: '덕트 테이프', category: 'material', rarity: 'uncommon', stack: 5, desc: '무엇이든 붙여 놓는다.' },
  batteries: { name: '건전지', category: 'tool', rarity: 'uncommon', stack: 5, desc: '아직 힘이 남은 AA 건전지.' },
  flashlight: { name: '손전등', category: 'tool', rarity: 'uncommon', stack: 1, desc: '밤길과 어두운 실내를 비춘다.' },
  wrench: { name: '렌치', category: 'tool', rarity: 'uncommon', stack: 1, desc: '묵직한 렌치. 볼트를 풀고, 급하면 휘두른다.' },
  shedKey: { name: '공구 창고 열쇠', category: 'special', rarity: 'rare', stack: 1, desc: '"남동 창고"라고 적힌 꼬리표가 달린 열쇠.' },
} satisfies Record<string, ItemInfo>;

export type ItemId = keyof typeof ITEMS;

/** 가방 한 칸, 또는 상자 속 한 묶음. */
export interface Stack { item: ItemId; n: number }

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  food: '식량', drink: '음료', medical: '의료', material: '재료', tool: '도구', special: '특수',
};

export function itemInfo(id: ItemId): ItemInfo {
  return ITEMS[id];
}
