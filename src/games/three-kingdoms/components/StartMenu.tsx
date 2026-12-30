import { L } from '../../../shared/lang';
import { ConfirmDialog } from '../../../shared/kit/ConfirmDialog';
import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, MapTrifoldIcon } from '@phosphor-icons/react';
import { FACTION_BLURBS, PLAYABLE_FACTIONS } from '../game/scenario';
import { dateLabel, SCENARIO_START } from '../game/constants';
import { readSave } from '../game/save';
import { OFFICER_COUNT } from '../game/officers';
import { createGameState, citiesOf } from '../game/state';
import { OfficerPortrait } from './OfficerPortrait';
import { CampaignAtlas } from './CampaignAtlas';
import type { FactionId } from '../game/types';
interface Props { onStart: (factionId: FactionId) => void; onResume: () => void; onExit: () => void }
const DIFFICULTY: Record<FactionId, string> = { caocao: L('입문 추천', 'Good first pick'), liubei: L('매우 어려움', 'Very hard'), lubu: L('어려움', 'Hard'), yuanshao: L('보통', 'Normal'), yuanshu: L('보통', 'Normal'), liubiao: L('보통', 'Normal'), lijue: L('어려움', 'Hard') };
export function StartMenu({ onStart, onResume, onExit }: Props) {
  const [askReplace, setAskReplace] = useState(false);
  const [selected, setSelected] = useState<FactionId>('caocao');
  const state = useMemo(() => createGameState('caocao', 194), []);
  const save = useMemo(() => readSave(), []);
  const saved = save.status === 'valid' ? save.state : null;
  const downloadOriginal = () => {
    if (save.status !== 'invalid') return;
    const url = URL.createObjectURL(new Blob([save.raw], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'three-kingdoms-recovery.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const start = () => {
    if (save.status === 'invalid') setAskReplace(true);
    else onStart(selected);
  };
  const faction = state.factions[selected];
  const cities = citiesOf(state, selected);
  const officers = Object.values(state.officers).filter(o => o.faction === selected);
  const leader = state.officers[faction.leaderId];
  const generals = [...officers].sort((a,b) => Math.max(b.war,b.int,b.pol)-Math.max(a.war,a.int,a.pol)).filter(o => o.id !== leader?.id).slice(0,5);
  const total = (field: 'troops' | 'gold' | 'food') => cities.reduce((sum,c) => sum+c[field],0).toLocaleString();
  return <main className="tk-start tk-pk-menu" style={{ '--faction-color': faction.color } as CSSProperties}>
    <div className="tk-menu-art" aria-hidden="true"/>
    <header className="tk-titlebar"><span className="tk-wordmark">三國志 <b>{L('패업', 'Conquest')}</b><small>PK</small></span><button onClick={onExit}><ArrowLeftIcon size={16} aria-hidden="true"/>{L('게임 목록', 'Games')}</button></header>
    <div className="tk-start-layout">
      <section className="tk-title-scene"><div className="tk-title-lockup"><p>{L(`${SCENARIO_START.year}년 6월, 중원 쟁패`, `June ${SCENARIO_START.year}, the Central Plains`)}</p><h1>三國志<span>{L('패업', 'Conquest')} <small>PK</small></span></h1><p className="tk-title-description">{L('성을 다스리고, 인재를 모으고.', 'Rule cities, gather talent.')}<br/>{L('갈라진 천하를 당신의 깃발 아래.', 'Bring a divided land under your banner.')}</p></div>
        <div className="tk-scenario-dossier"><div><h2>{L('중원 쟁패', 'Struggle for the Central Plains')}</h2><span>{L('가상 시나리오', 'What-if scenario')}</span></div><p>{L('조조와 여포가 연주를 놓고 맞선다.', 'Cao Cao and Lu Bu face off over Yan Province.')}<br/>{L('황하 너머 원소의 군세가 움직이기 시작했다.', 'Beyond the Yellow River, Yuan Shao’s army begins to move.')}</p><div className="tk-scenario-facts"><span><b>12</b> {L('도시', 'cities')}</span><span><b>7</b> {L('세력', 'powers')}</span><span><b>{OFFICER_COUNT}</b> {L('무장', 'officers')}</span></div><details className="tk-scenario-atlas"><summary><MapTrifoldIcon size={18} aria-hidden="true"/>{L('세력 지도 펼치기', 'Open the map of powers')}</summary><CampaignAtlas state={state} selectedFaction={selected} onFaction={setSelected}/></details></div>
      </section>
      <section className="tk-faction-setup" aria-label={L('세력 선택', 'Choose a power')}><div className="tk-section-heading"><h2>{L('천하를 이끌 군주', 'Your lord')}</h2><p>{L('당신의 첫 깃발을 선택하세요.', 'Choose the banner you will raise.')}</p></div>
        <div className="tk-faction-list">{PLAYABLE_FACTIONS.map(id => { const lord = state.officers[state.factions[id].leaderId]; return <button key={id} aria-pressed={selected===id} onClick={()=>setSelected(id)}>{lord && <OfficerPortrait officer={lord} state={state} size={42}/>}<span><strong>{state.factions[id].name}</strong><small>{DIFFICULTY[id]}</small></span>{selected===id && <CheckIcon className="tk-choice-mark" size={16} aria-hidden="true"/>}</button>; })}</div>
        <div className="tk-lord-summary" aria-live="polite"><div className="tk-lord-heading">{leader&&<OfficerPortrait officer={leader} state={state} size={80}/>}<div><small>{DIFFICULTY[selected]}</small><h3>{faction.name} <span>{faction.hanja}</span></h3><p>{L(`${cities.map(c=>c.name).join(' · ')}의 군주`, `Lord of ${cities.map(c=>c.name).join(' · ')}`)}</p></div></div><p className="tk-faction-blurb">{FACTION_BLURBS[selected]}</p><dl className="tk-start-resources"><div><dt>{L('병력', 'Troops')}</dt><dd>{total('troops')}</dd></div><div><dt>{L('금', 'Gold')}</dt><dd>{total('gold')}</dd></div><div><dt>{L('병량', 'Food')}</dt><dd>{total('food')}</dd></div></dl><div className="tk-start-generals"><span>{L('주요 무장', 'Main officers')} <small>{L(`전체 ${officers.length}명`, `${officers.length} in all`)}</small></span><div>{generals.map(o=><div key={o.id}><OfficerPortrait officer={o} state={state} size={40}/><span>{o.name}</span></div>)}</div></div></div>
        {save.status === 'invalid' && <section role="alert" style={{ padding: 16, margin: '16px 0', border: '1px solid #d4b678', lineHeight: 1.7 }}><h3>{L('저장된 국면을 읽지 못했어요', 'We couldn’t read your saved campaign')}</h3><p>{L('기존 기록은 그대로 보관 중입니다. 원본을 내려받아 보관하거나 새 국면을 시작할 수 있습니다.', 'Your old record is still kept as it was. You can download the original or start a new campaign.')}</p><button type="button" onClick={downloadOriginal} style={{ minHeight: 44, padding: '8px 12px' }}>{L('기존 기록 원본 내려받기', 'Download the original record')}</button></section>}
        <button className="tk-campaign-start" onClick={start}><span>{L(`${faction.name}로 천하에 나서다`, `Set out as ${faction.name}`)}</span><ArrowRightIcon size={20} aria-hidden="true"/></button>
        {saved&&<button className="tk-resume" onClick={onResume}><strong>{L('저장된 국면 이어하기', 'Continue your campaign')}</strong><span>{saved.factions[saved.playerFactionId]?.name} · {dateLabel(saved.year, saved.month)}</span></button>}
        <p className="tk-start-note">{L('10일마다 내정과 전장이 함께 움직입니다.', 'Cities and battles move together every 10 days.')}<br/>{L('장수·신장수 편집은 게임 내 PK 메뉴에서 이용하세요.', 'Edit or add officers from the PK menu in the game.')}</p>
      </section>
    </div>
    {askReplace && <ConfirmDialog className="tk-confirm" title={L('새 국면을 시작할까요?', 'Start a new campaign?')} body={L('새 국면을 저장하면 기존 기록이 바뀝니다. 필요한 원본을 먼저 내려받으세요.', 'Saving a new campaign replaces the old record. Download the original first if you need it.')} confirmLabel={L('새 국면 시작', 'Start a new one')} onConfirm={() => onStart(selected)} onCancel={() => setAskReplace(false)}/>}
  </main>;
}
