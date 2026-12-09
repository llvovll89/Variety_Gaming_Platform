// 삼국 진형 디펜스 장수 스프라이트 시트를 만든다(투명 PNG).
//   node scripts/three-kingdoms-defense-art/build.mjs              → public/art/three-kingdoms-defense/<id>.png (looks.ts의 장수 전원과 황건적 enemy-*)
//   ... --only=guanyu,lubu                                          → 그 장수만
//   ... --preview=<폴더>                                            → 검토용 풀밭 미리보기 <id>.preview.png를 그 폴더에(저장소 밖)
// 채색 장수(looks.ts에서 paint: true)는 도트 시트 <id>.png에 더해, 밀도 6(프레임 192×240) 채색 시트를 ★마다 <id>-<★>.png로
// (다섯 별을 한 장에 담으면 1MB 규칙을 넘는다), 초상화 portraits/<id>.png(★1~5 가로, 칸마다 256×256)를 만든다.
// 시트 한 장 = ★1~5 다섯 묶음 × 동작 줄 × 프레임 넷. 프레임은 96×120(rig3), 땅은 117줄 언저리.
// 동작 줄: 앞모습 다섯(대기·걷기·공격·맞음·쓰러짐) 뒤에 뒷모습(등을 보이며 오른쪽 위를 본다)을 붙인다.
// 장수는 대기·공격 뒷모습(위쪽 적을 칠 때), 황건적은 걷기 뒷모습(길을 따라 위로 갈 때).
// 겉모습은 게임의 looks.ts(LOOKS)를 그대로 읽는다. 시트 순서는 art.ts의 SHEET_ANIMS와 같아야 한다.
import { buildSync } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { png, preview, sheet } from './paint.mjs';
import { PORTRAIT, portrait } from './r3portrait.mjs';
import { anims, frame } from './rig3.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'art', 'three-kingdoms-defense');
export const ORDER = ['idle', 'walk', 'attack', 'hit', 'death'];
/** 뒷모습 줄(art.ts의 backRows와 같아야 한다). */
export const BACK = { general: ['idleBack', 'attackBack'], enemy: ['walkBack'] };
/** 채색 장수의 시트 밀도(장수 칸 한 칸 = 6화소, art.ts의 PAINT_DENSITY와 같다)와 초과 표본. */
export const PAINT_DENSITY = 6, PAINT_SS = 3;

/** looks.ts를 묶어 읽는다(타입만 지운 ESM). */
async function loadModule() {
  const out = buildSync({ entryPoints: [join(ROOT, 'src', 'games', 'three-kingdoms-defense', 'looks.ts')], bundle: true, format: 'esm', write: false, platform: 'neutral' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}
/** 장수와 황건적(enemy-)의 겉모습을 한데. */
export async function loadLooks() {
  const m = await loadModule();
  return { ...m.LOOKS, ...m.ENEMY_LOOKS };
}

/**
 * 한 명의 시트(RGBA). stars: 담을 성급 수(장수 5, 황건적은 looks.ts enemyStar까지).
 * paint면 채색 모드로, only를 주면 그 성급 하나만 담는다.
 */
export function buildSheet(look, stars = 5, enemy = false, { paint = false, only } = {}) {
  const opts = paint ? { paint: true, density: PAINT_DENSITY, ss: PAINT_SS } : {};
  const draw = (l, p, s, back = false) => frame(l, p, s, back, opts);
  const A = anims(look), rows = [];
  let fw = 0, fh = 0;
  for (let star = only ?? 1; star <= (only ?? stars); star++) for (const k of [...ORDER, ...BACK[enemy ? 'enemy' : 'general']]) {
    const back = k.endsWith('Back'), base = back ? k.slice(0, -4) : k;
    const frames = A[base].map(p => { const cv = draw(look, p, star, back); fw = cv.w / (cv.ss ?? 1); fh = cv.h / (cv.ss ?? 1); return cv.rgba(); });
    // 쓰러짐의 마지막 프레임: 누운 모습이 흐려지며 사라진다.
    if (k === 'death') frames.push(draw(look, A.death.at(-1), star).rgba(0.45));
    rows.push(frames);
  }
  return { ...sheet(rows, fw, fh), fw, fh };
}
/** 채색 장수 초상화 한 장: ★1~5를 가로로. */
export function buildPortraits(look) {
  return sheet([[1, 2, 3, 4, 5].map(s => portrait(look, s))], PORTRAIT, PORTRAIT);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const m = await loadModule();
  const LOOKS = { ...m.LOOKS, ...m.ENEMY_LOOKS };
  const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',');
  const prev = process.argv.find(a => a.startsWith('--preview='))?.slice(10);
  mkdirSync(OUT, { recursive: true });
  for (const [id, look] of Object.entries(LOOKS)) {
    if (only && !only.includes(id)) continue;
    const enemy = id in m.ENEMY_LOOKS, sh = buildSheet(look, enemy ? m.enemyStar(id) : 5, enemy);
    writeFileSync(join(OUT, `${id}.png`), png(sh.W, sh.H, sh.data));
    if (prev) writeFileSync(join(prev, `${id}.preview.png`), preview(sh, 2, undefined, undefined, [sh.fw, sh.fh]));
    console.log(`${id}.png ${sh.W}×${sh.H}`);
    if (look.paint) {
      for (let star = 1; star <= 5; star++) {
        const ps = buildSheet(look, 5, false, { paint: true, only: star });
        writeFileSync(join(OUT, `${id}-${star}.png`), png(ps.W, ps.H, ps.data));
        if (prev) writeFileSync(join(prev, `${id}-${star}.preview.png`), preview(ps, 1, undefined, undefined, [ps.fw, ps.fh]));
        console.log(`${id}-${star}.png ${ps.W}×${ps.H}`);
      }
      const pt = buildPortraits(look);
      mkdirSync(join(OUT, 'portraits'), { recursive: true });
      writeFileSync(join(OUT, 'portraits', `${id}.png`), png(pt.W, pt.H, pt.data));
      console.log(`portraits/${id}.png ${pt.W}×${pt.H}`);
    }
  }
}
