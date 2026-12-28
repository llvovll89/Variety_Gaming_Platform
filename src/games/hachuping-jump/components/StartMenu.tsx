import { L } from '../../../shared/lang';
import { StarIcon } from '@phosphor-icons/react/dist/icons/Star';
import { PlayIcon } from '@phosphor-icons/react/dist/icons/Play';
import { CloudIcon } from '@phosphor-icons/react/dist/icons/Cloud';
import { TrophyIcon } from '@phosphor-icons/react/dist/icons/Trophy';
import CharacterPicker from '../../../shared/profile/CharacterPicker';
import type { Profile } from '../../../shared/profile/useProfile';
import { ITEMS, ITEM_ORDER } from '../game/items';
import { GATES_PER_STAGE, STAGES } from '../game/stages';
export default function StartMenu({ profile, bestScore, onStart, onPractice, worldsReached, onStartWorld }: { profile: Profile; bestScore: number; onStart: () => void; onPractice: () => void; worldsReached: number; onStartWorld: (stage: number) => void }) {
  return <div className="jump-menu"><div className="jump-menu-layout">
    <section className="jump-world" aria-label={L('별빛 점프의 구름 세계', 'The cloud world of the starlight jump')}>
      <div className="jump-world-copy"><h1>{L('구름 위', 'Starlight jump')}<br/>{L('별빛 점프', 'above the clouds')}</h1><p>{L('떠 있는 섬 사이로, 파란 새와 함께 날아요.', 'Fly between floating islands with a little blue bird.')}</p></div>
      <div className={`jump-toy${profile.characterId !== 'custom' ? ' jump-toy-bird' : ''}`} key={profile.characterId}>{profile.characterId === 'custom' ? <><span className="jump-toy-wing jump-toy-wing-left"/><span className="jump-toy-wing jump-toy-wing-right"/><div className="jump-toy-body"><img src={profile.characterImage} alt={L('선택한 모험 친구', 'Your chosen friend')}/></div></> : <img src={profile.characterImage} alt={L('파란 새 모험 친구', 'Blue bird friend')} width={512} height={341}/>}<span className="jump-toy-shadow"/></div>
      <div className="jump-world-caption"><CloudIcon weight="fill" size={20}/>{L('여섯 세계를 잇는 하늘 여행', 'A sky journey across six worlds')}</div>
    </section>
    <section className="jump-preparation" aria-labelledby="jump-ready-title">
      <div className="jump-preparation-heading"><div><h2 id="jump-ready-title">{L('함께 날아볼까요?', 'Shall we fly?')}</h2><p>{L('오늘의 모험 친구를 골라주세요.', 'Pick today’s adventure friend.')}</p></div><StarIcon size={32} weight="duotone"/></div>
      <div className="jump-character-picker"><CharacterPicker tone="light" defaultImage={profile.defaultCharacterImage} selectedId={profile.characterId} onSelect={profile.selectCharacter} customImage={profile.customImage} onUploadFile={profile.uploadPhoto}/></div>
      <label className="jump-name-label" htmlFor="jump-name">{L('친구 이름', 'Friend’s name')}</label><input id="jump-name" value={profile.name} onChange={e => profile.setName(e.target.value.slice(0,12))} maxLength={12} placeholder={L('이름을 입력하세요', 'Enter a name')} className="jump-name"/>
      <div className="jump-how"><span><kbd>Space</kbd> {L('또는 화면 탭', 'or tap the screen')}</span><b>{L('누를 때마다 폴짝!', 'Every tap is a hop!')}</b><p>{L('공중 섬과 장애물을 피하고 황금별을 모아요.', 'Dodge islands and obstacles, and collect golden stars.')}</p></div>
      <button onClick={onStart} className="jump-button jump-button-primary"><PlayIcon size={19} weight="fill"/>{L('시작하기', 'Start')}</button>
      <button onClick={onPractice} className="jump-button">{L('탭 타이밍 연습', 'Practice your timing')}</button>
      {worldsReached > 1 && <div className="jump-worlds" role="group" aria-label={L('도착했던 세계부터 날기', 'Start from a world you reached')}>
        <p>{L('도착했던 세계부터 날기', 'Start from a world you reached')} <small>{L('(최고 기록에는 처음부터 난 기록만 남아요)', '(only flights from the beginning count for your best)')}</small></p>
        <div>{STAGES.slice(1, worldsReached).map((stage, i) => <button key={stage.name} type="button" className="jump-button" onClick={() => onStartWorld(i + 1)}><b>{i + 2}</b>{stage.name}</button>)}</div>
      </div>}
      <div className="jump-record"><TrophyIcon size={18} weight="duotone"/><span>{L('최고 기록', 'Best')}</span><b>{L(`${bestScore.toLocaleString()}점`, `${bestScore.toLocaleString()} pts`)}</b></div>
      <details className="jump-guide"><summary>{L('모험 안내와 아이템', 'Guide and items')}</summary><div className="jump-guide-content"><p>{L('황금별 +10점 / 관문 통과 +1점', 'Golden star +10 / gate passed +1')}<br/>{L(`관문 ${GATES_PER_STAGE}개마다 다음 세계로, 클리어 +100점`, `A new world every ${GATES_PER_STAGE} gates, +100 for clearing it`)}</p><div className="jump-items">{ITEM_ORDER.map(kind => <div key={kind}><b>{ITEMS[kind].symbol} {ITEMS[kind].name}</b><p>{ITEMS[kind].description}</p></div>)}</div><p>{L('약 4~5분의 여행', 'A journey of about 4 to 5 minutes')}</p><ol>{STAGES.map(s => <li key={s.name}>{s.name}</li>)}</ol></div></details>
    </section>
  </div></div>;
}
