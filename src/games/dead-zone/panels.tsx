import { useEffect, useId, useRef, useState } from 'react';
import { BowlFoodIcon, CheckIcon, CubeIcon, DropIcon, FirstAidKitIcon, KeyIcon, WrenchIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { INTERACT } from './config';
import type { Bag } from './explore';
import { CATEGORY_LABEL, ITEMS, type ItemCategory } from './items';
import type { Note } from './loot';
import { EXPLORE_ZONES } from './zones';

/**
 * 게임 위에 여는 창: 가방(I), 지도(M), 쪽지, 쓰러졌을 때. 열려 있는 동안 게임은 멈춘다(DeadZoneApp의 panel).
 * 공용 GameDialog(네이티브 dialog)라 Esc로 닫히고 초점이 창 안에 머문다.
 */

const CATEGORY_ICON: Record<ItemCategory, typeof CubeIcon> = {
  food: BowlFoodIcon, drink: DropIcon, medical: FirstAidKitIcon, material: CubeIcon, tool: WrenchIcon, special: KeyIcon,
};
const RARITY_LABEL = { common: '흔함', uncommon: '드묾', rare: '귀함' } as const;

/** 가방: 칸마다 분류 기호·이름·수량. 칸을 고르면 아래에 설명이 나온다. 쓰기·버리기는 4단계. */
export function BagDialog({ bag, onClose }: { bag: Bag; onClose: () => void }) {
  const titleId = useId();
  const [pick, setPick] = useState(() => Math.max(0, bag.findIndex(Boolean)));
  const chosen = bag[pick];
  const used = bag.filter(Boolean).length;
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-bag">
      <header className="dz-dialog-head">
        <h2 id={titleId}>가방</h2>
        <span>{used} / {INTERACT.bagSlots}칸</span>
      </header>
      <ul className="dz-slots">
        {bag.map((s, i) => {
          if (!s) return <li key={i} className="dz-slot" data-empty="" aria-label="빈 칸" />;
          const info = ITEMS[s.item], Icon = CATEGORY_ICON[info.category];
          return (
            <li key={i}>
              <button type="button" className="dz-slot" data-rarity={info.rarity} aria-pressed={i === pick} onClick={() => setPick(i)} data-kit-autofocus={i === pick ? '' : undefined}>
                <Icon size={22} weight="duotone" aria-hidden="true" />
                <span>{info.name}</span>
                {s.n > 1 && <b>×{s.n}</b>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="dz-detail" aria-live="polite">
        {chosen ? (
          <>
            <p className="dz-detail-name">{ITEMS[chosen.item].name} <small>{CATEGORY_LABEL[ITEMS[chosen.item].category]} · {RARITY_LABEL[ITEMS[chosen.item].rarity]} · 한 칸에 {ITEMS[chosen.item].stack}개</small></p>
            <p>{ITEMS[chosen.item].desc}</p>
          </>
        ) : <p>아직 빈 가방이에요. 호박색 표식이 뜬 곳에 다가가 F를 눌러 뒤져 보세요.</p>}
      </div>
      <p className="dz-dialog-foot">먹고 쓰고 버리는 일은 다음 단계에서 열립니다.</p>
      <div className="dz-dialog-actions"><button type="button" className="dz-secondary" onClick={onClose}>닫기 (I)</button></div>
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

/** 쓰러졌을 때. 원인과 이번 탐험의 기록을 보여 주고, 쉘터에서 다시 시작하거나 처음 화면으로 간다. */
export function DeathDialog({ cause, seconds, kills, searched, onRestart, onQuit }: { cause: string; seconds: number; kills: number; searched: number; onRestart: () => void; onQuit: () => void }) {
  const titleId = useId();
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return (
    <GameDialog labelledBy={titleId} onClose={onQuit} dismissible={false} className="dz-dialog dz-death">
      <h2 id={titleId}>쓰러졌다</h2>
      <p className="dz-death-cause">{cause}에게 당했다. 다시 시작하면 가방과 지도는 처음부터다.</p>
      <dl className="dz-death-stats">
        <div><dt>버틴 시간</dt><dd>{m}분 {String(s).padStart(2, '0')}초</dd></div>
        <div><dt>쓰러뜨린 좀비</dt><dd>{kills}</dd></div>
        <div><dt>뒤진 곳</dt><dd>{searched}</dd></div>
      </dl>
      <div className="dz-dialog-actions">
        <button type="button" className="dz-secondary" onClick={onQuit}>처음 화면으로</button>
        <button type="button" className="dz-primary" onClick={onRestart} data-kit-autofocus="">쉘터에서 다시 시작</button>
      </div>
    </GameDialog>
  );
}
