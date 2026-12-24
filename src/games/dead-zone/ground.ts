import { PLAYER } from './config';
import { crossesSolid, SolidGrid } from './engine';
import { GUNS, type GunId } from './guns';
import { ALL_LOOTABLES, BUILDINGS, staticSolids } from './interiors';
import type { BuildingDef } from './interiorKit';
import { ITEMS, type ItemId, type Stack } from './items';
import { hashId, type Lootable } from './loot';
import { weekRand } from './restock';
import { SHELTER_AREA } from './shelter';
import { seeded, type Solid, type World } from './world';

/**
 * 바닥에 놓인 아이템(27단계). 상자를 뒤지지 않아도 집 안 바닥과 길가에 총·탄약·장비가 보이고, F 한 번에 바로 줍는다.
 *
 * - 판 시드로 자리와 물건을 정한다. 세이브에는 주운 것의 ID만 적고, 이어할 때 같은 시드로 다시 놓는다. 그래서 이 단계
 *   앞의 세이브도 이어하면 바닥에 물건이 놓여 있다.
 * - 재료(목재·고철·천)는 바닥에 놓지 않는다. 재료는 상자에서 나오고, 골라 담는다.
 * - 총 옆에는 늘 그 총의 탄이 있다.
 * - 32단계: 다 주운 묶음은 이틀마다 일부가 같은 자리에서 새 물건이 된다(refillGround). 무엇이 되는지도 판 시드로 정해, 세이브에는
 *   묶음마다 비운 회차와 찬 회차만 적는다.
 */

/** 바닥에 놓을 하나: 줍는 상자(Lootable)와 든 것. */
export interface GroundSpawn {
  loot: Lootable;
  item: Stack;
  /** 묶음의 첫째에만: 묶음 ID, 물건의 결, 곁자리(다시 찰 때 총 옆에 탄을 놓을 곳). */
  bundle?: { id: string; stock: ProfileId; beside: Spot };
}

/** 바닥 아이템이 차지하는 폭(m). 손 닿는 거리는 이 상자의 가장자리까지 잰다. */
export const ITEM_BOX = 0.3;

type Kind = 'gun' | 'ammo' | 'melee' | 'armor' | 'part' | 'medical' | 'food' | 'throw';
type Weighted<K extends string> = readonly (readonly [K, number])[];

interface Profile {
  /** 건물 하나에 놓는 묶음 수(총과 그 탄은 한 묶음). */
  finds: readonly [number, number];
  kinds: Weighted<Kind>;
  guns: Weighted<GunId>;
  armor: Weighted<ItemId>;
  /** 던지는 것(39단계). 없으면 집에 있을 법한 것(HANDMADE). */
  throws?: Weighted<ItemId>;
}

type ProfileId = 'home' | 'shop' | 'work' | 'rural' | 'medical' | 'police' | 'military';

const MELEE: Weighted<ItemId> = [['bat', 3], ['axe', 2], ['knife', 2], ['baton', 1]];
const PART: Weighted<ItemId> = [['reflexSight', 3], ['scope4', 1], ['suppressor', 1.5], ['extMag', 2.5], ['foregrip', 2]];
const MEDICAL: Weighted<ItemId> = [['bandage', 5], ['antiseptic', 2], ['painkillers', 2], ['medkit', 1]];
const FOOD: Weighted<ItemId> = [['canned', 3], ['water', 3], ['jerky', 1], ['soda', 1]];
const HANDMADE: Weighted<ItemId> = [['molotov', 3], ['alarm', 2]];
const ARMY: Weighted<ItemId> = [['grenade', 4], ['alarm', 1]];
const LIGHT: Weighted<ItemId> = [['jacket', 3], ['bikeHelmet', 3], ['schoolBag', 3]];

/** 곳마다 나오는 것이 다르다. 동네 집은 권총, 농가는 사냥총과 산탄총, 경찰서와 군사시설은 연사 총. */
const PROFILES: Record<ProfileId, Profile> = {
  home: { finds: [3, 5], kinds: [['gun', 24], ['ammo', 16], ['melee', 9], ['armor', 13], ['part', 7], ['medical', 18], ['food', 16], ['throw', 6]], guns: [['pistol', 5], ['shotgun', 2], ['smg', 1.5], ['hunter', 1]], armor: LIGHT },
  shop: { finds: [3, 5], kinds: [['gun', 18], ['ammo', 16], ['melee', 10], ['armor', 10], ['part', 6], ['medical', 16], ['food', 26], ['throw', 6]], guns: [['pistol', 5], ['smg', 2], ['shotgun', 1]], armor: LIGHT },
  work: { finds: [4, 6], kinds: [['gun', 20], ['ammo', 20], ['melee', 16], ['armor', 14], ['part', 9], ['medical', 14], ['food', 10], ['throw', 9]], guns: [['shotgun', 3], ['pistol', 3], ['smg', 2]], armor: LIGHT },
  rural: { finds: [3, 5], kinds: [['gun', 24], ['ammo', 18], ['melee', 14], ['armor', 8], ['part', 6], ['medical', 12], ['food', 18], ['throw', 8]], guns: [['hunter', 4], ['shotgun', 4], ['pistol', 2]], armor: LIGHT },
  medical: { finds: [4, 6], kinds: [['gun', 10], ['ammo', 12], ['melee', 6], ['armor', 8], ['part', 4], ['medical', 50], ['food', 10], ['throw', 3]], guns: [['pistol', 3], ['smg', 1]], armor: LIGHT },
  police: { finds: [4, 6], kinds: [['gun', 26], ['ammo', 28], ['melee', 8], ['armor', 14], ['part', 13], ['medical', 12], ['food', 4], ['throw', 15]], guns: [['pistol', 3], ['smg', 4], ['shotgun', 3]], armor: [['policeHelmet', 3], ['policeVest', 2]], throws: ARMY },
  military: { finds: [4, 6], kinds: [['gun', 24], ['ammo', 30], ['melee', 4], ['armor', 14], ['part', 15], ['medical', 12], ['food', 6], ['throw', 18]], guns: [['rifle', 5], ['marksman', 2], ['smg', 2]], armor: [['combatHelmet', 3], ['combatVest', 2]], throws: ARMY },
};

/** 집이 아닌 건물의 결. 여기 없으면 집(home)이다. */
const PROFILE_OF: Partial<Record<BuildingDef['id'], ProfileId>> = {
  pharmacy: 'medical', hospital: 'medical', store: 'shop', market: 'shop', school: 'shop', office: 'work', warehouse: 'work', garage: 'work', autoshop: 'work', depot: 'work',
  lab: 'military', barracks: 'military', police: 'police', lodge: 'rural', farmhouse: 'rural', barn: 'rural', woodhouse: 'rural', woodcabin: 'rural', church: 'rural',
};

/**
 * 총이 꼭 있는 집. 처음 걸어 다니는 동네에서 총을 구경도 못 하는 판이 없게 한다. 셋 다 쉘터에서 걸어서 1분 안쪽이고 문이
 * 잠겨 있지 않다.
 */
export const SURE_GUNS: Partial<Record<BuildingDef['id'], GunId>> = { house: 'pistol', cottage: 'shotgun', store: 'pistol' };

/** 총과 함께(또는 따로) 놓는 탄의 수. */
const AMMO: Record<GunId, readonly [number, number]> = { pistol: [8, 15], smg: [15, 25], shotgun: [4, 8], hunter: [4, 8], marksman: [6, 12], rifle: [12, 24] };
const COUNT: Partial<Record<ItemId, readonly [number, number]>> = { bandage: [1, 3], painkillers: [1, 2], canned: [1, 2], water: [1, 2], jerky: [1, 2], grenade: [1, 2], molotov: [1, 2] };

/** 건물 문 앞과 바깥의 뒤질 곳 둘레에 놓을 확률. */
const DOORSTEP = 0.3, ROADSIDE = 0.2;

function pick<K extends string>(list: Weighted<K>, rand: () => number): K {
  let r = rand() * list.reduce((n, [, w]) => n + w, 0);
  for (const [k, w] of list) { r -= w; if (r < 0) return k; }
  return list[list.length - 1][0];
}
const between = ([lo, hi]: readonly [number, number], rand: () => number) => lo + Math.floor(rand() * (hi - lo + 1));

/** 한 묶음: 총이면 그 탄을 함께 준다. */
function roll(p: Profile, rand: () => number, sure?: GunId): Stack[] {
  const kind = sure ? 'gun' : pick(p.kinds, rand);
  switch (kind) {
    case 'gun': { const g = sure ?? pick(p.guns, rand); return [{ item: g, n: 1 }, { item: GUNS[g].ammo, n: between(AMMO[g], rand) }]; }
    case 'ammo': { const g = pick(p.guns, rand); return [{ item: GUNS[g].ammo, n: between(AMMO[g], rand) }]; }
    default: {
      const item = pick({ melee: MELEE, armor: p.armor, part: PART, medical: MEDICAL, food: FOOD, throw: p.throws ?? HANDMADE }[kind], rand);
      return [{ item, n: between(COUNT[item] ?? [1, 1], rand) }];
    }
  }
}

interface Spot { x: number; z: number }

/** 점에서 물체 가장자리까지의 거리(안이면 0). */
function gap(s: Pick<Solid, 'x' | 'z' | 'w' | 'd' | 'r'>, x: number, z: number) {
  if (s.r !== undefined) return Math.max(0, Math.hypot(s.x - x, s.z - z) - s.r);
  return Math.hypot(Math.max(Math.abs(x - s.x) - (s.w ?? 0) / 2, 0), Math.max(Math.abs(z - s.z) - (s.d ?? 0) / 2, 0));
}

/** (ax, az)에서 손을 뻗어 (bx, bz)에 물건을 놓을 수 있는가: 물체 속이나 그 너머가 아니다. */
export function canLay(ax: number, az: number, bx: number, bz: number, grid: SolidGrid | null): boolean {
  return !grid || (!grid.near(bx, bz, 0.6).some(s => gap(s, bx, bz) < 0.18) && !crossesSolid(ax, az, bx, bz, grid));
}

/**
 * 출입문 안쪽에서 걸어갈 수 있는 자리인가. 침대와 옷장 사이처럼 몸은 들어가도 갈 길이 없는 틈이 있다. 문은 모두 열린 것으로 본다
 * (잠긴 방은 열쇠로 연다).
 */
function walkFrom(b: BuildingDef, solids: readonly Solid[]): (x: number, z: number) => boolean {
  const step = 0.3, W = Math.ceil(b.w / step) + 1, D = Math.ceil(b.d / step) + 1, grid = new SolidGrid(solids, 2);
  const seen = new Uint8Array(W * D), ok = new Uint8Array(W * D), x0 = b.ox - b.w / 2, z0 = b.oz - b.d / 2;
  const first = Math.round((b.entry.x + b.w / 2) / step) * D + Math.round((b.entry.z + b.d / 2) / step), queue = [first];
  seen[first] = 1;
  while (queue.length) {
    const c = queue.pop()!, i = Math.floor(c / D), j = c % D, x = x0 + i * step, z = z0 + j * step;
    if (c !== first && grid.near(x, z, PLAYER.radius).some(s => gap(s, x, z) < PLAYER.radius)) continue;
    ok[c] = 1;
    for (const [a, e] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && e >= 0 && a < W && e < D && !seen[a * D + e]) { seen[a * D + e] = 1; queue.push(a * D + e); }
  }
  return (x, z) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((z - z0) / step);
    return [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].some(([a, e]) => a >= 0 && e >= 0 && a < W && e < D && !!ok[a * D + e]);
  };
}

/** 실내 바닥에서 물건을 놓을 수 있는 자리(세상 좌표). 벽·가구에서 몸이 설 만큼 떨어지고 걸어갈 수 있는 곳만 고른다. 시드와 상관없다. */
const indoorCache = new Map<BuildingDef, Spot[]>();
export function indoorSpots(b: BuildingDef): Spot[] {
  let out = indoorCache.get(b);
  if (out) return out;
  out = [];
  const fixed = staticSolids(b), solids = [...fixed, ...b.loot], walk = walkFrom(b, fixed);
  for (const room of b.rooms) if (!room.zone) for (const [x0, z0, x1, z1] of room.rects) {
    for (let x = x0 + 0.5; x <= x1 - 0.5; x += 0.45) for (let z = z0 + 0.5; z <= z1 - 0.5; z += 0.45) {
      const wx = b.ox + x, wz = b.oz + z;
      // 문턱(문 둘레)은 비운다: 줍기와 문 열기가 겹치지 않게.
      if (solids.every(s => gap(s, wx, wz) >= 0.42) && b.doors.every(d => Math.hypot(d.x - x, d.z - z) > 1.3) && walk(wx, wz)) out.push({ x: wx, z: wz });
    }
  }
  indoorCache.set(b, out);
  return out;
}

const inYard = (x: number, z: number) => x > SHELTER_AREA.x0 - 1 && x < SHELTER_AREA.x1 + 1 && z > SHELTER_AREA.z0 - 1 && z < SHELTER_AREA.z1 + 1;

/** 바깥에서 (x, z) 둘레 r0~r1에 놓을 자리들. 물체에서 떨어져 있고, 가운데에서 가로막히지 않고, 쉘터 마당이 아니다. */
function outdoorSpots(cx: number, cz: number, r0: number, r1: number, grid: SolidGrid, half: number): Spot[] {
  const out: Spot[] = [];
  for (let r = r0; r <= r1; r += 0.6) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    if (Math.abs(x) > half - 1 || Math.abs(z) > half - 1 || inYard(x, z)) continue;
    if (grid.near(x, z, 1.5).some(s => gap(s, x, z) < 0.45)) continue;
    out.push({ x, z });
  }
  return out;
}

const lay = (id: string, { item }: Stack, at: Spot, rand: () => number): Lootable =>
  ({ id, kind: 'drop', name: ITEMS[item].name, x: at.x, z: at.z, w: ITEM_BOX, d: ITEM_BOX, face: rand() * Math.PI * 2, drop: true });

/** 다 주운 묶음이 round째 회차에 새로 찬 것(32단계). 자리는 그대로고 물건은 같은 결에서 새로 굴린다. 같은 판이면 늘 같다. */
export function refillGround(seed: number, first: GroundSpawn, round: number): GroundSpawn[] {
  const { id, stock, beside } = first.bundle!, rand = weekRand(seed, id, round);
  // 첫 수는 찰지를 정하는 데 썼다(restockWeek).
  rand();
  return roll(PROFILES[stock], rand).map((item, i) => ({ loot: lay(`${id}@${round}-${i}`, item, i ? beside : first.loot, rand), item }));
}

/** 이 판의 바닥 아이템 모두. 같은 시드면 늘 같다. */
export function scatterGround(seed: number, world: World, grid: SolidGrid): GroundSpawn[] {
  const out: GroundSpawn[] = [];
  /** 묶음 하나를 자리에 놓는다. 같은 묶음은 나란히, 다른 묶음과는 떨어뜨린다. */
  const place = (id: string, stock: ProfileId, spots: readonly Spot[], used: Spot[], stacks: Stack[], rand: () => number) => {
    const open = spots.filter(s => used.every(u => Math.hypot(u.x - s.x, u.z - s.z) > 1.1));
    if (!open.length) return;
    const at = open[Math.floor(rand() * open.length)];
    // 총 옆의 탄: 가장 가까운 다른 자리(없으면 반 걸음 옆, 물체에 막히지 않은 쪽).
    const beside = spots.find(s => s !== at && Math.hypot(s.x - at.x, s.z - at.z) < 0.7)
      ?? [[0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36]].map(([dx, dz]) => ({ x: at.x + dx, z: at.z + dz })).find(s => canLay(at.x, at.z, s.x, s.z, grid)) ?? at;
    stacks.forEach((item, i) => {
      const spot = i ? beside : at;
      used.push(spot);
      out.push({ loot: lay(`${id}-${i}`, item, spot, rand), item, ...(i ? {} : { bundle: { id, stock, beside } }) });
    });
  };
  for (const b of BUILDINGS) {
    if (b.home) continue;
    const rand = seeded((seed ^ hashId(`ground:${b.id}`)) >>> 0), stock = PROFILE_OF[b.id] ?? 'home', p = PROFILES[stock], used: Spot[] = [], spots = indoorSpots(b);
    // 넓은 곳(마트·병원·창고)은 비어 보이지 않게 더 놓는다.
    const n = between(p.finds, rand) + Math.floor((b.w * b.d) / 130);
    for (let i = 0; i < n; i++) place(`g:${b.id}:${i}`, stock, spots, used, roll(p, rand, i ? undefined : SURE_GUNS[b.id]), rand);
    if (rand() < DOORSTEP) place(`g:${b.id}:door`, stock, outdoorSpots(b.door.stand.x, b.door.stand.z, 1.8, 3.6, grid, world.half).filter(s => !crossesSolid(b.door.stand.x, b.door.stand.z, s.x, s.z, grid)), [], roll(p, rand), rand);
  }
  for (const l of ALL_LOOTABLES) {
    if (l.note || Math.abs(l.x) > world.half || Math.abs(l.z) > world.half) continue;
    const rand = seeded((seed ^ hashId(`ground:${l.id}`)) >>> 0);
    if (rand() < ROADSIDE) place(`g:${l.id}`, 'work', outdoorSpots(l.x, l.z, 1.6, 3.4, grid, world.half), [], roll(PROFILES.work, rand), rand);
  }
  return out;
}
