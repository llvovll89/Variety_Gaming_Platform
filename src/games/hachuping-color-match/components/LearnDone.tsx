import { L } from '../../../shared/lang';
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/icons/ArrowCounterClockwise";
import { AUTOFOCUS, GameDialog } from "../../../shared/kit/GameDialog";
import { NextGameActions } from "../../../platform/PlaySession";
import { COLOR_PALETTE } from "../game/constants";
import { Drop } from "./Paint";

/** The end of 배우기: no score, only the colors the child has just found. */
export default function LearnDone({ onRestart, onMainMenu }: { onRestart: () => void; onMainMenu: () => void }) {
  return (
    <GameDialog className="cm-card cm-dialog cm-dialog-result motion-safe:animate-panel-in" labelledBy="cm-learn-title" dismissible={false} onClose={onMainMenu}>
      <div className="cm-title">
        <div className="cm-drops">{COLOR_PALETTE.map((c) => <Drop key={c.id} hex={c.hex} />)}</div>
        <h2 id="cm-learn-title" style={{ margin: 0, fontSize: 26, fontWeight: 900 }}>{L('색을 모두 찾았어요!', 'You found every color!')}</h2>
        <p>{COLOR_PALETTE.map((c) => c.name).join(', ')}</p>
      </div>
      <div style={{ display: "grid", gap: 10, marginTop: 22 }}>
        <button type="button" {...AUTOFOCUS} className="cm-primary" onClick={onRestart}><ArrowCounterClockwiseIcon size={18} weight="bold" /> {L("한 번 더", "Play again")}</button>
        <button type="button" className="cm-secondary" onClick={onMainMenu}>{L('난이도 바꾸기', 'Change difficulty')}</button>
      </div>
      <NextGameActions />
    </GameDialog>
  );
}
