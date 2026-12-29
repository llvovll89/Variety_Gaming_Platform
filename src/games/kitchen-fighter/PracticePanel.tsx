import { Check } from '@phosphor-icons/react';
import { L } from '../../shared/lang';
import { DUMMIES, DUMMY_IDS, TASK_IDS, TASKS, type Dummy, type PracticeFight, type TaskId } from './practice';
import { keyName } from './pad';

/** What the screen shows of a practice fight, copied out a few times a second. */
export interface DrillView { task: TaskId | null; dummy: Dummy; fullGauge: boolean; cue: boolean; praise: boolean; last: PracticeFight['last'] }
export const drillView = (f: PracticeFight): DrillView => ({ task: f.task, dummy: f.dummy, fullGauge: f.fullGauge, cue: f.cue > 0, praise: f.praise > 0, last: f.last });

/** One line above the arena: the current task and what the last hit did. */
export function DrillStrip({ view, done, pad }: { view: DrillView; done: number; pad: boolean }) {
  const task = view.task ? TASKS[view.task] : null, { damage, hits, total, blocked } = view.last;
  return <div className="kf-drill">
    <p role="status">{task
      ? view.praise ? <b className="kf-drill-done"><Check size={16} weight="bold" aria-hidden="true" /> {L(`${task.name} 성공!`, `${task.name}: done!`)}</b>
        : <><b>{task.name}</b><span>{task.how}</span><span className="kf-drill-keys" aria-hidden="true">{task.keys.map((code, i) => <kbd key={i}>{keyName(code, pad)}</kbd>)}</span></>
      : <><b>{done === TASK_IDS.length ? L('과제를 모두 끝냈어요', 'All tasks done') : L('자유 연습', 'Free practice')}</b><span>{L(`상대: ${DUMMIES[view.dummy]}`, `Opponent: ${DUMMIES[view.dummy]}`)}</span></>}</p>
    <dl><div><dt>{blocked ? L('가드됨', 'Blocked') : L('피해', 'Damage')}</dt><dd>{damage}</dd></div><div><dt>{L('연타', 'Hits')}</dt><dd>{hits}</dd></div><div><dt>{L('연타 피해', 'Combo damage')}</dt><dd>{total}</dd></div></dl>
  </div>;
}

export interface PracticePanelProps {
  view: DrillView;
  done: readonly TaskId[];
  onTask: (task: TaskId) => void;
  onDummy: (dummy: Dummy) => void;
  onGauge: () => void;
  onHome: () => void;
}
/** Tasks, opponent and helpers. Shown under the arena, and in the pause dialog for pads and sideways phones. */
export function PracticePanel({ view, done, onTask, onDummy, onGauge, onHome }: PracticePanelProps) {
  return <section className="kf-practice" aria-label={L('연습장 설정', 'Practice settings')}>
    <h3>{L('기술 과제', 'Tasks')} <small>{done.length}/{TASK_IDS.length}</small></h3>
    <div className="kf-tasks" role="group" aria-label={L('기술 과제', 'Tasks')}>{TASK_IDS.map(id => <button key={id} type="button" aria-pressed={view.task === id} data-done={done.includes(id)} aria-label={done.includes(id) ? L(`${TASKS[id].name} (완료)`, `${TASKS[id].name} (done)`) : undefined} onClick={() => onTask(id)}><i aria-hidden="true">{done.includes(id) && <Check size={12} weight="bold" />}</i>{TASKS[id].name}</button>)}</div>
    <h3>{L('자유 연습 상대', 'Free practice opponent')}</h3>
    <div className="kf-dummies" role="group" aria-label={L('자유 연습 상대', 'Free practice opponent')}>{DUMMY_IDS.map(id => <button key={id} type="button" aria-pressed={!view.task && view.dummy === id} onClick={() => onDummy(id)}>{DUMMIES[id]}</button>)}</div>
    <div className="kf-dummies"><button type="button" aria-pressed={view.fullGauge} onClick={onGauge}>{L('게이지 늘 가득', 'Gauge always full')}</button><button type="button" onClick={onHome}>{L('처음 자리로', 'Back to start positions')}</button></div>
  </section>;
}
