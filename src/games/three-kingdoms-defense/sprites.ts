import type { Look } from './looks';
import { SKIN } from './looks';
import {
  ARM_KEYS, ARMS, BEARDS, CAPE, CAPE_MOUNTED, FACE, GOURD, HATS, HEAD, HORSE, HORSE_EYE, LOWER, PAULDRON, PAULDRON_BIG, QUIVER, SADDLE, SEAT_LEG, SHAWL, SHIELD, TORSOS, VEST,
  type Arm, type Part, type Pose, type Tpl,
} from './pixels';

/**
 * 도트 장수: 32×40 캔버스에 조조전 같은 90년대 SRPG 전장 인물의 비율로 찍는다(머리 12, 몸 11, 다리 8줄,
 * 어깨는 머리보다 넓게). 기병은 말이 칸을 거의 채우고 장수는 그 등에 앉는다.
 * 손으로 찍은 부품(pixels.ts)을 체형(build)에 맞춰 골라 겹쳐 놓고, 부품 글자 자리에 장수 색을 끼운다.
 * 체형·투구·수염·무기·소품이 장수마다 달라 실루엣만으로도 누군지 갈린다.
 * 색은 한 가지를 받아 4단 명암(깊은 그늘·그늘·바탕·밝은 면)으로 펼치는데, 그늘은 푸른 쪽,
 * 밝은 면은 따뜻한 쪽으로 색상을 조금씩 돌린다. 마지막에 거의 먹색인 굵은 외곽선을 두른다.
 *
 * 장수는 등에 깃발을 지지 않는다(모두 같은 깃발이라 인물이 비슷해 보였다). 대신 ★가 오를수록 모습이 바뀐다:
 * ★2 망토, ★3 금 허리띠와 투구 장식, ★4 금 테 두른 큰 견갑, ★5 금빛 갑주와 붉은 망토.
 */
export const SPRITE_W = 32;
export const SPRITE_H = 40;
/** 발밑(보병) / 말발굽(기병)이 닿는 줄. */
export const FEET_Y = 39;
/** 깃발 가운데(글자를 화면에서 덧쓸 자리), 머리 꼭대기(★ 높이). */
export const FLAG_GLYPH = { x: 4.5, y: 6 };
export const FLAG_GLYPH_MOUNTED = FLAG_GLYPH;
export const HEAD_TOP = { foot: 4, mounted: 2 };
/** 초상: 머리와 가슴을 잘라 쓴다. */
export const BUST = { x: 5, y: 4, w: 22, h: 22 };

/** 보병 머리 기준점(몸통은 그 한 칸 왼쪽, 12줄 아래), 기병 말 기준점과 앉은 몸 기준점, 깃대 열. */
const FOOT = { x: 10, y: 8 };
const MOUNT = { x: 1, y: 17 };
/** 탄 장수는 안장 가운데보다 조금 뒤에 앉혀 말 목과 머리가 드러나게 한다. 몸통 8줄째(허리띠 아래)가 안장에 닿는다. */
const SEAT = { x: MOUNT.x + SADDLE[0] - 9, y: MOUNT.y + SADDLE[1] - 8 - 12 };
/** 어깨를 머리보다 넓게: 몸통·다리를 가운데 열에서 이만큼 늘린다. */
const SHOULDER = 2;
/** 허리띠 줄(몸통 기준). */
const BELT_Y = 6;
const POLE_X = 8;

/**
 * 동작. attack은 옆(동·서: 서쪽은 render가 좌우로 뒤집는다), attackUp은 위(북: 등을 보이며 치켜 찌른다),
 * attackDown은 아래(남: 앞아래로 내리꽂는다).
 */
export type Frame = 'idle' | 'attack' | 'walk' | 'attackUp' | 'attackDown';
type Aim = 'rest' | 'side' | 'up' | 'down';
/** 세로로 뒤집는다(위를 보던 날이 아래를 본다). */
const flipV = (t: Tpl): Tpl => [...t].reverse();

const INK = '#1b1214';
/** looks.ts가 "먹색"으로 쓰는 값. */
const LOOK_INK = '#1b1512';

// ───────────────────────── 색 ─────────────────────────

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
/** 색상을 target 쪽으로 deg만큼 돌린다(가까운 방향). */
function turn(h: number, target: number, deg: number) {
  const d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), deg);
}
/** 한 색을 [깊은 그늘, 그늘, 바탕, 밝은 면]으로. 무채색은 색상을 돌리지 않는다. */
function ramp(hex: string): [string, string, string, string] {
  const [h, s, l] = toHsl(hex);
  const tint = s > 0.08;
  const cool = (k: number) => (tint ? turn(h, 235, k) : h);
  const warm = (k: number) => (tint ? turn(h, 50, k) : h);
  return [
    fromHsl(cool(18), s * 0.9 + 0.05, l - Math.max(0.2, l * 0.42)),
    fromHsl(cool(9), s * 0.95 + 0.04, l - Math.max(0.1, l * 0.22)),
    hex,
    fromHsl(warm(8), s * 0.92, l + Math.max(0.1, (1 - l) * 0.3)),
  ];
}
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${[ch(16), ch(8), ch(0)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}
const luma = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };

type Palette = Record<string, string>;

const FIXED: Palette = {
  o: INK, E: '#1b1214', w: '#fbf6ee', p: '#f2907e',
  M: '#f4f6f8', m: '#b4bcc8', v: '#6c7686',
  W: '#9a6a3a', u: '#5e3c20',
  G: '#e2b04a', Y: '#fff0a8', g: '#9a6a1c',
  k: '#3a2a26', K: '#6a5248', n: '#4a2e1c', N: '#e2b04a',
  '0': '#ffffff', '9': '#cfd3dc',
  '1': '#f47a5e', '2': '#d23a2c', '3': '#8a1c1e',
  '7': '#4fae5c', '8': '#2a6a3a',
};

/** ★5 장수의 갑주·옷깃을 물들이는 금. */
const STAR5_GOLD = '#e2b04a';

function palette(look: Look, banner?: string, star = 1): Palette {
  const skin = ramp(look.skin ?? SKIN);
  // 먹색 관(동탁)은 머리카락에 묻히니 금관으로.
  const hatHex = look.hat === 'crown' && look.hatColor.toLowerCase() === LOOK_INK ? '#e2b04a' : look.hatColor;
  const robe = ramp(look.robe), hat = ramp(hatHex);
  const top = star >= 5;
  const trim = ramp(top ? STAR5_GOLD : look.trim);
  const armor = ramp(top ? mix(look.armor ?? look.robe, STAR5_GOLD, 0.6) : look.armor ?? look.robe);
  // 망토: 늘 두르는 장수는 제 색, 그 밖에는 ★2~4 옷깃 색, ★5는 붉은 비단에 금 테.
  const cape = ramp(top ? '#b8222a' : look.cape ?? look.trim);
  const beardHex = look.beardColor ?? INK;
  // 먹색 수염은 살짝 띄워야 결(밝은 면)이 보인다.
  const beard = ramp(luma(beardHex) < 0.12 ? '#2c2228' : beardHex);
  // 흰 수염이면 머리도 세었다(황충, 장각).
  const hair = luma(beardHex) > 0.6 ? beard : ramp(look.hair ?? '#2c2430');
  const horse = ramp(look.horse ?? '#7a5a3a');
  const flag = ramp(banner ?? '#c4342c');
  return {
    ...FIXED,
    S: skin[2], s: skin[1], x: skin[0],
    H: hair[2], h: hair[3],
    L: robe[3], R: robe[2], r: robe[1], d: robe[0],
    T: trim[2], t: trim[1],
    I: armor[3], A: armor[2], a: armor[1], i: armor[0],
    D: hat[3], C: hat[2], c: hat[1],
    F: beard[2], f: beard[3],
    Z: horse[3], X: horse[2], y: horse[1], q: mix(horse[0], INK, luma(horse[2]) > 0.7 ? 0 : 0.35), j: horse[2],
    V: flag[3], B: flag[2], b: flag[1],
    J: cape[2], O: cape[0], l: top ? STAR5_GOLD : cape[3],
  };
}

// ───────────────────────── 화소판 ─────────────────────────

class Px {
  readonly c: (string | null)[] = new Array(SPRITE_W * SPRITE_H).fill(null);
  set(x: number, y: number, col: string) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H) this.c[y * SPRITE_W + x] = col;
  }
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H ? this.c[y * SPRITE_W + x] : null; }
  /** 부품을 (x, y)에 찍는다. */
  tpl(t: Tpl, x: number, y: number, pal: Palette) {
    t.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const k = row[i]; if (k !== '.') this.set(x + i, y + j, pal[k] ?? '#ff00ff'); } });
  }
  part(p: Part, x: number, y: number, pal: Palette) { this.tpl(p.tpl, x + p.x, y + p.y, pal); }
  /** 맞닿은 색을 어둡게 한 한 화소 외곽선(sel-out). */
  outline(ink: string) {
    const add: [number, number, string][] = [];
    for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) {
      if (this.get(x, y)) continue;
      let best: string | null = null;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const n = this.get(x + dx, y + dy);
        if (n && (!best || luma(n) < luma(best))) best = n;
      }
      if (best) add.push([x, y, mix(best, ink, 0.88)]);
    }
    for (const [x, y, col] of add) this.set(x, y, col);
  }
  toCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_W; canvas.height = SPRITE_H;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(SPRITE_W, SPRITE_H);
    this.c.forEach((col, i) => {
      if (!col) return;
      const n = parseInt(col.slice(1, 7), 16);
      img.data[i * 4] = n >> 16; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
    });
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}

/** 부품의 한 열을 n번 더 늘린다(덩치 큰 장수). */
function widen(t: Tpl, at: number, n: number): Tpl {
  if (n <= 0) return t;
  return t.map(row => (row.length > at ? row.slice(0, at) + row[at].repeat(n) + row.slice(at) : row));
}
/** 시계 방향 90도(위를 보던 무기가 앞을 본다). */
function rotate(t: Tpl): Tpl {
  const h = t.length, w = Math.max(...t.map(r => r.length));
  const out: string[] = [];
  for (let y = 0; y < w; y++) { let s = ''; for (let x = 0; x < h; x++) s += t[h - 1 - x][y] ?? '.'; out.push(s); }
  return out;
}

// ───────────────────────── 무기 ─────────────────────────
// 위를 향한 모양으로 그린다. 공격 동작에서는 시계 방향으로 눕혀 앞을 찌른다.
// col = 자루가 지나는 열, grip = 짧은 무기에서 손이 쥐는 줄(긴 무기는 길이에 맞춰 계산).

interface WeaponDef { tip: Tpl; col: number; shaft?: string; grip?: number }
const WEAPONS: Record<Look['weapon'], WeaponDef> = {
  spear: { col: 1, shaft: 'W', tip: ['.M.', 'MMv', '.Mv', '.m.', '232', '.3.'] },
  halberd: { col: 2, shaft: 'W', tip: ['..M..', '.MMv.', 'MvMvM', '.vMv.', '..m..', '.232.'] },
  glaive: { col: 1, shaft: 'W', tip: ['.MM..', '.MMM.', '.MMMv', '.MMMv', '.MMv.', '.Mv..', '787..'] },
  snake: { col: 1, shaft: 'W', tip: ['.M..', '.MM.', '..Mv', '.Mv.', 'Mv..', '.m..', '323.'] },
  staff: { col: 2, shaft: 'u', tip: ['.GYG.', 'G...G', '.GYG.', '..g..'] },
  hoe: { col: 1, shaft: 'W', tip: ['.Wvvv', '.WmmM'] },
  sword: { col: 1, grip: 6, tip: ['.M.', '.Mv', '.Mv', '.Mv', '.Mv', 'gYG', '.u.', '.G.'] },
  twin: { col: 1, grip: 5, tip: ['.M.', '.Mv', '.Mv', '.Mv', 'gYG', '.u.', '.G.'] },
  axe: { col: 1, grip: 6, tip: ['.vmMM', '.WmmM', '.Wmmv', '.W...', '.W...', '.W...', '.u...'] },
  mallet: { col: 2, grip: 7, tip: ['.vmmv.', 'vmmMMv', 'vmmmmv', '.vvvv.', '..W...', '..W...', '..W...', '..u...'] },
  club: { col: 2, grip: 6, tip: ['.uW', 'uWW', 'uWW', '.uW', '..W', '..W', '..u'] },
  whip: { col: 1, grip: 7, tip: ['.m.', 'mMv', '.m.', 'mMv', '.m.', 'mMv', 'gYG', '.u.', '.G.'] },
  fan: { col: 2, grip: 5, tip: ['.0v0.', '00900', 'v090v', '.0v0.', '..9..', '..G..', '..u..'] },
  dagger: { col: 1, grip: 4, tip: ['.M.', '.Mv', '.Mv', 'gYG', '.u.', '.G.'] },
  // 죽간 두루마리(손무): 대쪽을 엮어 만 책.
  scroll: { col: 1, grip: 3, tip: ['.G.', 'WuW', 'WuW', 'WuW', 'WuW', '.G.'] },
  // 깃발(잔 다르크): 긴 깃대 끝의 흰 깃폭과 금 백합.
  banner: { col: 1, shaft: 'W', tip: ['.Y....', '.WMMMM', '.WMMGm', '.WMGMm', '.WMMMm', '.Wmm..'] },
  bow: { col: 0, tip: [] },
  // 쇠뇌: 개머리 끝에 가로로 걸친 활. 투석기·대포는 대체 그림에서 망치처럼 든 방아틀로 줄여 그린다.
  crossbow: { col: 2, grip: 4, tip: ['MWWWM', '.vWv.', '..W..', '..W..', '..u..'] },
  catapult: { col: 2, grip: 6, tip: ['.uuu.', 'uWWWu', '.uuu.', '..W..', '..W..', '..W..', '..u..'] },
  cannon: { col: 1, grip: 5, tip: ['.v.', 'vmv', 'vmv', 'vmv', 'GYG', '.u.'] },
};

function weapon(px: Px, look: Look, hand: [number, number], aim: Aim, top: number, pal: Palette) {
  const def = WEAPONS[look.weapon];
  const [hx, hy] = hand;
  const attack = aim === 'side';
  if (look.weapon === 'bow') {
    const bend = [0, 1, 1, 2, 2, 2, 2, 2, 1, 1, 0];
    const mid = 5;
    if (aim === 'up' || aim === 'down') {
      // 위·아래로 쏠 때는 활을 눕힌다: 활대가 과녁 쪽으로 휘고, 화살이 세로로 선다.
      const k = aim === 'up' ? -1 : 1, by = aim === 'up' ? hy - 2 : hy - 3;
      bend.forEach((b, i) => px.set(hx - mid + i, by + k * b, i % 5 === 0 ? pal.n : pal.W));
      for (let i = 0; i < bend.length; i++) px.set(hx - mid + i, by - k * Math.round(3 * (1 - Math.abs(i - mid) / mid)), '#efe6d0');
      const tail = by - k * 4, tip = aim === 'up' ? Math.max(0, by - 8) : Math.min(SPRITE_H - 1, by + 7);
      for (let y = Math.min(tail, tip); y <= Math.max(tail, tip); y++) px.set(hx, y, '#d8c08a');
      px.set(hx, tip, pal.M);
      px.set(hx - 1, tail, pal['2']); px.set(hx + 1, tail, pal['2']);
      return;
    }
    // 활: 손에서 앞으로 휜 활대, 공격이면 시위를 당기고 화살을 건다.
    const pull = attack ? 3 : 0;
    bend.forEach((b, i) => { px.set(hx + 1 + b, hy - mid + i, i % 5 === 0 ? pal.n : pal.W); });
    for (let i = 0; i < bend.length; i++) px.set(hx + 1 - Math.round(pull * (1 - Math.abs(i - mid) / mid)), hy - mid + i, '#efe6d0');
    if (attack) { for (let x = hx - 3; x <= hx + 6; x++) px.set(x, hy, '#d8c08a'); px.set(hx + 7, hy, pal.M); px.set(hx - 4, hy - 1, pal['2']); px.set(hx - 4, hy + 1, pal['2']); }
    return;
  }
  let t: Tpl = def.tip;
  let grip = def.grip ?? 0;
  if (def.shaft) {
    // 긴 자루: 서 있을 땐 날이 top 줄에 오도록, 찌를 땐 날끝이 캔버스 끝(오른쪽·위·아래)에 오도록.
    const reach = attack ? Math.max(6, SPRITE_W - 2 - hx)
      : aim === 'up' ? Math.max(t.length + 1, hy)
        : aim === 'down' ? Math.max(t.length, SPRITE_H - 1 - hy)
          : Math.max(t.length + 2, hy - top);
    const tail = attack ? 9 : aim === 'down' ? 10 : 4;
    const shaftRow = '.'.repeat(def.col) + def.shaft;
    t = [...t, ...Array.from({ length: reach - t.length + tail }, (_, i) => (i === reach - t.length + tail - 1 ? '.'.repeat(def.col) + 'u' : shaftRow))];
    grip = reach;
  }
  if (attack) {
    const r = rotate(t);
    // 회전하면 (col, grip) → (h-1-grip, col).
    px.tpl(r, hx - (t.length - 1 - grip), hy - def.col, pal);
    if (look.weapon === 'twin') { const r2 = rotate(t.slice(2)); px.tpl(r2.map(row => row.replace(/M/g, 'm')), hx - (t.length - 3 - grip) - 3, hy - def.col + 3, pal); }
  } else if (aim === 'down') {
    // 뒤집으면 grip 줄은 (h-1-grip) 줄로 간다.
    px.tpl(flipV(t), hx - def.col, hy - (t.length - 1 - grip), pal);
    if (look.weapon === 'twin') { const t2 = t.slice(2).map(row => row.replace(/M/g, 'm')); px.tpl(flipV(t2), hx - def.col - 4, hy - (t2.length - 1 - (grip - 2)) - 2, pal); }
  } else {
    px.tpl(t, hx - def.col, hy - grip, pal);
    if (look.weapon === 'twin') px.tpl(t.slice(2).map(row => row.replace(/M/g, 'm')), hx - def.col - 4, hy - grip + 3, pal);
  }
}

// ───────────────────────── 얼굴 ─────────────────────────

function face(px: Px, look: Look, x: number, y: number, pal: Palette) {
  const kind = look.face ?? 'fierce';
  const eye = pal.E;
  const { farEye: fe, nearEye: ne, eyeY: ey, browY: by } = FACE;
  // 귀: 머리카락 경계의 살빛 한 점과 그늘.
  px.set(x + FACE.ear[0], y + FACE.ear[1] - 1, pal.S); px.set(x + FACE.ear[0], y + FACE.ear[1], pal.s);
  if (kind === 'female') {
    // 큰 눈(두 줄, 가까운 눈은 두 칸)에 흰 빛 한 점, 속눈썹, 볼 홍조.
    px.set(x + fe, y + ey, eye); px.set(x + fe, y + ey + 1, eye);
    px.set(x + ne, y + ey, eye); px.set(x + ne + 1, y + ey, eye); px.set(x + ne, y + ey + 1, eye); px.set(x + ne + 1, y + ey + 1, pal.w);
    px.set(x + ne + 2, y + ey - 1, eye);
    px.set(x + FACE.cheek[0], y + FACE.cheek[1] + 1, pal.p); px.set(x + FACE.cheek[0] + 1, y + FACE.cheek[1] + 1, pal.p);
    px.set(x + FACE.mouth[0], y + FACE.mouth[1], pal['2']);
    return;
  }
  const brow = kind === 'old' ? pal.F : kind === 'calm' ? pal.H : pal.o;
  if (kind === 'bold') {
    // 부릅뜬 둥근 눈(흰자 위 검은 눈동자)과 치켜 올라간 굵은 눈썹.
    px.set(x + fe, y + ey, pal.w); px.set(x + fe, y + ey + 1, eye);
    px.set(x + ne, y + ey, pal.w); px.set(x + ne + 1, y + ey, pal.w); px.set(x + ne, y + ey + 1, eye); px.set(x + ne + 1, y + ey + 1, eye);
    px.set(x + fe - 1, y + by, brow); px.set(x + fe, y + by - 1, brow);
    px.set(x + ne, y + by, brow); px.set(x + ne + 1, y + by - 1, brow); px.set(x + ne + 2, y + by - 1, brow);
  } else if (kind === 'calm') {
    // 가늘게 뜬 눈: 한 줄, 가까운 눈은 두 칸.
    px.set(x + fe, y + ey + 1, eye);
    px.set(x + ne, y + ey + 1, eye); px.set(x + ne + 1, y + ey + 1, eye);
    px.set(x + fe, y + by, brow); px.set(x + ne, y + by, brow); px.set(x + ne + 1, y + by, brow);
  } else {
    // 무장(fierce·old): 두 줄 눈, 눈꼬리 쪽이 치켜 올라간 눈썹.
    if (look.eye === 'patch') {
      // 하후돈: 먼 쪽 눈에 안대, 끈이 뒤통수로 넘어간다.
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, 1], [-1, 1], [0, -1]]) px.set(x + fe + dx, y + ey + dy, pal.o);
      px.set(x + fe - 2, y + ey - 1, pal.o); px.set(x + fe - 3, y + ey - 2, pal.o); px.set(x + fe - 4, y + ey - 2, pal.o); px.set(x + fe - 5, y + ey - 3, pal.o);
    } else { px.set(x + fe, y + ey, eye); px.set(x + fe, y + ey + 1, eye); }
    px.set(x + ne, y + ey, eye); px.set(x + ne, y + ey + 1, eye);
    px.set(x + ne + 1, y + ey + 1, pal.s);
    px.set(x + fe - 1, y + by + 1, brow); px.set(x + fe, y + by, brow);
    px.set(x + ne, y + by, brow); px.set(x + ne + 1, y + by, brow); px.set(x + ne + 2, y + by - 1, brow);
    if (kind === 'old') { px.set(x + ne + 1, y + ey + 2, pal.s); px.set(x + fe - 1, y + ey + 2, pal.s); }
  }
  // 코 그늘과 입. 입은 붉은 점(코처럼 보인다)이 되지 않게 그늘을 먹색 쪽으로 누른다.
  px.set(x + 11, y + ey + 2, pal.s);
  px.set(x + FACE.mouth[0], y + FACE.mouth[1], mix(pal.x, INK, 0.35));
}

/**
 * 꿩깃 두 가닥: 관 꼭대기에서 솟아 한 가닥은 뒤로, 한 가닥은 앞으로 휜다(정면에서 양쪽으로 벌어진 깃이
 * 3/4 시점에서 보이는 모양). 마디마다 금·주황·밤색 띠가 갈마든다.
 */
function feathers(px: Px, x: number, y: number) {
  const band = ['#f2d27a', '#c9782e', '#7a3418'];
  const arcs = [
    { from: [x + 4, y - 4], peak: [x + 0, y - 8], to: [x - 4, y - 1] },
    { from: [x + 7, y - 4], peak: [x + 12, y - 8], to: [x + 16, y - 1] },
  ];
  for (const { from, peak, to } of arcs) {
    let last = '';
    for (let s = 0; s <= 1.0001; s += 0.01) {
      const u = 1 - s;
      const fx = u * u * from[0] + 2 * u * s * peak[0] + s * s * to[0];
      const fy = u * u * from[1] + 2 * u * s * peak[1] + s * s * to[1];
      const key = `${Math.round(fx)},${Math.round(fy)}`;
      if (key === last) continue;
      last = key;
      px.set(fx, fy, band[Math.floor(s * 9) % 3]);
    }
  }
}

/** back이면 뒤통수: 얼굴 자리까지 머리카락으로 덮고 얼굴·수염은 찍지 않는다. */
function head(px: Px, look: Look, x: number, y: number, pal: Palette, back = false) {
  if (back) {
    px.tpl(HEAD, x, y, { ...pal, S: pal.H, s: pal.H, x: pal.H });
    // 귀 한 점과 목덜미 살빛만 남겨 머리 덩어리가 공처럼 보이지 않게.
    px.set(x + 8, y + 7, pal.s); px.set(x + 5, y + 11, pal.s); px.set(x + 6, y + 11, pal.s);
  } else {
    px.tpl(HEAD, x, y, pal);
    face(px, look, x, y, pal);
    if (look.beard && look.beard !== 'none') px.part(BEARDS[look.beard], x, y, pal);
  }
  if (look.hat === 'feathers') feathers(px, x, y);
  for (const p of HATS[look.hat]) px.part(p, x, y, pal);
  if (look.gear?.includes('bells')) {
    // 감녕: 머리띠 끈에 단 방울 둘.
    px.set(x - 3, y + 6, pal.Y); px.set(x - 4, y + 7, pal.G);
  }
}

// ───────────────────────── 깃발 ─────────────────────────

/** 등에 꽂은 깃발: 깃대는 x열, 깃폭은 그 왼쪽(뒤)으로 펄럭인다. 글자는 render가 FLAG_GLYPH에 덧쓴다. */
function banner(px: Px, x: number, top: number, bottom: number, frame: Pose, pal: Palette) {
  for (let yy = top; yy <= bottom; yy++) px.set(x, yy, yy === top ? pal.G : pal.u);
  px.set(x, top - 1, pal.Y);
  const w = 7, h = 10, sway = frame === 'walk' ? 1 : 0;
  for (let j = 0; j < h; j++) for (let i = 1; i <= w; i++) {
    const fx = x - i, fy = top + 1 + j + (i > 4 ? sway : 0);
    // 끝자락은 제비꼬리로 갈라진다.
    if (j >= h - 2 && i >= 3 && i <= 5 && (j === h - 1 || i === 4)) continue;
    const fold = (i + (frame === 'attack' ? 1 : 0)) % 4 === 0;
    px.set(fx, fy, j === 0 ? pal.V : i === w ? pal.b : fold ? pal.b : pal.B);
  }
}

// ───────────────────────── ★ 장식 ─────────────────────────

/** 머리 위 금 장식(★3 이상). 모자 꼭대기 바로 위에 놓되, 자리가 없으면(꿩깃·뿔) 건너뛴다. */
function crest(px: Px, x: number, y: number, pal: Palette) {
  let top = y;
  for (let yy = y - 12; yy < y + 2; yy++) if ([4, 5, 6, 7, 8].some(i => px.get(x + i, yy))) { top = yy; break; }
  const cy = top - 3;
  if (cy < 0) return;
  px.set(x + 5, cy, pal.G); px.set(x + 7, cy, pal.G);
  px.set(x + 5, cy + 1, pal.g); px.set(x + 6, cy + 1, pal.Y); px.set(x + 7, cy + 1, pal.g);
  px.set(x + 6, cy + 2, pal.G);
}

/** ★3 이상: 허리띠(n 줄)를 금으로. 몸통 기준 BELT_Y 줄. */
function goldBelt(px: Px, x0: number, y: number, w: number, pal: Palette) {
  for (let x = x0; x < x0 + w; x++) {
    const c = px.get(x, y);
    if (c && c !== pal.s && c !== pal.S) px.set(x, y, (x - x0) % 3 === 1 ? pal.Y : pal.G);
  }
}

// ───────────────────────── 조립 ─────────────────────────

const cache = new Map<string, HTMLCanvasElement>();

function hand(px: Px, [x, y]: [number, number], pal: Palette) {
  px.set(x, y, pal.S); px.set(x + 1, y, pal.S); px.set(x, y + 1, pal.s); px.set(x + 1, y + 1, pal.s);
}

/** 팔 부품의 U·P·Q를 체형에 맞는 자리로 바꾼다. */
function armPal(look: Look, pal: Palette): Palette {
  const [u, p, q] = ARM_KEYS[look.build];
  // 갑주 체형인데 갑주 색이 없으면 옷 색으로.
  const k = look.build === 'armor' && !look.armor ? (['L', 'R', 'd'] as const) : [u, p, q];
  return { ...pal, U: pal[k[0]], P: pal[k[1]], Q: pal[k[2]] };
}

/** 몸통·팔 부품을 덩치에 맞춰 늘린 뒤 찍는다. */
function body(px: Px, look: Look, tx: number, ty: number, pose: Pose, aim: Aim, pal: Palette, seated: boolean, star: number) {
  // 말 위에서는 어깨를 넓히지 않는다(말 목을 가리지 않게).
  const extra = Math.max(0, Math.round(((look.bulk ?? 1) - 1) * 7)) + (seated ? 0 : SHOULDER);
  const left = Math.floor(extra / 2), right = extra - left;
  const gear = look.gear ?? [];
  const cape = star >= 2 || gear.includes('cape');
  const x0 = tx - left;
  if (cape) px.tpl(seated ? CAPE_MOUNTED : CAPE, x0 - (seated ? 5 : 3), ty + 1, pal);
  if (gear.includes('quiver')) px.part(QUIVER, x0, ty, pal);
  if (gear.includes('shawl')) px.part(SHAWL, x0, ty, pal);
  if (gear.includes('shield')) px.part(SHIELD, x0, ty, pal);
  if (!seated) px.tpl(widen(LOWER[look.build][pose], 6, extra), x0, ty + TORSOS[look.build].length, pal);
  // 말 위에서는 허리띠 아래 한 줄까지만(그 밑은 앉은 다리가 덮는다).
  const torso = seated ? TORSOS[look.build].slice(0, BELT_Y + 3) : TORSOS[look.build];
  px.tpl(widen(torso, 6, extra), x0, ty, pal);
  if (look.gear?.includes('belly')) {
    // 앞으로 나온 배: 허리띠 위아래로 둥글게.
    const P = look.build === 'bare' ? pal.S : pal.R, Q = look.build === 'bare' ? pal.s : pal.r;
    for (const [dx, dy, c] of [[10, 4, P], [11, 4, P], [10, 5, P], [11, 5, P], [12, 5, Q], [11, 7, P], [12, 7, Q], [12, 6, Q]] as const) px.set(x0 + extra + dx, ty + dy, c);
  }
  if (look.build === 'bare' && look.armor) px.tpl(widen(VEST, 6, extra), x0, ty, pal);
  if (seated) px.tpl(widen(SEAT_LEG, 6, extra), x0, ty + BELT_Y + 1, pal);
  if (star >= 3) goldBelt(px, x0 + 1, ty + BELT_Y, 11 + extra, pal);
  if (gear.includes('gourd')) px.part(GOURD, x0 + extra, ty, pal);
  if (gear.includes('bells')) { px.set(x0 + 5, ty + BELT_Y, pal.Y); px.set(x0 + 8 + extra, ty + BELT_Y, pal.Y); }
  const arms = ARMS[look.build];
  const arm: Arm = aim === 'up' ? arms.up : aim === 'down' ? arms.down : arms[pose];
  return { arm, ax: x0 + right + left, armPal: armPal(look, pal) };
}

/** 한 장수(또는 적)의 한 동작 그림. 같은 열쇠는 한 번만 그린다. */
export function sprite(key: string, look: Look, frame: Frame, opts: { banner?: string; enemy?: boolean; star?: number } = {}): HTMLCanvasElement {
  const star = opts.star ?? 1;
  const id = `${key}|${frame}|${opts.banner ?? ''}|${star}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const pal = palette(look, opts.banner, star);
  const px = new Px();
  const attack = frame === 'attack';
  const aim: Aim = attack ? 'side' : frame === 'attackUp' ? 'up' : frame === 'attackDown' ? 'down' : 'rest';
  /** 다리·말은 세 가지 자세뿐: 위·아래 공격도 벌려 디딘 공격 자세로. */
  const pose: Pose = aim === 'rest' ? (frame as 'idle' | 'walk') : 'attack';
  const back = aim === 'up';
  const lean = attack || aim === 'down' ? 1 : 0;
  const mounted = !!look.horse;
  // 머리 기준점. 몸통은 그 한 칸 왼쪽, 12줄 아래.
  const hx = mounted ? SEAT.x + 1 : FOOT.x, hy = mounted ? SEAT.y : FOOT.y;
  const tx = hx - 1, ty = hy + 12;

  if (opts.banner) banner(px, POLE_X, 1, ty + (mounted ? 8 : 10), pose, pal);
  if (mounted) {
    px.tpl(HORSE[pose], MOUNT.x, MOUNT.y, pal);
    px.set(MOUNT.x + HORSE_EYE[0], MOUNT.y + HORSE_EYE[1], pal.o);
  }
  const { arm, ax, armPal: ap } = body(px, look, tx, ty, pose, aim, pal, mounted, star);
  head(px, look, hx + lean, hy, pal, back);
  if (star >= 3) crest(px, hx + lean, hy, pal);
  const at: [number, number] = [ax + arm.hand[0], ty + arm.hand[1]];
  weapon(px, look, at, aim, 1, pal);
  px.part(arm, ax, ty, ap);
  const armored = look.build === 'armor' || (look.build === 'light' && star >= 4);
  if (armored || star >= 4) px.tpl(star >= 4 ? PAULDRON_BIG : PAULDRON, ax + 9, ty, pal);
  hand(px, at, pal);
  px.outline(opts.enemy ? '#2a1608' : INK);
  const canvas = px.toCanvas();
  cache.set(id, canvas);
  return canvas;
}
