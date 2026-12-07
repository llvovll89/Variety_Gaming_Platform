import type { RunState } from './engine';

/** 추가 웨이브에 들어섰나. 평정 직후 보상을 고르는 동안은 아직 마지막 웨이브에 있다. */
export const inExtra = (run: Pick<RunState, 'endless' | 'wave' | 'waves'>) => !!run.endless && run.wave > run.waves;

/** 이어하기 단추에 붙는 판 요약. 메뉴와 허브가 같은 글을 쓴다. */
export const runSummary = (run: Pick<RunState, 'phase' | 'endless' | 'wave' | 'waves' | 'hp'>, difficultyName: string) =>
  run.phase === 'won' ? `${difficultyName} · 평정 · 추가 웨이브를 이어 할 수 있어요`
    : `${difficultyName} · ${inExtra(run) ? `추가 ${run.wave - run.waves}` : `${run.wave}/${run.waves}`} 웨이브 · 성 HP ${run.hp}`;

/** 하던 판을 두는 저장 열쇠. 허브 레지스트리가 같은 열쇠를 보고 「이어하기」를 띄운다. */
export const RUN_KEY = 'arcade:three-kingdoms-defense:run';

/** 허브의 "이어하기" 라벨. 저장본이 있을 때만 불리므로 여기서 규칙을 읽어 와도 된다. */
export async function resumeLabel(): Promise<string | null> {
  const [{ readSavedRun }, { DIFFICULTIES }] = await Promise.all([import('./save'), import('./data')]);
  const saved = readSavedRun();
  if (!saved) return null;
  return runSummary(saved.run, DIFFICULTIES[saved.run.difficulty].name);
}
