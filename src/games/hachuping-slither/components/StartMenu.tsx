import { L, LANG } from '../../../shared/lang';
import CharacterPicker from "../../../shared/profile/CharacterPicker";
import type { Profile } from "../../../shared/profile/useProfile";
import BodyColorPicker from "./BodyColorPicker";
import WormPreview from './WormPreview';
import { ArrowRightIcon } from '@phosphor-icons/react/dist/icons/ArrowRight';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import { getBodyPaletteById } from '../game/bodyPalettes';

interface StartMenuProps {
  profile: Profile;
  bodyPaletteId: string;
  onSelectBodyPalette: (id: string) => void;
  onStart: () => void;
  onStartTimed: () => void;
  /** Best length in the three-minute mode, if played. */
  timedBest: number | null;
  /** Today's challenge, shown as a reason to play today. */
  daily: string | null;
  onExit: () => void;
  usePortrait: boolean;
  onTogglePortrait: (value: boolean) => void;
}
export default function StartMenu({ profile, bodyPaletteId, onSelectBodyPalette, onStart, onStartTimed, timedBest, daily, onExit, usePortrait, onTogglePortrait }: StartMenuProps) {
  return <div className="slither-menu">
    <nav className="slither-nav"><button onClick={onExit}><ArrowLeftIcon size={15} /> {L('게임 허브', 'Game hub')}</button><span>{L('먹고, 자라고, 살아남으세요', 'Eat, grow, survive')}</span></nav>
    <main className="slither-intro">
      <div className="slither-copy">
        {LANG === 'ko' && <span className="slither-kicker">SLITHER</span>}
        <h1>{L('슬리더', 'Slither')}<span>{L('가장 긴 지렁이가', 'Become the')}<br />{L('되어보세요.', 'longest worm.')}</span></h1>
        <p>{L('빛나는 먹이를 모으고 상대의 몸통을 피하세요.', 'Gather glowing food and steer clear of other bodies.')}<br />{L('작은 지렁이도 1등이 될 수 있어요.', 'Even a little worm can take first place.')}</p>
        <label className="slither-name" htmlFor="slither-name">{L('플레이어 이름', 'Player name')}</label>
        <input id="slither-name" value={profile.name} onChange={e => profile.setName(e.target.value.slice(0, 12))} placeholder={L('이름을 입력하세요', 'Enter a name')} maxLength={12} />
        <button className="slither-primary slither-start" onClick={onStart}>{L('플레이', 'Play')} <ArrowRightIcon size={21} /></button>
        <button className="slither-timed" onClick={onStartTimed}><span><strong>{L('3분 점수전', '3-minute score match')}</strong><small>{timedBest !== null ? L(`최고 길이 ${timedBest.toLocaleString()}`, `Best length ${timedBest.toLocaleString()}`) : L('3분 동안 가장 길게', 'Grow as long as you can')}</small></span><ArrowRightIcon size={19} /></button>
        {daily && <p className="slither-daily"><strong>{L('오늘의 도전', 'Today’s challenge')}</strong> {daily}</p>}
        <div className="slither-controls"><span>{L('마우스 / 터치 / 방향키(WASD)로 방향 조절', 'Steer with mouse, touch or arrow keys (WASD)')}</span><span>{L('마우스 꾹 누르기 / 번개 버튼 / Space로 부스트', 'Hold the mouse, the bolt button or Space to boost')}</span></div>
      </div>
      <section className="slither-showcase" aria-label={L('캐릭터 꾸미기', 'Customize')}>
        <WormPreview paletteId={bodyPaletteId} imageUrl={usePortrait ? profile.characterImage : ''} />
        <div className="slither-preview-caption"><strong>{getBodyPaletteById(bodyPaletteId).name}</strong><span>{L('나만의 지렁이', 'Your own worm')}</span></div>
        <BodyColorPicker selectedId={bodyPaletteId} onSelect={onSelectBodyPalette} />
        <details className="slither-character-picker"><summary>{L('얼굴 꾸미기', 'Face')} <span>{L('캐릭터 또는 내 사진', 'Character or your photo')}</span></summary>
          <label className="slither-portrait-option"><input type="checkbox" checked={usePortrait} onChange={event => onTogglePortrait(event.target.checked)} /> {L('캐릭터 얼굴 사용', 'Use the character face')}</label>
          <CharacterPicker defaultImage={profile.defaultCharacterImage} selectedId={profile.characterId} onSelect={profile.selectCharacter} customImage={profile.customImage} onUploadFile={profile.uploadPhoto} />
        </details>
      </section>
    </main>
    <div className="slither-guide" role="region" aria-label={L('게임 방법', 'How to play')}><div><strong>{L('먹이를 모으세요', 'Gather food')}</strong><p>{L('여러 색의 빛나는 먹이가 길이와 경험치가 됩니다.', 'Glowing food of every color adds length and XP.')}</p></div><div><strong>{L('능력을 선택하세요', 'Pick your powers')}</strong><p>{L('레벨업마다 기동력, 수집 범위, 부스트 효율 강화.', 'Each level improves agility, pickup range or boost.')}</p></div><div><strong>{L('끝까지 살아남으세요', 'Stay alive')}</strong><p>{L('몸통과 경계에 부딪히지 않도록 조심하세요.', 'Don’t run into bodies or the edge.')}</p></div></div>
    <footer className="slither-footer"><span>{L('먹이 수집 → 레벨업 → 능력 강화', 'Eat → level up → get stronger')}</span><span>{L('매 게임 LV.1부터 시작 · 최대 LV.20', 'Every run starts at LV.1 · up to LV.20')}</span></footer>
  </div>;
}
