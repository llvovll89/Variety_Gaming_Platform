import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const B = await loadBundle(`
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {GAMES} from './src/platform/gameRegistry.ts';
  export {GameLoading} from './src/platform/GameLoading.tsx';
  export * from './src/platform/playExperience.ts';
  export {pickOrder} from './src/platform/hubCatalog.ts';
`);
const { GAMES, suitsHere } = B;
const phone = g => suitsHere(g, true, 'ko'), pc = g => suitsHere(g, false, 'ko'), english = g => suitsHere(g, false, 'en');

test('a game whose controls ask for a keyboard or mouse is marked as one for desktops', () => {
  for (const g of GAMES) assert.equal(!!g.play.desktop, /권장/.test(g.play.controls), g.id);
  assert.deepEqual(GAMES.filter(g => !phone(g)).map(g => g.id), GAMES.filter(g => g.play.desktop).map(g => g.id));
  assert.ok(GAMES.every(pc), 'a computer suits them all');
  assert.deepEqual(GAMES.filter(g => !english(g)).map(g => g.id), GAMES.filter(g => !g.english).map(g => g.id));
});

test('on a phone and in English, the games that do not suit come last on the wall but stay on it', () => {
  for (const suits of [phone, english]) {
    const flags = B.pickOrder(GAMES, [], new Set(), suits).map(suits);
    assert.deepEqual(flags, [...flags].sort((a, b) => b - a));
    assert.equal(flags.length, GAMES.length);
  }
});

test('the next game suits the device, unless nothing else is left', () => {
  for (const suits of [phone, english]) for (const g of GAMES) for (const kind of ['similar', 'different']) assert.ok(suits(B.recommendNext(GAMES, g.id, kind, suits)), `${g.id} ${kind}`);
  const desktop = GAMES.filter(g => g.play.desktop);
  assert.equal(B.recommendNext(desktop, desktop[0].id, 'similar', phone).id, desktop[1].id);
});

test('the loading screen names the game and offers a way back', () => {
  const html = B.renderToStaticMarkup(B.createElement(B.GameLoading, { game: GAMES[0], onExit() {} }));
  assert.ok(html.includes(GAMES[0].title)); assert.ok(html.includes(GAMES[0].thumbnail));
  assert.match(html, /role="status"/); assert.match(html, /<button[^>]*>게임 목록으로/);
});
