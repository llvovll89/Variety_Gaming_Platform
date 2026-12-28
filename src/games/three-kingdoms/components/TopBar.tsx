import { L, LANG } from '../../../shared/lang';
import { dateLabel } from '../game/constants';
import { CoinsIcon, GrainsIcon, CastleTurretIcon, FlagBannerIcon, UsersThreeIcon, FastForwardIcon, ArrowRightIcon } from '@phosphor-icons/react';
import type { UISnapshot } from '../game/types';
interface Props { snapshot: UISnapshot; onEndTurn: () => void; onSkip: () => void; onOverview: () => void; onExit: () => void; onSave: () => void }
export function TopBar({ snapshot, onEndTurn, onSkip, onOverview, onExit, onSave }: Props) {
  const player = snapshot.player;
  const resources = [
    { label: L('금', 'Gold'), value: player?.gold ?? 0, icon: CoinsIcon },
    { label: L('병량', 'Food'), value: player?.food ?? 0, icon: GrainsIcon },
    { label: L('도시', 'Cities'), value: player?.cities ?? 0, icon: CastleTurretIcon },
    { label: L('부대', 'Units'), value: player?.units ?? 0, icon: FlagBannerIcon },
    { label: L('무장', 'Officers'), value: player?.officers ?? 0, icon: UsersThreeIcon },
  ];
  return <><header className="tk-topbar">
    <div className="tk-calendar"><strong>{LANG === 'en' ? dateLabel(snapshot.year, snapshot.month) : <>{snapshot.year}<small>{L('년', '')}</small> {snapshot.month}<small>{L('월', '')}</small></>}</strong><span>{snapshot.day === 21 ? L('하순', 'late') : snapshot.day === 11 ? L('중순', 'mid') : L('상순', 'early')} · {L(`${snapshot.turn}순`, `Turn ${snapshot.turn}`)}</span></div>
    <div className="tk-resource-ledger">{resources.map(({ label, value, icon: Icon }) => <div className="tk-resource" key={label}><Icon size={18} aria-hidden="true"/><span><small>{label}</small><strong>{value.toLocaleString()}</strong></span></div>)}</div>
    <div className="tk-top-actions"><button onClick={onOverview}>{L('세력 현황', 'Overview')}</button><button onClick={onExit} disabled={snapshot.busy}>{L('저장 후 나가기', 'Save & exit')}</button><button className="tk-advance" onClick={snapshot.busy ? onSkip : onEndTurn} disabled={snapshot.result !== 'playing'}><span>{snapshot.busy ? L('진행 가속', 'Speed up') : L('10일 진행', 'Pass 10 days')}</span>{snapshot.busy ? <FastForwardIcon size={18} aria-hidden="true"/> : <ArrowRightIcon size={18} aria-hidden="true"/>}</button></div>
  </header><div className={`tk-save-status is-${snapshot.save.status}`}><span role="status" aria-live="polite">{snapshot.save.status==='failed'?L('저장하지 못했어요. 최신 진행은 이 화면에만 있어요.', 'Could not save. Your latest progress is only on this screen.'):snapshot.busy?L('진행이 끝나면 자동 저장합니다.', 'Saves when the turn is done.'):snapshot.save.status==='saved'?`${L(`${snapshot.save.turn}순 저장 완료`, `Turn ${snapshot.save.turn} saved`)} · ${new Date(snapshot.save.savedAt!).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}`:L('명령 실행 후 자동 저장합니다.', 'Saves after each order.')}</span><button onClick={onSave} disabled={snapshot.busy || snapshot.result!=='playing'}>{snapshot.save.status==='failed'?L('저장 다시 시도', 'Try saving again'):L('지금 저장', 'Save now')}</button></div></>;
}
