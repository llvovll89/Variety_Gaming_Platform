/**
 * 영어가 빠진 한국어 문구를 찾는다(src/shared/lang.ts). 보는 곳: 영어가 되는 게임(아래 ROOTS), 허브(src/platform), 공용(src/shared).
 *   node scripts/dead-zone/lang-check.mjs [파일…]   인자가 없으면 위의 폴더 전체
 *
 * 규칙: 주석 밖의 한글은 L(…)의 첫 인자 안에 있어야 한다. 영어로 옮기지 않는 줄은 끝에 `// ko-only`를 단다
 * (언어 이름 "한국어", 한국어 조사를 고르는 함수처럼 한국어일 때만 쓰는 것).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src/games/dead-zone', 'src/games/echo-maze', 'src/games/hachuping-balloon', 'src/games/hachuping-color-match', 'src/games/hachuping-dodge', 'src/games/three-kingdoms', 'src/games/three-kingdoms-card', 'src/games/three-kingdoms-defense', 'src/games/night-train', 'src/games/fantasy-tactics', 'src/games/ghost-movers', 'src/games/hachuping-jump', 'src/games/hachuping-memory', 'src/games/hachuping-slither', 'src/games/hachuping-whack-a-mole', 'src/games/kids-rhythm', 'src/games/kitchen-fighter', 'src/games/ten-seconds', 'src/platform', 'src/shared', 'src/App.tsx', 'src/main.tsx'];
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

/** 소스를 훑어 주석과 L()의 첫 인자를 공백으로 지운 글을 돌려준다(줄 수는 그대로). */
export function uncovered(src) {
  const out = src.split('');
  const blank = (a, b) => { for (let i = a; i < b; i++) if (out[i] !== '\n') out[i] = ' '; };
  const n = src.length;
  /** i에서 시작하는 문자열·템플릿의 끝(닫는 따옴표 다음). 템플릿의 ${ }는 안으로 들어간다. */
  const skipString = i => {
    const q = src[i];
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (q === '`' && c === '$' && src[i + 1] === '{') { i = skipBraces(i + 1); continue; }
      if (c === q) return i + 1;
      if (c === '\n' && q !== '`') return i;
      i++;
    }
    return n;
  };
  /** i의 { 에 맞는 } 다음. */
  const skipBraces = i => {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '\'' || c === '"' || c === '`') { i = skipString(i); continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
      if (c === '{') depth++;
      if (c === '}') { depth--; if (depth === 0) return i + 1; }
      i++;
    }
    return n;
  };
  /** L( 다음 자리에서 첫 인자의 끝(그 뒤의 쉼표 자리). */
  const firstArgEnd = i => {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '\'' || c === '"' || c === '`') { i = skipString(i); continue; }
      if (c === '(' || c === '[' || c === '{') depth++;
      if (c === ')' || c === ']' || c === '}') { if (depth === 0) return i; depth--; }
      if (c === ',' && depth === 0) return i;
      i++;
    }
    return n;
  };
  // 1) 주석과 ko-only 줄을 지운다. JSX 글 속의 ' 는 문자열이 아니므로 문자열은 건너뛰지 않고 주석 표시만 본다:
  //    문자열 안의 // (주소 등)를 피하려고 따옴표 안에서는 주석을 찾지 않는다.
  for (let i = 0; i < n;) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2), end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (c === '/' && src[i + 1] === '/' && src[i - 1] !== ':') { let e = i; while (e < n && src[e] !== '\n') e++; blank(i, e); i = e; continue; }
    if (c === '\'' || c === '"' || c === '`') { i = skipString(i); continue; }
    i++;
  }
  src.split('\n').reduce((at, line) => { if (/\/\/ ko-only\s*$/.test(line)) blank(at, at + line.length); return at + line.length + 1; }, 0);
  // 2) L( 의 첫 인자를 지운다.
  const call = /(?<![\w$.])L\(/g;
  for (let m; (m = call.exec(src));) blank(m.index + 2, firstArgEnd(m.index + 2));
  return out.join('');
}

export function check(file) {
  const left = uncovered(readFileSync(file, 'utf8'));
  // 셰이더 글(템플릿 문자열) 안의 주석 줄은 화면에 나오지 않는다.
  return left.split('\n').flatMap((line, i) => (HANGUL.test(line) && !line.trim().startsWith('//') ? [{ file: file.replace(/\\/g, '/'), line: i + 1, text: line.trim().slice(0, 100) }] : []));
}

/** 허브가 불러다 적는 다른 게임의 글: 업적(meta.ts)과 이어하기 표지(resume.ts). 영어가 되는 게임 말고는 게임 안이 아직 한국어뿐이다. */
function hubFiles() {
  return readdirSync('src/games').flatMap(g => ['meta.ts', 'resume.ts'].map(f => join('src/games', g, f))).filter(existsSync);
}

export function checkAll(files = [...new Set([...ROOTS.flatMap(r => (statSync(r).isDirectory() ? walk(r) : [r])), ...hubFiles()])]) {
  return files.flatMap(check);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const args = process.argv.slice(2);
  const found = checkAll(args.length ? args : undefined);
  const byFile = new Map();
  for (const f of found) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  if (args.length || process.env.VERBOSE) for (const f of found) console.log(`${f.file}:${f.line}  ${f.text}`);
  for (const [file, count] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`${String(count).padStart(5)}  ${file}`);
  console.log(found.length ? `영어가 빠진 줄 ${found.length}개` : '빠진 것 없음');
  process.exitCode = found.length ? 1 : 0;
}
