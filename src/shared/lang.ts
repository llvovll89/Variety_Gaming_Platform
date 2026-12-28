/**
 * 언어(한국어·영어). 문구는 쓰는 자리에 둘을 나란히 적는다: L('가방', 'Bag'). 한국어가 원문이고 기본이다.
 *
 * 언어는 이 모듈을 불러올 때 한 번 정하고 그 뒤로 바뀌지 않는다. 표(아이템·건물 이름)처럼 모듈을 불러올 때 만들어지는 글도
 * 같은 식으로 쓰기 위해서다. 그래서 언어를 바꾸면 페이지를 다시 불러온다(pickLang).
 *
 * 고르는 순서: 사람이 고른 값(이 브라우저에 저장) → 브라우저 언어(한국어가 아니면 영어). 브라우저 밖(node 시험)에서는 한국어다.
 * 시험은 불러오기 전에 globalThis.__dzLang = 'en'으로 영어를 고를 수 있다.
 *
 * 허브(src/platform)와 공용 부품(src/shared), 영어가 되는 게임(gameRegistry.ts의 english)이 함께 쓴다. 다른 게임은 아직 한국어뿐이다.
 * 한국어 문구에 영어를 빼먹지 않았는지는 tests/dead-zone-lang.test.mjs가 소스를 훑어 확인한다.
 */
export type Lang = 'ko' | 'en';

export const LANGS: readonly Lang[] = ['ko', 'en'];
/** 고르는 단추에 적는 이름. 그 언어로 적는다(지금 언어를 못 읽는 사람이 찾을 수 있게). */
export const LANG_LABEL: Record<Lang, string> = { ko: '한국어', en: 'English' }; // ko-only
export const LANG_KEY = 'arcade:lang';

export function parseLang(v: unknown): Lang | null {
  return v === 'ko' || v === 'en' ? v : null;
}

/** 브라우저 언어 표시(navigator.language)에서 고른다. 한국어(ko, ko-KR)가 아니면 영어. */
export function langOf(tag: string | undefined | null): Lang {
  return typeof tag === 'string' && /^ko\b/i.test(tag) ? 'ko' : 'en';
}

function detect(): Lang {
  const forced = parseLang((globalThis as { __dzLang?: unknown }).__dzLang);
  if (forced) return forced;
  if (typeof document === 'undefined') return 'ko';
  try {
    const saved = parseLang(globalThis.localStorage?.getItem(LANG_KEY));
    if (saved) return saved;
  } catch { /* 저장소를 못 쓰는 브라우저: 브라우저 언어로 */ }
  return langOf(typeof navigator === 'undefined' ? null : navigator.language);
}

export const LANG: Lang = detect();

/** 지금 언어의 문구. 두 글을 모두 만들어 넘기므로 값을 끼운 글(`${이름}을 주웠다`)도 그대로 쓴다. */
export function L(ko: string, en: string): string {
  return LANG === 'en' ? en : ko;
}

/** 언어를 바꾼다: 저장하고 페이지를 다시 불러온다. 같은 언어면 아무것도 하지 않는다. */
export function pickLang(lang: Lang) {
  if (lang === LANG) return;
  try { globalThis.localStorage?.setItem(LANG_KEY, lang); } catch { /* 저장하지 못하면 다시 불러와도 그대로다 */ }
  globalThis.location?.reload();
}
