import { useState } from 'react';
import { CheckCircleIcon, PlayIcon } from '@phosphor-icons/react';
import { audienceOf, type GameDefinition } from '../types';
import { currentStreak, dailyChallenge, featuredDailies, localDateKey } from './daily';
import { settingsStore } from '../../shared/kit/settings';
import { useMeta } from './store';
import { L } from '../../shared/lang';

const WEEKDAYS = [L('월', 'M'), L('화', 'T'), L('수', 'W'), L('목', 'T'), L('금', 'F'), L('토', 'S'), L('일', 'S')];

/** Monday to Sunday of the week that holds `today`, as date keys. */
export function weekOf(today: string): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const monday = new Date(y, m - 1, d - ((date.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => localDateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
}

/** What "결과 공유" sends: the day, one line per challenge, and the streak. No names or scores. */
export function shareText(today: string, picks: readonly { title: string; done: boolean }[], streak: number): string {
  const lines = picks.map(p => `${p.done ? '✅' : '⬜'} ${p.title}`);
  const head = L(`GH ARCADE 오늘의 도전 ${today} · ${picks.filter(p => p.done).length}/${picks.length}`, `GH ARCADE Daily challenge ${today} · ${picks.filter(p => p.done).length}/${picks.length}`);
  return [head, ...lines, ...(streak > 1 ? [L(`🔥 ${streak}일 연속`, `🔥 ${streak}-day streak`)] : [])].join('\n');
}

/**
 * The hub's reason to come back today: three daily challenges (a kids game, a short one and a long
 * one, the same for everyone today) and this week's play stamps.
 */
export function TodayCard({ games, onSelect, today = localDateKey() }: { games: readonly GameDefinition[]; onSelect: (gameId: string) => void; today?: string }) {
  const meta = useMeta();
  const [copied, setCopied] = useState(false);
  const candidates = games.filter(game => game.meta?.reportsRuns && game.meta.daily?.length)
    .map(game => ({ id: game.id, audience: audienceOf(game), minutes: game.play.minutes }));
  const picks = featuredDailies(today, candidates).flatMap(id => {
    const game = games.find(g => g.id === id);
    const challenge = game && dailyChallenge(today, id, game.meta?.daily);
    return game && challenge ? [{ game, challenge, done: meta.daily[today]?.[id]?.done === true }] : [];
  });
  if (!picks.length) return null;
  const done = picks.filter(p => p.done).length;
  const week = weekOf(today);
  const played = new Set(meta.days.recent);
  const streak = currentStreak(meta.days, today);
  const share = async () => {
    const text = `${shareText(today, picks.map(p => ({ title: p.game.title, done: p.done })), streak)}\n${location.origin}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch { /* 공유 창을 닫았거나 복사가 막힌 경우: 아무 일도 없던 것으로 둔다 */ }
  };

  return (
    <section className="hub-today" aria-labelledby="today-title">
      <div className="hub-today-head">
        <h2 id="today-title">{L('오늘의 도전', 'Daily challenge')} <span>{done}/{picks.length}</span></h2>
        <p>{L('매일 바뀌어요. 끝까지 한 판 하면 도장이 찍혀요.', 'Changes every day. Finish a game to get a stamp.')}</p>
        {done > 0 && <button type="button" className="hub-today-share" onClick={share}><span aria-live="polite">{copied ? L('복사했어요', 'Copied') : L('결과 공유', 'Share results')}</span></button>}
      </div>
      <ol className="hub-today-list">
        {picks.map(({ game, challenge, done: finished }) => (
          <li key={game.id}>
            <button type="button" onClick={() => {
              // A challenge set on one difficulty opens the game on it (games read the saved choice).
              if (challenge.difficulty) settingsStore.setGame(game.id, { extra: { difficulty: challenge.difficulty } });
              onSelect(game.id);
            }} aria-label={`${game.title}: ${challenge.label}${finished ? L(' (완료)', ' (done)') : ''}`}>
              <img src={game.previewThumbnail ?? game.thumbnail} alt="" width={64} height={36} loading="lazy" />
              <span><small>{game.title}</small><strong>{challenge.label}</strong></span>
              {finished ? <CheckCircleIcon className="hub-today-done" size={22} weight="fill" aria-hidden="true" /> : <PlayIcon size={16} weight="fill" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
      <div className="hub-today-week" aria-label={L(`이번 주 도장 ${week.filter(d => played.has(d)).length}개${streak > 1 ? `, ${streak}일 연속` : ''}`, `${week.filter(d => played.has(d)).length} stamps this week${streak > 1 ? `, ${streak}-day streak` : ''}`)}>
        <ol>{week.map((date, i) => <li key={date} data-on={played.has(date)} data-today={date === today}><span aria-hidden="true">{played.has(date) ? '★' : ''}</span><small>{WEEKDAYS[i]}</small></li>)}</ol>
        <p>{streak > 1 ? L(`${streak}일 연속으로 놀았어요`, `${streak} days in a row`) : played.has(today) ? L('오늘 도장을 찍었어요', "Today's stamp is in") : L('오늘 한 판 하면 도장이 찍혀요', 'Play a game today to get a stamp')}</p>
      </div>
    </section>
  );
}
