import { L } from '../../shared/lang';
import { Ghost, ArrowCounterClockwise, ArrowRight, Clock, Play } from '@phosphor-icons/react';
import { TimeRun, same } from './engine';

export function tutorialStep(run:TimeRun){return run.echoes.some(trace=>same(trace[trace.length-1],run.level.plates[0]))?2:same(run.player,run.level.plates[0])?1:0;}
export function TutorialGuide({run}:{run:TimeRun}){
  const step=tutorialStep(run),lines=[[L('A 발판까지 이동하세요', 'Go to plate A'),L('바닥의 A 원을 눌러 이동하거나 방향 버튼을 사용하세요.', 'Tap the A circle on the floor, or use the direction buttons.')],[L('A 위에서 「지금 되감기」를 누르세요', 'On A, press “Rewind now”'),L('내가 출발점으로 돌아가고, 방금 움직인 내가 유령으로 남아요.', 'You go back to the start, and what you just did stays as an echo.')],[L('유령이 A를 밟으면 열린 문을 지나 출구로!', 'When the echo is on A, go through the gate to the exit!'),L('유령은 A에 계속 서 있어요. 나는 오른쪽의 빛나는 출구로 이동하세요.', 'The echo keeps standing on A. Head for the glowing exit on the right.')]];
  return <section className="ts-tutorial-guide" aria-label={L('첫 방 따라하기', 'Guided first room')} aria-live="polite"><span>{L('따라하기', 'Guide')} {step+1} / 3 · {L('시간 제한 없는 연습', 'practice with no time limit')}</span><b>{lines[step][0]}</b><p>{run.echoes.length&&step<2?L('발판 밖에서 되감았어요. A까지 이동한 뒤 발판 위에서 다시 되감아 주세요.', 'You rewound off the plate. Go to A and rewind while standing on it.'):lines[step][1]}</p><div>{lines.map((_,i)=><i key={i} className={i<=step?'is-complete':''}/>)}</div></section>;
}
export function HowToPlay({onPractice,onClose}:{onPractice:()=>void;onClose:()=>void}){
  return <>
    <span className="ts-eyebrow">{L('혼자가 아니라, 과거의 나와 함께', 'Not alone, but with your past self')}</span>
    <h2>{L('유령에게 발판을 맡기세요', 'Leave the plate to an echo')}</h2>
    <p>
      {L('목표는 ', 'Your goal is to ')}
      <b>{L('빛나는 출구로 탈출', 'escape by the glowing exit')}</b>
      {L('하는 거예요.', '.')}
      <br/>
      {L('발판에서 내려오면 문이 닫히니까,', 'The gate shuts when you step off the plate,')}
      <br/>
      {L('과거의 나를 남겨 문을 열어 두는 게임입니다.', 'so you leave a past self there to hold it open.')}
    </p>
    <div className="ts-guide-example" aria-label={L('발판에 나를 남기고 출구로 이동', 'Leave yourself on the plate and go to the exit')}>
      <span><Ghost size={28}/><b>{L('과거의 나', 'Past me')}</b><small>{L('A 발판 지키기', 'Stays on plate A')}</small></span>
      <ArrowRight size={25}/>
      <span><Play size={28}/><b>{L('지금의 나', 'Present me')}</b><small>{L('열린 문으로 탈출', 'Leaves by the open gate')}</small></span>
    </div>
    <ol className="ts-guide-steps">
      <li>
        <b>{L('먼저 A 발판까지 이동', 'Go to plate A first')}</b>
        <span>{L('원하는 바닥 칸을 누르거나 방향 버튼으로 움직이세요.', 'Tap any floor tile or use the direction buttons.')}</span>
      </li>
      <li>
        <b>{L('발판 위에서 「지금 되감기」', '“Rewind now” on the plate')}</b>
        <span>{L('나는 처음으로 돌아가고, 유령이 방금 경로를 따라와요.', 'You return to the start, and an echo follows the path you just took.')}</span>
      </li>
      <li>
        <b>{L('유령이 발판에 서면 출구로 이동', 'Go to the exit once the echo is on the plate')}</b>
        <span>{L('일찍 되감으면 유령은 남은 시간 동안 마지막 칸에 머물러요.', 'If you rewind early, the echo waits on its last tile for the rest of the time.')}</span>
      </li>
    </ol>
    <div className="ts-guide-notes">
      <p><Clock size={17}/>{L('일반 방은 10초마다 자동으로 되감겨요.', 'Normal rooms rewind by themselves every 10 seconds.')}</p>
      <p><ArrowCounterClockwise size={17}/>{L('실수하면 마지막 유령을 지우거나 방을 다시 시작하세요.', 'Made a mistake? Remove the last echo or restart the room.')}</p>
      <p>
        {L('고급 방의 유령 전용 발판은 도착 후 2초만 켜져요. 붉은 발판은 비워 두고, 시간 문은 표시된 구간에 통과하세요.', 'In advanced rooms, echo-only plates stay on for just 2s after arrival. Keep red plates empty, and pass timed gates in the window shown.')}
      </p>
      <p>
        {L('보라색 불안정 결정은 되감으면 사라집니다. 한 번의 10초 안에 모아 탈출하세요.', 'Purple unstable crystals are lost when you rewind. Take them and escape in one 10-second run.')}
      </p>
      <p>
        {L('2막에서는 잔상이 빛을 막아 줍니다. 등 가까이에 선 잔상부터 그 뒤쪽은 안전해요.', 'In act 2, echoes block the light. From the echo’s tile onward, away from the lamp, you are safe.')}
      </p>
      <p>
        {L('스위치 S는 누가 밟든 켜짐과 꺼짐이 바뀌고, 되감으면 꺼짐에서 시작해요. 문은 이름표에 적힌 상태일 때 열립니다.', 'Switch S flips whoever steps on it, and starts off after a rewind. A gate opens in the state written on its label.')}
      </p>
      <p>
        {L('별 3개는 목표 되감기 횟수 이하로, 레이저 접촉과 해법 힌트 없이 완료해야 해요.', 'For 3 stars, stay within the target number of rewinds, with no laser hits and no solution hint.')}
      </p>
      <p>{L('처음엔 시간 제한 없는 따라하기로 천천히 배울 수 있어요.', 'Start with the guided room. It has no time limit.')}</p>
    </div>
    <button className="ts-primary" onClick={onPractice}>{L('첫 방 따라하기', 'Guided first room')}<ArrowRight size={20}/></button>
    <button className="ts-erase" onClick={onClose}>{L('설명 닫기', 'Close')}</button>
  </>;
}
