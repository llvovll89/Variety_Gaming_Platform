import type { GunId, OpticId, PartId } from './guns';
import { L } from './lang';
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
  canned: { name: L('통조림', 'Canned beans'), category: 'food', rarity: 'common', stack: 5, desc: L('라벨이 반쯤 떨어진 콩 통조림. 국물까지 마시면 한 끼가 된다.', 'Canned beans, label half peeled off. Drink the broth too and it is a meal.'), use: { hunger: 40, thirst: 5, time: 1.6, verb: L('먹는', 'Eating') } },
  crackers: { name: L('건빵', 'Hardtack'), category: 'food', rarity: 'common', stack: 5, desc: L('눅눅하지만 먹을 만하다. 가볍고 오래가지만 목이 마르다.', 'Stale but edible. Light and long-lasting, but makes you thirsty.'), use: { hunger: 20, thirst: -6, time: 1, verb: L('먹는', 'Eating') } },
  ration: { name: L('비상식량', 'Ration'), category: 'food', rarity: 'uncommon', stack: 3, desc: L('군용 비상식량 한 봉. 고열량이라 한 봉이면 한참 버틴다.', 'A military emergency ration. High in calories: one pack lasts a long while.'), use: { hunger: 60, time: 1.8, verb: L('먹는', 'Eating') } },
  water: { name: L('생수', 'Water'), category: 'drink', rarity: 'common', stack: 5, desc: L('뚜껑이 그대로인 500mL 생수.', 'A sealed 500mL bottle of water.'), use: { thirst: 45, time: 0.8, verb: L('마시는', 'Drinking') } },
  soda: { name: L('탄산음료', 'Soda'), category: 'drink', rarity: 'common', stack: 5, desc: L('김은 빠졌지만 단맛이 기운을 돋운다.', 'Gone flat, but the sugar perks you up.'), use: { thirst: 25, stamina: 25, boost: 20, time: 0.8, verb: L('마시는', 'Drinking') } },
  bandage: { name: L('붕대', 'Bandage'), category: 'medical', rarity: 'common', stack: 5, desc: L('깨끗한 거즈 붕대. 상처를 감싼다.', 'Clean gauze bandage. Wraps a wound.'), use: { health: 20, cap: 75, time: 2.5, verb: L('감는', 'Bandaging') } },
  antiseptic: { name: L('소독약', 'Antiseptic'), category: 'medical', rarity: 'uncommon', stack: 3, desc: L('반쯤 남은 소독약 병. 상처가 덧나지 않게 한다.', 'A half-full bottle of antiseptic. Keeps wounds from festering.'), use: { health: 12, cap: 75, time: 1.5, verb: L('바르는', 'Applying') } },
  medkit: { name: L('구급상자', 'First aid kit'), category: 'medical', rarity: 'rare', stack: 1, desc: L('봉인이 뜯기지 않은 구급상자. 귀하다.', 'A first aid kit with the seal intact. Rare.'), use: { health: 60, time: 5, verb: L('치료하는', 'Treating') } },
  crowbar: { name: L('쇠지렛대', 'Crowbar'), category: 'weapon', rarity: 'common', stack: 1, desc: L('손잡이에 테이프를 감은 쇠지렛대. 묵직하게 두 마리까지 후려친다.', 'A crowbar with a taped grip. Hits hard, up to two at once.'), equip: { slot: 'weapon', weapon: 'crowbar' } },
  jacket: { name: L('가죽 재킷', 'Leather jacket'), category: 'armor', rarity: 'uncommon', stack: 1, desc: L('두꺼운 오토바이 가죽 재킷. 물리고 할퀴는 것을 어느 정도 막아 준다.', 'A thick motorcycle leather jacket. Blocks some biting and clawing.'), equip: { slot: 'armor', armor: 0.25 } },
  planks: { name: L('목재', 'Wood'), category: 'material', rarity: 'common', stack: 10, desc: L('못을 뽑아낸 판자와 각목. 울타리·문·창고를 짓고 고치는 데 쓴다.', 'Boards and lumber with the nails pulled. Builds and repairs fences, gates and storage.') },
  scrap: { name: L('고철', 'Scrap'), category: 'material', rarity: 'common', stack: 10, desc: L('찌그러진 철판과 파이프 토막. 바리케이드를 덧대고 감시탑을 받친다.', 'Dented sheet metal and pipe ends. Reinforces barricades and props up watchtowers.') },
  parts: { name: L('부품', 'Parts'), category: 'material', rarity: 'uncommon', stack: 10, desc: L('나사, 경첩, 스프링, 볼트 한 줌. 문과 창고처럼 움직이는 것을 만들 때 필요하다.', 'A handful of screws, hinges, springs and bolts. Needed for moving things like gates and storage.') },
  cloth: { name: L('천 조각', 'Cloth'), category: 'material', rarity: 'common', stack: 10, desc: L('찢어 쓴 옷감. 쉘터 작업대에서 붕대를 만들고 깡통을 엮는다. 빗물 수집기의 필터로도 쓴다.', 'Torn fabric. Makes bandages and strings cans at the shelter workbench. Also the rain collector filter.') },
  tape: { name: L('덕트 테이프', 'Duct tape'), category: 'material', rarity: 'uncommon', stack: 5, desc: L('무엇이든 붙여 놓는다. 쉘터 작업대에서 닳은 무기를 고치고, 차 엔진을 고칠 때도 쓴다.', 'Sticks anything together. Repairs worn weapons at the shelter workbench, and car engines too.') },
  batteries: { name: L('건전지', 'Batteries'), category: 'tool', rarity: 'uncommon', stack: 5, desc: L('아직 힘이 남은 AA 건전지. 하나로 손전등을 4시간 켠다.', 'AA batteries with some charge left. One runs a flashlight for 4 hours.') },
  flashlight: { name: L('손전등', 'Flashlight'), category: 'tool', rarity: 'uncommon', stack: 1, desc: L('밤길과 어두운 실내를 비춘다. 가슴에 걸어 두 손이 빈다. 어두운 곳에서 켜면 좀비 눈에 더 잘 띈다.', 'Lights night roads and dark rooms. Clips to your chest, hands free. In the dark it makes zombies spot you sooner.'), torch: true },
  wrench: { name: L('렌치', 'Wrench'), category: 'tool', rarity: 'uncommon', stack: 1, desc: L('묵직한 렌치. 볼트를 풀고, 급하면 휘두른다. 쇠지렛대보다 약하지만 빠르고 숨이 덜 찬다.', 'A heavy wrench. Loosens bolts and swings in a pinch. Weaker than a crowbar, but faster and less tiring.'), equip: { slot: 'weapon', weapon: 'wrench' } },
  // 8단계: 근접 무기 둘과 총 셋, 탄약 셋.
  bat: { name: L('야구방망이', 'Baseball bat'), category: 'weapon', rarity: 'uncommon', stack: 1, desc: L('못을 몇 개 박아 넣은 알루미늄 방망이. 크게 휘둘러 셋까지 쓸어 낸다. 느리고 숨이 많이 찬다.', 'An aluminum bat with a few nails driven in. A wide swing sweeps up to three. Slow and very tiring.'), equip: { slot: 'weapon', weapon: 'bat' } },
  knife: { name: L('식칼', 'Kitchen knife'), category: 'weapon', rarity: 'common', stack: 1, desc: L('날이 잘 선 주방 식칼. 짧고 약하지만 빠르고 거의 소리가 나지 않는다.', 'A sharp kitchen knife. Short and weak, but fast and almost silent.'), equip: { slot: 'weapon', weapon: 'knife' } },
  pistol: { name: L('권총', 'Pistol'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('경찰용 9mm 권총. 한 발씩 정확하게. 총소리는 한 블록 너머까지 들린다.', 'A police 9mm pistol. Accurate, one shot at a time. The shot carries past the next block.'), equip: { slot: 'weapon', gun: 'pistol' } },
  shotgun: { name: L('산탄총', 'Shotgun'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('펌프식 산탄총. 가까이서는 무엇이든 쓰러뜨리지만 멀면 흩어진다. 동네 전체가 듣는다.', 'A pump-action shotgun. Drops anything up close, scatters at range. The whole neighborhood hears it.'), equip: { slot: 'weapon', gun: 'shotgun' } },
  rifle: { name: L('소총', 'Rifle'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('군용 자동 소총. 멀리 곧게 나가고 두 마리를 꿰뚫는다. 누르고 있으면 이어 쏜다.', 'A military automatic rifle. Flies far and straight and pierces two. Hold to keep firing.'), equip: { slot: 'weapon', gun: 'rifle' } },
  ammo9: { name: L('9mm 탄', '9mm rounds'), category: 'ammo', rarity: 'uncommon', stack: 30, desc: L('권총탄. 종이 상자에 반쯤 남았다.', 'Pistol rounds. A paper box, half full.'), ammoFor: 'pistol' },
  shells: { name: L('산탄', 'Shells'), category: 'ammo', rarity: 'uncommon', stack: 12, desc: L('붉은 플라스틱 탄피의 12게이지 산탄.', '12-gauge shells in red plastic hulls.'), ammoFor: 'shotgun' },
  ammo556: { name: L('소총탄', 'Rifle rounds'), category: 'ammo', rarity: 'rare', stack: 30, desc: L('군용 5.56mm 소총탄. 탄띠째 묶여 있다.', 'Military 5.56mm rifle rounds, still on the belt.'), ammoFor: 'rifle' },
  shedKey: { name: L('공구 창고 열쇠', 'Tool shed key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"남동 창고"라고 적힌 꼬리표가 달린 열쇠.', 'A key with a tag that reads "SE shed".'), keep: true },
  // 21단계: 총 셋과 탄 하나, 조준경 둘, 투구 셋, 작은 배낭.
  smg: { name: L('기관단총', 'SMG'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('짧고 가벼운 9mm 기관단총. 빠르게 쏟아 내지만 한 발은 약하고 멀면 흩어진다. 권총탄을 쓴다.', 'A short, light 9mm submachine gun. Sprays fast, but each shot is weak and scatters at range. Uses pistol rounds.'), equip: { slot: 'weapon', gun: 'smg' } },
  hunter: { name: L('사냥총', 'Hunting rifle'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('한 발씩 노리쇠를 당기는 사냥용 소총. 아주 멀리서도 한 방이 무겁다. 스코프를 달아야 제 몫을 한다.', 'A bolt-action hunting rifle. Hits hard even from very far. Needs a scope to do its job.'), equip: { slot: 'weapon', gun: 'hunter' } },
  marksman: { name: L('지정사수 소총', 'Marksman rifle'), category: 'weapon', rarity: 'rare', stack: 1, desc: L('군용 반자동 소총. 멀리 정확하게, 사냥총보다 빠르게 쏜다.', 'A military semi-automatic rifle. Far and accurate, faster than the hunting rifle.'), equip: { slot: 'weapon', gun: 'marksman' } },
  ammo762: { name: L('7.62mm 탄', '7.62mm rounds'), category: 'ammo', rarity: 'uncommon', stack: 20, desc: L('사냥총과 지정사수 소총이 함께 쓰는 굵은 소총탄.', 'Heavy rifle rounds shared by the hunting rifle and the marksman rifle.'), ammoFor: 'hunter' },
  reflexSight: { name: L('도트 사이트', 'Red dot sight'), category: 'attachment', rarity: 'uncommon', stack: 1, desc: L('붉은 점으로 겨누는 조준경. 모든 총에 달 수 있다. 조준하면 덜 흩어지고 앞이 더 보인다.', 'A sight that aims with a red dot. Fits every gun. Aiming scatters less and shows more ahead.'), part: 'reflex' },
  scope4: { name: L('4배율 스코프', '4x scope'), category: 'attachment', rarity: 'rare', stack: 1, desc: L('먼 곳을 당겨 보는 스코프. 소총류에만 달 수 있다. 조준하는 동안 등 뒤는 잘 보이지 않는다.', 'A scope that pulls distant things close. Fits rifles only. While aiming you can barely see behind you.'), part: 'scope4' },
  suppressor: { name: L('소음기', 'Suppressor'), category: 'attachment', rarity: 'rare', stack: 1, desc: L('총구에 돌려 끼우는 소음기. 총소리가 가까이에만 들려 감염자가 덜 몰린다. 산탄총과 사냥총에는 맞지 않는다.', 'Screws onto the muzzle. Shots are only heard nearby, so fewer infected come. Does not fit the shotgun or hunting rifle.'), part: 'suppressor' },
  extMag: { name: L('대용량 탄창', 'Extended mag'), category: 'attachment', rarity: 'uncommon', stack: 1, desc: L('탄이 절반쯤 더 드는 긴 탄창. 무거워서 갈아 끼우는 데 조금 더 걸린다.', 'A long magazine that holds about half again as many rounds. Heavy, so swapping takes a little longer.'), part: 'extMag' },
  foregrip: { name: L('수직 손잡이', 'Foregrip'), category: 'attachment', rarity: 'uncommon', stack: 1, desc: L('총열 아래에 다는 손잡이. 이어 쏠 때 덜 튀고 덜 흩어진다.', 'A grip under the barrel. Less kick and less scatter in sustained fire.'), part: 'foregrip' },
  bikeHelmet: { name: L('오토바이 헬멧', 'Bike helmet'), category: 'armor', rarity: 'uncommon', stack: 1, desc: L('긁힌 자국이 많은 오토바이 헬멧. 없는 것보다 훨씬 낫다.', 'A badly scratched motorcycle helmet. Far better than nothing.'), equip: { slot: 'head', armor: 0.1 } },
  policeHelmet: { name: L('진압 헬멧', 'Riot helmet'), category: 'armor', rarity: 'rare', stack: 1, desc: L('얼굴 가리개가 달린 경찰 진압용 헬멧.', 'A police riot helmet with a face shield.'), equip: { slot: 'head', armor: 0.15 } },
  combatHelmet: { name: L('군용 방탄모', 'Combat helmet'), category: 'armor', rarity: 'rare', stack: 1, desc: L('위장 덮개를 씌운 군용 방탄모. 가장 단단한 투구다.', 'A military ballistic helmet with a camo cover. The toughest headgear.'), equip: { slot: 'head', armor: 0.2 } },
  schoolBag: { name: L('책가방', 'School bag'), category: 'special', rarity: 'uncommon', stack: 1, desc: L('끈을 새로 꿰맨 튼튼한 책가방. 메면 가방이 네 칸 는다.', 'A sturdy school bag with restitched straps. Wearing it adds four bag slots.'), equip: { slot: 'pack', slots: 4 } },
  // 9단계: 건물 안의 잠긴 문 열쇠. 문을 열면 자물쇠에 꽂아 둔 채 두므로 가방에서 빠진다(문은 열린 채로 남는다).
  bedroomKey: { name: L('안방 열쇠', 'Bedroom key'), category: 'special', rarity: 'rare', stack: 1, desc: L('분홍 실로 묶은 작은 열쇠. 남동쪽 단층집 안방 문 열쇠다.', 'A small key tied with pink thread. Opens the bedroom of the southeast bungalow.'), keep: true },
  storeroomKey: { name: L('편의점 창고 열쇠', 'Store stockroom key'), category: 'special', rarity: 'rare', stack: 1, desc: L('편의점 로고가 찍힌 플라스틱 꼬리표. "창고 — 직원 외 출입 금지".', 'A plastic tag with the convenience store logo. "Stockroom — staff only".'), keep: true },
  officeKey: { name: L('소장실 열쇠', 'Manager\'s office key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"소장실"이라고 적힌 금속 꼬리표가 달린 열쇠. 길 건너 사무실 것이다.', 'A key with a metal tag that reads "Manager\'s office". From the office across the road.'), keep: true },
  pharmacyKey: { name: L('약국 열쇠', 'Pharmacy key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"동네 약국 정문"이라고 매직으로 쓴 열쇠.', 'A key marked "Local pharmacy front door" in marker.'), keep: true },
  // ── 10단계: 새 지역의 보상. 모두 지금 있는 규칙(먹기·치료·장착·탄약·재료)으로 쓴다.
  jerky: { name: L('육포', 'Jerky'), category: 'food', rarity: 'common', stack: 5, desc: L('캠핑장 매점에서 팔던 진공 포장 육포. 짜서 목이 조금 마르다.', 'Vacuum-packed jerky from the campground shop. Salty, so a little thirsty.'), use: { hunger: 28, thirst: -4, stamina: 10, time: 1.2, verb: L('먹는', 'Eating') } },
  saline: { name: L('식염수', 'Saline'), category: 'medical', rarity: 'uncommon', stack: 3, desc: L('병원용 생리 식염수 한 팩. 상처를 씻고, 급하면 마셔서 버틴다.', 'A pack of hospital saline. Washes wounds; drink it in a pinch.'), use: { health: 14, cap: 75, thirst: 22, time: 2.2, verb: L('맞는', 'Using') } },
  painkillers: { name: L('진통제', 'Painkillers'), category: 'medical', rarity: 'uncommon', stack: 5, desc: L('알약 몇 알이 남은 처방 진통제. 통증을 눌러 숨을 돌리게 해 준다.', 'Prescription painkillers, a few pills left. Dulls the pain so you can catch your breath.'), use: { boost: 40, stamina: 40, time: 1.2, verb: L('삼키는', 'Swallowing') } },
  surgicalKit: { name: L('수술 도구 세트', 'Surgical kit'), category: 'medical', rarity: 'rare', stack: 1, desc: L('봉합사와 지혈대까지 든 응급 수술 세트. 깊은 상처도 꿰맬 수 있다.', 'An emergency surgical kit with sutures and a tourniquet. Stitches even deep wounds.'), use: { health: 85, time: 7, verb: L('꿰매는', 'Stitching') } },
  adrenaline: { name: L('아드레날린 주사기', 'Adrenaline shot'), category: 'medical', rarity: 'rare', stack: 2, desc: L('자가 주사형 주사기. 쓰러지기 직전에 몸을 다시 일으켜 세운다.', 'An auto-injector. Gets you back on your feet just before you drop.'), use: { health: 30, boost: 100, stamina: 100, time: 0.6, verb: L('찌르는', 'Injecting') } },
  axe: { name: L('손도끼', 'Hatchet'), category: 'weapon', rarity: 'uncommon', stack: 1, desc: L('장작을 패던 캠핑용 손도끼. 쇠지렛대보다 세게 내려찍지만 한 마리씩이다.', 'A camping hatchet for firewood. Chops harder than a crowbar, but one at a time.'), equip: { slot: 'weapon', weapon: 'axe' } },
  baton: { name: L('진압봉', 'Baton'), category: 'weapon', rarity: 'uncommon', stack: 1, desc: L('경찰 진압봉. 약하지만 빠르고 숨이 덜 차며, 맞은 것을 크게 비틀거리게 한다.', 'A police baton. Weak but fast and less tiring, and staggers what it hits.'), equip: { slot: 'weapon', weapon: 'baton' } },
  policeVest: { name: L('방탄조끼', 'Police vest'), category: 'armor', rarity: 'rare', stack: 1, desc: L('경찰용 방탄·방검 조끼. 물리고 할퀴는 것을 꽤 막아 준다.', 'A police bullet- and stab-proof vest. Blocks a fair amount of biting and clawing.'), equip: { slot: 'armor', armor: 0.4 } },
  combatVest: { name: L('군용 방탄복', 'Combat armor'), category: 'armor', rarity: 'rare', stack: 1, desc: L('판을 넣은 군용 방탄복. 무겁지만 가장 단단하다.', 'Military body armor with plates. Heavy, but the toughest.'), equip: { slot: 'armor', armor: 0.5 } },
  hazmatSuit: { name: L('화학 보호복', 'Hazmat suit'), category: 'armor', rarity: 'rare', stack: 1, desc: L('연구시설의 두꺼운 고무 보호복. 이빨이 잘 들어가지 않는다.', 'A thick rubber suit from the research lab. Teeth do not go through easily.'), equip: { slot: 'armor', armor: 0.35 } },
  fuelCan: { name: L('연료통', 'Fuel can'), category: 'material', rarity: 'uncommon', stack: 1, desc: L('휘발유 10L가 든 철제 연료통. 차 옆에서 T(휴대폰은 차량 버튼)로 차량 메뉴의 주유를 열어 붓는다. 쉘터 발전기에도 붓는다. 부으면 빈 통이 남는다.', 'A steel can with 10L of gasoline. Next to a car, press T (Vehicle button on phones) and pick Refuel in the vehicle menu. Also fuels the shelter generator. Leaves an empty can.'), fuel: 10 },
  cellKey: { name: L('유치장 열쇠', 'Holding cell key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"유치장 2호"라고 새긴 묵직한 열쇠. 남쪽 경찰서 것이다.', 'A heavy key engraved "Cell 2". From the police station to the south.'), keep: true },
  armoryKey: { name: L('무기고 열쇠', 'Armory key'), category: 'special', rarity: 'rare', stack: 1, desc: L('경찰서 무기 보관실 열쇠. 반장의 열쇠고리에 달려 있었다.', 'Key to the police station weapons room. It was on the sergeant\'s key ring.'), keep: true },
  dispensaryKey: { name: L('약제실 열쇠', 'Dispensary key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"약제실 — 수간호사"라고 적힌 꼬리표가 달린 열쇠. 북쪽 병원 것이다.', 'A key with a tag that reads "Dispensary — head nurse". From the hospital to the north.'), keep: true },
  stockKey: { name: L('마트 창고 열쇠', 'Supermarket stockroom key'), category: 'special', rarity: 'rare', stack: 1, desc: L('대형 마트 직원용 열쇠. 꼬리표에 "창고·하역장"이라고 적혀 있다.', 'A supermarket staff key. The tag reads "Stockroom · loading dock".'), keep: true },
  commandKey: { name: L('지휘실 열쇠', 'Command room key'), category: 'special', rarity: 'rare', stack: 1, desc: L('군용 끈에 매단 열쇠. "지휘통제실"이라고 적혀 있다.', 'A key on a military lanyard. It reads "Command and control".'), keep: true },
  armsKey: { name: L('군 무기고 열쇠', 'Military armory key'), category: 'special', rarity: 'rare', stack: 1, desc: L('탄약고 표지가 찍힌 두꺼운 열쇠. 군사시설 무기 보관실 것이다.', 'A thick key stamped with an ammo depot mark. For the military base weapons room.'), keep: true },
  labCard: { name: L('연구소 출입 카드', 'Lab access card'), category: 'special', rarity: 'rare', stack: 1, desc: L('"보관실 — 3등급 이상"이라고 찍힌 출입 카드. 군이 연구시설에서 거둬 온 것이다.', 'An access card stamped "Vault — level 3 and above". The army took it from the research lab.'), keep: true },
  controlCard: { name: L('통제실 카드', 'Control room card'), category: 'special', rarity: 'rare', stack: 1, desc: L('연구원 사진이 붙은 통제실 출입 카드. 모서리에 피가 말라붙어 있다.', 'A control room access card with a researcher\'s photo. Blood has dried on the corner.'), keep: true },
  // ── 11단계: 차. 빈 연료통은 주유소 주유기에서 다시 채운다. 자동차 배터리는 방전된 차에 갈아 끼운다(렌치가 있어야 한다).
  emptyCan: { name: L('빈 연료통', 'Empty fuel can'), category: 'material', rarity: 'common', stack: 1, desc: L('바닥에 휘발유 냄새만 남은 철제 연료통. 주유소 주유기 앞에서 F로 10L를 채울 수 있다.', 'A steel fuel can with only the smell of gasoline left. Press F at a gas station pump to fill 10L.') },
  carBattery: { name: L('자동차 배터리', 'Car battery'), category: 'material', rarity: 'uncommon', stack: 1, desc: L('아직 힘이 남은 12V 자동차 배터리. 방전된 차에 갈아 끼우면 시동이 걸린다. 렌치가 있어야 한다.', 'A 12V car battery with some charge left. Swap it into a dead car and the engine starts. Needs a wrench.') },
  patrolKey: { name: L('순찰차 열쇠', 'Patrol car key'), category: 'special', rarity: 'rare', stack: 1, desc: L('경찰서 로고가 찍힌 차 열쇠. 경찰서 앞 주차장의 순찰 SUV 것이다.', 'A car key with the police station logo. For the patrol SUV in the lot out front.'), keep: true },
  truckKey: { name: L('군용 픽업 열쇠', 'Military pickup key'), category: 'special', rarity: 'rare', stack: 1, desc: L('군번 줄에 매단 차 열쇠. 군사시설 연병장의 픽업트럭 것이다.', 'A car key on a dog tag chain. For the pickup truck on the military base parade ground.'), keep: true },
  // ── 16단계: 새 장소에서만 나오는 것. 등산 배낭은 20단계부터 멘다.
  tire: { name: L('타이어', 'Tire'), category: 'material', rarity: 'uncommon', stack: 2, desc: L('트레드가 살아 있는 새 타이어. 범퍼 철판 앞에 덧대면 부딪힐 때 충격을 먹는다.', 'A new tire with good tread. Fitted in front of a bumper plate, it absorbs impacts.') },
  bumper: { name: L('범퍼 철판', 'Bumper plate'), category: 'material', rarity: 'uncommon', stack: 2, desc: L('볼트 구멍을 뚫어 둔 두꺼운 철판. 타이어와 함께 차 앞에 덧대면 좀비를 더 세게 밀어낸다.', 'A thick steel plate with bolt holes drilled. Fitted to the front of a car with a tire, it shoves zombies harder.') },
  hose: { name: L('호스', 'Hose'), category: 'material', rarity: 'uncommon', stack: 3, desc: L('기름에 삭지 않는 고무호스. 빈 연료통이 있으면 버려진 차에서 연료를 뺀다. 빼는 데는 닳지 않는다.', 'A rubber hose that fuel does not rot. With an empty fuel can, siphons fuel from abandoned cars. Siphoning does not wear it out.') },
  nails: { name: L('못 상자', 'Box of nails'), category: 'material', rarity: 'uncommon', stack: 5, desc: L('녹슬지 않은 못이 가득한 상자. 쉘터 작업대에서 못 바리케이드와 가시 바리케이드를 만든다.', 'A box full of rust-free nails. Makes nail barricades and spike barricades at the shelter workbench.') },
  hinge: { name: L('경첩', 'Hinge'), category: 'material', rarity: 'uncommon', stack: 5, desc: L('무거운 문을 버티는 철제 경첩. 쉘터에 발전기를 놓을 때 틀에 단다.', 'A steel hinge that holds heavy doors. Goes on the frame when you place a generator at the shelter.') },
  hikingPack: { name: L('등산 배낭', 'Hiking backpack'), category: 'special', rarity: 'uncommon', stack: 1, desc: L('누군가 꾸려 두고 못 가져간 큰 배낭. 메면 가방이 여덟 칸 는다.', 'A big backpack someone packed and left behind. Wearing it adds eight bag slots.'), equip: { slot: 'pack', slots: 8 } },
  // 20단계: 군사시설 무기고에 하나 있고, 위험 5 지역에 다시 들어오는 보급에 이따금 섞인다.
  militaryPack: { name: L('군용 배낭', 'Military backpack'), category: 'special', rarity: 'rare', stack: 1, desc: L('철제 틀이 든 대형 군장. 메면 가방이 열두 칸 는다.', 'A large steel-framed rucksack. Wearing it adds twelve bag slots.'), equip: { slot: 'pack', slots: 12 } },
  partsKey: { name: L('부품 창고 열쇠', 'Parts storage key'), category: 'special', rarity: 'rare', stack: 1, desc: L('기름때 묻은 열쇠. 동부 산업 지대 자동차 정비소의 부품 창고 것이다.', 'A greasy key. For the parts storage at the auto shop in the eastern industrial zone.'), keep: true },
  // ── 17단계: 작업대에서 만드는 구조물. 건설 모드에서 세운다. 멀쩡한 것을 철거하면 다시 이 한 벌로 돌아온다.
  nailWall: { name: L('못 바리케이드', 'Nail barricade'), category: 'material', rarity: 'uncommon', stack: 3, desc: L('각목을 엇대고 못을 촘촘히 박은 벽 한 벌. 울타리보다 두 배 넘게 버틴다. 쉘터 마당에서 세운다.', 'A wall kit of crossed lumber studded with nails. Holds more than twice as long as a fence. Set up in the shelter yard.'), kit: true },
  spikeWall: { name: L('가시 바리케이드', 'Spike barricade'), category: 'material', rarity: 'uncommon', stack: 3, desc: L('못과 뾰족한 고철을 바깥으로 내민 벽 한 벌. 두드리는 좀비가 찔린다. 쉘터 마당에서 세운다.', 'A wall kit with nails and sharp scrap pointing out. Zombies that pound on it get stabbed. Set up in the shelter yard.'), kit: true },
  canLine: { name: L('깡통 경보 줄', 'Can alarm line'), category: 'material', rarity: 'common', stack: 5, desc: L('빈 깡통을 끈에 꿴 줄 한 벌. 좀비가 걸리면 요란하게 울린다. 쉘터 마당에서 친다.', 'A line of empty cans on a string. Rattles loudly when a zombie trips it. Strung in the shelter yard.'), kit: true },
  // ── 18단계: 텃밭에 심는 것과 거두는 것.
  seeds: { name: L('씨앗', 'Seeds'), category: 'material', rarity: 'uncommon', stack: 5, desc: L('봉투에 든 채소 씨앗. 쉘터 마당의 텃밭에 심으면 사흘 뒤 거둔다. 거둔 뒤에는 씨를 받아 저절로 다시 자란다.', 'Vegetable seeds in a packet. Plant them in the shelter yard garden and harvest three days later. After a harvest it reseeds and regrows by itself.') },
  veggies: { name: L('채소', 'Vegetables'), category: 'food', rarity: 'common', stack: 5, desc: L('쉘터 텃밭에서 거둔 무와 푸성귀. 흙만 털면 그 자리에서 먹을 수 있다.', 'Radishes and greens from the shelter garden. Shake off the dirt and eat them on the spot.'), use: { hunger: 22, thirst: 4, time: 1.2, verb: L('먹는', 'Eating') } },
  pantryKey: { name: L('급식 창고 열쇠', 'Pantry key'), category: 'special', rarity: 'rare', stack: 1, desc: L('"급식 창고"라고 적힌 나무 꼬리표가 달린 열쇠. 북쪽 초등학교 것이다.', 'A key with a wooden tag that reads "Cafeteria pantry". From the elementary school to the north.'), keep: true },
  // 39단계: 던지는 것.
  grenade: { name: L('수류탄', 'Grenade'), category: 'weapon', rarity: 'rare', stack: 3, desc: L('안전핀이 그대로인 군용 수류탄. 땅에 닿고 1초 뒤 터진다. 가까우면 나도 다친다.', 'A military grenade with the pin still in. Explodes 1 second after it lands. Up close it hurts you too.'), throw: 'grenade' },
  molotov: { name: L('화염병', 'Molotov'), category: 'weapon', rarity: 'uncommon', stack: 3, desc: L('휘발유를 채우고 천으로 막은 병. 깨진 자리가 8초 동안 불탄다. 길목에 던지면 무리가 지나며 탄다.', 'A bottle filled with gasoline and plugged with cloth. Where it breaks burns for 8 seconds. Thrown in a chokepoint, the horde burns passing through.'), throw: 'molotov' },
  alarm: { name: L('유인 알람', 'Decoy alarm'), category: 'weapon', rarity: 'uncommon', stack: 3, desc: L('건전지를 물린 알람시계. 떨어진 자리에서 9초 동안 울려, 나를 쫓던 감염자도 그쪽으로 달려간다.', 'An alarm clock wired to a battery. Rings for 9 seconds where it lands, and even infected chasing you run to it.'), throw: 'alarm' },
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
  food: L('식량', 'Food'), drink: L('음료', 'Drink'), medical: L('의료', 'Medical'), weapon: L('무기', 'Weapon'), ammo: L('탄약', 'Ammo'), armor: L('방어구', 'Armor'), attachment: L('부착물', 'Attachment'), material: L('재료', 'Material'), tool: L('도구', 'Tool'), special: L('특수', 'Special'),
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
