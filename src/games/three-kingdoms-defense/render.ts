import { COLS, ENEMIES, FACTIONS, FIELD_END, ROWS, UNIT_BY_ID, type EnemyKind, type Role } from './data';
import { gridIndex, type Analysis, type Enemy, type RunState, type Unit } from './engine';
import { LOOKS, type Look } from './looks';
import { BUST, FLAG_GLYPH, FLAG_GLYPH_MOUNTED, HEAD_TOP, sprite, SPRITE_H, SPRITE_W, type Frame } from './sprites';

/**
 * 16×16 도트 타일 세계를 작은 캔버스에 그리고, 화면에서 정수배로 키운다(번짐 없이).
 * 글자(깃발 한자, ★, 이름, 숫자)만 키운 뒤 화면 해상도로 덧쓴다.
 *
 * 세계 칸: [성 안 지붕 padL] [성벽 1] [진지 5] [들판 F]. 들판 칸 수 F는 화면 너비에 맞춰 늘거나 준다.
 * 적의 논리 위치(COLS~FIELD_END)는 들판 F칸에 고르게 펼친다.
 */
const T = 16;
/** 레인 한 줄의 높이. 타일 1.5장이라 위아래 장수가 덜 겹친다. */
const LH = 24;
const FIELD = FIELD_END - COLS;
const INK = '#1b1512';
const SERIF = "'Nanum Myeongjo', Batang, serif";
const PIXEL = "Galmuri11, 'Nanum Myeongjo', sans-serif";

export interface View {
  w: number; h: number; scale: number;
  cols: number; rows: number;
  /** 성벽 칸, 진지 첫 칸, 들판 칸 수, 첫 레인의 위쪽 화소. */
  wallC: number; gridC: number; F: number; laneTop: number;
  /** 세계 (0,0)이 화면에서 놓이는 자리. */
  offX: number; offY: number;
}

export function viewOf(w: number, h: number): View {
  const needH = ROWS * LH + T * 1.6;
  let scale = Math.min(w / (T * 17.5), h / needH);
  // 좁은 화면: 들판을 줄여서라도 진지 칸을 손가락으로 누를 만큼 키운다.
  if (scale * T < 46) scale = Math.min(h / needH, w / (T * 10.5));
  scale = scale >= 3 ? Math.floor(scale) : Math.max(1, Math.floor(scale * 4) / 4);
  const cols = Math.ceil(w / (T * scale));
  const worldH = Math.ceil(h / scale) + T;
  const padL = cols >= 20 ? 2 : cols >= 18 ? 1 : 0;
  const wallC = padL, gridC = padL + 1;
  const F = Math.max(4, cols - gridC - COLS);
  // 레인 위 여백이 타일 경계에 맞도록 16의 배수로.
  const laneTop = Math.max(T, Math.round((worldH - ROWS * LH) / 2 / T) * T);
  const rows = Math.ceil((laneTop * 2 + ROWS * LH) / T);
  const worldW = (gridC + COLS + F) * T * scale;
  const offX = Math.floor(w - worldW);
  const offY = Math.round(h / 2 - (laneTop + (ROWS * LH) / 2) * scale);
  return { w, h, scale, cols: gridC + COLS + F, rows, wallC, gridC, F, laneTop, offX, offY };
}

/** 논리 x(0~FIELD_END)를 세계 화소 x로. */
const wx = (v: View, x: number) => (v.gridC + (x <= COLS ? x : COLS + ((x - COLS) * v.F) / FIELD)) * T;
const laneY = (v: View, lane: number) => v.laneTop + lane * LH;
const sx = (v: View, x: number) => v.offX + x * v.scale;
const sy = (v: View, y: number) => v.offY + y * v.scale;

export function cellAt(v: View, x: number, y: number): { r: number; c: number } | null {
  const c = Math.floor(((x - v.offX) / v.scale) / T) - v.gridC;
  const r = Math.floor(((y - v.offY) / v.scale - v.laneTop) / LH);
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? { r, c } : null;
}

// ───────────────────────── 화소 도구 ─────────────────────────

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function stamp(ctx: CanvasRenderingContext2D, rows: readonly string[], ox: number, oy: number, pal: Record<string, string>) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(ctx, ox + x, oy + y, pal[row[x]]); });
}
function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), stx = x0 < x1 ? 1 : -1, sty = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 2000; guard++) {
    dot(ctx, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += stx; }
    if (e2 <= dx) { err += dx; y0 += sty; }
  }
}

// ───────────────────────── 지형 타일 ─────────────────────────

const GRASS = ['#5c8a3a', '#64943f', '#567f35', '#5c8a3a'];
const DIRT = ['#b8955c', '#ad8a52', '#c29f66', '#b8955c'];

function grassTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  const tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
  rect(ctx, x0, y0, T, T, GRASS[0]);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const n = hash(x0 + x, y0 + y, 1);
    if (n < 0.18) dot(ctx, x0 + x, y0 + y, GRASS[1 + Math.floor(n * 11) % 2]);
  }
  // 풀포기 몇 개
  for (let i = 0; i < 2; i++) {
    const gx = x0 + Math.floor(hash(tx, ty, 10 + i) * 13) + 1, gy = y0 + Math.floor(hash(tx, ty, 20 + i) * 12) + 3;
    dot(ctx, gx, gy, '#3f6a2a'); dot(ctx, gx + 2, gy, '#3f6a2a'); dot(ctx, gx + 1, gy - 1, '#78a84a');
  }
  if (hash(tx, ty, 3) < 0.08) { const fx = x0 + 4 + Math.floor(hash(tx, ty, 4) * 8), fy = y0 + 4 + Math.floor(hash(tx, ty, 5) * 8); dot(ctx, fx, fy, hash(tx, ty, 6) < 0.5 ? '#f2e27a' : '#f0a0b8'); }
}

/** 레인 한 칸(16×24): 가운데 흙길, 위아래 가장자리는 풀이 들쭉날쭉 침범한다. 바퀴 자국 두 줄. */
function roadTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  const tx = Math.floor(x0 / T);
  for (let y = 4; y < 20; y++) for (let x = 0; x < T; x++) {
    const edge = y === 4 || y === 19 ? hash(x0 + x, y0 + y, 7) < 0.5 : y === 5 || y === 18 ? hash(x0 + x, y0 + y, 8) < 0.15 : false;
    if (edge) continue;
    const n = hash(x0 + x, y0 + y, 2);
    dot(ctx, x0 + x, y0 + y, n < 0.12 ? DIRT[1] : n < 0.2 ? DIRT[2] : DIRT[0]);
  }
  for (const ry of [9, 14]) for (let x = 0; x < T; x++) if (hash(x0 + x, ry, 9) < 0.7) dot(ctx, x0 + x, y0 + ry, '#9c7a48');
  if (hash(tx, y0, 11) < 0.4) { const px = x0 + Math.floor(hash(tx, y0, 12) * 14), py = y0 + 7 + Math.floor(hash(tx, y0, 13) * 10); dot(ctx, px, py, '#8a8070'); dot(ctx, px + 1, py, '#c9c0ae'); }
}

const PINE = ['......kk......', '.....kgGk.....', '....kgggGk....', '.....kgGk.....', '....kggggGk...', '...kgggggGGk..', '....kgggGGk...', '...kgggggGGk..', '..kgggggggGGk.', '.kkkkkkkkkkkkk', '......kbk.....', '......kbk.....'];
function pine(ctx: CanvasRenderingContext2D, x: number, y: number, tone: number) {
  stamp(ctx, PINE, x, y, { k: '#173018', g: tone ? '#2f5a2c' : '#356634', G: '#22432a', b: '#5a3a22' });
}
const ROCK = ['..kkkk..', '.kwwggk.', 'kwgggggk', 'kgggggGk', '.kGGGGk.', '..kkkk..'];
function rock(ctx: CanvasRenderingContext2D, x: number, y: number) { stamp(ctx, ROCK, x, y, { k: '#3a3632', w: '#c9c4bc', g: '#9a958c', G: '#6e6a62' }); }

const TENT = ['.......r........', '.......kk.......', '......kwwk......', '.....kwwwwk.....', '....kwwwwwwk....', '...kwwwkwwwwk...', '..kwwwkkkwwwwk..', '.kwwwwkkkwwwwwk.', 'kwwwwwkkkwwwwwwk', 'kkkkkkkkkkkkkkkk'];
function tent(ctx: CanvasRenderingContext2D, x: number, y: number) { stamp(ctx, TENT, x, y, { k: '#4a3626', w: '#e8dcc0', r: '#c4342c' }); dot(ctx, x + 8, y, '#c4342c'); dot(ctx, x + 9, y, '#c4342c'); }

function waterTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  const tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
  rect(ctx, x0, y0, T, T, '#3d6fa8');
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (hash(x0 + x, y0 + y, 30) < 0.08) dot(ctx, x0 + x, y0 + y, '#2f5c90');
  for (let i = 0; i < 2; i++) { const wx0 = x0 + Math.floor(hash(tx, ty, 31 + i) * 11), wy = y0 + 3 + Math.floor(hash(tx, ty, 33 + i) * 10); rect(ctx, wx0, wy, 4, 1, '#8ab8e8'); }
  for (let x = 0; x < T; x++) { dot(ctx, x0 + x, y0, '#7a6a48'); if (hash(x0 + x, y0, 35) < 0.6) dot(ctx, x0 + x, y0 + 1, '#a08a5a'); }
}

/** 성벽: 회색 벽돌, 오른쪽 가장자리에 여장. */
function wallTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  rect(ctx, x0, y0, T, T, '#8f8a80');
  for (let y = 0; y < T; y += 4) {
    rect(ctx, x0, y0 + y, T, 1, '#6c675e');
    for (let x = (y / 4) % 2 ? 0 : 4; x < 12; x += 8) rect(ctx, x0 + x, y0 + y, 1, 4, '#6c675e');
    for (let x = 0; x < 12; x++) if (hash(x0 + x, y0 + y, 40) < 0.1) dot(ctx, x0 + x, y0 + y + 2, '#a8a399');
  }
  rect(ctx, x0 + 11, y0, 1, T, '#5a554c');
  rect(ctx, x0 + 12, y0, 4, T, '#a7a296');
  for (let y = 0; y < T; y += 6) rect(ctx, x0 + 13, y0 + y, 3, 3, '#c2bdb2');
}

const ROOF = ['#4a5566', '#56627a', '#3c4656'];
function roofTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  const tx = Math.floor(x0 / T), ty = Math.floor(y0 / T);
  const house = hash(tx, ty, 50) < 0.35;
  rect(ctx, x0, y0, T, T, house ? '#7a6a52' : ROOF[0]);
  if (house) { rect(ctx, x0 + 2, y0 + 6, 12, 9, '#d8c49a'); rect(ctx, x0 + 3, y0 + 7, 2, 8, '#a8322a'); rect(ctx, x0 + 11, y0 + 7, 2, 8, '#a8322a'); rect(ctx, x0 + 6, y0 + 9, 4, 6, '#3a2a1e'); rect(ctx, x0, y0 + 2, T, 4, ROOF[2]); rect(ctx, x0, y0 + 2, T, 1, ROOF[1]); return; }
  for (let y = 0; y < T; y += 3) { rect(ctx, x0, y0 + y, T, 1, ROOF[2]); for (let x = 1; x < T; x += 4) dot(ctx, x0 + x, y0 + y + 1, ROOF[1]); }
}

/** 진지 한 칸(16×24): 판석 여섯 장. 칸 경계가 보이도록 가장자리를 어둡게. */
function campTile(ctx: CanvasRenderingContext2D, x0: number, y0: number) {
  rect(ctx, x0, y0, T, LH, '#5e5040');
  for (const [sx0, sy0] of [[1, 1], [8, 1], [1, 9], [8, 9], [1, 17], [8, 17]]) {
    const base = hash(x0 + sx0, y0 + sy0, 60) < 0.5 ? '#9c8c70' : '#8e7e63';
    rect(ctx, x0 + sx0, y0 + sy0, 7, 7, base);
    rect(ctx, x0 + sx0, y0 + sy0, 7, 1, '#b2a284');
    rect(ctx, x0 + sx0, y0 + sy0 + 6, 7, 1, '#76684f');
    if (hash(x0, y0 + sx0 + sy0, 61) < 0.25) dot(ctx, x0 + sx0 + 3, y0 + sy0 + 3, '#6e6048');
  }
  rect(ctx, x0, y0, T, 1, '#4a3e30'); rect(ctx, x0, y0, 1, LH, '#4a3e30');
}

function palisade(ctx: CanvasRenderingContext2D, v: View) {
  const x0 = (v.gridC + COLS) * T - 3;
  for (let y = laneY(v, 0) - 6; y < laneY(v, ROWS) + 4; y += 3) {
    rect(ctx, x0, y + 2, 3, 6, '#7a5230');
    dot(ctx, x0 + 1, y + 1, '#7a5230'); dot(ctx, x0 + 1, y, '#a8784a');
    dot(ctx, x0 + 2, y + 3, '#a8784a'); rect(ctx, x0, y + 7, 3, 1, '#4a3019');
  }
}

let mapCache: { key: string; canvas: HTMLCanvasElement } | null = null;

function buildMap(v: View): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = v.cols * T; canvas.height = v.rows * T;
  const ctx = canvas.getContext('2d')!;
  const fieldC = v.gridC + COLS;
  const lanesEnd = laneY(v, ROWS);
  const riverY = lanesEnd + T;
  // 1) 바탕 16×16: 성 안 지붕, 성벽, 풀
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) {
    const x0 = tx * T, y0 = ty * T;
    if (tx < v.wallC) roofTile(ctx, x0, y0);
    else if (tx === v.wallC) wallTile(ctx, x0, y0);
    else grassTile(ctx, x0, y0);
  }
  // 2) 레인: 진지 판석과 들판 흙길
  for (let lane = 0; lane < ROWS; lane++) for (let tx = v.gridC; tx < v.cols; tx++) {
    if (tx < fieldC) campTile(ctx, tx * T, laneY(v, lane)); else roadTile(ctx, tx * T, laneY(v, lane));
  }
  rect(ctx, v.gridC * T - 1, v.laneTop - 1, COLS * T + 1, 1, '#3a2e22');
  rect(ctx, v.gridC * T - 1, lanesEnd, COLS * T + 1, 1, '#3a2e22');
  // 3) 들판 아래 개울
  if (riverY + T <= canvas.height - T) for (let tx = fieldC; tx < v.cols; tx++) waterTile(ctx, tx * T, riverY);
  // 4) 진지 위아래: 막사와 무기 거치대
  for (let c = 0; c < COLS; c++) {
    const x = (v.gridC + c) * T;
    if (c % 2 === 0) tent(ctx, x, v.laneTop - T + 4);
    else { line(ctx, x + 4, v.laneTop - 10, x + 4, v.laneTop - 3, '#6a4a2a'); line(ctx, x + 9, v.laneTop - 12, x + 9, v.laneTop - 3, '#6a4a2a'); dot(ctx, x + 9, v.laneTop - 13, '#e6eaef'); dot(ctx, x + 4, v.laneTop - 11, '#e6eaef'); }
    if (c % 2 === 1) tent(ctx, x, lanesEnd + 3);
  }
  // 5) 들판 위아래 숲과 바위
  for (let tx = fieldC; tx < v.cols; tx++) for (let ty = 0; ty < v.rows; ty++) {
    const y0 = ty * T;
    if (y0 + T > v.laneTop - 2 && y0 < lanesEnd + 2) continue;
    if (y0 >= riverY - 2 && y0 < riverY + T) continue;
    const n = hash(tx, ty, 70);
    if (n < 0.55) pine(ctx, tx * T + 1 + Math.floor(hash(tx, ty, 71) * 3), y0 + 2, n < 0.3 ? 1 : 0);
    else if (n < 0.65) rock(ctx, tx * T + 4, y0 + 6);
  }
  palisade(ctx, v);
  return canvas;
}

// ───────────────────────── 인물 ─────────────────────────

const ENEMY_LOOK: Record<EnemyKind, Look> = {
  soldier: { glyph: '', robe: '#8a6a44', trim: '#5a4630', hat: 'bandana', hatColor: '#efc21a', weapon: 'hoe' },
  brute: { glyph: '', robe: '#6a5136', trim: '#3a2c1c', hat: 'bandana', hatColor: '#efc21a', weapon: 'mallet', bulk: 1.4, beard: 'full', beardColor: '#3a2c1c' },
  rider: { glyph: '', robe: '#7a5a3a', trim: '#efc21a', hat: 'bandana', hatColor: '#efc21a', weapon: 'spear', horse: '#8a6a44' },
  zhangbao: { glyph: '', robe: '#5a3a7a', trim: '#efc21a', hat: 'scholar', hatColor: '#c9a21a', weapon: 'sword', beard: 'goatee', beardColor: INK },
  zhangliang: { glyph: '', robe: '#2f3a5a', trim: '#efc21a', armor: '#8a7a50', hat: 'scholar', hatColor: '#c9a21a', weapon: 'staff', beard: 'full', beardColor: INK, bulk: 1.3 },
  zhangjiao: { glyph: '', robe: '#d9a92a', trim: '#7a1f1f', hat: 'crown', hatColor: '#efc21a', weapon: 'staff', beard: 'long', beardColor: '#e8e6df' },
};
const CLUB_SOLDIER: Look = { ...ENEMY_LOOK.soldier, weapon: 'club' };

interface Overlay { glyphs: { x: number; y: number; text: string }[]; stars: { x: number; y: number; n: number }[]; names: { x: number; y: number; text: string }[] }

function drawGeneral(ctx: CanvasRenderingContext2D, v: View, unit: Unit, r: number, c: number, t: number, sinceShot: number, ov: Overlay) {
  const def = UNIT_BY_ID[unit.id];
  const look = LOOKS[unit.id];
  const frame: Frame = sinceShot >= 0 && sinceShot < 0.22 ? 'attack' : 'idle';
  const img = sprite(unit.id, look, frame, { banner: FACTIONS[def.faction].color });
  const bob = Math.floor((t * 1.6 + unit.uid * 0.37) % 2) === 0 ? 0 : -1;
  const x = (v.gridC + c) * T + T / 2 - SPRITE_W / 2;
  const y = laneY(v, r) + LH - SPRITE_H - 2 + bob;
  if (unit.star === 3) { ctx.fillStyle = '#f2c14e55'; ctx.fillRect(x + 9, y + SPRITE_H - 3, 14, 3); }
  ctx.fillStyle = '#00000045'; ctx.fillRect(x + 10, y + SPRITE_H - 2 - bob, 12, 2);
  ctx.drawImage(img, x, y);
  const g = look.horse ? FLAG_GLYPH_MOUNTED : FLAG_GLYPH;
  ov.glyphs.push({ x: x + g.x, y: y + g.y, text: look.glyph });
  ov.stars.push({ x: x + 17, y: y + (look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) - (look.hat === 'plume' || look.hat === 'scholar' ? 7 : 4), n: unit.star });
}

function drawEnemy(ctx: CanvasRenderingContext2D, v: View, e: Enemy, t: number, ov: Overlay) {
  const info = ENEMIES[e.kind];
  const look = e.kind === 'soldier' && e.eid % 2 ? CLUB_SOLDIER : ENEMY_LOOK[e.kind];
  const frame: Frame = Math.floor(t * 5 + e.eid) % 2 ? 'walk' : 'idle';
  const img = sprite(e.kind + (look === CLUB_SOLDIER ? '-club' : ''), look, frame, { banner: info.boss ? '#efc21a' : undefined, enemy: true });
  const k = info.boss ? 1.5 : 1;
  const cx = wx(v, e.x), feet = laneY(v, e.lane) + LH - 4;
  const w = SPRITE_W * k, h = SPRITE_H * k;
  const x = Math.round(cx - w / 2), y = Math.round(feet - h);
  ctx.fillStyle = '#00000045'; ctx.fillRect(x + w * 0.3, feet - 1, w * 0.4, 2);
  ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0, w, h);
  if (t - e.hitAt < 0.08) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(img, 0, 0, w, h); }
  ctx.restore();
  if (info.boss) ov.glyphs.push({ x: x + w - FLAG_GLYPH.x * k, y: y + FLAG_GLYPH.y * k, text: '天' });
  if (e.hp < e.maxHp || info.boss) {
    const bw = info.boss ? 22 : 12, by = y + (look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) * k - 4;
    rect(ctx, cx - bw / 2 - 1, by - 1, bw + 2, 4, '#1b1512');
    rect(ctx, cx - bw / 2, by, bw, 2, '#4a1a14');
    rect(ctx, cx - bw / 2, by, Math.max(0, bw * e.hp / e.maxHp), 2, info.boss ? '#e0483d' : '#f0c64a');
    if (info.boss) ov.names.push({ x: cx, y: by - 2, text: info.name });
  }
}

function flags(ctx: CanvasRenderingContext2D, v: View, t: number, ov: Overlay) {
  // 성벽 위 漢 깃발 두 개: 천이 한 칸씩 물결친다.
  for (const lane of [0, ROWS - 1]) {
    const x = v.wallC * T + 6, y = laneY(v, lane) + 2;
    line(ctx, x, y, x, y + 16, '#4a3020');
    for (let i = 0; i < 9; i++) {
      const wave = Math.round(Math.sin(t * 4 + i * 0.7));
      rect(ctx, x + 1 + i, y + wave, 1, 9, i === 8 ? '#8e231d' : '#c4342c');
      dot(ctx, x + 1 + i, y + wave, '#e8b040');
    }
    ov.glyphs.push({ x: x + 5.5, y: y + 4.5, text: '漢' });
  }
}

// ───────────────────────── 진형 ─────────────────────────

function formationLines(ctx: CanvasRenderingContext2D, v: View, a: Analysis, t: number) {
  const on = Math.floor(t * 3) % 2 === 0;
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [(v.gridC + c) * T + 8, laneY(v, r) + 18] as const);
    const segs = pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as const).slice(0, f.id === 'fish' ? pts.length : pts.length - 1);
    for (const [[x0, y0], [x1, y1]] of segs) {
      line(ctx, x0, y0 + 1, x1, y1 + 1, '#3a2410');
      line(ctx, x0, y0, x1, y1, on ? '#ffd76a' : '#e2b04a');
    }
    for (const [x, y] of pts) { rect(ctx, x - 2, y - 1, 4, 3, '#b8322a'); dot(ctx, x - 1, y, '#ffd76a'); }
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

export function draw(screen: CanvasRenderingContext2D, v: View, input: DrawInput) {
  const { state: s, analysis, selected, holding } = input;
  const t = input.calm ? 0 : input.t;
  const plan = s.phase === 'plan';
  const bt = s.time;
  const key = `${v.cols}x${v.rows}:${v.wallC}:${v.laneTop}:${v.F}`;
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
  flags(ctx, v, t, ov);

  if (plan && holding) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = (v.gridC + c) * T, y = laneY(v, r);
      for (let i = 1; i < T - 1; i += 2) { dot(ctx, x + i, y + 1, '#ffd76a'); dot(ctx, x + i, y + LH - 2, '#ffd76a'); }
      for (let i = 1; i < LH - 1; i += 2) { dot(ctx, x + 1, y + i, '#ffd76a'); dot(ctx, x + T - 2, y + i, '#ffd76a'); }
    }
  }
  if (selected) {
    const x = (v.gridC + selected.c) * T, y = laneY(v, selected.r);
    ctx.fillStyle = '#ffd76a40'; ctx.fillRect(x, y, T, LH);
    const blink = Math.floor(t * 4) % 2 ? '#ffffff' : '#ffd76a';
    rect(ctx, x, y, T, 1, blink); rect(ctx, x, y + LH - 1, T, 1, blink); rect(ctx, x, y, 1, LH, blink); rect(ctx, x + T - 1, y, 1, LH, blink);
  }

  formationLines(ctx, v, analysis, t);

  const lastShot = new Map<string, number>();
  for (const f of s.fx) if (f.kind === 'shot') lastShot.set(`${f.r}:${f.c}`, f.at);
  // 위 레인부터 그려야 아래 인물이 위 인물의 발을 덮는다.
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const unit = s.grid[gridIndex(r, c)];
      if (unit) drawGeneral(ctx, v, unit, r, c, t, plan ? -9 : bt - (lastShot.get(`${r}:${c}`) ?? -9), ov);
    }
    for (const e of s.enemies) if (e.lane === r) drawEnemy(ctx, v, e, input.calm ? 0 : bt, ov);
  }

  const texts: { x: number; y: number; text: string; color: string; age: number }[] = [];
  for (const f of s.fx) {
    const age = bt - f.at;
    if (f.kind === 'shot' && age < 0.25) {
      const fx0 = (v.gridC + f.c) * T + 13, fy0 = laneY(v, f.r) + 10;
      const tx = wx(v, f.x), ty = laneY(v, f.lane) + 12;
      const k = Math.min(1, age / 0.14);
      if (f.role === 'archer' && k < 1) {
        const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k - Math.sin(k * Math.PI) * 6;
        line(ctx, x - 4, y, x, y, '#6a4a2a'); dot(ctx, x + 1, y, '#e6eaef'); dot(ctx, x - 4, y - 1, '#f4f1e8');
      } else if (f.role === 'strategist') {
        const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k;
        ctx.globalAlpha = k < 1 ? 1 : Math.max(0, 1 - (age - 0.14) / 0.11);
        rect(ctx, x - 2, y - 2, 4, 4, f.crit ? '#ff9a6a88' : '#9a7aff88'); rect(ctx, x - 1, y - 1, 2, 2, '#ffffff');
        ctx.globalAlpha = 1;
      } else if (f.role === 'spear' || f.role === 'cavalry') {
        const col = f.crit ? '#ff8a5a' : SHOT[f.role];
        if (Math.floor(age / 0.06) % 2 === 0) {
          if (f.role === 'cavalry') { for (let i = -3; i <= 3; i++) dot(ctx, tx + Math.round(Math.sqrt(16 - i * i)) - 2, ty + i, col); }
          else line(ctx, tx - 6, ty + 1, tx + 2, ty - 1, col);
        }
      }
      if (f.crit && age < 0.05) texts.push({ x: tx, y: ty - 6, text: '회심!', color: '#ff9a6a', age });
    } else if (f.kind === 'poof' && age < 0.45) {
      const x = wx(v, f.x), y = laneY(v, f.lane) + 16;
      const d = Math.round(age * (f.boss ? 40 : 20));
      for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.4]]) {
        const sz = f.boss ? 3 : 2;
        rect(ctx, x + ax * d - sz / 2, y + ay * d * 0.6 - age * 10, sz, sz, age < 0.2 ? '#e8dcc0' : '#a8987a');
      }
    } else if (f.kind === 'fire' && age < 1.1) {
      ctx.globalAlpha = (1 - age / 1.1) * 0.35;
      rect(ctx, (v.gridC + COLS) * T, laneY(v, 0), v.F * T, ROWS * LH, '#ff5a14');
      ctx.globalAlpha = 1;
      const frame = Math.floor(age * 12);
      for (let i = 0; i < 60; i++) {
        if (hash(i, frame, 80) < age / 1.1) continue;
        const x = (v.gridC + COLS) * T + Math.floor(hash(i, 0, 81) * v.F * T), y = laneY(v, 0) + Math.floor(hash(i, 1, 82) * ROWS * LH);
        const hgt = 3 + Math.floor(hash(i, frame, 83) * 4);
        for (let j = 0; j < hgt; j++) {
          const wdt = j < hgt - 2 ? 3 : 1;
          rect(ctx, x - Math.floor(wdt / 2), y - j, wdt, 1, j < 2 ? '#ff4a10' : j < hgt - 1 ? '#ffa21a' : '#fff2a0');
        }
      }
    } else if (f.kind === 'text' && age < 0.9) {
      texts.push({ x: wx(v, f.x), y: laneY(v, f.lane) + 2 - age * 10, text: f.text, color: f.tone === 'leak' ? '#ff5a4a' : '#ffd760', age });
    }
  }

  // 화면으로 키워 옮기기
  screen.save();
  screen.imageSmoothingEnabled = false;
  screen.fillStyle = '#1a2a14';
  screen.fillRect(0, 0, v.w, v.h);
  screen.drawImage(world, Math.round(v.offX), Math.round(v.offY), world.width * v.scale, world.height * v.scale);

  // 글자 덧쓰기: 깃발 한자, ★, 진형 이름, 보스 이름, 금·피해 숫자
  screen.textAlign = 'center'; screen.textBaseline = 'middle';
  const glyphSize = Math.max(8, Math.round(v.scale * 5.4));
  screen.font = `800 ${glyphSize}px ${SERIF}`;
  for (const g of ov.glyphs) { screen.fillStyle = '#fbf2dc'; screen.fillText(g.text, sx(v, g.x), sy(v, g.y) + 1); }
  screen.font = `900 ${Math.max(9, Math.round(v.scale * 4.2))}px sans-serif`;
  for (const st of ov.stars) {
    const text = '★'.repeat(st.n);
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(text, sx(v, st.x), sy(v, st.y));
    screen.fillStyle = st.n === 3 ? '#ffd76a' : st.n === 2 ? '#e8edf2' : '#d79a5a';
    screen.fillText(text, sx(v, st.x), sy(v, st.y));
  }
  screen.font = `${Math.max(11, Math.round(v.scale * 4.4))}px ${PIXEL}`;
  for (const f of analysis.formations) {
    const [r, c] = f.cells[0];
    const x = sx(v, (v.gridC + c) * T + 8), y = sy(v, laneY(v, r) + LH - 1);
    const w = screen.measureText(f.name).width + 10, hh = Math.max(14, v.scale * 5);
    screen.fillStyle = '#b8322a'; screen.fillRect(x - w / 2, y - hh / 2, w, hh);
    screen.strokeStyle = '#ffd76a'; screen.lineWidth = 2; screen.strokeRect(x - w / 2, y - hh / 2, w, hh);
    screen.fillStyle = '#fbf2dc'; screen.fillText(f.name, x, y + 1);
  }
  for (const n of ov.names) {
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(n.text, sx(v, n.x), sy(v, n.y) - 8);
    screen.fillStyle = '#ffe27a'; screen.fillText(n.text, sx(v, n.x), sy(v, n.y) - 8);
  }
  screen.font = `${Math.max(12, Math.round(v.scale * 5))}px ${PIXEL}`;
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
    ctx.font = `800 ${Math.round(k * 5.4)}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbf2dc'; ctx.fillText(look.glyph, dx + g.x * k, dy + g.y * k + 1);
    return;
  }
  const img = sprite(`${id}-bust`, { ...look, horse: undefined }, 'idle');
  const b = BUST;
  const k = Math.min(w / b.w, h / b.h);
  ctx.drawImage(img, b.x, b.y, b.w, b.h, (w - b.w * k) / 2, (h - b.h * k) / 2, b.w * k, b.h * k);
}

