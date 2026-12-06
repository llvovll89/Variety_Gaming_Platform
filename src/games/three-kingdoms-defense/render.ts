import { CASTLE_D, COLS, ENEMIES, FACTIONS, pathPoint, ROWS, UNIT_BY_ID, type EnemyKind, type Role } from './data';
import { enemyPos, gridIndex, type Analysis, type Enemy, type RunState, type Unit } from './engine';
import { LOOKS, type Look } from './looks';
import { BUST, FEET_Y, FLAG_GLYPH, FLAG_GLYPH_MOUNTED, HEAD_TOP, sprite, SPRITE_H, SPRITE_W, type Frame } from './sprites';

/**
 * 24×24 도트 타일 전장. 가운데 6×6 진지, 그 둘레를 도는 흙길(순환로), 왼쪽 변에 붙은 성 하나.
 * 세계를 작은 캔버스에 그리고 화면에서 키운다(번짐 없이). 글자(깃발 한자, ★, 이름, 숫자)만 화면 해상도로 덧쓴다.
 * 좌표: "격자 좌표"는 진지 왼쪽 위가 (0,0)인 칸 단위. 순환로는 -0.5와 COLS+0.5 위를 지난다.
 */
const T = 24;
const INK = '#1b1512';
const SERIF = "'Nanum Myeongjo', Batang, serif";
const PIXEL = "Galmuri11, 'Nanum Myeongjo', sans-serif";
/** 순환로 포함 판의 칸 수, 성이 차지하는 왼쪽 칸 수. */
const BOARD = COLS + 2;
const CASTLE_W = 3;

export interface View {
  w: number; h: number; scale: number; cols: number; rows: number;
  /** 순환로 왼쪽 위 타일(세계 타일 좌표). */
  bx: number; by: number;
  offX: number; offY: number;
}

const fitScale = (w: number, h: number, show: number) => {
  const s = Math.min(w / ((BOARD + show + 0.4) * T), h / ((BOARD + 0.8) * T));
  return s >= 3 ? Math.floor(s) : Math.max(0.75, Math.floor(s * 4) / 4);
};
/** 좁은 화면에서 성을 다 보이려 하면 진지 칸이 손가락보다 작아진다. 그때는 성문 쪽만 남기고 성 왼쪽을 화면 밖으로 민다. */
const CASTLE_PEEK = 1.3;

export function viewOf(w: number, h: number): View {
  let show = CASTLE_W, scale = fitScale(w, h, show);
  if (scale < 2 && fitScale(w, h, CASTLE_PEEK) > scale) { show = CASTLE_PEEK; scale = fitScale(w, h, show); }
  const cols = Math.ceil(w / (T * scale)) + 3, rows = Math.ceil(h / (T * scale)) + 3;
  const bx = Math.max(CASTLE_W, Math.round(cols / 2 - BOARD / 2 + show / 2));
  const by = Math.max(0, Math.round(rows / 2 - BOARD / 2));
  // 보일 부분(판 + 성의 show칸)이 화면 가운데에 오도록 세계를 민다.
  const groupCenterX = (bx + BOARD / 2 - show / 2) * T * scale, groupCenterY = (by + BOARD / 2) * T * scale;
  return { w, h, scale, cols, rows, bx, by, offX: Math.round(w / 2 - groupCenterX), offY: Math.round(h / 2 - groupCenterY) };
}

/** 격자 좌표 → 세계 화소. */
const gx = (v: View, x: number) => (v.bx + 1 + x) * T;
const gy = (v: View, y: number) => (v.by + 1 + y) * T;
const sx = (v: View, x: number) => v.offX + x * v.scale;
const sy = (v: View, y: number) => v.offY + y * v.scale;

export function cellAt(v: View, x: number, y: number): { r: number; c: number } | null {
  const c = Math.floor((x - v.offX) / v.scale / T) - v.bx - 1;
  const r = Math.floor((y - v.offY) / v.scale / T) - v.by - 1;
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? { r, c } : null;
}

// ───────────────────────── 화소 도구 ─────────────────────────

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
type Ctx = CanvasRenderingContext2D;
function dot(ctx: Ctx, x: number, y: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function stamp(ctx: Ctx, rows: readonly string[], ox: number, oy: number, pal: Record<string, string>) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(ctx, ox + x, oy + y, pal[row[x]]); });
}
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: string) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), stx = x0 < x1 ? 1 : -1, sty = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 3000; g++) {
    dot(ctx, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += stx; }
    if (e2 <= dx) { err += dx; y0 += sty; }
  }
}

// ───────────────────────── 지형 타일 ─────────────────────────

function grass(ctx: Ctx, x0: number, y0: number) {
  rect(ctx, x0, y0, T, T, '#5c8a3a');
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = hash(x0 + x, y0 + y, 1);
    if (n < 0.1) dot(ctx, x0 + x, y0 + y, '#68963f'); else if (n < 0.18) dot(ctx, x0 + x, y0 + y, '#527c33');
  }
  for (let i = 0; i < 3; i++) {
    const tx = x0 + 2 + Math.floor(hash(x0, y0, 10 + i) * 19), ty = y0 + 4 + Math.floor(hash(x0, y0, 20 + i) * 18);
    dot(ctx, tx, ty, '#3f6a2a'); dot(ctx, tx + 2, ty, '#3f6a2a'); dot(ctx, tx + 1, ty - 1, '#7aaa4c'); dot(ctx, tx + 1, ty - 2, '#7aaa4c');
  }
  if (hash(x0, y0, 3) < 0.12) { const fx = x0 + 4 + Math.floor(hash(x0, y0, 4) * 16), fy = y0 + 4 + Math.floor(hash(x0, y0, 5) * 16); const fc = hash(x0, y0, 6) < 0.5 ? '#f2e27a' : '#f0a0b8'; dot(ctx, fx, fy, fc); dot(ctx, fx + 1, fy, fc); dot(ctx, fx, fy + 1, fc); dot(ctx, fx + 1, fy + 1, '#ffffff'); }
}

/** 순환로 흙길. edges: 풀이 들쭉날쭉 닿는 변(위·오른쪽·아래·왼쪽). */
function road(ctx: Ctx, x0: number, y0: number, edges: [boolean, boolean, boolean, boolean]) {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = [y, T - 1 - x, T - 1 - y, x];
    let skip = false;
    for (let k = 0; k < 4; k++) if (edges[k] && (d[k] < 2 || (d[k] < 3 && hash(x0 + x, y0 + y, 7 + k) < 0.5))) skip = true;
    if (skip) continue;
    const n = hash(x0 + x, y0 + y, 2);
    dot(ctx, x0 + x, y0 + y, n < 0.1 ? '#a8854e' : n < 0.18 ? '#c9a66c' : '#b8955c');
  }
  if (hash(x0, y0, 11) < 0.5) { const px = x0 + 5 + Math.floor(hash(x0, y0, 12) * 14), py = y0 + 5 + Math.floor(hash(x0, y0, 13) * 14); dot(ctx, px, py, '#8a8070'); dot(ctx, px + 1, py, '#d0c8b6'); dot(ctx, px, py + 1, '#6e6656'); }
}

/** 진지 바닥: 판석 넷 + 칸 경계. */
function camp(ctx: Ctx, x0: number, y0: number) {
  rect(ctx, x0, y0, T, T, '#5a4c3c');
  for (const [ox, oy] of [[1, 1], [12, 1], [1, 12], [12, 12]]) {
    const base = hash(x0 + ox, y0 + oy, 60) < 0.5 ? '#a08f72' : '#928266';
    rect(ctx, x0 + ox, y0 + oy, 11, 11, base);
    rect(ctx, x0 + ox, y0 + oy, 11, 1, '#b8a888'); rect(ctx, x0 + ox, y0 + oy, 1, 11, '#ad9c7c');
    rect(ctx, x0 + ox, y0 + oy + 10, 11, 1, '#7a6c54'); rect(ctx, x0 + ox + 10, y0 + oy, 1, 11, '#7a6c54');
    if (hash(x0 + ox, y0 + oy, 61) < 0.3) { dot(ctx, x0 + ox + 4, y0 + oy + 5, '#7a6c54'); dot(ctx, x0 + ox + 5, y0 + oy + 6, '#7a6c54'); }
  }
}

const PINE = [
  '.......kk.......', '......kggk......', '.....kgggGk.....', '......kgGk......', '.....kgggGGk....', '....kggggGGGk...',
  '.....kggggGk....', '....kgggggGGk...', '...kggggggGGGk..', '....kggggggGk...', '...kgggggggGGk..', '..kgggggggggGGk.',
  '.kkkkkkkkkkkkkkk', '.......kbk......', '.......kbk......', '.......kkk......',
];
function pine(ctx: Ctx, x: number, y: number, dark: boolean) { stamp(ctx, PINE, x, y, { k: '#173018', g: dark ? '#2f5a2c' : '#3a6a34', G: '#22432a', b: '#5a3a22' }); }
const ROCK = ['...kkkk...', '..kwwggk..', '.kwgggggk.', 'kwggggggGk', 'kgggggGGGk', '.kGGGGGGk.', '..kkkkkk..'];
function rock(ctx: Ctx, x: number, y: number) { stamp(ctx, ROCK, x, y, { k: '#3a3632', w: '#d0cbc2', g: '#a09a90', G: '#726c62' }); }
const TENT = [
  '..........r.........', '..........kk........', '.........kwwk.......', '........kwwwwk......', '.......kwwwwwwk.....', '......kwwwkwwwwk....',
  '.....kwwwkkkwwwwk...', '....kwwwwkkkwwwwwk..', '...kwwwwwkkkwwwwwwk.', '..kwwwwwwkkkwwwwwwwk', '..kkkkkkkkkkkkkkkkkk',
];
function tent(ctx: Ctx, x: number, y: number, cloth = '#e8dcc0', flag = '#c4342c') { stamp(ctx, TENT, x, y, { k: '#4a3626', w: cloth, r: flag }); dot(ctx, x + 11, y, flag); dot(ctx, x + 12, y, flag); }

function water(ctx: Ctx, x0: number, y0: number) {
  rect(ctx, x0, y0, T, T, '#3d6fa8');
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (hash(x0 + x, y0 + y, 30) < 0.07) dot(ctx, x0 + x, y0 + y, '#2f5c90');
  for (let i = 0; i < 3; i++) { const wx = x0 + Math.floor(hash(x0, y0, 31 + i) * 18), wy = y0 + 3 + Math.floor(hash(x0, y0, 34 + i) * 18); rect(ctx, wx, wy, 5, 1, '#8ab8e8'); }
  for (let x = 0; x < T; x++) { dot(ctx, x0 + x, y0, '#7a6a48'); if (hash(x0 + x, y0, 35) < 0.6) dot(ctx, x0 + x, y0 + 1, '#a08a5a'); }
}

/** 성: 벽돌 성벽 위에 기와 문루. 문은 순환로(오른쪽)를 향한다. hitFlash면 붉게 번쩍. */
function castle(ctx: Ctx, v: View) {
  const doorY = gy(v, pathPoint(CASTLE_D).y);
  const right = v.bx * T + 4;
  const x0 = right - CASTLE_W * T + 6, w = right - x0;
  const top = doorY - T * 2.2, bottom = doorY + T * 1.6;
  // 성벽 몸체
  rect(ctx, x0, top + 18, w, bottom - top - 18, '#9a958a');
  for (let y = top + 18; y < bottom; y += 5) {
    rect(ctx, x0, y, w, 1, '#77726a');
    for (let x = x0 + (((y - top) / 5) % 2 ? 0 : 5); x < x0 + w; x += 10) rect(ctx, x, y, 1, 5, '#77726a');
  }
  rect(ctx, x0, top + 18, w, 2, '#b8b3a8');
  for (let x = x0; x < x0 + w - 2; x += 6) rect(ctx, x, top + 14, 4, 4, '#a8a398');
  rect(ctx, x0 - 1, top + 14, 1, bottom - top - 14, '#4a463f'); rect(ctx, x0 + w, top + 14, 1, bottom - top - 14, '#4a463f');
  // 문루: 붉은 기둥, 검푸른 기와 지붕
  const tx0 = x0 + 8, tw = w - 14;
  rect(ctx, tx0, top + 4, tw, 12, '#c9b48a');
  for (let x = tx0 + 2; x < tx0 + tw; x += 8) rect(ctx, x, top + 4, 2, 12, '#a8322a');
  for (let i = 0; i < 7; i++) rect(ctx, tx0 - 6 + i, top - 3 + i, tw + 12 - i * 2, 1, i < 2 ? '#56627a' : '#3c4656');
  rect(ctx, tx0 - 8, top + 4, tw + 16, 2, '#2c3442');
  dot(ctx, tx0 - 8, top + 3, '#e2b04a'); dot(ctx, tx0 + tw + 7, top + 3, '#e2b04a');
  // 성문(아치)
  const gw = 16, gx0 = x0 + w - gw - 2, gy0 = doorY - 6;
  rect(ctx, gx0, gy0, gw, 18, '#3a2416');
  rect(ctx, gx0 + 1, gy0 + 1, gw - 2, 17, '#6a4426');
  for (let x = gx0 + 3; x < gx0 + gw - 2; x += 4) rect(ctx, x, gy0 + 2, 1, 15, '#4a2e18');
  rect(ctx, gx0 + gw / 2 - 1, gy0 + 9, 2, 2, '#e2b04a');
  rect(ctx, gx0 - 2, gy0 - 3, gw + 4, 3, '#77726a');
}

let mapCache: { key: string; canvas: HTMLCanvasElement } | null = null;

function buildMap(v: View): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = v.cols * T; canvas.height = v.rows * T;
  const ctx = canvas.getContext('2d')!;
  const inBoard = (tx: number, ty: number) => tx >= v.bx && tx < v.bx + BOARD && ty >= v.by && ty < v.by + BOARD;
  const nearCastle = (tx: number, ty: number) => tx >= v.bx - CASTLE_W - 1 && tx < v.bx && ty >= v.by + 1 && ty < v.by + BOARD - 1;
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) {
    const x0 = tx * T, y0 = ty * T;
    if (ty === v.rows - 1 && !inBoard(tx, ty)) { water(ctx, x0, y0); continue; }
    grass(ctx, x0, y0);
    if (!inBoard(tx, ty)) continue;
    const i = tx - v.bx, j = ty - v.by;
    const ring = i === 0 || j === 0 || i === BOARD - 1 || j === BOARD - 1;
    if (ring) road(ctx, x0, y0, [j === 0, i === BOARD - 1, j === BOARD - 1, i === 0]);
    else camp(ctx, x0, y0);
  }
  // 순환로 안쪽 가장자리: 진지와 길 사이 낮은 돌 턱
  const ix0 = (v.bx + 1) * T, iy0 = (v.by + 1) * T, iw = COLS * T, ih = ROWS * T;
  rect(ctx, ix0 - 2, iy0 - 2, iw + 4, 2, '#6e6252'); rect(ctx, ix0 - 2, iy0 + ih, iw + 4, 2, '#4a3e30');
  rect(ctx, ix0 - 2, iy0, 2, ih, '#6e6252'); rect(ctx, ix0 + iw, iy0, 2, ih, '#4a3e30');
  // 황건 진영: 출발점(왼쪽 위 모퉁이) 바깥의 누런 막사와 길
  const sx0 = v.bx * T, sy0 = v.by * T;
  for (let y = sy0 - T; y > -T; y -= T) road(ctx, sx0, y, [false, true, false, true]);
  if (v.by >= 1) { tent(ctx, sx0 - 22, sy0 - 20, '#e8c84a', '#8a5a1a'); tent(ctx, sx0 + 26, sy0 - 22, '#e8c84a', '#8a5a1a'); }
  // 숲, 바위, 막사
  for (let ty = 0; ty < v.rows - 1; ty++) for (let tx = 0; tx < v.cols; tx++) {
    if (inBoard(tx, ty) || nearCastle(tx, ty)) continue;
    if (tx === v.bx && ty < v.by) continue;
    const n = hash(tx, ty, 70);
    if (n < 0.42) { pine(ctx, tx * T + 4 + Math.floor(hash(tx, ty, 71) * 4), ty * T + 4, n < 0.2); if (n < 0.15) pine(ctx, tx * T - 4, ty * T + 10, true); }
    else if (n < 0.5) rock(ctx, tx * T + 7, ty * T + 12);
  }
  castle(ctx, v);
  for (let k = 0; k < 2; k++) tent(ctx, (v.bx - CASTLE_W) * T + 4 + k * 26, (v.by + BOARD - 2) * T + 6);
  return canvas;
}

// ───────────────────────── 인물 ─────────────────────────

const ENEMY_LOOK: Record<EnemyKind, Look> = {
  soldier: { glyph: '', robe: '#8a6a44', trim: '#5a4630', hat: 'bandana', hatColor: '#efc21a', weapon: 'hoe' },
  brute: { glyph: '', robe: '#6a5136', trim: '#3a2c1c', hat: 'bandana', hatColor: '#efc21a', weapon: 'mallet', bulk: 1.3, beard: 'full', beardColor: '#3a2c1c' },
  rider: { glyph: '', robe: '#7a5a3a', trim: '#efc21a', hat: 'bandana', hatColor: '#efc21a', weapon: 'spear', horse: '#8a6a44' },
  zhangbao: { glyph: '', robe: '#5a3a7a', trim: '#efc21a', hat: 'scholar', hatColor: '#c9a21a', weapon: 'sword', beard: 'goatee', beardColor: INK },
  zhangliang: { glyph: '', robe: '#2f3a5a', trim: '#efc21a', armor: '#8a7a50', hat: 'scholar', hatColor: '#c9a21a', weapon: 'staff', beard: 'full', beardColor: INK, bulk: 1.2 },
  zhangjiao: { glyph: '', robe: '#d9a92a', trim: '#7a1f1f', hat: 'crown', hatColor: '#efc21a', weapon: 'staff', beard: 'long', beardColor: '#e8e6df' },
};
const CLUB_SOLDIER: Look = { ...ENEMY_LOOK.soldier, weapon: 'club' };

interface Overlay { glyphs: { x: number; y: number; text: string; size: number }[]; stars: { x: number; y: number; n: number }[]; names: { x: number; y: number; text: string }[] }

function drawGeneral(ctx: Ctx, v: View, unit: Unit, r: number, c: number, t: number, sinceShot: number, ov: Overlay) {
  const def = UNIT_BY_ID[unit.id];
  const look = LOOKS[unit.id];
  const frame: Frame = sinceShot >= 0 && sinceShot < 0.22 ? 'attack' : 'idle';
  const img = sprite(unit.id, look, frame, { banner: FACTIONS[def.faction].color });
  const bob = Math.floor(t * 1.6 + unit.uid * 0.37) % 2 === 0 ? 0 : -1;
  const x = gx(v, c + 0.5) - SPRITE_W / 2, feet = gy(v, r + 1) - 3;
  const y = feet - FEET_Y + bob;
  if (unit.star === 3) { ctx.fillStyle = '#ffd76a66'; ctx.fillRect(x + 11, feet - 1, 18, 3); }
  ctx.fillStyle = '#00000050'; ctx.fillRect(x + 12, feet, 16, 2);
  ctx.drawImage(img, x, y);
  const g = look.horse ? FLAG_GLYPH_MOUNTED : FLAG_GLYPH;
  ov.glyphs.push({ x: x + g.x, y: y + g.y, text: look.glyph, size: 7 });
  ov.stars.push({ x: x + 22, y: y + (look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) - 4, n: unit.star });
}

function drawEnemy(ctx: Ctx, v: View, e: Enemy, t: number, ov: Overlay) {
  const info = ENEMIES[e.kind];
  const look = e.kind === 'soldier' && e.eid % 2 ? CLUB_SOLDIER : ENEMY_LOOK[e.kind];
  const frame: Frame = Math.floor(t * 5 + e.eid) % 2 ? 'walk' : 'idle';
  const img = sprite(e.kind + (look === CLUB_SOLDIER ? '-club' : ''), look, frame, { banner: info.boss ? '#efc21a' : undefined, enemy: true });
  const p = enemyPos(e);
  // 진행 방향을 바라본다: 위 변은 오른쪽, 아래 변은 왼쪽, 세로 변은 직전 방향 유지.
  const ahead = pathPoint(e.d + 0.3);
  const faceLeft = ahead.x < p.x - 0.01 || (Math.abs(ahead.x - p.x) < 0.01 && p.x < 0);
  const k = info.boss ? 1.4 : 1;
  const cx = gx(v, p.x), feet = gy(v, p.y) + 9;
  const w = SPRITE_W * k, h = SPRITE_H * k;
  const x = Math.round(cx - w / 2), y = Math.round(feet - FEET_Y * k);
  ctx.fillStyle = '#00000050'; ctx.fillRect(cx - 8 * k, feet, 16 * k, 2);
  ctx.save();
  if (faceLeft) { ctx.translate(x + w, y); ctx.scale(-1, 1); } else ctx.translate(x, y);
  ctx.drawImage(img, 0, 0, w, h);
  if (t - e.hitAt < 0.08) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(img, 0, 0, w, h); }
  ctx.restore();
  if (info.boss) { const fx = faceLeft ? x + w - FLAG_GLYPH.x * k : x + FLAG_GLYPH.x * k; ov.glyphs.push({ x: fx, y: y + FLAG_GLYPH.y * k, text: '天', size: 9 }); }
  if (e.hp < e.maxHp || info.boss) {
    const bw = info.boss ? 26 : 14, by = y + (look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) * k - 4;
    rect(ctx, cx - bw / 2 - 1, by - 1, bw + 2, 4, INK);
    rect(ctx, cx - bw / 2, by, bw, 2, '#4a1a14');
    rect(ctx, cx - bw / 2, by, Math.max(0, bw * e.hp / e.maxHp), 2, info.boss ? '#e0483d' : '#f0c64a');
    if (info.boss) ov.names.push({ x: cx, y: by - 3, text: info.name });
  }
}

function castleFlags(ctx: Ctx, v: View, t: number, ov: Overlay) {
  const doorY = gy(v, pathPoint(CASTLE_D).y);
  const right = v.bx * T + 4, x0 = right - CASTLE_W * T + 6;
  for (const fx of [x0 + 2, right - 6]) {
    const top = doorY - T * 2.2 - 14;
    line(ctx, fx, top, fx, top + 20, '#4a3020');
    for (let i = 0; i < 11; i++) {
      const wave = Math.round(Math.sin(t * 4 + i * 0.7 + fx));
      rect(ctx, fx + 1 + i, top + wave, 1, 10, i === 10 ? '#8e231d' : '#c4342c');
      dot(ctx, fx + 1 + i, top + wave, '#e8b040');
    }
    ov.glyphs.push({ x: fx + 6.5, y: top + 5, text: '漢', size: 8 });
  }
}

// ───────────────────────── 진형 ─────────────────────────

function formationLines(ctx: Ctx, v: View, a: Analysis, t: number) {
  const on = Math.floor(t * 3) % 2 === 0;
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [gx(v, c + 0.5), gy(v, r + 0.75)] as const);
    const segs = pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as const).slice(0, f.id === 'fish' ? pts.length : pts.length - 1);
    for (const [[x0, y0], [x1, y1]] of segs) {
      line(ctx, x0, y0 + 1, x1, y1 + 1, '#3a2410');
      line(ctx, x0, y0, x1, y1, on ? '#ffd76a' : '#e2b04a');
    }
    for (const [x, y] of pts) { rect(ctx, x - 2, y - 2, 5, 4, '#b8322a'); dot(ctx, x, y - 1, '#ffd76a'); }
  }
}

// ───────────────────────── 그리기 ─────────────────────────

export interface DrawInput {
  state: RunState;
  analysis: Analysis;
  t: number;
  selected: { r: number; c: number } | null;
  holding: boolean;
  calm: boolean;
  dpr: number;
}

let world: HTMLCanvasElement | null = null;
const SHOT: Record<Role, string> = { spear: '#fbf6ea', cavalry: '#ffe1a0', archer: '#efe3c2', strategist: '#c8b0ff' };

export function draw(screen: Ctx, v: View, input: DrawInput) {
  const { state: s, analysis, selected, holding } = input;
  const t = input.calm ? 0 : input.t;
  const plan = s.phase === 'plan';
  const bt = s.time;
  const key = `${v.cols}x${v.rows}:${v.bx}:${v.by}`;
  if (mapCache?.key !== key) mapCache = { key, canvas: buildMap(v) };
  if (!world || world.width !== v.cols * T || world.height !== v.rows * T) {
    world = document.createElement('canvas');
    world.width = v.cols * T; world.height = v.rows * T;
  }
  const ctx = world.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(mapCache.canvas, 0, 0);
  const ov: Overlay = { glyphs: [], stars: [], names: [] };
  castleFlags(ctx, v, t, ov);

  // 성이 맞으면 성벽이 붉게 번쩍인다.
  const lastLeak = s.fx.reduce((m, f) => (f.kind === 'text' && f.tone === 'leak' ? Math.max(m, f.at) : m), -9);
  if (bt - lastLeak < 0.3 && !plan) {
    ctx.globalAlpha = 0.45 * (1 - (bt - lastLeak) / 0.3);
    const right = v.bx * T + 4;
    rect(ctx, right - CASTLE_W * T + 5, gy(v, pathPoint(CASTLE_D).y) - T * 2.2, CASTLE_W * T - 4, T * 3.8, '#ff3a2a');
    ctx.globalAlpha = 1;
  }

  if (plan && holding) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = gx(v, c), y = gy(v, r);
      for (let i = 2; i < T - 2; i += 3) { dot(ctx, x + i, y + 1, '#ffd76a'); dot(ctx, x + i, y + T - 2, '#ffd76a'); dot(ctx, x + 1, y + i, '#ffd76a'); dot(ctx, x + T - 2, y + i, '#ffd76a'); }
    }
  }
  if (selected) {
    const x = gx(v, selected.c), y = gy(v, selected.r);
    ctx.fillStyle = '#ffd76a40'; ctx.fillRect(x, y, T, T);
    const blink = Math.floor(t * 4) % 2 ? '#ffffff' : '#ffd76a';
    rect(ctx, x, y, T, 1, blink); rect(ctx, x, y + T - 1, T, 1, blink); rect(ctx, x, y, 1, T, blink); rect(ctx, x + T - 1, y, 1, T, blink);
  }

  formationLines(ctx, v, analysis, t);

  const lastShot = new Map<string, number>();
  for (const f of s.fx) if (f.kind === 'shot') lastShot.set(`${f.r}:${f.c}`, f.at);
  // 깊이 순서: 화면 위쪽(발 높이가 작은 것)부터 그려 아래 인물이 위 인물을 덮게 한다.
  const actors: { y: number; draw: () => void }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) actors.push({ y: gy(v, r + 1), draw: () => drawGeneral(ctx, v, unit, r, c, t, plan ? -9 : bt - (lastShot.get(`${r}:${c}`) ?? -9), ov) });
  }
  for (const e of s.enemies) actors.push({ y: gy(v, enemyPos(e).y) + 9, draw: () => drawEnemy(ctx, v, e, input.calm ? 0 : bt, ov) });
  actors.sort((p, q) => p.y - q.y).forEach(a => a.draw());

  const texts: { x: number; y: number; text: string; color: string; age: number }[] = [];
  for (const f of s.fx) {
    const age = bt - f.at;
    if (f.kind === 'shot' && age < 0.25) {
      const fx0 = gx(v, f.c + 0.8), fy0 = gy(v, f.r + 0.3);
      const tx = gx(v, f.tx), ty = gy(v, f.ty) - 4;
      const k = Math.min(1, age / 0.14);
      if (f.role === 'archer' && k < 1) {
        const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k - Math.sin(k * Math.PI) * 10;
        const ang = Math.atan2(ty - fy0, tx - fx0);
        line(ctx, x - Math.cos(ang) * 6, y - Math.sin(ang) * 6, x, y, '#6a4a2a'); dot(ctx, x + Math.cos(ang), y + Math.sin(ang), '#e6eaef');
      } else if (f.role === 'strategist') {
        const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k;
        ctx.globalAlpha = k < 1 ? 1 : Math.max(0, 1 - (age - 0.14) / 0.11);
        rect(ctx, x - 3, y - 3, 6, 6, f.crit ? '#ff9a6a88' : '#9a7aff88'); rect(ctx, x - 1, y - 1, 3, 3, '#ffffff');
        ctx.globalAlpha = 1;
      } else if (f.role === 'spear' || f.role === 'cavalry') {
        const col = f.crit ? '#ff8a5a' : SHOT[f.role];
        if (Math.floor(age / 0.06) % 2 === 0) {
          if (f.role === 'cavalry') for (let i = -5; i <= 5; i++) dot(ctx, tx + Math.round(Math.sqrt(36 - i * i)) - 3, ty + i, col);
          else { line(ctx, tx - 8, ty + 2, tx + 3, ty - 2, col); line(ctx, tx - 8, ty + 3, tx + 3, ty - 1, col); }
        }
      }
      if (f.crit && age < 0.05) texts.push({ x: tx, y: ty - 10, text: '회심!', color: '#ff9a6a', age });
    } else if (f.kind === 'poof' && age < 0.45) {
      const x = gx(v, f.x), y = gy(v, f.y) + 4;
      const d = Math.round(age * (f.boss ? 50 : 26));
      for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.4]]) {
        const sz = f.boss ? 4 : 3;
        rect(ctx, x + ax * d - sz / 2, y + ay * d * 0.6 - age * 12, sz, sz, age < 0.2 ? '#e8dcc0' : '#a8987a');
      }
    } else if (f.kind === 'fire' && age < 1.1) {
      // 화공: 순환로 위가 불바다가 된다.
      const frame = Math.floor(age * 12);
      for (let i = 0; i < 90; i++) {
        if (hash(i, frame, 80) < age / 1.1) continue;
        const p = pathPoint(hash(i, 0, 81) * 28);
        const x = gx(v, p.x) + Math.floor((hash(i, 1, 82) - 0.5) * 16), y = gy(v, p.y) + Math.floor((hash(i, 2, 84) - 0.2) * 14);
        const hgt = 4 + Math.floor(hash(i, frame, 83) * 6);
        for (let j = 0; j < hgt; j++) {
          const wdt = j < hgt - 3 ? 3 : j < hgt - 1 ? 2 : 1;
          rect(ctx, x - Math.floor(wdt / 2), y - j, wdt, 1, j < 2 ? '#ff4a10' : j < hgt - 2 ? '#ffa21a' : '#fff2a0');
        }
      }
    } else if (f.kind === 'text' && age < 0.9) {
      texts.push({ x: gx(v, f.x), y: gy(v, f.y) - 12 - age * 12, text: f.text, color: f.tone === 'leak' ? '#ff5a4a' : '#ffd760', age });
    }
  }

  screen.save();
  screen.imageSmoothingEnabled = false;
  screen.fillStyle = '#1a2a14';
  screen.fillRect(0, 0, v.w, v.h);
  screen.drawImage(world, Math.round(v.offX), Math.round(v.offY), world.width * v.scale, world.height * v.scale);

  // 글자 덧쓰기
  screen.textAlign = 'center'; screen.textBaseline = 'middle';
  for (const g of ov.glyphs) {
    screen.font = `800 ${Math.max(8, Math.round(v.scale * g.size))}px ${SERIF}`;
    screen.fillStyle = '#fbf2dc'; screen.fillText(g.text, sx(v, g.x), sy(v, g.y) + 1);
  }
  screen.font = `900 ${Math.max(9, Math.round(v.scale * 5))}px sans-serif`;
  for (const st of ov.stars) {
    const text = '★'.repeat(st.n);
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(text, sx(v, st.x), sy(v, st.y));
    screen.fillStyle = st.n === 3 ? '#ffd76a' : st.n === 2 ? '#e8edf2' : '#d79a5a';
    screen.fillText(text, sx(v, st.x), sy(v, st.y));
  }
  screen.font = `${Math.max(11, Math.round(v.scale * 5.5))}px ${PIXEL}`;
  for (const f of analysis.formations) {
    const [r, c] = f.cells[0];
    const x = sx(v, gx(v, c + 0.5)), y = sy(v, gy(v, r + 1) - 1);
    const w = screen.measureText(f.name).width + 10, hh = Math.max(14, v.scale * 7);
    screen.fillStyle = '#b8322a'; screen.fillRect(x - w / 2, y - hh / 2, w, hh);
    screen.strokeStyle = '#ffd76a'; screen.lineWidth = 2; screen.strokeRect(x - w / 2, y - hh / 2, w, hh);
    screen.fillStyle = '#fbf2dc'; screen.fillText(f.name, x, y + 1);
  }
  for (const n of ov.names) {
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(n.text, sx(v, n.x), sy(v, n.y) - 8);
    screen.fillStyle = '#ffe27a'; screen.fillText(n.text, sx(v, n.x), sy(v, n.y) - 8);
  }
  screen.font = `${Math.max(12, Math.round(v.scale * 6))}px ${PIXEL}`;
  for (const tx of texts) {
    screen.globalAlpha = Math.max(0, 1 - tx.age / 0.9);
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(tx.text, sx(v, tx.x), sy(v, tx.y));
    screen.fillStyle = tx.color; screen.fillText(tx.text, sx(v, tx.x), sy(v, tx.y));
  }
  screen.restore();
}

/** 초상: 도트 스프라이트를 그대로 키운다. full이면 온몸(깃발·말 포함), 아니면 머리와 가슴만. */
export function drawBust(canvas: HTMLCanvasElement, id: string, opts: { star?: number; full?: boolean; t?: number } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 48, h = canvas.clientHeight || w;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  const look = LOOKS[id];
  const def = UNIT_BY_ID[id];
  const banner = def ? FACTIONS[def.faction].color : '#c9433a';
  if (opts.full) {
    const frame: Frame = opts.t !== undefined && Math.floor(opts.t * 0.8) % 4 === 3 ? 'attack' : 'idle';
    const img = sprite(id, look, frame, { banner });
    const k = Math.max(1, Math.floor(Math.min(w / SPRITE_W, h / SPRITE_H)));
    const dx = Math.round((w - SPRITE_W * k) / 2), dy = Math.round(h - SPRITE_H * k);
    ctx.drawImage(img, dx, dy, SPRITE_W * k, SPRITE_H * k);
    const g = look.horse ? FLAG_GLYPH_MOUNTED : FLAG_GLYPH;
    ctx.font = `800 ${Math.round(k * 7)}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbf2dc'; ctx.fillText(look.glyph, dx + g.x * k, dy + g.y * k + 1);
    return;
  }
  const img = sprite(`${id}-bust`, { ...look, horse: undefined }, 'idle');
  const b = BUST;
  const k = Math.min(w / b.w, h / b.h);
  ctx.drawImage(img, b.x, b.y, b.w, b.h, (w - b.w * k) / 2, (h - b.h * k) / 2, b.w * k, b.h * k);
}
