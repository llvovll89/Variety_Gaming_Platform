import { effectiveAudio, settingsStore } from '../../shared/kit/settings';
import { LOOP, midiHz, notesAt, stepSeconds, type MusicMode, type Note } from './musicScore';
import { GAME_SOUND_ID, soundBus } from './sound';

/**
 * 배경음 재생기. 악보(musicScore.ts)를 아케이드 공용 소리 장치의 이 게임 통로로 미리 짜 넣는다(앞을 0.3초씩 내다봄).
 * 음소거·전체 음량·게임 음량은 효과음과 같이 따르고, 배경음만의 음량은 게임 설정의 extra.bgm(0~1)이다.
 * 브라우저 자동 재생 규칙 때문에 첫 누름(wakeMusic) 전에는 소리 장치를 만들지 않는다.
 */
export const BGM_DEFAULT = 0.5;
/** 배경음 음량 1일 때의 실제 세기. 효과음보다 한참 뒤에 깔리게. */
const BGM_PEAK = 0.55;
const LOOKAHEAD = 0.3;

export function bgmLevel(settings = settingsStore.get()): number {
  const v = settings.games[GAME_SOUND_ID]?.extra?.bgm;
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : BGM_DEFAULT;
}
export const setBgmLevel = (v: number) => settingsStore.setGame(GAME_SOUND_ID, { extra: { bgm: Math.min(1, Math.max(0, v)) } });

interface Player { ctx: AudioContext; gain: GainNode; noise: AudioBuffer }
let player: Player | null = null;
let woken = false;
let want: MusicMode | null = null;
/** 지금 연주 중인 판: 모드, 그 모드의 출력(바꿀 때 흐리게 끄려고), 다음 칸 시각과 번호. */
let take: { mode: MusicMode; out: GainNode; nextAt: number; step: number } | null = null;
let timer: number | null = null;

const audible = () => !effectiveAudio(settingsStore.get(), GAME_SOUND_ID).muted && bgmLevel() > 0;

function ensurePlayer(): Player | null {
  if (player) return player;
  const bus = soundBus();
  if (!bus) return null;
  const gain = bus.ctx.createGain();
  gain.gain.value = bgmLevel() * BGM_PEAK;
  gain.connect(bus.out);
  const noise = bus.ctx.createBuffer(1, bus.ctx.sampleRate, bus.ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  settingsStore.subscribe(() => {
    if (!player) return;
    player.gain.gain.setTargetAtTime(bgmLevel() * BGM_PEAK, player.ctx.currentTime, 0.05);
  });
  player = { ctx: bus.ctx, gain, noise };
  return player;
}

/** 소리 하나: 오실레이터(들)에 감쇠 곡선을 씌운다. */
function tone(p: Player, out: AudioNode, at: number, f: number, dur: number, peak: number, type: OscillatorType, attack = 0.005, filter?: number) {
  const env = p.ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, dur));
  env.connect(out);
  const osc = p.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  let node: AudioNode = osc;
  if (filter) { const lp = p.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filter; node = osc.connect(lp); }
  node.connect(env);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  osc.onended = () => env.disconnect();
  return osc;
}
function noise(p: Player, out: AudioNode, at: number, dur: number, peak: number, type: BiquadFilterType, freq: number) {
  const env = p.ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  env.connect(out);
  const src = p.ctx.createBufferSource();
  src.buffer = p.noise; src.loop = true;
  const filter = p.ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq;
  src.connect(filter).connect(env);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.05);
  src.onended = () => env.disconnect();
}

function play(p: Player, out: AudioNode, n: Note, at: number, step: number) {
  const len = n.len * step, f = n.midi === undefined ? 0 : midiHz(n.midi);
  switch (n.kind) {
    case 'pluck':
      tone(p, out, at, f, Math.min(1.8, len * 1.6), n.gain, 'triangle');
      tone(p, out, at, f * 2, Math.min(0.5, len), n.gain * 0.25, 'sine');
      break;
    case 'lead': tone(p, out, at, f, len * 0.92, n.gain, 'square', 0.03, 1800); break;
    case 'bass': tone(p, out, at, f, len * 0.95, n.gain, 'triangle', 0.01); break;
    case 'drone':
      tone(p, out, at, f, len, n.gain, 'sine', 0.4);
      tone(p, out, at, f * 1.5, len, n.gain * 0.4, 'sine', 0.6);
      break;
    case 'drum': {
      const o = tone(p, out, at, 95, 0.3, n.gain, 'sine', 0.003);
      o.frequency.exponentialRampToValueAtTime(42, at + 0.25);
      noise(p, out, at, 0.12, n.gain * 0.35, 'lowpass', 400);
      break;
    }
    case 'rim': noise(p, out, at, 0.05, n.gain, 'bandpass', 2200); break;
    case 'gong':
      tone(p, out, at, 98, 2.6, n.gain, 'sine', 0.01);
      tone(p, out, at, 98 * 2.76, 1.6, n.gain * 0.5, 'sine', 0.01);
      noise(p, out, at, 1.2, n.gain * 0.6, 'lowpass', 600);
      break;
  }
}

function tick() {
  const p = player;
  if (!p || !take) return;
  const now = p.ctx.currentTime;
  if (!audible() || p.ctx.state !== 'running') { take.nextAt = now + 0.05; return; }
  // 탭이 오래 멈췄다 돌아오면 밀린 칸을 한꺼번에 울리지 않고 지금부터 잇는다.
  if (take.nextAt < now - 0.2) take.nextAt = now + 0.05;
  const step = stepSeconds(take.mode);
  while (take.nextAt < now + LOOKAHEAD) {
    for (const n of notesAt(take.mode, take.step)) play(p, take.out, n, take.nextAt + (n.at ?? 0) * step, step);
    take.nextAt += step;
    take.step = (take.step + 1) % LOOP;
  }
}

function apply() {
  if (!woken) return;
  if (take?.mode === want) return;
  const p = want ? ensurePlayer() : player;
  if (!p) return;
  if (take) {
    // 앞 곡은 0.6초에 걸쳐 흐리게 끄고 떼어 낸다.
    const old = take.out, now = p.ctx.currentTime;
    old.gain.setTargetAtTime(0.0001, now, 0.2);
    window.setTimeout(() => old.disconnect(), 1500);
    take = null;
  }
  if (!want) {
    if (timer !== null) { window.clearInterval(timer); timer = null; }
    return;
  }
  const out = p.ctx.createGain();
  out.gain.setValueAtTime(0.0001, p.ctx.currentTime);
  out.gain.setTargetAtTime(1, p.ctx.currentTime, 0.3);
  out.connect(p.gain);
  take = { mode: want, out, nextAt: p.ctx.currentTime + 0.1, step: 0 };
  if (timer === null) timer = window.setInterval(tick, 60);
  tick();
}

/** 틀 곡을 고른다. null이면 멈춘다. 같은 모드면 이어서 연주한다. */
export function setMusic(mode: MusicMode | null) {
  want = mode;
  apply();
}
/** 첫 누름·키에서 부른다(그 전에 고른 곡은 이때 시작). */
export function wakeMusic() {
  if (woken) return;
  woken = true;
  apply();
}
