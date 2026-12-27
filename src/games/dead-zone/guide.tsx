import { PAD_HELP } from './gamepad';
import { useId } from 'react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { LEVEL_ORDER, LEVELS, type Level } from './difficulty';
import type { Goal } from './goals';
import { L } from './lang';

/** 할 일 안내와 게임 방법(26단계). 조작 글은 여기 한 곳에만 두고 처음 화면(짧은 것)과 게임 방법 창(전체)이 함께 쓴다. */

interface Key { key: string; text: string; /** 처음 화면에도 보일 것. */ first?: string }
interface Group { title: string; keys: readonly Key[] }

const KEYBOARD: readonly Group[] = [
  { title: L('움직이기', 'Moving'), keys: [
    { key: 'WASD', text: L('이동', 'Move'), first: L('이동', 'Move') },
    { key: 'Q · E', text: L('위쪽 대각선으로 이동', 'Move diagonally up') },
    { key: 'Shift', text: L('달리기', 'Run'), first: L('달리기', 'Run') },
  ] },
  { title: L('싸우기', 'Fighting'), keys: [
    { key: L('클릭 · Space', 'Click · Space'), text: L('휘두르기, 쏘기. 소총과 기관단총은 누르고 있기', 'Swing, shoot. Hold for rifles and SMGs'), first: L('공격', 'Attack') },
    { key: L('우클릭 · V', 'Right click · V'), text: L('총 조준. 우클릭은 누르는 동안만. 조준경을 달면 더 멀리 본다', 'Aim a gun. Right click only while held. A scope lets you see farther') },
    { key: 'R', text: L('재장전', 'Reload') },
    { key: '1 · 2 · 3', text: L('퀵슬롯. 무기 꺼내기, 먹기, 붕대 감기', 'Quick slots. Draw a weapon, eat, bandage') },
    { key: 'G', text: L('던지기 겨누기. 다시 누르면 다음 것. 클릭으로 던지고 우클릭으로 거둔다. 빨간 원이면 나도 다친다', 'Aim a throw. Press again for the next one. Click to throw, right click to cancel. A red circle means you get hurt too') },
    { key: 'H', text: L('치료. 알맞은 약을 골라 쓴다. 느리게 걸을 수 있고 달리거나 맞으면 그만둔다', 'Heal. Picks the right medicine. You can walk slowly; running or getting hit stops it'), first: L('치료', 'Heal') },
    { key: L('붕대와 구급상자', 'Bandages & first aid kits'), text: L('붕대류는 체력 75까지만 낫는다. 그 위는 구급상자나 진통제로 채운다', 'Bandages heal only up to 75 health. Fill the rest with a first aid kit or painkillers') },
  ] },
  { title: L('살피기', 'Exploring'), keys: [
    { key: 'F', text: L('바닥의 것 줍기, 문 열기, 드나들기, 잠자기', 'Pick up from the ground, open doors, go in and out, sleep'), first: L('줍기 · 드나들기', 'Pick up · Go in and out') },
    { key: L('F 꾹', 'Hold F'), text: L('상자 열기. 든 것이 발밑에 나온다', 'Open a box. Its contents drop at your feet'), first: L('상자 열기', 'Open a box') },
    { key: 'Tab · I', text: L('가방. 주변 물건을 누르면 줍는다. 연 채 움직일 수 있다', 'Bag. Click nearby items to pick them up. You can move with it open'), first: L('가방', 'Bag') },
    { key: L('가방에서 우클릭', 'Right click in bag'), text: L('장착, 사용. 끌어서 밖에 놓으면 버린다', 'Equip, use. Drag outside to drop') },
    { key: L('부착물', 'Attachments'), text: L('맞는 총을 들고 주우면 바로 달린다. 가방의 총 아래 칸을 눌러 떼고 단다', 'Picked up while holding a matching gun, they attach at once. Click the slots under the gun in the bag to remove or attach') },
    { key: 'M', text: L('지도. 누른 곳이 목적지로 나침반에 뜬다', 'Map. The spot you click shows on the compass as your destination'), first: L('지도', 'Map') },
    { key: L('비와 안개', 'Rain & fog'), text: L('비가 오면 발소리가 묻힌다. 안개가 끼면 나도 좀비도 멀리 보지 못한다', 'Rain covers footsteps. In fog neither you nor the zombies see far') },
    { key: L('이틀마다', 'Every 2 days'), text: L('다 주운 집과 길가에 총과 탄약이 조금씩 다시 놓인다. 들렀던 집도 또 가 본다', 'A few guns and some ammo reappear in emptied houses and by the roads. Revisit houses you have been to') },
    { key: L('비행기 소리', 'Plane sound'), text: L('보급 상자가 떨어진다. 주황 표시를 따라간다. 감염자도 모인다', 'A supply crate drops. Follow the orange marker. The infected gather too') },
    { key: 'L', text: L('손전등 켜기, 끄기. 건전지 하나로 4시간', 'Flashlight on, off. 4 hours per battery') },
  ] },
  { title: L('쉘터', 'Shelter'), keys: [
    { key: 'B', text: L('건설 모드. 쉘터 마당에서만', 'Build mode. Shelter yard only'), first: L('건설', 'Build') },
    { key: L('숫자 · Z X C V G H', 'Numbers · Z X C V G H'), text: L('지을 것 고르기. 0은 철거', 'Choose what to build. 0 demolishes') },
    { key: 'R', text: L('건설 중에는 돌리기, 창고 앞에서는 수리', 'Rotate while building, repair at the storage') },
    { key: L('클릭 · F', 'Click · F'), text: L('건설 중 설치', 'Place while building') },
    { key: L('발전기', 'Generator'), text: L('도는 동안 전기 울타리가 좀비를 감전시키고 자동 포탑이 쏜다. 포탑에는 F로 9mm 탄을 넣는다', 'While it runs, electric fences shock zombies and auto turrets fire. Load turrets with 9mm rounds using F') },
  ] },
  { title: L('차', 'Car'), keys: [
    { key: 'F', text: L('타기, 내리기', 'Get in, get out') },
    { key: 'WASD', text: L('화면에서 가고 싶은 쪽으로. 뒤쪽이면 후진', 'Toward where you want to go on screen. Backward reverses') },
    { key: 'Space', text: L('브레이크', 'Brake') },
    { key: 'R · H', text: L('시동, 경적', 'Engine start, horn') },
    { key: 'Z', text: L('차 안에서 쪽잠', 'Nap in the car') },
    { key: 'T', text: L('차 옆에서 차량 메뉴. 트렁크, 점검, 수리, 주유', 'Vehicle menu beside a car. Trunk, check, repair, refuel') },
  ] },
  { title: L('그 밖', 'Other'), keys: [{ key: 'Esc', text: L('일시정지. 열린 창이나 건설 모드 닫기', 'Pause. Closes an open window or build mode'), first: L('일시정지', 'Pause') }] },
];

const TOUCH: readonly Group[] = [
  { title: L('움직이기', 'Moving'), keys: [
    { key: L('왼쪽 원', 'Left circle'), text: L('끌어서 이동. 원 밖까지 밀면 달린다. 왼쪽 아래 어디를 짚어도 된다', 'Drag to move. Push past the circle to run. Touch anywhere in the lower left'), first: L('끌어서 이동 · 끝까지 밀면 달리기', 'Drag to move · Push all the way to run') },
    { key: L('달리기', 'Run'), text: L('눌러서 켜고 끄기. 켜 두면 살짝 밀어도 달린다', 'Tap to turn on or off. While on, a light push runs') },
  ] },
  { title: L('싸우기', 'Fighting'), keys: [
    { key: L('공격', 'Attack'), text: L('휘두르기. 총은 끌어서 겨누고 떼면 발사', 'Swing. With a gun, drag to aim and release to fire'), first: L('휘두르기 · 총은 끌어서 겨누고 떼기', 'Swing · With a gun, drag to aim and release') },
    { key: L('던지기 칸', 'Throw slot'), text: L('수류탄, 화염병, 유인 알람이 있으면 뜬다. 누른 뒤 던지기 버튼을 끌어 겨누고 뗀다. 빨간 원이면 나도 다친다', 'Shows when you carry a grenade, a Molotov or a decoy alarm. Tap it, then drag the throw button to aim and release. A red circle means you get hurt too') },
    { key: L('조준', 'Aim'), text: L('총을 들면 뜨는 버튼. 멀리 보고 덜 흩어진다', 'Button that shows when you hold a gun. See farther, spread less') },
    { key: L('아래 작은 칸', 'Small slots below'), text: L('퀵슬롯. 무기 꺼내기, 먹기, 손전등. 가방에서 올리면 선다', 'Quick slots. Draw a weapon, eat, flashlight. Assign them from the bag') },
  ] },
  { title: L('살피기', 'Exploring'), keys: [
    { key: L('손 버튼', 'Hand button'), text: L('바닥의 것 줍기, 문 열기, 드나들기, 잠자기', 'Pick up from the ground, open doors, go in and out, sleep'), first: L('가까이 가면 뜬다 · 누르면 줍기', 'Shows when you get close · Tap to pick up') },
    { key: L('손 버튼 꾹', 'Hold hand button'), text: L('상자 열기. 든 것이 발밑에 나온다', 'Open a box. Its contents drop at your feet'), first: L('상자 열기', 'Open a box') },
    { key: L('물건 목록', 'Item list'), text: L('발밑에 여럿이면 뜬다. 눌러서 골라 줍기', 'Shows when several things lie at your feet. Tap one to pick it up') },
    { key: L('배낭', 'Backpack'), text: L('가방. 연 채 걸을 수 있다', 'Bag. You can walk with it open'), first: L('가방', 'Bag') },
    { key: L('부착물', 'Attachments'), text: L('맞는 총을 들고 주우면 바로 달린다. 가방의 총 옆이나 아래 칸을 눌러 떼고 단다', 'Picked up while holding a matching gun, they attach at once. Tap the slots beside or under the gun in the bag to remove or attach') },
    { key: L('작은 지도', 'Minimap'), text: L('전체 지도. 누른 곳이 목적지가 된다', 'Full map. The spot you tap becomes your destination') },
    { key: L('비와 안개', 'Rain & fog'), text: L('비가 오면 발소리가 묻힌다. 안개가 끼면 나도 좀비도 멀리 보지 못한다', 'Rain covers footsteps. In fog neither you nor the zombies see far') },
    { key: L('이틀마다', 'Every 2 days'), text: L('다 주운 집과 길가에 총과 탄약이 조금씩 다시 놓인다. 들렀던 집도 또 가 본다', 'A few guns and some ammo reappear in emptied houses and by the roads. Revisit houses you have been to') },
    { key: L('비행기 소리', 'Plane sound'), text: L('보급 상자가 떨어진다. 지도의 주황 표시를 따라간다', 'A supply crate drops. Follow the orange marker on the map') },
  ] },
  { title: L('쉘터', 'Shelter'), keys: [
    { key: L('안전모', 'Hard hat'), text: L('쉘터 마당에서 건설 모드', 'Build mode in the shelter yard'), first: L('쉘터 마당에서 건설', 'Build in the shelter yard') },
    { key: L('발전기', 'Generator'), text: L('도는 동안 전기 울타리가 좀비를 감전시키고 자동 포탑이 쏜다. 포탑에는 손 버튼으로 9mm 탄을 넣는다', 'While it runs, electric fences shock zombies and auto turrets fire. Load turrets with 9mm rounds using the hand button') },
  ] },
  { title: L('차', 'Car'), keys: [
    { key: L('손 버튼', 'Hand button'), text: L('차 옆에서 타기', 'Get in beside a car') },
    { key: L('차량 버튼', 'Vehicle button'), text: L('차 옆에서 트렁크, 점검, 수리, 주유', 'Trunk, check, repair, refuel beside a car') },
    { key: L('운전', 'Driving'), text: L('핸들, 가속, 브레이크, 후진, 시동, 경적, 내리기', 'Steering, gas, brake, reverse, engine start, horn, get out') },
  ] },
];

const groupsOf = (coarse: boolean) => (coarse ? TOUCH : KEYBOARD);

/** 처음 화면의 조작: 시작하는 데 꼭 필요한 것만. */
export function FirstKeys({ coarse }: { coarse: boolean }) {
  const keys = groupsOf(coarse).flatMap(g => g.keys.filter(k => k.first));
  return <dl className="dz-keys">{keys.map(k => <div key={k.key}><dt>{k.key}</dt><dd>{k.first}</dd></div>)}</dl>;
}

/** 게임 방법 창: 조작 전체. 처음 화면과 일시정지에서 연다. */
export function HelpDialog({ coarse, pad = false, onClose }: { coarse: boolean; /** 게임패드를 쓰는 중이면 그 칸을 맨 앞에 둔다. */ pad?: boolean; onClose: () => void }) {
  const titleId = useId();
  const padGroup = !coarse && (
    <section key={L('게임패드', 'Gamepad')}>
      <h3>{L('게임패드', 'Gamepad')}</h3>
      <dl className="dz-keys">{PAD_HELP.map(k => <div key={k.key}><dt>{k.key}</dt><dd>{k.text}</dd></div>)}</dl>
    </section>
  );
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-help kit-wide">
      <header className="dz-dialog-head"><h2 id={titleId}>{L('게임 방법', 'How to play')}</h2></header>
      <p className="dz-help-lede">{L('낮에는 뒤져서 모으고, 해가 지기 전에 쉘터로 돌아와 울타리를 세우고 밤을 넘깁니다. 지은 것이 있으면 밤에 무리가 몰려올 수 있습니다.', 'Search and gather by day, then return to the shelter before sunset, put up fences and get through the night. Once you have built something, a horde may come at night.')}</p>
      <div className="dz-help-groups">
        {pad && padGroup}
        {groupsOf(coarse).map(g => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            <dl className="dz-keys">{g.keys.map(k => <div key={k.key}><dt>{k.key}</dt><dd>{k.text}</dd></div>)}</dl>
          </section>
        ))}
        {!pad && padGroup}
      </div>
      <div className="dz-dialog-actions"><button type="button" className="dz-primary" onClick={onClose} data-kit-autofocus="">{L('닫기', 'Close')}</button></div>
    </GameDialog>
  );
}

/** 생존 상태 아래의 할 일 한 장. 끝낸 것은 소식 줄이 알리므로 여기서는 읽어 주지 않는다(숫자가 바뀔 때마다 읽히지 않게). */
export function GoalCard({ goal }: { goal: Goal }) {
  return (
    <section className="dz-goal" data-urgent={goal.id === 'raid' || goal.id === 'raidSoon' || undefined} aria-label={L('할 일', 'To do')}>
      <p><b>{goal.title}</b>{goal.count && <span>{Math.min(goal.count.have, goal.count.need)} / {goal.count.need}</span>}</p>
      <small>{goal.hint}</small>
    </section>
  );
}

/** 난이도 고르기(38단계). 새 탐험을 시작할 때와 일시정지 창에서 쓴다. */
export function DifficultyRow({ value, onPick }: { value: Level; onPick: (level: Level) => void }) {
  return (
    <fieldset className="dz-quality dz-level">
      <legend>{L('난이도', 'Difficulty')}</legend>
      <div className="dz-quality-row" data-n="3" role="radiogroup" aria-label={L('난이도', 'Difficulty')}>
        {LEVEL_ORDER.map(id => <button key={id} type="button" role="radio" aria-checked={value === id} className="dz-quality-opt" onClick={() => onPick(id)}>{LEVELS[id].label}</button>)}
      </div>
      <p role="status">{LEVELS[value].note}</p>
    </fieldset>
  );
}

/** 할 일 안내 켜고 끄기(일시정지 창). */
export function GuidePicker({ on, onPick }: { on: boolean; onPick: (on: boolean) => void }) {
  return (
    <fieldset className="dz-quality">
      <legend>{L('할 일 안내', 'To-do hints')}</legend>
      <div className="dz-quality-row" data-n="2" role="radiogroup" aria-label={L('할 일 안내', 'To-do hints')}>
        {[true, false].map(v => <button key={String(v)} type="button" role="radio" aria-checked={on === v} className="dz-quality-opt" onClick={() => onPick(v)}>{v ? L('켜기', 'On') : L('끄기', 'Off')}</button>)}
      </div>
    </fieldset>
  );
}
