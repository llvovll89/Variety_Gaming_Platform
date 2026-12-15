import { useEffect, useId, useRef, useState } from 'react';
import { BowlFoodIcon, CheckIcon, CubeIcon, DropIcon, FirstAidKitIcon, HammerIcon, HandFistIcon, KeyIcon, ShieldIcon, TShirtIcon, WrenchIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { objectParticle } from '../../shared/korean';
import { INTERACT } from './config';
import type { Bag } from './explore';
import type { Player } from './engine';
import { canUse, effectText, type Equipment } from './inventory';
import { CATEGORY_LABEL, itemInfo, type EquipSlot, type ItemCategory, type ItemId } from './items';
import type { Note } from './loot';
import { savedAtText } from './save';
import { EXPLORE_ZONES } from './zones';

/**
 * 게임 위에 여는 창: 가방(I: 쓰기·버리기·장착), 지도(M), 쪽지, 쓰러졌을 때. 열려 있는 동안 게임은 멈춘다(DeadZoneApp의 panel).
 * 공용 GameDialog(네이티브 dialog)라 Esc로 닫히고 초점이 창 안에 머문다.
 */

const CATEGORY_ICON: Record<ItemCategory, typeof CubeIcon> = {
  food: BowlFoodIcon, drink: DropIcon, medical: FirstAidKitIcon, weapon: HammerIcon, armor: TShirtIcon, material: CubeIcon, tool: WrenchIcon, special: KeyIcon,
};
const RARITY_LABEL = { common: '흔함', uncommon: '드묾', rare: '귀함' } as const;

/** 받침에 따라 '은'·'는'을 붙인다(을/를과 같은 규칙). */
const topic = (word: string) => `${word}${objectParticle(word) === '을' ? '은' : '는'}`;

/** 장비 칸 이름. */
const SLOT_LABEL: Record<EquipSlot, string> = { weapon: '무기', armor: '방어구' };

/** 가방에서 고른 것: 가방 칸, 또는 장비 칸. */
type Pick = { kind: 'bag'; slot: number } | { kind: 'equip'; which: EquipSlot };

export interface BagActions {
  /** 쓰기를 시작한다(가방이 닫히고 그 자리에서 쓴다). 못 쓰면 이유를 돌려준다. */
  onUse: (slot: number) => string | null;
  /** 버린다(발밑에 놓아 다시 주울 수 있다). 결과 문장을 돌려준다. */
  onDrop: (slot: number, n: number) => string;
  onEquip: (slot: number) => string;
  onUnequip: (which: EquipSlot) => string;
}

/**
 * 가방(I): 위에 장비 두 칸과 지금 몸 상태, 가운데 가방 열두 칸, 아래에 고른 것의 설명·효과와 할 일
 * (사용·장착·버리기·해제). 쓸 수 없는 것은 버튼을 끄고 왜 안 되는지 적는다. 게임은 멈춰 있다.
 */
export function BagDialog({ bag, equipment, player, actions, onClose }: { bag: Bag; equipment: Equipment; player: Player; actions: BagActions; onClose: () => void }) {
  const titleId = useId(), statusId = useId();
  const [pick, setPick] = useState<Pick>(() => ({ kind: 'bag', slot: Math.max(0, bag.findIndex(Boolean)) }));
  const [notice, setNotice] = useState('');
  const used = bag.filter(Boolean).length;
  const stack = pick.kind === 'bag' ? bag[pick.slot] : null;
  const item: ItemId | null = pick.kind === 'bag' ? stack?.item ?? null : equipment[pick.which];
  const info = item ? itemInfo(item) : null;
  const check = item && pick.kind === 'bag' ? canUse(player, item) : null;
  const choose = (next: Pick) => { setPick(next); setNotice(''); };
  const run = (msg: string | null) => { if (msg) setNotice(msg); };
  const vital = (label: string, v: number, low: number) => <span data-low={v <= low || undefined}>{label} <b>{Math.round(v)}</b></span>;

  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-bag">
      <header className="dz-dialog-head">
        <h2 id={titleId}>가방</h2>
        <span>{used} / {INTERACT.bagSlots}칸</span>
      </header>
      <p className="dz-bag-vitals" aria-label="지금 몸 상태">
        {vital('체력', player.health, 30)}{vital('허기', player.hunger, 25)}{vital('갈증', player.thirst, 25)}{vital('스태미나', player.stamina, 20)}
      </p>
      <ul className="dz-equip" aria-label="장비">
        {(['weapon', 'armor'] as const).map(which => {
          const id = equipment[which], Icon = which === 'weapon' ? (id ? CATEGORY_ICON[itemInfo(id).category] : HandFistIcon) : ShieldIcon;
          const on = pick.kind === 'equip' && pick.which === which;
          return (
            <li key={which}>
              <button type="button" className="dz-slot dz-equip-slot" data-empty={id ? undefined : ''} aria-pressed={on} onClick={() => choose({ kind: 'equip', which })}>
                <small>{SLOT_LABEL[which]}</small>
                <Icon size={22} weight="duotone" aria-hidden="true" />
                <span>{id ? itemInfo(id).name : which === 'weapon' ? '맨주먹' : '없음'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="dz-slots">
        {bag.map((s, i) => {
          const on = pick.kind === 'bag' && pick.slot === i;
          if (!s) return <li key={i}><button type="button" className="dz-slot" data-empty="" aria-pressed={on} aria-label="빈 칸" onClick={() => choose({ kind: 'bag', slot: i })} /></li>;
          const si = itemInfo(s.item), Icon = CATEGORY_ICON[si.category];
          return (
            <li key={i}>
              <button type="button" className="dz-slot" data-rarity={si.rarity} data-usable={si.use && canUse(player, s.item).ok ? '' : undefined} aria-pressed={on} onClick={() => choose({ kind: 'bag', slot: i })} data-kit-autofocus={on ? '' : undefined}>
                <Icon size={22} weight="duotone" aria-hidden="true" />
                <span>{si.name}</span>
                {s.n > 1 && <b>×{s.n}</b>}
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
            <p className="dz-usable" id={statusId} data-ok={(check?.ok || pick.kind === 'equip' || info.equip) ? '' : undefined}>
              {pick.kind === 'equip' ? '장착 중이다. 해제하면 가방으로 돌아간다.'
                : info.use ? (check?.ok ? '지금 쓸 수 있다. 쓰는 동안 움직이거나 맞으면 그만둔다.' : `쓸 수 없다 · ${check && !check.ok ? check.reason : ''}`)
                : info.equip ? `장착할 수 있다${equipment[info.equip.slot] ? ` · 지금 장착한 ${topic(itemInfo(equipment[info.equip.slot]!).name)} 가방으로 돌아간다` : ''}.`
                : info.keep ? '쓸 수 없다 · 버릴 수도 없다. 잘 챙겨 두자.' : '쓸 수 없다 · 나중에 만들기·수리에 쓰는 재료다.'}
            </p>
          </>
        ) : <p>{pick.kind === 'equip' ? `${SLOT_LABEL[pick.which]} 칸이 비었다. 가방에서 장착할 것을 골라 보자.` : used ? '빈 칸이다.' : '아직 빈 가방이에요. 호박색 표식이 뜬 곳에 다가가 F를 눌러 뒤져 보세요.'}</p>}
        {notice && <p className="dz-notice" role="status">{notice}</p>}
      </div>
      <div className="dz-item-actions">
        {/* 장비가 아닌 것에는 늘 사용 버튼을 두고, 못 쓰면 끈다(왜 안 되는지는 위 문장이 말한다). */}
        {pick.kind === 'bag' && info && !info.equip && <button type="button" className="dz-primary" disabled={!check?.ok} aria-describedby={statusId} onClick={() => run(actions.onUse(pick.slot))}>사용</button>}
        {pick.kind === 'bag' && info?.equip && <button type="button" className="dz-primary" onClick={() => {
          // 장착하면 그 장비 칸을 고른 채로 둔다(가방 칸은 비거나 벗은 것이 들어온다).
          const which = info.equip!.slot;
          run(actions.onEquip(pick.slot));
          setPick({ kind: 'equip', which });
        }}>장착</button>}
        {pick.kind === 'equip' && item && <button type="button" className="dz-primary" onClick={() => run(actions.onUnequip(pick.which))}>장착 해제</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, 1))}>{stack.n > 1 ? '1개 버리기' : '버리기'}</button>}
        {pick.kind === 'bag' && stack && info && !info.keep && stack.n > 1 && <button type="button" className="dz-secondary" onClick={() => run(actions.onDrop(pick.slot, stack.n))}>모두 버리기</button>}
        <button type="button" className="dz-secondary dz-close" onClick={onClose}>닫기 (I)</button>
      </div>
    </GameDialog>
  );
}

/** 전체 지도: 밝힌 땅, 뒤질 곳(남은 곳·비운 곳), 둘러본 구역 목록. */
export function MapDialog({ draw, visited, searched, total, onClose }: { draw: (ctx: CanvasRenderingContext2D, size: number, dpr: number) => void; visited: string[]; searched: number; total: number; onClose: () => void }) {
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
        <canvas ref={canvas} className="dz-map-canvas" role="img" aria-label="지금까지 밝힌 동네 지도. 호박색 점은 아직 뒤질 것이 남은 곳, 회색 테는 비운 곳." />
        <div className="dz-map-side">
          <p className="dz-legend"><i data-k="loot" />뒤질 곳 <i data-k="empty" />비운 곳 <i data-k="me" />나</p>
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
export function DeathDialog({ cause, seconds, kills, searched, lastSave, onLoad, onRestart, onQuit }: {
  cause: string; seconds: number; kills: number; searched: number;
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
