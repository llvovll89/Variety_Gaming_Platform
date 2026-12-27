import { PAD_HELP } from './gamepad';
import { useId } from 'react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { LEVEL_ORDER, LEVELS, type Level } from './difficulty';
import type { Goal } from './goals';

/** 할 일 안내와 게임 방법(26단계). 조작 글은 여기 한 곳에만 두고 처음 화면(짧은 것)과 게임 방법 창(전체)이 함께 쓴다. */

interface Key { key: string; text: string; /** 처음 화면에도 보일 것. */ first?: string }
interface Group { title: string; keys: readonly Key[] }

const KEYBOARD: readonly Group[] = [
  { title: '움직이기', keys: [
    { key: 'WASD', text: '이동', first: '이동' },
    { key: 'Q · E', text: '위쪽 대각선으로 이동' },
    { key: 'Shift', text: '달리기', first: '달리기' },
  ] },
  { title: '싸우기', keys: [
    { key: '클릭 · Space', text: '휘두르기, 쏘기. 소총과 기관단총은 누르고 있기', first: '공격' },
    { key: '우클릭 · V', text: '총 조준. 우클릭은 누르는 동안만. 조준경을 달면 더 멀리 본다' },
    { key: 'R', text: '재장전' },
    { key: '1 · 2 · 3', text: '퀵슬롯. 무기 꺼내기, 먹기, 붕대 감기' },
    { key: 'G', text: '던지기 겨누기. 다시 누르면 다음 것. 클릭으로 던지고 우클릭으로 거둔다. 빨간 원이면 나도 다친다' },
    { key: 'H', text: '치료. 알맞은 약을 골라 쓴다. 느리게 걸을 수 있고 달리거나 맞으면 그만둔다', first: '치료' },
    { key: '붕대와 구급상자', text: '붕대류는 체력 75까지만 낫는다. 그 위는 구급상자나 진통제로 채운다' },
  ] },
  { title: '살피기', keys: [
    { key: 'F', text: '바닥의 것 줍기, 문 열기, 드나들기, 잠자기', first: '줍기 · 드나들기' },
    { key: 'F 꾹', text: '상자 열기. 든 것이 발밑에 나온다', first: '상자 열기' },
    { key: 'Tab · I', text: '가방. 주변 물건을 누르면 줍는다. 연 채 움직일 수 있다', first: '가방' },
    { key: '가방에서 우클릭', text: '장착, 사용. 끌어서 밖에 놓으면 버린다' },
    { key: '부착물', text: '맞는 총을 들고 주우면 바로 달린다. 가방의 총 아래 칸을 눌러 떼고 단다' },
    { key: 'M', text: '지도. 누른 곳이 목적지로 나침반에 뜬다', first: '지도' },
    { key: '비와 안개', text: '비가 오면 발소리가 묻힌다. 안개가 끼면 나도 좀비도 멀리 보지 못한다' },
    { key: '이틀마다', text: '다 주운 집과 길가에 총과 탄약이 조금씩 다시 놓인다. 들렀던 집도 또 가 본다' },
    { key: '비행기 소리', text: '보급 상자가 떨어진다. 주황 표시를 따라간다. 감염자도 모인다' },
    { key: 'L', text: '손전등 켜기, 끄기. 건전지 하나로 4시간' },
  ] },
  { title: '쉘터', keys: [
    { key: 'B', text: '건설 모드. 쉘터 마당에서만', first: '건설' },
    { key: '숫자 · Z X C V G H', text: '지을 것 고르기. 0은 철거' },
    { key: 'R', text: '건설 중에는 돌리기, 창고 앞에서는 수리' },
    { key: '클릭 · F', text: '건설 중 설치' },
    { key: '발전기', text: '도는 동안 전기 울타리가 좀비를 감전시키고 자동 포탑이 쏜다. 포탑에는 F로 9mm 탄을 넣는다' },
  ] },
  { title: '차', keys: [
    { key: 'F', text: '타기, 내리기' },
    { key: 'WASD', text: '화면에서 가고 싶은 쪽으로. 뒤쪽이면 후진' },
    { key: 'Space', text: '브레이크' },
    { key: 'R · H', text: '시동, 경적' },
    { key: 'Z', text: '차 안에서 쪽잠' },
    { key: 'T', text: '차 옆에서 차량 메뉴. 트렁크, 점검, 수리, 주유' },
  ] },
  { title: '그 밖', keys: [{ key: 'Esc', text: '일시정지. 열린 창이나 건설 모드 닫기', first: '일시정지' }] },
];

const TOUCH: readonly Group[] = [
  { title: '움직이기', keys: [
    { key: '왼쪽 원', text: '끌어서 이동. 원 밖까지 밀면 달린다. 왼쪽 아래 어디를 짚어도 된다', first: '끌어서 이동 · 끝까지 밀면 달리기' },
    { key: '달리기', text: '눌러서 켜고 끄기. 켜 두면 살짝 밀어도 달린다' },
  ] },
  { title: '싸우기', keys: [
    { key: '공격', text: '휘두르기. 총은 끌어서 겨누고 떼면 발사', first: '휘두르기 · 총은 끌어서 겨누고 떼기' },
    { key: '던지기 칸', text: '수류탄, 화염병, 유인 알람이 있으면 뜬다. 누른 뒤 던지기 버튼을 끌어 겨누고 뗀다. 빨간 원이면 나도 다친다' },
    { key: '조준', text: '총을 들면 뜨는 버튼. 멀리 보고 덜 흩어진다' },
    { key: '아래 작은 칸', text: '퀵슬롯. 무기 꺼내기, 먹기, 손전등. 가방에서 올리면 선다' },
  ] },
  { title: '살피기', keys: [
    { key: '손 버튼', text: '바닥의 것 줍기, 문 열기, 드나들기, 잠자기', first: '가까이 가면 뜬다 · 누르면 줍기' },
    { key: '손 버튼 꾹', text: '상자 열기. 든 것이 발밑에 나온다', first: '상자 열기' },
    { key: '물건 목록', text: '발밑에 여럿이면 뜬다. 눌러서 골라 줍기' },
    { key: '배낭', text: '가방. 연 채 걸을 수 있다', first: '가방' },
    { key: '부착물', text: '맞는 총을 들고 주우면 바로 달린다. 가방의 총 옆이나 아래 칸을 눌러 떼고 단다' },
    { key: '작은 지도', text: '전체 지도. 누른 곳이 목적지가 된다' },
    { key: '비와 안개', text: '비가 오면 발소리가 묻힌다. 안개가 끼면 나도 좀비도 멀리 보지 못한다' },
    { key: '이틀마다', text: '다 주운 집과 길가에 총과 탄약이 조금씩 다시 놓인다. 들렀던 집도 또 가 본다' },
    { key: '비행기 소리', text: '보급 상자가 떨어진다. 지도의 주황 표시를 따라간다' },
  ] },
  { title: '쉘터', keys: [
    { key: '안전모', text: '쉘터 마당에서 건설 모드', first: '쉘터 마당에서 건설' },
    { key: '발전기', text: '도는 동안 전기 울타리가 좀비를 감전시키고 자동 포탑이 쏜다. 포탑에는 손 버튼으로 9mm 탄을 넣는다' },
  ] },
  { title: '차', keys: [
    { key: '손 버튼', text: '차 옆에서 타기' },
    { key: '차량 버튼', text: '차 옆에서 트렁크, 점검, 수리, 주유' },
    { key: '운전', text: '핸들, 가속, 브레이크, 후진, 시동, 경적, 내리기' },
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
    <section key="게임패드">
      <h3>게임패드</h3>
      <dl className="dz-keys">{PAD_HELP.map(k => <div key={k.key}><dt>{k.key}</dt><dd>{k.text}</dd></div>)}</dl>
    </section>
  );
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-help kit-wide">
      <header className="dz-dialog-head"><h2 id={titleId}>게임 방법</h2></header>
      <p className="dz-help-lede">낮에는 뒤져서 모으고, 해가 지기 전에 쉘터로 돌아와 울타리를 세우고 밤을 넘깁니다. 지은 것이 있으면 밤에 무리가 몰려올 수 있습니다.</p>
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
      <div className="dz-dialog-actions"><button type="button" className="dz-primary" onClick={onClose} data-kit-autofocus="">닫기</button></div>
    </GameDialog>
  );
}

/** 생존 상태 아래의 할 일 한 장. 끝낸 것은 소식 줄이 알리므로 여기서는 읽어 주지 않는다(숫자가 바뀔 때마다 읽히지 않게). */
export function GoalCard({ goal }: { goal: Goal }) {
  return (
    <section className="dz-goal" data-urgent={goal.id === 'raid' || goal.id === 'raidSoon' || undefined} aria-label="할 일">
      <p><b>{goal.title}</b>{goal.count && <span>{Math.min(goal.count.have, goal.count.need)} / {goal.count.need}</span>}</p>
      <small>{goal.hint}</small>
    </section>
  );
}

/** 난이도 고르기(38단계). 새 탐험을 시작할 때와 일시정지 창에서 쓴다. */
export function DifficultyRow({ value, onPick }: { value: Level; onPick: (level: Level) => void }) {
  return (
    <fieldset className="dz-quality dz-level">
      <legend>난이도</legend>
      <div className="dz-quality-row" data-n="3" role="radiogroup" aria-label="난이도">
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
      <legend>할 일 안내</legend>
      <div className="dz-quality-row" data-n="2" role="radiogroup" aria-label="할 일 안내">
        {[true, false].map(v => <button key={String(v)} type="button" role="radio" aria-checked={on === v} className="dz-quality-opt" onClick={() => onPick(v)}>{v ? '켜기' : '끄기'}</button>)}
      </div>
    </fieldset>
  );
}
