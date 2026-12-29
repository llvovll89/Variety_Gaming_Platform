import { L } from '../../../shared/lang';
import type { BattleTroop } from "../lib/battleEngine";
import { planScheme, SCHEME_KEYS, SCHEMES, STANCES, type SchemeFit, type SchemeKey, type Stance } from "../lib/schemes";

const FIT_LABEL: Record<SchemeFit, string> = { good: L('잘 통함', 'Works well'), even: L('보통', 'Fair'), bad: L('읽힘', 'Seen through') };

/** 적의 움직임을 보고 계략을 하나 고른다. 색만으로 알리지 않게 통함·읽힘을 글자로 적는다. */
export default function SchemePicker({ troop, stance, value, onChange }: { troop: BattleTroop; stance: Stance; value: SchemeKey | undefined; onChange: (key: SchemeKey | undefined) => void }) {
  return <div className="scheme-picker">
    <p className="scheme-stance">{L('적의 움직임:', 'The enemy is')} <strong>{STANCES[stance].name}{L('', '.')}</strong> <span>{STANCES[stance].description}</span></p>
    <div className="scheme-options" role="group" aria-label={L('출정 계략 선택', 'Choose a scheme')}>
      <button type="button" aria-pressed={value === undefined} onClick={() => onChange(undefined)}><strong>{L('계략 없이', 'No scheme')}</strong><small>{L('이득도 위험도 없습니다', 'No gain, no risk')}</small></button>
      {SCHEME_KEYS.map(key => {
        const plan = planScheme(troop, key, stance), scheme = SCHEMES[key];
        return <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>
          <strong>{scheme.name} <em className={`scheme-fit fit-${plan.fit}`}>{FIT_LABEL[plan.fit]}</em></strong>
          <small>{scheme.statName} {Math.round(plan.stat)}</small><small>{plan.text}</small>
        </button>;
      })}
    </div>
  </div>;
}
/** 전투 보고에 남는 계략의 결과. */
export function SchemeResult({ scheme }: { scheme?: { key: SchemeKey; fit: SchemeFit } }) {
  if (!scheme) return null;
  return <span className={`scheme-result fit-${scheme.fit}`}>{SCHEMES[scheme.key].name} · {{ good: L('통했습니다', 'worked'), even: L('보통', 'fair'), bad: L('읽혔습니다', 'seen through') }[scheme.fit]}</span>;
}
