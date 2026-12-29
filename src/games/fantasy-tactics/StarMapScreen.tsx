import { L } from '../../shared/lang';
import { STAGES, type Battle } from './game';
import { EQUIPMENT, GEAR } from './equipment';
import { FINALE, FINALE_STARS, STAR_GEAR, TIER_NAMES, TIERS, TRIAL_RULES, firstClearXp } from './trials';
import { PartyPanel } from './PartyPanel';
import { GrowthPanel } from './GrowthPanel';
import './stars.css';

/** 별자리의 별 자리. 장 하나가 별 하나이고, 깬 단계만큼 커지고 밝아진다. */
const SKY = [[46, 92], [128, 42], [214, 84], [318, 38], [404, 90], [500, 46]];
const MAX_STARS = STAGES.length * TIERS.length;

export function StarMapScreen({ battle, locked, onGear, onUpdate, onStart, onTitle }: { battle: Battle; locked: boolean; onGear: () => void; onUpdate: () => void; onStart: (next: Battle | null) => void; onTitle: () => void }) {
  const total = battle.starTotal, open = total >= FINALE_STARS;
  return <section className="ft-stars" aria-label={L('별자리 지도', 'Star map')} inert={locked}>
    <div className="ft-camp-heading"><div><span>{L('엔딩 뒤 이야기 · 별자리 원정', 'After the ending · Star Trials')}</span><h1>{L('별자리 지도', 'Star Map')}</h1></div><b className="ft-star-total">★ {total} / {MAX_STARS}</b></div>
    <svg className="ft-star-sky" viewBox="0 0 546 130" aria-hidden="true">
      {Array.from({ length: 46 }, (_, i) => <circle key={i} cx={(i * 137) % 546} cy={(i * 53) % 130} r={i % 5 ? .7 : 1.2} fill="#8f9fc9" />)}
      {SKY.slice(1).map(([x, y], i) => <line key={i} x1={SKY[i][0]} y1={SKY[i][1]} x2={x} y2={y} className={battle.stars[i] && battle.stars[i + 1] ? 'is-lit' : ''} />)}
      {SKY.map(([x, y], i) => { const r = 5 + battle.stars[i] * 3; return <g key={i} className={battle.stars[i] ? 'is-lit' : ''}><path d={`M${x} ${y - r}L${x + r / 3} ${y - r / 3}L${x + r} ${y}L${x + r / 3} ${y + r / 3}L${x} ${y + r}L${x - r / 3} ${y + r / 3}L${x - r} ${y}L${x - r / 3} ${y - r / 3}Z`} /><text x={x} y={y + 27}>{i + 1}</text></g>; })}
    </svg>
    <p className="ft-star-intro">{L('지나온 전장에 다시 도전해 별을 모으세요. 레벨, 전직, 장비는 그대로이고 적은 원정대의 레벨에 맞춰 강해집니다.', 'Return to the battlefields you have crossed and gather stars. Levels, classes and gear stay with you, and enemies grow with your party’s level.')}</p>
    <div className="ft-star-layout">
      <div>
        <ol className="ft-star-chapters">{STAGES.map((stage, i) => <li key={i}>
          <h2><small>{L(`제${i + 1}장`, `Chapter ${i + 1}`)}</small> {stage.name}</h2>
          <p>{L('2단계부터: ', 'From tier 2: ')}{TRIAL_RULES[i].text}</p>
          <div className="ft-star-tiers">{TIERS.map(tier => {
            const won = battle.stars[i] >= tier, locked = tier > battle.stars[i] + 1;
            return <button key={tier} className={won ? 'is-won' : ''} disabled={locked} onClick={() => onStart(battle.startTrial(i, tier))} aria-label={L(`제${i + 1}장 ${tier}단계 ${TIER_NAMES[tier]}${won ? ', 별 획득' : locked ? ', 앞 단계를 먼저 깨세요' : ''}`, `Chapter ${i + 1}, tier ${tier} ${TIER_NAMES[tier]}${won ? ', star won' : locked ? ', clear the tier before it first' : ''}`)}>
              <b aria-hidden="true">{won ? '★' : '☆'}</b><span>{TIER_NAMES[tier]}</span><small>{won ? L('획득', 'Won') : locked ? L('잠김', 'Locked') : `EXP +${25 + firstClearXp(tier, false)}`}</small>
            </button>;
          })}</div>
        </li>)}</ol>
        <section className={`ft-star-finale ${open ? 'is-open' : ''}`} aria-label={L('마지막 전투', 'Final battle')}>
          <h2><small>{L('마지막 전투', 'Final battle')}</small> {FINALE.name}{battle.finaleWon && ' ★'}</h2>
          <p>{open ? L('모르덴, 레벤, 아스트라가 한꺼번에 기다립니다. 셋을 모두 물리치세요.', 'Morden, Leven and Astra are waiting together. Defeat all three.') : L(`별 ${FINALE_STARS}개를 모으면 열립니다. 앞으로 ${FINALE_STARS - total}개.`, `Opens at ${FINALE_STARS} stars. ${FINALE_STARS - total} to go.`)}</p>
          <button className="ft-primary" disabled={!open} onClick={() => onStart(battle.startFinale())}>{battle.finaleWon ? L('마지막 전투 다시 도전', 'Fight the final battle again') : L('마지막 전투로 출발', 'Set out for the final battle')}</button>
        </section>
        <div className="ft-star-growth"><GrowthPanel battle={battle} onUpdate={onUpdate} /></div>
      </div>
      <aside className="ft-star-side">
        <h2>{L('별 보상', 'Star rewards')}</h2>
        <ul>{STAR_GEAR.map(r => <li key={r.stars} className={battle.inventory.includes(r.gear) ? 'is-won' : ''}><b>★ {r.stars}</b><span>{GEAR[r.gear].name}<small>{GEAR[r.gear].description}</small></span></li>)}</ul>
        <button className="ft-secondary" onClick={onGear}>{L(`장비 정비 · 보유 ${battle.inventory.length} / ${EQUIPMENT.length}`, `Gear · owned ${battle.inventory.length} / ${EQUIPMENT.length}`)}</button>
        <PartyPanel battle={battle} onUpdate={onUpdate} />
        <button className="ft-secondary" onClick={onTitle}>{L('시작 화면으로', 'Title screen')}</button>
      </aside>
    </div>
  </section>;
}
