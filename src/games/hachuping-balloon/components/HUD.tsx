import { L } from '../../../shared/lang';
import type { UISnapshot } from "../game/types";
export default function HUD({ snapshot, free }: { snapshot: UISnapshot; free: boolean }) {
 const seconds = Math.ceil(snapshot.timeRemaining);
 return <div className="balloon-hud" aria-label={L("게임 현황", "Game status")}><div className="balloon-score"><span>{L('터뜨린 풍선', 'Balloons popped')}</span><strong>{snapshot.score}<small>{L("개", "")}</small></strong></div>{!free && <><div className={seconds <= 10 ? "balloon-clock balloon-clock-low" : "balloon-clock"}><span>{L('남은 시간', 'Time left')}</span><strong>{seconds}<small>{L("초", "s")}</small></strong></div><p className="balloon-record">{L(`최고 ${snapshot.bestScore}개`, `Best ${snapshot.bestScore}`)}</p></>}</div>;
}
