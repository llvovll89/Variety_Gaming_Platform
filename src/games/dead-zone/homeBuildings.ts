import type { ItemId } from './items';
import type { TableId } from './loot';
import { L } from './lang';
import { EAST, F, HOUSE_DOOR_INSET, L as lootAt, memo, NORTH, origin, SOUTH, WEST, type BuildingDef, type BuildingId, type FurnDef, type Opening, type WallLine, type WindowLook, type ZombieSpot } from './interiorKit';

/**
 * 22단계: 바깥에 서 있기만 하던 집 아홉 채와 교회·헛간의 실내. 집은 평면 넷(작은 집, 방 둘 집, 이층집 아래층, 지붕 뚫린 집)을
 * 돌려 쓰고, 같은 평면을 또 쓸 때는 좌우를 뒤집는다. 집마다 사는 놈·늘 있는 것·쪽지가 다르다.
 *
 * 세이브가 건물을 ID로, 좀비 ID를 목록 순서로 가리키므로 HOME_DEFS는 BUILDINGS의 맨 끝에 붙고, 새 건물은 이 목록의
 * 끝에만 더한다. 좀비는 현관에서 2.7m 넘게 떨어뜨린다(들어서자마자 맞지 않게). 집이 많아진 만큼 한 집의 뒤질 곳은 넷 안팎으로 적게 두고, 귀한 물건은 넣지 않는다.
 */

/** 실내 원점 번호: 동네 다섯, 지역 일곱, 구역 셋 다음. */
const FIRST = 15;

type Plan = Pick<BuildingDef, 'w' | 'd' | 'entry' | 'rooms' | 'walls' | 'doors' | 'furniture' | 'loot'>;
/** 평면에 끼우는 집마다 다른 것. */
interface Look { id: BuildingId; paint: [string, string]; win: WindowLook[] }

/** 바깥벽의 창: 집마다 다른 상태를 차례로 돌려 쓴다. */
const windows = (win: WindowLook[]) => { let i = 0; return (at: number, w = 1.1): Opening => ({ at, w, window: win[i++ % win.length] }); };

/** 작은 집(8×8): 거실 겸 주방, 안방, 욕실. */
function smallHouse({ id, paint, win }: Look): Plan {
  const o = windows(win);
  return {
    w: 8, d: 8, entry: { x: 0, z: 3.15 },
    rooms: [
      { id: 'living', name: L('거실', 'Living room'), rects: [[-4, -0.5, 4, 4]], floor: 'wood', paint: paint[0], lamps: [{ x: -0.6, z: 1.8, kind: 'bulb' }] },
      { id: 'bed', name: L('안방', 'Master bedroom'), rects: [[-4, -4, 0.6, -0.5]], floor: 'wood', paint: paint[1], lamps: [{ x: -1.6, z: -2.2, kind: 'bulb', broken: true }] },
      { id: 'bath', name: L('욕실', 'Bathroom'), rects: [[0.6, -4, 4, -0.5]], floor: 'tile', paint: '#9fb0ad' },
    ],
    walls: [
      { x0: -4, z0: -4, x1: 4, z1: -4, open: [o(-1.7), o(2.4, 0.7)] },
      { x0: -4, z0: 4, x1: 4, z1: 4, open: [{ at: 0, w: 1.1, door: `${id}-front` }, o(-2.6), o(2.4)] },
      { x0: -4, z0: -4, x1: -4, z1: 4, open: [o(1.9)] },
      { x0: 4, z0: -4, x1: 4, z1: 4, open: [o(1.4)] },
      { x0: -4, z0: -0.5, x1: 4, z1: -0.5, open: [{ at: -1.0, w: 1.0, door: `${id}-bed` }, { at: 2.2, w: 1.0, door: `${id}-bath` }] },
      { x0: 0.6, z0: -4, x1: 0.6, z1: -0.5 },
    ],
    doors: [
      { id: `${id}-front`, name: L('현관문', 'Front door'), x: 0, z: 4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 90 },
      { id: `${id}-bed`, name: L('안방 문', 'Bedroom door'), x: -1.0, z: -0.5, axis: 'x', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: `${id}-bath`, name: L('욕실 문', 'Bathroom door'), x: 2.2, z: -0.5, axis: 'x', w: 1.0, kind: 'normal', start: 'open', hp: 60 },
    ],
    furniture: [
      F('sink', 3.62, 0.9, 0.6, 1.2, WEST), F('stove', 3.62, 1.95, 0.6, 0.8, WEST),
      F('sofa', -3.5, 1.9, 0.9, 2.0, EAST), F('coffeeTable', -2.35, 1.9, 0.6, 1.1, EAST), F('rug', -2.4, 1.9, 2.0, 1.6, SOUTH, { solid: false }),
      F('diningTable', 1.3, 1.1, 1.2, 0.8), F('chair', 0.4, 1.1, 0.45, 0.45, EAST), F('shoeRack', 1.3, 3.75, 0.8, 0.32, NORTH),
      F('bed', -2.9, -2.85, 1.6, 2.2), F('bathtub', 2.7, -3.55, 1.8, 0.75), F('toilet', 3.6, -1.2, 0.6, 0.45, WEST),
    ],
    loot: [
      lootAt(`${id}-kcab`, 'kitchenCab', L('주방 서랍', 'Kitchen drawer'), 3.62, 3.0, 0.6, 1.0, WEST, 'kitchen'),
      lootAt(`${id}-wardrobe`, 'wardrobe', L('옷장', 'Wardrobe'), 0.2, -2.8, 0.6, 1.3, WEST, 'bedroom'),
      lootAt(`${id}-bathcab`, 'cabinet', L('욕실 수납장', 'Bathroom cabinet'), 0.87, -2.6, 0.35, 0.8, EAST, 'bathroom'),
    ],
  };
}

/** 방 둘 집(9×8): 서쪽에 거실과 주방, 동쪽에 안방과 욕실. */
function wideHouse({ id, paint, win }: Look): Plan {
  const o = windows(win);
  return {
    w: 9, d: 8, entry: { x: 0, z: 3.15 },
    rooms: [
      { id: 'living', name: L('거실', 'Living room'), rects: [[-4.5, -0.4, 0.9, 4]], floor: 'wood', paint: paint[0], lamps: [{ x: -1.8, z: 1.9, kind: 'bulb' }] },
      { id: 'kitchen', name: L('주방', 'Kitchen'), rects: [[-4.5, -4, 0.9, -0.4]], floor: 'tile', paint: '#b3ab95', lamps: [{ x: -1.8, z: -2.2, kind: 'bulb', broken: true }] },
      { id: 'bed', name: L('안방', 'Master bedroom'), rects: [[0.9, -4, 4.5, 0.2]], floor: 'carpet', paint: paint[1], lamps: [{ x: 2.6, z: -1.4, kind: 'bulb' }] },
      { id: 'bath', name: L('욕실', 'Bathroom'), rects: [[0.9, 0.2, 4.5, 4]], floor: 'tile', paint: '#9fb0ad' },
    ],
    walls: [
      { x0: -4.5, z0: -4, x1: 4.5, z1: -4, open: [o(-2.4), o(2.2)] },
      { x0: -4.5, z0: 4, x1: 4.5, z1: 4, open: [{ at: 0, w: 1.1, door: `${id}-front` }, o(-2.6), o(2.7, 0.8)] },
      { x0: -4.5, z0: -4, x1: -4.5, z1: 4, open: [o(-1.8), o(1.6)] },
      { x0: 4.5, z0: -4, x1: 4.5, z1: 4, open: [o(-2.4)] },
      { x0: 0.9, z0: -4, x1: 0.9, z1: 4, open: [{ at: -2.3, w: 1.0, door: `${id}-bed` }, { at: 1.6, w: 1.0, door: `${id}-bath` }] },
      { x0: -4.5, z0: -0.4, x1: 0.9, z1: -0.4, open: [{ at: -0.3, w: 1.5 }] },
      { x0: 0.9, z0: 0.2, x1: 4.5, z1: 0.2 },
    ],
    doors: [
      { id: `${id}-front`, name: L('현관문', 'Front door'), x: 0, z: 4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 90 },
      { id: `${id}-bed`, name: L('안방 문', 'Bedroom door'), x: 0.9, z: -2.3, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: `${id}-bath`, name: L('욕실 문', 'Bathroom door'), x: 0.9, z: 1.6, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
    ],
    furniture: [
      F('sofa', -4.0, 1.7, 0.9, 2.0, EAST), F('coffeeTable', -2.85, 1.7, 0.6, 1.1, EAST), F('rug', -2.7, 1.7, 2.2, 1.6, SOUTH, { solid: false, v: 1 }),
      F('tvStand', -2.6, -0.08, 1.3, 0.45), F('shoeRack', -1.2, 3.75, 0.8, 0.32, NORTH),
      F('sink', -2.5, -3.62, 1.2, 0.6), F('stove', -1.45, -3.62, 0.8, 0.6), F('counterRun', -0.5, -3.62, 1.0, 0.6),
      F('diningTable', -3.1, -1.5, 1.4, 0.8), F('chair', -2.05, -1.5, 0.45, 0.45, WEST),
      F('bed', 3.45, -2.85, 1.6, 2.2, SOUTH, { v: 1 }), F('rug', 2.4, -0.9, 1.6, 1.0, SOUTH, { solid: false }),
      F('bathtub', 3.5, 3.5, 1.8, 0.75, NORTH), F('toilet', 4.1, 0.65, 0.45, 0.6),
    ],
    loot: [
      lootAt(`${id}-kcab`, 'kitchenCab', L('주방 서랍', 'Kitchen drawer'), -3.7, -3.62, 1.0, 0.6, SOUTH, 'kitchen'),
      lootAt(`${id}-drawer`, 'drawer', L('거실 장식장', 'Living room cabinet'), -3.6, 3.68, 1.0, 0.45, NORTH, 'living'),
      lootAt(`${id}-wardrobe`, 'wardrobe', L('옷장', 'Wardrobe'), 4.12, -0.55, 0.6, 1.2, WEST, 'bedroom'),
      lootAt(`${id}-bathcab`, 'cabinet', L('욕실 수납장', 'Bathroom cabinet'), 2.5, 0.47, 0.8, 0.35, SOUTH, 'bathroom'),
    ],
  };
}

/** 이층집 아래층(10×7): 계단은 무너져 위로 못 올라간다. */
function tallHouse({ id, paint, win }: Look): Plan {
  const o = windows(win);
  return {
    w: 10, d: 7, entry: { x: 1.25, z: 2.65 },
    rooms: [
      { id: 'living', name: L('거실', 'Living room'), rects: [[-1.4, -0.3, 5, 3.5]], floor: 'wood', paint: paint[0], lamps: [{ x: 2.4, z: 1.6, kind: 'bulb' }] },
      { id: 'kitchen', name: L('주방', 'Kitchen'), rects: [[-1.4, -3.5, 5, -0.3]], floor: 'tile', paint: '#b3ab95', lamps: [{ x: 1.8, z: -1.9, kind: 'bulb' }] },
      { id: 'study', name: L('서재', 'Study'), rects: [[-5, 0.2, -1.4, 3.5]], floor: 'carpet', paint: paint[1], lamps: [{ x: -3.2, z: 1.9, kind: 'bulb', broken: true }] },
      { id: 'bath', name: L('욕실', 'Bathroom'), rects: [[-5, -3.5, -1.4, 0.2]], floor: 'tile', paint: '#9fb0ad' },
    ],
    walls: [
      { x0: -5, z0: -3.5, x1: 5, z1: -3.5, open: [o(-3.4, 0.7), o(1.8)] },
      { x0: -5, z0: 3.5, x1: 5, z1: 3.5, open: [{ at: 1.25, w: 1.1, door: `${id}-front` }, o(-3.2), o(3.4)] },
      { x0: -5, z0: -3.5, x1: -5, z1: 3.5, open: [o(2.0)] },
      { x0: 5, z0: -3.5, x1: 5, z1: 3.5, open: [o(-1.6), o(1.7)] },
      { x0: -1.4, z0: -3.5, x1: -1.4, z1: 3.5, open: [{ at: -1.6, w: 1.0, door: `${id}-bath` }, { at: 1.9, w: 1.0, door: `${id}-study` }] },
      { x0: -5, z0: 0.2, x1: -1.4, z1: 0.2 },
      { x0: -1.4, z0: -0.3, x1: 5, z1: -0.3, open: [{ at: 3.2, w: 2.2 }] },
    ],
    doors: [
      { id: `${id}-front`, name: L('현관문', 'Front door'), x: 1.25, z: 3.5, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 90 },
      { id: `${id}-bath`, name: L('욕실 문', 'Bathroom door'), x: -1.4, z: -1.6, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: `${id}-study`, name: L('서재 문', 'Study door'), x: -1.4, z: 1.9, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
    ],
    furniture: [
      F('stairs', 0.5, 0.24, 2.6, 0.9), F('sofa', 4.5, 1.7, 0.9, 2.0, WEST, { v: 1 }), F('coffeeTable', 3.3, 1.7, 0.6, 1.1, WEST),
      F('rug', 3.0, 1.8, 2.2, 1.6, SOUTH, { solid: false }),
      F('sink', 1.2, -3.12, 1.2, 0.6), F('stove', 2.25, -3.12, 0.8, 0.6), F('counterRun', 3.2, -3.12, 1.0, 0.6), F('diningTable', 1.0, -1.35, 1.4, 0.8), F('chairDown', 2.6, -1.5, 0.8, 0.5, EAST),
      F('bookshelf', -4.72, 1.5, 0.45, 1.6, EAST), F('officeChair', -3.2, 2.15, 0.5, 0.5, SOUTH),
      F('bathtub', -3.95, -3.05, 1.8, 0.75), F('toilet', -4.6, -0.2, 0.45, 0.6, NORTH),
    ],
    loot: [
      lootAt(`${id}-kcab`, 'kitchenCab', L('주방 서랍', 'Kitchen drawer'), 0.0, -3.12, 1.0, 0.6, SOUTH, 'kitchen'),
      lootAt(`${id}-drawer`, 'drawer', L('거실 장식장', 'Living room cabinet'), -0.55, 3.18, 1.0, 0.45, NORTH, 'living'),
      lootAt(`${id}-desk`, 'desk', L('서재 책상', 'Study desk'), -3.2, 3.05, 1.4, 0.7, NORTH, 'office'),
      lootAt(`${id}-bathcab`, 'cabinet', L('욕실 수납장', 'Bathroom cabinet'), -2.7, -0.07, 0.8, 0.35, NORTH, 'bathroom'),
    ],
  };
}

/** 지붕 뚫린 집(9×8): 비가 들이쳐 세간이 무너졌다. 거실, 주방, 안방, 창고방. */
function brokenHouse({ id, paint, win }: Look): Plan {
  const o = windows(win);
  return {
    w: 9, d: 8, entry: { x: 0, z: 3.15 },
    rooms: [
      { id: 'living', name: L('거실', 'Living room'), rects: [[-4.5, -1, 1.2, 4]], floor: 'wood', paint: paint[0] },
      { id: 'kitchen', name: L('주방', 'Kitchen'), rects: [[-4.5, -4, 0.2, -1]], floor: 'tile', paint: '#a39c88', lamps: [{ x: -2.2, z: -2.4, kind: 'bulb', broken: true }] },
      { id: 'bed', name: L('안방', 'Master bedroom'), rects: [[0.2, -4, 4.5, -1]], floor: 'wood', paint: paint[1] },
      { id: 'store', name: L('창고방', 'Storeroom'), rects: [[1.2, -1, 4.5, 4]], floor: 'concrete', paint: '#8f8c84', lamps: [{ x: 2.8, z: 1.6, kind: 'bulb' }] },
    ],
    walls: [
      { x0: -4.5, z0: -4, x1: 4.5, z1: -4, open: [o(-2.4), o(3.0)] },
      { x0: -4.5, z0: 4, x1: 4.5, z1: 4, open: [{ at: 0, w: 1.1, door: `${id}-front` }, o(-2.6), o(2.9)] },
      { x0: -4.5, z0: -4, x1: -4.5, z1: 4, open: [o(1.6)] },
      { x0: 4.5, z0: -4, x1: 4.5, z1: 4, open: [o(1.4)] },
      { x0: 1.2, z0: -1, x1: 1.2, z1: 4, open: [{ at: 1.4, w: 1.0, door: `${id}-store` }] },
      { x0: 0.2, z0: -4, x1: 0.2, z1: -1 },
      { x0: -4.5, z0: -1, x1: 4.5, z1: -1, open: [{ at: -2.2, w: 1.8 }, { at: 3.0, w: 1.0, door: `${id}-bed` }] },
    ],
    doors: [
      { id: `${id}-front`, name: L('현관문', 'Front door'), x: 0, z: 4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 70 },
      { id: `${id}-store`, name: L('창고방 문', 'Storeroom door'), x: 1.2, z: 1.4, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: `${id}-bed`, name: L('안방 문', 'Bedroom door'), x: 3.0, z: -1, axis: 'x', w: 1.0, kind: 'normal', start: 'open', hp: 60 },
    ],
    furniture: [
      F('sofa', -4.0, 1.6, 0.9, 2.0, EAST, { v: 1 }), F('chairDown', -1.6, 0.8, 0.8, 0.5, EAST), F('rug', -1.6, 1.8, 2.2, 1.4, SOUTH, { solid: false }), F('plant', -4.1, 3.55, 0.45, 0.45),
      F('sink', -2.5, -3.62, 1.2, 0.6), F('stove', -1.45, -3.62, 0.8, 0.6), F('counterRun', -0.5, -3.62, 1.0, 0.6),
      F('bed', 1.2, -2.85, 1.6, 2.2, SOUTH, { v: 2 }), F('boxes', 3.7, 3.4, 1.3, 0.8), F('workbench', 4.05, 0.4, 0.7, 1.8, WEST),
    ],
    loot: [
      lootAt(`${id}-kcab`, 'kitchenCab', L('주방 서랍', 'Kitchen drawer'), -3.7, -3.62, 1.0, 0.6, SOUTH, 'kitchen'),
      lootAt(`${id}-wardrobe`, 'wardrobe', L('옷장', 'Wardrobe'), 4.12, -2.6, 0.6, 1.3, WEST, 'bedroom'),
      lootAt(`${id}-toolbox`, 'toolbox', L('공구함', 'Toolbox'), 1.75, 3.5, 0.7, 0.4, NORTH, 'tools'),
    ],
  };
}

const flip = (v: number) => (v ? -v : 0);
/** 평면을 좌우로 뒤집는다(현관이 가운데가 아니면 그것도 옮겨 간다). */
export function mirrored(p: Plan): Plan {
  const side = <T extends { x: number; face: number }>(o: T): T => ({ ...o, x: flip(o.x), face: Math.abs(Math.sin(o.face)) > 0.5 ? -o.face : o.face });
  const wall = (l: WallLine): WallLine => ({ ...l, x0: flip(l.x1), x1: flip(l.x0), ...(l.open && l.z0 === l.z1 ? { open: l.open.map(o => ({ ...o, at: flip(o.at) })) } : {}) });
  return {
    ...p, entry: { ...p.entry, x: flip(p.entry.x) },
    rooms: p.rooms.map(r => ({ ...r, rects: r.rects.map(([x0, z0, x1, z1]) => [flip(x1), z0, flip(x0), z1] as [number, number, number, number]), ...(r.lamps ? { lamps: r.lamps.map(l => ({ ...l, x: flip(l.x) })) } : {}) })),
    walls: p.walls.map(wall), doors: p.doors.map(d => ({ ...d, x: flip(d.x) })),
    furniture: p.furniture.map(side), loot: p.loot.map(side),
  };
}

interface Home extends Look {
  name: string;
  plan: (l: Look) => Plan;
  mirror?: boolean;
  /** 바깥 현관(벽면 가운데, 세상 좌표)과 문짝 색(집 그림의 변형과 같은 색). */
  door: { x: number; z: number; color: string; /** 문 앞에 서는 거리(m, 기본 1.05). 앞이 좁은 집은 줄인다. */ gap?: number };
  zombies: ZombieSpot[];
  /** 늘 들어 있는 것: 뒤질 곳의 끝 이름(kcab 등) → 아이템. */
  sure?: Record<string, [ItemId, number]>;
  /** 표를 바꾸는 뒤질 곳. */
  tables?: Record<string, TableId>;
  /** 더 놓는 가구(좌우를 뒤집은 뒤의 좌표). */
  extra?: FurnDef[];
  note: { x: number; z: number; name: string; body: string };
  debris?: number;
  dark?: number;
}

const DOOR = ['#5a3a2c', '#3b4a4d', '#6d5b45', '#2f3a33'];

const HOMES: Home[] = [
  {
    id: 'cottage', name: L('벽돌집', 'Brick house'), plan: smallHouse, paint: ['#a59b88', '#8d9690'], win: ['glass', 'boarded', 'broken'],
    // 남쪽 담과의 사이가 1.25m라 문에 붙어 선다.
    door: { x: -37, z: -12, color: DOOR[1], gap: 0.8 }, sure: { kcab: ['canned', 1] },
    zombies: [{ room: 'bed', x: -1.1, z: -1.5 }, { room: 'living', x: -1.2, z: 0.6, chance: 0.5 }, { room: 'living', x: 2.4, z: 0.1, night: true }],
    note: { x: 1.4, z: 1.1, name: L('식탁 위 쪽지', 'Note on the table'), body: L('물탱크 탑 쪽에서 밤새 무언가 두드리는 소리가 난다.\n아침이 되면 쉘터로 옮긴다. 통조림은 하나만 남긴다.', 'Something bangs all night over by the water tower.\nMoving to the shelter in the morning. Leaving just one can.') },
  },
  {
    id: 'patchhouse', name: L('지붕 뚫린 집', 'House with a broken roof'), plan: brokenHouse, paint: ['#96907f', '#878c84'], win: ['broken', 'broken', 'boarded'],
    door: { x: -20, z: -13, color: DOOR[3] }, debris: 16, dark: 0.45, sure: { toolbox: ['planks', 2] },
    zombies: [{ room: 'living', x: -2.9, z: 0.2 }, { room: 'bed', x: 3.0, z: -2.4, kind: 'crawler', chance: 0.6 }, { room: 'kitchen', x: -2.0, z: -2.2, night: true }],
    note: { x: 3.7, z: 3.4, name: L('상자 위 쪽지', 'Note on the boxes'), body: L('방수포를 덮어 봤지만 비가 오면 소용없다.\n쓸 만한 판자는 창고방에 모아 뒀다. 필요한 사람이 쓰시오.', 'Tried covering it with a tarp, but it is no use when it rains.\nThe usable planks are in the storeroom. Take them if you need them.') },
  },
  {
    id: 'twostory', name: L('이층집', 'Two-story house'), plan: tallHouse, paint: ['#a8a08c', '#8f8a78'], win: ['glass', 'broken', 'glass', 'boarded'],
    door: { x: 22.25, z: 40.5, color: DOOR[2] }, sure: { desk: ['batteries', 2] },
    zombies: [{ room: 'kitchen', x: 3.6, z: -1.6 }, { room: 'study', x: -2.6, z: 1.2, chance: 0.6 }, { room: 'living', x: 2.7, z: 0.3, night: true, runner: 0.4 }],
    note: { x: -3.5, z: 3.05, name: L('서재의 일기', 'Diary in the study'), body: L('계단이 내려앉았다. 위층에 둔 것은 포기한다.\n아래층 창만 막으면 며칠은 버틸 수 있을 것 같다.', 'The stairs caved in. Giving up what was upstairs.\nIf I board the downstairs windows, I might last a few days.') },
  },
  {
    id: 'farmhouse', name: L('농가', 'Farmhouse'), plan: wideHouse, paint: ['#aca083', '#97917d'], win: ['glass', 'glass', 'broken'],
    door: { x: -100, z: 96, color: DOOR[0] }, sure: { kcab: ['canned', 2] }, tables: { drawer: 'farm' },
    zombies: [{ room: 'kitchen', x: -1.2, z: -2.2 }, { room: 'bed', x: 1.9, z: -2.6, chance: 0.6 }, { room: 'living', x: -1.5, z: 0.6, night: true }],
    note: { x: -3.2, z: -1.5, name: L('농부의 쪽지', 'Farmer\'s note'), body: L('연장은 붉은 헛간 안 농기구함에 있다.\n헛간 옆문은 잠그지 않는다. 안에 짐승 말고 다른 것이 들었으니 불을 켜고 들어갈 것.', 'The tools are in the farm tool chest inside the red barn.\nThe barn side door stays unlocked. Something other than animals is in there, so go in with a light on.') },
  },
  {
    id: 'woodhouse', name: L('숲가의 집', 'House by the woods'), plan: brokenHouse, mirror: true, paint: ['#8e9282', '#84897c'], win: ['broken', 'boarded', 'broken'],
    door: { x: -83, z: 47, color: DOOR[3] }, debris: 14, dark: 0.5, sure: { wardrobe: ['cloth', 2] },
    zombies: [{ room: 'bed', x: -3.0, z: -2.0 }, { room: 'store', x: -2.6, z: 0.4, kind: 'crawler' }, { room: 'living', x: 2.9, z: 0.2, night: true }],
    note: { x: -3.7, z: 3.4, name: L('젖은 메모', 'Wet memo'), body: L('교회에 사람들이 모인다고 한다. 구호품도 거기 있다.\n옆문으로 들어오라고 했다.', 'They say people are gathering at the church. The relief supplies are there too.\nWe were told to come in by the side door.') },
  },
  {
    id: 'woodcabin', name: L('길가의 작은 집', 'Small roadside house'), plan: smallHouse, mirror: true, paint: ['#a39a86', '#93978a'], win: ['boarded', 'glass', 'boarded'],
    door: { x: -69, z: 48.5, color: DOOR[1] }, sure: { bathcab: ['bandage', 2] },
    zombies: [{ room: 'living', x: 1.4, z: 0.4 }, { room: 'bed', x: 1.1, z: -1.4, chance: 0.5 }, { room: 'living', x: -2.4, z: 0.1, night: true }],
    note: { x: -1.4, z: 1.1, name: L('식탁 위 쪽지', 'Note on the table'), body: L('구호 텐트가 비었다. 약은 욕실 수납장에 옮겨 둔다.', 'The relief tent is empty. Moving the medicine to the bathroom cabinet.') },
  },
  {
    id: 'culdesac', name: L('하늘색 집', 'Sky-blue house'), plan: wideHouse, mirror: true, paint: ['#97a0a3', '#a2988a'], win: ['glass', 'boarded', 'glass', 'broken'],
    door: { x: 20, z: -71, color: DOOR[0] }, sure: { wardrobe: ['jacket', 1] },
    zombies: [{ room: 'living', x: 1.6, z: 0.6 }, { room: 'kitchen', x: 1.2, z: -2.4, chance: 0.6 }, { room: 'bed', x: -1.9, z: -2.4, night: true }],
    note: { x: 3.2, z: -1.5, name: L('이웃에게', 'To my neighbors'), body: L('검문소에서 막혀 돌아왔습니다. 통신탑 쪽 길은 뚫려 있대요.\n옷장의 겉옷은 가져가셔도 됩니다.', 'We were turned back at the checkpoint. They say the road by the radio tower is open.\nYou may take the jacket in the wardrobe.') },
  },
  {
    id: 'suburbhouse', name: L('교외 이층집', 'Suburban two-story house'), plan: tallHouse, mirror: true, paint: ['#a69c8c', '#8c8d80'], win: ['broken', 'glass', 'boarded'],
    // 바깥 그림의 현관은 가운데에서 동쪽으로 1.25m다. 안은 뒤집혀 있어도 드나드는 데는 상관없다.
    door: { x: 35.25, z: -70.5, color: DOOR[2] }, sure: { desk: ['tape', 1] },
    zombies: [{ room: 'living', x: -2.7, z: 0.3 }, { room: 'kitchen', x: -3.6, z: -1.6, chance: 0.7 }, { room: 'study', x: 2.6, z: 1.2, night: true, runner: 0.4 }],
    note: { x: 3.5, z: 3.05, name: L('아이의 그림', 'Child\'s drawing'), body: L('집, 커다란 해, 손을 잡은 네 사람.\n뒷면에 어른 글씨: "학교 체육관으로 간다. 먼저 가 있을게."', 'A house, a huge sun, four people holding hands.\nOn the back, in an adult\'s hand: "Going to the school gym. I\'ll be there first."') },
  },
  {
    id: 'northhouse', name: L('학교 앞 집', 'House by the school'), plan: wideHouse, paint: ['#9c9684', '#8a8f8a'], win: ['broken', 'boarded'],
    door: { x: 13.5, z: -125, color: DOOR[3] }, debris: 12, dark: 0.5, sure: { bathcab: ['antiseptic', 1] },
    zombies: [{ room: 'living', x: -1.5, z: 0.6 }, { room: 'bed', x: 1.9, z: -2.6 }, { room: 'kitchen', x: -1.0, z: -2.2, night: true }],
    note: { x: -3.2, z: -1.5, name: L('선생님의 쪽지', 'Teacher\'s note'), body: L('아이들을 체육관에 모았다. 문을 닫아걸었지만 안에서 한 명이 물렸다.\n체육관 문을 열지 마시오.', 'I gathered the children in the gym. We barred the doors, but one was bitten inside.\nDo not open the gym doors.') },
  },
];

function home(h: Home, i: number): BuildingDef {
  const base = h.plan(h), p = h.mirror ? mirrored(base) : base;
  return {
    id: h.id, name: h.name, ...origin(FIRST + i), ...p,
    door: { x: h.door.x, z: h.door.z + 0.02, stand: { x: h.door.x, z: h.door.z + (h.door.gap ?? 1.05) } },
    mood: { lamp: '#ffcf8a', window: '#dfe6d8', dark: h.dark ?? 0.55 }, echo: 1, leak: 0.55,
    art: { exterior: { y: 0.45, w: 1.0, h: 2.1, color: h.door.color, inset: HOUSE_DOOR_INSET }, papers: 7, debris: h.debris ?? 5, litter: ['can', 'debris'] },
    furniture: [...p.furniture, ...(h.extra ?? [])],
    loot: [
      ...p.loot.map(l => {
        const part = l.id.slice(h.id.length + 1), sure = h.sure?.[part], table = h.tables?.[part];
        return { ...l, ...(table ? { table } : {}), ...(sure ? { guaranteed: [{ item: sure[0], n: sure[1] }] } : {}) };
      }),
      memo(`${h.id}-memo`, h.note.name, h.note.x, h.note.z, { title: h.note.name, body: h.note.body }),
    ],
    zombies: h.zombies,
  };
}

const LANDMARK_DEFS: BuildingDef[] = [
  // ── 교회(−111.8, 24): 신도석 두 줄과 제단, 제의실, 종탑 밑. 피난처였다가 무너졌다. 구호품 상자는 바깥 옆문을 뒤지던 것을
  //    안으로 옮겼다(ID 그대로라 옛 세이브의 내용물이 이어진다).
  {
    id: 'church', name: L('교회', 'Church'), ...origin(FIRST + HOMES.length), w: 16, d: 9,
    door: { x: -108.75, z: 28.92, stand: { x: -108.75, z: 29.95 } }, entry: { x: 3, z: 3.65 },
    mood: { lamp: '#ffd9a0', window: '#c9d2e6', dark: 0.6 }, echo: 1.4, leak: 0.5,
    art: { exterior: { y: 0, w: 0.96, h: 2.1, color: '#4a382a', inset: 0.33 }, papers: 16, debris: 8, litter: ['debris', 'can'] },
    rooms: [
      { id: 'nave', name: L('예배당', 'Nave'), rects: [[-8, -4.5, 5, 4.5]], floor: 'wood', paint: '#b7b1a2', lamps: [{ x: -5.6, z: 0, kind: 'bulb' }, { x: 0.8, z: 0, kind: 'bulb', broken: true }] },
      { id: 'vestry', name: L('제의실', 'Vestry'), rects: [[5, -4.5, 8, 0]], floor: 'wood', paint: '#9a917f', lamps: [{ x: 6.4, z: -2.2, kind: 'bulb' }] },
      { id: 'bell', name: L('종탑 밑', 'Under the bell tower'), rects: [[5, 0, 8, 4.5]], floor: 'concrete', paint: '#8d8a80' },
    ],
    walls: [
      { x0: -8, z0: -4.5, x1: 8, z1: -4.5, open: [{ at: -5.4, w: 0.9, window: 'glass' }, { at: -2.4, w: 0.9, window: 'boarded' }, { at: 0.6, w: 0.9, window: 'glass' }, { at: 6.5, w: 0.8, window: 'glass' }] },
      { x0: -8, z0: 4.5, x1: 8, z1: 4.5, open: [{ at: 3, w: 1.1, door: 'church-side' }, { at: -5.4, w: 0.9, window: 'broken' }, { at: -2.4, w: 0.9, window: 'glass' }, { at: 0.4, w: 0.9, window: 'boarded' }] },
      { x0: -8, z0: -4.5, x1: -8, z1: 4.5, open: [{ at: 0, w: 1.4, window: 'glass' }] },
      { x0: 8, z0: -4.5, x1: 8, z1: 4.5 },
      { x0: 5, z0: -4.5, x1: 5, z1: 4.5, open: [{ at: -2.2, w: 1.0, door: 'church-vestry' }, { at: 1.8, w: 1.0, door: 'church-bell' }] },
      { x0: 5, z0: 0, x1: 8, z1: 0 },
    ],
    doors: [
      { id: 'church-side', name: L('교회 옆문', 'Church side door'), x: 3, z: 4.5, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, hp: 120 },
      { id: 'church-vestry', name: L('제의실 문', 'Vestry door'), x: 5, z: -2.2, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 70 },
      { id: 'church-bell', name: L('종탑 문', 'Bell tower door'), x: 5, z: 1.8, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 70 },
    ],
    furniture: [
      ...[-3.6, -2.1, -0.6, 0.9].flatMap(x => [-2.3, 2.3].map(z => F('pew', x, z, 0.65, 2.6, WEST))),
      F('altar', -6.4, 0, 0.9, 2.2, EAST), F('rug', -3.0, 0, 5.4, 1.2, SOUTH, { solid: false }),
      F('cot', 3.4, -3.8, 1.9, 0.8), F('chairDown', -5.0, 3.3, 0.8, 0.5, EAST),
      F('bookshelf', 7.72, -1.2, 0.45, 1.6, WEST), F('smallTable', 6.4, -3.8, 0.8, 0.8), F('boxes', 7.3, 3.9, 1.2, 0.8), F('stairs', 7.4, 1.3, 0.9, 2.2, WEST),
    ],
    loot: [
      lootAt('w-church-door', 'crate', L('교회 구호품 상자', 'Church relief crate'), -7.0, -3.6, 1.0, 0.8, SOUTH, 'churchAid'),
      lootAt('church-wardrobe', 'wardrobe', L('제의실 옷장', 'Vestry wardrobe'), 7.65, -3.3, 0.6, 1.3, WEST, 'bedroom'),
      lootAt('church-bag', 'duffel', L('피난민의 가방', 'Refugee\'s bag'), 1.9, -3.9, 0.9, 0.5, SOUTH, 'travel'),
      lootAt('church-crate', 'crate', L('종탑 밑 상자', 'Crate under the bell tower'), 5.6, 3.9, 0.9, 0.8, NORTH, 'reliefTent'),
      memo('church-memo', L('제단 위 공책', 'Notebook on the altar'), -6.4, 0.5, { title: L('제단 위 공책', 'Notebook on the altar'), body: L('첫째 날 마흔두 명. 셋째 날 서른한 명. 다섯째 날부터 세지 않았다.\n종은 치지 마시오. 소리를 듣고 몰려온다.', 'Day one, forty-two people. Day three, thirty-one. From day five I stopped counting.\nDo not ring the bell. They hear it and come.') }),
    ],
    zombies: [
      { room: 'nave', x: -4.6, z: 0.2 }, { room: 'nave', x: -1.3, z: -0.2 }, { room: 'nave', x: 2.6, z: -2.0, chance: 0.7 }, { room: 'vestry', x: 6.2, z: -2.0 },
      { room: 'bell', x: 6.2, z: 2.6, chance: 0.5 }, { room: 'nave', x: -6.6, z: 2.6, night: true }, { room: 'nave', x: 2.6, z: 0.2, night: true, runner: 0.4 },
    ],
  },
  // ── 붉은 헛간(−74, 90): 외양간 칸 셋, 건초, 농기구실. 바깥 쪽문을 뒤지던 것은 안의 상자로 옮겼다(ID 그대로).
  {
    id: 'barn', name: L('붉은 헛간', 'Red barn'), ...origin(FIRST + HOMES.length + 1), w: 12, d: 9,
    door: { x: -74, z: 94.52, stand: { x: -74, z: 95.55 } }, entry: { x: 0, z: 3.65 },
    mood: { lamp: '#ffb867', window: '#d8cfb4', dark: 0.62 }, echo: 1.2, leak: 0.75,
    art: { exterior: { y: 0.3, w: 1.1, h: 2.1, color: '#4e2b22', inset: HOUSE_DOOR_INSET }, papers: 2, debris: 14, litter: ['plank', 'debris'] },
    rooms: [
      { id: 'floor', name: L('헛간 안', 'Barn floor'), rects: [[-6, -4.5, 2.4, 4.5], [2.4, -4.5, 6, 0.6]], floor: 'concrete', paint: '#7d4a3b', lamps: [{ x: -1.8, z: 1.4, kind: 'bulb' }, { x: 3.8, z: -1.2, kind: 'bulb', broken: true }] },
      { id: 'tool', name: L('농기구실', 'Farm tool room'), rects: [[2.4, 0.6, 6, 4.5]], floor: 'concrete', paint: '#86705c', lamps: [{ x: 4.2, z: 2.6, kind: 'bulb' }] },
    ],
    walls: [
      { x0: -6, z0: -4.5, x1: 6, z1: -4.5, open: [{ at: -4.2, w: 0.9, window: 'broken' }, { at: 0, w: 0.9, window: 'boarded' }, { at: 4.2, w: 0.9, window: 'broken' }] },
      { x0: -6, z0: 4.5, x1: 6, z1: 4.5, open: [{ at: 0, w: 1.2, door: 'barn-side' }] },
      { x0: -6, z0: -4.5, x1: -6, z1: 4.5, open: [{ at: 0.6, w: 3.6, shutter: true }] },
      { x0: 6, z0: -4.5, x1: 6, z1: 4.5, open: [{ at: 2.6, w: 1.0, window: 'boarded' }] },
      { x0: -2.2, z0: -4.5, x1: -2.2, z1: -1.8 }, { x0: 2.0, z0: -4.5, x1: 2.0, z1: -1.8 },
      { x0: 2.4, z0: 0.6, x1: 6, z1: 0.6 },
      { x0: 2.4, z0: 0.6, x1: 2.4, z1: 4.5, open: [{ at: 2.4, w: 1.1, door: 'barn-tool' }] },
    ],
    doors: [
      { id: 'barn-side', name: L('헛간 옆문', 'Barn side door'), x: 0, z: 4.5, axis: 'x', w: 1.2, kind: 'normal', start: 'closed', entrance: true, hp: 90 },
      { id: 'barn-tool', name: L('농기구실 문', 'Farm tool room door'), x: 2.4, z: 2.4, axis: 'z', w: 1.1, kind: 'normal', start: 'closed', hp: 70 },
    ],
    furniture: [
      F('hay', -5.1, 3.6, 1.4, 1.2), F('hay', -3.7, 3.8, 1.0, 0.9, SOUTH, { v: 1 }), F('hay', 5.0, -3.9, 1.6, 0.9), F('hay', 3.0, -0.1, 1.0, 0.8, SOUTH, { v: 1 }),
      F('drums', -1.6, -3.9, 0.9, 0.9), F('workbench', 4.3, 1.05, 2.0, 0.7), F('tires', 5.4, 3.9, 0.9, 0.9),
    ],
    loot: [
      lootAt('sw-barn-door', 'crate', L('헛간의 나무 상자', 'Wooden crate in the barn'), -5.2, -3.8, 1.0, 0.8, SOUTH, 'farmBarn'),
      lootAt('barn-lumber', 'lumber', L('널빤지 더미', 'Pile of planks'), 0.4, -3.9, 1.6, 0.7, SOUTH, 'salvage', { guaranteed: [{ item: 'planks', n: 2 }] }),
      lootAt('barn-tools', 'toolchest', L('농기구함', 'Farm tool chest'), 5.6, 2.4, 0.6, 1.2, WEST, 'toolroom'),
      memo('barn-memo', L('벽에 붙은 종이', 'Paper on the wall'), 3.6, 1.05, { title: L('벽에 붙은 종이', 'Paper on the wall'), body: L('건초를 옮길 때는 둘이서. 외양간 끝 칸은 비워 둘 것.\n(그 밑에 다른 글씨) 끝 칸에서 소리가 난다. 이제 소가 아니다.', 'Two people to move the hay. Keep the end stall empty.\n(Below, in another hand) There are noises from the end stall. It is not a cow anymore.') }),
    ],
    zombies: [
      { room: 'floor', x: -4.0, z: -2.4 }, { room: 'floor', x: 3.8, z: -2.2, kind: 'crawler' }, { room: 'floor', x: -2.0, z: 0.4, chance: 0.7 }, { room: 'tool', x: 3.8, z: 3.2, chance: 0.5 },
      { room: 'floor', x: 0.0, z: -1.2, night: true, runner: 0.3 },
    ],
  },
];

export const HOME_DEFS: BuildingDef[] = [...HOMES.map(home), ...LANDMARK_DEFS];
