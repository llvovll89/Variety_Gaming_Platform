import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const B = await loadBundle(`
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {GAMES} from './src/platform/gameRegistry.ts';
  export {GameLoading} from './src/platform/GameLoading.tsx';
  export * from './src/platform/playExperience.ts';
  export {audienceOf} from './src/platform/types.ts';
`);
const { GAMES, suitsHere } = B;
const phone = g => suitsHere(g, true, 'ko'), pc = g => suitsHere(g, false, 'ko'), english = g => suitsHere(g, false, 'en');

test('a game whose controls ask for a keyboard or mouse is marked as one for desktops', () => {
  for (const g of GAMES) assert.equal(!!g.play.desktop, /권장/.test(g.play.controls), g.id);
  assert.deepEqual(GAMES.filter(g => !phone(g)).map(g => g.id), GAMES.filter(g => g.play.desktop).map(g => g.id));
  assert.ok(GAMES.every(pc), 'a computer suits them all');
  assert.deepEqual(GAMES.filter(g => !english(g)).map(g => g.id), GAMES.filter(g => !g.english).map(g => g.id));
});

test('a first visit on a phone starts from a general game made for touch', () => {
  const time = B.quickTimeFor(GAMES, 'general', phone), first = B.quickGamesFor(GAMES, time, 'general', phone)[0];
  assert.ok(!first.play.desktop, first.id);
  assert.equal(B.audienceOf(first), 'general');
});

test('games that do not suit the device move to the end of the quick picks but stay in them', () => {
  for (const suits of [phone, english]) for (const { id } of B.TIME_CHOICES) for (const audience of ['kids', 'general']) {
    const list = B.quickGamesFor(GAMES, id, audience, suits), flags = list.map(suits);
    assert.deepEqual(flags, [...flags].sort((a, b) => b - a), `${id} ${audience}`);
    assert.deepEqual(new Set(list), new Set(B.gamesForTime(GAMES, id)));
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
