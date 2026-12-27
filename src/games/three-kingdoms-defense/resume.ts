import { localDateKey } from '../../platform/meta/daily';
import type { RunState } from './engine';
import { L } from '../../shared/lang';

/** 추가 웨이브에 들어섰나(평정한 판을 이어 싸우는 중). */
export const inExtra = (run: Pick<RunState, 'endless' | 'wave' | 'waves'>) => !!run.endless && run.wave > run.waves;

/**
 * 오늘의 출진 판의 이름. 오늘 시작한 판이면 「오늘의 출진」, 지난 날 시작한 판이면 「12/6 출진」.
 * 기록은 시작한 날의 도전에 들어가므로(플랫폼이 도전 id의 날짜를 쓴다) 이름도 그 날을 따른다.
 */
export function dailyName(daily: { id: string }, today = localDateKey()): string {
  const date = daily.id.split(':')[0];
  if (date === today) return L('오늘의 출진', "Today's sortie");
  const [, m, d] = date.split('-').map(Number);
  return m && d ? L(`${m}/${d} 출진`, `${m}/${d} sortie`) : L('지난 출진', 'Past sortie');
}

/**
 * 이어하기 단추에 붙는 판 요약. 메뉴와 허브가 같은 글을 쓴다. 2장부터는 장 번호를 앞에 붙인다(1장은 예전 글 그대로).
 * 위험 조건을 켠 판은 난이도 뒤에 「위험 n」을 붙인다.
 */
export const runSummary = (run: Pick<RunState, 'phase' | 'endless' | 'wave' | 'waves' | 'hp' | 'daily' | 'chapter' | 'risks'>, name: string) => {
  const difficultyName = run.risks?.length ? L(`${name} · 위험 ${run.risks.length}`, `${name} · Risk ${run.risks.length}`) : name;
  return (run.daily ? `${dailyName(run.daily)} · ` : '') + (run.chapter && run.chapter !== 1 ? L(`${run.chapter}장 · `, `Chapter ${run.chapter} · `) : '') + (run.phase === 'won' ? L(`${difficultyName} · 평정 · 추가 웨이브를 이어 할 수 있어요`, `${difficultyName} · Pacified · You can go on to extra waves`)
    : L(`${difficultyName} · ${inExtra(run) ? `추가 ${run.wave - run.waves}` : `${run.wave}/${run.waves}`} 웨이브 · 성 HP ${run.hp}`, `${difficultyName} · ${inExtra(run) ? `Extra wave ${run.wave - run.waves}` : `Wave ${run.wave}/${run.waves}`} · Castle HP ${run.hp}`));
};

/** 하던 판을 두는 저장 열쇠. 허브 레지스트리가 같은 열쇠를 보고 「이어하기」를 띄운다. */
export const RUN_KEY = 'arcade:three-kingdoms-defense:run';

/** 허브의 "이어하기" 라벨. 저장본이 있을 때만 불리므로 여기서 규칙을 읽어 와도 된다. */
export async function resumeLabel(): Promise<string | null> {
  const [{ readSavedRun }, { DIFFICULTIES }] = await Promise.all([import('./save'), import('./data')]);
  const saved = readSavedRun();
  if (!saved) return null;
  return runSummary(saved.run, DIFFICULTIES[saved.run.difficulty].name);
}
