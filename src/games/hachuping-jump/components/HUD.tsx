import { L } from '../../../shared/lang';
import type { UISnapshot } from '../game/types';
import { ITEMS, type ItemKind } from '../game/items';
import { GATES_PER_STAGE, STAGES } from '../game/stages';
export default function HUD({ snapshot: s }: { snapshot: UISnapshot }) {
  const effects: { kind: ItemKind; time: number; duration: number }[] = [
    { kind: 'shield', time: s.shieldTime, duration: 6 }, { kind: 'magnet', time: s.magnetTime, duration: 8 },
    { kind: 'double', time: s.doubleTime, duration: 8 }, { kind: 'slow', time: s.slowTime, duration: 6 },
  ];
  return <>
    <div className="pointer-events-none absolute left-[max(12px,calc((100vw-100dvh*4/7)/2+12px))] top-[max(0.75rem,env(safe-area-inset-top))] w-36 text-[var(--jump-ink)] sm:top-5 sm:w-44">
      <div className="jump-hud-panel rounded-2xl px-3 py-2">
        <div className="text-[10px] font-extrabold text-[var(--jump-muted)]">{L('모은 점수', 'Score')}</div>
        <div className="text-3xl font-black leading-tight tabular-nums">{s.score.toLocaleString()}</div>
        <div className="mt-1 flex justify-between text-[11px] font-bold"><span className="text-[var(--jump-ink)]">★ {L(`${s.stars}개`, `${s.stars}`)}</span><span>{L(`최고 ${s.bestScore}`, `Best ${s.bestScore}`)}</span></div>
        {s.hearts > 0 && <div className="mt-1 text-xs font-bold text-[var(--jump-ink)]">{L('♥ 하트 쿠션 준비!', '♥ Heart cushion ready!')}</div>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1">
        {effects.filter(e => e.time > 0).map(e => <div key={e.kind} className="jump-hud-panel rounded-xl px-2 py-1.5" >
          <div className="text-[10px] font-bold">{ITEMS[e.kind].name}</div><div className="text-xs font-black tabular-nums">{L(`${e.time.toFixed(1)}초`, `${e.time.toFixed(1)}s`)}</div>
          <div role="progressbar" aria-label={L(`${ITEMS[e.kind].name} 남은 시간`, `${ITEMS[e.kind].name} time left`)} aria-valuemin={0} aria-valuemax={e.duration} aria-valuenow={Number(e.time.toFixed(1))} className="mt-1 h-1 rounded-full bg-black/5"><div className="h-full rounded-full" style={{ width: `${e.time / e.duration * 100}%`, background: ITEMS[e.kind].color }} /></div>
        </div>)}
      </div>
    </div>
    <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 w-[min(88%,360px)] -translate-x-1/2 jump-hud-panel rounded-2xl px-4 py-2 text-[var(--jump-ink)] shadow-sm">
      <div className="flex justify-between text-xs font-bold"><span>{s.stage + 1} / {STAGES.length} · {STAGES[s.stage].name}</span><span>{s.stageCleared} / {GATES_PER_STAGE}</span></div>
      <div role="progressbar" aria-label={L('이번 세계 관문 진행', 'Gates in this world')} aria-valuemin={0} aria-valuemax={GATES_PER_STAGE} aria-valuenow={s.stageCleared} aria-valuetext={L(`장애물 ${GATES_PER_STAGE}개 중 ${s.stageCleared}개 통과`, `${s.stageCleared} of ${GATES_PER_STAGE} gates passed`)} className="mt-2 flex gap-1">{Array.from({ length: GATES_PER_STAGE }, (_, i) => <span aria-hidden="true" key={i} className={`h-1.5 flex-1 rounded-full ${i < s.stageCleared ? 'bg-[#d57896]' : 'bg-[#f0dfd5]'}`} />)}</div>
    </div>
    {s.journeyPhase === 'intro' && s.status === 'playing' && <div role="status" className="pointer-events-none absolute left-1/2 top-[29%] w-[min(85%,340px)] -translate-x-1/2 jump-hud-panel rounded-2xl p-4 text-center text-[var(--jump-ink)] shadow-lg">
      <p className="text-[10px] font-bold tracking-[0.2em]">{L(`${s.stage + 1}번째 세계`, `World ${s.stage + 1}`)}</p><h2 className="mt-1 text-xl font-black">{STAGES[s.stage].name}</h2><p className="mt-1 text-xs">{STAGES[s.stage].subtitle}</p>
    </div>}
    {s.awaitingTap && s.status === 'playing' && <div role="status" className="pointer-events-none absolute left-1/2 top-[29%] w-[min(60%,220px)] -translate-x-1/2 jump-hud-panel rounded-2xl p-4 text-center text-[var(--jump-ink)] shadow-lg">
      {s.resumeIn > 0
        ? <><p className="text-xs font-bold">{L('곧 다시 날아요', 'Flying again soon')}</p><p className="mt-1 text-5xl font-black leading-none tabular-nums">{s.resumeIn}</p></>
        : <p className="text-lg font-black">{L('톡! 누르면 다시 날아요', 'Tap to fly again!')}</p>}
    </div>}
    {(s.journeyPhase === 'checkpoint' || s.journeyPhase === 'finale') && s.status === 'playing' && <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#a9cbd6]/35 p-5 backdrop-blur-[2px]">
      <div className="w-full max-w-sm jump-hud-panel rounded-[28px] p-6 text-center text-[var(--jump-ink)] shadow-xl">
        <p className="text-[11px] font-black tracking-[0.22em] text-[#8d465f]">{s.journeyPhase === 'finale' ? L('모든 세계 완료', 'All worlds done') : L('세계 완료', 'World complete')}</p>
        <h2 className="mt-2 text-2xl font-black">{L(`${STAGES[s.stage].name} 완료!`, `${STAGES[s.stage].name} cleared!`)}</h2>
        <p className="mt-2 text-sm font-bold">{L(`이번 세계 +${s.lastStageScore.toLocaleString()}점`, `This world +${s.lastStageScore.toLocaleString()} pts`)}</p>
        {s.journeyPhase === 'checkpoint' ? <><div className="mx-auto my-4 h-px w-16 bg-[#f0d9d1]"/><p className="text-xs">{L('다음 세계', 'Next world')}</p><p className="mt-1 text-lg font-black">{STAGES[s.stage + 1].name}</p></> : <p className="mt-3 text-sm">{L('별빛 여행을 완주했어요!', 'You finished the starlight journey!')}</p>}
        <p className="mt-4 text-xs font-bold tabular-nums">{L(`${Math.max(1, Math.ceil(s.phaseTime))}초 뒤 자동으로 계속합니다`, `Continues in ${Math.max(1, Math.ceil(s.phaseTime))}s`)}</p>
      </div>
    </div>}
  </>;
}
