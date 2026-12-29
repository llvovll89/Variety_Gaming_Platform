/**
 * 하던 판의 저장본을 지금 버전으로 고친다. 저장 형식이나 규칙이 바뀌어도 40~70분 하던 판을 버리지 않으려고 둔다.
 *
 * 판 상태의 모양을 바꾸거나, 싸우던 적의 자리가 어긋나는 규칙을 바꾸면:
 * 1. save.ts의 VERSION을 하나 올린다.
 * 2. 아래 STEPS에 [예전 버전]: 그 다음 버전으로 고치는 함수를 더한다. 그때의 수치는 data.ts에서 읽지 말고 숫자로 적는다
 *    (data.ts는 계속 바뀌지만 이 단계가 고치는 두 버전은 바뀌지 않는다).
 * 3. tests/fixtures/make-defense-save.mjs로 새 버전의 표본을 만든다. 1만 하고 빠뜨리면 테스트가 실패한다.
 * 싸우던 웨이브를 처음부터 다시 시키지 않는다: 앞 웨이브에서 넘어온 우두머리가 사라지고 보상을 두 번 받는다.
 * 없어도 되는 칸을 더하기만 했으면 버전을 올리지 않는다(예: chapter, risks).
 */

/** 아직 검사하지 않은 판. 고친 뒤에 save.ts가 검사하므로 여기서는 모양을 믿지 않는다. */
type Loose = Record<string, unknown>;

/** [버전]: 그 버전의 판을 바로 다음 버전으로 고친다. 1~5는 규칙(상점, 병종 여덟, 8×8 진지, 사건)이 달라 고칠 수 없다. */
const STEPS: Record<number, (run: Loose) => void> = {
  /**
   * 6 → 7: 길이 바뀌었다. 들어오는 거리 2 → 2.5칸, 성문까지 53 → 42칸, 한 바퀴는 28칸 그대로.
   * 성문까지 온 만큼(비율)을 지켜 새 길로 옮긴다. 성을 이미 친 마지막 우두머리는 다음에 칠 때까지 남은 거리를 지킨다.
   */
  6: run => {
    for (const e of run.enemies as { d: number; nextHit: number }[]) {
      e.d = e.nextHit > 53 ? e.d - 11 : (e.d + 2) * (44.5 / 55) - 2.5;
      e.nextHit -= 11;
    }
    run.fx = []; // 옛 길 위에 그리던 1초짜리 연출
  },
};
/** 이어 할 수 있는 가장 오래된 저장본 버전. */
export const OLDEST_VERSION = 6;

/** from 버전의 판을 to 버전으로 고친다(run을 바꾼다). 너무 오래됐거나, 더 새 버전이거나, 깨져서 못 고치면 false. */
export function migrate(run: object, from: unknown, to: number): boolean {
  if (typeof from !== 'number' || !Number.isInteger(from) || from < OLDEST_VERSION || from > to) return false;
  try {
    for (let v = from; v < to; v++) STEPS[v](run as Loose);
    return true;
  } catch { return false; }
}
