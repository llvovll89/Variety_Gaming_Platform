import { VEHICLE } from './config';
import type { Bag } from './explore';
import type { Stack } from './items';
import { L } from './lang';
import { costText, missingItems, takeItems } from './shelter';
import type { Vehicle, VehicleSpec } from './vehicles';

/**
 * 차 개조(19단계): 범퍼 철판·창 철망·지붕 짐칸·보조 연료통. three.js·React를 모르는 순수 로직이다.
 *
 * 개조는 차종 값에 얹는 배율·더하기일 뿐이고, 얹는 곳은 modSpec 하나다. 물리·주유·트렁크·계기판은 모두 specOf로 값을 읽으므로
 * 따로 손대지 않아도 된다. 개조가 없으면 차종 표의 값 그대로(같은 객체)다. 한 번 단 것은 떼지 않는다.
 */

export type CarMod = 'bumper' | 'mesh' | 'rack' | 'tank';
export const CAR_MODS = ['bumper', 'mesh', 'rack', 'tank'] as const satisfies readonly CarMod[];

export interface CarModInfo { name: string; cost: Stack[]; result: string; apply: (s: VehicleSpec) => Partial<VehicleSpec> }

export const CAR_MOD_INFO: Record<CarMod, CarModInfo> = {
  bumper: {
    name: L('범퍼 철판', 'Bumper plate'), cost: [{ item: 'bumper', n: 1 }, { item: 'tire', n: 1 }, { item: 'parts', n: 2 }], result: L('들이받는 힘 +30% · 부딪힐 때 덜 상한다(−20%)', 'Ramming force +30% · less damage on impact (−20%)'),
    apply: s => ({ ram: s.ram * 1.3, armor: s.armor * 0.8 }),
  },
  mesh: {
    name: L('창 철망', 'Window mesh'), cost: [{ item: 'scrap', n: 4 }, { item: 'parts', n: 2 }, { item: 'tape', n: 1 }], result: L('좀비가 두드려도 절반만 상한다 · 창이 깨져도 차에서 잘 수 있다', 'Zombie pounding does half damage · you can sleep in the car even with broken windows'),
    apply: s => ({ claw: s.claw * 0.5 }),
  },
  rack: {
    name: L('지붕 짐칸', 'Roof rack'), cost: [{ item: 'planks', n: 3 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 1 }], result: L('트렁크 +6칸', 'Trunk +6 slots'),
    apply: s => ({ trunk: s.trunk + 6 }),
  },
  tank: {
    name: L('보조 연료통', 'Spare fuel tank'), cost: [{ item: 'emptyCan', n: 2 }, { item: 'hose', n: 1 }, { item: 'parts', n: 2 }], result: L('연료통 +20L', 'Fuel tank +20L'),
    apply: s => ({ maxFuel: s.maxFuel + 20 }),
  },
};

/** 차종마다 개조 조합(16가지)별로 한 번만 만든 값. 매 프레임 여러 번 읽으므로 새로 만들지 않는다. */
const cache = new WeakMap<VehicleSpec, VehicleSpec[]>();

/** 개조를 얹은 차종 값. 개조가 없으면 base 그대로. */
export function modSpec(base: VehicleSpec, mods: readonly CarMod[] | undefined): VehicleSpec {
  if (!mods?.length) return base;
  let mask = 0;
  for (const m of mods) mask |= 1 << CAR_MODS.indexOf(m);
  let list = cache.get(base);
  if (!list) cache.set(base, list = []);
  if (!list[mask]) {
    let s = base;
    CAR_MODS.forEach((m, i) => { if (mask & (1 << i)) s = { ...s, ...CAR_MOD_INFO[m].apply(s) }; });
    list[mask] = s;
  }
  return list[mask];
}

export interface ModOption { mod: CarMod; name: string; cost: Stack[]; result: string; time: number; done: boolean; ok: boolean; reason: string }

/** 차량 메뉴의 개조 목록. tools: 렌치가 있거나 차고 안에 세웠다. */
export function modOptions(v: Vehicle, bag: Bag, tools: boolean): ModOption[] {
  return CAR_MODS.map(mod => {
    const { name, cost, result } = CAR_MOD_INFO[mod], done = v.mods.includes(mod), lack = missingItems(bag, cost);
    const reason = done ? L('달았다', 'Installed') : v.engine !== 'off' ? L('시동을 끄고 달아야 한다', 'Turn off the engine first') : !tools ? L('렌치가 있거나 차고에 세워야 한다', 'Needs a wrench or a garage') : lack.length ? L(`재료가 모자라다 · ${costText(lack)} 더`, `Not enough materials · ${costText(lack)} more`) : '';
    return { mod, name, cost, result, time: VEHICLE.modTime, done, ok: !reason, reason };
  });
}

/** 개조를 단다. 할 수 없었으면 false(아무것도 바뀌지 않는다). 지붕 짐칸은 트렁크 칸을 바로 늘린다. */
export function applyMod(v: Vehicle, bag: Bag, mod: CarMod, tools: boolean): boolean {
  const o = modOptions(v, bag, tools).find(x => x.mod === mod);
  if (!o?.ok || !takeItems(bag, o.cost)) return false;
  // 늘 같은 차례로 적는다(세이브·그림이 단 순서에 따라 달라지지 않게).
  v.mods = CAR_MODS.filter(m => m === mod || v.mods.includes(m));
  if (mod === 'rack') for (let i = 0; i < 6; i++) v.trunk.push(null);
  return true;
}
