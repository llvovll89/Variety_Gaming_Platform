import { L } from '../../../shared/lang';
import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/engine';
import type { Officer } from '../game/types';
import { OfficerPortrait } from './OfficerPortrait';
import { officerStatInput } from '../game/editor';

const STATS = [['lead', L('통솔', 'Lead')], ['war', L('무력', 'War')], ['int', L('지력', 'Int')], ['pol', L('정치', 'Pol')], ['cha', L('매력', 'Cha')]] as const;

export function OfficerEditor({ engine, onClose }: { engine: GameEngine; onClose: () => void }) {
  const state = engine.getState();
  const officers = Object.values(state.officers);
  const [query, setQuery] = useState('');
  const [faction, setFaction] = useState('all');
  const [draft, setDraft] = useState<Officer>(() => structuredClone(officers.find(o => o.faction === state.playerFactionId) ?? officers[0]));
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      modal?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  const guard = (action: () => void) => { if (dirty) setDiscard(() => action); else action(); };
  const change = (patch: Partial<Officer>) => { setDraft(d => ({ ...d, ...patch })); setDirty(true); setMessage(''); };
  const choose = (o: Officer) => guard(() => { setDraft(structuredClone(o)); setCreating(false); setDirty(false); setMessage(''); });
  const create = () => guard(() => {
    const city = Object.values(state.cities).find(c => c.faction === state.playerFactionId)!;
    setDraft({ id: `custom-${crypto.randomUUID()}`, name: L('신장수', 'New officer'), hanja: '', lead: 70, war: 70, int: 70, pol: 70, cha: 70, cityId: city.id, faction: city.faction, duty: 'idle', unitId: null, tactics: [] });
    setCreating(true); setDirty(true); setMessage('');
  });
  const save = () => {
    const result = engine.updateOfficer(draft, creating);
    setMessage(result.ok ? L('저장했습니다. 현재 국면의 장수 정보에 반영되었습니다.', 'Saved. The officer is updated in this campaign.') : result.reason ?? L('저장 실패', 'Could not save'));
    if (result.ok) { setCreating(false); setDirty(false); setDraft(structuredClone(state.officers[draft.id])); }
  };
  return <dialog className="tk-editor" ref={dialog} aria-label={L('PK 장수 편집', 'PK officer editor')} onCancel={e => { e.preventDefault(); guard(onClose); }}>
    <header><div><small>POWER UP KIT</small><h2>{L('장수 편집', 'Officer editor')}</h2><p>{L('초상을 확인하고 현재 국면의 능력과 배치를 변경합니다.', 'See portraits and change stats and posts in this campaign.')}</p></div><button onClick={() => guard(onClose)} aria-label={L('장수 편집 닫기', 'Close officer editor')}>{L('닫기', 'Close')}</button></header>
    <div className="tk-editor-body">
      <aside className="tk-officer-list">
        <button className="tk-primary" onClick={create}>{L('＋ 신장수 등록', '＋ New officer')}</button>
        <input aria-label={L('장수 검색', 'Search officers')} placeholder={L('장수 이름 검색', 'Search by name')} value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label={L('세력 필터', 'Filter by power')} value={faction} onChange={e => setFaction(e.target.value)}><option value="all">{L('전체 세력', 'All powers')}</option>{Object.values(state.factions).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <p className="tk-roster-count">{L(`등록 장수 ${officers.length}명`, `${officers.length} officers`)}</p>
        <div className="tk-roster-scroll">{officers.filter(o => (faction === 'all' || o.faction === faction) && (o.name + o.hanja).toLowerCase().includes(query.trim().toLowerCase())).map(o => <button key={o.id} aria-pressed={draft.id === o.id} onClick={() => choose(o)}><OfficerPortrait officer={o} state={state} size={36}/><span><strong>{o.name}</strong><small>{state.factions[o.faction ?? '']?.name ?? L('재야', 'Unaffiliated')} · {state.cities[o.cityId]?.name}</small></span></button>)}</div>
      </aside>
      <section className="tk-portrait-column"><OfficerPortrait officer={draft} state={state} size={240}/><h3>{draft.name} <small>{draft.hanja}</small></h3><p>{state.cities[draft.cityId]?.name} · {creating ? L('신장수', 'New officer') : L('등록 장수', 'Officer')}</p><div className="tk-portrait-stats">{STATS.map(([key,label])=><span key={key}><small>{label}</small><b>{draft[key]}</b></span>)}</div></section>
      <form className="tk-editor-fields" onSubmit={e => { e.preventDefault(); save(); }}>
        <h3>{L('장수 정보', 'Officer details')}</h3>
        <div className="tk-field-pair"><label>{L('이름', 'Name')}<input maxLength={16} value={draft.name} onChange={e => change({ name: e.target.value })} /></label><label>{L('한자', 'Chinese')}<input maxLength={16} value={draft.hanja} onChange={e => change({ hanja: e.target.value })} /></label></div>
        <label>{L('배치 도시 · 소속 세력', 'City · power')}<select disabled={!creating && draft.duty !== 'idle'} value={draft.cityId} onChange={e => change({ cityId: e.target.value })}>{Object.values(state.cities).filter(c => c.faction).map(c => <option key={c.id} value={c.id}>{c.name} · {state.factions[c.faction!].name}</option>)}</select></label>
        {draft.duty !== 'idle' && <p className="tk-muted">{L('임무 중인 장수는 배치를 변경할 수 없습니다.', 'Officers on duty can’t be moved.')}</p>}
        <div className="tk-stat-inputs">{STATS.map(([key, name]) => <label key={key}>{name}<input type="number" inputMode="numeric" min={1} max={100} step={1} required value={draft[key]} onKeyDown={e => { if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault(); }} onChange={e => change({ [key]: officerStatInput(e.target.value) })} /></label>)}</div>
        <small>{L('능력치는 1~100의 정수로 입력하세요.', 'Enter stats as whole numbers from 1 to 100.')}</small>
        <p role="status">{message || (dirty ? L('변경 사항을 저장하면 적용됩니다.', 'Save to apply your changes.') : L('능력치에 따라 사용 가능한 전법도 갱신됩니다.', 'Tactics also change with stats.'))}</p>
        <button className="tk-primary" type="submit" disabled={!dirty}>{L('변경 사항 저장', 'Save changes')}</button>
      </form>
    </div>
    {discard && <div className="tk-discard" role="alert"><span>{L('저장하지 않은 변경 사항을 버리시겠습니까?', 'Discard your unsaved changes?')}</span><button onClick={() => setDiscard(null)}>{L('편집 계속', 'Keep editing')}</button><button onClick={() => { discard(); setDiscard(null); }}>{L('변경 버리기', 'Discard')}</button></div>}
  </dialog>;
}
