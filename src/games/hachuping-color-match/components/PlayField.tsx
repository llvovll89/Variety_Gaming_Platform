import { L } from '../../../shared/lang';
import { useEffect, useRef, useState } from "react";
import { PauseIcon } from "@phosphor-icons/react/dist/icons/Pause";
import { SpeakerHighIcon } from "@phosphor-icons/react/dist/icons/SpeakerHigh";
import { SpeakerSlashIcon } from "@phosphor-icons/react/dist/icons/SpeakerSlash";
import { PaintBlob, PaintPot, PatternDefs, colorOf } from "./Paint";
import { LEARN_QUESTIONS } from "../game/constants";
import type { PlayEvent, UISnapshot } from "../game/types";

interface PlayFieldProps {
  snapshot: UISnapshot;
  /** 배우기: progress instead of a clock, and the name of each tapped color instead of points. */
  learning: boolean;
  patterns: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSelect: (optionId: number) => void;
}

const RING_R = 47;
const RING_C = 2 * Math.PI * RING_R;

/** Events newer than the last one shown, so each cheer or penalty plays exactly once. */
function useFreshEvents(events: PlayEvent[]) {
  const seen = useRef(events.length ? events[events.length - 1].id : 0);
  const [shown, setShown] = useState<PlayEvent[]>([]);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => { pending.forEach((timer) => window.clearTimeout(timer)); pending.clear(); };
  }, []);
  useEffect(() => {
    // A new run starts with no events and counts their ids from 1 again.
    if (!events.length) { seen.current = 0; setShown((old) => (old.length ? [] : old)); return; }
    const fresh = events.filter((e) => e.id > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].id;
    setShown((old) => [...old, ...fresh].slice(-8));
    // Each batch leaves on its own time, even when more events arrive meanwhile.
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setShown((old) => old.filter((e) => !fresh.includes(e)));
    }, 1250);
    timers.current.add(timer);
  }, [events]);
  return shown;
}

export default function PlayField({ snapshot, learning, patterns, muted, onToggleMute, onPause, onSelect }: PlayFieldProps) {
  const fresh = useFreshEvents(snapshot.events);
  const seconds = Math.ceil(snapshot.timeRemaining);
  const low = seconds <= 5;
  const target = colorOf(snapshot.targetColorId);
  const cols = snapshot.options.length <= 4 ? snapshot.options.length : 3;
  // Only while it is the latest thing: a tap on the new question answers it, so the notice is over.
  const late = fresh.at(-1)?.kind === "timeout" ? fresh.at(-1) : undefined;
  const banner = [...fresh].reverse().find((e) => e.kind === "level-up" || e.kind === "streak");
  const lastPoints = [...fresh].reverse().find((e) => e.kind === "correct" || e.kind === "wrong");

  return (
    <div className={`cm-play ${snapshot.status === "paused" ? "is-paused" : ""}`}>
      <PatternDefs />
      <div className="cm-topbar">
        <button className="cm-icon" onClick={onPause} aria-label={L("일시정지", "Pause")}>
          <PauseIcon size={20} weight="fill" />
        </button>
        {learning ? <div className="cm-clock" role="progressbar" aria-label={L("찾은 색", "Colors found")} aria-valuemin={0} aria-valuemax={LEARN_QUESTIONS} aria-valuenow={snapshot.totalCorrect}>
          <div className="cm-clock-track"><i style={{ transform: `scaleX(${snapshot.totalCorrect / LEARN_QUESTIONS})` }} /></div>
          <b className="cm-num">{snapshot.totalCorrect}/{LEARN_QUESTIONS}</b>
        </div> : <div className={`cm-clock ${low ? "low" : ""}`} role="timer" aria-label={L(`남은 시간 ${seconds}초`, `${seconds} seconds left`)}>
          <div className="cm-clock-track"><i style={{ transform: `scaleX(${snapshot.timeRemaining / snapshot.duration})` }} /></div>
          <b className="cm-num">{L(`${seconds}초`, `${seconds}s`)}</b>
        </div>}
        <button className="cm-icon" onClick={onToggleMute} aria-label={muted ? L("소리 켜기", "Turn sound on") : L("소리 끄기", "Turn sound off")} aria-pressed={muted}>
          {muted ? <SpeakerSlashIcon size={20} /> : <SpeakerHighIcon size={20} />}
        </button>
      </div>

      {learning ? <div className="cm-stats">
        <div className="cm-stat">
          <span>{L('찾을 색', 'Color to find')}</span>
          <b>{target.name}</b>
        </div>
      </div> : <div className="cm-stats">
        <div className="cm-stat">
          <span>{L('점수', 'Score')}</span>
          <b className="cm-num">
            {snapshot.score}
            {lastPoints && (
              <em key={lastPoints.id} aria-hidden="true" className={`cm-float ${lastPoints.kind === "correct" ? "plus" : "minus"}`}>
                {lastPoints.kind === "correct" ? `+${lastPoints.points}` : L(`-${lastPoints.value}초`, `-${lastPoints.value}s`)}
              </em>
            )}
          </b>
        </div>
        <div className="cm-stat cm-stat-right">
          <span>{L('레벨', 'Level')}</span>
          <b className="cm-num">{snapshot.level}</b>
        </div>
      </div>}

      <div className="cm-stage">
        {learning ? (
          <p className={`cm-ask ${snapshot.lesson?.kind === "right" ? "cm-cheer" : ""}`} role="status">
            {snapshot.lesson?.kind === "right" ? L(`맞아요! ${target.name} 물감이에요`, `Yes! This is ${target.name.toLowerCase()}`)
              : snapshot.lesson ? L(`${colorOf(snapshot.lesson.colorId).name} 물감이에요. ${target.name} 물감을 찾아봐요`, `That is ${colorOf(snapshot.lesson.colorId).name.toLowerCase()}. Try to find ${target.name.toLowerCase()}`)
              : L('이 색을 찾아요', 'Find this color')}
          </p>
        ) : late ? (
          <p key={late.id} className="cm-ask cm-late" role="status">{L("시간이 지났어요! 새 색을 찾아요", "Time's up! Find the new color")}</p>
        ) : banner ? (
          <p key={banner.id} className="cm-ask cm-cheer" role="status">
            {banner.kind === "level-up" ? L(`레벨 ${banner.value}! 조금 더 빨라져요`, `Level ${banner.value}! A little faster now`) : L(`${banner.value}연속 정답!`, `${banner.value} in a row!`)}
          </p>
        ) : (
          <p className="cm-ask">{L('이 색을 찾아요', 'Find this color')}</p>
        )}
        <div className="cm-target" role="img" aria-label={L(`찾을 색: ${target.name}`, `Color to find: ${target.name}`)}>
          {!learning && <svg key={`ring-${snapshot.round}`} viewBox="0 0 100 100" className={`cm-ring ${snapshot.answerProgress < 0.3 ? "low" : ""}`} aria-hidden="true">
            <circle className="track" cx="50" cy="50" r={RING_R} />
            <circle className="left" cx="50" cy="50" r={RING_R} strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - snapshot.answerProgress)} />
          </svg>}
          <PaintBlob key={snapshot.round} colorId={snapshot.targetColorId} patterns={patterns} className="cm-blob cm-pop" />
        </div>
      </div>

      <div className="cm-pots" role="group" aria-label={L("물감 고르기", "Pick a paint")} style={{ ["--cols" as string]: cols }}>
        {snapshot.options.map((option, i) => {
          const color = colorOf(option.colorId);
          const wrong = snapshot.wrongOptionIds.includes(option.id);
          return (
            <button key={`${snapshot.round}-${option.id}`} className={`cm-pot ${wrong ? "wrong" : ""}`} onClick={() => onSelect(option.id)} aria-label={L(`${i + 1}번 ${color.name}`, `${i + 1}: ${color.name}`)}>
              <kbd aria-hidden="true">{i + 1}</kbd>
              <PaintPot colorId={option.colorId} patterns={patterns} />
              <span>{color.name}</span>
            </button>
          );
        })}
      </div>

      {learning ? <div className="cm-footer"><span>{L('천천히 골라도 괜찮아요', 'Take all the time you need')}</span></div> : <div className="cm-footer" aria-live="polite">
        <span>{L("연속", "Streak")} <b className="cm-num">{snapshot.streak}</b></span>
        <span>{L("맞힌 개수", "Correct")} <b className="cm-num">{snapshot.totalCorrect}</b></span>
      </div>}

    </div>
  );
}
