import type { Bag } from './explore';
import { itemInfo, type ItemCategory, type ItemId, type Stack } from './items';
import { L } from './lang';

/** 가방 창의 "주변"과 휴대폰의 줍기 목록(28단계)에 보이는 한 줄. more는 한데 놓여 함께 줍는 다른 것의 수. */
export interface NearRow { id: string; item: ItemId; n: number; more: number; fits: boolean }

/** 그 줄의 이름: "통조림 외 2". */
export const rowName = (r: NearRow) => L(`${itemInfo(r.item).name}${r.more ? ` 외 ${r.more}` : ''}`, `${itemInfo(r.item).name}${r.more ? ` +${r.more}` : ''}`);

/** 보이는 차례: 싸우는 데 쓰는 것이 위, 재료가 아래. 가방 목록도 같은 차례다. */
const ORDER: Record<ItemCategory, number> = { weapon: 0, ammo: 1, attachment: 2, armor: 3, medical: 4, food: 5, drink: 5, tool: 6, special: 7, material: 8 };

/** 분류 차례, 같은 분류면 이름 차례. */
export function byKind(a: ItemId, b: ItemId): number {
  const x = itemInfo(a), y = itemInfo(b);
  return ORDER[x.category] - ORDER[y.category] || x.name.localeCompare(y.name, 'ko');
}

/** 가방 창에 보일 줄: 빈칸을 빼고 분류 차례로. slot은 가방의 진짜 칸 번호(쓰기·버리기가 이 번호로 가리킨다). */
export function bagRows(bag: Bag): { slot: number; stack: Stack }[] {
  return bag.flatMap((stack, slot) => (stack ? [{ slot, stack }] : [])).sort((a, b) => byKind(a.stack.item, b.stack.item) || b.stack.n - a.stack.n || a.slot - b.slot);
}

/** 휴대폰 줍기 목록에 보일 줄 수. 낮은 화면은 지도와 조작 단추 사이가 좁다. */
export const nearMax = (h: number): number => (h <= 385 || (h > 520 && h <= 600) ? 2 : h <= 720 ? 3 : 4);

export const sameRows = (a: readonly NearRow[], b: readonly NearRow[]) => a.length === b.length && a.every((r, i) => r.id === b[i].id && r.item === b[i].item && r.n === b[i].n && r.more === b[i].more && r.fits === b[i].fits);
