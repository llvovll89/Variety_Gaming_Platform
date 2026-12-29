import { L } from '../../shared/lang';
import { z } from 'zod';
import { CAMPS, CAMP_TOPICS, newCamp, type CampState, type CampTopic } from './camp';
import { ALL_CHEST_IDS, EQUIPMENT, GEAR, SLOTS, START_GEAR, TREASURES, type GearStats, type Loadout, type Slot } from './equipment';
import { HIDDEN_LEVEL, JOBS, PROMOTION_LEVEL } from './progression';
import { SEA_ENEMIES, SEA_STAGES, seaTile } from './sea-campaign';
import { AMBUSH, BLAZE, ESCORT, FINALE, FINALE_ENEMIES, FINALE_STARS, finaleTile, firstClearXp, STAR_GEAR, TRIAL_RULES, trialFire, trialInfo, trialScale, trialStrike, type RuleId, type StageInfo, type Tier, type TrialSetup } from './trials';

export type Point = { x: number; y: number };
export type Role = 'sword' | 'spear' | 'mage' | 'healer' | 'ranger' | 'rogue' | 'shield' | 'watermage' | 'shaman' | 'goblin' | 'archer' | 'boss';
/** stars는 2부 엔딩 뒤의 별자리 지도다. 야영지처럼 쉬면서 장비와 편성을 바꾼다. */
export type Phase = 'intro' | 'player' | 'enemy' | 'won' | 'camp' | 'lost' | 'ending' | 'stars';
export type Mode = 'move' | 'attack' | 'skill0' | 'skill1' | 'skill2' | 'chest' | 'rescue' | 'push' | 'cut' | 'ignite';
export interface Tile extends Point { height: number; terrain: 'grass' | 'water' | 'bridge' | 'stone'; }
export interface BattleEvent {
  from: Point; to: Point; text: string; kind: 'move' | 'damage' | 'heal' | 'ward';
  actorId: string; path?: Point[]; mode?: Mode; hits?: { id: string; at: Point; text: string }[];
}
export interface Unit extends Point {
  id: string; name: string; role: Role; team: 'ally' | 'enemy';
  hp: number; maxHp: number; mp: number; maxMp: number; attack: number; defense: number;
  move: number; level: number; xp: number; moved: boolean; acted: boolean; ward: number;
  promoted?: boolean; training?: 'power' | 'reach'; revived?: boolean; banished?: boolean;
}
export interface Skill { name: string; cost: number; range: number; shape: 'single' | 'cross' | 'line'; effect: 'damage' | 'heal' | 'ward'; power: number; description: string; }
export const SKILLS: Record<Role, Skill[]> = {
  sword: [
    { name: L('별가르기', 'Star Cleave'), cost: 4, range: 1, shape: 'line', effect: 'damage', power: 1.4, description: L('앞으로 이어진 두 칸을 벤다.', 'Cuts two tiles in a line ahead.') },
    { name: L('수호의 맹세', 'Guardian’s Oath'), cost: 3, range: 3, shape: 'single', effect: 'ward', power: 0, description: L('동료의 받는 피해를 두 차례 동안 줄인다.', 'An ally takes less damage for two rounds.') },
  ],
  spear: [
    { name: L('관통창', 'Piercing Spear'), cost: 4, range: 1, shape: 'line', effect: 'damage', power: 1.5, description: L('일직선 세 칸을 관통한다.', 'Pierces three tiles in a line.') },
    { name: L('응급 처치', 'First Aid'), cost: 4, range: 1, shape: 'single', effect: 'heal', power: 18, description: L('가까운 동료의 체력을 18 회복한다.', 'Restores 18 HP to an ally close by.') },
  ],
  mage: [
    { name: L('불꽃별', 'Flame Star'), cost: 5, range: 4, shape: 'cross', effect: 'damage', power: 1.5, description: L('대상과 상하좌우에 불꽃을 떨어뜨린다. 아군은 피해를 받지 않는다.', 'Drops flames on the target and the four tiles around it. Allies take no damage.') },
    { name: L('서리 화살', 'Frost Arrow'), cost: 3, range: 5, shape: 'single', effect: 'damage', power: 1.2, description: L('멀리 있는 적 하나를 공격한다.', 'Hits one distant enemy.') },
  ],
  healer: [
    { name: L('치유의 빛', 'Healing Light'), cost: 4, range: 4, shape: 'single', effect: 'heal', power: 26, description: L('동료 한 명의 체력을 26 회복한다.', 'Restores 26 HP to one ally.') },
    { name: L('빛의 장막', 'Veil of Light'), cost: 5, range: 3, shape: 'cross', effect: 'ward', power: 0, description: L('십자 범위의 동료가 받는 피해를 두 차례 동안 줄인다.', 'Allies in a cross-shaped area take less damage for two rounds.') },
  ],
  ranger: [{name:L('덫 설치', 'Set Trap'),cost:4,range:3,shape:'single',effect:'ward',power:18,description:L('빈 칸에 덫을 설치한다. 적이 밟으면 18 피해를 받고 행동을 마친다.', 'Sets a trap on an empty tile. An enemy that steps on it takes 18 damage and ends its turn.')},{name:L('정밀 사격', 'Precise Shot'),cost:3,range:5,shape:'single',effect:'damage',power:1.4,description:L('멀리 있는 적을 정확히 맞힌다.', 'Hits a distant enemy exactly.')}],
  rogue: [{name:L('그림자 도약', 'Shadow Leap'),cost:5,range:4,shape:'single',effect:'damage',power:1.5,description:L('적의 등 뒤 빈 칸으로 이동해 공격한다. 착지할 곳이 있어야 한다.', 'Leaps to the empty tile behind an enemy and strikes. Needs room to land.')},{name:L('쌍검 베기', 'Twin Blades'),cost:3,range:1,shape:'single',effect:'damage',power:1.6,description:L('인접한 적을 연속으로 벤다.', 'Slashes an enemy next to you again and again.')}],
  shield: [], watermage: [], shaman: [], goblin: [], archer: [], boss: [],
};
export const ROLE_LABEL: Record<Role, string> = { ranger:L('숲의 궁수', 'Forest Archer'), rogue:L('그림자 도적', 'Shadow Rogue'), shield:L('방패병 · 정면 방어', 'Shieldbearer · front guard'), watermage:L('물 마법사 · 불길 진화', 'Water Mage · douses fire'), shaman:L('주술사 · 부활 1회', 'Shaman · revives once'), sword: L('별의 검사', 'Star Swordsman'), spear: L('왕국의 창병', 'Royal Spearman'), mage: L('불꽃 마법사', 'Flame Mage'), healer: L('빛의 치유사', 'Light Healer'), goblin: L('숲의 약탈자', 'Forest Raider'), archer: L('산적 궁수', 'Bandit Archer'), boss: L('검은 기사', 'Black Knight') };
export const STAGES = [
  { name: L('여울숲의 약속', 'A Promise in Rapids Forest'), place: L('여울숲 · 오래된 나무다리', 'Rapids Forest · Old Wooden Bridge'), objective: L('숲을 가로막은 적을 모두 물리치세요.', 'Defeat all enemies blocking the forest.'), boss: false,
    dialogue: [{ speaker: L('리아', 'Ria'), text: L('저 다리만 건너면 별의 등대가 보여. 해가 지기 전에 도착할 수 있겠지?', 'Once we cross that bridge we’ll see the Star Lighthouse. We’ll make it before sunset, right?') }, { speaker: L('테오', 'Theo'), text: L('잠깐. 다리 건너에 누가 있어… 여행자를 기다리는 얼굴은 아닌데.', 'Wait. Someone’s across the bridge… and they don’t look like they’re here to greet travelers.') }, { speaker: L('아린', 'Arin'), text: L('모두 내 뒤로! 좁은 다리에서는 한꺼번에 달려들지 못할 거야.', 'Everyone, behind me! They can’t all rush us on a narrow bridge.') }],
    after: L('숲길에 다시 고요가 찾아왔다. 네 사람은 오래된 다리를 건너 별의 등대로 향했다.', 'Quiet returned to the forest road. The four crossed the old bridge and headed for the Star Lighthouse.') },
  { name: L('바람이 머무는 언덕', 'The Hill Where the Wind Rests'), place: L('바람 언덕 · 무너진 성벽', 'Windy Hill · Fallen Wall'), objective: L('고지의 궁수를 포함한 적을 모두 물리치세요.', 'Defeat all enemies, including the archers on high ground.'), boss: false,
    dialogue: [{ speaker: L('노아', 'Noah'), text: L('언덕 위에 궁수들이 있어요. 높이 차이가 나면 공격이 더 아플 거예요.', 'There are archers on the hill. Attacks from above will hurt more.') }, { speaker: L('테오', 'Theo'), text: L('내가 앞을 막을게. 리아, 저들이 모이는 순간을 노려.', 'I’ll hold the front. Ria, wait for the moment they bunch up.') }, { speaker: L('리아', 'Ria'), text: L('좋아. 불꽃별 한 번이면 밤하늘처럼 반짝일 거야!', 'Got it. One Flame Star and they’ll sparkle like the night sky!') }],
    after: L('언덕 너머, 꺼진 등대가 모습을 드러냈다. 누군가 별빛을 가두고 있었다.', 'Beyond the hill the dark lighthouse came into view. Someone was holding the starlight captive.') },
  { name: L('꺼지지 않는 별빛', 'Starlight That Never Fades'), place: L('별의 등대 · 봉인된 뜰', 'Star Lighthouse · Sealed Court'), objective: L('검은 기사 모르덴을 물리치세요.', 'Defeat the Black Knight Morden.'), boss: true,
    dialogue: [{ speaker: L('모르덴', 'Morden'), text: L('이 빛이 꺼지면 왕국도 길을 잃는다. 너희 같은 아이들이 무엇을 바꿀 수 있지?', 'If this light goes out, the kingdom loses its way too. What could children like you change?') }, { speaker: L('아린', 'Arin'), text: L('혼자라면 모르겠지만… 우리는 넷이야.', 'Alone, maybe nothing… But there are four of us.') }, { speaker: L('노아', 'Noah'), text: L('등대의 빛을 되찾아요. 돌아갈 길을 기다리는 사람들을 위해서.', 'Let’s take back the light. For everyone waiting to find their way home.') }],
    after: L('등대에 별빛이 돌아왔다. 길을 잃었던 배들이 다시 항구를 향했다. 네 사람의 첫 원정은 끝났지만, 새로운 모험은 이제 시작이었다.', 'Starlight returned to the lighthouse. Lost ships turned for the harbor again. The four had finished their first expedition, but a new adventure was only beginning.') },
  ...SEA_STAGES,
] as const;
export const FINAL_STAGE = STAGES.length - 1;
export const WIDTH = 12, HEIGHT = 10;
export const key = (p: Point) => `${p.x},${p.y}`;
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
export function makeMap(stage: number, finale = false): Tile[] {
  return Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
    const x = i % WIDTH, y = Math.floor(i / WIDTH);
    if(finale)return finaleTile({x,y});
    if(stage>=3)return seaTile(stage,{x,y});
    const river = stage === 0 && x === 5;
    const bridge = river && (y === 5 || y === 6);
    const height = stage === 0 ? (x >= 8 && y <= 4 ? 1 : 0) : stage === 1 ? (x >= 7 ? (y <= 4 ? 2 : 1) : x >= 5 ? 1 : 0) : (x >= 7 && y >= 2 && y <= 6 ? 1 : 0);
    return { x, y, height, terrain: bridge ? 'bridge' : river ? 'water' : stage === 2 && x >= 6 ? 'stone' : 'grass' };
  });
}
const HERO_NAMES: Record<string, string> = { arin: L('아린', 'Arin'), theo: L('테오', 'Theo'), ria: L('리아', 'Ria'), noah: L('노아', 'Noah'), sera: L('세라', 'Sera'), kai: L('카이', 'Kai') };
/** Names follow the language, so a saved game gets them again on load. */
function unitName(id: string, role: Role, stage: number, finale = false): string {
  if (HERO_NAMES[id]) return HERO_NAMES[id];
  if (role === 'shield' || role === 'watermage' || role === 'shaman') return ROLE_LABEL[role];
  if (role === 'boss' && finale) return [L('모르덴', 'Morden'), L('레벤', 'Leven'), L('아스트라', 'Astra')][Number(id.replace('enemy-', ''))];
  if (role === 'boss' && stage === 5 && id === 'enemy-6') return L('별의 기사', 'Star Knight');
  if (role === 'boss') return stage === 4 ? L('레벤', 'Leven') : stage === 5 ? L('아스트라', 'Astra') : L('모르덴', 'Morden');
  const kind = role === 'archer' ? stage >= 3 ? L('검은 돛 궁수', 'Black Sail Archer') : L('산적 궁수', 'Bandit Archer') : stage >= 3 ? L('별빛 약탈자', 'Starlight Raider') : L('숲 고블린', 'Forest Goblin');
  return `${kind} ${Number(id.replace('enemy-', '')) + 1}`;
}
function createUnit(id: string, role: Role, team: Unit['team'], x: number, y: number, stage = 0): Unit {
  const stats: Record<Role, [number, number, number, number, number]> = {
    ranger:[44,22,18,4,4], rogue:[48,20,20,4,5], shield:[65,0,16,7,3], watermage:[42,12,16,3,3], shaman:[46,4,14,3,3], sword: [58, 16, 19, 6, 4], spear: [66, 16, 18, 8, 4], mage: [40, 28, 17, 3, 4], healer: [46, 26, 12, 5, 4],
    goblin: [32 + stage * 9, 0, 12 + stage * 2, 3, 3], archer: [28 + stage * 8, 0, 11 + stage * 2, 2, 3], boss: [stage>=3?148+(stage-3)*20:112, 0, 22, 9, 3],
  };
  const [hp, mp, attack, defense, move] = stats[role];
  return { id, name: unitName(id, role, stage), role, team, x, y, hp, maxHp: hp, mp, maxMp: mp, attack, defense, move, level: 1, xp: 0, moved: false, acted: false, ward: 0 };
}
const starts = [{ x: 2, y: 5 }, { x: 2, y: 6 }, { x: 1, y: 5 }, { x: 1, y: 6 }];
/** 별자리 원정 한 판의 상태. 본편에서는 null이다. found는 이 판에서 연 상자, reward는 이 판에서 받은 것이다. */
export interface Trial extends TrialSetup { arrived: boolean; found: string[]; reward: { xp: number; gear: string[] } | null }
export class Battle {
  trial: Trial | null = null;
  stars: number[] = STAGES.map(() => 0);
  finaleWon = false;
  reserve: Unit[] = [];
  traps: {x:number;y:number;ownerId:string;power:number}[] = [];
  get roster() { return [...this.allies,...this.reserve]; }
  recruit(id: string) {
    if(!this.resting||!(['sera','kai'].includes(id))||this.roster.some(u=>u.id===id)||this.stage<(id==='sera'?0:1))return false;
    const u=createUnit(id,id==='sera'?'ranger':'rogue','ally',1,5);
    this.gainXp(u,(Math.max(1,Math.floor(this.roster.reduce((n,v)=>n+v.level,0)/this.roster.length))-1)*80);this.reserve.push(u);this.note(L(`${u.name}이 원정대에 합류했습니다! 출전 편성에서 교체하세요.`, `${u.name} joined the expedition! Swap companions in the party panel.`));return true;
  }
  swapParty(activeId:string,reserveId:string) {
    if(!this.resting)return false;const active=this.allies.find(u=>u.id===activeId),i=this.reserve.findIndex(u=>u.id===reserveId);if(!active||i<0)return false;
    const incoming=this.reserve[i];Object.assign(incoming,{x:active.x,y:active.y,hp:incoming.maxHp,mp:incoming.maxMp,moved:false,acted:false,ward:0});this.units[this.units.indexOf(active)]=incoming;this.reserve[i]=active;this.selected=this.allies[0].id;return true;
  }
  behind(v:Unit) { const f=this.facings[v.id]??{x:-1,y:0};const dx=Math.abs(f.x)>=Math.abs(f.y)?Math.sign(f.x)||-1:0,dy=dx?0:Math.sign(f.y)||1;const p={x:v.x-dx,y:v.y-dy};return this.inside(p)&&this.tile(p).terrain!=='water'&&!this.at(p)?p:null; }
  stage: number;
  round = 1;
  phase: Phase = 'intro';
  dialogue = 0;
  selected = 'arin';
  units: Unit[];
  tiles: Tile[];
  potions = 3;
  log: string[] = [L('네 사람의 첫 원정이 시작됩니다.', 'The four set out on their first expedition.')];
  routes: Record<string, Point[]> = {};
  get undo() { const path = this.routes[this.selected]; return path ? { id: this.selected, path } : null; }
  set undo(value: { id: string; path: Point[] } | null) { if (value) this.routes[value.id] = value.path; else delete this.routes[this.selected]; }
  lastEvent: BattleEvent | null = null;
  /** Everyone's HP as the enemy turn began. Not saved: a battle loaded in the middle of one does not know it. */
  hpBeforeEnemies: Map<string, number> | null = null;
  facings: Record<string, Point> = {};
  camp: CampState | null = null;
  inventory = [...START_GEAR];
  loadouts: Record<string,Loadout> = {arin:{weapon:'sword-start'},theo:{weapon:'spear-start'},ria:{weapon:'mage-start'},noah:{weapon:'healer-start'}};
  opened: string[] = [];
  rewarded: number[] = [];
  sideQuest = false;
  sideCompleted: number[] = [];
  rescued: string[] = [];
  bossPhase = 1;
  bossWarning: Point[] = [];
  cutBridges: Point[] = [];
  burning: {x:number;y:number;turns:number}[] = [];
  get resting() { return this.phase === 'camp' || this.phase === 'stars'; }
  /** 이 전투의 이름, 목표, 대화. 원정이면 본편의 장을 바꿔 쓴다. */
  get info(): StageInfo { return !this.trial ? STAGES[this.stage] : this.trial.finale ? FINALE : trialInfo(STAGES[this.stage], this.stage, this.trial.tier); }
  get rule(): RuleId | null { return this.trial && !this.trial.finale && this.trial.tier >= 2 ? TRIAL_RULES[this.stage].id : null; }
  get starTotal() { return this.stars.reduce((sum, n) => sum + n, 0); }
  get fireDamage() { return this.trial ? trialFire(this.trial.level) : 8; }
  /** 예고 공격을 하는 보스. 마지막 전투에서는 살아 있는 첫 보스가 이어받고, 나머지는 직접 다가와 싸운다. */
  get lead() { const bosses = this.units.filter(u => u.role === 'boss'); return this.trial?.finale ? bosses.find(u => u.hp > 0) ?? bosses.at(-1) : bosses[0]; }
  get bossName() { return this.lead?.name ?? L('모르덴', 'Morden'); }
  get environmentEnabled() { return this.stage >= 3 && !this.sideQuest; }
  get breakableBridges() { return this.environmentEnabled && this.stage<=4 ? [{x:5,y:5}] : []; }
  canCut(p:Point) { return this.canAct()&&this.breakableBridges.some(v=>key(v)===key(p))&&this.tile(p).terrain==='bridge'&&distance(this.actor,p)<=1&&!this.at(p); }
  pushDestination(p:Point) { const u=this.actor;return {x:p.x+Math.sign(p.x-u.x),y:p.y+Math.sign(p.y-u.y)}; }
  pushPreview(p:Point) {
    const v=this.at(p);if(!v||v.team!=='enemy'||distance(this.actor,p)!==1)return L('인접한 적을 선택하세요', 'Choose an enemy next to you');
    if(v.role==='boss')return L('보스 · 밀어내기 면역', 'Boss · can’t be pushed');
    const dest=this.pushDestination(p);
    if(this.inside(dest)&&this.at(dest))return L('뒤쪽 칸이 막혀 있어요', 'The tile behind is blocked');
    if(!this.inside(dest)||this.tile(dest).terrain==='water')return L('바다·절벽 밖으로 추락 · 즉시 격파', 'Falls into the sea · defeated at once');
    const fall=this.tile(v).height-this.tile(dest).height;
    return L(`한 칸 밀기 · 피해 ${6+Math.max(0,fall)*10}${fall>0?' · 낙하':''}`, `Push one tile · ${6+Math.max(0,fall)*10} damage${fall>0?' · fall':''}`);
  }
  environmentAction(p:Point,mode:Mode) {
    if(!this.environmentEnabled||!this.canAct()||!this.inside(p))return false;
    const u=this.actor;
    if(mode==='cut'){
      if(!this.canCut(p))return false;this.cutBridges.push({x:p.x,y:p.y});this.tile(p).terrain='water';
      for(const [id,path] of Object.entries(this.routes))if(path.some(v=>key(v)===key(p)))delete this.routes[id];
      this.note(L(`${u.name}이 낡은 다리를 끊었습니다. 남쪽의 튼튼한 다리로 우회할 수 있어요.`, `${u.name} cut the old bridge. The sturdy south bridge still stands.`));this.lastEvent=null;
    }else if(mode==='ignite'){
      if(distance(u,p)>3||this.tile(p).terrain!=='grass'||this.burning.some(v=>key(v)===key(p)))return false;
      this.burning.push({x:p.x,y:p.y,turns:2});this.note(L(`${u.name}이 풀밭에 불을 붙였습니다. 아군 차례 종료마다 ${this.fireDamage} 피해 · 2회.`, `${u.name} set the grass on fire. ${this.fireDamage} damage at the end of your next 2 turns.`));
      this.lastEvent={actorId:u.id,from:{x:u.x,y:u.y},to:p,kind:'damage',text:L('점화', 'Fire'),mode};
    }else if(mode==='push'){
      const v=this.at(p);if(!v||v.team!=='enemy'||v.role==='boss'||distance(u,v)!==1)return false;
      const dest=this.pushDestination(v);if(this.inside(dest)&&this.at(dest))return false;
      const from={x:v.x,y:v.y},fall=this.inside(dest)?Math.max(0,this.tile(v).height-this.tile(dest).height):0;
      const drowned=!this.inside(dest)||this.tile(dest).terrain==='water',amount=drowned?v.hp:6+fall*10;
      if(drowned)v.banished=true;v.hp=Math.max(0,v.hp-amount);if(!drowned){v.x=dest.x;v.y=dest.y;}
      this.facings[u.id]={x:from.x-u.x,y:from.y-u.y};
      this.lastEvent={actorId:u.id,from:{x:u.x,y:u.y},to:from,kind:'damage',text:drowned?L('추락', 'Fell'):`−${amount}`,mode,hits:[{id:v.id,at:from,text:drowned?L('추락', 'Fell'):`−${amount}`}]};
      this.note(L(`${u.name}이 ${v.name}을 밀었습니다.${drowned?' 추락으로 격파!':` 피해 ${amount}${fall?' · 낙하':''}`}`, `${u.name} pushed ${v.name}.${drowned?' It fell and was defeated!':` ${amount} damage${fall?' · fall':''}`}`));this.gainXp(u,v.hp===0?35:15);
    }else return false;
    u.acted=true;this.undo=null;this.checkResult();this.autoEnd();return true;
  }
  tickFire() {
    for(const fire of this.burning){
      const v=this.at(fire);if(v){const amount=Math.round(this.fireDamage*(v.ward>0?0.65:1));v.hp=Math.max(0,v.hp-amount);if(v.hp===0)delete this.routes[v.id];this.note(L(`${v.name} · 불길 −${amount} HP${v.hp===0?' · 쓰러짐':''}`, `${v.name} · fire −${amount} HP${v.hp===0?' · down':''}`));}fire.turns--;
    }
    this.burning=this.burning.filter(f=>f.turns>0);this.checkResult();
  }
  continuePartTwo() { if(this.stage!==2||this.phase!=='ending')return false;this.phase='won';return this.enterCamp(); }
  get civilians() { return [{ id: 'elder', name: L('길 잃은 노인', 'Lost elder'), x: 4, y: 3 }, { id: 'child', name: L('숲의 아이', 'Forest child'), x: 8, y: 6 }, { id: 'traveler', name: L('다친 여행자', 'Hurt traveler'), x: 9, y: 3 }]; }
  get objective() { return this.sideQuest ? L(`8턴 안에 주민 3명 구출 · ${this.rescued.length}/3 · 남은 ${Math.max(0, 9-this.round)}턴`, `Rescue 3 villagers in 8 rounds · ${this.rescued.length}/3 · rounds left: ${Math.max(0, 9-this.round)}`) : this.info.objective; }
  get victoryText() { return this.sideQuest ? L('주민들이 안전한 숲길로 돌아갔습니다. 야영지로 돌아가 새 힘을 정비하세요.', 'The villagers are back on a safe road. Return to camp and get ready with your new strength.') : this.info.after; }
  promote(id: string, training: 'power' | 'reach') {
    const u = this.roster.find(v => v.id === id);
    if (!this.resting || !u || u.promoted || u.level < PROMOTION_LEVEL || !['power', 'reach'].includes(training)) return false;
    u.promoted = true; u.training = training;
    this.note(L(`${u.name} · ${JOBS[u.role]!.promoted} 전직! 외형과 첫 기술이 강화됩니다.`, `${u.name} is now a ${JOBS[u.role]!.promoted}! A new look and a stronger first skill.`)); return true;
  }
  skills(u = this.actor) {
    const skills = SKILLS[u.role].map((s, i) => i === 0 && u.promoted ? { ...s, power: u.training === 'power' ? s.power * (s.effect === 'damage' ? 1.25 : 1.3) : s.power, range: s.range + (u.training === 'reach' && s.shape !== 'line' ? 1 : 0), description: `${s.description} · ${u.training === 'power' ? L('위력 강화', 'more power') : s.shape === 'line' ? L('관통 한 칸 추가', 'pierces one more tile') : L('사거리 +1', 'range +1')}` } : s);
    if (u.promoted && u.level >= HIDDEN_LEVEL && JOBS[u.role]) skills.push(JOBS[u.role]!.hidden);
    return skills;
  }
  startSideQuest() {
    if (this.phase !== 'camp' || this.stage>=2 || this.sideCompleted.includes(this.stage)) return null;
    const next = this.carryTo(new Battle(this.stage, this.allies)); next.sideQuest = true;
    next.tiles = makeMap(1).map(t => ({ ...t, height: 0, terrain: 'grass' as const }));
    next.units.filter(u => u.team === 'enemy').forEach((u,i) => { u.x = 6 + i % 3; u.y = 1 + Math.floor(i/3) * 7; });
    return next;
  }
  rescue(id: string) {
    const p = this.civilians.find(v => v.id === id);
    if (!this.sideQuest || !this.canAct() || !p || this.rescued.includes(id) || distance(this.actor,p) > 1 || this.at(p)?.team === 'enemy') return false;
    this.rescued.push(id); this.actor.acted = true; this.undo = null; this.lastEvent = null;
    this.note(L(`${this.actor.name}이 ${p.name}을 안전한 길로 안내했습니다.`, `${this.actor.name} led the ${p.name.toLowerCase()} to safety.`)); this.gainXp(this.actor,25); this.checkResult(); this.autoEnd(); return true;
  }
  returnFromSideQuest() {
    if (!this.sideQuest || !['won','lost'].includes(this.phase)) return null;
    const next = this.carryTo(new Battle(this.stage,this.allies));
    next.units.filter(u => u.team === 'enemy').forEach(u => u.hp = 0);
    next.phase = 'won'; next.enterCamp(); return next;
  }
  prepareBossWarning() {
    const boss = this.lead;
    if (!boss || boss.hp === 0 || this.sideQuest) { this.bossWarning = []; return; }
    const near = this.allies.filter(u => u.hp > 0).sort((a,b) => distance(boss,a)-distance(boss,b));
    if (!near.length) return;
    // 마지막 전투는 살아 있는 보스 수만큼, 그림자가 갈라진 모르덴은 가장 가까운 동료와 가장 먼 동료를 노린다.
    const aimed = this.trial?.finale ? near.slice(0, this.units.filter(u => u.role === 'boss' && u.hp > 0).length) : this.rule === 'twin' ? [near[0], near.at(-1)!] : [near[0]];
    this.bossWarning = this.tiles.filter(t => aimed.some(target => distance(t,target) <= (this.bossPhase === 2 ? 2 : 1))).map(t => ({x:t.x,y:t.y}));
    this.note(L(`${this.bossName} · ${this.bossPhase === 2 ? '암흑 폭풍' : '그림자 베기'} 예고! 붉은 칸에서 벗어나세요.`, `${this.bossName} is about to use ${this.bossPhase === 2 ? 'Dark Storm' : 'Shadow Slash'}! Get off the red tiles.`));
  }

  constructor(stage = 0, party?: Unit[], setup?: TrialSetup) {
    this.stage = stage; this.tiles = makeMap(stage, setup?.finale);
    if (setup) this.trial = { ...setup, arrived: false, found: [], reward: null };
    this.units = party ? party.map((u, i) => ({ ...u, ...starts[i], hp: u.maxHp, mp: u.maxMp, moved: false, acted: false, ward: 0 })) : [
      createUnit('arin', 'sword', 'ally', 2, 5), createUnit('theo', 'spear', 'ally', 2, 6),
      createUnit('ria', 'mage', 'ally', 1, 5), createUnit('noah', 'healer', 'ally', 1, 6),
    ];
    this.selected=this.allies[0].id;
    const enemies: [Role, number, number][] = setup?.finale ? FINALE_ENEMIES.map(v=>[...v] as [Role,number,number]) : stage>=3 ? SEA_ENEMIES[stage-3].map(v=>[...v] as [Role,number,number]) : stage === 0 ? [['goblin', 6, 5], ['goblin', 7, 6], ['archer', 9, 3], ['goblin', 9, 6]] : stage === 1 ? [['goblin', 5, 5], ['goblin', 6, 7], ['archer', 8, 3], ['archer', 9, 4], ['goblin', 9, 7]] : [['goblin', 5, 4], ['goblin', 6, 7], ['archer', 8, 2], ['archer', 9, 7], ['boss', 9, 4]];
    if(stage>=3&&!setup?.finale){enemies.forEach((entry,i)=>{ const roles:Role[]=['shield','watermage','shaman'];if([0,1,5].includes(i)&&entry[0]!=='boss')entry[0]=roles[[0,1,5].indexOf(i)]; });}
    if (this.rule === 'escort') enemies.push([...ESCORT]);
    this.units.push(...enemies.map(([role, x, y], i) => this.createEnemy(i, role, x, y)));
    if (this.rule === 'severed') { this.cutBridges = this.breakableBridges.map(p => ({ ...p })); this.cutBridges.forEach(p => { this.tile(p).terrain = 'water'; }); }
    if (this.rule === 'blaze') this.burning = BLAZE.filter(p => !this.at(p)).map(p => ({ ...p, turns: 4 }));
  }
  private createEnemy(i: number, role: Role, x: number, y: number): Unit {
    const u = createUnit(`enemy-${i}`, role, 'enemy', x, y, this.stage);
    if (!this.trial) return u;
    const { hp, attack } = trialScale(this.stage, this.trial, { hp: u.maxHp, attack: u.attack });
    return { ...u, name: unitName(u.id, role, this.stage, this.trial.finale), hp, maxHp: hp, attack };
  }
  /** 1장 원정의 증원. 동쪽 끝의 빈칸에 나타나고, 적 차례 도중에 왔으면 다음 적 차례부터 움직인다. */
  arrive() {
    if (this.rule !== 'ambush' || !this.trial || this.trial.arrived) return false;
    this.trial.arrived = true;
    for (const [role, x, y] of AMBUSH) {
      const p = this.tiles.filter(t => t.x >= 6 && t.terrain !== 'water' && !this.at(t)).sort((a, b) => distance(a, { x, y }) - distance(b, { x, y }))[0];
      this.units.push({ ...this.createEnemy(this.units.filter(u => u.team === 'enemy').length, role, p.x, p.y), acted: true });
    }
    this.note(L('숲에서 적 셋이 더 나타났습니다!', 'Three more enemies come out of the forest!')); return true;
  }
  get actor() { return this.units.find(u => u.id === this.selected)!; }
  get allies() { return this.units.filter(u => u.team === 'ally'); }
  stats(u: Unit, loadout = this.loadouts[u.id] ?? {}): GearStats {
    const s: GearStats = {attack:u.attack,defense:u.defense,move:u.move,mpDiscount:0,healing:0,dash:0};
    if(u.team==='ally') for(const id of Object.values(loadout)) for(const [stat,value] of Object.entries(GEAR[id]?.bonus ?? {})) s[stat as keyof GearStats]+=value;
    s.attack=Math.max(1,s.attack);s.defense=Math.max(0,s.defense);s.move=Math.max(1,Math.min(6,s.move));return s;
  }
  skillCost(mode: Mode, u=this.actor) { const skill=this.skill(mode,u);return skill?Math.max(1,skill.cost-this.stats(u).mpDiscount):0; }
  equip(id: string, slot: Slot, gear: string | null) {
    const u=this.roster.find(v=>v.id===id);
    if(!this.resting||!u||!SLOTS.includes(slot))return false;
    if(gear && (!this.inventory.includes(gear)||GEAR[gear]?.slot!==slot||!GEAR[gear].roles.includes(u.role)||Object.entries(this.loadouts).some(([owner,slots])=>owner!==id&&Object.values(slots).includes(gear))))return false;
    this.loadouts[id]??={};if(gear)this.loadouts[id][slot]=gear;else delete this.loadouts[id][slot];return true;
  }
  isOpened(id: string) { return (this.trial ? this.trial.found : this.opened).includes(id); }
  get treasures() { return this.sideQuest || this.trial?.finale ? [] : TREASURES[this.stage]; }
  canOpen(id: string) { const t=this.treasures.find(v=>v.id===id);return !!t&&this.canAct()&&!this.isOpened(id)&&distance(this.actor,t)<=1&&this.at(t)?.team!=='enemy'; }
  openChest(id: string) {
    if(!this.canOpen(id))return false;const t=this.treasures.find(v=>v.id===id)!;
    // 원정에서는 상자가 다시 채워진다. 이미 가진 장비뿐이면 회복약을 대신 준다.
    if(this.trial){
      const fresh=t.items.filter(v=>!this.inventory.includes(v)),potions=Math.max(t.potions,fresh.length?0:1);
      this.trial.found.push(id);if(!this.opened.includes(id))this.opened.push(id);this.inventory.push(...fresh);this.potions=Math.min(6,this.potions+potions);
      this.actor.acted=true;this.undo=null;this.lastEvent=null;
      this.note(`${this.actor.name} · ${t.name} ${L('개봉', 'opened')}${fresh.length?` · ${fresh.map(v=>GEAR[v].name).join(', ')}`:''}${potions?L(' · 회복약 +1', ' · potion +1'):''}`);this.autoEnd();return true;
    }
    this.opened.push(id);this.inventory=[...new Set([...this.inventory,...t.items])];this.potions=Math.min(6,this.potions+t.potions);
    this.actor.acted=true;this.undo=null;this.lastEvent=null;
    this.note(`${this.actor.name} · ${t.name} ${L('개봉', 'opened')} · ${t.items.map(v=>GEAR[v].name).join(', ')}${t.potions?L(' · 회복약 +1', ' · potion +1'):''}`);this.autoEnd();return true;
  }
  carryTo(next: Battle) { next.reserve=structuredClone(this.reserve);next.sideCompleted=[...this.sideCompleted];next.inventory=[...this.inventory];next.loadouts=structuredClone(this.loadouts);next.opened=[...this.opened];next.rewarded=[...this.rewarded];next.stars=[...this.stars];next.finaleWon=this.finaleWon;next.potions=Math.max(3,this.potions);return next; }
  retryStage() { if(this.sideQuest) { const base=this.carryTo(new Battle(this.stage,this.allies));base.phase='camp';return base.startSideQuest()!; } return this.carryTo(new Battle(this.stage,this.allies,this.trial?this.setup(this.trial.tier,this.trial.finale):undefined)); }
  /** 적의 기준 레벨은 동료 가운데 높은 네 명의 평균이다. 낮은 동료를 앞세워 적을 약하게 만들 수 없다. */
  private setup(tier: Tier, finale = false): TrialSetup {
    const top = this.roster.map(u => u.level).sort((a, b) => b - a).slice(0, 4);
    return { tier, finale, level: Math.round(top.reduce((sum, n) => sum + n, 0) / top.length) };
  }
  get canOpenStars() { return !!this.trial || this.phase === 'stars' || !this.sideQuest && this.stage === FINAL_STAGE && ['won', 'ending'].includes(this.phase); }
  /** 별자리 지도로 간다. 엔딩 뒤, 원정이 끝난 뒤, 원정을 포기할 때 쓴다. 모두 회복한다. */
  openStarMap(): Battle | null {
    if (!this.canOpenStars) return null;
    const next = this.carryTo(new Battle(FINAL_STAGE, this.allies));
    next.units.filter(u => u.team === 'enemy').forEach(u => { u.hp = 0; });
    next.reserve.forEach(u => { u.hp = u.maxHp; u.mp = u.maxMp; });
    next.phase = 'stars'; next.note(L('별자리 지도에서 다음 원정을 고르세요.', 'Choose your next trial on the star map.')); return next;
  }
  startTrial(stage: number, tier: Tier): Battle | null {
    if (this.phase !== 'stars' || !Number.isInteger(stage) || stage < 0 || stage > FINAL_STAGE || ![1, 2, 3].includes(tier) || tier > this.stars[stage] + 1) return null;
    return this.carryTo(new Battle(stage, this.allies, this.setup(tier)));
  }
  startFinale(): Battle | null { return this.phase === 'stars' && this.starTotal >= FINALE_STARS ? this.carryTo(new Battle(FINAL_STAGE, this.allies, this.setup(3, true))) : null; }
  private winTrial(trial: Trial) {
    const first = trial.finale ? !this.finaleWon : this.stars[this.stage] < trial.tier;
    if (trial.finale) this.finaleWon = true; else this.stars[this.stage] = Math.max(this.stars[this.stage], trial.tier);
    const gear = STAR_GEAR.filter(r => this.starTotal >= r.stars && !this.inventory.includes(r.gear)).map(r => r.gear);
    this.inventory.push(...gear);
    trial.reward = { xp: 25 + (first ? firstClearXp(trial.tier, trial.finale) : 0), gear };
    this.roster.forEach(u => this.gainXp(u, trial.reward!.xp));
    this.note(L(`원정 승리! 동료 모두 경험치 +${trial.reward.xp}.`, `Trial won! EXP +${trial.reward.xp} for everyone.`));
  }
  tile(p: Point) { return this.tiles[p.y * WIDTH + p.x]; }
  inside(p: Point) { return Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x < WIDTH && p.y < HEIGHT; }
  at(p: Point) { return this.units.find(u => u.hp > 0 && u.x === p.x && u.y === p.y); }
  note(message: string) { this.log = [...this.log.slice(-7), message]; }
  canAct(u = this.actor) { return this.phase === 'player' && u.team === 'ally' && u.hp > 0 && !u.acted; }
  advanceDialogue() {
    if (this.phase !== 'intro') return;
    if (this.dialogue < this.info.dialogue.length - 1) this.dialogue++;
    else { this.phase = 'player'; this.note(L('동료를 선택하고 파란 칸으로 이동하세요.', 'Choose a companion and move to a blue tile.')); this.prepareBossWarning(); }
  }
  paths(u = this.actor): Map<string, Point[]> {
    const paths = new Map<string, Point[]>([[key(u), [{ x: u.x, y: u.y }]]]);
    const queue: Point[] = [{ x: u.x, y: u.y }];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i], path = paths.get(key(p))!;
      if (path.length - 1 >= this.stats(u).move) continue;
      for (const d of directions) {
        const n = { x: p.x + d.x, y: p.y + d.y };
        if (!this.inside(n) || paths.has(key(n)) || this.tile(n).terrain === 'water' || this.at(n) || Math.abs(this.tile(n).height - this.tile(p).height) > 1) continue;
        paths.set(key(n), [...path, n]); queue.push(n);
      }
    }
    return paths;
  }
  moveTo(p: Point) {
    const u = this.actor;
    if (!this.canAct(u) || u.moved || key(p) === key(u)) return false;
    const path = this.paths(u).get(key(p));
    if (!path) return false;
    this.undo = { id: u.id, path }; this.lastEvent = { actorId: u.id, path, from: { x: u.x, y: u.y }, to: p, text: '', kind: 'move' };
    this.facings[u.id] = { x: p.x - path[path.length - 2].x, y: p.y - path[path.length - 2].y };
    u.x = p.x; u.y = p.y; u.moved = true; return true;
  }
  /** Shared by the preview and execution so both choose the same approach. */
  approachPath(p: Point): Point[] | null {
    const u = this.actor, enemy = this.at(p);
    if (!this.canAct(u) || enemy?.team !== 'enemy') return null;
    if (this.targets('attack', u).some(t => key(t) === key(p))) return [{x:u.x,y:u.y}];
    if (u.moved) return null;
    const paths = [...this.paths(u).values()].filter(path => {
      const end = path.at(-1)!;
      return path.length > 1 && this.targets('attack', { ...u, ...end }).some(t => key(t) === key(p));
    });
    const danger = (q: Point) => Number(this.burning.some(t => key(t) === key(q))) + Number(this.bossWarning.some(t => key(t) === key(q)));
    paths.sort((a, b) => a.length - b.length || danger(a.at(-1)!) - danger(b.at(-1)!) || this.tile(b.at(-1)!).height - this.tile(a.at(-1)!).height);
    return paths[0] ?? null;
  }
  approachAttack(p: Point) {
    const path = this.approachPath(p);
    if (!path) return false;
    if (path.length === 1) return this.act(p, 'attack');
    if (!this.moveTo(path.at(-1)!)) return false;
    if (!this.act(p, 'attack')) { this.undoMove(); return false; }
    if (this.lastEvent) this.lastEvent.path = path;
    return true;
  }
  undoMove() {
    const u = this.actor;
    if (!this.canUndo()) return false;
    const p = this.undo!.path[0]; u.x = p.x; u.y = p.y; u.moved = false; this.undo = null; this.lastEvent = null; return true;
  }
  canUndo() { return this.canAct() && !!this.undo && !this.at(this.undo.path[0]); }
  skill(mode: Mode, u = this.actor) { return mode.startsWith('skill') ? this.skills(u)[Number(mode.slice(5))] : undefined; }
  attackRange(u: Unit) { return u.role === 'archer' && this.rule === 'longbow' ? 5 : ['archer','ranger','watermage','shaman'].includes(u.role) ? 4 : u.role === 'spear' ? 2 : 1; }
  area(p: Point, mode: Mode, u = this.actor): Point[] {
    const skill = this.skill(mode, u);
    if (!skill || skill.shape === 'single') return [p];
    if (skill.shape === 'cross') return [p, ...directions.map(d => ({ x: p.x + d.x, y: p.y + d.y }))].filter(q => this.inside(q));
    const dx = Math.sign(p.x - u.x), dy = Math.sign(p.y - u.y);
    if (distance(p, u) !== 1) return [];
    return Array.from({ length: (u.role === 'spear' ? 3 : 2) + (u.promoted && u.training === 'reach' ? 1 : 0) }, (_, i) => ({ x: u.x + dx * (i + 1), y: u.y + dy * (i + 1) })).filter(q => this.inside(q));
  }
  targets(mode: Mode, u = this.actor): Tile[] {
    if(mode==='cut')return this.environmentEnabled?this.breakableBridges.filter(p=>this.tile(p).terrain==='bridge'&&!this.at(p)&&distance(u,p)<=1).map(p=>this.tile(p)):[];
    if(mode==='ignite')return this.environmentEnabled?this.tiles.filter(t=>t.terrain==='grass'&&distance(u,t)<=3&&!this.burning.some(v=>key(v)===key(t))):[];
    if(mode==='push')return this.environmentEnabled?this.units.filter(v=>v.team==='enemy'&&v.hp>0&&v.role!=='boss'&&distance(u,v)===1).filter(v=>{const dest={x:v.x+Math.sign(v.x-u.x),y:v.y+Math.sign(v.y-u.y)};return !this.inside(dest)||!this.at(dest);}).map(v=>this.tile(v)):[];
    if(mode==='rescue')return this.sideQuest ? this.civilians.filter(v=>!this.rescued.includes(v.id)&&distance(u,v)<=1).map(v=>this.tile(v)) : [];
    if(mode.startsWith('skill')&&!this.skill(mode,u))return [];
    if(mode==='chest')return this.treasures.filter(t=>!this.isOpened(t.id)&&distance(u,t)<=1).map(t=>this.tile(t));
    if (mode === 'move') return this.tiles.filter(t => this.paths(u).has(key(t)) && key(t) !== key(u));
    const skill = this.skill(mode, u);
    const range = skill?.range ?? this.attackRange(u);
    return this.tiles.filter(t => t.terrain !== 'water' && distance(u, t) <= range && (skill?.shape === 'line' ? distance(u, t) === 1 : true));
  }
  affected(p: Point, mode: Mode, u = this.actor) {
    const skill = this.skill(mode, u), friendly = skill?.effect === 'heal' || skill?.effect === 'ward';
    const cells = new Set(this.area(p, mode, u).map(key));
    return this.units.filter(v => v.hp > 0 && cells.has(key(v)) && (friendly ? v.team === u.team : v.team !== u.team));
  }
  isDash(u: Unit, target: Point) {
    if (!['sword', 'spear'].includes(u.role) || !this.routes[u.id] || distance(u, target) !== 1) return false;
    const path = this.routes[u.id];
    if (path.length < 4) return false;
    const dx = target.x - u.x, dy = target.y - u.y;
    return path.slice(-4).every((p, i, tail) => i === 0 || (p.x - tail[i - 1].x === dx && p.y - tail[i - 1].y === dy && this.tile(p).height === this.tile(tail[i - 1]).height));
  }
  damage(u: Unit, v: Unit, mode: Mode = 'attack') {
    const skill = this.skill(mode, u), magic = ['watermage','shaman'].includes(u.role) || u.role === 'mage' && !!skill;
    const elevation = this.tile(u).height - this.tile(v).height;
    const dash = mode === 'attack' && this.isDash(u, v);
    const raw = (this.stats(u).attack * (skill?.power ?? 1) - this.stats(v).defense * (magic ? 0.35 : 1)) * (1 + Math.max(-2, Math.min(2, elevation)) * 0.12) * (dash ? 1.5+this.stats(u).dash : 1) * (v.ward > 0 ? 0.65 : 1);
    const f=this.facings[v.id]??{x:-1,y:0},dx=u.x-v.x,dy=u.y-v.y;const frontal=Math.abs(f.x)>=Math.abs(f.y)?dx*Math.sign(f.x||-1)>0&&Math.abs(dy)<=Math.abs(dx):dy*Math.sign(f.y)>0&&Math.abs(dx)<=Math.abs(dy);return Math.max(1,Math.round(raw*(v.role==='shield'&&frontal&&!magic?0.45:1)));
  }
  preview(p: Point, mode: Mode) {
    const u = this.actor, skill = this.skill(mode, u), affected = this.affected(p, mode);
    if ((mode === 'move' || mode === 'attack') && this.at(p)?.team === 'enemy') {
      const path = this.approachPath(p), v = this.at(p)!;
      if (!path) return L('공격 가능한 이동 칸이 없어요', 'No tile to attack from');
      const projected: Battle = Object.assign(Object.create(Object.getPrototypeOf(this)), this, {routes:{...this.routes, ...(path.length>1?{[u.id]:path}:{})}});
      const from = {...u,...path.at(-1)!}, amount = projected.damage(from,v);
      return L(`${path.length>1?`이동 ${path.length-1}칸 · `:''}${v.name} −${amount} HP · 남은 HP ${Math.max(0,v.hp-amount)}${projected.isDash(from,v)?' · 돌진':''} · MP 0`, `${path.length>1?`Move ${path.length-1} · `:''}${v.name} −${amount} HP · HP left ${Math.max(0,v.hp-amount)}${projected.isDash(from,v)?' · charge':''} · MP 0`);
    }
    if (mode === 'move') {
      const path = !u.moved && this.canAct() ? this.paths().get(key(p)) : null;
      return path && path.length>1 ? L(`이동 ${path.length-1}칸 / ${this.stats(u).move}칸 · 높이 ${this.tile(p).height}${this.burning.some(t=>key(t)===key(p))?' · 불길 주의':''}${this.bossWarning.some(t=>key(t)===key(p))?' · 보스 공격 예고':''}`, `Move ${path.length-1} / ${this.stats(u).move} · height ${this.tile(p).height}${this.burning.some(t=>key(t)===key(p))?' · on fire':''}${this.bossWarning.some(t=>key(t)===key(p))?' · boss will strike here':''}`) : L('이동할 수 없는 칸', 'Can’t move here');
    }
    if(u.role==='ranger'&&mode==='skill0')return this.targets(mode).some(t=>key(t)===key(p))?L('덫 설치 · 적에게 피해 + 행동 종료', 'Set trap · hurts an enemy and ends its turn'):L('설치할 수 없는 칸', 'Can’t set a trap here');
    if(u.role==='rogue'&&mode==='skill0'){const v=this.at(p),dest=v&&this.behind(v);return v&&dest&&this.targets(mode).some(t=>key(t)===key(p))?L(`뒤로 도약 · −${this.damage({...u,...dest},v,mode)} HP`, `Leap behind · −${this.damage({...u,...dest},v,mode)} HP`):L('착지할 뒤쪽 칸이 필요해요', 'Needs an empty tile behind it');}
    if(mode==='push')return this.pushPreview(p);
    if (!this.targets(mode).some(t => key(t) === key(p))) return L('사거리 밖', 'Out of range');
    if(mode==='cut')return L('다리 끊기 · 행동 1회 · 남쪽 다리는 유지', 'Cut the bridge · uses your action · south bridge stays');
    if(mode==='ignite')return L(`점화 · 차례 종료마다 ${this.fireDamage} 피해 · 아군도 피해 · 2회`, `Set fire · ${this.fireDamage} damage at the end of 2 turns · hurts allies too`);
    if(mode==='rescue')return this.civilians.find(v=>key(v)===key(p))?.name+L(' · 구출', ' · rescue');
    if(mode==='chest')return this.treasures.find(t=>key(t)===key(p))?.name??L('보물상자가 없는 칸', 'No chest here');
    return affected.map(v => `${v.name} ${skill?.effect === 'heal' ? `+${Math.min(skill.power+this.stats(u).healing, v.maxHp - v.hp)} HP` : skill?.effect === 'ward' ? L('보호', 'ward') : `−${this.damage(u, v, mode)} HP${mode === 'attack' && this.isDash(u, v) ? L(' · 돌진', ' · charge') : ''}`}`).join(' / ') || L('대상이 없는 칸', 'No target here');
  }
  act(p: Point, mode: Mode) {
    const u = this.actor;
    if(['cut','push','ignite'].includes(mode))return this.environmentAction(p,mode);
    if (mode === 'move') return this.moveTo(p);
    if(mode==='rescue'){const v=this.civilians.find(v=>key(v)===key(p));return v?this.rescue(v.id):false;}
    if(mode==='chest') { const t=this.treasures.find(v=>key(v)===key(p));return t?this.openChest(t.id):false; }
    if (!this.canAct(u) || !this.inside(p) || !this.targets(mode).some(t => key(t) === key(p))) return false;
    if(u.role==='ranger'&&mode==='skill0'){if(u.mp<this.skillCost(mode))return false;u.mp-=this.skillCost(mode);this.traps.push({x:p.x,y:p.y,ownerId:u.id,power:Math.round(this.skills(u)[0].power)});u.acted=true;this.undo=null;this.lastEvent={actorId:u.id,from:{x:u.x,y:u.y},to:p,text:L('덫', 'Trap'),kind:'ward',mode};this.note(L(`${u.name}이 덫을 설치했습니다.`, `${u.name} set a trap.`));this.gainXp(u,10);this.autoEnd();return true;}
    const skill = this.skill(mode, u), victims = this.affected(p, mode, u);
    if (!victims.length || (skill && u.mp < this.skillCost(mode))) return false;
    if (skill?.effect === 'heal' && victims.every(v => v.hp === v.maxHp)) return false;
    if (skill?.effect === 'ward' && victims.every(v => v.ward >= 2)) return false;
    if(u.role==='rogue'&&mode==='skill0'){const dest=this.behind(victims[0]);if(!dest)return false;Object.assign(u,dest,{moved:true});}
    if (skill) u.mp -= this.skillCost(mode);
    let xp = 0;
    const hits: NonNullable<BattleEvent['hits']> = [];
    this.facings[u.id] = { x: p.x - u.x, y: p.y - u.y };
    for (const v of victims) {
      if (skill?.effect === 'heal') {
        const amount = Math.min(Math.round(skill.power+this.stats(u).healing), v.maxHp - v.hp); v.hp += amount;
        if (amount > 0) xp += 15;
        this.note(L(`${u.name}의 ${skill.name} → ${v.name} +${amount} HP`, `${u.name}: ${skill.name} → ${v.name} +${amount} HP`));
        this.lastEvent = { actorId: u.id, mode, from: { x: u.x, y: u.y }, to: p, text: `+${amount}`, kind: 'heal' };
      } else if (skill?.effect === 'ward') {
        if (v.ward < 2) xp += 10;
        v.ward = 2; this.note(L(`${v.name}에게 빛의 보호가 깃듭니다.`, `A ward of light protects ${v.name}.`));
        this.lastEvent = { actorId: u.id, mode, from: { x: u.x, y: u.y }, to: p, text: L('수호', 'Ward'), kind: 'ward' };
      } else {
        const amount = this.damage(u, v, mode); v.hp = Math.max(0, v.hp - amount); xp += v.hp === 0 ? 35 : 15;
        this.note(L(`${u.name}${mode === 'attack' && this.isDash(u, v) ? '의 돌진' : skill ? `의 ${skill.name}` : '의 공격'} → ${v.name} −${amount} HP${v.hp === 0 ? ' · 쓰러짐' : ''}`, `${u.name}: ${mode === 'attack' && this.isDash(u, v) ? 'charge' : skill ? skill.name : 'attack'} → ${v.name} −${amount} HP${v.hp === 0 ? ' · down' : ''}`));
        this.lastEvent = { actorId: u.id, mode, from: { x: u.x, y: u.y }, to: p, text: `−${amount}`, kind: 'damage' };
      }
      hits.push({ id: v.id, at: { x: v.x, y: v.y }, text: this.lastEvent!.text });
    }
    this.lastEvent!.hits = hits;
    if(this.environmentEnabled&&u.role==='mage'&&(mode==='skill0'||mode==='skill2')){
      for(const q of this.area(p,mode,u))if(this.tile(q).terrain==='grass'&&!this.burning.some(f=>key(f)===key(q)))this.burning.push({x:q.x,y:q.y,turns:2});
      if(this.area(p,mode,u).some(q=>this.tile(q).terrain==='grass'))this.note(L('불꽃 마법이 풀밭을 태웠습니다. 아군도 불길을 피하세요.', 'Fire magic set the grass alight. Keep your allies out of it.'));
    }
    this.gainXp(u, xp); u.acted = true; this.undo = null; this.checkResult(); this.autoEnd(); return true;
  }
  gainXp(u: Unit, amount: number) {
    u.xp += amount;
    // 저장은 100레벨까지만 받는다. 원정을 되풀이하면 닿을 수 있어 여기서 멈춘다.
    while (u.xp >= 80 && u.level < MAX_LEVEL) {
      u.xp -= 80; u.level++; u.maxHp += 5;
      // 쓰러진 동료는 승리 경험치로 레벨이 올라도 일어나지 않는다. 그 칸에 다른 동료가 서 있을 수 있다.
      if (u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + 5);
      u.maxMp += 2; u.mp = Math.min(u.maxMp, u.mp + 2); u.attack += 2; u.defense++;
      this.note(L(`${u.name} 레벨 ${u.level}! 체력과 능력이 올랐습니다.`, `${u.name} reached level ${u.level}! HP and stats went up.`));
      if(u.level===PROMOTION_LEVEL)this.note(L(`${u.name} · 야영지에서 전직 가능!`, `${u.name} can change class at camp!`));
      if(u.level===HIDDEN_LEVEL)this.note(`${u.name} · ${u.promoted ? L(`${JOBS[u.role]?.hidden.name} 해금!`, `${JOBS[u.role]?.hidden.name} unlocked!`) : L('전직하면 히든스킬을 사용할 수 있어요.', 'Change class to use the hidden skill.')}`);
    }
    if (u.level >= MAX_LEVEL) u.xp = Math.min(u.xp, 79);
  }
  potion() {
    const u = this.actor;
    if (!this.canAct(u) || this.potions === 0 || u.hp === u.maxHp) return false;
    const amount = Math.min(30, u.maxHp - u.hp); u.hp += amount; this.potions--; u.acted = true; this.undo = null;
    this.note(L(`${u.name} 회복약 사용 · +${amount} HP`, `${u.name} used a potion · +${amount} HP`)); this.lastEvent = { actorId: u.id, from: { x: u.x, y: u.y }, to: { x: u.x, y: u.y }, text: `+${amount}`, kind: 'heal' }; this.gainXp(u, 10); this.autoEnd(); return true;
  }
  wait() { if (!this.canAct()) return false; this.actor.acted = true; this.undo = null; this.autoEnd(); return true; }
  autoEnd() { if (this.phase === 'player' && this.allies.every(u => u.hp === 0 || u.acted)) this.endTurn(); }
  endTurn() {
    if (this.phase !== 'player') return false;
    this.tickFire();if(this.phase!=='player')return true;
    this.routes = {}; this.phase = 'enemy'; this.hpBeforeEnemies = new Map(this.allies.map(u => [u.id, u.hp]));
    this.units.filter(u => u.team === 'enemy').forEach(u => { u.acted = false; u.moved = false; });
    this.note(L('적의 차례입니다.', 'Enemy turn.')); return true;
  }
  checkResult() {
    if(['won','camp','ending','lost'].includes(this.phase))return;
    const boss=this.lead, finale=!!this.trial?.finale;
    if(finale&&boss&&boss.hp>boss.maxHp/2)this.bossPhase=1;
    if(!this.sideQuest&&boss&&boss.hp>0&&boss.hp<=boss.maxHp/2&&this.bossPhase===1){this.bossPhase=2;this.note(L(`${this.bossName} 2페이즈 · 봉인 해방! 다음 예고부터 범위와 피해가 커집니다.`, `${this.bossName} phase 2 · unsealed! The next warnings cover more tiles and hit harder.`));}
    if (this.allies.every(u => u.hp === 0)) { this.phase = 'lost'; this.routes = {}; this.note(L('원정대가 쓰러졌습니다. 다시 도전할 수 있어요.', 'The party has fallen. You can try again.')); }
    else if (this.sideQuest ? this.rescued.length===3 : STAGES[this.stage].boss ? boss?.hp === 0 : this.units.filter(u => u.team === 'enemy').every(u => u.hp === 0)) {
      if(this.arrive())return;
      if(this.sideQuest){this.phase='won';this.routes={};if(!this.sideCompleted.includes(this.stage)){this.sideCompleted.push(this.stage);const reward=this.stage===0?120:160;this.roster.forEach(u=>this.gainXp(u,reward));this.note(L(`주민 구출 완료! 동료 모두 경험치 +${reward}.`, `Villagers rescued! EXP +${reward} for everyone.`));}return;}
      if(this.trial){this.phase='won';this.routes={};this.bossWarning=[];this.winTrial(this.trial);return;}
      this.phase = 'won'; this.routes = {}; this.roster.forEach(u => this.gainXp(u, 25)); this.note(L('전투 승리! 동료 모두 경험치 +25.', 'Victory! EXP +25 for everyone.'));
      if(!this.rewarded.includes(this.stage)){this.rewarded.push(this.stage);const id=this.stage===0?'acc-focus':this.stage===2?'armor-star':null;if(id){this.inventory=[...new Set([...this.inventory,id])];this.note(L(`승리 보상 · ${GEAR[id].name} 획득`, `Victory reward · ${GEAR[id].name}`));}}
    }
  }
  /** 건너뛰기: plays the rest of the enemy turn at once. Returns what the whole turn, watched part included, cost each companion; null if unknown. */
  finishEnemyTurn() {
    const before = this.phase === 'enemy' ? this.hpBeforeEnemies : null;
    for (let i = 0; i < 200 && this.phase === 'enemy'; i++) this.aiStep();
    return before && this.allies.flatMap(u => { const lost = (before.get(u.id) ?? u.hp) - u.hp; return lost > 0 ? [{ name: u.name, lost, down: u.hp === 0 }] : []; });
  }
  aiStep() {
    if (this.phase !== 'enemy') return false;
    const u = this.units.find(v => v.team === 'enemy' && v.hp > 0 && !v.acted);
    if (!u) {
      this.round++; this.phase = 'player'; this.allies.forEach(v => { v.moved = false; v.acted = false; v.ward = Math.max(0, v.ward - 1); });
      if(this.sideQuest&&this.round>8){this.phase='lost';this.lastEvent=null;this.note(L('구출 시간이 지났습니다. 야영지에서 다시 도전하세요.', 'Out of time for the rescue. Try again from camp.'));return false;}
      if(this.round>=3)this.arrive();
      this.prepareBossWarning();
      this.selected = this.allies.find(v => v.hp > 0)!.id; this.note(L('아군의 차례입니다.', 'Your turn.')); this.lastEvent = null; return false;
    }
    if(u===this.lead&&!this.sideQuest){
      const strike=this.trial?trialStrike(this.trial,this.bossPhase===2?32:22):this.bossPhase===2?32:22;
      const victims=this.allies.filter(v=>v.hp>0&&this.bossWarning.some(p=>key(p)===key(v)));
      const hits=victims.map(v=>{const amount=Math.round(strike*(v.ward?0.65:1));v.hp=Math.max(0,v.hp-amount);return {id:v.id,at:{x:v.x,y:v.y},text:`−${amount}`};});
      this.lastEvent={actorId:u.id,from:{x:u.x,y:u.y},to:this.bossWarning[0]??{x:u.x,y:u.y},kind:'damage',text:L('암흑', 'Darkness'),hits};
      this.note(L(`${this.bossName}의 예고 공격 · ${hits.length ? hits.length+'명 명중' : '원정대가 모두 피했습니다!'}`, `${this.bossName} strikes the red tiles · ${hits.length ? hits.length+' hit' : 'everyone got clear!'}`));this.bossWarning=[];u.acted=true;this.checkResult();return true;
    }
    const targets = this.allies.filter(v => v.hp > 0), paths = this.paths(u);
    if((u.role==='watermage'&&u.mp>=3)||(u.role==='shaman'&&u.mp>=4)){
      const options=u.role==='watermage'?this.burning:this.units.filter(v=>v.team==='enemy'&&v.hp===0&&!v.revived&&!v.banished&&v.role!=='boss'&&v.role!=='shaman'&&!this.at(v)&&this.tile(v).terrain!=='water');
      for(const goal of options){const path=[...paths.values()].filter(path=>distance(path[path.length-1],goal)<=3&&(u.role!=='shaman'||key(path[path.length-1])!==key(goal))).sort((a,b)=>a.length-b.length)[0];if(!path)continue;
        if(this.springTrap(u,path))return true;const from={x:u.x,y:u.y};Object.assign(u,path[path.length-1]);
        if(u.role==='watermage'){this.burning=this.burning.filter(f=>distance(f,goal)>1);u.mp-=3;this.note(L('물 마법사가 불길을 껐습니다.', 'The Water Mage put out the fire.'));this.lastEvent={actorId:u.id,from,to:goal,path,kind:'ward',text:L('진화', 'Doused')};}
        else{const v=goal as Unit;v.hp=Math.ceil(v.maxHp/2);v.revived=true;v.acted=true;u.mp-=4;this.note(L('주술사가 '+v.name+'을 부활시켰습니다! 부활은 1회뿐입니다.', 'The Shaman revived '+v.name+'! It only works once.'));this.lastEvent={actorId:u.id,from,to:{x:v.x,y:v.y},path,kind:'heal',text:L('부활', 'Revived')};}u.acted=true;return true;
      }
    }
    let best = { p: { x: u.x, y: u.y }, score: -Infinity };
    for (const path of paths.values()) {
      const p = path[path.length - 1], near = Math.min(...targets.map(v => distance(p, v)));
      const attackable = targets.filter(v => distance(p, v) <= this.attackRange(u));
      const score = (attackable.length ? 100 + Math.max(...attackable.map(v => (v.maxHp - v.hp) * 0.25)) : 0) - near * 3 - (path.length - 1) * 0.4 + this.tile(p).height - (this.burning.some(f=>key(f)===key(p))?18:0);
      if (score > best.score) best = { p, score };
    }
    if(this.springTrap(u,paths.get(key(best.p))??[u]))return true;
    const from = { x: u.x, y: u.y }; u.x = best.p.x; u.y = best.p.y;
    const victim = targets.filter(v => distance(u, v) <= this.attackRange(u)).sort((a, b) => a.hp - b.hp)[0];
    if (victim) {
      const amount = this.damage(u, victim); victim.hp = Math.max(0, victim.hp - amount);
      this.note(L(`${u.name}의 공격 → ${victim.name} −${amount} HP${victim.hp === 0 ? ' · 쓰러짐' : ''}`, `${u.name}: attack → ${victim.name} −${amount} HP${victim.hp === 0 ? ' · down' : ''}`));
      this.lastEvent = { actorId: u.id, path: paths.get(key(best.p)), mode: 'attack', from: { x: u.x, y: u.y }, to: { x: victim.x, y: victim.y }, text: `−${amount}`, kind: 'damage', hits: [{ id: victim.id, at: { x: victim.x, y: victim.y }, text: `−${amount}` }] };
      this.facings[u.id] = { x: victim.x - u.x, y: victim.y - u.y };
    } else { this.note(L(`${u.name}이 다가옵니다.`, `${u.name} moves closer.`)); this.lastEvent = { actorId: u.id, path: paths.get(key(best.p)), from, to: best.p, text: '', kind: 'move' };
      const path = this.lastEvent.path!; const previous = path[Math.max(0,path.length-2)]; this.facings[u.id] = { x: u.x-previous.x, y: u.y-previous.y };
    }
    u.acted = true; this.checkResult(); return true;
  }
  springTrap(u:Unit,path:Point[]) {
    const index=path.findIndex(p=>this.traps.some(t=>key(t)===key(p)));if(index<0)return false;const p=path[index],trap=this.traps.find(t=>key(t)===key(p))!;this.traps=this.traps.filter(t=>t!==trap);Object.assign(u,p,{acted:true});u.hp=Math.max(0,u.hp-trap.power);this.lastEvent={actorId:u.id,from:path[0],to:p,path:path.slice(0,index+1),kind:'damage',text:L('덫', 'Trap'),hits:[{id:u.id,at:p,text:'−'+trap.power}]};this.note(L(u.name+'이 덫에 걸렸습니다. 피해 '+trap.power+' · 행동 종료', u.name+' stepped on a trap. '+trap.power+' damage · turn over'));this.checkResult();return true;
  }
  enterCamp() {
    if (this.phase !== 'won' || this.stage >= FINAL_STAGE) return false;
    this.phase = 'camp'; this.camp = newCamp(); this.routes = {}; this.lastEvent = null; this.potions = Math.max(3,this.potions);
    this.units.filter(u=>u.team==='enemy').forEach(u=>u.hp=0);this.bossWarning=[];this.burning=[];this.traps=[];this.reserve.forEach(u=>{u.hp=u.maxHp;u.mp=u.maxMp;});
    this.allies.forEach((u, i) => { Object.assign(u, starts[i], { hp: u.maxHp, mp: u.maxMp, ward: 0, moved: false, acted: false }); });
    this.note(L('야영지에서 동료 모두 HP·MP를 회복하고 회복약을 보충했습니다.', 'Everyone rested at camp: HP and MP restored, potions restocked.')); return true;
  }
  talkCamp(topic: CampTopic) {
    if (this.phase !== 'camp' || !this.camp || !CAMP_TOPICS.includes(topic)) return false;
    this.camp.topic = topic; this.camp.line = 0;
    if (topic === 'route') this.camp.mapSeen = true;
    return true;
  }
  advanceCamp() {
    if (this.phase !== 'camp' || !this.camp?.topic) return false;
    const topic = this.camp.topic, lines = CAMPS[this.stage].talks[topic];
    if (this.camp.line < lines.length - 1) this.camp.line++;
    else { if (!this.camp.heard.includes(topic)) this.camp.heard.push(topic); this.camp.topic = null; this.camp.line = 0; }
    return true;
  }
  nextStage() { return this.phase === 'camp' && this.stage < STAGES.length - 1 ? this.carryTo(new Battle(this.stage + 1, this.allies)) : null; }
}

export const MAX_LEVEL = 100;
const unitSchema = z.object({
  id: z.string(), name: z.string(), role: z.enum(['sword', 'spear', 'mage', 'healer', 'ranger','rogue','shield','watermage','shaman','goblin', 'archer', 'boss']), team: z.enum(['ally', 'enemy']),
  x: z.number().int().min(0).max(WIDTH - 1), y: z.number().int().min(0).max(HEIGHT - 1), hp: z.number().int().min(0).max(99999), maxHp: z.number().int().positive().max(99999), mp: z.number().int().min(0).max(999), maxMp: z.number().int().min(0).max(999),
  attack: z.number().int().positive().max(999), defense: z.number().int().min(0).max(999), move: z.number().int().min(1).max(6), level: z.number().int().min(1).max(100), xp: z.number().int().min(0).max(79), moved: z.boolean(), acted: z.boolean(), ward: z.number().int().min(0).max(2),
  revived:z.boolean().optional(),banished:z.boolean().optional(), promoted: z.boolean().default(false), training: z.enum(['power','reach']).optional(),
}).refine(u => u.hp <= u.maxHp && u.mp <= u.maxMp && (!u.promoted || (u.team==='ally' && u.level>=3 && !!u.training)) && (u.promoted || !u.training));
const pointSchema = z.object({ x: z.number().int().min(0).max(WIDTH - 1), y: z.number().int().min(0).max(HEIGHT - 1) });
const pathSchema = z.array(pointSchema).min(2).max(7);
const campSchema = z.object({ topic: z.enum(CAMP_TOPICS).nullable(), line: z.number().int().min(0).max(2), heard: z.array(z.enum(CAMP_TOPICS)).max(6), mapSeen: z.boolean() });
const gearFields = { inventory: z.array(z.string()).max(EQUIPMENT.length).default(()=>[...START_GEAR]), loadouts: z.record(z.string(),z.object({weapon:z.string().optional(),armor:z.string().optional(),accessory:z.string().optional()}).strict()).default({arin:{weapon:'sword-start'},theo:{weapon:'spear-start'},ria:{weapon:'mage-start'},noah:{weapon:'healer-start'}}), opened: z.array(z.string()).max(ALL_CHEST_IDS.length).default([]), rewarded: z.array(z.number().int().min(0).max(FINAL_STAGE)).max(STAGES.length).default([]) };
const saveSchema = z.object({ ...gearFields, reserve:z.array(unitSchema).max(2).default([]), facings:z.record(z.string(),z.object({x:z.number().int().min(-11).max(11),y:z.number().int().min(-9).max(9)})).default({}), traps:z.array(pointSchema.extend({ownerId:z.string(),power:z.number().int().min(1).max(100)})).max(120).default([]), version: z.literal(1), stage: z.number().int().min(0).max(FINAL_STAGE), round: z.number().int().min(1).max(9999), phase: z.enum(['intro', 'player', 'enemy', 'won', 'camp', 'lost', 'ending', 'stars']), dialogue: z.number().int().min(0).max(2), selected: z.string(), potions: z.number().int().min(0).max(6), units: z.array(unitSchema).min(8).max(12), camp: campSchema.nullable().default(null), routes: z.record(z.string(), pathSchema).default({}), undo: z.object({ id: z.string(), path: pathSchema }).nullable().default(null) });
const adventureSchema = z.object({sideQuest:z.boolean().default(false),sideCompleted:z.array(z.number().int().min(0).max(1)).max(2).default([]),rescued:z.array(z.enum(['elder','child','traveler'])).max(3).default([]),bossPhase:z.number().int().min(1).max(2).default(1),bossWarning:z.array(pointSchema).max(39).default([])});
const environmentSchema=z.object({cutBridges:z.array(pointSchema).max(1).default([]),burning:z.array(pointSchema.extend({turns:z.number().int().min(1).max(4)})).max(WIDTH*HEIGHT).default([])});
const trialSchema = z.object({
  trial: z.object({ tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), level: z.number().int().min(1).max(MAX_LEVEL), finale: z.boolean(), arrived: z.boolean(), found: z.array(z.enum(ALL_CHEST_IDS as [string, ...string[]])).max(3), reward: z.object({ xp: z.number().int().min(0).max(999), gear: z.array(z.string()).max(STAR_GEAR.length) }).nullable() }).nullable().default(null),
  stars: z.array(z.number().int().min(0).max(3)).length(STAGES.length).default(() => STAGES.map(() => 0)), finaleWon: z.boolean().default(false),
});
export function serialize(b: Battle) { return JSON.stringify({trial:b.trial,stars:b.stars,finaleWon:b.finaleWon,reserve:b.reserve,facings:b.facings,traps:b.traps,cutBridges:b.cutBridges,burning:b.burning, sideQuest:b.sideQuest,sideCompleted:b.sideCompleted,rescued:b.rescued,bossPhase:b.bossPhase,bossWarning:b.bossWarning,version: 1, stage: b.stage, round: b.round, phase: b.phase, dialogue: b.dialogue, selected: b.selected, potions: b.potions, units: b.units, routes: b.routes, camp: b.camp, inventory:b.inventory, loadouts:b.loadouts, opened:b.opened, rewarded:b.rewarded }); }
export function restore(raw: string): Battle | null {
  try {
    const source=JSON.parse(raw); const data = saveSchema.parse(source), {trial,stars,finaleWon} = trialSchema.parse(source);
    if(trial&&(source.sideQuest||trial.finale&&data.stage!==FINAL_STAGE||['camp','stars'].includes(data.phase)||data.phase==='ending'&&!trial.finale))return null;
    const battle = new Battle(data.stage, undefined, trial??undefined);
    if(trial?.arrived&&!battle.arrive())return null;
    battle.trial=trial;battle.stars=stars;battle.finaleWon=finaleWon;battle.cutBridges=[];
    // 원정과 별자리 지도에는 2부까지 끝낸 원정대가 온다. 앞 장에 있어도 그때까지 얻은 것을 모두 인정한다.
    const reached=trial||data.phase==='stars'?FINAL_STAGE:data.stage;
    const adventure=adventureSchema.parse(source);
    if(new Set(adventure.rescued).size!==adventure.rescued.length||new Set(adventure.sideCompleted).size!==adventure.sideCompleted.length||adventure.sideCompleted.some(s=>s>reached))return null;
    if(adventure.sideQuest&&(data.stage>=2||['camp','ending'].includes(data.phase)||data.camp))return null;
    if(!adventure.sideQuest&&adventure.rescued.length)return null;
    if(adventure.sideQuest&&data.phase==='won'&&adventure.rescued.length!==3)return null;
    if((!STAGES[data.stage].boss||adventure.sideQuest)&&(adventure.bossWarning.length||adventure.bossPhase!==1))return null;
    if(new Set(adventure.bossWarning.map(key)).size!==adventure.bossWarning.length)return null;
    Object.assign(battle,adventure);
    if(adventure.sideQuest)battle.tiles=makeMap(1).map(t=>({...t,height:0,terrain:'grass' as const}));
    const environment=environmentSchema.parse(source);
    if(!battle.environmentEnabled&&(environment.cutBridges.length||environment.burning.length))return null;
    for(const p of environment.cutBridges){if(!battle.breakableBridges.some(v=>key(v)===key(p)))return null;battle.tile(p).terrain='water';}
    if(new Set(environment.burning.map(key)).size!==environment.burning.length||environment.burning.some(p=>battle.tile(p).terrain!=='grass'))return null;
    Object.assign(battle,environment);
    if (data.units.length !== battle.units.length) return null;
    const heroRoles:Record<string,Role>={arin:'sword',theo:'spear',ria:'mage',noah:'healer',sera:'ranger',kai:'rogue'};const roster=[...data.units.filter(u=>u.team==='ally'),...data.reserve];
    if(roster.length<4||new Set(roster.map(u=>u.id)).size!==roster.length||data.units.filter(u=>u.team==='ally').length!==4||roster.some(u=>u.team!=='ally'||heroRoles[u.id]!==u.role||u.id==='kai'&&reached<1)||['arin','theo','ria','noah'].some(id=>!roster.some(u=>u.id===id)))return null;
    if (!battle.units.filter(u=>u.team==='enemy').every(expected => data.units.some(u => u.id === expected.id && u.team==='enemy' && (u.role === expected.role || data.stage>=3&&['goblin','archer'].includes(u.role)&&['shield','watermage','shaman'].includes(expected.role))))) return null;
    if(new Set(data.traps.map(key)).size!==data.traps.length||data.traps.some(t=>!roster.some(u=>u.id===t.ownerId&&u.role==='ranger')||battle.tile(t).terrain==='water')||Object.keys(data.facings).some(id=>!data.units.some(u=>u.id===id)))return null;
    for(const u of [...data.units,...data.reserve])u.name=unitName(u.id,u.role,data.stage,!!trial?.finale);
    battle.reserve=data.reserve;battle.traps=data.traps;battle.facings=data.facings;
    if (!data.units.some(u => u.id === data.selected && u.team === 'ally')) return null;
    if(new Set(data.inventory).size!==data.inventory.length||data.inventory.some(id=>!GEAR[id])||new Set(data.opened).size!==data.opened.length||data.opened.some(id=>!ALL_CHEST_IDS.includes(id))||new Set(data.rewarded).size!==data.rewarded.length||data.rewarded.some(stage=>stage>reached))return null;
    const equipped: string[]=[];
    for(const [id,slots] of Object.entries(data.loadouts)) {
      const u=roster.find(v=>v.id===id&&v.team==='ally');if(!u)return null;
      for(const [slot,gear] of Object.entries(slots)) if(gear){if(!data.inventory.includes(gear)||GEAR[gear]?.slot!==slot||!GEAR[gear].roles.includes(u.role)||equipped.includes(gear))return null;equipped.push(gear);}
    }
    if(!('inventory' in source)) {
      if(data.stage>0||['won','camp','ending'].includes(data.phase)){if(!data.inventory.includes('acc-focus'))data.inventory.push('acc-focus');if(!data.rewarded.includes(0))data.rewarded.push(0);}
      if(data.stage===2&&['won','ending'].includes(data.phase)){data.inventory.push('armor-star');if(!data.rewarded.includes(2))data.rewarded.push(2);}
    }
    if(data.opened.some(id=>!TREASURES.slice(0,reached+1).flat().some(t=>t.id===id)))return null;
    battle.inventory=data.inventory;battle.loadouts=data.loadouts;battle.opened=data.opened;battle.rewarded=data.rewarded;
    const alive = data.units.filter(u => u.hp > 0);
    if (new Set(alive.map(key)).size !== alive.length || alive.some(u => battle.tile(u).terrain === 'water')) return null;
    if ((data.phase === 'player' || data.phase === 'enemy') && !alive.some(u => u.team === 'ally')) return null;
    if (data.phase === 'camp') {
      if (data.stage >= FINAL_STAGE || !data.camp || alive.some(u=>u.team==='enemy') || !alive.some(u=>u.team==='ally')) return null;
      if (new Set(data.camp.heard).size !== data.camp.heard.length) return null;
      if (data.camp.topic ? data.camp.line >= CAMPS[data.stage].talks[data.camp.topic].length : data.camp.line !== 0) return null;
    } else if (data.camp) return null;
    if (data.phase === 'stars' && (data.stage !== FINAL_STAGE || alive.some(u=>u.team==='enemy') || !alive.some(u=>u.team==='ally'))) return null;
    if (data.phase === 'ending' && data.stage !== 2 && data.stage !== FINAL_STAGE) return null;
    if (data.undo) data.routes[data.undo.id] = data.undo.path;
    for (const [id, path] of Object.entries(data.routes)) {
      const u = data.units.find(v => v.id === id);
      if (!u || u.team !== 'ally' || !u.moved || u.acted || data.phase !== 'player' || key(path[path.length - 1]) !== key(u) || path.length - 1 > battle.stats(u).move) return null;
      if (path.some((p, i) => battle.tile(p).terrain === 'water' || (i > 0 && (distance(p, path[i - 1]) !== 1 || Math.abs(battle.tile(p).height - battle.tile(path[i - 1]).height) > 1)))) return null;
      if (new Set(path.map(key)).size !== path.length) return null;
    }
    battle.round = data.round; battle.phase = data.phase; battle.dialogue = data.dialogue; battle.selected = data.selected; battle.potions = data.potions; battle.units = data.units;
    battle.routes = data.routes; battle.camp = data.camp;
    if(STAGES[data.stage].boss&&!('bossWarning' in source)&&['player','enemy'].includes(data.phase))battle.prepareBossWarning();
    battle.note(L('저장한 원정을 이어갑니다.', 'Continuing your saved expedition.')); return battle;
  } catch { return null; }
}
