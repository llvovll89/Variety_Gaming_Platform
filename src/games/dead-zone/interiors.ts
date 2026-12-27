import type { ItemId } from './items';
import { LOOTABLES, type Lootable } from './loot';
import { REGION_DEFS } from './regionBuildings';
import { DISTRICT_DEFS } from './districtBuildings';
import { HOME_DEFS } from './homeBuildings';
import { SHELTER_DEF } from './shelterHome';
import { REGION_LOOTABLES } from './regionWorld';
import { DISTRICT_LOOTABLES } from './districtWorld';
import type { Solid } from './world';
import { L } from './lang';
import { EAST, F, HOUSE_DOOR_INSET, L as lootAt, memo, NORTH, origin, SOUTH, WALL, WEST, type BuildingDef, type BuildingId, type DoorDef, type PlaceInfo, type RoomDef, type WallLine } from './interiorKit';

export { WALL } from './interiorKit';
export type { BuildingDef, BuildingId, DoorDef, DoorKind, DoorState, FloorKind, FurnDef, FurnKind, Lamp, Opening, PlaceInfo, RoomDef, WallLine, WindowLook, ZombieSpot } from './interiorKit';

/**
 * 들어갈 수 있는 건물(9단계)의 데이터. three.js를 모르는 순수 데이터라 node로 시험한다.
 *
 * 실내는 바깥 맵과 겹치지 않는 먼 자리(x 600 둘레)에 건물마다 따로 놓는다. 그래서 뒤지기(explore.ts)·좀비
 * (horde.ts)·충돌(engine.ts)·길찾기(nav.ts)를 그대로 쓰고, 화면은 들어간 건물 하나만 짓는다(카메라가 닿는 거리
 * 220m보다 멀어 바깥에서는 보이지 않는다). 모양·짓는 도구는 interiorKit.ts, 10단계 새 지역의 일곱 채는
 * regionBuildings.ts, 16단계 구역의 세 채는 districtBuildings.ts, 22단계 집·교회·헛간은 homeBuildings.ts에 있다(같은 모양으로 여기 목록 끝에 더한다).
 */

const TOWN_DEFS: BuildingDef[] = [
  // ── 남동쪽 단층집(18, 20): 현관·거실·주방·안방·욕실. 따뜻한 백열등, 살다 떠난 집.
  {
    id: 'house', name: L('단층 주택', 'Bungalow'), ...origin(0), w: 10, d: 8,
    door: { x: 18, z: 24.02, stand: { x: 18, z: 25.05 } }, entry: { x: 0, z: 3.15 },
    // 작은 창 몇 개로만 볕이 든다: 창가만 환하고 방 안쪽은 어둑하다. 밤에는 누런 전등만 남는다.
    mood: { lamp: '#ffcf8a', window: '#dfe6d8', dark: 0.55, day: { deep: 0.5, beam: 0.95, moon: 1.4, sun: '#f6ecd2' } }, echo: 1, leak: 0.55,
    art: { exterior: { y: 0.45, w: 1.0, h: 2.1, color: '#5a3a2c', inset: HOUSE_DOOR_INSET }, papers: 7, debris: 4, litter: ['can', 'debris'] },
    rooms: [
      { id: 'entry', name: L('현관', 'Entryway'), rects: [[-1.2, 2.7, 1.2, 4]], floor: 'tile', paint: '#a8a08c', zone: true },
      { id: 'bed', name: L('안방', 'Master bedroom'), rects: [[-5, -4, -0.5, 0]], floor: 'wood', paint: '#8f9a92', lamps: [{ x: -2.75, z: -2, kind: 'bulb' }] },
      { id: 'kitchen', name: L('주방', 'Kitchen'), rects: [[-0.5, -4, 5, 0]], floor: 'tile', paint: '#b3ab95', lamps: [{ x: 2.3, z: -2, kind: 'bulb', broken: true }] },
      { id: 'bath', name: L('욕실', 'Bathroom'), rects: [[-5, 0, -2.5, 4]], floor: 'tile', paint: '#9fb0ad' },
      { id: 'living', name: L('거실', 'Living room'), rects: [[-2.5, 0, 5, 4]], floor: 'wood', paint: '#a8a08c', lamps: [{ x: 1.2, z: 2, kind: 'bulb' }] },
    ],
    walls: [
      { x0: -5, z0: -4, x1: 5, z1: -4, open: [{ at: -2.75, w: 1.1, window: 'glass' }, { at: 2.6, w: 1.1, window: 'broken' }] },
      { x0: -5, z0: 4, x1: 5, z1: 4, open: [{ at: 0, w: 1.1, door: 'house-front' }, { at: 3.2, w: 1.1, window: 'boarded' }] },
      { x0: -5, z0: -4, x1: -5, z1: 4, open: [{ at: -2, w: 1.1, window: 'glass' }, { at: 2.4, w: 0.7, window: 'boarded' }] },
      { x0: 5, z0: -4, x1: 5, z1: 4, open: [{ at: -2.2, w: 1.1, window: 'broken' }, { at: 2.2, w: 1.1, window: 'glass' }] },
      { x0: -5, z0: 0, x1: -0.5, z1: 0, open: [{ at: -1.5, w: 1.0, door: 'house-bed' }] },
      { x0: -0.5, z0: 0, x1: 5, z1: 0, open: [{ at: 2.75, w: 2.6 }] },
      { x0: -2.5, z0: 0, x1: -2.5, z1: 4, open: [{ at: 2.0, w: 1.0, door: 'house-bath' }] },
      { x0: -0.5, z0: -4, x1: -0.5, z1: 0 },
    ],
    doors: [
      { id: 'house-front', name: L('현관문', 'Front door'), x: 0, z: 4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 90 },
      { id: 'house-bed', name: L('안방 문', 'Bedroom door'), x: -1.5, z: 0, axis: 'x', w: 1.0, kind: 'locked', key: 'bedroomKey', start: 'locked', hp: 70 },
      { id: 'house-bath', name: L('욕실 문', 'Bathroom door'), x: -2.5, z: 2.0, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
    ],
    furniture: [
      F('bed', -3.0, -2.85, 1.6, 2.2, SOUTH), F('rug', -3.0, -1.15, 1.8, 1.0, SOUTH, { solid: false }),
      F('sink', 1.25, -3.62, 1.2, 0.6), F('stove', 2.25, -3.62, 0.8, 0.6), F('counterRun', 3.15, -3.62, 1.0, 0.6),
      // 식탁 둘레: 거실에서 주방으로 들어오는 아치 앞(z −1.15 ~ 0)은 비워 둔다(의자가 막으면 주방에 못 들어간다).
      F('diningTable', 2.4, -1.6, 1.4, 0.9), F('chair', 1.3, -1.6, 0.45, 0.45, EAST), F('chair', 2.4, -2.35, 0.45, 0.45, SOUTH),
      // 넘어진 의자는 거실 가운데(현관에서 주방 아치로 가는 길은 넉넉히 남긴다).
      F('chairDown', 1.0, 1.5, 0.8, 0.5, EAST),
      F('sofa', 4.45, 2.2, 0.9, 2.0, WEST), F('coffeeTable', 3.2, 2.2, 0.6, 1.1, WEST), F('tvStand', 0.4, 0.33, 1.3, 0.45, SOUTH),
      F('rug', 1.9, 2.1, 2.2, 1.4, SOUTH, { solid: false, v: 1 }), F('shoeRack', 1.35, 3.75, 0.8, 0.32, NORTH), F('plant', 4.5, 3.55, 0.45, 0.45),
      F('bathtub', -3.9, 3.5, 1.8, 0.75, NORTH), F('toilet', -4.55, 0.5, 0.45, 0.6, SOUTH),
    ],
    loot: [
      lootAt('house-wardrobe', 'wardrobe', L('옷장', 'Wardrobe'), -4.6, -0.85, 0.6, 1.3, EAST, 'bedroom'),
      // 협탁은 침대 동쪽(서랍장과의 사이로 손이 닿는다). 서쪽 벽 쪽은 옷장과 침대 사이가 좁아 사람이 못 들어간다.
      lootAt('house-nightstand', 'nightstand', L('침대 옆 협탁', 'Bedside table'), -1.9, -3.55, 0.45, 0.45, SOUTH, 'bedroom', { guaranteed: [{ item: 'storeroomKey', n: 1 }] }),
      lootAt('house-drawer', 'drawer', L('안방 서랍장', 'Bedroom dresser'), -0.85, -2.7, 0.5, 1.1, WEST, 'bedroom'),
      lootAt('house-kcab', 'kitchenCab', L('주방 서랍', 'Kitchen drawer'), 0.15, -3.62, 1.0, 0.6, SOUTH, 'kitchen', { guaranteed: [{ item: 'bedroomKey', n: 1 }] }),
      lootAt('house-fridge', 'fridge', L('주방 냉장고', 'Kitchen fridge'), 4.3, -3.55, 0.8, 0.75, SOUTH, 'kitchen'),
      lootAt('house-cabinet', 'drawer', L('거실 장식장', 'Living room cabinet'), -2.17, 3.3, 0.45, 1.0, EAST, 'living', { guaranteed: [{ item: 'schoolBag', n: 1 }] }),
      lootAt('house-bathcab', 'cabinet', L('욕실 수납장', 'Bathroom cabinet'), -3.4, 0.27, 0.8, 0.35, SOUTH, 'bathroom'),
      memo('house-memo', L('식탁 위 쪽지', 'Note on the table'), 2.6, -1.6, { title: L('식탁 위 쪽지', 'Note on the table'), body: L('여보, 편의점 야간 근무 다녀올게요.\n편의점 창고 열쇠는 안방 협탁 서랍에, 안방 열쇠는 주방 서랍에 넣어 뒀어요.\n문 꼭 잠그고 있어요. 금방 올게요.', 'Honey, I\'m off to the night shift at the convenience store.\nThe store stockroom key is in the bedside table, and the bedroom key is in the kitchen drawer.\nKeep the door locked. I\'ll be back soon.') }),
    ],
    zombies: [{ room: 'living', x: 2.0, z: 2.6 }, { room: 'bed', x: -2.2, z: -1.0 }, { room: 'kitchen', x: 1.2, z: -2.4, night: true }],
  },
  // ── 동네 약국(33, 19): 매장·조제실·직원 휴게실. 차가운 형광등과 붉은 비상등. 정문은 잠겨 있다(열쇠는 사무실).
  {
    id: 'pharmacy', name: L('동네 약국', 'Local pharmacy'), ...origin(1), w: 8, d: 9,
    door: { x: 33, z: 23.52, stand: { x: 33, z: 24.55 } }, entry: { x: 0, z: 3.65 },
    mood: { lamp: '#dff3ec', window: '#d6e2e0', dark: 0.5 }, echo: 1, leak: 0.7,
    art: { exterior: { y: 0.18, w: 1.1, h: 2.2 }, papers: 12, debris: 4, litter: ['can', 'debris'] },
    rooms: [
      { id: 'sales', name: L('매장', 'Shop floor'), rects: [[-4, -1, 4, 4.5]], floor: 'vinyl', paint: '#c2c6bd', lamps: [{ x: 0, z: 1.8, kind: 'tube' }] },
      { id: 'disp', name: L('조제실', 'Dispensary'), rects: [[-4, -4.5, 1.5, -1]], floor: 'vinyl', paint: '#b5bdb8', lamps: [{ x: -1.2, z: -2.8, kind: 'emergency' }] },
      { id: 'back', name: L('직원 휴게실', 'Staff break room'), rects: [[1.5, -4.5, 4, -1]], floor: 'vinyl', paint: '#a7ab9f' },
    ],
    walls: [
      { x0: -4, z0: -4.5, x1: 4, z1: -4.5, open: [{ at: 2.75, w: 0.8, window: 'boarded' }] },
      { x0: -4, z0: 4.5, x1: 4, z1: 4.5, open: [{ at: 0, w: 1.1, door: 'pharm-front' }, { at: -2.45, w: 2.0, window: 'glass' }, { at: 2.45, w: 2.0, window: 'broken' }] },
      { x0: -4, z0: -4.5, x1: -4, z1: 4.5, open: [{ at: -2.75, w: 1.0, window: 'glass' }, { at: 2.0, w: 1.0, window: 'boarded' }] },
      { x0: 4, z0: -4.5, x1: 4, z1: 4.5, open: [{ at: 2.0, w: 1.0, window: 'glass' }] },
      { x0: -4, z0: -1, x1: 4, z1: -1, open: [{ at: -2.9, w: 1.0, door: 'pharm-disp' }] },
      { x0: 1.5, z0: -4.5, x1: 1.5, z1: -1, open: [{ at: -1.85, w: 1.0, door: 'pharm-back' }] },
    ],
    doors: [
      { id: 'pharm-front', name: L('약국 정문', 'Pharmacy front door'), x: 0, z: 4.5, axis: 'x', w: 1.1, kind: 'locked', key: 'pharmacyKey', start: 'locked', entrance: true, glass: true, hp: 80 },
      { id: 'pharm-disp', name: L('조제실 문', 'Dispensary door'), x: -2.9, z: -1, axis: 'x', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'pharm-back', name: L('휴게실 문', 'Break room door'), x: 1.5, z: -1.85, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
    ],
    furniture: [
      F('officeDesk', -0.6, -2.5, 1.4, 0.7, SOUTH), F('officeChair', -0.6, -1.75, 0.45, 0.45, NORTH), F('filing', -3.68, -1.9, 0.45, 0.8, EAST),
      F('smallTable', 2.6, -3.5, 0.8, 0.8), F('chair', 2.6, -2.7, 0.45, 0.45, NORTH), F('waterCooler', 3.7, -1.5, 0.4, 0.4),
      F('shelfDown', 3.3, 0.3, 0.8, 1.6, WEST), F('plant', 3.5, 3.95, 0.45, 0.45), F('magRack', -3.55, 3.9, 0.6, 0.45, NORTH),
    ],
    loot: [
      lootAt('pharm-counter', 'counter', L('약국 계산대', 'Pharmacy counter'), 0.9, -0.42, 2.2, 0.6, SOUTH, 'pharmacy'),
      lootAt('pharm-shelf-a', 'shelf', L('약품 진열대', 'Medicine shelf'), -2.3, 1.9, 0.7, 2.2, EAST, 'pharmacy'),
      lootAt('pharm-shelf-b', 'shelf', L('건강식품 진열대', 'Health food shelf'), 1.7, 1.9, 0.7, 2.2, WEST, 'pharmacy'),
      lootAt('pharm-cab', 'cabinet', L('조제실 약장', 'Dispensary medicine cabinet'), -2.3, -4.17, 1.6, 0.45, SOUTH, 'dispensary'),
      // 처방전 서랍은 남쪽 벽에 붙인다: 책상 모서리와의 대각선 틈(0.96m)으로 좀비도 휴게실 문까지 지나간다.
      lootAt('pharm-drawer', 'drawer', L('처방전 서랍', 'Prescription drawer'), 1.17, -3.85, 0.5, 1.0, WEST, 'dispensary'),
      lootAt('pharm-locker', 'locker', L('직원 사물함', 'Staff locker'), 3.67, -3.4, 0.5, 1.1, WEST, 'locker'),
      memo('pharm-memo', L('약사의 메모', 'Pharmacist\'s memo'), -0.3, -2.5, { title: L('약사의 메모', 'Pharmacist\'s memo'), body: L('남은 소독약과 붕대는 조제실 약장에 모아 뒀다. 구급상자는 손님용으로 계산대 밑에.\n정문 열쇠는 길 건너 사무실 안내 데스크에 맡긴다. 누가 오면 나눠 써 주길.', 'The remaining antiseptic and bandages are in the dispensary medicine cabinet. The first aid kit is under the counter, for customers.\nI am leaving the front door key at the reception desk of the office across the street. If anyone comes, please share.') }),
    ],
    zombies: [{ room: 'disp', x: -1.6, z: -3.1 }, { room: 'sales', x: 0.2, z: 2.3, chance: 0.6, runner: 0.5 }, { room: 'back', x: 2.7, z: -2.0, night: true }],
  },
  // ── 편의점(26, −36): 매장(음료 냉장고·진열대·계산대)과 잠긴 창고. 유리문은 깨져 늘 열려 있다. 깜빡이는 형광등.
  {
    id: 'store', name: L('편의점', 'Convenience store'), ...origin(2), w: 18, d: 9,
    door: { x: 26, z: -31.48, stand: { x: 26, z: -30.45 } }, entry: { x: 0, z: 3.6 },
    mood: { lamp: '#e6f1ff', window: '#d2dad8', dark: 0.45 }, echo: 1.05, leak: 0.9,
    art: { exterior: { y: 0, w: 1.4, h: 2.3 }, papers: 7, debris: 4, litter: ['can', 'debris'] },
    rooms: [
      { id: 'counter', name: L('계산대', 'Checkout counter'), rects: [[-5, 2.2, -1.5, 4.5]], floor: 'vinyl', paint: '#c9c5b8', zone: true },
      { id: 'sales', name: L('매장', 'Shop floor'), rects: [[-9, -4.5, 4, 4.5]], floor: 'vinyl', paint: '#c9c5b8', lamps: [{ x: -5, z: -0.3, kind: 'tube' }, { x: 0.6, z: 1.6, kind: 'tube', broken: true }] },
      { id: 'stock', name: L('창고', 'Stockroom'), rects: [[4, -4.5, 9, 4.5]], floor: 'concrete', paint: '#9d9a90', lamps: [{ x: 6.5, z: 0, kind: 'emergency' }] },
    ],
    walls: [
      { x0: -9, z0: -4.5, x1: 9, z1: -4.5, open: [{ at: 6.5, w: 1.0, window: 'boarded' }] },
      { x0: -9, z0: 4.5, x1: 9, z1: 4.5, open: [{ at: 0, w: 1.4, door: 'store-front' }, { at: -6.2, w: 2.4, window: 'broken' }, { at: -3.2, w: 2.4, window: 'glass' }, { at: 2.6, w: 2.2, window: 'broken' }, { at: 6.5, w: 2.2, window: 'boarded' }] },
      { x0: -9, z0: -4.5, x1: -9, z1: 4.5 },
      { x0: 9, z0: -4.5, x1: 9, z1: 4.5, open: [{ at: -1.5, w: 1.0, door: 'store-back' }] },
      { x0: 4, z0: -4.5, x1: 4, z1: 4.5, open: [{ at: -2.6, w: 1.1, door: 'store-stock' }] },
    ],
    doors: [
      { id: 'store-front', name: L('편의점 유리문', 'Store glass door'), x: 0, z: 4.5, axis: 'x', w: 1.4, kind: 'normal', start: 'broken', entrance: true, glass: true, hp: 70 },
      { id: 'store-stock', name: L('창고 문', 'Stockroom door'), x: 4, z: -2.6, axis: 'z', w: 1.1, kind: 'locked', key: 'storeroomKey', start: 'locked', metal: true, hp: 80 },
      { id: 'store-back', name: L('뒷문', 'Back door'), x: 9, z: -1.5, axis: 'z', w: 1.0, kind: 'barred', start: 'locked', metal: true, hp: 999 },
    ],
    furniture: [
      F('coolerUnit', -5.95, -4.05, 1.7, 0.7), F('coolerUnit', -2.65, -4.05, 1.7, 0.7, SOUTH, { v: 1 }),
      F('gondola', -4.4, -1.5, 2.8, 0.9), F('gondola', -4.2, 1.1, 3.2, 0.9), F('shelfDown', 0.9, -0.4, 2.2, 0.8, SOUTH),
      F('magRack', 2.7, 3.95, 1.2, 0.4, NORTH),
      F('racking', 6.6, -4.05, 4.0, 0.7), F('boxes', 6.0, 3.85, 1.4, 0.8), F('mopSink', 4.45, 3.95, 0.6, 0.5),
    ],
    loot: [
      lootAt('store-cooler-a', 'cooler', L('음료 냉장고', 'Drinks cooler'), -7.6, -4.05, 1.6, 0.7, SOUTH, 'cooler'),
      lootAt('store-cooler-b', 'cooler', L('유제품 냉장고', 'Dairy cooler'), -4.3, -4.05, 1.6, 0.7, SOUTH, 'cooler'),
      lootAt('store-shelf-a', 'shelf', L('식품 진열대', 'Food shelf'), -6.6, -1.5, 1.6, 0.9, SOUTH, 'store'),
      lootAt('store-shelf-b', 'shelf', L('라면·과자 진열대', 'Noodles·snacks shelf'), -2.2, -1.5, 1.6, 0.9, SOUTH, 'store'),
      lootAt('store-shelf-c', 'shelf', L('생활용품 진열대', 'Household goods shelf'), -6.6, 1.1, 1.6, 0.9, SOUTH, 'goods'),
      // 6단계부터 있던 계산대(ID 그대로): 공구 창고 열쇠가 늘 들어 있다.
      lootAt('store-counter', 'counter', L('계산대', 'Checkout counter'), -3.3, 3.0, 2.6, 0.7, NORTH, 'store', { guaranteed: [{ item: 'shedKey', n: 1 }] }),
      lootAt('store-crate', 'crate', L('보급 상자', 'Supply crate'), 5.3, -0.6, 0.9, 0.8, SOUTH, 'storeroom'),
      lootAt('store-stockshelf', 'shelf', L('창고 선반', 'Stockroom shelf'), 8.5, 1.4, 0.7, 2.0, WEST, 'storeroom'),
      lootAt('store-locker', 'locker', L('직원 사물함', 'Staff locker'), 8.6, 3.6, 0.5, 1.0, WEST, 'locker', { guaranteed: [{ item: 'officeKey', n: 1 }] }),
      memo('store-memo', L('근무 일지', 'Shift log'), 6.0, 3.85, { title: L('근무 일지', 'Shift log'), body: L('사흘째 손님이 없다. 유리문이 깨져서 창고 문만 잠가 둔다.\n길 건너 사무실 소장님이 소장실 열쇠를 맡기고 가셨다. 직원 사물함에 넣어 둠.', 'Third day without a customer. The glass door is broken, so I only lock the stockroom.\nThe manager of the office across the street left the key to the manager\'s office with me. Put it in the staff locker.') }),
    ],
    zombies: [{ room: 'sales', x: -5, z: -2.8 }, { room: 'sales', x: -1, z: 2.2, runner: 0.5 }, { room: 'stock', x: 6.8, z: 1.0 }, { room: 'sales', x: -6.5, z: 2.8, night: true }],
  },
  // ── 자재 창고(44, −23, 9단계에 새로 지었다): 넓은 적재 공간과 공구실. 쪽문은 사슬로 감겨 있어 부숴야 한다.
  {
    id: 'warehouse', name: L('자재 창고', 'Materials warehouse'), ...origin(3), w: 8, d: 12,
    door: { x: 41.6, z: -17.02, stand: { x: 41.6, z: -15.95 } }, entry: { x: -2.4, z: 5.1 },
    mood: { lamp: '#ffb867', window: '#d8d6c8', dark: 0.6 }, echo: 1.3, leak: 0.5,
    art: { exterior: { y: 0.4, w: 1.1, h: 2.1 }, metal: true, papers: 7, debris: 10, litter: ['plank', 'debris'] },
    rooms: [
      { id: 'floor', name: L('적재 공간', 'Loading floor'), rects: [[-4, -2, 4, 6], [0.5, -6, 4, -2]], floor: 'concrete', paint: '#8f8c84', lamps: [{ x: -1.5, z: 2.2, kind: 'bulb' }, { x: 2.2, z: -3.8, kind: 'bulb', broken: true }] },
      { id: 'tool', name: L('공구실', 'Tool room'), rects: [[-4, -6, 0.5, -2]], floor: 'concrete', paint: '#8a8a80', lamps: [{ x: -1.8, z: -4, kind: 'bulb' }] },
    ],
    walls: [
      { x0: -4, z0: -6, x1: 4, z1: -6, open: [{ at: 2.2, w: 1.4, window: 'glass' }] },
      { x0: -4, z0: 6, x1: 4, z1: 6, open: [{ at: -2.4, w: 1.1, door: 'ware-front' }, { at: 1.6, w: 3.2, shutter: true }] },
      { x0: -4, z0: -6, x1: -4, z1: 6, open: [{ at: 2.5, w: 1.2, window: 'glass' }] },
      { x0: 4, z0: -6, x1: 4, z1: 6, open: [{ at: -3.8, w: 1.2, window: 'broken' }, { at: 2.6, w: 1.2, window: 'boarded' }] },
      { x0: -4, z0: -2, x1: 0.5, z1: -2, open: [{ at: -1.6, w: 1.1, door: 'ware-tool' }] },
      { x0: 0.5, z0: -6, x1: 0.5, z1: -2, open: [{ at: -4.0, w: 1.4, window: 'glass' }] },
    ],
    doors: [
      { id: 'ware-front', name: L('사슬 감긴 쪽문', 'Chained side door'), x: -2.4, z: 6, axis: 'x', w: 1.1, kind: 'breakable', start: 'locked', entrance: true, hp: 100 },
      { id: 'ware-tool', name: L('공구실 문', 'Tool room door'), x: -1.6, z: -2, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', hp: 70 },
    ],
    furniture: [
      F('workbench', -1.4, -5.5, 2.0, 0.7), F('racking', 3.45, 0.3, 0.9, 3.6, WEST), F('racking', 3.45, -4.6, 0.9, 2.4, WEST),
      F('drums', -3.4, 3.4, 0.9, 0.9), F('boxes', 2.2, 1.8, 1.2, 1.0, SOUTH, { v: 1 }),
      // 뒤질 곳 '포장된 짐 더미'(덮개)가 얹히는 팔레트와 상자 더미(높이 1.1m).
      F('palletStack', 0.6, 4.4, 1.3, 1.2, SOUTH, { solid: false }),
    ],
    loot: [
      lootAt('ware-toolchest', 'toolchest', L('공구 캐비닛', 'Tool cabinet'), -3.6, -4.4, 0.6, 1.2, EAST, 'toolroom'),
      lootAt('ware-toolbox', 'toolbox', L('공구함', 'Toolbox'), -0.9, -3.0, 0.7, 0.4, SOUTH, 'tools'),
      lootAt('ware-crate', 'crate', L('보급 상자', 'Supply crate'), 2.4, -4.6, 1.0, 0.8, SOUTH, 'warehouse'),
      lootAt('ware-shelf', 'shelf', L('자재 선반', 'Materials shelf'), 3.45, 3.3, 0.9, 1.6, WEST, 'warehouse'),
      lootAt('ware-pallet', 'pallet', L('포장된 짐 더미', 'Wrapped pile of goods'), 0.6, 4.4, 1.3, 1.2, SOUTH, 'warehouse'),
      lootAt('ware-lumber', 'lumber', L('자재 더미', 'Pile of materials'), -2.8, 1.0, 1.6, 0.7, SOUTH, 'salvage', { guaranteed: [{ item: 'planks', n: 3 }] }),
      lootAt('ware-scrap', 'scrapheap', L('고철 더미', 'Scrap pile'), -0.6, 0.6, 1.2, 0.8, SOUTH, 'salvage'),
      memo('ware-memo', L('출고 기록부', 'Shipping log'), -0.95, -5.5, { title: L('출고 기록부', 'Shipping log'), body: L('마지막 출고: 합판 20장, 각목 40개 — 남서쪽 쉘터행.\n쪽문 사슬 열쇠는 잃어버렸다. 급하면 쇠지렛대로 끊을 것.', 'Last shipment: 20 plywood sheets, 40 timbers — to the shelter in the southwest.\nLost the key to the side door chain. In a hurry, break it with a crowbar.') }),
    ],
    zombies: [{ room: 'floor', x: 1.0, z: 3.0 }, { room: 'floor', x: 2.0, z: -3.0, runner: 0.3 }, { room: 'tool', x: -2.0, z: -3.8, chance: 0.5 }, { room: 'floor', x: -1.5, z: 2.6, night: true }],
  },
  // ── 작은 사무실(12, −39.5, 9단계에 새로 지었다): 업무 공간·회의실·잠긴 소장실. 형광등은 반쯤 나갔다.
  {
    id: 'office', name: L('작은 사무실', 'Small office'), ...origin(4), w: 8, d: 9,
    door: { x: 13.6, z: -34.98, stand: { x: 13.6, z: -33.95 } }, entry: { x: 1.6, z: 3.65 },
    mood: { lamp: '#e3ecff', window: '#d5dde2', dark: 0.5 }, echo: 1, leak: 0.6,
    art: { exterior: { y: 0.2, w: 1.1, h: 2.2 }, papers: 22, debris: 4, litter: ['can', 'debris'] },
    rooms: [
      { id: 'desk', name: L('안내 데스크', 'Reception desk'), rects: [[2.0, 1.4, 4, 3.2]], floor: 'carpet', paint: '#b9b8b0', zone: true },
      { id: 'work', name: L('업무 공간', 'Work area'), rects: [[-4, -0.5, 4, 4.5]], floor: 'carpet', paint: '#b9b8b0', lamps: [{ x: -1.6, z: 1.8, kind: 'tube' }, { x: 2.0, z: 1.4, kind: 'tube', broken: true }] },
      { id: 'meet', name: L('회의실', 'Meeting room'), rects: [[-4, -4.5, 0.5, -0.5]], floor: 'carpet', paint: '#a9b0b3', lamps: [{ x: -1.8, z: -2.5, kind: 'tube' }] },
      { id: 'boss', name: L('소장실', 'Manager\'s office'), rects: [[0.5, -4.5, 4, -0.5]], floor: 'wood', paint: '#a39a88', lamps: [{ x: 2.3, z: -2.6, kind: 'bulb' }] },
    ],
    walls: [
      { x0: -4, z0: -4.5, x1: 4, z1: -4.5, open: [{ at: -1.8, w: 1.4, window: 'glass' }, { at: 2.2, w: 1.2, window: 'broken' }] },
      { x0: -4, z0: 4.5, x1: 4, z1: 4.5, open: [{ at: 1.6, w: 1.1, door: 'office-front' }, { at: -1.6, w: 1.8, window: 'glass' }] },
      { x0: -4, z0: -4.5, x1: -4, z1: 4.5, open: [{ at: 2.0, w: 1.2, window: 'broken' }, { at: -2.5, w: 1.2, window: 'glass' }] },
      { x0: 4, z0: -4.5, x1: 4, z1: 4.5, open: [{ at: 2.0, w: 1.2, window: 'glass' }, { at: -2.6, w: 1.0, window: 'boarded' }] },
      { x0: -4, z0: -0.5, x1: 4, z1: -0.5, open: [{ at: -2.2, w: 1.0, door: 'office-meet' }, { at: 2.3, w: 1.0, door: 'office-boss' }] },
      { x0: 0.5, z0: -4.5, x1: 0.5, z1: -0.5 },
    ],
    doors: [
      { id: 'office-front', name: L('사무실 출입문', 'Office entrance'), x: 1.6, z: 4.5, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, metal: true, hp: 80 },
      { id: 'office-meet', name: L('회의실 문', 'Meeting room door'), x: -2.2, z: -0.5, axis: 'x', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'office-boss', name: L('소장실 문', 'Manager\'s office door'), x: 2.3, z: -0.5, axis: 'x', w: 1.0, kind: 'locked', key: 'officeKey', start: 'locked', hp: 90 },
    ],
    furniture: [
      // 책상 섬 둘레(회의실 문 앞 북쪽 통로)는 비워 둔다: 막히면 서쪽 책상과 회의실에 못 간다. 복사기는 안내 데스크 뒤 구석.
      F('officeDesk', -3.5, 2.9, 0.8, 1.4, EAST), F('officeDesk', -0.6, 1.2, 0.8, 1.4, WEST),
      F('officeChair', -2.75, 1.2, 0.5, 0.5, WEST), F('officeChair', -2.75, 2.9, 0.5, 0.5, WEST), F('officeChair', -1.35, 1.2, 0.5, 0.5, EAST), F('officeChair', -1.35, 2.9, 0.5, 0.5, EAST),
      F('officeChair', 3.2, 1.55, 0.5, 0.5, SOUTH), F('waterCooler', 3.7, 0.0, 0.4, 0.4), F('printer', 3.55, 3.95, 0.8, 0.5, NORTH), F('plant', -3.6, 4.0, 0.45, 0.45),
      // 회의실 문 앞(x −2.2)은 비워 둔다: 문으로 들어와 탁자 서쪽으로 돌아 캐비닛에 닿는다.
      F('meetingTable', -1.8, -2.6, 2.4, 1.1), F('chair', -0.25, -2.6, 0.45, 0.45, WEST), F('chair', -1.2, -1.65, 0.45, 0.45, NORTH), F('chair', -2.4, -3.55, 0.45, 0.45, SOUTH),
      F('chairDown', -1.0, -3.75, 0.8, 0.5, EAST), F('whiteboard', -1.8, -4.38, 1.6, 0.06, SOUTH, { solid: false }),
      F('officeChair', 2.4, -4.0, 0.5, 0.5, SOUTH), F('bookshelf', 0.85, -2.6, 0.45, 1.6, EAST),
    ],
    loot: [
      lootAt('office-desk-a', 'desk', L('직원 책상', 'Staff desk'), -3.5, 1.2, 0.8, 1.4, EAST, 'office'),
      lootAt('office-desk-b', 'desk', L('직원 책상', 'Staff desk'), -0.6, 2.9, 0.8, 1.4, WEST, 'office'),
      lootAt('office-reception', 'desk', L('안내 데스크', 'Reception desk'), 3.2, 2.3, 1.4, 0.6, NORTH, 'office', { guaranteed: [{ item: 'pharmacyKey', n: 1 }] }),
      lootAt('office-cabinet', 'cabinet', L('서류 캐비닛', 'Filing cabinet'), -3.65, -3.6, 0.5, 1.0, EAST, 'office'),
      lootAt('office-boss-desk', 'desk', L('소장 책상', 'Manager\'s desk'), 2.4, -3.3, 1.6, 0.8, NORTH, 'officeBoss'),
      lootAt('office-boss-cab', 'cabinet', L('소장실 캐비닛', 'Manager\'s office cabinet'), 3.68, -1.6, 0.5, 1.0, WEST, 'officeBoss'),
      memo('office-memo', L('비상 회의록', 'Emergency meeting minutes'), -1.5, -2.6, { title: L('비상 회의록', 'Emergency meeting minutes'), body: L('1. 출입은 정문만 쓴다.\n2. 약국 정문 열쇠는 안내 데스크 서랍에 보관.\n3. 소장실 열쇠는 편의점 직원에게 맡겼다. — 소장', '1. Use the front door only.\n2. The pharmacy front door key is kept in the reception desk drawer.\n3. The key to the manager\'s office was left with the convenience store clerk. — Manager') }),
    ],
    zombies: [{ room: 'work', x: -2.2, z: 3.9 }, { room: 'meet', x: -3.2, z: -1.3, runner: 0.4 }, { room: 'boss', x: 1.4, z: -1.6, chance: 0.4 }, { room: 'work', x: 2.8, z: 0.9, night: true }],
  },
];

/** 안 좌표의 뒤질 곳을 세상 좌표로. */
function placed(b: BuildingDef): Lootable[] {
  return b.loot.map(l => ({ ...l, x: b.ox + l.x, z: b.oz + l.z }));
}

/** 들어갈 수 있는 건물: 동네 다섯 채, 새 지역 일곱 채(10단계), 구역 세 채(16단계), 집과 교회·헛간 열한 채(22단계), 쉘터(24단계). 뒤질 곳(loot)은 세상 좌표로 옮겨 둔다. */
export const BUILDINGS: readonly BuildingDef[] = [...TOWN_DEFS, ...REGION_DEFS, ...DISTRICT_DEFS, ...HOME_DEFS, SHELTER_DEF].map(b => ({ ...b, loot: placed(b) }));
/** 장소 안내가 있는 건물(16단계): 지도 옆 목록에 위험도와 얻는 것을 함께 보인다. */
export const PLACES = BUILDINGS.filter((b): b is BuildingDef & { place: PlaceInfo } => !!b.place);
export const BUILDING_IDS = BUILDINGS.map(b => b.id) as readonly BuildingId[];
const BY_ID = new Map(BUILDINGS.map(b => [b.id, b]));
export function building(id: BuildingId): BuildingDef { return BY_ID.get(id)!; }
export function isBuildingId(v: unknown): v is BuildingId { return typeof v === 'string' && BY_ID.has(v as BuildingId); }

/** 건물 안의 뒤질 곳(세상 좌표). */
export const INTERIOR_LOOTABLES: readonly Lootable[] = BUILDINGS.flatMap(b => b.loot);
/** 바깥과 안의 뒤질 곳 모두. 판의 탐험(Expedition)은 이것을 쓴다(세이브가 ID로 가리킨다). 14단계 구역 것은 맨 끝에 덧붙인다. */
export const ALL_LOOTABLES: readonly Lootable[] = [...LOOTABLES, ...REGION_LOOTABLES, ...INTERIOR_LOOTABLES, ...DISTRICT_LOOTABLES];
/** 바깥의 뒤질 곳(동네, 새 지역, 14단계 구역). 지도가 그린다. */
export const OUTDOOR_LOOTABLES: readonly Lootable[] = [...LOOTABLES, ...REGION_LOOTABLES, ...DISTRICT_LOOTABLES];
/** 뒤질 수 있는(읽을 거리가 아닌) 곳의 수: 바깥과 건물 안 모두. */
export const SEARCHABLE_ALL = ALL_LOOTABLES.filter(l => !l.note).length;

/** 안 좌표 → 세상 좌표. */
export function toWorld(b: BuildingDef, x: number, z: number) { return { x: b.ox + x, z: b.oz + z }; }

/** (x, z)가 어느 건물 실내(벽 바깥 1m까지)에 있는가. */
export function buildingAt(x: number, z: number): BuildingDef | null {
  for (const b of BUILDINGS) if (Math.abs(x - b.ox) <= b.w / 2 + 1 && Math.abs(z - b.oz) <= b.d / 2 + 1) return b;
  return null;
}

/** 실내의 방(세상 좌표). 이름만 붙이는 좁은 자리(zone)를 먼저 본다. */
export function roomAt(b: BuildingDef, x: number, z: number, zones = true): RoomDef | null {
  const lx = x - b.ox, lz = z - b.oz;
  const hit = (r: RoomDef) => r.rects.some(([x0, z0, x1, z1]) => lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1);
  return (zones ? b.rooms.find(r => r.zone && hit(r)) : null) ?? b.rooms.find(r => !r.zone && hit(r)) ?? null;
}

/** 문의 충돌 상자(세상 좌표). 벽보다 조금 두껍게 해 틈이 없게 한다. */
export function doorSolid(b: BuildingDef, d: DoorDef, id = `door:${b.id}:${d.id}`): Solid {
  const t = WALL.t + 0.04;
  return { kind: 'wall', x: b.ox + d.x, z: b.oz + d.z, w: d.axis === 'x' ? d.w : t, d: d.axis === 'x' ? t : d.w, id };
}

/** 문 ID의 접두사(좀비가 부수는 구조물 ID와 구별한다). */
export const DOOR_PREFIX = 'door:';

/**
 * 벽 한 줄을 막힌 조각으로 나눈다(문·아치 자리를 비운다. 창·셔터는 막힌 벽이다). 바깥 끝은 벽 두께 반만큼 늘여
 * 모서리를 닫는다. 결과는 안 좌표의 [시작, 끝] 구간(벽이 뻗은 축 기준).
 */
export function wallSpans(w: WallLine): [number, number][] {
  const horizontal = w.z0 === w.z1;
  const a = horizontal ? Math.min(w.x0, w.x1) : Math.min(w.z0, w.z1), b = horizontal ? Math.max(w.x0, w.x1) : Math.max(w.z0, w.z1);
  const gaps = (w.open ?? []).filter(o => !o.window && !o.shutter).map(o => [o.at - o.w / 2, o.at + o.w / 2] as const).sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let from = a - WALL.t / 2;
  for (const [g0, g1] of gaps) { if (g0 > from + 1e-3) out.push([from, g0]); from = Math.max(from, g1); }
  if (b + WALL.t / 2 > from + 1e-3) out.push([from, b + WALL.t / 2]);
  return out;
}

/** 벽(문·아치 자리를 비운)의 충돌 상자(세상 좌표). */
export function wallSolids(b: BuildingDef): Solid[] {
  const out: Solid[] = [];
  for (const w of b.walls) {
    const horizontal = w.z0 === w.z1;
    for (const [s0, s1] of wallSpans(w)) {
      const mid = (s0 + s1) / 2, len = s1 - s0;
      out.push(horizontal
        ? { kind: 'wall', x: b.ox + mid, z: b.oz + w.z0, w: len, d: WALL.t }
        : { kind: 'wall', x: b.ox + w.x0, z: b.oz + mid, w: WALL.t, d: len });
    }
  }
  return out;
}

/** 벽·가구·뒤질 곳(몸을 막는 것)의 충돌 상자(세상 좌표). 문은 상태에 따라 따로 더한다. */
export function staticSolids(b: BuildingDef): Solid[] {
  const furniture = b.furniture.filter(f => f.solid !== false).map(f => ({ kind: 'loot' as const, x: b.ox + f.x, z: b.oz + f.z, w: f.w, d: f.d }));
  const loot = b.loot.filter(l => l.solid).map(l => ({ kind: 'loot' as const, x: l.x, z: l.z, w: l.w, d: l.d }));
  return [...wallSolids(b), ...furniture, ...loot, entranceBarrier(b)];
}

/** 눈과 총알을 막는 높은 선반(tallRacks인 건물만). 몸은 staticSolids가 막는다. */
export function tallSolids(b: BuildingDef): Solid[] {
  if (!b.tallRacks) return [];
  return [...b.furniture.filter(f => f.kind === 'racking').map(f => ({ x: b.ox + f.x, z: b.oz + f.z, w: f.w, d: f.d })), ...b.loot.filter(l => l.kind === 'shelf')]
    .map(s => ({ kind: 'loot' as const, x: s.x, z: s.z, w: s.w, d: s.d }));
}

/**
 * 출입문 바로 바깥의 보이지 않는 막이. 출입문이 열렸거나 부서지면 벽에 구멍이 나는데, 실내 밖은 허공이라 걸어 나가면
 * 안 된다(드나들기는 문 앞에서 F로만 한다). 출입문은 늘 남쪽 벽에 있다.
 */
function entranceBarrier(b: BuildingDef): Solid {
  const d = b.doors.find(x => x.entrance)!;
  return { kind: 'wall', x: b.ox + d.x, z: b.oz + d.z + WALL.t / 2 + 0.2, w: d.w + 0.8, d: 0.3 };
}

/** 바깥에서 손이 닿는 출입문(가장 가까운 것)과 그 거리. reach는 몸 가운데에서 문 앞면까지의 거리. */
export function exteriorDoorAt(x: number, z: number, reach: number): { building: BuildingDef; dist: number } | null {
  let best: { building: BuildingDef; dist: number } | null = null;
  for (const b of BUILDINGS) {
    const dx = Math.max(Math.abs(x - b.door.x) - 0.55, 0), dz = z - b.door.z;
    // 문 앞(남쪽)에서만. 벽 너머 실내 쪽에서는 닿지 않는다.
    if (dz < -0.05) continue;
    const d = Math.hypot(dx, dz);
    if (d <= reach && (!best || d < best.dist)) best = { building: b, dist: d };
  }
  return best;
}

/** 이 문을 여는 열쇠가 있는 곳(안내용): 그 열쇠가 늘 들어 있는 뒤질 곳. */
export function keySource(key: ItemId): { building: BuildingDef | null; loot: Lootable } | null {
  for (const l of ALL_LOOTABLES) if (l.guaranteed?.some(s => s.item === key)) return { building: BUILDINGS.find(b => b.loot.includes(l)) ?? null, loot: l };
  return null;
}

