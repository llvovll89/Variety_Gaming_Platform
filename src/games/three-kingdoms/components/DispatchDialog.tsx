import { L } from '../../../shared/lang';
import { useMemo, useState } from "react";
import { HANJA_FONT, UNIT_TYPES } from "../game/constants";
import { UI_PALETTE as PALETTE } from '../game/uiPalette';
import { dispatchCost, validateDispatch } from "../game/commands";
import { officersInCity } from "../game/state";
import { OfficerPortrait } from "./OfficerPortrait";
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { GameEngine } from "../game/engine";
import type { City, GameState, OfficerId, UnitType } from "../game/types";

interface Props {
  engine: GameEngine;
  state: GameState;
  city: City;
  onClose: () => void;
}

const TYPES: UnitType[] = ["spear", "cavalry", "archer"];

/** 출진 editor. Shows the bill before it is paid, so nothing is a surprise. */
export function DispatchDialog({ engine, state, city, onClose }: Props) {
  const dialogRef = useDialogFocus(onClose);
  const roster = officersInCity(state, city.id).filter((o) => o.duty === "idle");
  const [picked, setPicked] = useState<OfficerId[]>(() => roster.slice(0, 1).map((o) => o.id));
  const [type, setType] = useState<UnitType>("spear");
  const [troops, setTroops] = useState(() => Math.min(5000, Math.max(1000, Math.round(city.troops / 2))));
  const [problem, setProblem] = useState<string | null>(null);

  const cost = useMemo(() => dispatchCost(troops), [troops]);
  const check = useMemo(
    () => validateDispatch(state, { cityId: city.id, officerIds: picked, type, troops }),
    [state, city.id, picked, type, troops],
  );

  const maxTroops = Math.max(1000, city.troops);

  const toggle = (id: OfficerId): void => {
    setProblem(null);
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id],
    );
  };

  const send = (): void => {
    const result = engine.sendOut({ cityId: city.id, officerIds: picked, type, troops });
    if (result.ok) onClose();
    else setProblem(result.reason ?? L('출진할 수 없습니다.', 'The unit can’t march.'));
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={L('출진 편성', 'Form a unit')}
      className="tk-dispatch fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ background: "rgba(24,24,24,0.45)" }}
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border p-4 sm:rounded-2xl"
        style={{ background: PALETTE.paper, borderColor: PALETTE.inkSoft, color: PALETTE.ink }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1 text-base font-bold" style={{ fontFamily: HANJA_FONT }}>
          {L(`${city.name} 출진`, `March from ${city.name}`)}
        </h2>
        <p className="mb-3 text-[11px] opacity-60">
          {L(`출진한 부대는 이동력 절반으로 나갑니다. 병량 ${dispatchCost(1000).food}씩 1,000명당 들고 갑니다.`, `A new unit starts with half its movement. It carries ${dispatchCost(1000).food} food per 1,000 troops.`)}
        </p>

        <p className="mb-1 text-[11px] opacity-60">{L('대장과 부장 (최대 3명, 첫 번째가 대장)', 'Commander and deputies (up to 3, the first is the commander)')}</p>
        <div className="tk-dispatch-roster mb-3 flex flex-wrap gap-1.5">
          {roster.map((o) => {
            const on = picked.includes(o.id);
            const rank = picked.indexOf(o.id);
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => toggle(o.id)}
                aria-pressed={on}
                className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs"
                style={{
                  borderColor: on ? PALETTE.seal : PALETTE.inkSoft,
                  background: on ? "rgba(24,24,24,0.12)" : "transparent",
                }}
              >
                <OfficerPortrait officer={o} state={state} size={30} />
                <span className="font-semibold">{o.name}</span>
                {rank === 0 && <span className="text-[10px]" style={{ color: PALETTE.seal }}>{L('대장', 'Chief')}</span>}
                <span className="text-[10px] tabular-nums opacity-60">
                  {L('통', 'LD ')}{o.lead} {L('무', 'WR ')}{o.war} {L('지', 'IN ')}{o.int}
                </span>
              </button>
            );
          })}
          {roster.length === 0 && <span className="text-xs opacity-60">{L('출진할 무장이 없습니다.', 'No officers are free to march.')}</span>}
        </div>

        <p className="mb-1 text-[11px] opacity-60">{L('병종', 'Troop type')}</p>
        <div className="mb-3 grid grid-cols-3 gap-1.5">
          {TYPES.map((t) => {
            const spec = UNIT_TYPES[t];
            const on = type === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={on}
                className="flex flex-col items-center rounded-lg border px-2 py-1.5 text-xs"
                style={{
                  borderColor: on ? PALETTE.seal : PALETTE.inkSoft,
                  background: on ? "rgba(24,24,24,0.12)" : "transparent",
                }}
              >
                <span className="text-base font-bold" style={{ fontFamily: HANJA_FONT }}>{spec.hanja}</span>
                <span className="font-semibold">{spec.label}</span>
                <span className="text-[10px] opacity-60">
                  {L('이동', 'Move')} {spec.moves} · {L('사거리', 'Range')} {spec.range}
                </span>
              </button>
            );
          })}
        </div>

        <label className="mb-1 flex items-center justify-between text-[11px] opacity-60">
          <span>{L('병력', 'Troops')}</span>
          <span className="tabular-nums" style={{ transition: "none" }}>
            {troops.toLocaleString()} / {city.troops.toLocaleString()}
          </span>
        </label>
        <input
          type="range"
          min={1000}
          max={maxTroops}
          step={500}
          value={Math.min(troops, maxTroops)}
          onChange={(e) => setTroops(Number(e.target.value))}
          className="mb-3 w-full"
          aria-label={L('출진 병력', 'Troops to march')}
        />

        <p className="mb-3 text-xs tabular-nums" style={{ transition: "none" }}>
          {L('비용', 'Cost')} <span className="font-semibold">{L(`${cost.gold.toLocaleString()}금`, `${cost.gold.toLocaleString()} gold`)}</span>
          {" · "}
          <span className="font-semibold">{L('병량', 'Food')} {cost.food.toLocaleString()}</span>
          <span className="opacity-55">
            {" "}{L(`(보유 ${city.gold.toLocaleString()}금 / ${city.food.toLocaleString()})`, `(have ${city.gold.toLocaleString()} / ${city.food.toLocaleString()})`)}
          </span>
        </p>

        {(problem || !check.ok) && (
          <p className="mb-2 text-xs" style={{ color: PALETTE.seal }}>{problem ?? check.reason}</p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={send}
            disabled={!check.ok}
            className="tk-primary flex-1 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40"
            style={{ background: PALETTE.seal }}
          >
            {L('출진', 'March')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm"
            style={{ borderColor: PALETTE.inkSoft }}
          >
            {L('취소', 'Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
