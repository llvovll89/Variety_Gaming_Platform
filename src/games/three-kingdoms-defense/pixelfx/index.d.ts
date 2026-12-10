// pixelfx(index.js)에서 게임이 쓰는 것만 적은 타입.

export interface FxFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}

export interface FxModule {
  meta: { duration?: number; loop?: boolean; onBody?: boolean; options?: Record<string, unknown> };
}

export interface FxInstance {
  readonly t: number;
  meta: FxModule['meta'];
  options: Record<string, unknown>;
  update(dt: number): void;
  draw(frame: FxFrame, layer?: 'back' | 'front'): void;
  stop(): void;
  done(): boolean;
}

export function createFrame(w: number, h: number, ox?: number, oy?: number): FxFrame;
export function clearFrame(f: FxFrame): FxFrame;
export function createFx(mod: FxModule, o?: Record<string, unknown>): FxInstance;
export function composite(f: FxFrame, out: Uint8ClampedArray, bg?: null | number | Uint32Array, lightK?: number): Uint8ClampedArray;
export const PAL: Record<string, string[]>;
/** pixelfx 기본 인물(k=2: 24×38). 발이 (0,0), mask는 x,y(왼쪽 위)부터. */
export interface FxActor { mask: { w: number; h: number; data: Uint8Array }; x: number; y: number; w: number; h: number }
export function stockActor(k?: number): FxActor;

export const EFFECTS: Record<
  | 'slash' | 'cross' | 'cleave' | 'spin' | 'thrust' | 'reap' | 'flurry' | 'whip' | 'hammer' | 'crit' | 'spark' | 'slam'
  | 'shield' | 'thunder' | 'firering' | 'pillar' | 'burning' | 'wave' | 'splash' | 'shatter' | 'healaoe' | 'bless'
  | 'smite' | 'holypillar' | 'circle' | 'runes' | 'starfall' | 'timestop' | 'charm' | 'stun' | 'slow' | 'rage'
  | 'haste' | 'coins' | 'tornado' | 'quake' | 'roots' | 'smoke' | 'boom' | 'curse',
  FxModule
>;
