import { L } from '../../shared/lang';
// 삼국 진형 디펜스 도움말 쪽들(HelpDialog에 넘긴다).
import {
  ALLOWANCE, AWAKEN, AWAKEN_CHANCE, BENCH, BOSS_GOLD, DRAW_COST, DRAW_WEIGHTS, ENEMY_TIERS, BOSS_LEAK, OPENING_GOLD, DIFFICULTIES, FIELD_MAX, FLAT_ALLOWANCE_WAVES, BOSS_EVERY, CLEAR_WAVE, HOLD_WAVE,
  generalsOf, GRADES, MERGE_COUNT, MERGE_STEP, MYTH_COUNT, ROLES, SELL_VALUE, ROLE_CYCLE, SYNERGY_LABEL, SYNERGY_MIN, SYNERGY_PER, UNIFY_MIN, UNIFY_BONUS, SYNERGIES, UNITS, UPGRADE_ATK,
  UPGRADE_GROUPS, UPGRADE_STEEP, HOST_ATK, SKILL_GOLD_CAP, TRAIT_FROM, WAVE_TRAITS, MYTH_ATK, MYTH_RANGE, UPGRADE_REFUND, SKILLS, ULTIMATES,
} from './data';
import { ADVANCE_DELAY, MAIN_SHARE, ROUND_TIME } from './engine';
import { chancePct } from './hudParts';

export const HELP_PAGES = [
  {
    title: L('성문 앞에 장수를 세워요', 'Place officers before the gate'),
    body: <ul className="td-help">
      <li>{L('적은 오른쪽 진영에서 들어와 진지를 감은 길을 한 바퀴 반 돌고, 왼쪽 성문으로 들어가 성 HP를 깎고 사라져요.', 'Enemies enter from the camp on the right, walk one and a half laps around your position, then go in through the castle gate on the left, take castle HP and vanish.')}</li>
      <li>{L(`「단판」은 황건적 ${DIFFICULTIES.quick.waves}웨이브만 치르는 짧은 판이에요(${DIFFICULTIES.quick.minutes}분). 20웨이브에 장보·장량, 마지막에 장각이 나와요.`, `“Quick” is a short run of just ${DIFFICULTIES.quick.waves} Yellow Turban waves (${DIFFICULTIES.quick.minutes} min). Zhang Bao and Zhang Liang come at wave 20, and Zhang Jiao at the end.`)}</li>
      <li>{L(`${HOLD_WAVE}웨이브와 마지막 웨이브는 시간 제한이 없어요. 적을 모두 쓰러뜨려야 넘어가요. ${CLEAR_WAVE}웨이브를 넘기면 클리어로 기록돼요.`, `Wave ${HOLD_WAVE} and the last wave have no time limit: you must defeat every enemy to go on. Getting past wave ${CLEAR_WAVE} counts as a clear.`)}</li>
      <li>{L(`「뽑기」(금 ${DRAW_COST})로 유닛을 하나 뽑아 대기열에 두고, 격자로 끌어다 세워요. 대기열은 ${BENCH}칸, 격자에는 ${FIELD_MAX}명까지 설 수 있어요.`, `“Draw” (${DRAW_COST} gold) puts one unit on your bench; drag it onto the grid to place it. The bench has ${BENCH} slots and the grid holds up to ${FIELD_MAX} units.`)}</li>
      <li>{L('격자 위 유닛도 끌어서 자리를 옮기거나 맞바꿔요. 끄는 동안 닿는 길이 금빛으로 보여요.', 'Drag units on the grid to move or swap them. While you drag, the stretch of road they reach glows gold.')}</li>
      <li>{L('유닛을 누르면 정보가 떠요(휴대폰은 아래에서 올라와요). 오른쪽 클릭(휴대폰은 길게 누르기)하면 합성·잠금·병영으로·판매 창이 열려요. 빈 곳을 누르거나 ×(Esc)로 닫아요.', 'Tap a unit to see its details (on phones they slide up from the bottom). Right-click it (long-press on phones) for Merge, Lock, To bench and Sell. Tap an empty spot or × (Esc) to close.')}</li>
      <li>{L('준비가 끝나면 「출진」. 첫 웨이브 앞 정비 시간 5초가 다 지나면 저절로 출진해요.', 'Press “March” when you are ready. If the 5 seconds before the first wave run out, you march anyway.')}</li>
      <li>{L('싸움은 저절로 하고, 싸우는 동안에도 뽑고 합성하고 옮길 수 있어요(옮긴 유닛은 잠깐 쉬어요).', 'Fighting is automatic, and you can draw, merge and move units during battle (a moved unit rests for a moment).')}</li>
      <li>{L('하던 판은 저절로 저장돼요. 새로고침하거나 창을 닫았다 와도, 「저장하고 나가기」로 나갔다 와도 그 자리에서 이어 해요. 「새로 출진」하면 저장한 판은 사라져요.', 'Your run saves by itself. Refresh, close the window or use “Save and quit”, and you pick up where you left off. A “New sortie” erases the saved run.')}</li>
    </ul>,
  },
  {
    title: L('뽑기와 합성', 'Drawing and merging'),
    body: <ul className="td-help">
      <li>{L(`등급은 일곱이에요: ${GRADES.map(g => g.name).join(' · ')}. 일반·숙련·정예는 이름 없는 병사(${Object.values(ROLES).map(r => r.name).join('·')}), 희귀부터는 이름 있는 장수예요.`, `There are seven grades: ${GRADES.map(g => g.name).join(' · ')}. Common, Skilled and Elite units are nameless soldiers (${Object.values(ROLES).map(r => r.name).join(', ')}); from Rare on they are named officers.`)}</li>
      <li>{L(`뽑기 확률: ${DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(' · ')}. 처음엔 병사가 대부분이고, 합성해 올라가면 장수가 나와요.`, `Draw chances: ${DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(' · ')}. At first you get mostly soldiers; officers come as you merge your way up.`)}</li>
      <li>{L(`같은 등급 유닛 ${MERGE_COUNT}명을 합성하면 위 등급 하나가 돼요(${MERGE_STEP[0]}%는 한 단계, ${MERGE_STEP[1]}%는 두 단계, ${MERGE_STEP[2]}%는 세 단계 위). 병종은 셋 중 많은 쪽을 따르고, 장수 등급이면 그 등급 장수가 무작위로 나와요.`, `Merge ${MERGE_COUNT} units of the same grade into one of a higher grade (${MERGE_STEP[0]}% one step up, ${MERGE_STEP[1]}% two, ${MERGE_STEP[2]}% three). It takes the class most of the three share; at officer grades you get a random officer of that grade.`)}</li>
      <li>{L(`같은 장수 ${MYTH_COUNT}명이 모이면(잠근 유닛 빼고) 저절로 ★7 신화가 돼요. 희귀·전설·고대 모두 되고, 공격력이 제 등급의 ${MYTH_ATK}배, 사거리가 ${MYTH_RANGE}배가 되며 특급 스킬이 열려요. 아끼는 장수는 잠가 두면 합성 재료로 쓰이지 않아요.`, `${MYTH_COUNT} copies of the same officer (not counting locked ones) turn into a ★7 Mythic by themselves. It works for Rare, Legendary and Ancient officers: attack becomes ${MYTH_ATK}× and range ${MYTH_RANGE}× that of their grade, and their top-tier skill opens. Lock an officer you value to keep them out of merges.`)}</li>
      <li>{L(`같은 등급이 ${MERGE_COUNT}명 모이면 전장 오른쪽 위에 「合 일반×3 → 숙련」 같은 단추가 떠요. 누르면 그 등급을 합칠 수 있는 만큼 한꺼번에 합쳐요. 그 등급이 격자에도 있으면 새 유닛은 격자 자리에 서요.`, `With ${MERGE_COUNT} of the same grade, a button such as “合 Common×3 → Skilled” appears at the top right of the field. It merges that grade as many times as it can. If the grade is on the grid too, the new unit takes a spot on the grid.`)}</li>
      <li>{L(`「군세」: 격자에 선 유닛 한 명마다 모든 유닛의 공격력이 +${Math.round(HOST_ATK * 100)}% 올라요. 합성하면 셋이 하나가 되어 군세가 줄어드니, 빈 칸을 채우는 것도 힘이에요.`, `“Army”: every unit on the grid raises the attack of all units by ${Math.round(HOST_ATK * 100)}%. A merge turns three into one and shrinks your army, so filling empty tiles is strength too.`)}</li>
      <li>{L('합성대의 「자동」을 켜면 뽑을 때마다 같은 등급 병사 셋을 알아서 합쳐요. 장수와 잠근 유닛은 건드리지 않아요.', 'Turn on “Auto” on the merge bar to merge three soldiers of the same grade whenever you draw. It never touches officers or locked units.')}</li>
      <li>{L(`${TRAIT_FROM}웨이브부터는 가끔 「전황」이 붙어요: ${WAVE_TRAITS.map(x => `${x.name}(${x.text})`).join(', ')}. 다음 웨이브 예고에 미리 보이고, 전황 웨이브는 금을 더 들고 와요.`, `From wave ${TRAIT_FROM} on, some waves have a “war condition”: ${WAVE_TRAITS.map(x => `${x.name} (${x.text})`).join(', ')}. The next-wave preview shows it, and those waves carry more gold.`)}</li>
      <li>{L(`스킬로 받는 금(원소의 「사세삼공」 등)은 한 웨이브에 모두 합쳐 ${SKILL_GOLD_CAP}까지예요.`, `Gold from skills (such as Yuan Shao’s “${SKILLS.yuanshao.name}”) is capped at ${SKILL_GOLD_CAP} per wave in total.`)}</li>
      <li>{L('우두머리를 쓰러뜨리면 「책략」 셋 가운데 하나를 골라요. 공격력·공격 속도 같은 책략은 고를 때마다 쌓이고, 군자금·초현 같은 책략은 바로 받아요.', 'Defeat a boss to choose one of three stratagems. Those for attack, attack speed and the like stack each time you pick them; others, such as War Chest and Call for Talent, pay out at once.')}</li>
      <li>{L('특정 유닛을 중심으로 합치려면 그 유닛을 고르고 「합성」(C)을 눌러요(같은 유닛, 같은 병종, 대기열 순으로 둘을 골라요).', 'To merge around one unit, select it and press “Merge” (C). It picks two partners: the same unit first, then the same class, then units on the bench.')}</li>
      <li>{L(`「잠금」(L)한 유닛은 합성 재료로 쓰이지 않아요. 「판매」(X)하면 등급에 따라 ${SELL_VALUE.join('·')}금을 돌려받아요. 장수(희귀 이상)는 실수로 팔지 않게 한 번 더 눌러야 팔려요.`, `“Locked” (L) units are never used in merges. “Sell” (X) returns ${SELL_VALUE.join('/')} gold by grade. Officers (Rare and up) need a second press, so you don’t sell one by mistake.`)}</li>
      <li>{L('격자의 유닛을 고르고 「병영으로」(B)를 누르면 대기열 빈칸으로 내려요.', 'Select a unit on the grid and press “To bench” (B) to move it to a free bench slot.')}</li>
      <li>{L(`등급이 하나 오를 때마다 공격력이 세 배쯤 뛰어요. 전설·고대 장수는 특급 스킬을 함께 써요(관우의 「과오관참육장」, 항우의 「역발산」…).`, `Each grade roughly triples attack. Legendary and Ancient officers also use a top-tier skill (Guan Yu’s “${ULTIMATES.guanyu.name}”, Xiang Yu’s “${ULTIMATES.xiangyu.name}”…).`)}</li>
      <li>{L(`「강화」(1·2·3)는 금으로 등급 묶음(${UPGRADE_GROUPS.map(g => g.name).join(' / ')})의 공격력을 한 단계에 ${Math.round(UPGRADE_ATK * 100)}%씩 올려요. 상한은 없고 값은 단계마다 올라가요(${UPGRADE_STEEP}단계부터는 훨씬 가파르게). 강한 유닛이 많이 선 묶음일수록 뽑기보다 이득이에요.`, `“Upgrade” (1·2·3) spends gold to raise the attack of a grade group (${UPGRADE_GROUPS.map(g => g.name).join(' / ')}) by ${Math.round(UPGRADE_ATK * 100)}% per level. There is no cap, and each level costs more (much more from level ${UPGRADE_STEEP}). The more strong units a group has on the grid, the better it beats drawing.`)}</li>
      <li>{L(`강화 칸의 되돌리기(↶, Shift+1·2·3)는 한 단계를 내리고 그 단계에 낸 금의 ${Math.round(UPGRADE_REFUND * 100)}%(내림)를 돌려줘요.`, `Undo on an upgrade (↶, Shift+1·2·3) takes back one level and returns ${Math.round(UPGRADE_REFUND * 100)}% of the gold you paid for it, rounded down.`)}</li>
    </ul>,
  },
  {
    title: L(`고금의 장수 ${UNITS.length}명`, `${UNITS.length} officers from every age`),
    body: <ul className="td-help">
      <li>{L('삼국(위·촉·오·군웅)에 더해 춘추전국·초한·서방·전설의 장수가 나와요. 손무·백기, 항우·한신, 알렉산더·카이사르, 칭기즈 칸·잭 더 리퍼…', 'Beyond the Three Kingdoms (Wei, Shu, Wu and the Warlords) you get officers from the Warring States, Chu–Han, the West and legend: Sun Wu and Bai Qi, Xiang Yu and Han Xin, Alexander and Caesar, Genghis Khan and Jack the Ripper…')}</li>
      <li>{L(`장수는 등급이 정해져 있어요: 희귀 ${generalsOf(3).length}명, 전설 ${generalsOf(4).length}명, 고대 ${generalsOf(5).length}명. 같은 장수가 둘 나올 수도 있어요.`, `Each officer has a fixed grade: ${generalsOf(3).length} Rare, ${generalsOf(4).length} Legendary and ${generalsOf(5).length} Ancient. You can get the same officer twice.`)}</li>
      <li>{L('장수에 마우스를 올리거나 장수를 누르면 어느 시대 누구인지 소개가 보여요.', 'Hover over an officer or tap them to read who they were and when they lived.')}</li>
      <li>{L('공격력은 장수의 무력(책사는 지력)에서 나와요. 같은 등급이라도 이름난 장수가 더 세요.', 'Attack comes from an officer’s Might (Intellect for strategists). Even within a grade, more famous officers hit harder.')}</li>
      <li>{L(`세력 시너지: 같은 세력 장수가 ${SYNERGY_MIN}명 이상 서면 한 명에 ${Math.round(SYNERGY_PER * 100)}%씩 모든 유닛이 강해져요(${SYNERGIES.map(x => `${x.name} ${SYNERGY_LABEL[x.stat]}`).join(' · ')}). 그 세력 장수 ${UNIFY_MIN}명이 모이면 통일로 +${Math.round(UNIFY_BONUS * 100)}%.`, `Faction synergy: with ${SYNERGY_MIN} or more officers of one faction on the grid, all units gain ${Math.round(SYNERGY_PER * 100)}% per officer (${SYNERGIES.map(x => `${x.name}: ${SYNERGY_LABEL[x.stat]}`).join(' · ')}). ${UNIFY_MIN} officers of that faction unify it for +${Math.round(UNIFY_BONUS * 100)}%.`)}</li>
    </ul>,
  },
  {
    title: L('어디에 세우느냐', 'Where to place them'),
    body: <ul className="td-help">
      <li>{L(`병과는 다섯이에요: ${Object.values(ROLES).map(r => `${r.name} ${r.range}칸`).join(' · ')}.`, `There are five classes: ${Object.values(ROLES).map(r => `${r.name} (range ${r.range})`).join(' · ')}.`)}</li>
      <li>{L(`검병·창병은 길에 붙은 가장자리 칸에만 설 수 있어요. 검병은 빠르고 세게 베고, 창병은 맞힌 적 곁의 가장 가까운 적 ${ROLES.spear.pierce! - 1}명을 함께 꿰뚫어요.`, `Swordsmen and spearmen can only stand on edge tiles next to the road. Swordsmen cut fast and hard; spearmen also pierce the ${ROLES.spear.pierce! - 1} enemy nearest to the one they hit.`)}</li>
      <li>{L('기병은 아주 빠르게 치고 어디에나 설 수 있어요. 궁병은 가장 멀리 닿아 진지 가운데에서도 위아래 길을 쳐요.', 'Cavalry strike very fast and can stand anywhere. Archers reach farthest, and hit the upper and lower roads even from the middle.')}</li>
      <li>{L(`책사는 한 대는 약하지만 과녁 둘레 ${ROLES.strategist.splash}칸을 함께 치고, 맞은 적을 ${Math.round((ROLES.strategist.slow?.amt ?? 0) * 100)}% 느리게 하며, 정예 등급부터 받는 피해를 늘려요(고대 +${Math.round((ROLES.strategist.vuln?.amt[5] ?? 0) * 100)}%).`, `Strategists hit softly but strike everything within ${ROLES.strategist.splash} tiles of the target, slow it by ${Math.round((ROLES.strategist.slow?.amt ?? 0) * 100)}%, and from Elite on make it take more damage (Ancient +${Math.round((ROLES.strategist.vuln?.amt[5] ?? 0) * 100)}%).`)}</li>
      <li>{L('장수마다 연의의 일화를 딴 스킬이 있어 저절로 펼쳐요. 자기 강화는 공격 몇 번마다, 한 명을 노리는 일격은 맞힐 때 확률로, 나머지는 사거리 안에 적이 있을 때 대기가 흘러요. 장수에 마우스를 올리면 스킬과 능력치가 보여요.', 'Each officer has a skill drawn from their story and uses it on their own. Self-buffs come every few attacks, single-target blows by chance on hit, and the rest charge while an enemy is in range. Hover over an officer to see skills and stats.')}</li>
      <li>{L('진지에 모양을 만들면 진형이 펼쳐져요: 어린진(오른쪽을 향한 삼각형), 학익진(V), 장사진(세로로 넷). 2장에서는 방진(2×2 네모, 우두머리에게 피해 +30%)도 서요.', 'Make a shape on the grid to form a formation: Fish Scale (a triangle facing right), Crane Wing (a V) and Long Snake (four in a column). Chapter 2 adds Square (2×2, damage to bosses +30%).')}</li>
      <li>{L('3장 적벽대전은 위쪽 길이 장강이에요. 배 위의 적은 검병·창병에게 덜 맞지만, 쇠사슬로 묶여 있어 하나에 불이 붙으면 강 위의 배에 모두 번져요.', 'In Chapter 3, Red Cliffs, the upper road is the Yangtze. Enemies on ships take less from swordsmen and spearmen, but the ships are chained together: set one on fire and it spreads to every ship on the river.')}</li>
    </ul>,
  },
  {
    title: L('웨이브는 쉬지 않고 와요', 'The waves never stop'),
    body: <ul className="td-help">
      <li>{L('정비 시간은 첫 웨이브 앞에만 있어요. 그 뒤로는 웨이브가 쉬지 않고 이어지고, 유닛은 싸우면서 뽑고 옮겨요.', 'You only get time to prepare before the first wave. After that the waves never stop; you draw and move units as you fight.')}</li>
      <li>{L(`처음 ${OPENING_GOLD.length}웨이브는 열릴 때 시작 금 ${OPENING_GOLD.join('·')}을 나눠 받아요. 웨이브마다 군자금 ${ALLOWANCE}도 받는데, ${FLAT_ALLOWANCE_WAVES}웨이브까지는 열릴 때 바로, 그 뒤로는 그 웨이브 적들이 나눠 들고 와서 쓰러뜨려야 받아요.`, `Your starting gold comes over the first ${OPENING_GOLD.length} waves (${OPENING_GOLD.join(' · ')}). Every wave also pays ${ALLOWANCE} gold: right away through wave ${FLAT_ALLOWANCE_WAVES}, and after that the enemies of the wave carry it, so you must defeat them to get it.`)}</li>
      <li>{L(`적에게는 등급이 있어요: ${ENEMY_TIERS.slice(1).map(t => `${t.name}(체력 ×${t.hp}, 금 +${t.gold})`).join(' · ')}. 웨이브가 갈수록 자주 나와요.`, `Enemies have tiers too: ${ENEMY_TIERS.slice(1).map(t => `${t.name} (HP ×${t.hp}, gold +${t.gold})`).join(' · ')}. They grow more common as the waves go on.`)}</li>
      <li>{L(`성에 닿은 적은 성 HP를 일반 ${ENEMY_TIERS[0].leak} · ${ENEMY_TIERS.slice(1).map(t => `${t.name} ${t.leak}`).join(' · ')} · 우두머리 ${BOSS_LEAK}만큼 깎고 사라져요.`, `An enemy that reaches the castle takes castle HP and vanishes: Common ${ENEMY_TIERS[0].leak} · ${ENEMY_TIERS.slice(1).map(t => `${t.name} ${t.leak}`).join(' · ')} · Boss ${BOSS_LEAK}.`)}</li>
      <li>{L(`웨이브마다 ${ROUND_TIME}초예요. 다 되면 남은 적이 있어도 다음 웨이브가 겹쳐 와요. 그 전에 다 쓰러뜨리면 ${ADVANCE_DELAY}초 뒤에 넘어가요.`, `Each wave lasts ${ROUND_TIME} seconds. When time runs out, the next wave comes even if enemies are left. Defeat them all sooner and you go on after ${ADVANCE_DELAY} seconds.`)}</li>
      <li>{L('「다음 웨이브」(Space)를 누를 때마다 다음 웨이브가 바로 와요(금은 더 주지 않아요). 아직 나오지 않은 적은 이어서 나오니, 많이 부르면 여러 웨이브가 겹쳐 와요.', 'Each press of “Next wave” (Space) calls the next wave at once (for no extra gold). Enemies still to come keep coming, so calling many waves piles them up.')}</li>
      <li>{L('마지막 웨이브의 맹획은 쓰러뜨려야 평정이에요. 성에 닿아도 사라지지 않고 계속 돌아요.', 'Meng Huo in the last wave must be defeated to pacify the land. He doesn’t vanish at the castle; he keeps going around.')}</li>
    </ul>,
  },
  {
    title: L('적 병종과 상성', 'Enemy classes and matchups'),
    body: <ul className="td-help">
      <li>{L(`적도 우리와 같은 다섯 병과로 와요. 웨이브마다 한 병과가 ${Math.round(MAIN_SHARE * 100)}%쯤이고, 전장 오른쪽 위(좁은 화면은 전장 아래)에 다음 웨이브의 병과와 그 적을 잘 잡는 병과(▲)가 미리 보여요.`, `Enemies come in the same five classes. About ${Math.round(MAIN_SHARE * 100)}% of each wave is one class. The top right of the field (below the field on narrow screens) shows the class of the next wave and the classes that beat it (▲).`)}</li>
      <li>{L(`상성은 고리예요: ${ROLE_CYCLE.map(r => ROLES[r].name).join(' → ')} → ${ROLES[ROLE_CYCLE[0]].name}. 바로 다음 병과에 1.6배, 그다음에 1.25배, 거꾸로는 0.8배 · 0.6배예요.`, `Matchups form a ring: ${ROLE_CYCLE.map(r => ROLES[r].name).join(' → ')} → ${ROLES[ROLE_CYCLE[0]].name}. A class deals 1.6× to the next one and 1.25× to the one after; the other way it is 0.8× and 0.6×.`)}</li>
      <li>{L('우두머리도 그 웨이브의 병과를 따르고, 상성이 두 배로 세게 들어요(2.2배 · 1.5배 · 0.6배 · 0.2배).', 'Bosses follow the class of their wave, and matchups count double against them (2.2×, 1.5×, 0.6× and 0.2×).')}</li>
    </ul>,
  },
  {
    title: L('연의의 장면을 재현해요', 'Relive scenes from the Romance'),
    body: <ul className="td-help">
      <li>{L('정한 장수들이 함께 서면 연의 사건이 일어나 몇 초마다 기술을 펼쳐요. 유비·관우·장비면 「도원결의」, 주유·황개·제갈량이면 「적벽대전」의 화공. 기술의 힘은 함께 선 장수들 공격력의 합이에요.', 'When certain officers stand together, a Romance event begins and unleashes its move every few seconds. Liu Bei, Guan Yu and Zhang Fei swear the “Peach Garden Oath”; Zhou Yu, Huang Gai and Zhuge Liang bring the “Fire at Red Cliffs”. The move is as strong as the attack of its officers put together.')}</li>
      <li>{L('여포와 동탁은 강하지만 위험한 조합이에요. 웨이브마다 한 번, 둘이 함께 서는 순간 여포가 동탁을 벨 수 있어요(동탁 값은 금으로 돌려받아요). 초선이 있으면 걱정 없어요.', 'Lu Bu and Dong Zhuo are a strong but dangerous pair. Once per wave, the moment they stand together, Lu Bu may cut down Dong Zhuo (you get Dong Zhuo’s value back in gold). With Diaochan there, you need not worry.')}</li>
      <li>{L('고금의 장면도 있어요: 항우와 우희의 「패왕별희」, 여포와 항우의 「고금무쌍」, 알렉산더와 칭기즈 칸의 「정복왕」…', 'There are scenes from other ages too: Xiang Yu and Yu Ji’s “Farewell, My Conqueror”, Lu Bu and Xiang Yu’s “Peerless Through the Ages”, Alexander and Genghis Khan’s “The Conquerors”…')}</li>
      <li>{L('2장(반동탁 연합)에서만 일어나는 사건도 있어요: 관우·조조의 「온주참화웅」, 유비·관우·장비의 「삼영전여포」, 원소·조조·손견의 「반동탁 연합」. 3장(적벽대전)에서는 제갈량·주유의 「동남풍」, 황개·주유의 「고육지계」, 조운·장비의 「장판교」.', 'Some events only happen in Chapter 2 (Coalition Against Dong Zhuo): Guan Yu and Cao Cao’s “Before the Wine Cools”, Liu Bei, Guan Yu and Zhang Fei’s “Three Against Lu Bu”, and Yuan Shao, Cao Cao and Sun Jian’s “Anti-Dong Coalition”. Chapter 3 (Battle of Red Cliffs) has Zhuge Liang and Zhou Yu’s “Southeast Wind”, Huang Gai and Zhou Yu’s “Beaten Body Ruse”, and Zhao Yun and Zhang Fei’s “Changban Bridge”.')}</li>
      <li>{L('사건이 판에서 처음 서면 전장 위쪽에 사건 이름과 함께 선 장수가 크게 떠요. 그 뒤로는 펼칠 때마다 장수 머리 위에 이름만 떠요.', 'The first time an event starts in a run, its name and officers appear large at the top of the field. After that, only the name shows above the officers’ heads each time.')}</li>
    </ul>,
  },
  {
    title: L('우두머리와 각성 무기', 'Bosses and awakened weapons'),
    body: <ul className="td-help">
      <li>{L(`${BOSS_EVERY}웨이브마다 우두머리가 나와요. 웨이브가 깊어지면 황건적, 동탁군, 원소군, 남만군 순으로 적이 바뀌어요. 쓰러뜨리면 전리품으로 금 ${BOSS_GOLD}과 유닛 하나(정예 60% · 희귀 30% · 전설 10%, 40웨이브부터는 고대도)를 대기열에 받아요.`, `A boss comes every ${BOSS_EVERY} waves. As the waves go on, the enemy changes from the Yellow Turbans to Dong Zhuo’s Army, Yuan Shao’s Army and the Nanman. Beat a boss for ${BOSS_GOLD} gold and one unit on your bench (Elite 60% · Rare 30% · Legendary 10%, plus Ancient from wave 40).`)}</li>
      <li>{L('맹획을 쓰러뜨려 평정하면 「추가 웨이브」로 이어 싸울 수 있어요. 성이 뚫릴 때까지 적은 계속 단단해져요.', 'Once you defeat Meng Huo and pacify the land, you can fight on in “Extra waves”. Enemies keep getting tougher until your castle falls.')}</li>
      <li>{L('한 번 평정하면 메뉴의 「난이도」 줄에 「위험 조건」이 생겨요. 적 체력·걸음, 우두머리, 성 HP, 군자금을 불리하게 켤수록 점수를 더 받아요(오늘의 출진에는 붙지 않아요).', 'After your first pacification, “Risks” appear on the Difficulty row of the menu. Make enemy HP and speed, bosses, castle HP or gold worse for you and you earn more score (they don’t apply to today’s sortie).')}</li>
      <li>{L('메뉴의 장 아래에 평정 도장이 셋 있어요. 그 장을 평정하면, 어려움으로 평정하면, 위험 조건을 켜고 평정하면 하나씩 찍혀요. 어려움·위험 도장은 단판과 오늘의 출진을 세지 않아요.', 'Each chapter in the menu has three seals: one for pacifying it, one for doing it on Hard, and one for doing it with risks on. Quick runs and today’s sortie don’t count for the Hard and Risk seals.')}</li>
      <li>{L(`장수마다 하나뿐인 각성 무기(관우의 청룡언월도, 여포의 방천화극…)가 있어요. 장수가 적을 쓰러뜨릴 때 드물게 그 장수의 무기가 나와요(희귀 ${chancePct(AWAKEN_CHANCE[3])} · 전설 ${chancePct(AWAKEN_CHANCE[4])} · 고대 ${chancePct(AWAKEN_CHANCE[5])}).`, `Every officer has one awakened weapon of their own (Guan Yu’s ${AWAKEN.guanyu.weapon}, Lu Bu’s ${AWAKEN.lubu.weapon}…). On rare occasions an officer finds it when they defeat an enemy (Rare ${chancePct(AWAKEN_CHANCE[3])} · Legendary ${chancePct(AWAKEN_CHANCE[4])} · Ancient ${chancePct(AWAKEN_CHANCE[5])}).`)}</li>
      <li>{L('각성한 장수는 공격력이 오르고 스킬이 강해져요. 희귀 장수도 각성하면 특급 스킬을 써요. 발밑이 금빛으로 빛나요.', 'An awakened officer has higher attack and a stronger skill. Even Rare officers use a top-tier skill once awakened. The ground at their feet glows gold.')}</li>
    </ul>,
  },
  {
    title: L('단축키', 'Shortcuts'),
    body: <ul className="td-help">
      <li>{L('D 뽑기 · 1·2·3 강화(Shift를 함께 누르면 되돌리기) · C 합성(고른 유닛, 없으면 가장 낮은 등급을 모두) · L 잠금 · X 판매 · B 병영으로', 'D draw · 1·2·3 upgrade (with Shift to undo) · C merge (the selected unit, or everything in the lowest grade) · L lock · X sell · B to bench')}</li>
      <li>{L('마우스 휠·+/− 단추로 전장 확대·축소 · 확대한 판은 빈 곳을 끌어 옮기기 · 0 원래 크기', 'Mouse wheel or the +/− buttons to zoom the field · drag an empty spot to pan when zoomed in · 0 for the original size')}</li>
      <li>{L('Space·Enter 출진·다음 웨이브 · F 빠르기(×1·×2·×3) · P 잠시 멈추기 · Esc 고르기 풀기', 'Space or Enter march / next wave · F speed (×1·×2·×3) · P pause · Esc deselect')}</li>
    </ul>,
  },
];
