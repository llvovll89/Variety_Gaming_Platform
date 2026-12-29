/**
 * 삼국 진형 디펜스의 저장본 표본을 만든다: 봇이 26웨이브까지 치른 판을 싸우는 한가운데서 멈춰 저장한 것.
 * save.ts의 VERSION을 올리면 그 버전의 표본을 하나 더 만들어 함께 커밋한다(예전 표본은 그대로 둔다).
 *   node tests/fixtures/make-defense-save.mjs [소스 폴더=.]
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = resolve(process.argv[2] ?? '.');
const load = async file => {
  const out = await build({ entryPoints: [resolve(root, 'src/games/three-kingdoms-defense', file)], bundle: true, write: false, format: 'esm', platform: 'node' });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
const E = await load('engine.ts'), D = await load('data.ts'), S = await load('save.ts');
const { makeBot } = await import(pathToFileURL(resolve(root, 'tests/three-kingdoms-defense-bot.mjs')));
let raw = null;
globalThis.localStorage = { getItem: () => raw, setItem: (_, value) => { raw = value; }, removeItem: () => {} };

/** 싸우는 한가운데: 적이 길을 걷고 있고, 아직 나올 적도 남았다. */
const midBattle = s => s.phase === 'battle' && s.wave === 26 && s.enemies.length > 3 && s.enemies.some(e => e.d > 10) && s.spawnIdx < s.spawns.length;
class Reached extends Error { constructor(run) { super(); this.run = run; } }
const play = makeBot({ ...E, step(s, dt) { for (let i = 0; i < 10; i++) { E.step(s, dt / 10); if (midBattle(s)) throw new Reached(s); } } }, D);
for (let seed = 1; !raw; seed++) {
  try { play('easy', seed); } catch (e) {
    if (!(e instanceof Reached)) throw e;
    Object.assign(e.run, { notes: [], drops: [] }); // 화면이 띄우고 비우는 칸. 봇은 비우지 않아 여기서 비운다.
    S.saveRun(e.run, { ms: 1_500_000, reported: 1_200_000 });
    const name = `defense-save-v${JSON.parse(raw).v}.json`;
    writeFileSync(new URL(name, import.meta.url), raw + '\n');
    console.log(name, `${raw.length} bytes, seed ${seed}, enemies ${e.run.enemies.length}, hp ${e.run.hp}`);
  }
}
