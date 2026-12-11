// Gemini 등 AI 도구가 한 장에 그린 동작 판을 장수 원본 프레임으로 자른다(units.mjs가 묶기 전 단계).
//   node scripts/three-kingdoms-defense-art/gemini.mjs <id> <판.png> [--density=6] [--height=92] [--preview=<저장소 밖 폴더>]
//   node scripts/three-kingdoms-defense-art/gemini.mjs --dir=<판 폴더> [...]   → 폴더 안 <id>.png를 모두
// 판: 2줄×4칸(위 대기 4장, 아래 공격 4장), 오른쪽을 보는 인물, 단색 #FF00FF 바탕. 프롬프트는 docs/three-kingdoms-defense-unit-prompts.md.
// 적(id가 enemy-로 시작)의 판은 위 걷기 4장, 아래 맞기 1장 + 쓰러지기 3장이다.
// 쓰는 곳: assets/three-kingdoms-defense/units/<id>/idle/0~3.png, attack/0~3.png(적은 walk/0~3, hit/0, death/0~2), metadata.json(새로 쓴다).
// 판 원본(수 MB)은 저장소에 넣지 않는다. 그다음 units.mjs로 묶는다.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { png, preview, sheet } from './paint.mjs';
import { readPng } from './pngread.mjs';
import { CELL, SRC, loadDefs } from './units.mjs';

/** 기본 밀도(시트 화소 / 장수 칸). 3은 도트로 줄인 그림, 6은 판 그림을 거의 그대로 살린 고해상도(--density=6). */
const DOT = 3;
/**
 * 대기 0의 키(시트 화소). 생성기 그림과 맞춘다: 보병은 칸 위 10줄, 말 탄 장수는 5줄까지(art.ts sheetHeadTop).
 * 기병만 말을 탄다(사용자 결정, 2026-12-10). 생성기 그림에서 말을 탔던 창병·검병(마초·손책 등)도 새 그림에서는 걷는다.
 */
export const heightOf = (role, density = DOT) => ((role === 'cavalry' ? 105 : 92) * density) / DOT;

/** 마젠타 바탕(외곽선에 섞여 번진 마젠타 포함)인가. */
const isBg = (d, i) => d[i + 3] < 128 || Math.min(d[i], d[i + 2]) - d[i + 1] > 55;

/**
 * 판 → 프레임 8장(대기 0~3, 공격 0~3). 모든 프레임을 한 배율(대기 0의 키 = height)로 줄이고 발 가운데를 프레임 가운데 아래에 놓는다.
 * 프레임 너비는 96에서, 칸 밖으로 나가는 무기만큼 양쪽에 3의 배수씩 넓힌다(units.mjs cell 규칙).
 */
export function cutSheet(img, { density: D = DOT, height = heightOf('sword', D), enemy = false } = {}) {
  const { w, h, data } = img;
  // 밀도 3은 도트(가장자리 또렷, 먹선), 그보다 높으면 부드러운 그림(가장자리를 반투명으로 다듬는다).
  const H = CELL[1] * D, BASE_W = CELL[0] * D, smooth = D > DOT;
  const fg = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) fg[p] = isBg(data, p * 4) ? 0 : 1;
  // 적 판은 워터마크(✦)가 찍히는 마지막 칸(누운 모습)도 그대로 쓴다. 워터마크 자리의 바탕에 번진 연분홍(마젠타 위의 흰 별)만 바탕으로 돌린다.
  // 몸 위에 겹친 부분은 그대로 남는다(옅게 밝은 얼룩).
  if (enemy) for (let y = Math.floor(h * 0.77); y < h * 0.89; y++) for (let x = Math.floor(w * 0.885); x < w * 0.94; x++) {
    const i = (y * w + x) * 4;
    if (data[i] > 190 && data[i + 2] > 190 && Math.min(data[i], data[i + 2]) - data[i + 1] > 12) fg[y * w + x] = 0;
  }
  // 8방향 덩어리. 티끌과 왼쪽 위 글자(「IDLE」 같은 이름표)는 버린다.
  const owner = new Int8Array(w * h).fill(-1), seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!fg[s] || seen[s]) continue;
    const q = [s], px = []; seen[s] = 1;
    while (q.length) {
      const p = q.pop(); px.push(p);
      const x = p % w, y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx;
        if (fg[k] && !seen[k]) { seen[k] = 1; q.push(k); }
      }
    }
    if (px.length < 150) continue;
    let sx = 0, sy = 0;
    for (const p of px) { sx += p % w; sy += (p / w) | 0; }
    const cx = sx / px.length, cy = sy / px.length, row = cy < h / 2 ? 0 : 1;
    if (cx < w * 0.12 && cy - (row * h) / 2 < h * 0.08) continue;
    const cell = row * 4 + Math.min(3, Math.floor(cx / (w / 4)));
    for (const p of px) owner[p] = cell;
  }
  // 프레임마다 상자와 발 가운데(아래 6% 줄 화소의 평균 x).
  const info = Array.from({ length: 8 }, () => ({ x0: w, y0: h, x1: -1, y1: -1, fx: 0 }));
  for (let p = 0; p < w * h; p++) {
    const c = owner[p]; if (c < 0) continue;
    const f = info[c], x = p % w, y = (p / w) | 0;
    f.x0 = Math.min(f.x0, x); f.x1 = Math.max(f.x1, x); f.y0 = Math.min(f.y0, y); f.y1 = Math.max(f.y1, y);
  }
  info.forEach((f, i) => { if (f.x1 < 0) throw new Error(`${i < 4 ? '대기' : '공격'} ${i % 4}번 칸이 비었어요. 판이 2줄×4칸인지 보세요`); });
  const n = new Array(8).fill(0);
  for (let p = 0; p < w * h; p++) {
    const c = owner[p]; if (c < 0) continue;
    const f = info[c], y = (p / w) | 0;
    if (y >= f.y1 - (f.y1 - f.y0) * 0.06) { f.fx += p % w; n[c]++; }
  }
  info.forEach((f, i) => { f.fx /= n[i]; });

  const scale = (info[0].y1 - info[0].y0 + 1) / height;
  const half = Math.max(...info.map(f => Math.max(f.fx - f.x0 + 1, f.x1 - f.fx + 1))) / scale;
  const W = BASE_W + 2 * Math.max(0, Math.ceil((half + 1 - BASE_W / 2) / D) * D), cx = W / 2;

  const frames = info.map((f, c) => {
    const out = new Uint8ClampedArray(W * H * 4);
    let lost = 0;
    if (smooth) {
      // 화소마다 3×3점을 찍어 평균한다(가장자리는 덮인 만큼 반투명).
      const N = 3;
      for (let Y = -20; Y < H; Y++) for (let X = -20; X < W + 20; X++) {
        let a = 0, r = 0, g = 0, b = 0;
        for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
          const x = Math.floor(f.fx + (X + (k + 0.5) / N - cx) * scale), y = Math.floor(f.y1 + 1 - (H - Y - (j + 0.5) / N) * scale);
          if (x < 0 || y < 0 || x >= w || y >= h || owner[y * w + x] !== c) continue;
          const i = (y * w + x) * 4;
          a++; r += data[i]; g += data[i + 1]; b += data[i + 2];
        }
        if (!a) continue;
        if (X < 0 || Y < 0 || X >= W) { if (a > N * N / 2) lost++; continue; }
        const o = (Y * W + X) * 4;
        out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = Math.round((255 * a) / (N * N));
      }
      // 판 가장자리에 번진 마젠타를 먹색으로 덮는다(가장자리 한 줄).
      const res = new Uint8ClampedArray(out), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && out[(y * W + x) * 4 + 3] > 40;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        if (!out[o + 3] || (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) continue;
        res[o] = out[o] * 0.3 + 27 * 0.7; res[o + 1] = out[o + 1] * 0.3 + 18 * 0.7; res[o + 2] = out[o + 2] * 0.3 + 20 * 0.7;
      }
      return { w: W, h: H, data: res, lost, tall: Math.round((f.y1 - f.y0 + 1) / scale) };
    }
    for (let Y = -20; Y < H; Y++) for (let X = -20; X < W + 20; X++) {
      const sx0 = f.fx + (X - cx) * scale, sy0 = f.y1 + 1 - (H - Y) * scale;
      let all = 0, a = 0, r = 0, g = 0, b = 0, ink = 0, ir = 0, ig = 0, ib = 0;
      for (let y = Math.floor(sy0); y < Math.floor(sy0 + scale); y++) for (let x = Math.floor(sx0); x < Math.floor(sx0 + scale); x++) {
        all++;
        if (x < 0 || y < 0 || x >= w || y >= h || owner[y * w + x] !== c) continue;
        const i = (y * w + x) * 4;
        a++; r += data[i]; g += data[i + 1]; b += data[i + 2];
        if (data[i] + data[i + 1] + data[i + 2] < 160) { ink++; ir += data[i]; ig += data[i + 1]; ib += data[i + 2]; }
      }
      if (!all || a / all < 0.45) continue;
      if (X < 0 || Y < 0 || X >= W) { lost++; continue; }
      // 칸의 절반 넘게 어두운 화소면 그 색(외곽선·눈이 평균에 묻히지 않게).
      const o = (Y * W + X) * 4;
      if (ink / a > 0.5) { out[o] = ir / ink; out[o + 1] = ig / ink; out[o + 2] = ib / ink; } else { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; }
      out[o + 3] = 255;
    }
    // 실루엣 가장자리를 먹색 쪽으로(작은 화면에서 인물이 바탕에 묻히지 않게).
    const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && out[(y * W + x) * 4 + 3];
    const res = new Uint8ClampedArray(out);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!on(x, y) || (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) continue;
      const o = (y * W + x) * 4;
      res[o] = out[o] * 0.35 + 27 * 0.65; res[o + 1] = out[o + 1] * 0.35 + 18 * 0.65; res[o + 2] = out[o + 2] * 0.35 + 20 * 0.65;
    }
    return { w: W, h: H, data: res, lost, tall: Math.round((f.y1 - f.y0 + 1) / scale) };
  });
  // Gemini 워터마크(✦)가 판 오른쪽 아래, 곧 공격 3번(거둠) 인물 위에 반투명으로 찍힌다. 거둠은 기본 자세로 돌아오는 장이라 대기 0으로 갈음한다.
  if (!enemy) frames[7] = { ...frames[0], data: new Uint8ClampedArray(frames[0].data) };
  return { frames, width: W, height: H, density: D, scale, enemy };
}

/** 장수 원본 폴더에 프레임과 metadata를 쓴다. 고칠 것은 warnings로. */
export function writeUnit(id, def, cut) {
  const dir = join(SRC, id), warnings = [];
  // 프레임 8장이 들어갈 [동작 폴더, 번호]. 적: 걷기 4 · 맞기 1 · 쓰러지기 3.
  const slot = i => (cut.enemy ? (i < 4 ? ['walk', i] : i === 4 ? ['hit', 0] : ['death', i - 5]) : [i < 4 ? 'idle' : 'attack', i % 4]);
  const KO = { idle: '대기', attack: '공격', walk: '걷기', hit: '맞기', death: '쓰러지기' };
  for (const k of cut.enemy ? ['walk', 'hit', 'death'] : ['idle', 'attack']) mkdirSync(join(dir, k), { recursive: true });
  cut.frames.forEach((f, i) => {
    const [folder, n] = slot(i);
    writeFileSync(join(dir, folder, `${n}.png`), png(f.w, f.h, f.data));
    const name = `${KO[folder]} ${n}`;
    if (f.lost) warnings.push(`${name}: 프레임 밖으로 나간 ${f.lost}점을 잘랐어요(키 ${f.tall}점, 프레임 높이 ${cut.height})`);
    // 공격은 무기를 치켜들어 키가 달라도 된다. 대기만 본다(숨쉬기 사이 크기가 다르면 출렁인다).
    if (i < 4 && Math.abs(f.tall - cut.frames[0].tall) > cut.frames[0].tall * 0.1) warnings.push(`${name}: 키 ${f.tall}점이 대기 0(${cut.frames[0].tall}점)과 10% 넘게 달라요. 판을 다시 받는 게 좋아요`);
  });
  const meta = {
    id, name: def.name, role: def.role, grade: def.grade,
    // placed: 발 가운데를 여기서 이미 pivot에 놓았다. units.mjs가 발을 다시 찾으면 말이 달리는 장 등에서 잘못 짚어 인물이 튄다.
    density: cut.density, cell: [cut.width, cut.height], render: CELL, pivot: [cut.width / 2, cut.height - 1], placed: true,
    // smooth: 고해상도 그림이라 도트 정리(격자 찾기·색 줄이기)를 하지 않는다.
    source: cut.density > DOT ? { pixel: 1, background: 'transparent', smooth: true } : { pixel: 1, background: 'transparent', maxColors: 48 },
    anims: cut.enemy ? { walk: { frames: 4, fps: 6 }, hit: { frames: 1 }, death: { frames: 3 } } : { idle: { frames: 4, fps: 4 }, attack: { frames: 4 } },
  };
  writeFileSync(join(dir, 'metadata.json'), `${JSON.stringify(meta, null, 2).replace(/\[\s+([^[\]]*?)\s+\]/g, (_, s) => `[${s.replace(/\s+/g, ' ')}]`)}\n`);
  return warnings;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), opt = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const plain = args.filter(a => !a.startsWith('--'));
  const jobs = opt('dir')
    ? readdirSync(opt('dir')).filter(f => extname(f).toLowerCase() === '.png').map(f => [basename(f, extname(f)), join(opt('dir'), f)])
    : plain.length === 2 ? [plain] : [];
  if (!jobs.length) { console.log('쓰는 법: gemini.mjs <id> <판.png> 또는 --dir=<폴더>'); process.exit(1); }
  const density = +(opt('density') ?? DOT);
  const defs = await loadDefs();
  // 파일 이름은 id(lubu.png) 또는 한글 이름(여포.png, 아서왕.png). 뒤에 붙은 말(「관우 말.png」)은 떼고 찾는다.
  const bare = s => s.replace(/\s/g, '');
  const idOf = key => {
    if (defs[key]) return key;
    for (let words = key.split(/\s+/); words.length; words.pop()) {
      const hit = Object.keys(defs).find(k => bare(defs[k].name) === bare(words.join('')));
      if (hit) return hit;
    }
    return key;
  };
  // 같은 장수의 판이 여럿이면 가장 최근 파일만(다시 받은 판이 이긴다).
  const latest = new Map();
  for (const [key, file] of jobs) {
    const id = idOf(key), t = existsSync(file) ? statSync(file).mtimeMs : 0, had = latest.get(id);
    if (had) console.log(`[${id}] 판이 여럿이에요: 최근 것(${basename(t > had.t ? file : had.file)})을 써요`);
    if (!had || t > had.t) latest.set(id, { file, t });
  }
  let bad = 0;
  for (const [id, { file }] of latest) {
    console.log(`\n[${id}] ${file}`);
    const def = defs[id];
    if (!def) { console.log(`  오류: data.ts에 없는 id예요(파일 이름을 장수 id로)`); bad++; continue; }
    if (!existsSync(file)) { console.log('  오류: 파일이 없어요'); bad++; continue; }
    let cut;
    try { cut = cutSheet(readPng(readFileSync(file)), { density, height: +(opt('height') ?? heightOf(def.role, density)), enemy: id.startsWith('enemy-') }); }
    catch (e) { console.log(`  오류: ${e.message}`); bad++; continue; }
    for (const w of writeUnit(id, def, cut)) console.log(`  주의: ${w}`);
    if (def.role === 'cavalry') console.log(`  확인: 기병이라 말 탄 그림으로 보고 키를 ${heightOf('cavalry', density)}점으로 맞췄어요. 판에 말이 없으면 말을 태워 다시 받으세요`);
    console.log(`  배율 ${cut.scale.toFixed(2)}, 프레임 ${cut.width}×${cut.height}, 키 ${cut.frames.map(f => f.tall).join('·')}`);
    const prev = opt('preview');
    if (prev) {
      mkdirSync(prev, { recursive: true });
      const sh = sheet([cut.frames.slice(0, 4).map(f => f.data), cut.frames.slice(4).map(f => f.data)], cut.width, cut.height);
      writeFileSync(join(prev, `${id}.gemini.png`), preview(sh, density > DOT ? 2 : 4, undefined, undefined, [cut.width, cut.height]));
    }
  }
  console.log(`\n${latest.size}명 중 ${latest.size - bad}명 자름. 이제 units.mjs로 묶으세요`);
  if (bad) process.exit(1);
}
