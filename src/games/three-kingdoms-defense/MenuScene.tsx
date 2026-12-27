// 삼국 진형 디펜스 메뉴 뒤의 살아 있는 전장.
import { useEffect, useRef } from 'react';
import { ENEMIES, type EnemyKind, type Grade } from './data';
import { analyze, gridIndex, newRun } from './engine';
import { draw, NO_CAMERA, onMapPainted, viewOf } from './render';
import { useReducedMotion } from '../../shared/kit/settings';

/**
 * 메뉴 뒤 전장: 진지에 학익진·어린진을 편 장수들과 순환로를 도는 황건적. 판 그리기(render.ts draw)를 그대로 쓴다.
 * [id, 등급, 행, 열]. 학익진(V)은 왼쪽 성 쪽을, 어린진(△)은 오른쪽을 본다.
 */
export const MENU_ARMY: [string, Grade, number, number][] = [
  // 학익진: 검·창(유비·조운·장비)은 가장자리 칸에 선다.
  ['zhangfei', 4, 4, 1], ['zhaoyun', 4, 3, 0], ['liubei', 3, 2, 0], ['guanyu', 4, 1, 1],
  ['lubu', 5, 2, 6], ['zhugeliang', 5, 1, 5], ['sunshangxiang', 3, 3, 5],
  ['huangzhong', 3, 0, 3], ['caocao', 5, 2, 3], ['xiangyu', 5, 4, 4], ['troop-archer', 2, 2, 2], ['troop-spear', 1, 0, 5], ['troop-cavalry', 2, 4, 6],
];
/** [종류, 순환로 위 출발 거리]. 진영에서 들어오는 우두머리(음수)와 고리(한 바퀴 LAP 28칸)에 고루 퍼진 무리. */
export const MENU_FOES: [EnemyKind, number][] = [
  ['zhangjiao', -3.2], ['soldier', 1], ['soldier', 3], ['brute', 5.5], ['rider', 8], ['sorcerer', 10.5],
  ['soldier', 13], ['brute', 15.5], ['soldier', 18], ['rider', 20.5], ['sorcerer', 23], ['soldier', 25.5],
];
export function menuRun() {
  const s = newRun('easy', 7);
  for (const [id, grade, r, c] of MENU_ARMY) s.grid[gridIndex(r, c)] = { uid: s.nextUid++, id, grade, cd: 0 };
  s.enemies = MENU_FOES.map(([kind, d]) => ({
    eid: s.nextEid++, kind, d, nextHit: Infinity, hp: 1, maxHp: 1, hitAt: -1,
    stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0,
  }));
  s.phase = 'battle';
  return s;
}

/** 메뉴 뒤를 채우는 살아 있는 전장. 넓은 화면은 오른쪽 창에 가리지 않게 판을 왼쪽으로 민다. */
export function MenuScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const s = menuRun(), a = analyze(s), start = s.enemies.map(e => e.d);
    let frame = 0, timer = 0;
    const paint = (now: number) => {
      const dpr = window.devicePixelRatio || 1, box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      if (el.width !== Math.round(box.width * dpr) || el.height !== Math.round(box.height * dpr)) { el.width = Math.round(box.width * dpr); el.height = Math.round(box.height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = calm ? 0 : now / 1000;
      // 우두머리는 진영 앞에 버티고, 무리는 제 걸음으로 돈다.
      s.enemies.forEach((e, i) => { e.d = ENEMIES[e.kind].boss ? start[i] : start[i] + t * ENEMIES[e.kind].speed * 0.5; });
      const wide = box.width > 900;
      const v = viewOf(box.width, box.height, wide ? { zoom: 0.92, panX: -Math.min(230, box.width * 0.18), panY: 0 } : NO_CAMERA);
      draw(ctx, v, { state: s, analysis: a, t, selected: null, holding: null, reach: null, drag: null, calm, dpr });
    };
    const loop = (now: number) => { paint(now); frame = requestAnimationFrame(loop); };
    // 움직임 줄이기: 한 장만 그리되, 시트가 늦게 읽혀도 채워지도록 잠깐 다시 그린다.
    // 배경은 워커에서 조금씩 채워지므로(render.ts), 채워질 때마다 다시 그린다.
    let unwatch = () => {};
    if (calm) { paint(0); timer = window.setInterval(() => paint(0), 600); window.setTimeout(() => window.clearInterval(timer), 6000); unwatch = onMapPainted(() => paint(0)); }
    else frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); window.clearInterval(timer); unwatch(); };
  }, [calm]);
  return <canvas ref={ref} className="td-menu-scene" aria-hidden="true" />;
}
