import type { MouseEvent, PointerEvent } from 'react';

/**
 * 터치는 누르는 순간 반응하는 단추(8단계). 브라우저는 둘째 손가락의 탭으로 click을 만들지 않아서, 발사 버튼을 누른 채
 * 다른 손가락으로 퀵슬롯·재장전을 누르면 onClick만으로는 듣지 않는다. 터치는 pointerdown에서 부르고, 뒤따르는
 * click 하나는 버린다. 표시는 단추 밖(모듈)에 둔다: 누르면 단추가 다시 그려질 수 있고(퀵슬롯 반짝임), 오래 눌러도
 * 시간과 상관없이 다음 click 하나만 버린다. 마우스로 누르면 표시를 지운다(둘째 손가락 탭은 click을 남기지 않으니).
 * 키보드(click의 detail 0)는 늘 부른다.
 */
let touchClickPending = false;
export function tapHandlers(fn: () => void) {
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') { touchClickPending = false; return; }
      e.preventDefault();
      touchClickPending = true;
      fn();
    },
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      if (e.detail !== 0 && touchClickPending) { touchClickPending = false; return; }
      fn();
    },
  };
}

/** 떼는 자리가 누른 자리에서 이만큼(px) 안이면 탭이다(목록을 밀려던 손가락은 뺀다). */
const TAP_SLOP = 12;
interface Press { button: HTMLElement; down: PointerEventLike; alone: boolean }
type PointerEventLike = Pick<globalThis.PointerEvent, 'pointerId' | 'pointerType' | 'clientX' | 'clientY' | 'target' | 'defaultPrevented'>;

/**
 * 다른 손가락이 닿아 있는 동안의 탭을 click으로 바꾼다(34단계). 휴대폰 브라우저는 손가락이 하나일 때만 click을 만들어서, 조이스틱을
 * 잡은 채 누른 단추(가방·수리·닫기…)는 onClick이 듣지 않았다. 누르는 순간 처리하는 단추(tapHandlers)는 pointerdown을 막으므로
 * 건드리지 않는다. 브라우저가 click을 또 보내면 한 번은 버린다.
 * 41단계: 누르는 순간 창을 여는 단추(창고 열기, 제작)는 손을 뗄 때의 click이 막 열린 창의 칸이나 단추에 떨어진다. 그 click 하나도 버린다.
 */
export function listenSecondTaps(root: Pick<Document, 'addEventListener' | 'removeEventListener'>): () => void {
  const fingers = new Set<number>(), presses = new Map<number, Press>();
  let made: { button: HTMLElement; until: number } | null = null, held: { button: HTMLElement; until: number } | null = null;
  const down = (e: PointerEventLike) => {
    if (e.pointerType !== 'touch') return;
    fingers.add(e.pointerId);
    if (fingers.size > 1) for (const p of presses.values()) p.alone = false;
    const button = (e.target as Element | null)?.closest?.<HTMLElement>('button, a[href], [role="button"]');
    if (button) presses.set(e.pointerId, { button, down: e, alone: fingers.size === 1 });
  };
  const up = (e: PointerEventLike) => {
    fingers.delete(e.pointerId);
    const p = presses.get(e.pointerId);
    presses.delete(e.pointerId);
    held = p?.alone && p.down.defaultPrevented ? { button: p.button, until: Date.now() + 400 } : null;
    if (!p || p.alone || p.down.defaultPrevented || !p.button.isConnected) return;
    if (Math.hypot(e.clientX - p.down.clientX, e.clientY - p.down.clientY) > TAP_SLOP) return;
    made = { button: p.button, until: Date.now() + 400 };
    p.button.click();
  };
  const cancel = (e: PointerEventLike) => { fingers.delete(e.pointerId); presses.delete(e.pointerId); };
  const click = (e: Event) => {
    if (!e.isTrusted) return;
    const astray = held && Date.now() < held.until && !held.button.contains(e.target as Node);
    held = null;
    if (astray) { e.preventDefault(); e.stopPropagation(); return; }
    if (!made) return;
    if (Date.now() < made.until && made.button.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); }
    made = null;
  };
  // 잡는 단계에서 듣는다: 단추가 전파를 막아도 손가락 수를 놓치지 않는다. defaultPrevented는 뗄 때 본다.
  const on: [string, (e: never) => void][] = [['pointerdown', down], ['pointerup', up], ['pointercancel', cancel], ['click', click]];
  for (const [type, fn] of on) root.addEventListener(type, fn as EventListener, true);
  return () => { for (const [type, fn] of on) root.removeEventListener(type, fn as EventListener, true); };
}
