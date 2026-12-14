// 따로 그린 장수 도트를 묶는 길(scripts/three-kingdoms-defense-art/units.mjs): PNG 읽기, 도트 정리, 묶기, 게임 목록.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { png } from '../scripts/three-kingdoms-defense-art/paint.mjs';
import { readPng } from '../scripts/three-kingdoms-defense-art/pngread.mjs';
import { bbox, crop, detectGrid, footOf, normalize, removeBackground } from '../scripts/three-kingdoms-defense-art/pixelfix.mjs';
import { CELL, loadDefs, manifestTs, packUnit } from '../scripts/three-kingdoms-defense-art/units.mjs';
import { cutSheet } from '../scripts/three-kingdoms-defense-art/gemini.mjs';

const defs = await loadDefs();

/** 시험용 작은 도트 인물(진짜 그림이 아니라 검사용 무늬): 머리·몸·다리·창, 먹색 윤곽, 다섯 색. */
function doll(w = 20, h = 30, seed = 1) {
  const img = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) img.data.set([...c, 255], (y * w + x) * 4); };
  const INK = [27, 18, 20], SKIN = [232, 190, 150], ARMOR = [205, 213, 222], RED = [190, 40, 40], BOOT = [60, 40, 30];
  for (let y = 2; y < 10; y++) for (let x = 6; x < 14; x++) put(x, y, x === 6 || x === 13 || y === 2 || y === 9 ? INK : SKIN);
  put(8, 5, INK); put(11, 5, INK); put(9 + (seed % 2), 1, RED); put(10, 1, RED);
  for (let y = 10; y < 22; y++) for (let x = 4; x < 16; x++) put(x, y, x === 4 || x === 15 || y === 21 ? INK : (x + y) % 5 ? ARMOR : RED);
  for (let y = 22; y < h; y++) for (const x of [6, 7, 8, 11, 12, 13]) put(x, y, y === h - 1 ? INK : BOOT);
  for (let y = 0; y < h - 2; y++) put(17, y, INK);
  return img;
}
/** n배로 키우고(가짜 큰 도트 그림), (ox,oy)만큼 밀고, 바탕색과 잔잡음을 깐다. */
function upscale(src, n, { ox = 0, oy = 0, pad = 24, bg = [106, 168, 79], noise = 4, checker = null } = {}) {
  const W = src.w * n + pad * 2, H = src.h * n + pad * 2, data = new Uint8ClampedArray(W * H * 4);
  let r = 7;
  const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r / 0x7fffffff) * 2 - 1; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor((x - pad - ox) / n), sy = Math.floor((y - pad - oy) / n), o = (y * W + x) * 4;
    const inside = sx >= 0 && sy >= 0 && sx < src.w && sy < src.h && src.data[(sy * src.w + sx) * 4 + 3];
    const c = inside ? [...src.data.subarray((sy * src.w + sx) * 4, (sy * src.w + sx) * 4 + 3)] : checker ? ((x >> 4) + (y >> 4)) % 2 ? checker[0] : checker[1] : bg;
    for (let k = 0; k < 3; k++) data[o + k] = c[k] + Math.round(rnd() * noise);
    data[o + 3] = 255;
  }
  return { w: W, h: H, data };
}
const same = (a, b) => {
  assert.equal(a.w, b.w, 'width'); assert.equal(a.h, b.h, 'height');
  for (let i = 0; i < a.data.length; i += 4) {
    assert.equal(a.data[i + 3] > 0, b.data[i + 3] > 0, `alpha at ${(i / 4) % a.w},${Math.floor(i / 4 / a.w)}`);
    if (a.data[i + 3]) for (let k = 0; k < 3; k++) assert.ok(Math.abs(a.data[i + k] - b.data[i + k]) <= 8, `color at ${i / 4}`);
  }
};

test('readPng reads back what paint.mjs png() writes (RGBA, filters)', () => {
  const src = doll();
  const back = readPng(png(src.w, src.h, src.data));
  assert.deepEqual([back.w, back.h], [src.w, src.h]);
  assert.deepEqual([...back.data], [...src.data]);
});

test('a fake-big dot picture comes back to one dot = one pixel (grid size and phase found, background removed)', () => {
  const src = doll();
  for (const [n, ox, oy] of [[8, 3, 5], [6, 0, 0], [11, 7, 2]]) {
    const big = upscale(src, n, { ox, oy });
    const g = detectGrid(removeBackground(big).img);
    assert.equal(g.s, n, `grid ${n}`);
    const r = normalize(big);
    same(r.img, crop(src, bbox(src)));
    assert.equal(r.notes.pixel, n);
  }
});

test('pictures already at one dot = one pixel (or 2x, 4x) keep their real grid instead of being crushed', () => {
  // 무늬가 촘촘한 32×40 그림(같은 색 길이가 짧다): 1배·2배·4배를 넣어도 격자를 그대로 읽어야 한다.
  const src = { w: 32, h: 40, data: new Uint8ClampedArray(32 * 40 * 4) };
  let r = 3;
  const cols = [[27, 18, 20], [205, 213, 222], [190, 40, 40], [232, 190, 150], [60, 40, 30], [80, 120, 200]];
  for (let i = 0; i < 32 * 40; i++) { r = (r * 1103515245 + 12345) & 0x7fffffff; src.data.set([...cols[r % cols.length], 255], i * 4); }
  for (const n of [1, 2, 4]) {
    const big = n === 1 ? src : upscale(src, n, { pad: 0, noise: 0 });
    assert.equal(detectGrid(big).s, n, `${n}x`);
  }
});

test('checkerboard "transparent" backgrounds from AI tools are removed, real alpha is kept as 0/255', () => {
  const src = doll();
  const r = normalize(upscale(src, 8, { checker: [[255, 255, 255], [204, 204, 204]], noise: 0 }));
  same(r.img, crop(src, bbox(src)));
  const soft = { ...src, data: new Uint8ClampedArray(src.data) };
  for (let i = 3; i < soft.data.length; i += 4) if (soft.data[i]) soft.data[i] = 200;
  const a = removeBackground(soft).img;
  assert.ok([...a.data].every((v, i) => i % 4 !== 3 || v === 0 || v === 255));
});

test('too-big pictures are merged by a whole factor to fit the cell, feet found above a thin spear butt', () => {
  const src = doll(30, 60);
  const r = normalize(upscale(src, 4), { maxW: 32, maxH: 40 });
  assert.equal(r.notes.merged, 2);
  assert.ok(r.img.w <= 32 && r.img.h <= 40);
  const spear = doll();
  const foot = footOf(crop(spear, bbox(spear)));
  assert.equal(foot.y, spear.h - 1 - bbox(spear).y);
});

/** 임시 원본 폴더를 만든다. */
function unitDir(meta, frames) {
  const dir = mkdtempSync(join(tmpdir(), 'tkd-unit-'));
  writeFileSync(join(dir, 'metadata.json'), JSON.stringify(meta));
  for (const [path, img] of Object.entries(frames)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), png(img.w, img.h, img.data));
  }
  return dir;
}

test('packUnit: frames from different-sized pictures share one cell, one palette and the same foot pivot', () => {
  const dir = unitDir(
    { id: 'zhaoyun', name: '조운', role: defs.zhaoyun.role, grade: defs.zhaoyun.grade, density: 1, cell: [32, 40], render: [32, 40], pivot: [16, 39], anims: { idle: { frames: 2, fps: 3 }, attack: { frames: 1 } } },
    { 'idle/0.png': upscale(doll(20, 30, 1), 8, { ox: 3 }), 'idle/1.png': upscale(doll(20, 30, 2), 8, { oy: 5, pad: 40 }), 'attack/0.png': upscale(doll(20, 30, 1), 8, { bg: [240, 240, 240] }) },
  );
  try {
    const r = packUnit(dir, defs);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.entry.rows, ['idle', 'attack']);
    assert.deepEqual(r.entry.anims, { idle: { frames: 2, fps: 3 }, attack: { frames: 1, fps: 4 } });
    assert.deepEqual([r.sheet.W, r.sheet.H], [2 * CELL[0], 2 * CELL[1]]);
    // 모든 프레임의 발바닥 줄이 pivot 줄(39)이다.
    for (const [row, col] of [[0, 0], [0, 1], [1, 0]]) {
      const f = { w: 32, h: 40, data: new Uint8ClampedArray(32 * 40 * 4) };
      for (let y = 0; y < 40; y++) f.data.set(r.sheet.data.subarray(((row * 40 + y) * r.sheet.W + col * 32) * 4, ((row * 40 + y) * r.sheet.W + col * 32 + 32) * 4), y * 32 * 4);
      assert.equal(footOf(f).y, 39, `foot row ${row},${col}`);
      assert.ok(Math.abs(footOf(f).x - 16) <= 1, `foot x ${row},${col}`);
    }
    assert.ok(r.notes.colors <= 32);
    assert.equal(r.entry.headTop, 10); // 30줄 인물의 발이 39줄 → 꼭대기 10줄
    assert.equal(r.entry.v, createHash('sha1').update(r.sheetPng).update('').digest('hex').slice(0, 8));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('packUnit refuses metadata that disagrees with data.ts or with the frame folders', () => {
  const dir = unitDir({ id: 'zhaoyun', name: '조자룡', grade: 1, density: 2, cell: [32, 40], anims: { idle: { frames: 3 }, run: {} } }, { 'idle/0.png': upscale(doll(), 4) });
  try {
    const r = packUnit(dir, defs);
    const text = r.errors.join('\n');
    for (const want of ['name', 'grade', 'cell', '모르는 동작 "run"', 'idle: metadata는 3장']) assert.ok(text.includes(want), `${want} in\n${text}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const ghost = unitDir({ id: 'nobody', anims: {} }, { 'reference.png': upscale(doll(), 4) });
  try { assert.match(packUnit(ghost, defs).errors.join(), /data\.ts에 없는/); } finally { rmSync(ghost, { recursive: true, force: true }); }
});

test('a frame may be wider than the cell by the same amount on both sides (a long spear thrust)', () => {
  const dir = unitDir({ id: 'zhaoyun', density: 1, cell: [48, 40], pivot: [24, 39] }, { 'reference.png': upscale(doll(), 6) });
  try {
    const r = packUnit(dir, defs);
    assert.deepEqual(r.errors, []);
    assert.equal(r.entry.width, 48);
    assert.equal(r.sheet.W, 48);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const odd = unitDir({ id: 'zhaoyun', density: 3, cell: [100, 120] }, { 'reference.png': upscale(doll(), 6) });
  try { assert.match(packUnit(odd, defs).errors.join(), /cell/); } finally { rmSync(odd, { recursive: true, force: true }); }
});

test('placed frames (cut by gemini.mjs) keep their foot position instead of having it guessed again', () => {
  // 몸통은 두 장 모두 x 38~57. 둘째 장은 발 줄에 창이 오른쪽으로 깔려 있어 발을 다시 찾으면 가운데가 오른쪽으로 쏠린다.
  const frame = spear => {
    const f = { w: 96, h: 120, data: new Uint8ClampedArray(96 * 120 * 4) };
    for (let y = 30; y < 120; y++) for (let x = 38; x < 58; x++) f.data.set([200, 40, 40, 255], (y * 96 + x) * 4);
    if (spear) for (let y = 117; y < 120; y++) for (let x = 58; x < 96; x++) f.data.set([180, 180, 190, 255], (y * 96 + x) * 4);
    return f;
  };
  const left = (sheet, col) => {
    for (let x = 0; x < 96; x++) if (sheet.data[((60 * sheet.W) + col * 96 + x) * 4 + 3]) return x;
    return -1;
  };
  const meta = placed => ({ id: 'zhaoyun', density: 3, cell: [96, 120], pivot: [48, 119], placed, source: { pixel: 1, background: 'transparent', maxColors: 48 }, anims: { idle: { frames: 2, fps: 4 } } });
  const on = unitDir(meta(true), { 'idle/0.png': frame(false), 'idle/1.png': frame(true) });
  const off = unitDir(meta(undefined), { 'idle/0.png': frame(false), 'idle/1.png': frame(true) });
  try {
    const r = packUnit(on, defs);
    assert.deepEqual(r.errors, []);
    assert.equal(r.warnings.filter(w => w.includes('칸 밖')).length, 0);
    assert.deepEqual([left(r.sheet, 0), left(r.sheet, 1)], [38, 38], 'the body stays put');
    const g = packUnit(off, defs);
    assert.notEqual(left(g.sheet, 1), 38, 'guessing the foot again would shift the body (what placed avoids)');
  } finally { rmSync(on, { recursive: true, force: true }); rmSync(off, { recursive: true, force: true }); }
  // 놓인 자리를 화소 그대로 옮기므로 한 점 = 한 화소, 프레임 = 칸 크기여야 한다.
  const auto = unitDir({ ...meta(true), source: { pixel: 'auto' } }, { 'idle/0.png': frame(false), 'idle/1.png': frame(true) });
  const narrow = unitDir(meta(true), { 'idle/0.png': frame(false), 'idle/1.png': crop(frame(true), { x: 0, y: 0, w: 90, h: 120 }) });
  try {
    assert.match(packUnit(auto, defs).errors.join(), /source\.pixel이 1/);
    assert.match(packUnit(narrow, defs).errors.join(), /idle\/1: placed인데 프레임이 90×120/);
  } finally { rmSync(auto, { recursive: true, force: true }); rmSync(narrow, { recursive: true, force: true }); }
});

test('a lone reference.png becomes a still idle frame (warned), so a unit can be tried in game before animating', () => {
  const dir = unitDir({ id: 'zhaoyun' }, { 'reference.png': upscale(doll(), 6) });
  try {
    const r = packUnit(dir, defs);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.entry.rows, ['idle']);
    assert.ok(r.warnings.some(w => w.includes('reference.png')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('game manifest (unitArt.ts) matches the source folders and the built files', async () => {
  const out = await build({ entryPoints: ['src/games/three-kingdoms-defense/unitArt.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
  const { UNIT_ART } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  for (const [id, e] of Object.entries(UNIT_ART)) {
    assert.ok(defs[id], `${id} is a general`);
    assert.ok(existsSync(`assets/three-kingdoms-defense/units/${id}/metadata.json`), `${id} source`);
    const sheet = readFileSync(`public/art/three-kingdoms-defense/units/${id}.webp`);
    const portrait = e.portrait ? readFileSync(`public/art/three-kingdoms-defense/units/${id}-portrait.webp`) : '';
    assert.equal(e.v, createHash('sha1').update(sheet).update(portrait).digest('hex').slice(0, 8), `${id} manifest is stale: run units.mjs`);
    assert.deepEqual(losslessWebpSize(sheet), [Math.max(...Object.values(e.anims).map(a => a.frames)) * e.width * e.density, e.rows.length * 40 * e.density]);
  }
  assert.match(manifestTs({}), /export const UNIT_ART: Record<string, UnitArt> = \{\n\};/);
});

/** 손실 없는 WebP(VP8L)의 [너비, 높이]. RIFF 머리 뒤 VP8L 덩이의 서명(0x2f) 다음 14비트씩. */
function losslessWebpSize(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'RIFF');
  assert.equal(buf.toString('latin1', 8, 16), 'WEBPVP8L', 'lossless WebP');
  assert.equal(buf[20], 0x2f);
  const bits = buf.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
}

/** Gemini 판 흉내: 마젠타 바탕 2줄×4칸에 인물 8명, 공격 2번은 창이 길게, 왼쪽 위에 글자 덩어리. */
function geminiSheet({ skip = -1 } = {}) {
  const W = 1000, H = 560, data = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < W * H; p++) data.set([255, 0, 255, 255], p * 4);
  const paint = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.set([...c, 255], (y * W + x) * 4); };
  paint(10, 10, 60, 16, [20, 20, 20]); // 「IDLE」 글자
  for (let i = 0; i < 8; i++) {
    if (i === skip) continue;
    const ox = (i % 4) * 250 + 60, oy = (i < 4 ? 0 : 280) + 40, d = upscale(doll(), 7, { pad: 0, noise: 0 });
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { const s = (y * d.w + x) * 4; if (d.data[s] !== 106 || d.data[s + 1] !== 168) data.set(d.data.subarray(s, s + 4), ((oy + y) * W + ox + x) * 4); }
    if (i === 6) paint(ox + 120, oy + 90, 100, 6, [180, 180, 190]); // 내지른 창
  }
  return { w: W, h: H, data };
}

test('cutSheet splits a Gemini 2x4 sheet into 8 frames on one scale, feet centered, wider for a long thrust', () => {
  const { frames, width } = cutSheet(geminiSheet(), { height: 92 });
  assert.equal(frames.length, 8);
  assert.ok(width > CELL[0] * 3 && (width - CELL[0] * 3) % 6 === 0, `width ${width}`);
  for (const f of frames) {
    assert.equal(f.w, width); assert.equal(f.h, 120); assert.equal(f.lost, 0);
    const b = bbox(f);
    assert.equal(b.y + b.h, 120, 'feet on the bottom row');
  }
  assert.equal(frames[0].tall, 92);
  assert.ok(bbox(frames[6]).x + bbox(frames[6]).w > bbox(frames[0]).x + bbox(frames[0]).w + 20, 'the thrust reaches further right');
  assert.equal(bbox(frames[0]).y, 120 - 92, 'the label blob is not part of idle 0');
  assert.throws(() => cutSheet(geminiSheet({ skip: 5 })), /공격 1번 칸이 비었어요/);
});
