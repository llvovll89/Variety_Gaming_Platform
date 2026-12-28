import { L } from '../../../shared/lang';
import { SNACK_SLOTS, actOf, bossFloorOf, currentFloor, regionOf, stationNumber, type RunState } from '../engine';
import { Glyph } from './glyphs';
import { Modal } from './parts';
import type { SoundSettings } from './sound';

/** Print-styled on/off switch. The whole row is the control, so the touch target stays large. */
function SwitchRow({ glyph, label, note, checked, onChange }: { glyph: string; label: string; note: string; checked: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="nt-switch-row" onClick={onChange}>
      <Glyph name={glyph} size={20} />
      <span className="nt-switch-text"><b>{label}</b><small>{note}</small></span>
      <span className="nt-switch" aria-hidden="true"><span /></span>
    </button>
  );
}

/** Every stop of this line, from the first station to the terminal; filled for passed, ringed for the current one. */
function ProgressRail({ run }: { run: RunState }) {
  const stops = bossFloorOf(run) + 1;
  const passed = run.path.length;
  return (
    <div className="nt-rail" role="img" aria-label={L(`전체 ${stops}개 역 중 ${passed}번째 역`, `Station ${passed} of ${stops}`)}>
      {Array.from({ length: stops }, (_, i) => {
        const state = i < passed - 1 ? 'passed' : i === passed - 1 ? 'here' : 'ahead';
        return <span key={i} className={`nt-rail-stop is-${state}${i === stops - 1 ? ' is-terminal' : ''}`} />;
      })}
    </div>
  );
}

export default function PauseMenu({ run, sound, onResume, onToggleSfx, onToggleAmbient, onHelp, onMap, onRelics, onTitle, onExit }: {
  run: RunState;
  sound: SoundSettings;
  onResume: () => void;
  onToggleSfx: () => void;
  onToggleAmbient: () => void;
  onHelp: () => void;
  onMap: () => void;
  onRelics: () => void;
  onTitle: () => void;
  onExit: () => void;
}) {
  const act = actOf(run);
  const floor = currentFloor(run);
  const region = regionOf(Math.min(floor, bossFloorOf(run)), act);
  return (
    <Modal label={L('정차 중', 'Stopped')} onClose={onResume} hideClose className="nt-pause">
      <header className="nt-pause-head">
        <span className="nt-pause-stamp" aria-hidden="true">{L('정차\n중', 'Stop')}</span>
        <p className="nt-pause-where">{floor === 0 ? L('출발 전', 'Not departed') : L(`${stationNumber(run)}번째 역`, `Station ${stationNumber(run)}`)} · {region.name}</p>
        <h2>{L('열차가 잠시 멈췄어요', 'The train is taking a short break')}</h2>
        <ProgressRail run={run} />
        <dl className="nt-pause-stats">
          <div><dt><Glyph name="heart" size={15} /><span>{L('체력', 'HP')}</span></dt><dd>{run.hp}<small>/{run.maxHp}</small></dd></div>
          <div><dt><Glyph name="coin" size={15} /><span>{L('골드', 'Gold')}</span></dt><dd>{run.gold}</dd></div>
          <div><dt><Glyph name="deck" size={15} /><span>{L('덱', 'Deck')}</span></dt><dd>{run.deck.length}{L('장', '') && <small>{L('장', '')}</small>}</dd></div>
          <div><dt><Glyph name="bag" size={15} /><span>{L('간식', 'Snacks')}</span></dt><dd>{run.snacks.length}<small>/{SNACK_SLOTS}</small></dd></div>
        </dl>
      </header>

      <div className="nt-pause-body">
        <button type="button" className="nt-resume" onClick={onResume} autoFocus>
          <Glyph name="play" size={18} /><span>{L('계속 달리기', 'Keep going')}</span><kbd>Esc</kbd>
        </button>

        <section className="nt-pause-section" aria-labelledby="nt-pause-sound">
          <h3 id="nt-pause-sound">{L('소리', 'Sound')}</h3>
          <SwitchRow glyph={sound.sfx ? 'sound' : 'mute'} label={L('효과음', 'Effects')} note={L('카드·전투·보상 소리', 'Cards, battles and rewards')} checked={sound.sfx} onChange={onToggleSfx} />
          <SwitchRow glyph="locomotive" label={L('주행음', 'Train')} note={L('레일 위 덜컹 소리', 'Clacking on the rails')} checked={sound.ambient} onChange={onToggleAmbient} />
        </section>

        <nav className="nt-pause-section" aria-label={L('더 보기', 'More')}>
          <button type="button" className="nt-pause-link" onClick={onHelp}><Glyph name="book" size={20} /><span>{L('게임 방법', 'How to play')}</span><Glyph name="arrow" size={16} /></button>
          {run.phase !== 'map' && <button type="button" className="nt-pause-link" onClick={onMap}><Glyph name="route" size={20} /><span>{L('노선도 보기', 'See the route map')}</span><Glyph name="arrow" size={16} /></button>}
          <button type="button" className="nt-pause-link" onClick={onRelics}><Glyph name="lantern" size={20} /><span>{L(`유물 ${run.relics.length}개`, `Relics: ${run.relics.length}`)}</span><Glyph name="arrow" size={16} /></button>
        </nav>
      </div>

      <footer className="nt-pause-foot">
        <p><Glyph name="check" size={14} />{L('진행은 자동으로 저장돼요. 나가도 이어서 탈 수 있어요.', 'Your progress is saved automatically. You can leave and come back.')}</p>
        <div>
          <button type="button" className="nt-pause-leave" onClick={onTitle}>{L('시작 화면으로', 'Title screen')}</button>
          <button type="button" className="nt-pause-leave" onClick={onExit}><Glyph name="exit" size={15} />{L('게임 목록으로', 'All games')}</button>
        </div>
      </footer>
    </Modal>
  );
}
