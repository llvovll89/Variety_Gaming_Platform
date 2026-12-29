import { L } from '../../../shared/lang';
import { PlayIcon } from "@phosphor-icons/react/dist/icons/Play";
import { AUTOFOCUS, GameDialog } from "../../../shared/kit/GameDialog";

interface PauseDialogProps {
  score: number;
  seconds: number;
  /** 배우기: how many colors are found so far. There is no clock or score to report. */
  found?: number;
  onResume: () => void;
  onHelp: () => void;
  onMainMenu: () => void;
}

export default function PauseDialog({ score, seconds, found, onResume, onHelp, onMainMenu }: PauseDialogProps) {
  return (
    <GameDialog className="cm-card cm-dialog cm-dialog-pause motion-safe:animate-panel-in" labelledBy="cm-pause-title" onClose={onResume}>
        <h2 id="cm-pause-title" style={{ margin: "0 0 6px", fontSize: 26, fontWeight: 900 }}>{L('잠깐 쉬어요', 'Taking a break')}</h2>
        <p style={{ margin: "0 0 22px", color: "var(--cm-muted)", fontSize: 14 }}>
          {found !== undefined ? L(`지금까지 색을 ${found}개 찾았어요.`, `You have found ${found} so far.`) : <>{L("시간도 함께 멈췄어요. 지금", "The clock is paused too. You have")} <b className="cm-num" style={{ color: "var(--cm-ink)" }}>{L(`${score}점`, `${score} pts`)}</b>, {L(`${seconds}초 남았어요.`, `${seconds}s left.`)}</>}
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          <button {...AUTOFOCUS} className="cm-primary" onClick={onResume}><PlayIcon size={18} weight="fill" /> {L("계속하기", "Continue")}</button>
          <button className="cm-secondary" onClick={onHelp}>{L('놀이 방법', 'How to play')}</button>
          <button className="cm-secondary" onClick={onMainMenu}>{L('처음 화면으로', 'Start screen')}</button>
        </div>
    </GameDialog>
  );
}
