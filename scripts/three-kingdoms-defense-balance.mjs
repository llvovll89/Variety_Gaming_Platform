// 삼국 진형 디펜스 밸런스 측정: 테스트의 단순 봇(tests/three-kingdoms-defense-bot.mjs)을 여러 씨앗으로 돌려 평정 수를 센다.
//   node scripts/three-kingdoms-defense-balance.mjs [쉬움 판 수=60] [어려움 판 수=24]
//   ... --growth=0.35,0.35    쉬움·어려움 적 체력 1차 증가(DIFFICULTIES.growth)를 잠깐 바꿔 재 본다(파일은 그대로)
//   ... --quad=0.02,0.02      쉬움·어려움 적 체력 2차 증가(DIFFICULTIES.quad)
//   ... --cube=0.0014,0.00035 쉬움·어려움 적 체력 3차 증가(DIFFICULTIES.cube)
//   ... --hp=4.8,4            쉬움·어려움 적 체력 바탕(DIFFICULTIES.hp)을 잠깐 바꿔 재 본다
//   ... --without=id,id       그 장수들을 빼고 잰다(장수 수가 승률에 주는 영향 보기)
//   ... --chapter=2           그 장으로 잰다(2장은 호뢰관 관문이 선다)
//   ... --chhp=1.2,1.3,1      그 장의 쉬움·어려움·단판 체력 배수(CHAPTERS[n].modes[*].hp)를 잠깐 바꿔 재 본다
//   ... --chlate=1,1.5        그 장의 쉬움·어려움 후반 가중(CHAPTERS[n].modes[*].late)
//   ... --gate=100            그 장 관문의 HP를 잠깐 바꿔 재 본다
//   ... --risks=armor,ruin    위험 조건을 켜고 잰다(RISKS의 id)
//   ... --drop=camp,feint     그 진형·사건(FORMATIONS·EVENTS의 id)을 빼고 잰다(새 진형·사건이 승률에 주는 영향 보기)
//   ... --hist                판이 끝난 웨이브를 열 웨이브 묶음으로 센다(어디서 지는지 보기)
// 테스트의 밸런스 기준(씨앗 1~8 쉬움 1~5승, 1~6 어려움 2승 이하)은 표본이 작아 흔들리므로, 바꿀 땐 이걸로 60판 이상 본다.
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBot } from '../tests/three-kingdoms-defense-bot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 엔진과 데이터를 한 묶음으로 읽어야 데이터 표를 고친 것이 엔진에도 보인다.
const entry = `export * as E from './src/games/three-kingdoms-defense/engine.ts';
export * as D from './src/games/three-kingdoms-defense/data.ts';`;
const out = await build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { E, D } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);

const args = process.argv.slice(2);
const flag = name => args.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const [easyN = 60, hardN = 24, quickN = 0] = args.filter(a => !a.startsWith('--')).map(Number);
// 셋째 숫자는 단판(30웨이브) 판 수. --qhp=1 로 단판 바탕 체력을 잠깐 바꿔 본다.
const qhp = flag('qhp');
if (qhp) D.DIFFICULTIES.quick.hp = Number(qhp);
const growth = flag('growth')?.split(',').map(Number);
if (growth) { D.DIFFICULTIES.easy.growth = growth[0]; D.DIFFICULTIES.hard.growth = growth[1] ?? D.DIFFICULTIES.hard.growth; }
const quad = flag('quad')?.split(',').map(Number);
if (quad) { D.DIFFICULTIES.easy.quad = quad[0]; D.DIFFICULTIES.hard.quad = quad[1] ?? D.DIFFICULTIES.hard.quad; }
const cube = flag('cube')?.split(',').map(Number);
if (cube) { D.DIFFICULTIES.easy.cube = cube[0]; D.DIFFICULTIES.hard.cube = cube[1] ?? D.DIFFICULTIES.hard.cube; }
// --late=1.2,1.6  쉬움·어려움 후반 가중(DIFFICULTIES.late)
const late = flag('late')?.split(',').map(Number);
if (late) { D.DIFFICULTIES.easy.late = late[0]; D.DIFFICULTIES.hard.late = late[1] ?? D.DIFFICULTIES.hard.late; }
// --draw=40,30,20,9,0.9,0.1  뽑기 등급 확률(DRAW_WEIGHTS) · --step=95,4.5,0.5  합성 승급 확률(MERGE_STEP)
const drawW = flag('draw')?.split(',').map(Number);
if (drawW) drawW.forEach((w, i) => { D.DRAW_WEIGHTS[i] = w; });
const stepW = flag('step')?.split(',').map(Number);
if (stepW) stepW.forEach((w, i) => { D.MERGE_STEP[i] = w; });
const hp = flag('hp')?.split(',').map(Number);
if (hp) { D.DIFFICULTIES.easy.hp = hp[0]; D.DIFFICULTIES.hard.hp = hp[1] ?? D.DIFFICULTIES.hard.hp; }
for (const id of flag('without')?.split(',') ?? []) {
  const i = D.UNITS.findIndex(u => u.id === id);
  if (i < 0) throw new Error(`모르는 장수: ${id}`);
  D.UNITS.splice(i, 1);
}

const bot = makeBot(E, D);
const chapter = Number(flag('chapter') ?? 1);
if (!D.CHAPTERS[chapter]) throw new Error(`모르는 장: ${chapter}`);
const chhp = flag('chhp')?.split(',').map(Number);
if (chhp) ['easy', 'hard', 'quick'].forEach((d, i) => { const m = D.CHAPTERS[chapter].modes?.[d]; if (m && chhp[i]) m.hp = chhp[i]; });
const chlate = flag('chlate')?.split(',').map(Number);
if (chlate) ['easy', 'hard'].forEach((d, i) => { const m = D.CHAPTERS[chapter].modes?.[d]; if (m && chlate[i] !== undefined) m.late = chlate[i]; });
const drop = flag('drop')?.split(',').filter(Boolean) ?? [];
for (const id of drop) {
  const list = [D.FORMATIONS, D.EVENTS].find(l => l.some(x => x.id === id));
  if (!list) throw new Error(`모르는 진형·사건: ${id}`);
  list.splice(list.findIndex(x => x.id === id), 1);
}
const risks = flag('risks')?.split(',').filter(Boolean) ?? [];
for (const r of risks) if (!D.RISKS[r]) throw new Error(`모르는 위험 조건: ${r}`);
const gateHp = flag('gate');
if (gateHp && D.CHAPTERS[chapter].gate) D.CHAPTERS[chapter].gate.hp = Number(gateHp);
for (const [diff, n] of [['easy', easyN], ['hard', hardN], ['quick', quickN]]) {
  if (!n) continue;
  let wins = 0;
  const reached = [], minutes = [];
  for (let seed = 1; seed <= n; seed++) {
    const s = bot(diff, seed, chapter, risks);
    if (s.phase === 'won') { wins++; minutes.push(s.time / 60); } // 웨이브가 쉬지 않고 이어져 s.time이 곧 ×1 전투 시간
    reached.push(s.phase === 'won' ? s.waves + 1 : s.wave);
  }
  reached.sort((a, b) => a - b);
  if (args.includes('--hist')) {
    const bins = {};
    for (const w of reached) { const k = Math.floor((w - 1) / 10) * 10 + 1; bins[k] = (bins[k] ?? 0) + 1; }
    console.log(`  ${diff} 끝난 웨이브: ${Object.entries(bins).map(([k, c]) => `${k}~${Number(k) + 9}: ${c}`).join(' · ')}`);
  }
  console.log(`${chapter > 1 ? `${chapter}장 ` : ""}${risks.length ? `[${risks.join('+')}] ` : ''}${diff}: ${wins}/${n} 평정 (${Math.round((wins / n) * 100)}%), 도달 웨이브 가운데 ${reached[Math.floor(n / 2)]} · 장수 ${D.UNITS.length}명 · 바탕 ${D.DIFFICULTIES[diff].hp} · 증가 ${D.DIFFICULTIES[diff].growth}+${D.DIFFICULTIES[diff].quad}n²+${D.DIFFICULTIES[diff].cube}n³${minutes.length ? ` · 평정 판 ×1 길이 가운데 ${Math.round(minutes.sort((a, b) => a - b)[Math.floor(minutes.length / 2)])}분` : ''}`);
}
