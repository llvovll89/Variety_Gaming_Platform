import { useId, useState } from 'react';
import CharacterPicker from '../../shared/profile/CharacterPicker';
import type { Profile } from '../../shared/profile/useProfile';
import { L } from '../../shared/lang';

/** 내 기록 창에서 이름과 캐릭터를 바꾸는 칸. 게임 시작 화면에서 바꾸는 것과 같은 값이다. 바꾸는 대로 저장된다. */
export function ProfileEditor({ id, profile, dark }: { id: string; profile: Profile; dark: boolean }) {
  const nameId = useId();
  const [nameSaved, setNameSaved] = useState(true);
  return (
    <section id={id} className="hub-profile-edit" aria-label={L('이름과 캐릭터 바꾸기', 'Change name and character')}>
      <label htmlFor={nameId}>{L('이름', 'Name')}</label>
      <input id={nameId} value={profile.name} maxLength={12} autoComplete="nickname" placeholder={L('플레이어', 'Player')} onChange={event => setNameSaved(profile.setName(event.target.value))} />
      <p role="status">{nameSaved ? '' : L('저장 공간이 막혀 있어 이번에만 쓰여요.', 'Storage is blocked, so this name is kept for this visit only.')}</p>
      <CharacterPicker tone={dark ? 'dark' : 'light'} defaultImage={profile.defaultCharacterImage} selectedId={profile.characterId} onSelect={profile.selectCharacter} customImage={profile.customImage} onUploadFile={profile.uploadPhoto} />
      <p>{L('풍선 축제, 하늘 점프, 슬리더처럼 내 캐릭터가 나오는 게임에 쓰여요. 사진은 작게 줄여 이 브라우저에만 저장해요.', 'Used in games that show your character, such as the balloon, jump and slither games. Photos are shrunk and stored only in this browser.')}</p>
      {profile.customImage && <button type="button" className="hub-another" onClick={profile.removePhoto}>{L('내 사진 지우기', 'Delete my photo')}</button>}
    </section>
  );
}
