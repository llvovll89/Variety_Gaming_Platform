import type { Mix } from './soundscape';

/**
 * 이어지는 배경 소리(33단계): 바람, 비, 지붕을 치는 비, 실내의 낮은 울림, 긴장 음악의 저음. 소리 파일 없이 잡음과 진동자를 걸러
 * 만든다. 층은 모두 켜 두고 세기만 바꾼다. 소리 장치의 게임 버스로 내므로 음소거·음량을 그대로 따른다.
 */

/** 층마다 세기 1일 때의 크기. 효과음(발소리·신음)을 덮지 않게 낮게 둔다. */
const PEAK: Record<keyof Mix, number> = { wind: 0.12, rain: 0.034, roof: 0.13, room: 0.1, drone: 0.019 };

function noiseBuffer(ctx: BaseAudioContext, brown: boolean): AudioBuffer {
  const n = Math.round(ctx.sampleRate * 5), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let v = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    v = brown ? (v + 0.02 * w) / 1.02 : w;
    d[i] = brown ? v * 3.5 : w;
  }
  // 이어 붙는 자리에서 딱 소리가 나지 않게 끝을 처음과 섞는다.
  const fade = Math.round(ctx.sampleRate * 0.25);
  for (let i = 0; i < fade; i++) { const k = i / fade; d[n - fade + i] = d[n - fade + i] * (1 - k) + d[i] * k; }
  // 섞은 끝은 d[fade]로 이어지므로 되풀이는 거기서 시작한다(loopStart).
  return buf;
}

interface Nodes { ctx: BaseAudioContext; out: GainNode; layers: Record<keyof Mix, GainNode>; tone: BiquadFilterNode; sources: AudioScheduledSourceNode[] }

export class Ambience {
  private nodes: Nodes | null = null;

  /** 켠다(이미 켜져 있으면 그대로). bus가 없으면(소리가 없는 환경) 아무것도 하지 않는다. */
  start(bus: { ctx: BaseAudioContext; out: AudioNode } | null) {
    if (this.nodes || !bus) return;
    try {
      const { ctx } = bus, sources: AudioScheduledSourceNode[] = [];
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(bus.out);
      const loop = (buffer: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = 0.25; s.loopEnd = buffer.duration; sources.push(s); return s; };
      const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
      const osc = (type: OscillatorType, f: number) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; sources.push(o); return o; };
      const layer = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; };
      const layers = { wind: layer(), rain: layer(), roof: layer(), room: layer(), drone: layer() };
      const brown = loop(noiseBuffer(ctx, true)), white = loop(noiseBuffer(ctx, false));

      // 바람: 낮은 잡음이 느리게 부풀고 꺼진다(두 주기가 어긋나 되풀이로 들리지 않는다).
      const gust = ctx.createGain(), windTone = filter('lowpass', 420);
      gust.gain.value = 0.7;
      for (const [f, a, sweep] of [[0.071, 0.22, 130], [0.19, 0.1, 60]]) {
        const lfo = osc('sine', f), depth = ctx.createGain(), move = ctx.createGain();
        depth.gain.value = a; move.gain.value = sweep;
        lfo.connect(depth).connect(gust.gain); lfo.connect(move).connect(windTone.frequency);
      }
      brown.connect(windTone).connect(gust).connect(layers.wind);
      // 비: 높은 쏴 소리. 지붕 아래에서는 낮게 두드리는 소리만 남는다.
      white.connect(filter('highpass', 1100)).connect(filter('lowpass', 6200)).connect(layers.rain);
      white.connect(filter('lowpass', 380)).connect(layers.roof);
      // 실내: 빈 방의 낮은 울림.
      brown.connect(filter('lowpass', 130)).connect(layers.room);
      // 긴장: 조금 어긋난 저음 셋. 급할수록 걸러 낸 윗소리가 열린다.
      const tone = filter('lowpass', 160, 1.2);
      for (const [type, f] of [['sawtooth', 55], ['sawtooth', 55.5], ['triangle', 87.3]] as const) osc(type, f).connect(tone);
      tone.connect(layers.drone);
      for (const s of sources) s.start();
      this.nodes = { ctx, out, layers, tone, sources };
    } catch { this.nodes = null; }
  }

  /** 층의 세기를 맞춘다. level은 전체 크기(설정, 멈춤이면 0). */
  update(mix: Mix, tension: number, level: number) {
    const n = this.nodes;
    if (!n) return;
    const t = n.ctx.currentTime;
    n.out.gain.setTargetAtTime(level, t, level ? 0.8 : 0.15);
    for (const k of Object.keys(PEAK) as (keyof Mix)[]) n.layers[k].gain.setTargetAtTime(PEAK[k] * mix[k], t, k === 'drone' ? 0.3 : 0.5);
    n.tone.frequency.setTargetAtTime(150 + tension * 420, t, 0.4);
  }

  stop() {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null;
    try {
      const t = n.ctx.currentTime;
      n.out.gain.setTargetAtTime(0, t, 0.1);
      for (const s of n.sources) s.stop(t + 0.6);
      n.sources[0].onended = () => n.out.disconnect();
    } catch { /* 이미 닫힌 문맥 */ }
  }
}
