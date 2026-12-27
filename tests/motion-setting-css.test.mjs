import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import postcss from 'postcss';
import { motionSettingCss } from '../scripts/motion-setting-css.mjs';

// 허브 설정의 "움직임 줄이기"는 OS 설정과 똑같이 게임 CSS에도 적용돼야 한다.
const ON = ":where(:root[data-kit-motion='reduce'],.kit-motion-reduce)";
const OFF = ":where(:root:not([data-kit-motion='reduce']))";
const run = css => postcss([motionSettingCss()]).process(css, { from: undefined }).css.replace(/\s+/g, ' ').trim();

test('a reduce rule also applies when the arcade setting is on, right after the original', () => {
  const css = run('.a{animation:x}@media (prefers-reduced-motion:reduce){.a,.b::before{animation:none}}.a{color:red}');
  assert.equal(css, `.a{animation:x}@media (prefers-reduced-motion:reduce){.a,.b::before{animation:none}}${ON} .a,${ON} .b::before{animation:none}.a{color:red}`);
});

test('other conditions of the same query are kept', () => {
  const css = run('@media (max-width: 640px) and (prefers-reduced-motion: reduce) { .a { animation: none } }');
  assert.ok(css.includes(`@media (max-width: 640px) { ${ON} .a { animation: none } }`), css);
});

test('a no-preference rule stops applying when the arcade setting is on, and keyframes stay as they are', () => {
  const css = run('@media(prefers-reduced-motion:no-preference){.a{animation:x}@keyframes x{from{opacity:0}to{opacity:1}}}');
  assert.equal(css, `@media(prefers-reduced-motion:no-preference){${OFF} .a{animation:x}@keyframes x{from{opacity:0}to{opacity:1}}}`);
});

test('queries nested in a rule (Tailwind motion-safe / motion-reduce) follow the setting too', () => {
  assert.equal(run('.a{@media (prefers-reduced-motion:no-preference){animation:x}}').replace(/;/g, ''), `.a{@media (prefers-reduced-motion:no-preference){${OFF} &{animation:x}}}`);
  assert.ok(run('.a{@media (prefers-reduced-motion:reduce){animation:none}}').includes(`${ON} &{animation:none`));
});

test('queries it cannot split fail the build instead of being skipped', () => {
  assert.throws(() => run('@media print, (prefers-reduced-motion:reduce){.a{color:red}}'));
  assert.throws(() => run('@media not (prefers-reduced-motion){.a{color:red}}'));
});

test('every stylesheet in src passes through, and leaves no reduce query without its counterpart', () => {
  const files = readdirSync('src', { recursive: true }).filter(name => name.endsWith('.css'));
  let queries = 0;
  for (const name of files) {
    const source = readFileSync(`src/${name}`, 'utf8');
    if (!/prefers-reduced-motion/.test(source)) continue;
    queries++;
    const out = run(source);
    if (/prefers-reduced-motion:\s*reduce/.test(source)) assert.ok(out.includes(ON), name);
  }
  assert.ok(queries >= 20, `${queries} stylesheets checked`);
});
