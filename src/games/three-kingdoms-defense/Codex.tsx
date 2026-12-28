import { L } from '../../shared/lang';
// 삼국 진형 디펜스 장수 도감. 처음 열 때 받아 온다(판 화면이 lazy로 부른다).
import { useId, useState, type CSSProperties } from 'react';
import { XIcon } from '@phosphor-icons/react/dist/icons/X';
import { useMeta } from '../../platform/meta/store';
import { GameDialog } from '../../shared/kit/GameDialog';
import {
  ALL_FACTIONS, AWAKEN, AWAKEN_ATK, BIOS, describeSkill, EVENTS, FACTIONS, GRADES, keyStatOf, lookStar, ROLES, skillOf, skillTrigger, describeTrigger, ULT_GRADE, ULTIMATES, UNIT_BY_ID, UNITS,
  unitColor, type Faction,
} from './data';
import { statsOf } from './engine';
import { GAME_ID, SEAL, collectKey, CounterLine, GradeTag, Hero, Portrait, Seal, rangeText } from './hudParts';

/**
 * 장수 도감: 고금의 장수 전원. 세력으로 거르고, 고른 장수의 전신상과 등급,
 * 소개·능력치·스킬·특급 스킬·각성 무기·함께 일으키는 사건을 보여 준다. 수치는 버프 없는 값.
 */
export function Codex({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [faction, setFaction] = useState<Faction | 'all'>('all');
  const [id, setId] = useState(UNITS[0].id);
  const list = faction === 'all' ? UNITS : UNITS.filter(u => u.faction === faction);
  const def = UNIT_BY_ID[id];
  const faction0 = def.faction!;
  const st = statsOf(def);
  const sk = skillOf(id), ult = ULTIMATES[id], aw = AWAKEN[id];
  const events = EVENTS.filter(e => e.members.includes(id));
  // 얻어 본 유닛(판에 세우거나 병영에 둔 적이 있는 유닛). 못 얻은 유닛도 내용은 다 보여 준다(무엇을 노릴지 알 수 있게).
  const progress = useMeta().games[GAME_ID]?.progress;
  const has = (unit: string) => progress?.[collectKey(unit)] === 1;
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="td-codex">
      <div className="td-codex-head">
        <h2 id={titleId} className="kit-title">{L('장수 도감', 'Officer Codex')} <small>{L('수집', 'Collected')} {UNITS.filter(u => has(u.id)).length}/{UNITS.length}</small></h2>
        <button type="button" className="td-icon" onClick={onClose} aria-label={L('도감 닫기', 'Close codex')}><XIcon size={18} weight="bold" /></button>
      </div>
      <div className="td-codex-factions" role="group" aria-label={L('세력으로 거르기', 'Filter by faction')}>
        <button type="button" aria-pressed={faction === 'all'} onClick={() => setFaction('all')}>{L('전체', 'All')}</button>
        {ALL_FACTIONS.map(f => (
          <button key={f} type="button" aria-pressed={faction === f} onClick={() => { setFaction(f); if (UNIT_BY_ID[id].faction !== f) setId(UNITS.find(u => u.faction === f)!.id); }}>
            <Seal k={f} />{FACTIONS[f].name}
          </button>
        ))}
      </div>
      <div className="td-codex-body">
        <ul className="td-codex-list" aria-label={L('장수', 'Officers')}>
          {list.map(u => (
            <li key={u.id}>
              <button type="button" aria-pressed={u.id === id} data-missing={!has(u.id) || undefined} onClick={() => setId(u.id)} style={{ '--td-faction': unitColor(u.id), '--td-grade': GRADES[u.grade].color } as CSSProperties}>
                <Portrait id={u.id} star={lookStar(u.grade)} className="td-codex-face" />
                <span>{u.name}</span>
                <small>{GRADES[u.grade].name}</small>
              </button>
            </li>
          ))}
        </ul>
        <article className="td-codex-detail" style={{ '--td-faction': unitColor(id) } as CSSProperties} aria-labelledby={`${titleId}-name`}>
          <div className="td-codex-stage">
            <Hero id={id} star={lookStar(def.grade)} className="td-codex-figure" />
          </div>
          <div className="td-codex-info">
            <h3 id={`${titleId}-name`} className="td-codex-name">{def.name}<GradeTag grade={def.grade} />{!has(id) && <small className="td-codex-missing">{L('아직 못 얻음', 'Not yet owned')}</small>}</h3>
            <p className="td-tip-bio"><b>{BIOS[id][0]}</b> {BIOS[id][1]}</p>
            <p className="td-tip-tags"><Seal k={faction0} />{FACTIONS[faction0].name}<Seal k={def.role} />{ROLES[def.role].name}</p>
            <p className="td-tip-attrs"><span data-key={keyStatOf(def.role) === 'might' || undefined}>{L('무력', 'Might')} <b>{def.might}</b></span><span data-key={keyStatOf(def.role) === 'wit' || undefined}>{L('지력', 'Intellect')} <b>{def.wit}</b></span></p>
            <CounterLine role={def.role} />
            <dl className="td-tip-stats">
              <div><dt>{L('공격력', 'Attack')}</dt><dd>{Math.round(st.power)}</dd></div>
              <div><dt>{L('한 대 피해', 'Per hit')}</dt><dd>{Math.round(st.dmg)}</dd></div>
              <div><dt>{L('공격 간격', 'Interval')}</dt><dd>{st.interval.toFixed(2)}{L('초', ' s')}</dd></div>
              <div><dt>{L('사거리', 'Range')}</dt><dd>{rangeText(def.role, st.range)}</dd></div>
            </dl>
            <div className="td-tip-skill">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{describeTrigger(skillTrigger(id))}</small></p>
              <p className="td-tip-skill-text">{describeSkill(sk)}</p>
              <p className="td-tip-lore">{L(`「${sk.lore}」`, `“${sk.lore}”`)}</p>
            </div>
            <div className="td-tip-skill td-tip-ult" data-on={def.grade >= ULT_GRADE || undefined}>
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>{def.grade >= ULT_GRADE ? L('특급', 'Top-tier') : L('각성하면 특급', 'Top-tier once awakened')} · {describeTrigger({ kind: 'cd', cd: ult.cd })}</small></p>
              <p className="td-tip-skill-text">{describeSkill(ult)}</p>
            </div>
            <div className="td-tip-skill td-codex-awaken">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{aw.hanja}</span><b>{aw.weapon}</b><small>{L('각성 무기', 'Awakened weapon')}</small></p>
              <p className="td-tip-skill-text">{L(`공격력 +${Math.round(AWAKEN_ATK[def.grade] * 100)}%, 「${sk.name}」 강화: ${describeSkill(skillOf(id, true))}`, `Attack +${Math.round(AWAKEN_ATK[def.grade] * 100)}%, stronger “${sk.name}”: ${describeSkill(skillOf(id, true))}`)}</p>
              <p className="td-tip-lore">{L(`「${aw.lore}」`, `“${aw.lore}”`)}</p>
            </div>
            <section className="td-codex-events">
              <h4>{L('함께 일으키는 연의 사건', 'Romance events they join')}</h4>
              {events.length === 0 ? <p className="td-empty">{L('이 장수가 끼는 사건은 없어요. 세력 시너지로 힘을 받아요.', 'This officer joins no event. Faction synergy is what makes them stronger.')}</p> : (
                <ul>{events.map(e => (
                  <li key={e.id} className="td-row td-event" data-risky={e.risky || undefined}>
                    <Seal k={e.risky ? 'risky' : 'event'} glyph={SEAL[e.id]} />
                    <span><b>{e.name}</b><em>{e.members.map(m => UNIT_BY_ID[m].name).join(' · ')}: {e.text}</em></span>
                  </li>
                ))}</ul>
              )}
            </section>
          </div>
        </article>
      </div>
    </GameDialog>
  );
}
