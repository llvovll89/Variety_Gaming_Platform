import { useSyncExternalStore } from 'react';
import { AsteriskIcon, BackpackIcon, BatteryHighIcon, BellRingingIcon, BowlFoodIcon, CrosshairSimpleIcon, CubeIcon, DropIcon, FirstAidKitIcon, FlashlightIcon, HammerIcon, HardHatIcon, HashIcon, KeyIcon, TShirtIcon, WrenchIcon } from '@phosphor-icons/react';
import { onThumbs, thumbSheet } from './art/thumbs';
import { BATTERY_ITEM } from './flashlight';
import { itemInfo, type ItemCategory, type ItemId } from './items';
import { WeaponIcon } from './weaponIcons';

const CATEGORY_ICON: Record<ItemCategory, typeof CubeIcon> = {
  food: BowlFoodIcon, drink: DropIcon, medical: FirstAidKitIcon, weapon: HammerIcon, ammo: CubeIcon, armor: TShirtIcon, attachment: CrosshairSimpleIcon, material: CubeIcon, tool: WrenchIcon, special: KeyIcon,
};

/** 작업대에서 만든 구조물 한 벌(17단계)의 그림. 건설 창의 그림과 같다. */
export const KIT_ICON: Partial<Record<ItemId, typeof CubeIcon>> = { nailWall: HashIcon, spikeWall: AsteriskIcon, canLine: BellRingingIcon };

/**
 * 아이템 그림. 28단계부터 바닥에 놓이는 모양 그대로 그린 그림(art/thumbs)을 쓰고, 아직 그리지 않았으면(처음 몇 순간, 처음 화면)
 * 기호로 보인다. 작업대에서 만든 구조물은 건설 창과 같은 기호를 쓴다.
 */
export function ItemIcon({ item, size = 22 }: { item: ItemId; size?: number }) {
  const sheet = useSyncExternalStore(onThumbs, thumbSheet, thumbSheet), at = sheet?.at.get(item);
  if (sheet && at !== undefined && !KIT_ICON[item]) {
    const px = Math.round(size * 1.5), x = at % sheet.cols, y = Math.floor(at / sheet.cols);
    return <span className="dz-thumb" aria-hidden="true" style={{ width: px, height: px, backgroundImage: `url(${sheet.url})`, backgroundSize: `${sheet.cols * 100}% ${sheet.rows * 100}%`, backgroundPosition: `${(x / Math.max(1, sheet.cols - 1)) * 100}% ${(y / Math.max(1, sheet.rows - 1)) * 100}%` }} />;
  }
  const info = itemInfo(item);
  if (info.equip?.weapon || info.equip?.gun || info.ammoFor || info.optic) return <WeaponIcon item={item} size={size} />;
  const Icon = info.torch ? FlashlightIcon : item === BATTERY_ITEM ? BatteryHighIcon : KIT_ICON[item] ?? (info.equip?.slots ? BackpackIcon : info.equip?.slot === 'head' ? HardHatIcon : CATEGORY_ICON[info.category]);
  return <Icon size={size} weight="duotone" aria-hidden="true" />;
}
