import { NOISE } from './config';

/**
 * 소리(기획 8.4). 플레이어의 행동이 소리를 내고, 좀비는 들을 수 있는 소리 가운데 가장 큰 것의
 * 자리를 살피러 간다. 소리는 위치·반지름·세기·남은 시간을 가진다. 순수 로직이다.
 *
 * 새 소리(총·차 경적·발전기)는 config.ts의 NOISE에 한 줄 더하고 emit만 부르면 된다.
 */
export type NoiseKind = Exclude<keyof typeof NOISE, 'ttl'>;

export interface Noise { kind: NoiseKind; x: number; z: number; radius: number; strength: number; ttl: number }

export class NoiseBus {
  readonly list: Noise[] = [];

  /** 이 소리판의 울림 배율(9단계: 창고처럼 울리는 건물 안은 1보다 크다). */
  gain = 1;

  emit(kind: NoiseKind, x: number, z: number, scale = 1): Noise {
    const spec = NOISE[kind], k = scale * this.gain;
    const n = { kind, x, z, radius: spec.radius * k, strength: spec.strength * k, ttl: NOISE.ttl };
    this.list.push(n);
    return n;
  }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].ttl -= dt) <= 0) this.list.splice(i, 1);
  }

  /**
   * (x, z)에서 들리는 가장 큰 소리. hearing은 듣는 힘(1 = 보통): 소리 반지름에 곱한다.
   * 세기가 같으면 가까운 것. 들리는 것이 없으면 null.
   */
  loudestFor(x: number, z: number, hearing: number): Noise | null {
    let best: Noise | null = null, bestScore = 0;
    for (const n of this.list) {
      const d = Math.hypot(n.x - x, n.z - z), reach = n.radius * hearing;
      if (d > reach) continue;
      const score = n.strength * (1 - d / (reach + 1e-6) * 0.5);
      if (score > bestScore) { bestScore = score; best = n; }
    }
    return best;
  }

  clear() { this.list.length = 0; }
}
