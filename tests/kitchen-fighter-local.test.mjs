import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const result = await build({ stdin: { contents: 'export * from "./src/games/kitchen-fighter/controls.ts";', resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { canPlayLocal, isHardwareKey } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));

test('터치만 있는 기기는 실제 키를 누르기 전까지 2인 대전을 못 고른다', () => {
  assert.equal(canPlayLocal(false, false), true);
  assert.equal(canPlayLocal(true, false), false);
  assert.equal(canPlayLocal(true, true), true);
});

test('화면 키보드와 이름 입력은 실제 키보드로 치지 않는다', () => {
  assert.equal(isHardwareKey({ code: 'KeyA', target: { tagName: 'BODY' } }), true);
  assert.equal(isHardwareKey({ code: 'Enter', target: { tagName: 'BUTTON' } }), true);
  assert.equal(isHardwareKey({ code: '', target: { tagName: 'BODY' } }), false);
  assert.equal(isHardwareKey({ code: 'Unidentified', target: null }), false);
  assert.equal(isHardwareKey({ code: 'KeyA', target: { tagName: 'INPUT' } }), false);
});
