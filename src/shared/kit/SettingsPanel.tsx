import { useId } from 'react';
import { settingsStore, useSettings, type HintLevel, type SoundChannel } from './settings';
import { L } from '../lang';

const HINTS: { id: HintLevel; label: string }[] = [
  { id: 'off', label: L('끄기', 'Off') },
  { id: 'gentle', label: L('조금', 'A little') },
  { id: 'full', label: L('자세히', 'Detailed') },
];

const CHANNELS: { id: SoundChannel; label: string; note: string }[] = [
  { id: 'music', label: L('배경음', 'Background sound'), note: L('음악, 바람과 빗소리', 'Music, wind, rain') },
  { id: 'effects', label: L('효과음', 'Sound effects'), note: L('누르고 맞히는 소리', 'Taps and hits') },
];

const percent = (value: number) => `${Math.round(value * 100)}%`;

/**
 * Arcade settings. With a gameId it also shows that game's own sound; `compact` keeps only sound,
 * for a pause screen.
 */
export function SettingsPanel({ gameId, gameTitle, compact = false }: { gameId?: string; gameTitle?: string; compact?: boolean }) {
  const settings = useSettings();
  const id = useId();
  const game = gameId ? settings.games[gameId] ?? {} : null;
  const gameVolume = game?.volume ?? 1;
  return (
    <div className="kit-settings" role="group" aria-label={L('설정', 'Settings')}>
      <label className="kit-setting" htmlFor={`${id}-sound`}>
        <span>{L('소리', 'Sound')}<small>{L('모든 게임에 적용돼요', 'Applies to all games')}</small></span>
        <input id={`${id}-sound`} type="checkbox" checked={!settings.muted} onChange={event => settingsStore.set({ muted: !event.target.checked })} />
      </label>
      <label className="kit-setting" htmlFor={`${id}-volume`}>
        <span>{L('전체 음량', 'Master volume')}<small>{percent(settings.volume)}</small></span>
        <input id={`${id}-volume`} type="range" min={0} max={1} step={0.05} value={settings.volume} disabled={settings.muted} onChange={event => settingsStore.set({ volume: Number(event.target.value) })} />
      </label>
      {!compact && CHANNELS.map(channel => (
        <label key={channel.id} className="kit-setting" htmlFor={`${id}-${channel.id}`}>
          <span>{channel.label}<small>{percent(settings[channel.id])} · {channel.note}</small></span>
          <input id={`${id}-${channel.id}`} type="range" min={0} max={1} step={0.05} value={settings[channel.id]} disabled={settings.muted} onChange={event => settingsStore.set({ [channel.id]: Number(event.target.value) })} />
        </label>
      ))}
      {gameId && game && <>
        <label className="kit-setting" htmlFor={`${id}-game-sound`}>
          <span>{L(`${gameTitle ?? '이 게임'} 소리`, `${gameTitle ?? 'This game'} sound`)}</span>
          <input id={`${id}-game-sound`} type="checkbox" checked={!game.muted} disabled={settings.muted} onChange={event => settingsStore.setGame(gameId, { muted: !event.target.checked })} />
        </label>
        <label className="kit-setting" htmlFor={`${id}-game-volume`}>
          <span>{L(`${gameTitle ?? '이 게임'} 음량`, `${gameTitle ?? 'This game'} volume`)}<small>{percent(gameVolume)}</small></span>
          <input id={`${id}-game-volume`} type="range" min={0} max={1} step={0.05} value={gameVolume} disabled={settings.muted || game.muted} onChange={event => settingsStore.setGame(gameId, { volume: Number(event.target.value) })} />
        </label>
      </>}
      {!compact && <>
        <label className="kit-setting" htmlFor={`${id}-motion`}>
          <span>{L('움직임 줄이기', 'Reduce motion')}<small>{L('화면 흔들림과 큰 애니메이션을 줄여요', 'Less screen shake and big animations')}</small></span>
          <input id={`${id}-motion`} type="checkbox" checked={settings.motion === 'reduce'} onChange={event => settingsStore.set({ motion: event.target.checked ? 'reduce' : 'system' })} />
        </label>
        <label className="kit-setting" htmlFor={`${id}-haptics`}>
          <span>{L('진동', 'Vibration')}<small>{L('지원하는 휴대폰에서만 울려요', 'Only on phones that support it')}</small></span>
          <input id={`${id}-haptics`} type="checkbox" checked={settings.haptics} onChange={event => settingsStore.set({ haptics: event.target.checked })} />
        </label>
        <label className="kit-setting" htmlFor={`${id}-hints`}>
          <span>{L('힌트', 'Hints')}<small>{L('힌트를 주는 게임에 적용돼요', 'Applies to games with hints')}</small></span>
          <select id={`${id}-hints`} value={settings.hints} onChange={event => settingsStore.set({ hints: event.target.value as HintLevel })}>
            {HINTS.map(hint => <option key={hint.id} value={hint.id}>{hint.label}</option>)}
          </select>
        </label>
      </>}
    </div>
  );
}
