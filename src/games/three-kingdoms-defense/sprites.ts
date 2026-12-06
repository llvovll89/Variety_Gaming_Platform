import type { Look } from './looks';
import { SKIN } from './looks';

/**
 * 도트 장수: 40×44 캔버스에 3~3.5등신 SRPG 비율로 그린다.
 * 1) 몸·머리·모자를 원래 크기 그대로 도형으로 그리고, 2) 반투명 가장자리를 잘라 화소로 만들고,
 * 3) 무기·눈·갑옷 무늬 같은 잔 화소를 찍고, 4) 바깥에 한 화소 외곽선을 두른다.
 * 그래서 장수마다 겉모습 데이터(looks.ts)만 바꾸면 같은 그림체로 나온다.
 */
export const SPRITE_W = 40;
export const SPRITE_H = 44;
/** 발밑(보병) / 말발굽(기병)이 닿는 줄. */
export const FEET_Y = 42;
/** 깃발 가운데(글자를 화면에서 덧쓸 자리), 머리 꼭대기(★ 높이). */
export const FLAG_GLYPH = { x: 8, y: 13 };
export const FLAG_GLYPH_MOUNTED = { x: 7, y: 5 };
export const HEAD_TOP = { foot: 10, mounted: 2 };
/** 초상: 머리와 가슴을 잘라 쓴다. */
export const BUST = { x: 10, y: 8, w: 22, h: 22 };

const INK = '#1b1512';

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount > 0 ? (255 - c) * amount : c * amount))));
  return `#${[f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

type Ctx = CanvasRenderingContext2D;
const poly = (ctx: Ctx, pts: [number, number][], c: string) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
const ell = (ctx: Ctx, x: number, y: number, rx: number, ry: number, c: string, a0 = 0, a1 = Math.PI * 2) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, a0, a1); if (a1 - a0 < Math.PI * 2) ctx.closePath(); ctx.fill(); };
const box = (ctx: Ctx, x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const dot = (ctx: Ctx, x: number, y: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: string) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 200; g++) {
    dot(ctx, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** 반투명 화소를 없애 도형을 화소로 만든다. */
function crisp(ctx: Ctx) {
  const img = ctx.getImageData(0, 0, SPRITE_W, SPRITE_H);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 110 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
}

/** 그림 바깥 둘레에 한 화소 외곽선. */
function outline(ctx: Ctx, color: string) {
  const img = ctx.getImageData(0, 0, SPRITE_W, SPRITE_H);
  const d = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H && d[(y * SPRITE_W + x) * 4 + 3] > 0;
  const add: number[] = [];
  for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) {
    if (solid(x, y)) continue;
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) add.push(x, y);
  }
  ctx.fillStyle = color;
  for (let i = 0; i < add.length; i += 2) ctx.fillRect(add[i], add[i + 1], 1, 1);
}

export type Frame = 'idle' | 'attack' | 'walk';

const STEEL = '#e8ecf0', STEEL_D = '#98a2ae', WOOD = '#7a5530', TASSEL = '#d23a2c';

function weapon(ctx: Ctx, kind: Look['weapon'], hx: number, hy: number, attack: boolean, trim: string) {
  const ang = attack ? -0.3 : -1.3;
  const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
  const shaft = (len: number, back = 4) => { line(ctx, hx - dx * back, hy - dy * back, hx + dx * len, hy + dy * len, WOOD); return [hx + dx * len, hy + dy * len] as const; };
  const tip = (x: number, y: number, len: number) => { for (let i = 1; i <= len; i++) { dot(ctx, x + dx * i, y + dy * i, STEEL); if (i < len) dot(ctx, x + dx * i + px, y + dy * i + py, STEEL_D); } };
  switch (kind) {
    case 'glaive': {
      const [x, y] = shaft(15);
      for (let i = 0; i <= 6; i++) { const w = i === 0 || i === 6 ? 1 : i < 3 ? 2 : 3; for (let j = 0; j < w; j++) dot(ctx, x + dx * i - px * j, y + dy * i - py * j, j === w - 1 ? STEEL_D : STEEL); }
      dot(ctx, x - dx, y - dy, '#3f9b4f'); dot(ctx, x - dx * 2 + px, y - dy * 2 + py, TASSEL); dot(ctx, x - dx * 3 + px, y - dy * 3 + py, TASSEL);
      break;
    }
    case 'snake': {
      const [x, y] = shaft(15);
      for (let i = 1; i <= 7; i++) dot(ctx, x + dx * i + px * (i % 2), y + dy * i + py * (i % 2), i === 7 ? STEEL_D : STEEL);
      dot(ctx, x + px, y + py, TASSEL); dot(ctx, x - px, y - py, TASSEL); dot(ctx, x - dx + px, y - dy + py, TASSEL);
      break;
    }
    case 'spear': {
      const [x, y] = shaft(16);
      tip(x, y, 4); dot(ctx, x + px, y + py, TASSEL); dot(ctx, x - px, y - py, TASSEL); dot(ctx, x - dx + px, y - dy + py, TASSEL);
      break;
    }
    case 'halberd': {
      const [x, y] = shaft(16);
      tip(x, y, 4);
      for (const k of [1, -1]) for (let j = 1; j <= 3; j++) dot(ctx, x + dx * (j === 3 ? 1 : 0) + px * k * j, y + dy * (j === 3 ? 1 : 0) + py * k * j, j === 3 ? STEEL_D : STEEL);
      dot(ctx, x - dx * 2 + px, y - dy * 2 + py, TASSEL);
      break;
    }
    case 'sword':
      dot(ctx, hx - dx, hy - dy, trim); line(ctx, hx - px * 2, hy - py * 2, hx + px * 2, hy + py * 2, '#e2b04a');
      line(ctx, hx + dx, hy + dy, hx + dx * 10, hy + dy * 10, STEEL); line(ctx, hx + dx + px, hy + dy + py, hx + dx * 9 + px, hy + dy * 9 + py, STEEL_D);
      break;
    case 'twin':
      for (const off of [-0.4, 0.3]) {
        const a = ang + off, ex = Math.cos(a), ey = Math.sin(a);
        line(ctx, hx + ex, hy + ey, hx + ex * 9, hy + ey * 9, STEEL);
        dot(ctx, hx + ex, hy + ey, '#e2b04a');
      }
      break;
    case 'bow': {
      const arc = [0, 1, 2, 2, 3, 3, 3, 2, 2, 1, 0];
      arc.forEach((o, i) => { dot(ctx, hx + 2 + o, hy - 5 + i, '#8a4a24'); dot(ctx, hx + 3 + o, hy - 5 + i, '#5a3014'); });
      const pull = attack ? 3 : 0;
      line(ctx, hx + 2, hy - 5, hx + 2 - pull, hy, '#efe6d0'); line(ctx, hx + 2, hy + 5, hx + 2 - pull, hy, '#efe6d0');
      if (attack) { line(ctx, hx - 3, hy, hx + 8, hy, '#c9b48a'); dot(ctx, hx + 9, hy, STEEL); }
      break;
    }
    case 'fan': {
      const fx = Math.round(hx - 2 + (attack ? 3 : 0)), fy = Math.round(hy - 8);
      const fan = ['..ww..', '.wwww.', 'wwwwww', 'wwwwww', '.wggw.', '..tt..', '..tt..'];
      fan.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(ctx, fx + x, fy + y, row[x] === 'w' ? (x + y) % 3 ? '#f6f3ec' : '#d8d0bc' : row[x] === 'g' ? '#cfc6b2' : trim); });
      break;
    }
    case 'axe': {
      const [x, y] = shaft(10, 3);
      for (let i = -1; i < 4; i++) for (let j = 1; j <= 4; j++) if (!(j === 4 && (i === -1 || i === 3))) dot(ctx, x - dx * i + px * j, y - dy * i + py * j, j >= 3 ? STEEL_D : STEEL);
      break;
    }
    case 'mallet': {
      const [x, y] = shaft(10, 3);
      for (let i = -1; i <= 3; i++) for (let j = -3; j <= 3; j++) dot(ctx, x + dx * i + px * j, y + dy * i + py * j, j === 3 || i === 3 ? '#3a3632' : '#625d58');
      break;
    }
    case 'whip':
      for (let i = 0; i <= 10; i++) { dot(ctx, hx + dx * i, hy + dy * i, i % 2 ? '#5a6068' : '#9aa2ac'); if (i % 2) dot(ctx, hx + dx * i + px, hy + dy * i + py, '#5a6068'); }
      break;
    case 'staff': {
      const [x, y] = shaft(16);
      for (let i = 0; i < 3; i++) for (let j = -1; j <= 1; j++) dot(ctx, x + dx * (i + 1) + px * j, y + dy * (i + 1) + py * j, i === 1 && j === 0 ? '#fff2b0' : '#e2b04a');
      break;
    }
    case 'club': {
      const [x, y] = shaft(8, 2);
      for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) dot(ctx, x + dx * i + px * j, y + dy * i + py * j, j === 1 ? '#4a3018' : '#6a4a2a');
      break;
    }
    case 'hoe': {
      const [x, y] = shaft(12, 3);
      for (let j = 1; j <= 4; j++) { dot(ctx, x + px * j, y + py * j, STEEL); dot(ctx, x + px * j - dx, y + py * j - dy, STEEL_D); }
      break;
    }
  }
}

function hat(ctx: Ctx, look: Look, hx: number, hy: number) {
  const c = look.hatColor, cd = shade(c, -0.3), ch = shade(c, 0.3);
  switch (look.hat) {
    case 'helmet': case 'plume': case 'feathers':
      ell(ctx, hx, hy - 1, 5.6, 5.2, c, Math.PI, Math.PI * 2);
      ell(ctx, hx - 1.5, hy - 4, 2, 1.2, ch);
      box(ctx, hx - 6, hy - 1, 12, 2, cd);
      box(ctx, hx - 6, hy + 1, 2, 4, cd);
      box(ctx, hx - 0.5, hy - 8, 1.5, 2.5, '#e2b04a');
      if (look.hat === 'plume') poly(ctx, [[hx, hy - 7], [hx - 4, hy - 11], [hx - 7, hy - 8], [hx - 5, hy - 6], [hx - 1, hy - 6]], '#c4342c');
      if (look.hat === 'feathers') {
        // 꿩깃 두 가닥: 투구 뒤로 길게 휘어 넘어간다(말 위에서도 캔버스 안에 들도록 뒤쪽으로).
        ctx.lineWidth = 1.6;
        for (const [k, col] of [[0, '#c4342c'], [1, '#e8c24a']] as const) {
          ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(hx - 1 + k * 2, hy - 6);
          ctx.bezierCurveTo(hx - 3, hy - 11, hx - 10, hy - 11, hx - 15 + k, hy - 6 - k * 2); ctx.stroke();
        }
      }
      break;
    case 'crown':
      ell(ctx, hx - 0.5, hy - 1, 5, 4.5, INK, Math.PI, Math.PI * 2);
      box(ctx, hx - 3, hy - 9, 6, 4, c === INK ? '#e2b04a' : c);
      box(ctx, hx - 5, hy - 5, 10, 1, '#e2b04a');
      box(ctx, hx - 4, hy - 10, 8, 1, shade(c === INK ? '#e2b04a' : c, -0.2));
      break;
    case 'scholar':
      ell(ctx, hx - 0.5, hy - 1, 5, 4.5, INK, Math.PI, Math.PI * 2);
      poly(ctx, [[hx - 4, hy - 4], [hx - 3.5, hy - 11], [hx + 3.5, hy - 11], [hx + 4, hy - 4]], c);
      box(ctx, hx - 3.5, hy - 8, 7, 1, ch);
      poly(ctx, [[hx - 4, hy - 5], [hx - 8, hy + 2], [hx - 7, hy + 3], [hx - 3, hy - 3]], c);
      break;
    case 'hairpin':
      ell(ctx, hx - 0.5, hy - 1, 5.2, 5, '#2a1a14', Math.PI * 0.9, Math.PI * 2.1);
      ell(ctx, hx - 3, hy - 6, 3.2, 2.6, '#2a1a14');
      poly(ctx, [[hx - 5, hy - 1], [hx - 7, hy + 6], [hx - 5, hy + 9], [hx - 3, hy + 1]], '#2a1a14');
      break;
    case 'topknot':
      ell(ctx, hx - 0.5, hy - 1, 5, 4.8, c, Math.PI, Math.PI * 2);
      ell(ctx, hx - 1, hy - 7, 2, 2, c);
      break;
    case 'bandana':
      ell(ctx, hx - 0.5, hy - 1, 5, 4.8, INK, Math.PI, Math.PI * 2);
      box(ctx, hx - 5.5, hy - 3, 11, 2.5, c);
      poly(ctx, [[hx - 5, hy - 3], [hx - 10, hy - 1], [hx - 9, hy + 1], [hx - 5, hy - 0.5]], c);
      break;
    case 'hood':
      // 녹건: 정수리와 뒤통수만 감싸고 얼굴은 드러낸다.
      ell(ctx, hx - 0.5, hy - 1.5, 5.6, 4.6, c, Math.PI * 0.9, Math.PI * 2.02);
      poly(ctx, [[hx - 5.5, hy - 2], [hx - 7.5, hy + 7], [hx - 4, hy + 6], [hx - 2.5, hy - 1]], cd);
      box(ctx, hx - 5, hy - 2.5, 10, 1.2, ch);
      ell(ctx, hx + 0.5, hy - 5, 1.3, 1.3, '#e2b04a');
      break;
  }
}

function beard(ctx: Ctx, look: Look, hx: number, hy: number) {
  const b = look.beardColor ?? INK;
  switch (look.beard) {
    case 'long': poly(ctx, [[hx - 1, hy + 2.5], [hx + 5, hy + 2.5], [hx + 4, hy + 8], [hx + 2.5, hy + 13], [hx + 1, hy + 8]], b); break;
    case 'full': poly(ctx, [[hx - 3.5, hy + 1.5], [hx - 1, hy + 2.6], [hx + 5.5, hy + 2.6], [hx + 5, hy + 6], [hx + 1, hy + 7.5], [hx - 3, hy + 5]], b); break;
    case 'goatee': poly(ctx, [[hx + 1.5, hy + 3.5], [hx + 4, hy + 3.5], [hx + 3, hy + 7]], b); box(ctx, hx + 1, hy + 2.5, 4.5, 1, b); break;
    case 'mustache': box(ctx, hx + 1, hy + 2.5, 4.5, 1, b); break;
    default:
  }
}

/** 사람 하나. (cx, feet)가 발밑 가운데. seated면 다리 없이 허리 아래를 말에 걸친다. */
function person(ctx: Ctx, look: Look, cx: number, feet: number, frame: Frame, seated: boolean, banner?: string) {
  const skin = look.skin ?? SKIN;
  const robe = look.robe, robeD = shade(robe, -0.28), robeH = shade(robe, 0.2);
  const bulk = look.bulk ?? 1;
  const hw = 5 * bulk;
  const shoulder = feet - 19, waist = feet - 12, hem = seated ? feet - 8 : feet - 3;
  const hx = cx + 1, hy = shoulder - 5;

  if (banner) {
    box(ctx, cx - 7, hy - 10, 1, seated ? 22 : 27, '#4a3020');
    poly(ctx, [[cx - 8, hy - 10], [cx - 16, hy - 10], [cx - 16, hy + 1], [cx - 12, hy - 0.5], [cx - 8, hy + 1]], banner);
    box(ctx, cx - 16, hy - 10, 8, 1, shade(banner, 0.35));
  }
  if (!seated) {
    const stride = frame === 'walk' ? 2 : 0;
    box(ctx, cx - 3 - stride, waist, 3, feet - waist, shade(robe, -0.45));
    box(ctx, cx + 1 + stride, waist, 3, feet - waist, shade(robe, -0.35));
    box(ctx, cx - 4 - stride, feet - 2, 4, 2, '#3a2a1e');
    box(ctx, cx + 1 + stride, feet - 2, 4, 2, '#3a2a1e');
  }
  const skirt = look.armor ? (seated ? hem : waist + 5) : hem;
  poly(ctx, [[cx - hw, shoulder], [cx + hw, shoulder], [cx + hw + 1.5, skirt], [cx - hw - 1.5, skirt]], robe);
  poly(ctx, [[cx - hw, shoulder], [cx - 1, shoulder], [cx - 2, skirt], [cx - hw - 1.5, skirt]], robeD);
  box(ctx, cx, shoulder, 1.5, skirt - shoulder, look.trim);
  if (look.armor) {
    const a = look.armor, ad = shade(a, -0.32), ah = shade(a, 0.3);
    poly(ctx, [[cx - hw + 0.5, shoulder], [cx + hw - 0.5, shoulder], [cx + hw, waist], [cx - hw, waist]], a);
    poly(ctx, [[cx - hw + 0.5, shoulder], [cx - 1, shoulder], [cx - 1, waist], [cx - hw, waist]], ad);
    ell(ctx, cx - hw + 0.5, shoulder + 1.5, 2.6, 2, ad);
    ell(ctx, cx + hw - 0.5, shoulder + 1.5, 2.6, 2, ah);
    box(ctx, cx - hw, waist + 1, hw * 2, skirt - waist - 1, ad);
  }
  box(ctx, cx - hw, waist - 1, hw * 2, 2, '#4a2e18');
  box(ctx, cx - hw - 1.5, shoulder + 1, 2.5, 7, robeD);
  ell(ctx, hx, hy, 4.6, 4.9, skin);
  ell(ctx, hx - 1.5, hy + 1, 2.5, 3.2, shade(skin, -0.12));
  ell(ctx, hx, hy - 1.5, 4.8, 3.6, INK, Math.PI * 0.95, Math.PI * 2.02);
  box(ctx, hx - 5, hy - 2, 3, 5, INK);
  hat(ctx, look, hx, hy);
  beard(ctx, look, hx, hy);
  const attack = frame === 'attack';
  const hand: [number, number] = [cx + hw + (attack ? 5 : 3), shoulder + 7];
  poly(ctx, [[cx + hw - 1, shoulder + 0.5], [cx + hw + 1.5, shoulder + 0.5], [hand[0], hand[1] - 1], [hand[0] - 2, hand[1]]], robeH);
  return { hx, hy, hand, shoulder, waist, cx };
}

function horse(ctx: Ctx, look: Look, cx: number, feet: number, frame: Frame) {
  const c = look.horse!, cd = shade(c, -0.28), ch = shade(c, 0.18), mane = shade(c, -0.55);
  const walk = frame === 'walk';
  const legY = feet - 8;
  for (const [x, ph] of [[-8, 0], [-5, 1], [5, 1], [8, 0]] as const) {
    const off = walk ? (ph ? 2 : -2) : 0;
    box(ctx, cx + x + off - 1, legY, 2.5, 7, ph ? cd : c);
    box(ctx, cx + x + off - 1, feet - 1.5, 2.5, 1.5, INK);
  }
  poly(ctx, [[cx - 11, feet - 14], [cx - 15, feet - 9], [cx - 14, feet - 5], [cx - 11, feet - 10]], mane);
  ell(ctx, cx, feet - 11, 11, 5, c);
  ell(ctx, cx - 1, feet - 9.5, 10, 3, cd);
  poly(ctx, [[cx + 6, feet - 14], [cx + 10, feet - 22], [cx + 15, feet - 21], [cx + 16, feet - 18], [cx + 12, feet - 17], [cx + 10, feet - 11]], c);
  poly(ctx, [[cx + 6, feet - 14], [cx + 9, feet - 22], [cx + 8, feet - 14]], mane);
  ell(ctx, cx - 2, feet - 15, 4, 1.4, ch);
  poly(ctx, [[cx - 5, feet - 16], [cx + 4, feet - 16], [cx + 3, feet - 9], [cx - 4, feet - 9]], look.trim);
}

const cache = new Map<string, HTMLCanvasElement>();

/** 한 장수(또는 적)의 한 동작 그림. 같은 열쇠는 한 번만 그린다. */
export function sprite(key: string, look: Look, frame: Frame, opts: { banner?: string; enemy?: boolean } = {}): HTMLCanvasElement {
  const id = `${key}|${frame}|${opts.banner ?? ''}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W; canvas.height = SPRITE_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const mounted = !!look.horse;
  if (mounted) horse(ctx, look, 19, FEET_Y, frame);
  const p = person(ctx, look, mounted ? 18 : 20, mounted ? FEET_Y - 8 : FEET_Y, frame, mounted, opts.banner);
  crisp(ctx);
  // 잔 화소: 눈, 눈썹, 귀, 말 눈, 갑옷 비늘
  const eye = look.eye === 'jade' ? '#2f8a6a' : INK;
  if (look.eye === 'patch') { line(ctx, p.hx - 3, p.hy - 3, p.hx + 3, p.hy - 1, INK); dot(ctx, p.hx + 1, p.hy, INK); dot(ctx, p.hx + 2, p.hy, INK); }
  else { dot(ctx, p.hx + 1, p.hy, eye); dot(ctx, p.hx + 1, p.hy + 1, eye); }
  dot(ctx, p.hx + 4, p.hy, eye); dot(ctx, p.hx + 4, p.hy + 1, eye);
  const brow = look.armor || look.beard === 'full' ? 1 : 0;
  line(ctx, p.hx, p.hy - 2 + brow, p.hx + 2, p.hy - 2, INK); line(ctx, p.hx + 3, p.hy - 2, p.hx + 5, p.hy - 2 + brow, INK);
  dot(ctx, p.hx - 2, p.hy + 1, shade(look.skin ?? SKIN, -0.3));
  if (mounted) dot(ctx, 19 + 13, FEET_Y - 20, INK);
  if (look.armor) for (let y = p.shoulder + 3; y < p.waist - 1; y += 2) for (let x = -3; x <= 3; x += 2) dot(ctx, p.cx + x + ((y / 2) % 2), y, shade(look.armor, -0.45));
  weapon(ctx, look.weapon, p.hand[0], p.hand[1], frame === 'attack', look.trim);
  dot(ctx, p.hand[0], p.hand[1], look.skin ?? SKIN);
  outline(ctx, opts.enemy ? '#2a1608' : INK);
  cache.set(id, canvas);
  return canvas;
}
