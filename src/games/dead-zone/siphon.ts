import { SIPHON } from './config';
import { countItem, type Bag } from './explore';
import { L } from './lang';
import { hashId } from './loot';
import { seeded, type Solid } from './world';

/**
 * 버려진 차에서 연료 빼기(19단계). 길가의 승용차·승합차는 탈 수 없는 월드 물체라 차 체계(vehicles.ts)에 넣지 않는다.
 * 여기서는 어느 차에 연료가 남았는지(판 시드로 정한다)와 이미 살핀 차만 다룬다. three.js·React를 모르는 순수 로직이다.
 *
 * 이 게임의 연료통은 늘 10L 한 통이라, 차마다 한 통이 있거나 비어 있다(몇 리터만 남으면 담을 곳이 없다).
 */

export interface Wreck { id: string; name: string; x: number; z: number; w: number; d: number; fuel: boolean }

const NAMES: Partial<Record<Solid['kind'], string>> = { car: L('버려진 차', 'Abandoned car'), van: L('버려진 승합차', 'Abandoned van') };

export class Wrecks {
  readonly list: readonly Wreck[];
  /** 이미 빼냈거나 비어 있던 차. 다시 고르지 않는다. */
  private readonly done = new Set<string>();

  constructor(solids: readonly Solid[], seed: number) {
    this.list = solids.filter(s => NAMES[s.kind] && s.w !== undefined && s.d !== undefined).map(s => {
      const id = `${s.x},${s.z}`;
      return { id, name: NAMES[s.kind]!, x: s.x, z: s.z, w: s.w!, d: s.d!, fuel: seeded((seed ^ hashId(`wreck:${id}`)) >>> 0)() < SIPHON.chance };
    });
  }

  get(id: string): Wreck | null { return this.list.find(w => w.id === id) ?? null; }

  /** 손이 닿는(차체 가장자리까지 reach) 아직 살피지 않은 차 가운데 가장 가까운 것. */
  near(x: number, z: number, reach: number = SIPHON.reach): Wreck | null {
    let best: Wreck | null = null, bd = reach;
    for (const w of this.list) {
      const dx = Math.max(Math.abs(x - w.x) - w.w / 2, 0), dz = Math.max(Math.abs(z - w.z) - w.d / 2, 0), d = Math.hypot(dx, dz);
      if (d <= bd && !this.done.has(w.id)) { bd = d; best = w; }
    }
    return best;
  }

  finish(id: string) { if (this.get(id)) this.done.add(id); }

  exportState(): string[] { return [...this.done]; }
  /** 세이브를 덮는다. 월드에서 사라진 차는 버린다. */
  importState(ids: readonly string[]) { this.done.clear(); for (const id of ids) this.finish(id); }
}

/** 빈 연료통 하나를 채운 통으로 바꾼다(같은 칸이라 자리가 모자라지 않다). 빈 통이 없으면 false. */
export function fillOne(bag: Bag): boolean {
  const i = bag.findIndex(s => s?.item === 'emptyCan');
  if (i < 0) return false;
  bag[i] = { item: 'fuelCan', n: 1 };
  return true;
}

/** 지금 뺄 수 없는 까닭. 호스는 닳지 않는다. 뺄 수 있으면 null. */
export function siphonBlock(bag: Bag): string | null {
  if (!countItem(bag, 'hose')) return L('호스가 있어야 연료를 뺀다 · 동부 정비소를 찾아보자', 'Need a hose to siphon fuel · try the auto shop in the east');
  return countItem(bag, 'emptyCan') ? null : L('담을 빈 연료통이 있어야 한다', 'Need an empty fuel can to fill');
}
