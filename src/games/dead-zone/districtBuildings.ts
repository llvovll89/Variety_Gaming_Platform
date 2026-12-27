import { EAST, F, L as lootAt, memo, NORTH, origin, SOUTH, WEST, type BuildingDef } from './interiorKit';
import { L } from './lang';

/**
 * 구역(14단계)의 들어갈 수 있는 건물 세 채(16단계). 건물마다 거기서만 나오는 것과 거기만의 위험이 하나씩 있다.
 *
 * - 자동차 정비소(동부 산업 지대): 차 부품(타이어·범퍼 철판·호스). 부품 창고 열쇠가 경보 달린 차의 트렁크에 있어, 열려면
 *   경보를 울려야 한다.
 * - 물류 창고(동부 산업 지대): 못·경첩과 목재·고철 대량. 높은 선반 사이로 러너가 돈다. 좋은 것은 사슬 감긴 철창 안에 있다.
 * - 초등학교(북부 주거 외곽): 급식 창고의 식량, 양호실, 등산 배낭. 배낭은 대피소였던 체육관 안쪽에 있고, 거기 무리가 있다.
 *
 * 세이브가 건물을 ID로, 좀비 ID를 목록 순서로 가리키므로 BUILDINGS의 맨 끝에만 덧붙인다. 문은 건물마다 여덟 개까지다.
 */
export const DISTRICT_DEFS: BuildingDef[] = [
  // ── 자동차 정비소(120, 55.5): 접수실, 잠긴 부품 창고, 리프트와 경보 차가 있는 정비 공간.
  {
    id: 'autoshop', name: L('자동차 정비소', 'Auto shop'), ...origin(12), w: 14, d: 8,
    door: { x: 115.4, z: 59.52, stand: { x: 115.4, z: 60.55 } }, entry: { x: -4.6, z: 3.15 },
    mood: { lamp: '#eef0de', window: '#d8d6cc', dark: 0.55 }, echo: 1.2, leak: 0.85,
    place: { risk: 3, riskLabel: L('중간~높음', 'Medium–High'), reward: L('차 부품·렌치', 'Car parts·Wrench'), intro: L('정비 공간의 차에 경보가 걸려 있다. 건드리면 바깥까지 울린다.', 'The car in the service bay has an alarm. Touch it and it rings all the way outside.') },
    rooms: [
      { id: 'office', name: L('접수실', 'Reception'), rects: [[-7, 0.4, -2.4, 4]], floor: 'vinyl', paint: '#b9b5a6', lamps: [{ x: -4.6, z: 2.2, kind: 'tube' }] },
      { id: 'parts', name: L('부품 창고', 'Parts storage'), rects: [[-7, -4, -2.4, 0.4]], floor: 'concrete', paint: '#94918a', lamps: [{ x: -4.7, z: -1.8, kind: 'emergency' }] },
      { id: 'bay', name: L('정비 공간', 'Service bay'), rects: [[-2.4, -4, 7, 4]], floor: 'concrete', paint: '#8d8a80', lamps: [{ x: 0.2, z: 2.6, kind: 'tube' }, { x: 3.4, z: -1, kind: 'bulb', broken: true }] },
    ],
    walls: [
      { x0: -7, z0: -4, x1: 7, z1: -4, open: [{ at: -4.7, w: 1.0, window: 'boarded' }, { at: 1.4, w: 1.4, window: 'glass' }] },
      { x0: -7, z0: 4, x1: 7, z1: 4, open: [{ at: -4.6, w: 1.2, door: 'shop-front' }, { at: 0.2, w: 3.4, shutter: true }, { at: 4.6, w: 3.4, shutter: true }] },
      { x0: -7, z0: -4, x1: -7, z1: 4, open: [{ at: 2.2, w: 1.2, window: 'broken' }] },
      { x0: 7, z0: -4, x1: 7, z1: 4, open: [{ at: 2.4, w: 1.2, window: 'glass' }] },
      { x0: -2.4, z0: -4, x1: -2.4, z1: 4, open: [{ at: 2.4, w: 1.1, door: 'shop-bay' }] },
      { x0: -7, z0: 0.4, x1: -2.4, z1: 0.4, open: [{ at: -4.6, w: 1.0, door: 'shop-parts' }] },
    ],
    doors: [
      { id: 'shop-front', name: L('정비소 문', 'Shop door'), x: -4.6, z: 4, axis: 'x', w: 1.2, kind: 'normal', start: 'closed', entrance: true, glass: true, hp: 80 },
      { id: 'shop-bay', name: L('정비 공간 문', 'Service bay door'), x: -2.4, z: 2.4, axis: 'z', w: 1.1, kind: 'normal', start: 'closed', metal: true, hp: 90 },
      { id: 'shop-parts', name: L('부품 창고 문', 'Parts storage door'), x: -4.6, z: 0.4, axis: 'x', w: 1.0, kind: 'locked', key: 'partsKey', start: 'locked', metal: true, hp: 120 },
    ],
    furniture: [
      F('plant', -6.6, 3.6, 0.5, 0.5), F('filing', -3.0, 0.77, 0.9, 0.5),
      F('parkedCar', 1.3, -0.9, 1.9, 4.2, SOUTH, { v: 2 }), F('carLift', 5.7, -1.2, 2.4, 4.2),
      F('workbench', -1.1, -3.57, 1.8, 0.7), F('tires', 3.3, -3.4, 0.9, 0.9), F('tires', -6.4, -0.2, 0.9, 0.9),
    ],
    loot: [
      lootAt('shop-counter', 'counter', L('접수대', 'Front desk'), -6.5, 1.9, 0.7, 1.6, EAST, 'office'),
      lootAt('shop-car', 'trunk', L('경보 달린 차 트렁크', 'Trunk of the alarmed car'), 1.3, 1.5, 1.7, 0.6, SOUTH, 'shopBay', { solid: false, paint: 2, alarm: true, guaranteed: [{ item: 'partsKey', n: 1 }] }),
      lootAt('shop-toolchest', 'toolchest', L('공구 캐비닛', 'Tool cabinet'), -1.95, -1.0, 0.7, 1.2, EAST, 'shopBay', { guaranteed: [{ item: 'wrench', n: 1 }] }),
      lootAt('shop-toolbox', 'toolbox', L('리프트 옆 공구함', 'Toolbox by the lift'), 3.4, 2.2, 0.7, 0.4, SOUTH, 'tools'),
      lootAt('shop-scrap', 'scrapheap', L('뜯어낸 부품 더미', 'Pile of stripped parts'), 5.9, 2.9, 1.0, 0.9, SOUTH, 'shopBay'),
      lootAt('shop-tires', 'shelf', L('타이어 선반', 'Tire shelf'), -5.8, -3.57, 2.0, 0.7, SOUTH, 'shopParts', { guaranteed: [{ item: 'tire', n: 2 }] }),
      lootAt('shop-body', 'shelf', L('차체 부품 선반', 'Body parts shelf'), -3.4, -3.57, 1.6, 0.7, SOUTH, 'shopParts', { guaranteed: [{ item: 'bumper', n: 1 }] }),
      lootAt('shop-hoses', 'canrack', L('호스·오일 선반', 'Hose·oil shelf'), -6.57, -1.8, 0.7, 1.2, EAST, 'shopParts', { guaranteed: [{ item: 'hose', n: 1 }] }),
      memo('shop-memo', L('접수대 쪽지', 'Front desk note'), -6.5, 1.5, { title: L('접수대 쪽지', 'Front desk note'), body: L('가운데 차 건드리지 말 것. 경보기가 고장 나서 문만 스쳐도 운다. 동네가 다 듣는다.\n부품 창고 열쇠는 그 차 트렁크에 두고 내렸다. 나도 안다. 배터리가 다 닳으면 꺼내자.', 'Do not touch the car in the middle. The alarm is broken and goes off if you brush the door. The whole town hears it.\nI left the parts storage key in that car\'s trunk. I know. Let\'s get it out once the battery dies.') }),
    ],
    zombies: [
      { room: 'bay', x: 3.4, z: -0.8, kind: 'crawler' }, { room: 'bay', x: -0.6, z: -2.2 }, { room: 'bay', x: 3.4, z: -2.2, kind: 'crawler', chance: 0.7 },
      { room: 'parts', x: -4.6, z: -1.8 }, { room: 'bay', x: 5.2, z: 1.6, runner: 0.3, night: true },
    ],
    art: { papers: 8, debris: 10, litter: ['oil', 'part', 'can'] },
  },
  // ── 물류 창고(74, 25): 선반 세 줄 사이 통로, 하역장, 사슬 감긴 철창 보관실, 출고 사무실. 크게 울린다.
  {
    id: 'depot', name: L('물류 창고', 'Logistics warehouse'), ...origin(13), w: 20, d: 14,
    door: { x: 75, z: 32.02, stand: { x: 75, z: 33.05 } }, entry: { x: 1, z: 6.15 },
    mood: { lamp: '#e6ecf4', window: '#cdd4d6', dark: 0.6 }, echo: 1.45, leak: 0.6, tallRacks: true,
    place: { risk: 3, riskLabel: L('중간~높음', 'Medium–High'), reward: L('못·경첩·목재·고철', 'Nails·Hinges·Wood·Scrap'), intro: L('높은 선반이 시야를 막는다. 소리가 크게 울리고, 빠른 놈들이 통로를 돈다.', 'Tall shelves block your view. Sound echoes loudly, and fast ones roam the aisles.') },
    rooms: [
      { id: 'floor', name: L('선반 구역', 'Shelving area'), rects: [[-10, -7, 3.4, 3], [-5, 3, 3.4, 7]], floor: 'concrete', paint: '#8f938f', lamps: [{ x: -4, z: -3.4, kind: 'tube', broken: true }, { x: 1.8, z: 0.4, kind: 'tube' }] },
      { id: 'office', name: L('출고 사무실', 'Shipping office'), rects: [[-10, 3, -5, 7]], floor: 'vinyl', paint: '#b3b0a2', lamps: [{ x: -7.5, z: 5.2, kind: 'tube' }] },
      { id: 'dock', name: L('하역장', 'Loading dock'), rects: [[3.4, -2.2, 10, 7]], floor: 'concrete', paint: '#8f938f', lamps: [{ x: 6.8, z: 2.8, kind: 'tube' }] },
      { id: 'cage', name: L('자재 보관실', 'Materials cage'), rects: [[3.4, -7, 10, -2.2]], floor: 'concrete', paint: '#84877f', lamps: [{ x: 6.8, z: -4.6, kind: 'emergency' }] },
    ],
    walls: [
      { x0: -10, z0: -7, x1: 10, z1: -7, open: [{ at: -6, w: 1.4, window: 'boarded' }, { at: 0, w: 1.4, window: 'broken' }] },
      { x0: -10, z0: 7, x1: 10, z1: 7, open: [{ at: 1, w: 1.3, door: 'depot-front' }, { at: -7.5, w: 1.4, window: 'glass' }] },
      { x0: -10, z0: -7, x1: -10, z1: 7, open: [{ at: -2, w: 1.4, window: 'glass' }] },
      { x0: 10, z0: -7, x1: 10, z1: 7, open: [{ at: -4.5, w: 3.6, shutter: true }, { at: -0.3, w: 3.6, shutter: true }] },
      { x0: -10, z0: 3, x1: -5, z1: 3 },
      { x0: -5, z0: 3, x1: -5, z1: 7, open: [{ at: 5.4, w: 1.0, door: 'depot-office' }] },
      { x0: 3.4, z0: -2.2, x1: 3.4, z1: 7, open: [{ at: 3.2, w: 2.8 }] },
      { x0: 3.4, z0: -7, x1: 3.4, z1: -2.2, bars: true },
      { x0: 3.4, z0: -2.2, x1: 10, z1: -2.2, bars: true, open: [{ at: 6.6, w: 1.2, door: 'depot-cage' }] },
    ],
    doors: [
      { id: 'depot-front', name: L('창고 남쪽 문', 'Warehouse south door'), x: 1, z: 7, axis: 'x', w: 1.3, kind: 'normal', start: 'closed', entrance: true, metal: true, hp: 110 },
      { id: 'depot-office', name: L('사무실 문', 'Office door'), x: -5, z: 5.4, axis: 'z', w: 1.0, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'depot-cage', name: L('사슬 감긴 철창 문', 'Chained cage door'), x: 6.6, z: -2.2, axis: 'x', w: 1.2, kind: 'breakable', start: 'locked', bars: true, hp: 140 },
    ],
    furniture: [
      F('racking', -6.6, -4.7, 3.6, 0.9), F('racking', -0.2, -4.7, 1.2, 0.9),
      F('racking', -5.4, -2.2, 1.2, 0.9), F('racking', -1.4, -2.2, 3.6, 0.9),
      F('racking', -6.6, 0.3, 3.6, 0.9), F('racking', -0.2, 0.3, 1.2, 0.9),
      F('palletStack', 4.8, -1.3, 1.3, 1.2), F('boxes', 9.2, 6.2, 1.2, 1.0), F('drums', -4.4, 6.4, 0.9, 0.9),
      F('filing', -9.3, 3.4, 0.9, 0.5), F('officeChair', -7.4, 4.35, 0.5, 0.5, NORTH),
    ],
    loot: [
      lootAt('depot-nails', 'shelf', L('철물 선반', 'Hardware shelf'), -2.0, -4.7, 2.4, 0.9, SOUTH, 'depotRack', { guaranteed: [{ item: 'nails', n: 1 }] }),
      lootAt('depot-rack-b', 'shelf', L('공구 자재 선반', 'Tool supplies shelf'), -7.2, -2.2, 2.4, 0.9, SOUTH, 'depotRack'),
      lootAt('depot-rack-c', 'shelf', L('포장 자재 선반', 'Packing supplies shelf'), -2.0, 0.3, 2.4, 0.9, SOUTH, 'depotRack'),
      lootAt('depot-dock', 'pallet', L('하역하다 만 짐', 'Half-unloaded cargo'), 8.9, 3.6, 1.3, 1.2, WEST, 'depotStock', { solid: true }),
      lootAt('depot-cage-lumber', 'lumber', L('목재 묶음', 'Bundle of wood'), 5.0, -6.5, 1.6, 0.7, SOUTH, 'depotStock', { guaranteed: [{ item: 'planks', n: 8 }] }),
      lootAt('depot-cage-scrap', 'scrapheap', L('철판 더미', 'Pile of steel plates'), 7.4, -6.45, 1.2, 0.8, SOUTH, 'depotStock', { guaranteed: [{ item: 'scrap', n: 8 }] }),
      lootAt('depot-cage-chest', 'toolchest', L('철물 캐비닛', 'Hardware cabinet'), 9.57, -4.4, 0.7, 1.2, WEST, 'depotRack', { guaranteed: [{ item: 'nails', n: 3 }, { item: 'hinge', n: 3 }] }),
      lootAt('depot-desk', 'desk', L('출고 책상', 'Shipping desk'), -7.4, 3.45, 1.4, 0.7, SOUTH, 'office'),
      lootAt('depot-locker', 'locker', L('작업자 사물함', 'Worker locker'), -9.67, 5.6, 0.5, 1.0, EAST, 'locker'),
      memo('depot-memo', L('출고 일지', 'Shipping log'), -7.0, 3.45, { title: L('출고 일지', 'Shipping log'), body: L('못, 경첩, 철판은 철창 보관실로 옮겼다. 열쇠를 잃어버려서 사슬로 감아 뒀으니 끊고 들어갈 것.\n안에서는 뛰지 마라. 한 번 소리가 나면 창고 끝까지 울린다. 선반 저쪽에서 먼저 듣는다.', 'Moved the nails, hinges and steel plates to the cage. I lost the key and wrapped it in chain, so break it to get in.\nDo not run inside. One noise echoes to the far end of the warehouse. They hear it first from behind the shelves.') }),
    ],
    zombies: [
      { room: 'floor', x: -4.0, z: -3.4, kind: 'runner' }, { room: 'floor', x: -7.4, z: -6.0, kind: 'runner' }, { room: 'floor', x: 1.9, z: -4.4, runner: 0.5 },
      { room: 'floor', x: -9.1, z: 1.8 }, { room: 'dock', x: 7.0, z: 0.6, runner: 0.5 }, { room: 'cage', x: 7.0, z: -4.4, kind: 'crawler' },
      { room: 'office', x: -8.2, z: 5.8, chance: 0.5 }, { room: 'floor', x: -4.0, z: -0.9, night: true, runner: 0.6 }, { room: 'dock', x: 8.4, z: 5.4, night: true },
    ],
    art: { exterior: { y: 0.25, w: 1.2, h: 2.2, color: '#5b666a' }, metal: true, papers: 8, debris: 12, litter: ['box', 'plank', 'paper'] },
  },
  // ── 초등학교(47, −134): 긴 복도 남쪽에 교실·양호실·교무실, 북쪽에 대피소였던 체육관과 급식실·잠긴 급식 창고.
  {
    id: 'school', name: L('초등학교', 'Elementary school'), ...origin(14), w: 26, d: 16,
    door: { x: 47.7, z: -128.98, stand: { x: 47.7, z: -127.95 } }, entry: { x: 0.7, z: 7.15 },
    mood: { lamp: '#f2ecd6', window: '#d6dad2', dark: 0.55 }, echo: 1.25, leak: 0.7,
    place: { risk: 4, riskLabel: L('높음', 'High'), reward: L('식량·의료품·등산 배낭', 'Food·Medical supplies·Hiking backpack'), intro: L('대피소로 쓰던 학교. 체육관에 들어간 사람들이 아직 거기 있다.', 'A school that served as an evacuation shelter. The people who went into the gym are still there.') },
    rooms: [
      { id: 'hall', name: L('복도', 'Hallway'), rects: [[-13, 1.8, 13, 4.4], [-3, 4.4, 3.4, 8]], floor: 'vinyl', paint: '#c3bfa9', lamps: [{ x: 0.2, z: 5.8, kind: 'tube' }, { x: -9, z: 3.1, kind: 'tube', broken: true }, { x: 9, z: 3.1, kind: 'emergency' }] },
      { id: 'class', name: L('1학년 교실', 'First-grade classroom'), rects: [[-13, 4.4, -3, 8]], floor: 'wood', paint: '#c9c0a0', lamps: [{ x: -8, z: 6.2, kind: 'tube' }] },
      { id: 'nurse', name: L('양호실', 'Nurse\'s office'), rects: [[3.4, 4.4, 8.6, 8]], floor: 'tile', paint: '#c4d0c8', lamps: [{ x: 6, z: 6, kind: 'tube' }] },
      { id: 'staff', name: L('교무실', 'Staff room'), rects: [[8.6, 4.4, 13, 8]], floor: 'carpet', paint: '#b8b29c', lamps: [{ x: 10.8, z: 6.2, kind: 'tube' }] },
      { id: 'gym', name: L('체육관 대피소', 'Gym evacuation shelter'), rects: [[-13, -8, 3, 1.8]], floor: 'wood', paint: '#b3a88a', lamps: [{ x: -9, z: -3, kind: 'emergency' }, { x: -1.5, z: -3, kind: 'emergency' }] },
      { id: 'cafe', name: L('급식실', 'Cafeteria'), rects: [[3, -4, 13, 1.8]], floor: 'tile', paint: '#c6c8ba', lamps: [{ x: 8.4, z: -1, kind: 'tube', broken: true }] },
      { id: 'pantry', name: L('급식 창고', 'Cafeteria storage'), rects: [[3, -8, 13, -4]], floor: 'concrete', paint: '#9d9c92', lamps: [{ x: 8, z: -6, kind: 'emergency' }] },
    ],
    walls: [
      { x0: -13, z0: -8, x1: 13, z1: -8, open: [{ at: -10, w: 1.6, window: 'boarded' }, { at: -5, w: 1.6, window: 'broken' }, { at: 0, w: 1.6, window: 'boarded' }] },
      { x0: -13, z0: 8, x1: 13, z1: 8, open: [{ at: 0.7, w: 1.3, door: 'school-front' }, { at: -10, w: 1.8, window: 'glass' }, { at: -6, w: 1.8, window: 'broken' }, { at: 6, w: 1.6, window: 'glass' }, { at: 10.8, w: 1.6, window: 'boarded' }] },
      { x0: -13, z0: -8, x1: -13, z1: 8, open: [{ at: 3.1, w: 1.4, window: 'broken' }] },
      { x0: 13, z0: -8, x1: 13, z1: 8, open: [{ at: 3.1, w: 1.4, window: 'glass' }] },
      { x0: -13, z0: 1.8, x1: 13, z1: 1.8, open: [{ at: -5, w: 1.6, door: 'school-gym' }, { at: 8, w: 1.4, door: 'school-cafe' }] },
      { x0: -13, z0: 4.4, x1: -3, z1: 4.4, open: [{ at: -8, w: 1.1, door: 'school-class' }] },
      { x0: 3.4, z0: 4.4, x1: 13, z1: 4.4, open: [{ at: 6, w: 1.1, door: 'school-nurse' }, { at: 10.8, w: 1.1, door: 'school-staff' }] },
      { x0: -3, z0: 4.4, x1: -3, z1: 8 },
      { x0: 3.4, z0: 4.4, x1: 3.4, z1: 8 },
      { x0: 8.6, z0: 4.4, x1: 8.6, z1: 8 },
      { x0: 3, z0: -8, x1: 3, z1: 1.8 },
      { x0: 3, z0: -4, x1: 13, z1: -4, open: [{ at: 10, w: 1.1, door: 'school-pantry' }] },
    ],
    doors: [
      { id: 'school-front', name: L('학교 정문', 'School front door'), x: 0.7, z: 8, axis: 'x', w: 1.3, kind: 'normal', start: 'closed', entrance: true, glass: true, hp: 90 },
      { id: 'school-class', name: L('교실 문', 'Classroom door'), x: -8, z: 4.4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'school-nurse', name: L('양호실 문', 'Nurse\'s office door'), x: 6, z: 4.4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'school-staff', name: L('교무실 문', 'Staff room door'), x: 10.8, z: 4.4, axis: 'x', w: 1.1, kind: 'normal', start: 'closed', hp: 60 },
      { id: 'school-gym', name: L('체육관 문', 'Gym door'), x: -5, z: 1.8, axis: 'x', w: 1.6, kind: 'normal', start: 'closed', metal: true, hp: 130 },
      { id: 'school-cafe', name: L('급식실 문', 'Cafeteria door'), x: 8, z: 1.8, axis: 'x', w: 1.4, kind: 'normal', start: 'closed', hp: 80 },
      { id: 'school-pantry', name: L('급식 창고 문', 'Cafeteria storage door'), x: 10, z: -4, axis: 'x', w: 1.1, kind: 'locked', key: 'pantryKey', start: 'locked', metal: true, hp: 130 },
    ],
    furniture: [
      F('shoeRack', -2.68, 6.4, 0.4, 1.6, EAST), F('seatRow', 3.0, 6.4, 0.6, 1.8, WEST),
      F('schoolDesk', -11.4, 5.8, 0.7, 0.8, WEST), F('schoolDesk', -9.9, 5.8, 0.7, 0.8, WEST), F('schoolDesk', -9.9, 7.3, 0.7, 0.8, WEST, { v: 1 }),
      F('schoolDesk', -6.1, 5.8, 0.7, 0.8, WEST), F('schoolDesk', -6.1, 7.3, 0.7, 0.8, WEST), F('schoolDesk', -4.6, 7.3, 0.7, 0.8, WEST, { v: 1 }),
      F('hospBed', 4.3, 6.9, 1.0, 2.0), F('filing', 9.2, 7.6, 0.9, 0.5, NORTH),
      F('hoop', -12.6, -3, 0.6, 1.8, EAST),
      F('cot', -10.6, -6.8, 0.9, 2.0), F('cot', -8.4, -6.8, 0.9, 2.0, SOUTH, { v: 1 }), F('cot', -6.2, -6.8, 0.9, 2.0), F('cot', -9.6, -2.6, 0.9, 2.0, SOUTH, { v: 1 }),
      F('cot', -7.4, -2.6, 0.9, 2.0), F('cot', -1.4, -2.6, 0.9, 2.0, SOUTH, { v: 1 }),
      F('lunchTable', 5.2, -2.6, 2.6, 1.5), F('lunchTable', 5.2, 0.3, 2.6, 1.5, SOUTH, { v: 1 }),
      F('boxes', 12.3, -4.9, 1.0, 1.0),
    ],
    loot: [
      lootAt('school-class-locker', 'locker', L('학급 사물함', 'Class lockers'), -3.35, 5.6, 0.5, 1.4, WEST, 'schoolClass'),
      lootAt('school-medcab', 'medcab', L('양호실 약품장', 'Nurse\'s medicine cabinet'), 8.15, 6.3, 0.7, 1.2, WEST, 'schoolNurse', { guaranteed: [{ item: 'antiseptic', n: 1 }] }),
      lootAt('school-nurse-desk', 'desk', L('양호 선생님 책상', 'School nurse\'s desk'), 6.3, 7.5, 1.2, 0.7, NORTH, 'schoolNurse'),
      lootAt('school-staff-desk', 'desk', L('급식 담당 책상', 'Cafeteria manager\'s desk'), 12.57, 6.4, 0.7, 1.4, WEST, 'office', { guaranteed: [{ item: 'pantryKey', n: 1 }] }),
      lootAt('school-gym-pack', 'luggage', L('대피소에 남은 짐', 'Luggage left in the evacuation shelter'), -3.6, -7.2, 0.9, 0.7, SOUTH, 'travel', { solid: true, guaranteed: [{ item: 'hikingPack', n: 1 }] }),
      lootAt('school-gym-aid', 'crate', L('구호 물자 상자', 'Relief supplies crate'), 1.9, -7.4, 0.9, 0.8, SOUTH, 'churchAid'),
      lootAt('school-gym-locker', 'locker', L('체육 용구함', 'Sports equipment locker'), -12.67, 0.6, 0.5, 1.2, EAST, 'schoolClass'),
      lootAt('school-counter', 'counter', L('배식대', 'Serving counter'), 12.57, -1.4, 0.7, 2.2, WEST, 'schoolFood'),
      lootAt('school-fridge', 'cooler', L('급식실 냉장고', 'Cafeteria fridge'), 12.57, 0.9, 0.7, 1.2, WEST, 'schoolFood'),
      lootAt('school-pantry-cans', 'shelf', L('통조림 선반', 'Canned food shelf'), 5.0, -7.57, 2.4, 0.7, SOUTH, 'schoolStock', { guaranteed: [{ item: 'canned', n: 5 }] }),
      lootAt('school-pantry-water', 'shelf', L('생수 선반', 'Bottled water shelf'), 8.4, -7.57, 2.4, 0.7, SOUTH, 'schoolStock', { guaranteed: [{ item: 'water', n: 5 }] }),
      lootAt('school-pantry-crate', 'crate', L('비상 급식 상자', 'Emergency meal crate'), 12.3, -7.3, 0.9, 0.8, SOUTH, 'schoolStock', { guaranteed: [{ item: 'ration', n: 2 }] }),
      memo('school-memo', L('대피소 명부', 'Evacuation shelter roster'), 12.57, 6.0, { title: L('대피소 명부', 'Evacuation shelter roster'), body: L('체육관 84명. 첫째 주에 급식 창고를 잠갔다. 열쇠는 내 책상 서랍.\n둘째 주, 안쪽 침대에서 한 명이 열이 났다. 문을 닫아 달라고 한 건 그 사람들이다.\n배낭 하나를 꾸려 두고 못 가져왔다. 체육관 맨 안쪽에 있다. 필요한 사람이 가져가길.', '84 people in the gym. Locked the cafeteria storage in the first week. The key is in my desk drawer.\nSecond week, someone in the back beds ran a fever. They were the ones who asked us to shut the door.\nI packed a backpack and could not bring it out. It is at the very back of the gym. Whoever needs it, take it.') }),
    ],
    zombies: [
      { room: 'gym', x: -4.0, z: -5.2, kind: 'screamer' }, { room: 'gym', x: -9.4, z: -4.6 }, { room: 'gym', x: -5.4, z: -3.6 }, { room: 'gym', x: 0.6, z: -4.4 },
      { room: 'gym', x: -11.4, z: -0.6 }, { room: 'gym', x: 0.8, z: -0.4, runner: 0.4 }, { room: 'gym', x: -7.2, z: -0.4, chance: 0.6 },
      { room: 'hall', x: -9.6, z: 3.1 }, { room: 'hall', x: 11.4, z: 3.1, chance: 0.6 }, { room: 'cafe', x: 8.6, z: -2.0 }, { room: 'class', x: -8.0, z: 6.6, chance: 0.7 },
      { room: 'pantry', x: 6.6, z: -5.8, kind: 'crawler' }, { room: 'nurse', x: 6.6, z: 6.0, night: true }, { room: 'gym', x: -2.8, z: -0.8, night: true },
    ],
    art: { exterior: { y: 0.4, w: 1.25, h: 2.3, color: '#55665d', inset: 0.42 }, papers: 26, debris: 12, litter: ['paper', 'bag', 'box', 'can'] },
  },
];
