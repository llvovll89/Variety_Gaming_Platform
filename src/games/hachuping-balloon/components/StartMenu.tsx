import { L } from '../../../shared/lang';
import { useState } from "react";
import CharacterPicker from "../../../shared/profile/CharacterPicker";
import type { Profile } from "../../../shared/profile/useProfile";
interface Props { profile: Profile; bestScore: number; onStart: () => void; onFreePlay: () => void }
export default function StartMenu({ profile, bestScore, onStart, onFreePlay }: Props) {
 const [customize, setCustomize] = useState(false);
 return <div className="balloon-menu">
 <div className="balloon-art"><img src="/art/hub/hachuping-balloon-large.jpg" alt={L("파란 하늘에 떠오르는 알록달록 풍선과 색종이", "Colorful balloons and confetti rising in a blue sky")} /></div>
 <section className="balloon-intro"><p className="balloon-round-note">{L('작은 손으로 즐기는 60초', '60 seconds of fun for little hands')}</p>
 <h1>{L("풍선", "Balloon ")}<br />{L("터뜨리기", "Pop")}<span>{L("톡, 톡, 팡!", "Tap, tap, pop!")}</span></h1>
 <p className="balloon-description">{L("하늘 가득 떠오르는 풍선을 눌러보세요.", "Tap the balloons floating up the sky.")}<br />{L("놓쳐도 괜찮아요. 또 올라오니까!", "Missed one? No worries, more are coming!")}</p>
 <button className="balloon-primary" onClick={onStart}>{L('풍선 터뜨리러 가기', 'Pop some balloons')}</button>
 <button className="balloon-free" onClick={onFreePlay}>{L('자유 놀이', 'Free play')}<small>{L('시간 제한 없이 천천히', 'No clock, nice and slow')}</small></button>
 <div className="balloon-player"><img src={profile.characterImage} alt="" /><span>{L(`${profile.name}의 풍선 축제`, `${profile.name}'s balloon party`)}</span><button onClick={() => setCustomize(!customize)} aria-expanded={customize}>{L("바꾸기", "Change")}</button></div>
 {customize && <div className="balloon-customize"><label>{L("플레이어 이름", "Player name")}<input value={profile.name} maxLength={12} onChange={e => profile.setName(e.target.value)} /></label>
 <CharacterPicker defaultImage={profile.defaultCharacterImage} selectedId={profile.characterId} onSelect={profile.selectCharacter} customImage={profile.customImage} onUploadFile={profile.uploadPhoto} tone="light" /></div>}
 <p className="balloon-best">{L("내 최고 기록", "My best")} <strong>{bestScore}</strong>{L("개", "")}</p></section></div>;
}
