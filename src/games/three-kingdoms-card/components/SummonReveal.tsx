import { L } from '../../../shared/lang';

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { DemoHero } from "../lib/demoGame";
import { RARITIES, catalogHero } from "../lib/heroCatalog";
import { HeroCard, rarityStyle } from "./HeroVisual";
import { prefersReducedMotion } from "../../../shared/kit/settings";

export default function SummonReveal({ heroes, onClose, onRoster }: { heroes: DemoHero[]; onClose: () => void; onRoster: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<"sealed" | "opening" | "revealed">("sealed");
  const highest = Math.max(...heroes.map(h => h.stars));
  useEffect(() => {
    dialog.current?.showModal();
    if (prefersReducedMotion()) setPhase("revealed");
  }, []);
  useEffect(() => {
    if (phase !== "opening") return;
    const timer = setTimeout(() => setPhase("revealed"), 2100);
    return () => clearTimeout(timer);
  }, [phase]);
  return <dialog ref={dialog} className={`summon-dialog summon-${phase}`} style={rarityStyle(highest)} onCancel={onClose} aria-labelledby="summon-heading">
    <div className="summon-particles" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</div>
    <div className="summon-top"><span>招賢 · {L('초현', 'The Call')}</span><button className="quiet-button" onClick={() => phase === "revealed" ? onClose() : setPhase("revealed")}>{phase === "revealed" ? L('닫기', 'Close') : L('연출 건너뛰기', 'Skip')}</button></div>
    {phase !== "revealed" ? <div className="seal-stage"><p>{L('천하의 인연이 모이는 곳', 'Where the land’s talent gathers')}</p><h2 id="summon-heading">{L('누가 당신의 부름에 응할까요?', 'Who will answer your call?')}</h2><div className="summon-ritual"><div className="ritual-ring ring-one" /><div className="ritual-ring ring-two" /><div className="ritual-ring ring-three" /><div className="summon-scroll"><span>招</span><span>賢</span><b>令</b></div></div><button className="seal-button" disabled={phase === "opening"} onClick={() => setPhase("opening")}>{phase === "opening" ? L('인연이 깨어납니다…', 'Someone stirs…') : L('봉인 열기', 'Open the seal')}</button><p className="ritual-hint">{L('모집 결과는 이미 저장되었습니다. 연출을 건너뛰어도 유지됩니다.', 'Your result is already saved. Skipping the scene does not change it.')}</p></div>
    : <div className="revealed-stage"><p className="reveal-tier">{highest >= 4 ? L(`${RARITIES[highest - 1].name}의 기운이 당신에게`, `${highest === 5 ? "A legendary" : "An epic"} officer comes to you`) : L('새로운 인연을 만났습니다', 'You met someone new')}</p><h2 id="summon-heading">{heroes.length === 1 ? L(`${heroes[0].name}, 합류`, `${heroes[0].name} joins you`) : L(`${heroes.length}명의 장수, 합류`, `${heroes.length} officers join you`)}</h2><div className={`reveal-cards ${heroes.length === 1 ? "single-reveal" : ""}`}>{heroes.map((hero, i) => <div className="revealed-card" key={hero.id} style={{ animationDelay: `${i * 110}ms` }}><HeroCard hero={hero} /></div>)}</div>{heroes.length === 1 && <p className="hero-quote">“{catalogHero(heroes[0].templateKey).quote}”</p>}<div className="reveal-actions"><button className="outline-button" onClick={onClose}>{L('다시 모집하기', 'Recruit again')}</button><button className="seal-button" onClick={onRoster}>{L('장수 명부에서 확인', 'See in Officers')}</button></div></div>}
  </dialog>;
}
