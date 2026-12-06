import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { QuestionIcon } from '@phosphor-icons/react/dist/icons/Question';
import { FastForwardIcon } from '@phosphor-icons/react/dist/icons/FastForward';
import { ArrowsClockwiseIcon } from '@phosphor-icons/react/dist/icons/ArrowsClockwise';
import { LockSimpleIcon } from '@phosphor-icons/react/dist/icons/LockSimple';
import { useRecords } from '../../platform/meta/api';
import { hasRewards, RewardStrip } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import type { GameProps } from '../../platform/types';
import { GameDialog } from '../../shared/kit/GameDialog';
import { HelpDialog } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { keyOf } from '../../shared/kit/keys';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import { toParticle } from '../../shared/korean';
import {
  BENCH, EVENTS, FACTIONS, FORMATIONS, MONARCHS, REROLL_COST, REWARDS, ROLES, STAR_MULT, SYNERGIES, UNIT_BY_ID, WAVES, waveName,
  type MonarchId, type RewardId,
} from './data';
import {
  analyze, buy, capOf, chooseReward, interestCap, move, newRun, onGrid, reroll, scoreOf, sell, startBattle, step, unitAt, unitValue,
  type Loc, type RunState, type Unit,
} from './engine';
import { cellAt, draw, drawBust, viewOf } from './render';
import './defense.css';

const GAME_ID = 'three-kingdoms-defense';
const UNLOCK_KEY = gameStorageKey(GAME_ID, 'unlocks-v1');

const KIT_THEME = {
  '--kit-surface': '#2a1812',
  '--kit-ink': '#f1e6cc',
  '--kit-muted': '#c4ae8c',
  '--kit-line': '#5e3d2a',
  '--kit-accent': '#d6a548',
  '--kit-on-accent': '#23140f',
  '--kit-radius': '8px',
  '--kit-backdrop': '#0b0605c8',
} as CSSProperties;

/** 시너지·사건·보상을 한 글자 인장으로. 같은 뜻은 늘 같은 글자다. */
const SEAL: Record<string, string> = {
  wei: '魏', shu: '蜀', wu: '吳', qun: '群', spear: '槍', cavalry: '騎', archer: '弓', strategist: '策',
  peach: '義', cottage: '廬', redcliff: '火', chain: '環', emperor: '帝', betrayal: '叛',
  fish: '魚', crane: '鶴', snake: '蛇',
};
const REWARD_SEAL: Record<RewardId, string> = { gold: '金', recruit: '才', tactics: '書', walls: '城', command: '統', crossbow: '弩', saddle: '鐙', fire: '炎', pike: '矛', granary: '糧' };
const sealColor = (key: string) => (key in FACTIONS ? FACTIONS[key as keyof typeof FACTIONS].color : key === 'risky' ? '#b8322a' : '#6b4a2e');

interface Unlocks { bestWave: number; cleared: boolean }
function readUnlocks(): Unlocks {
  try {
    const raw = JSON.parse(safeGetItem(UNLOCK_KEY) ?? 'null') as Partial<Unlocks> | null;
    return { bestWave: Number(raw?.bestWave) || 0, cleared: raw?.cleared === true };
  } catch { return { bestWave: 0, cleared: false }; }
}
const isUnlocked = (id: MonarchId, u: Unlocks) => id === 'liubei' || (id === 'caocao' ? u.bestWave >= 8 || u.cleared : u.cleared);

const HELP_PAGES = [
  {
    title: '성문 앞에 장수를 세워요',
    body: <ul className="td-help">
      <li>황건적이 진지 둘레의 길을 빙빙 돌아요. 왼쪽 성문 앞을 지날 때마다 성 HP가 깎이고, 쓰러뜨릴 때까지 계속 돌아요.</li>
      <li>정비 시간에 죽간(상점)에서 장수를 사고, 대기열의 장수를 눌러 격자에 세워요.</li>
      <li>같은 장수 셋이 모이면 저절로 합쳐져 ★이 올라요.</li>
      <li>준비가 끝나면 「출진」. 전투는 자동이에요.</li>
    </ul>,
  },
  {
    title: '어디에 세우느냐',
    body: <ul className="td-help">
      <li>창병은 사거리가 짧아 길에 붙은 바깥 칸에 둬야 닿아요. 기병은 주변 적까지 함께 베어요.</li>
      <li>궁병은 한 칸 안쪽에서도 닿고, 책사는 어디서든 성에 가장 가까운 적 셋을 동시에 쳐요.</li>
      <li>진지에 모양을 만들면 진형이 펼쳐져요: 어린진(오른쪽을 향한 삼각형), 학익진(V), 장사진(세로로 넷).</li>
    </ul>,
  },
  {
    title: '연의의 장면을 재현해요',
    body: <ul className="td-help">
      <li>유비·관우·장비가 함께 서면 「도원결의」. 주유·황개·제갈량이면 「적벽대전」의 화공이 터져요.</li>
      <li>여포와 동탁은 강하지만 위험한 조합이에요. 초선이 있으면 달라져요.</li>
      <li>웨이브를 넘기면 보상 셋 중 하나를 골라요. 금을 10 모을 때마다 이자가 붙어요.</li>
    </ul>,
  },
];

const sameLoc = (a: Loc | null, b: Loc | null) => !!a && !!b && a.kind === b.kind && (a.kind === 'grid' ? b.kind === 'grid' && a.r === b.r && a.c === b.c : b.kind === 'bench' && a.i === b.i);

function Portrait({ id, star = 1, className = 'td-portrait' }: { id: string; star?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawBust(ref.current, id, { star }); }, [id, star]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 메뉴의 군주 전신상. 깃발이 펄럭이도록 이 캔버스만 따로 움직인다. */
function Hero({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const loop = (now: number) => {
      drawBust(el, id, { full: true, t: calm ? 0 : now / 1000 });
      if (!calm) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return <canvas ref={ref} className="td-hero-figure" aria-hidden="true" />;
}

/** 상태창 능력치 막대. */
function StatBar({ label, value, max, text }: { label: string; value: number; max: number; text?: string }) {
  return (
    <div className="td-stat">
      <dt>{label}</dt>
      <dd><span className="td-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></span>{text ?? value}</dd>
    </div>
  );
}

function Seal({ k, glyph, on = true }: { k: string; glyph?: string; on?: boolean }) {
  return <span className="td-seal-mini" data-off={!on || undefined} style={{ '--td-seal': sealColor(k) } as CSSProperties} aria-hidden="true">{glyph ?? SEAL[k]}</span>;
}

export default function ThreeKingdomsDefenseApp({ onExit }: GameProps) {
  const records = useRecords();
  const [unlocks, setUnlocks] = useState(readUnlocks);
  const [monarch, setMonarch] = useState<MonarchId>('liubei');
  const [screen, setScreen] = useState<'menu' | 'playing'>('menu');
  const [, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(v => v + 1), []);
  const [selected, setSelected] = useState<Loc | null>(null);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const resultTitle = useId();

  const run = useRef<RunState | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = run.current;
  const over = s?.phase === 'won' || s?.phase === 'lost';
  const battling = s?.phase === 'battle';
  const running = screen === 'playing' && !paused && !help && !over;
  const clock = usePlayClock(running);
  const play = usePlayReport(clock, records, screen === 'playing' && !over);
  const analysis = s ? analyze(s) : null;
  const selectedRef = useRef(selected);
  const analysisRef = useRef(analysis);
  useEffect(() => { selectedRef.current = selected; analysisRef.current = analysis; });

  const say = useCallback((text: string) => setToast({ text, key: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const start = useCallback(() => {
    play.reset();
    run.current = newRun(monarch, (Math.random() * 2 ** 31) | 0);
    setSelected(null); setPaused(false); setRewards(null); setSpeed(1);
    setScreen('playing');
    refresh();
  }, [monarch, play, refresh]);

  const toMenu = useCallback(() => { play.flush(); run.current = null; setScreen('menu'); setPaused(false); }, [play]);

  useAutoPause({ active: screen === 'playing' && battling === true && !help, onPause: () => setPaused(true) });

  // 엔진이 쌓은 알림을 토스트로 꺼낸다.
  const drainNotes = useCallback(() => {
    const cur = run.current;
    if (cur && cur.notes.length) { say(cur.notes.join(' · ')); cur.notes = []; }
  }, [say]);

  // 그리기 + 전투 진행. 정비 중에도 진형 붓선과 깃발이 움직이도록 계속 그린다.
  useEffect(() => {
    if (screen !== 'playing') return;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const cur = run.current;
      if (!cur) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (running && cur.phase === 'battle') {
        step(cur, dt * speed);
        if (cur.phase !== 'battle' || now - hudAt > 150) { hudAt = now; drainNotes(); refresh(); }
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const box = el.getBoundingClientRect();
      if (el.width !== Math.round(box.width * dpr) || el.height !== Math.round(box.height * dpr)) {
        el.width = Math.round(box.width * dpr); el.height = Math.round(box.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sel = selectedRef.current;
      draw(ctx, viewOf(box.width, box.height), {
        state: cur, analysis: analysisRef.current ?? analyze(cur), t: now / 1000,
        selected: sel?.kind === 'grid' ? { r: sel.r, c: sel.c } : null,
        holding: !!sel && cur.phase === 'plan', calm, dpr,
      });
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [screen, running, speed, refresh, drainNotes]);

  /** 칸이나 대기열을 눌렀을 때: 고르기, 옮기기(맞바꾸기), 고르기 풀기. */
  const pickLoc = useCallback((loc: Loc) => {
    const cur = run.current;
    if (!cur) return;
    if (sameLoc(selected, loc)) { setSelected(null); return; }
    if (selected && cur.phase === 'plan' && unitAt(cur, selected)) {
      if (!move(cur, selected, loc)) say(`격자에는 ${capOf(cur)}명까지 세울 수 있어요. 웨이브가 지나면 늘어나요.`);
      setSelected(null);
      refresh();
      return;
    }
    setSelected(unitAt(cur, loc) ? loc : null);
  }, [selected, refresh, say]);

  const onCanvas = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const cell = cellAt(viewOf(box.width, box.height), event.clientX - box.left, event.clientY - box.top);
    if (cell) pickLoc({ kind: 'grid', ...cell });
    else setSelected(null);
  };

  const doBuy = useCallback((slot: number) => {
    const cur = run.current;
    if (!cur) return;
    const id = cur.shop[slot];
    if (!id) return;
    if (cur.gold < UNIT_BY_ID[id].cost) { say('금이 모자라요.'); return; }
    const result = buy(cur, slot);
    if (!result.ok) { say('대기열이 꽉 찼어요. 장수를 격자에 세우거나 팔아 주세요.'); return; }
    if (result.merged.length) say(result.merged.map(u => `${UNIT_BY_ID[u.id].name} ${'★'.repeat(u.star)}`).join(', ') + ' 합성!');
    refresh();
  }, [refresh, say]);

  const doReroll = useCallback(() => {
    const cur = run.current;
    if (!cur) return;
    if (!reroll(cur)) say('금이 모자라요.');
    refresh();
  }, [refresh, say]);

  const doSell = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    const unit = unitAt(cur, selected);
    if (unit && sell(cur, selected)) say(`${UNIT_BY_ID[unit.id].name} 내보냄 · 금 +${unitValue(unit)}`);
    setSelected(null);
    refresh();
  }, [selected, refresh, say]);

  const doBattle = useCallback(() => {
    const cur = run.current;
    if (!cur || cur.phase !== 'plan') return;
    if (onGrid(cur).length === 0) { say('격자에 장수를 한 명 이상 세워 주세요.'); return; }
    startBattle(cur);
    setSelected(null);
    drainNotes();
    refresh();
  }, [refresh, say, drainNotes]);

  const doReward = useCallback((i: number) => {
    const cur = run.current;
    if (!cur) return;
    chooseReward(cur, i);
    drainNotes();
    refresh();
  }, [refresh, drainNotes]);

  useEffect(() => {
    if (screen !== 'playing' || paused || help || over) return;
    const onKey = (event: KeyboardEvent) => {
      const cur = run.current;
      if (!cur || event.repeat) return;
      const key = keyOf(event);
      if (cur.phase === 'plan') {
        if (key >= '1' && key <= '5') { doBuy(Number(key) - 1); event.preventDefault(); }
        else if (key === 'r') { doReroll(); event.preventDefault(); }
        else if (key === 'Enter') { doBattle(); event.preventDefault(); }
        else if (key === 'x' && selected) { doSell(); event.preventDefault(); }
      } else if (cur.phase === 'reward' && key >= '1' && key <= '3') { doReward(Number(key) - 1); event.preventDefault(); }
      if (key === 'Escape' && selected) { setSelected(null); event.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, paused, help, over, selected, doBuy, doReroll, doBattle, doSell, doReward]);

  // 판이 끝나면 한 번만 기록하고 해금을 갱신한다.
  const reported = useRef<RunState | null>(null);
  useEffect(() => {
    const cur = run.current;
    if (!cur || !over || reported.current === cur) return;
    reported.current = cur;
    const cleared = cur.phase === 'won' ? WAVES : cur.wave - 1;
    setRewards(records.reportRun({
      mode: 'campaign',
      score: scoreOf(cur),
      durationMs: clock.elapsed(), reportedMs: play.reportedMs(),
      outcome: cur.phase === 'won' ? 'win' : 'lose',
      stats: { waves: cleared, kills: cur.stats.kills, star: cur.stats.bestStar, events: cur.stats.events.length, formations: cur.stats.formations.length },
    }));
    const next = { bestWave: Math.max(unlocks.bestWave, cleared), cleared: unlocks.cleared || cur.phase === 'won' };
    safeSetItem(UNLOCK_KEY, JSON.stringify(next));
    setUnlocks(next);
  }, [over, records, clock, play, unlocks]);

  if (screen === 'menu' || !s || !analysis) {
    const best = records.best('campaign');
    const chosen = MONARCHS.find(m => m.id === monarch)!;
    return (
      <div className="td-root td-root-menu" style={KIT_THEME}>
        <header className="td-top">
          <button type="button" className="td-icon" onClick={onExit} aria-label="게임 목록"><ArrowLeftIcon size={20} weight="bold" /></button>
          <span />
          <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
        </header>
        <main className="td-menu">
          <section className="td-stage" style={{ '--td-faction': FACTIONS[chosen.faction].color } as CSSProperties}>
            <div className="td-mountains" aria-hidden="true" />
            <Hero id={chosen.id} />
            <div className="td-hero">
              <p className="td-chapter">제1장 황건적의 난</p>
              <h1 className="td-title"><span>삼국</span><span>진형 디펜스</span></h1>
              <p className="td-lead">장수를 모아 진형을 짜고,<br />열다섯 차례 몰려오는 황건적에게서 성을 지켜요.</p>
            </div>
          </section>
          <section className="td-pick">
            <fieldset className="td-monarchs">
              <legend>군주를 고르세요</legend>
              {MONARCHS.map(m => {
                const open = isUnlocked(m.id, unlocks);
                return (
                  <button key={m.id} type="button" className="td-monarch" aria-pressed={monarch === m.id} disabled={!open}
                    style={{ '--td-faction': FACTIONS[m.faction].color } as CSSProperties} onClick={() => setMonarch(m.id)}>
                    <span className="td-monarch-face"><Portrait id={m.id} className="td-monarch-canvas" /></span>
                    <span className="td-monarch-text">
                      <b>{m.name}<small>{m.title}</small></b>
                      <span>{open ? m.text : <><LockSimpleIcon size={14} weight="bold" /> {m.unlock}하면 열려요</>}</span>
                    </span>
                  </button>
                );
              })}
            </fieldset>
            <button type="button" className="td-primary td-start" onClick={start}>{chosen.name}{toParticle(chosen.name)} 출진</button>
            <p className="td-note">{best === null ? '한 판은 10~15분이에요.' : `최고 ${best.toLocaleString()}점 · 가장 멀리 ${Math.min(WAVES, unlocks.bestWave)}웨이브`}</p>
          </section>
        </main>
        {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
      </div>
    );
  }

  const plan = s.phase === 'plan';
  const selUnit = selected ? unitAt(s, selected) : null;
  const selDef = selUnit ? UNIT_BY_ID[selUnit.id] : null;
  const selBuff = selUnit ? analysis.buffs.get(selUnit.uid) : undefined;
  const interest = Math.min(interestCap(s), Math.floor(s.gold / 10));
  const activeSyn = analysis.synergies.filter(x => x.count > 0).sort((a, b) => b.tier - a.tier || b.count - a.count);
  const owned = [...onGrid(s), ...s.bench.filter((x): x is Unit => !!x)];

  return (
    <div className="td-root" style={KIT_THEME}>
      <header className="td-top td-top-play">
        <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label="잠시 멈추고 메뉴 보기"><ArrowLeftIcon size={20} weight="bold" /></button>
        <div className="td-wave">
          <h1><b>{s.wave}</b><small>/{WAVES}</small> <span>{waveName(s.wave)}</span></h1>
          <ol className="td-scroll" aria-hidden="true">
            {Array.from({ length: WAVES }, (_, i) => (
              <li key={i} data-done={i + 1 < s.wave || undefined} data-now={i + 1 === s.wave || undefined} data-boss={[5, 10, 15].includes(i + 1) || undefined} />
            ))}
          </ol>
        </div>
        <div className="td-top-right">
          <button type="button" className="td-icon" aria-pressed={speed === 2} onClick={() => setSpeed(v => (v === 1 ? 2 : 1))} aria-label={speed === 2 ? '보통 빠르기로' : '두 배 빠르기로'}>
            <FastForwardIcon size={20} weight={speed === 2 ? 'fill' : 'regular'} />
          </button>
          <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
          <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label="잠시 멈추기"><PauseIcon size={20} weight="fill" /></button>
        </div>
      </header>

      <div className="td-hud" role="status">
        <span className="td-chip td-chip-hp" data-low={s.hp <= 5 || undefined}>
          <i className="td-ico td-ico-castle" aria-hidden="true" /><span className="td-chip-label">성</span>
          <b>{s.hp}</b><small>/{s.maxHp}</small>
          <span className="td-hpbar" aria-hidden="true"><i style={{ width: `${(s.hp / s.maxHp) * 100}%` }} /></span>
        </span>
        <span className="td-chip"><i className="td-ico td-ico-coin" aria-hidden="true" /><span className="td-chip-label">금</span><b>{s.gold}</b>{plan && interest > 0 && <small className="td-gain">이자 +{interest}</small>}</span>
        <span className="td-chip"><i className="td-ico td-ico-flag" aria-hidden="true" /><span className="td-chip-label">통솔</span><b>{onGrid(s).length}</b><small>/{capOf(s)}</small></span>
        {battling && <span className="td-chip td-chip-text"><span className="td-chip-label" data-show="">남은 적</span><b>{s.spawns.length - s.spawnIdx + s.enemies.length}</b></span>}
      </div>

      <main className="td-play">
        <div className="td-arena">
          <canvas ref={canvas} className="td-canvas" onPointerDown={onCanvas} aria-label="성문 앞 격자와 전장" />
          {toast && <p key={toast.key} className="td-toast" role="status">{toast.text}</p>}
        </div>

        <aside className="td-side" aria-label="전황" data-title="전황">
          {analysis.events.length > 0 && (
            <section>
              <h2>연의 사건</h2>
              <ul>{analysis.events.map(id => {
                const e = EVENTS.find(x => x.id === id)!;
                return <li key={id} className="td-row td-event" data-risky={e.risky || undefined}><Seal k={e.risky ? 'risky' : 'event'} glyph={SEAL[id]} /><span><b>{e.name}</b><em>{e.text}</em></span></li>;
              })}</ul>
            </section>
          )}
          {analysis.formations.length > 0 && (
            <section>
              <h2>진형</h2>
              <ul>{analysis.formations.map(f => <li key={f.id} className="td-row td-formation"><Seal k="formation" glyph={SEAL[f.id]} /><span><b>{f.name}</b><em>{FORMATIONS.find(x => x.id === f.id)!.text.split(' · ')[1]}</em></span></li>)}</ul>
            </section>
          )}
          <section>
            <h2>시너지</h2>
            {activeSyn.length === 0 ? <p className="td-empty">장수를 세우면 세력·병종 시너지가 보여요.</p> : (
              <ul>{activeSyn.map(x => {
                const syn = SYNERGIES.find(y => y.key === x.key)!;
                const goal = x.next ?? syn.tiers[syn.tiers.length - 1];
                return (
                  <li key={x.key} className="td-row td-syn" data-on={x.tier >= 0 || undefined}>
                    <Seal k={x.key} on={x.tier >= 0} />
                    <span>
                      <b>{x.name}<span className="td-pips" aria-label={`${x.count}/${goal}명`}>{Array.from({ length: goal }, (_, i) => <i key={i} data-on={i < x.count || undefined} />)}</span></b>
                      <em>{x.tier >= 0 ? syn.describe(x.tier) : `${x.next}명이면 ${syn.describe(0)}`}</em>
                    </span>
                  </li>
                );
              })}</ul>
            )}
          </section>
        </aside>

        <section className="td-dock" aria-label="정비">
          <div className="td-bench" role="group" aria-label="대기열" data-title="대기 장수">
            {Array.from({ length: BENCH }, (_, i) => {
              const unit = s.bench[i];
              const loc: Loc = { kind: 'bench', i };
              return (
                <button key={i} type="button" className="td-slot" aria-pressed={sameLoc(selected, loc)} onClick={() => pickLoc(loc)}
                  style={unit ? { '--td-faction': FACTIONS[UNIT_BY_ID[unit.id].faction].color } as CSSProperties : undefined}
                  aria-label={unit ? `대기열 ${i + 1}: ${UNIT_BY_ID[unit.id].name} ★${unit.star}` : `대기열 ${i + 1}: 빈 자리`}>
                  {unit && <><Portrait id={unit.id} star={unit.star} /><span className="td-slot-star" data-star={unit.star}>{'★'.repeat(unit.star)}</span><span className="td-slot-name">{UNIT_BY_ID[unit.id].name}</span></>}
                </button>
              );
            })}
          </div>

          {/* 정보 창은 모병 창 위에 겹친다. 창 높이가 바뀌면 전장 캔버스가 줄어 판이 다시 배치되고, 누르려던 칸이 손가락 밑에서 달아난다. */}
          <div className="td-trade">
          {selUnit && selDef && (
            <div className="td-info" style={{ '--td-faction': FACTIONS[selDef.faction].color } as CSSProperties}>
              <Portrait id={selUnit.id} star={selUnit.star} className="td-info-face" />
              <div className="td-info-body">
                <p className="td-info-name"><b>{selDef.name}</b> <span className="td-info-star" data-star={selUnit.star}>{'★'.repeat(selUnit.star)}</span></p>
                <p className="td-info-tags"><Seal k={selDef.faction} /> {FACTIONS[selDef.faction].name} <Seal k={selDef.role} /> {ROLES[selDef.role].name}</p>
                <dl className="td-info-stats">
                  <StatBar label="공격" value={Math.round(selDef.atk * STAR_MULT[selUnit.star] * (1 + (selBuff?.atk ?? 0)))} max={300} />
                  <StatBar label="속도" value={1 / (selDef.interval / (1 + (selBuff?.speed ?? 0)))} max={2.5} text={`${(selDef.interval / (1 + (selBuff?.speed ?? 0))).toFixed(2)}초`} />
                  <StatBar label="사거리" value={selDef.role === 'strategist' ? 5 : ROLES[selDef.role].range + (selBuff?.range ?? 0)} max={5} text={selDef.role === 'strategist' ? '어디든 3명' : `${ROLES[selDef.role].range + (selBuff?.range ?? 0)}칸`} />
                </dl>
                <p className="td-info-hint">{plan ? '빈 칸이나 다른 장수를 누르면 옮기거나 맞바꿔요.' : '전투 중에는 옮길 수 없어요.'}</p>
              </div>
              {plan && <button type="button" className="td-secondary td-sell" onClick={doSell}>내보내기<small>금 +{unitValue(selUnit)}</small></button>}
            </div>
          )}
            <div className="td-shop" role="group" aria-label="모병" data-title="모병" inert={!!selUnit}>
              {s.shop.map((id, slot) => {
                if (!id) return <span key={slot} className="td-slip" data-empty="" aria-hidden="true" />;
                const def = UNIT_BY_ID[id];
                const have = owned.filter(x => x.id === id && x.star === 1).length;
                return (
                  <button key={slot} type="button" className="td-slip" disabled={!plan} onClick={() => doBuy(slot)} data-tier={def.cost}
                    data-afford={s.gold >= def.cost || undefined} data-merge={have >= 2 || undefined}
                    style={{ '--td-faction': FACTIONS[def.faction].color } as CSSProperties}
                    aria-label={`${def.name}, ${FACTIONS[def.faction].name} ${ROLES[def.role].name}, 금 ${def.cost}${have ? `, ${have}장 보유` : ''}`}>
                    <span className="td-slip-face" aria-hidden="true"><Portrait id={id} className="td-slip-canvas" /></span>
                    <span className="td-slip-name" aria-hidden="true">{def.name}</span>
                    <span className="td-slip-foot" aria-hidden="true">
                      <span className="td-slip-cost">{def.cost}</span>
                      <span className="td-slip-role">{SEAL[def.role]}</span>
                    </span>
                    {have > 0 && <span className="td-slip-owned" aria-hidden="true">{have >= 2 ? '합성!' : '●'.repeat(have)}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="td-actions" data-title="명령">
            <button type="button" className="td-secondary" disabled={!plan} onClick={doReroll}>
              <ArrowsClockwiseIcon size={16} weight="bold" /> {s.freeRerolls > 0 ? '새로고침 무료' : <>새로고침 <i className="td-ico td-ico-coin td-ico-sm" aria-hidden="true" />{REROLL_COST}</>}
            </button>
            <button type="button" className="td-primary td-go" disabled={!plan} onClick={doBattle}>{battling ? '전투 중' : '출진'}</button>
          </div>
        </section>
      </main>

      {s.phase === 'reward' && !paused && !help && (
        <GameDialog label="전공 보상" onClose={() => undefined} dismissible={false}>
          <p className="td-reward-eyebrow">{s.wave}웨이브 방어 성공</p>
          <h2 className="kit-title td-reward-title">전공 보상을 하나 고르세요</h2>
          <div className="td-rewards">
            {s.rewardChoices.map((id, i) => (
              <button key={id} type="button" className="td-reward" data-kit-autofocus={i === 0 ? '' : undefined} onClick={() => doReward(i)}>
                <span className="td-reward-seal" aria-hidden="true">{REWARD_SEAL[id]}</span>
                <span className="td-reward-text"><b>{REWARDS[id].name}</b><span>{REWARDS[id].text}</span></span>
              </button>
            ))}
          </div>
        </GameDialog>
      )}

      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}

      {paused && !over && (
        <PauseDialog title="군막에서 잠시" summary={`${s.wave}웨이브 · 성 HP ${s.hp}`} onResume={() => setPaused(false)} onQuit={toMenu}
          onHelp={() => { setPaused(false); setHelp(true); }} quitLabel="출진 포기하고 나가기" />
      )}

      {over && !help && (
        <GameDialog labelledBy={resultTitle} onClose={toMenu}>
          <ResultPanel
            titleId={resultTitle}
            eyebrow={`${MONARCHS.find(m => m.id === s.monarch)!.name} · 제1장 황건적의 난`}
            headline={s.phase === 'won' ? '장각을 쓰러뜨렸습니다. 황건 평정!' : `${s.wave}웨이브에서 성문이 뚫렸습니다`}
            score={{ value: scoreOf(s), unit: '점' }}
            stats={[
              { label: '넘긴 웨이브', value: `${s.phase === 'won' ? WAVES : s.wave - 1}/${WAVES}` },
              { label: '물리친 적', value: s.stats.kills },
              { label: '연의 사건', value: s.stats.events.length ? s.stats.events.map(id => EVENTS.find(e => e.id === id)!.name).join(', ') : '없음' },
              { label: '펼친 진형', value: s.stats.formations.length ? s.stats.formations.map(id => FORMATIONS.find(f => f.id === id)!.name).join(', ') : '없음' },
            ]}
            rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="general" /> : undefined}
            primary={{ label: '다시 출진', onClick: start }}
            secondary={[{ label: '군주 다시 고르기', onClick: toMenu }]}
          />
        </GameDialog>
      )}
    </div>
  );
}
