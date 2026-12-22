/**
 * 글자 크기(일시정지 창). 실제 크기는 dead-zone.css의 --dz-fs-* 단계가 정하고, 여기서는 고르는 값만 다룬다.
 * 화면 품질처럼 플랫폼 설정(이 게임 extra.text)에 두고 세이브에는 넣지 않는다.
 */
export type TextSize = 'normal' | 'large';

export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large'];
export const TEXT_SIZE_LABEL: Record<TextSize, string> = { normal: '보통', large: '크게' };

/** 저장된 값(모르는 값이면 보통). */
export function parseTextSize(v: unknown): TextSize {
  return v === 'large' ? 'large' : 'normal';
}
