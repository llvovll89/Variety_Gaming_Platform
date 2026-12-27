import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadBundle } from './bundle.mjs';

// The arcade settings promise that "reduce motion", vibration and sound apply to every game.
// A game that asks the browser directly only hears the OS, never the arcade setting.
const sources = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return sources(path);
  return /\.tsx?$/.test(entry.name) ? [path] : [];
});
// dead-zone keeps its own settings screen and is checked by its own tests.
const games = readdirSync('src/games').filter(id => id !== 'dead-zone').flatMap(id => sources(join('src/games', id)));

test('no game reads the OS motion setting or vibrates on its own', () => {
  assert.ok(games.length > 100, 'the game sources were found');
  for (const file of games) {
    const code = readFileSync(file, 'utf8');
    assert.ok(!code.includes('prefers-reduced-motion'), `${file}: use prefersReducedMotion() or useReducedMotion() from shared/kit/settings`);
    assert.ok(!/\bvibrate\b/.test(code), `${file}: use haptic() from shared/kit/haptics`);
  }
});

const { createElement, renderToStaticMarkup, settingsStore, TenSeconds, GhostMovers } = await loadBundle(`
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {settingsStore} from './src/shared/kit/settings.ts';
  export {default as TenSeconds} from './src/games/ten-seconds/TenSecondsApp';
  export {default as GhostMovers} from './src/games/ghost-movers/GhostMoversApp';
`);

test('the sound buttons start on and follow the arcade settings, per game and for all games', () => {
  const cases = [
    { id: 'ten-seconds', App: TenSeconds, on: '효과음 끄기', off: '효과음 켜기' },
    { id: 'ghost-movers', App: GhostMovers, on: '소리 끄기', off: '소리 켜기' },
  ];
  const label = ({ App, on, off }) => {
    const html = renderToStaticMarkup(createElement(App, { onExit: () => {}, profile: {} }));
    if (html.includes('허브 설정에서 모든 게임 음소거 중')) return 'locked';
    assert.notEqual(html.includes(on), html.includes(off), 'exactly one of the two labels is shown');
    return html.includes(on) ? 'on' : 'off';
  };
  try {
    for (const game of cases) {
      settingsStore.resetForTests();
      assert.equal(label(game), 'on', `${game.id}: sound is on for a new player`);
      settingsStore.setGame(game.id, { muted: true });
      assert.equal(label(game), 'off', `${game.id}: its own mute`);
      settingsStore.setGame(game.id, { muted: false });
      settingsStore.set({ muted: true });
      // The hub's mute-all wins: the in-game button is locked instead of switching it off for every game.
      assert.equal(label(game), 'locked', `${game.id}: every game muted from the hub`);
    }
  } finally { settingsStore.resetForTests(); }
});
