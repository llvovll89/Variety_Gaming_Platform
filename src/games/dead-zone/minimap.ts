import { CAMERA } from './config';
import type { Expedition } from './explore';
import type { Interior } from './indoor';
import { roomAt, WALL, wallSpans } from './interiors';
import type { Lootable } from './loot';
import type { World } from './world';

/**
 * 미니맵과 전체 지도(캔버스 2D). 화면과 같은 방향으로 돌려 그린다: 지도 위쪽 = 화면 위쪽(북서쪽).
 * 그래서 W를 누르면 지도에서도 위로 간다.
 *
 * 움직이지 않는 땅·건물은 한 번만 바닥 그림(base)으로 그려 두고, 안개(fog)는 밝혀진 땅이 늘 때만
 * 다시 그린다. 매 프레임은 그 둘을 돌려 붙이고 표식과 플레이어 화살표만 그린다.
 */

const PX = 3;
const EXTENT = 62;
const SIZE = EXTENT * 2 * PX;

const COLORS = {
  forest: '#24271f',
  grass: '#3b4030',
  dirt: '#4d473a',
  road: '#1f2122',
  lot: '#2a2c2d',
  sidewalk: '#5d5c55',
  building: '#8f8b7e',
  shelter: '#d9a441',
  fence: '#76674f',
  car: '#575a56',
  tree: '#2c3626',
  fog: '#121310',
  loot: '#e7b552',
  empty: '#7c7a72',
  player: '#f1ede0',
  /** 지은 구조물(6단계): 서 있는 것은 밝은 나무색, 부서진 것은 붉은 테. */
  structure: '#c9a46a',
  wreck: '#9c4636',
  /** 감시탑 위에서 본 좀비. */
  threat: '#d0533b',
};

/** 지도에 함께 그릴 것(6단계): 지은 구조물, 감시탑 위에서 본 좀비와 살피는 반지름. */
export interface MapExtras {
  structures?: readonly { x: number; z: number; w: number; d: number; broken: boolean }[];
  threats?: readonly { x: number; z: number }[];
  watch?: { x: number; z: number; r: number } | null;
}

/** 지도에 쓰는 지명과 자리(구역 가운데, 겹치는 큰 구역은 빼고). */
export const MAP_LABELS: { name: string; x: number; z: number }[] = [
  { name: '쉘터', x: -27, z: 27 },
  { name: '교차로', x: 0, z: 0 },
  { name: '북서 주택가', x: -26, z: -20 },
  { name: '물탱크 탑', x: -34, z: -38 },
  { name: '편의점', x: 26, z: -30 },
  { name: '남동 주택가', x: 26, z: 26 },
  // 9단계: 들어갈 수 있는 건물(출입문 쪽에 이름을 쓴다).
  { name: '약국', x: 33, z: 17 },
  { name: '자재 창고', x: 44, z: -25 },
  { name: '사무실', x: 12, z: -41 },
];

const BUILDINGS = new Set(['house', 'store', 'shed', 'tower', 'shop', 'warehouse', 'office']);

export class MapPainter {
  private readonly base: HTMLCanvasElement;
  private readonly fog: HTMLCanvasElement;

  constructor(private readonly world: World, private readonly lootables: readonly Lootable[], private readonly exp: Expedition) {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = SIZE;
    this.fog = document.createElement('canvas');
    this.fog.width = this.fog.height = SIZE;
    this.paintBase();
    this.refreshFog();
  }

  private paintBase() {
    const g = this.base.getContext('2d')!;
    const px = (v: number) => (v + EXTENT) * PX;
    const rect = (x: number, z: number, w: number, d: number, color: string) => { g.fillStyle = color; g.fillRect(px(x - w / 2), px(z - d / 2), w * PX, d * PX); };
    g.fillStyle = COLORS.forest; g.fillRect(0, 0, SIZE, SIZE);
    const h = this.world.half;
    rect(0, 0, h * 2, h * 2, COLORS.grass);
    // 길을 먼저, 그 위에 흙·주차장·보도
    for (const kind of ['road', 'dirt', 'lot', 'sidewalk'] as const) for (const s of this.world.strips) if (s.kind === kind) rect(s.x, s.z, s.w, s.d, COLORS[kind === 'road' ? 'road' : kind]);
    for (const s of this.world.solids) {
      if (s.kind === 'tree' || s.kind === 'pine') {
        if (Math.abs(s.x) > h || Math.abs(s.z) > h) continue;
        g.fillStyle = COLORS.tree; g.beginPath(); g.arc(px(s.x), px(s.z), Math.max(2, (s.r ?? 0.5) * PX * 2.4), 0, Math.PI * 2); g.fill();
      } else if (s.kind === 'shelter') rect(s.x, s.z, s.w ?? 1, s.d ?? 1, COLORS.shelter);
      else if (BUILDINGS.has(s.kind)) {
        if (s.r !== undefined) { g.fillStyle = COLORS.building; g.beginPath(); g.arc(px(s.x), px(s.z), s.r * PX, 0, Math.PI * 2); g.fill(); }
        else rect(s.x, s.z, s.w ?? 1, s.d ?? 1, COLORS.building);
      } else if (s.kind === 'fence' || s.kind === 'wall') rect(s.x, s.z, Math.max(s.w ?? 0.4, 0.5), Math.max(s.d ?? 0.4, 0.5), COLORS.fence);
      else if (s.kind === 'car' || s.kind === 'van' || s.kind === 'bus') rect(s.x, s.z, s.w ?? 2, s.d ?? 4, COLORS.car);
    }
  }

  /** 밝혀진 칸만 안개를 걷는다(가장자리는 흐리게). */
  refreshFog() {
    const g = this.fog.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, SIZE, SIZE);
    g.fillStyle = COLORS.fog; g.fillRect(0, 0, SIZE, SIZE);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (let row = 0; row < this.exp.cols; row++) for (let col = 0; col < this.exp.cols; col++) {
      if (!this.exp.explored[row * this.exp.cols + col]) continue;
      const c = this.exp.cellBounds(col, row);
      g.beginPath();
      g.arc((c.x + c.size / 2 + EXTENT) * PX, (c.z + c.size / 2 + EXTENT) * PX, c.size * PX * 0.95, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  /**
   * 지도 한 장. center를 가운데 두고 radius(m)까지 보인다. labels면 지명을, 아니면 플레이어 둘레만.
   * size는 CSS 픽셀, ctx의 캔버스는 size × dpr로 잡혀 있어야 한다.
   */
  draw(ctx: CanvasRenderingContext2D, size: number, dpr: number, center: { x: number; z: number }, radius: number, player: { x: number; z: number; facing: number }, labels: boolean, extras: MapExtras = {}) {
    const s = (size / 2 / radius) * dpr, cos = Math.cos(CAMERA.yaw), sin = Math.sin(CAMERA.yaw);
    const mid = (size / 2) * dpr;
    const toScreen = (x: number, z: number) => {
      const dx = x - center.x, dz = z - center.z;
      return { x: mid + s * (dx * cos - dz * sin), y: mid + s * (dx * sin + dz * cos) };
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.fog;
    ctx.fillRect(0, 0, size * dpr, size * dpr);
    // 바닥 그림의 (0,0)은 월드 (−EXTENT, −EXTENT). 돌리고 1/PX배로 줄여 붙인다.
    const o = toScreen(-EXTENT, -EXTENT), k = s / PX;
    ctx.setTransform(k * cos, k * sin, -k * sin, k * cos, o.x, o.y);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, 0, 0);
    // 전체 지도는 못 가 본 땅도 길 윤곽이 희미하게 비치게(길을 잃지 않게), 미니맵은 완전히 가린다.
    ctx.globalAlpha = labels ? 0.86 : 1;
    ctx.drawImage(this.fog, 0, 0);
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 뒤질 곳: 밝혀진 땅에 있는 것만. 남은 곳은 호박색 점, 비운 곳은 회색 테.
    for (const l of this.lootables) {
      if (!this.exp.isExplored(l.x, l.z)) continue;
      const p = toScreen(l.x, l.z), status = this.exp.status(l.id), r = (labels ? 4 : 3) * dpr;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (status === 'empty') { ctx.strokeStyle = COLORS.empty; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
      else { ctx.fillStyle = COLORS.loot; ctx.fill(); ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1 * dpr; ctx.stroke(); }
    }

    // 지은 구조물: 돌려 그린 사각형(지도도 화면처럼 돌아가 있으므로 네 귀퉁이를 옮겨 잇는다).
    for (const st of extras.structures ?? []) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => toScreen(st.x + sx * Math.max(st.w, 0.5) / 2, st.z + sz * Math.max(st.d, 0.5) / 2));
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      if (st.broken) { ctx.strokeStyle = COLORS.wreck; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
      else { ctx.fillStyle = COLORS.structure; ctx.fill(); }
    }

    // 감시탑 위: 살피는 반지름(점선 고리)과 그 안의 좀비(붉은 점). 안개와 상관없이 보인다.
    if (extras.watch) {
      const w = toScreen(extras.watch.x, extras.watch.z);
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.beginPath(); ctx.arc(w.x, w.y, extras.watch.r * s, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(217,164,65,.6)'; ctx.lineWidth = 1.2 * dpr; ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const t of extras.threats ?? []) {
      const q = toScreen(t.x, t.z);
      ctx.beginPath(); ctx.arc(q.x, q.y, (labels ? 4 : 3.2) * dpr, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.threat; ctx.fill();
      ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1 * dpr; ctx.stroke();
    }

    if (labels) {
      ctx.font = `700 ${12 * dpr}px Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const lb of MAP_LABELS) {
        if (!this.exp.isExplored(lb.x, lb.z)) continue;
        const p = toScreen(lb.x, lb.z);
        ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(14,15,13,.85)'; ctx.strokeText(lb.name, p.x, p.y);
        ctx.fillStyle = '#e4e1d6'; ctx.fillText(lb.name, p.x, p.y);
      }
    }

    // 플레이어: 바라보는 쪽을 가리키는 화살촉
    const p = toScreen(player.x, player.z);
    const a = Math.atan2(Math.sin(player.facing) * sin + Math.cos(player.facing) * cos, Math.sin(player.facing) * cos - Math.cos(player.facing) * sin);
    const L = (labels ? 9 : 7) * dpr;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(-L * 0.7, L * 0.62); ctx.lineTo(-L * 0.35, 0); ctx.lineTo(-L * 0.7, -L * 0.62); ctx.closePath();
    ctx.fillStyle = COLORS.player; ctx.fill();
    ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = '#1b1a14'; ctx.stroke();
    ctx.restore();
  }
}

/**
 * 건물 안의 지도(9단계): 들른 방은 밝게, 아직 들르지 않은 방은 어둡게. 벽, 문(열림·닫힘·잠김·부서짐 색),
 * 들른 방의 뒤질 곳, 플레이어. 바깥 지도처럼 카메라 방향으로 돌려 화면과 같은 쪽이 위다.
 */
const DOOR_COLOR = { open: '#8fae7a', broken: '#8fae7a', closed: '#c9a46a', locked: '#d0533b' } as const;

export function drawInterior(ctx: CanvasRenderingContext2D, size: number, dpr: number, it: Interior, exp: Expedition, player: { x: number; z: number; facing: number }, labels: boolean) {
  const b = it.def, radius = Math.max(b.w, b.d) / 2 + (labels ? 2 : 1.2);
  const s = (size / 2 / radius) * dpr, cos = Math.cos(CAMERA.yaw), sin = Math.sin(CAMERA.yaw), mid = (size / 2) * dpr;
  const center = labels ? { x: b.ox, z: b.oz } : { x: player.x, z: player.z };
  const toScreen = (x: number, z: number) => {
    const dx = x - center.x, dz = z - center.z;
    return { x: mid + s * (dx * cos - dz * sin), y: mid + s * (dx * sin + dz * cos) };
  };
  const quad = (x0: number, z0: number, x1: number, z1: number) => {
    const pts = [toScreen(x0, z0), toScreen(x1, z0), toScreen(x1, z1), toScreen(x0, z1)];
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COLORS.fog;
  ctx.fillRect(0, 0, size * dpr, size * dpr);
  for (const r of b.rooms) {
    if (r.zone) continue;
    ctx.fillStyle = it.seen.has(r.id) ? '#4a4b44' : '#24251f';
    for (const [x0, z0, x1, z1] of r.rects) { quad(b.ox + x0, b.oz + z0, b.ox + x1, b.oz + z1); ctx.fill(); }
  }
  ctx.fillStyle = '#b9b4a6';
  for (const w of b.walls) {
    const horizontal = w.z0 === w.z1;
    for (const [a0, a1] of wallSpans(w)) {
      if (horizontal) quad(b.ox + a0, b.oz + w.z0 - WALL.t, b.ox + a1, b.oz + w.z0 + WALL.t);
      else quad(b.ox + w.x0 - WALL.t, b.oz + a0, b.ox + w.x0 + WALL.t, b.oz + a1);
      ctx.fill();
    }
  }
  for (const d of it.doors.values()) {
    const x = b.ox + d.def.x, z = b.oz + d.def.z, hw = d.def.w / 2, t = WALL.t * 1.4;
    ctx.fillStyle = DOOR_COLOR[d.state];
    if (d.def.axis === 'x') quad(x - hw, z - t, x + hw, z + t); else quad(x - t, z - hw, x + t, z + hw);
    ctx.fill();
  }
  for (const l of b.loot) {
    const r = roomAt(b, l.x, l.z, false);
    if (!r || !it.seen.has(r.id)) continue;
    const p = toScreen(l.x, l.z), status = exp.status(l.id), rr = (labels ? 4 : 3) * dpr;
    ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    if (status === 'empty') { ctx.strokeStyle = COLORS.empty; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
    else { ctx.fillStyle = COLORS.loot; ctx.fill(); ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1 * dpr; ctx.stroke(); }
  }
  if (labels) {
    ctx.font = `700 ${12 * dpr}px Pretendard, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const r of b.rooms) {
      if (r.zone || !it.seen.has(r.id)) continue;
      const [x0, z0, x1, z1] = r.rects[0], p = toScreen(b.ox + (x0 + x1) / 2, b.oz + (z0 + z1) / 2);
      ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(14,15,13,.85)'; ctx.strokeText(r.name, p.x, p.y);
      ctx.fillStyle = '#e4e1d6'; ctx.fillText(r.name, p.x, p.y);
    }
  }
  const p = toScreen(player.x, player.z);
  const a = Math.atan2(Math.sin(player.facing) * sin + Math.cos(player.facing) * cos, Math.sin(player.facing) * cos - Math.cos(player.facing) * sin);
  const L = (labels ? 9 : 7) * dpr;
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(-L * 0.7, L * 0.62); ctx.lineTo(-L * 0.35, 0); ctx.lineTo(-L * 0.7, -L * 0.62); ctx.closePath();
  ctx.fillStyle = COLORS.player; ctx.fill();
  ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = '#1b1a14'; ctx.stroke();
  ctx.restore();
}
