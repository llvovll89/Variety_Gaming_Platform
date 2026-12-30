import { L } from '../../shared/lang';
import { ACT2 } from './act2';
export const TICK_RATE = 60;
export const LOOP_TICKS = TICK_RATE * 10;
export const MAX_ECHOES = 4;
export const MOVE_TICKS = 9;
export const SAVE_KEY = 'ten-seconds-progress-v1';
export type Point = { x: number; y: number };
export type Direction = 0 | 1 | 2 | 3;
export type Frame = Point & { direction: Direction };
export type Plate = Point & { id: string; color: string; echoOnly?:boolean; pulse?:number };
export type Gate = Point & { plates: string[]; crystal?: string; window?:[number,number]; blockedBy?:string[]; switch?:SwitchRule };
/** 밟을 때마다 켜짐과 꺼짐이 바뀐다. 잔상이 밟은 것도 세고, 되감으면 꺼짐에서 다시 시작한다. */
export type Switch = Point & { id: string };
export type SwitchRule = { id: string; on: boolean };
/** `cells`는 등에서 가까운 칸부터 적는다. `shade`면 잔상이 선 칸에서 빛이 끊긴다. */
export type Laser = { cells: Point[]; period: number; active: number; offset: number; shade?: boolean; switch?: SwitchRule };
export type Crystal = Point & { id: string; volatile?:boolean };
export type Level = {
  name: string; subtitle: string; story: string; hint: string; start: Point; exit: Point;
  walls: Point[]; plates: Plate[]; gates: Gate[]; lasers: Laser[]; crystals: Crystal[]; par: number; switches?: Switch[]; echoLimit?:number; briefing?:string; memory?:string;
};
export const DIRECTIONS: Point[] = [{x:0,y:-1},{x:1,y:0},{x:0,y:1},{x:-1,y:0}];
export const COLORS = ['#73ddd1','#b4a0ff','#ffbf78','#9dd886'];
/** 스위치의 지금 색. 같은 색 문이 열려 있다. */
export const SWITCH_COLORS = { on: '#a6e06f', off: '#ff8e79' };
export const key = (p: Point) => `${p.x},${p.y}`;
export const same = (a:Point,b:Point) => a.x===b.x&&a.y===b.y;
const partition = (x:number,door:number):Point[] => Array.from({length:7},(_,i)=>({x,y:i+1})).filter(p=>p.y!==door);
const plate = (id:string,x:number,y:number,index:number):Plate => ({id,x,y,color:COLORS[index]});
const beam = (x:number,offset=0):Laser => ({cells:[1,2,3,4,5,6,7].map(y=>({x,y})),period:180,active:90,offset});
export const LEVELS:Level[] = [
  {name:L('처음 만나는 나', 'Meeting Myself'),subtitle:L('한 명의 잔상, 하나의 문', 'One echo, one gate'),story:L('시간 연구소의 시계가 멈췄다. 10초를 반복하는 작은 탐험가, 루프. 과거의 자신만이 이 문을 열어 줄 수 있다.', 'The clock in the time lab has stopped. Loop, a small explorer, relives the same 10 seconds. Only a past self can open this gate.'),hint:L('A 발판에 올라간 뒤 R로 되감으세요. 잔상이 A를 밟으면 문을 지나 출구로 갈 수 있어요.', 'Step on plate A, then press R to rewind. While your echo stands on A, go through the gate to the exit.'),start:{x:2,y:6},exit:{x:10,y:2},walls:partition(6,4),plates:[plate('A',3,3,0)],gates:[{x:6,y:4,plates:['A']}],lasers:[],crystals:[],par:1},
  {name:L('릴레이 연구실', 'Relay Lab'),subtitle:L('과거의 내가, 과거의 나를 돕는다', 'My past self helps my past self'),story:L('문 뒤에는 또 다른 문. 첫 잔상이 길을 열면, 두 번째 잔상은 더 멀리 갈 수 있다.', 'Behind the gate, another gate. Once the first echo opens the way, the second can go farther.'),hint:L('먼저 A에 잔상을 남기세요. 열린 문을 지나 B에 두 번째 잔상을 남긴 뒤, 두 문을 차례로 통과하세요.', 'Leave an echo on A first. Go through the open gate, leave a second echo on B, then pass both gates in turn.'),start:{x:2,y:6},exit:{x:11,y:2},walls:[...partition(5,4),...partition(9,3)],plates:[plate('A',3,2,0),plate('B',7,6,1)],gates:[{x:5,y:4,plates:['A']},{x:9,y:3,plates:['B']}],lasers:[],crystals:[],par:2},
  {name:L('두 개의 심장', 'Two Hearts'),subtitle:L('동시에 서야 열리는 문', 'A gate that needs two at once'),story:L('두 발판의 맥박이 겹칠 때만 시간의 문이 열린다. 붉은 빛이 꺼지는 순간을 기다려라.', 'The time gate opens only when both plates beat together. Wait for the red light to go out.'),hint:L('A와 B에 각각 잔상을 남겨 동시에 활성화하세요. 레이저는 1.5초마다 켜지고 꺼집니다. 안전 칸에서 기다렸다가 건너세요.', 'Leave one echo on A and one on B so both are active together. The laser switches every 1.5s. Wait on a safe tile, then cross.'),start:{x:2,y:4},exit:{x:10,y:4},walls:partition(6,4),plates:[plate('A',3,2,0),plate('B',3,6,1)],gates:[{x:6,y:4,plates:['A','B']}],lasers:[beam(8)],crystals:[],par:2},
  {name:L('기억의 조각', 'Shards of Memory'),subtitle:L('시간이 돌아가도 기억은 남는다', 'Time turns back, memory stays'),story:L('깨진 시계에서 떨어져 나온 기억 결정. 손에 닿은 조각은 시간이 돌아가도 사라지지 않는다.', 'Memory crystals fell from a broken clock. A shard you have touched stays with you even when time turns back.'),hint:L('왼쪽 결정을 먼저 수집하고 A에 잔상을 남기세요. 문을 지나 오른쪽 결정도 모으면 출구가 켜집니다. 결정은 되감아도 유지돼요.', 'Collect the left crystal first and leave an echo on A. Go through the gate and take the right crystal to light the exit. Crystals stay after a rewind.'),start:{x:2,y:4},exit:{x:10,y:2},walls:partition(6,5),plates:[plate('A',3,6,0)],gates:[{x:6,y:5,plates:['A'],crystal:'left'}],lasers:[beam(8,60)],crystals:[{id:'left',x:3,y:2},{id:'right',x:10,y:6}],par:1},
  {name:L('세 번의 약속', 'Three Promises'),subtitle:L('세 잔상이 만드는 한 길', 'Three echoes, one path'),story:L('서로 다른 10초가 같은 순간에 만난다. 혼자였던 발걸음이 작은 원정대가 된다.', 'Different 10 seconds meet in one moment. Lonely footsteps become a small expedition.'),hint:L('A → B → C 순서로 잔상을 남기세요. 이전 잔상이 발판에 도착하기 전에는 문이 닫혀 있으니 잠깐 기다려 주세요.', 'Leave echoes in the order A → B → C. A gate stays shut until the earlier echo reaches its plate, so wait a moment.'),start:{x:2,y:5},exit:{x:11,y:2},walls:[...partition(4,5),...partition(7,3),...partition(10,5)],plates:[plate('A',2,2,0),plate('B',5,6,1),plate('C',8,2,2)],gates:[{x:4,y:5,plates:['A']},{x:7,y:3,plates:['B']},{x:10,y:5,plates:['C']}],lasers:[],crystals:[],par:3},
  {name:L('다시 흐르는 시간', 'Time Flows Again'),subtitle:L('우리의 모든 순간이 모이는 곳', 'Where all our moments meet'),story:L('연구소의 마지막 시계. 세 번의 발자국과 하나의 기억이, 멈춘 세계를 다시 움직인다.', 'The last clock in the lab. Three trails and one memory set the frozen world in motion.'),hint:L('A·B·C에 잔상을 남겨 문을 열고, 결정을 모아 출구로 가세요. 실패해도 잔상과 결정은 남습니다. 레이저 앞에서 호흡을 고르세요.', 'Leave echoes on A, B and C to open the gate, then take the crystal to the exit. Echoes and crystals stay if you fail. Take a breath before the lasers.'),start:{x:2,y:4},exit:{x:11,y:4},walls:partition(6,4),plates:[plate('A',2,2,0),plate('B',4,4,1),plate('C',2,6,2)],gates:[{x:6,y:4,plates:['A','B','C']}],lasers:[beam(8),{...beam(10,90),cells:[{x:10,y:3},{x:10,y:4},{x:10,y:5}]}],crystals:[{id:'heart',x:9,y:6}],par:3},
];

LEVELS[2].briefing=L('레이저는 벽 끝까지 이어집니다. 안전한 칸에서 빛이 꺼지는 순간을 기다리세요.', 'Lasers reach all the way to the wall. Wait on a safe tile until the light goes out.');
LEVELS[3].memory=L('기억 01 · 연구소의 시간은 고장이 아니라, 누군가를 지키기 위해 멈춰 있었다.', 'Memory 01 · Time in the lab was not broken. It had stopped to protect someone.');
LEVELS[4].lasers=[{...beam(8),period:150,active:90}];
LEVELS[4].gates[2].window=[240,480];
LEVELS[4].hint=L('A → B → C에 잔상을 남기세요. 마지막 문은 4~8초에만 열립니다. 세 번째 잔상의 도착과 레이저가 꺼지는 순간을 맞추세요.', 'Leave echoes on A → B → C. The last gate opens only from 4 to 8s. Match the third echo’s arrival with the laser going out.');
LEVELS[4].briefing=L('마지막 문: 4~8초 / 레이저: 1.5초 켜짐, 1초 꺼짐.', 'Last gate: 4–8s / Laser: 1.5s on, 1s off.');
LEVELS[5].gates[0].window=[180,360];
LEVELS[5].hint=L('A·B·C에 잔상을 남기세요. 중앙 문은 3~6초에만 열립니다. 두 레이저 사이의 안전 칸에서 기다리며 결정을 모으세요.', 'Leave echoes on A, B and C. The middle gate opens only from 3 to 6s. Wait on the safe tiles between the two lasers and collect the crystal.');
LEVELS[5].memory=L('기억 02 · 루프는 자신이 남긴 잔상에서, 사라진 연구원의 걸음을 알아보았다.', 'Memory 02 · In the echoes left behind, Loop recognized the steps of the missing researcher.');
LEVELS[5].name=L('재가동 관문', 'Restart Gate');
LEVELS.push(
  {name:L('찰나의 발판', 'Fleeting Plates'),subtitle:L('멈춰 있는 유령으로는 부족하다', 'Standing still is not enough'),story:L('문은 이제 긴 기다림을 허락하지 않는다. 발판의 빛이 사라지기 전에 다음 구역을 연결해야 한다.', 'The gates no longer allow a long wait. Link the next area before the light of the plate fades.'),hint:L('A와 B는 유령만 활성화할 수 있고 도착 후 2초면 꺼져요. A 잔상을 만든 뒤, 첫 문을 지나 B까지 가는 경로를 녹화하세요. 두 잔상의 도착 순서를 맞춰 마지막 문을 통과하세요.', 'Only echoes can trigger A and B, and each goes out 2s after arrival. Make the A echo, then record a path through the first gate to B. Time the two arrivals to pass the last gate.'),start:{x:2,y:6},exit:{x:11,y:2},walls:[...partition(5,4),...partition(9,3)],plates:[{...plate('A',3,2,0),echoOnly:true,pulse:120},{...plate('B',7,6,1),echoOnly:true,pulse:120}],gates:[{x:5,y:4,plates:['A']},{x:9,y:3,plates:['B']}],lasers:[{...beam(10),period:120,active:60}],crystals:[],par:2,echoLimit:2,briefing:L('유령 전용 발판 · 활성화 2초 · 잔상 최대 2명', 'Echo-only plates · active for 2s · up to 2 echoes'),memory:L('기억 03 · 멈춰 있던 연구소가 과거를 놓아주기 시작했다. 이제 잔상도 계속 움직여야 한다.', 'Memory 03 · The frozen lab began to let go of the past. Now the echoes must keep moving too.')},
  {
    name:L('간섭하는 기억', 'Interfering Memories'),
    subtitle:L('열어야 할 문, 꺼야 할 발판', 'A gate to open, a plate to leave alone'),
    story:L('모든 기억이 도움이 되는 것은 아니다. 붉은 발판을 지키는 잔상은 출구를 잠가 버린다.', 'Not every memory helps. An echo standing on the red plate locks the way out.'),
    hint:L('A는 유령에게 맡기세요. 붉은 B는 아무도 밟지 않아야 첫 문이 열립니다. C 잔상을 남기고, 한 번의 10초 안에 불안정 결정을 수집해 6~9초에 출구 문을 통과하세요.', 'Leave A to an echo. The first gate opens only while nobody is on the red B. Leave an echo on C, then take the unstable crystal and pass the exit gate at 6–9s, all in one 10-second run.'),
    start:{x:2,y:6},
    exit:{x:11,y:4},
    walls:[...partition(5,4),...partition(10,4)],
    plates:[{...plate('A',3,2,0),echoOnly:true},plate('B',4,4,2),{...plate('C',7,2,1),echoOnly:true}],
    gates:[{x:5,y:4,plates:['A'],blockedBy:['B']},{x:10,y:4,plates:['C'],window:[360,540]}],
    lasers:[{...beam(8),period:120,active:70}],
    crystals:[{id:'unstable',x:9,y:6,volatile:true}],
    par:2,
    echoLimit:2,
    briefing:L('붉은 B: 문 잠금 · 출구 문: 6~9초 · 결정은 매번 초기화', 'Red B: locks the gate · Exit gate: 6–9s · Crystal resets every loop'),
    memory:L('기억 04 · 그는 시간을 돌려 동료를 구하려 했다. 그러나 같은 순간에 머무르면 미래는 열리지 않았다.', 'Memory 04 · The researcher turned back time to save a colleague. But the future never opens to those who stay in one moment.')
  },
  {
    name:L('마지막 10초', 'The Last 10 Seconds'),
    subtitle:L('세 잔상과 함께 완성하는 미래', 'A future finished with three echoes'),
    story:L('연구소의 중심 시계에 도착했다. 과거의 세 발자국을 같은 순간에 맞추고, 이번 10초 안에 미래의 조각을 모아라.', 'You have reached the central clock. Bring three past trails into one moment, and gather the shards of the future within these 10 seconds.'),
    hint:L('A·B·C는 유령 전용이며 도착 후 2초만 켜집니다. 발판 옆에서 기다렸다가 약 4초에 들어가는 경로를 각각 녹화하세요. 4.5~5.5초 중앙 문을 통과하고, 두 불안정 결정을 모아 8~9.5초 마지막 문으로 탈출하세요.', 'A, B and C are echo-only and stay on for 2s after arrival. For each, record a path that waits beside the plate and steps on at about 4s. Pass the middle gate at 4.5–5.5s, take both unstable crystals and leave by the last gate at 8–9.5s.'),
    start:{x:2,y:4},
    exit:{x:11,y:4},
    walls:[...partition(6,4),...partition(10,4)],
    plates:[{...plate('A',2,2,0),echoOnly:true,pulse:120},{...plate('B',4,2,1),echoOnly:true,pulse:120},{...plate('C',2,6,2),echoOnly:true,pulse:120}],
    gates:[{x:6,y:4,plates:['A','B','C'],window:[270,330]},{x:10,y:4,plates:[],window:[480,570]}],
    lasers:[{...beam(8,30),period:120,active:60}],
    crystals:[{id:'dawn',x:9,y:2,volatile:true},{id:'future',x:9,y:6,volatile:true}],
    par:3,
    echoLimit:3,
    briefing:L('중앙 문 4.5~5.5초 / 출구 문 8~9.5초 / 결정 2개는 이번 루프 안에', 'Middle gate 4.5–5.5s / Exit gate 8–9.5s / Both crystals in one loop'),
    memory:L('루프는 과거의 자신들에게 마지막 인사를 건넸다. 시계는 열한 번째 초를 향해 움직이기 시작했다.', 'Loop said a last goodbye to every past self. The clock began to move toward the eleventh second.')
  },
);
LEVELS[7].plates.find(p=>p.id==='B')!.x=3;
LEVELS[7].plates.find(p=>p.id==='B')!.color='#ff8e79';
/** 1막의 마지막 방(9번). 2막은 그다음 방부터다. */
export const ACT1_LAST = LEVELS.length-1;
LEVELS.push(...ACT2);

/** 기록에서 스위치를 새로 밟은 틱. 기록은 다 만든 뒤에 바뀌지 않으므로 한 번만 센다. */
const pressCache=new WeakMap<Frame[],Map<string,number[]>>();
function pressTicks(trace:Frame[],s:Switch){
  let known=pressCache.get(trace);
  if(!known)pressCache.set(trace,known=new Map());
  let ticks=known.get(s.id);
  if(!ticks)known.set(s.id,ticks=trace.flatMap((f,i)=>same(f,s)&&(i===0||!same(trace[i-1],s))?[i]:[]));
  return ticks;
}

export class TimeRun {
  readonly level:Level;
  player:Frame;
  tick=0;
  totalTicks=0;
  accumulator=0;
  cooldown=0;
  route:Direction[]=[];
  practice=false;
  echoes:Frame[][]=[];
  recording:Frame[]=[];
  collected:string[]=[];
  /** 이번 10초에 내가 스위치를 밟은 횟수. */
  pressed:Record<string,number>={};
  loops=0;
  deaths=0;
  hintsUsed=0;
  status:'ready'|'playing'|'paused'|'won'='ready';
  notice=L('A 발판으로 이동해 첫 번째 잔상을 남겨 보세요.', 'Go to plate A and leave your first echo.');
  event=0;
  constructor(readonly levelIndex=0) {
    if(!Number.isInteger(levelIndex)||!LEVELS[levelIndex])throw new Error('Unknown time room');
    this.level=LEVELS[levelIndex];this.player={...this.level.start,direction:0};
    // 풀이는 힌트를 열어야 보인다. 규칙 안내가 있는 방은 그것부터 보여 준다.
    this.notice=this.level.briefing??this.level.hint;
  }
  get secondsLeft(){return (LOOP_TICKS-this.tick)/TICK_RATE;}
  get echoLimit(){return this.level.echoLimit??MAX_ECHOES;}
  get ghostFrames(){return this.echoes.map(e=>e[Math.min(this.tick,e.length-1)]);}
  plateRemaining(p:Plate){
    let remaining=!p.echoOnly&&same(this.player,p)?Infinity:0;
    this.echoes.forEach(trace=>{const index=Math.min(this.tick,trace.length-1);if(!trace[index]||!same(trace[index],p))return;if(!p.pulse){remaining=Infinity;return;}let duration=1;for(let i=index-1;i>=0&&duration<=p.pulse&&same(trace[i],p);i--)duration++;remaining=Math.max(remaining,Math.max(0,p.pulse-duration+1));});return remaining;
  }
  get occupiedPlates(){return this.level.plates.filter(p=>this.plateRemaining(p)>0).map(p=>p.id);}
  gateOpen(g:Gate){return g.plates.every(id=>this.occupiedPlates.includes(id))&&!(g.blockedBy??[]).some(id=>this.occupiedPlates.includes(id))&&(!g.crystal||this.collected.includes(g.crystal))&&(!g.window||this.tick>=g.window[0]&&this.tick<g.window[1])&&this.switchMatches(g.switch);}
  presses(s:Switch){return (this.pressed[s.id]??0)+this.echoes.reduce((n,trace)=>n+pressTicks(trace,s).filter(t=>t<=this.tick).length,0);}
  get clicks(){return (this.level.switches??[]).reduce((n,s)=>n+this.presses(s),0);}
  switchOn(id:string){const s=this.level.switches?.find(s=>s.id===id);return !!s&&this.presses(s)%2===1;}
  private switchMatches(rule?:SwitchRule){return !rule||this.switchOn(rule.id)===rule.on;}
  /** 닫힌 문 앞에서 자동 이동이 무엇을 기다리는지. */
  private waitNotice(g:Gate){
    if(g.window&&this.tick<g.window[0])return L('문 앞에서 기다리는 중이에요. 문이 열리는 시각이 되면 자동으로 이어서 이동합니다.', 'Waiting at the gate. You will move on by yourself when its opening time comes.');
    if(!this.switchMatches(g.switch))return L('문 앞에서 기다리는 중이에요. 유령이 스위치를 바꾸면 자동으로 이어서 이동합니다.', 'Waiting at the gate. You will move on by yourself once an echo flips the switch.');
    return L('문 앞에서 기다리는 중이에요. 유령이 발판을 밟으면 자동으로 이어서 이동합니다.', 'Waiting at the gate. You will move on by yourself once an echo steps on the plate.');
  }
  /** 누른 칸으로 갈 수 없을 때의 안내. 이 방에 있는 장치만 말한다. */
  get unreachableNotice(){
    const {plates,switches}=this.level;
    const ways=switches?.length?(plates.length?L('닫힌 문은 스위치를 바꾸고 발판에 유령을 남겨 열어야 해요.', 'Closed gates need the switch flipped and an echo on their plate.'):L('닫힌 문은 스위치를 밟아 바꿔야 열려요.', 'Closed gates open when the switch is flipped.'))
      :plates.length?L('닫힌 문은 발판에 유령을 남겨 열어야 해요.', 'Closed gates open when an echo stands on their plate.'):L('빛은 잔상으로 막아야 지나갈 수 있어요.', 'You can pass the light only when an echo blocks it.');
    return `${L('갈 수 있는 바닥 칸을 눌러 주세요.', 'Tap a floor tile you can reach.')} ${ways}`;
  }
  /** 지금은 닫혔지만 잔상이 이번 10초 안에 열어 줄 수 있는 문인가. 자동 이동이 그 앞에서 기다린다. */
  private mayOpen(g:Gate){
    if(g.crystal&&!this.collected.includes(g.crystal))return false;
    if(!g.plates.every(id=>{const p=this.level.plates.find(p=>p.id===id);return !!p&&this.echoes.some(trace=>trace.some(frame=>same(frame,p)));}))return false;
    const s=g.switch&&this.level.switches?.find(s=>s.id===g.switch!.id);
    return !s||this.switchMatches(g.switch)||this.echoes.some(trace=>pressTicks(trace,s).some(t=>t>this.tick));
  }
  laserActive(l:Laser){return (this.tick+l.offset)%l.period<l.active&&this.switchMatches(l.switch);}
  /** 지금 빛이 닿는 칸. 잔상이 막고 선 칸과 그 뒤쪽은 빠진다. */
  litCells(l:Laser):Point[]{
    if(!this.laserActive(l))return [];
    if(!l.shade)return l.cells;
    const ghosts=this.ghostFrames,shade=l.cells.findIndex(c=>ghosts.some(g=>same(g,c)));
    return shade<0?l.cells:l.cells.slice(0,shade);
  }
  get exitOpen(){return this.level.crystals.every(c=>this.collected.includes(c.id));}
  get stars(){return this.deaths===0&&this.loops<=this.level.par&&this.hintsUsed===0?3:this.deaths<=2&&this.loops<=this.level.par+2?2:1;}
  walkable(p:Point){return p.x>=1&&p.x<=11&&p.y>=1&&p.y<=7&&!this.level.walls.some(w=>same(w,p))&&!this.level.gates.some(g=>same(g,p)&&!this.gateOpen(g));}
  start(){if(this.status==='ready'||this.status==='paused')this.status='playing';}
  pause(){if(this.status==='playing')this.status='paused';}
  navigateTo(target:Point){
    if(this.status!=='playing'||!Number.isInteger(target.x)||!Number.isInteger(target.y)||!this.walkable(target))return false;
    const canReach=(p:Point)=>p.x>=1&&p.x<=11&&p.y>=1&&p.y<=7&&!this.level.walls.some(w=>same(w,p))&&!this.level.gates.some(g=>same(g,p)&&!this.gateOpen(g)&&!this.mayOpen(g))
      // 지나가다 스위치를 밟으면 문이 바뀐다. 누른 칸이 스위치일 때만 밟는다.
      &&(same(p,target)||!this.level.switches?.some(s=>same(s,p)));
    const lit=this.level.lasers.flatMap(l=>this.litCells(l));
    const queue=[{p:{x:this.player.x,y:this.player.y},path:[] as Direction[]}],seen=new Set<string>();
    for(let i=0;i<queue.length;i++){const {p,path}=queue[i];if(same(p,target)){this.route=path;return true;}if(seen.has(key(p)))continue;seen.add(key(p));
      DIRECTIONS.forEach((d,index)=>{const next={x:p.x+d.x,y:p.y+d.y};if(canReach(next)&&!seen.has(key(next))&&!lit.some(c=>same(c,next)))queue.push({p:next,path:[...path,index as Direction]});});
    }
    this.route=[];return false;
  }
  move(direction:Direction){
    if(this.status!=='playing'||this.cooldown>0||!DIRECTIONS[direction])return false;
    const d=DIRECTIONS[direction],p={x:this.player.x+d.x,y:this.player.y+d.y};this.player.direction=direction;
    if(!this.walkable(p))return false;
    Object.assign(this.player,p);this.cooldown=MOVE_TICKS;
    const lever=this.level.switches?.find(s=>same(s,p));if(lever)this.pressed[lever.id]=(this.pressed[lever.id]??0)+1;
    this.checkPosition();return true;
  }
  checkPosition(){
    const hit=this.level.lasers.find(l=>this.litCells(l).some(p=>same(p,this.player)));
    if(hit){
      this.deaths++;this.resetLoop();
      const kept=this.level.crystals.some(c=>c.volatile)?L('레이저에 닿았어요. 잔상은 유지되지만 불안정 결정은 초기화됩니다.', 'You touched a laser. Echoes stay, but unstable crystals reset.'):L('레이저에 닿았어요. 잔상과 결정은 유지됩니다.', 'You touched a laser. Echoes and crystals stay.');
      const advice=hit.shade?L('등 가까이에 잔상을 세워 빛을 막고, 그 뒤로 지나가세요.', 'Leave an echo near the lamp to block the light, then pass behind it.'):L('빛이 꺼진 뒤 건너세요.', 'Cross after the light goes out.');
      this.notice=`${kept} ${advice}`;return;
    }
    for(const c of this.level.crystals)if(same(c,this.player)&&!this.collected.includes(c.id)){this.collected.push(c.id);this.notice=c.volatile?L('불안정 결정 수집! 이번 10초 안에 탈출해야 해요. 되감거나 레이저에 닿으면 사라집니다.', 'Unstable crystal taken! Escape within these 10 seconds. It is lost if you rewind or touch a laser.'):L('기억 결정 수집! 되감아도 이 기억은 남아요.', 'Memory crystal taken! It stays with you after a rewind.');this.event++;}
    if(same(this.player,this.level.exit)&&this.exitOpen){this.status='won';this.notice=L('시간의 연결이 완성되었습니다.', 'The link in time is complete.');this.event++;}
  }
  advance(seconds:number,direction?:Direction){
    if(this.status!=='playing'||!Number.isFinite(seconds)||seconds<0)return;
    if(this.practice&&!this.echoes.length&&direction===undefined&&!this.route.length&&this.cooldown===0)return;
    this.accumulator+=Math.min(seconds,0.1)*TICK_RATE;
    while(this.accumulator>=1&&this.status==='playing'){
      this.accumulator--;this.cooldown=Math.max(0,this.cooldown-1);
      if(direction!==undefined){this.route=[];this.move(direction);}else if(this.route.length&&this.cooldown===0){const next=this.route[0];if(this.move(next))this.route.shift();else{const d=DIRECTIONS[next],p={x:this.player.x+d.x,y:this.player.y+d.y};const gate=this.level.gates.find(g=>same(g,p)&&!this.gateOpen(g));if(gate)this.notice=this.waitNotice(gate);else this.route=[];}}
      if(this.status!=='playing')break;
      this.checkPosition();
      if(this.status!=='playing')break;
      if(this.recording.length<LOOP_TICKS)this.recording.push({...this.player});this.tick++;this.totalTicks++;
      if(this.tick>=LOOP_TICKS){if(this.practice)this.tick=LOOP_TICKS-1;else this.rewind();}
    }
  }
  resetLoop(){this.tick=0;this.pressed={};this.collected=this.collected.filter(id=>!this.level.crystals.some(c=>c.id===id&&c.volatile));this.recording=[];this.route=[];this.cooldown=0;this.player={...this.level.start,direction:0};this.event++;}
  rewind(){
    if(this.status!=='playing'||this.tick===0&&this.recording.length===0&&same(this.player,this.level.start))return false;
    if(this.echoes.length>=this.echoLimit){this.pause();this.notice=L(`이 방의 잔상 ${this.echoLimit}개가 가득 찼어요. 마지막 잔상을 지우거나 방을 다시 시작하세요.`, `This room is full at ${this.echoLimit} echoes. Remove the last echo or restart the room.`);return false;}
    const recording=this.recording.map(f=>({...f}));
    if(this.practice&&recording.length>=LOOP_TICKS)recording[LOOP_TICKS-1]={...this.player};
    if(!recording.length)recording.push({...this.player});
    while(recording.length<LOOP_TICKS)recording.push({...this.player});
    this.echoes.push(recording.slice(0,LOOP_TICKS));this.loops++;this.resetLoop();
    this.notice=L(`잔상 ${this.echoes.length}이 이전 행동을 반복합니다. 일찍 되감은 뒤의 시간에는 마지막 위치에 머물러요.`, `Echo ${this.echoes.length} repeats what you just did. If you rewound early, it waits at its last spot.`);return true;
  }
  removeLastEcho(){if(this.status==='won'||this.echoes.length===0)return false;this.echoes.pop();this.resetLoop();this.notice=L('마지막 잔상을 지웠어요. 다시 경로를 만들어 보세요.', 'Last echo removed. Try making the path again.');return true;}
}

export type Progress={unlocked:number;best:Record<string,{stars:number;loops:number;deaths:number}>};
export const emptyProgress=():Progress=>({unlocked:0,best:{}});
export function loadProgress(raw:string|null):Progress {
  if(!raw)return emptyProgress();
  try{const p=JSON.parse(raw);if(!Number.isInteger(p.unlocked)||p.unlocked<0||p.unlocked>=LEVELS.length||!p.best||typeof p.best!=='object'||Array.isArray(p.best))return emptyProgress();
    const best:Progress['best']={};for(const [id,v] of Object.entries(p.best)){const score=v as Progress['best'][string];if(!/^\d+$/.test(id)||Number(id)>=LEVELS.length||!score||![score.stars,score.loops,score.deaths].every(Number.isInteger)||score.stars<1||score.stars>3||score.loops<0||score.deaths<0)return emptyProgress();best[id]={stars:score.stars,loops:score.loops,deaths:score.deaths};}return{unlocked:best[p.unlocked]&&(p.unlocked===5||p.unlocked===ACT1_LAST)?p.unlocked+1:p.unlocked,best};
  }catch{return emptyProgress();}
}
export function completeRoom(progress:Progress,run:TimeRun):Progress {
  if(run.status!=='won')return progress;const best={...progress.best},previous=best[run.levelIndex];
  if(!previous||run.stars>previous.stars||run.stars===previous.stars&&run.loops<previous.loops)best[run.levelIndex]={stars:run.stars,loops:run.loops,deaths:run.deaths};
  return {unlocked:Math.max(progress.unlocked,Math.min(LEVELS.length-1,run.levelIndex+1)),best};
}
