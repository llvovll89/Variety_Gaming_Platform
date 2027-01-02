/**
 * 허브 제목 글꼴(Gasoek One)을 게임 이름에 쓰는 글자만 남겨 줄이고, hub.css의 unicode-range를 맞춘다.
 * 게임 이름이 바뀌어 tests/hub.test.mjs의 글꼴 시험이 실패할 때 다시 돌린다.
 *
 *   npm i --no-save subset-font
 *   node scripts/hub-font.mjs <GasoekOne-Regular.ttf>   (원본: github.com/google/fonts/tree/main/ofl/gasoekone)
 */
import fs from 'node:fs';

const source = process.argv[2];
if (!source) throw new Error('원본 글꼴 경로가 필요하다: node scripts/hub-font.mjs <GasoekOne-Regular.ttf>');
const { default: subsetFont } = await import('subset-font');
const registry = fs.readFileSync('src/platform/gameRegistry.ts', 'utf8');
const titles = [...registry.matchAll(/^\s+title: L\((['"])(.*?)\1, (['"])(.*?)\3\)/gm)].map(m => m[2] + m[4]).join('');
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const codes = [...new Set(ascii + titles)].map(ch => ch.codePointAt(0)).sort((a, b) => a - b);
fs.writeFileSync('public/fonts/gasoek-one-hub.woff2', await subsetFont(fs.readFileSync(source), String.fromCodePoint(...codes), { targetFormat: 'woff2' }));

const runs = [];
for (const code of codes) { const run = runs.at(-1); if (run && run[1] === code - 1) run[1] = code; else runs.push([code, code]); }
const range = runs.map(([from, to]) => `U+${from.toString(16)}${to > from ? `-${to.toString(16)}` : ''}`).join(',');
const css = 'src/platform/hub.css';
fs.writeFileSync(css, fs.readFileSync(css, 'utf8').replace(/(font-display:swap;unicode-range:)[^}]*/, `$1${range}`));
console.log(`${codes.length}글자`);
