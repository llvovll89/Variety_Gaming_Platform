import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowFatLinesDownIcon, ArrowFatLinesUpIcon, BedIcon, BroomIcon, CheckIcon, MapPinIcon, StackIcon, WarehouseIcon } from '@phosphor-icons/react';
import { ItemIcon } from './itemIcon';
import { GameDialog } from '../../shared/kit/GameDialog';
import { causeText } from './throwables';
import type { Bag } from './explore';
import { fitted, GUNS } from './guns';
import { capOf, durabilityOf, maxDurability, partsOf } from './inventory';
import { CATEGORY_LABEL, itemInfo, type ItemId, type Wear } from './items';
import { L } from './lang';
import type { Note } from './loot';
import { isTidy, unloadSlots } from './stash';
import { LEVELS, type Level } from './difficulty';
import { playedText, savedAtText } from './save';
import { EXPLORE_ZONES, zoneLabel } from './zones';
import { REGIONS, type RegionId } from './regions';
import { PLACES, type BuildingId } from './interiors';
import { RISK_COLOR } from './minimap';

/**
 * 게임 위에 여는 창: 가방(I: 쓰기·버리기·장착), 지도(M), 쪽지, 쉘터 창고(6단계), 쓰러졌을 때. 가방을 빼고는 열려 있는 동안 게임이 멈춘다(DeadZoneApp의 panel). 가방을 보는 동안에는 세상이 흐른다.
 * 공용 GameDialog(네이티브 dialog)라 Esc로 닫히고 초점이 창 안에 머문다.
 */

/** 무기 한 자루의 상태 글(8단계): "내구도 120/150 · 탄창 8/12". 무기가 아니면 빈 글. */
export function wearText(item: ItemId, w: Wear): string {
  const max = maxDurability(item), gun = itemInfo(item).equip?.gun;
  const parts: string[] = [];
  // 고쳐 쓴 무기(17단계)는 줄어든 최대치와 새것의 값을 함께 적는다.
  if (max) parts.push(L(`내구도 ${durabilityOf(item, w)}/${capOf(item, w)}${capOf(item, w) < max ? ` (새것 ${max})` : ''}`, `Durability ${durabilityOf(item, w)}/${capOf(item, w)}${capOf(item, w) < max ? ` (new ${max})` : ''}`));
  if (gun) parts.push(L(`탄창 ${w.mag ?? 0}/${fitted(GUNS[gun], w).mag}`, `Magazine ${w.mag ?? 0}/${fitted(GUNS[gun], w).mag}`));
  if (gun) parts.push(...partsOf(w).map(id => itemInfo(id).name));
  return parts.join(' · ');
}

/** 칸 아래의 얇은 내구도 막대(무기만). 1/4 아래면 붉다. */
export function WearBar({ item, w }: { item: ItemId; w: Wear }) {
  const max = maxDurability(item);
  if (!max) return null;
  const k = durabilityOf(item, w) / max;
  return <i className="dz-wear" data-low={k <= 0.25 || undefined} style={{ transform: `scaleX(${k})` }} aria-hidden="true" />;
}

/** 옮기기 창에서 고른 칸: 가방 쪽인가 보관함(창고·트렁크) 쪽인가. */
type StoragePick = { side: 'bag' | 'store'; slot: number };

/**
 * 가방과 보관함 사이 옮기기(6단계 창고, 11단계 트렁크가 함께 쓴다): 왼쪽(휴대폰은 위)에 가방, 오른쪽(아래)에 보관함 칸.
 * 칸을 고르고 개수를 정해(− / +, 1개·모두) 건너편으로 옮긴다. 옮기기는 onMove가 맡고(넘치면 들어간 만큼만), 결과 문장을
 * 돌려받아 보인다. extra는 아래 버튼 줄 끝에 붙일 것(닫기 등).
 * 41단계: 재료 따위를 한 번에 넣는 "짐 풀기"와 보관함 "정리"가 있고, 칸을 두 번 누르거나 오른쪽 클릭하면 통째로 옮긴다.
 */
export function TransferPanel({ bag, store, storeLabel, keep, onMove, onUnload, onTidy, extra }: {
  bag: Bag; store: Bag; storeLabel: string;
  /** 짐 풀기로 넣지 않을 것(퀵슬롯에 올린 것, 쓰는 총의 탄). */
  keep: ReadonlySet<ItemId>;
  onMove: (from: 'bag' | 'store', slot: number, n: number) => string;
  onUnload: () => string; onTidy: () => string;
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
  /** 한 칸을 통째로 건너편으로(두 번 누르기·오른쪽 클릭). */
  const moveAll = (side: 'bag' | 'store', slot: number, k: number) => { choose(side, slot); setNotice(onMove(side, slot, k)); };
  const bulk = (run: () => string) => { setPick(null); setQty(1); setNotice(run()); };
  const load = unloadSlots(bag, store, keep).reduce((sum, i) => sum + bag[i]!.n, 0);
  const grid = (side: 'bag' | 'store', list: Bag, label: string) => (
    <ul className="dz-slots" data-side={side} aria-label={label}>
      {list.map((s, i) => {
        const on = pick?.side === side && pick.slot === i;
        if (!s) return <li key={i}><button type="button" className="dz-slot" data-empty="" aria-pressed={on} aria-label={L('빈 칸', 'Empty slot')} onClick={() => choose(side, i)} /></li>;
        const si = itemInfo(s.item);
        return (
          <li key={i}>
            <button type="button" className="dz-slot" data-rarity={si.rarity} aria-pressed={on} data-kit-autofocus={on ? '' : undefined}
              onClick={() => choose(side, i)} onDoubleClick={() => moveAll(side, i, s.n)}
              onContextMenu={e => { e.preventDefault(); if ((e.nativeEvent as PointerEvent).pointerType !== 'touch') moveAll(side, i, s.n); }}>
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
  const verb = toStore ? L('넣기', 'Store') : L('꺼내기', 'Take');
  return (
    <>
      <div className="dz-storage-body">
        <section>
          <header>
            <h3>{L('가방', 'Bag')} <small>{L(`${used} / ${bag.length}칸`, `${used} / ${bag.length} slots`)}</small></h3>
            <button type="button" className="dz-bulk" disabled={!load} title={L(`재료와, ${storeLabel}에 이미 있는 것을 한 번에 넣는다. 약과 쓰는 총의 탄, 연료통, 퀵슬롯에 올린 것은 남긴다.`, `Stores materials and anything already in the ${storeLabel.toLowerCase()} at once. Keeps medicine, ammo for your guns, fuel cans and quick slot items.`)} onClick={() => bulk(onUnload)}>
              <StackIcon size={16} weight="bold" aria-hidden="true" />{L('짐 풀기', 'Unload')}{load > 0 && <small>{L(`${load}개`, `×${load}`)}</small>}
            </button>
          </header>
          {grid('bag', bag, L('가방', 'Bag'))}
        </section>
        <section>
          <header>
            <h3>{storeLabel} <small>{L(`${stored} / ${store.length}칸 · ${total}개`, `${stored} / ${store.length} slots · ${total} items`)}</small></h3>
            <button type="button" className="dz-bulk" disabled={isTidy(store)} onClick={() => bulk(onTidy)}><BroomIcon size={16} weight="bold" aria-hidden="true" />{L('정리', 'Tidy')}</button>
          </header>
          {grid('store', store, storeLabel)}
        </section>
      </div>
      <div className="dz-detail" aria-live="polite">
        {info && stack ? (
          <>
            <p className="dz-detail-name">{info.name} <small>{L(`${CATEGORY_LABEL[info.category]} · ${stack.n}개 · ${toStore ? '가방' : storeLabel}에 있다`, `${CATEGORY_LABEL[info.category]} · ×${stack.n} · In the ${(toStore ? 'Bag' : storeLabel).toLowerCase()}`)}</small></p>
            <p className="dz-detail-desc">{info.desc}</p>
            {wearText(stack.item, stack) && <p className="dz-effect">{wearText(stack.item, stack)}</p>}
          </>
        ) : <p>{stored || used ? L('옮길 것을 고른다. 두 번 누르면 통째로 옮긴다.', 'Choose what to move. Press twice to move the whole stack.') : L(`가방도 ${storeLabel}도 비었다.`, `The bag and the ${storeLabel.toLowerCase()} are both empty.`)}</p>}
      </div>
      <div className="dz-item-actions">
        {notice && <p className="dz-notice" role="status">{notice}</p>}
        {stack && (
          <>
            {stack.n > 1 && (
              <div className="dz-qty" role="group" aria-label={L('옮길 개수', 'Amount to move')}>
                <button type="button" aria-label={L('하나 덜', 'One fewer')} disabled={n <= 1} onClick={() => setQty(Math.max(1, n - 1))}>−</button>
                <output aria-live="polite">{n}<small>/{stack.n}</small></output>
                <button type="button" aria-label={L('하나 더', 'One more')} disabled={n >= stack.n} onClick={() => setQty(Math.min(stack.n, n + 1))}>+</button>
              </div>
            )}
            <button type="button" className="dz-primary" onClick={() => move(n)}>
              {toStore ? <ArrowFatLinesDownIcon size={16} weight="bold" aria-hidden="true" /> : <ArrowFatLinesUpIcon size={16} weight="bold" aria-hidden="true" />}
              {L(`${n}개 ${verb}`, `${verb} ${n}`)}
            </button>
            {stack.n > 1 && n < stack.n && <button type="button" className="dz-secondary" onClick={() => move(stack.n)}>{L(`모두 ${verb}`, `${verb} all`)}</button>}
          </>
        )}
        {extra}
      </div>
    </>
  );
}

/** 쉘터 창고(6단계): 이름과 내구도 아래에 가방·창고 옮기기(TransferPanel). 게임은 멈춰 있다. */
export function StorageDialog({ name, bag, store, hp, maxHp, keep, onMove, onUnload, onTidy, onClose }: {
  name: string; bag: Bag; store: Bag; hp: number; maxHp: number; keep: ReadonlySet<ItemId>;
  onMove: (from: 'bag' | 'store', slot: number, n: number) => string;
  onUnload: () => string; onTidy: () => string;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-storage kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}><WarehouseIcon size={20} weight="bold" aria-hidden="true" />{name}</h2>
        <span>{L('내구도', 'Durability')} {Math.ceil(hp)} / {maxHp}</span>
      </header>
      <TransferPanel bag={bag} store={store} storeLabel={L('창고', 'Storage')} keep={keep} onMove={onMove} onUnload={onUnload} onTidy={onTidy} extra={<button type="button" className="dz-secondary dz-close" onClick={onClose}>{L('닫기', 'Close')}</button>} />
    </GameDialog>
  );
}

/** 지도 보기(10단계): 내 둘레만 크게, 또는 월드 전체. */
export type MapZoom = 'near' | 'all';

/**
 * 전체 지도: 밝힌 땅, 뒤질 곳(남은 곳·비운 곳), 지역(이름·위험도·가 봤는지), 둘러본 구역 목록.
 * 10단계: 넓어진 월드라 "둘레"(내 둘레 70m)와 "전체"를 고른다. 건물 안이면 고르는 단추를 감춘다(평면도 하나뿐).
 */
export function MapDialog({ draw, visited, regions, entered, safe, bosses, searched, total, marked, onMark, onClearMark, zoom, onZoom, coarse, onClose }: {
  draw: (ctx: CanvasRenderingContext2D, size: number, dpr: number) => void; visited: string[]; regions: readonly RegionId[];
  /** 들어가 본 건물과 그중 정리한 건물(16단계). */
  entered: readonly BuildingId[]; safe: readonly BuildingId[]; /** 우두머리가 남아 있는 지역 가운데 알려진 곳(36단계). */ bosses: readonly RegionId[];
  /** 28단계: 목적지를 찍었는가, 지도의 어디(0~1)를 눌렀는가(건물 안에서는 null). */
  marked: boolean; onMark: ((u: number, v: number) => void) | null; onClearMark: () => void;
  searched: number; total: number; zoom: MapZoom | null; onZoom: (z: MapZoom) => void; coarse: boolean; onClose: () => void;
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
        <h2 id={titleId}>{L('지도', 'Map')}</h2>
        <span>{L('뒤진 곳', 'Searched')} {searched} / {total}</span>
      </header>
      <div className="dz-map-body">
        <canvas ref={canvas} className="dz-map-canvas" role="img" data-pick={onMark ? '' : undefined}
          onClick={onMark ? e => { const r = e.currentTarget.getBoundingClientRect(); onMark((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); } : undefined} aria-label={L('지금까지 밝힌 지도. 호박색 점은 아직 뒤질 것이 남은 곳, 회색 테는 비운 곳, 푸른 회색 네모는 찾은 차(밝은 테는 타고 있는 차), 주황 낙하산은 보급 상자. 지역 이름 아래 막대는 위험도.', 'The map revealed so far. Amber dots are places still to search, gray rings are emptied places, blue-gray squares are cars you found (a bright ring is the car you are in), orange parachutes are supply crates. The bars under a region name show its danger.')} />
        <div className="dz-map-side">
          {zoom && (
            <div className="dz-map-zoom" role="group" aria-label={L('지도 보기', 'Map view')}>
              <button type="button" aria-pressed={zoom === 'near'} onClick={() => onZoom('near')}>{L('둘레', 'Nearby')}</button>
              <button type="button" aria-pressed={zoom === 'all'} onClick={() => onZoom('all')}>{L('전체', 'All')}</button>
            </div>
          )}
          {onMark && (marked
            ? <button type="button" className="dz-secondary dz-map-clear" onClick={onClearMark}><MapPinIcon size={16} weight="fill" aria-hidden="true" />{L('목적지 지우기', 'Clear destination')}</button>
            : <p className="dz-map-tip"><MapPinIcon size={16} weight="fill" aria-hidden="true" />{L('지도를 눌러 목적지를 찍는다', 'Pick a spot on the map as your destination')}</p>)}
          <p className="dz-legend"><span><i data-k="loot" />{L('뒤질 곳', 'To search')}</span> <span><i data-k="empty" />{L('비운 곳', 'Emptied')}</span> <span><i data-k="car" />{L('찾은 차', 'Found car')}</span> <span><i data-k="supply" />{L('보급 상자', 'Supply crate')}</span> <span><i data-k="boss" />{L('우두머리', 'Boss')}</span> <span><i data-k="rescue" />{L('구조', 'Rescue')}</span> <span><i data-k="me" />{L('나', 'You')}</span></p>
          <h3>{L('지역', 'Regions')} <small>{regions.length} / {REGIONS.length}</small></h3>
          <ul className="dz-regions">
            {REGIONS.map(r => (
              <li key={r.id} data-seen={regions.includes(r.id) ? '' : undefined}>
                <span className="dz-region-name">{regions.includes(r.id) && <CheckIcon size={12} weight="bold" aria-hidden="true" />}{r.name}{regions.includes(r.id) && <span className="dz-sr">{L(' (들른 곳)', ' (visited)')}</span>}{safe.includes(r.building) && <em className="dz-safe">{L('안전', 'Safe')}</em>}{bosses.includes(r.id) && <em className="dz-boss-tag">{L('우두머리', 'Boss')}</em>}</span>
                <RiskBars info={r} />
                <small className="dz-place-reward">{r.reward}</small>
              </li>
            ))}
          </ul>
          <h3>{L('장소', 'Places')} <small>{PLACES.filter(b => entered.includes(b.id)).length} / {PLACES.length}</small></h3>
          <ul className="dz-regions">
            {PLACES.map(b => {
              const seen = entered.includes(b.id);
              return (
                <li key={b.id} data-seen={seen ? '' : undefined}>
                  <span className="dz-region-name">{seen && <CheckIcon size={12} weight="bold" aria-hidden="true" />}{b.name}{seen && <span className="dz-sr">{L(' (들른 곳)', ' (visited)')}</span>}{safe.includes(b.id) && <em className="dz-safe">{L('안전', 'Safe')}</em>}</span>
                  <RiskBars info={b.place} />
                  <small className="dz-place-reward">{b.place.reward}</small>
                </li>
              );
            })}
          </ul>
          <h3>{L('둘러본 구역', 'Areas explored')} <small>{visited.length} / {EXPLORE_ZONES.length}</small></h3>
          <ul className="dz-zones">
            {EXPLORE_ZONES.filter(z => visited.includes(z)).map(z => <li key={z}><CheckIcon size={13} weight="bold" aria-hidden="true" />{zoneLabel(z)}</li>)}
          </ul>
          {visited.length < EXPLORE_ZONES.length && <p className="dz-zones-left">{L(`아직 못 가 본 구역 ${EXPLORE_ZONES.length - visited.length}곳`, `${EXPLORE_ZONES.length - visited.length} areas not yet visited`)}</p>}
        </div>
      </div>
      <div className="dz-dialog-actions"><button type="button" className="dz-secondary" onClick={onClose} data-kit-autofocus="">{L('닫기', 'Close')}{!coarse && <kbd>M</kbd>}</button></div>
    </GameDialog>
  );
}

/** 위험도 막대 다섯 칸(지역·장소 목록). */
function RiskBars({ info }: { info: { risk: number; riskLabel: string } }) {
  return (
    <span className="dz-risk" role="img" aria-label={L(`위험 ${info.riskLabel}`, `Danger ${info.riskLabel}`)} style={{ '--risk': RISK_COLOR[info.risk - 1] } as CSSProperties}>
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
      <div className="dz-dialog-actions"><button type="button" className="dz-primary" onClick={onClose} data-kit-autofocus="">{L('다 읽었다', 'Done reading')}</button></div>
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
      <h2 id={titleId}>{L('쓰러졌다', 'You went down')}</h2>
      <p className="dz-death-cause">
        {causeText(cause)}. {lastSave ? L(`마지막 저장(${savedAtText(lastSave)})에서 다시 하면 그 뒤에 얻은 것은 잃는다.`, `Reloading the last save (${savedAtText(lastSave)}) loses everything gained since.`) : L('다시 시작하면 가방과 지도는 처음부터다.', 'Starting over resets your bag and map.')}
      </p>
      <dl className="dz-death-stats">
        <div><dt>{L('버틴 날', 'Days survived')}</dt><dd>{L(`${day}일차`, `Day ${day}`)}</dd></div>
        <div><dt>{L('버틴 시간', 'Time survived')}</dt><dd>{L(`${m}분 ${String(s).padStart(2, '0')}초`, `${m}m ${String(s).padStart(2, '0')}s`)}</dd></div>
        <div><dt>{L('쓰러뜨린 좀비', 'Zombies killed')}</dt><dd>{kills}</dd></div>
        <div><dt>{L('뒤진 곳', 'Places searched')}</dt><dd>{searched}</dd></div>
      </dl>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onQuit}>{L('처음 화면으로', 'Title screen')}</button>
        {lastSave ? (
          <>
            <button type="button" className="dz-secondary" onClick={onRestart}>{L('새 탐험', 'New run')}</button>
            <button type="button" className="dz-primary" onClick={onLoad} data-kit-autofocus="">{L('마지막 저장에서 다시', 'Reload last save')}</button>
          </>
        ) : <button type="button" className="dz-primary" onClick={onRestart} data-kit-autofocus="">{L('쉘터에서 다시 시작', 'Restart at the shelter')}</button>}
      </div>
    </GameDialog>
  );
}

/** 구조 헬기를 타고 떠났을 때(37단계). 이 판의 기록을 보이고, 남아서 이어 살거나 새로 시작한다. */
export function RescueDialog({ seconds, kills, searched, day, regions, level, times, onStay, onRestart, onQuit }: {
  seconds: number; kills: number; searched: number; day: number; regions: number; level: Level;
  /** 지금까지 떠난 횟수(이번까지). */
  times: number;
  onStay: () => void; onRestart: () => void; onQuit: () => void;
}) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onQuit} dismissible={false} className="dz-dialog dz-death dz-rescued">
      <h2 id={titleId}>{L('구조됐다', 'Rescued')}</h2>
      <p className="dz-death-cause">{L(`헬기가 통신탑 위로 떠올랐다. ${day}일 동안 버틴 땅이 발아래로 멀어진다.${times > 1 ? ` ${times}번째 탈출이다.` : ''}`, `The helicopter rises over the radio tower. The land you held for ${day} ${day === 1 ? 'day' : 'days'} falls away below.${times > 1 ? ` Escape number ${times}.` : ''}`)}</p>
      <dl className="dz-death-stats">
        <div><dt>{L('버틴 날', 'Days survived')}</dt><dd>{L(`${day}일`, `${day}`)}</dd></div>
        <div><dt>{L('버틴 시간', 'Time survived')}</dt><dd>{playedText(seconds)}</dd></div>
        <div><dt>{L('쓰러뜨린 좀비', 'Zombies killed')}</dt><dd>{kills}</dd></div>
        <div><dt>{L('뒤진 곳', 'Places searched')}</dt><dd>{searched}</dd></div>
        <div><dt>{L('가 본 지역', 'Regions visited')}</dt><dd>{regions} / {REGIONS.length}</dd></div>
        <div><dt>{L('난이도', 'Difficulty')}</dt><dd>{LEVELS[level].label}</dd></div>
      </dl>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onQuit}>{L('처음 화면으로', 'Title screen')}</button>
        <button type="button" className="dz-secondary" onClick={onRestart}>{L('새 탐험', 'New run')}</button>
        <button type="button" className="dz-primary" onClick={onStay} data-kit-autofocus="">{L('남아서 더 살기', 'Stay and keep surviving')}</button>
      </div>
    </GameDialog>
  );
}

/** 되돌릴 수 없는 일(저장 지우기)을 하기 전에 묻는다. 처음 초점은 "취소"에 둔다. */
export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel, children }: {
  title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
  /** 글과 버튼 사이에 둘 것(새 탐험의 난이도). */
  children?: ReactNode;
}) {
  const titleId = useId();
  return (
    <GameDialog labelledBy={titleId} onClose={onCancel} className="dz-dialog dz-confirm">
      <h2 id={titleId}>{title}</h2>
      <p>{body}</p>
      {children}
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onCancel} data-kit-autofocus="">{L('취소', 'Cancel')}</button>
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
      <h2 id={titleId}><BedIcon size={20} weight="duotone" aria-hidden="true" />{L('간이침대', 'Cot')}</h2>
      <p>{L(`지금 ${now} · 피로 ${fatigue}(${level}). 자는 동안 시간이 빨리 흐르고, 허기·갈증은 천천히 준다.`, `Now ${now} · Fatigue ${fatigue} (${level}). Time passes fast while you sleep, and hunger and thirst drop slowly.`)}</p>
      {raid && <p className="dz-sleep-warn">{L('오늘 밤 습격 징후가 있다. 경고가 들리면 잠에서 깬다.', 'There are signs of a raid tonight. You wake when the warning sounds.')}</p>}
      <ul className="dz-sleep-options">
        {options.map((o, i) => (
          <li key={o.id}>
            <button type="button" className={i === 0 ? 'dz-primary' : 'dz-secondary'} onClick={() => onPick(o.until)} data-kit-autofocus={i === 0 ? '' : undefined}>
              <b>{o.label}</b>
              <small>{L(`${o.wake}에 깸 · 피로 −${Math.min(fatigue, Math.round(o.hours * recover))}`, `Wake at ${o.wake} · Fatigue −${Math.min(fatigue, Math.round(o.hours * recover))}`)}</small>
            </button>
          </li>
        ))}
      </ul>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onClose}>{L('그만두기', 'Never mind')}</button>
      </div>
    </GameDialog>
  );
}
