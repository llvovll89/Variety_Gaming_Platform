import { Fragment, useId, useState } from 'react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { audienceOf, type GameDefinition } from '../types';
import { achievementKey, ruleProgress } from './achievements';
import { currentStreak, localDateKey } from './daily';
import { levelInfo, totalXp } from './level';
import { bestOf } from './records';
import { bestRows } from './bestRows';
import { ProfileEditor } from './ProfileEditor';
import { useMeta } from './store';
import type { GameRecord, MetaState } from './types';
import type { Profile } from '../../shared/profile/useProfile';
import { L } from '../../shared/lang';

type Tab = 'stickers' | 'achievements' | 'records';
const TABS: { id: Tab; label: string }[] = [
  { id: 'stickers', label: L('스티커북', 'Sticker book') },
  { id: 'achievements', label: L('업적', 'Achievements') },
  { id: 'records', label: L('기록', 'Records') },
];

/**
 * Achievements a player can see for a game. A game that does not report its runs yet can only
 * earn what its old records prove, so only those already earned are shown, never a locked promise.
 */
export function visibleAchievements(game: GameDefinition, meta: MetaState) {
  const defs = game.meta?.achievements ?? [];
  return game.meta?.reportsRuns ? defs : defs.filter(a => meta.achievements[achievementKey(game.id, a.id)]);
}

/** "업적 3/6" or "스티커 2/6" for a game card; null for a game never played. */
export function cardProgress(game: GameDefinition, meta: MetaState): { best: string | null; earned: string | null } | null {
  const record = game.meta && meta.games[game.id];
  const defs = game.meta?.achievements ?? [];
  const earned = defs.filter(a => meta.achievements[achievementKey(game.id, a.id)]).length;
  if (!record && !earned) return null;
  const best = record ? bestOf(record, game.meta?.scoreOrder ?? 'high', game.meta?.bestMode) : null;
  const unit = game.meta?.scoreUnit ?? '';
  const noun = audienceOf(game) === 'kids' ? L('스티커', 'Stickers') : L('업적', 'Achievements');
  return {
    best: best === null ? null : L(`최고 ${best.toLocaleString()}${unit}`, `Best ${best.toLocaleString()}${unit}`),
    // Out of the total only where every one can be earned; otherwise just what was earned.
    earned: game.meta?.reportsRuns ? `${noun} ${earned}/${defs.length}` : earned ? L(`${noun} ${earned}개`, `${noun} ${earned}`) : null,
  };
}

const minutes = (ms: number) => ms < 60_000 ? L('1분 미만', 'Under 1 min') : ms < 3_600_000 ? L(`${Math.round(ms / 60_000)}분`, `${Math.round(ms / 60_000)} min`) : L(`${(ms / 3_600_000).toFixed(1)}시간`, `${(ms / 3_600_000).toFixed(1)} h`);

function playMsBy(meta: MetaState, games: readonly GameDefinition[], audience: 'kids' | 'general') {
  return games.filter(g => audienceOf(g) === audience).reduce((sum, g) => sum + (meta.games[g.id]?.playMs ?? 0), 0);
}

/** The player's sticker book, achievements and records across every game. */
export function ProfileSheet({ games, profile, dark = false, onClose }: { games: readonly GameDefinition[]; profile: Profile; dark?: boolean; onClose: () => void }) {
  const meta = useMeta();
  const titleId = useId();
  const kidsGames = games.filter(g => audienceOf(g) === 'kids' && visibleAchievements(g, meta).length);
  const otherGames = games.filter(g => audienceOf(g) === 'general' && visibleAchievements(g, meta).length);
  const streak = currentStreak(meta.days, localDateKey());
  const level = levelInfo(totalXp(meta, games));
  // Open on whatever the player plays most. Old records carry no play time, so a tie goes to the side with more games
  // played; with nothing played at all it is the achievements tab, not a sticker book for a player who never opened a kids game.
  const [tab, setTab] = useState<Tab>(() => {
    const lead = playMsBy(meta, games, 'kids') - playMsBy(meta, games, 'general')
      || games.filter(g => meta.games[g.id]).reduce((sum, g) => sum + (audienceOf(g) === 'kids' ? 1 : -1), 0);
    return lead > 0 ? 'stickers' : 'achievements';
  });
  const [editing, setEditing] = useState(false);
  const played = games.filter(g => meta.games[g.id]);
  const totalMs = games.reduce((sum, g) => sum + (meta.games[g.id]?.playMs ?? 0), 0);

  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="hub-settings hub-profile">
      <p className="kit-eyebrow">{L('내 기록', 'My records')}</p>
      <div className="hub-profile-who">
        <img src={profile.characterImage} alt="" width={56} height={56} />
        <h2 id={titleId} className="kit-title">{profile.name || L('플레이어', 'Player')}</h2>
        <button type="button" aria-expanded={editing} aria-controls={`${titleId}-edit`} onClick={() => setEditing(!editing)}>{editing ? L('다 바꿨어요', 'Done') : L('이름·캐릭터 바꾸기', 'Edit')}</button>
      </div>
      {editing && <ProfileEditor id={`${titleId}-edit`} profile={profile} dark={dark} />}
      <div className="hub-level-card">
        <p><b>Lv.{level.level}</b> {level.title}{level.next && <small>{L(`Lv.${level.next.level}에 「${level.next.title}」`, `"${level.next.title}" at Lv.${level.next.level}`)}</small>}</p>
        <progress value={level.into} max={level.span} aria-label={L(`다음 레벨까지 경험치 ${level.span - level.into}`, `${level.span - level.into} XP to the next level`)} />
        <small>{L(`다음 레벨까지 경험치 ${(level.span - level.into).toLocaleString()} · 업적과 오늘의 도전으로 올라요`, `${(level.span - level.into).toLocaleString()} XP to the next level · earned from achievements and daily challenges`)}</small>
      </div>
      <dl className="kit-stats">
        <div><dt>{L('연속', 'Streak')}</dt><dd>{L(`${streak}일`, streak === 1 ? '1 day' : `${streak} days`)}</dd></div>
        <div><dt>{L('최장 연속', 'Best streak')}</dt><dd>{L(`${meta.days.bestStreak}일`, meta.days.bestStreak === 1 ? '1 day' : `${meta.days.bestStreak} days`)}</dd></div>
        <div><dt>{L('즐긴 시간', 'Play time')}</dt><dd>{minutes(totalMs)}</dd></div>
      </dl>
      <div className="hub-profile-tabs" role="tablist" aria-label={L('내 기록 보기', 'My records')}>
        {TABS.map(t => <button key={t.id} type="button" role="tab" id={`${titleId}-${t.id}`} aria-selected={tab === t.id} aria-controls={`${titleId}-panel`} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      <div id={`${titleId}-panel`} role="tabpanel" aria-labelledby={`${titleId}-${tab}`} className="hub-profile-panel">
        {tab === 'stickers' && !kidsGames.length && <p className="kit-summary">{L('아직 받은 스티커가 없어요. 아이 게임을 한 판 하면 여기에 모여요.', 'No stickers yet. Play a kids game and they collect here.')}</p>}
        {tab === 'stickers' && kidsGames.map(game => (
          <section key={game.id}>
            <h3>{game.title}</h3>
            <ul className="hub-sticker-book">{visibleAchievements(game, meta).map(a => {
              const got = !!meta.achievements[achievementKey(game.id, a.id)];
              const caption = got ? a.kids?.title ?? a.title : a.hidden ? L('숨겨진 스티커', 'Hidden sticker') : a.description;
              return <li key={a.id} data-got={got} title={caption}>
                <span aria-hidden="true">{got ? a.kids?.sticker ?? '⭐' : '?'}</span>
                <small>{caption}</small>
              </li>;
            })}</ul>
          </section>
        ))}
        {tab === 'achievements' && !otherGames.length && <p className="kit-summary">{L('아직 업적이 없어요. 게임을 하다 보면 여기에 쌓여요.', 'No achievements yet. Keep playing and they pile up here.')}</p>}
        {tab === 'achievements' && otherGames.map(game => (
          <section key={game.id}>
            <h3>{game.title}</h3>
            <ul className="hub-achievements">{visibleAchievements(game, meta).map(a => {
              const got = meta.achievements[achievementKey(game.id, a.id)];
              const progress = got ? null : ruleProgress(a.rule, meta.games[game.id], game.meta?.scoreOrder);
              const hidden = a.hidden && !got;
              return <li key={a.id} data-got={!!got} data-tier={a.tier}>
                <b>{hidden ? L('숨겨진 업적', 'Hidden achievement') : a.title}</b>
                <small>{hidden ? L('조건을 만족하면 공개돼요', 'Revealed when you meet the condition') : a.description}</small>
                {progress && !hidden && game.meta?.scoreOrder !== 'low' && <progress value={Math.min(progress.current, progress.target)} max={progress.target} aria-label={L(`${a.title} 진행도`, `${a.title} progress`)} />}
              </li>;
            })}</ul>
          </section>
        ))}
        {tab === 'records' && (played.length ? <table className="hub-records">
          <thead><tr><th scope="col">{L('게임', 'Game')}</th><th scope="col">{L('판', 'Runs')}</th><th scope="col">{L('최고', 'Best')}</th><th scope="col">{L('시간', 'Time')}</th></tr></thead>
          <tbody>{played.map(game => {
            const record = meta.games[game.id] as GameRecord;
            const best = bestOf(record, game.meta?.scoreOrder ?? 'high', game.meta?.bestMode);
            const unit = game.meta?.scoreUnit ?? '';
            // 나눠 볼 것이 있을 때만: 난이도도 모드도 없는 기록 하나는 위 줄의 최고와 같다.
            const rows = bestRows(record, game.meta);
            const split = rows.length > 1 || (rows.length === 1 && rows[0].key !== 'default|-');
            return <Fragment key={game.id}>
              <tr data-split={split || undefined}><th scope="row">{game.title}</th><td>{record.runs || '-'}</td><td>{best === null ? '-' : `${best.toLocaleString()}${unit}`}</td><td>{record.playMs ? minutes(record.playMs) : '-'}</td></tr>
              {split && <tr className="hub-records-split"><td colSpan={4}><ul aria-label={L(`${game.title} 난이도별 최고`, `${game.title}: best by difficulty`)}>{rows.map(row => <li key={row.key}>{row.label} <b>{row.value.toLocaleString()}{unit}</b></li>)}</ul></td></tr>}
            </Fragment>;
          })}</tbody>
        </table> : <p className="kit-summary">{L('아직 기록이 없어요. 한 판 하고 오면 여기에 쌓여요.', 'No records yet. Play a game and they show up here.')}</p>)}
      </div>
      <div className="kit-actions"><button type="button" className="kit-btn kit-btn-primary" onClick={onClose}>{L('닫기', 'Close')}</button></div>
    </GameDialog>
  );
}
