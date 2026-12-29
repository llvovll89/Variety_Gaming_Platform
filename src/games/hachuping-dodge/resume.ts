/** 하던 원정 하나를 두는 저장 열쇠. 허브 레지스트리가 같은 열쇠를 보고 「이어서 하기」를 띄운다. */
export const RUN_KEY = 'rune-ranger-run';

/** 허브의 "이어하기" 라벨. 저장본이 있을 때만 불리므로 여기서 규칙을 읽어 와도 된다. */
export async function resumeLabel(): Promise<string | null> {
  const { readRun, runSummary } = await import('./survivor/save');
  const saved = readRun();
  return saved && runSummary(saved.world);
}
