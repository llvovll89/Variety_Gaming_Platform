import { L } from '../../../shared/lang';
import { useConfirm } from '../../../shared/kit/ConfirmDialog';
import { useState } from "react";
import { activeTroop, type DemoAction, type DemoState } from "../lib/demoGame";
import { FORMATIONS, UNITS } from "../lib/tactics";
import { busyHeroIds } from "../lib/campaign";
export default function FormationPresets({ state, act }: { state: DemoState; act: (action: DemoAction) => DemoState | undefined }) {
  const confirm = useConfirm();
  const [names, setNames] = useState(() => state.presets.map((preset, i) => preset?.name ?? [L('돌격 부대', 'Charge squad'), L('방어 부대', 'Defense squad'), L('계략 부대', 'Scheme squad')][i]));
  return <details className="formation-presets"><summary>{L('편성 프리셋 · 장수·병종·진형 조합 저장', 'Presets · save officers, troop type and formation')}</summary><p className="muted small">{L('현재 선택한 부대에 적용합니다. 병력 수는 저장하지 않으며 초과 병력은 예비군으로 돌려보냅니다. 다른 부대·파견 중인 장수는 가져올 수 없습니다.', 'Applies to the squad you have selected. Troop numbers are not saved, and extra troops go back to the reserves. Officers in another squad or on a mission can’t be used.')}</p><div className="preset-grid">{state.presets.map((preset, i) => {
    const missing = preset?.heroIds.some(id => id && !state.heroes.some(h => h.id === id));
    const blocked = preset?.heroIds.some(id => id && (busyHeroIds(state).includes(id) || state.troops.some((t, ti) => ti !== state.activeTroop && t.heroIds.includes(id))));
    return <article key={i}>
      <label>
        {L('프리셋', 'Preset')} {i + 1}
        <input maxLength={16} value={names[i]} onChange={e => setNames(prev => prev.map((name, index) => index === i ? e.target.value : name))} />
      </label>
      {preset
        ? <>
          <strong>{preset.name}</strong>
          <p>{preset.heroIds.map(id => id ? state.heroes.find(h => h.id === id)?.name ?? L('미보유 장수', 'Not owned') : L('미배치', 'Empty')).join(" / ")}</p>
          <small>{UNITS[preset.unit].name} · {FORMATIONS[preset.formation].name}</small>
        </>
        : <p className="muted small">{L('저장한 편성이 없습니다.', 'Nothing saved here.')}</p>}
      <div>
        <button
          className="outline-button"
          disabled={!activeTroop(state).heroIds[0] || !names[i].trim()}
          onClick={async () => {
            if (preset && !await confirm({
              title: L(`'${preset.name}' 프리셋을 덮어쓸까요?`, `Overwrite the preset “${preset.name}”?`),
              body: L('저장된 편성이 현재 편성으로 바뀝니다.', 'The current squad takes the place of the saved one.'),
              confirmLabel: L('덮어쓰기', 'Overwrite')
            })) return;
            act({ type: "savePreset", slot: i, name: names[i] });
          }}
        >
          {preset ? L('현재 편성으로 덮어쓰기', 'Overwrite with current') : L('현재 편성 저장', 'Save current')}
        </button>
        <button className="seal-button" disabled={!preset || missing || blocked} onClick={() => act({ type: "loadPreset", slot: i })}>
          {missing ? L('미보유 장수 포함', 'Officer missing') : blocked ? L('다른 임무에서 사용 중', 'Officer busy') : L('편성 적용', 'Apply')}
        </button>
      </div>
    </article>;
  })}</div></details>;
}
