import type { Audience } from '../types';
import { DAILY_XP, TIER_XP } from './level';
import type { RunRewards } from './types';
import { L } from '../../shared/lang';

const TIER_NAMES = { 1: L('브론즈', 'Bronze'), 2: L('실버', 'Silver'), 3: L('골드', 'Gold') } as const;

/** Whether a run earned anything worth showing (so a result screen can skip the section). */
export function hasRewards(rewards: RunRewards | null | undefined): rewards is RunRewards {
  return !!rewards && (rewards.unlocked.length > 0 || !!rewards.daily?.justCompleted || (rewards.streak.extendedToday && rewards.streak.days > 1));
}

/**
 * What a run earned, under the score on a result screen. Same data, two voices:
 * kids get big stickers and stamps with no numbers to fall short of; everyone else gets a compact
 * line of badges. Nothing earned shows nothing (no "you missed it" message).
 */
export function RewardStrip({ rewards, audience }: { rewards: RunRewards | null | undefined; audience: Audience }) {
  if (!hasRewards(rewards)) return null;
  const { unlocked, daily, streak } = rewards;
  const dailyDone = daily?.justCompleted;
  const streakNews = streak.extendedToday && streak.days > 1;

  if (audience === 'kids') {
    return (
      <div className="kit-rewards kit-rewards-kids">
        {unlocked.length > 0 && <div className="kit-sticker">
          <b>{unlocked.length > 1 ? L(`새 스티커 ${unlocked.length}개를 받았어요!`, `You got ${unlocked.length} new stickers!`) : L('새 스티커를 받았어요!', 'You got a new sticker!')}</b>
          {/* All new stickers in one row, so the replay button stays in view. */}
          <ul className="kit-sticker-row">{unlocked.map(a => (
            <li key={a.id}><span className="kit-sticker-art" aria-hidden="true">{a.kids?.sticker ?? '⭐'}</span><small>{a.kids?.title ?? a.title}</small></li>
          ))}</ul>
        </div>}
        {dailyDone && <p className="kit-stamp"><span aria-hidden="true">💮 </span>{L('오늘의 도전 성공!', 'Daily challenge done!')} <small>{daily!.label}</small></p>}
        {streakNews && <p className="kit-stamp">{L(`도장 ${streak.days}개째, 매일 와 줘서 고마워요!`, `Stamp number ${streak.days}. Thanks for coming every day!`)}</p>}
      </div>
    );
  }
  return (
    <ul className="kit-rewards kit-rewards-badges" aria-label={L('이번 판에서 얻은 것', 'Earned this game')}>
      {unlocked.map(a => (
        <li key={a.id} data-tier={a.tier}><b>{L('업적 달성', 'Achievement unlocked')} · {a.title}</b><small>{TIER_NAMES[a.tier]} · {a.description} · {L('경험치', 'XP')} +{TIER_XP[a.tier]}</small></li>
      ))}
      {dailyDone && <li data-tier="daily"><b>{L('오늘의 도전 완료', 'Daily challenge complete')}</b><small>{daily!.label} · {L('경험치', 'XP')} +{DAILY_XP}</small></li>}
      {streakNews && <li data-tier="streak"><b>{L(`${streak.days}일 연속 플레이`, `${streak.days}-day streak`)}</b><small>{L('내일도 이어 가 보세요', 'Keep it going tomorrow')}</small></li>}
    </ul>
  );
}
