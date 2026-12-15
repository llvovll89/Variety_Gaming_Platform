// 손으로 그리거나 AI로 만든 장수 도트를 게임 시트로 묶는다(생성기 rig3 대신 쓰는 그림).
//   node scripts/three-kingdoms-defense-art/units.mjs                 → 원본 폴더 전체를 묶어 public/art/three-kingdoms-defense/units/<id>.webp와
//                                                                       src/games/three-kingdoms-defense/unitArt.ts(목록)를 쓴다
//   ... --check                                                       → 검사만(아무것도 쓰지 않는다). 문제가 있으면 끝 코드 1
//   ... --preview=<폴더>                                              → 검토용 확대 그림 <id>.units.png를 그 폴더에(저장소 밖)
//
// 원본: assets/three-kingdoms-defense/units/<id>/
//   metadata.json          장수 정보·칸 크기·발 위치·동작(아래 readMeta)
//   reference.png          기준 그림 한 장(확정 전). 동작 폴더가 없으면 이것이 대기 그림 한 장이 된다.
//   idle/0.png 1.png …     동작별 프레임(기준 그림을 바탕으로 만든 것). walk·attack·hit·death·idleBack·attackBack도 같은 꼴
//   portrait.png           초상(없으면 게임이 시트에서 머리를 잘라 쓴다)
//
// 하는 일: 장마다 배경 지우기 → 도트 격자 찾아 한 점 = 한 화소로 → 칸에 맞게 → 장수 전체가 같은 팔레트로 →
// 발 위치를 맞춰 같은 크기 칸에 놓기 → 한 장 시트. 그림을 새로 그리거나 지어내지 않는다.
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { png, pngIndexed, preview, sheet } from './paint.mjs';
import { applyPalette, bbox, blank, buildPalette, colorCount, footOf, normalize } from './pixelfix.mjs';
import { readPng } from './pngread.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = join(ROOT, 'assets', 'three-kingdoms-defense', 'units');
const OUT = join(ROOT, 'public', 'art', 'three-kingdoms-defense', 'units');
const MANIFEST = join(ROOT, 'src', 'games', 'three-kingdoms-defense', 'unitArt.ts');

/** 장수 칸(게임 그리기 크기, sprites.ts SPRITE_W×SPRITE_H). 시트 프레임 = 칸 × density. */
export const CELL = [32, 40];
/** 시트 줄 순서. 있는 동작만 이 순서로 싣는다(art.ts가 manifest의 rows로 찾는다). */
export const ROWS = ['idle', 'walk', 'attack', 'hit', 'death', 'idleBack', 'attackBack'];
const FPS = { idle: 4, walk: 8, hit: 6, death: 6, idleBack: 4 };
/** 저장소 규칙: public 파일은 1MB 이하(tests/site-meta.test.mjs). */
const MAX_BYTES = 1024 * 1024;

/** data.ts의 장수 정의(이름·병종·등급을 맞춰 보려고). */
export function loadDefs() {
  const out = buildSync({ entryPoints: [join(ROOT, 'src', 'games', 'three-kingdoms-defense', 'data.ts')], bundle: true, format: 'esm', write: false, platform: 'neutral' });
  // 적(enemy-<종류>)도 같은 길로 묶는다: 이름과 병과(우두머리는 걷는 인물이라 검병 키)만 맞춰 본다.
  // 아군 시트를 빌려 쓰던 우두머리(stand, 2·3장의 여포·하후돈 등)는 그 장수의 병과를 따른다(말 탄 장수는 기병 키로 자른다).
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`).then(m => ({
    ...m.UNIT_BY_ID,
    ...Object.fromEntries(Object.entries(m.ENEMIES).map(([k, e]) => [`enemy-${k}`, { name: e.name, role: e.cls ?? (e.stand && m.UNIT_BY_ID[e.stand]?.role) ?? 'sword' }])),
  }));
}

/**
 * metadata.json 읽기와 검사. 고칠 것은 errors, 알아 둘 것은 warnings.
 * {
 *   "id": "zhaoyun", "name": "조운", "role": "spear", "grade": 4,      ← data.ts와 같아야 한다(게임 규칙은 data.ts가 정한다)
 *   "density": 1,                    ← 시트 화소 / 장수 칸. 1 = 32×40 프레임(클래식 도트), 3 = 96×120
 *   "cell": [32, 40],                ← 프레임 크기(시트 화소) = [32·density, 40·density]
 *   "render": [32, 40],              ← 게임에서 그리는 크기(장수 칸 단위, 고정)
 *   "pivot": [16, 39],               ← 프레임 안 발 가운데(시트 화소). 모든 프레임의 발이 여기 온다
 *   "source": { "pixel": "auto", "background": "auto", "maxColors": 32 },
 *   "anims": { "idle": { "frames": 4, "fps": 4 }, "attack": { "frames": 4 } },
 *   "portrait": "portrait.png",
 *   "pivotFix": { "attack/2": [x, y] } ← 자동으로 찾은 발 위치가 틀린 프레임만(정리한 뒤 그림의 화소)
 *   "placed": true                   ← 프레임의 발이 이미 pivot에 놓여 있다(gemini.mjs가 자른 프레임). 발을 다시 찾지 않는다
 * }
 */
export function readMeta(dir, defs) {
  const errors = [], warnings = [];
  let m;
  try { m = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8')); } catch (e) { return { errors: [`metadata.json을 읽지 못했어요: ${e.message}`], warnings }; }
  const def = defs[m.id];
  if (!def) errors.push(`id "${m.id}"는 data.ts에 없는 장수예요`);
  else {
    if (m.name !== undefined && m.name !== def.name) errors.push(`name "${m.name}"이 data.ts(${def.name})와 달라요`);
    if (m.role !== undefined && m.role !== def.role) errors.push(`role "${m.role}"이 data.ts(${def.role})와 달라요`);
    if (m.grade !== undefined && m.grade !== def.grade) errors.push(`grade ${m.grade}이 data.ts(${def.grade})와 달라요`);
  }
  const d = m.density ?? 1;
  // 1·3만: 전장 캔버스 배율은 판의 가장 촘촘한 시트(생성기 그림은 3)에 맞추므로, 2는 1.5배로 늘어 점 크기가 고르지 않다.
  if (![1, 3, 6].includes(d)) errors.push(`density는 1·3(도트) 또는 6(고해상도 그림)이에요(${d}). 2는 다른 장수(3)와 한 판에 서면 점이 고르지 않게 늘어나요`);
  const cell = [CELL[0] * d, CELL[1] * d];
  // 긴 무기를 내지르는 장수는 프레임을 좌우로 같은 만큼 넓힐 수 있다(게임은 칸 가운데에 맞춰 칸 밖까지 그린다).
  if (m.cell) {
    const extra = m.cell[0] - cell[0];
    if (m.cell[1] !== cell[1] || extra < 0 || extra % (2 * d)) errors.push(`cell ${JSON.stringify(m.cell)}은 density ${d}이면 높이 ${cell[1]}, 너비 ${cell[0]}(또는 양쪽에 ${d}의 배수만큼 더 넓게)여야 해요`);
    else cell[0] = m.cell[0];
  }
  if (m.render && (m.render[0] !== CELL[0] || m.render[1] !== CELL[1])) errors.push(`render는 ${JSON.stringify(CELL)}로 고정이에요(장수 칸)`);
  const pivot = m.pivot ?? [cell[0] / 2, cell[1] - 1];
  if (pivot[0] < 0 || pivot[0] >= cell[0] || pivot[1] < 0 || pivot[1] >= cell[1]) errors.push(`pivot ${JSON.stringify(pivot)}이 칸 밖이에요`);
  const anims = m.anims ?? {};
  for (const k of Object.keys(anims)) if (!ROWS.includes(k)) errors.push(`모르는 동작 "${k}"(쓸 수 있는 것: ${ROWS.join(', ')})`);
  const src = { pixel: 'auto', background: 'auto', maxColors: 32, ...(m.source ?? {}) };
  if (src.maxColors < 4 || src.maxColors > 64) errors.push(`source.maxColors는 4~64예요(${src.maxColors})`);
  if (m.placed && src.pixel !== 1) errors.push(`placed면 source.pixel이 1이어야 해요(${src.pixel}). 놓인 자리를 화소 그대로 옮기기 때문이에요`);
  return { meta: { ...m, density: d, cell, pivot, anims, source: src }, errors, warnings };
}

const pngs = dir => (existsSync(dir) ? readdirSync(dir).filter(f => /^\d+\.png$/i.test(f)).sort((a, b) => parseInt(a) - parseInt(b)) : []);

/** 장수 한 명을 묶는다. 쓰지는 않는다(CLI가 쓴다). */
export function packUnit(dir, defs) {
  const { meta, errors, warnings } = readMeta(dir, defs);
  if (!meta) return { errors, warnings };
  // 동작별 원본 파일.
  const files = {};
  for (const k of ROWS) { const list = pngs(join(dir, k)); if (list.length) files[k] = list.map(f => join(dir, k, f)); }
  if (!files.idle && existsSync(join(dir, 'reference.png'))) { files.idle = [join(dir, 'reference.png')]; warnings.push('idle 폴더가 없어 reference.png 한 장을 대기 그림으로 써요(움직이지 않음)'); }
  // 바탕 동작: 장수는 대기, 적은 걷기(대기 줄이 없다). 도트 크기·머리 자리는 이 동작의 첫 프레임에서 잰다.
  const base = files.idle ? 'idle' : 'walk';
  if (!files[base]) errors.push('대기(idle) 프레임이 없어요: idle/0.png 또는 reference.png(적은 walk/0.png)');
  for (const [k, a] of Object.entries(meta.anims)) {
    if (!files[k]) errors.push(`metadata에 ${k}가 있는데 ${k}/ 폴더에 프레임이 없어요`);
    else if (a.frames !== undefined && a.frames !== files[k].length) errors.push(`${k}: metadata는 ${a.frames}장, 폴더에는 ${files[k].length}장`);
  }
  for (const k of Object.keys(files)) if (k !== base && !meta.anims[k]) warnings.push(`${k}/ 프레임이 있는데 metadata anims에 없어요(그래도 싣는다)`);
  const [cw, ch] = meta.cell, [px, py] = meta.pivot;
  // placed 프레임은 칸 크기 그대로여야 pivot 자리가 맞는다(손으로 바꾼 한 장이나 예전 너비로 남은 metadata를 잡는다).
  if (meta.placed) for (const [k, list] of Object.entries(files)) list.forEach((f, i) => {
    const { w, h } = readPng(readFileSync(f));
    if (w !== cw || h !== ch) errors.push(`${k}/${i}: placed인데 프레임이 ${w}×${h}예요(칸 ${cw}×${ch}). gemini.mjs로 다시 자르세요`);
  });
  if (errors.length) return { errors, warnings };

  // 1) 장마다 정리. 첫 대기 그림에서 찾은 도트 크기를 모든 프레임에 쓴다.
  // smooth(고해상도 그림)면 도트 정리를 건너뛴다: 프레임을 그대로 쓰고 발은 pivot 자리다.
  const smooth = !!meta.source.smooth;
  if (smooth && !meta.placed) return { errors: ['source.smooth는 placed(gemini.mjs가 자른 프레임)에서만 써요'], warnings };
  const raw = f => ({ img: readPng(readFileSync(f)), origin: [0, 0], notes: { pixel: 1, merged: 1, fit: 1, background: 'transparent', removed: 0 } });
  const first = smooth ? raw(files[base][0]) : normalize(readPng(readFileSync(files[base][0])), { background: meta.source.background, pixel: meta.source.pixel, maxW: cw, maxH: py + 1 });
  const pixel = first.notes.pixel, merge = first.notes.merged;
  const notes = { pixel, merge, fit: first.notes.fit, background: first.notes.background, removed: 0 };
  if (pixel > 1 && first.notes.fit < 0.85) warnings.push(`도트 격자가 흐릿해요(일치 ${first.notes.fit}). 진짜 도트 그림인지, 픽셀 크기를 source.pixel로 정해 주세요`);
  if (merge > 1) warnings.push(`그림이 칸(${cw}×${py + 1})보다 커서 ${merge}×${merge}점을 한 점으로 묶었어요. 디테일이 줄었으면 density를 올리거나 더 작은 그림을 쓰세요`);
  // placed(gemini.mjs가 자른 프레임)면 발을 다시 찾지 않는다: 원본 프레임의 pivot이 잘라낸 그림에서 어디인지만 옮겨 적는다.
  // 다시 찾으면 말이 달리거나 창을 내지른 장에서 발을 잘못 짚어 프레임마다 인물이 좌우로 튄다.
  const frames = {}, feet = {};
  for (const [k, list] of Object.entries(files)) {
    feet[k] = [];
    frames[k] = list.map((f, i) => {
      const r = k === base && i === 0 ? first : smooth ? raw(f) : normalize(readPng(readFileSync(f)), { background: meta.source.background, pixel, merge, maxW: cw, maxH: py + 1 });
      notes.removed += r.notes.removed;
      if (meta.placed) {
        if (r.origin) feet[k][i] = { x: px - r.origin[0], y: py - r.origin[1] };
        else errors.push(`${k}/${i}: placed인데 그림을 묶었어요(프레임이 칸보다 커요). gemini.mjs로 다시 자르세요`);
      }
      return r.img;
    });
  }
  if (errors.length) return { errors, warnings };

  // 2) 같은 팔레트.
  const all = Object.values(frames).flat();
  const before = Math.max(...all.map(colorCount));
  const pal = smooth ? [] : buildPalette(all, meta.source.maxColors);
  if (!smooth) for (const k of Object.keys(frames)) frames[k] = frames[k].map(f => applyPalette(f, pal));
  notes.colors = smooth ? Math.min(before, 256) : pal.length; // 고해상도 시트는 쓸 때 256색으로 줄인다(smallPng).
  if (!smooth && before > meta.source.maxColors) warnings.push(`색을 ${before} → ${pal.length}가지로 줄였어요`);

  // 3) 발을 pivot에 맞춰 칸에 놓는다.
  const placed = {};
  for (const [k, list] of Object.entries(frames)) placed[k] = list.map((img, i) => {
    const fix = meta.pivotFix?.[`${k}/${i}`];
    const foot = fix ? { x: fix[0], y: fix[1] } : (feet[k][i] ?? footOf(img));
    if (!foot) { errors.push(`${k}/${i}: 발을 찾지 못했어요`); return blank(cw, ch); }
    const out = blank(cw, ch), dx = px - foot.x, dy = py - foot.y;
    let lost = 0;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const o = (y * img.w + x) * 4;
      if (!img.data[o + 3]) continue;
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= cw || Y >= ch) { lost++; continue; }
      out.data.set(img.data.subarray(o, o + 4), (Y * cw + X) * 4);
    }
    if (lost) warnings.push(`${k}/${i}: 칸 밖으로 나간 ${lost}점을 잘랐어요(발 위치 ${foot.x},${foot.y})`);
    return out;
  });
  if (errors.length) return { errors, warnings };

  // 4) 시트·목록.
  const rows = ROWS.filter(k => placed[k]);
  const sh = sheet(rows.map(k => placed[k].map(f => f.data)), cw, ch);
  // 고해상도 그림은 RGBA로 쓰면 한 장에 300~400KB라 85명이 26MB였다. 256색 팔레트로 줄여 쓴다.
  const sheetPng = smooth ? smallPng(sh.W, sh.H, sh.data) : png(sh.W, sh.H, sh.data);
  if (sheetPng.length > MAX_BYTES) errors.push(`시트가 1MB를 넘어요(${sheetPng.length}바이트)`);
  const idle0 = placed[base][0], top = bbox(idle0).y;
  // 머리·가슴 초상 자리: 2~2.5등신이면 머리 높이 ≈ 키 / 2.3. 머리 가운데를 중심으로 그 1.6배 네모.
  const height = py - top + 1, head = Math.max(4, Math.round(height / 2.3)), b = Math.min(cw, Math.round(head * 1.6));
  const xs = [];
  for (let y = top; y < top + head; y++) for (let x = 0; x < cw; x++) if (idle0.data[(y * cw + x) * 4 + 3]) xs.push(x);
  xs.sort((a, c) => a - c);
  const hx = xs[xs.length >> 1] ?? cw / 2;
  const bust = { x: Math.max(0, Math.min(cw - b, Math.round(hx - b / 2))), y: Math.max(0, Math.round(top - b * 0.12)), w: b, h: b };

  let portraitPng = null;
  if (meta.portrait) {
    const f = join(dir, meta.portrait);
    if (!existsSync(f)) errors.push(`portrait 파일 ${meta.portrait}이 없어요`);
    else {
      const r = normalize(readPng(readFileSync(f)), { background: meta.source.background, pixel: 'auto', maxW: 160, maxH: 160 });
      const pimg = applyPalette(r.img, buildPalette([r.img], meta.source.maxColors));
      // 네모로(아래·가운데 맞춤).
      const side = Math.max(pimg.w, pimg.h), sq = blank(side, side), ox = (side - pimg.w) >> 1, oy = side - pimg.h;
      for (let y = 0; y < pimg.h; y++) sq.data.set(pimg.data.subarray(y * pimg.w * 4, (y + 1) * pimg.w * 4), ((y + oy) * side + ox) * 4);
      portraitPng = png(side, side, sq.data);
      notes.portrait = `${side}×${side}, 도트 ${r.notes.pixel}`;
    }
  }
  const v = createHash('sha1').update(sheetPng).update(portraitPng ?? '').digest('hex').slice(0, 8);
  const anims = Object.fromEntries(rows.map(k => [k, { frames: placed[k].length, fps: meta.anims[k]?.fps ?? FPS[k] ?? 4 }]));
  const entry = { density: meta.density, width: cw / meta.density, v, rows, anims, headTop: Math.round((top / meta.density) * 10) / 10, bust, portrait: !!portraitPng };
  return { id: meta.id, meta, sheet: sh, sheetPng, portraitPng, entry, notes, errors, warnings };
}

/**
 * 고해상도 시트를 256색 팔레트 PNG로. 불투명한 화소는 240색, 가장자리의 반투명 화소는 따로 15색(알파 128)으로 줄인다(0번은 투명).
 * 색을 세기 전에 채널마다 5비트로 묶어(3만여 색) 팔레트를 빨리 고른다.
 */
function smallPng(w, h, rgba) {
  const split = [new Uint8Array(rgba.length), new Uint8Array(rgba.length)];
  const kind = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    const a = rgba[i + 3], k = a >= 192 ? 1 : a >= 64 ? 2 : 0;
    kind[p] = k;
    if (!k) continue;
    const d = split[k - 1];
    d[i] = (rgba[i] & 0xf8) | 4; d[i + 1] = (rgba[i + 1] & 0xf8) | 4; d[i + 2] = (rgba[i + 2] & 0xf8) | 4; d[i + 3] = 255;
  }
  const pals = [buildPalette([{ data: split[0] }], 240), buildPalette([{ data: split[1] }], 15)];
  const pal = [[0, 0, 0, 0], ...pals[0].map(c => [...c, 255]), ...pals[1].map(c => [...c, 128])], base = [1, 1 + pals[0].length];
  const cache = [new Map(), new Map()], index = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    const k = kind[p]; if (!k) continue;
    const d = split[k - 1], key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let hit = cache[k - 1].get(key);
    if (hit === undefined) {
      let bv = Infinity; hit = 0;
      pals[k - 1].forEach((c, j) => { const v = (c[0] - d[i]) ** 2 + (c[1] - d[i + 1]) ** 2 + (c[2] - d[i + 2]) ** 2; if (v < bv) { bv = v; hit = j; } });
      cache[k - 1].set(key, hit);
    }
    index[p] = base[k - 1] + hit;
  }
  return pngIndexed(w, h, index, pal);
}

/** 게임이 읽는 목록(생성물). */
export function manifestTs(entries) {
  const body = Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)).map(([id, e]) => `  ${JSON.stringify(id)}: ${JSON.stringify(e)},`).join('\n');
  return `// 생성물: scripts/three-kingdoms-defense-art/units.mjs가 assets/three-kingdoms-defense/units/를 묶어 만든다. 손으로 고치지 말 것.
// 여기 있는 장수는 생성기(rig3) 시트 대신 public/art/three-kingdoms-defense/units/<id>.webp를 쓴다(art.ts).

export interface UnitArt {
  /** 시트 화소 / 장수 칸(프레임 = 32·density × 40·density). */
  density: number;
  /** 프레임 너비(장수 칸 단위). 보통 32, 긴 무기 장수는 더 넓고 칸 가운데에 맞춰 좌우로 칸 밖까지 그린다. */
  width: number;
  /** 파일 버전(게임이 받는 WebP의 내용 해시). 주소에 붙여 옛 캐시를 쓰지 않게. */
  v: string;
  /** 시트 줄 순서(동작 이름). */
  rows: string[];
  anims: Record<string, { frames: number; fps: number }>;
  /** 머리 꼭대기(장수 칸 좌표, ★ 높이). */
  headTop: number;
  /** 머리·가슴 초상 자리(시트 화소). */
  bust: { x: number; y: number; w: number; h: number };
  /** 따로 그린 초상(units/<id>-portrait.webp)이 있는가. */
  portrait: boolean;
}

export const UNIT_ART: Record<string, UnitArt> = {
${body}${body ? '\n' : ''}};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  // 게임이 받는 파일은 손실 없는 WebP(같은 화소, PNG보다 17%쯤 작다, 2026-12-14). 묶기·검사는 PNG로 하고 쓸 때만 바꾼다.
  // 압축 강도는 기본(quality 80)으로 둔다. 100이면 4% 더 작지만 120장에 8분 넘게 걸린다.
  const { default: sharp } = await import('sharp');
  const webp = buf => sharp(buf).webp({ lossless: true, effort: 6, exact: true }).toBuffer();
  const prev = process.argv.find(a => a.startsWith('--preview='))?.slice(10);
  const defs = await loadDefs();
  // _로 시작하는 폴더(_template 등)는 본보기라 묶지 않는다.
  const ids = existsSync(SRC) ? readdirSync(SRC, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name) : [];
  const entries = {};
  let bad = 0;
  for (const name of ids) {
    const r = packUnit(join(SRC, name), defs);
    console.log(`\n[${name}]`);
    for (const w of r.warnings) console.log(`  주의: ${w}`);
    for (const e of r.errors) console.log(`  오류: ${e}`);
    if (r.errors.length) { bad++; continue; }
    if (r.id !== name) { console.log(`  오류: 폴더 이름(${name})과 id(${r.id})가 달라요`); bad++; continue; }
    console.log(`  도트 ${r.notes.pixel}화소 = 1점${r.notes.merge > 1 ? ` (×${r.notes.merge} 묶음)` : ''}, 격자 일치 ${r.notes.fit}, 배경 ${r.notes.background}, 색 ${r.notes.colors}, 외톨이 점 ${r.notes.removed}개 지움`);
    console.log(`  시트 ${r.sheet.W}×${r.sheet.H} (${r.entry.rows.map(k => `${k} ${r.entry.anims[k].frames}`).join(', ')}), ${Math.round(r.sheetPng.length / 1024)}KB${r.notes.portrait ? `, 초상 ${r.notes.portrait}` : ''}`);
    entries[r.id] = r.entry;
    if (check) continue;
    const sheetWebp = await webp(r.sheetPng), portraitWebp = r.portraitPng ? await webp(r.portraitPng) : null;
    // 버전은 게임이 받는 파일(WebP)의 해시라야 옛 캐시를 버린다.
    r.entry.v = createHash('sha1').update(sheetWebp).update(portraitWebp ?? '').digest('hex').slice(0, 8);
    console.log(`  WebP ${Math.round(sheetWebp.length / 1024)}KB`);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${r.id}.webp`), sheetWebp);
    if (portraitWebp) writeFileSync(join(OUT, `${r.id}-portrait.webp`), portraitWebp);
    if (prev) {
      mkdirSync(prev, { recursive: true });
      writeFileSync(join(prev, `${r.id}.units.png`), preview(r.sheet, 6, undefined, undefined, r.meta.cell));
    }
  }
  console.log(`\n${ids.length}명 중 ${ids.length - bad}명 묶음${check ? '(검사만)' : ''}`);
  // 하나라도 틀리면 목록을 쓰지 않는다(예전에 잘 묶인 장수가 말없이 빠지지 않게).
  if (bad) { console.log('오류가 있어 unitArt.ts를 고치지 않았어요'); process.exit(1); }
  if (!check) {
    writeFileSync(MANIFEST, manifestTs(entries));
    // 원본이 없어진 장수의 묶음 파일과 예전 PNG 묶음은 지운다(생성물이라 원본에서 다시 만든다).
    for (const f of existsSync(OUT) ? readdirSync(OUT) : []) {
      const id = f.replace(/(-portrait)?\.webp$/, '');
      if (!f.endsWith('.webp') || !entries[id] || (f.endsWith('-portrait.webp') && !entries[id].portrait)) { rmSync(join(OUT, f)); console.log(`지움: units/${f}`); }
    }
  }
}
