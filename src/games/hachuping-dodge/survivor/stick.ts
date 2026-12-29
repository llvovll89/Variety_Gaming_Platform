import { readStick, STICK } from '../../dead-zone/stick.ts';

/** 누른 손가락 하나와 그 자리에 뜬 조이스틱. 자리는 전장 왼쪽 위에서 잰 px. */
export interface Grip { id: number; cx: number; cy: number; x: number; y: number; knobX: number; knobY: number }

/** 손가락을 댄 자리가 가운데다. 밀기 전에는 움직이지 않는다. */
export const grab = (id: number, x: number, y: number): Grip => ({ id, cx: x, cy: y, x: 0, y: 0, knobX: 0, knobY: 0 });

/**
 * 손가락이 (px, py)로 갔을 때. 원 밖까지 밀면 원이 따라와서, 멀리 민 뒤에도 조금만 되밀면 바로 돌아선다.
 * 셈(손잡이 거리, 떨림으로 보는 폭)은 펜스라인의 조이스틱과 같다. 세기는 쓰지 않는다(늘 제 속도로 걷는다).
 */
export function drag(g: Grip, px: number, py: number): Grip {
  const dx = px - g.cx, dy = py - g.cy, len = Math.hypot(dx, dy), over = len > STICK.ring ? 1 - STICK.ring / len : 0;
  const cx = g.cx + dx * over, cy = g.cy + dy * over, r = readStick(px - cx, py - cy, false);
  return { id: g.id, cx, cy, x: r.x, y: r.y, knobX: r.knobX, knobY: r.knobY };
}
