import { L } from '../../../shared/lang';
import type { UISnapshot } from '../game/types';

const hints = {
  ready: L('먼저 한 번 눌러 날아올라요.', 'Tap once to take off.'),
  wait: L('좋아요! 바로 연타하지 말고 조금 기다려요.', 'Good! Don’t tap again right away. Wait a little.'),
  tap: L('지금, 한 번 더 톡!', 'Now, tap again!'),
  quick: L('조금 빨랐어요. 새가 내려올 때까지 기다려요.', 'A bit early. Wait until the bird comes down.'),
  late: L('조금 늦었어요. 다음에는 조금 더 일찍 눌러요.', 'A bit late. Tap a little sooner next time.'),
  good: L('좋은 간격이에요! 이 리듬으로 이어가요.', 'Great timing! Keep that rhythm.'),
  complete: L('리듬을 익혔어요! 이제 모험을 시작해볼까요?', 'You’ve got the rhythm! Ready to set off?'),
};
export default function FlightPractice({ practice, onFlap, onStart, onMenu }: {
  practice: NonNullable<UISnapshot['practice']>; onFlap:()=>void; onStart:()=>void; onMenu:()=>void;
}) {
  return <section className="jump-practice" aria-label={L('첫 비행 연습', 'First flight practice')}>
    <div className="jump-practice-guide"><h2>{L('톡, 기다렸다가, 톡!', 'Tap, wait, tap!')}</h2><p>{L('화면 탭·Space로 날갯짓해요. 약 0.6초 간격으로 눌러 보세요.', 'Tap the screen or press Space to flap. Try about every 0.6 seconds.')}</p><p>{L('장애물과 점수 없이 연습해요. 위아래에 닿으면 가운데에서 다시 시작해요.', 'No obstacles and no score here. Touch the top or bottom and you start again from the middle.')}</p></div>
    <div className="jump-practice-controls">
      <p role="status">{hints[practice.feedback]}</p><p>{L('좋은 간격', 'Good timing')} {Math.min(3,practice.streak)} / 3</p>
      <button autoFocus className="jump-button jump-button-primary" onClick={onFlap}>{L('날갯짓', 'Flap')}</button>
      <button className="jump-button" onClick={onStart}>{practice.feedback==='complete'?L('모험 시작', 'Set off'):L('연습 건너뛰고 시작', 'Skip practice and start')}</button>
      <button className="jump-button" onClick={onMenu}>{L('메인 메뉴', 'Main menu')}</button>
    </div>
  </section>;
}
