import { L } from '../../../../shared/lang';
import { troopSlots, type DemoAction, type DemoState } from "../../lib/demoGame";

/** 날짜와 숫자를 적는 지역. */
export const LOCALE = L('ko-KR', 'en-US');
export const number = (n: number) => Math.floor(n).toLocaleString(LOCALE);
const short = (n: number, unit: string) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 1 })}${unit}`;
export const resourceNumber = (n: number) => n < 1e4 ? number(n)
  : L(n >= 1e8 ? short(n / 1e8, "억") : short(n / 1e4, "만"), n >= 1e9 ? short(n / 1e9, "B") : n >= 1e6 ? short(n / 1e6, "M") : short(n / 1e3, "K"));

export const menus = [
  { id: "domain", name: L('영지', 'Domain'), symbol: "城", caption: L('지휘소 · 내정', 'Affairs') },
  { id: "roster", name: L('장수 명부', 'Officers'), symbol: "將", caption: L('능력 · 특수능력', 'Stats · Skills') },
  { id: "formation", name: L('부대 편성', 'Squads'), symbol: "軍", caption: L('출정 준비', 'Line-up') },
  { id: "sortie", name: L('출정', 'Sortie'), symbol: "戰", caption: L('토벌 · 전투 보고', 'Battles · Reports') },
  { id: "council", name: L('군정', 'Council'), symbol: "策", caption: L('연구 · 파견 · 공적', 'Research · Feats') },
  { id: "recruit", name: L('모집관', 'Recruit'), symbol: "招", caption: L('장수 초빙 · 도감', 'Invite · Album') },
] as const;
export type Tab = typeof menus[number]["id"];

/** 모든 탭이 받는 공통 값: 현재 상태와 행동 실행기. */
export type TabProps = { state: DemoState; act: (action: DemoAction) => DemoState | undefined };

export function TroopTabs({ state, act }: TabProps) {
  const slots = troopSlots(state);
  return <div className="troop-tabs" role="group" aria-label={L('부대 선택', 'Choose a squad')}>
    {state.troops.map((t, i) => (
      <button key={t.id} aria-pressed={i === state.activeTroop} className={i === state.activeTroop ? "is-active" : ""}
        disabled={i >= slots} onClick={() => act({ type: "selectTroop", index: i })}>
        {t.name}
        <small>{i >= slots ? L(`정방 Lv.${i * 10} 해금`, `Town Hall Lv.${i * 10}`) : L(`${number(t.currentTroops)}명`, `${number(t.currentTroops)} troops`)}</small>
      </button>
    ))}
  </div>;
}
