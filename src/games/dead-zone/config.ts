/**
 * 밸런스와 조작감 숫자. 시스템 코드에 흩어 두지 않고 여기서만 고친다(기획 문서 2.2).
 * 길이는 미터, 시간은 초. 월드 1단위 = 1m.
 */
export const PLAYER = {
  /** 몸통 충돌 반지름. 어깨 폭(약 0.5m)보다 조금 넓게 잡아 벽에 몸이 묻히지 않게 한다. */
  radius: 0.38,
  walkSpeed: 3.6,
  runSpeed: 6.2,
  /** 걷기 속도까지 오르는 데 걸리는 시간에 해당하는 가속(m/s²). 높을수록 즉각적이다. */
  accel: 28,
  /** 손을 뗐을 때 멈추는 감속. 가속보다 조금 커야 미끄러지는 느낌이 없다. */
  decel: 34,
  /** 조준점이 몸에서 이만큼 안이면 방향을 정할 수 없어 무시한다(몸 위를 가리킬 때 방향이 튀지 않게). */
  aimDeadzone: 0.3,
  /** 몸을 돌리는 빠르기(rad/s). 마우스 조준을 따라가되 순간이동처럼 보이지 않게. */
  turnSpeed: 14,
  maxHealth: 100,
  maxStamina: 100,
  /** 달리는 동안 초당 소모, 멈춰 서서 쉬는 동안 초당 회복. */
  staminaDrain: 18,
  staminaRegen: 14,
  /** 걸으면서는 회복이 이만큼으로 느리다. 숨을 빨리 돌리려면 멈춰 서야 한다(달리기·공격을 섞으면 관리가 필요). */
  staminaWalkRegen: 0.5,
  /** 다 쓴 뒤에는 이만큼 찰 때까지 다시 달릴 수 없다(숨 고르기). */
  staminaRecover: 25,
} as const;

/** 쿼터뷰 카메라. 플레이어를 조금 앞서 보며 부드럽게 따라온다. */
export const CAMERA = {
  /** 수평 방향(라디안). π/4면 도로가 화면에서 대각선으로 보이는 쿼터뷰가 된다. */
  yaw: Math.PI / 4,
  /** 내려다보는 각도(라디안, 0 = 수평). */
  pitch: 0.92,
  /**
   * 거리·시야각: 생존자(1.12배)가 720p 화면에서 70px 남짓으로 보이면서, 앞뒤로 20m 넘게 보이도록.
   * 더 당기면 다가오는 것을 늦게 보고, 더 밀면 캐릭터가 땅에 묻힌다.
   */
  distance: 23.5,
  fov: 35,
  /** 따라가는 빠르기(1/s). 클수록 빨리 붙는다. */
  follow: 6,
  /** 조준 방향으로 시야를 내미는 거리(m). 앞을 더 보여 준다. */
  lookAhead: 2.4,
  /** 차를 몰 때(11단계): 가는 쪽으로 내미는 최대 거리(m, 빠르기 × 0.45초)와 최고 속력에서 더 물러서는 배율. */
  driveAhead: 6,
  driveZoom: 0.2,
} as const;

/** 프레임 한 번에 진행할 수 있는 최대 시간. 탭이 멈췄다 돌아와도 벽을 뚫지 않게. */
export const MAX_STEP = 1 / 30;

/** 뒤지기·줍기(2단계). */
export const INTERACT = {
  /** 몸 가운데에서 물건 상자 가장자리까지 이만큼 안이면 손이 닿는다(m). 몸 반지름 0.38 + 팔 길이. */
  reach: 1.05,
  /** 가방 창의 주변 칸과 휴대폰의 줍기 목록에 보이는 거리(m). 목록에서 고르면 그 거리에서도 줍는다. */
  nearby: 2,
  /** 상자를 꾹 눌러 여는 데 걸리는 시간(초). 짧게 멈춰 서야 하지만 답답하지 않게. 3단계부터 이 사이에 좀비가 온다. */
  searchTime: 1.1,
  /** 잠긴 곳을 열쇠로 열 때 더 걸리는 시간. */
  unlockTime: 0.6,
  /** 배낭을 메지 않았을 때의 가방 칸 수. 배낭(20단계)이 칸을 더한다(inventory.bagSize). */
  bagSlots: 12,
  /** 땅에 남아 있을 수 있는 떨어뜨린 것의 수(처음부터 놓인 것은 세지 않는다). 넘으면 오래된 것부터 사라진다. 27단계부터 연 상자에서 나온 것도 여기에 센다. */
  maxDrops: 90,
} as const;

/**
 * 건물 안(9단계). 문에 손이 닿는 거리, 열쇠로 열기·사슬 끊기에 드는 시간, 들어가고 나올 때의 연출(문 여는
 * 동작·화면이 어두워지는 시간), 실내 카메라(조금 더 가까이, 조금 더 내려다본다), 따라 들어오는 좀비, 문밖으로 새는 소리.
 */
export const INDOOR = {
  reach: 1.15,
  unlockTime: 0.8,
  forceTime: 2.6,
  /** 사슬을 끊는 동안 이 간격(초)마다 쇳소리가 난다(둘레 좀비가 듣는다). */
  forceNoiseEvery: 0.6,
  openTime: 0.38,
  fade: 0.3,
  /** 실내 그림(따로 묶인 모듈, 10단계)이 오기를 어두운 화면에서 기다리는 가장 긴 시간(초). 넘으면 들어가기를 그만둔다. */
  loadWait: 8,
  zoom: 0.72,
  pitch: 1.05,
  /** 들어설 때 이 거리(m) 안에서 쫓던 바깥 좀비는 문 앞까지 따라온다. */
  followDist: 12,
  /** 문 앞(나오는 자리)에서 이 거리 안에 온 따라온 좀비는 문을 두드리거나(닫힘) 들어온다(열림·부서짐). */
  doorNear: 1.7,
  /** 한 건물 안에 살아 있을 수 있는 좀비 수(세이브 검사와 같다). 차 있으면 따라온 놈은 들어오지 못하고 문 앞에서 두드린다. */
  maxZombies: 16,
  /** 문을 두드리는 간격(초). 한 번에 그 좀비의 공격력만큼 문이 상한다. */
  bangEvery: 1.25,
  /** 실내 총소리가 문밖으로 샐 때의 배율(건물마다 leak를 곱한다). */
  leak: 0.6,
} as const;

/**
 * 쉘터 안의 습격(24단계, indoor.ts의 siege). climb: 뚫린 곳 하나로 한 마리가 들어오는 간격(초). turn: 갈 곳에 닿지 못한 놈이 다른
 * 곳으로 마음을 바꾸는 간격(초). clear: 도로 나올 때 플레이어에게서 떨어져야 하는 거리(m). mend: 고치기 한 번(내구도, 목재 1)과
 * 부서진 창·문을 다시 막는 재료. 시간은 구조물과 같다(BUILD.repairTime·rebuildTime).
 */
export const SIEGE = {
  climb: 1.1,
  turn: 15,
  clear: 2.2,
  mend: 130,
  mendCost: [{ item: 'planks', n: 1 }],
  windowCost: [{ item: 'planks', n: 3 }],
  doorCost: [{ item: 'planks', n: 3 }, { item: 'scrap', n: 2 }],
} as const;

/** 지도에 밝혀지는 범위. */
export const MAP = {
  /** 탐험한 땅을 기록하는 칸 크기(m)와, 한 번 서 있을 때 밝혀지는 반지름(m). */
  cell: 4,
  reveal: 16,
  /** 미니맵이 보여 주는 반지름(m). */
  miniRadius: 26,
  /** 전체 지도(10단계): "둘레" 보기의 반지름(m). "전체" 보기는 월드 전체를 담는다. */
  nearRadius: 70,
} as const;

/**
 * 전투(3단계). 플레이어가 맞고 버티는 규칙. 무기 수치는 weapons.ts, 좀비 수치는 zombies.ts에 둔다.
 */
export const COMBAT = {
  /** 한 번 맞은 뒤 다시 맞지 않는 시간(초). 여럿에게 둘러싸여도 한순간에 쓰러지지 않게. */
  invulnTime: 0.75,
  /** 맞았을 때 몸이 붉게 번쩍이는 시간. */
  hurtFlash: 0.35,
  /** 맞으면 때린 쪽 반대로 밀려나는 속도(m/s). */
  hurtKnockback: 4.2,
  /** 휘두르는 동안 걷는 속도의 배율. */
  swingMoveMul: 0.45,
  /** 쓰러진 뒤 사망 화면이 뜨기까지(쓰러지는 동작을 보여 준다). */
  deathDelay: 1.6,
  /** 휘두르기가 끝난 뒤 스태미나가 다시 차기 시작하기까지(초). 휘두르는 동안에는 차지 않는다. */
  staminaRestDelay: 0.5,
  /** 좀비에게 맞은 순간 화면을 아주 잠깐 멈춘다(초). 때릴 때는 무기마다 다르다(feel.ts). */
  hitStop: 0.045,
  /** 휴대폰·키보드만 쓸 때 휘두르면 이 거리 안의 가장 가까운 좀비 쪽으로 몸을 돌린다(m). */
  autoAim: 2.8,
  /** 총을 쏜 직후(쏘는 간격 동안) 걷는 속도의 배율(8단계). */
  fireMoveMul: 0.7,
  /** 총을 조준하는 동안 걷는 속도의 배율(21단계). 쏘는 중에도 이 값이다. */
  sightMoveMul: 0.55,
  /** 무기를 꺼내 드는 시간(8단계, 초). 그동안은 휘두르거나 쏘지 못한다. */
  drawTime: 0.32,
} as const;

/**
 * 소리(기획 8.4). 행동마다 퍼지는 반지름(m)과 세기. 좀비는 듣는 힘(hearing)을 곱한 반지름 안의
 * 소리를 듣고 그 자리를 살피러 간다. every가 있는 것은 그 행동을 하는 동안 그 간격(초)마다 난다.
 * 8단계부터 총소리가 있다(권총 < 소총 < 산탄총). 폭발물은 아직 없다.
 */
export const NOISE = {
  step: { radius: 4.5, strength: 1, every: 0.55 },
  run: { radius: 12, strength: 2, every: 0.3 },
  swing: { radius: 6, strength: 1.5 },
  hit: { radius: 9, strength: 2 },
  search: { radius: 6, strength: 1, every: 0.5 },
  // 8단계: 식칼 찌르기(거의 들리지 않는다), 재장전(가까이만), 총소리. 총소리는 넓고 세서, 반지름의 절반 안에서
  // 들은 좀비는 살피러 걷지 않고 소리 난 곳으로 달려온다(ALARM).
  stab: { radius: 2.2, strength: 0.5 },
  reload: { radius: 3.5, strength: 0.6 },
  pistol: { radius: 22, strength: 4 },
  rifle: { radius: 28, strength: 5 },
  shotgun: { radius: 34, strength: 6 },
  // 30단계: 소음기를 단 총. 반지름이 반쯤이고, 놀라 달려올 만큼(ALARM) 세지 않아 가까운 좀비만 걸어서 살피러 온다.
  pistolQuiet: { radius: 10, strength: 2 },
  rifleQuiet: { radius: 13, strength: 2.4 },
  // 11단계: 차. 시동·공회전·천천히·빠르게·급가속은 달리는 동안 every초마다 내고, 부딪힘·경적은 세서(ALARM 이상)
  // 가까이서 들은 좀비가 달려온다. 잠긴 차를 억지로 여는 소리는 쇠지렛대로 사슬을 끊는 것과 비슷하다.
  engineStart: { radius: 20, strength: 2.5 },
  idle: { radius: 9, strength: 1.2, every: 0.6 },
  driveSlow: { radius: 16, strength: 2, every: 0.4 },
  driveFast: { radius: 26, strength: 3, every: 0.3 },
  rev: { radius: 30, strength: 3.5, every: 0.3 },
  crash: { radius: 30, strength: 4.5 },
  horn: { radius: 42, strength: 5 },
  /** 보급 상자가 땅에 닿는 소리(29단계): 멀리까지 들려 둘레의 좀비가 살피러 온다. */
  supply: { radius: 48, strength: 3 },
  /** 구조 무전기(37단계): 켜 둔 기계 소리와 잡음이 둘레의 좀비를 부른다. 무리가 올 때마다 한 번 크게 울린다. */
  rescue: { radius: 52, strength: 3 },
  /** 도난 경보(16단계): 경적과 같은 크기로 every초마다 seconds초 동안 울린다. */
  carAlarm: { radius: 42, strength: 5, every: 1, seconds: 7 },
  carForce: { radius: 14, strength: 2.5, every: 0.5 },
  /** 호스로 연료 빼기(19단계): 뒤지기보다 조금 멀리 들린다. */
  siphon: { radius: 9, strength: 1.4, every: 0.7 },
  /** 작업대의 망치질(17단계): 뒤지기보다 멀리, 문을 부수는 것보다 가까이 들린다. */
  craft: { radius: 10, strength: 1.6, every: 0.8 },
  /** 발전기(18단계): 도는 동안 every초마다. 마당 울타리 밖까지 들려, 밤새 켜 두면 몇 마리가 살피러 온다. 더 작으면(18m) 아무도 오지 않는다. */
  generator: { radius: 22, strength: 1.5, every: 0.6 },
  /** 깡통 경보 줄(17단계): 가까운 좀비가 살피러 온다. 놀라 달려올 만큼(ALARM) 세지는 않다. */
  cans: { radius: 13, strength: 2.2 },
  // 다듬기: 비명 감염자의 비명. 총소리만큼 세서 가까이(반지름의 절반 남짓) 있던 좀비는 소리 난 곳으로 달려온다.
  scream: { radius: 26, strength: 4.2 },
  // 39단계: 던지는 것. 땅에 떨어지는 소리, 깨지는 병, 터지는 수류탄(가장 멀리 들린다), 유인 알람. 알람을 들은 좀비는 쫓던 것도 놓고
  // 달려간다(zombies.ts의 lured). 총소리가 더 크게 들리면 알람을 놓는다.
  thud: { radius: 7, strength: 1.4 },
  shatter: { radius: 13, strength: 2.2 },
  blast: { radius: 44, strength: 6.5 },
  lure: { radius: 26, strength: 4.6 },
  /** 자동 포탑(40단계): 권총만큼 멀리 들리지만 놀라 달려올 만큼(ALARM) 세지는 않다. 둘레의 좀비가 포탑을 살피러 온다. */
  turret: { radius: 20, strength: 3.2 },
  /** 소리가 남아 있는 시간(초). 그동안 범위 안에 든 좀비가 듣는다. */
  ttl: 0.5,
} as const;

/**
 * 큰 소리에 놀라 달려오기(8단계): 세기가 strength 이상인 소리를, 들리는 반지름의 near배 안에서 들으면 살피러
 * 걷지 않고 쫓는 빠르기로 소리 난 곳까지 달려온다.
 */
export const ALARM = { strength: 4, near: 0.55 } as const;

/** 유인 알람(39단계): 이 거리(m)보다 가까이 있는 플레이어는 놓치지 않는다. 알람 둘레 crowd(m)에 닿으면 서서 들여다본다. 소리가 그치고 hold초 뒤 풀린다. */
export const LURE = { keep: 3, crowd: 1.5, hold: 0.7 } as const;

/** 좀비 무리(출현·수 제한). 출현 지점은 horde.ts에 있다. */
export const HORDE = {
  /** 한꺼번에 살아 있는 좀비 수의 상한(화면과 성능을 함께 지킨다). */
  maxAlive: 14,
  /** 탐험을 시작할 때 미리 서 있는 수. */
  initial: 11,
  /** 플레이어에게서 이만큼 안에서는 새로 나타나지 않는다(화면 밖, 갑자기 솟지 않게). */
  spawnMinDist: 28,
  /** 쉘터 둘레 이 반지름 안에는 나타나지 않는다(상대적으로 안전한 곳). */
  shelterSafe: 22,
  /** 수가 모자랄 때 하나씩 채우는 간격(초). */
  respawnEvery: 20,
  /** 이보다 먼 좀비는 생각을 느리게 한다(0.25초마다). 가까운 것만 매 프레임. */
  activeDist: 48,
  /** 쓰러진 좀비가 땅에 남아 있는 시간. */
  corpseTime: 24,
  /**
   * 10단계(넓어진 월드): 플레이어에게서 이보다 먼 출현 지점에는 새로 나오지 않는다(무리가 늘 플레이어 둘레에 있게).
   * 쫓지도 살피지도 않는 좀비가 despawnDist보다 멀어지면 치운다(먼 곳의 생각·그림 비용을 쓰지 않는다).
   */
  spawnMaxDist: 82,
  despawnDist: 110,
  /**
   * 상한보다 이만큼 이상 모자라고 그것이 멀어져 치운 좀비나 새 지역의 몫 때문이면 respawnFast초마다 채운다
   * (처치·밤으로 모자란 것은 respawnEvery 그대로).
   */
  refillGap: 3,
  respawnFast: 3.5,
} as const;

/**
 * 그리기(10단계): 넓어진 월드를 칸(chunk)으로 나눠 묶는다. 칸마다 따로 합쳐 화면 밖 칸은 그리지 않고(프러스텀
 * 컬링), 초점에서 viewDist보다 먼 칸은 아예 감춘다(안개 105m 너머는 어차피 보이지 않는다).
 */
export const RENDER = {
  chunk: 40,
  /** 초점에서 칸(그 칸 물체까지 덮는 네모)까지 이보다 멀면 감춘다. 카메라가 초점보다 14m 남쪽 뒤에 있고 낮 안개 끝이 105m라 90m 남짓까지만 보인다. */
  viewDist: 100,
} as const;

/** 회복(31단계, healing.ts). */
export const HEAL = {
  /** 쓰는 동안(약) 걸음 배율. 달리면 그만둔다. */
  moveMul: 0.45,
  /** 이만큼 넘게 깎였으면 치료 단추가 가장 크게 낫는 것을 고른다. */
  badly: 50,
  /** 넘치더라도 귀한 약을 쓸 만큼 깎인 체력. */
  spare: 15,
  /** 활력(0~100): 1초에 닳는 양, 세기별 1초 회복(약함·셈), 셈이 되는 값, 셀 때의 걸음 배율. */
  boost: { drain: 0.8, heal: [0.3, 0.6], strong: 60, speed: 1.06 },
} as const;

/**
 * 생존 수치(4단계): 허기와 갈증(0~100, 100이 배부르고 목마르지 않음). 게임이 돌아가는 동안만 준다
 * (일시정지·가방·지도를 연 동안은 그대로다). 초반에 쫓기지 않게 느리게 줄고, 0이 되어도 바로 죽지는
 * 않는다: 체력이 damageFloor까지만 서서히 깎이고 스태미나가 나빠진다. 그 상태에서 좀비에게 맞으면 위험하다.
 * 아이템마다 얼마나 채우는지는 items.ts의 use에 있다.
 */
export const SURVIVAL = {
  /** 탐험을 시작할 때. 가득 차 있지 않아 처음 찾은 먹을거리를 바로 쓸 수 있다. */
  start: { hunger: 85, thirst: 80 },
  /** 분당 줄어드는 양(서 있거나 걸을 때). 허기는 100에서 0까지 약 22분, 갈증은 약 17분. */
  hungerPerMin: 4.5,
  thirstPerMin: 6,
  /** 달리는 동안 줄어드는 배율(몸을 쓰면 빨리 배고프고 목마르다). */
  runMul: 1.6,
  /** 경고 단계: 이 값 이하로 내려가면 한 단계씩 알린다(50 → 25 → 10 → 0). */
  warn: [50, 25, 10] as const,
  /** 0일 때 초당 체력 감소. damageFloor 아래로는 깎지 않는다(허기·갈증만으로는 죽지 않는다). */
  starveDamage: 0.25,
  dehydrateDamage: 0.35,
  damageFloor: 20,
  /** 굶주림(허기 0): 스태미나 회복이 이 배율로 느려진다. */
  starveRegenMul: 0.5,
  /** 탈수(갈증 0): 스태미나가 이 값까지만 찬다. */
  dehydrateStaminaCap: 50,
} as const;

/**
 * 쉘터 건설(6단계). 구조물마다의 비용·내구도·크기는 shelter.ts의 STRUCTURES(데이터)에 있고, 여기는
 * 놓는 방법과 좀비가 구조물을 대하는 방법의 숫자다.
 */
export const BUILD = {
  /** 놓는 자리를 이 간격(m)에 맞춘다. 벽 한 칸(2.4m)의 반의반이라 벽끼리 끝이 맞는다. */
  snap: 0.6,
  /** 마우스로 고를 때 몸에서 이 거리(m) 안까지만 놓을 수 있다. 멀면 몸 앞에 둔다. */
  range: 7,
  /** 키보드·터치: 몸 앞 이만큼(m, 구조물 가장자리까지) 떨어진 곳에 미리보기를 둔다. */
  ahead: 0.9,
  /** 두 구조물이 이 두께(m)보다 덜 겹치면 맞붙은 것으로 본다(울타리 모서리를 맞대어 이을 수 있게). */
  joint: 0.2,
  /** 구조물 수의 상한. 쉘터 단계(0~5)마다 늘어난다. 세이브는 마지막 값까지 받는다. */
  maxStructures: [40, 44, 48, 54, 60, 66],
  /** 수리·다시 짓기에 걸리는 시간(초). 그동안 움직이거나 맞으면 그만둔다. */
  repairTime: 1.6,
  rebuildTime: 2.4,
  /** 철거하면 돌려받는 비율(내림). 부서진 잔해는 아무것도 돌려주지 않는다. */
  refund: 0.5,
  /**
   * 좀비가 길을 찾을 때 구조물 칸 하나를 지나는 값(빈 칸은 1). 크면 멀리 돌아가고, 작으면 바로 부순다.
   * 6이면 울타리 한 줄(약 3칸)을 부수는 것이 18칸(약 9m) 돌아가는 것과 같다.
   */
  breachCost: 6,
  /** 걸으려는 쪽이 구조물에 이만큼(초) 막히면 부수기 시작한다(스치기만 해서는 부수지 않게). */
  breachPress: 0.4,
  /** 부수는 중에는 이만큼(초) 지나야 다른 할 일을 다시 따진다(대상을 자꾸 바꾸지 않게). */
  breachCommit: 2.5,
  /** 감시탑 위에서 위협을 보는 반지름(m)과, 미니맵·카메라를 넓히는 배율. */
  watchRadius: 46,
  watchZoom: 1.35,
  /** 깡통 경보 줄(17단계): 한 번 울린 좀비는 이만큼(m) 떨어져야 다시 울린다(줄 곁을 서성이며 끊어 먹지 않게). */
  tripRearm: 6,
} as const;

/**
 * 쉘터 시설(18단계). 물 하나(수집기)와 밥 둘(텃밭 두 곳)을 다 갖춰도 하루에 쓰는 물·밥의 30~50%만 나온다: 나머지는 나가서
 * 구해야 한다. 하루에 쓰는 양은 깨어 16시간(허기 72, 갈증 96)과 잠 8시간(허기 20, 갈증 28)이다.
 */
export const FACILITY = {
  rain: {
    /** 한 병이 모이는 데 걸리는 게임 시간, 통에 담아 두는 병 수. */
    hoursPerBottle: 20, cap: 4,
    /** 필터 하나로 거르는 병 수와, 새 필터에 드는 천 조각. */
    filter: 6, filterCloth: 2,
  },
  /** 심고 나서 거둘 때까지(게임 시간), 한 번에 거두는 채소. 거두면 씨를 받아 저절로 다시 자란다. */
  garden: { hours: 72, yield: 3 },
  generator: {
    /** 연료통(10L) 둘이 들어간다. 한 통으로 20시간, 이틀 밤쯤 돈다. */
    cap: 20, can: 10, litersPerHour: 0.5,
    /** 전기가 들어오면 작업대 일에 걸리는 시간의 배율, 쉘터 등불의 세기와 닿는 거리(m). */
    workMul: 0.6, lampMul: 1.7, lampReach: 18,
  },
} as const;

/**
 * 무기 수리(17단계). 고치면 가득 차지만, 고칠 때마다 최대 내구도가 새것의 capStep만큼 줄고, 새것의 minCap 밑으로는
 * 더 고칠 수 없다(다섯 번). 새 무기를 찾을 이유를 남긴다.
 */
export const WEAPON_REPAIR = { capStep: 0.1, minCap: 0.5 } as const;

/**
 * 게임 시계(7단계). 시각은 1일차 0시부터 센 게임 분(分)이다. 현실 시계와 상관없이 게임이 돌아갈 때만 흐른다
 * (일시정지·가방·지도를 연 동안은 멈춘다). 깨어 있으면 현실 1초에 minutesPerSecond분, 자는 동안은 SLEEP.minutesPerSecond분.
 * 하루 24분(현실)이면 낮(06~18시)이 12분, 저녁(18~20시)이 2분, 밤(20~06시)이 10분이다.
 */
export const DAY = {
  minutesPerSecond: 1,
  /** 새 탐험(과 6단계 세이브를 올려 읽을 때)의 시각: 1일차 08:00. */
  start: 8 * 60,
  /** 해 뜨는 때, 해 지는 때, 밤이 시작하는 때(하루 안의 분). 밤은 다음 날 해 뜰 때까지. */
  sunrise: 6 * 60,
  sunset: 18 * 60,
  night: 20 * 60,
} as const;

/**
 * 피로(7단계, 0~100. 0이 상쾌하다). 깨어 있는 동안 늘 조금씩 쌓이고, 달리기·휘두르기·뒤지기·수리처럼 몸을 쓰면
 * 더 쌓인다. 잠을 자야 풀린다. 단계(levels)를 넘으면 스태미나 최대치·회복이 줄고 일과 휘두르기가 무거워진다.
 * 이동 속도는 줄이지 않는다(도망칠 길은 막지 않는다). 낮에 탐험하고 저녁에 돌아오면 "매우 피곤함" 언저리가 된다.
 */
export const FATIGUE = {
  /** 새 탐험의 피로. */
  start: 10,
  /** 깨어 있는 동안 현실 초당 쌓이는 양(낮 16분 ≈ 38). 밤에 깨어 있으면 nightMul배. */
  awake: 0.04,
  nightMul: 1.5,
  /** 달리는 동안(초당), 뒤지거나 고치는 동안(초당) 더 쌓이는 양, 한 번 휘두를 때마다 쌓이는 양. */
  run: 0.07,
  work: 0.03,
  swing: 0.2,
  /** 단계의 아래 경계: 피곤함 40, 매우 피곤함 65, 탈진 85. 그 아래는 상쾌함. */
  levels: [40, 65, 85] as const,
  /** 단계마다(상쾌·피곤·매우 피곤·탈진): 스태미나 최대치, 스태미나 회복 배율, 뒤지기·수리 시간 배율, 휘두를 때 드는 스태미나 배율. */
  staminaCap: [100, 90, 75, 60] as const,
  regenMul: [1, 0.85, 0.7, 0.55] as const,
  workMul: [1, 1, 1.15, 1.3] as const,
  swingMul: [1, 1, 1.15, 1.3] as const,
} as const;

/**
 * 잠(7단계): 쉘터의 간이침대에서 잔다. 자는 동안 시계가 빨리 흐르고(현실 1초에 minutesPerSecond분), 피로가 풀리며,
 * 허기·갈증은 깨어 있을 때보다 느리게 준다(게임 1시간마다). 습격 경고·맞음·가까이 온 좀비에 깬다.
 */
export const SLEEP = {
  minutesPerSecond: 40,
  /** 게임 1시간마다 풀리는 피로, 줄어드는 허기·갈증. 깨어 있으면 게임 1시간(현실 1분)에 허기 4.5·갈증 6이 준다. */
  recoverPerHour: 12,
  hungerPerHour: 2.5,
  thirstPerHour: 3.5,
  /** 이보다 덜 피곤하면 잠이 오지 않는다. */
  minFatigue: 10,
  /** 이 거리(m) 안에 살아 있는 좀비가 있으면 잠들 수 없고, 자다가 들어오면 깬다. */
  wakeDist: 9,
  /** 고를 수 있는 잠의 길이(시간). "아침까지"는 저녁·밤에만 따로 보인다. */
  hours: [2, 4, 8] as const,
  /** 차에서 쪽잠(19단계): 2시간만, 피로는 침대의 절반만 풀리고, 이만큼은 졸려야 잠이 온다. */
  nap: { hours: 2, recoverMul: 0.5, minFatigue: 40 },
} as const;

/**
 * 밤의 좀비(7단계): 어둠 속에서 더 잘 듣고 더 빨리 쫓으며, 거리에 조금 더 많이 돌아다닌다. 밤 정도(0~1)에 비례해
 * 낮 값에서 이 값까지 오른다.
 */
export const NIGHT = {
  hearingMul: 1.4,
  chaseMul: 1.12,
  /** 보는 거리는 어두워 조금 준다. */
  sightMul: 0.85,
  /** 평소 무리 상한에 더하는 수. */
  extraAlive: 4,
} as const;

/**
 * 밤 습격(7단계). 6단계의 "몇 분마다" 습격을 밤 습격으로 바꿨다. 날마다 해 질 때(DAY.sunset) 그날 밤 습격이 올지를
 * 정한다(판 시드와 날짜로 정해, 다시 불러와도 같다). 오면 arriveFrom~arriveTo 사이의 한 시각에 무리가 맵 가장자리의
 * 출현 지점에서 출발하고, warnLead분 전에 경고한다. 해가 뜨면(DAY.sunrise) 끝나고 남은 무리는 물러간다.
 * 지은 구조물이 하나도 없으면 오지 않는다(지킬 것이 없다).
 */
/**
 * 자동 포탑(40단계, guard.ts). 발전기가 돌고 9mm 탄이 있는 동안 스스로 쏜다. 한 발은 권총(36)보다 약하고 가끔 빗나간다.
 * 재 본 값(열흘째 밤, 쉘터에 아무도 없을 때): 포탑 하나만 두면 쉰 발쯤 쏘고 무너진다. 전기 울타리 여덟 칸을 함께 두면 하나로도 막고(쉰 발),
 * 둘이면 일흔 발쯤 쓴다.
 */
export const GUARD = {
  /** 쏘는 거리(m), 쏘는 간격(초), 한 발의 피해. */
  range: 12, every: 0.4, damage: 22,
  /** 이만큼 이어 쏘면 rest초 식힌다. 그 틈에 무리가 다가오므로 포탑만으로는 버티기 어렵다. */
  burst: 6, rest: 2,
  /** 사거리 끝에서 맞을 확률(코앞은 1). */
  far: 0.65,
  /** 몸을 돌리는 빠르기(rad/s), 이만큼(rad) 안으로 맞아야 쏜다. */
  turn: 5, aimed: 0.1,
  /** 새 표적을 찾는 간격(초). */
  seek: 0.2,
  /** 들어가는 탄, 한 번에 넣는 탄. */
  cap: 90, load: 30,
} as const;

export const RAID = {
  /** 도착 시각의 범위(하루 안의 분). 21시부터 다음 날 3시까지(24시를 넘는 값은 다음 날). */
  arriveFrom: 21 * 60,
  arriveTo: 27 * 60,
  warnLead: 30,
  /** 그날 밤 습격이 올 확률: 첫날 chance, 하루마다 chancePerDay씩 올라 chanceMax까지. */
  chance: 0.5,
  chancePerDay: 0.12,
  chanceMax: 0.9,
  /** 한 번에 오는 수: 기본 + 날이 지날 때마다(perDays일마다) 하나 + 지은 구조물 perStructures개마다 하나(최대치까지). */
  base: 2,
  perDays: 2,
  perStructures: 4,
  max: 8,
  /** 자동 포탑(40단계) 하나마다 더 오는 수. max를 넘겨서도 온다(alive까지). 포탑만 세워 두고 밤을 거저 넘기지 않게. */
  perTurret: 1,
  /**
   * 수가 max에 닿은 뒤에도 날이 갈수록 거세지게, 무리의 일부가 센 종류로 바뀐다(수는 그대로다). from번째 밤에 하나로 시작해
   * every밤마다 하나씩 max까지. 앞의 것부터 자리를 차지한다. 비명 감염자는 평소 감염자보다 약하므로, 방호복 감염자가 셋이 된
   * 뒤에야 하나 섞는다(총체력은 밤마다 줄지 않고, 구조물을 부수는 힘은 섞지 않은 무리보다 약하지 않게. 시험이 확인한다).
   */
  mix: [
    { kind: 'armored', from: 5, every: 5, max: 4 },
    { kind: 'screamer', from: 15, every: 5, max: 1 },
  ],
  /**
   * 살아 있는 습격 무리의 최대 수. 잡지 않고 두어도 끝없이 쌓이지 않게 한다(평소 무리 14 + 밤 4와 더해
   * 세이브 검사의 좀비 상한 40 안에 든다).
   */
  alive: 10,
  /** 습격 무리는 쉘터 가운데 이 반지름 안을 어슬렁거린다. */
  roam: 7,
} as const;

/** 보급 순환(20단계, restock.ts): days일마다 한 번, 비운 바깥 자리가 chance의 확률로 다시 찬다. 이보다 가까우면 눈앞에서 차지 않게 미룬다. */
export const RESTOCK = { days: 7, chance: 0.3, minDist: 30 } as const;
/**
 * 날씨(33단계, weather.ts). slot분마다 바뀌고 blend분 동안 섞인다. rain·storm은 토막마다의 확률, fog는 밤 8시~아침 8시 토막에서의 확률.
 * fogNear·fogFar: 안개가 가장 짙을 때 흐려지기 시작하는 거리와 안 보이는 거리(카메라에서, m). *Sight·*Hearing: 좀비가 보는 거리와 듣는
 * 힘의 배율. barrel: 비가 오는 한 시간에 빗물 수집기가 더 모으는 시간. thunder: 폭풍우에서 번개 사이의 초.
 */
export const WEATHER = {
  slot: 240, blend: 25, rain: 0.2, storm: 0.08, fog: 0.3, fogNear: 17, fogFar: 42,
  fogSight: 0.6, rainSight: 0.88, rainHearing: 0.65, barrel: 5, thunder: [11, 26],
} as const;
/** 바닥 아이템 다시 채우기(32단계): days일마다 한 번, 다 주운 묶음이 chance의 확률로 새 물건이 된다. minDist는 위와 같다. */
export const GROUND_RESTOCK = { days: 2, chance: 0.3, minDist: 30 } as const;

/**
 * 밤 무리 이동(20단계, herd.ts). 둘째 밤부터 chance의 확률로, from~to(하루 안의 분, 24시를 넘으면 다음 날) 사이에 국도 끝에서 나선다.
 * 수는 base에서 시작해 perNights밤마다 하나씩 max까지. 길 끝 end(m)까지 걷고, 늘 step m 앞을 목표로 삼아 ahead m 안에 들면 다음으로 옮긴다.
 * 길이 막혀(세워 둔 차) 나아가지 못하면 길 가운데에서 aside m 옆으로 비켜 돌아간다. notice m 안으로 오면 한 번 알린다.
 */
export const HERD = {
  fromNight: 2, chance: 0.6, from: 20 * 60 + 30, to: 25 * 60, base: 4, perNights: 3, max: 8,
  end: 138, step: 18, ahead: 7, lane: 3, aside: 5.5, notice: 45,
} as const;

/**
 * 보급품 투하(29단계, supply.ts). 시각은 하루 안의 분. 첫날은 꼭 오고(아침에 나서서 곧 보이게 firstTime·쉘터에서 firstDist m), 그 뒤로는
 * chance의 확률로 time 사이에 dist m 떨어진 곳에 온다. lead분 전부터 비행기 소리가 들리고 fall분 동안 내려온다. 상자는 다음 비행기가
 * 올 때까지, 길어야 keepDays일 남는다. 연기는 smoke분 동안 오른다. clear: 둘레 이만큼(m) 트인 곳에만 떨어진다. carClear: 처음 세워 둔 차에서
 * 이만큼(m) 떨어진다.
 * 플레이어가 guardDist m 안에 있거나 들어오면 상자 둘레에 감염자가 모여 있다(guards에서 시작해 guardsPerDays일마다 하나씩 guardsMax까지).
 */
export const SUPPLY = {
  firstTime: [10 * 60, 11 * 60], firstDist: [42, 75], time: [9 * 60, 16 * 60], dist: [45, 125], chance: 0.65,
  lead: 10, fall: 15, keepDays: 3, smoke: 6 * 60, clear: 2.6, carClear: 5, box: { w: 1.5, d: 1.2 },
  guards: 3, guardsPerDays: 2, guardsMax: 7, guardDist: 70,
} as const;

/**
 * 구조 신호(37단계, rescue.ts). radio는 통신탑 철망 안의 무전기(충돌 상자까지), pad는 헬기가 내려앉는 길 위. 신호는 radio에서 range m
 * 안에 있는 동안만 이어지고, grace초 넘게 벗어나면 끊긴다. 시간은 모두 현실 초다.
 */
export const RESCUE = {
  radio: { x: 60.7, z: -74.4, w: 0.7, d: 1.1 }, pad: { x: 57, z: -90 }, heli: { w: 7, d: 2.2 },
  reach: 1.3, range: 38, grace: 20, hold: 180, lead: 25, descend: 9,
  waves: [5, 32, 60, 88, 116, 142], lateWave: 45, waveDist: 34,
  cost: [{ item: 'parts', n: 4 }, { item: 'batteries', n: 2 }],
} as const;

/** 버려진 차에서 연료 빼기(19단계, siphon.ts). 비었으면 check초에 알아챈다. chance: 연료 한 통이 남아 있을 확률. */
export const SIPHON = { time: 6, check: 2, reach: 0.9, chance: 0.3 } as const;

/**
 * 차(11단계). 차종마다 다른 수치(크기·빠르기·연료통·트렁크)는 vehicles.ts의 VEHICLE_TYPES에 있고, 여기는 모든 차가
 * 함께 쓰는 규칙의 숫자다. 물리는 아케이드식 자전거 모형: 앞바퀴를 꺾은 만큼, 달리는 빠르기만큼 돈다(서 있으면 돌지 않는다).
 */
export const VEHICLE = {
  /** 몸 가장자리에서 차체까지 이 거리(m) 안이면 손이 닿는다(타기·트렁크·점검). */
  reach: 0.9,
  /** 이보다 느릴 때(m/s)만 내릴 수 있다. */
  exitSpeed: 0.6,
  /** 배터리(0~100): 이 값 아래면 약함(시동이 오래 걸린다), deadBelow 아래면 방전(시동이 안 걸린다). */
  batteryWeak: 50,
  batteryDead: 15,
  /** 시동 한 번에 드는 배터리, 거는 시간(정상·약함, 초), 엔진이 도는 동안 차는 배터리(초당). */
  startCost: 6,
  crankTime: 0.8,
  crankWeak: 2.2,
  charge: 0.35,
  /** 물리를 이만큼(초)씩 잘게 나눠 푼다(빠를 때 얇은 울타리를 건너뛰지 않게). */
  substep: 1 / 90,
  /** 구름 저항(m/s²)과 공기 저항(× 속력²), 페달을 뗐을 때의 엔진 브레이크(m/s²). */
  roll: 0.5,
  air: 0.0045,
  coast: 1.4,
  /** 옆으로 미끄러지는 속도가 줄어드는 빠르기(초당 배율의 로그), 회전 속도가 목표를 따라가는 빠르기. */
  grip: 8,
  yawFollow: 10,
  /** 핸들을 꺾는 빠르기와 돌아오는 빠르기(rad/s). */
  steerRate: 2.6,
  steerReturn: 4.5,
  /** 부딪힘: 이보다 빠르게(m/s, 벽 쪽 속력) 부딪히면 내구도가 준다. 넘은 속력마다 crashDamage. 튕기는 비율. */
  crashMin: 3,
  crashDamage: 2.4,
  bounce: 0.15,
  /** 좀비 치기: 이보다 빠르면(m/s) 친다. 피해는 속력 × ramDamage, 같은 좀비는 ramCooldown초에 한 번. */
  ramMin: 2.2,
  ramDamage: 11,
  ramCooldown: 0.5,
  /** 좀비가 차를 할퀼 때 차 내구도에 드는 비율(좀비 공격력 × 이 값). */
  clawMul: 0.3,
  /** 연료가 이 비율 아래면 화면이 경고한다. 급가속(가속을 누른 채 느릴 때)은 연료를 hardMul배 쓴다. */
  lowFuel: 0.15,
  hardMul: 1.5,
  /** 주유: 1L에 드는 시간(초). 수리·배터리 갈기·억지로 열기에 드는 시간(초). */
  pourPerL: 0.18,
  repairTime: 4,
  engineTime: 6,
  batteryTime: 3,
  /** 개조 하나를 다는 시간(초, 19단계). */
  modTime: 8,
  forceTime: 3,
  /** 억지로 열면 깎이는 내구도. */
  forceDamage: 5,
  /** 주유기 옆(주유기 가운데에서 차 가운데까지, m). */
  pumpReach: 6.5,
  /** 경적을 다시 울릴 수 있는 간격(초). */
  hornEvery: 0.8,
} as const;

/**
 * 저장(5단계). 시간은 게임이 돌아간 시간(초)이다. 일시정지·가방을 연 동안은 세지 않는다.
 * 뒤지기·먹기·장착처럼 무언가 바뀌면 "바뀜"으로 표시해 두고, minGap이 지나면 저장한다(연달아 뒤져도
 * 몇 초에 한 번만 쓴다). 바뀐 것이 없어도 autoEvery마다 위치·수치를 저장한다.
 */
export const SAVE = {
  /** 바뀐 것이 있을 때 앞 저장에서 이만큼 지나면 자동 저장. */
  minGap: 4,
  /** 바뀐 것이 없어도 이만큼마다 자동 저장. */
  autoEvery: 45,
  /** 저장소가 이 시간(ms) 안에 답하지 않으면 실패로 본다(멈춘 IndexedDB를 기다리지 않게). */
  timeoutMs: 5000,
} as const;
