import { L } from '../../shared/lang';
// 삼국 진형 디펜스 화면 조각: 초상·인장·등급표·툴팁·스킬 설명·결과 줄·전공·웨이브 알림·각성/등장 알림.
// 판 화면(ThreeKingdomsDefenseApp)과 도감(Codex)이 함께 쓴다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { SwordIcon } from '@phosphor-icons/react/dist/icons/Sword';
import { HandFistIcon } from '@phosphor-icons/react/dist/icons/HandFist';
import { TimerIcon } from '@phosphor-icons/react/dist/icons/Timer';
import { CrosshairIcon } from '@phosphor-icons/react/dist/icons/Crosshair';
import {
  AWAKEN, AWAKEN_ATK, AWAKEN_CHANCE, BIOS, type ChapterSeals, COUNTER, EVENTS, ENEMY_CLASSES, describeSkill, FACTIONS, GRADES, isTroop, keyStatOf, lookStar, MAX_GRADE, MYTH_COUNT, ROLES, ROLE_CYCLE, skillOf, skillTrigger,
  describeTrigger, ULT_GRADE, ULTIMATES, UNIT_BY_ID, unitColor, MYTH_ATK, MYTH_RANGE, MYTH_GRADE, type Buff, type EnemyClass, type Grade, type Role,
} from './data';
import { dealtRanking, NO_BUFF, statsOf, ultOpen, unitValue, type Dealt, type RunState } from './engine';
import { drawBust } from './render';
import { useReducedMotion } from '../../shared/kit/settings';

export const GAME_ID = 'three-kingdoms-defense';
/** 도감 수집을 남기는 기록 열쇠(아케이드 기록의 progress). */
export const collectKey = (unit: string) => `unit:${unit}`;
/** 뽑은 장수 소개가 떠 있는 시간(등급이 높을수록 길게). CSS의 --td-arrive와 맞춘다. */
export const arriveMs = (grade: number) => (grade >= MAX_GRADE - 1 ? 3200 : 2400);

/** 시너지·사건·보상을 한 글자 인장으로. 같은 뜻은 늘 같은 글자다. */
export const SEAL: Record<string, string> = {
  wei: '魏', shu: '蜀', wu: '吳', qun: '群', zhou: '戰', chu: '楚', west: '西', legend: '傳',
  sword: '劍', spear: '槍', cavalry: '騎', archer: '弓', strategist: '策',
  peach: '義', cottage: '廬', redcliff: '火', chain: '環', emperor: '帝', betrayal: '叛',
  tigers: '虎', guards: '衛', yiling: '夷', sevenfold: '擒', nanman: '蠻',
  host: '勢', might: '猛', swift: '速', lethal: '必', scheme: '奇', behead: '斬', reach: '遠', funds: '金', repair: '城', recruit: '賢', drill: '鍊',
  farewell: '別', hongmen: '宴', peerless: '霸', artofwar: '兵', rubicon: '渡', conquerors: '征',
  pillars: '柱', troy: '馬', archers: '箭',
  fish: '魚', crane: '鶴', snake: '蛇', square: '方',
  wine: '酒', heroes: '英', alliance: '盟',
  eastwind: '風', feint: '苦', changban: '坂',
};
export const sealColor = (key: string) => (key in FACTIONS ? FACTIONS[key as keyof typeof FACTIONS].color : key === 'risky' ? '#b8322a' : '#6b4a2e');



export function Portrait({ id, star = 1, className = 'td-portrait' }: { id: string; star?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawBust(ref.current, id, { star }); }, [id, star]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 도감 전신상. 숨 쉬고 이따금 무기를 휘두르도록 이 캔버스만 따로 움직인다(움직임 줄이기면 한 장만). */
export function Hero({ id, star, className }: { id: string; star?: number; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const loop = (now: number) => {
      drawBust(el, id, { full: true, star, t: calm ? undefined : now / 1000 });
      if (!calm) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [id, star, calm]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 한 글자 인장. plain이면 글자 없이 색 표식만(이름이 바로 옆에 붙는 전장 줄). */
export function Seal({ k, glyph, on = true, plain = false }: { k: string; glyph?: string; on?: boolean; plain?: boolean }) {
  return <span className="td-seal-mini" data-off={!on || undefined} data-plain={plain || undefined} style={{ '--td-seal': sealColor(k) } as CSSProperties} aria-hidden="true">{plain ? null : glyph ?? SEAL[k]}</span>;
}

export const round1 = (x: number) => Math.round(x * 10) / 10;
/** 등급 표: 등급 이름을 등급 빛깔로. */
export function GradeTag({ grade }: { grade: number }) {
  return <span className="td-grade" style={{ '--td-grade': GRADES[grade].color } as CSSProperties}>{GRADES[grade].name}</span>;
}
/** 사거리 글: 책사는 과녁 둘레를 함께 치고, 창병은 곁의 적을 함께 꿰뚫는다(관통 수는 과녁 포함). */
export const rangeText = (role: Role, range: number) => {
  const r = ROLES[role];
  return L(`${round1(range)}칸${r.splash ? ` · 범위 ${r.splash}` : ''}${r.pierce ? ` · 관통 ${r.pierce}` : ''}`, `${round1(range)}${r.splash ? ` · area ${r.splash}` : ''}${r.pierce ? ` · pierce ${r.pierce}` : ''}`);
};
/** 이 적 병과를 가장 잘 잡는(▲, 1.6배)·가장 못 잡는(▼, 0.6배) 우리 병과. */
export const rolesAgainst = (cls: EnemyClass) => ({
  strong: ROLE_CYCLE.filter(r => COUNTER[r][cls] === Math.max(...ROLE_CYCLE.map(x => COUNTER[x][cls]))),
  weak: ROLE_CYCLE.filter(r => COUNTER[r][cls] === Math.min(...ROLE_CYCLE.map(x => COUNTER[x][cls]))),
});
export const pct = (x: number) => `${x > 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;
/** 우두머리를 몇 웨이브 앞서 알리나(참고 게임과 같다). */
export const BOSS_AHEAD = 3;

/** 작은 확률을 소수 둘째 자리까지(0.25%처럼). 각성 확률을 도움말과 장수 창이 같은 꼴로 보인다. */
export function chancePct(p: number) { return `${+(p * 100).toFixed(2)}%`; }
/** 장수 병종의 상성 한 줄: 잘 잡는 적과 못 잡는 적. */
export function CounterLine({ role }: { role: Role }) {
  const e = (Object.entries(COUNTER[role]) as [EnemyClass, number][]).sort((p, q) => q[1] - p[1]);
  const up = e[0], down = e[e.length - 1];
  return (
    <p className="td-tip-counter">
      <span className="td-tip-counter-label">{L('상성', 'Matchup')}</span>
      {up && <span data-up="">{L('', 'vs ')}<b>{ENEMY_CLASSES[up[0]].name}</b>{L('에', '')} {pct(up[1])}</span>}
      {down && <span data-down="">{L('', 'vs ')}<b>{ENEMY_CLASSES[down[0]].name}</b>{L('에', '')} {pct(down[1])}</span>}
    </p>
  );
}

/** 마우스를 올린 장수. 화면 좌표(x, y)는 그 장수 위쪽 가운데, bottom은 아래 끝(위에 자리가 없을 때 아래로 뒤집는다). */
export interface Tip { id: string; grade: Grade; uid?: number; x: number; y: number; bottom: number; src: string }

/**
 * 유닛 정보 툴팁: 이름·등급, 세력·병종, 능력치, 그리고 장수면 스킬(한자 휘호가 이 창의 얼굴).
 * 격자 위 유닛은 시너지·진형 버프가 붙은 실제 값을 금색으로 보여 준다.
 */
export function UnitTip({ tip, buff, awake, id }: { tip: Tip; buff?: Required<Buff>; awake: boolean; id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, gap = 8;
    const left = Math.max(gap, Math.min(window.innerWidth - w - gap, tip.x - w / 2));
    const top = tip.y - h - gap >= gap ? tip.y - h - gap : Math.min(window.innerHeight - h - gap, tip.bottom + gap);
    setPos({ left, top });
  }, [tip]);
  const def = UNIT_BY_ID[tip.id];
  const troop = isTroop(tip.id);
  // 대기열 유닛은 격자 버프가 없지만, 각성은 그 장수 모두에게 붙는다.
  const base = statsOf(tip), st = statsOf(tip, buff ?? (awake ? { ...NO_BUFF, atk: AWAKEN_ATK[tip.grade] } : NO_BUFF));
  const up = (a: number, b: number) => (Math.abs(a - b) > 1e-6 ? '' : undefined);
  return (
    <div ref={ref} id={id} role="tooltip" className="td-tip" style={{ '--td-faction': unitColor(tip.id), left: pos?.left ?? -9999, top: pos?.top ?? 0 } as CSSProperties}>
      <p className="td-tip-name"><b>{def.name}</b><GradeTag grade={tip.grade} /><small className="td-tip-next">{L(`판매 ${unitValue(tip)}금`, `Sells for ${unitValue(tip)} gold`)}</small></p>
      {troop
        ? <p className="td-tip-bio">{L('이름 없는 병사예요. 같은 등급 셋을 합성하면 위 등급이 되고, 희귀부터는 장수가 나와요.', 'A nameless soldier. Merge three of the same grade for the next grade up; from Rare on, you get officers.')}</p>
        : <p className="td-tip-bio"><b>{BIOS[tip.id][0]}</b> {BIOS[tip.id][1]}</p>}
      <p className="td-tip-tags">{def.faction && <><Seal k={def.faction} plain />{FACTIONS[def.faction].name}</>}<Seal k={def.role} plain />{ROLES[def.role].name}</p>
      {!troop && <p className="td-tip-attrs"><span data-key={keyStatOf(def.role) === 'might' || undefined}>{L('무력', 'Might')} <b>{def.might}</b></span><span data-key={keyStatOf(def.role) === 'wit' || undefined}>{L('지력', 'Intellect')} <b>{def.wit}</b></span></p>}
      <CounterLine role={def.role} />
      <dl className="td-tip-stats">
        <div><dt><SwordIcon size={12} weight="fill" aria-hidden="true" />{L('공격력', 'Attack')}</dt><dd data-up={up(st.power, base.power)}>{Math.round(st.power)}</dd></div>
        <div><dt><HandFistIcon size={12} weight="fill" aria-hidden="true" />{L('한 대 피해', 'Per hit')}</dt><dd data-up={up(st.dmg, base.dmg)}>{Math.round(st.dmg)}</dd></div>
        <div><dt><TimerIcon size={12} weight="fill" aria-hidden="true" />{L('공격 간격', 'Interval')}</dt><dd data-up={up(st.interval, base.interval)}>{st.interval.toFixed(2)}{L('초', ' s')}</dd></div>
        <div><dt><CrosshairIcon size={12} weight="bold" aria-hidden="true" />{L('사거리', 'Range')}</dt><dd data-up={up(st.range, base.range)}>{rangeText(def.role, st.range)}</dd></div>
        <div><dt>{L('회심', 'Critical')}</dt><dd data-up={up(st.crit, base.crit)}>{Math.round(st.crit * 100)}%</dd></div>
      </dl>
      {!troop && <GeneralSkills id={tip.id} grade={tip.grade} awake={awake} />}
    </div>
  );
}

/** 장수의 스킬·특급 스킬·각성 무기(툴팁). 특급 스킬은 전설·고대, 또는 각성하면 쓴다. */
export function GeneralSkills({ id, grade, awake }: { id: string; grade: number; awake: boolean }) {
  const sk = skillOf(id, awake), ult = ULTIMATES[id], aw = AWAKEN[id];
  const ultOn = ultOpen(id, grade, awake);
  return (
    <>
      <div className="td-tip-skill">
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{describeTrigger(skillTrigger(id, awake))}</small></p>
        <p className="td-tip-skill-text">{describeSkill(sk)}</p>
        <p className="td-tip-lore">{L(`「${sk.lore}」`, `“${sk.lore}”`)}</p>
      </div>
      <div className="td-tip-skill td-tip-ult" data-on={ultOn || undefined}>
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>{ultOn ? L(`특급 · ${describeTrigger({ kind: 'cd', cd: ult.cd })}`, `Top-tier · ${describeTrigger({ kind: 'cd', cd: ult.cd })}`) : L('각성하면 특급 스킬', 'Top-tier skill once awakened')}</small></p>
        <p className="td-tip-skill-text">{describeSkill(ult)}</p>
      </div>
      <p className="td-tip-awaken" data-on={awake || undefined}>
        <span className="td-tip-awaken-seal" aria-hidden="true">覺</span>
        {awake
          ? <span><b>{aw.weapon}</b> {L(`각성 · 공격력 +${Math.round(AWAKEN_ATK[grade] * 100)}%, 스킬 강화`, `awakened · Attack +${Math.round(AWAKEN_ATK[grade] * 100)}%, stronger skill`)}</span>
          : <span>{L('각성 무기', 'Awakened weapon')} <b>{aw.weapon}</b><small lang="zh-Hant">{aw.hanja}</small> {L(`· 적을 쓰러뜨리면 ${chancePct(AWAKEN_CHANCE[grade])} 확률로 얻어요`, `· ${chancePct(AWAKEN_CHANCE[grade])} chance on each kill`)}</span>}
      </p>
    </>
  );
}

/** 전공 수: 1만이 넘으면 「1.2만」. */
export const dealtText = (n: number) => (n >= 1e4 ? L(`${round1(n / 1e4)}만`, n >= 1e6 ? `${round1(n / 1e6)}M` : `${round1(n / 1000)}K`) : Math.round(n).toLocaleString());
/** 판 전체 전공 1위(결과 창). 위 셋은 웨이브마다 보상 창에 나온다. */
/** 결과 화면의 전공: 판 전체에서 가장 많이 깎은 셋을 초상·막대·몫으로. 이 판의 주인공들이다. */
export function ResultRanks({ s }: { s: RunState }) {
  const all = dealtRanking(s, 'total');
  const sum = all.reduce((n, x) => n + x.amount, 0);
  if (all.length === 0) return <span className="td-res-none">{L('없음', 'None')}</span>;
  return (
    <ol className="td-res-ranks">
      {all.slice(0, 3).map((x, i) => (
        <li key={x.id} style={{ '--td-faction': unitColor(x.id) } as CSSProperties}>
          <Portrait id={x.id} star={lookStar(UNIT_BY_ID[x.id].grade)} className="td-res-face" />
          <span className="td-res-rank-text"><b>{i + 1}. {UNIT_BY_ID[x.id].name}</b><small>{dealtText(x.amount)} · {Math.round((x.amount / sum) * 100)}%</small></span>
          <span className="td-res-bar" aria-hidden="true"><i style={{ width: `${(x.amount / all[0].amount) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
}
/** 찍은 평정 도장의 이름. 위험은 켠 수가 늘면 새 이름이 되어 결과 창에 다시 알린다. */
export function sealNames({ won, hard, risk }: ChapterSeals): string[] {
  return [...(won ? [L('평정', 'Pacified')] : []), ...(hard ? [L('어려움 평정', 'Hard')] : []), ...(risk ? [L(`위험 ${risk} 평정`, `Risk ${risk}`)] : [])];
}
/** 메뉴의 고른 장 아래: 평정 도장 셋. 못 찍은 것은 점선 테로 비워 둔다. */
export function ChapterSealRow({ seals }: { seals: ChapterSeals }) {
  const rows = [
    { on: seals.won, mark: '平', name: L('평정', 'Pacified'), how: L('쉬움이나 어려움으로 이 장을 평정', 'Pacify this chapter on Easy or Hard') },
    { on: seals.hard, mark: '難', name: L('어려움', 'Hard'), how: L('어려움으로 평정', 'Pacify it on Hard') },
    { on: seals.risk > 0, mark: '險', name: seals.risk ? L(`위험 ${seals.risk}`, `Risk ${seals.risk}`) : L('위험', 'Risk'), how: L('위험 조건을 켜고 평정(가장 많이 켠 수)', 'Pacify it with risks on (your most at once)') },
  ];
  return (
    <ul className="td-seals" aria-label={L('평정 도장', 'Chapter seals')}>
      {rows.map(r => (
        <li key={r.mark} data-on={r.on || undefined} title={r.how}>
          <span lang="zh-Hant" aria-hidden="true">{r.mark}</span>{r.name}
          <i className="td-sr">{r.on ? L('받음', 'earned') : L('아직 없음', 'not yet')}. {r.how}</i>
        </li>
      ))}
    </ul>
  );
}

/** 결과 화면의 이름 줄(각성·사건·진형·책략): 꼬리표로 늘어놓고, 없으면 「없음」. */
export function ResultChips({ items }: { items: string[] }) {
  if (items.length === 0) return <span className="td-res-none">{L('없음', 'None')}</span>;
  return <span className="td-res-chips">{items.map(x => <i key={x}>{x}</i>)}</span>;
}


/**
 * 전공(데미지 미터): 장수마다 실제로 깎은 적 체력. 이번 웨이브와 판 전체를 바꿔 본다.
 * 막대 길이는 1위 대비, 색은 세력 색(병사는 흙빛). 같은 장수 여럿, 같은 병종 병사들은 한 줄로 모인다.
 */
export function Meter({ s }: { s: RunState }) {
  const [by, setBy] = useState<keyof Dealt>('wave');
  const all = dealtRanking(s, by);
  const sum = all.reduce((t, x) => t + x.amount, 0);
  const rows = all.slice(0, 8);
  const top = rows[0]?.amount ?? 1;
  return (
    <section className="td-meter" data-live={s.phase === 'battle' || undefined}>
      <h2>{L('전공', 'Damage')}</h2>
      <div className="td-meter-tabs" role="group" aria-label={L('전공을 셀 범위', 'Damage range')}>
        <button type="button" aria-pressed={by === 'wave'} onClick={() => setBy('wave')}>{L('이번 웨이브', 'This wave')}</button>
        <button type="button" aria-pressed={by === 'total'} onClick={() => setBy('total')}>{L('판 전체', 'Whole run')}</button>
      </div>
      {rows.length === 0 ? <p className="td-empty">{L('싸움이 시작되면 장수마다 깎은 적 체력이 쌓여요.', 'Once the battle starts, the damage each unit deals adds up here.')}</p> : (
        <ol className="td-meter-list">{rows.map(x => {
          const def = UNIT_BY_ID[x.id];
          return (
            <li key={x.id} style={{ '--td-faction': unitColor(def.id) } as CSSProperties}>
              <span className="td-meter-name">{def.name}</span>
              <span className="td-meter-bar" aria-hidden="true"><i style={{ width: `${(x.amount / top) * 100}%` }} /></span>
              <b>{dealtText(x.amount)}</b>
              <small>{Math.round((x.amount / sum) * 100)}%</small>
            </li>
          );
        })}</ol>
      )}
    </section>
  );
}


/**
 * 웨이브가 열릴 때 전장 가운데 위에 잠깐 뜨는 알림. 우두머리 웨이브는 붉은 테와 이름.
 * 띄워 두는 시간은 CSS 애니메이션(2.2초)이 정하고, 끝나면 onDone. 일시정지·도움말·각성 알림에 가려진 동안은
 * 애니메이션을 멈춰 두었다가 이어 간다(타이머로 재면 가려졌다 다시 뜰 때 짧게 잘렸다).
 */
export function WaveCall({ wave, cls, bosses, trait, hold, onDone }: { wave: number; cls: string; bosses: string[]; trait?: string; hold: boolean; onDone: () => void }) {
  return (
    <div className="td-wavecall" role="status" data-boss={bosses.length > 0 || undefined} data-hold={hold || undefined}
      onAnimationEnd={e => { if (e.target === e.currentTarget) onDone(); }}>
      <span className="td-wavecall-seal" lang="zh-Hant" aria-hidden="true">第{wave}波</span>
      <b>{L(`${wave}웨이브`, `Wave ${wave}`)}</b>
      <span className="td-wavecall-sub">{bosses.length > 0 ? L(`우두머리 ${bosses.join('·')} 등장!`, `Boss: ${bosses.join(' & ')}!`) : L(`${cls} 부대가 몰려옵니다`, `${cls} troops are coming`)}</span>
      {trait && <span className="td-wavecall-trait">{trait}</span>}
    </div>
  );
}

/**
 * 연의 사건 알림(v2.0 12단계): 사건이 판에서 처음 설 때 한 번, 전장 위쪽에 두 글자 도장·이름·함께 선 장수·효과가 뜬다.
 * 그 뒤로 펼칠 때마다는 펼친 장수 머리 위 이름표만(전장을 자주 가리지 않게). 위험한 사건(양부의 칼)은 붉은 테.
 * 웨이브 알림처럼 CSS 애니메이션(2.6초)이 끝나면 onDone, 가려진 동안(hold)은 멈춰 둔다. 누를 수 없다.
 */
export function EventCall({ id, hold, onDone }: { id: string; hold: boolean; onDone: () => void }) {
  const ev = EVENTS.find(e => e.id === id);
  if (!ev) return null;
  return (
    <div className="td-eventcall" role="status" data-risky={ev.risky || undefined} data-hold={hold || undefined}
      onAnimationEnd={e => { if (e.target === e.currentTarget) onDone(); }}>
      <span className="td-eventcall-seal" lang="zh-Hant" aria-hidden="true">{ev.hanja}</span>
      <div className="td-eventcall-body">
        <p className="td-eventcall-kind">{ev.risky ? L('위험한 연의 사건', 'Dangerous Romance event') : L('연의 사건', 'Romance event')}</p>
        <b>{ev.name}</b>
        <p className="td-eventcall-faces" aria-label={ev.members.map(m => UNIT_BY_ID[m]?.name ?? m).join(L('·', ', '))}>
          {ev.members.map(m => <Portrait key={m} id={m} star={lookStar(UNIT_BY_ID[m]?.grade ?? 1)} className="td-eventcall-face" />)}
        </p>
        <p className="td-eventcall-text">{ev.text}</p>
      </div>
    </div>
  );
}

/**
 * 각성 알림: 전장 위에 크게 뜬다. 무기 이름(한자 휘호)이 이 창의 얼굴이고, 무엇이 강해졌는지 한 줄로.
 * 싸움을 멈추지 않는다.
 */
export function AwakenBanner({ id }: { id: string }) {
  const def = UNIT_BY_ID[id];
  const aw = AWAKEN[id];
  return (
    <div className="td-awaken" role="status" data-tier={def.grade >= MAX_GRADE ? 'ancient' : def.grade >= MAX_GRADE - 1 ? 'legend' : 'rare'} style={{ '--td-faction': unitColor(id), '--td-grade': GRADES[def.grade].color } as CSSProperties}>
      <span className="td-awaken-art"><span className="td-awaken-rays" aria-hidden="true" /><Portrait id={id} star={lookStar(def.grade)} className="td-awaken-face" /></span>
      <div className="td-awaken-body">
        <p className="td-awaken-head"><span className="td-awaken-seal" aria-hidden="true">覺醒</span><b>{L(`${def.name} 각성!`, `${def.name} awakens!`)}</b></p>
        <p className="td-awaken-weapon"><span lang="zh-Hant">{aw.hanja}</span>{aw.weapon}</p>
        <p className="td-awaken-text">{L(`공격력 +${Math.round(AWAKEN_ATK[def.grade] * 100)}% · 「${skillOf(id).name}」 강화`, `Attack +${Math.round(AWAKEN_ATK[def.grade] * 100)}% · stronger “${skillOf(id).name}”`)}{def.grade < ULT_GRADE && L(` · 특급 「${ULTIMATES[id].name}」`, ` · top-tier “${ULTIMATES[id].name}”`)}</p>
        <p className="td-awaken-lore">{L(`「${aw.lore}」`, `“${aw.lore}”`)}</p>
      </div>
    </div>
  );
}

/**
 * 뽑은 장수 소개: 전장 가운데에 초상·이름·등급·스킬·한 줄 소개가 떴다가 사라진다. 각성 알림의 틀을 같이 쓴다.
 * 싸움도 손도 막지 않는다(누를 수 없고, 다음 장수를 뽑으면 바로 바뀐다).
 */
export function ArriveBanner({ id, grade }: { id: string; grade: number }) {
  const def = UNIT_BY_ID[id];
  const skill = skillOf(id);
  return (
    <div className="td-awaken td-arrive" role="status" data-tier={grade >= MAX_GRADE ? 'ancient' : grade >= MAX_GRADE - 1 ? 'legend' : 'rare'}
      style={{ '--td-faction': unitColor(id), '--td-grade': GRADES[grade].color, '--td-arrive': `${arriveMs(grade)}ms` } as CSSProperties}>
      <span className="td-awaken-art"><span className="td-awaken-rays" aria-hidden="true" /><Portrait id={id} star={lookStar(grade)} className="td-awaken-face" /></span>
      <div className="td-awaken-body">
        <p className="td-awaken-head"><span className="td-awaken-seal" lang="zh-Hant" aria-hidden="true">{grade === MYTH_GRADE ? '神話' : '登場'}</span><b>{def.name} {grade === MYTH_GRADE ? L('신화 탄생', 'becomes a myth') : L('등장', 'arrives')}</b><GradeTag grade={grade} /></p>
        <p className="td-arrive-tags td-info-tags">
          {def.faction && <span><Seal k={def.faction} plain />{FACTIONS[def.faction].name}</span>}
          <span><Seal k={def.role} plain />{ROLES[def.role].name}</span>
          <span>{keyStatOf(def.role) === 'wit' ? L(`지력 ${def.wit}`, `Intellect ${def.wit}`) : L(`무력 ${def.might}`, `Might ${def.might}`)}</span>
        </p>
        {grade === MYTH_GRADE
          ? <p className="td-awaken-text"><b>★7</b> {L(`같은 장수 ${MYTH_COUNT}명이 하나로 · 공격력 ×${MYTH_ATK}, 사거리 ×${MYTH_RANGE}`, `${MYTH_COUNT} of the same officer became one · Attack ×${MYTH_ATK}, range ×${MYTH_RANGE}`)}{def.grade < ULT_GRADE && L(` · 특급 「${ULTIMATES[id].name}」`, ` · top-tier “${ULTIMATES[id].name}”`)}</p>
          : <p className="td-awaken-text"><b>{skill.name}</b> {describeSkill(skill)}</p>}
        <p className="td-awaken-lore">{BIOS[id][1]}</p>
      </div>
    </div>
  );
}
