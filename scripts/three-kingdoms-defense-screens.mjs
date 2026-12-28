// 삼국 진형 디펜스 화면 점검: 여러 화면 크기에서 같은 장면을 찍고, 주요 요소의 자리·크기·글꼴을 적어 둔다.
// CSS를 크게 고칠 때 고치기 전에 한 번, 고친 뒤 한 번 돌려 무엇이 움직였는지 본다.
//
//   node scripts/three-kingdoms-defense-screens.mjs <저장소 밖 폴더>                    찍기(빌드부터)
//   node scripts/three-kingdoms-defense-screens.mjs <폴더> --base=<예전 폴더>           찍고 예전과 견주기(달라진 게 있으면 종료 코드 1)
//   ... --only=360x640,1280x720   그 크기만      ... --scenes=plan,battle   그 장면만      ... --skip-build   <폴더>/dist가 있으면 다시 쓴다
//
// 폴더에는 dist/(빌드), <크기>-<장면>.png(눈으로 볼 그림), layout.json(견줄 값)이 생긴다. 검토용이라 저장소 밖에 둔다.
// 서버를 띄우지 않는다: 빌드한 파일을 브라우저 요청에 바로 돌려준다(이 PC는 dev 서버를 오래 띄우면 무겁다).
// 브라우저는 playwright 헤드리스 셸(chrome.exe 헤드리스는 이 PC에서 죽는다). 다른 곳에 있으면 TKD_CHROMIUM=<실행 파일>.
// 판은 정해진 씨앗으로 시작한다(Math.random을 고정): 같은 장수가 같은 순서로 뽑혀 두 번 돌린 값을 견줄 수 있다.
// 결과 장면은 저장한 판의 성 HP를 1로 바꿔 지는 판을 만든다(1분쯤 걸린다. 빼려면 --scenes로 고른다).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
/* global document, innerWidth, getComputedStyle -- page.evaluate 안의 코드는 브라우저에서 돈다 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = args.find(a => !a.startsWith('--'));
if (!out) { console.error('찍은 것을 둘 저장소 밖 폴더를 적어 주세요. 예: node scripts/three-kingdoms-defense-screens.mjs ../tkd-screens/before'); process.exit(2); }
const OUT = resolve(out);
if (OUT.startsWith(resolve(ROOT) + '\\') || OUT.startsWith(resolve(ROOT) + '/')) { console.error('검토용 그림은 저장소 밖에 둡니다.'); process.exit(2); }
mkdirSync(OUT, { recursive: true });

/** 화면 크기: 휴대폰 세로 셋, 세로 태블릿, 가로 휴대폰, 노트북, 넓은 모니터. */
const SIZES = [[360, 640], [390, 844], [430, 932], [768, 1024], [844, 390], [1280, 720], [1900, 900]];
const SCENES = ['menu', 'chapter', 'codex', 'help', 'plan', 'info', 'battle', 'pause', 'result'];
const only = flag('only')?.split(',');
const pick = flag('scenes')?.split(',');
const sizes = SIZES.filter(([w, h]) => !only || only.includes(`${w}x${h}`));
const scenes = new Set(SCENES.filter(s => !pick || pick.includes(s)));

/** 자리를 적어 둘 요소(장면마다 있는 것만 적힌다). 처음 몇 개만 센다. */
const WATCH = [
  '.td-top-play', '.td-top-left', '.td-top-right', '.td-res', '.td-hpbar', '.td-wave', '.td-wave h1', '.td-scroll', '.td-gauge', '.td-timer', '.td-icon',
  '.td-arena', '.td-side', '.td-next-strip', '.td-zoom', '.td-hint', '.td-coach', '.td-mergebar', '.td-bench', '.td-slot', '.td-bench-count',
  '.td-dock', '.td-ups', '.td-up', '.td-go', '.td-draw-btn', '.td-info', '.td-info-stats', '.td-info-cmds',
  '.td-menu', '.td-hero', '.td-pick', '.td-diff', '.td-start', '.td-title', '.td-chapters', '.td-chapter', '.td-sealed',
  '.kit-dialog', '.kit-title', '.kit-actions', '.kit-pager', '.td-codex-list', '.td-codex-detail', '.td-codex-stage', '.kit-stats', '.kit-score',
];
const STYLE = ['display', 'fontSize', 'fontWeight', 'fontFamily', 'color', 'backgroundColor', 'borderRadius'];

// ── 빌드 ──
const DIST = join(OUT, 'dist');
if (!args.includes('--skip-build') || !existsSync(join(DIST, 'index.html'))) {
  const { build } = await import('vite');
  console.log('빌드 중…');
  await build({ root: ROOT, logLevel: 'error', build: { outDir: DIST, emptyOutDir: true, reportCompressedSize: false } });
}

// ── 브라우저 ──
function findShell() {
  if (process.env.TKD_CHROMIUM) return process.env.TKD_CHROMIUM;
  const base = process.platform === 'win32' ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright') : process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright') : join(homedir(), '.cache/ms-playwright');
  if (!existsSync(base)) return undefined;
  const dirs = readdirSync(base).filter(d => d.startsWith('chromium_headless_shell-')).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const sub of ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell']) {
      if (existsSync(join(base, d, sub))) return join(base, d, sub);
    }
  }
  return undefined;
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const HOST = 'http://tkd.local';

/** 정해진 씨앗의 Math.random(같은 판이 나오게). */
const SEED_SCRIPT = `(() => { let a = 20261214; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

const browser = await chromium.launch({ executablePath: findShell() });
const layout = {};
const problems = [];

for (const [w, h] of sizes) {
  const size = `${w}x${h}`;
  const phone = w < 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone && w < h, locale: 'ko-KR' }); // 단추를 한국어 이름표로 찾는다
  await ctx.addInitScript(SEED_SCRIPT);
  await ctx.route(`${HOST}/**`, async route => {
    const url = new URL(route.request().url());
    let file = join(DIST, decodeURIComponent(url.pathname));
    if (!extname(file) || !existsSync(file)) file = join(DIST, 'index.html'); // 화면 주소는 index.html이 받는다
    await route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => problems.push(`${size}: 페이지 오류 ${e.message.slice(0, 160)}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`${size}: console.error ${m.text().slice(0, 160)}`); });

  const record = async scene => {
    if (!scenes.has(scene)) return;
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(OUT, `${size}-${scene}.png`) });
    const snap = await page.evaluate(([watch, style]) => {
      const res = { overflowX: document.documentElement.scrollWidth - innerWidth, els: {} };
      for (const sel of watch) {
        const els = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length > 0).slice(0, 6);
        if (!els.length) continue;
        res.els[sel] = els.map(e => {
          const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), ...Object.fromEntries(style.map(k => [k, cs[k]])) };
        });
      }
      return res;
    }, [WATCH, STYLE]);
    layout[`${size} ${scene}`] = snap;
    if (snap.overflowX > 0) problems.push(`${size} ${scene}: 화면이 옆으로 ${snap.overflowX}px 넘친다`);
  };
  const tryStep = async (name, fn) => { try { await fn(); } catch (e) { problems.push(`${size} ${name}: 못 함 (${e.message.split('\n')[0].slice(0, 140)})`); } };

  await page.goto(`${HOST}/play/three-kingdoms-defense`, { waitUntil: 'load' });
  await page.waitForSelector('.td-start');
  await page.waitForTimeout(600);
  await record('menu');
  // 닫힌 2장을 고른 메뉴(난이도·출진 자리에 여는 법이 선다). 다시 1장으로 돌려 둔다.
  if (scenes.has('chapter')) await tryStep('chapter', async () => {
    await page.locator('.td-chapter').nth(1).click();
    await page.waitForSelector('.td-sealed');
    await record('chapter');
    await page.locator('.td-chapter').first().click();
    await page.waitForSelector('.td-start');
  });
  if (scenes.has('codex')) await tryStep('codex', async () => { await page.click('[aria-label="장수 도감"]'); await record('codex'); await page.keyboard.press('Escape'); });
  if (scenes.has('help')) await tryStep('help', async () => { await page.click('[aria-label="게임 방법"]'); await record('help'); await page.keyboard.press('Escape'); });

  const needPlay = ['plan', 'info', 'battle', 'pause', 'result'].some(s => scenes.has(s));
  if (needPlay) {
    await page.click('.td-start');
    await page.waitForSelector('.td-dock');
    await page.waitForTimeout(400);
    for (let i = 0; i < 7; i++) { await page.keyboard.press('d'); await page.waitForTimeout(40); }
    await record('plan');
    if (scenes.has('info')) await tryStep('info', async () => {
      await page.locator('.td-bench .td-slot').first().click();
      await page.waitForSelector('.td-info');
      await record('info');
      await page.locator('.td-info-close').click();
    });
    // 대기열 앞 넷을 격자 가운데에 끌어다 놓고 출진한다.
    await tryStep('place', async () => {
      const cv = await page.locator('.td-canvas').boundingBox();
      for (const [fx, fy] of [[0.5, 0.5], [0.6, 0.5], [0.4, 0.5], [0.5, 0.4]]) {
        const b = await page.locator('.td-bench .td-slot').first().boundingBox();
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await page.mouse.down();
        await page.mouse.move(cv.x + cv.width * fx, cv.y + cv.height * fy, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(120);
      }
    });
    // 정비 시계(5초)가 먼저 다 되면 저절로 출진하고, 그 뒤의 Space는 「다음 웨이브」가 된다. 기계 빠르기에 따라 찍히는 웨이브가 달라지지 않게 정비 중일 때만 누른다.
    if (await page.locator('.td-gauge-plan').count()) await page.keyboard.press('Space');
    await tryStep('battle', async () => { await page.waitForSelector('.td-gauge:not(.td-gauge-plan)', { timeout: 15000 }); await page.waitForTimeout(1500); await record('battle'); });
    if (scenes.has('pause') || scenes.has('result')) await tryStep('pause', async () => { await page.keyboard.press('p'); await page.waitForSelector('.kit-dialog'); await record('pause'); });
    if (scenes.has('result')) await tryStep('result', async () => {
      await page.getByText('저장하고 나가기').click();
      await page.waitForSelector('.td-start');
      await page.evaluate(() => {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i), v = localStorage.getItem(k);
          if (!v || !v.includes('"maxHp"')) continue;
          const o = JSON.parse(v), run = o.run ?? o.value?.run;
          if (run) { run.hp = 1; localStorage.setItem(k, JSON.stringify(o)); }
        }
      });
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('.td-dock, .td-continue');
      if (await page.locator('.td-continue').count()) await page.click('.td-continue');
      await page.waitForSelector('.td-dock');
      if (await page.getByText('계속하기').count()) await page.getByText('계속하기').click();
      await page.keyboard.press('f'); await page.keyboard.press('f');
      await page.waitForSelector('.td-result', { timeout: 180000 });
      await page.waitForTimeout(700);
      await record('result');
    });
  }
  await ctx.close();
  console.log(`${size} 찍음`);
}
await browser.close();
writeFileSync(join(OUT, 'layout.json'), JSON.stringify(layout, null, 1));

// ── 예전과 견주기 ──
let changed = 0;
const base = flag('base');
if (base) {
  const old = JSON.parse(readFileSync(join(resolve(base), 'layout.json'), 'utf8'));
  const lines = [];
  for (const [key, now] of Object.entries(layout)) {
    const was = old[key];
    if (!was) { lines.push(`${key}: 예전에 없던 장면`); continue; }
    for (const sel of new Set([...Object.keys(was.els), ...Object.keys(now.els)])) {
      const a = was.els[sel] ?? [], b = now.els[sel] ?? [];
      if (a.length !== b.length) { lines.push(`${key} ${sel}: ${a.length}개 → ${b.length}개`); continue; }
      a.forEach((p, i) => {
        const q = b[i], diffs = [];
        for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(p[k] - q[k]) > 2) diffs.push(`${k} ${p[k]}→${q[k]}`);
        for (const k of STYLE) if (p[k] !== q[k]) diffs.push(`${k} ${p[k]}→${q[k]}`);
        if (diffs.length) lines.push(`${key} ${sel}[${i}]: ${diffs.join(', ')}`);
      });
    }
  }
  changed = lines.length;
  writeFileSync(join(OUT, 'diff.txt'), lines.join('\n'));
  console.log(changed ? `예전과 다른 곳 ${changed}군데 (${join(OUT, 'diff.txt')}):\n${lines.slice(0, 40).join('\n')}${lines.length > 40 ? `\n… 그 밖에 ${lines.length - 40}군데` : ''}` : '예전과 같다.');
}
if (problems.length) console.log(`\n살펴볼 것 ${problems.length}개:\n${problems.join('\n')}`);
console.log(`\n그림과 값: ${OUT}`);
process.exit(changed || problems.length ? 1 : 0);
