import type { ItemId, Stack } from './items';
import { L } from './lang';

/**
 * 뒤질 수 있는 곳(기획 문서 7장)과 구역별 보상표. three.js를 모르는 데이터다.
 * 그림은 art/loot.ts가, 뒤지는 규칙은 explore.ts가 맡는다.
 *
 * 2단계는 건물 안에 들어가지 않으므로(기획 3.3 "외부에서 상호작용 가능한 파밍 지점") 모두 건물
 * 바깥에 있다: 집 밖에 내놓은 냉장고, 현관 옆 수납함, 차 트렁크, 편의점 앞 냉동고, 창고 문 등.
 */
export type LootKind =
  | 'footlocker' | 'notice' | 'shedDoor' | 'fridge' | 'deckbox' | 'duffel' | 'military'
  | 'trunk' | 'vanDoors' | 'luggage' | 'freezer' | 'rack' | 'counter' | 'pallet' | 'toolbox'
  /** 쉘터를 지을 재료가 쌓인 곳(6단계): 판자 더미, 고철 더미. */
  | 'lumber' | 'scrapheap'
  /** 쓰러뜨린 좀비가 떨어뜨린 것(3단계). 판 중에 생겼다 주우면 사라진다. */
  | 'drop'
  /**
   * 건물 안의 가구(9단계): 서랍장, 옷장, 침대 옆 협탁, 주방 수납장, 약장·서류 캐비닛, 책상, 사물함, 진열대,
   * 음료 냉장고, 보급 상자, 공구 캐비닛, 책상 위 쪽지(읽을 거리).
   */
  | 'drawer' | 'wardrobe' | 'nightstand' | 'kitchenCab' | 'cabinet' | 'desk' | 'locker' | 'shelf' | 'cooler' | 'crate' | 'toolchest' | 'memo'
  /** 10단계: 총기 거치대(경찰서·군사시설), 약품장(병원·연구시설), 연료통 선반(주유소). */
  | 'gunrack' | 'medcab' | 'canrack';

export type TableId = 'shelter' | 'house' | 'kitchen' | 'car' | 'travel' | 'store' | 'storeBack' | 'tools' | 'shed' | 'military' | 'police' | 'survivor' | 'walker' | 'runner' | 'salvage'
  // 9단계: 건물 안. 주택(침실·욕실·거실), 약국(진열대·조제실), 편의점(음료·생활용품·창고), 창고(자재·공구실), 사무실(책상·소장실), 사물함.
  | 'bedroom' | 'bathroom' | 'living' | 'pharmacy' | 'dispensary' | 'cooler' | 'goods' | 'storeroom' | 'warehouse' | 'toolroom' | 'office' | 'officeBoss' | 'locker'
  // 10단계: 새 지역(기획 10단계 4장). 지역마다 핵심 보상이 다르고, 위험한 곳일수록 귀한 것이 나온다.
  | 'gasShop' | 'gasStock' | 'garage' | 'campsite' | 'campOffice' | 'campKitchen' | 'campStore'
  | 'market' | 'marketDrink' | 'marketCheckout' | 'marketCold' | 'marketStock'
  | 'policeDesk' | 'policeEvidence' | 'policeArmory' | 'policeCells'
  | 'hospitalEr' | 'hospitalWard' | 'hospitalPharmacy' | 'hospitalRare' | 'hospitalSupply'
  | 'barracks' | 'command' | 'militaryArms' | 'militaryAmmo' | 'militarySupply'
  | 'labLobby' | 'labOffice' | 'labLab' | 'labRare' | 'labVault' | 'labControl' | 'labDecon'
  | 'roadside' | 'farm' | 'armored'
  // 14단계 구역: 남서 농경지의 헛간(자재), 밭·과수원(먹을 것). 위험 2라 귀한 것은 넣지 않는다.
  | 'farmBarn' | 'farmField'
  // 14단계 동부 산업 지대: 물류 창고(목재·고철 많이), 야적장·고철 더미(고철·부품, 가끔 배터리·연료통).
  | 'indDepot' | 'indYard'
  // 14단계 서부 숲 외곽: 교회·구호품 상자(물·통조림), 구호 텐트·군 트럭(붕대·소독약·진통제). 귀한 것은 넣지 않는다.
  | 'churchAid' | 'reliefTent'
  // 14단계 북부 주거 외곽: 학교 급식실(먹을 것), 검문소에 남은 상자(식량·건전지, 가끔 권총탄). 귀한 것은 넣지 않는다.
  | 'schoolFood' | 'checkpoint'
  // 14단계 추락한 헬기: 월드에 한 곳뿐인 의무병 가방. 위험 4 미만 자리 가운데 여기에만 귀한 의료품을 둔다(설계 ③-1).
  | 'heliMedic'
  // 16단계 새 장소. 정비소(부품 창고·정비 공간), 물류 창고(선반·대량 자재), 학교(교실·양호실·급식 창고). 위험 3~4라 귀한 것은 넣지 않는다.
  | 'shopParts' | 'shopBay' | 'depotRack' | 'depotStock' | 'schoolClass' | 'schoolNurse' | 'schoolStock'
  // 20단계 보급 순환(restock.ts): 위험 3·4·5 지역의 바깥 자리가 다시 찰 때.
  | 'restock3' | 'restock4' | 'restock5';

export interface Note { title: string; body: string }

export interface Lootable {
  /** 고유 ID. 세이브와 업적이 이 값으로 가리킨다. */
  id: string;
  kind: LootKind;
  /** 안내에 보이는 이름. */
  name: string;
  /** 손이 닿는 상자(가운데·폭·깊이). 이 상자에서 INTERACT.reach 안에 서면 뒤질 수 있다. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** 손을 뻗는 쪽(바깥을 향한 방향, 라디안. 0 = 남쪽 +z, π/2 = 동쪽 +x). 그림의 방향도 이것으로 정한다. */
  face: number;
  /** true면 이 상자가 그대로 몸을 막는다(냉장고·궤짝). 바닥의 가방이나 차 트렁크처럼 이미 다른 것이 막는 곳은 false. */
  solid?: boolean;
  table?: TableId;
  /** 표와 상관없이 늘 들어 있는 것(쉘터 기본 보급, 열쇠). */
  guaranteed?: Stack[];
  /** 잠겨 있으면 이 아이템이 가방에 있어야 열린다. */
  locked?: ItemId;
  /** 읽을 거리(게시판 쪽지). 있으면 뒤지지 않고 읽는다. */
  note?: Note;
  /** 차 트렁크·뒷문: 그 차의 색 번호(PALETTE.car). 열린 문짝을 차와 같은 색으로 칠한다. */
  paint?: number;
  /** 도난 경보가 걸려 있다(16단계): 처음 손대면 경적이 이어 울려 건물 안팎의 좀비를 부른다(indoor.ts의 ring). */
  alarm?: boolean;
  /** 좀비가 떨어뜨린 것. 뒤진 곳 수에 세지 않고, 다 주우면 사라진다. */
  drop?: boolean;
  /** 플레이어가 가방에서 버린 더미(4단계). 손 닿는 곳을 고를 때 다른 것보다 뒤로 미룬다. */
  own?: boolean;
}

interface Entry { item: ItemId; weight: number; n: [number, number] }
interface Table { rolls: [number, number]; entries: Entry[] }

/**
 * 구역마다 나오는 것이 다르다(기획 3.1: 주택가는 식량·생활용품, 상업지구는 식량·물·공구).
 * 위험한 곳(물탱크 탑의 군용 상자)일수록 귀한 것이 나온다.
 */
export const TABLES: Record<TableId, Table> = {
  shelter: { rolls: [1, 2], entries: [{ item: 'water', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'planks', weight: 2, n: [2, 3] }, { item: 'cloth', weight: 2, n: [1, 2] }] },
  house: { rolls: [1, 3], entries: [{ item: 'canned', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 3, n: [1, 3] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'soda', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'knife', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 1, n: [3, 6] }] },
  kitchen: { rolls: [1, 3], entries: [{ item: 'canned', weight: 4, n: [1, 3] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'soda', weight: 2, n: [1, 2] }, { item: 'knife', weight: 2, n: [1, 1] }] },
  car: { rolls: [1, 2], entries: [{ item: 'water', weight: 2, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'scrap', weight: 3, n: [1, 3] }, { item: 'parts', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 1, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'jacket', weight: 1, n: [1, 1] }] },
  travel: { rolls: [2, 3], entries: [{ item: 'cloth', weight: 4, n: [1, 3] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'antiseptic', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'jacket', weight: 1, n: [1, 1] }, { item: 'bikeHelmet', weight: 1, n: [1, 1] }] },
  store: { rolls: [2, 3], entries: [{ item: 'canned', weight: 3, n: [1, 2] }, { item: 'soda', weight: 3, n: [1, 3] }, { item: 'water', weight: 3, n: [1, 3] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'bat', weight: 1, n: [1, 1] }] },
  storeBack: { rolls: [2, 3], entries: [{ item: 'planks', weight: 2, n: [2, 4] }, { item: 'scrap', weight: 2, n: [1, 3] }, { item: 'parts', weight: 1, n: [1, 2] }, { item: 'canned', weight: 2, n: [1, 2] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'bat', weight: 1, n: [1, 1] }] },
  tools: { rolls: [2, 3], entries: [{ item: 'scrap', weight: 3, n: [2, 4] }, { item: 'planks', weight: 2, n: [2, 3] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'wrench', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }] },
  // 8단계: 잠긴 공구 창고에는 사냥용 산탄총이 있을 수 있다(공사장 공구함은 그대로 tools).
  shed: { rolls: [2, 3], entries: [{ item: 'scrap', weight: 3, n: [2, 4] }, { item: 'planks', weight: 2, n: [2, 3] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'shotgun', weight: 2, n: [1, 1] }, { item: 'shells', weight: 3, n: [3, 6] }] },
  military: { rolls: [2, 3], entries: [{ item: 'medkit', weight: 2, n: [1, 1] }, { item: 'ration', weight: 2, n: [1, 2] }, { item: 'antiseptic', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 2, n: [2, 3] }, { item: 'canned', weight: 2, n: [2, 3] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 2] }, { item: 'rifle', weight: 2, n: [1, 1] }, { item: 'ammo556', weight: 3, n: [10, 20] }] },
  // 8단계: 동쪽 큰길 검문소의 경찰차. 권총은 늘 들어 있고(guaranteed) 9mm 탄이 많다. 산탄은 드물게.
  police: { rolls: [1, 2], entries: [{ item: 'ammo9', weight: 4, n: [8, 14] }, { item: 'shells', weight: 1, n: [2, 4] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'jacket', weight: 1, n: [1, 1] }, { item: 'extMag', weight: 1, n: [1, 1] }] },
  // 좀비가 지니고 다니던 것(3단계). 하나만 떨어뜨린다. 감염자는 먹을 것·천, 러너는 물·약.
  // 6단계: 감염자는 재료(목재·고철·부품)도 지닌다. 상자는 한 판에 한 번뿐이라, 다시 나타나는 좀비가 쉘터를 고칠 재료를 댄다.
  walker: { rolls: [1, 1], entries: [{ item: 'canned', weight: 2, n: [1, 1] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'scrap', weight: 3, n: [1, 2] }, { item: 'planks', weight: 3, n: [1, 2] }, { item: 'parts', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 1] }, { item: 'seeds', weight: 1, n: [1, 1] }] },
  runner: { rolls: [1, 1], entries: [{ item: 'water', weight: 3, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'antiseptic', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }] },
  // 재료 더미(6단계): 판자·고철·부품. 쉘터를 지을 첫 재료.
  salvage: { rolls: [2, 3], entries: [{ item: 'planks', weight: 3, n: [1, 3] }, { item: 'scrap', weight: 3, n: [1, 3] }, { item: 'parts', weight: 2, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }] },
  survivor: { rolls: [2, 3], entries: [{ item: 'ammo9', weight: 1, n: [2, 5] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'antiseptic', weight: 1, n: [1, 1] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 1, n: [1, 1] }] },
  // ── 9단계: 건물 안(기획 9단계 6. 아이템 배치). 주택은 식량·물·의료품·옷·식칼·생활용품, 편의점은 식량·음료·
  //    통조림·응급용품, 창고는 목재·고철·부품·공구, 사무실은 식량·물·소모품(문서는 읽을 거리로 둔다).
  bedroom: { rolls: [1, 3], entries: [{ item: 'cloth', weight: 4, n: [1, 3] }, { item: 'jacket', weight: 1, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'crackers', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 1, n: [2, 4] }, { item: 'schoolBag', weight: 1, n: [1, 1] }] },
  bathroom: { rolls: [1, 2], entries: [{ item: 'bandage', weight: 4, n: [1, 2] }, { item: 'antiseptic', weight: 3, n: [1, 1] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }] },
  living: { rolls: [1, 3], entries: [{ item: 'canned', weight: 2, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'knife', weight: 1, n: [1, 1] }] },
  pharmacy: { rolls: [2, 3], entries: [{ item: 'bandage', weight: 4, n: [1, 3] }, { item: 'antiseptic', weight: 3, n: [1, 2] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'crackers', weight: 1, n: [1, 2] }] },
  dispensary: { rolls: [2, 3], entries: [{ item: 'antiseptic', weight: 3, n: [1, 2] }, { item: 'medkit', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 3, n: [2, 3] }, { item: 'ration', weight: 1, n: [1, 1] }] },
  cooler: { rolls: [2, 3], entries: [{ item: 'water', weight: 4, n: [1, 3] }, { item: 'soda', weight: 4, n: [1, 3] }] },
  goods: { rolls: [2, 3], entries: [{ item: 'batteries', weight: 3, n: [1, 3] }, { item: 'tape', weight: 3, n: [1, 2] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'crackers', weight: 1, n: [1, 2] }] },
  storeroom: { rolls: [2, 3], entries: [{ item: 'canned', weight: 4, n: [2, 3] }, { item: 'water', weight: 3, n: [2, 3] }, { item: 'crackers', weight: 2, n: [1, 3] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'antiseptic', weight: 1, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }] },
  warehouse: { rolls: [2, 3], entries: [{ item: 'planks', weight: 4, n: [2, 4] }, { item: 'scrap', weight: 4, n: [2, 4] }, { item: 'parts', weight: 3, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 1, n: [1, 2] }] },
  toolroom: { rolls: [2, 3], entries: [{ item: 'parts', weight: 4, n: [1, 3] }, { item: 'scrap', weight: 2, n: [1, 3] }, { item: 'tape', weight: 3, n: [1, 2] }, { item: 'wrench', weight: 2, n: [1, 1] }, { item: 'crowbar', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 1, n: [1, 1] }] },
  office: { rolls: [1, 3], entries: [{ item: 'water', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'soda', weight: 3, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 1, n: [1, 1] }] },
  officeBoss: { rolls: [2, 3], entries: [{ item: 'ration', weight: 2, n: [1, 2] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 3, n: [4, 8] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }] },
  locker: { rolls: [1, 2], entries: [{ item: 'cloth', weight: 3, n: [1, 2] }, { item: 'jacket', weight: 1, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'crackers', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 1] }] },
  // ── 10단계. 주유소: 공구·부품이 핵심, 편의점에 먹을 것·물, 창고에 연료통(11단계부터 차에 붓는다).
  gasShop: { rolls: [2, 3], entries: [{ item: 'crackers', weight: 3, n: [1, 2] }, { item: 'soda', weight: 3, n: [1, 2] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'canned', weight: 2, n: [1, 1] }, { item: 'jerky', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'tape', weight: 1, n: [1, 1] }] },
  gasStock: { rolls: [2, 3], entries: [{ item: 'water', weight: 3, n: [2, 3] }, { item: 'canned', weight: 2, n: [1, 2] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'fuelCan', weight: 1, n: [1, 1] }, { item: 'scrap', weight: 2, n: [1, 3] }, { item: 'emptyCan', weight: 2, n: [1, 1] }] },
  garage: { rolls: [2, 4], entries: [{ item: 'parts', weight: 4, n: [1, 3] }, { item: 'scrap', weight: 3, n: [2, 4] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'wrench', weight: 2, n: [1, 1] }, { item: 'crowbar', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 2, n: [1, 1] }, { item: 'bikeHelmet', weight: 1, n: [1, 1] }] },
  // 캠핑장: 식량·생존 장비(천·건전지·손전등), 손도끼.
  campsite: { rolls: [1, 3], entries: [{ item: 'jerky', weight: 3, n: [1, 2] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'canned', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 3, n: [1, 3] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'bandage', weight: 1, n: [1, 1] }, { item: 'ammo762', weight: 1, n: [2, 4] }] },
  campOffice: { rolls: [1, 3], entries: [{ item: 'batteries', weight: 3, n: [1, 2] }, { item: 'flashlight', weight: 2, n: [1, 1] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }] },
  campKitchen: { rolls: [2, 3], entries: [{ item: 'canned', weight: 4, n: [1, 3] }, { item: 'jerky', weight: 3, n: [1, 2] }, { item: 'water', weight: 3, n: [1, 3] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'knife', weight: 1, n: [1, 1] }] },
  campStore: { rolls: [2, 3], entries: [{ item: 'axe', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 3, n: [2, 3] }, { item: 'planks', weight: 2, n: [2, 3] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'seeds', weight: 2, n: [1, 2] }, { item: 'ammo762', weight: 2, n: [3, 6] }] },
  // 대형 마트: 식량·식수가 가장 많다. 창고는 더 많고 더 위험하다.
  market: { rolls: [2, 4], entries: [{ item: 'canned', weight: 4, n: [1, 3] }, { item: 'crackers', weight: 3, n: [1, 3] }, { item: 'jerky', weight: 2, n: [1, 2] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 2] }] },
  marketDrink: { rolls: [2, 4], entries: [{ item: 'water', weight: 5, n: [2, 4] }, { item: 'soda', weight: 3, n: [1, 3] }] },
  marketCheckout: { rolls: [1, 2], entries: [{ item: 'batteries', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 2, n: [1, 1] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'painkillers', weight: 1, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }] },
  marketCold: { rolls: [1, 3], entries: [{ item: 'water', weight: 3, n: [1, 3] }, { item: 'soda', weight: 2, n: [1, 2] }, { item: 'canned', weight: 2, n: [1, 2] }] },
  marketStock: { rolls: [3, 4], entries: [{ item: 'canned', weight: 4, n: [2, 4] }, { item: 'water', weight: 4, n: [2, 4] }, { item: 'ration', weight: 2, n: [1, 2] }, { item: 'crackers', weight: 2, n: [2, 3] }, { item: 'tape', weight: 1, n: [1, 2] }, { item: 'wrench', weight: 1, n: [1, 1] }, { item: 'parts', weight: 1, n: [1, 2] }] },
  // 경찰서: 무기·방어 장비. 무기 보관실은 권총·산탄총·탄·방탄조끼, 사무실은 탄 조금과 진압봉.
  policeDesk: { rolls: [1, 3], entries: [{ item: 'ammo9', weight: 3, n: [3, 8] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'baton', weight: 1, n: [1, 1] }, { item: 'bandage', weight: 2, n: [1, 1] }, { item: 'soda', weight: 1, n: [1, 1] }] },
  policeEvidence: { rolls: [2, 3], entries: [{ item: 'knife', weight: 2, n: [1, 1] }, { item: 'bat', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 2, n: [4, 8] }, { item: 'shells', weight: 2, n: [2, 5] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'painkillers', weight: 1, n: [1, 2] }, { item: 'reflexSight', weight: 1, n: [1, 1] }, { item: 'smg', weight: 1, n: [1, 1] }] },
  policeArmory: { rolls: [2, 4], entries: [{ item: 'ammo9', weight: 4, n: [10, 20] }, { item: 'shells', weight: 3, n: [4, 8] }, { item: 'shotgun', weight: 1, n: [1, 1] }, { item: 'baton', weight: 1, n: [1, 1] }, { item: 'policeVest', weight: 1, n: [1, 1] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'reflexSight', weight: 2, n: [1, 1] }, { item: 'policeHelmet', weight: 1, n: [1, 1] }, { item: 'smg', weight: 1, n: [1, 1] }] },
  policeCells: { rolls: [1, 2], entries: [{ item: 'cloth', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 2, n: [1, 1] }, { item: 'ammo9', weight: 2, n: [2, 5] }, { item: 'bandage', weight: 1, n: [1, 1] }, { item: 'knife', weight: 1, n: [1, 1] }] },
  // 병원: 의료용품. 약제실·냉장고에 귀한 것(수술 도구·아드레날린).
  hospitalEr: { rolls: [2, 3], entries: [{ item: 'bandage', weight: 4, n: [1, 3] }, { item: 'saline', weight: 3, n: [1, 2] }, { item: 'antiseptic', weight: 3, n: [1, 2] }, { item: 'painkillers', weight: 2, n: [1, 2] }, { item: 'medkit', weight: 1, n: [1, 1] }] },
  hospitalWard: { rolls: [1, 3], entries: [{ item: 'saline', weight: 2, n: [1, 1] }, { item: 'painkillers', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 3, n: [1, 2] }, { item: 'cloth', weight: 3, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'crackers', weight: 1, n: [1, 1] }] },
  hospitalPharmacy: { rolls: [3, 4], entries: [{ item: 'antiseptic', weight: 3, n: [1, 3] }, { item: 'painkillers', weight: 3, n: [2, 3] }, { item: 'saline', weight: 3, n: [1, 3] }, { item: 'medkit', weight: 2, n: [1, 1] }, { item: 'bandage', weight: 2, n: [2, 4] }, { item: 'surgicalKit', weight: 1, n: [1, 1] }] },
  hospitalRare: { rolls: [1, 2], entries: [{ item: 'adrenaline', weight: 2, n: [1, 1] }, { item: 'surgicalKit', weight: 2, n: [1, 1] }, { item: 'saline', weight: 2, n: [1, 2] }] },
  hospitalSupply: { rolls: [2, 4], entries: [{ item: 'bandage', weight: 4, n: [2, 4] }, { item: 'saline', weight: 3, n: [1, 3] }, { item: 'antiseptic', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 2, n: [2, 3] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }] },
  // 군사시설: 고급 무기·탄약·방탄복·희귀 부품. 막사는 식량·소모품, 무기고에 소총과 탄.
  barracks: { rolls: [1, 3], entries: [{ item: 'ration', weight: 3, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'ammo556', weight: 2, n: [5, 10] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'knife', weight: 1, n: [1, 1] }, { item: 'ammo762', weight: 1, n: [4, 8] }] },
  command: { rolls: [1, 3], entries: [{ item: 'batteries', weight: 3, n: [2, 3] }, { item: 'flashlight', weight: 2, n: [1, 1] }, { item: 'ammo9', weight: 2, n: [6, 10] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'parts', weight: 2, n: [1, 2] }] },
  militaryArms: { rolls: [2, 3], entries: [{ item: 'grenade', weight: 2, n: [1, 2] }, { item: 'ammo556', weight: 4, n: [15, 30] }, { item: 'rifle', weight: 1, n: [1, 1] }, { item: 'shells', weight: 2, n: [6, 10] }, { item: 'combatVest', weight: 1, n: [1, 1] }, { item: 'pistol', weight: 1, n: [1, 1] }, { item: 'ammo762', weight: 3, n: [8, 14] }, { item: 'marksman', weight: 1, n: [1, 1] }, { item: 'scope4', weight: 1, n: [1, 1] }, { item: 'combatHelmet', weight: 1, n: [1, 1] }, { item: 'suppressor', weight: 1, n: [1, 1] }, { item: 'foregrip', weight: 1, n: [1, 1] }] },
  militaryAmmo: { rolls: [2, 4], entries: [{ item: 'ammo556', weight: 4, n: [10, 25] }, { item: 'ammo9', weight: 3, n: [10, 20] }, { item: 'shells', weight: 3, n: [5, 10] }, { item: 'ammo762', weight: 3, n: [6, 12] }] },
  militarySupply: { rolls: [2, 4], entries: [{ item: 'ration', weight: 4, n: [1, 3] }, { item: 'water', weight: 3, n: [2, 3] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'parts', weight: 3, n: [2, 3] }, { item: 'scrap', weight: 2, n: [2, 4] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'fuelCan', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 1, n: [1, 1] }] },
  // 연구시설: 희귀 부품·고급 의료품·특수 장비. 이야기는 읽을 거리(쪽지)로 둔다.
  labLobby: { rolls: [1, 2], entries: [{ item: 'batteries', weight: 3, n: [1, 2] }, { item: 'flashlight', weight: 2, n: [1, 1] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'ammo9', weight: 1, n: [3, 6] }] },
  labOffice: { rolls: [1, 3], entries: [{ item: 'batteries', weight: 3, n: [1, 3] }, { item: 'painkillers', weight: 2, n: [1, 2] }, { item: 'soda', weight: 2, n: [1, 1] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 1, n: [1, 1] }] },
  labLab: { rolls: [2, 3], entries: [{ item: 'antiseptic', weight: 3, n: [1, 2] }, { item: 'saline', weight: 2, n: [1, 2] }, { item: 'parts', weight: 3, n: [2, 3] }, { item: 'batteries', weight: 2, n: [2, 3] }, { item: 'adrenaline', weight: 1, n: [1, 1] }] },
  labRare: { rolls: [1, 2], entries: [{ item: 'adrenaline', weight: 3, n: [1, 2] }, { item: 'surgicalKit', weight: 1, n: [1, 1] }, { item: 'saline', weight: 2, n: [1, 2] }] },
  labVault: { rolls: [2, 3], entries: [{ item: 'adrenaline', weight: 3, n: [1, 2] }, { item: 'surgicalKit', weight: 2, n: [1, 1] }, { item: 'medkit', weight: 2, n: [1, 1] }, { item: 'parts', weight: 2, n: [3, 5] }, { item: 'ammo556', weight: 1, n: [10, 20] }] },
  labControl: { rolls: [1, 3], entries: [{ item: 'parts', weight: 3, n: [2, 4] }, { item: 'batteries', weight: 3, n: [2, 3] }, { item: 'flashlight', weight: 1, n: [1, 1] }, { item: 'tape', weight: 2, n: [1, 2] }] },
  labDecon: { rolls: [1, 2], entries: [{ item: 'hazmatSuit', weight: 1, n: [1, 1] }, { item: 'saline', weight: 2, n: [1, 1] }, { item: 'antiseptic', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }] },
  // 바깥: 국도의 버려진 차, 농가, 방호복 감염자가 떨어뜨리는 것.
  roadside: { rolls: [1, 2], entries: [{ item: 'water', weight: 2, n: [1, 1] }, { item: 'scrap', weight: 3, n: [1, 3] }, { item: 'parts', weight: 2, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'fuelCan', weight: 1, n: [1, 1] }, { item: 'emptyCan', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 1, n: [1, 1] }] },
  farm: { rolls: [1, 3], entries: [{ item: 'canned', weight: 3, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'planks', weight: 3, n: [2, 3] }, { item: 'axe', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'shells', weight: 1, n: [2, 4] }, { item: 'emptyCan', weight: 1, n: [1, 1] }, { item: 'seeds', weight: 3, n: [1, 2] }, { item: 'ammo762', weight: 1, n: [2, 4] }] },
  // 14단계 구역(남서 농경지)
  farmBarn: { rolls: [2, 3], entries: [{ item: 'planks', weight: 4, n: [2, 4] }, { item: 'scrap', weight: 3, n: [1, 3] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'wrench', weight: 1, n: [1, 1] }, { item: 'emptyCan', weight: 1, n: [1, 1] }, { item: 'seeds', weight: 2, n: [1, 2] }] },
  farmField: { rolls: [1, 3], entries: [{ item: 'canned', weight: 3, n: [1, 2] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'jerky', weight: 2, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'seeds', weight: 3, n: [1, 2] }] },
  indDepot: { rolls: [2, 3], entries: [{ item: 'planks', weight: 4, n: [2, 4] }, { item: 'scrap', weight: 3, n: [2, 3] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 1, n: [1, 2] }, { item: 'emptyCan', weight: 1, n: [1, 1] }] },
  indYard: { rolls: [2, 3], entries: [{ item: 'scrap', weight: 4, n: [2, 4] }, { item: 'parts', weight: 3, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'wrench', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 1, n: [1, 1] }, { item: 'fuelCan', weight: 1, n: [1, 1] }] },
  churchAid: { rolls: [2, 3], entries: [{ item: 'water', weight: 4, n: [1, 3] }, { item: 'canned', weight: 4, n: [1, 2] }, { item: 'crackers', weight: 2, n: [1, 2] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 1, n: [1, 1] }, { item: 'seeds', weight: 1, n: [1, 1] }] },
  reliefTent: { rolls: [1, 3], entries: [{ item: 'bandage', weight: 4, n: [1, 2] }, { item: 'antiseptic', weight: 2, n: [1, 1] }, { item: 'painkillers', weight: 2, n: [1, 2] }, { item: 'saline', weight: 1, n: [1, 1] }, { item: 'water', weight: 2, n: [1, 2] }, { item: 'cloth', weight: 2, n: [1, 2] }] },
  schoolFood: { rolls: [2, 3], entries: [{ item: 'canned', weight: 4, n: [1, 3] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'soda', weight: 2, n: [1, 2] }, { item: 'knife', weight: 1, n: [1, 1] }, { item: 'cloth', weight: 1, n: [1, 2] }] },
  checkpoint: { rolls: [2, 3], entries: [{ item: 'ration', weight: 3, n: [1, 1] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'batteries', weight: 2, n: [1, 2] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 1, n: [4, 8] }, { item: 'flashlight', weight: 1, n: [1, 1] }] },
  heliMedic: { rolls: [2, 3], entries: [{ item: 'medkit', weight: 2, n: [1, 1] }, { item: 'surgicalKit', weight: 1, n: [1, 1] }, { item: 'adrenaline', weight: 1, n: [1, 1] }, { item: 'saline', weight: 3, n: [1, 2] }, { item: 'painkillers', weight: 3, n: [1, 2] }, { item: 'bandage', weight: 3, n: [1, 2] }] },
  // ── 16단계. 타이어·범퍼 철판·호스는 정비소에만, 못·경첩은 물류 창고에만 나온다(시험이 확인한다).
  shopParts: { rolls: [2, 3], entries: [{ item: 'tire', weight: 3, n: [1, 1] }, { item: 'bumper', weight: 3, n: [1, 1] }, { item: 'hose', weight: 3, n: [1, 1] }, { item: 'parts', weight: 3, n: [1, 3] }, { item: 'carBattery', weight: 2, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 2] }] },
  shopBay: { rolls: [2, 3], entries: [{ item: 'parts', weight: 4, n: [1, 3] }, { item: 'scrap', weight: 3, n: [2, 4] }, { item: 'wrench', weight: 1, n: [1, 1] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'hose', weight: 1, n: [1, 1] }, { item: 'carBattery', weight: 1, n: [1, 1] }, { item: 'emptyCan', weight: 1, n: [1, 1] }, { item: 'bikeHelmet', weight: 1, n: [1, 1] }] },
  depotRack: { rolls: [2, 3], entries: [{ item: 'nails', weight: 4, n: [1, 2] }, { item: 'hinge', weight: 3, n: [1, 2] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'planks', weight: 2, n: [2, 3] }, { item: 'cloth', weight: 1, n: [1, 3] }] },
  depotStock: { rolls: [2, 3], entries: [{ item: 'planks', weight: 4, n: [3, 5] }, { item: 'scrap', weight: 4, n: [3, 5] }, { item: 'nails', weight: 2, n: [1, 2] }, { item: 'hinge', weight: 1, n: [1, 1] }] },
  schoolClass: { rolls: [1, 2], entries: [{ item: 'cloth', weight: 3, n: [1, 3] }, { item: 'crackers', weight: 3, n: [1, 2] }, { item: 'water', weight: 2, n: [1, 1] }, { item: 'tape', weight: 2, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 2] }, { item: 'bat', weight: 1, n: [1, 1] }, { item: 'schoolBag', weight: 2, n: [1, 1] }] },
  schoolNurse: { rolls: [2, 3], entries: [{ item: 'bandage', weight: 4, n: [1, 3] }, { item: 'antiseptic', weight: 3, n: [1, 2] }, { item: 'painkillers', weight: 3, n: [1, 2] }, { item: 'saline', weight: 2, n: [1, 1] }] },
  schoolStock: { rolls: [2, 3], entries: [{ item: 'canned', weight: 4, n: [2, 4] }, { item: 'water', weight: 4, n: [2, 4] }, { item: 'crackers', weight: 3, n: [2, 3] }, { item: 'ration', weight: 1, n: [1, 1] }] },
  // ── 20단계 보급 순환. 월드에 처음 있는 것만으로는 모자라는 재료(목재·천·테이프·못)를 앞세운다. 귀한 것은 위험 4부터.
  restock3: { rolls: [2, 3], entries: [{ item: 'planks', weight: 5, n: [3, 5] }, { item: 'cloth', weight: 2, n: [2, 3] }, { item: 'nails', weight: 2, n: [1, 1] }, { item: 'tape', weight: 1, n: [1, 1] }, { item: 'scrap', weight: 2, n: [1, 3] }, { item: 'parts', weight: 2, n: [1, 2] }, { item: 'canned', weight: 2, n: [1, 2] }, { item: 'water', weight: 3, n: [1, 2] }, { item: 'bandage', weight: 1, n: [1, 1] }, { item: 'batteries', weight: 1, n: [1, 1] }, { item: 'ammo9', weight: 1, n: [3, 6] }] },
  restock4: { rolls: [2, 2], entries: [{ item: 'cloth', weight: 3, n: [2, 4] }, { item: 'tape', weight: 2, n: [1, 2] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'antiseptic', weight: 3, n: [1, 1] }, { item: 'painkillers', weight: 2, n: [1, 2] }, { item: 'saline', weight: 2, n: [1, 1] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'medkit', weight: 1, n: [1, 1] }] },
  restock5: { rolls: [2, 3], entries: [{ item: 'ammo556', weight: 3, n: [6, 12] }, { item: 'ammo9', weight: 3, n: [6, 12] }, { item: 'shells', weight: 2, n: [3, 6] }, { item: 'tape', weight: 3, n: [1, 2] }, { item: 'ration', weight: 2, n: [1, 2] }, { item: 'medkit', weight: 1, n: [1, 1] }, { item: 'militaryPack', weight: 1, n: [1, 1] }, { item: 'ammo762', weight: 2, n: [4, 8] }, { item: 'scope4', weight: 1, n: [1, 1] }, { item: 'combatHelmet', weight: 1, n: [1, 1] }, { item: 'suppressor', weight: 1, n: [1, 1] }, { item: 'extMag', weight: 1, n: [1, 1] }] },
  armored: { rolls: [1, 1], entries: [{ item: 'ammo9', weight: 3, n: [3, 6] }, { item: 'ammo556', weight: 2, n: [4, 8] }, { item: 'shells', weight: 2, n: [2, 4] }, { item: 'bandage', weight: 2, n: [1, 2] }, { item: 'ration', weight: 1, n: [1, 1] }, { item: 'policeVest', weight: 1, n: [1, 1] }, { item: 'ammo762', weight: 1, n: [2, 4] }] },
};

const EAST = Math.PI / 2, WEST = -Math.PI / 2, SOUTH = 0;

/** 월드의 뒤질 곳. 좌표는 world.ts와 같은 기준(x 동쪽, z 남쪽, m). */
export const LOOTABLES: Lootable[] = [
  // ── 쉘터 마당: 처음 손에 쥐는 보급과, 다음 갈 곳을 알려 주는 쪽지
  { id: 'shelter-locker', kind: 'footlocker', name: L('쉘터 보급 궤짝', 'Shelter supply locker'), x: -26.6, z: 36.2, w: 1.1, d: 0.6, face: SOUTH, solid: true, table: 'shelter', guaranteed: [{ item: 'water', n: 2 }, { item: 'bandage', n: 1 }] },
  {
    id: 'shelter-notice', kind: 'notice', name: L('쉘터 게시판', 'Shelter notice board'), x: -33.4, z: 35.6, w: 0.7, d: 0.25, face: SOUTH, solid: true,
    note: { title: L('게시판에 꽂힌 쪽지', 'A note pinned to the board'), body: L('남동쪽 집 뒤 공구 창고는 잠가 뒀다. 열쇠는 북동쪽 편의점 계산대 밑에 두고 왔다.\n밤에는 불을 끄고, 문은 두 번 잠글 것.\n— 먼저 떠난 사람', 'I locked the tool shed behind the southeast house. I left the key under the counter of the convenience store to the northeast.\nLights off at night, and lock the door twice.\n— Someone who left first') },
  },
  { id: 'yard-shed', kind: 'shedDoor', name: L('마당 창고', 'Yard shed'), x: -34.2, z: 23.85, w: 1.2, d: 0.5, face: SOUTH, table: 'shelter' },
  // 바리케이드를 치려고 모아 둔 판자(6단계). 처음 울타리 한두 칸은 여기서 나온다.
  { id: 'yard-lumber', kind: 'lumber', name: L('마당의 판자 더미', 'Yard lumber pile'), x: -18.6, z: 34.6, w: 1.6, d: 0.7, face: SOUTH, table: 'salvage', guaranteed: [{ item: 'planks', n: 4 }] },
  // ── 북서 주택가: 생활용품, 무너진 담 옆에 쓰러진 사람의 짐, 탑 아래 군용 상자
  { id: 'nw-fridge', kind: 'fridge', name: L('버려진 냉장고', 'Abandoned fridge'), x: -13.9, z: -15.6, w: 0.8, d: 0.75, face: EAST, solid: true, table: 'kitchen' },
  { id: 'nw-deckbox', kind: 'deckbox', name: L('현관 옆 수납함', 'Deck box by the door'), x: -32.5, z: -14, w: 0.6, d: 1.2, face: EAST, solid: true, table: 'house' },
  { id: 'nw-duffel', kind: 'duffel', name: L('쓰러진 사람의 배낭', 'Backpack of the fallen'), x: -28.6, z: -12.3, w: 0.8, d: 0.5, face: SOUTH, table: 'survivor' },
  { id: 'tower-crate', kind: 'military', name: L('군용 보급 상자', 'Military supply crate'), x: -31.1, z: -31.6, w: 1.2, d: 0.8, face: EAST, solid: true, table: 'military' },
  // ── 큰길: 버려진 차와 피난 버스의 짐
  { id: 'crash-trunk', kind: 'trunk', name: L('사고 차 트렁크', 'Crashed car trunk'), x: 6.75, z: -6, w: 0.6, d: 1.8, face: WEST, table: 'car', paint: 4 },
  { id: 'south-trunk', kind: 'trunk', name: L('세워 둔 차 트렁크', 'Parked car trunk'), x: 2.2, z: 17.45, w: 1.8, d: 0.6, face: SOUTH, table: 'car', paint: 3 },
  { id: 'van-doors', kind: 'vanDoors', name: L('승합차 뒷문', 'Van rear doors'), x: 11.1, z: -2, w: 0.6, d: 2, face: WEST, table: 'car', paint: 0 },
  { id: 'bus-luggage', kind: 'luggage', name: L('버스 옆 여행 가방', 'Suitcase by the bus'), x: 1.1, z: -21.8, w: 0.9, d: 0.6, face: EAST, table: 'travel' },
  // 8단계: 동쪽 검문소 너머에 버려진 경찰차(공사장 좀비 출현 지점 옆이라 위험하다).
  { id: 'police-trunk', kind: 'trunk', name: L('경찰차 트렁크', 'Police car trunk'), x: 38.55, z: -2.2, w: 0.6, d: 1.8, face: WEST, table: 'police', paint: 5, guaranteed: [{ item: 'pistol', n: 1 }, { item: 'ammo9', n: 6 }] },
  { id: 'site-toolbox', kind: 'toolbox', name: L('공사장 공구함', 'Construction site toolbox'), x: 30.8, z: 3.6, w: 0.7, d: 0.4, face: SOUTH, table: 'tools' },
  // 재료(6단계): 공사장의 판자 더미, 사고 난 차에서 떨어져 나온 고철, 편의점 뒤 고철 더미.
  { id: 'site-lumber', kind: 'lumber', name: L('공사장 판자 더미', 'Construction site lumber pile'), x: 34.6, z: 10.6, w: 1.6, d: 0.7, face: SOUTH, table: 'salvage', guaranteed: [{ item: 'planks', n: 3 }] },
  { id: 'crash-scrap', kind: 'scrapheap', name: L('사고 차 잔해', 'Car crash wreckage'), x: -11.4, z: 3.6, w: 1.2, d: 0.8, face: SOUTH, table: 'salvage', guaranteed: [{ item: 'scrap', n: 3 }] },
  // ── 북동 상가: 식량과 물. 계산대 밑 열쇠는 9단계부터 편의점 안 계산대에 있다(interiors.ts, ID 'store-counter' 그대로).
  { id: 'store-freezer', kind: 'freezer', name: L('가게 앞 냉동고', 'Freezer outside the store'), x: 31.8, z: -30.7, w: 1.6, d: 0.8, face: SOUTH, solid: true, table: 'store' },
  { id: 'store-rack', kind: 'rack', name: L('쓰러진 진열대', 'Toppled shelf'), x: 20.8, z: -30.8, w: 1.8, d: 0.55, face: SOUTH, solid: true, table: 'store' },
  { id: 'store-pallet', kind: 'pallet', name: L('뒷마당 짐 더미', 'Backyard cargo pile'), x: 37.6, z: -34, w: 1.3, d: 1.2, face: EAST, table: 'storeBack' },
  { id: 'store-scrap', kind: 'scrapheap', name: L('쓰레기통 옆 고철 더미', 'Scrap pile by the dumpster'), x: 35.4, z: -28.4, w: 1.2, d: 0.8, face: SOUTH, table: 'salvage', guaranteed: [{ item: 'scrap', n: 2 }, { item: 'parts', n: 1 }] },
  // ── 남동 주택가: 잠긴 공구 창고(열쇠는 편의점에)
  { id: 'se-fridge', kind: 'fridge', name: L('마당의 냉장고', 'Fridge in the yard'), x: 23.4, z: 22.3, w: 0.75, d: 0.8, face: EAST, solid: true, table: 'kitchen' },
  { id: 'se-deckbox', kind: 'deckbox', name: L('현관 앞 수납함', 'Deck box at the door'), x: 35.4, z: 24.2, w: 1.2, d: 0.6, face: SOUTH, solid: true, table: 'house' },
  { id: 'se-shed', kind: 'shedDoor', name: L('공구 창고', 'Tool shed'), x: 38.7, z: 36, w: 1.2, d: 0.5, face: SOUTH, table: 'shed', locked: 'shedKey', guaranteed: [{ item: 'wrench', n: 1 }] },
  { id: 'tree-duffel', kind: 'duffel', name: L('나무 밑 배낭', 'Backpack under the tree'), x: 11.6, z: 33.3, w: 0.8, d: 0.5, face: SOUTH, table: 'survivor' },
];

/** 바깥에서 뒤질 수 있는(읽을 거리가 아닌) 곳의 수. 건물 안까지 센 수는 interiors.ts의 SEARCHABLE_ALL. */
export const SEARCHABLE = LOOTABLES.filter(l => !l.note).length;

/**
 * 상자 하나의 내용물을 굴린다. 같은 판(seed)에서는 같은 상자가 늘 같은 것을 준다(기획 7.2:
 * 재현 가능한 시드). 같은 아이템이 두 번 나오면 한 묶음으로 합친다.
 */
export function rollLoot(l: Lootable, rand: () => number): Stack[] {
  const out: Stack[] = (l.guaranteed ?? []).map(s => ({ ...s }));
  if (l.table) rollTable(l.table, rand, out);
  return out;
}

/** 표 하나를 굴려 out에 더한다(같은 아이템은 한 묶음으로). 좀비가 떨어뜨리는 것도 이것으로 굴린다. */
export function rollTable(id: TableId, rand: () => number, out: Stack[] = []): Stack[] {
  const table = TABLES[id];
  const [lo, hi] = table.rolls;
  const rolls = lo + Math.floor(rand() * (hi - lo + 1));
  const total = table.entries.reduce((sum, e) => sum + e.weight, 0);
  for (let i = 0; i < rolls; i++) {
    let pick = rand() * total;
    const e = table.entries.find(en => (pick -= en.weight) < 0) ?? table.entries[table.entries.length - 1];
    const n = e.n[0] + Math.floor(rand() * (e.n[1] - e.n[0] + 1));
    const same = out.find(s => s.item === e.item);
    if (same) same.n += n; else out.push({ item: e.item, n });
  }
  return out;
}

/** 문자열을 32비트 수로(상자마다 다른 난수 시작점). */
export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
