import { L } from '../../shared/lang';
import type { Crystal, Gate, Laser, Level, Plate, Point, Switch } from './engine';

/**
 * 2막 "열한 번째 초"(방 10~15). 새 장치는 두 가지다.
 * - 그늘: `shade` 레이저는 잔상이 선 칸에서 끊긴다. 그 칸과 뒤쪽은 안전하다.
 * - 스위치: 누가 밟든(잔상도) 켜짐과 꺼짐이 뒤바뀐다. 되감으면 꺼짐에서 다시 시작한다.
 *
 * 방은 가로 11, 세로 7의 글자 지도로 적는다. `#` 벽, `@` 출발, `E` 출구, `.`과 `=` 바닥(`=`는 빛이 지나는 길).
 * 나머지 글자는 `at()`으로 자리를 찾는 데만 쓴다.
 */
const SECOND = 60;
const LOOP = SECOND * 10;

function plan(rows: string[]) {
  const cells = rows.flatMap((row, y) => [...row].map((char, x) => ({ char, x: x + 1, y: y + 1 })));
  const at = (char: string): Point => {
    const cell = cells.find(c => c.char === char);
    if (!cell) throw new Error(`Room map has no ${char}`);
    return { x: cell.x, y: cell.y };
  };
  return { at, start: at('@'), exit: at('E'), walls: cells.filter(c => c.char === '#').map(({ x, y }) => ({ x, y })) };
}

/** 가로로 뻗는 빛. `from`이 등 바로 앞 칸이고 `to`까지 이어진다. */
function ray(y: number, from: number, to: number, rule: Partial<Laser> = {}): Laser {
  const step = Math.sign(to - from);
  const cells = Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => ({ x: from + i * step, y }));
  return { cells, period: LOOP, active: LOOP, offset: 0, shade: true, ...rule };
}
/** `tick`부터 10초가 끝날 때까지 켜져 있는 빛. */
const litFrom = (tick: number): Partial<Laser> => ({ active: LOOP - tick, offset: LOOP - tick });

const echoPlate = (id: string, p: Point, color: string): Plate => ({ ...p, id, color, echoOnly: true });
const lever = (p: Point): Switch => ({ ...p, id: 'S' });
const gate = (p: Point, rule: Partial<Gate> = {}): Gate => ({ ...p, plates: [], ...rule });
const ON = { id: 'S', on: true }, OFF = { id: 'S', on: false };

const shield = plan([
  '#######....',
  '#######.E..',
  '##########G',
  '##=========',
  '##.########',
  '....@......',
  '...........',
]);
const relay = plan([
  '...E.......',
  '#G#########',
  '#=========#',
  '#########.#',
  '#..@....#.#',
  '#.#######H#',
  '#=========#',
]);
const click = plan([
  '....#...#..',
  '..S.#...#.E',
  '....#...#..',
  '....G...H..',
  '....#...#..',
  '.@..#...#..',
  '....#...#..',
]);
const offbeat = plan([
  '...#...#.#.',
  '.S.#...#.#E',
  '...#...H.#.',
  '...G...#.#.',
  '...#...#.I.',
  '.@.#.A.#.#.',
  '...#...#.#.',
]);
const shadeSwitch = plan([
  '...##.E..H.',
  '.A.#######.',
  '...#B=====G',
  '...#.######',
  '...#.......',
  '.@.I...S...',
  '...#.......',
]);
const eleventh = plan([
  '...#....#..',
  'A.S#..E.Hc.',
  '...######..',
  '..#=====G..',
  '....#####..',
  '.@.....B#d.',
  '........#..',
]);

const room = (map: ReturnType<typeof plan>, rest: Omit<Level, 'start' | 'exit' | 'walls' | 'lasers' | 'crystals' | 'plates'> & Partial<Level>): Level =>
  ({ start: map.start, exit: map.exit, walls: map.walls, plates: [], lasers: [], crystals: [], ...rest });

const unstable = (id: string, p: Point): Crystal => ({ ...p, id, volatile: true });

export const ACT2: Level[] = [
  room(shield, {
    name: L('빛을 막는 나', 'Standing in the Light'),
    subtitle: L('과거의 내가 만들어 준 그늘', 'A shade made by my past self'),
    story: L('시계가 열한 번째 초로 넘어가자 처음 보는 복도가 열렸다. 끝까지 뻗은 빛 앞에서, 루프는 먼저 간 자신의 등을 떠올렸다.', 'As the clock moved into the eleventh second, an unknown hallway opened. Facing a light that filled it end to end, Loop thought of the back of an earlier self.'),
    briefing: L('빛은 2.5초부터 끝까지 켜집니다 · 잔상이 선 칸부터 뒤쪽은 안전 · 위쪽 문은 3초부터', 'The light is on from 2.5s to the end · Safe from the echo’s tile onward · The upper gate opens at 3s'),
    hint: L('빛이 켜지기 전에 복도 왼쪽 끝, 등 바로 앞 칸에 서서 되감으세요. 잔상이 빛을 막는 동안 복도를 지나 위쪽 문으로 나가세요.', 'Before the light comes on, stand at the left end of the hallway, right in front of the lamp, and rewind. While the echo blocks the light, walk the hallway and leave by the upper gate.'),
    memory: L('기억 05 · 열한 번째 초에는 먼저 지나간 사람이 있었다. 벽에는 누군가 빛을 막고 섰던 그림자가 남아 있었다.', 'Memory 05 · Someone had passed through the eleventh second before. A shadow stayed on the wall where they had stood against the light.'),
    lasers: [ray(4, 3, 11, litFrom(150))],
    gates: [gate(shield.at('G'), { window: [180, LOOP] })],
    par: 1, echoLimit: 2,
  }),
  room(relay, {
    name: L('그늘 릴레이', 'Shade Relay'),
    subtitle: L('첫 그늘을 지나야 두 번째 그늘을 만든다', 'Cross the first shade to make the second'),
    story: L('복도는 한 번 더 꺾였다. 그늘은 한 사람 몫뿐이라, 다음 빛 앞에는 다음의 내가 서야 한다.', 'The hallway turned once more. One shade serves one light, so the next me must stand before the next one.'),
    briefing: L('아래 빛 2.5초부터 · 오른쪽 문 3초부터 · 위 빛 6초부터 · 왼쪽 위 문 6.5초부터', 'Lower light from 2.5s · Right gate from 3s · Upper light from 6s · Upper left gate from 6.5s'),
    hint: L('아래 복도의 왼쪽 끝에 첫 잔상을 남기세요. 그늘로 복도를 지나 오른쪽 문으로 올라간 뒤, 6초 전에 위 복도의 오른쪽 끝에 서서 되감으세요. 두 그늘을 차례로 지나면 출구예요.', 'Leave the first echo at the left end of the lower hallway. Cross in its shade, go up through the right gate and, before 6s, stand at the right end of the upper hallway and rewind. Then cross both shades to the exit.'),
    lasers: [ray(7, 2, 10, litFrom(150)), ray(3, 10, 2, litFrom(360))],
    gates: [gate(relay.at('H'), { window: [180, LOOP] }), gate(relay.at('G'), { window: [390, LOOP] })],
    par: 2, echoLimit: 3,
  }),
  room(click, {
    name: L('딸깍', 'Click'),
    subtitle: L('한쪽이 열리면 다른 쪽이 닫힌다', 'One opens, the other shuts'),
    story: L('두 문 사이에 갇힌 방. 안에서는 아무것도 누를 수 없다. 밖에 남은 내가 제때 눌러 주기를 믿을 수밖에.', 'A room caught between two gates, with nothing to press inside. All you can do is trust the self left outside to press in time.'),
    briefing: L('스위치 S는 밟을 때마다 켜짐과 꺼짐이 바뀝니다 · 잔상이 밟은 것도 셉니다', 'Switch S flips between on and off with every step · Echo steps count too'),
    hint: L('첫 번째 10초에는 스위치 옆에서 4초쯤 기다렸다가 S를 밟고 되감으세요. 다음에는 바로 S를 밟아 첫 문을 지나고, 가운데 방에서 잔상이 다시 밟아 주기를 기다리세요.', 'In the first loop, wait beside the switch for about 4s, step on S and rewind. Then step on S at once, pass the first gate and wait in the middle room for your echo to press it again.'),
    memory: L('기억 06 · 스위치 옆에 적힌 글씨. "내가 안에 있을 때, 밖의 내가 눌러 줄 것."', 'Memory 06 · Words written beside the switch: “When I am inside, the me outside will press it.”'),
    switches: [lever(click.at('S'))],
    gates: [gate(click.at('G'), { switch: ON }), gate(click.at('H'), { switch: OFF })],
    par: 1, echoLimit: 2,
  }),
  room(offbeat, {
    name: L('엇박자', 'Offbeat'),
    subtitle: L('과거에는 열었고, 지금은 닫는다', 'It opened then. It shuts now'),
    story: L('같은 걸음이 어떤 시간에는 문을 열고, 어떤 시간에는 문을 닫는다. 박자를 어긋나게 놓아야 길이 이어진다.', 'The same step opens a gate in one timeline and shuts it in another. Only an offbeat rhythm joins the path.'),
    briefing: L('문은 켜짐 → 꺼짐 → 켜짐 순서 · 뒤의 두 문은 유령 전용 발판 A도 필요', 'Gates need on → off → on · The last two also need echo-only plate A'),
    hint: L('첫 잔상: 3초쯤 S를 밟고 첫 문을 지나 A에 서서 되감기. 두 번째 잔상: 6.5초쯤 S를 밟고 되감기. 이제 바로 S를 밟고 첫 문을 지나 기다리면, 두 잔상이 차례로 문을 바꿔 줍니다.', 'First echo: press S at about 3s, pass the first gate, stand on A and rewind. Second echo: press S at about 6.5s and rewind. Now press S at once, pass the first gate and wait. The two echoes will switch the gates in turn.'),
    switches: [lever(offbeat.at('S'))],
    plates: [echoPlate('A', offbeat.at('A'), '#73ddd1')],
    gates: [
      gate(offbeat.at('G'), { switch: ON }),
      gate(offbeat.at('H'), { switch: OFF, plates: ['A'] }),
      gate(offbeat.at('I'), { switch: ON, plates: ['A'] }),
    ],
    par: 2, echoLimit: 3,
  }),
  room(shadeSwitch, {
    name: L('그늘과 스위치', 'Shade and Switch'),
    subtitle: L('불을 끄고 들어가, 불을 켠 채 지나간다', 'Enter in the dark, cross in the light'),
    story: L('빛이 꺼지면 길이 막히고, 길이 열리면 빛이 켜진다. 연구원은 여기서 처음으로 자신에게 부탁하는 법을 배웠다.', 'When the light goes out the way is shut, and when the way opens the light is on. Here the researcher first learned to ask a favor of themself.'),
    briefing: L('S가 꺼짐이면 빛이 켜지고 복도 끝 문이 열림 · 출구 문은 S 켜짐과 유령 전용 발판 B', 'With S off, the light is on and the hallway gate is open · The exit gate needs S on and echo-only plate B'),
    hint: L('첫 잔상은 A에. 두 번째는 S를 밟아 빛을 끄고 복도 첫 칸 B에 서서 되감기. 세 번째는 7초쯤 S를 밟고 되감기. 마지막에는 S를 한 번 밟아 빛을 켠 채 그늘로 복도를 지나고, 잔상이 S를 밟으면 출구 문을 지나세요.', 'First echo on A. Second: press S to turn the light off, stand on B, the first tile of the hallway, and rewind. Third: press S at about 7s and rewind. Last, press S once, cross the hallway in the shade with the light on, and pass the exit gate when the echo presses S.'),
    memory: L('기억 07 · "나를 믿는 건 어렵다. 하지만 조금 전의 나는 이미 약속을 지켰다."', 'Memory 07 · “It is hard to trust myself. But the me of a moment ago has already kept the promise.”'),
    switches: [lever(shadeSwitch.at('S'))],
    plates: [echoPlate('A', shadeSwitch.at('A'), '#73ddd1'), echoPlate('B', shadeSwitch.at('B'), '#b4a0ff')],
    // 빛이 문 칸까지 닿아야 한다. 아니면 불이 켜지는 순간 그늘 없이 문으로 빠져나갈 수 있다.
    lasers: [ray(3, 5, 11, { switch: OFF })],
    gates: [
      gate(shadeSwitch.at('I'), { plates: ['A'] }),
      gate(shadeSwitch.at('G'), { switch: OFF }),
      gate(shadeSwitch.at('H'), { switch: ON, plates: ['B'] }),
    ],
    par: 3, echoLimit: 3,
  }),
  room(eleventh, {
    name: L('열한 번째 초', 'The Eleventh Second'),
    subtitle: L('마지막 1초, 모두 함께', 'The last second, all together'),
    story: L('복도 끝에서 사람의 기척이 난다. 문은 마지막 1초에만 열린다. 지금까지 남긴 모든 걸음이 그 1초를 위해 모인다.', 'Someone is moving at the end of the hallway. The gate opens only in the last second. Every step so far gathers for that one second.'),
    briefing: L('빛 3초부터 · 복도 끝 문: S 켜짐, 3.5초부터 · 출구 문: 9~10초, S 꺼짐, A와 B · 결정 2개는 이번 루프 안에', 'Light from 3s · Hallway gate: S on, from 3.5s · Exit gate: 9–10s, S off, A and B · Both crystals in one loop'),
    hint: L('첫 잔상은 3초 전에 복도 첫 칸에서 그늘을 만드세요. 두 번째는 A에. 세 번째는 6초쯤 S를 밟고 B로 가서 서세요. 마지막에는 바로 S를 밟고 복도를 지나 결정 둘을 모은 뒤, 출구 문 앞에서 9초를 기다리세요.', 'First echo: make shade on the first tile of the hallway before 3s. Second: stand on A. Third: press S at about 6s, then go and stand on B. Last, press S at once, cross the hallway, take both crystals and wait at the exit gate for 9s.'),
    memory: L('열한 번째 초의 끝에서 연구원이 돌아보았다. "늦지 않았네." 루프는 처음으로, 자신이 아닌 누군가의 발소리와 나란히 걸었다.', 'At the end of the eleventh second, the researcher turned around. “You made it in time.” For the first time, Loop walked beside footsteps that were not Loop’s own.'),
    switches: [lever(eleventh.at('S'))],
    plates: [echoPlate('A', eleventh.at('A'), '#73ddd1'), echoPlate('B', eleventh.at('B'), '#b4a0ff')],
    lasers: [ray(4, 4, 8, litFrom(180))],
    gates: [
      gate(eleventh.at('G'), { switch: ON, window: [210, LOOP] }),
      gate(eleventh.at('H'), { switch: OFF, plates: ['A', 'B'], window: [540, LOOP] }),
    ],
    crystals: [unstable('dusk', eleventh.at('c')), unstable('reunion', eleventh.at('d'))],
    par: 3, echoLimit: 3,
  }),
];
