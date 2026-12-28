import { L } from '../../../shared/lang';
import { useEffect, useState } from "react";
import { citiesOf } from "../game/state";
import type { FactionId, GameState } from "../game/types";

interface Props {
  state: GameState;
  factionId: FactionId;
  /** The turn the campaign started on, so the three steps count from there. */
  startTurn: number;
  turn: number;
  onClose: () => void;
  /** Hidden (not unmounted) while 조작 안내 is open, so finished steps stay checked. */
  hidden?: boolean;
}

/**
 * The first three turns of a new campaign, one thing to learn each: a city order, an army in the
 * field, and passing ten days. A step stays checked once done, even after the order has run.
 */
export function FirstTurns({ state, factionId, startTurn, turn, onClose, hidden }: Props) {
  const mine = new Set(citiesOf(state, factionId).map(c => c.id));
  const ordered = state.internalOrders.some(o => mine.has(o.cityId));
  const marching = Object.values(state.units).some(u => u.faction === factionId);
  const passed = turn > startTurn;
  const [done, setDone] = useState({ ordered: false, marching: false, passed: false });
  useEffect(() => {
    setDone(d => (ordered && !d.ordered) || (marching && !d.marching) || (passed && !d.passed)
      ? { ordered: d.ordered || ordered, marching: d.marching || marching, passed: d.passed || passed } : d);
  }, [ordered, marching, passed]);

  const steps = [
    { done: done.ordered, title: L('一 · 내정 명령', 'I · City orders'), text: L("목표는 12개 도시를 모두 차지하는 천하통일입니다. 먼저 '내 도시'에서 도시를 고르고, 내정 분류에서 담당 무장과 명령을 정하세요.", 'Your goal is to take all 12 cities and unite the land. First pick a city under My cities, then choose an officer and an order under Affairs.') },
    { done: done.marching, title: L('二 · 부대 출진', 'II · March'), text: L('군사 → 부대 편성·출진으로 부대를 내보내세요. 파란 칸으로 이동하고 붉은 적을 눌러 공격합니다.', 'Send out a unit with Military → Form and march. Move to a blue tile and press a red enemy to attack.') },
    { done: done.passed, title: L('三 · 10일 진행', 'III · Pass 10 days'), text: L("명령을 마쳤으면 위쪽의 '10일 진행'을 누르세요. 명령은 그때 실행됩니다.", 'When your orders are set, press Pass 10 days at the top. That is when they run.') },
  ];
  const current = steps.findIndex(s => !s.done);
  return (
    <section className="tk-help-panel tk-first-turns" aria-label={L('첫 세 순 안내', 'Guide to the first three turns')} hidden={hidden}>
      {steps.map((s, i) => (
        <div key={s.title} data-state={s.done ? "done" : i === current ? "current" : "todo"}>
          <b>{s.done ? "✓ " : ""}{s.title}{i === current && <small> {L('지금 할 일', 'Do this now')}</small>}</b>
          <p>{s.text}</p>
        </div>
      ))}
      <button onClick={onClose}>{current < 0 ? L('안내 마치기', 'Finish the guide') : L('안내 닫기', 'Close the guide')}</button>
    </section>
  );
}
