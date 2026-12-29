import { L } from '../../../shared/lang';
import { DifficultyPicker } from '../../../shared/kit/DifficultyPicker';
import { SPEEDS, type MemorySpeed } from '../game/constants';
import { useCallback, useState } from "react";

interface StartMenuProps {
  highScore: number;
  onStart: () => void;
  speed: MemorySpeed;
  onSpeedChange: (speed: MemorySpeed) => void;
}

export default function StartMenu({ highScore, onStart, speed, onSpeedChange }: StartMenuProps) {
  const [buttonHovered, setButtonHovered] = useState(false);

  const handleStart = useCallback(() => {
    onStart();
  }, [onStart]);

  return (
    // 자리·여백·스크롤은 memory.css의 .memory-menu가 맡는다(낮은 화면에서 간격을 줄이려면 미디어 쿼리가 필요하다).
    <div className="memory-menu">
      {/* 제목 */}
      <h1
        className="memory-menu-title"
        style={{
          fontWeight: "900",
          color: "#cc2f70",
          textAlign: "center",
          letterSpacing: "-0.02em",
        }}
      >
        {L('🐱 동물 친구 기억력 🐰', '🐱 Animal Friends Memory 🐰')}
      </h1>
      
      {/* 부제 */}
      <p
        className="memory-menu-sub"
        style={{
          color: "#666",
          textAlign: "center",
          fontWeight: "600",
          maxWidth: "320px",
        }}
      >
        {L('패턴을 따라하는 재미있는 게임!', 'Watch the pattern and copy it!')}
      </p>

      {/* 최고 점수 */}
      {highScore > 0 && (
        <div
          className="memory-menu-best"
          style={{
            textAlign: "center",
          }}
        >
          <p style={{ color: "#666", fontSize: "0.9rem", fontWeight: "600", marginBottom: "6px" }}>
            {L('🏆 최고 점수', '🏆 Best score')}
          </p>
          <p
            className="memory-menu-score"
            style={{
              fontWeight: "900",
              color: "#cc2f70",
            }}
          >
            {L(`${highScore}점`, `${highScore} pts`)}
          </p>
        </div>
      )}

      <DifficultyPicker
        legend={L("놀이 방식", "Way to play")}
        className="memory-speed"
        value={speed}
        onChange={onSpeedChange}
        options={(Object.keys(SPEEDS) as MemorySpeed[]).map(id => ({ id, label: SPEEDS[id].label, note: SPEEDS[id].note }))}
      />

      {/* 게임 시작 버튼 */}
      <button
        onClick={handleStart}
        onMouseEnter={() => setButtonHovered(true)}
        onMouseLeave={() => setButtonHovered(false)}
        className="memory-menu-start"
        style={{
          fontWeight: "900",
          color: "white",
          backgroundColor: "#cc2f70",
          border: "none",
          borderRadius: "28px",
          cursor: "pointer",
          boxShadow: buttonHovered
            ? "0 8px 20px rgba(255, 111, 165, 0.4)"
            : "0 4px 12px rgba(255, 111, 165, 0.25)",
          transform: buttonHovered ? "scale(1.06)" : "scale(1)",
          transition: "all 0.2s ease",
          letterSpacing: "0.01em",
        }}
      >
        {L('게임 시작! 🎮', 'Start! 🎮')}
      </button>

      {/* 규칙 설명 */}
      <div
        className="memory-menu-rules"
        style={{
          fontSize: "0.95rem",
          color: "#666",
          textAlign: "center",
          maxWidth: "340px",
          lineHeight: "1.6",
          fontWeight: "500",
        }}
      >
        <p style={{ marginBottom: "8px" }}>{L('💡 동물 패턴을 보고', '💡 Watch the animal pattern,')}</p>
        <p style={{ marginBottom: "0" }}>{L('똑같이 따라 눌러 보세요!', 'then tap the same cards!')}</p>
      </div>
    </div>
  );
}
