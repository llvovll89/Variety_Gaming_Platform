import { L } from '../../../shared/lang';
/** 룬 레인저의 게임 방법. 첫 방문 때 한 번 뜨고, 일시정지 창에서 다시 볼 수 있다. */
/** 가로로 든 휴대폰에서는 넓게 펴서 스크롤 없이 다 보이게 한다. */
export const HELP_LOOK = 'survivor-dialog [@media(max-height:500px)]:w-[min(calc(100%-32px),700px)]! [@media(max-height:500px)]:p-3!';
export const HELP_PAGES = [{
  title: L('버티고, 성장하고, 보스를 잡으세요', 'Survive, grow and beat the bosses'),
  body: <ul className="list-disc space-y-2 break-keep pl-5 text-left text-sm leading-relaxed">
    <li>{L('지역마다 나오는 보스를 쓰러뜨리면 다음 지역으로 갑니다. 여섯 지역을 모두 되찾으면 승리해요.', 'Beat the boss of each region to move on. Take back all six regions to win.')}</li>
    <li>{L('WASD나 방향키로 움직입니다. 터치는 화면 아무 곳이나 누른 채 가고 싶은 쪽으로 밀어요.', 'Move with WASD or the arrow keys. On touch, press anywhere and push the way you want to go.')}</li>
    <li>{L('공격은 자동입니다. 사거리에 들어온 가까운 적을 노려요.', 'Attacks are automatic and aim at the closest enemy in range.')}</li>
    <li>{L('적이 남긴 구슬을 모아 레벨이 오르면 능력을 하나 고릅니다. 고르는 동안 전투는 멈춰요.', 'Collect the orbs enemies drop. Each level lets you pick one power, and the fight stops while you choose.')}</li>
    <li>{L('Esc나 P, 오른쪽 위 단추로 잠시 멈출 수 있어요. 하던 원정은 저절로 저장돼서 나중에 이어 할 수 있어요.', 'Pause with Esc, P or the button at the top right. Your expedition is saved as you play, so you can continue later.')}</li>
  </ul>,
}];
