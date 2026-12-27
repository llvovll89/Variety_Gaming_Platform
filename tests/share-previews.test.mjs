import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escapeHtml, gamePage, jpegSize, robotsTxt, siteOrigin, sitemapXml } from '../scripts/share-previews.mjs';

// The built page differs from the source only in its script/link tags, so the source stands in for it.
const base = readFileSync('index.html', 'utf8')
  .replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" crossorigin src="/assets/index-abc123.js"></script>')
  .replace('</title>', '</title>\n    <link rel="stylesheet" crossorigin href="/assets/index-abc123.css">');
const origin = siteOrigin(base);
const game = { id: 'dead-zone', name: '펜스라인: 새벽까지', title: '펜스라인: 새벽까지 · GH ARCADE', description: '좀비 생존 게임 · 개발 중', image: '/art/hub/dead-zone-large.jpg', imageSize: { width: 1280, height: 720 } };
const content = (html, key) => new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`).exec(html)?.[1];
const count = (html, pattern) => [...html.matchAll(pattern)].length;

test('site origin comes from the page itself', () => {
  assert.match(origin, /^https:\/\/[^/]+$/);
  assert.throws(() => siteOrigin('<html><head></head></html>'));
});

test('the home page declares its canonical address', () => {
  assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(base)?.[1], `${origin}/`);
});

test('a game page carries the game title, description, address and cover', () => {
  const html = gamePage(base, game);
  const url = `${origin}/play/dead-zone`;
  assert.ok(html.includes('<title>펜스라인: 새벽까지 · GH ARCADE</title>'));
  assert.equal(content(html, 'description'), game.description);
  assert.equal(content(html, 'og:title'), game.title);
  assert.equal(content(html, 'og:description'), game.description);
  assert.equal(content(html, 'og:url'), url);
  assert.equal(content(html, 'og:image'), `${origin}/art/hub/dead-zone-large.jpg`);
  assert.equal(content(html, 'og:image:width'), '1280');
  assert.equal(content(html, 'og:image:height'), '720');
  assert.equal(content(html, 'og:image:alt'), '펜스라인: 새벽까지 커버 그림');
  assert.equal(content(html, 'og:locale'), 'ko_KR');
  assert.equal(content(html, 'twitter:card'), 'summary_large_image');
  assert.equal(content(html, 'twitter:title'), game.title);
  assert.equal(content(html, 'twitter:description'), game.description);
  assert.equal(content(html, 'twitter:image'), `${origin}/art/hub/dead-zone-large.jpg`);
  assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(html)?.[1], url);
});

test('each tag appears once and nothing of the home page is left', () => {
  const html = gamePage(base, game);
  for (const key of ['description', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:image']) {
    assert.equal(count(html, new RegExp(`<meta (?:name|property)="${key}" `, 'g')), 1, key);
  }
  assert.equal(count(html, /rel="canonical"/g), 1);
  assert.equal(count(html, /<title>/g), 1);
  assert.ok(!html.includes('og-image.jpg'));
  assert.ok(!html.includes(content(base, 'og:title')));
  // Generating twice (a page made from a page) must not stack tags.
  assert.equal(gamePage(html, game), html);
});

test('the page still boots the same app', () => {
  const html = gamePage(base, game);
  const tags = text => text.match(/<script\b[\s\S]*?<\/script>|<link\b(?![^>]*rel="canonical")[^>]*>/g);
  assert.deepEqual(tags(html), tags(base));
  assert.ok(html.includes('<script type="module" crossorigin src="/assets/index-abc123.js"></script>'));
  assert.ok(html.includes('<div id="root"></div>'));
  assert.ok(html.trimEnd().endsWith('</html>'));
});

test('registry text is escaped in text and attribute positions', () => {
  const nasty = { ...game, id: 'a b', name: 'Tom & "Jerry"', title: `</title><script>alert(1)</script> & "x" 'y' $& $1`, description: `"><img src=x onerror=alert(1)> & $'` };
  const html = gamePage(base, nasty);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes(`<title>${escapeHtml(nasty.title)}</title>`));
  assert.equal(content(html, 'description'), escapeHtml(nasty.description));
  assert.equal(content(html, 'og:image:alt'), 'Tom &amp; &quot;Jerry&quot; 커버 그림');
  assert.equal(content(html, 'og:url'), `${origin}/play/a%20b`);
  assert.equal(count(html, /<title>/g), 1);
  assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
});

test('an unknown image size leaves no size behind', () => {
  const html = gamePage(base, { ...game, imageSize: null });
  assert.equal(content(html, 'og:image:width'), undefined);
  assert.equal(content(html, 'og:image:height'), undefined);
});

test('sitemap lists the home page and every game; robots points at it', () => {
  const xml = sitemapXml(origin, ['dead-zone', 'night-train']);
  assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), [`${origin}/`, `${origin}/play/dead-zone`, `${origin}/play/night-train`]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  const robots = robotsTxt(origin);
  assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
});

test('jpeg size is read from the hub cover, and junk gives null', () => {
  const size = jpegSize(readFileSync('public/art/hub/dead-zone-large.jpg'));
  assert.ok(size && size.width >= 600 && size.height >= 300, JSON.stringify(size));
  assert.equal(jpegSize(Buffer.from('not a jpeg')), null);
});
