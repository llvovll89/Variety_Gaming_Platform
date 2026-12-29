import { isGameMuted, kitOutput } from '../../shared/kit/sound';
import type { HitEvent, Weapon } from './engine';
/** Per weapon: the slap's noise band and the body's starting pitch, in Hz. */
export const TIMBRE: Record<Weapon, readonly [noise: number, body: number]> = {
  spatula: [1100, 185], swatter: [2500, 185], golf: [1100, 340], lid: [1700, 520], ladle: [1400, 290], leek: [3200, 140],
};
/** Short noise transient + resonant wooden body: synthesized utensil foley, no network assets. */
export class FightAudio {
  context: AudioContext | null = null;
  unlock() {
    try { this.context ??= new AudioContext(); void this.context.resume().catch(() => {}); } catch { /* Audio is optional. */ }
  }
  play(hit: HitEvent) {
    const c = this.context; if (!c || isGameMuted('kitchen-fighter') || c.state !== 'running') return;
    const time = c.currentTime, duration = hit.kind === 'super' ? .32 : .16;
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate);
    const data = buffer.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * .027));
    const noise = c.createBufferSource(); noise.buffer = buffer;
    const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = TIMBRE[hit.weapon][0];
    const gain = c.createGain(); gain.gain.value = hit.kind === 'block' ? .13 : .36;
    noise.connect(filter).connect(gain).connect(kitOutput(c, 'kitchen-fighter')); noise.start(time);
    const osc = c.createOscillator(), body = c.createGain(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(TIMBRE[hit.weapon][1], time); osc.frequency.exponentialRampToValueAtTime(65, time + .13);
    body.gain.setValueAtTime(.24, time); body.gain.exponentialRampToValueAtTime(.001, time + duration);
    osc.connect(body).connect(kitOutput(c, 'kitchen-fighter')); osc.start(time); osc.stop(time + duration);
  }
  dispose() { void this.context?.close().catch(() => {}); this.context = null; }
}
