import { LANDMARKS } from './districtWorld';
import type { DistrictId } from './districts';

/**
 * 화면 가장자리 안내(14단계). three.js를 모르는 순수 계산이라 시험할 수 있다.
 *
 * 카메라가 53°로 내려다봐서(화면 위쪽 끝 너머가 초점에서 12m 남짓) 높은 랜드마크도 멀리서는 화면에 들지 않는다.
 * 그래서 들어가 본 구역의 랜드마크가 화면 밖이면 가장자리에 그쪽 화살표와 이름·거리를 띄운다. 건물 안 출구 안내와 같은
 * 가장자리 자리(edgeSpot)를 쓴다.
 */

/**
 * 화면 가운데에서 (dx, dy) 쪽으로 그은 선이 가장자리 여백 안쪽 상자와 만나는 곳(px). 위는 상태판, 아래는 빠른 칸·터치 버튼을 피한다.
 */
export function edgeSpot(sw: number, sh: number, dx: number, dy: number): { x: number; y: number } {
  const side = 56, top = Math.min(90, sh * 0.15), bottom = Math.min(120, sh * 0.2);
  const cx = sw / 2, cy = sh / 2;
  const kx = Math.abs((cx - side) / (dx || 1e-6)), ky = dy > 0 ? (sh - bottom - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity;
  const k = Math.max(0, Math.min(kx, ky));
  return { x: cx + dx * k, y: cy + dy * k };
}

/**
 * 표시 하나. (x, y)가 표시의 기준점이고, 표시는 그 점에서 자기 폭의 shift(0~1)만큼 왼쪽으로 물러 선다(왼쪽 끝 0, 가운데 0.5,
 * 오른쪽 끝 1). 옆 가장자리로 갈수록 그 끝에 붙여, 긴 이름도 화면 밖으로 잘리지 않는다.
 */
export interface LandmarkHint { id: string; name: string; dist: number; x: number; y: number; shift: number; turn: number }

/** 화면 위 네모(px). 상태판·지도 칸처럼 표시가 덮으면 안 되는 곳. */
export interface ScreenBox { left: number; top: number; right: number; bottom: number }

/** 겹침을 따질 때 쓰는 표시 크기(px). 가장 긴 이름("타워 크레인 250m")보다 조금 넉넉하게. 두 표시가 겹치면 먼 쪽을 감춘다. */
const HINT_W = 132, HINT_H = 26, HINT_PAD = 6;

/** 이보다 가까운 랜드마크는 띄우지 않는다(m). 몸이 화면에 걸치기 시작하는 거리다. */
export const HINT_NEAR = 30;
/** 이보다 먼 랜드마크는 띄우지 않는다(m). 월드(±150m) 대부분을 덮는다. */
export const HINT_FAR = 260;
/** 화면 가운데에서 이 비율(화면 높이 기준) 안은 비워 둔다: 생존자와 타고 있는 차가 보이는 자리다. */
const BODY_ZONE = 0.16;
/** 표시 자리가 차지하는 네모(px). */
export function hintBox(h: { x: number; y: number; shift: number }): ScreenBox {
  const left = h.x - h.shift * HINT_W;
  return { left, right: left + HINT_W, top: h.y - HINT_H / 2, bottom: h.y + HINT_H / 2 };
}

const hits = (a: ScreenBox, b: ScreenBox) =>
  a.left < b.right + HINT_PAD && a.right > b.left - HINT_PAD && a.top < b.bottom + HINT_PAD && a.bottom > b.top - HINT_PAD;

/**
 * 가장자리 자리(edgeSpot)를 표시 자리로 바꾼다. 옆 가장자리 쪽이면 표시를 그 끝에 붙이고, 피할 곳(avoid: 상태판·지도 칸·
 * 빠른 칸·터치 버튼)과 겹치면 가장자리를 따라 위나 아래의 가장 가까운 빈자리로 옮긴다(화살표는 그대로 랜드마크 쪽을 가리킨다).
 * 화면 가운데(BODY_ZONE)로 들어가거나 가로질러 반대쪽으로 가지는 않는다(작은 세로 화면은 계기판·건설 창이 가운데 가까이 올라온다).
 * 위아래에 빈자리가 없으면(가로 휴대폰은 오른쪽 끝이 지도·버튼으로 다 찬다) 막은 네모의 안쪽 옆으로 들인다. 화면 가운데를 넘게 되면
 * null(띄우지 않는다).
 */
export function placeHint(sw: number, sh: number, at: { x: number; y: number }, avoid: readonly ScreenBox[] = []): { x: number; y: number; shift: number } | null {
  const f = Math.max(-1, Math.min(1, (at.x - sw / 2) / Math.max(1, sw / 2 - 56)));
  const x = at.x + f * 48, shift = 0.5 + 0.5 * f;
  const lo = HINT_H / 2 + 4, hi = sh - HINT_H / 2 - 4;
  const free = (y: number) => y >= lo && y <= hi && !avoid.some(b => hits(hintBox({ x, y, shift }), b));
  if (free(at.y)) return { x, y: at.y, shift };
  // 겹친 네모들의 바로 위·아래가 후보다. 처음 자리에서 가까운 것부터.
  const tries = avoid.flatMap(b => [b.top - HINT_PAD - HINT_H / 2 - 1, b.bottom + HINT_PAD + HINT_H / 2 + 1]).sort((a, b) => Math.abs(a - at.y) - Math.abs(b - at.y));
  const start = hintBox({ x, y: at.y, shift }), half = sh * BODY_ZONE;
  const body = { left: sw / 2 - half, right: sw / 2 + half, top: sh / 2 - half, bottom: sh / 2 + half };
  /** 처음 자리에서 y까지 옮기는 길이 가운데를 지나는가. */
  const crosses = (y: number) => {
    const b = hintBox({ x, y, shift });
    return hits({ ...b, top: Math.min(b.top, start.top), bottom: Math.max(b.bottom, start.bottom) }, body);
  };
  const y = tries.find(t => free(t) && !crosses(t));
  if (y !== undefined) return { x, y, shift };
  // 안쪽 옆: 오른쪽 가장자리면 네모들의 왼쪽, 왼쪽 가장자리면 오른쪽. 가장자리에서 가까운 것부터.
  const lefts = avoid.map(b => (f > 0 ? b.left - HINT_PAD - 1 - HINT_W : b.right + HINT_PAD + 1)).sort((a, b) => (f > 0 ? b - a : a - b));
  const left = lefts.find(l => {
    const box = { left: l, right: l + HINT_W, top: at.y - HINT_H / 2, bottom: at.y + HINT_H / 2 };
    return (f > 0 ? l >= sw / 2 && l + HINT_W <= sw : l + HINT_W <= sw / 2 && l >= 0) && !avoid.some(b => hits(box, b));
  });
  return left === undefined ? null : { x: left + shift * HINT_W, y: at.y, shift };
}

/**
 * 지금 띄울 랜드마크 표시(가까운 순, 많아야 max개). known은 들어가 본 구역. project는 바닥 한 점의 화면 자리(px)다.
 * 방향은 플레이어 자리와 그 랜드마크 쪽으로 6m 떨어진 자리를 화면에 비춰 정한다(먼 점을 바로 비추면 카메라 뒤에서 뒤집힌다).
 */
export function landmarkHints(
  px: number, pz: number, known: ReadonlySet<DistrictId>,
  project: (x: number, z: number) => { x: number; y: number }, sw: number, sh: number,
  avoid: readonly ScreenBox[] = [], max = 2,
): LandmarkHint[] {
  if (!sw || !sh) return [];
  const out: LandmarkHint[] = [];
  const near = LANDMARKS
    .filter(l => known.has(l.district))
    .map(l => ({ l, dist: Math.hypot(l.x - px, l.z - pz) }))
    .filter(o => o.dist >= HINT_NEAR && o.dist <= HINT_FAR)
    .sort((a, b) => a.dist - b.dist);
  const here = project(px, pz);
  for (const { l, dist } of near) {
    const ux = (l.x - px) / dist, uz = (l.z - pz) / dist;
    const ahead = project(px + ux * 6, pz + uz * 6);
    const dx = ahead.x - here.x, dy = ahead.y - here.y;
    if (Math.abs(dx) + Math.abs(dy) < 1e-3) continue;
    const at = placeHint(sw, sh, edgeSpot(sw, sh, dx, dy), avoid);
    if (!at || out.some(o => hits(hintBox(o), hintBox(at)))) continue;
    out.push({ id: l.id, name: l.name, dist, ...at, turn: Math.atan2(dy, dx) });
    if (out.length >= max) break;
  }
  return out;
}

/** 표시에 쓰는 거리 글자: 100m 안은 10m 단위, 그 밖은 50m 단위. */
export function hintDistance(dist: number): string {
  return `${dist < 100 ? Math.round(dist / 10) * 10 : Math.round(dist / 50) * 50}m`;
}
