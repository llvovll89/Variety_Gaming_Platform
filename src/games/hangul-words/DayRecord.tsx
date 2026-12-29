import { useEffect, useState } from 'react';
import { summarize, untilNextWord, type Days } from './days';

/** 오늘의 낱말 기록: 연속, 정답률, 몇 번 만에 맞혔는지. mark는 막대에서 강조할 횟수(방금 푼 결과). */
export function DayRecord({ days, today, mark }: { days: Days; today: string; mark?: number }) {
  const { current, best, played, wins, counts } = summarize(days, today);
  if (!played) return null;
  const most = Math.max(1, ...counts);
  return (
    <section className="hw-record" aria-label="내 기록">
      <dl>
        <div><dt>연속</dt><dd>{current}<small>일</small></dd></div>
        <div><dt>최고 연속</dt><dd>{best}<small>일</small></dd></div>
        <div><dt>도전한 날</dt><dd>{played}<small>일</small></dd></div>
        <div><dt>정답률</dt><dd>{Math.round(wins / played * 100)}<small>%</small></dd></div>
      </dl>
      <ol aria-label="몇 번 만에 맞혔나">
        {counts.map((count, i) => (
          <li key={i} data-mark={mark === i + 1 || undefined}>
            <span aria-hidden="true">{i + 1}</span>
            <span className="hw-bar" aria-hidden="true"><i style={{ width: `${count / most * 100}%` }} /></span>
            <b aria-hidden="true">{count}</b>
            <span className="hw-sr">{i + 1}번 만에 {count}일</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 다음 낱말까지 남은 시간. 분이 바뀌는 만큼만 다시 센다. */
export function NextWord() {
  const [left, setLeft] = useState(() => untilNextWord(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(untilNextWord(new Date())), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return <p className="hw-next">다음 낱말까지 <b>{left}</b></p>;
}
