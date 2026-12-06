import { COLS, ENEMIES, FACTIONS, FIELD_END, ROWS, UNIT_BY_ID, type EnemyKind, type Role } from './data';
import { gridIndex, type Analysis, type Enemy, type RunState, type Unit } from './engine';
import { LOOKS, SKIN, type Look } from './looks';

/** tile은 격자 한 칸의 너비, ft는 들판 한 칸의 너비. 좁은 화면에서는 들판을 줄여 격자를 누를 만큼 키운다. */
export interface View { w: number; h: number; tile: number; ft: number; lh: number; left: number; top: number; wall: number }

const MIN_CELL = 46;
const FIELD = FIELD_END - COLS;
const INK = '#1b1512';
const SERIF = "'Nanum Myeongjo', Batang, 'Songti SC', serif";

export function viewOf(w: number, h: number): View {
  const wallTiles = 1.1;
  const span = wallTiles + COLS + FIELD + 0.2;
  let tile = Math.min(w / span, h / (ROWS + 0.7));
  let ft = tile;
  if (tile < MIN_CELL) {
    tile = Math.min(h / (ROWS + 0.7), MIN_CELL * 1.25, w / (wallTiles + COLS + FIELD * 0.35 + 0.2));
    ft = (w - tile * (wallTiles + COLS + 0.2)) / FIELD;
  }
  // 넓은 화면에서는 레인을 세로로 늘려 빈 풀밭 대신 전장이 화면을 채우게 한다.
  const lh = Math.min(h / (ROWS + 0.8), tile * 1.6);
  const used = tile * (wallTiles + COLS) + ft * FIELD;
  const wall = tile * wallTiles;
  return { w, h, tile, ft, lh, left: (w - used) / 2 + wall, top: (h - lh * ROWS) / 2 + lh * 0.06, wall };
}

const px = (v: View, x: number) => v.left + (x <= COLS ? x * v.tile : COLS * v.tile + (x - COLS) * v.ft);
const py = (v: View, lane: number) => v.top + (lane + 0.5) * v.lh;

export function cellAt(v: View, x: number, y: number): { r: number; c: number } | null {
  const c = Math.floor((x - v.left) / v.tile);
  const r = Math.floor((y - v.top) / v.lh);
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? { r, c } : null;
}

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount > 0 ? (255 - c) * amount : c * amount))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ───────────────────────── 배경: 크기가 바뀔 때만 다시 그린다 ─────────────────────────

let bg: { key: string; canvas: HTMLCanvasElement } | null = null;

function pine(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, tone: string) {
  ctx.fillStyle = '#3a2a1c';
  ctx.fillRect(x - h * 0.03, y - h * 0.18, h * 0.06, h * 0.2);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.42 - i * 0.1), top = y - h * (0.35 + i * 0.22);
    ctx.fillStyle = i % 2 ? shade(tone, 0.08) : tone;
    ctx.beginPath(); ctx.moveTo(x - w, top + h * 0.3); ctx.lineTo(x, top - h * 0.08); ctx.lineTo(x + w, top + h * 0.3); ctx.closePath(); ctx.fill();
  }
}

function buildBackground(v: View, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(v.w * dpr); canvas.height = Math.round(v.h * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rnd = seeded(7);
  const fieldX = px(v, COLS), fieldW = px(v, FIELD_END + 1) - fieldX;
  const gridX = px(v, 0), gridW = COLS * v.tile, top = v.top, H = ROWS * v.lh;

  // 들판 바탕: 짙은 풀과 흙.
  const g = ctx.createLinearGradient(0, 0, 0, v.h);
  g.addColorStop(0, '#3f5a32'); g.addColorStop(0.5, '#4b6838'); g.addColorStop(1, '#3a522d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
  for (let i = 0; i < v.w * v.h / 220; i++) {
    ctx.fillStyle = rnd() < 0.5 ? '#ffffff0a' : '#0000000f';
    ctx.fillRect(rnd() * v.w, rnd() * v.h, 1 + rnd() * 2, 1 + rnd() * 2);
  }

  // 레인: 수레바퀴 자국이 난 다져진 흙길.
  for (let r = 0; r < ROWS; r++) {
    const y0 = top + r * v.lh + v.lh * 0.1, hh = v.lh * 0.8;
    const lg = ctx.createLinearGradient(0, y0, 0, y0 + hh);
    lg.addColorStop(0, '#7d6443'); lg.addColorStop(0.15, '#9a7f57'); lg.addColorStop(0.85, '#947a52'); lg.addColorStop(1, '#6e5639');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.roundRect(fieldX - 6, y0, fieldW + 12, hh, hh * 0.18); ctx.fill();
    ctx.strokeStyle = '#5e4a3238'; ctx.lineWidth = 2;
    for (const k of [0.34, 0.66]) {
      ctx.beginPath(); ctx.moveTo(fieldX, y0 + hh * k);
      for (let x = fieldX; x < fieldX + fieldW; x += 24) ctx.lineTo(x, y0 + hh * k + (rnd() - 0.5) * 2);
      ctx.stroke();
    }
    for (let i = 0; i < fieldW / 18; i++) {
      ctx.fillStyle = rnd() < 0.5 ? '#c9b18855' : '#4a3a2655';
      ctx.beginPath(); ctx.ellipse(fieldX + rnd() * fieldW, y0 + 4 + rnd() * (hh - 8), 1 + rnd() * 2.4, 1 + rnd() * 1.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 레인 사이 풀포기
  ctx.strokeStyle = '#6f8f4a'; ctx.lineWidth = 1.4;
  for (let r = 0; r <= ROWS; r++) {
    const y = top + r * v.lh;
    for (let x = fieldX; x < fieldX + fieldW; x += 10 + rnd() * 26) {
      const hgt = 3 + rnd() * 5;
      ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x - 2, y - hgt); ctx.moveTo(x, y + 2); ctx.lineTo(x + 2, y - hgt * 0.8); ctx.stroke();
    }
  }
  // 위아래 소나무 띠
  for (const [y0, sign] of [[top - v.lh * 0.08, -1], [top + H + v.lh * 0.08, 1]] as const) {
    for (let x = fieldX + 10; x < v.w; x += v.tile * (0.5 + rnd() * 0.5)) {
      const h = v.lh * (0.35 + rnd() * 0.25);
      if (sign < 0 && y0 - h * 0.2 < 0) continue;
      pine(ctx, x, sign < 0 ? y0 : y0 + h * 0.75, h, rnd() < 0.5 ? '#26402a' : '#2e4a30');
    }
  }

  // 진지: 판석을 깐 바닥.
  ctx.fillStyle = '#4a3b2c';
  ctx.fillRect(gridX - 4, top - 4, gridW + 8, H + 8);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = gridX + c * v.tile + 2, y = top + r * v.lh + 2, w = v.tile - 4, h = v.lh - 4;
    const sg = ctx.createLinearGradient(x, y, x + w, y + h);
    const base = (r + c) % 2 ? '#7a6a55' : '#837260';
    sg.addColorStop(0, shade(base, 0.12)); sg.addColorStop(1, shade(base, -0.12));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
    ctx.strokeStyle = '#00000040'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + w * (0.3 + rnd() * 0.4), y + 2); ctx.lineTo(x + w * (0.3 + rnd() * 0.4), y + h * (0.3 + rnd() * 0.4)); ctx.stroke();
  }

  // 방책: 끝을 깎은 통나무.
  const stakeX = px(v, COLS);
  for (let y = top - v.lh * 0.1; y < top + H + v.lh * 0.1; y += v.tile * 0.16) {
    const w = v.tile * 0.12, h = v.tile * 0.5;
    const sg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    sg.addColorStop(0, '#5a3d22'); sg.addColorStop(0.5, '#8a6236'); sg.addColorStop(1, '#4a3019');
    ctx.save(); ctx.translate(stakeX + w * 0.2, y); ctx.rotate(-0.5);
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.moveTo(-w / 2, h * 0.2); ctx.lineTo(-w / 2, -h * 0.2); ctx.lineTo(0, -h * 0.4); ctx.lineTo(w / 2, -h * 0.2); ctx.lineTo(w / 2, h * 0.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK + '80'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  // 성벽: 여장이 있는 돌벽과 漢 깃발.
  const wx = v.left - v.wall - 2, ww = v.wall * 0.86;
  const wg = ctx.createLinearGradient(wx, 0, wx + ww, 0);
  wg.addColorStop(0, '#5d5850'); wg.addColorStop(0.7, '#8a8378'); wg.addColorStop(1, '#6a645a');
  ctx.fillStyle = wg;
  ctx.fillRect(wx, 0, ww, v.h);
  ctx.strokeStyle = '#00000030'; ctx.lineWidth = 1;
  for (let y = 0; y < v.h; y += 10) {
    ctx.beginPath(); ctx.moveTo(wx, y); ctx.lineTo(wx + ww, y); ctx.stroke();
    for (let x = wx + ((y / 10) % 2) * 9; x < wx + ww; x += 18) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 10); ctx.stroke(); }
  }
  ctx.fillStyle = '#9a9388';
  for (let y = 4; y < v.h; y += 16) ctx.fillRect(wx + ww, y, v.wall * 0.12, 9);
  for (const r of [0.5, ROWS - 0.5]) {
    const by = py(v, r) - v.lh * 0.45, bx = wx + ww * 0.42;
    ctx.fillStyle = '#4a2e1c'; ctx.fillRect(bx, by, 2, v.lh * 0.9);
    ctx.fillStyle = '#b8322a';
    ctx.beginPath(); ctx.moveTo(bx + 2, by); ctx.lineTo(bx + 2 + v.wall * 0.44, by + v.lh * 0.04); ctx.lineTo(bx + 2 + v.wall * 0.42, by + v.lh * 0.5); ctx.lineTo(bx + 2, by + v.lh * 0.48); ctx.fill();
    ctx.fillStyle = '#f1e6cc';
    ctx.font = `800 ${Math.round(Math.min(v.lh * 0.24, v.wall * 0.32))}px ${SERIF}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('漢', bx + 2 + v.wall * 0.21, by + v.lh * 0.26);
  }

  // 가장자리를 어둡게 눌러 시선을 가운데로.
  const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.3, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.75);
  vg.addColorStop(0, '#00000000'); vg.addColorStop(1, '#00000066');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, v.w, v.h);
  return canvas;
}

// ───────────────────────── 인물 ─────────────────────────

interface Pose { t: number; swing: number; walk: number; banner: string | null; bannerGlyph?: string; aura?: string }

function stroke(ctx: CanvasRenderingContext2D, s: number) {
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, s * 0.022); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

const WEAPON_ANGLE: Record<Look['weapon'], number> = { glaive: -0.55, snake: -0.6, spear: -0.35, halberd: -0.55, twin: -0.9, sword: -0.9, bow: 0, fan: -0.6, axe: -0.9, whip: -0.9, staff: -0.4, club: -0.9, hoe: -0.7, mallet: -0.9 };

function weapon(ctx: CanvasRenderingContext2D, kind: Look['weapon'], s: number, swing: number, trim: string) {
  ctx.save();
  const thrust = kind === 'spear' || kind === 'snake';
  ctx.rotate(WEAPON_ANGLE[kind] + swing * (thrust || kind === 'bow' ? 0.3 : 1.6));
  if (thrust) ctx.translate(swing * s * 0.25, 0);
  const pole = (len: number, back = 0.25) => {
    ctx.beginPath(); ctx.moveTo(0, s * back); ctx.lineTo(0, -s * len);
    ctx.strokeStyle = INK; ctx.lineWidth = s * 0.07; ctx.stroke();
    ctx.strokeStyle = '#7a5530'; ctx.lineWidth = s * 0.045; ctx.stroke();
  };
  const steel = (path: () => void) => {
    const g = ctx.createLinearGradient(-s * 0.1, 0, s * 0.15, 0);
    g.addColorStop(0, '#f4f6f8'); g.addColorStop(1, '#8e98a6');
    ctx.fillStyle = g; ctx.beginPath(); path(); ctx.fill(); stroke(ctx, s);
  };
  const tassel = (y: number) => { ctx.fillStyle = '#c4342c'; ctx.beginPath(); ctx.moveTo(-s * 0.02, -s * y); ctx.lineTo(-s * 0.09, -s * (y - 0.12)); ctx.lineTo(s * 0.04, -s * (y - 0.1)); ctx.fill(); };
  switch (kind) {
    case 'glaive':
      pole(0.82);
      steel(() => { ctx.moveTo(0, -s * 0.7); ctx.quadraticCurveTo(s * 0.26, -s * 0.86, s * 0.12, -s * 1.12); ctx.quadraticCurveTo(s * 0.06, -s * 0.9, -s * 0.03, -s * 0.84); ctx.closePath(); });
      ctx.fillStyle = '#2f8a4a'; ctx.beginPath(); ctx.arc(0, -s * 0.74, s * 0.035, 0, Math.PI * 2); ctx.fill();
      tassel(0.7);
      break;
    case 'snake':
      pole(0.82);
      steel(() => { ctx.moveTo(-s * 0.03, -s * 0.8); for (let i = 0; i < 4; i++) ctx.lineTo((i % 2 ? -1 : 1) * s * 0.05, -s * (0.86 + i * 0.07)); ctx.lineTo(0, -s * 1.18); ctx.lineTo(s * 0.03, -s * 0.8); ctx.closePath(); });
      tassel(0.78);
      break;
    case 'spear':
      pole(0.86);
      steel(() => { ctx.moveTo(-s * 0.045, -s * 0.84); ctx.quadraticCurveTo(-s * 0.06, -s * 0.98, 0, -s * 1.1); ctx.quadraticCurveTo(s * 0.06, -s * 0.98, s * 0.045, -s * 0.84); ctx.closePath(); });
      tassel(0.82);
      break;
    case 'halberd':
      pole(0.86);
      steel(() => { ctx.moveTo(-s * 0.03, -s * 0.86); ctx.lineTo(0, -s * 1.12); ctx.lineTo(s * 0.03, -s * 0.86); ctx.closePath(); });
      steel(() => { ctx.moveTo(s * 0.02, -s * 0.8); ctx.quadraticCurveTo(s * 0.22, -s * 0.84, s * 0.2, -s * 0.98); ctx.quadraticCurveTo(s * 0.12, -s * 0.9, s * 0.02, -s * 0.92); ctx.closePath(); });
      steel(() => { ctx.moveTo(-s * 0.02, -s * 0.8); ctx.quadraticCurveTo(-s * 0.2, -s * 0.84, -s * 0.18, -s * 0.96); ctx.quadraticCurveTo(-s * 0.1, -s * 0.9, -s * 0.02, -s * 0.92); ctx.closePath(); });
      tassel(0.78);
      break;
    case 'twin':
      for (const a of [-0.25, 0.25]) {
        ctx.save(); ctx.rotate(a);
        steel(() => { ctx.moveTo(-s * 0.022, -s * 0.06); ctx.lineTo(-s * 0.022, -s * 0.46); ctx.lineTo(0, -s * 0.52); ctx.lineTo(s * 0.022, -s * 0.46); ctx.lineTo(s * 0.022, -s * 0.06); ctx.closePath(); });
        ctx.fillStyle = '#d6a548'; ctx.fillRect(-s * 0.06, -s * 0.08, s * 0.12, s * 0.035);
        ctx.restore();
      }
      break;
    case 'sword':
      steel(() => { ctx.moveTo(-s * 0.025, -s * 0.06); ctx.lineTo(-s * 0.025, -s * 0.56); ctx.lineTo(0, -s * 0.63); ctx.lineTo(s * 0.025, -s * 0.56); ctx.lineTo(s * 0.025, -s * 0.06); ctx.closePath(); });
      ctx.fillStyle = '#d6a548'; ctx.fillRect(-s * 0.07, -s * 0.09, s * 0.14, s * 0.04);
      ctx.fillStyle = trim; ctx.fillRect(-s * 0.02, -s * 0.05, s * 0.04, s * 0.1);
      break;
    case 'bow': {
      ctx.beginPath(); ctx.arc(-s * 0.05, -s * 0.05, s * 0.34, -1.25, 1.25);
      ctx.strokeStyle = INK; ctx.lineWidth = s * 0.065; ctx.stroke();
      ctx.strokeStyle = '#8a4a24'; ctx.lineWidth = s * 0.04; ctx.stroke();
      const pull = swing * s * 0.14;
      const ex = -s * 0.05 + s * 0.34 * Math.cos(1.25), ey = s * 0.34 * Math.sin(1.25);
      ctx.strokeStyle = '#efe6d0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ex, -s * 0.05 - ey); ctx.lineTo(-s * 0.05 - pull, -s * 0.05); ctx.lineTo(ex, -s * 0.05 + ey); ctx.stroke();
      break;
    }
    case 'fan': {
      ctx.translate(0, -s * 0.12);
      for (let i = -3; i <= 3; i++) {
        ctx.save(); ctx.rotate(i * 0.16 + swing * 0.5);
        ctx.fillStyle = i % 2 ? '#f6f3ec' : '#e4ddcd';
        ctx.beginPath(); ctx.ellipse(0, -s * 0.2, s * 0.06, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#9a8f7a'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = trim; ctx.fillRect(-s * 0.025, -s * 0.02, s * 0.05, s * 0.12);
      break;
    }
    case 'axe':
      pole(0.5, 0.15);
      steel(() => { ctx.moveTo(0, -s * 0.36); ctx.quadraticCurveTo(s * 0.26, -s * 0.38, s * 0.24, -s * 0.6); ctx.lineTo(0, -s * 0.5); ctx.closePath(); });
      break;
    case 'whip':
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#5a6068' : '#7a828c'; ctx.beginPath(); ctx.roundRect(-s * 0.03, -s * (0.1 + i * 0.1), s * 0.06, s * 0.1, 2); ctx.fill(); }
      break;
    case 'staff':
      pole(0.9);
      ctx.fillStyle = '#e2b04a'; ctx.beginPath(); ctx.arc(0, -s * 0.92, s * 0.07, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
      break;
    case 'club':
      pole(0.45, 0.1);
      ctx.fillStyle = '#6a4a2a'; ctx.beginPath(); ctx.ellipse(0, -s * 0.48, s * 0.07, s * 0.12, 0, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
      break;
    case 'hoe':
      pole(0.55, 0.1);
      steel(() => { ctx.moveTo(0, -s * 0.55); ctx.lineTo(s * 0.16, -s * 0.5); ctx.lineTo(s * 0.15, -s * 0.44); ctx.lineTo(0, -s * 0.48); ctx.closePath(); });
      break;
    case 'mallet':
      pole(0.55, 0.12);
      ctx.fillStyle = '#4e4a46'; ctx.beginPath(); ctx.roundRect(-s * 0.12, -s * 0.68, s * 0.24, s * 0.16, 3); ctx.fill(); stroke(ctx, s);
      break;
  }
  ctx.restore();
}

function hat(ctx: CanvasRenderingContext2D, look: Look, s: number, R: number, t: number) {
  const c = look.hatColor;
  switch (look.hat) {
    case 'helmet': case 'plume': case 'feathers': {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(0, -R * 0.15, R * 1.05, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill(); stroke(ctx, s);
      ctx.fillStyle = shade(c, 0.35); ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.75, R * 0.25, R * 0.12, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(c, -0.2);
      ctx.beginPath(); ctx.rect(-R * 1.1, -R * 0.2, R * 2.2, R * 0.22); ctx.fill(); stroke(ctx, s);
      if (look.hat === 'plume') {
        ctx.fillStyle = '#c4342c';
        ctx.beginPath(); ctx.moveTo(0, -R * 1.15); ctx.quadraticCurveTo(-R * 0.9, -R * 1.5 + Math.sin(t * 3) * R * 0.08, -R * 1.2, -R * 0.9); ctx.quadraticCurveTo(-R * 0.4, -R * 1.1, 0, -R * 1.15); ctx.fill(); stroke(ctx, s);
      } else if (look.hat === 'feathers') {
        // 꿩깃: 뒤로 길게 휘는 두 가닥.
        for (const k of [0, 1]) {
          const sway = Math.sin(t * 2 + k) * R * 0.15;
          ctx.beginPath(); ctx.moveTo(R * 0.2 * (k ? 1 : -1), -R * 1.05);
          ctx.bezierCurveTo(-R * 0.5, -R * 2.6, -R * 2.2 + sway, -R * 2.8, -R * 2.8 + sway, -R * 1.9 - k * R * 0.3);
          ctx.strokeStyle = INK; ctx.lineWidth = s * 0.05; ctx.stroke();
          ctx.strokeStyle = k ? '#e8c24a' : '#c4342c'; ctx.lineWidth = s * 0.028; ctx.stroke();
        }
      }
      break;
    }
    case 'crown':
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, -R * 0.35, R * 0.98, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -R * 1.25, R * 0.3, R * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c === INK ? '#d6a548' : c;
      ctx.beginPath(); ctx.roundRect(-R * 0.42, -R * 1.62, R * 0.84, R * 0.34, 3); ctx.fill(); stroke(ctx, s);
      ctx.fillStyle = '#d6a548'; ctx.fillRect(-R * 0.75, -R * 1.33, R * 1.5, R * 0.08);
      break;
    case 'scholar':
      // 윤건: 검은 천을 높이 감싼 두건과 뒤로 늘어진 끈.
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, -R * 0.35, R * 0.98, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-R * 0.7, -R * 0.75); ctx.lineTo(-R * 0.55, -R * 1.7); ctx.lineTo(R * 0.55, -R * 1.7); ctx.lineTo(R * 0.7, -R * 0.75); ctx.closePath(); ctx.fill(); stroke(ctx, s);
      ctx.strokeStyle = shade(c, 0.25); ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-R * 0.66, -R * (0.75 + i * 0.24)); ctx.lineTo(R * 0.66, -R * (0.75 + i * 0.24)); ctx.stroke(); }
      ctx.strokeStyle = c; ctx.lineWidth = s * 0.03;
      ctx.beginPath(); ctx.moveTo(-R * 0.6, -R * 1.0); ctx.quadraticCurveTo(-R * 1.4, -R * 0.6 + Math.sin(t * 2) * R * 0.1, -R * 1.5, R * 0.1); ctx.stroke();
      break;
    case 'hairpin':
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -R * 0.25, R * 1.04, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 1.2, R * 0.48, R * 0.36, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-R * 0.95, -R * 0.2); ctx.quadraticCurveTo(-R * 1.25, R * 0.6, -R * 0.9, R * 1.0); ctx.lineTo(-R * 0.7, -R * 0.1); ctx.fill();
      ctx.strokeStyle = '#d6a548'; ctx.lineWidth = s * 0.025;
      ctx.beginPath(); ctx.moveTo(-R * 0.9, -R * 1.5); ctx.lineTo(R * 0.25, -R * 1.0); ctx.stroke();
      ctx.fillStyle = look.trim; ctx.beginPath(); ctx.arc(R * 0.2, -R * 1.05, R * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2c94e'; ctx.beginPath(); ctx.arc(R * 0.2, -R * 1.05, R * 0.06, 0, Math.PI * 2); ctx.fill();
      break;
    case 'topknot':
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -R * 0.3, R * 1.0, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(-R * 0.1, -R * 1.25, R * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'bandana':
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, -R * 0.3, R * 1.02, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c; ctx.fillRect(-R * 1.02, -R * 0.62, R * 2.04, R * 0.26);
      ctx.beginPath(); ctx.moveTo(-R * 0.95, -R * 0.55);
      ctx.quadraticCurveTo(-R * 1.6, -R * 0.4 + Math.sin(t * 6) * R * 0.15, -R * 1.9, -R * 0.1); ctx.lineTo(-R * 1.7, R * 0.05);
      ctx.quadraticCurveTo(-R * 1.4, -R * 0.3, -R * 0.95, -R * 0.38); ctx.fill();
      break;
    case 'hood':
      // 관우의 녹건.
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(0, -R * 0.2, R * 1.1, Math.PI * 0.92, Math.PI * 2.08); ctx.quadraticCurveTo(R * 0.4, -R * 1.9, -R * 0.2, -R * 1.5); ctx.closePath(); ctx.fill(); stroke(ctx, s);
      ctx.fillStyle = '#d6a548'; ctx.beginPath(); ctx.arc(R * 0.1, -R * 0.95, R * 0.12, 0, Math.PI * 2); ctx.fill();
      break;
  }
}

function beard(ctx: CanvasRenderingContext2D, look: Look, s: number, R: number, t: number) {
  const color = look.beardColor ?? INK;
  ctx.fillStyle = color; ctx.strokeStyle = color;
  switch (look.beard) {
    case 'long': {
      const sway = Math.sin(t * 1.6) * R * 0.08;
      ctx.beginPath(); ctx.moveTo(-R * 0.1, R * 0.45); ctx.quadraticCurveTo(R * 0.15, R * 1.5, R * 0.3 + sway, R * 2.2); ctx.quadraticCurveTo(R * 0.55, R * 1.4, R * 0.85, R * 0.4); ctx.quadraticCurveTo(R * 0.4, R * 0.7, -R * 0.1, R * 0.45); ctx.fill();
      ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.moveTo(R * 0.15, R * 0.35); ctx.quadraticCurveTo(R * 0.5, R * 0.22, R * 0.9, R * 0.32); ctx.stroke();
      break;
    }
    case 'full':
      ctx.beginPath(); ctx.moveTo(-R * 0.55, R * 0.05);
      for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.1 + i * 0.1); const rr = R * (i % 2 ? 1.05 : 1.3); ctx.lineTo(Math.cos(a) * rr * 0.9 + R * 0.15, Math.sin(a) * rr); }
      ctx.lineTo(R * 0.9, R * 0.05); ctx.quadraticCurveTo(R * 0.2, R * 0.55, -R * 0.55, R * 0.05); ctx.fill();
      break;
    case 'goatee':
      ctx.beginPath(); ctx.moveTo(R * 0.3, R * 0.6); ctx.lineTo(R * 0.42, R * 1.15); ctx.lineTo(R * 0.6, R * 0.6); ctx.fill();
      ctx.lineWidth = s * 0.025;
      ctx.beginPath(); ctx.moveTo(R * 0.2, R * 0.38); ctx.quadraticCurveTo(R * 0.5, R * 0.3, R * 0.85, R * 0.42); ctx.stroke();
      break;
    case 'mustache':
      ctx.lineWidth = s * 0.03;
      ctx.beginPath(); ctx.moveTo(R * 0.15, R * 0.42); ctx.quadraticCurveTo(R * 0.5, R * 0.28, R * 0.9, R * 0.45); ctx.stroke();
      break;
    default:
  }
}

/** 발밑을 원점으로 인물을 그린다. 오른쪽을 본다(적은 바깥에서 좌우를 뒤집는다). */
function figure(ctx: CanvasRenderingContext2D, look: Look, s: number, pose: Pose) {
  const bulk = look.bulk ?? 1;
  const R = s * 0.22;
  const bob = Math.sin(pose.t * 2.2) * s * 0.012;
  const mounted = !!look.horse;

  ctx.fillStyle = '#0000003a';
  ctx.beginPath(); ctx.ellipse(0, 0, s * (mounted ? 0.42 : 0.3) * bulk, s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  if (pose.aura) {
    const ag = ctx.createRadialGradient(0, -s * 0.5, s * 0.1, 0, -s * 0.5, s * 0.8);
    ag.addColorStop(0, pose.aura); ag.addColorStop(1, '#00000000');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, -s * 0.5, s * 0.8, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  if (mounted) {
    const hc = look.horse!;
    ctx.save(); ctx.translate(0, -s * 0.02);
    for (const [lx, ph] of [[-0.22, 0], [-0.12, Math.PI], [0.16, Math.PI * 0.5], [0.26, Math.PI * 1.5]] as const) {
      const sw = Math.sin(pose.t * 10 + ph) * pose.walk * 0.35;
      ctx.save(); ctx.translate(s * lx, -s * 0.24); ctx.rotate(sw);
      ctx.fillStyle = shade(hc, -0.2); ctx.beginPath(); ctx.roundRect(-s * 0.035, 0, s * 0.07, s * 0.24, 3); ctx.fill(); stroke(ctx, s);
      ctx.fillStyle = INK; ctx.fillRect(-s * 0.04, s * 0.2, s * 0.08, s * 0.04);
      ctx.restore();
    }
    ctx.fillStyle = shade(hc, -0.45);
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.38); ctx.quadraticCurveTo(-s * 0.5, -s * 0.3 + Math.sin(pose.t * 4) * s * 0.03, -s * 0.46, -s * 0.12); ctx.quadraticCurveTo(-s * 0.4, -s * 0.28, -s * 0.28, -s * 0.3); ctx.fill();
    const hg = ctx.createLinearGradient(0, -s * 0.48, 0, -s * 0.2);
    hg.addColorStop(0, shade(hc, 0.18)); hg.addColorStop(1, shade(hc, -0.15));
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.34, s * 0.34, s * 0.15, 0, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
    ctx.beginPath(); ctx.moveTo(s * 0.18, -s * 0.42); ctx.lineTo(s * 0.32, -s * 0.66); ctx.lineTo(s * 0.44, -s * 0.62); ctx.lineTo(s * 0.48, -s * 0.5); ctx.lineTo(s * 0.4, -s * 0.48); ctx.lineTo(s * 0.32, -s * 0.3); ctx.closePath(); ctx.fill(); stroke(ctx, s);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(s * 0.39, -s * 0.6, s * 0.015, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(hc, -0.5);
    ctx.beginPath(); ctx.moveTo(s * 0.18, -s * 0.44); ctx.lineTo(s * 0.31, -s * 0.68); ctx.lineTo(s * 0.26, -s * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = look.trim; ctx.beginPath(); ctx.roundRect(-s * 0.14, -s * 0.48, s * 0.26, s * 0.14, 3); ctx.fill(); stroke(ctx, s);
    ctx.restore();
    ctx.translate(-s * 0.02, -s * 0.36);
  }

  ctx.translate(0, bob);
  if (pose.banner) {
    const fx = -s * 0.2, top = -s * (mounted ? 1.12 : 1.22);
    ctx.strokeStyle = '#3a2614'; ctx.lineWidth = Math.max(1.5, s * 0.03);
    ctx.beginPath(); ctx.moveTo(fx, -s * 0.3); ctx.lineTo(fx, top - s * 0.04); ctx.stroke();
    const w = s * 0.34, h = s * 0.42;
    const wave = (k: number) => Math.sin(pose.t * 3 + k * 2) * s * 0.025;
    ctx.fillStyle = pose.banner;
    ctx.beginPath(); ctx.moveTo(fx, top); ctx.lineTo(fx - w, top + wave(1)); ctx.lineTo(fx - w + s * 0.02, top + h + wave(2)); ctx.lineTo(fx - w / 2, top + h * 0.88 + wave(1.5)); ctx.lineTo(fx, top + h); ctx.closePath(); ctx.fill(); stroke(ctx, s);
    ctx.strokeStyle = '#f1e6cc'; ctx.lineWidth = Math.max(1, s * 0.015);
    ctx.beginPath(); ctx.moveTo(fx - s * 0.03, top + s * 0.03); ctx.lineTo(fx - w + s * 0.03, top + s * 0.03 + wave(1)); ctx.stroke();
    if (pose.bannerGlyph) {
      ctx.fillStyle = '#f7efdc';
      ctx.font = `800 ${Math.round(s * 0.22)}px ${SERIF}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pose.bannerGlyph, fx - w * 0.5, top + h * 0.45 + wave(1.2));
    }
  }

  const bodyTop = -s * 0.5, hem = mounted ? -s * 0.18 : -s * 0.13;
  const halfTop = s * 0.17 * bulk, halfHem = s * 0.23 * bulk;
  if (!mounted) {
    for (const k of [-1, 1]) {
      const step = Math.sin(pose.t * 9 + (k > 0 ? Math.PI : 0)) * pose.walk * s * 0.04;
      ctx.fillStyle = '#2a211b'; ctx.beginPath(); ctx.roundRect(k * s * 0.08 - s * 0.05 + step, hem - s * 0.02, s * 0.1, s * 0.15, 3); ctx.fill();
    }
  }
  // 몸통: 위가 좁고 아래가 넓은 도포.
  const rg = ctx.createLinearGradient(-halfHem, 0, halfHem, 0);
  rg.addColorStop(0, shade(look.robe, -0.18)); rg.addColorStop(0.55, look.robe); rg.addColorStop(1, shade(look.robe, 0.12));
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.moveTo(-halfTop, bodyTop); ctx.lineTo(halfTop, bodyTop); ctx.lineTo(halfHem, hem); ctx.quadraticCurveTo(0, hem + s * 0.04, -halfHem, hem); ctx.closePath(); ctx.fill(); stroke(ctx, s);
  ctx.fillStyle = look.trim;
  ctx.beginPath(); ctx.moveTo(-s * 0.02, bodyTop); ctx.lineTo(s * 0.06, bodyTop); ctx.lineTo(s * 0.02, hem); ctx.lineTo(-s * 0.06, hem); ctx.closePath(); ctx.fill();
  if (look.armor) {
    // 비늘 갑옷 가슴판과 견갑.
    ctx.fillStyle = look.armor;
    ctx.beginPath(); ctx.roundRect(-halfTop * 0.95, bodyTop + s * 0.04, halfTop * 1.9, s * 0.2, 4); ctx.fill(); stroke(ctx, s);
    ctx.strokeStyle = shade(look.armor, -0.3); ctx.lineWidth = 1;
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(-halfTop * 0.7 + i * halfTop * 0.47, bodyTop + s * (0.09 + row * 0.055), s * 0.025, 0, Math.PI); ctx.stroke();
    }
    for (const k of [-1, 1]) {
      ctx.fillStyle = shade(look.armor, k > 0 ? 0.1 : -0.1);
      ctx.beginPath(); ctx.ellipse(k * halfTop, bodyTop + s * 0.05, s * 0.09, s * 0.06, k * 0.4, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
    }
  }
  ctx.fillStyle = '#3a2614'; ctx.fillRect(-halfTop * 1.05, bodyTop + s * 0.24, halfTop * 2.1, s * 0.045);
  ctx.fillStyle = '#d6a548'; ctx.fillRect(-s * 0.03, bodyTop + s * 0.235, s * 0.06, s * 0.055);

  ctx.save();
  ctx.translate(s * 0.18 * bulk, bodyTop + s * 0.2);
  weapon(ctx, look.weapon, s, pose.swing, look.trim);
  ctx.fillStyle = look.skin ?? SKIN; ctx.beginPath(); ctx.arc(0, 0, s * 0.05, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
  ctx.restore();

  // 머리
  ctx.save(); ctx.translate(s * 0.02, bodyTop - R * 0.85);
  if (look.hat === 'hairpin') hat(ctx, look, s, R, pose.t);
  const skin = look.skin ?? SKIN;
  const fg = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.2, 0, 0, R * 1.1);
  fg.addColorStop(0, shade(skin, 0.15)); fg.addColorStop(1, shade(skin, -0.1));
  ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); stroke(ctx, s);
  const eyeY = R * 0.05;
  for (const [ex, i] of [[R * 0.12, 0], [R * 0.58, 1]] as const) {
    if (look.eye === 'patch' && i === 0) {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(ex, eyeY, R * 0.17, R * 0.14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-R * 0.9, -R * 0.35); ctx.lineTo(R * 0.8, -R * 0.1); ctx.stroke();
      continue;
    }
    ctx.fillStyle = look.eye === 'jade' ? '#2f8a6a' : INK;
    ctx.beginPath(); ctx.ellipse(ex, eyeY, R * 0.08, R * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + R * 0.03, eyeY - R * 0.04, R * 0.03, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, s * 0.02);
  // 무장은 눈썹이 안쪽으로 내려간 성난 얼굴, 문관·군주는 반듯한 눈썹.
  const fierce = look.armor || look.beard === 'full' ? 0.07 : -0.02;
  ctx.beginPath(); ctx.moveTo(-R * 0.02, -R * 0.19 - fierce * R); ctx.lineTo(R * 0.24, -R * 0.17 + fierce * R); ctx.moveTo(R * 0.46, -R * 0.17 + fierce * R); ctx.lineTo(R * 0.72, -R * 0.19 - fierce * R); ctx.stroke();
  ctx.fillStyle = '#e8838055'; ctx.beginPath(); ctx.ellipse(R * 0.7, R * 0.32, R * 0.14, R * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  if (!look.beard || look.beard === 'none') { ctx.beginPath(); ctx.arc(R * 0.42, R * 0.4, R * 0.08, 0.2, Math.PI - 0.2); ctx.stroke(); }
  beard(ctx, look, s, R, pose.t);
  if (look.hat !== 'hairpin') hat(ctx, look, s, R, pose.t);
  ctx.restore();
  ctx.restore();
}

function stars(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, size: number) {
  ctx.font = `900 ${Math.round(size)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const text = '★'.repeat(n);
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText(text, x, y);
  ctx.fillStyle = n === 3 ? '#ffd76a' : n === 2 ? '#e8edf2' : '#d79a5a';
  ctx.fillText(text, x, y);
}

function drawGeneral(ctx: CanvasRenderingContext2D, v: View, unit: Unit, x: number, y: number, t: number, sinceShot: number) {
  const def = UNIT_BY_ID[unit.id];
  const look = LOOKS[unit.id];
  const s = Math.min(v.tile * 1.08, v.lh * 0.72) * (0.8 + unit.star * 0.04);
  const swing = sinceShot >= 0 && sinceShot < 0.25 ? Math.sin((sinceShot / 0.25) * Math.PI) : 0;
  ctx.save(); ctx.translate(x, y);
  figure(ctx, look, s, {
    t: t + unit.uid * 0.37, swing, walk: def.role === 'cavalry' ? 0.25 : 0,
    banner: FACTIONS[def.faction].color, bannerGlyph: look.glyph, aura: unit.star === 3 ? '#f2c14e55' : undefined,
  });
  ctx.restore();
  stars(ctx, x + s * 0.05, y - s * (look.horse ? 1.32 : 1.1), unit.star, Math.max(9, s * 0.17));
}

const ENEMY_LOOK: Record<EnemyKind, Look> = {
  soldier: { glyph: '', robe: '#8a6a44', trim: '#5a4630', hat: 'bandana', hatColor: '#efc21a', weapon: 'hoe' },
  brute: { glyph: '', robe: '#6a5136', trim: '#3a2c1c', hat: 'bandana', hatColor: '#efc21a', weapon: 'mallet', bulk: 1.4, beard: 'full', beardColor: '#3a2c1c' },
  rider: { glyph: '', robe: '#7a5a3a', trim: '#efc21a', hat: 'bandana', hatColor: '#efc21a', weapon: 'spear', horse: '#8a6a44' },
  zhangbao: { glyph: '', robe: '#5a3a7a', trim: '#efc21a', hat: 'scholar', hatColor: '#c9a21a', weapon: 'sword', beard: 'goatee', beardColor: INK },
  zhangliang: { glyph: '', robe: '#2f3a5a', trim: '#efc21a', hat: 'scholar', hatColor: '#c9a21a', weapon: 'staff', beard: 'full', beardColor: INK, bulk: 1.2 },
  zhangjiao: { glyph: '', robe: '#d9a92a', trim: '#7a1f1f', hat: 'crown', hatColor: '#efc21a', weapon: 'staff', beard: 'long', beardColor: '#e8e6df', bulk: 1.2 },
};
const CLUB_SOLDIER: Look = { ...ENEMY_LOOK.soldier, weapon: 'club' };

function drawEnemy(ctx: CanvasRenderingContext2D, v: View, e: Enemy, t: number) {
  const info = ENEMIES[e.kind];
  const x = px(v, e.x), y = py(v, e.lane) + v.lh * 0.28;
  const big = info.boss ? 1.45 : e.kind === 'brute' ? 1.1 : 0.9;
  const s = Math.min(v.tile * 1.05, v.lh * 0.7) * 0.8 * big;
  const look = e.kind === 'soldier' && e.eid % 2 ? CLUB_SOLDIER : ENEMY_LOOK[e.kind];
  ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
  figure(ctx, look, s, {
    t: t + e.eid, swing: 0, walk: 1, banner: info.boss ? '#efc21a' : null, bannerGlyph: info.boss ? '天' : undefined,
    aura: e.kind === 'zhangjiao' ? '#ffe27a66' : info.boss ? '#c9a6ff44' : undefined,
  });
  ctx.restore();
  if (t - e.hitAt < 0.08) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x, y - s * 0.55, s * 0.32, s * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (e.hp < e.maxHp || info.boss) {
    const w = s * (info.boss ? 1.1 : 0.7), h = info.boss ? 7 : 4, by = y - s * (look.horse ? 1.45 : 1.25);
    ctx.fillStyle = '#000000b0'; ctx.fillRect(x - w / 2 - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = info.boss ? '#e0483d' : '#f0c64a';
    ctx.fillRect(x - w / 2, by, w * Math.max(0, e.hp / e.maxHp), h);
    if (info.boss) {
      ctx.font = `800 ${Math.round(Math.max(11, s * 0.16))}px ${SERIF}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText(info.name, x, by - 3);
      ctx.fillStyle = '#ffe27a'; ctx.fillText(info.name, x, by - 3);
    }
  }
}

// ───────────────────────── 진형 ─────────────────────────

function formationLines(ctx: CanvasRenderingContext2D, v: View, a: Analysis, t: number) {
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [px(v, c + 0.5), py(v, r) + v.lh * 0.12] as const);
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (f.id === 'fish') ctx.closePath(); };
    path(); ctx.strokeStyle = '#2a1a0c99'; ctx.lineWidth = v.tile * 0.2; ctx.stroke();
    path(); ctx.strokeStyle = '#f2c14e'; ctx.globalAlpha = 0.7 + 0.25 * Math.sin(t * 3); ctx.lineWidth = v.tile * 0.1; ctx.stroke();
    ctx.globalAlpha = 1;
    for (const [x, y] of pts) {
      ctx.fillStyle = '#b8322a'; ctx.beginPath(); ctx.arc(x, y, v.tile * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
}

/** 진형 이름표는 장수 위에 덮이지 않게, 장수를 그린 뒤 첫 칸 아래쪽에 붙인다. */
function formationLabels(ctx: CanvasRenderingContext2D, v: View, a: Analysis) {
  for (const f of a.formations) {
    const [r, c] = f.cells[0];
    const lx = px(v, c + 0.5), ly = py(v, r) + v.lh * 0.5 - v.tile * 0.12;
    ctx.save();
    ctx.font = `800 ${Math.round(v.tile * 0.2)}px ${SERIF}`;
    const w = ctx.measureText(f.name).width + 14, h = v.tile * 0.27;
    ctx.fillStyle = '#b8322a';
    ctx.beginPath(); ctx.roundRect(lx - w / 2, ly - h / 2, w, h, 3); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fbf2dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(f.name, lx, ly + 1);
    ctx.restore();
  }
}

// ───────────────────────── 그리기 ─────────────────────────

export interface DrawInput {
  state: RunState;
  analysis: Analysis;
  /** 대기 중일 때도 움직이도록 렌더 시각을 따로 받는다. */
  t: number;
  selected: { r: number; c: number } | null;
  /** 장수를 고른 채 정비 중이면 옮길 수 있는 칸을 비춘다. */
  holding: boolean;
  calm: boolean;
  dpr: number;
}

const SHOT_COLOR: Record<Role, string> = { spear: '#fbf6ea', cavalry: '#ffe1a0', archer: '#efe3c2', strategist: '#b89cff' };

export function draw(ctx: CanvasRenderingContext2D, v: View, input: DrawInput) {
  const { state: s, analysis, selected, calm, holding } = input;
  const t = calm ? 0 : input.t;
  const plan = s.phase === 'plan';
  const bt = s.time;
  const key = `${v.w}x${v.h}@${input.dpr}`;
  if (bg?.key !== key) bg = { key, canvas: buildBackground(v, input.dpr) };
  ctx.drawImage(bg.canvas, 0, 0, v.w, v.h);

  if (plan && holding) {
    ctx.strokeStyle = '#f2c14e66'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) ctx.strokeRect(px(v, c) + 5, v.top + r * v.lh + 5, v.tile - 10, v.lh - 10);
    ctx.setLineDash([]);
  }
  if (selected) {
    const x = px(v, selected.c), y = v.top + selected.r * v.lh;
    ctx.fillStyle = '#f2c14e2a'; ctx.fillRect(x + 3, y + 3, v.tile - 6, v.lh - 6);
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, v.tile - 6, v.lh - 6);
  }

  formationLines(ctx, v, analysis, t);

  const lastShot = new Map<string, number>();
  for (const f of s.fx) if (f.kind === 'shot') lastShot.set(`${f.r}:${f.c}`, f.at);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) drawGeneral(ctx, v, unit, px(v, c + 0.5), py(v, r) + v.lh * 0.3, t, plan ? -9 : bt - (lastShot.get(`${r}:${c}`) ?? -9));
  }
  formationLabels(ctx, v, analysis);
  for (const e of [...s.enemies].sort((a, b) => a.lane - b.lane)) drawEnemy(ctx, v, e, calm ? 0 : bt);

  for (const f of s.fx) {
    const age = bt - f.at;
    if (f.kind === 'shot' && age < 0.25) {
      const fromX = px(v, f.c + 0.7), fromY = py(v, f.r) - v.lh * 0.05;
      const toX = px(v, f.x), toY = py(v, f.lane) - v.lh * 0.05;
      const k = Math.min(1, age / 0.14);
      ctx.save();
      if (f.role === 'archer') {
        if (k < 1) {
          const arc = v.lh * 0.25;
          const x = fromX + (toX - fromX) * k, y = fromY + (toY - fromY) * k - Math.sin(k * Math.PI) * arc;
          const ang = Math.atan2(toY - fromY - Math.cos(k * Math.PI) * arc * Math.PI, toX - fromX);
          ctx.translate(x, y); ctx.rotate(ang);
          ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-v.tile * 0.25, 0); ctx.lineTo(0, 0); ctx.stroke();
          ctx.fillStyle = '#cfd6de'; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-3, -3); ctx.lineTo(-3, 3); ctx.fill();
          ctx.fillStyle = '#efe6d0'; ctx.fillRect(-v.tile * 0.25, -2, 5, 4);
        }
      } else if (f.role === 'strategist') {
        const x = fromX + (toX - fromX) * k, y = fromY + (toY - fromY) * k;
        const g = ctx.createRadialGradient(x, y, 0, x, y, v.tile * 0.22);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, f.crit ? '#ff9a6a' : SHOT_COLOR.strategist); g.addColorStop(1, '#00000000');
        ctx.globalAlpha = k < 1 ? 1 : Math.max(0, 1 - (age - 0.14) / 0.11);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, v.tile * 0.22, 0, Math.PI * 2); ctx.fill();
      } else {
        // 창·기병: 맞는 자리에 베기 자국.
        ctx.globalAlpha = 1 - age / 0.25;
        ctx.strokeStyle = f.crit ? '#ff8a5a' : SHOT_COLOR[f.role]; ctx.lineWidth = f.crit ? 5 : 3.5;
        ctx.beginPath();
        if (f.role === 'cavalry') ctx.arc(toX, toY, v.tile * 0.36, -1.1 + age * 4, 0.6 + age * 4);
        else { ctx.moveTo(toX - v.tile * 0.4, toY + 2); ctx.lineTo(toX + v.tile * 0.15, toY - 2); }
        ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'poof' && age < 0.5) {
      const x = px(v, f.x), y = py(v, f.lane) + v.lh * 0.2;
      ctx.save(); ctx.globalAlpha = 1 - age / 0.5;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + f.x;
        const d = age * v.tile * (f.boss ? 2.4 : 1.2);
        ctx.fillStyle = i % 2 ? '#d8cbb0' : '#a8987a';
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 - age * v.lh * 0.3, v.tile * (0.09 + age * 0.2) * (f.boss ? 2 : 1), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (f.kind === 'fire' && age < 1.1) {
      ctx.save();
      const fade = 1 - age / 1.1;
      ctx.globalAlpha = fade * 0.4; ctx.fillStyle = '#ff5a14';
      ctx.fillRect(px(v, COLS), v.top, px(v, FIELD_END + 1) - px(v, COLS), ROWS * v.lh);
      ctx.globalAlpha = fade;
      const rnd = seeded(Math.floor(f.at * 10));
      for (let i = 0; i < 46; i++) {
        const x = px(v, COLS + 0.3 + rnd() * (FIELD - 0.3)), y = v.top + rnd() * ROWS * v.lh;
        const h = v.lh * (0.25 + rnd() * 0.3) * (0.6 + 0.4 * Math.sin(age * 20 + i));
        const g = ctx.createLinearGradient(x, y, x, y - h);
        g.addColorStop(0, '#ff4a10'); g.addColorStop(0.5, '#ffa21a'); g.addColorStop(1, '#fff2a000');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(x - h * 0.25, y); ctx.quadraticCurveTo(x - h * 0.2, y - h * 0.6, x, y - h); ctx.quadraticCurveTo(x + h * 0.2, y - h * 0.6, x + h * 0.25, y); ctx.fill();
      }
      ctx.restore();
    } else if (f.kind === 'text' && age < 0.9) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 0.9;
      ctx.font = `900 ${Math.round(Math.max(12, v.tile * 0.26))}px ${SERIF}`;
      ctx.textAlign = 'center';
      const x = px(v, f.x), y = py(v, f.lane) - v.lh * 0.45 - age * v.lh * 0.5;
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.tone === 'leak' ? '#ff5a4a' : f.tone === 'crit' ? '#ff9a6a' : '#ffd760';
      ctx.fillText(f.text, x, y);
      ctx.restore();
    }
  }
}

/**
 * 상점·대기열·군주 고르기에 쓰는 초상. 같은 그림체를 쓰려고 전장의 인물을 그대로 그린다.
 * full이면 깃발과 말까지 온몸을, 아니면 사람만 크게 잘라 흉상으로.
 * id는 장수 id 또는 군주 초상 전용 id(sunquan).
 */
export function drawBust(canvas: HTMLCanvasElement, id: string, opts: { star?: number; full?: boolean; t?: number } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 48, h = canvas.clientHeight || w;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const look = LOOKS[id];
  const def = UNIT_BY_ID[id];
  const banner = def ? FACTIONS[def.faction].color : '#c9433a';
  if (opts.full) {
    const s = h * (look.horse ? 0.6 : 0.68);
    ctx.translate(w * 0.56, h * 0.95);
    figure(ctx, look, s, { t: opts.t ?? 0, swing: 0, walk: 0, banner, bannerGlyph: look.glyph, aura: opts.star === 3 ? '#f2c14e55' : undefined });
    return;
  }
  const s = Math.min(w, h) * 0.95;
  ctx.translate(w * 0.46, h * 0.5 + s * 0.52);
  figure(ctx, { ...look, horse: undefined }, s, { t: 0, swing: 0, walk: 0, banner: null });
}

/** 웹 글꼴이 늦게 도착하면 성벽 깃발 글자가 대체 글꼴로 굳지 않게 배경을 다시 그린다. */
export function resetBackground() { bg = null; }
