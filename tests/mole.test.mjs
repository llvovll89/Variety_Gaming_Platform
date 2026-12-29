import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out=await build({stdin:{contents:`export * from './src/games/hachuping-whack-a-mole/game/engine'; export * from './src/games/hachuping-whack-a-mole/game/constants';`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {WhackAMoleEngine,DIFFICULTY_CONFIGS,ROUND_SPEED,comboMultiplier}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
let next=0;
const callbacks=new Map();
globalThis.requestAnimationFrame=cb=>{callbacks.set(++next,cb);return next;};
globalThis.cancelAnimationFrame=id=>callbacks.delete(id);
function make(difficulty='normal',done=()=>{}) {const e=new WhackAMoleEngine(80,done,difficulty);return e;}
function play(e){e.startGame(); e.update(3); assert.equal(e.getGameState().status,'playing');}

test('ready countdown does not spend play time and prevents early hits',()=>{
  const e=make();e.startGame();assert.equal(e.getGameState().moles.length,9);
  assert.equal(e.hitMole(0),false);e.update(1);assert.equal(e.getGameState().countdown,2);
  assert.equal(e.getGameState().timeRemaining,30);e.update(2);assert.equal(e.getGameState().status,'playing');
  e.update(.5);assert.equal(e.getGameState().timeRemaining,29.5);e.destroy();
});
test('pause and repeated resume own exactly one animation loop',()=>{
  callbacks.clear();const e=make();e.startGame();assert.equal(callbacks.size,1);
  e.pauseGame();assert.equal(callbacks.size,0);const s={...e.getGameState()};e.update(10);
  assert.equal(e.getGameState().countdown,s.countdown);e.resumeGame();e.resumeGame();assert.equal(callbacks.size,1);
  assert.equal(e.getGameState().status,'ready');e.pauseGame();e.resumeGame();assert.equal(callbacks.size,1);e.destroy();assert.equal(callbacks.size,0);
});
test('one hit awards ten once, misses reset the streak, and paused input is ignored',()=>{
  const e=make();play(e);const s=e.getGameState();s.moles[0].isActive=true;
  assert.equal(e.hitMole(0),true);assert.equal(s.score,10);assert.equal(s.combo,1);
  s.moles[5].isActive=false;assert.equal(e.hitMole(5),false);assert.equal(s.score,10);assert.equal(s.attempts,2);assert.equal(s.combo,0);
  s.moles[1].isActive=true;e.hitMole(1);s.moles[2].isActive=true;e.hitMole(2);assert.equal(s.bestCombo,2);
  const attempts=s.attempts;e.pauseGame();e.hitMole(2);assert.equal(s.attempts,attempts);e.destroy();
});
test('each difficulty respects its simultaneous target cap and sampled visible duration',()=>{
  for(const difficulty of ['easy','normal','hard']){
    const e=make(difficulty);play(e);const s=e.getGameState(),c=DIFFICULTY_CONFIGS[difficulty];
    for(let i=0;i<240;i++) {e.update(.05);assert.ok(s.moles.filter(m=>m.isActive).length<=c.activeMoleCount);
      for(const m of s.moles.filter(m=>m.isActive)){assert.ok(m.duration>=c.moleActiveDurationMin*ROUND_SPEED[2]-1e-9&&m.duration<=c.moleActiveDurationMax);}}
    assert.ok(s.moles.some(m=>m.isActive));e.destroy();
  }
});
test('end callback and storage submission trigger once, result cannot become paused',()=>{
  let ends=0;const e=make('easy',()=>ends++);play(e);e.update(30);assert.equal(ends,1);
  assert.equal(e.getGameState().timeRemaining,0);e.endGame();e.pauseGame();e.resumeGame();
  assert.equal(ends,1);assert.equal(e.getGameState().status,'game-over');e.destroy();
});
test('restart clears statistics, hit effects and pause state',()=>{
  const e=make();play(e);e.getGameState().moles[0].isActive=true;e.hitMole(0);e.pauseGame();e.startGame();
  const s=e.getGameState();assert.equal(s.status,'ready');assert.equal(s.score,0);assert.equal(s.attempts,0);assert.equal(s.bestCombo,0);
  assert.equal(e.getMoleHitFlashAlpha(0),0);assert.equal(s.timeRemaining,30);e.destroy();
});

test('hits in a row pay more, and a miss resets the multiplier',()=>{
  assert.deepEqual([1,4,5,9,10,19,20,40].map(comboMultiplier),[1,1,1.5,1.5,2,2,3,3]);
  const e=make();play(e);const s=e.getGameState();
  let total=0;for(let i=1;i<=10;i++){s.moles[0].isActive=true;assert.ok(e.hitMole(0));total+=Math.round(10*comboMultiplier(i));}
  assert.equal(s.score,total);assert.equal(s.lastPoints,20,'the 10th hit in a row is worth 20');
  s.moles[1].isActive=false;e.hitMole(1);s.moles[0].isActive=true;e.hitMole(0);
  assert.equal(s.lastPoints,10,'back to 10 after a miss');
});
test('a tap on an empty hole says so on that hole, and an ended combo is announced for a moment',()=>{
  const e=make();play(e);const s=e.getGameState();
  const only=id=>{for(const m of s.moles){m.isActive=m.id===id;m.activeSince=0;m.duration=99;}};
  for(let i=0;i<3;i++){only(0);assert.ok(e.hitMole(0));}
  only(1);e.hitMole(4);
  assert.equal(e.getHoleLabel(4).miss,true);assert.equal(e.getHoleLabel(5),undefined);
  assert.equal(s.combo,0);assert.equal(e.uiStore.getSnapshot().endedCombo,3);
  e.update(.5);assert.equal(e.getHoleLabel(4),undefined);assert.equal(s.endedCombo,3,'the notice outlasts the label');
  e.update(1);assert.equal(s.endedCombo,0);
  // 한 번만 맞힌 것은 콤보가 아니니 끝났다고 하지 않는다.
  only(0);e.hitMole(0);only(1);e.hitMole(4);assert.equal(s.combo,0);assert.equal(s.endedCombo,0);
  // 맞히면 빈 구멍 표시는 바로 점수로 바뀐다.
  only(4);assert.ok(e.hitMole(4));assert.equal(e.getHoleLabel(4).miss,false);e.destroy();
});
test('every tap gets a label of its own: repeated misses, and a miss then a hit',()=>{
  const e=make();play(e);const s=e.getGameState();
  for(const m of s.moles){m.isActive=false;m.activeSince=0;m.duration=99;}
  const keys=[];const tap=()=>{e.hitMole(0);const l=e.getHoleLabel(0);keys.push(l.key);return l.miss;};
  assert.equal(tap(),true);e.update(.3);assert.equal(tap(),true);
  e.update(.3);assert.ok(e.getHoleLabel(0),'the second miss is shown for its own full time');
  s.moles[0].isActive=true;assert.equal(tap(),false);
  assert.equal(new Set(keys).size,3);e.destroy();
});
test('a second tap on the mole just hit is forgiven, until its flash is over',()=>{
  const e=make();play(e);const s=e.getGameState();
  for(const m of s.moles){m.isActive=false;m.activeSince=0;m.duration=99;}
  for(const id of [0,1]){s.moles[id].isActive=true;e.hitMole(id);s.moles[id].duration=99;}
  e.update(.3);
  assert.equal(e.hitMole(1),false);assert.equal(s.combo,2);assert.equal(s.attempts,2);assert.equal(s.score,20);
  assert.equal(e.getHoleLabel(1).miss,false,'the score stays on the hole');
  e.update(.2);
  assert.equal(e.hitMole(1),false);assert.equal(s.combo,0,'after the flash an empty hole is a miss again');assert.equal(s.attempts,3);
  assert.equal(e.getHoleLabel(1).miss,true);e.destroy();
});
test('a mole that gets away ends the combo out loud too, and a restart starts clean',()=>{
  const e=make();play(e);const s=e.getGameState();
  for(const m of s.moles){m.isActive=false;m.activeSince=0;m.duration=99;}
  for(let i=0;i<2;i++){s.moles[0].isActive=true;e.hitMole(0);}
  for(const m of s.moles)m.duration=99;
  Object.assign(s.moles[3],{isActive:true,activeSince:0,duration:.05});
  e.update(.1);assert.equal(s.combo,0);assert.equal(s.endedCombo,2);
  e.hitMole(5);e.startGame();assert.equal(e.getGameState().endedCombo,0);assert.equal(e.getHoleLabel(5),undefined);e.destroy();
});
test('each 10-second round makes moles faster',()=>{
  const e=make('normal');play(e);const s=e.getGameState(),c=DIFFICULTY_CONFIGS.normal;
  for(let i=0;i<450;i++)e.update(.05); // 22.5 seconds in: round 3
  assert.equal(s.round,3);
  for(let i=0;i<40;i++){e.update(.05);for(const m of s.moles.filter(m=>m.isActive&&m.activeSince===0))assert.ok(m.duration<=c.moleActiveDurationMax*ROUND_SPEED[2]+1e-9);}
});
test('a restart begins at round-1 speed, and each hole shows the points its own hit scored',()=>{
  const e=make('normal');play(e);const s=e.getGameState(),c=DIFFICULTY_CONFIGS.normal;
  for(let i=0;i<500;i++)e.update(.05);
  e.startGame();
  for(const m of e.getGameState().moles)assert.ok(m.duration>=c.moleInactiveDurationMin-1e-9,'no round-3 speed-up carried over');
  e.update(3);const t=e.getGameState();
  for(let i=0;i<4;i++){t.moles[0].isActive=true;e.hitMole(0);}
  t.moles[1].isActive=true;e.hitMole(1);
  assert.equal(e.getHitPoints(0),10);assert.equal(e.getHitPoints(1),15,'the 5th hit in a row, on hole 1');
  e.destroy();void s;
});
