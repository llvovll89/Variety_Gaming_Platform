import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { ArrowFatLinesDownIcon, ArrowFatLinesUpIcon, AsteriskIcon, BackpackIcon, BedIcon, BellRingingIcon, BowlFoodIcon, CheckIcon, CrosshairSimpleIcon, CubeIcon, BatteryHighIcon, DropIcon, FirstAidKitIcon, FlashlightIcon, HammerIcon, HandFistIcon, HardHatIcon, HashIcon, KeyIcon, ShieldIcon, TShirtIcon, WarehouseIcon, WrenchIcon } from '@phosphor-icons/react';
import { WeaponIcon } from './weaponIcons';
import { GameDialog } from '../../shared/kit/GameDialog';
import { objectParticle } from '../../shared/korean';
import type { Bag } from './explore';
import type { Player } from './engine';
import { GUNS, OPTICS } from './guns';
import { canUse, capOf, durabilityOf, effectText, gunOf, maxDurability, usableWalking, type Equipment } from './inventory';
import { CRAFT_MATERIALS } from './crafting';
import { BUILD_MATERIALS, FACILITY_ORDER, STRUCTURES } from './shelter';
import { CATEGORY_LABEL, itemInfo, type EquipSlot, type ItemCategory, type ItemId, type Wear } from './items';
import { BATTERY_ITEM, torchPercent, type Torch } from './flashlight';
import { canQuick, QUICK_SLOTS, type QuickSlots } from './quickslots';
import type { Note } from './loot';
import { savedAtText } from './save';
import { EXPLORE_ZONES } from './zones';
import { REGIONS, type RegionId } from './regions';
import { PLACES, type BuildingId } from './interiors';
import { RISK_COLOR } from './minimap';

/**
 * 게임 위에 여는 창: 가방(I: 쓰기·버리기·장착), 지도(M), 쪽지, 쉘터 창고(6단계), 쓰러졌을 때. 가방을 빼고는 열려 있는 동안 게임이 멈춘다(DeadZoneApp의 panel). 가방을 보는 동안에는 세상이 흐른다.
 * 공용 GameDialog(네이티브 dialog)라 Esc로 닫히고 초점이 창 안에 머문다.
 */

const CATEGORY_ICON: Record<ItemCategory, typeof CubeIcon> = {
  food: BowlFoodIcon, drink: DropIcon, medical: FirstAidKitIcon, weapon: HammerIcon, ammo: CubeIcon, armor: TShirtIcon, attachment: CrosshairSimpleIcon, material: CubeIcon, tool: WrenchIcon, special: KeyIcon,
};

/** 작업대에서 만든 구조물 한 벌(17단계)의 그림. 건설 창의 그림과 같다. */
export const KIT_ICON: Partial<Record<ItemId, typeof CubeIcon>> = { nailWall: HashIcon, spikeWall: AsteriskIcon, canLine: BellRingingIcon };

/** 아이템 칸의 그림: 무기·탄약은 실루엣 그림(weaponIcons), 나머지는 분류 기호. */
export function ItemIcon({ item, size = 22 }: { item: ItemId; size?: number }) {
  const info = itemInfo(item);
  if (info.equip?.weapon || info.equip?.gun || info.ammoFor || info.optic) return <WeaponIcon item={item} size={size} />;
  const Icon = info.torch ? FlashlightIcon : item === BATTERY_ITEM ? BatteryHighIcon : KIT_ICON[item] ?? (info.equip?.slots ? BackpackIcon : info.equip?.slot === 'head' ? HardHatIcon : CATEGORY_ICON[info.category]);
  return <Icon size={size} weight="duotone" aria-hidden="true" />;
}

/** 무기 한 자루의 상태 글(8단계): "내구도 120/150 · 탄창 8/12". 무기가 아니면 빈 글. */
export function wearText(item: ItemId, w: Wear): string {
  const max = maxDurability(item), gun = itemInfo(item).equip?.gun;
  const parts: string[] = [];
  // 고쳐 쓴 무기(17단계)는 줄어든 최대치와 새것의 값을 함께 적는다.
  if (max) parts.push(`내구도 ${durabilityOf(item, w)}/${capOf(item, w)}${capOf(item, w) < max ? ` (새것 ${max})` : ''}`);
  if (gun) parts.push(`탄창 ${w.mag ?? 0}/${GUNS[gun].mag}`);
  if (gun && w.optic) parts.push(OPTICS[w.optic].name);
  return parts.join(' · ');
}

/** 칸 아래의 얇은 내구도 막대(무기만). 1/4 아래면 붉다. */
function WearBar({ item, w }: { item: ItemId; w: Wear }) {
  const max = maxDurability(item);
  if (!max) return null;
  const k = durabilityOf(item, w) / max;
  return <i className="dz-wear" data-low={k <= 0.25 || undefined} style={{ transform: `scaleX(${k})` }} aria-hidden="true" />;
}
const RARITY_LABEL = { common: '흔함', uncommon: '드묾', rare: '귀함' } as const;

/** 시설을 지을 때만 드는 재료(18단계): 경첩·천이 어느 시설에 드는지. */
const facilityUse = (item: ItemId) => FACILITY_ORDER.filter(k => STRUCTURES[k].cost.some(c => c.item === item)).map(k => STRUCTURES[k].name).join('·');

/** 바로 쓰지 않는 재료·도구가 어디에 쓰이는지. */
function materialHint(item: ItemId): string {
  if (itemInfo(item).kit) return '쉘터 마당에서 건설 모드를 열어 세운다.';
  const build = BUILD_MATERIALS.includes(item), craft = CRAFT_MATERIALS.has(item);
  if (build) return `쉘터를 짓고 고치는 재료다. 쉘터 마당에서 건설 모드를 열어 쓴다.${craft ? ' 작업대에서도 쓴다.' : ''}`;
  const facility = facilityUse(item);
  if (item === 'seeds') return '쉘터 마당에 지은 텃밭에 심는다.';
  if (craft) return `쉘터 작업대에서 쓰는 재료다.${facility ? ` ${facility}를 지을 때도 든다.` : ''}`;
  if (facility) return `쉘터에 ${facility}를 지을 때 쓴다.`;
  if (item === 'hose') return '버려진 차 옆에서 연료를 뺄 때 쓴다. 차에 보조 연료통을 달 때도 든다.';
  if (item === 'tire' || item === 'bumper') return '차량 메뉴의 개조에서 차 앞에 단다.';
  return itemInfo(item).category === 'material' ? '차에 쓰는 물건이다.' : '쓸 수 없다 · 나중에 만들기에 쓰는 재료다.';
}

/** 받침에 따라 '은'·'는'을 붙인다(을/를과 같은 규칙). */
const topic = (word: string) => `${word}${objectParticle(word) === '을' ? '은' : '는'}`;

/** 장비 칸 이름. */
const SLOT_LABEL: Record<EquipSlot, string> = { weapon: '무기', head: '투구', armor: '방어구', pack: '배낭' };

/** 가방에서 고른 것: 가방 칸, 또는 장비 칸. */
type Pick = { kind: 'bag'; slot: number } | { kind: 'equip'; which: EquipSlot };

export interface BagActions {
  /** 쓰기를 시작한다(가방이 닫히고 그 자리에서 쓴다). 못 쓰면 이유를 돌려준다. */
  onUse: (slot: number) => string | null;
  /** 버린다(발밑에 놓아 다시 주울 수 있다). 결과 문장을 돌려준다. */
  onDrop: (slot: number, n: number) => string;
  onEquip: (slot: number) => string;
  onUnequip: (which: EquipSlot) => string;
  /** 조준경을 지금 든 총에 단다 · 든 총에서 뗀다(21단계). 결과 문장을 돌려준다. */
  onAttach: (slot: number) => string;
  onDetach: () => string;
  /** 퀵슬롯 칸 i에 올린다(이미 그 칸이면 내린다, 8단계). 결과 문장을 돌려준다. */
  onQuick: (i: number, item: ItemId) => string;
}

/**
 * 가방(I): 위에 장비 네 칸과 지금 몸 상태, 가운데 가방(열두 칸, 배낭을 메면 스물네 칸까지), 아래에 고른 것의 설명·효과와 할 일
 * (사용·장착·달기·버리기·해제). 쓸 수 없는 것은 버튼을 끄고 왜 안 되는지 적는다. 게임은 멈추지 않는다(좀비가 다가온다).
 * 21단계부터 화면 한쪽에 붙어 뜨고(모달이 아니다) 열어 둔 채 걷고 달릴 수 있다. 바깥을 누르면 닫힌다(DeadZoneApp).
 */
export function BagDialog({ bag, equipment, player, quick, torch, actions, onClose }: { bag: Bag; equipment: Equipment; player: Player; quick: QuickSlots; torch: Torch; actions: BagActions; onClose: () => void }) {
  const titleId = useId(), statusId = useId();
  const [pick, setPick] = useState<Pick>(() => ({ kind: 'bag', slot: Math.max(0, bag.findIndex(Boolean)) }));
  const [notice, setNotice] = useState('');
  const used = bag.filter(Boolean).length;
  const stack = pick.kind === 'bag' ? bag[pick.slot] : null;
  const item: ItemId | null = pick.kind === 'bag' ? stack?.item ?? null : equipment[pick.which];
  const info = item ? itemInfo(item) : null;
  const check = item && pick.kind === 'bag' ? canUse(player, item) : null;
  const held = gunOf(equipment);
  /** 고른 조준경을 지금 든 총에 달 수 없는 까닭(달 수 있으면 빈 글). */
  const opticBlock = !info?.optic ? '' : !held ? '총을 들고 있어야 달 수 있다.' : !held.optics.includes(info.optic) ? `${held.name}에는 달 수 없다.` : equipment.wear.optic === info.optic ? '이미 같은 조준경이 달려 있다.' : '';
  const choose = (next: Pick) => { setPick(next); setNotice(''); };
  const run = (msg: string | null) => { if (msg) setNotice(msg); };
  const vital = (label: string, v: number, low: number) => <span data-low={v <= low || undefined}>{label} <b>{Math.round(v)}</b></span>;

  return (
    <GameDialog labelledBy={titleId} onClose={onClose} modal={false} loopFocus className="dz-dialog dz-bag">
      <header className="dz-dialog-head">
        <h2 id={titleId}>가방</h2>
        <span>{used} / {bag.length}칸</span>
      </header>
      <p className="dz-bag-vitals" aria-label="지금 몸 상태">
        {vital('체력', player.health, 30)}{vital('허기', player.hunger, 25)}{vital('갈증', player.thirst, 25)}{vital('스태미나', player.stamina, 20)}
      </p>
      <ul className="dz-equip" aria-label="장비">
        {(['weapon', 'head', 'armor', 'pack'] as const).map(which => {
          const id = equipment[which], Icon = which === 'weapon' ? HandFistIcon : which === 'head' ? HardHatIcon : which === 'armor' ? ShieldIcon : BackpackIcon;
          const on = pick.kind === 'equip' && pick.which === which;
          return (
            <li key={which}>
              <button type="button" className="dz-slot dz-equip-slot" data-empty={id ? undefined : ''} aria-pressed={on} onClick={() => choose({ kind: 'equip', which })}>
                <small>{SLOT_LABEL[which]}</small>
                {id ? <ItemIcon item={id} /> : <Icon size={22} weight="duotone" aria-hidden="true" />}
                <span>{id ? itemInfo(id).name : which === 'weapon' ? '맨주먹' : '없음'}</span>
                {id && which === 'weapon' && <WearBar item={id} w={equipment.wear} />}
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="dz-slots" data-many={bag.length > 12 ? '' : undefined}>
        {bag.map((s, i) => {
          const on = pick.kind === 'bag' && pick.slot === i;
          if (!s) return <li key={i}><button type="button" className="dz-slot" data-empty="" aria-pressed={on} aria-label="빈 칸" onClick={() => choose({ kind: 'bag', slot: i })} /></li>;
          const si = itemInfo(s.item), q = quick.indexOf(s.item);
          return (
            <li key={i}>
              <button type="button" className="dz-slot" data-rarity={si.rarity} data-usable={si.use && canUse(player, s.item).ok ? '' : undefined} aria-pressed={on} onClick={() => choose({ kind: 'bag', slot: i })} data-kit-autofocus={on ? '' : undefined}>
                <ItemIcon item={s.item} />
                <span>{si.name}</span>
                {s.n > 1 && <b>×{s.n}</b>}
                {q >= 0 && <em className="dz-qtag" aria-label={`퀵슬롯 ${q + 1}`}>{q + 1}</em>}
                <WearBar item={s.item} w={s} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="dz-detail" aria-live="polite">
        {info && item ? (
          <>
            <p className="dz-detail-name">{info.name} <small>{CATEGORY_LABEL[info.category]} · {RARITY_LABEL[info.rarity]}{pick.kind === 'bag' && stack ? ` · ${stack.n}개 (한 칸에 ${info.stack}개)` : ' · 장착 중'}</small></p>
            <p>{info.desc}</p>
            {effectText(item) && <p className="dz-effect">{effectText(item)}</p>}
            {wearText(item, pick.kind === 'bag' ? stack ?? {} : equipment.wear) && <p className="dz-effect">{wearText(item, pick.kind === 'bag' ? stack ?? {} : equipment.wear)}</p>}
            {canQuick(item) && (
              <div className="dz-quickpick" role="group" aria-label="퀵슬롯에 올리기">
                <span>퀵슬롯</span>
                {Array.from({ length: QUICK_SLOTS }, (_, k) => (
                  <button key={k} type="button" aria-pressed={quick[k] === item} onClick={() => run(actions.onQuick(k, item))}>
                    {k + 1}{quick[k] && quick[k] !== item ? <small>{itemInfo(quick[k]!).name}</small> : null}
                  </button>
                ))}
              </div>
            )}
            <p className="dz-usable" id={statusId} data-ok={(check?.ok || pick.kind === 'equip' || info.equip || info.torch || (info.optic && !opticBlock)) ? '' : undefined}>
              {pick.kind === 'equip' ? '장착 중이다. 해제하면 가방으로 돌아간다.'
                : info.use ? (check?.ok ? (usableWalking(item) ? '지금 쓸 수 있다. 걸으면서 먹을 수 있고, 달리거나 맞으면 그만둔다.' : '지금 쓸 수 있다. 쓰는 동안 움직이거나 맞으면 그만둔다.') : `쓸 수 없다 · ${check && !check.ok ? check.reason : ''}`)
                : info.torch ? `${torch.on ? '켜져 있다' : '꺼져 있다'} · 넣은 건전지 ${torchPercent(torch)}%. 다 닳으면 가방의 건전지를 저절로 넣는다.`
                : item === BATTERY_ITEM ? '손전등에 저절로 들어간다. 따로 쓰지 않아도 된다.'
                : info.equip ? `장착할 수 있다${equipment[info.equip.slot] ? ` · 지금 장착한 ${topic(itemInfo(equipment[info.equip.slot]!).name)} 가방으로 돌아간다` : ''}.`
                : info.optic ? opticBlock || `지금 든 ${gunOf(equipment)!.name}에 달 수 있다.`
                : info.later ? `아직 쓸 데가 없다${info.keep ? ' · 버릴 수는 없다' : ' · 쉘터 창고에 모아 둘 수 있다'}.` : info.keep ? '쓸 수 없다 · 버릴 수도 없다. 잘 챙겨 두자.' : materialHint(item)}
            </p>
          </>
        ) : <p>{pick.kind === 'equip' ? `${SLOT_LABEL[pick.which]} 칸이 비었다. 가방에서 장착할 것을 골라 보자.` : used ? '빈 칸이다.' : '아직 빈 가방이에요. 호박색 표식이 뜬 곳에 다가가 F를 눌러 뒤져 보세요.'}</p>}
        {notice && <p className="dz-notice" role="status">{notice}</p>}
      </div>
      <div className="dz-item-actions">
        {/* 장비가 아닌 것에는 늘 사용 버튼을 두고, 못 쓰면 끈다(왜 안 되는지는 위 문장이 말한다). */}
        {pick.kind === 'bag' && info && !info.equip && !info.optic && <button type="button" className="dz-primary" disabled={!check?.ok && !info.torch} aria-describedby={statusId} onClick={() => run(actions.onUse(pick.slot))}>{info.torch ? (torch.on ? '끄기' : '켜기') : '사용'}</button>}
        {pick.kind === 'bag' && info?.equip && <button type="button" className="dz-primary" onClick={() => {
          // 장착하면 그 장비 칸을 고른 채로 둔다(가방 칸은 비거나 벗은 것이 들어온다).
          const which = info.equip!.slot;
          run(actions.onEquip(pick.slot));
          setPick({ kind: 'equip', which });
        }}>장착</button>}
        {pick.kind === 'bag' && info?.optic && <button type="button" className="dz-primary" disabled={!!opticBlock} aria-describedby={statusId} onClick={() => {
          run(actions.onAttach(pick.slot));
          setPick({ kind: 'equip', which: 'weapon' });
        }}>달기</button>}
        {pick.kind === 'equip' && pick.which === 'weapon' && held && equipment.wear.optic && <button type="button" className="dz-secondary" onClick={() => run(actions.onDetach())}>조준경 떼기</button>}
        {pick.kind === 'equip' && item && <button type="button" className="dz-primary" onClick={() => run(actions.onUnequip(pick.which))}>장착 해제</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, 1))}>{stack.n > 1 ? '1개 버리기' : '버리기'}</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && stack.n > 1 && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, stack.n))}>모두 버리기</button>}
        <button type="button" className="dz-secondary dz-close" onClick={onClose}>닫기 (I)</button>
      </div>
    </GameDialog>
  );
}

/** 옮기기 창에서 고른 칸: 가방 쪽인가 보관함(창고·트렁크) 쪽인가. */
type StoragePick = { side: 'bag' | 'store'; slot: number };

/**
 * 가방과 보관함 사이 옮기기(6단계 창고, 11단계 트렁크가 함께 쓴다): 왼쪽(휴대폰은 위)에 가방, 오른쪽(아래)에 보관함 칸.
 * 칸을 고르고 개수를 정해(− / +, 1개·모두) 건너편으로 옮긴다. 옮기기는 onMove가 맡고(넘치면 들어간 만큼만), 결과 문장을
 * 돌려받아 보인다. extra는 아래 버튼 줄 끝에 붙일 것(닫기 등).
 */
export function TransferPanel({ bag, store, storeLabel, onMove, extra }: {
  bag: Bag; store: Bag; storeLabel: string;
  onMove: (from: 'bag' | 'store', slot: number, n: number) => string;
  extra?: React.ReactNode;
}) {
  const [pick, setPick] = useState<StoragePick | null>(() => {
    const i = bag.findIndex(Boolean);
    return i >= 0 ? { side: 'bag', slot: i } : null;
  });
  const [qty, setQty] = useState(1);
  const [notice, setNotice] = useState('');
  const stored = store.filter(Boolean).length, used = bag.filter(Boolean).length;
  const total = store.reduce((n, s) => n + (s?.n ?? 0), 0);
  const stack = pick ? (pick.side === 'bag' ? bag : store)[pick.slot] : null;
  const info = stack ? itemInfo(stack.item) : null;
  const n = stack ? Math.max(1, Math.min(qty, stack.n)) : 1;
  const choose = (side: 'bag' | 'store', slot: number) => { setPick({ side, slot }); setQty(1); setNotice(''); };
  const move = (k: number) => {
    if (!pick || !stack) return;
    setNotice(onMove(pick.side, pick.slot, k));
    setQty(1);
  };
  const grid = (side: 'bag' | 'store', list: Bag, label: string) => (
    <ul className="dz-slots" data-side={side} aria-label={label}>
      {list.map((s, i) => {
        const on = pick?.side === side && pick.slot === i;
        if (!s) return <li key={i}><button type="button" className="dz-slot" data-empty="" aria-pressed={on} aria-label="빈 칸" onClick={() => choose(side, i)} /></li>;
        const si = itemInfo(s.item);
        return (
          <li key={i}>
            <button type="button" className="dz-slot" data-rarity={si.rarity} aria-pressed={on} onClick={() => choose(side, i)} data-kit-autofocus={on ? '' : undefined}>
              <ItemIcon item={s.item} />
              <span>{si.name}</span>
              {s.n > 1 && <b>×{s.n}</b>}
              <WearBar item={s.item} w={s} />
            </button>
          </li>
        );
      })}
    </ul>
  );
  const toStore = pick?.side === 'bag';
  const verb = toStore ? '넣기' : '꺼내기';
  return (
    <>
      <div className="dz-storage-body">
        <section>
          <h3>가방 <small>{used} / {bag.length}칸 · 빈 칸 {bag.length - used}</small></h3>
          {grid('bag', bag, '가방')}
        </section>
        <section>
          <h3>{storeLabel} <small>{stored} / {store.length}칸 · 빈 칸 {store.length - stored} · 보관 {total}개</small></h3>
          {grid('store', store, storeLabel)}
        </section>
      </div>
      <div className="dz-detail" aria-live="polite">
        {info && stack ? (
          <>
            <p className="dz-detail-name">{info.name} <small>{CATEGORY_LABEL[info.category]} · {stack.n}개 · {toStore ? '가방' : storeLabel}에 있다</small></p>
            <p>{info.desc}</p>
            {wearText(stack.item, stack) && <p className="dz-effect">{wearText(stack.item, stack)}</p>}
          </>
        ) : <p>{stored || used ? '빈 칸이다. 옮길 것을 골라 보자.' : `가방도 ${storeLabel}도 비었다.`}</p>}
        {notice && <p className="dz-notice" role="status">{notice}</p>}
      </div>
      <div className="dz-item-actions">
        {stack && (
          <>
            {stack.n > 1 && (
              <div className="dz-qty" role="group" aria-label="옮길 개수">
                <button type="button" aria-label="하나 덜" disabled={n <= 1} onClick={() => setQty(Math.max(1, n - 1))}>−</button>
                <output aria-live="polite">{n}<small>/{stack.n}</small></output>
                <button type="button" aria-label="하나 더" disabled={n >= stack.n} onClick={() => setQty(Math.min(stack.n, n + 1))}>+</button>
              </div>
            )}
            <button type="button" className="dz-primary" onClick={() => move(n)}>
              {toStore ? <ArrowFatLinesDownIcon size={16} weight="bold" aria-hidden="true" /> : <ArrowFatLinesUpIcon size={16} weight="bold" aria-hidden="true" />}
              {n}개 {verb}
            </button>
            {stack.n > 1 && n < stack.n && <button type="button" className="dz-secondary" onClick={() => move(stack.n)}>모두 {verb}</button>}
          </>
        )}
        {extra}
      </div>
    </>
  );
}

/** 쉘터 창고(6단계): 이름과 내구도 아래에 가방·창고 옮기기(TransferPanel). 게임은 멈춰 있다. */
export function StorageDialog({ name, bag, store, hp, maxHp, onMove, onClose }: {
  name: string; bag: Bag; store: Bag; hp: number; maxHp: number;
  onMove: (from: 'bag' | 'store', slot: number, n: number) => string;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-storage kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}><WarehouseIcon size={20} weight="bold" aria-hidden="true" />{name}</h2>
        <span>내구도 {Math.ceil(hp)} / {maxHp}</span>
      </header>
      <TransferPanel bag={bag} store={store} storeLabel="창고" onMove={onMove} extra={<button type="button" className="dz-secondary dz-close" onClick={onClose}>닫기</button>} />
    </GameDialog>
  );
}

/** 지도 보기(10단계): 내 둘레만 크게, 또는 월드 전체. */
export type MapZoom = 'near' | 'all';

/**
 * 전체 지도: 밝힌 땅, 뒤질 곳(남은 곳·비운 곳), 지역(이름·위험도·가 봤는지), 둘러본 구역 목록.
 * 10단계: 넓어진 월드라 "둘레"(내 둘레 70m)와 "전체"를 고른다. 건물 안이면 고르는 단추를 감춘다(평면도 하나뿐).
 */
export function MapDialog({ draw, visited, regions, entered, safe, searched, total, zoom, onZoom, onClose }: {
  draw: (ctx: CanvasRenderingContext2D, size: number, dpr: number) => void; visited: string[]; regions: readonly RegionId[];
  /** 들어가 본 건물과 그중 정리한 건물(16단계). */
  entered: readonly BuildingId[]; safe: readonly BuildingId[];
  searched: number; total: number; zoom: MapZoom | null; onZoom: (z: MapZoom) => void; onClose: () => void;
}) {
  const titleId = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const paint = () => {
      const size = c.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!size) return;
      c.width = c.height = Math.round(size * dpr);
      const ctx = c.getContext('2d');
      if (ctx) draw(ctx, size, dpr);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, [draw]);
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-map kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}>지도</h2>
        <span>뒤진 곳 {searched} / {total}</span>
      </header>
      <div className="dz-map-body">
        <canvas ref={canvas} className="dz-map-canvas" role="img" aria-label="지금까지 밝힌 지도. 호박색 점은 아직 뒤질 것이 남은 곳, 회색 테는 비운 곳, 푸른 회색 네모는 찾은 차(밝은 테는 타고 있는 차). 지역 이름 아래 막대는 위험도." />
        <div className="dz-map-side">
          {zoom && (
            <div className="dz-map-zoom" role="group" aria-label="지도 보기">
              <button type="button" aria-pressed={zoom === 'near'} onClick={() => onZoom('near')}>둘레</button>
              <button type="button" aria-pressed={zoom === 'all'} onClick={() => onZoom('all')}>전체</button>
            </div>
          )}
          <p className="dz-legend"><span><i data-k="loot" />뒤질 곳</span> <span><i data-k="empty" />비운 곳</span> <span><i data-k="car" />찾은 차</span> <span><i data-k="me" />나</span></p>
          <h3>지역 <small>{regions.length} / {REGIONS.length}</small></h3>
          <ul className="dz-regions">
            {REGIONS.map(r => (
              <li key={r.id} data-seen={regions.includes(r.id) ? '' : undefined}>
                <span className="dz-region-name">{regions.includes(r.id) && <CheckIcon size={12} weight="bold" aria-hidden="true" />}{r.name}{regions.includes(r.id) && <span className="dz-sr"> (들른 곳)</span>}{safe.includes(r.building) && <em className="dz-safe">안전</em>}</span>
                <RiskBars info={r} />
                <small className="dz-place-reward">{r.reward}</small>
              </li>
            ))}
          </ul>
          <h3>장소 <small>{PLACES.filter(b => entered.includes(b.id)).length} / {PLACES.length}</small></h3>
          <ul className="dz-regions">
            {PLACES.map(b => {
              const seen = entered.includes(b.id);
              return (
                <li key={b.id} data-seen={seen ? '' : undefined}>
                  <span className="dz-region-name">{seen && <CheckIcon size={12} weight="bold" aria-hidden="true" />}{b.name}{seen && <span className="dz-sr"> (들른 곳)</span>}{safe.includes(b.id) && <em className="dz-safe">안전</em>}</span>
                  <RiskBars info={b.place} />
                  <small className="dz-place-reward">{b.place.reward}</small>
                </li>
              );
            })}
          </ul>
          <h3>둘러본 구역 <small>{visited.length} / {EXPLORE_ZONES.length}</small></h3>
          <ul className="dz-zones">
            {EXPLORE_ZONES.filter(z => visited.includes(z)).map(z => <li key={z}><CheckIcon size={13} weight="bold" aria-hidden="true" />{z}</li>)}
          </ul>
          {visited.length < EXPLORE_ZONES.length && <p className="dz-zones-left">아직 못 가 본 구역 {EXPLORE_ZONES.length - visited.length}곳</p>}
        </div>
      </div>
      <div className="dz-dialog-actions"><button type="button" className="dz-secondary" onClick={onClose} data-kit-autofocus="">닫기 (M)</button></div>
    </GameDialog>
  );
}

/** 위험도 막대 다섯 칸(지역·장소 목록). */
function RiskBars({ info }: { info: { risk: number; riskLabel: string } }) {
  return (
    <span className="dz-risk" role="img" aria-label={`위험 ${info.riskLabel}`} style={{ '--risk': RISK_COLOR[info.risk - 1] } as CSSProperties}>
      {[1, 2, 3, 4, 5].map(i => <i key={i} data-on={i <= info.risk ? '' : undefined} />)}
    </span>
  );
}

/** 쪽지 읽기. */
export function NoteDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-note">
      <h2 id={titleId}>{note.title}</h2>
      <p className="dz-note-body">{note.body}</p>
      <div className="dz-dialog-actions"><button type="button" className="dz-primary" onClick={onClose} data-kit-autofocus="">다 읽었다</button></div>
    </GameDialog>
  );
}

/**
 * 쓰러졌을 때. 원인과 이번 탐험의 기록을 보여 준다. 저장이 있으면 마지막 저장에서 다시 하거나(기획 5.3
 * "마지막 쉘터 또는 체크포인트에서 재시작") 새 탐험을 고른다. 저장이 없으면 쉘터에서 새로 시작한다.
 */
export function DeathDialog({ cause, seconds, kills, searched, day, lastSave, onLoad, onRestart, onQuit }: {
  cause: string; seconds: number; kills: number; searched: number;
  /** 쓰러진 날(7단계, 며칠째). */
  day: number;
  /** 마지막으로 저장한 때(ms). 없으면 null. */
  lastSave: number | null;
  onLoad: () => void; onRestart: () => void; onQuit: () => void;
}) {
  const titleId = useId();
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return (
    <GameDialog labelledBy={titleId} onClose={onQuit} dismissible={false} className="dz-dialog dz-death">
      <h2 id={titleId}>쓰러졌다</h2>
      <p className="dz-death-cause">
        {cause}에게 당했다. {lastSave ? `마지막 저장(${savedAtText(lastSave)})에서 다시 하면 그 뒤에 얻은 것은 잃는다.` : '다시 시작하면 가방과 지도는 처음부터다.'}
      </p>
      <dl className="dz-death-stats">
        <div><dt>버틴 날</dt><dd>{day}일차</dd></div>
        <div><dt>버틴 시간</dt><dd>{m}분 {String(s).padStart(2, '0')}초</dd></div>
        <div><dt>쓰러뜨린 좀비</dt><dd>{kills}</dd></div>
        <div><dt>뒤진 곳</dt><dd>{searched}</dd></div>
      </dl>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onQuit}>처음 화면으로</button>
        {lastSave ? (
          <>
            <button type="button" className="dz-secondary" onClick={onRestart}>새 탐험</button>
            <button type="button" className="dz-primary" onClick={onLoad} data-kit-autofocus="">마지막 저장에서 다시</button>
          </>
        ) : <button type="button" className="dz-primary" onClick={onRestart} data-kit-autofocus="">쉘터에서 다시 시작</button>}
      </div>
    </GameDialog>
  );
}

/** 되돌릴 수 없는 일(저장 지우기)을 하기 전에 묻는다. 처음 초점은 "취소"에 둔다. */
export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel }: { title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onCancel} className="dz-dialog dz-confirm">
      <h2 id={titleId}>{title}</h2>
      <p>{body}</p>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onCancel} data-kit-autofocus="">취소</button>
        <button type="button" className="dz-danger" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </GameDialog>
  );
}

/** 침대에서 고를 잠 하나(7단계): 이름, 깰 시각(게임 분과 "06:00"), 자는 시간(게임 시간). */
export interface SleepOption { id: string; label: string; until: number; wake: string; hours: number }

/**
 * 쉘터 침대(7단계): 얼마나 잘지 고른다. 고르는 동안 게임은 멈춘다. 고른 잠마다 깰 시각과 풀릴 피로를 보인다.
 * 오늘 밤 습격 징후가 있으면 경고가 들릴 때 깬다고 알린다.
 */
export function SleepDialog({ now, fatigue, level, options, recover, raid, onPick, onClose }: {
  now: string; fatigue: number; level: string; options: SleepOption[];
  /** 게임 1시간에 풀리는 피로. */
  recover: number;
  raid: boolean;
  onPick: (until: number) => void; onClose: () => void;
}) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} className="dz-dialog dz-sleepdlg">
      <h2 id={titleId}><BedIcon size={20} weight="duotone" aria-hidden="true" />간이침대</h2>
      <p>지금 {now} · 피로 {fatigue}({level}). 자는 동안 시간이 빨리 흐르고, 허기·갈증은 천천히 준다.</p>
      {raid && <p className="dz-sleep-warn">오늘 밤 습격 징후가 있다. 경고가 들리면 잠에서 깬다.</p>}
      <ul className="dz-sleep-options">
        {options.map((o, i) => (
          <li key={o.id}>
            <button type="button" className={i === 0 ? 'dz-primary' : 'dz-secondary'} onClick={() => onPick(o.until)} data-kit-autofocus={i === 0 ? '' : undefined}>
              <b>{o.label}</b>
              <small>{o.wake}에 깸 · 피로 −{Math.min(fatigue, Math.round(o.hours * recover))}</small>
            </button>
          </li>
        ))}
      </ul>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onClose}>그만두기</button>
      </div>
    </GameDialog>
  );
}
