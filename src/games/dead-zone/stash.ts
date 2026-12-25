import { addToBag, newBag, type Bag } from './explore';
import { itemInfo, type ItemId } from './items';
import { byKind } from './nearby';
import { transfer } from './shelter';

/**
 * 창고·트렁크에 짐을 한 번에 풀고 정리하기(41단계). three.js·React를 모르는 순수 로직이다.
 */

/** 재료지만 가방에 있어야만 쓰는 것: 차에 다는 것과 호스, 씨앗. 연료통·배터리는 한 칸에 하나라 따로 적지 않는다. */
const IN_HAND: ReadonlySet<ItemId> = new Set<ItemId>(['hose', 'tire', 'bumper', 'seeds']);

/**
 * 짐 풀기로 넣을 가방 칸: 재료는 모두, 그 밖에는 저쪽에 이미 있는 묶음(먹을 것, 다른 총의 탄, 건전지 같은 것)만.
 * 가방에 있어야 쓰는 것은 남긴다: 약, 던지는 것, 만들어 둔 구조물, 한 칸에 하나인 것(무기·장비·열쇠·연료통·배터리), IN_HAND,
 * keep(퀵슬롯에 올린 것, 쓰는 총의 탄).
 */
export function unloadSlots(bag: Bag, store: Bag, keep: ReadonlySet<ItemId>): number[] {
  const there = new Set(store.flatMap(s => (s ? [s.item] : [])));
  return bag.flatMap((s, i) => {
    if (!s || keep.has(s.item)) return [];
    const info = itemInfo(s.item);
    if (info.stack === 1 || info.kit || info.throw || info.category === 'medical' || IN_HAND.has(s.item)) return [];
    return info.category === 'material' || there.has(s.item) ? [i] : [];
  });
}

/** 짐을 푼다. 들어간 수와, 자리가 없어 남은 수를 돌려준다. 저쪽의 덜 찬 칸을 먼저 채우려고 이미 있는 것부터 넣는다. */
export function unload(bag: Bag, store: Bag, keep: ReadonlySet<ItemId>): { moved: number; left: number } {
  const has = (i: number) => store.some(s => s?.item === bag[i]!.item);
  let moved = 0, left = 0;
  for (const i of unloadSlots(bag, store, keep).sort((a, b) => Number(has(b)) - Number(has(a)))) {
    const n = bag[i]!.n, k = transfer(bag, i, store, n);
    moved += k; left += n - k;
  }
  return { moved, left };
}

/** 정리한 모습: 흩어진 같은 것을 합치고, 가방 창과 같은 차례(분류, 이름)로 앞에서부터 채운다. 개수와 무기 상태는 그대로다. */
export function tidied(store: Bag): Bag {
  const out = newBag(store.length);
  addToBag(out, store.flatMap(s => (s ? [{ ...s }] : [])).sort((a, b) => byKind(a.item, b.item)));
  return out;
}

/** 이미 정리된 모습인가(정리 단추를 끌지 정한다). */
export function isTidy(store: Bag): boolean {
  const want = tidied(store);
  return store.every((s, i) => s?.item === want[i]?.item && s?.n === want[i]?.n);
}
