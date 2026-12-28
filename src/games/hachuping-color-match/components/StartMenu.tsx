import { L } from '../../../shared/lang';
import { PlayIcon } from "@phosphor-icons/react/dist/icons/Play";
import { COLOR_PALETTE, DIFFICULTY_CONFIGS, type DifficultyLevel } from "../game/constants";
import { Drop } from "./Paint";
import type { LeaderboardEntry } from "../../../shared/hooks/useLeaderboard";

interface StartMenuProps {
  difficulty: DifficultyLevel;
  onDifficultyChange: (difficulty: DifficultyLevel) => void;
  /** Focus the selected level on mount (after a difficulty change remounted the menu). */
  focusDifficulty: boolean;
  patterns: boolean;
  /** Best score on the selected difficulty. */
  bestScore: number;
  /** Best score from before records were split by difficulty. */
  legacyBest: number;
  legacyLeaderboard: LeaderboardEntry[];
  onTogglePatterns: () => void;
  onStart: () => void;
}

const LEVEL_NOTES: Record<DifficultyLevel, string> = {
  easy: L("물감 3통", "3 paints"),
  normal: L("물감 4통", "4 paints"),
  hard: L("물감 5통", "5 paints"),
};

export default function StartMenu({ difficulty, onDifficultyChange, focusDifficulty, patterns, bestScore, legacyBest, legacyLeaderboard, onTogglePatterns, onStart }: StartMenuProps) {
  const config = DIFFICULTY_CONFIGS[difficulty];

  return (
    <div className="cm-sheet">
      <div className="cm-card motion-safe:animate-panel-in">
        <div className="cm-title">
          <div className="cm-drops">{COLOR_PALETTE.slice(0, 6).map((c) => <Drop key={c.id} hex={c.hex} />)}</div>
          <h1>{L('색깔 맞추기', 'Color Match')}</h1>
          <p>{L("가운데 물감 방울과 같은 색 물감 통을 눌러요.", "Tap the paint pot that matches the drop in the middle.")}<br />{L(`${config.duration}초 동안 몇 개나 맞힐 수 있을까요?`, `How many can you match in ${config.duration} seconds?`)}</p>
        </div>

        <div className="cm-field" role="group" aria-labelledby="cm-level-label">
          <p id="cm-level-label">{L('난이도', 'Difficulty')}</p>
          <div className="cm-levels">
            {(Object.keys(DIFFICULTY_CONFIGS) as DifficultyLevel[]).map((level) => (
              <button key={level} aria-pressed={difficulty === level} autoFocus={focusDifficulty && difficulty === level} onClick={() => onDifficultyChange(level)}>
                {DIFFICULTY_CONFIGS[level].name}
                <small>{LEVEL_NOTES[level]}</small>
              </button>
            ))}
          </div>
          <button className="cm-toggle" role="switch" aria-checked={patterns} onClick={onTogglePatterns}>
            <span>
              {L("무늬로도 구별하기", "Show patterns too")}
              <small>{L('색마다 다른 무늬가 생겨요. 비슷한 색이 헷갈릴 때 좋아요.', 'Each color gets its own pattern. Handy when colors look alike.')}</small>
            </span>
            <i className="cm-switch" aria-hidden="true" />
          </button>
        </div>

        <ul className="cm-rules">
          <li><b>{L("맞히면 10점", "10 points per match")}</b>{L(", 연속으로 맞힐수록 보너스가 붙어요.", ", with a bonus for streaks.")}</li>
          <li><b>{L("5개 맞힐 때마다 레벨 업!", "Level up every 5 matches!")}</b> {L("고를 시간이 짧아지고 물감 통이 늘어나요.", "You get less time and more pots.")}</li>
          <li>{L('틀리면 남은 시간이 1.5초 줄어요. 키보드는 숫자 1~6으로 고를 수 있어요.', 'A miss costs 1.5 seconds. On a keyboard, pick with 1 to 6.')}</li>
        </ul>

        <button className="cm-primary" onClick={onStart}>
          <PlayIcon size={18} weight="fill" /> {L("시작하기", "Start")}
        </button>
        {bestScore > 0 && <p className="cm-best">{L(`${config.name} 최고 기록`, `${config.name} best`)} <b className="cm-num">{bestScore}</b>{L("점", " pts")}</p>}
        {(legacyBest > 0 || legacyLeaderboard.length > 0) && (
          <details className="cm-best">
            <summary>{L("난이도 구분 전 기록 · 최고", "Records from before difficulty levels · best")} <b className="cm-num">{legacyBest}</b>{L("점", " pts")}</summary>
            <p>{L('난이도 정보가 없는 이전 기록이에요. 난이도별 기록과 따로 보관해요.', 'Older records with no difficulty saved. They are kept apart from the ones per difficulty.')}</p>
            {legacyLeaderboard.length > 0 && <ol>{legacyLeaderboard.map((entry, i) => <li key={`${entry.score}-${entry.timestamp}`}>{L(`${i + 1}위`, `No. ${i + 1}`)} · <b className="cm-num">{entry.score}</b>{L("점", " pts")}</li>)}</ol>}
          </details>
        )}
      </div>
    </div>
  );
}
