import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// Some games load pictures as soon as their module runs; nothing here looks at them.
globalThis.Image ??= class { addEventListener() {} };

// The game's own help opens by itself on the first visit, and never again once it was closed.
const { React, createElement, renderToStaticMarkup, settingsStore, shouldShowHelp, apps, FirstTurns, createGameState, Battle, serialize } = await loadBundle(`
  export {default as React} from 'react';
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {settingsStore} from './src/shared/kit/settings.ts';
  export {shouldShowHelp} from './src/shared/kit/HelpDialog';
  import EchoMaze from './src/games/echo-maze/EchoMazeApp';
  import Slither from './src/games/hachuping-slither/HachupingSliderApp';
  import Dodge from './src/games/hachuping-dodge/survivor/SurvivorApp';
  import Mole from './src/games/hachuping-whack-a-mole/HachupingWhackAMoleApp';
  import Tactics from './src/games/fantasy-tactics/FantasyTacticsApp';
  import Rhythm from './src/games/kids-rhythm/KidsRhythmApp';
  import ThreeKingdoms from './src/games/three-kingdoms/ThreeKingdomsApp';
  export const apps = {EchoMaze, Slither, Dodge, Mole, Tactics, Rhythm, ThreeKingdoms};
  export {FirstTurns} from './src/games/three-kingdoms/components/FirstTurns';
  export {createGameState} from './src/games/three-kingdoms/game/state';
  export {Battle, serialize} from './src/games/fantasy-tactics/game';
`);

// useUISnapshot has no server snapshot (the games never render on a server): read the client one.
React.useSyncExternalStore = (_subscribe, getSnapshot) => getSnapshot();

const render = App => renderToStaticMarkup(createElement(App, {
  onExit: () => {},
  profile: { name: '', characterId: '', characterImage: '/hero.png', defaultCharacterImage: '/hero.png', customImage: null, setName() {}, selectCharacter() {}, uploadPhoto() {} },
}));
const dialogs = html => html.match(/<dialog[\s\S]*?<\/dialog>/g) ?? [];

const GAMES = [
  { id: 'echo-maze', App: apps.EchoMaze, says: ['봉인을 모두 모으면', 'WASD', '밀거나'] },
  { id: 'hachuping-slither', App: apps.Slither, says: ['먹이를 먹으면', '손가락', '번개 단추'] },
  { id: 'hachuping-dodge', App: apps.Dodge, says: ['보스를 쓰러뜨리면', 'WASD', '터치'] },
  { id: 'hachuping-whack-a-mole', App: apps.Mole, says: ['톡 눌러요', '30초', '키보드'] },
  { id: 'kids-rhythm', App: apps.Rhythm, says: ['하얀 줄', '동물 친구', '아는 노래'] },
  { id: 'fantasy-tactics', App: apps.Tactics, says: ['목표를 이루면', '파란 칸', '키보드'] },
];

for (const { id, App, says } of GAMES) {
  test(`${id}: the help is shown on the first visit only`, () => {
    settingsStore.resetForTests();
    try {
      const first = dialogs(render(App));
      assert.equal(first.length, 1, 'exactly one dialog');
      for (const words of says) assert.ok(first[0].includes(words), `says "${words}"`);
      settingsStore.markHelpSeen(id);
      assert.deepEqual(dialogs(render(App)), [], 'gone once closed');
    } finally { settingsStore.resetForTests(); }
  });
}

test('fantasy-tactics: a player with a saved expedition does not get the first-run help', () => {
  const save = serialize(new Battle());
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => (key === 'gh-arcade:fantasy-tactics:v1' ? save : null), setItem() {}, removeItem() {} } });
  settingsStore.resetForTests();
  try {
    const html = render(apps.Tactics);
    assert.ok(html.includes('원정 이어하기'), 'the save was read');
    assert.deepEqual(dialogs(html), []);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
    settingsStore.resetForTests();
  }
});

test('three-kingdoms: its turn guide is the only introduction, with the goal in it', () => {
  settingsStore.resetForTests();
  assert.ok(shouldShowHelp('three-kingdoms'));
  assert.deepEqual(dialogs(render(apps.ThreeKingdoms)), [], 'no second help over the start menu');
  const state = createGameState('caocao', 194);
  const guide = renderToStaticMarkup(createElement(FirstTurns, { state, factionId: 'caocao', startTurn: 1, turn: 1, onClose() {} }));
  assert.ok(guide.includes(`목표는 ${Object.keys(state.cities).length}개 도시를 모두 차지하는 천하통일`));
  assert.ok(guide.includes('10일 진행'));
});
