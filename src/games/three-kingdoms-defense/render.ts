import { COLS, ENEMIES, FACTIONS, FIELD_END, ROWS, UNIT_BY_ID, type Role } from './data';
import { gridIndex, type Analysis, type Enemy, type RunState, type Unit } from './engine';

/** 화면 좌표계. 타일 단위 x(0=성벽 안쪽 격자 시작)와 레인 r을 픽셀로 바꾼다. */
/** tile은 격자 한 칸의 너비, ft는 들판 한 칸의 너비. 좁은 화면에서는 들판을 줄여 격자를 누를 만큼 키운다. */
export interface View { w: number; h: number; tile: number; ft: number; lh: number; left: number; top: number; wall: number }

const MIN_CELL = 46;
const FIELD = FIELD_END - COLS;

export function viewOf(w: number, h: number): View {
  const wallTiles = 0.9;
  const span = wallTiles + COLS + FIELD + 0.2;
  let tile = Math.min(w / span, h / (ROWS + 0.5));
  let ft = tile;
  if (tile < MIN_CELL) {
    tile = Math.min(h / (ROWS + 0.5), MIN_CELL * 1.25, w / (wallTiles + COLS + FIELD * 0.35 + 0.2));
    ft = (w - tile * (wallTiles + COLS + 0.2)) / FIELD;
  }
  // 넓은 화면에서는 레인을 세로로 늘려 빈 풀밭 대신 전장이 화면을 채우게 한다.
  const lh = Math.min(h / (ROWS + 0.6), tile * 1.7);
  const used = tile * (wallTiles + COLS) + ft * FIELD;
  const wall = tile * wallTiles;
  return { w, h, tile, ft, lh, left: (w - used) / 2 + wall, top: (h - lh * ROWS) / 2, wall };
}

const px = (v: View, x: number) => v.left + (x <= COLS ? x * v.tile : COLS * v.tile + (x - COLS) * v.ft);
const py = (v: View, lane: number) => v.top + (lane + 0.5) * v.lh;

export function cellAt(v: View, x: number, y: number): { r: number; c: number } | null {
  const c = Math.floor((x - v.left) / v.tile);
  const r = Math.floor((y - v.top) / v.lh);
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? { r, c } : null;
}

const SKIN = '#f1c9a0';
const INK = '#2b2118';

function ground(ctx: CanvasRenderingContext2D, v: View) {
  ctx.fillStyle = '#4e6a3a';
  ctx.fillRect(0, 0, v.w, v.h);
  for (let r = 0; r < ROWS; r++) {
    // 레인은 다져진 흙길, 격자 쪽은 진영 바닥.
    ctx.fillStyle = r % 2 ? '#8b7550' : '#937c56';
    ctx.fillRect(px(v, COLS), v.top + r * v.lh + v.lh * 0.08, (FIELD + 1) * v.ft, v.lh * 0.84);
  }
  ctx.fillStyle = '#5d4a33';
  ctx.fillRect(px(v, 0), v.top, COLS * v.tile, ROWS * v.lh);
  // 성벽
  ctx.fillStyle = '#6f6a62';
  ctx.fillRect(v.left - v.wall, v.top - v.tile * 0.25, v.wall, ROWS * v.lh + v.tile * 0.5);
  ctx.fillStyle = '#58534c';
  for (let i = 0; i < ROWS * 2 + 1; i++) ctx.fillRect(v.left - v.wall, v.top - v.tile * 0.25 + i * v.lh * 0.5, v.wall, 2);
  ctx.fillStyle = '#a3262a';
  ctx.fillRect(v.left - v.wall * 0.62, v.top + v.lh * 0.2, v.wall * 0.3, v.lh * 1.1);
  ctx.fillRect(v.left - v.wall * 0.62, v.top + v.lh * 2.7, v.wall * 0.3, v.lh * 1.1);
  // 방책: 이 선을 넘으면 성이 다친다.
  ctx.fillStyle = '#6b4a2a';
  for (let y = v.top; y < v.top + ROWS * v.lh; y += v.tile * 0.22) {
    ctx.beginPath();
    ctx.moveTo(px(v, COLS) - 2, y + v.tile * 0.2);
    ctx.lineTo(px(v, COLS) + v.tile * 0.18, y + v.tile * 0.1);
    ctx.lineTo(px(v, COLS) - 2, y);
    ctx.fill();
  }
}

function cells(ctx: CanvasRenderingContext2D, v: View, plan: boolean, selected: { r: number; c: number } | null) {
  ctx.lineWidth = 1;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = px(v, c), y = v.top + r * v.lh;
    ctx.strokeStyle = plan ? '#e2b04a40' : '#00000025';
    ctx.strokeRect(x + 3, y + 3, v.tile - 6, v.lh - 6);
    if (selected && selected.r === r && selected.c === c) {
      ctx.strokeStyle = '#f5d47a';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 3, y + 3, v.tile - 6, v.lh - 6);
      ctx.lineWidth = 1;
    }
  }
}

/** 진형은 금빛 붓선으로 잇는다. 이 게임에서 가장 눈에 띄어야 하는 표시다. */
function formations(ctx: CanvasRenderingContext2D, v: View, a: Analysis, t: number) {
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [px(v, c + 0.5), py(v, r)] as const);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#f2c14e';
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 3);
    ctx.lineWidth = v.tile * 0.16;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (f.id === 'fish') ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

/** 진형 이름표는 장수 위에 덮이지 않게, 장수를 그린 뒤 첫 칸 아래쪽에 붙인다. */
function formationLabels(ctx: CanvasRenderingContext2D, v: View, a: Analysis) {
  for (const f of a.formations) {
    const [r, c] = f.cells[0];
    const lx = px(v, c + 0.5), ly = py(v, r) + v.lh * 0.5 - v.tile * 0.14;
    ctx.save();
    ctx.fillStyle = '#2b2118d0';
    ctx.font = `700 ${Math.round(v.tile * 0.2)}px Batang, serif`;
    const label = f.name;
    const w = ctx.measureText(label).width + 10;
    ctx.fillRect(lx - w / 2, ly - v.tile * 0.13, w, v.tile * 0.26);
    ctx.fillStyle = '#f2c14e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, lx, ly);
    ctx.restore();
  }
}

function weapon(ctx: CanvasRenderingContext2D, role: Role, s: number, lunge: number) {
  ctx.lineCap = 'round';
  if (role === 'spear') {
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.25); ctx.lineTo(s * (0.55 + lunge), -s * 0.2); ctx.stroke();
    ctx.fillStyle = '#d9dde3';
    ctx.beginPath(); ctx.moveTo(s * (0.55 + lunge), -s * 0.28); ctx.lineTo(s * (0.72 + lunge), -s * 0.25); ctx.lineTo(s * (0.56 + lunge), -s * 0.12); ctx.fill();
  } else if (role === 'cavalry') {
    ctx.strokeStyle = '#c9cfd6'; ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.05, s * 0.38, -1.4 + lunge * 2, -0.2 + lunge * 2); ctx.stroke();
  } else if (role === 'archer') {
    ctx.strokeStyle = '#7a4a24'; ctx.lineWidth = s * 0.06;
    ctx.beginPath(); ctx.arc(s * 0.22, 0, s * 0.3, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#e8e0cc'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(s * 0.22 + s * 0.3 * Math.cos(-1.2) - lunge * s, s * 0.3 * Math.sin(-1.2)); ctx.lineTo(s * 0.22 + s * 0.3 * Math.cos(1.2) - lunge * s, s * 0.3 * Math.sin(1.2)); ctx.stroke();
  } else {
    // 깃털 부채
    ctx.fillStyle = '#efe7d3';
    ctx.beginPath(); ctx.moveTo(s * 0.15, s * 0.1); ctx.arc(s * 0.15, s * 0.1, s * 0.32, -1.3 - lunge, -0.3 - lunge); ctx.fill();
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, v: View, unit: Unit, x: number, y: number, t: number, lastShot: number, dim = false) {
  const def = UNIT_BY_ID[unit.id];
  const s = Math.min(v.tile, v.lh) * (0.86 + unit.star * 0.05);
  const color = FACTIONS[def.faction].color;
  const since = t - lastShot;
  const lunge = since >= 0 && since < 0.18 ? Math.sin((since / 0.18) * Math.PI) * 0.18 : 0;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2 + unit.uid) * s * 0.015);
  if (dim) ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#0000002e';
  ctx.beginPath(); ctx.ellipse(0, s * 0.42, s * 0.36, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  if (def.role === 'cavalry') {
    ctx.fillStyle = '#6e4628';
    ctx.beginPath(); ctx.ellipse(0, s * 0.22, s * 0.38, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.36, s * 0.04, s * 0.1, s * 0.16, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-s * 0.28, s * 0.3, s * 0.07, s * 0.14); ctx.fillRect(s * 0.18, s * 0.3, s * 0.07, s * 0.14);
  }
  const lift = def.role === 'cavalry' ? -s * 0.14 : 0;
  ctx.translate(0, lift);
  // 등 깃발
  ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.15); ctx.lineTo(-s * 0.2, -s * 0.62); ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(-s * 0.2 - s * 0.24, -s * 0.62, s * 0.24, s * 0.3);
  // 몸통
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-s * 0.2, -s * 0.05, s * 0.4, s * 0.4, s * 0.1); ctx.fill();
  ctx.fillStyle = '#00000030';
  ctx.fillRect(-s * 0.2, s * 0.14, s * 0.4, s * 0.05);
  // 머리
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(s * 0.04, -s * 0.23, s * 0.04, s * 0.06);
  ctx.fillRect(s * 0.12, -s * 0.23, s * 0.04, s * 0.06);
  // 투구·관
  if (def.role === 'strategist') {
    ctx.fillStyle = '#2b2b33';
    ctx.fillRect(-s * 0.12, -s * 0.46, s * 0.24, s * 0.12);
  } else {
    ctx.fillStyle = '#6d7480';
    ctx.beginPath(); ctx.arc(0, -s * 0.24, s * 0.21, Math.PI, 0); ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(-s * 0.03, -s * 0.52, s * 0.06, s * 0.1);
  }
  weapon(ctx, def.role, s, lunge);
  ctx.restore();

  // ★
  ctx.fillStyle = '#f5d47a';
  ctx.font = `${Math.round(v.tile * 0.17)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★'.repeat(unit.star), x, y - v.tile * 0.43 + lift);
}

function drawEnemy(ctx: CanvasRenderingContext2D, v: View, e: Enemy, t: number) {
  const info = ENEMIES[e.kind];
  const x = px(v, e.x), y = py(v, e.lane);
  const big = info.boss ? 1.5 : e.kind === 'brute' ? 1.15 : 1;
  const s = Math.min(v.tile, v.lh) * 0.8 * big;
  const step = Math.sin(t * 9 + e.eid) * s * 0.04;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0000002e';
  ctx.beginPath(); ctx.ellipse(0, s * 0.42, s * 0.32, s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  if (e.kind === 'rider') {
    ctx.fillStyle = '#4b3a2a';
    ctx.beginPath(); ctx.ellipse(0, s * 0.22, s * 0.36, s * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-s * 0.34, s * 0.04, s * 0.1, s * 0.15, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -s * 0.14);
  }
  ctx.translate(0, step);
  const robe = info.boss ? '#d8b23a' : e.kind === 'brute' ? '#6a5136' : '#8a6a44';
  ctx.fillStyle = robe;
  ctx.beginPath(); ctx.roundRect(-s * 0.2, -s * 0.05, s * 0.4, s * 0.42, s * 0.08); ctx.fill();
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(-s * 0.1, -s * 0.22, s * 0.04, s * 0.05);
  ctx.fillRect(-s * 0.02, -s * 0.22, s * 0.04, s * 0.05);
  // 누런 두건
  ctx.fillStyle = '#f0c419';
  ctx.fillRect(-s * 0.2, -s * 0.36, s * 0.4, s * 0.08);
  ctx.fillRect(s * 0.16, -s * 0.36, s * 0.14, s * 0.05);
  if (info.boss) {
    ctx.fillStyle = '#7a1f1f';
    ctx.fillRect(-s * 0.14, -s * 0.5, s * 0.28, s * 0.12);
  }
  ctx.strokeStyle = '#5a4630'; ctx.lineWidth = s * 0.06;
  ctx.beginPath(); ctx.moveTo(-s * 0.15, s * 0.1); ctx.lineTo(-s * 0.45, -s * 0.15); ctx.stroke();
  if (t - e.hitAt < 0.08) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffffff60';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (e.hp < e.maxHp || info.boss) {
    const w = s * 0.7, h = info.boss ? 6 : 4;
    ctx.fillStyle = '#000000a0';
    ctx.fillRect(x - w / 2, y - s * 0.72, w, h);
    ctx.fillStyle = info.boss ? '#e0483d' : '#e8c24a';
    ctx.fillRect(x - w / 2, y - s * 0.72, w * Math.max(0, e.hp / e.maxHp), h);
  }
}

const SHOT_COLOR: Record<Role, string> = { spear: '#f4f1e8', cavalry: '#ffd98a', archer: '#efe3c2', strategist: '#c9a6ff' };

export interface DrawInput {
  state: RunState;
  analysis: Analysis;
  /** 대기 중일 때도 움직이도록 렌더 시각을 따로 받는다. */
  t: number;
  selected: { r: number; c: number } | null;
  calm: boolean;
}

export function draw(ctx: CanvasRenderingContext2D, v: View, input: DrawInput) {
  const { state: s, analysis, t, selected, calm } = input;
  const plan = s.phase === 'plan';
  const battleT = s.time;
  ground(ctx, v);
  cells(ctx, v, plan, selected);
  formations(ctx, v, analysis, calm ? 0 : t);

  const lastShot = new Map<string, number>();
  for (const f of s.fx) if (f.kind === 'shot') lastShot.set(`${f.r}:${f.c}`, f.at);

  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) drawUnit(ctx, v, unit, px(v, c + 0.5), py(v, r) + v.tile * 0.05, calm ? 0 : t, plan ? -9 : battleT - (lastShot.get(`${r}:${c}`) ?? -9));
  }
  formationLabels(ctx, v, analysis);
  for (const e of [...s.enemies].sort((a, b) => a.lane - b.lane)) drawEnemy(ctx, v, e, calm ? 0 : battleT);

  for (const f of s.fx) {
    const age = battleT - f.at;
    if (f.kind === 'shot' && age < 0.22) {
      const fromX = px(v, f.c + 0.75), fromY = py(v, f.r);
      const toX = px(v, f.x), toY = py(v, f.lane);
      ctx.globalAlpha = 1 - age / 0.22;
      ctx.strokeStyle = f.crit ? '#ff7a59' : SHOT_COLOR[f.role];
      ctx.lineWidth = f.role === 'strategist' ? 3 : f.crit ? 3 : 2;
      ctx.beginPath();
      if (f.role === 'archer' || f.role === 'strategist') {
        const k = Math.min(1, age / 0.12);
        ctx.moveTo(fromX + (toX - fromX) * Math.max(0, k - 0.3), fromY + (toY - fromY) * Math.max(0, k - 0.3));
        ctx.lineTo(fromX + (toX - fromX) * k, fromY + (toY - fromY) * k);
      } else {
        ctx.arc(toX, toY, v.tile * 0.28, -0.9, 0.9);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.kind === 'fire' && age < 0.9) {
      ctx.globalAlpha = (1 - age / 0.9) * 0.55;
      ctx.fillStyle = '#ff6a1f';
      ctx.fillRect(px(v, COLS), v.top, (FIELD + 1) * v.ft, ROWS * v.lh);
      ctx.globalAlpha = 1;
    } else if (f.kind === 'text' && age < 0.9) {
      ctx.globalAlpha = 1 - age / 0.9;
      ctx.fillStyle = f.tone === 'leak' ? '#ff5a4a' : f.tone === 'crit' ? '#ff9a6a' : '#ffd760';
      ctx.font = `800 ${Math.round(v.tile * 0.26)}px Pretendard, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(f.text, px(v, f.x), py(v, f.lane) - v.tile * 0.4 - age * v.tile * 0.5);
      ctx.globalAlpha = 1;
    }
  }
}

/** 대기열·상점 카드에 그리는 작은 초상. 같은 그림을 쓰려고 캔버스 하나에 그린다. */
export function drawPortrait(canvas: HTMLCanvasElement, unit: Unit) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = canvas.clientWidth || 48;
  if (canvas.width !== Math.round(size * dpr)) { canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr); }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const v: View = { w: size, h: size, tile: size * 0.95, ft: size * 0.95, lh: size * 0.95, left: 0, top: 0, wall: 0 };
  drawUnit(ctx, v, { ...unit, star: unit.star }, size / 2, size * 0.58, 0, -9);
}
