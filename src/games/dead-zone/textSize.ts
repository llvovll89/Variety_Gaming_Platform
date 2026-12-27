/**
 * 글자 크기(일시정지 창). 실제 크기는 dead-zone.css의 --dz-fs-* 단계가 정하고, 여기서는 고르는 값만 다룬다.
 * 화면 품질처럼 플랫폼 설정(이 게임 extra.text)에 두고 세이브에는 넣지 않는다.
 */
import { L } from './lang';

export type TextSize = 'normal' | 'large';

export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large'];
export const TEXT_SIZE_LABEL: Record<TextSize, string> = { normal: L('보통', 'Normal'), large: L('크게', 'Large') };

/** 저장된 값(모르는 값이면 보통). */
export function parseTextSize(v: unknown): TextSize {
  return v === 'large' ? 'large' : 'normal';
}

/**
 * 넓은 화면(마우스)의 HUD 배율. HUD는 1440×810쯤의 창에 맞춰 px로 그렸기 때문에, 1920×1080에서는 글자가 13px로 작고
 * 2560×1440에서는 더 작다. 창이 그보다 크면 가로·세로 가운데 덜 큰 쪽에 맞춰 키운다(1920×1080에서 약 1.35배, 13px → 17.5px).
 * 작은 창에서는 줄이지 않는다. 0.05 단위로 끊어 창을 끌 때 매 px마다 다시 배치하지 않는다.
 */
export const HUD_BASE = { width: 1440, height: 810, max: 2.4 } as const;

export function hudScale(width: number, height: number): number {
  const fit = Math.min(width / HUD_BASE.width, height / HUD_BASE.height);
  if (!(fit > 1)) return 1;
  return Math.min(HUD_BASE.max, Math.round(fit * 20) / 20);
}
