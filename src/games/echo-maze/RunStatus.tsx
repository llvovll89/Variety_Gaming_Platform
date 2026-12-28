import { L } from '../../shared/lang';
import { TRAP_PHASE_SECONDS, type MazeRun } from './engine';

export default function RunStatus({ run }: { run: MazeRun }) {
  const seconds = (Math.ceil(run.trapPhaseRemaining * 10) / 10).toFixed(1);
  return <section className="maze-objectives" aria-label={L('탐험 진행 상황', 'Run progress')}>
    <div className="maze-objective" data-open={run.sealsRemaining===0}>
      <div aria-live="polite" aria-atomic="true"><span>{L('봉인', 'Seals')} {run.sealsCollected} / {run.requiredSeals}</span><strong>{run.sealsRemaining ? L(`봉인 ${run.sealsRemaining}개 더 필요`, `${run.sealsRemaining} more needed`) : L('출구가 열렸어요!', 'The exit is open!')}</strong></div>
      <p>{run.sealsRemaining ? L('보라색 수정을 모두 모으면 출구가 열려요.', 'Collect every purple crystal to open the exit.') : L('이제 빛나는 출구로 이동하세요.', 'Now head for the glowing exit.')}</p>
      <progress max={run.requiredSeals} value={run.sealsCollected} aria-label={L('봉인 수집 진행', 'Seals collected')}/>
    </div>
    <div className="maze-trap-status" data-active={run.trapsActive}>
      <div role="status"><span>{run.trapsActive ? L('함정 활성', 'Traps active') : L('함정 휴면', 'Traps asleep')}</span><strong>{run.trapsActive ? L('밟으면 −6초', 'Stepping on one: −6s') : L('밟아도 시간 차감 없음', 'Safe to step on')}</strong></div>
      <p>{run.paused ? L('일시 정지 · ', 'Paused · ') : run.status!=='playing' ? L('탐험 종료 · ', 'Run over · ') : ''}{run.trapsActive ? L('휴면까지', 'Asleep in') : L('활성까지', 'Active in')} <b>{L(`${seconds}초`, `${seconds}s`)}</b></p>
      <progress max={TRAP_PHASE_SECONDS} value={run.trapPhaseRemaining} aria-label={L('함정 상태 전환까지 남은 시간', 'Time until the traps change')}/>
    </div>
  </section>;
}
