// 허브 미리보기 영상: 게임을 실제로 열어 자동으로 플레이하며 6초를 찍어 public/art/hub/preview/<id>.webm으로 줄인다.
// 게임 모습이 크게 바뀌었을 때 그 게임만 다시 찍는다.
//
//   npm run dev                                                   먼저 띄운다
//   node scripts/hub-previews.mjs --only=ghost-movers,night-train   그 게임만(없으면 모두)
//   ... --url=http://127.0.0.1:5173      ... --sheet=<저장소 밖 폴더>   찍은 장면을 한 장에 모아 눈으로 본다
//
// 브라우저(헤드리스 셸)와 ffmpeg(VP9)은 playwright가 받아 둔 것을 쓴다: npx playwright install chromium ffmpeg
// 자동 플레이는 화면 단추와 글쇠로 하고, 어디를 눌러야 할지는 게임의 상태를 React에서 읽어 정한다(__find). 판은 정해진 씨앗으로 시작한다.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import sharp from 'sharp';
/* global window, document, KeyboardEvent, PointerEvent, innerWidth, innerHeight -- page.evaluate 안의 코드는 브라우저에서 돈다 */

const flag = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const URL_BASE = flag('url') ?? 'http://127.0.0.1:5173', only = flag('only')?.split(','), sheet = flag('sheet');
const OUT = 'public/art/hub/preview', SECONDS = 6, FPS = 24, WIDTH = 480, HEIGHT = 270;

const BASE = process.platform === 'win32' ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright') : process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright') : join(homedir(), '.cache/ms-playwright');
function tool(prefix, file) {
  const dirs = existsSync(BASE) ? readdirSync(BASE).filter(d => d.startsWith(prefix)).sort((a, b) => Number(b.split('-').pop()) - Number(a.split('-').pop())) : [];
  for (const dir of dirs) {
    const found = readdirSync(join(BASE, dir), { recursive: true }).find(f => file.test(String(f)));
    if (found) return join(BASE, dir, String(found));
  }
  throw new Error(`${prefix}를 찾지 못했다: npx playwright install chromium ffmpeg`);
}

// 유령 이삿짐센터의 정답(엔진에 들어 있다): 빙의·능력·이동만으로 끝나는 집 하나를 골라 그대로 옮긴다.
const ghost = await build({ stdin: { contents: `export {LEVELS} from './src/games/ghost-movers/engine';`, resolveDir: '.' }, bundle: true, write: false, format: 'esm' });
const { LEVELS: HOUSES } = await import('data:text/javascript;base64,' + Buffer.from(ghost.outputFiles[0].text).toString('base64'));
const HOUSE = HOUSES.findIndex(l => l.solution[0] === '@lamp' && l.solution.every(t => !t.startsWith('>')));

/** 모든 화면에 먼저 넣는 도구: 정해진 난수, React 안의 값 찾기, 누르기. */
function helpers() {
  let seed = 20270102;
  Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__fibers = function* () {
    const root = document.getElementById('root'), top = root[Object.keys(root).find(k => k.startsWith('__reactContainer'))];
    const stack = [top.stateNode.current];
    while (stack.length) { const f = stack.pop(); yield f; if (f.sibling) stack.push(f.sibling); if (f.child) stack.push(f.child); }
  };
  window.__find = test => {
    const hit = v => { try { return v && typeof v === 'object' && test(v); } catch { return false; } };
    for (const fiber of window.__fibers()) for (let hook = fiber.memoizedState; hook && typeof hook === 'object' && 'next' in hook; hook = hook.next) {
      const v = hook.memoizedState;
      for (const x of [v, v?.current, Array.isArray(v) ? v[0] : null]) if (hit(x)) return x;
    }
    return null;
  };
  window.__key = (code, type) => { for (const t of type ? [type] : ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code, key: code.replace(/^(Key|Digit)/, '').replace('Space', ' ').replace(/^[A-Z]$/, k => k.toLowerCase()), bubbles: true, cancelable: true })); };
  window.__point = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: type === 'pointermove' ? 0 : 1, bubbles: true, cancelable: true }));
  window.__tap = (text, scope = 'button,[role=button]') => {
    const all = root => [...root.querySelectorAll(scope), ...[...root.querySelectorAll('*')].flatMap(e => e.shadowRoot ? all(e.shadowRoot) : [])];
    const list = all(document).filter(e => e.getClientRects().length && !e.disabled && `${e.getAttribute('aria-label') ?? ''} ${e.textContent}`.includes(text));
    const el = list.find(e => e.closest('[role=dialog],dialog')) ?? list[0];
    el?.click();
    return !!el;
  };
}
const wait = ms => ({ wait: ms });
/** 페이지 안에서 정해진 간격으로 되풀이한다. 다음 봇이나 찍기가 끝날 때까지 돈다. */
const bot = (every, run, arg) => ({ every, run, arg });
const WALK = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];

/**
 * 게임마다: store(미리 저장해 둘 것), steps(시작할 때까지: 글자는 그 단추 누르기), play(찍는 동안),
 * before(찍기 전에 미리 플레이할 시간), focus(이 요소를 가운데 두고 16:9로 자른다), zoom([배율, 가로, 세로]: 그 안에서 더 당겨 본다), size(화면 크기).
 */
const GAMES = {
  'dead-zone': {
    steps: [wait(7000), '탐험 시작', wait(2500)],
    play: bot(100, ({ n }) => { const at = n % 60; if (n === 0) { window.__key('ShiftLeft', 'keydown'); window.__key('KeyD', 'keydown'); } if (at === 16) window.__key('KeyS', 'keydown'); if (at === 30) window.__key('KeyD', 'keyup'); if (n > 30 && n % 7 === 0) window.__key('Space'); }),
  },
  'night-train': {
    size: [1280, 720], steps: ['닫기', '출발', wait(1500), '탑승', wait(3000)],
    play: bot(900, () => { const card = [...document.querySelectorAll('.nt-hand-slot:not(.is-unaffordable) button')][0]; if (card) { card.click(); setTimeout(() => document.querySelector('.nt-enemy-button:not(:disabled)')?.click(), 260); } else document.querySelector('.nt-end')?.click(); }),
  },
  'kitchen-fighter': {
    focus: 'canvas', steps: ['시작하기', '한 판 붙기', wait(4500)],
    play: bot(110, ({ n }) => { if (n === 0) window.__key('KeyD', 'keydown'); if (n === 9) window.__key('KeyD', 'keyup'); const combo = ['KeyJ', 'KeyJ', 'KeyK', 'KeyU', 'KeyJ', 'KeyL', 'KeyE', 'KeyK']; if (n > 5 && n % 4 === 0) window.__key(combo[(n / 4) % combo.length]); if (n > 9 && n % 14 === 0) { window.__key('KeyD', 'keydown'); setTimeout(() => window.__key('KeyD', 'keyup'), 250); } }),
  },
  'ghost-movers': {
    size: [1280, 720], focus: 'canvas', zoom: [1.4, .42, .2], store: { 'gh-ghost-movers-v1': JSON.stringify({ unlocked: HOUSE, best: Object.fromEntries(Array.from({ length: HOUSE }, (_, i) => [i, { stars: 3, steps: 20 }])) }) },
    steps: ['업무 이해', wait(2500)],
    play: bot(210, ({ n, arg }) => { const t = arg.tokens[n]; if (!t) return; if (t[0] === '@') window.__tap(arg.names[t.slice(1)]); else window.__key({ U: 'ArrowUp', R: 'ArrowRight', D: 'ArrowDown', L: 'ArrowLeft', '!': 'Space' }[t]); }, { tokens: HOUSES[HOUSE]?.solution ?? [], names: { lamp: '스탠드', sofa: '소파' } }),
  },
  'ten-seconds': {
    size: [1280, 720], focus: 'canvas', zoom: [1, .5, 1], steps: ['첫 번째 시간', wait(900), '이 시간에 들어가기', wait(1200)],
    play: bot(100, ({ n }) => { if (n === 6) window.__tap('A 발판 쪽으로'); if (n === 28) window.__tap('지금 되감기'); if (n === 42) window.__tap('출구'); }),
  },
  'kids-rhythm': {
    steps: ['다음', '시작하기', wait(400), '노래 시작하기', wait(500)], before: 9000,
    play: bot(12, () => { const s = window.__find(o => o.song?.notes && o.results), hud = window.__find(o => typeof o.getSnapshot === 'function' && 'progress' in o.getSnapshot()); if (!s || !hud) return; const now = hud.getSnapshot().progress * s.song.durationMs; for (const note of s.song.notes) if (!s.results[note.id] && Math.abs(note.time - now) < 40) window.__key(`Digit${note.lane + 1}`); }),
  },
  'hangul-words': {
    size: [1120, 630], zoom: [1.55, .5, .12], steps: ['연습 낱말', wait(700)],
    // 정답과 자모가 점점 많이 겹치는 낱말을 넣고 마지막에 맞힌다.
    play: bot(1650, ({ n }) => {
      const answer = window.__find(o => typeof o.answer === 'string' && Array.isArray(o.rows))?.answer, el = document.querySelector('.hw-input'); if (!answer || !el) return;
      const parts = [...answer.normalize('NFD')], shared = w => [...w.normalize('NFD')].filter(j => parts.includes(j)).length;
      const ranked = ['사람', '나무', '바다', '구름', '하늘', '시간', '친구', '학교', '가을', '겨울', '노래', '마음', '아침', '저녁', '기차', '우산', '여름', '거울', '사진', '전화', '신발', '감자', '고기', '시장'].filter(w => w !== answer).sort((x, y) => shared(x) - shared(y));
      const word = [ranked[4], ranked[ranked.length - 5], ranked[ranked.length - 1], answer][n]; if (!word) return;
      const type = v => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new window.Event('input', { bubbles: true })); };
      type(word[0]); setTimeout(() => type(word), 220); setTimeout(() => window.__tap('확인'), 480);
    }),
  },
  'fantasy-tactics': {
    size: [1280, 720], focus: '.ft-map-viewport', steps: ['이제 알겠어요', '새 원정 시작', wait(1200), '다음 대화', wait(300), '다음 대화', wait(300), '전투 시작', wait(800)], before: 14_000,
    play: bot(420, () => {
      if (window.__tap('다음 대화') || window.__tap('전투 시작')) return;
      const battle = window.__find(o => Array.isArray(o.units) && o.selected && o.phase); if (battle?.phase !== 'player') return;
      let map; for (const f of window.__fibers()) if (f.memoizedProps?.onCell && f.memoizedProps.battle) { map = f.memoizedProps; break; }
      if (!map?.interactive) return;
      const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y), me = battle.actor, next = battle.allies.find(u => u.hp > 0 && !u.acted);
      if (!next) return void window.__tap('아군 차례 마치기');
      if (me.acted || me.hp <= 0) return void window.__tap(next.name);
      const foes = battle.units.filter(u => u.hp > 0 && u.team === 'enemy').sort((a, b) => far(me, a) - far(me, b)), hit = foes.find(f => battle.approachPath(f));
      if (hit) return map.onCell({ x: hit.x, y: hit.y }, true); // 다가가서 공격까지 한 번에
      const spot = me.moved || !foes.length ? null : battle.targets('move').filter(p => !battle.at(p)).sort((a, b) => far(a, foes[0]) - far(b, foes[0]))[0];
      if (spot && far(spot, foes[0]) < far(me, foes[0])) map.onCell({ x: spot.x, y: spot.y }, true); else window.__tap('대기');
    }),
  },
  'echo-maze': {
    size: [1280, 720], focus: 'canvas', zoom: [1.12, .45, .4], steps: ['시작하기', '미로로 들어가기', wait(2500)],
    play: bot(185, ({ n, walk }) => {
      if (n === 12) return window.__key('Space');
      const r = window.__find(o => Array.isArray(o.cells) && o.player && o.exit); if (!r) return;
      const goal = r.seals.size ? [...r.seals] : [`${r.exit.x},${r.exit.y}`], dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]], from = `${r.player.x},${r.player.y}`, back = new Map([[from, null]]), queue = [[r.player.x, r.player.y]];
      let end = null; while (queue.length && !end) { const [x, y] = queue.shift(); if (goal.includes(`${x},${y}`) && `${x},${y}` !== from) { end = `${x},${y}`; break; } dirs.forEach(([dx, dy], d) => { const k = `${x + dx},${y + dy}`; if (r.cells[y + dy]?.[x + dx] === 0 && !back.has(k)) { back.set(k, [`${x},${y}`, d]); queue.push([x + dx, y + dy]); } }); }
      let dir = null; while (end && back.get(end)) { dir = back.get(end)[1]; end = back.get(end)[0]; }
      if (dir !== null) window.__key(walk[dir]);
    }),
  },
  'three-kingdoms-defense': {
    size: [1280, 720], zoom: [1.45, .75, .32], steps: [wait(600), '제1장', wait(400), { click: '.td-start' }, wait(2500), ...Array(7).fill([{ key: 'd' }, wait(150)]).flat(), ...[[878, 300], [878, 353], [878, 247], [825, 247], [772, 247], [878, 406], [719, 247]].map((to, i) => ({ drag: `.td-bench .td-slot >> nth=${i}`, to })), { key: 'Space' }, wait(500), { key: 'f' }], before: 20_000,
    play: bot(700, ({ n }) => { if (n % 2 === 0) window.__key('KeyD'); if (document.querySelector('.td-gauge-plan')) window.__key('Space'); document.querySelector('.td-boons button')?.click(); }),
  },
  'three-kingdoms': {
    size: [1600, 900], focus: 'canvas', steps: ['나서다', wait(3500), '안내 닫기', wait(500)],
    play: bot(60, ({ n }) => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(), x = r.x + r.width * .7, y = r.y + r.height * .5; if (n < 14 && n % 2) c.dispatchEvent(new window.WheelEvent('wheel', { deltaY: -90, clientX: x, clientY: y, bubbles: true, cancelable: true })); if (n === 15) window.__point(c, 'pointerdown', x, y); if (n > 15 && n < 90) window.__point(c, 'pointermove', x - (n - 15) * 5, y - Math.sin(n / 22) * 60); if (n === 91) window.__point(c, 'pointerup', x - 375, y); }),
  },
  'three-kingdoms-card': {
    size: [1280, 720], steps: [{ fill: ['유비', '도원성'] }, { click: 'button.seal-button' }, wait(1200), { click: 'nav button >> nth=5' }, wait(900)],
    play: bot(100, ({ n }) => { if (n === 7) window.__tap('1회 모집'); if (n === 15) window.__tap('', '.seal-stage button'); }),
  },
  'hachuping-slither': {
    steps: ['시작하기', '플레이', wait(1500)], before: 24_000,
    play: bot(50, () => {
      const e = window.__find(o => o.world?.player && o.camera), me = e?.world.player; if (!me?.alive) return;
      const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), danger = e.world.snakes.filter(s => s !== me && s.alive).flatMap(s => s.pathHistory.filter((_, i) => i % 6 === 0).concat(s.head)).filter(p => near(p, me.head) < 170);
      let angle; if (danger.length) { const d = danger.sort((a, b) => near(a, me.head) - near(b, me.head))[0]; angle = Math.atan2(me.head.y - d.y, me.head.x - d.x); }
      else { const s = [...e.world.stars.values()].sort((a, b) => near(a.pos, me.head) / (a.value + 1) - near(b.pos, me.head) / (b.value + 1))[0]; angle = Math.atan2(s.pos.y - me.head.y, s.pos.x - me.head.x); }
      window.__point(document.querySelector('canvas'), 'pointermove', innerWidth / 2 + Math.cos(angle) * 200, innerHeight / 2 + Math.sin(angle) * 200);
    }),
  },
  'hachuping-dodge': {
    steps: ['시작하기', '원정 시작', wait(1000)], before: 30_000,
    play: bot(100, ({ n, walk }) => { const at = Math.floor(n / 9) % 4; if (n % 9 === 0) { walk.forEach(k => window.__key(k, 'keyup')); window.__key(walk[at], 'keydown'); window.__key(walk[(at + 1) % 4], 'keydown'); } if (n % 5 === 0) window.__key('Digit1'); /* 레벨이 오르면 첫 번째 룬 */ }),
  },
  'hachuping-jump': {
    steps: ['시작하기', wait(900), '연습 건너뛰고', wait(300)], before: 7_000,
    play: bot(16, () => { const e = window.__find(o => o.player && Array.isArray(o.obstacles) && 'flapFx' in o); if (!e) return; const next = e.obstacles.filter(o => o.x + 70 > 100).sort((a, b) => a.x - b.x)[0], aim = next ? next.gapCenterY + 34 : 380; if (e.awaitingTap || (e.player.y > aim && e.player.vy > -80)) window.__key('Space'); }),
  },
  'hachuping-memory': {
    steps: ['시작하기', '보통', '게임 시작', wait(300)], before: 18_000,
    play: bot(520, () => { const e = window.__find(o => o.state?.sequence && o.playerClickCard), s = e?.state; if (s?.isPlayerTurn) e.playerClickCard(s.sequence[s.playerSequence.length]); }),
  },
  'hachuping-whack-a-mole': {
    steps: ['시작하기', '게임 시작', wait(4200)],
    play: bot(260, () => { [...document.querySelectorAll('.mole-target')].find(b => b.getAttribute('aria-label').includes('두더지 등장'))?.click(); }),
  },
  'hachuping-color-match': {
    steps: ['시작하기', '시작하기', wait(3600)],
    play: bot(620, () => { const e = window.__find(o => o.gameState && o.wrongFlashTimers), s = e?.gameState; if (!s) return; const at = s.options.findIndex(o => o.colorId === s.targetColorId); if (at >= 0) window.__key(`Digit${at + 1}`); }),
  },
  'hachuping-balloon': {
    steps: ['시작하기', '풍선 터뜨리러', wait(4500)], before: 14_000,
    play: bot(480, () => { const e = window.__find(o => Array.isArray(o.balloons) && o.transform), c = document.querySelector('.balloon-app canvas'); if (!e || !c) return; const r = c.getBoundingClientRect(), t = e.transform, b = e.balloons.filter(v => v.y > 130 && v.y < 560).sort((a, z) => a.y - z.y)[0]; if (b) { window.__point(c, 'pointerdown', r.x + t.offsetX + b.x * t.scale, r.y + t.offsetY + b.y * t.scale); window.__point(c, 'pointerup', r.x, r.y); } }),
  },
};

async function step(page, s) {
  if (typeof s === 'string') { const hit = await page.evaluate(t => window.__tap(t), s); if (!hit) console.warn(`  단추 없음: ${s}`); await page.waitForTimeout(450); return; }
  if (s.wait) return page.waitForTimeout(s.wait);
  if (s.key) return page.keyboard.press(s.key);
  if (s.drag) {
    const box = await page.locator(s.drag).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(700, 420, { steps: 4 }); await page.mouse.move(...s.to, { steps: 4 }); await page.mouse.up();
    return page.waitForTimeout(150);
  }
  if (s.click) return page.locator(s.click).first().click();
  if (s.fill) for (const [i, text] of s.fill.entries()) await page.locator('input:visible').nth(i).fill(text);
}
const startBot = (page, b) => page.evaluate(([every, code, arg, walk]) => {
  clearInterval(window.__bot);
  const run = (0, eval)(`(${code})`); let n = 0;
  const tick = () => { try { run({ n: n++, arg, walk }); } catch (error) { window.__botError = String(error); } };
  tick(); window.__bot = setInterval(tick, every);
}, [b.every, b.run.toString(), b.arg ?? null, WALK]);

/** 화면을 SECONDS초 받아(CDP 화면 전송) 일정한 간격의 그림 묶음으로 만든다. */
async function record(page) {
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on('Page.screencastFrame', f => { frames.push({ at: f.metadata.timestamp, data: Buffer.from(f.data, 'base64') }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 2 });
  await page.waitForTimeout(SECONDS * 1000 + 300);
  await cdp.send('Page.stopScreencast');
  if (!frames.length) throw new Error('화면을 받지 못했다');
  const start = frames[0].at; let i = 0;
  return { got: frames.length, frames: Array.from({ length: SECONDS * FPS }, (_, n) => { while (i + 1 < frames.length && frames[i + 1].at - start <= n / FPS) i++; return frames[i].data; }) };
}

/** focus 요소를 가운데 둔, 화면 안의 가장 큰 16:9. */
async function cropOf(page, { focus, zoom = [1, .5, .5] }, [w, h]) {
  const box = focus ? await page.locator(focus).first().boundingBox() : { x: 0, y: 0, width: w, height: h };
  const left = Math.max(0, box.x), top = Math.max(0, box.y), bw = Math.min(w, box.x + box.width) - left, bh = Math.min(h, box.y + box.height) - top;
  const width = Math.floor(Math.min(bw, bh * 16 / 9) / zoom[0]), height = Math.floor(width * 9 / 16);
  return { left: Math.round(left + (bw - width) * zoom[1]), top: Math.round(top + (bh - height) * zoom[2]), width, height };
}

function encode(frames, file) {
  return new Promise((resolve, reject) => {
    const ff = spawn(tool('ffmpeg-', /ffmpeg[^/\\]*$/), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-crf', '33', '-b:v', '0', '-row-mt', '1', '-g', String(SECONDS * FPS), '-an', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    ff.on('error', reject); ff.stdin.on('error', () => {}); ff.on('exit', code => code ? reject(new Error(`ffmpeg ${code}`)) : resolve());
    for (const f of frames) ff.stdin.write(f);
    ff.stdin.end();
  });
}

mkdirSync(OUT, { recursive: true });
if (sheet) mkdirSync(sheet, { recursive: true });
const launch = () => chromium.launch({ executablePath: tool('chromium_headless_shell-', /headless[-_]shell(\.exe)?$/), args: ['--use-angle=' + (process.platform === 'win32' ? 'd3d11' : 'default'), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const queue = Object.keys(GAMES).filter(id => !only || only.includes(id)); let failed = 0;
// 셋씩: 더 늘리면 3D 게임의 움직임이 끊긴다.
await Promise.all([0, 1, 2].map(async () => {
  for (let id; (id = queue.shift());) {
    const game = GAMES[id], size = game.size ?? [960, 540];
    const browser = await launch(); // 게임마다 따로: 3D 게임이 이어지면 한 브라우저의 그래픽 처리기가 죽는다
    const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, locale: 'ko-KR' });
    try {
      await context.addInitScript(helpers);
      await context.addInitScript(store => { for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v); }, game.store ?? {});
      const page = await context.newPage();
      await page.goto(`${URL_BASE}/play/${id}`); await page.waitForTimeout(2500);
      for (const s of game.steps) await step(page, s);
      if (game.before) { await startBot(page, game.play); await page.waitForTimeout(game.before); } else await startBot(page, game.play);
      const crop = await cropOf(page, game, size);
      const { got, frames } = await record(page);
      const small = new Map(); // 같은 그림은 한 번만 줄인다
      for (const f of new Set(frames)) { const image = sharp(f); small.set(f, await image.extract(crop).resize(WIDTH, HEIGHT).jpeg({ quality: 95 }).toBuffer()); }
      const file = `${OUT}/${id}.webm`; await encode(frames.map(f => small.get(f)), file);
      const error = await page.evaluate(() => window.__botError);
      console.log(`${id}: ${Math.round(statSync(file).size / 1024)}KB, 받은 그림 ${got}${error ? `, 봇 오류 ${error}` : ''}`);
      if (sheet) {
        const cells = await Promise.all([0, 1, 2, 3].map(async i => ({ input: small.get(frames[Math.round(i * (frames.length - 1) / 3)]), left: i * (WIDTH + 4), top: 0 })));
        writeFileSync(join(sheet, `${id}.jpg`), await sharp({ create: { width: 4 * (WIDTH + 4), height: HEIGHT, channels: 3, background: '#f0f' } }).composite(cells).jpeg({ quality: 80 }).toBuffer());
      }
    } catch (error) { failed++; console.error(`${id}: 실패 ${String(error).slice(0, 300)}`); }
    await browser.close();
  }
}));
if (failed) process.exitCode = 1;
