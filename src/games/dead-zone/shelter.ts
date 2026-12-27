import { objectParticle, subjectParticle } from '../../shared/korean';
import { BUILD, FACILITY, GUARD, INTERACT, WEATHER } from './config';
import { crossesSolid, SolidGrid } from './engine';
import { addToBag, countItem, newBag, type Bag } from './explore';
import { bottles, facilityAction, facilityLook, growth, isFacility, newFacility, running, settle, type Facility, type FacilityAction, type FacilityKind } from './facilities';
import { itemInfo, ITEMS, type ItemId, type Stack } from './items';
import type { Lootable } from './loot';
import type { NavGrid } from './nav';
import type { Solid } from './world';
import { L } from './lang';

/**
 * 쉘터 건설(6단계): 무엇을 지을 수 있고(STRUCTURES, 데이터), 어디에 놓을 수 있고, 재료를 어떻게 쓰고,
 * 좀비에게 얼마나 버티고, 어떻게 고치는가. three.js·React를 모르는 순수 로직이라 node로 시험한다.
 * 그림은 art/structures.ts, 화면은 DeadZoneApp이 맡는다.
 *
 * 구조물은 판(탐험)마다 이 Shelter 하나에 모인다. 짓거나 부서지거나 고칠 때마다 충돌 격자(플레이어용·좀비용)와
 * 좀비 길찾기의 구조물 칸을 다시 만든다. 구조물은 많아야 66개라 통째로 다시 만들어도 싸다.
 */

export type StructureKind = 'fence' | 'barricade' | 'gate' | 'storage' | 'watchtower' | 'workbench' | 'nailWall' | 'spikeWall' | 'canLine' | 'garage' | 'shockWall' | FacilityKind;

export interface StructureInfo {
  name: string;
  desc: string;
  /** 짓는 데 드는 재료. 작업대에서 만든 것(kit)은 그 한 벌이다. */
  cost: Stack[];
  /** 부서진 것을 다시 지을 때 드는 재료. 없으면 cost의 반(올림). */
  rebuild?: Stack[];
  maxHp: number;
  /** 돌리지 않았을 때(rot 0)의 크기: w = x 폭, d = z 깊이(m). 90°로 돌리면 둘이 바뀐다. 보이는 높이 h. */
  w: number;
  d: number;
  h: number;
  /** 한 번 고칠 때 드는 재료와 채우는 내구도. */
  repair: { cost: Stack[]; amount: number };
  /** 플레이어는 지나가고 좀비만 막는다(출입문). */
  passable?: boolean;
  /** 보관 칸 수(창고). */
  slots?: number;
  /** 올라서는 발판 높이(m, 감시탑). */
  perch?: number;
  /** 작업대(17단계): 손이 닿으면 제작 창을 연다. */
  bench?: boolean;
  /** 이것을 두드리는 좀비가 한 번에 입는 피해(가시 바리케이드, 17단계). */
  thorns?: number;
  /** 전기가 들어오는 동안 두드리는 좀비가 한 번에 입는 피해(전기 울타리, 40단계). */
  shock?: number;
  /** 막지 않고, 좀비가 넘으면 울린다(깡통 경보 줄, 17단계). 한 번 걸릴 때 닳는 내구도. */
  trip?: number;
  /** 지붕만 있어 아무것도 막지 않는다(차고, 19단계): 사람·좀비·차가 지나간다. */
  open?: boolean;
  /** 쉘터에 이만큼까지만 둔다(시설, 18단계). 잔해도 센다. 없으면 제한 없음. */
  max?: number;
}

/**
 * 구조물 표. 비용·내구도는 여기만 고치면 된다(밸런스). 벽 셋(울타리·바리케이드·문)은 길이가 2.4m로 같아
 * 섞어 이어도 끝이 맞는다. 좀비 한 대: 감염자 14, 러너 10(zombies.ts).
 */
export const STRUCTURES: Record<StructureKind, StructureInfo> = {
  fence: {
    name: L('나무 울타리', 'Wood fence'), desc: L('판자를 이어 붙인 울타리. 싸고 빨리 세우지만 오래 버티지는 못한다.', 'A fence of joined planks. Cheap and quick to put up, but it does not last.'),
    cost: [{ item: 'planks', n: 3 }], maxHp: 120, w: 2.4, d: 0.3, h: 1.7,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 50 },
  },
  barricade: {
    name: L('강화 바리케이드', 'Reinforced barricade'), desc: L('각목 틀에 철판을 덧대고 아래를 모래주머니로 눌렀다. 무겁고 오래 버틴다.', 'A timber frame plated with sheet metal and weighed down with sandbags. Heavy and long-lasting.'),
    cost: [{ item: 'planks', n: 2 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 1 }], maxHp: 320, w: 2.4, d: 0.6, h: 1.5,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 80 },
  },
  gate: {
    name: L('출입문', 'Gate'), desc: L('경첩을 단 나무 문. 나는 열고 지나가고, 좀비는 부숴야 들어온다.', 'A hinged wooden door. You open it and walk through; zombies have to break it.'),
    cost: [{ item: 'planks', n: 4 }, { item: 'scrap', n: 1 }, { item: 'parts', n: 2 }], maxHp: 200, w: 2.4, d: 0.35, h: 2.1,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 50 }, passable: true,
  },
  storage: {
    name: L('창고', 'Storage'), desc: L('판자로 짠 큰 함에 방수포를 씌웠다. 가방에 다 못 든 것을 넣어 둔다.', 'A big plank chest under a tarp. Holds what does not fit in the bag.'),
    cost: [{ item: 'planks', n: 5 }, { item: 'scrap', n: 2 }, { item: 'parts', n: 1 }], maxHp: 180, w: 2.4, d: 1.2, h: 1.9,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 45 }, slots: 20,
  },
  watchtower: {
    name: L('감시탑', 'Watchtower'), desc: L('네 기둥 위의 발판과 사다리. 올라서면 멀리서 다가오는 것이 보인다.', 'A platform on four posts with a ladder. From the top you see what approaches from afar.'),
    cost: [{ item: 'planks', n: 8 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 2 }], maxHp: 260, w: 2.4, d: 2.4, h: 4.6,
    repair: { cost: [{ item: 'planks', n: 2 }], amount: 60 }, perch: 3.1,
  },
  workbench: {
    name: L('작업대', 'Workbench'), desc: L('바이스와 공구를 걸어 둔 튼튼한 작업대. 무기를 고치고 붕대와 방어물을 만든다.', 'A sturdy bench with a vise and tools. Repair weapons and make bandages and defenses.'),
    cost: [{ item: 'planks', n: 6 }, { item: 'scrap', n: 4 }, { item: 'parts', n: 2 }], maxHp: 180, w: 2.4, d: 0.9, h: 1.3,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 45 }, bench: true,
  },
  // 17단계: 작업대에서 만들어 세우는 셋. 다시 지을 때는 작업대 없이 재료만 든다.
  nailWall: {
    name: L('못 바리케이드', 'Nail barricade'), desc: L('각목을 엇대고 못을 촘촘히 박았다. 고철 없이 세우는 단단한 벽.', 'Crossed timbers nailed tight. A solid wall that needs no scrap.'),
    cost: [{ item: 'nailWall', n: 1 }], rebuild: [{ item: 'planks', n: 3 }], maxHp: 260, w: 2.4, d: 0.4, h: 1.5,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 65 },
  },
  spikeWall: {
    name: L('가시 바리케이드', 'Spike barricade'), desc: L('두드리는 좀비가 찔린다. 그만큼 빨리 망가진다.', 'Zombies that pound on it get stabbed. It wears out just as fast.'),
    cost: [{ item: 'spikeWall', n: 1 }], rebuild: [{ item: 'planks', n: 2 }, { item: 'scrap', n: 2 }], maxHp: 170, w: 2.4, d: 0.9, h: 1.2,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 50 }, thorns: 12,
  },
  canLine: {
    name: L('깡통 경보 줄', 'Tin can alarm line'), desc: L('막지는 못하지만, 좀비가 걸리면 울려 어느 쪽인지 알려 준다. 가까운 좀비도 듣는다.', 'It stops nothing, but rattles when a zombie trips it and tells you which side. Nearby zombies hear it too.'),
    cost: [{ item: 'canLine', n: 1 }], rebuild: [{ item: 'cloth', n: 1 }, { item: 'scrap', n: 1 }], maxHp: 60, w: 4.8, d: 0.3, h: 0.6,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 60 }, trip: 6,
  },
  // 18단계: 시간이 지나면 무언가를 내주는 시설(facilities.ts). 수를 묶어 두어 쉘터만으로는 먹고살 수 없다.
  rainBarrel: {
    name: L('빗물 수집기', 'Rain collector'), desc: L('천으로 빗물과 이슬을 받아 거른다. 20시간에 생수 한 병, 네 병까지 모인다. 비가 오면 훨씬 빨리 찬다. 필터는 가끔 갈아야 한다.', 'Catches rain and dew and filters it through cloth. One bottle of water per 20 hours, up to four. Fills much faster in rain. The filter needs changing now and then.'),
    cost: [{ item: 'planks', n: 4 }, { item: 'scrap', n: 1 }, { item: 'cloth', n: 3 }], maxHp: 120, w: 1.2, d: 1.2, h: 1.9,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 40 }, max: 1,
  },
  garden: {
    name: L('텃밭', 'Garden'), desc: L('씨앗을 심으면 사흘마다 채소를 거둔다. 부서지면 심은 것도 잃는다.', 'Plant seeds and harvest vegetables every three days. If it breaks, the crop is lost.'),
    cost: [{ item: 'planks', n: 4 }], maxHp: 90, w: 2.4, d: 1.2, h: 0.5,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 45 }, max: 2,
  },
  generator: {
    name: L('발전기', 'Generator'), desc: L('연료를 넣고 켜면 마당이 밝아지고 작업대 일이 빨라진다. 도는 소리를 좀비도 듣는다.', 'Fuel it and switch it on to light the yard and speed up workbench jobs. Zombies hear it running.'),
    cost: [{ item: 'scrap', n: 5 }, { item: 'parts', n: 3 }, { item: 'hinge', n: 2 }], rebuild: [{ item: 'scrap', n: 3 }, { item: 'parts', n: 2 }], maxHp: 160, w: 1.2, d: 0.9, h: 1.1,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 45 }, max: 1,
  },
  // 19단계: 차를 몰고 들어가 세우는 지붕.
  garage: {
    name: L('차고', 'Garage'), desc: L('공구를 걸어 둔 차 지붕. 안에 세운 차는 렌치 없이 고치고, 차체 수리에 부품이 들지 않는다.', 'A carport hung with tools. A car parked inside is repaired without a wrench, and body repairs cost no parts.'),
    cost: [{ item: 'planks', n: 8 }, { item: 'scrap', n: 6 }], maxHp: 200, w: 3.6, d: 6, h: 2.7,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 50 }, open: true, max: 1,
  },
  // 40단계: 발전기가 돌 때 제 몫을 하는 둘.
  shockWall: {
    name: L('전기 울타리', 'Electric fence'), desc: L('철선을 여러 줄 맨 울타리. 발전기가 돌면 두드리는 좀비가 감전된다. 꺼지면 그냥 철망이다.', 'A fence strung with rows of wire. While the generator runs, zombies that pound on it get shocked. Off, it is just wire mesh.'),
    cost: [{ item: 'planks', n: 2 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 1 }], maxHp: 170, w: 2.4, d: 0.3, h: 1.7,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 55 }, shock: 24,
  },
  turret: {
    name: L('자동 포탑', 'Auto turret'), desc: L('9mm 탄을 넣고 발전기를 켜면 12m 안의 달려드는 좀비를 스스로 쏜다. 총소리에 밤 습격이 커진다.', 'Load 9mm ammo and run the generator, and it shoots charging zombies within 12m on its own. The gunfire makes night raids bigger.'),
    cost: [{ item: 'scrap', n: 6 }, { item: 'parts', n: 4 }, { item: 'batteries', n: 2 }], maxHp: 150, w: 1.2, d: 1.2, h: 1.5,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 45 }, max: 2,
  },
};

/** 건설 창에 늘 보이는 차례(숫자 키 1~6). */
export const STRUCTURE_ORDER: readonly StructureKind[] = ['fence', 'barricade', 'gate', 'storage', 'watchtower', 'workbench'];
/** 시설(18단계). 건설 창에서 위의 여섯 다음에 늘 보인다(Z·X·C 키). */
export const FACILITY_ORDER: readonly FacilityKind[] = ['rainBarrel', 'garden', 'generator'];
/** 건설 창에서 시설 줄에 늘 보이는 것(Z·X·C·V 키): 시설 셋과 차고(19단계). */
export const YARD_ORDER: readonly StructureKind[] = [...FACILITY_ORDER, 'garage'];
/** 전기로 지키는 것(40단계). 건설 창에서 시설 다음에 늘 보인다(G·H 키). */
export const GUARD_ORDER: readonly StructureKind[] = ['shockWall', 'turret'];
/** 작업대에서 만든 한 벌로 세우는 것(숫자 키 7~9). 건설 창에는 가지고 있을 때만 보인다. */
export const KIT_ORDER: readonly StructureKind[] = ['nailWall', 'spikeWall', 'canLine'];
/** 휴대폰 건설 창의 갈래(41단계). 열 가지가 넘어 한 줄로는 옆으로 한참 밀어야 했다. 구조물마다 꼭 한 갈래에 든다. */
export const BUILD_GROUPS: readonly { id: string; label: string; kinds: readonly StructureKind[] }[] = [
  { id: 'wall', label: L('벽', 'Walls'), kinds: ['fence', 'barricade', 'gate', 'shockWall', 'nailWall', 'spikeWall'] },
  { id: 'guard', label: L('방어', 'Defense'), kinds: ['watchtower', 'turret', 'canLine'] },
  { id: 'yard', label: L('시설', 'Facilities'), kinds: ['storage', 'workbench', ...YARD_ORDER] },
];

/**
 * 쉘터 단계(18단계): 갖춘 것으로 정한다(따로 적어 두지 않는다). 앞 단계를 모두 갖춰야 다음으로 오르고, 오를수록 더 많이
 * 지을 수 있다(BUILD.maxStructures). 무너지면 도로 내려가지만, 이미 지은 것은 그대로 남는다.
 */
export const SHELTER_STAGES: readonly { name: string; need: string }[] = [
  { name: L('빈 마당', 'Empty yard'), need: '' },
  { name: L('울타리', 'Fence'), need: L('벽 네 칸', 'Four walls') },
  { name: L('작업장', 'Workshop'), need: L('작업대', 'Workbench') },
  { name: L('물과 밭', 'Water and garden'), need: L('빗물 수집기와 텃밭', 'Rain collector and garden') },
  { name: L('전기', 'Power'), need: L('발전기', 'Generator') },
  { name: L('요새', 'Fortress'), need: L('자동 포탑과 전기 울타리 네 칸', 'Auto turret and four electric fences') },
];
const WALLS: readonly StructureKind[] = ['fence', 'barricade', 'gate', 'nailWall', 'spikeWall', 'shockWall'];

/** 작업대에서 만든 한 벌이면 그 아이템. */
export function kitOf(kind: StructureKind): ItemId | null {
  const c = STRUCTURES[kind].cost;
  return c.length === 1 && itemInfo(c[0].item).kit ? c[0].item : null;
}

/** 지을 재료가 모자랄 때의 말. 한 벌이 없으면 어디서 만드는지 알린다. */
export function lackText(kind: StructureKind, lack: readonly Stack[]): string {
  return kitOf(kind) ? L(`가진 것이 없다 · 작업대에서 만들자`, `None on hand · make one at the workbench`) : L(`재료가 모자란다 · ${costText(lack)}`, `Not enough materials · ${costText(lack)}`);
}

/**
 * 지을 수 있는 곳: 쉘터 마당과 그 둘레(울타리 밖으로 몇 미터). 마당 울타리는 x −40~−14, z 15.5~38.5이고,
 * 동쪽 울타리의 틈(z 19.5~24.5)이 마당으로 드는 길이다.
 */
export const SHELTER_AREA = { x0: -44, x1: -8, z0: 11, z1: 44 } as const;

export interface Structure {
  id: string;
  kind: StructureKind;
  x: number;
  z: number;
  /** 90°씩 돌린 횟수(0~3). 충돌 상자는 축에 맞추므로 홀수면 폭과 깊이가 바뀐다. 문은 여는 쪽이 바뀐다. */
  rot: number;
  /** 0이면 부서진 잔해: 부딪히지 않고, 다시 지으면 가득 찬다. */
  hp: number;
  /** 창고의 칸(창고가 아니면 null). 부서져도 안의 것은 그대로 남는다(다시 지으면 꺼낼 수 있다). */
  items: Bag | null;
  /** 시설의 상태(18단계, facilities.ts). 시설이 아니면 없다. 부서진 동안은 멈춰 있다. */
  fac?: Facility;
}

/** 놓으려는 자리를 판단할 때 필요한 둘레 사정. */
export interface PlaceContext {
  /** 월드의 물체(집·울타리·나무 등). */
  grid: SolidGrid;
  /** 뒤질 곳과 땅에 떨어진 것(가리면 못 뒤진다). 쉘터 침대(7단계)처럼 손이 닿아야 하는 것도 여기에 넣는다. */
  lootables: readonly Reachable[];
  /** 서 있는 몸(플레이어와 살아 있는 좀비). 그 위에는 짓지 않는다. */
  bodies: readonly { x: number; z: number; r: number }[];
  /** 세워 둔 차(11단계). 차 위에는 짓지 않는다(차와 구조물이 겹치면 차를 몰 때 벽을 뚫거나 몸이 낀다). */
  cars?: SolidGrid | null;
}

export type PlaceCheck = { ok: true } | { ok: false; reason: string };

/** 손이 닿아야 하는 것(뒤질 곳·떨어진 것·침대): 그 둘레를 막아 짓지 않는다. */
export type Reachable = Pick<Lootable, 'x' | 'z' | 'w' | 'd' | 'name'>;

/** '와'인가 '과'인가: 받침이 있으면 '과'(주격 조사 규칙과 같다). */
function withParticle(word: string) {
  return subjectParticle(word) === '이' ? '과' : '와'; // ko-only
}

/** '은'인가 '는'인가. */
function topicParticle(word: string) {
  return subjectParticle(word) === '이' ? '은' : '는'; // ko-only
}

/** 놓인 방향의 크기. */
export function footprint(kind: StructureKind, rot: number): { w: number; d: number } {
  const info = STRUCTURES[kind];
  return rot % 2 ? { w: info.d, d: info.w } : { w: info.w, d: info.d };
}

/** 구조물의 충돌 상자. */
export function solidOf(s: Structure): Solid {
  const { w, d } = footprint(s.kind, s.rot);
  return { kind: 'structure', x: s.x, z: s.z, w, d, h: STRUCTURES[s.kind].h, id: s.id };
}

/** 놓는 자리를 격자에 맞춘다. */
export function snap(v: number) {
  return Math.round(v / BUILD.snap) * BUILD.snap;
}

/** 두 상자가 겹치는 폭(x, z). 둘 다 joint보다 클 때만 겹친 것으로 본다(모서리를 맞대어 잇는 것은 된다). */
function overlaps(ax: number, az: number, aw: number, ad: number, bx: number, bz: number, bw: number, bd: number, joint: number) {
  const ox = Math.min(ax + aw / 2, bx + bw / 2) - Math.max(ax - aw / 2, bx - bw / 2);
  const oz = Math.min(az + ad / 2, bz + bd / 2) - Math.max(az - ad / 2, bz - bd / 2);
  return ox > joint && oz > joint;
}

/** 원(몸)과 상자가 겹치는가. */
function circleInBox(cx: number, cz: number, r: number, x: number, z: number, w: number, d: number) {
  const px = Math.max(x - w / 2, Math.min(cx, x + w / 2)), pz = Math.max(z - d / 2, Math.min(cz, z + d / 2));
  return Math.hypot(cx - px, cz - pz) < r;
}

/** 재료가 모자란 만큼(없으면 빈 배열). */
export function missingItems(bag: Bag, cost: readonly Stack[]): Stack[] {
  return cost.map(c => ({ item: c.item, n: c.n - countItem(bag, c.item) })).filter(c => c.n > 0);
}

/**
 * 재료를 뺀다. 하나라도 모자라면 아무것도 빼지 않고 false(반쯤 빠진 채로 남지 않게). 덜 찬 칸부터 빼서
 * 칸이 빨리 빈다.
 */
export function takeItems(bag: Bag, cost: readonly Stack[]): boolean {
  if (missingItems(bag, cost).length) return false;
  for (const c of cost) {
    let rest = c.n;
    const slots = bag.map((s, i) => ({ s, i })).filter(x => x.s?.item === c.item).sort((a, b) => a.s!.n - b.s!.n);
    for (const { s, i } of slots) {
      const k = Math.min(rest, s!.n);
      s!.n -= k; rest -= k;
      if (s!.n <= 0) bag[i] = null;
      if (!rest) break;
    }
  }
  return true;
}

/**
 * 가방 ↔ 창고: from의 한 칸에서 n개를 to로 옮긴다. to에 들어갈 만큼만 옮기고, 옮긴 수를 돌려준다(0이면
 * 아무것도 바뀌지 않는다). 먼저 사본에 넣어 보고 들어간 만큼만 양쪽에 적으므로, 도중에 멈춰도 개수가
 * 늘거나 사라지지 않는다.
 */
export function transfer(from: Bag, slot: number, to: Bag, n: number): number {
  const s = from[slot];
  if (!s || n <= 0) return 0;
  const want = Math.min(n, s.n);
  const trial = to.map(x => (x ? { ...x } : null));
  const { added } = addToBag(trial, [{ ...s, n: want }]);
  const moved = added.reduce((sum, a) => sum + a.n, 0);
  if (!moved) return 0;
  trial.forEach((x, i) => { to[i] = x; });
  s.n -= moved;
  if (s.n <= 0) from[slot] = null;
  return moved;
}

/** 재료 목록을 "목재 3 · 고철 1"처럼. */
export function costText(cost: readonly Stack[]): string {
  return cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ');
}

/** 부서진 것을 다시 짓는 재료. */
function rebuildCost(kind: StructureKind): Stack[] {
  const info = STRUCTURES[kind];
  return info.rebuild ? info.rebuild.map(c => ({ ...c })) : info.cost.map(c => ({ item: c.item, n: Math.ceil(c.n / 2) }));
}

/**
 * 철거하면 돌려받는 것: 서 있던 것이면 재료의 반(내림). 작업대에서 만든 것은 멀쩡하면 그 한 벌 그대로(자리를 옮길 수 있게),
 * 상했으면 다시 짓는 재료의 반이다. 잔해는 없다.
 */
export function refundOf(s: Structure): Stack[] {
  if (s.hp <= 0) return [];
  const info = STRUCTURES[s.kind], kit = kitOf(s.kind);
  if (kit && s.hp >= info.maxHp) return [{ item: kit, n: 1 }];
  return (kit ? rebuildCost(s.kind) : info.cost).map(c => ({ item: c.item, n: Math.floor(c.n * BUILD.refund) })).filter(c => c.n > 0);
}

/** 고치기 계획: 무엇을(고치기·다시 짓기), 얼마에, 얼마나. 가득 찬 것은 'full'. */
export type RepairPlan =
  | { kind: 'repair' | 'rebuild'; cost: Stack[]; amount: number; time: number }
  | { kind: 'full' };

export function repairPlan(s: Structure): RepairPlan {
  const info = STRUCTURES[s.kind];
  if (s.hp <= 0) return { kind: 'rebuild', cost: rebuildCost(s.kind), amount: info.maxHp, time: BUILD.rebuildTime };
  if (s.hp >= info.maxHp) return { kind: 'full' };
  return { kind: 'repair', cost: info.repair.cost.map(c => ({ ...c })), amount: Math.min(info.repair.amount, info.maxHp - s.hp), time: BUILD.repairTime };
}

/** 세이브(5단계 shelter 칸)에 적는 쉘터. */
export interface ShelterState {
  structures: { id: string; kind: StructureKind; x: number; z: number; rot: number; hp: number; items: Bag | null; fac?: Facility }[];
  nextId: number;
}

export type BuildResult = { ok: true; structure: Structure } | { ok: false; reason: string };
export type RepairResult = { ok: true; structure: Structure; amount: number; rebuilt: boolean } | { ok: false; reason: string };
/** 시설에 한 일의 결과(18단계). got: 가방에 넣은 것(포탑은 가방에서 옮긴 탄), left: 자리가 없어 남은 수. */
export type OperateResult = { ok: true; action: FacilityAction; got: Stack | null; left: number } | { ok: false; reason: string };
/** 시간이 흘러 시설에 생긴 일: 채소가 다 자랐다, 발전기 연료가 떨어졌다. */
export interface FacilityEvent { type: 'ripe' | 'out'; structure: Structure }
export type DemolishResult = { ok: true; structure: Structure; refund: Stack[]; left: Stack[] } | { ok: false; reason: string };

/** 가방에 넣고 못 넣은 수를 돌려준다. */
function put(bag: Bag, s: Stack): number {
  return addToBag(bag, [{ ...s }]).left.reduce((n, x) => n + x.n, 0);
}

/** 세이브에 적힌 시설 상태. 비었거나 앞선 시각이면 새것·지금으로, 넘치는 값은 그 시설의 최대로 자른다. */
function loadFacility(kind: FacilityKind, f: Facility | undefined, now: number): Facility {
  const fresh = newFacility(kind, now);
  if (!f) return fresh;
  const at = Math.min(f.at, now);
  if (kind === 'rainBarrel') return { at, n: Math.min(f.n, FACILITY.rain.cap), left: Math.min(f.left ?? 0, FACILITY.rain.filter) };
  if (kind === 'garden') return { at, n: f.n ? 1 : 0 };
  if (kind === 'turret') return { at, n: Math.min(Math.floor(f.n), GUARD.cap) };
  return { at, n: Math.min(f.n, FACILITY.generator.cap), on: !!f.on && f.n > 0 };
}

export class Shelter {
  readonly structures: Structure[] = [];
  private nextId = 1;
  /** 무언가 바뀔 때마다 오른다. 그림(장면)이 다시 맞출 때를 안다. */
  version = 0;
  /** 게임 시계(분). 시설의 지금 값은 이 시각으로 셈한다. 매 프레임 tick이, 이어할 때는 save.ts가 맞춘다. */
  now = 0;
  /** 좀비를 막는 것(서 있는 모든 구조물)과 플레이어를 막는 것(출입문 제외). 하나도 없으면 null. */
  zombieGrid: SolidGrid | null = null;
  playerGrid: SolidGrid | null = null;
  /** 깡통 경보 줄(17단계): 막지 않으므로 위 두 격자에 없다. 줄마다의 상자와, 좀비마다 지난번 자리·이미 울린 줄. */
  private lines: { s: Structure; grid: SolidGrid }[] = [];
  private readonly walkers = new Map<number, { x: number; z: number; on: Set<string> }>();

  /** nav: 좀비 길찾기 격자. 구조물 칸을 여기에 적는다(판마다 같은 격자를 쓰므로 새 판에서 지워진다). */
  constructor(private readonly nav: NavGrid | null = null) {
    if (nav) nav.dynCost = BUILD.breachCost;
    this.rebuild();
  }

  get(id: string): Structure | undefined {
    return this.structures.find(s => s.id === id);
  }

  /** 서 있는(부서지지 않은) 것. */
  standing(): Structure[] {
    return this.structures.filter(s => s.hp > 0);
  }

  intact(id: string): boolean {
    const s = this.get(id);
    return !!s && s.hp > 0;
  }

  /** 충돌 격자와 길찾기 칸을 지금 구조물에 맞춘다. */
  private rebuild() {
    const standing = this.standing();
    const solids = standing.filter(s => !STRUCTURES[s.kind].trip && !STRUCTURES[s.kind].open).map(solidOf);
    this.lines = standing.filter(s => STRUCTURES[s.kind].trip).map(s => ({ s, grid: new SolidGrid([solidOf(s)]) }));
    if (!this.lines.length) this.walkers.clear();
    const blocking = solids.filter(s => !STRUCTURES[this.get(s.id!)!.kind].passable);
    this.zombieGrid = solids.length ? new SolidGrid(solids) : null;
    this.playerGrid = blocking.length ? new SolidGrid(blocking) : null;
    this.nav?.setDynamic(solids);
    this.version++;
  }

  /** 이 자리에 놓을 수 있는가. 재료는 보지 않는다(재료는 place가 따로 본다). */
  check(kind: StructureKind, x: number, z: number, rot: number, ctx: PlaceContext): PlaceCheck {
    const { w, d } = footprint(kind, rot);
    const cap = this.cap(), max = STRUCTURES[kind].max;
    if (this.structures.length >= cap) return { ok: false, reason: L(`더 지을 수 없다 · 최대 ${cap}개${this.stage() < SHELTER_STAGES.length - 1 ? ' (쉘터 단계를 올리면 늘어난다)' : ''}`, `Can't build more · max ${cap}${this.stage() < SHELTER_STAGES.length - 1 ? ' (raise the shelter stage for more)' : ''}`) };
    if (max && this.structures.filter(s => s.kind === kind).length >= max) return { ok: false, reason: L(`${STRUCTURES[kind].name}${topicParticle(STRUCTURES[kind].name)} ${max}개까지만 둔다`, `${STRUCTURES[kind].name}: max ${max}`) };
    const a = SHELTER_AREA;
    if (x - w / 2 < a.x0 || x + w / 2 > a.x1 || z - d / 2 < a.z0 || z + d / 2 > a.z1) return { ok: false, reason: L('쉘터 구역 밖이다', 'Outside the shelter area') };
    for (const s of this.structures) {
      const f = footprint(s.kind, s.rot);
      if (overlaps(x, z, w, d, s.x, s.z, f.w, f.d, BUILD.joint)) return { ok: false, reason: s.hp > 0 ? L(`${STRUCTURES[s.kind].name}${withParticle(STRUCTURES[s.kind].name)} 겹친다`, `Overlaps ${STRUCTURES[s.kind].name}`) : L('부서진 잔해가 있다 · 다시 짓거나 철거하자', 'Wreckage here · rebuild or demolish it') };
    }
    // 뒤질 곳을 먼저 본다(그 몸도 월드 물체라, 뒤에 보면 "물체와 겹친다"로만 알린다). 손 닿을 틈(0.3m)을 남긴다.
    for (const l of ctx.lootables) {
      if (overlaps(x, z, w, d, l.x, l.z, l.w + 0.6, l.d + 0.6, 0)) return { ok: false, reason: L(`${l.name}${objectParticle(l.name)} 가린다`, `Blocks ${l.name}`) };
    }
    for (const s of ctx.grid.near(x, z, Math.max(w, d) / 2 + 1)) {
      const sw = s.r !== undefined ? s.r * 2 : s.w ?? 0, sd = s.r !== undefined ? s.r * 2 : s.d ?? 0;
      if (overlaps(x, z, w, d, s.x, s.z, sw, sd, BUILD.joint)) return { ok: false, reason: L('다른 물체와 겹친다', 'Overlaps another object') };
    }
    for (const c of ctx.cars?.near(x, z, Math.max(w, d) / 2 + 1.2) ?? []) {
      if (c.r !== undefined && circleInBox(c.x, c.z, c.r, x, z, w, d)) return { ok: false, reason: L('차가 있다 · 차를 옮기고 짓자', 'A car is here · move it first') };
    }
    for (const b of ctx.bodies) if (circleInBox(b.x, b.z, b.r, x, z, w, d)) return { ok: false, reason: L('누가 서 있다 · 비켜 서야 한다', 'Someone is standing here · step aside') };
    return { ok: true };
  }

  /** 짓는다: 자리를 보고, 재료를 빼고(모자라면 아무것도 빼지 않는다), 가득 찬 내구도로 세운다. */
  place(kind: StructureKind, x: number, z: number, rot: number, bag: Bag, ctx: PlaceContext): BuildResult {
    const at = this.check(kind, x, z, rot, ctx);
    if (!at.ok) return at;
    const info = STRUCTURES[kind];
    const lack = missingItems(bag, info.cost);
    if (lack.length) return { ok: false, reason: lackText(kind, lack) };
    takeItems(bag, info.cost);
    const s: Structure = { id: `s-${this.nextId++}`, kind, x, z, rot: ((rot % 4) + 4) % 4, hp: info.maxHp, items: info.slots ? newBag(info.slots) : null };
    if (isFacility(kind)) s.fac = newFacility(kind, this.now);
    this.structures.push(s);
    this.rebuild();
    return { ok: true, structure: s };
  }

  /** 좀비가 친다. 내구도가 0이 되면 부서진다(부딪힘이 없어지고 좀비가 지나간다). */
  damage(id: string, amount: number): { structure: Structure; destroyed: boolean } | null {
    const s = this.get(id);
    if (!s || s.hp <= 0) return null;
    s.hp = Math.max(0, s.hp - amount);
    const destroyed = s.hp <= 0;
    if (destroyed) { this.ruin(s); this.rebuild(); }
    else this.version++;
    return { structure: s, destroyed };
  }

  /** 시설이 부서졌다(18단계): 받아 둔 물은 쏟아지고, 심은 것은 짓밟히고, 발전기는 꺼진다(연료와 필터, 포탑의 탄은 남는다). */
  private ruin(s: Structure) {
    if (!s.fac || !isFacility(s.kind)) return;
    const f = settle(s.kind, s.fac, this.now);
    s.fac = s.kind === 'generator' ? { ...f, on: false } : s.kind === 'turret' ? f : { ...f, at: this.now, n: 0 };
  }

  /**
   * 시계를 맞춘다(18단계). 시설의 값은 시각 차이로 셈하므로 여기서 쌓는 것은 비가 더 채운 물뿐이고, 지난번과 지금 사이에 일어난 일(채소가 다
   * 자랐다, 연료가 떨어졌다)만 돌려준다. 보이는 모습이 달라지면 version을 올려 그림을 다시 맞추게 한다.
   */
  tick(now: number, rain = 0): FacilityEvent[] {
    const out: FacilityEvent[] = [], last = this.now;
    this.now = now;
    for (const s of this.structures) {
      if (!s.fac || s.hp <= 0 || !isFacility(s.kind)) continue;
      const look = facilityLook(s.kind, s.fac, last);
      // 비가 오면(33단계) 빗물 수집기는 그만큼 오래 모은 것으로 셈해 적어 둔다.
      if (s.kind === 'rainBarrel' && rain > 0 && now > last) s.fac = { ...settle(s.kind, s.fac, now + (now - last) * rain * WEATHER.barrel), at: now };
      if (look !== facilityLook(s.kind, s.fac, now)) this.version++;
      if (s.kind === 'garden' && growth(s.fac, last) < 1 && growth(s.fac, now) >= 1) out.push({ type: 'ripe', structure: s });
      if (s.kind === 'generator' && s.fac.on && !running(s.fac, now)) { s.fac = settle(s.kind, s.fac, now); out.push({ type: 'out', structure: s }); }
    }
    return out;
  }

  /** 돌고 있는 발전기(18단계). 없으면 null. */
  power(): Structure | null {
    return this.structures.find(s => s.kind === 'generator' && s.hp > 0 && !!s.fac && running(s.fac, this.now)) ?? null;
  }

  /** 서 있는 벽(울타리·바리케이드·문)의 수. */
  walls(): number {
    return this.standing().filter(s => WALLS.includes(s.kind)).length;
  }

  /** 서 있는 자동 포탑(40단계). */
  turrets(): Structure[] { return this.structures.filter(s => s.kind === 'turret' && s.hp > 0); }

  /** 포탑이 한 발 쏜다. 탄이 없으면 false. 다 떨어질 때만 그림을 다시 맞춘다. */
  spendRound(s: Structure): boolean {
    if (!s.fac || s.fac.n < 1) return false;
    s.fac.n--;
    if (!s.fac.n) this.version++;
    return true;
  }

  /** 전기로 지키는 것이 지금 제 몫을 못 하는 까닭(40단계, 습격 경고 때 알린다). 없거나 멀쩡하면 빈 문자열. */
  guardLack(): string {
    const guns = this.turrets(), wired = guns.length > 0 || this.structures.some(s => s.kind === 'shockWall' && s.hp > 0);
    if (wired && !this.power()) return L('발전기가 멈춰 있다 · 포탑과 전기 울타리에 전기가 없다', 'Generator is off · turret and electric fence have no power');
    return guns.some(s => !s.fac?.n) ? L('탄이 없는 포탑이 있다', 'A turret has no ammo') : '';
  }

  /** 쉘터 단계 0~5(18단계, SHELTER_STAGES). */
  stage(): number {
    const up = this.standing(), has = (k: StructureKind) => up.some(s => s.kind === k);
    const met = [this.walls() >= 4, has('workbench'), has('rainBarrel') && has('garden'), has('generator'), has('turret') && up.filter(s => s.kind === 'shockWall').length >= 4];
    const miss = met.indexOf(false);
    return miss < 0 ? met.length : miss;
  }

  /** (x, z)에 가운데를 둔 차가 차고 안에 있는가(19단계). 가장자리에 걸친 것은 치지 않는다. */
  garaged(x: number, z: number): boolean {
    return this.structures.some(s => {
      if (s.kind !== 'garage' || s.hp <= 0) return false;
      const { w, d } = footprint(s.kind, s.rot), long = (n: number) => n / 2 - (n > 4 ? 1.4 : 0.8);
      return Math.abs(x - s.x) <= long(w) && Math.abs(z - s.z) <= long(d);
    });
  }

  /** 지금 지을 수 있는 수. */
  cap(): number { return BUILD.maxStructures[this.stage()]; }

  /**
   * 시설에 지금 할 수 있는 일을 한다(18단계): 물 받기, 필터 갈기, 심기, 거두기, 켜고 끄기, 주유, 탄 넣기. 재료가 모자라거나 가방에
   * 자리가 없으면 아무것도 바뀌지 않는다. 물은 들어가는 만큼만 받고 나머지는 통에 남는다.
   */
  operate(id: string, bag: Bag): OperateResult {
    const s = this.get(id);
    if (!s || s.hp <= 0 || !s.fac || !isFacility(s.kind)) return { ok: false, reason: L('쓸 수 없는 시설이다', 'Can\'t use this facility') };
    const action = facilityAction(s.kind, s.fac, this.now), f = settle(s.kind, s.fac, this.now);
    const done = (fac: Facility, got: Stack | null = null, left = 0): OperateResult => { s.fac = fac; this.version++; return { ok: true, action, got, left }; };
    switch (action) {
      case 'collect': {
        const n = bottles(s.fac, this.now), left = put(bag, { item: 'water', n });
        if (left === n) return { ok: false, reason: L('가방에 넣을 자리가 없다', 'No room in the bag') };
        return done({ ...f, n: Math.max(0, f.n - (n - left)) }, { item: 'water', n: n - left }, left);
      }
      case 'filter': {
        const cost: Stack[] = [{ item: 'cloth', n: FACILITY.rain.filterCloth }], lack = missingItems(bag, cost);
        if (lack.length) return { ok: false, reason: L(`새 필터를 만들 천이 모자란다 · ${costText(lack)}`, `Not enough cloth for a new filter · ${costText(lack)}`) };
        takeItems(bag, cost);
        return done({ ...f, left: FACILITY.rain.filter });
      }
      case 'plant':
        if (!takeItems(bag, [{ item: 'seeds', n: 1 }])) return { ok: false, reason: L('씨앗이 없다 · 농가나 과수원을 뒤져 보자', 'No seeds · search farms and orchards') };
        return done({ at: this.now, n: 1 });
      case 'harvest': {
        // 한꺼번에 다 들어갈 때만 거둔다(반만 거둔 밭은 없다). 씨를 받아 바로 다시 심는다.
        const trial = bag.map(x => (x ? { ...x } : null)), crop: Stack = { item: 'veggies', n: FACILITY.garden.yield };
        if (put(trial, crop)) return { ok: false, reason: L('가방에 넣을 자리가 없다', 'No room in the bag') };
        trial.forEach((x, i) => { bag[i] = x; });
        return done({ at: this.now, n: 1 }, crop);
      }
      case 'powerOn': return done({ ...f, on: true });
      case 'powerOff': return done({ ...f, on: false });
      case 'refuel': return this.refuel(id, bag);
      case 'load': {
        const n = Math.min(GUARD.load, GUARD.cap - f.n, countItem(bag, 'ammo9'));
        if (!n) return { ok: false, reason: L('9mm 탄이 없다', 'No 9mm ammo') };
        takeItems(bag, [{ item: 'ammo9', n }]);
        return done({ ...f, n: f.n + n }, { item: 'ammo9', n });
      }
      case 'wait': return { ok: false, reason: L('아직 기다려야 한다', 'Not ready yet') };
    }
  }

  /** 발전기에 연료통 하나를 다 붓고 빈 통을 돌려받는다. 통이 다 들어갈 자리가 있을 때만(남겨 버리지 않게). */
  refuel(id: string, bag: Bag): OperateResult {
    const s = this.get(id), g = FACILITY.generator;
    if (!s || s.hp <= 0 || !s.fac || s.kind !== 'generator') return { ok: false, reason: L('쓸 수 없는 시설이다', 'Can\'t use this facility') };
    const i = bag.findIndex(x => x?.item === 'fuelCan'), f = settle(s.kind, s.fac, this.now);
    if (i < 0) return { ok: false, reason: L('연료통이 없다 · 주유소를 찾아보자', 'No fuel can · look for a gas station') };
    if (f.n + g.can > g.cap) return { ok: false, reason: L('아직 한 통이 다 들어가지 않는다', 'A full can won\'t fit yet') };
    bag[i] = { item: 'emptyCan', n: 1 };
    s.fac = { ...f, n: f.n + g.can };
    this.version++;
    return { ok: true, action: 'refuel', got: null, left: 0 };
  }

  /** 연료통이 있고, 한 통이 다 들어갈 자리가 있는가(켜 둔 채로도 붓는다). */
  canRefuel(s: Structure, bag: Bag): boolean {
    return s.kind === 'generator' && s.hp > 0 && !!s.fac && countItem(bag, 'fuelCan') > 0 && settle(s.kind, s.fac, this.now).n + FACILITY.generator.can <= FACILITY.generator.cap;
  }

  /** 이 구조물을 두드리는 좀비가 입는 피해(가시 바리케이드 17단계, 전기가 들어온 전기 울타리 40단계). */
  thorns(id: string): number {
    const s = this.get(id);
    if (!s || s.hp <= 0) return 0;
    const { thorns = 0, shock = 0 } = STRUCTURES[s.kind];
    return shock && this.power() ? shock : thorns;
  }

  /**
   * 깡통 경보 줄을 넘는 좀비(17단계). 매 프레임 살아 있는 좀비를 넘기면, 이번에 새로 걸린 것마다 줄이 조금 닳고 하나씩
   * 돌려준다. 한 번 울린 좀비는 줄에서 BUILD.tripRearm 넘게 멀어져야 다시 울린다. 먼 좀비는 몰아서 움직이므로 지난 자리에서 온 선분으로 본다.
   */
  trips(zombies: readonly { id: number; x: number; z: number }[]): { zombie: number; structure: Structure; x: number; z: number; destroyed: boolean }[] {
    const out: { zombie: number; structure: Structure; x: number; z: number; destroyed: boolean }[] = [];
    if (!this.lines.length) return out;
    const seen = new Set<number>();
    for (const z of zombies) {
      seen.add(z.id);
      const last = this.walkers.get(z.id);
      const on = new Set<string>();
      for (const { s, grid } of this.lines) {
        if (s.hp <= 0) continue;
        const { w, d } = footprint(s.kind, s.rot);
        const gap = Math.hypot(Math.max(Math.abs(z.x - s.x) - w / 2, 0), Math.max(Math.abs(z.z - s.z) - d / 2, 0));
        if (last?.on.has(s.id)) { if (gap <= BUILD.tripRearm) on.add(s.id); continue; }
        if (!(gap === 0 || (last && crossesSolid(last.x, last.z, z.x, z.z, grid)))) continue;
        on.add(s.id);
        // 처음 보는 좀비(판 시작·출현)가 이미 줄 위에 있으면 걸린 것으로 치지 않는다.
        if (!last) continue;
        s.hp = Math.max(0, s.hp - STRUCTURES[s.kind].trip!);
        this.version++;
        out.push({ zombie: z.id, structure: s, x: z.x, z: z.z, destroyed: s.hp <= 0 });
      }
      this.walkers.set(z.id, { x: z.x, z: z.z, on });
    }
    for (const id of [...this.walkers.keys()]) if (!seen.has(id)) this.walkers.delete(id);
    if (out.some(t => t.destroyed)) this.rebuild();
    return out;
  }

  /** 서 있는 창고의 칸들(17단계: 작업대가 창고의 재료도 바로 쓴다). */
  stores(): Bag[] {
    return this.structures.filter(s => s.hp > 0 && s.items).map(s => s.items!);
  }

  /**
   * 고치거나 다시 짓는다. 재료가 모자라면 아무것도 바뀌지 않는다. 다시 지을 때 누가 그 자리에 서 있으면
   * 하지 않는다(벽 속에 갇히지 않게). 잔해 위에 떨어진 것은 부른 쪽이 치운다(Expedition.shove). 내구도는 최대치를 넘지 않는다.
   */
  repair(id: string, bag: Bag, bodies: PlaceContext['bodies'] = []): RepairResult {
    const s = this.get(id);
    if (!s) return { ok: false, reason: L('없는 구조물이다', 'No such structure') };
    const plan = repairPlan(s);
    if (plan.kind === 'full') return { ok: false, reason: L('고칠 데가 없다', 'Nothing to repair') };
    if (plan.kind === 'rebuild') {
      const { w, d } = footprint(s.kind, s.rot);
      if (bodies.some(b => circleInBox(b.x, b.z, b.r, s.x, s.z, w, d))) return { ok: false, reason: L('누가 서 있다 · 비켜 서야 한다', 'Someone is standing here · step aside') };
    }
    const lack = missingItems(bag, plan.cost);
    if (lack.length) return { ok: false, reason: L(`재료가 모자란다 · ${costText(lack)}`, `Not enough materials · ${costText(lack)}`) };
    takeItems(bag, plan.cost);
    const before = s.hp;
    s.hp = Math.min(STRUCTURES[s.kind].maxHp, s.hp + plan.amount);
    // 부서진 동안 멈춰 있던 시설은 지금부터 다시 센다.
    if (before <= 0 && s.fac) s.fac = { ...s.fac, at: this.now };
    if (before <= 0) this.rebuild(); else this.version++;
    return { ok: true, structure: s, amount: s.hp - before, rebuilt: before <= 0 };
  }

  /**
   * 철거: 돌려받는 것은 refundOf. 가방에 다 안 들어가면 남은 것(left)을 부른 쪽이
   * 땅에 둔다. 물건이 든 창고는 비운 뒤에 철거한다.
   */
  demolish(id: string, bag: Bag): DemolishResult {
    const s = this.get(id);
    if (!s) return { ok: false, reason: L('없는 구조물이다', 'No such structure') };
    if (s.items?.some(Boolean)) return { ok: false, reason: L('창고를 비운 뒤에 철거할 수 있다', 'Empty the storage before demolishing') };
    const refund = this.salvage(s);
    const { left } = addToBag(bag, refund);
    this.structures.splice(this.structures.indexOf(s), 1);
    this.rebuild();
    return { ok: true, structure: s, refund, left };
  }

  /** 지금 철거하면 돌려받는 것 모두: 재료와, 시설에 모여 있는 물·채소. */
  salvage(s: Structure): Stack[] { return [...refundOf(s), ...this.produce(s)]; }

  /** 철거하면 버리게 되는 연료(L, 18단계). */
  spill(s: Structure): number { return s.kind === 'generator' && s.fac ? settle(s.kind, s.fac, this.now).n : 0; }

  /** 시설에 지금 모여 있는 것: 물, 다 자란 채소, 포탑의 탄(부서진 포탑에서도 꺼낸다). */
  private produce(s: Structure): Stack[] {
    if (s.kind === 'turret') return s.fac?.n ? [{ item: 'ammo9', n: s.fac.n }] : [];
    if (!s.fac || s.hp <= 0) return [];
    if (s.kind === 'rainBarrel') { const n = bottles(s.fac, this.now); return n ? [{ item: 'water', n }] : []; }
    return s.kind === 'garden' && growth(s.fac, this.now) >= 1 ? [{ item: 'veggies', n: FACILITY.garden.yield }] : [];
  }

  /** 손이 닿는 구조물 중 가장 가까운 것(몸 가운데에서 상자 가장자리까지). want로 고를 것을 좁힌다. */
  target(px: number, pz: number, reach: number = INTERACT.reach + 0.15, want: (s: Structure) => boolean = () => true): Structure | null {
    let best: Structure | null = null, bestD = Infinity;
    for (const s of this.structures) {
      if (!want(s)) continue;
      const { w, d } = footprint(s.kind, s.rot);
      const dx = Math.max(Math.abs(px - s.x) - w / 2, 0), dz = Math.max(Math.abs(pz - s.z) - d / 2, 0);
      const dist = Math.hypot(dx, dz);
      if (dist <= reach && dist < bestD) { bestD = dist; best = s; }
    }
    return best;
  }

  exportState(): ShelterState {
    return {
      structures: this.structures.map(s => ({ id: s.id, kind: s.kind, x: s.x, z: s.z, rot: s.rot, hp: s.hp, items: s.items ? s.items.map(x => (x ? { ...x } : null)) : null, ...(s.fac ? { fac: { ...s.fac } } : {}) })),
      nextId: this.nextId,
    };
  }

  /** 세이브를 덮는다(새로 만든 Shelter에 부른다). 내구도는 0~최대로 자르고, 창고 칸 수는 표에 맞춘다. */
  importState(st: ShelterState) {
    this.structures.length = 0;
    for (const r of st.structures) {
      const info = STRUCTURES[r.kind];
      if (!info) continue;
      let items: Bag | null = null;
      if (info.slots) {
        items = newBag(info.slots);
        (r.items ?? []).slice(0, info.slots).forEach((x, i) => { items![i] = x ? { ...x } : null; });
      }
      const s: Structure = { id: r.id, kind: r.kind, x: r.x, z: r.z, rot: ((r.rot % 4) + 4) % 4, hp: Math.max(0, Math.min(info.maxHp, r.hp)), items };
      if (isFacility(r.kind)) s.fac = loadFacility(r.kind, r.fac, this.now);
      this.structures.push(s);
    }
    const used = this.structures.map(s => Number(s.id.slice(2)) || 0);
    this.nextId = Math.max(st.nextId, ...used.map(n => n + 1), 1);
    this.rebuild();
  }
}

/** 재료 아이템인가(건설 창이 가방에서 세어 보인다). */
export const BUILD_MATERIALS: readonly ItemId[] = ['planks', 'scrap', 'parts'];
