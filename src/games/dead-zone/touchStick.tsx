import { PersonSimpleRunIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { haptic } from '../../shared/kit/haptics';
import { readStick, stickShift } from './stick';

const REST = { knobX: 0, knobY: 0, x: 0, y: 0, held: false };

/**
 * 휴대폰 조이스틱(34단계). 왼쪽 아래 넓은 영역 어디를 짚어도 잡히고, 원 밖까지 밀면 달린다(원이 밝아지고 짧게 떨린다). stick에는 화면
 * 기준 방향을 적고, 달리기를 켜고 끌 때 onRun을 부른다. 약을 쓰거나 조준하면 밖에서 달리기를 끈다(running): 손가락을 안으로 들였다
 * 다시 밀어야 또 달린다. onRun은 바뀌지 않는 함수여야 한다(사라질 때 놓는 데 쓴다).
 */
export function TouchStick({ stick, running, onRun, active, winded }: {
  stick: React.RefObject<{ x: number; y: number }>; running: boolean; onRun: (on: boolean) => void; active: boolean; winded: boolean;
}) {
  /** 쉬는 자리(움직이지 않는다). 원은 이 안에서 손가락 밑으로 옮겨 간다. */
  const home = useRef<HTMLDivElement>(null);
  /** 잡은 손가락, 원의 가운데(화면 px), 지금 원 밖까지 밀었는가. */
  const grip = useRef<{ id: number; cx: number; cy: number; far: boolean } | null>(null);
  const [view, setView] = useState(REST);

  const release = () => {
    grip.current = null;
    stick.current = { x: 0, y: 0 };
    onRun(false);
    setView(REST);
  };
  // 멈추면 손잡이도 가운데로 돌린다. 손가락이 그대로면 다시 짚어야 잡힌다.
  useEffect(() => { if (!active) { grip.current = null; setView(REST); } }, [active]);
  // 차에 타거나 자면 사라진다: 누른 채였으면 손을 뗀 것이 닿지 않으니 여기서 놓는다.
  useEffect(() => () => { stick.current = { x: 0, y: 0 }; onRun(false); }, [stick, onRun]);

  const move = (e: React.PointerEvent, shift?: { x: number; y: number }) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    const r = readStick(e.clientX - g.cx, e.clientY - g.cy, g.far);
    stick.current = { x: r.x, y: r.y };
    if (r.far !== g.far) {
      g.far = r.far;
      onRun(r.far);
      if (r.far) haptic(8);
    }
    setView(v => ({ knobX: r.knobX, knobY: r.knobY, x: shift?.x ?? v.x, y: shift?.y ?? v.y, held: true }));
  };
  const down = (e: React.PointerEvent) => {
    if (grip.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = home.current!.getBoundingClientRect();
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2, shift = stickShift(e.clientX, e.clientY, cx, cy, window.innerHeight);
    grip.current = { id: e.pointerId, cx: cx + shift.x, cy: cy + shift.y, far: false };
    move(e, shift);
  };
  const up = (e: React.PointerEvent) => { if (grip.current?.id === e.pointerId) release(); };

  return (
    <div className="dz-stick-zone" role="presentation" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div ref={home} className="dz-stick-home">
        <div className="dz-stick" data-held={view.held || undefined} data-run={running || undefined} data-winded={(running && winded) || undefined} style={{ transform: `translate(${view.x}px, ${view.y}px)` }}>
          <PersonSimpleRunIcon className="dz-stick-run" size={18} weight="bold" aria-hidden="true" />
          <span style={{ transform: `translate(${view.knobX}px, ${view.knobY}px)` }} />
        </div>
      </div>
    </div>
  );
}
