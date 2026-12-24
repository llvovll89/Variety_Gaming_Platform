import { useId, useImperativeHandle, useRef, useState, type DragEvent, type Ref } from 'react';
import { BackpackIcon, HandArrowDownIcon, HandFistIcon, HardHatIcon, ShieldIcon, XIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { objectParticle } from '../../shared/korean';
import { CRAFT_MATERIALS } from './crafting';
import type { Player } from './engine';
import type { Bag } from './explore';
import { BATTERY_ITEM, torchPercent, type Torch } from './flashlight';
import { fitsGun, PART_SLOTS, PARTS, SLOT_NAME, type PartSlot } from './guns';
import { treatMoveMul } from './healing';
import { canUse, effectText, gunOf, partItem, type Equipment } from './inventory';
import { ItemIcon } from './itemIcon';
import { CATEGORY_LABEL, itemInfo, type EquipSlot, type ItemId } from './items';
import { bagRows, rowName, type NearRow } from './nearby';
import { WearBar, wearText } from './panels';
import { canQuick, QUICK_SLOTS, type QuickSlots } from './quickslots';
import { BUILD_MATERIALS, FACILITY_ORDER, STRUCTURES } from './shelter';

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

/** 고른 것: 가방 칸, 또는 장비 칸. */
type Pick = { kind: 'bag'; slot: number } | { kind: 'equip'; which: EquipSlot };

export interface BagActions {
  /** 쓰기를 시작한다(가방이 닫히고 그 자리에서 쓴다). 못 쓰면 이유를 돌려준다. */
  onUse: (slot: number) => string | null;
  /** 버린다(발밑에 놓아 다시 주울 수 있다). 결과 문장을 돌려준다. */
  onDrop: (slot: number, n: number) => string;
  onEquip: (slot: number) => string;
  onUnequip: (which: EquipSlot) => string;
  /** 쓰고 있던 장비를 벗어 바로 발밑에 놓는다(끌어 버리기, 28단계). 결과 문장을 돌려준다. */
  onDropGear: (which: EquipSlot) => string;
  /** 부착물을 지금 든 총에 단다 · 든 총의 그 자리에서 뗀다(21·30단계). 결과 문장을 돌려준다. */
  onAttach: (slot: number) => string;
  onDetach: (which: PartSlot) => string;
  /** 퀵슬롯 칸 i에 올린다(이미 그 칸이면 내린다, 8단계). 결과 문장을 돌려준다. */
  onQuick: (i: number, item: ItemId) => string;
  /** 주변 칸에서 하나를 줍는다 · 들어가는 것을 모두 줍는다(28단계). 못 주웠으면 까닭, 주웠으면 빈 글. */
  onTake: (id: string) => string;
  onTakeAll: () => string;
}

/** 끌어 옮기는 것(마우스): 주변의 것, 가방 칸, 장비 칸. 세상(화면 가운데)에 놓으면 버린다. */
const DRAG = 'application/x-dead-zone';
export type Dragged = { from: 'near'; id: string } | { from: 'bag'; slot: number } | { from: 'gear'; which: EquipSlot };
export const isDragged = (e: DragEvent) => e.dataTransfer.types.includes(DRAG);
export function draggedOf(e: DragEvent): Dragged | null {
  try { return JSON.parse(e.dataTransfer.getData(DRAG)) as Dragged; } catch { return null; }
}
const drag = (d: Dragged) => ({ draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.setData(DRAG, JSON.stringify(d)); e.dataTransfer.effectAllowed = 'move'; } });

const GEAR_ICON: Record<EquipSlot, typeof ShieldIcon> = { weapon: HandFistIcon, head: HardHatIcon, armor: ShieldIcon, pack: BackpackIcon };

/**
 * 가방(28단계에 다시 짬): 왼쪽에 주변(발밑의 것, 누르면 바로 줍는다)과 가방(분류 차례의 목록), 오른쪽에 장비. 가운데는 비워 생존자와
 * 다가오는 좀비가 보인다. 가방의 것을 누르면 아래에 설명과 할 일이 뜬다. 오른쪽 클릭·두 번 클릭은 그 물건에 맞는 일(장착·달기·사용)을
 * 바로 한다. 마우스로 끌어 옮겨도 된다. 게임은 멈추지 않고, 열어 둔 채 걷고 달릴 수 있다(21단계).
 */
/** 가방 창 밖(세상)에 끌어다 놓았을 때 부른다. 결과 문장은 가방 창에 보인다(소식 줄은 가방에 가려 있다). */
export interface BagHandle { discard: (d: Dragged) => void }

export function BagDialog({ ref, bag, near, equipment, player, quick, torch, coarse, actions, onClose }: {
  ref?: Ref<BagHandle>;
  bag: Bag; near: readonly NearRow[]; equipment: Equipment; player: Player; quick: QuickSlots; torch: Torch; coarse: boolean; actions: BagActions; onClose: () => void;
}) {
  const titleId = useId(), statusId = useId();
  const [picked, setPick] = useState<Pick | null>(null);
  const [notice, setNotice] = useState('');
  const [over, setOver] = useState<'near' | 'bag' | 'gear' | null>(null);
  const rows = bagRows(bag), used = rows.length;
  // 고른 칸을 다 쓰거나 버렸으면 고른 것이 없는 것으로 본다.
  const pick = picked?.kind === 'bag' && !bag[picked.slot] ? null : picked;
  const stack = pick?.kind === 'bag' ? bag[pick.slot] : null;
  const item: ItemId | null = pick?.kind === 'bag' ? stack?.item ?? null : pick ? equipment[pick.which] : null;
  const info = item ? itemInfo(item) : null;
  const check = item && pick?.kind === 'bag' ? canUse(player, item) : null;
  const held = gunOf(equipment);
  /** 고른 부착물을 지금 든 총에 달 수 없는 까닭(달 수 있으면 빈 글). */
  const partBlock = !info?.part ? '' : !held ? '총을 들고 있어야 달 수 있다.' : !fitsGun(held, info.part) ? `${held.name}에는 달 수 없다.` : equipment.wear[PARTS[info.part].slot] === info.part ? '이미 같은 것이 달려 있다.' : '';
  const choose = (next: Pick, keep = false) => { setPick(next); if (!keep) setNotice(''); };
  const run = (msg: string | null) => { if (msg) setNotice(msg); };
  /** 그 물건에 맞는 일을 바로 한다: 장비는 장착, 부착물은 달기, 먹을 것·약은 사용. 재료는 고르기만 한다. */
  const act = (slot: number) => {
    const id = bag[slot]?.item, i = id ? itemInfo(id) : null;
    if (!i) return;
    if (i.equip) { run(actions.onEquip(slot)); setPick({ kind: 'equip', which: i.equip.slot }); }
    else if (i.part) run(actions.onAttach(slot));
    else if (i.use || i.torch) run(actions.onUse(slot));
    else choose({ kind: 'bag', slot });
  };
  /** 줍기는 결과가 빈 글(잘 주웠다)이면 앞서 뜬 알림도 지운다. */
  const take = (id: string) => setNotice(actions.onTake(id));
  /** 두 번 클릭하면 첫 클릭에 줄이 당겨져 다음 것까지 줍게 된다. 바로 이어진 두 번째 클릭은 흘린다. */
  const tookAt = useRef(0);
  const clickTake = (id: string, e: { detail: number; timeStamp: number }) => {
    if (e.detail > 1 && e.timeStamp - tookAt.current < 350) return;
    tookAt.current = e.timeStamp;
    take(id);
  };
  const discard = (d: Dragged) => {
    if (d.from === 'gear') run(actions.onDropGear(d.which));
    else if (d.from === 'bag') run(actions.onDrop(d.slot, bag[d.slot]?.n ?? 1));
  };
  useImperativeHandle(ref, () => ({ discard }));
  const drop = (to: 'near' | 'bag' | 'gear') => ({
    'data-over': over === to || undefined,
    onDragOver: (e: DragEvent) => { if (isDragged(e)) { e.preventDefault(); setOver(to); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); },
    onDrop: (e: DragEvent) => {
      const d = draggedOf(e);
      setOver(null);
      if (!d) return;
      e.preventDefault();
      if (d.from === 'near') { if (to !== 'near') take(d.id); }
      else if (to === 'near') discard(d);
      else if (d.from === 'gear') { if (to === 'bag') run(actions.onUnequip(d.which)); }
      else if (to === 'gear') {
        // 장비 칸에 놓기는 장착과 달기만 한다. 먹을 것·약·손전등을 잘못 놓아 쓰게 되지 않게.
        const i = bag[d.slot] ? itemInfo(bag[d.slot]!.item) : null;
        if (i?.equip || i?.part) act(d.slot);
        else if (i) setNotice(`${topic(i.name)} 장비가 아니다`);
      }
    },
  });
  const vital = (label: string, v: number, low: number) => <span data-low={v <= low || undefined}>{label} <b>{Math.round(v)}</b></span>;
  const gear = (which: EquipSlot) => {
    const id = equipment[which], Icon = GEAR_ICON[which], on = pick?.kind === 'equip' && pick.which === which, gun = which === 'weapon' ? held : null;
    return (
      <button type="button" className="dz-gearcard" data-which={which} data-empty={id ? undefined : ''} data-rarity={id ? itemInfo(id).rarity : undefined} aria-pressed={on} onClick={() => choose({ kind: 'equip', which })} {...(id ? drag({ from: 'gear', which }) : {})}
        onContextMenu={e => { e.preventDefault(); if (id && !coarse) run(actions.onUnequip(which)); }}>
        <small>{SLOT_LABEL[which]}</small>
        {id ? <ItemIcon item={id} size={which === 'weapon' ? 54 : 30} /> : <Icon size={24} weight="duotone" aria-hidden="true" />}
        <span>{id ? itemInfo(id).name : which === 'weapon' ? '맨주먹' : '없음'}</span>
        {gun && <em>{equipment.wear.mag ?? 0}/{gun.mag}</em>}
        {id && which === 'weapon' && <WearBar item={id} w={equipment.wear} />}
      </button>
    );
  };

  /**
   * 든 총의 부착물 한 자리(30단계). 단 것을 누르면 떼고, 빈자리를 누르면 가방에서 맞는 첫 번째 것을 단다. 이 총에 달 수 없는 자리는
   * 꺼 둔다.
   */
  const partSlot = (which: PartSlot) => {
    const on = equipment.wear[which], fits = [...held!.optics, ...held!.parts].some(p => PARTS[p].slot === which);
    const from = bag.findIndex(s => { const p = s && itemInfo(s.item).part; return !!p && PARTS[p].slot === which && fitsGun(held!, p); });
    const name = SLOT_NAME[which];
    return (
      <button key={which} type="button" className="dz-part" data-on={on ? '' : undefined} data-ready={!on && from >= 0 ? '' : undefined} disabled={!fits} title={on ? PARTS[on].name : name}
        aria-label={on ? `${name}: ${PARTS[on].name}, 떼기` : !fits ? `${name}: 이 총에는 달 수 없다` : from >= 0 ? `${name}: 비었다, ${itemInfo(bag[from]!.item).name} 달기` : `${name}: 비었다`}
        onClick={() => run(on ? actions.onDetach(which) : from >= 0 ? actions.onAttach(from) : `가방에 ${held!.name}에 맞는 ${name} 부착물이 없다`)}>
        {on ? <ItemIcon item={partItem(on)} size={30} /> : <i aria-hidden="true" />}<small>{name}</small>
      </button>
    );
  };

  return (
    <GameDialog labelledBy={titleId} onClose={onClose} modal={false} loopFocus className="dz-dialog dz-bag">
      <section className="dz-inv dz-inv-main">
        <div className="dz-inv-cols">
          <div className="dz-inv-col" {...drop('near')}>
            <h3>주변 <small>{near.length || ''}</small></h3>
            <ul className="dz-rows" aria-label="주변에 놓인 것">
              {near.map(r => (
                <li key={r.id}>
                  <button type="button" className="dz-row" data-rarity={itemInfo(r.item).rarity} data-full={r.fits ? undefined : ''} aria-label={`${rowName(r)}${r.n > 1 ? ` ${r.n}개` : ''} 줍기`} onClick={e => clickTake(r.id, e)} onContextMenu={e => { e.preventDefault(); if (!coarse) take(r.id); }} {...drag({ from: 'near', id: r.id })}>
                    <ItemIcon item={r.item} size={24} /><span>{rowName(r)}</span>{r.n > 1 && <b>{r.n}</b>}
                  </button>
                </li>
              ))}
              {!near.length && <li className="dz-rows-none">발밑에 아무것도 없다</li>}
            </ul>
            {near.length > 1 && <button type="button" className="dz-secondary dz-takeall" onClick={() => setNotice(actions.onTakeAll())}><HandArrowDownIcon size={16} weight="bold" aria-hidden="true" />모두 줍기</button>}
          </div>
          <div className="dz-inv-col" {...drop('bag')}>
            <h3 id={titleId}>가방 <small data-full={used >= bag.length || undefined}>{used} / {bag.length}칸</small></h3>
            <i className="dz-inv-load" aria-hidden="true"><i style={{ transform: `scaleX(${used / bag.length})` }} data-full={used >= bag.length || undefined} /></i>
            <ul className="dz-rows" aria-label="가방에 든 것">
              {rows.map(({ slot, stack: s }) => {
                const si = itemInfo(s.item), q = quick.indexOf(s.item);
                return (
                  <li key={slot}>
                    <button type="button" className="dz-row" data-rarity={si.rarity} data-usable={si.use && canUse(player, s.item).ok ? '' : undefined} aria-pressed={pick?.kind === 'bag' && pick.slot === slot} {...drag({ from: 'bag', slot })}
                      onClick={() => choose({ kind: 'bag', slot })} onDoubleClick={() => act(slot)} onContextMenu={e => { e.preventDefault(); if (!coarse) act(slot); }}>
                      <ItemIcon item={s.item} size={24} /><span>{si.name}{q >= 0 && <em className="dz-qtag" aria-label={`퀵슬롯 ${q + 1}`}>{q + 1}</em>}</span>{s.n > 1 && <b>{s.n}</b>}
                      <WearBar item={s.item} w={s} />
                    </button>
                  </li>
                );
              })}
              {!used && <li className="dz-rows-none">비어 있다</li>}
            </ul>
          </div>
        </div>
        {(info || notice) && (
          <div className="dz-inv-foot">
      <div className="dz-detail" aria-live="polite">
        {info && item && pick && (
          <>
            <p className="dz-detail-name">{info.name} <small>{CATEGORY_LABEL[info.category]} · {RARITY_LABEL[info.rarity]}{pick.kind === 'bag' && stack ? ` · ${stack.n}개 (한 칸에 ${info.stack}개)` : ' · 장착 중'}</small></p>
            <p className="dz-detail-desc">{info.desc}</p>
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
            <p className="dz-usable" id={statusId} data-ok={(check?.ok || pick.kind === 'equip' || info.equip || info.torch || info.throw || (info.part && !partBlock)) ? '' : undefined}>
              {pick.kind === 'equip' ? '장착 중이다. 해제하면 가방으로 돌아간다.'
                : info.use ? (check?.ok ? `지금 쓸 수 있다. ${treatMoveMul(item) < 1 ? '느리게 걸으면서' : '걸으면서'} 쓸 수 있고, 달리거나 맞으면 그만둔다.` : `쓸 수 없다 · ${check && !check.ok ? check.reason : ''}`)
                : info.throw ? (coarse ? '던지기 칸을 누르고 버튼을 끌어 던진다.' : 'G를 눌러 겨누고 클릭으로 던진다.')
                : info.torch ? `${torch.on ? '켜져 있다' : '꺼져 있다'} · 넣은 건전지 ${torchPercent(torch)}%. 다 닳으면 가방의 건전지를 저절로 넣는다.`
                : item === BATTERY_ITEM ? '손전등에 저절로 들어간다. 따로 쓰지 않아도 된다.'
                : info.equip ? `장착할 수 있다${equipment[info.equip.slot] ? ` · 지금 장착한 ${topic(itemInfo(equipment[info.equip.slot]!).name)} 가방으로 돌아간다` : ''}.`
                : info.part ? partBlock || `지금 든 ${gunOf(equipment)!.name}에 달 수 있다.`
                : info.later ? `아직 쓸 데가 없다${info.keep ? ' · 버릴 수는 없다' : ' · 쉘터 창고에 모아 둘 수 있다'}.` : info.keep ? '쓸 수 없다 · 버릴 수도 없다. 잘 챙겨 두자.' : materialHint(item)}
            </p>
          </>
        )}
        {notice && <p className="dz-notice" role="status">{notice}</p>}
      </div>
      {info && pick && <div className="dz-item-actions">
        {/* 먹을 것·약·손전등에는 사용 버튼을 두고, 못 쓰면 끈다(왜 안 되는지는 위 문장이 말한다). */}
        {pick.kind === 'bag' && info && (info.use || info.torch) && <button type="button" className="dz-primary" disabled={!check?.ok && !info.torch} aria-describedby={statusId} onClick={() => run(actions.onUse(pick.slot))}>{info.torch ? (torch.on ? '끄기' : '켜기') : '사용'}</button>}
        {pick.kind === 'bag' && info?.equip && <button type="button" className="dz-primary" onClick={() => {
          // 장착하면 그 장비 칸을 고른 채로 둔다(가방 칸은 비거나 벗은 것이 들어온다).
          const which = info.equip!.slot;
          run(actions.onEquip(pick.slot));
          choose({ kind: 'equip', which }, true);
        }}>장착</button>}
        {pick.kind === 'bag' && info?.part && <button type="button" className="dz-primary" disabled={!!partBlock} aria-describedby={statusId} onClick={() => {
          run(actions.onAttach(pick.slot));
          choose({ kind: 'equip', which: 'weapon' }, true);
        }}>달기</button>}
        {pick.kind === 'equip' && item && <button type="button" className="dz-primary" onClick={() => run(actions.onUnequip(pick.which))}>장착 해제</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, 1))}>{stack.n > 1 ? '1개 버리기' : '버리기'}</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && stack.n > 1 && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, stack.n))}>모두 버리기</button>}
      </div>}
          </div>
        )}
      </section>
      <section className="dz-inv dz-inv-gear" aria-label="장비" {...drop('gear')}>
        <header><h3>장비</h3><button type="button" className="dz-icon" aria-label="가방 닫기" onClick={onClose}><XIcon size={18} weight="bold" aria-hidden="true" /></button></header>
        {gear('weapon')}
        {held && <div className="dz-parts" role="group" aria-label={`${held.name}의 부착물`}>{PART_SLOTS.map(partSlot)}</div>}
        <div className="dz-gearrow">{gear('head')}{gear('armor')}{gear('pack')}</div>
        {/* 넓은 화면은 아래 가운데에 몸 상태가 그대로 보인다. */}
        {coarse && <p className="dz-bag-vitals" aria-label="지금 몸 상태">
          {vital('체력', player.health, 30)}{vital('허기', player.hunger, 25)}{vital('갈증', player.thirst, 25)}{vital('스태미나', player.stamina, 20)}
        </p>}
        {!coarse && <p className="dz-inv-keys">오른쪽 클릭: 장착·사용 · 끌어 놓기: 옮기기·버리기</p>}
      </section>
    </GameDialog>
  );
}
