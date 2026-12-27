import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// How to play opens by itself on a player's first visit and never again once it has been closed.
// The kit remembers it per game (settingsStore.seenHelp), so every game shares one rule.
const { createElement, renderToStaticMarkup, settingsStore, shouldShowHelp, GhostMovers, NightTrain, KitchenFighter } = await loadBundle(`
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {settingsStore} from './src/shared/kit/settings.ts';
  export {shouldShowHelp} from './src/shared/kit/HelpDialog.tsx';
  export {default as GhostMovers} from './src/games/ghost-movers/GhostMoversApp';
  export {default as NightTrain} from './src/games/night-train/NightTrainApp';
  export {default as KitchenFighter} from './src/games/kitchen-fighter/KitchenFighterApp';
`);

const profile = { name: '테스트', characterId: 'default', characterImage: '/c.png', defaultCharacterImage: '/c.png', customImage: null, setName() {}, selectCharacter() {}, uploadPhoto() {} };
// The three kids games (memory, balloon, color match) open theirs the same way, but their engine
// snapshot hook cannot be rendered without a browser; they are checked in the browser instead.
// `help` is text that only the help shows; `menu` is on the game's first screen either way.
const games = [
  { id: 'ghost-movers', App: GhostMovers, help: '신입 유령 업무 안내', menu: '첫 의뢰 받기' },
  { id: 'night-train', App: NightTrain, help: '차장 수첩', menu: '게임 방법' },
  { id: 'kitchen-fighter', App: KitchenFighter, help: '먼저 두 판을 이기면 승리', menu: '선수 선택', needsWindow: true },
];

function withStorage(run, needsWindow = false) {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  // The fighter asks the browser whether this is a touch-only device while it mounts.
  if (needsWindow) globalThis.window = { addEventListener() {}, removeEventListener() {} };
  settingsStore.resetForTests();
  try { return run(); } finally {
    settingsStore.resetForTests();
    delete globalThis.localStorage;
    if (needsWindow) delete globalThis.window;
  }
}

for (const { id, App, help, menu, needsWindow } of games) {
  test(`${id}: how to play opens on the first visit only`, () => withStorage(() => {
    const render = () => renderToStaticMarkup(createElement(App, { onExit() {}, profile }));
    assert.equal(shouldShowHelp(id), true, 'a new player has not seen the help');
    const first = render();
    assert.ok(first.includes(menu), 'the first screen is rendered');
    assert.ok(first.includes(help), 'the help is open on the first visit');
    assert.ok(first.includes('<dialog'), 'in a dialog');

    settingsStore.markHelpSeen(id);
    assert.equal(shouldShowHelp(id), false);
    const second = render();
    assert.ok(second.includes(menu), 'the first screen is still there');
    assert.ok(!second.includes(help), 'the help stays closed on later visits');
  }, needsWindow));
}
