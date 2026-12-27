import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';
import { checkAll, uncovered } from '../scripts/dead-zone/lang-check.mjs';

// 데드 존 언어(한국어·영어): 고르기, 그리고 영어가 빠진 한국어 문구가 없는지.
const ENTRY = `
  export * from './src/games/dead-zone/lang.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { goalOf } from './src/games/dead-zone/goals.ts';
  export { PAD_HELP } from './src/games/dead-zone/gamepad.ts';
  export { STRUCTURES } from './src/games/dead-zone/shelter.ts';
  export { REGIONS } from './src/games/dead-zone/regions.ts';
  export { EXPLORE_ZONES, zoneLabel } from './src/games/dead-zone/zones.ts';
`;
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;

test('언어 고르기: 브라우저 밖에서는 한국어, 한국어가 아닌 브라우저는 영어, 모르는 값은 버린다', async () => {
  const G = await loadBundle(ENTRY);
  assert.equal(G.LANG, 'ko');
  assert.equal(G.L('가방', 'Bag'), '가방');
  for (const tag of ['ko', 'ko-KR', 'KO-kr']) assert.equal(G.langOf(tag), 'ko', tag);
  for (const tag of ['en-US', 'ja', 'kok', '', undefined, null]) assert.equal(G.langOf(tag), 'en', String(tag));
  for (const v of ['ko', 'en']) assert.equal(G.parseLang(v), v);
  for (const v of ['kr', '', null, 1, undefined]) assert.equal(G.parseLang(v), null);
  assert.deepEqual([...G.LANGS], ['ko', 'en']);
});

test('영어로 불러오면 표와 안내가 영어로 나온다(한글이 섞이지 않는다)', async () => {
  globalThis.__dzLang = 'en';
  let G;
  try { G = await loadBundle(ENTRY); } finally { delete globalThis.__dzLang; }
  assert.equal(G.LANG, 'en');
  assert.equal(G.L('가방', 'Bag'), 'Bag');
  const texts = [
    ...Object.values(G.ITEMS).flatMap(i => [i.name, i.desc ?? i.description ?? '']),
    ...Object.values(G.STRUCTURES).flatMap(s => [s.name, s.desc ?? '']),
    ...G.REGIONS.flatMap(r => [r.name, r.intro, r.reward, r.riskLabel]),
    ...G.PAD_HELP.flatMap(k => [k.key, k.text]),
  ].filter(t => typeof t === 'string');
  assert.ok(texts.length > 150, `글 ${texts.length}개`);
  const korean = texts.filter(t => HANGUL.test(t));
  assert.deepEqual(korean, []);
  assert.ok(texts.every(t => t === '' || /[A-Za-z0-9]/.test(t)));
  // 동네 구역 이름은 저장·업적이 쓰는 값이라 한국어로 남고, 보여 줄 때만 옮긴다: 하나도 빠지지 않아야 한다.
  assert.ok(G.EXPLORE_ZONES.every(z => HANGUL.test(z) && !HANGUL.test(G.zoneLabel(z))), G.EXPLORE_ZONES.map(G.zoneLabel).join(', '));
  const start = { searched: 0, walls: 0, stage: 0, regions: 0, bosses: 0, rescue: 'idle', clock: 480, raid: 'none' };
  for (const [coarse, pad] of [[false, false], [false, true], [true, false]]) {
    const g = G.goalOf(start, coarse, pad);
    assert.ok(!HANGUL.test(g.title + g.hint), `${g.title} / ${g.hint}`);
  }
});

test('검사 도구: 주석·L()의 첫 인자·ko-only 줄은 빼고 남은 한글만 잡는다', () => {
  const left = src => uncovered(src).split('\n').map((l, i) => (HANGUL.test(l) ? i + 1 : 0)).filter(Boolean);
  assert.deepEqual(left(`// 주석\n/* 여러 줄\n 주석 */\nconst a = L('가방', 'Bag');`), []);
  assert.deepEqual(left(`const a = '가방';`), [1]);
  assert.deepEqual(left(`const a = L(\`\${name}을 주웠다\`, \`Picked up \${name}\`);\nconst b = <p>닫기</p>;`), [2]);
  // 둘째 인자에 한글이 남으면 잡는다.
  assert.deepEqual(left(`const a = L('가방', '가방');`), [1]);
  assert.deepEqual(left(`const KO = '한국어'; // ko-only`), []);
  // 끼운 값 안의 문자열과 괄호를 건너 첫 인자의 끝을 찾는다.
  assert.deepEqual(left(`L(\`\${f(a, '을')} 주웠다 (\${n}개)\`, \`Picked up \${a} (\${n})\`)`), []);
  // 주소의 // 는 주석이 아니다.
  assert.deepEqual(left(`const u = 'https://example.com/가';`), [1]);
  // 다른 함수 이름의 끝이 L인 것은 L()이 아니다.
  assert.deepEqual(left(`const a = LABEL('가방', 'Bag');`), [1]);
});

test('게임 소스에 영어가 빠진 한국어 문구가 없다', () => {
  const found = checkAll();
  assert.deepEqual(found.slice(0, 20).map(f => `${f.file}:${f.line} ${f.text}`), [], `영어가 빠진 줄 ${found.length}개. node scripts/dead-zone/lang-check.mjs 로 본다`);
});
