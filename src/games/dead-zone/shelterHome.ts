import { EAST, F, HOUSE_DOOR_INSET, memo, NORTH, origin, SOUTH, WEST, type BuildingDef, type DoorDef } from './interiorKit';
import { L } from './lang';

/**
 * 쉘터 집의 실내(24단계). 바깥 그림(art/buildings.ts의 house)과 같은 11×8이고, 문과 창 자리도 그림과 같다.
 *
 * 안에 숨어도 습격은 피하지 못한다: 습격 무리는 현관문과 판자로 막은 창 둘(home.windows)로 나뉘어 와서 뜯고 들어온다
 * (indoor.ts의 siege). 부서진 곳은 안에서 재료로 고친다. 창고·작업대·시설은 지금처럼 마당에 짓는다.
 *
 * 세이브가 좀비 ID를 건물 순서로 가리키므로 BUILDINGS의 맨 끝에 붙는다.
 */

/** 쉘터 집의 가운데(world.ts의 shelter 물체와 같다). */
const AT = { x: -30, z: 31 } as const;

const window_ = (id: string, name: string, x: number, z: number, axis: 'x' | 'z'): DoorDef => ({ id, name, x, z, axis, w: 1.05, kind: 'normal', start: 'closed', hp: 260 });
const WINDOWS = [window_('shelter-win-south', L('남쪽 창', 'South window'), -4.125, 4, 'x'), window_('shelter-win-east', L('동쪽 창', 'East window'), 5.5, 2.667, 'z')];

export const SHELTER_DEF: BuildingDef = {
  id: 'shelter', name: L('쉘터', 'Shelter'), ...origin(26), w: 11, d: 8,
  door: { x: -28.625, z: 35.02, stand: { x: -28.625, z: 36.1 } }, entry: { x: 1.375, z: 3.15 },
  mood: { lamp: '#ffcf8a', window: '#dfe6d8', dark: 0.35 }, echo: 1, leak: 0.55,
  art: { exterior: { y: 0.45, w: 1.0, h: 2.1, inset: HOUSE_DOOR_INSET }, papers: 3, debris: 1, litter: ['can'] },
  home: {
    at: AT, windows: WINDOWS,
    bed: { x: 4.5, z: -2.75, w: 1.6, d: 2.2, name: L('침대', 'Bed'), side: { x: 3.2, z: -2.6 } },
  },
  rooms: [
    { id: 'living', name: L('거실', 'Living room'), rects: [[-5.5, -0.4, 5.5, 4]], floor: 'wood', paint: '#a89f8a', lamps: [{ x: -2.6, z: 1.8, kind: 'bulb' }, { x: 2.8, z: 1.8, kind: 'bulb' }] },
    { id: 'store', name: L('창고방', 'Storeroom'), rects: [[-5.5, -4, -1.6, -0.4]], floor: 'concrete', paint: '#8f8c80', lamps: [{ x: -3.5, z: -2.2, kind: 'bulb', broken: true }] },
    { id: 'kitchen', name: L('주방', 'Kitchen'), rects: [[-1.6, -4, 1.2, -0.4]], floor: 'tile', paint: '#b3ab95' },
    { id: 'bed', name: L('침실', 'Bedroom'), rects: [[1.2, -4, 5.5, -0.4]], floor: 'wood', paint: '#94a09a', lamps: [{ x: 3.1, z: -2.1, kind: 'bulb' }] },
  ],
  walls: [
    { x0: -5.5, z0: -4, x1: 5.5, z1: -4, open: [{ at: -3.5, w: 1.0, window: 'boarded' }, { at: -0.2, w: 0.9, window: 'boarded' }, { at: 2.6, w: 1.0, window: 'boarded' }] },
    { x0: -5.5, z0: 4, x1: 5.5, z1: 4, open: [{ at: -4.125, w: 1.05, window: 'boarded', breach: 'shelter-win-south' }, { at: -1.375, w: 1.05, window: 'boarded' }, { at: 1.375, w: 1.1, door: 'shelter-front' }, { at: 4.125, w: 1.05, window: 'boarded' }] },
    { x0: -5.5, z0: -4, x1: -5.5, z1: 4, open: [{ at: 1.8, w: 1.05, window: 'boarded' }] },
    { x0: 5.5, z0: -4, x1: 5.5, z1: 4, open: [{ at: -2.667, w: 1.05, window: 'boarded' }, { at: 2.667, w: 1.05, window: 'boarded', breach: 'shelter-win-east' }] },
    { x0: -5.5, z0: -0.4, x1: 5.5, z1: -0.4, open: [{ at: -3.4, w: 1.0, door: 'shelter-store' }, { at: -0.2, w: 1.6 }, { at: 3.0, w: 1.0, door: 'shelter-bed' }] },
    { x0: -1.6, z0: -4, x1: -1.6, z1: -0.4 },
    { x0: 1.2, z0: -4, x1: 1.2, z1: -0.4 },
  ],
  doors: [
    { id: 'shelter-front', name: L('쉘터 현관문', 'Shelter front door'), x: 1.375, z: 4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', entrance: true, metal: true, hp: 420 },
    { id: 'shelter-store', name: L('창고방 문', 'Storeroom door'), x: -3.4, z: -0.4, axis: 'x', w: 1.0, kind: 'normal', start: 'open', hp: 60 },
    { id: 'shelter-bed', name: L('침실 문', 'Bedroom door'), x: 3.0, z: -0.4, axis: 'x', w: 1.0, kind: 'normal', start: 'open', hp: 120 },
  ],
  furniture: [
    F('sofa', -4.95, 1.5, 0.9, 2.0, EAST), F('coffeeTable', -3.8, 1.5, 0.6, 1.1, EAST), F('rug', -3.7, 1.5, 2.2, 1.7, SOUTH, { solid: false, v: 1 }),
    F('bookshelf', -2.0, -0.08, 1.3, 0.45), F('shoeRack', 2.7, 3.75, 0.8, 0.32, NORTH),
    F('diningTable', 3.3, 1.1, 1.4, 0.8), F('chair', 2.35, 1.1, 0.45, 0.45, EAST), F('chair', 4.25, 1.1, 0.45, 0.45, WEST),
    F('sink', -0.85, -3.62, 1.2, 0.6), F('stove', 0.2, -3.62, 0.8, 0.6), F('counterRun', 0.88, -3.62, 0.5, 0.6),
    F('bed', 4.5, -2.75, 1.6, 2.2), F('rug', 3.0, -1.6, 1.4, 1.2, SOUTH, { solid: false }), F('smallTable', 1.65, -3.55, 0.7, 0.7),
    F('boxes', -5.0, -3.4, 0.8, 1.0), F('boxes', -2.2, -3.5, 1.0, 0.8, SOUTH, { v: 1 }), F('drums', -4.95, -1.2, 0.8, 0.8),
  ],
  loot: [
    memo('shelter-memo', L('식탁 위 쪽지', 'Note on the table'), 3.3, 1.2, { title: L('식탁 위 쪽지', 'Note on the table'), body: L('밤에 무리가 오면 현관문, 남쪽 창, 동쪽 창부터 뜯는다. 나머지 창은 두 겹으로 막았다.\n집 안에 있다고 안전하지 않다. 목재와 고철을 늘 가지고 있을 것. 뚫린 곳은 안에서 막으면 된다.', 'When the horde comes at night, it tears at the front door, the south window and the east window first. The other windows are boarded twice over.\nBeing indoors does not make you safe. Always carry wood and scrap. Breaches can be patched from inside.') }),
  ],
  zombies: [],
};

/** 창 앞 바깥 자리(세상 좌표): 습격 무리가 서서 뜯는 곳. 벽에서 0.9m 떨어진다. */
export function windowStand(def: BuildingDef, d: DoorDef) {
  const at = def.home!.at;
  return d.axis === 'x' ? { x: at.x + d.x, z: at.z + d.z + Math.sign(d.z) * 0.9 } : { x: at.x + d.x + Math.sign(d.x) * 0.9, z: at.z + d.z };
}

/**
 * 짓지 못하는 자리: 현관 앞과 뜯기는 창 앞. 구조물로 막으면 드나들지 못하거나, 습격 무리가 창에 닿지 못해 안이 안전한 방이 된다.
 * 침대 둘레(BED_CLEAR)처럼 쉘터 건설 판정에 뒤질 곳과 함께 넘긴다.
 */
export const SHELTER_CLEAR = [
  { ...SHELTER_DEF.door.stand, w: 1.2, d: 1.0, name: L('쉘터 현관', 'Shelter entrance') },
  ...WINDOWS.map(d => ({ ...windowStand(SHELTER_DEF, d), w: 1.0, d: 1.0, name: L(`쉘터 ${d.name}`, `Shelter ${d.name.toLowerCase()}`) })),
];
