import { lazy } from 'react';
const KitchenFighterApp = lazy(() => import('../games/kitchen-fighter/KitchenFighterApp'));
const HachupingSliderApp = lazy(() => import('../games/hachuping-slither/HachupingSliderApp'));
const HachupingJumpApp = lazy(() => import('../games/hachuping-jump/HachupingJumpApp'));
const RuneRangerApp = lazy(() => import('../games/hachuping-dodge/survivor/SurvivorApp'));
const HachupingBalloonApp = lazy(() => import('../games/hachuping-balloon/HachupingBalloonApp'));
const HachupingMemoryApp = lazy(() => import('../games/hachuping-memory/HachupingMemoryApp'));
const HachupingColorMatchApp = lazy(() => import('../games/hachuping-color-match/HachupingColorMatchApp'));
const GhostMoversApp = lazy(() => import('../games/ghost-movers/GhostMoversApp'));
const FantasyTacticsApp = lazy(() => import('../games/fantasy-tactics/FantasyTacticsApp'));
const EchoMazeApp = lazy(() => import('../games/echo-maze/EchoMazeApp'));
const TenSecondsApp = lazy(() => import('../games/ten-seconds/TenSecondsApp'));
const HangulWordsApp = lazy(() => import('../games/hangul-words/HangulWordsApp'));
const KidsRhythmApp = lazy(() => import('../games/kids-rhythm/KidsRhythmApp'));
const HachupingWhackAMoleApp = lazy(() => import('../games/hachuping-whack-a-mole/HachupingWhackAMoleApp'));
const ThreeKingdomsApp = lazy(() => import('../games/three-kingdoms/ThreeKingdomsApp'));
const ThreeKingdomsCardApp = lazy(() => import('../games/three-kingdoms-card/ThreeKingdomsCardApp'));
const ThreeKingdomsDefenseApp = lazy(() => import('../games/three-kingdoms-defense/ThreeKingdomsDefenseApp'));
const NightTrainApp = lazy(() => import('../games/night-train/NightTrainApp'));
const DeadZoneApp = lazy(() => import('../games/dead-zone/DeadZoneApp'));
// Records data is tiny and code-free, so it loads with the registry (unlike the games themselves).
import { meta as NightTrainMeta } from '../games/night-train/meta';
import { meta as DeadZoneMeta } from '../games/dead-zone/meta';
import { meta as KitchenFighterMeta } from '../games/kitchen-fighter/meta';
import { meta as GhostMoversMeta } from '../games/ghost-movers/meta';
import { meta as TenSecondsMeta } from '../games/ten-seconds/meta';
import { meta as FantasyTacticsMeta } from '../games/fantasy-tactics/meta';
import { meta as EchoMazeMeta } from '../games/echo-maze/meta';
import { meta as ThreeKingdomsCardMeta } from '../games/three-kingdoms-card/meta';
import { meta as ThreeKingdomsDefenseMeta } from '../games/three-kingdoms-defense/meta';
import { meta as ThreeKingdomsMeta } from '../games/three-kingdoms/meta';
import { meta as HachupingSlitherMeta } from '../games/hachuping-slither/meta';
import { meta as HachupingDodgeMeta } from '../games/hachuping-dodge/meta';
import { meta as HachupingJumpMeta } from '../games/hachuping-jump/meta';
import { meta as HachupingMemoryMeta } from '../games/hachuping-memory/meta';
import { meta as HachupingWhackAMoleMeta } from '../games/hachuping-whack-a-mole/meta';
import { meta as HachupingColorMatchMeta } from '../games/hachuping-color-match/meta';
import { meta as HachupingBalloonMeta } from '../games/hachuping-balloon/meta';
import { meta as HangulWordsMeta } from '../games/hangul-words/meta';
import { meta as KidsRhythmMeta } from '../games/kids-rhythm/meta';
import type { GameDefinition } from "./types";
import { L } from "../shared/lang";

/** Every playable game on the platform. Add a new entry here to list a new game on the hub. */
export const GAMES: GameDefinition[] = [
  {
    id: 'dead-zone',
    meta: DeadZoneMeta,
    ownPad: true,
    addedOn: '2026-12-15',
    english: true,
    title: L('펜스라인: 새벽까지', 'Fenceline: Hold Till Dawn'),
    description: L('무너진 주택가를 탐험하는 3D 쿼터뷰 좀비 생존 게임 · 개발 중인 시험판(탐험, 뒤지기, 좀비와의 싸움, 허기·갈증과 가방 쓰기, 자동 저장과 이어하기, 쉘터 건설과 방어, 낮밤·피로·잠과 밤 습격, 퀵슬롯과 근접 무기·총, 건물 안 탐색)', 'A 3D quarter-view zombie survival game set in a ruined neighborhood · Early build in development (exploring, searching, fighting zombies, hunger·thirst and bag use, autosave and continue, shelter building and defense, day/night·fatigue·sleep and night raids, quick slots with melee weapons·guns, searching inside buildings)'),
    shareText: L('무너진 동네를 뒤져 물자를 모으고, 쉘터를 지어 새벽까지 버티는 3D 좀비 생존 게임. 설치 없이 바로 시작하세요.', 'Search a ruined neighborhood, build your shelter and hold out till dawn. A 3D zombie survival game, right in your browser.'),
    thumbnail: '/art/hub/dead-zone.jpg',
    cover: '/art/hub/dead-zone-large.jpg',
    previewThumbnail: '/art/hub/dead-zone-small.jpg',
    spotlightText: L('남서쪽 마당의 단층집이 임시 쉘터입니다. 동네를 뒤져 물자를 모으세요. 거리를 떠도는 감염자와 빠른 러너는 소리를 듣고 다가옵니다. 쇠지렛대로 맞서세요.', 'The bungalow in the southwest yard is your temporary shelter. Search the neighborhood for supplies. Infected roaming the streets and fast runners hear noise and close in. Fight back with the crowbar.'),
    accentColor: '#d9a441',
    genres: ['액션'], // ko-only
    tags: ['3D', L('좀비', 'zombie'), L('생존', 'survival'), L('탐험', 'exploration'), L('파밍', 'looting'), L('근접 전투', 'melee combat'), L('쿼터뷰', 'isometric'), L('개발 중', 'in development')],
    featuredText: L('탐험하고, 파밍하고, 쉘터를 지어 밤을 버티는 좀비 생존 게임을 단계별로 만들고 있어요. 지금은 5단계로, 동네를 뒤져 물자를 모으고 좀비와 싸우며 허기·갈증을 버티고, 진행은 이 브라우저에 자동으로 저장돼요.', "A zombie survival game about exploring, looting and building a shelter to last the night, made stage by stage. It's now at stage 5: search the neighborhood for supplies, fight zombies and hold off hunger·thirst, with progress saved automatically in this browser."),
    play: { duration: L('자유 탐험', 'Free roam'), minutes: 15, controls: L('WASD · 클릭 · F · 터치', 'WASD · Click · F · Touch'), experience: L('탐험 · 파밍 · 전투(개발 중)', 'Explore · Loot · Combat (in development)'), save: L('자동 저장 · 이 브라우저에 이어하기', 'Autosave · Continue in this browser') },
    resume: { key: 'arcade:dead-zone:save', label: () => import('../games/dead-zone/resume').then(m => m.resumeLabel()) },
    Component: DeadZoneApp,
  },
  {
    id: 'night-train',
    meta: NightTrainMeta,
    puzzle: true,
    addedOn: '2026-11-13',
    english: true,
    title: L('별빛 야간열차', 'Starlight Night Train'),
    description: L('카드로 덱을 키워 새벽역까지 달리는 로그라이크 덱빌딩 · 매번 달라지는 13개 역', 'A roguelike deckbuilder where you grow your deck and ride to Dawn Station · 13 stations that change every run'),
    thumbnail: '/art/hub/night-train.jpg',
    cover: '/art/hub/night-train-large.jpg',
    previewThumbnail: '/art/hub/night-train-small.jpg',
    spotlightText: L('카드 한 장으로 시작하는 밤 열차 원정. 노선을 고르고, 덱을 키워 새벽을 여세요.', 'A night train journey that starts with a single card. Pick your route, grow your deck and bring on the dawn.'),
    accentColor: '#f2b65a',
    genres: ['전략'], // ko-only
    tags: [L('카드', 'card'), L('덱빌딩', 'deckbuilding'), L('로그라이크', 'roguelike'), L('턴제', 'turn-based'), L('유물', 'relics')],
    featuredText: L('그림자 승객이 올라탄 마지막 밤 열차. 견습 차장이 되어 카드를 모으고 유물을 챙겨, 매번 다른 노선 끝의 검은 기관차를 물리치세요.', 'The last night train, boarded by shadow passengers. As an apprentice conductor, collect cards and relics and defeat the black locomotive at the end of a route that changes every time.'),
    play: { duration: L('약 20분 / 여행', 'About 20 min / trip'), minutes: 20, controls: L('터치 · 마우스', 'Touch · Mouse'), experience: L('덱빌딩 · 로그라이크', 'Deckbuilding · Roguelike'), save: L('진행 자동 저장', 'Progress autosaved') },
    resume: { key: 'arcade:night-train:run', label: () => import('../games/night-train/resume').then(m => m.resumeLabel()) },
    Component: NightTrainApp,
  },
  {
    id: 'kitchen-fighter',
    meta: KitchenFighterMeta,
    ownPad: true,
    addedOn: '2026-10-08',
    english: true,
    title: L('밥상 대격돌', 'Kitchen Clash'),
    description: L('주걱·파리채·골프채를 들고 주방에서 붙는 3D 격투. 사이드스텝, 대시, 띄우기 콤보까지.', 'A 3D fighter fought in the kitchen with rice paddles, fly swatters and golf clubs. Sidesteps, dashes and launcher combos too.'),
    thumbnail: '/art/hub/kitchen-fighter.jpg',
    cover: '/art/hub/kitchen-fighter-large.jpg',
    previewThumbnail: '/art/hub/kitchen-fighter-small.jpg',
    spotlightText: L('무기는 생활용품, 승부는 진심. 뒤로 걸으면 가드, Q/E로 옆으로 피해서 반격하세요.', 'Household items for weapons, a dead-serious fight. Walk back to guard, sidestep with Q/E and strike back.'),
    accentColor: '#a34f42',
    genres: ['액션', '캐주얼'], // ko-only
    tags: [L('격투', 'fighting'), '3D', L('주걱', 'rice paddle'), L('콤보', 'combo'), L('필살기', 'special move'), L('2인', '2 players')],
    featuredText: L('CPU 또는 친구와 같은 키보드로 붙는 3판 2선승 주방 격투. 내 사진을 넣어 선수로 쓸 수도 있습니다.', 'A best-of-three kitchen fighter against the CPU or a friend on the same keyboard. You can also add your own photo and play as the fighter.'),
    play: { duration: L('약 3분 / 경기', 'About 3 min / match'), minutes: 3, desktop: true, controls: L('키보드 권장', 'Keyboard recommended'), experience: L('격투 · 콤보', 'Fighting · Combos'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: KitchenFighterApp,
  },
  {
    id: 'ghost-movers',
    meta: GhostMoversMeta,
    puzzle: true,
    addedOn: '2026-10-06',
    english: true,
    title: L('유령 이삿짐센터', 'Ghost Movers'),
    description: L('일곱 가구에 빙의하는 3D 이사 퍼즐 · 3개 챕터와 24개 야간 배송 현장', 'A 3D moving puzzle where you possess seven pieces of furniture · 3 chapters and 24 night delivery sites'),
    thumbnail: '/art/hub/ghost-movers.jpg',
    cover: '/art/hub/ghost-movers-large.jpg',
    previewThumbnail: '/art/hub/ghost-movers-small.jpg',
    spotlightText: L("일곱 가구의 능력을 연결해, 24개의 야간 이사 의뢰를 해결하세요.", "Link the powers of seven pieces of furniture to solve 24 night moving jobs."),
    accentColor: '#a8d7c0',
    genres: ['전략', '캐주얼'], // ko-only
    tags: ['3D', L('퍼즐', 'puzzle'), L('빙의', 'possession'), L('유령', 'ghost'), L('이사', 'moving')],
    featuredText: L('몸을 바꾸면, 길이 열립니다. 밀고 당기고 튕기고 운반하는 일곱 가구의 능력을 연결해 24개 이사 현장을 해결하세요.', 'Switch bodies and the way opens. Link the powers of seven pieces of furniture that push, pull, bounce and carry to solve 24 moving sites.'),
    play: { duration: L('약 5분 / 퍼즐', 'About 5 min / puzzle'), minutes: 5, controls: L('터치 · 키보드', 'Touch · Keyboard'), experience: L('차근차근 퍼즐', 'Step-by-step puzzles'), save: L('완료한 의뢰 저장', 'Finished jobs saved') },
    resume: { key: 'gh-ghost-movers-v1', label: () => import('../games/ghost-movers/resume').then(m => m.resumeLabel()) },
    Component: GhostMoversApp,
  },
  {
    id: 'ten-seconds',
    meta: TenSecondsMeta,
    puzzle: true,
    addedOn: '2026-10-05',
    english: true,
    title: L('텐 세컨즈 · 시간의 잔상', 'Ten Seconds · Echoes of Time'),
    description: L('10초 전의 나와 협동하는 3D 시간 퍼즐 · 과거의 발걸음으로 다음 순간을 열어 보세요', 'A 3D time puzzle where you team up with yourself from 10 seconds ago · Open the next moment with your past footsteps'),
    thumbnail: '/art/hub/ten-seconds.jpg',
    cover: '/art/hub/ten-seconds-large.jpg',
    previewThumbnail: '/art/hub/ten-seconds-small.jpg',
    spotlightText: L("10초 전의 나와 함께 발판과 문을 연결하는 시간 퍼즐.", "A time puzzle where you and your self from 10 seconds ago link plates and doors."),
    accentColor: '#9acbbb',
    genres: ['전략', '캐주얼'], // ko-only
    tags: ['3D', L('퍼즐', 'puzzle'), L('시간 루프', 'time loop'), L('협동', 'co-op'), L('잔상', 'echo')],
    featuredText: L('혼자서는 열 수 없는 문. 10초의 기억을 남기고 과거의 나와 함께 열다섯 개의 시간 연구실을 탈출하세요. 2막에서는 잔상으로 빛을 가리고, 밟을 때마다 바뀌는 스위치의 박자를 맞춥니다.', "A door you can't open alone. Leave 10 seconds of memory and escape fifteen time labs together with your past self. In act 2, block the light with your echo and time a switch that flips with every step."),
    play: { duration: L('약 5분 / 퍼즐', 'About 5 min / puzzle'), minutes: 5, controls: L('터치 · 키보드', 'Touch · Keyboard'), experience: L('시간 협동 퍼즐', 'Time co-op puzzles'), save: L('완료한 방 저장', 'Finished rooms saved') },
    resume: { key: 'ten-seconds-progress-v1', label: () => import('../games/ten-seconds/resume').then(m => m.resumeLabel()) },
    Component: TenSecondsApp,
  },
  {
    id: 'kids-rhythm',
    meta: KidsRhythmMeta,
    addedOn: '2026-11-22',
    english: true,
    title: L('숲속 리듬단', 'Forest Rhythm Band'),
    description: L('동물 친구와 박자에 맞춰 손뼉 치는 리듬 놀이 · 놓쳐도 노래는 끝까지 가요', 'A rhythm game where you clap to the beat with animal friends · Miss a note and the song still plays to the end'),
    thumbnail: '/art/hub/kids-rhythm.jpg',
    cover: '/art/hub/kids-rhythm-large.jpg',
    previewThumbnail: '/art/hub/kids-rhythm-small.jpg',
    spotlightText: L('빛나는 음표가 줄에 닿을 때 동물 친구를 톡!', 'Tap an animal friend when the glowing note reaches the line!'),
    accentColor: '#e4722f',
    genres: ['키즈', '캐주얼'], // ko-only
    tags: [L('리듬', 'rhythm'), L('박자', 'beat'), L('동물', 'animals'), L('손뼉', 'clapping'), L('아이', 'kids')],
    featuredText: L('토끼와 곰과 개구리가 박자를 맞춰요. 조금 빨라도 늦어도 괜찮아요. 놓쳐도 점수가 깎이지 않고 노래는 끝까지 갑니다.', "Rabbit, Bear and Frog keep the beat. A little early or late is fine. Misses don't cost points and the song plays to the end."),
    play: { duration: L('약 1분 / 노래', 'About 1 min / song'), minutes: 1, controls: L('한 손 터치', 'One-hand touch'), experience: L('리듬 · 박자', 'Rhythm · Beat'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: KidsRhythmApp,
  },
  {
    id: 'hangul-words',
    meta: HangulWordsMeta,
    puzzle: true,
    addedOn: '2026-11-22',
    title: L('오늘의 낱말', "Today's Word"),
    description: L('두 글자 낱말을 여섯 번 안에 맞히는 추리 놀이 · 오늘의 낱말은 모두에게 같아요', "A guessing game: find the two-character word within six tries · Today's word is the same for everyone"),
    thumbnail: '/art/hub/hangul-words.jpg',
    cover: '/art/hub/hangul-words-large.jpg',
    previewThumbnail: '/art/hub/hangul-words-small.jpg',
    spotlightText: L('하루에 하나, 모두가 같은 두 글자 낱말을 풉니다.', 'One a day: everyone solves the same two-character word.'),
    accentColor: '#3f7d5c',
    genres: ['캐주얼'], // ko-only
    tags: [L('낱말', 'word'), L('한글', 'hangul'), L('추리', 'deduction'), L('매일', 'daily'), L('혼자', 'solo')],
    featuredText: L('글자가 맞으면 초록, 자리만 다르면 노랑. 맞지 않은 글자도 초성·중성·종성이 맞았는지 알려 줍니다. 여섯 번의 기회로 오늘의 낱말을 찾아보세요.', "Green if the character is right, yellow if only its place is wrong. Even for a wrong character, it shows whether the initial·medial·final sound matched. Find today's word in six tries."),
    play: { duration: L('약 3분 / 낱말', 'About 3 min / word'), minutes: 3, controls: L('한글 키보드', 'Korean keyboard'), experience: L('낱말 · 추리', 'Words · Deduction'), save: L('오늘의 낱말 저장', "Today's word saved") },
    Component: HangulWordsApp,
  },
  {
    id: 'fantasy-tactics',
    meta: FantasyTacticsMeta,
    addedOn: '2026-10-02',
    english: true,
    title: L('별빛 원정대', 'Starlight Expedition'),
    description: L('네 동료와 떠나는 6개 챕터의 전술 RPG · 전직과 지형 전술로 바다 건너 별빛까지', 'A 6-chapter tactical RPG with four companions · Class changes and terrain tactics take you across the sea to the starlight'),
    thumbnail: '/art/hub/fantasy-tactics.jpg',
    cover: '/art/hub/fantasy-tactics-large.jpg',
    previewThumbnail: '/art/hub/fantasy-tactics-small.jpg',
    spotlightText: L("네 동료와 숲에서 바다 너머까지. 전직과 지형을 활용하는 전술 RPG.", "With four companions, from the forest to beyond the sea. A tactical RPG of class changes and terrain."),
    accentColor: '#416d79',
    genres: ['전략'], // ko-only
    tags: [L('턴제', 'turn-based'), 'RPG', L('판타지', 'fantasy'), L('스토리', 'story'), L('전술', 'tactics')],
    featuredText: L('등대에 돌아온 빛이 바다 건너에서 응답합니다. 숲과 언덕을 지나 항구·유령선·별이 떨어진 섬으로 원정을 이어 가세요.', 'The light returned to the lighthouse is answered from across the sea. Past forest and hills, carry the expedition on to the harbor, the ghost ship and the island where a star fell.'),
    play: { duration: L('약 15분 / 전투', 'About 15 min / battle'), minutes: 15, controls: L('터치 · 마우스', 'Touch · Mouse'), experience: L('턴제 · 동료 성장', 'Turn-based · Party growth'), save: L('진행 자동 저장', 'Progress autosaved') },
    resume: { key: 'gh-arcade:fantasy-tactics:v1', label: () => import('../games/fantasy-tactics/resume').then(m => m.resumeLabel()) },
    Component: FantasyTacticsApp,
  },
  {
    id: "echo-maze",
    meta: EchoMazeMeta,
    puzzle: true,
    addedOn: "2026-09-30",
    english: true,
    title: L("메아리 미로", "Echo Maze"),
    description: L("내 사진으로 떠나는 3D 미로 탐험 · 기억 닻과 시간 조각을 이용해 탈출하세요", "A 3D maze adventure with your own photo · Escape using memory anchors and time shards"),
    thumbnail: '/art/hub/echo-maze.jpg',
    cover: '/art/hub/echo-maze-large.jpg',
    previewThumbnail: '/art/hub/echo-maze-small.jpg',
    spotlightText: L("기억 닻과 시간 조각으로 길을 찾아, 미로의 출구에 도착하세요.", "Find your way with memory anchors and time shards and reach the exit of the maze."),
    accentColor: "#78b79b",
    genres: ["캐주얼"], // ko-only
    tags: [L("미로", "maze"), "3D", L("사진 캐릭터", "photo character"), L("시간 제한", "time limit")],
    play: { duration: L('약 3분 / 탐험', 'About 3 min / run'), minutes: 3, controls: L('터치 · 키보드', 'Touch · Keyboard'), experience: L('미로 · 길 찾기', 'Maze · Pathfinding'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: EchoMazeApp,
  },
  {
    id: "three-kingdoms-card",
    meta: ThreeKingdomsCardMeta,
    addedOn: "2026-09-29",
    english: true,
    title: L("삼국 영지", "Three Kingdoms Domain"),
    description: L("장수를 모집하고 부대를 편성해 나만의 영지를 키우는 삼국지 카드 전략", "A Three Kingdoms card strategy game: recruit officers, form squads and grow your own domain"),
    thumbnail: '/art/hub/three-kingdoms-card.jpg',
    cover: '/art/hub/three-kingdoms-card-large.jpg',
    previewThumbnail: '/art/hub/three-kingdoms-card-small.jpg',
    spotlightText: L("장수를 모으고 부대를 편성해, 당신의 영지를 키우세요.", "Gather officers, form squads and grow your domain."),
    accentColor: "#d4b678",
    genres: ["전략"], // ko-only
    tags: [L("삼국지", "three kingdoms"), L("카드", "card"), L("수집", "collecting"), L("영지", "domain"), L("부대 편성", "squad building")],
    featuredText: L("장수를 모으고, 당신만의 영지에서 새로운 천하를 시작하세요.", "Gather officers and start a new realm from your own domain."),
    play: { duration: L('5분부터 가볍게', 'Light play from 5 min'), minutes: 5, controls: L('한 손 터치', 'One-hand touch'), experience: L('장수 수집 · 영지', 'Officer collecting · Domain'), save: L('진행 자동 저장', 'Progress autosaved') },
    resume: { key: 'three-kingdoms-local-v2', label: () => import('../games/three-kingdoms-card/resume').then(m => m.resumeLabel()) },
    Component: ThreeKingdomsCardApp,
  },
  {
    id: "three-kingdoms-defense",
    meta: ThreeKingdomsDefenseMeta,
    addedOn: "2026-12-07",
    english: true,
    title: L("삼국 진형 디펜스", "Three Kingdoms Formation Defense"),
    description: L("죽간에서 장수를 뽑아 진형을 짜고, 연의의 장면을 재현해 난세의 적에게서 성을 지키는 랜덤 디펜스", "A random defense game: draw officers from bamboo slips, build formations, replay scenes from the Romance and defend your castle from the enemies of a chaotic age"),
    thumbnail: '/art/hub/three-kingdoms-defense.jpg',
    cover: '/art/hub/three-kingdoms-defense-large.jpg',
    previewThumbnail: '/art/hub/three-kingdoms-defense-small.jpg',
    spotlightText: L("어린진, 학익진, 도원결의. 운으로 받은 장수로 진형을 완성하세요.", "Fish Scale, Crane Wing, the Peach Garden Oath. Complete formations with the officers luck deals you."),
    accentColor: "#e2b04a",
    genres: ["전략"], // ko-only
    tags: [L("삼국지", "three kingdoms"), L("디펜스", "tower defense"), L("랜덤", "random"), L("합성", "merge"), L("진형", "formation")],
    play: { duration: L('40~70분 / 한 판', '40~70 min / run'), minutes: 55, controls: L('터치 · 마우스 · 키보드', 'Touch · Mouse · Keyboard'), experience: L('장수 승급 · 진형 퍼즐', 'Officer upgrades · Formation puzzles'), save: L('하던 판 자동 저장', 'Current run autosaved') },
    resume: { key: 'arcade:three-kingdoms-defense:run', label: () => import('../games/three-kingdoms-defense/resume').then(m => m.resumeLabel()) },
    Component: ThreeKingdomsDefenseApp,
  },
  {
    id: "three-kingdoms",
    meta: ThreeKingdomsMeta,
    addedOn: "2026-09-17",
    english: true,
    title: L("삼국지 패업 PK", "Three Kingdoms Conquest PK"),
    description: L("3D 중원 전장 · 장수별 모델과 PK 편집 · 육각 턴제 전략", "3D Central Plains battlefield · Per-officer models and PK editing · Hex turn-based strategy"),
    thumbnail: '/art/hub/three-kingdoms.jpg',
    cover: '/art/hub/three-kingdoms-large.jpg',
    previewThumbnail: '/art/hub/three-kingdoms-small.jpg',
    spotlightText: L("육각 전장에서 장수를 지휘하고, 중원의 도시를 차지하세요.", "Command officers on a hex battlefield and take the cities of the Central Plains."),
    accentColor: "#7a2020",
    genres: ["전략"], // ko-only
    tags: [L("삼국지", "three kingdoms"), "3D", L("턴제", "turn-based"), "PK", L("전쟁", "war")],
    play: { duration: L('20분 이상 몰입', '20+ min deep play'), minutes: 20, desktop: true, controls: L('마우스 권장', 'Mouse recommended'), experience: L('내정 · 전쟁 전략', 'Governance · War strategy'), save: L('턴 진행 저장', 'Turn progress saved') },
    resume: { key: 'arcade:three-kingdoms:save', label: () => import('../games/three-kingdoms/resume').then(m => m.resumeLabel()) },
    Component: ThreeKingdomsApp,
  },
  {
    id: "hachuping-slither",
    meta: HachupingSlitherMeta,
    addedOn: "2026-08-19",
    english: true,
    title: L("슬리더", "Slither"),
    description: L("별을 먹고 커지는 지렁이 게임", "A worm game where you eat stars and grow"),
    thumbnail: '/art/hub/hachuping-slither.jpg',
    cover: '/art/hub/hachuping-slither-large.jpg',
    previewThumbnail: '/art/hub/hachuping-slither-small.jpg',
    spotlightText: L("별을 먹고 몸집을 키워, 지렁이들의 경쟁에서 살아남으세요.", "Eat stars, grow bigger and survive the contest of the worms."),
    accentColor: "#72bd85",
    genres: ["액션", "캐주얼"], // ko-only
    tags: [L("성장", "growth"), L("지렁이", "worm"), L("아케이드", "arcade"), L("점수", "score")],
    play: { duration: L('약 5분 / 도전', 'About 5 min / try'), minutes: 5, controls: L('터치 · 마우스 · 키보드', 'Touch · Mouse · Keyboard'), experience: L('성장 · 생존', 'Growth · Survival'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingSliderApp,
  },
  {
    id: "hachuping-dodge",
    meta: HachupingDodgeMeta,
    addedOn: "2026-08-24",
    english: true,
    title: L("룬 레인저", "Rune Ranger"),
    description: L("자동 사격과 레벨업으로 미니언 군단을 돌파하는 생존 액션 RPG", "A survival action RPG where you break through minion legions with auto-fire and level-ups"),
    thumbnail: '/art/hub/hachuping-dodge.jpg',
    cover: '/art/hub/hachuping-dodge-large.jpg',
    previewThumbnail: '/art/hub/hachuping-dodge-small.jpg',
    spotlightText: L("룬의 힘으로 미니언 군단을 돌파하는 생존 액션.", "Survival action: break through minion legions with the power of runes."),
    accentColor: "#77cba3",
    genres: ["액션"], // ko-only
    tags: [L("생존", "survival"), "RPG", L("자동 전투", "auto battle"), L("레벨업", "level up")],
    play: { duration: L('약 10분 / 원정', 'About 10 min / run'), minutes: 10, controls: L('한 손 터치', 'One-hand touch'), experience: L('자동 사격 · 성장', 'Auto-fire · Growth'), save: L('진행 자동 저장', 'Progress autosaved') },
    resume: { key: 'rune-ranger-run', label: () => import('../games/hachuping-dodge/resume').then(m => m.resumeLabel()) },
    Component: RuneRangerApp,
  },
  {
    id: "hachuping-jump",
    meta: HachupingJumpMeta,
    addedOn: "2026-08-19",
    english: true,
    title: L("점프", "Jump"),
    description: L("장애물 사이를 뚫고 날아가는 점프 게임", "A jumping game where you fly through the gaps between obstacles"),
    thumbnail: '/art/hub/hachuping-jump.jpg',
    cover: '/art/hub/hachuping-jump-large.jpg',
    previewThumbnail: '/art/hub/hachuping-jump-small.jpg',
    spotlightText: L("떠 있는 섬과 장애물 사이로 날아가는 점프 챌린지.", "A jump challenge flying between floating islands and obstacles."),
    accentColor: "#4fd8ff",
    genres: ["액션", "캐주얼"], // ko-only
    tags: [L("점프", "jump"), L("비행", "flying"), L("장애물", "obstacles"), L("아케이드", "arcade")],
    play: { duration: L('약 3분 / 도전', 'About 3 min / try'), minutes: 3, controls: L('한 손 터치', 'One-hand touch'), experience: L('타이밍 · 점프', 'Timing · Jumping'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingJumpApp,
  },
  {
    id: "hachuping-memory",
    meta: HachupingMemoryMeta,
    puzzle: true,
    addedOn: "2026-08-24",
    english: true,
    title: L("동물 친구 기억력", "Animal Friends Memory"),
    description: L("패턴을 보고 따라하는 7세 두뇌 발달 게임", "A brain-building game for 7-year-olds: watch the pattern and repeat it"),
    thumbnail: '/art/hub/hachuping-memory.jpg',
    cover: '/art/hub/hachuping-memory-large.jpg',
    previewThumbnail: '/art/hub/hachuping-memory-small.jpg',
    spotlightText: L("동물 친구들의 패턴을 기억하고 따라 해 보세요.", "Remember the animal friends' pattern and repeat it."),
    accentColor: "#ff6fa5",
    genres: ["키즈", "캐주얼"], // ko-only
    tags: [L("기억력", "memory"), L("동물", "animals"), L("두뇌", "brain"), L("패턴", "pattern")],
    play: { duration: L('약 3분 / 도전', 'About 3 min / try'), minutes: 3, controls: L('한 손 터치', 'One-hand touch'), experience: L('패턴 · 기억력', 'Patterns · Memory'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingMemoryApp,
  },
  {
    id: "hachuping-whack-a-mole",
    meta: HachupingWhackAMoleMeta,
    addedOn: "2026-08-25",
    english: true,
    title: L("두더지 잡기", "Whack-a-Mole"),
    description: L("톡! 톡! 3D 두더지와 즐기는 30초 순발력 챌린지", "Tap! Tap! A 30-second reflex challenge with 3D moles"),
    thumbnail: '/art/hub/hachuping-whack-a-mole.jpg',
    cover: '/art/hub/hachuping-whack-a-mole-large.jpg',
    previewThumbnail: '/art/hub/hachuping-whack-a-mole-small.jpg',
    spotlightText: L("30초 동안 두더지를 톡톡. 빠르고 정확한 터치에 도전하세요.", "Tap moles for 30 seconds. Go for fast, accurate touches."),
    accentColor: "#ff9020",
    genres: ["액션", "캐주얼", "키즈"], // ko-only
    tags: [L("두더지", "mole"), L("반응 속도", "reaction speed"), "3D", L("30초", "30 seconds")],
    play: { duration: L('30초 / 한 판', '30 sec / round'), minutes: .5, controls: L('한 손 터치', 'One-hand touch'), experience: L('순발력 · 정확도', 'Reflexes · Accuracy'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingWhackAMoleApp,
  },
  {
    id: "hachuping-color-match",
    meta: HachupingColorMatchMeta,
    addedOn: "2026-08-31",
    english: true,
    title: L("색깔 맞추기", "Color Match"),
    description: L("물감 방울과 같은 색 물감 통을 고르는 30초 게임 · 5개마다 레벨 업, 무늬로도 구별 가능", "A 30-second game: pick the paint can that matches the paint drop · Level up every 5, patterns also tell colors apart"),
    thumbnail: '/art/hub/hachuping-color-match.jpg',
    cover: '/art/hub/hachuping-color-match-large.jpg',
    previewThumbnail: '/art/hub/hachuping-color-match-small.jpg',
    spotlightText: L("화면과 같은 색을 빠르게 찾는 반응 속도 게임.", "A reaction speed game: quickly find the color shown on screen."),
    accentColor: "#22c55e",
    genres: ["키즈", "캐주얼"], // ko-only
    tags: [L("색깔", "color"), L("반응 속도", "reaction speed"), L("교육", "educational")],
    play: { duration: L('30초 / 한 판', '30 sec / round'), minutes: .5, controls: L('한 손 터치', 'One-hand touch'), experience: L('색깔 · 순발력', 'Colors · Reflexes'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingColorMatchApp,
  },
  {
    id: "hachuping-balloon",
    meta: HachupingBalloonMeta,
    addedOn: "2026-08-24",
    english: true,
    title: L("풍선 터뜨리기", "Balloon Pop"),
    description: L("반짝이는 풍선과 별, 하트를 톡! 60초 동안 즐기는 하늘 위 풍선 축제.", "Tap sparkling balloons, stars and hearts! A 60-second balloon festival up in the sky."),
    thumbnail: '/art/hub/hachuping-balloon.jpg',
    cover: '/art/hub/hachuping-balloon-large.jpg',
    previewThumbnail: '/art/hub/hachuping-balloon-small.jpg',
    spotlightText: L("풍선도 별도 하트도, 톡! 하늘 가득 색종이가 팡!", "Balloons, stars and hearts: tap! Confetti bursts across the sky!"),
    accentColor: "#ffb020",
    genres: ["키즈", "캐주얼"], // ko-only
    tags: [L("풍선", "balloon"), L("터치", "touch"), L("유아", "toddler"), L("반응 속도", "reaction speed")],
    play: { duration: L('60초 / 한 판', '60 sec / round'), minutes: 1, controls: L('한 손 터치', 'One-hand touch'), experience: L('가볍게 톡톡', 'Light tapping'), save: L('한 판씩 플레이', 'One round at a time') },
    Component: HachupingBalloonApp,
  },
];

export function getGameById(id: string): GameDefinition | undefined {
  return GAMES.find((g) => g.id === id && !g.disabled);
}
