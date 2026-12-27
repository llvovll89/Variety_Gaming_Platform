/** '로'인가 '으로'인가: 받침이 없거나 ㄹ 받침이면 '로'다 ('신야로', '낙양성으로'). */
export function toParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '(으)로'; // ko-only
  const final = code % 28;
  return final === 0 || final === 8 ? '로' : '으로'; // ko-only
}

/** 주격 조사 '이'인가 '가'인가: 받침이 있으면 '이', 없으면 '가'다 ('관우가', '항우가', '조운이'). */
export function subjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '이(가)'; // ko-only
  return code % 28 === 0 ? '가' : '이'; // ko-only
}

/** 목적격 조사 '을'인가 '를'인가: 받침이 있으면 '을', 없으면 '를'이다 ('동탁을', '조조를'). */
export function objectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '을(를)'; // ko-only
  return code % 28 === 0 ? '를' : '을'; // ko-only
}
