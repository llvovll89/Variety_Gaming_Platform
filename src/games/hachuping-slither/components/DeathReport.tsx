import { L } from '../../../shared/lang';
import type { DeathSummary } from '../game/types';
import { WORLD_HALF, WORLD_SIZE } from '../game/constants';

export default function DeathReport({ death }: { death: DeathSummary }) {
  const opponent = death.opponentName ?? L('다른 뱀', 'another snake');
  const message = death.reason === 'wall' ? L('정원 경계에 부딪혔어요.', 'You hit the edge of the garden.')
    : death.reason === 'self' ? L('내 몸통에 부딪혔어요.', 'You ran into your own body.')
    : death.reason === 'body' ? L(`${opponent}의 몸통에 부딪혔어요.`, `You ran into the body of ${opponent}.`)
    : death.mutual ? L(`${opponent}와 정면충돌해 함께 탈락했어요.`, `You and ${opponent} crashed head-on and both went out.`)
    : L(`${opponent}와 머리가 부딪혀 탈락했어요.`, `You bumped heads with ${opponent} and went out.`);
  const tip = death.reason === 'wall' ? L('경계에 닿기 전에 안쪽으로 방향을 바꿔보세요.', 'Turn back in before you reach the edge.')
    : death.reason === 'self' ? L('크게 돌아 내 몸통과 거리를 벌려보세요.', 'Turn wide to keep clear of your own body.')
    : death.reason === 'body' ? L('상대 몸통을 가로지르지 않도록 여유 있게 돌아가세요.', 'Go around with room to spare instead of crossing a body.')
    : L('상대 머리가 가까워지면 옆으로 피해보세요.', 'When another head gets close, slip to the side.');
  const map = (value: number) => Math.max(4, Math.min(96, (value + WORLD_HALF) / WORLD_SIZE * 100));
  return <section className="slither-death-report" aria-label={L('사망 원인', 'How it ended')}>
    <h3>{message}</h3>
    <p>{tip}</p>
    <figure>
      <svg viewBox="0 0 100 100" role="img" aria-label={L('정원 전체 지도에서 충돌 위치', 'Where you crashed on the garden map')}>
        <rect x="1" y="1" width="98" height="98" rx="3" />
        <path d="M50 1V99M1 50H99" />
        <circle cx={map(death.position.x)} cy={map(death.position.y)} r="4" />
      </svg>
      <figcaption>{L('충돌 위치 · 정원 전체 지도', 'Crash site · whole garden')}<br/>{L('가로', 'X')} {Math.round(death.position.x).toLocaleString()} · {L('세로', 'Y')} {Math.round(death.position.y).toLocaleString()}<br/><small>{L('가운데가 (0, 0), 오른쪽·아래쪽이 +', 'Center (0, 0), + is right and down')}</small></figcaption>
    </figure>
  </section>;
}
