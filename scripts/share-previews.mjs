// 게임별 공유 미리보기: `vite build` 뒤에 돌아 dist/play/<id>/index.html, dist/sitemap.xml, dist/robots.txt를 쓴다.
//   node scripts/share-previews.mjs [dist 폴더=dist]
// 모든 /play/<id>가 같은 index.html로 가면 카카오톡·슬랙·X 미리보기와 검색 결과가 전부 허브 것으로 나온다.
// 그래서 게임마다 제목·설명·커버만 바꾼 index.html 사본을 둔다. 앱은 그대로 같은 스크립트로 뜬다.
// 글은 한국어다(lang.ts는 브라우저 밖에서 한국어를 고른다). 자세한 것은 docs/share-previews.md.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** 레지스트리의 글은 믿지 않는다: 태그 안 글과 속성 값 어디에 넣어도 안전하게 바꾼다. */
export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** XML(sitemap)에 넣는 글. 바꿀 글자는 HTML과 같다. */
const escapeXml = escapeHtml;

/** index.html의 og:url에서 사이트 주소(origin)를 읽는다. 주소를 여기 따로 적어 두지 않기 위해서다. */
export function siteOrigin(html) {
  const url = /<meta\s+property="og:url"\s+content="([^"]+)"/.exec(html)?.[1];
  if (!url) throw new Error('index.html에 og:url이 없어 사이트 주소를 알 수 없다');
  return new URL(url).origin;
}

const beforeHeadEnd = (html, tag) => {
  if (!html.includes('</head>')) throw new Error('index.html에 </head>가 없다');
  return html.replace('</head>', () => `  ${tag}\n  </head>`);
};

const metaPattern = key => new RegExp(`<meta\\s+(?:name|property)="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+content="[^"]*"\\s*/?>`, 'g');

/** <meta>의 content를 바꾼다. 없으면 </head> 앞에 넣는다. value가 null이면 그 태그를 지운다. */
function setMeta(html, attr, key, value) {
  const pattern = metaPattern(key);
  if (value == null) return html.replace(new RegExp(`[ \\t]*${pattern.source}\\r?\\n?`, 'g'), '');
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  let seen = false;
  // 함수로 바꿔 넣는다: 문자열로 넣으면 값 속의 $&·$1이 치환 기호로 읽힌다.
  const out = html.replace(pattern, () => (seen ? '' : ((seen = true), tag)));
  return seen ? out : beforeHeadEnd(html, tag);
}

function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  let seen = false;
  const out = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/g, () => (seen ? '' : ((seen = true), tag)));
  return seen ? out : beforeHeadEnd(html, tag);
}

/** 게임 페이지 주소. 앱의 gamePath(src/platform/route.ts)와 같은 꼴이다. */
export const gameUrl = (origin, id) => `${origin}/play/${encodeURIComponent(id)}`;

/**
 * 빌드된 index.html을 그 게임의 페이지로 바꾼다: 제목, 설명, canonical, og·twitter 태그만 바꾸고
 * 스크립트·스타일 태그는 건드리지 않는다.
 *
 * game: { id, title(문서 제목: 앱이 실행 중에 쓰는 것과 같아야 깜빡이지 않는다), name, description, image(/로 시작하는 경로), imageSize? }
 */
export function gamePage(html, game, origin = siteOrigin(html)) {
  const url = gameUrl(origin, game.id);
  const image = new URL(game.image, origin).href;
  if (!/<title>[^<]*<\/title>/.test(html)) throw new Error('index.html에 <title>이 없다');
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(game.title)}</title>`);
  out = setMeta(out, 'name', 'description', game.description);
  out = setCanonical(out, url);
  out = setMeta(out, 'property', 'og:url', url);
  out = setMeta(out, 'property', 'og:title', game.title);
  out = setMeta(out, 'property', 'og:description', game.description);
  out = setMeta(out, 'property', 'og:image', image);
  // 크기는 아는 것만 적는다. 모르면 허브 그림의 크기가 남지 않게 지운다.
  out = setMeta(out, 'property', 'og:image:width', game.imageSize ? String(game.imageSize.width) : null);
  out = setMeta(out, 'property', 'og:image:height', game.imageSize ? String(game.imageSize.height) : null);
  out = setMeta(out, 'property', 'og:image:alt', `${game.name} 커버 그림`);
  out = setMeta(out, 'name', 'twitter:card', 'summary_large_image');
  out = setMeta(out, 'name', 'twitter:title', game.title);
  out = setMeta(out, 'name', 'twitter:description', game.description);
  out = setMeta(out, 'name', 'twitter:image', image);
  return out;
}

/** 허브와 게임 주소를 모두 적은 sitemap.xml. */
export function sitemapXml(origin, ids) {
  const urls = [`${origin}/`, ...ids.map(id => gameUrl(origin, id))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${escapeXml(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

/** 모두 허용하고 sitemap 위치를 알린다. */
export function robotsTxt(origin) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

/** JPEG의 가로·세로(SOF 표식). 읽지 못하면 null: 그때는 크기 태그를 적지 않는다. */
export function jpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    // SOF0~SOF15 가운데 DHT(C4)·JPG(C8)·DAC(CC)는 크기가 아니다.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
    }
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  return null;
}

/**
 * 게임 목록을 TypeScript 레지스트리에서 읽는다. 게임 본체는 lazy(() => import(...))라 부르지 않으면 필요 없으므로
 * 동적 import는 묶지 않는다(그림·three.js까지 끌려오지 않게). CSS는 비운다(tests/bundle.mjs와 같다).
 */
async function loadGames() {
  const entry = `export { GAMES } from './src/platform/gameRegistry.ts';
export { isPlayable, documentTitle } from './src/platform/route.ts';`;
  const skipLazy = { name: 'skip-lazy', setup(b) { b.onResolve({ filter: /.*/ }, args => (args.kind === 'dynamic-import' ? { path: args.path, external: true } : null)); } };
  const out = await build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env.DEV': 'false' }, plugins: [skipLazy], logLevel: 'silent' });
  const { GAMES, isPlayable, documentTitle } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  return GAMES.filter(isPlayable).map(game => ({ id: game.id, name: game.title, title: documentTitle(game), description: game.shareText ?? game.description, image: game.cover ?? game.thumbnail }));
}

async function main(dist) {
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  // 게임 페이지는 /play/<id>/ 아래에 놓이므로 빌드 파일 주소가 /로 시작해야 한다(Vite의 base 기본값).
  const relative = [...html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(u => !/^(\/|https?:)/.test(u));
  if (relative.length) throw new Error(`index.html에 상대 주소가 있어 /play/<id>/에서 깨진다: ${relative.join(', ')}`);
  const origin = siteOrigin(html);
  const games = await loadGames();
  for (const game of games) {
    // 커버는 public/에 있고 Vite가 dist/로 그대로 옮긴다. 크기는 그 파일에서 읽는다.
    const imageSize = await readFile(join(dist, game.image)).then(jpegSize, () => null);
    if (!imageSize) console.warn(`  ${game.id}: 커버(${game.image}) 크기를 읽지 못해 og:image 크기를 뺀다`);
    const out = join(dist, 'play', game.id, 'index.html');
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, gamePage(html, { ...game, imageSize }, origin));
  }
  await writeFile(join(dist, 'sitemap.xml'), sitemapXml(origin, games.map(g => g.id)));
  await writeFile(join(dist, 'robots.txt'), robotsTxt(origin));
  console.log(`공유 미리보기: 게임 페이지 ${games.length}개, sitemap.xml, robots.txt (${origin})`);
}

// 시험(tests/share-previews.test.mjs)이 위 함수만 불러 쓸 수 있게, 직접 실행할 때만 파일을 쓴다.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(join(ROOT, process.argv[2] ?? 'dist'));
}
