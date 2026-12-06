import type { Look } from './looks';
import { SKIN } from './looks';

/**
 * 도트 장수. 16칸 너비의 판형(머리·몸통)을 겹쳐 32×40 캔버스에 그린 뒤 화면에서 키운다.
 * 글자 한 칸이 화소 한 개다. '.'은 비움, 나머지는 겉모습 팔레트의 색이다.
 *  k 외곽선  x 머리카락  s/S 피부  e 눈  r/R 도포  t 띠·안감  a/A 갑옷  g 금  n 신
 *  h/H 모자  b 수염  m 갈기  o/O 말  w 흰색
 */
export const SPRITE_W = 32;
export const SPRITE_H = 40;
/** 보병 판형의 왼쪽 위. 판형 22줄의 마지막 줄이 캔버스 바닥(발밑)에 닿는다. */
const FOOT = { x: 8, y: 18 };
/** 깃발 글자를 화면에서 덧쓸 자리(스프라이트 좌표, 깃발 가운데). */
export const FLAG_GLYPH = { x: 6, y: 15 };
export const FLAG_GLYPH_MOUNTED = { x: 5, y: 12 };
/** 머리 꼭대기(★을 얹는 높이). */
export const HEAD_TOP = { foot: 18, mounted: 15 };

type Rows = readonly string[];

const HEAD: Rows = [
  '......kkkkk.....',
  '....kkxxxxxkk...',
  '...kxxxxxxxxxk..',
  '...kxxxxxxxxxk..',
  '..kxxxxsssssssk.',
  '..kxxxsssssssSk.',
  '..kxxsssesssesk.',
  '..kxxsssssscSsk.',
  '...kxsssssssSk..',
  '....kksssssSkk..',
];

const ROBE: Rows = [
  '.....kRrtrrk....',
  '....kRrrtrrrk...',
  '...kRRrrtrrrsk..',
  '...kRRrrtrrrkk..',
  '...kRgggggggk...',
  '...kRRrrtrrrk...',
  '..kRRrrrtrrrrk..',
  '..kRRrrrtrrrrk..',
  '..kRRrrrtrrrrk..',
  '..kkkkkkkkkkkk..',
  '....knnk.knnk...',
  '....kkkk.kkkk...',
];

const ARMOR: Rows = [
  '.....kAaaak.....',
  '...kkAaaaaakk...',
  '..kAAaaaaaaask..',
  '...kAaAaAaAakk..',
  '...kgggggggggk..',
  '...kRrrrtrrrrk..',
  '...kRrrrtrrrrk..',
  '...kRRrrtrrrrk..',
  '...kkkkkkkkkkk..',
  '....knnk.knnk...',
  '....knnk.knnk...',
  '....kkkk.kkkk...',
];

/** 걷는 둘째 그림: 발을 앞뒤로 벌린다. 몸통 판형의 마지막 두세 줄만 바꾼다. */
const STRIDE_ROBE: Rows = ['...knnk...knnk..', '...kkkk...kkkk..'];
const STRIDE_ARMOR: Rows = ['...knnk...knnk..', '...knnk...knnk..', '...kkkk...kkkk..'];

const HORSE: Rows = [
  '..................kkk...',
  '.................kmook..',
  '................kmooook.',
  '...............kmmooeok.',
  '..kk...........kmoooookk',
  '.kmmkkkkkkkkkkkkmookkkk.',
  '.kmkoooooooooooooook....',
  'kmmkoooooooooooooook....',
  'kmkkOoooooooooooooOk....',
  'km.kOOoooooooooooOOk....',
  '...kkkkkkkkkkkkkkkkk....',
  '....kOk.kOk....kOk.kOk..',
  '....kOk.kOk....kOk.kOk..',
  '....kkk.kkk....kkk.kkk..',
];
const HORSE_STRIDE: Rows = [
  '...kOk...kOk..kOk...kOk.',
  '..kOk.....kOkkOk.....kOk',
  '..kkk.....kkkkkk.....kkk',
];

/** 모자: [시작 줄(머리 판형 기준, 음수면 머리 위), 줄들]. */
const HATS: Record<Look['hat'], [number, Rows]> = {
  helmet: [-1, ['.....kkkkkk.....', '....kHhhhhhk....', '...kHhhhhhhhk...', '..kHhhhhhhhhhk..', '..kHhhhhhhhhhk..', '..kkkkkkkkkkkk..']],
  plume: [-4, ['.......trr......', '......trrrr.....', '.......kk.......', '.....kkkkkk.....', '....kHhhhhhk....', '...kHhhhhhhhk...', '..kHhhhhhhhhhk..', '..kHhhhhhhhhhk..', '..kkkkkkkkkkkk..']],
  feathers: [-1, ['.....kkkkkk.....', '....kHhhhhhk....', '...kHhhhhhhhk...', '..kHhhggghhhhk..', '..kHhhhhhhhhhk..', '..kkkkkkkkkkkk..']],
  crown: [-3, ['......kkk.......', '.....kgggk......', '....kkgggkk.....', '....kxxxxxk.....']],
  scholar: [-4, ['.....kkkkkk.....', '....khhhhhhk....', '....khHhhHhk....', '....khhhhhhk....', '...kkhhhhhhkk...', '..kHhhhhhhhhhk..']],
  hairpin: [-3, ['..kkk...........', '.kxxxk..g.......', '.kxxxxkkgkk.....', '..kxxxxxxxtk....']],
  topknot: [-2, ['......kkk.......', '.....kxxxk......', '......kxk.......']],
  bandana: [2, ['..kHhhhhhhhhhk..', 'hhkHHHHHHHHHHk..', '.hh.............']],
  hood: [-2, ['......kkkk......', '....kkhhhhkk....', '...khhhhhhhhk...', '..khhhhhhhhhhk..', '..khhhhhhhhhhk..', '..khhhhgghhhhk..', '..khhh..........', '..khhh..........', '..khh...........', '...kh...........']],
};

const BEARDS: Record<NonNullable<Look['beard']>, [number, Rows]> = {
  long: [8, ['......bbbbbb....', '.....bbbbbbb....', '......bbbbbb....', '......bbbbb.....', '.......bbbb.....', '.......bbb......', '........bb......', '........b.......']],
  full: [7, ['..........b.b...', '....bbbbbbbbb...', '....bbbbbbbbbb..', '.....bbbbbbbb...', '......b.bb.b....']],
  goatee: [8, ['........bbbb....', '.........bbb....', '..........b.....']],
  mustache: [8, ['........bbbbb...']],
  none: [0, []],
};

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount > 0 ? (255 - c) * amount : c * amount))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

type Palette = Record<string, string>;

function paletteOf(look: Look, enemy: boolean): Palette {
  const skin = look.skin ?? SKIN;
  return {
    k: enemy ? '#2a1a10' : '#1b1512',
    x: look.hat === 'hairpin' ? '#2a1a14' : '#1b1512',
    s: skin, S: shade(skin, -0.2), e: look.eye === 'jade' ? '#2f8a6a' : '#1b1512', c: '#e98a7e',
    r: look.robe, R: shade(look.robe, -0.25), t: look.trim,
    a: look.armor ?? look.robe, A: shade(look.armor ?? look.robe, -0.3),
    g: '#e2b04a', n: '#3a2a1e',
    h: look.hatColor, H: shade(look.hatColor, look.hatColor === '#1b1512' ? 0.25 : -0.25),
    b: look.beardColor ?? '#1b1512',
    m: shade(look.horse ?? '#6e4a2c', -0.5), o: look.horse ?? '#6e4a2c', O: shade(look.horse ?? '#6e4a2c', -0.25),
    w: '#f4f1e8',
  };
}

function stamp(ctx: CanvasRenderingContext2D, rows: Rows, ox: number, oy: number, pal: Palette) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = pal[ch] ?? ch;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    dot(ctx, x0, y0, color);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

const STEEL = '#e6eaef', STEEL_D = '#97a1ad', WOOD = '#7a5530', TASSEL = '#d03a2c';

/** 손(hx, hy)에서 무기를 그린다. attack이면 앞으로 내지른다. */
function weapon(ctx: CanvasRenderingContext2D, kind: Look['weapon'], hx: number, hy: number, attack: boolean, trim: string) {
  const ang = attack ? -0.25 : -1.25;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const px = -dy, py = dx; // 날이 앞·위로 서는 쪽
  const shaft = (len: number, back = 3) => { line(ctx, hx - dx * back, hy - dy * back, hx + dx * len, hy + dy * len, WOOD); return [hx + dx * len, hy + dy * len] as const; };
  const tip = (x: number, y: number, len: number) => { for (let i = 1; i <= len; i++) dot(ctx, x + dx * i, y + dy * i, i === len ? STEEL_D : STEEL); };
  switch (kind) {
    case 'glaive': {
      const [x, y] = shaft(11);
      for (let i = 0; i <= 4; i++) { dot(ctx, x + dx * i, y + dy * i, STEEL); dot(ctx, x + dx * i - px * (1 + (i > 0 && i < 4 ? 1 : 0)), y + dy * i - py * (1 + (i > 0 && i < 4 ? 1 : 0)), i % 2 ? STEEL_D : STEEL); }
      dot(ctx, x - dx, y - dy, '#3f9b4f'); dot(ctx, x - dx * 2 + px, y - dy * 2 + py, TASSEL);
      break;
    }
    case 'snake': {
      const [x, y] = shaft(11);
      for (let i = 1; i <= 5; i++) dot(ctx, x + dx * i + px * (i % 2 ? 1 : 0), y + dy * i + py * (i % 2 ? 1 : 0), i === 5 ? STEEL_D : STEEL);
      dot(ctx, x + px, y + py, TASSEL); dot(ctx, x - px, y - py, TASSEL);
      break;
    }
    case 'spear': {
      const [x, y] = shaft(12);
      tip(x, y, 3); dot(ctx, x + px, y + py, TASSEL); dot(ctx, x - px, y - py, TASSEL);
      break;
    }
    case 'halberd': {
      const [x, y] = shaft(12);
      tip(x, y, 3);
      for (const k of [1, -1]) { dot(ctx, x + px * k, y + py * k, STEEL); dot(ctx, x + px * k * 2 + dx, y + py * k * 2 + dy, STEEL_D); }
      dot(ctx, x - dx * 2 + px, y - dy * 2 + py, TASSEL);
      break;
    }
    case 'sword':
      dot(ctx, hx, hy, '#e2b04a'); line(ctx, hx + dx, hy + dy, hx + dx * 7, hy + dy * 7, STEEL); dot(ctx, hx - dx, hy - dy, trim);
      break;
    case 'twin':
      for (const off of [-0.35, 0.35]) {
        const a = ang + off, ex = Math.cos(a), ey = Math.sin(a);
        line(ctx, hx + ex, hy + ey, hx + ex * 6, hy + ey * 6, STEEL);
      }
      dot(ctx, hx, hy, '#e2b04a');
      break;
    case 'bow': {
      const arc = [0, 1, 2, 2, 2, 2, 2, 1, 0];
      arc.forEach((o, i) => dot(ctx, hx + 1 + o, hy - 4 + i, '#8a4a24'));
      line(ctx, hx + 1 - (attack ? 2 : 0), hy - 4, hx + 1 - (attack ? 2 : 0), hy + 4, '#efe6d0');
      if (attack) line(ctx, hx - 2, hy, hx + 5, hy, '#d8c8a0');
      break;
    }
    case 'fan': {
      const fan = ['.ww.', 'wwww', 'wwww', '.wt.', '..t.'];
      const fx = Math.round(hx - 1 + (attack ? 2 : 0)), fy = Math.round(hy - 5);
      fan.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(ctx, fx + x, fy + y, row[x] === 'w' ? '#f4f1e8' : trim); });
      dot(ctx, fx + 1, fy + 1, '#cfc6b2');
      break;
    }
    case 'axe': {
      const [x, y] = shaft(7, 2);
      for (let i = 0; i < 3; i++) for (let j = 1; j <= 3; j++) dot(ctx, x - dx * i + px * j, y - dy * i + py * j, j === 3 ? STEEL_D : STEEL);
      break;
    }
    case 'mallet': {
      const [x, y] = shaft(7, 2);
      for (let i = -1; i <= 2; i++) for (let j = -2; j <= 2; j++) dot(ctx, x + dx * i + px * j, y + dy * i + py * j, j === 2 || i === 2 ? '#3a3632' : '#5e5954');
      break;
    }
    case 'whip':
      for (let i = 0; i <= 7; i++) dot(ctx, hx + dx * i, hy + dy * i, i % 2 ? '#5a6068' : '#8a929c');
      break;
    case 'staff': {
      const [x, y] = shaft(12);
      dot(ctx, x + dx, y + dy, '#f2cf7a'); dot(ctx, x + dx + px, y + dy + py, '#e2b04a'); dot(ctx, x + dx * 2, y + dy * 2, '#e2b04a'); dot(ctx, x + dx * 2 + px, y + dy * 2 + py, '#b07a20');
      break;
    }
    case 'club': {
      const [x, y] = shaft(6, 1);
      for (let i = 0; i < 3; i++) for (let j = -1; j <= 1; j++) dot(ctx, x + dx * i + px * j, y + dy * i + py * j, '#6a4a2a');
      break;
    }
    case 'hoe': {
      const [x, y] = shaft(8, 2);
      for (let j = 1; j <= 3; j++) dot(ctx, x + px * j, y + py * j, STEEL_D);
      break;
    }
  }
  dot(ctx, hx, hy, '#f3cfa5');
}

export type Frame = 'idle' | 'attack' | 'walk';

function drawFlag(ctx: CanvasRenderingContext2D, poleX: number, top: number, bottom: number, color: string) {
  line(ctx, poleX, top - 1, poleX, bottom, '#4a3020');
  for (let y = 0; y < 7; y++) for (let x = 0; x < 6; x++) {
    const edge = x === 0 || y === 0 || y === 6;
    dot(ctx, poleX - 6 + x, top + y + (x < 2 && y === 6 ? -1 : 0), edge ? shade(color, -0.35) : color);
  }
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * 한 장수(또는 적)의 한 동작 그림. 같은 열쇠는 한 번만 그린다.
 * banner가 있으면 등 깃발을 단다(글자는 화면에서 덧쓴다).
 */
export function sprite(key: string, look: Look, frame: Frame, opts: { banner?: string; enemy?: boolean } = {}): HTMLCanvasElement {
  const id = `${key}|${frame}|${opts.banner ?? ''}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W; canvas.height = SPRITE_H;
  const ctx = canvas.getContext('2d')!;
  const pal = paletteOf(look, !!opts.enemy);
  const mounted = !!look.horse;
  const bulky = (look.bulk ?? 1) > 1.2;

  let ox = FOOT.x, oy = FOOT.y;
  if (mounted) {
    const hx = 4, hy = SPRITE_H - HORSE.length;
    stamp(ctx, frame === 'walk' ? [...HORSE.slice(0, 11), ...HORSE_STRIDE] : HORSE, hx, hy, pal);
    // 안장 천
    for (let y = 5; y <= 7; y++) for (let x = 8; x <= 13; x++) dot(ctx, hx + x, hy + y, y === 7 ? shade(look.trim, -0.3) : look.trim);
    ox = 7; oy = hy + 5 - 16;
  }
  const body = look.armor ? ARMOR : ROBE;
  if (opts.banner) drawFlag(ctx, ox + 2, oy - 6, oy + 14, opts.banner);
  if (look.hat === 'hairpin') stamp(ctx, ['..xx', '.xxx', '.xxx', '.xx.', '.xx.', '..x.'], ox, oy + 5, pal);

  const bodyRows = mounted ? body.slice(0, 7) : frame === 'walk' ? [...body.slice(0, body.length - (look.armor ? 3 : 2)), ...(look.armor ? STRIDE_ARMOR : STRIDE_ROBE)] : body;
  stamp(ctx, bodyRows, ox, oy + 10, pal);
  if (bulky) { stamp(ctx, ['k', 'R', 'R', 'R', 'R', 'R', 'k'], ox + 1, oy + 13, pal); stamp(ctx, ['k', 'r', 'r', 'r', 'r', 'k'], ox + 14, oy + 13, pal); }
  stamp(ctx, HEAD, ox, oy, pal);
  if (look.eye === 'patch') { dot(ctx, ox + 8, oy + 6, '#1b1512'); dot(ctx, ox + 7, oy + 6, '#1b1512'); line(ctx, ox + 4, oy + 4, ox + 9, oy + 5, '#1b1512'); }
  if (look.beard && look.beard !== 'none') { const [start, rows] = BEARDS[look.beard]; stamp(ctx, rows, ox, oy + start, pal); }
  const [hatStart, hatRows] = HATS[look.hat];
  stamp(ctx, hatRows, ox, oy + hatStart, pal);
  if (look.hat === 'feathers') {
    // 꿩깃 두 가닥: 투구 뒤에서 위로 길게 휜다.
    const pts = [[6, -1], [5, -3], [4, -5], [2, -7], [0, -8], [-2, -8]];
    pts.forEach(([x, y], i) => { dot(ctx, ox + x, oy + y, i % 2 ? '#e8c24a' : '#c4342c'); dot(ctx, ox + x + 2, oy + y + 1, i % 2 ? '#c4342c' : '#e8c24a'); });
  }

  weapon(ctx, look.weapon, ox + 12, oy + 12, frame === 'attack', look.trim);
  cache.set(id, canvas);
  return canvas;
}

/** 대기열·상점·군주 고르기 초상: 스프라이트의 머리와 가슴을 잘라 쓴다. */
export const BUST = { x: 6, y: 14, w: 20, h: 20 };
