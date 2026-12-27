import { CAMERA } from './config';
import type { Expedition } from './explore';
import type { Interior } from './indoor';
import { roomAt, WALL, wallSpans } from './interiors';
import type { Lootable } from './loot';
import { DISTRICTS, type DistrictId } from './districts';
import { REGIONS, WORLD_HALF, type RegionId } from './regions';
import { EXTRA_LABELS } from './regionWorld';
import { DISTRICT_LABELS } from './districtWorld';
import { placeLabels, type MapLabel } from './mapLabels';
import type { World } from './world';
import { L } from './lang';

/**
 * 미니맵과 전체 지도(캔버스 2D). 화면과 같은 방향으로 돌려 그린다: 지도 위쪽 = 화면 위쪽(북서쪽).
 * 그래서 W를 누르면 지도에서도 위로 간다.
 *
 * 움직이지 않는 땅·건물은 한 번만 바닥 그림(base)으로 그려 두고, 안개(fog)는 밝혀진 땅이 늘 때만
 * 다시 그린다. 매 프레임은 그 둘을 돌려 붙이고 표식과 플레이어 화살표만 그린다.
 */

const PX = 3;
/** 바닥 그림이 덮는 범위(10단계: ±150m 월드와 테두리 숲). */
const EXTENT = WORLD_HALF + 12;
const SIZE = EXTENT * 2 * PX;

const COLORS = {
  // 41단계: 길을 땅보다 밝게 한다. 어두운 길은 안개에 덮이면 땅과 구별되지 않아, 못 가 본 곳의 길이 보이지 않았다.
  forest: '#22261d',
  grass: '#383e2d',
  dirt: '#534b3a',
  road: '#77736a',
  lot: '#565650',
  sidewalk: '#4c4d45',
  building: '#b3ab98',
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
  /** 11단계: 찾은 차(푸른 회색), 타고 있는 차의 테두리. */
  vehicle: '#7fa6b5',
  vehicleMine: '#f1ede0',
};

/** 지도에 함께 그릴 것(6단계): 지은 구조물, 감시탑 위에서 본 좀비와 살피는 반지름. */
export interface MapExtras {
  structures?: readonly { x: number; z: number; w: number; d: number; broken: boolean }[];
  threats?: readonly { x: number; z: number }[];
  watch?: { x: number; z: number; r: number } | null;
  /** 들른 지역(10단계): 전체 지도에서 지역 이름 옆에 표시한다. */
  regions?: ReadonlySet<RegionId>;
  /** 들른 구역(14단계). */
  districts?: ReadonlySet<DistrictId>;
  /** 정리한 건물(16단계): 출입문 자리에 "안전"을 쓴다. */
  safe?: readonly { x: number; z: number }[];
  /** 29단계: 아직 열지 않은 보급 상자(떨어지는 중이면 falling). 지도 밖이면 가장자리에 붙인다. */
  supply?: { x: number; z: number; falling: boolean } | null;
  /** 36단계: 아직 쓰러뜨리지 않은 우두머리의 자리(붉은 해골). */
  bosses?: readonly { x: number; z: number }[];
  /** 37단계: 구조를 부를 무전기, 또는 내려앉은 헬기. 지도 밖이면 가장자리에 붙인다. */
  rescue?: { x: number; z: number; heli: boolean } | null;
  /** 28단계: 지도에 찍은 목적지. 지도 밖이면 가장자리에 붙인다. */
  mark?: { x: number; z: number } | null;
  /** 11단계: 밝혀진 땅의 차와 타고 있는 차(vehicles.mapCars). 차체 크기로 돌려 그린다. */
  cars?: readonly { x: number; z: number; heading: number; length: number; width: number; mine: boolean }[];
}

/** 위험도 색(10단계): 낮음 → 매우 높음. 지역 이름 옆 작은 막대와 지도 목록이 같이 쓴다. */
/** 구조 신호의 표시 색(37단계). */
const RESCUE_COLOR = '#7cc489';
/** 정리한 건물의 표시 색. */
const SAFE_COLOR = '#9db86f';
export const RISK_COLOR = ['#8fae7a', '#c9b45a', '#d9a441', '#d0763b', '#d0533b'] as const;

/** 우두머리의 표시 색(36단계). */
const BOSS_COLOR = '#b8322a';
/** 보급 상자의 표시 색(29단계). 낙하산 천과 연기의 주황. */
export const SUPPLY_COLOR = '#e07f45';

/** 그리는 함수 안에서는 L이 화살표 길이의 이름이라, 거기서 쓰는 문구는 여기서 만들어 둔다. */
const SHELTER_LABEL = L('쉘터', 'Shelter');
const SAFE_LABEL = L('안전', 'Safe');

/** 지도에 쓰는 지명과 자리(구역 가운데, 겹치는 큰 구역은 빼고). */
export const MAP_LABELS: { name: string; x: number; z: number }[] = [
  { name: SHELTER_LABEL, x: -27, z: 27 },
  { name: L('교차로', 'Crossroads'), x: 0, z: 0 },
  { name: L('북서 주택가', 'Northwest houses'), x: -26, z: -20 },
  { name: L('물탱크 탑', 'Water tower'), x: -34, z: -38 },
  { name: L('편의점', 'Convenience store'), x: 26, z: -30 },
  { name: L('남동 주택가', 'Southeast houses'), x: 26, z: 26 },
  // 9단계: 들어갈 수 있는 건물(출입문 쪽에 이름을 쓴다).
  { name: L('약국', 'Pharmacy'), x: 33, z: 17 },
  { name: L('자재 창고', 'Supply warehouse'), x: 44, z: -25 },
  { name: L('사무실', 'Office'), x: 12, z: -41 },
];

const BUILDINGS = new Set(['house', 'store', 'shed', 'tower', 'shop', 'warehouse', 'office', 'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'booth', 'container', 'tank', 'generator',
  // 14단계 구역: 헛간, 풍차(지도에서는 철골 탑 자리), 물류 창고, 크레인, 사일로, 화차, 고가, 교회, 불탄 집, 학교, 정류장, 통신탑, 추락한 헬기
  'barn', 'windmill', 'depot', 'crane', 'silo', 'boxcar', 'overpass', 'church', 'steeple', 'ruin', 'school', 'busstop', 'radiotower', 'heli', 'helitail']);
const VEHICLES = new Set(['car', 'van', 'bus', 'truck']);

/** 목적지 표시의 색(나침반과 같다). */
export const MARK_COLOR = '#ffd154';

/** 지도에서 누른 곳(0~1, 왼쪽 위에서)의 세상 좌표. draw의 toScreen을 거꾸로 푼 것이다. */
export function mapPoint(u: number, v: number, center: { x: number; z: number }, radius: number): { x: number; z: number } {
  const a = (u * 2 - 1) * radius, b = (v * 2 - 1) * radius, cos = Math.cos(CAMERA.yaw), sin = Math.sin(CAMERA.yaw);
  return { x: center.x + a * cos + b * sin, z: center.z - a * sin + b * cos };
}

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
      else if (VEHICLES.has(s.kind)) rect(s.x, s.z, s.w ?? 2, s.d ?? 4, COLORS.car);
    }
    // 지역 둘레(10단계): 옅은 점선 테두리(안개가 걷힌 곳에서만 보인다).
    g.setLineDash([PX * 2, PX * 2]);
    g.strokeStyle = 'rgba(217,164,65,.35)'; g.lineWidth = 1.5;
    for (const r of REGIONS) g.strokeRect(px(r.x - r.w / 2), px(r.z - r.d / 2), r.w * PX, r.d * PX);
    // 구역 둘레(14단계): 지역보다 옅고 성긴 점선.
    g.setLineDash([PX * 1, PX * 3]);
    g.strokeStyle = 'rgba(228,225,214,.22)'; g.lineWidth = 1;
    for (const d of DISTRICTS) g.strokeRect(px(d.x - d.w / 2), px(d.z - d.d / 2), d.w * PX, d.d * PX);
    g.setLineDash([]);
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
    ctx.globalAlpha = labels ? 0.7 : 1;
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

    // 차(11단계): 차체를 바라보는 쪽으로 돌려 그린다. 조금 키우고, 휴대폰 전체 지도처럼 1m가 1픽셀도 안 될 때도 알아보게
    // 화면에서 가장 작은 크기(길이 12·폭 7 CSS 픽셀)를 둔다. 타고 있는 차는 위에 그리는 플레이어 화살촉보다 크게 해서
    // 화살촉 둘레로 차와 밝은 테가 보이게 한다.
    for (const c of extras.cars ?? []) {
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const minL = c.mine ? (labels ? 12 : 10) : 6, minW = c.mine ? (labels ? 8 : 6.5) : 3.5;
      const hl = Math.max((c.length / 2) * 1.4, (minL * dpr) / s), hw = Math.max((c.width / 2) * 1.4, (minW * dpr) / s);
      const pts = [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([a, b]) => toScreen(c.x + fx * a + fz * b, c.z + fz * a - fx * b));
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = COLORS.vehicle; ctx.fill();
      ctx.strokeStyle = c.mine ? COLORS.vehicleMine : '#1b1a14'; ctx.lineWidth = (c.mine ? 2 : 1) * dpr; ctx.stroke();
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
      const text = (name: string, x: number, y: number, color: string) => {
        ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(14,15,13,.85)'; ctx.strokeText(name, x, y);
        ctx.fillStyle = color; ctx.fillText(name, x, y);
      };
      for (const b of extras.safe ?? []) { const q = toScreen(b.x, b.z); text(SAFE_LABEL, q.x, q.y + 13 * dpr, SAFE_COLOR); }
      // 지역(10단계): 안개와 상관없이 이름과 위험도(작은 막대 다섯)를 쓴다. 가 본 지역은 밝게, 아직이면 흐리게.
      // 14단계 구역도 같은 모양이고, 글씨가 조금 작고 옅다(지역보다 넓은 땅의 이름).
      const named = [
        ...REGIONS.map(r => ({ name: r.name, label: r.label, risk: r.risk, seen: extras.regions?.has(r.id) ?? false, size: 13 })),
        ...DISTRICTS.map(d => ({ name: d.name, label: d.label, risk: d.risk, seen: extras.districts?.has(d.id) ?? false, size: 12 })),
      ];
      // 큰 창에서는 글씨도 조금 키운다.
      const k1 = dpr * Math.max(1, Math.min(1.3, size / 520));
      // 41단계: 이름끼리 겹치거나 지도 끝에서 잘리지 않게 자리를 잡는다. 지역이 먼저다. 전체 보기에서는 작은 곳 이름은 쉘터만 쓴다.
      const small = [...MAP_LABELS, ...EXTRA_LABELS, ...DISTRICT_LABELS].filter(lb => this.exp.isExplored(lb.x, lb.z) && (radius < 100 || lb.name === SHELTER_LABEL));
      const measure = (name: string, font: string, at: { x: number; z: number }, down: number, must: boolean): MapLabel => {
        ctx.font = font;
        return { ...toScreen(at.x, at.z), w: ctx.measureText(name).width + 4 * dpr, up: 7 * k1, down: down * k1, must };
      };
      const fontOf = (px: number, weight: number) => `${weight} ${px * k1}px Pretendard, system-ui, sans-serif`;
      // 우두머리 표시도 자리를 차지한다(이름을 덮지 않게).
      const taken = (extras.bosses ?? []).map(b => ({ ...toScreen(b.x, b.z), w: 16 * dpr, up: 8 * dpr, down: 8 * dpr, must: true }));
      const spots = placeLabels([...taken, ...named.map(r => measure(r.name, fontOf(r.size, 800), r.label, 14, true)), ...small.map(lb => measure(lb.name, fontOf(12, 700), lb, 7, false))], size * dpr, 2 * dpr).slice(taken.length);
      small.forEach((lb, i) => { const p = spots[named.length + i]; if (p) { ctx.font = fontOf(12, 700); text(lb.name, p.x, p.y, '#e4e1d6'); } });
      for (const [i, r] of named.entries()) {
        const p = spots[i], seen = r.seen;
        if (!p) continue;
        ctx.font = fontOf(r.size, 800);
        text(r.name, p.x, p.y, seen ? '#f1ede0' : 'rgba(228,225,214,.78)');
        const bw = 5 * k1, gap = 2 * k1, y = p.y + 11 * k1, x0 = p.x - (5 * bw + 4 * gap) / 2;
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i < r.risk ? RISK_COLOR[r.risk - 1] : 'rgba(228,225,214,.18)';
          ctx.fillRect(x0 + i * (bw + gap), y, bw, 3 * k1);
        }
      }
    }

    // 우두머리(36단계): 붉은 바탕의 해골.
    for (const b of extras.bosses ?? []) {
      const q = toScreen(b.x, b.z), r = (labels ? 7.5 : 6) * dpr;
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fillStyle = BOSS_COLOR; ctx.fill();
      ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1.2 * dpr; ctx.stroke();
      ctx.fillStyle = '#f1ede0';
      ctx.beginPath(); ctx.arc(q.x, q.y - r * 0.12, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(q.x - r * 0.3, q.y + r * 0.25, r * 0.6, r * 0.4);
      ctx.fillStyle = '#1b1a14';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(q.x + s * r * 0.23, q.y - r * 0.08, r * 0.15, 0, Math.PI * 2); ctx.fill(); }
    }

    if (extras.supply) {
      const q = toScreen(extras.supply.x, extras.supply.z), full = size * dpr, r = (labels ? 6.5 : 5) * dpr, pad = r * 2;
      const sx = Math.max(pad, Math.min(full - pad, q.x)), sy = Math.max(pad + r * 0.4, Math.min(full - pad, q.y));
      ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1.2 * dpr;
      // 낙하산(반원)과 줄, 상자
      ctx.beginPath(); ctx.arc(sx, sy - r * 0.35, r * 1.15, Math.PI, 0); ctx.closePath(); ctx.fillStyle = extras.supply.falling ? '#efe7d2' : SUPPLY_COLOR; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(sx - r * 0.6, sy + r * 0.05, r * 1.2, r * 0.95); ctx.fillStyle = SUPPLY_COLOR; ctx.fill(); ctx.stroke();
    }

    // 구조 신호(37단계): 초록 바탕에 무전기는 물결, 헬기는 H.
    if (extras.rescue) {
      const q = toScreen(extras.rescue.x, extras.rescue.z), full = size * dpr, r = (labels ? 7.5 : 6) * dpr, pad = r * 1.5;
      const sx = Math.max(pad, Math.min(full - pad, q.x)), sy = Math.max(pad, Math.min(full - pad, q.y));
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fillStyle = RESCUE_COLOR; ctx.fill();
      ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1.2 * dpr; ctx.stroke();
      ctx.lineWidth = 1.5 * dpr; ctx.beginPath();
      if (extras.rescue.heli) { for (const s of [-1, 1]) { ctx.moveTo(sx + s * r * 0.38, sy - r * 0.5); ctx.lineTo(sx + s * r * 0.38, sy + r * 0.5); } ctx.moveTo(sx - r * 0.38, sy); ctx.lineTo(sx + r * 0.38, sy); }
      else for (const k of [0.32, 0.64]) for (const s of [0, Math.PI]) { ctx.moveTo(sx + Math.cos(s - 0.8) * r * k, sy + Math.sin(s - 0.8) * r * k); ctx.arc(sx, sy, r * k, s - 0.8, s + 0.8); }
      ctx.stroke();
    }

    if (extras.mark) {
      const q = toScreen(extras.mark.x, extras.mark.z), me = toScreen(player.x, player.z), full = size * dpr, pad = 8 * dpr, r = (labels ? 7 : 5) * dpr;
      const mx = Math.max(pad, Math.min(full - pad, q.x)), my = Math.max(pad + r * 1.8, Math.min(full - pad, q.y));
      ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(mx, my);
      ctx.setLineDash([5 * dpr, 4 * dpr]); ctx.strokeStyle = 'rgba(255,209,84,.6)'; ctx.lineWidth = 1.4 * dpr; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - r * 0.75, my - r * 1.3); ctx.arc(mx, my - r * 1.75, r * 0.88, Math.PI * 0.82, Math.PI * 0.18); ctx.closePath();
      ctx.fillStyle = MARK_COLOR; ctx.fill(); ctx.strokeStyle = '#1b1a14'; ctx.lineWidth = 1.2 * dpr; ctx.stroke();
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
