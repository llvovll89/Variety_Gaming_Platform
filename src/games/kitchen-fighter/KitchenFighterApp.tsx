import { L, LANG } from '../../shared/lang';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Camera, Pause, Play, Question, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { Fight, LADDER, TRAITS, WEAPONS, type LadderStep, type Move, type Weapon } from './engine';
import { GameDialog, isKitDialogOpen } from '../../shared/kit/GameDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { useRecords } from '../../platform/meta/api';
import { useMeta } from '../../platform/meta/store';
import { RewardStrip, hasRewards } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import { safeGetItem } from '../../shared/storage';
import { photoKey, readCharacters, saveCharacterSettings, savePhoto, type Character } from './characters';
import { ARENA_IDS, ARENAS, LADDER_ARENAS, readArena, saveArena, type ArenaId } from './arenas';
import { KitchenScene, type Portrait } from './scene';
import { FightAudio } from './audio';
import { canPlayLocal, isHardwareKey, movementInput } from './controls';
import { keyName } from './pad';
import { usePad } from './usePad';
import { nextTask, PracticeFight, readTasks, saveTasks, TASK_IDS } from './practice';
import { DrillStrip, drillView, PracticePanel, type DrillView } from './PracticePanel';
import { effectiveAudio, settingsStore, useSettingsValue } from '../../shared/kit/settings';
import { HelpDialog, shouldShowHelp } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import './fighter-ui.css';

// Two photographed chefs on a transparent sheet (see public/art/kitchen-fighter/ASSETS.md).
const CHEF_ATLAS = '/art/kitchen-fighter/fighters-realistic-cutout.webp';
const attacks: Record<string, [number, Move]> = {
  KeyJ: [0, 'jab'], KeyK: [0, 'heavy'], KeyL: [0, 'low'], KeyU: [0, 'skill'], KeyI: [0, 'ultimate'],
  Digit1: [1, 'jab'], Digit2: [1, 'heavy'], Digit3: [1, 'low'], Digit4: [1, 'skill'], Digit5: [1, 'ultimate'],
  Numpad1: [1, 'jab'], Numpad2: [1, 'heavy'], Numpad3: [1, 'low'], Numpad4: [1, 'skill'], Numpad5: [1, 'ultimate'],
};
const GAME_ID = 'kitchen-fighter';
const WEAPON_IDS = Object.keys(WEAPONS) as Weapon[];
const WEAPON_HINTS: Record<Weapon, string> = {
  spatula: L('균형 잡힌 찰싹', 'Balanced slaps'), swatter: L('빠른 연속 타격', 'Fast combos'), golf: L('묵직한 긴 사거리', 'Heavy, long reach'),
  lid: L('짧고 단단한 방패', 'Short, solid shield'), ladle: L('끌어당기는 갈고리', 'Hooks them in'), leek: L('빨리 차는 게이지', 'Quick super gauge'),
};
const helpList: CSSProperties = { margin: '12px 0 0', paddingLeft: 20, listStyle: 'disc', lineHeight: 1.7 };
// First visit (and the header's help button): the short version of the "기술과 조작법" panel below the arena.
const HELP_PAGES = [{
  title: L('먼저 두 판을 이기면 승리', 'First to two rounds wins'),
  body: <ul style={helpList}>
    <li>{L('한 판은 60초예요. 상대 체력을 먼저 바닥내거나, 시간이 끝났을 때 체력이 더 많으면 그 판을 이겨요.', 'A round lasts 60 seconds. Empty the other fighter’s health, or have more left when time runs out.')}</li>
    <li>{L('A/D 이동, W 점프, S 앉기, Shift 가드. 뒤로 걸어도 가드가 돼요.', 'A/D move, W jump, S crouch, Shift guard. Walking backward guards too.')}</li>
    <li>{L('J 약공격, K 강공격, L 하단, U 띄우기. 게이지가 100%가 되면 I로 필살기!', 'J light, K heavy, L low, U launcher. At 100% gauge, press I for your super!')}</li>
    <li>{L('게임패드도 돼요. 왼쪽 스틱으로 움직이고 X·Y·A·B로 공격, RT로 필살기, LB로 가드해요.', 'Gamepads work too: left stick to move, X·Y·A·B to attack, RT for your super, LB to guard.')}</li>
    <li>{L('기술이 어렵다면 시작 단추 옆 연습장에서 하나씩 익혀 보세요.', 'New to the moves? Learn them one by one in practice, next to the start button.')}</li>
    <li>{L('휴대폰에서는 화면 아래 단추로 움직이고 공격해요.', 'On a phone, move and attack with the buttons at the bottom.')}</li>
    <li>{L("더 많은 기술은 화면 아래 '기술과 조작법'에 있어요.", 'More moves are under “Moves and controls” at the bottom.')}</li>
  </ul>,
}];
const moveLabels: [Move, string, string][] = [['jab', L('찰싹', 'Slap'), 'KeyJ'], ['heavy', L('강타', 'Heavy'), 'KeyK'], ['low', L('하단', 'Low'), 'KeyL'], ['skill', L('띄우기', 'Launch'), 'KeyU'], ['ultimate', L('필살기', 'Super'), 'KeyI']];

export default function KitchenFighterApp({ onExit, profile }: GameProps) {
  const [characters, setCharacters] = useState<[Character, Character]>(() => readCharacters(profile.name));
  const [chosenMode, setMode] = useState<'cpu' | 'local'>('cpu');
  // Touch only (the same test the stylesheet uses to hide the key hints) until a real key is pressed, e.g. a tablet with a keyboard.
  const [touchOnly] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  const [keyPressed, setKeyPressed] = useState(false);
  useEffect(() => {
    if (!touchOnly || keyPressed) return;
    const seen = (event: KeyboardEvent) => { if (isHardwareKey(event)) setKeyPressed(true); };
    window.addEventListener('keydown', seen); return () => window.removeEventListener('keydown', seen);
  }, [touchOnly, keyPressed]);
  const [screen, setScreen] = useState<'setup' | 'battle'>('setup');
  const fight = useRef(new Fight('cpu', ['spatula', 'swatter']));
  const root = useRef<HTMLElement>(null), pauseRef = useRef(false);
  const [padLost, setPadLost] = useState(false);
  const pads = usePad({
    root, mode: () => fight.current.mode,
    state: () => screen === 'setup' ? 'menu' : pauseRef.current || fight.current.phase === 'matchover' ? 'wait' : 'fight',
    grace: () => fight.current.phase === 'matchover' ? 1000 : 250,
    press: code => pressCode(code), pause: () => pause(true), lost: () => { pause(true); setPadLost(true); },
  });
  // Two pads are enough for two players without a keyboard.
  const localReady = canPlayLocal(touchOnly, keyPressed || pads.count >= 2);
  // A local choice that cannot be played here falls back to the CPU instead of starting a match where 2P cannot move.
  const mode = chosenMode === 'local' && !localReady ? 'cpu' : chosenMode;
  const [difficulty, setDifficulty] = useState<'easy' | 'normal'>('normal');
  // The CPU ladder: beat each step to unlock the next (five opponents). null = a regular match.
  const records = useRecords();
  const ladderCleared = Math.min(5, useMeta().games['kitchen-fighter']?.progress.ladder ?? 0);
  const [ladder, setLadder] = useState<LadderStep | null>(null);
  const [arena, setArena] = useState<ArenaId>(readArena);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const reportedMatch = useRef<Fight | null>(null);
  /** The practice room's state while it is open; null in every real match. */
  const [drill, setDrill] = useState<DrillView | null>(null);
  const [tasksDone, setTasksDone] = useState(readTasks);
  // Ladder opponents fight on home ground; every other match uses the arena picked on the setup screen.
  const shownArena = screen === 'battle' && ladder ? LADDER_ARENAS[ladder] : arena;
  const arenaNow = useRef(shownArena); useEffect(() => { arenaNow.current = shownArena; }, [shownArena]);
  // The start button can sit below the fold; the match must still open at the top of the arena.
  useEffect(() => { root.current?.scrollTo(0, 0); }, [screen]);
  const [paused, setPaused] = useState(false);
  // Shown once on the first visit, before the first match; the header's help button opens it again.
  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));
  const muted = useSettingsValue(s => effectiveAudio(s, 'kitchen-fighter').muted);
  // 허브의 전체 음소거가 이긴다: 그동안은 소리 단추를 잠근다(설정 창의 게임별 스위치와 같은 규칙).
  const allMuted = useSettingsValue(s => s.muted); const [error, setError] = useState(''); const [photoWarning, setPhotoWarning] = useState(false);
  const [renderReady, setRenderReady] = useState(false), [renderError, setRenderError] = useState('');
  const [loading, setLoading] = useState<number | null>(null);
  const [activeControls, setActiveControls] = useState<string[]>([]);
  const [hud, setHud] = useState({ hp: [100, 100], gauge: [0, 0], wins: [0, 0], time: 60, phase: 'ready', round: 1, winner: null as number | null });
  const canvas = useRef<HTMLCanvasElement>(null);
  const photoSources = useRef<[string, string]>(['', '']), photoImages = useRef<[HTMLImageElement | null, HTMLImageElement | null]>([null, null]);
  const portraits = useRef<[Portrait, Portrait]>([{ image: null, zoom: 1, x: 0, y: 0 }, { image: null, zoom: 1, x: 0, y: 0 }]);
  const keys = useRef(new Set<string>()), touch = useRef(new Set<string>()), audio = useRef<FightAudio | null>(null);
  const direction = useRef<{ time: number; forward: boolean } | null>(null);
  useEffect(() => {
    saveCharacterSettings(characters);
    // Keep the decoded image while only the crop changes: a fresh Image hides the fighter until it decodes
    // and makes the scene upload the texture again, which flickered on every slider tick.
    portraits.current = characters.map((ch, i) => {
      if (photoSources.current[i] !== ch.photo) {
        photoSources.current[i] = ch.photo;
        photoImages.current[i] = ch.photo ? Object.assign(new Image(), { src: ch.photo }) : null;
      }
      return { image: photoImages.current[i], zoom: ch.zoom, x: ch.x, y: ch.y };
    }) as [Portrait, Portrait];
    if (screen === 'setup') fight.current = new Fight(mode, characters.map(ch => ch.weapon) as [Weapon, Weapon], difficulty);
  }, [characters, mode, difficulty, screen]);
  // Photos are written only when they change, and a refused one is reported instead of vanishing on reload.
  const [photo0, photo1] = [characters[0].photo, characters[1].photo];
  useEffect(() => {
    // map, not some: a refused 1P photo must not stop 2P's photo from being written.
    const results = [photo0, photo1].map((photo, i) => (safeGetItem(photoKey(i)) ?? '') === photo || savePhoto(i, photo));
    setPhotoWarning(results.includes(false));
  }, [photo0, photo1]);
  useEffect(() => { const a = new FightAudio(); audio.current = a; return () => { a.dispose(); audio.current = null; }; }, []);
  function pause(value: boolean) { pauseRef.current = value; setPaused(value); setPadLost(false); keys.current.clear(); touch.current.clear(); }
  function perform(index: number, move: Move) {
    if (pauseRef.current || (index === 1 && fight.current.mode === 'cpu')) return;
    audio.current?.unlock();
    if (index === 0 && move === 'jab' && direction.current?.forward && fight.current.elapsed - direction.current.time < .55) move = 'skill';
    fight.current.attack(index, move, true);
  }
  /** What a key does the moment it goes down. Pads send the same codes (pad.ts). */
  function pressCode(code: string) {
    const f = fight.current, soloArrow = f.mode === 'cpu';
    if (code === 'KeyA' || code === 'KeyD') f.tapDirection(0, code === 'KeyA' ? -1 : 1);
    if (code === 'KeyQ' || code === 'KeyE') f.sidestep(0, code === 'KeyQ' ? -1 : 1);
    if (!soloArrow && (code === 'Home' || code === 'End')) f.sidestep(1, code === 'Home' ? -1 : 1);
    if (code === 'ArrowLeft' || code === 'ArrowRight') f.tapDirection(soloArrow ? 0 : 1, code === 'ArrowLeft' ? -1 : 1);
    if (code === 'KeyS' || (soloArrow && code === 'ArrowDown')) direction.current = { time: f.elapsed, forward: false };
    const facingRight = f.fighters[0].facing > 0;
    if ((code === (facingRight ? 'KeyD' : 'KeyA') || (soloArrow && code === (facingRight ? 'ArrowRight' : 'ArrowLeft'))) && direction.current && f.elapsed - direction.current.time < .4) direction.current.forward = true;
    if (attacks[code]) perform(...attacks[code]);
  }
  const pressLatest = useRef(pressCode); useEffect(() => { pressLatest.current = pressCode; });
  useEffect(() => {
    if (screen !== 'battle') return;
    const down = (event: KeyboardEvent) => {
      if (isKitDialogOpen()) return;
      if (!(event.code in attacks) && !['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'KeyC', 'KeyO', 'ShiftLeft', 'ShiftRight', 'Space', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Digit0', 'Numpad0', 'Period', 'NumpadDecimal'].includes(event.code)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (pauseRef.current) return;
      keys.current.add(event.code);
      pressLatest.current(event.code);
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [screen]);
  /** A practice task was just done: keep it, count it for the achievement, and line up the next one. */
  function taskFinished(f: PracticeFight) {
    const id = f.takeFinished(); if (!id) return;
    const isNew = !tasksDone.includes(id), done = TASK_IDS.filter(t => t === id || tasksDone.includes(t));
    // Doing one again after finishing them all stays on it.
    f.after = nextTask(done, id) ?? (isNew ? null : id);
    setTasksDone(done); saveTasks(done);
    const unlocked = records.reportProgress('basics', done.length);
    if (unlocked.length) setRewards({ newBest: false, previousBest: null, best: null, unlocked, streak: { days: 0, extendedToday: false } });
  }
  const finishedLatest = useRef(taskFinished); useEffect(() => { finishedLatest.current = taskFinished; });
  // Escape, P or looking away pauses the match (the kit's rule, the same in every game).
  useAutoPause({ active: screen === 'battle' && !paused && hud.phase !== 'matchover', onPause: () => { if (fight.current.phase !== 'matchover') pause(true); } });
  useEffect(() => {
    let raf = 0, previous = 0, uiTime = 0;
    const el = canvas.current; if (!el) return;
    setRenderReady(false); setRenderError('');
    let scene: KitchenScene;
    try { scene = new KitchenScene(el); } catch { setRenderError(L('3D 경기장을 시작할 수 없습니다. 게임 허브로 돌아가 브라우저의 하드웨어 가속을 켠 뒤 다시 열어 주세요.', 'Could not start the 3D arena. Go back to the hub, turn on hardware acceleration in your browser and open the game again.')); return; }
    setRenderReady(true);
    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now;
      const f = fight.current, pressed = (code: string) => keys.current.has(code) || touch.current.has(code) || pads.codes.current.has(code);
      if (screen === 'battle' && !pauseRef.current) {
        f.fighters[0].input = movementInput(pressed, f.mode, 0);
        if (f.mode === 'local') f.fighters[1].input = movementInput(pressed, f.mode, 1);
        f.step(dt); while (f.sounds.length) audio.current?.play(f.sounds.shift()!);
        if (f instanceof PracticeFight) finishedLatest.current(f);
        uiTime += dt;
        if (uiTime > .06) { uiTime = 0; if (f instanceof PracticeFight) setDrill(drillView(f));
          setHud({ hp: f.fighters.map(p => Math.round(p.hp)), gauge: f.fighters.map(p => p.gauge), wins: f.fighters.map(p => p.wins), time: Math.ceil(f.time), phase: f.phase, round: f.round, winner: f.winner });
          const input = f.fighters[0].input; setActiveControls([...(input.x < 0 ? ['KeyA'] : input.x > 0 ? ['KeyD'] : []), ...(input.z < 0 ? ['KeyQ'] : input.z > 0 ? ['KeyE'] : []), ...(input.guard ? ['ShiftLeft'] : []), ...(input.crouch ? ['KeyS'] : []), ...(input.jump ? ['KeyW'] : [])]); }
      } else if (screen === 'setup') f.elapsed += dt;
      el.dataset.playerOneX = f.fighters[0].x.toFixed(2); el.dataset.playerOneZ = f.fighters[0].z.toFixed(2); el.dataset.playerTwoX = f.fighters[1].x.toFixed(2);
      el.dataset.playerOneGuard = String(f.fighters[0].input.guard); el.dataset.playerOneCrouch = String(f.fighters[0].input.crouch); el.dataset.playerOneAir = f.fighters[0].air.toFixed(2); el.dataset.phase = f.phase;
      scene.setArena(arenaNow.current); scene.render(f, portraits.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); scene.dispose(); };
  }, [screen, pads.codes]);
  function update(index: number, patch: Partial<Character>) { setCharacters(old => old.map((ch, i) => i === index ? { ...ch, ...patch } : ch) as [Character, Character]); }
  async function upload(index: number, file?: File) {
    if (!file) return; setError('');
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) { setError(L('12MB 이하의 이미지 파일을 선택해 주세요.', 'Choose an image file of up to 12 MB.')); return; }
    setLoading(index); const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const el = document.createElement('canvas'), scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
      el.width = Math.max(1, Math.round(img.naturalWidth * scale)); el.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = el.getContext('2d'); if (!c) throw new Error('canvas'); c.drawImage(img, 0, 0, el.width, el.height);
      update(index, { photo: el.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', .92), zoom: 1, x: 0, y: 0 });
    } catch { setError(L('사진을 읽을 수 없습니다. JPG, PNG 또는 WebP로 다시 선택해 주세요.', 'Could not read that photo. Please choose a JPG, PNG or WebP.')); }
    finally { URL.revokeObjectURL(url); setLoading(null); }
  }
  /** One of the two photographed chefs from the bundled atlas (left: 1P, right: 2P), trimmed to the person. */
  async function pickChef(index: number) {
    setError(''); setLoading(index);
    try {
      const img = new Image(); img.src = CHEF_ATLAS; await img.decode();
      const half = Math.floor(img.naturalWidth / 2), h = img.naturalHeight, sx = index === 0 ? 0 : half;
      const scan = document.createElement('canvas'); scan.width = half; scan.height = h;
      const sc = scan.getContext('2d', { willReadFrequently: true }); if (!sc) throw new Error('canvas');
      sc.drawImage(img, sx, 0, half, h, 0, 0, half, h);
      const alpha = sc.getImageData(0, 0, half, h).data; let left = half, right = 0, top = h, bottom = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < half; x++) if (alpha[(y * half + x) * 4 + 3] > 16) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
      if (right <= left || bottom <= top) throw new Error('empty');
      const w = right - left + 1, ht = bottom - top + 1, scale = Math.min(1, 1024 / Math.max(w, ht));
      const el = document.createElement('canvas'); el.width = Math.round(w * scale); el.height = Math.round(ht * scale);
      const c = el.getContext('2d'); if (!c) throw new Error('canvas'); c.drawImage(scan, left, top, w, ht, 0, 0, el.width, el.height);
      update(index, { photo: el.toDataURL('image/webp', .9), zoom: 1, x: 0, y: 0 });
    } catch { setError(L('실사 셰프 사진을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'Could not load the chef photo. Please try again in a moment.')); }
    finally { setLoading(null); }
  }
  useEffect(() => {
    // Only from the battle screen: back on setup, the next edit swaps in a new Fight while hud still says matchover.
    if (screen !== 'battle' || hud.phase !== 'matchover' || reportedMatch.current === fight.current) return;
    reportedMatch.current = fight.current;
    const vsCpu = fight.current.mode === 'cpu';
    const won = hud.winner === 0;
    const climbed = ladder && won ? records.reportProgress('ladder', ladder) : [];
    const earned = records.reportRun({
      mode: ladder ? `ladder-${ladder}` : vsCpu ? `cpu-${difficulty}` : 'local',
      // Two players at one keyboard: nobody "wins" against the game, so the match is just complete.
      outcome: vsCpu ? (won ? 'win' : 'lose') : 'complete',
      durationMs: Math.round(fight.current.elapsed * 1000), // the fight clock stops while paused
      stats: { rounds: hud.wins[0] + hud.wins[1], [`arena-${shownArena}`]: 1, [`weapon-${characters[0].weapon}`]: 1, ...(vsCpu && won ? { cpuWins: 1, [`win-${characters[0].weapon}`]: 1 } : {}) },
    });
    // Totals already hold this match, so these count every weapon won with and every arena visited so far.
    const totals = records.record()?.totals ?? {};
    const collected = [
      ...records.reportProgress('weapons', WEAPON_IDS.filter(id => totals[`win-${id}`]).length),
      ...records.reportProgress('arenas', ARENA_IDS.filter(id => totals[`arena-${id}`]).length),
    ];
    setRewards({ ...earned, unlocked: [...climbed, ...earned.unlocked, ...collected] });
  }, [screen, hud.phase, hud.winner, hud.wins, ladder, shownArena, difficulty, records, characters]);

  function start(step: LadderStep | null = ladder) {
    if (!renderReady) return;
    setLadder(step); setRewards(null); setDrill(null);
    // A rematch keeps its mode even if a pad has dropped out since.
    fight.current = new Fight(step ? 'cpu' : screen === 'battle' ? fight.current.mode : mode, characters.map(ch => ch.weapon) as [Weapon, Weapon], step ?? difficulty);
    direction.current = null; pause(false); audio.current?.unlock(); setHud({ hp: [100, 100], gauge: [0, 0], wins: [0, 0], time: 60, phase: 'ready', round: 1, winner: null }); setScreen('battle');
  }
  function startPractice() {
    if (!renderReady) return;
    const f = new PracticeFight(characters.map(ch => ch.weapon) as [Weapon, Weapon], difficulty);
    f.pick(nextTask(tasksDone, null));
    fight.current = f; setLadder(null); setRewards(null); setDrill(drillView(f));
    direction.current = null; pause(false); audio.current?.unlock(); setHud({ hp: [100, 100], gauge: [0, 0], wins: [0, 0], time: 60, phase: 'fight', round: 1, winner: null }); setScreen('battle');
  }
  /** Changes the practice room; picking a task or an opponent from the pause dialog also goes back to the fight. */
  function adjust(change: (f: PracticeFight) => void, resume = false) {
    const f = fight.current; if (!(f instanceof PracticeFight)) return;
    change(f); setDrill(drillView(f)); if (resume && pauseRef.current) pause(false);
  }
  const practicePanel = () => drill && <PracticePanel view={drill} done={tasksDone} onTask={id => adjust(f => f.pick(id), true)} onDummy={dummy => adjust(f => f.setDummy(dummy), true)} onGauge={() => adjust(f => { f.fullGauge = !f.fullGauge; })} onHome={() => adjust(f => f.home())} />;
  // Hints show pad buttons only while a pad is what moves 1P, whose keys these are.
  const padHints = pads.on && pads.leads;
  const holdButton = (code: string, label: string, place = '') => <button key={code} className={`kf-touch ${place} ${activeControls.includes(code) ? 'held' : ''}`} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); touch.current.add(code); } }} onKeyUp={() => touch.current.delete(code)} onBlur={() => touch.current.delete(code)} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch.current.add(code); audio.current?.unlock(); if (code === 'KeyQ' || code === 'KeyE') fight.current.sidestep(0, code === 'KeyQ' ? -1 : 1); if (code === 'KeyA' || code === 'KeyD') fight.current.tapDirection(0, code === 'KeyA' ? -1 : 1); }} onPointerUp={() => touch.current.delete(code)} onPointerCancel={() => touch.current.delete(code)} onLostPointerCapture={() => touch.current.delete(code)}><kbd>{keyName(code, padHints)}</kbd>{label}</button>;
  return <main className="kf-app" ref={root} data-pad={pads.on || undefined}>
    <header className="kf-header"><button className="kf-back" onClick={onExit}><ArrowLeft size={19} /> {L('게임 허브', 'Game hub')}</button><span className="kf-brand">{L('밥상 대격돌', 'Kitchen Clash')} {LANG === 'ko' && <small>Kitchen Fighter</small>}</span><div className="kf-header-actions">
      {screen === 'battle' && <button aria-label={L('일시정지', 'Pause')} onClick={() => pause(!paused)}><Pause size={20} /></button>}
      <button aria-label={L('게임 방법', 'How to play')} onClick={() => { if (screen === 'battle' && hud.phase !== 'matchover') pause(true); setHelp(true); }}><Question size={21} /></button>
      <button aria-label={allMuted ? L('허브 설정에서 모든 게임 음소거 중', 'All games are muted in the hub settings') : muted ? L('소리 켜기', 'Turn sound on') : L('소리 끄기', 'Turn sound off')} title={allMuted ? L('허브 설정에서 모든 게임 음소거 중', 'All games are muted in the hub settings') : undefined} disabled={allMuted} onClick={() => { settingsStore.setGame('kitchen-fighter', { muted: !muted }); audio.current?.unlock(); }}>{muted ? <SpeakerSlash size={21} /> : <SpeakerHigh size={21} />}</button>
    </div></header>
    {renderError && <p className="kf-error" role="alert">{renderError}</p>}
    <div className={`kf-content ${screen === 'setup' ? 'kf-setup' : 'kf-battle'}`}>
      {screen === 'setup' && <div className="kf-intro"><h1>{L('선수 선택', 'Choose your fighter')}</h1><p>{L('주걱부터 대파까지 무기 여섯 개. 오늘은 뭘 들고 어디서 붙을까요?', 'Six weapons, from spatula to green onion. What will you fight with, and where?')}</p></div>}
      {screen === 'battle' && drill && <><DrillStrip view={drill} done={tasksDone.length} pad={padHints} />{hasRewards(rewards) && <div className="kf-drill-reward"><RewardStrip rewards={rewards} audience="general" /></div>}</>}
      <div className={`kf-arena ${screen === 'setup' ? 'kf-preview' : ''}`}>
        <canvas ref={canvas} aria-label={L(`사진 캐릭터가 대결하는 격투 경기장: ${ARENAS[shownArena].name}`, `Arena where photo characters fight: ${ARENAS[shownArena].name}`)} />
        {screen === 'setup' ? <div className="kf-preview-label"><span>1P · {characters[0].name || L('선수 1', 'Fighter 1')}</span><b>VS</b><span>2P · {characters[1].name || L('선수 2', 'Fighter 2')}</span></div> : <>
          <div className="kf-hud">{characters.map((ch, i) => <div key={i} className={`kf-player-hud kf-player-${i}`}><div className="kf-hud-name"><strong>{ch.name || L(`선수 ${i + 1}`, `Fighter ${i + 1}`)}</strong><span>{i === 1 && drill ? L('연습 상대', 'Partner') : i === 1 && fight.current.mode === 'cpu' ? 'CPU' : `${i + 1}P`} · {WEAPONS[ch.weapon].short}</span></div><div className="kf-health" role="meter" aria-label={L(`${ch.name} 체력`, `${ch.name} health`)} aria-valuenow={hud.hp[i]} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${hud.hp[i]}%` }} /></div><div className="kf-meter-row"><div className={`kf-gauge ${hud.gauge[i] === 100 ? 'full' : ''}`}><div style={{ width: `${hud.gauge[i]}%` }} /></div><span>{hud.gauge[i] === 100 ? L('필살기 준비!', 'Super ready!') : `${hud.gauge[i]}%`}</span>{!drill && <span className="kf-wins">{[0, 1].map(n => <i className={hud.wins[i] > n ? 'won' : ''} key={n} />)}</span>}</div></div>)}{drill ? <div className="kf-timer"><b aria-label={L('시간 제한 없음', 'No time limit')}>∞</b><small>{L('연습', 'PRACTICE')}</small></div> : <div className="kf-timer"><b>{hud.time}</b><small>ROUND {hud.round}</small></div>}</div>
          {drill?.cue && <div className="kf-cue" aria-hidden="true">{L('곧 공격!', 'Incoming!')}</div>}
          {hud.phase === 'ready' && <div className="kf-round-banner"><small>ROUND {hud.round}</small><strong>{L('준비!', 'Ready!')}</strong></div>}
          {hud.phase === 'roundover' && <div className="kf-round-banner"><strong>{hud.winner === null ? L('무승부!', 'Draw!') : 'K.O.'}</strong><small>{hud.winner === null ? L('다시 한 판!', 'One more round!') : L(`${characters[hud.winner].name} 라운드 승리`, `${characters[hud.winner].name} wins the round`)}</small></div>}
          {hud.phase === 'matchover' && <GameDialog labelledBy="kf-result-title" onClose={() => { pause(false); setScreen('setup'); }} className="kf-result">
            <ResultPanel titleId="kf-result-title" eyebrow={ladder ? L(`CPU 사다리 ${ladder}단계 · ${LADDER[ladder].name}`, `CPU ladder step ${ladder} · ${LADDER[ladder].name}`) : L('오늘의 주방 챔피언', 'Today’s kitchen champion')}
              headline={hud.winner === null ? L('무승부', 'Draw') : characters[hud.winner].name} summary={L(`${hud.wins[0]} : ${hud.wins[1]} · 밥상은 내가 접수한다!`, `${hud.wins[0]} : ${hud.wins[1]} · This table is mine!`)}
              rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="general" /> : undefined}
              primary={ladder && hud.winner === 0 && ladder < 5
                ? { label: L(`다음 단계 도전 · ${LADDER[(ladder + 1) as LadderStep].name}`, `Next step · ${LADDER[(ladder + 1) as LadderStep].name}`), onClick: () => start((ladder + 1) as LadderStep) }
                : { label: L('한 판 더', 'Rematch'), onClick: () => start() }}
              secondary={[{ label: L('캐릭터 선택', 'Choose characters'), onClick: () => { pause(false); setScreen('setup'); } }]} buttons={{ primary: 'kf-primary' }} />
          </GameDialog>}
          {paused && !help && hud.phase !== 'matchover' && <PauseDialog title={L('잠깐, 밥 먹고!', 'Hold on, lunch break!')} summary={padLost ? L('게임패드 연결이 끊겨서 멈췄어요. 다시 연결하거나 키보드로 이어서 하세요.', 'Paused because a gamepad was disconnected. Reconnect it, or carry on with the keyboard.') : drill ? L('연습을 잠깐 멈췄습니다.', 'Practice is paused.') : L('경기가 일시정지되었습니다.', 'The match is paused.')} onResume={() => { pause(false); audio.current?.unlock(); }} onRestart={drill ? undefined : () => start()} onHelp={() => setHelp(true)} onQuit={() => { pause(false); setScreen('setup'); }} quitLabel={L('캐릭터 선택', 'Choose characters')}>{practicePanel()}</PauseDialog>}
        </>}
      </div>
      {screen === 'setup' && <div className="kf-arenas" role="group" aria-label={L('경기장 고르기', 'Pick an arena')}>{ARENA_IDS.map(id => <button key={id} type="button" className={`kf-arena-${id}`} aria-pressed={arena === id} onClick={() => { setArena(id); saveArena(id); }}><i aria-hidden="true" /><b>{ARENAS[id].name}</b><small>{ARENAS[id].hint}</small></button>)}</div>}
      <div className="kf-keyguide">{([[['KeyA', 'KeyD'], L('이동', 'Move')], [['KeyQ', 'KeyE'], L('사이드스텝', 'Sidestep')], [['KeyW'], L('점프', 'Jump')], [['KeyS'], L('앉기', 'Crouch')], [['ShiftLeft'], L('가드', 'Guard')]] as const).map(([codes, label]) => <span key={label}>{codes.map(code => <kbd key={code}>{keyName(code, padHints)}</kbd>)} {label}</span>)}<span>{['KeyA', 'KeyD'].map(code => <kbd key={code}>{keyName(code, padHints)} {keyName(code, padHints)}</kbd>)} {L('대시', 'Dash')}</span></div>
      {screen === 'setup' ? <>
        <div className="kf-selection">{characters.map((ch, i) => <section className={`kf-character kf-character-${i}`} key={i}><div className="kf-character-heading"><span>{i + 1}P</span><input aria-label={L(`${i + 1}P 이름`, `${i + 1}P name`)} value={ch.name} maxLength={14} onChange={e => update(i, { name: e.target.value })} /><label className="kf-upload"><Camera size={18} />{loading === i ? L('읽는 중…', 'Reading…') : ch.photo ? L('사진 바꾸기', 'Change photo') : L('내 사진 넣기', 'Add my photo')}<input type="file" accept="image/*" disabled={loading !== null} onChange={e => { void upload(i, e.target.files?.[0]); e.target.value = ''; }} /></label></div>
          <div className="kf-weapons">{WEAPON_IDS.map(weapon => <button key={weapon} className={ch.weapon === weapon ? 'selected' : ''} aria-pressed={ch.weapon === weapon} onClick={() => update(i, { weapon })}><span>{WEAPONS[weapon].short}</span><small>{WEAPON_HINTS[weapon]}</small></button>)}</div>
          <p className="kf-skill-note">{L('띄우기', 'Launcher')}: {WEAPONS[ch.weapon].skill} <span>{L('필살기', 'Super')}: {WEAPONS[ch.weapon].ultimate}</span>{TRAITS[ch.weapon] && <span className="kf-trait">{L('특기', 'Trait')}: {TRAITS[ch.weapon]}</span>}</p>
          {!ch.photo && <div className="kf-photo-adjust"><button disabled={loading !== null} onClick={() => void pickChef(i)}>{L('사진이 없다면 실사 셰프로 나가기', 'No photo? Play as a real chef')}</button></div>}
          {ch.photo && <div className="kf-photo-adjust"><label>{L('크기', 'Size')}<input type="range" min=".5" max="2" step=".05" value={ch.zoom} onChange={e => update(i, { zoom: Number(e.target.value) })} /></label><label>{L('좌우', 'Left/right')}<input type="range" min="-2" max="2" step=".05" value={ch.x} onChange={e => update(i, { x: Number(e.target.value) })} /></label><label>{L('상하', 'Up/down')}<input type="range" min="-2" max="2" step=".05" value={ch.y} onChange={e => update(i, { y: Number(e.target.value) })} /></label><button onClick={() => update(i, { photo: '', zoom: 1, x: 0, y: 0 })}>{L('사진 지우기', 'Remove photo')}</button></div>}
        </section>)}</div>
        {error && <p className="kf-error" role="alert">{error}</p>}
        {photoWarning && <p className="kf-error" role="status">{L('사진이 커서 브라우저에 저장하지 못했어요. 이번 게임에서는 그대로 쓰이지만, 새로고침하면 사라집니다.', 'The photo is too big for the browser to save. You can use it now, but it will be gone after a refresh.')}</p>}
        <div className="kf-start-row">
          <div className="kf-mode">
            <button aria-pressed={mode === 'cpu'} className={mode === 'cpu' ? 'selected' : ''} onClick={() => setMode('cpu')}>
              {L('혼자 · CPU 대전', 'Solo · vs CPU')}
            </button>
            <button
              aria-pressed={mode === 'local'}
              className={mode === 'local' ? 'selected' : ''}
              disabled={!localReady}
              aria-describedby={localReady ? undefined : 'kf-mode-note'}
              onClick={() => setMode('local')}
            >
              {L('둘이 · 한 화면', 'Two players · one screen')}
            </button>
          </div>
          {!localReady && <p id="kf-mode-note" className="kf-mode-note">
            {L('둘이 대전은 키보드나 게임패드 두 개가 있어야 해요. 연결하고 아무 키나 누르면 고를 수 있어요.', 'Two-player matches need a keyboard or two gamepads. Connect them and press any key to unlock this.')}
          </p>}
          {mode === 'local' && pads.count > 0 && <p className="kf-mode-note" role="status">
            {pads.count === 1
              ? L('1P는 키보드, 2P는 게임패드로 움직여요.', '1P uses the keyboard, 2P the gamepad.')
              : L('먼저 연결된 게임패드가 1P, 다음이 2P예요. 키보드도 그대로 쓸 수 있어요.', 'The first gamepad is 1P and the next is 2P. The keyboard still works too.')}
          </p>}
          {mode === 'cpu' && <select aria-label={L('CPU 난이도', 'CPU difficulty')} value={difficulty} onChange={e => setDifficulty(e.target.value as 'easy' | 'normal')}>
            <option value="easy">{L('CPU 쉬움', 'CPU Easy')}</option>
            <option value="normal">{L('CPU 보통', 'CPU Normal')}</option>
          </select>}
          <button className="kf-primary kf-start" data-kit-autofocus="" disabled={loading !== null || !renderReady} onClick={() => start(null)}>
            {L('한 판 붙기', 'Fight')} <Play weight="fill" />
          </button>
          <button className="kf-practice-start" disabled={loading !== null || !renderReady} onClick={startPractice}>
            {L('연습장', 'Practice')} <small>
              {tasksDone.length === TASK_IDS.length
                ? L('과제를 모두 끝냈어요', 'All tasks done')
                : L(`기술 과제 ${tasksDone.length}/${TASK_IDS.length}`, `Tasks ${tasksDone.length}/${TASK_IDS.length}`)}
            </small>
          </button>
        </div>
        <div className="kf-ladder" role="group" aria-label={L('CPU 사다리', 'CPU ladder')}><p><b>{L('CPU 사다리', 'CPU ladder')}</b> {L('다섯 상대를 차례로 이겨 보세요', 'Beat five opponents, one after another')} · {L(`${ladderCleared}/5 돌파`, `${ladderCleared}/5 cleared`)}</p><ol>{([1, 2, 3, 4, 5] as LadderStep[]).map(step => <li key={step}><button type="button" disabled={step > ladderCleared + 1 || loading !== null || !renderReady} aria-label={L(`${step}단계 ${LADDER[step].name}${step <= ladderCleared ? ' (돌파)' : step > ladderCleared + 1 ? ' (잠김)' : ''}`, `Step ${step} ${LADDER[step].name}${step <= ladderCleared ? ' (cleared)' : step > ladderCleared + 1 ? ' (locked)' : ''}`)} onClick={() => start(step)} data-cleared={step <= ladderCleared}><b>{step}</b><small>{LADDER[step].name}</small></button></li>)}</ol></div>
        <p className="kf-privacy">{L('사진 전체를 자르지 않고 사용합니다. 전신 사진이나 배경이 투명한 PNG를 넣으면 더 자연스럽습니다. 사진은 이 브라우저에만 저장됩니다.', 'The whole photo is used without cropping. A full-body photo or a PNG with a transparent background looks best. Photos are stored only in this browser.')}</p>
      </> : <div className="kf-touch-controls" data-idle={paused || hud.phase === 'matchover'}><div className="kf-move-pad" role="group" aria-label={L('이동', 'Move')}>{holdButton('KeyQ', L('안쪽', 'In'), 'kf-pad-in')}{holdButton('KeyA', L('왼쪽', 'Left'), 'kf-pad-left')}{holdButton('KeyD', L('오른쪽', 'Right'), 'kf-pad-right')}{holdButton('KeyE', L('바깥쪽', 'Out'), 'kf-pad-out')}</div><div className="kf-action-pad"><div className="kf-stance" role="group" aria-label={L('자세', 'Stance')}>{holdButton('KeyW', L('점프', 'Jump'))}{holdButton('ShiftLeft', L('가드', 'Guard'))}{holdButton('KeyS', L('앉기', 'Crouch'))}</div><div className="kf-attack-buttons" role="group" aria-label={L('공격', 'Attack')}>{moveLabels.map(([move, label, code]) => <button key={move} className={move === 'ultimate' ? 'kf-super' : ''} disabled={paused || hud.phase !== 'fight' || (move === 'ultimate' && hud.gauge[0] < 100)} onClick={e => { if (e.detail === 0) perform(0, move); }} onPointerDown={e => { e.preventDefault(); perform(0, move); }}><kbd>{keyName(code, padHints)}</kbd>{label}</button>)}</div></div></div>}
      {screen === 'battle' && !paused && practicePanel()}
      <details className="kf-help">
        <summary>{L('기술과 조작법', 'Moves and controls')} <span>{L('60초, 2선승', '60s, first to 2')}</span></summary>
        <div className="kf-help-grid">
          <p>
            <b>1P</b> {L('A/D 이동, W 점프, S 앉기', 'A/D move, W jump, S crouch')}
            <br />
            {L('Q/E 톡 치면 사이드스텝, 누르고 있으면 옆걸음', 'Tap Q/E to sidestep, hold to walk sideways')}
            <br />
            {L('Shift 또는 Space 가드. 뒤로 걸어도 자동 가드.', 'Shift or Space to guard. Walking backward guards too.')}
            <br />
            {L('J 약공격, K 강공격, L 하단, U 띄우기, I 필살기', 'J light, K heavy, L low, U launcher, I super')}
            <br />
            {L('CPU 대전에서는 방향키 좌우 이동, ↑ 점프, ↓ 앉기.', 'Against the CPU, arrow keys also move, ↑ jumps and ↓ crouches.')}
          </p>
          <p>
            <b>{L('연결 기술', 'Combos')}</b> {L('A A / D D 빠르게 입력하면 백대시 / 대시.', 'Tap A A / D D quickly to backdash / dash.')}
            <br />
            {L('S → 상대 방향(A/D) → J: 띄우기.', 'S → toward the opponent (A/D) → J: launcher.')}
            <br />
            {L('공격이 끝나기 직전에 다음 공격을 입력하면 연결됩니다.', 'Press the next attack just before one ends to chain them.')}
            <br />
            {L('S + Shift 하단 가드. 게이지 100%에서 I.', 'S + Shift guards low. Press I at 100% gauge.')}
          </p>
          <p>
            <b>{fight.current.mode === 'local' ? '2P' : L('모바일', 'Mobile')}</b>
            {fight.current.mode === 'local'
              ? <>
                <br />
                {L('←/→ 이동, ↑ 점프, ↓ 앉기, Home/End 옆걸음', '←/→ move, ↑ jump, ↓ crouch, Home/End walk sideways')}
                <br />
                {L('1/2/3 공격, 4 띄우기, 5 필살기, 0 가드', '1/2/3 attack, 4 launcher, 5 super, 0 guard')}
              </>
              : <>
                <br />
                {L('버튼을 누르고 있으면 이동·가드·앉기.', 'Hold a button to move, guard or crouch.')}
                <br />
                {L('여러 버튼을 함께 눌러도 됩니다.', 'You can press several buttons at once.')}
              </>}
            <br />
            {L('Esc 일시정지', 'Esc to pause')}
          </p>
          <p>
            <b>{L('게임패드', 'Gamepad')}</b>
            <br />
            {L('왼쪽 스틱이나 십자로 이동·점프·앉기, 두 번 밀면 대시', 'Left stick or d-pad to move, jump and crouch; push twice to dash')}
            <br />
            {L('오른쪽 스틱 위·아래로 사이드스텝, LB·LT 가드', 'Right stick up/down to sidestep, LB or LT to guard')}
            <br />
            {L('X 약공격, Y 강공격, A 하단, B 띄우기, RT 필살기', 'X light, Y heavy, A low, B launcher, RT super')}
            <br />
            {L('Menu 일시정지. 메뉴에서는 십자로 고르고 A로 눌러요.', 'Menu to pause. In menus, move with the d-pad and press A.')}
          </p>
        </div>
      </details>
    </div>
    {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
  </main>;
}
