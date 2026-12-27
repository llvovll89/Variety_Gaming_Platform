import { CornersInIcon, CornersOutIcon } from '@phosphor-icons/react';
import { useSyncExternalStore } from 'react';
import { L } from './lang';

const listen = (fn: () => void) => { document.addEventListener('fullscreenchange', fn); return () => document.removeEventListener('fullscreenchange', fn); };
const isOn = () => !!document.fullscreenElement;

/** 전체 화면 켜고 끄기(34단계, 휴대폰). 주소창이 가리던 높이를 게임이 쓴다. 할 수 없는 브라우저(iPhone)에서는 그리지 않는다. */
export function FullscreenButton() {
  const on = useSyncExternalStore(listen, isOn, () => false);
  if (typeof document === 'undefined' || !document.fullscreenEnabled) return null;
  const toggle = () => { void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => { /* 브라우저가 막으면 그대로 둔다 */ }); };
  return (
    <button type="button" className="dz-secondary" aria-pressed={on} onClick={toggle}>
      {on ? <CornersInIcon size={16} weight="bold" aria-hidden="true" /> : <CornersOutIcon size={16} weight="bold" aria-hidden="true" />}{on ? L('전체 화면 끄기', 'Exit full screen') : L('전체 화면', 'Full screen')}
    </button>
  );
}
